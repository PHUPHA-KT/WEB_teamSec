#!/usr/bin/env node
// Build the single-file site from src/.
//
//   node tools/build.js               -> index.html          (live site)
//   node tools/build.js --staging     -> staging/index.html  (test site: stg_ keys + purple bar)
//   node tools/build.js --check       -> build both in memory, compare with the committed files; exit 1 if different
//
// Trying a feature on the test site first:
//   node tools/build.js --freeze-live -> pin the live site to the current commit (writes src/LIVE_COMMIT);
//                                        from now on the live build reads src/ from that commit, so you can edit
//                                        src/ freely and only staging/index.html changes
//   node tools/build.js --promote     -> remove the pin and rebuild index.html from the working src/ ("รวมเข้าเว็บหลัก")
//
// src/page.html is the page skeleton. Lines of the form
//   @@include <path>@@   are replaced by the file src/<path> (always)
//   @@staging <path>@@   are replaced by src/<path> on the test site only, and dropped on the live site
// Files are inserted byte for byte, in the order they appear, so the app scripts in src/js/app/
// run in the same order as their numbers. Edit the files in src/, never index.html directly.

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'src');
const PIN = path.join(SRC, 'LIVE_COMMIT');
const norm = t => t.replace(/\r\n/g, '\n');

function liveCommit(){
  if (!fs.existsSync(PIN)) return null;
  const sha = fs.readFileSync(PIN, 'utf8').trim();
  return /^[0-9a-f]{7,40}$/.test(sha) ? sha : null;
}
// read src/<rel> from the working tree, or from a pinned commit
function reader(commit){
  return rel => {
    if (!commit) {
      const f = path.join(SRC, rel);
      if (!fs.existsSync(f)) throw new Error('missing include: src/' + rel);
      return norm(fs.readFileSync(f, 'utf8'));
    }
    try { return norm(execFileSync('git', ['show', commit + ':src/' + rel], { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 << 20 })); }
    catch (e) { throw new Error('missing include at ' + commit + ': src/' + rel); }
  };
}

function build(staging){
  const read = reader(staging ? null : liveCommit());
  const out = [];
  for (const line of read('page.html').split('\n')) {
    const m = /^@@(include|staging) (.+)@@$/.exec(line);
    if (!m) { out.push(line + '\n'); continue; }
    if (m[1] === 'staging' && !staging) continue;
    const text = read(m[2]);
    out.push(text.endsWith('\n') ? text : text + '\n');
  }
  return out.join('').replace(/\n$/, '');   // page.html has no newline after its last line
}
function write(staging){
  const rel = staging ? 'staging/index.html' : 'index.html';
  const html = build(staging);
  fs.mkdirSync(path.dirname(path.join(ROOT, rel)), { recursive: true });
  fs.writeFileSync(path.join(ROOT, rel), html);
  console.log('wrote ' + rel + ' (' + html.split('\n').length + ' lines)' + (!staging && liveCommit() ? ' from pinned commit ' + liveCommit() : ''));
}

const args = process.argv.slice(2);
if (args.includes('--freeze-live')) {
  const dirty = execFileSync('git', ['status', '--porcelain', '--', 'src'], { cwd: ROOT, encoding: 'utf8' }).trim();
  if (dirty) { console.error('✗ src/ has uncommitted changes — commit them (or stash) before freezing the live site'); process.exit(1); }
  const sha = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim();
  fs.writeFileSync(PIN, sha + '\n');
  console.log('live site pinned to ' + sha.slice(0, 7) + ' — edit src/, build with --staging; run --promote to release');
  process.exit(0);
}
if (args.includes('--promote')) {
  if (fs.existsSync(PIN)) fs.unlinkSync(PIN);
  write(false); write(true);
  process.exit(0);
}
if (args.includes('--check')) {
  let bad = 0;
  for (const staging of [false, true]) {
    const rel = staging ? 'staging/index.html' : 'index.html';
    const cur = fs.existsSync(path.join(ROOT, rel)) ? norm(fs.readFileSync(path.join(ROOT, rel), 'utf8')) : '';
    if (cur !== build(staging)) { bad++; console.error('✗ ' + rel + ' is out of date — run: node tools/build.js' + (staging ? ' --staging' : '')); }
    else console.log('✓ ' + rel + ' matches src/' + (!staging && liveCommit() ? ' @ ' + liveCommit().slice(0, 7) + ' (live pinned)' : ''));
  }
  process.exit(bad ? 1 : 0);
}
write(args.includes('--staging'));
