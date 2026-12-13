#!/usr/bin/env node
// ทดสอบส่วนที่เคยพังเงียบๆ (merge / รีเซ็ตรายสัปดาห์ / poll) — ไม่ต้องติดตั้งอะไร
//
//   node tools/test.js   เช็คว่า build จาก src/ ได้ไฟล์ตรงกับที่ commit + เทส staging/index.html และ index.html
//
// ดึงฟังก์ชันออกจาก <script> ของหน้าเว็บมารันใน vm (ไม่ต้องมีเบราว์เซอร์)

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
let failed = 0, passed = 0;
function ok(cond, name){ if(cond){ passed++; } else { failed++; console.log('  ✗ ' + name); } }
function eq(a, b, name){ ok(JSON.stringify(a) === JSON.stringify(b), name + '  (ได้ ' + JSON.stringify(a) + ' ต้องเป็น ' + JSON.stringify(b) + ')'); }

// ---- ดึงฟังก์ชันตามชื่อ (นับวงเล็บปีกกา ข้ามสตริง/คอมเมนต์) ----
function extract(src, name){
  const m = new RegExp('(?:async\\s+)?function\\s+' + name + '\\s*\\(').exec(src);
  if(!m) return null;
  let i = src.indexOf('{', m.index), depth = 0;
  for(; i < src.length; i++){
    const c = src[i];
    if(c === '/' && src[i+1] === '/'){ i = src.indexOf('\n', i); continue; }
    if(c === '/' && src[i+1] === '*'){ i = src.indexOf('*/', i) + 1; continue; }
    if(c === '"' || c === "'" || c === '`'){
      for(i++; i < src.length && src[i] !== c; i++){
        if(src[i] === '\\') i++;
        else if(c === '`' && src[i] === '$' && src[i+1] === '{'){   // ${ ... } ข้ามแบบนับปีกกา
          let d = 0;
          for(i++; i < src.length; i++){ if(src[i] === '{') d++; else if(src[i] === '}' && --d === 0) break; }
        }
      }
      continue;
    }
    if(c === '{') depth++;
    else if(c === '}' && --depth === 0) return src.slice(m.index, i + 1);
  }
  return null;
}
function constLine(src, name){ const m = new RegExp('^const ' + name + ' = .*$', 'm').exec(src); return m ? m[0] : ''; }

function load(file){
  const html = fs.readFileSync(path.join(ROOT, file), 'utf8').replace(/\r\n/g, '\n');
  const fns = ['mergeById','mergeField','isPlainObj','mergeItemFields','itemDays','isMultiDay','normalizeDays',
    'epKey','sortEpisodes','parseEpisodeInput','weekEpCount','weekEpTotal','codeSerial','sourceInfo','pruneTrash','resetNonPendingToPending','dayStatus','setDayStatus',
    'isDateType','monthDates','parseMonthDates','ymdOf','effDateOnly','effectiveNow','currentOccurrence','nextOccurrence','isDateToday','dateOccPassed','computeSplit','splitOrderFrom','isPaused','addDaysYmd','teamOf','setTeam','teamById','splitConf','shiftMonth','lgKind','lgSorted','lgCfg','lgRoundOf','lgCompute','lgPrev','lgBal','lgImportPlan','lgName','lgFindStory','lgNum','lgHash','lgSame','lgDelta','lgFixedSorted','lgToState','lgApplyDelta','lgMergeFromSheet','lgMassGone'];
  const code = [constLine(html,'DAY_ORDER'), constLine(html,'WEEKDAY_ONLY'), constLine(html,'TRASH_MAX'), constLine(html,'TRASH_KEEP_DAYS'), constLine(html,'MONTH_DAY'), constLine(html,'DAY_ROLLOVER_HOUR'), constLine(html,'SPLIT_LAST'), constLine(html,'SPLIT_ROTATE'), constLine(html,'LG_BASE'), constLine(html,'LGS')]
    .concat(fns.map(n => extract(html, n) || '')).join('\n');
  const SOURCE = /const SOURCE_ABBR = \{[\s\S]*?\n\};/.exec(html);
  const ctx = { trash: [], ledger: [], esc: s => s, URL };
  vm.createContext(ctx);
  vm.runInContext((SOURCE ? SOURCE[0].replace('const ', 'var ') : '') + '\n' + code + '\nthis.__fns = {' + fns.filter(n => extract(html, n)).join(',') + '};', ctx);
  return { html, ctx, F: ctx.__fns };
}

function suite(file, staging){
  if(!fs.existsSync(path.join(ROOT, file))) return;
  console.log('— ' + file);
  const { html, ctx, F } = load(file);
  // ทุก <script> ในหน้าต้อง parse ได้ (ตัวแปรซ้ำ / วงเล็บหาย = ทั้งหน้าพัง แต่เทสรายฟังก์ชันจับไม่ได้)
  for(const m of html.matchAll(/<script>([\s\S]*?)<\/script>/g)){
    try{ new vm.Script(m[1]); passed++; }
    catch(e){ failed++; console.log('  ✗ syntax error ในหน้า: ' + e.message); }
  }

  // mergeById: เพิ่ม/แก้/ลบ จาก 2 ฝั่ง
  const A = {id:'a', v:1}, B = {id:'b', v:1};
  eq(F.mergeById([A],[A,B],[A]).map(x=>x.id), ['a','b'], 'merge: เราเพิ่ม');
  eq(F.mergeById([A,B],[A],[A,B]).map(x=>x.id), ['a'], 'merge: เราลบ');
  eq(F.mergeById([A],[A],[A,{...B}]).map(x=>x.id), ['a','b'], 'merge: เขาเพิ่ม');
  eq(F.mergeById([A],[{id:'a',v:2}],[A])[0].v, 2, 'merge: เราแก้');
  eq(F.mergeById([A],[A],[{id:'a',v:3}])[0].v, 3, 'merge: เขาแก้');
  // ถังขยะ: ไม่มี id ใช้ trashId (บั๊ก 3 ต.ค.)
  const t1 = {trashId:'t1'}, t2 = {trashId:'t2'}, t3 = {trashId:'t3'};
  eq(F.mergeById([t1],[t1,t2],[t1,t3]).map(x=>x.trashId), ['t1','t2','t3'], 'merge: ถังขยะไม่ยุบเหลือชิ้นเดียว');
  // ทีละช่อง
  if(F.mergeField){
    const base = {id:'x', status:'pending', pendingEpisodes:[3,4]};
    const m = F.mergeById([base],[{...base,status:'done'}],[{...base,pendingEpisodes:[3,4,5]}])[0];
    eq([m.status, m.pendingEpisodes], ['done',[3,4,5]], 'merge: คนละช่องได้ทั้งคู่');
    eq(F.mergeField([3,4],[4],[3,4,5]), [4,5], 'mergeField: ลบ+เพิ่มตอน');
  }
  // ตอน
  eq(F.parseEpisodeInput('12, 9.5, พิเศษ\n3 4, 0'), [12, 9.5, 'พิเศษ', 3, 4], 'parseEpisodeInput');
  // หลายวัน + ตอน/สัปดาห์
  if(F.weekEpCount){
    eq([F.weekEpCount({day:'จันทร์'}), F.weekEpCount({day:'ไม่ระบุวัน'}), F.weekEpCount({day:'จบแล้ว'}), F.weekEpCount({days:['จันทร์','พุธ','ศุกร์']})], [1,1,0,3], 'weekEpCount');
  }
  // รีเซ็ตรายสัปดาห์: ทำแล้ว/งด/เลื่อน -> ยังไม่ทำ, ค้างไม่แตะ
  const items = [{status:'done'},{status:'skipped'},{status:'pending', pendingSinceDate:'2026-09-01'},{days:['จันทร์','อังคาร'], statusByDay:{'จันทร์':'done'}, status:'pending'}];
  F.resetNonPendingToPending(items);
  eq(items.map(x=>x.status), ['pending','pending','pending','pending'], 'reset: สถานะ');
  eq(items[2].pendingSinceDate, '2026-09-01', 'reset: ไม่แตะเรื่องค้าง');
  eq(items[3].statusByDay, {}, 'reset: หลายวันล้างทุกวัน');
  // รหัส
  // ตามวันที่ของเดือน (เทียบกับวันที่สมมติ)
  if(F.currentOccurrence){
    const at = (y,m,d,h) => { ctx.effectiveNow = () => { const x = new Date(y, m-1, d, h||12); x.setHours(x.getHours() - 20); return x; }; };
    const it = { days:['ตามวันที่'], monthDates:[8,18,28] };
    at(2026,10,19); eq([F.currentOccurrence(it), F.nextOccurrence(it)], ['2026-10-18','2026-10-28'], 'monthDates: รอบปัจจุบัน/ถัดไป');
    at(2026,10,5);  eq(F.currentOccurrence(it), '2026-09-28', 'monthDates: ต้นเดือน = รอบเดือนก่อน');
    at(2026,10,18,19); eq(F.currentOccurrence(it), '2026-10-08', 'monthDates: ก่อน 2 ทุ่มยังไม่ถึงรอบ');
    at(2026,10,18,21); eq(F.currentOccurrence(it), '2026-10-18', 'monthDates: หลัง 2 ทุ่มถึงรอบ');
    at(2026,11,15); eq(F.currentOccurrence({ days:['ตามวันที่'], monthDates:[31] }), '2026-10-31', 'monthDates: ข้ามเดือนที่ไม่มีวันที่ 31');
    eq(F.parseMonthDates('8 18, 28x 40 0 8'), [8,18,28], 'parseMonthDates');
    at(2026,10,19);
    const st = { days:['ตามวันที่'], monthDates:[8,18,28], status:'pending' };
    F.setDayStatus(st, 'ตามวันที่', 'done');
    eq([F.dayStatus(st,'ตามวันที่'), Object.keys(st.dateStatus)], ['done',['2026-10-18']], 'monthDates: สถานะต่อรอบ');
    at(2026,10,29); eq(F.dayStatus(st,'ตามวันที่'), 'pending', 'monthDates: รอบใหม่ = ยังไม่ทำ');
    const rs = [ { days:['ตามวันที่'], monthDates:[8], status:'done', dateStatus:{'2026-10-08':'done'} } ];
    F.resetNonPendingToPending(rs); eq(rs[0].dateStatus, {'2026-10-08':'done'}, 'monthDates: รีเซ็ตวันจันทร์ไม่แตะ');
    at(2026,10,30);   // 12:00 = ยังนับเป็นวันที่ 29 -> รอบ 28 ผ่านแล้ว
    eq([F.dateOccPassed({ ...it, monthDatesSince:'2026-10-29' }), F.dateOccPassed({ ...it, monthDatesSince:'2026-10-01' })], [false, true], 'monthDates: ไม่เตือนย้อนก่อนวันตั้ง');
  }
  // แบ่งตอน: ตรงกับตัวอย่าง 3 แบบที่ทีมทำมือ
  if(F.computeSplit){
    const ex1 = F.computeSplit(0, 21, ['บิ๊ก','ยูตะ','เหนือ','น๊อต']);
    eq(ex1, { 'บิ๊ก':[0,4,8,12,16,20], 'ยูตะ':[1,5,9,13,17,21], 'เหนือ':[2,6,10,14,18], 'น๊อต':[3,7,11,15,19] }, 'split: ตอน 0–21');
    eq(F.computeSplit(1, 8, ['ยูตะ','บิ๊ก','เหนือ','น๊อต']), { 'ยูตะ':[1,5], 'บิ๊ก':[2,6], 'เหนือ':[3,7], 'น๊อต':[4,8] }, 'split: ตอน 1–8');
    eq(F.computeSplit(0, 8, ['บิ๊ก','ยูตะ','เหนือ','น๊อต'])['บิ๊ก'], [0,4,8], 'split: ตอน 0–8');
    // splitOrderFrom(first, rotate, last) ตั้งแต่มีหลายทีม (เว็บหลักที่ล็อกไว้อาจยังเป็นแบบเดิม splitOrderFrom(first))
    const so = i => F.splitOrderFrom.length >= 3 ? F.splitOrderFrom(i, ['บิ๊ก','ยูตะ','เหนือ'], 'น๊อต') : F.splitOrderFrom(i);
    eq([0,1,2,3].map(i=>so(i).join(',')), ['บิ๊ก,ยูตะ,เหนือ,น๊อต','ยูตะ,เหนือ,บิ๊ก,น๊อต','เหนือ,บิ๊ก,ยูตะ,น๊อต','บิ๊ก,ยูตะ,เหนือ,น๊อต'], 'split: วนคนได้เยอะ / น๊อตท้ายเสมอ');
    for(let n = 1; n <= 30; n++){
      const m = F.computeSplit(1, n, so(n % 3)); const c = Object.values(m).map(a=>a.length);
      if(!(m['น๊อต'].length === Math.min(...c) && Math.max(...c) - Math.min(...c) <= 1)){ eq(c, 'balanced', 'split: น๊อตน้อยสุด n=' + n); break; }
    }
  }
  // ทีม: ไม่มี team = ทีม1 · ทีม1 ไม่เก็บ team · ลำดับแบ่งตอนของทีม (คนท้ายคงที่ / สมาชิกใหม่ต่อท้าย / ไม่มีคนท้าย)
  if(F.teamOf && F.splitConf){
    eq([F.teamOf({}), F.teamOf({team:2}), F.teamOf({team:'3'}), F.teamOf(null)], [1,2,3,1], 'team: teamOf');
    const a = {team:2}; F.setTeam(a, 1); const b = {}; F.setTeam(b, 3);
    eq([a, b], [{}, {team:3}], 'team: setTeam ทีม1 = ลบ field');
    ctx.teams = [{ id:1, name:'ทีม1', members:['เหนือ','บิ๊ก','ยูตะ','น๊อต','ใหม่'], splitRotate:['บิ๊ก','ยูตะ','เหนือ'], splitLast:'น๊อต' },
                 { id:2, name:'ทีม2', members:['ก','ข'] }];
    eq(F.splitConf(1), { rotate:['บิ๊ก','ยูตะ','เหนือ','ใหม่'], last:'น๊อต' }, 'team: splitConf ทีม1 + สมาชิกใหม่ต่อท้าย');
    eq(F.splitConf(2), { rotate:['ก','ข'], last:'' }, 'team: splitConf ทีมที่ไม่มีคนท้าย');
    eq(F.splitConf(9), { rotate:[], last:'' }, 'team: splitConf ทีมที่ไม่มี');
    eq([0,1,2].map(i=>F.splitOrderFrom(i, ['ก','ข'], '').join(',')), ['ก,ข','ข,ก','ก,ข'], 'team: splitOrderFrom ไม่มีคนท้าย');
  }
  // พักชั่วคราว: ก่อนวันกลับ = พัก, ถึงวันกลับ (หลัง 2 ทุ่มคืนก่อน) = ปกติ, ไม่นับตอน/สัปดาห์
  if(F.isPaused){
    const at = (y,m,d,h) => { ctx.effectiveNow = () => { const x = new Date(y, m-1, d, h||12); x.setHours(x.getHours() - 20); return x; }; };
    const p = { day:'พุธ', pauseUntil:'2026-10-21' };
    at(2026,10,15); eq([F.isPaused(p), F.weekEpCount(p)], [true, 0], 'pause: ระหว่างพัก');
    at(2026,10,21,19); eq(F.isPaused(p), true, 'pause: วันกลับก่อน 2 ทุ่ม ยังนับเป็นวันก่อน = ยังพัก');
    at(2026,10,21,21); eq([F.isPaused(p), F.weekEpCount(p)], [false, 1], 'pause: วันกลับหลัง 2 ทุ่ม = กลับมาแล้ว');
    eq([F.isPaused({ day:'พุธ' }), F.addDaysYmd('2026-10-28', 7)], [false, '2026-11-04'], 'pause: ไม่ตั้ง / บวกวันข้ามเดือน');
  }
  if(F.codeSerial) eq(['7-18-51-x','18-27','5-11-1','งาน 46 ตอน'].map(F.codeSerial), [51,27,null,null], 'codeSerial');
  if(F.sourceInfo) eq([F.sourceInfo('https://www.lezhin.com/x').abbr, F.sourceInfo('https://a.co.kr/').abbr, F.sourceInfo('bad')], ['LZ','a',null], 'sourceInfo');

  // บัญชีทีม: รอบตัดวันที่ 25 · รายได้ = ส่วนต่างยอดสะสม × สัดส่วน · หารทุกคน · คนออกก่อนได้คืนเต็ม
  if(F.lgCompute){
    const near = (a, b) => Math.abs(a - b) < 1e-6;
    eq(['2026-11-25','2026-11-26','2026-12-31','2026-12-01'].map(F.lgRoundOf), ['2026-11','2026-12','2027-01','2026-12'], 'ledger: รอบของวันที่');
    ctx.ledger = [
      { id:'c', kind:'cfg', start:'2026-11' },
      { id:'m1', kind:'member', name:'ก', opening:-100, order:0 }, { id:'m2', kind:'member', name:'ข', opening:0, order:1 },
      { id:'s1', kind:'site', key:'RR', name:'ReadRealm (RR)', rate:0.5, order:0 }, { id:'s2', kind:'site', key:'DT', name:'Ducktoon', rate:1, total:true, order:1 },
      { id:'st', kind:'story', name:'เรื่อง A' },
      { id:'b0', kind:'bal', month:'0000-00', site:'RR', story:'st', amount:1000 },
      { id:'b2', kind:'bal', month:'2026-12', site:'RR', story:'st', amount:3000 },     // ข้ามรอบ 11 -> ส่วนต่างทั้งหมดมาลงรอบ 12
      { id:'b3', kind:'bal', month:'0000-00', site:'DT', story:'', amount:500 },
      { id:'b4', kind:'bal', month:'2026-11', site:'DT', story:'', amount:700 },
      { id:'x1', kind:'exp', date:'2026-11-26', type:'ค่าโฆษณา Facebook', amount:300, payer:'' },   // 26 พ.ย. = รอบ 12
      { id:'x2', kind:'exp', date:'2026-12-10', type:'ค่าตอน', amount:100, payer:'m1' },
      { id:'f1', kind:'fixed', name:'เซิร์ฟ', amount:50, from:'2026-12', to:'' },
      { id:'p1', kind:'pay', date:'2026-12-12', member:'m2', amount:40 },
    ];
    const C = F.lgCompute('2026-12'), r11 = C.R['2026-11'], r12 = C.R['2026-12'];
    eq(C.rounds, ['2026-11','2026-12'], 'ledger: รายการรอบ');
    ok(near(r11.income, 200) && r11.missing.length === 1 && near(r11.net, 200) && near(r11.share, 100), 'ledger: รอบ 11 (Ducktoon 200 · RR ยังไม่กรอก)');
    ok(near(r12.income, 1000) && near(r12.sites.RR, 1000) && near(r12.stories.st.RR, 1000), 'ledger: รอบ 12 รายได้ = (3000−1000)×0.5');
    ok(near(r12.exp['ค่าโฆษณา Facebook'], 300) && near(r12.fixed, 50) && near(r12.expTotal, 450) && near(r12.net, 550) && near(r12.share, 275), 'ledger: รอบ 12 ค่าใช้จ่าย + Fixed + หาร 2');
    ok(near(C.people[0].balance, -100 + 375 + 100) && near(C.people[1].balance, 375 - 40), 'ledger: คงเหลือ = ยกมา + ส่วนแบ่ง + คืนที่ออกก่อน − โอนแล้ว');
    ok(near(F.lgPrev('RR','st','2026-12'), 1000) && F.lgBal('RR','st','2026-11') === null, 'ledger: ยอดรอบก่อนข้ามรอบที่ไม่ได้กรอก');
    const plan = F.lgImportPlan([['x'], ['เรื่อง','RR','ducktoon','ได้รอบนี้ RR'], ['(ยอดรวมเว็บ DT)','',900,''], ['เรื่อง A','3,500.50','',5], ['เรื่อง B','','','']], C.sites);
    eq(plan, [{ site:'DT', name:'', amount:900 }, { site:'RR', name:'เรื่อง A', amount:3500.5 }], 'ledger: อ่านไฟล์นำเข้ายอด');
    // sync กับ Google Sheet: รวม 3 ทางจากสถานะแบน
    if(F.lgMergeFromSheet){
      const T = '\t', st = () => JSON.parse(JSON.stringify(F.lgToState()));
      const base = st();
      eq([base['b\t2026-12\tRR\tเรื่อง A'], base['b\t0000-00\tDT\t'], base['x\t2026-12-10\tค่าตอน\t\t100\tก\t0'], base['p\t2026-12-12\tข\t40\t\t0'], base['r\tRR'], base.sites],
        [3000, 500, 1, 1, '0.5', 'RR\tDT'], 'sync: สถานะแบนจาก ledger');
      const sheet = Object.assign({}, base);
      sheet['b\t2026-12\tRR\tเรื่อง A'] = 3500;                       // ชีตแก้ยอด
      sheet['b\t2026-12\tRR\tเรื่องใหม่'] = 70; sheet['s\tเรื่องใหม่'] = 1;   // ชีตเพิ่มเรื่อง
      delete sheet['x\t2026-12-10\tค่าตอน\t\t100\tก\t0'];              // ชีตลบค่าใช้จ่าย
      sheet['x\t2026-12-11\tค่าโฆษณา TikTok\tบูสต์\t250\tข\t0'] = 1;    // ชีตเพิ่มค่าใช้จ่าย (ข ออกก่อน)
      sheet['m\t1\tname'] = 'ขอ';                                     // ชีตเปลี่ยนชื่อสมาชิก
      sheet['m\t0\topening'] = -999;                                  // ชนกับเว็บ -> เว็บชนะ
      ctx.ledger.find(x=>x.id==='m1').opening = -50;                     // เว็บแก้ช่องเดียวกัน
      ctx.ledger.push({ id:'x9', kind:'exp', date:'2026-12-05', type:'ค่าใช้จ่ายอื่น', amount:10, payer:'' });   // เว็บเพิ่ม
      const n = F.lgMergeFromSheet(base, sheet), after = st();
      ok(n === 6, 'sync: จำนวนที่รับจากชีต (ได้ ' + n + ')');
      eq([after['b\t2026-12\tRR\tเรื่อง A'], after['b\t2026-12\tRR\tเรื่องใหม่'], after['x\t2026-12-10\tค่าตอน\t\t100\tก\t0'], after['x\t2026-12-11\tค่าโฆษณา TikTok\tบูสต์\t250\tขอ\t0'], after['m\t0\topening'], after['x\t2026-12-05\tค่าใช้จ่ายอื่น\t\t10\t\t0'], after['p\t2026-12-12\tขอ\t40\t\t0']],
        [3500, 70, undefined, 1, -50, 1, 1], 'sync: รับการแก้จากชีต · เว็บชนะช่องที่ชน · ของเว็บยังอยู่');
      ok(ctx.ledger.find(x=>x.kind==='exp' && x.type==='ค่าโฆษณา TikTok').payer === 'm2', 'sync: ชื่อคนออกก่อน -> id สมาชิก');
      eq(F.lgMergeFromSheet(after, after), 0, 'sync: ไม่มีอะไรเปลี่ยน = ไม่แตะ');
      const before = ctx.ledger.length;
      F.lgMergeFromSheet(base, sheet);      // เครื่องอื่นรับการแก้เดียวกันซ้ำ -> ไม่งอกรายการซ้ำ
      eq(ctx.ledger.length, before, 'sync: รับซ้ำไม่เพิ่มรายการ');
      const big = {}; for(let i = 0; i < 30; i++) big['b\t2026-12\tRR\tเรื่อง ' + i] = i;
      const few = Object.assign({}, big); for(let i = 0; i < 9; i++) delete few['b\t2026-12\tRR\tเรื่อง ' + i];
      eq([F.lgMassGone(big, { sites: 'RR' }), F.lgMassGone(big, few), F.lgMassGone(big, big), F.lgMassGone({}, {})], [30, 0, 0, 0], 'sync: ชีตหายเกินครึ่ง = หยุดถามก่อน · ลบไม่กี่แถว = ปกติ');
    }
    ctx.ledger = [];
  }

  // ---- โครงสร้างที่ต้องไม่ถอยกลับ (เช็คจากโค้ด) ----
  const loadAll = extract(html, 'loadAll') || '';
  const pollOnce = extract(html, 'pollOnce') || '';
  // ตัวแก้ที่รวมเข้าเว็บหลักแล้ว — ต้องมีทั้ง 2 เว็บ
  ok(loadAll.indexOf('snapshotAll()') > -1 && loadAll.indexOf('snapshotAll()') < loadAll.indexOf('resetNonPendingToPending('),
     'A1: loadAll ต้อง snapshot ก่อนรีเซ็ต (ไม่งั้นรีเซ็ตถูกย้อน)');
  ok(pollOnce.includes('maybeWeeklyReset()'), 'A6: pollOnce ต้องเช็ครีเซ็ตรายสัปดาห์');
  const afterAwait = pollOnce.slice(pollOnce.indexOf("storage.get('appdata'"));
  ok(/saveWaiter \|\| saveTimer \|\| saveInFlight/.test(afterAwait), 'A2: pollOnce ต้องเช็คงานรอเซฟอีกรอบหลังรอ remote');
  ok(afterAwait.includes('mergeById('), 'A2: pollOnce ต้อง merge กับงานในเครื่อง');
  const save = extract(html, 'persistDataNow') || '';
  ok(html.includes(".eq('updated_at', hit.updated_at)"), 'A3: shim ต้องเขียนแบบเช็ค updated_at');
  ok(save.includes('setIfUnchanged(') && /attempt < 3/.test(save), 'A3: เซฟต้องเช็คเวอร์ชันและวนอ่านใหม่เมื่อชน (มีทางออกหลัง 3 รอบ)');
  // รับข้อมูลเครื่องอื่นต้องคงตัวรายการเดิม — ไม่งั้นการแก้ระหว่างกล่องเปิด (✎ ตอนล่าสุด ฯลฯ) หายเงียบ
  ok(!pollOnce.includes('setColl(k, remote[k])') && pollOnce.includes('applyCollKeepRefs(') && save.includes('applyCollKeepRefs('), 'poll/save ต้องอัปเดตรายการเดิมในที่ (applyCollKeepRefs)');
  // ฟังก์ชันระดับบนชื่อซ้ำ = ตัวหลังทับตัวแรกเงียบๆ (เคยเจอ monthKeyOf ซ้ำ 2 ที่)
  { const seen = new Set(), dup = new Set();
    for(const m of html.matchAll(/^(?:async )?function ([A-Za-z0-9_$]+)\s*\(/gm)){ if(seen.has(m[1])) dup.add(m[1]); seen.add(m[1]); }
    ok(!dup.size, 'ห้ามมีฟังก์ชันระดับบนชื่อซ้ำ: ' + [...dup].join(', ')); }
  if(staging) ok(html.includes("const STAGING_KEY_PREFIX = 'stg_'"), 'เว็บทดลองต้องใช้ key stg_');
  else ok(!html.includes('STAGING_KEY_PREFIX'), 'เว็บหลักต้องไม่มี key stg_');
}

// ---- build จาก src/ ตรงกับไฟล์ที่ commit ----
try{ execFileSync(process.execPath, [path.join(__dirname, 'build.js'), '--check'], { stdio: 'pipe' }); passed += 2; }
catch(e){ failed++; console.log('  ✗ build ไม่ตรงกับไฟล์ที่มีอยู่: ' + String(e.stderr || e.stdout || e.message).trim()); }

suite('staging/index.html', true);
suite('index.html', false);
console.log((failed ? '✗ ' : '✓ ') + passed + ' ผ่าน' + (failed ? ', ' + failed + ' ไม่ผ่าน' : ''));
process.exit(failed ? 1 : 0);
