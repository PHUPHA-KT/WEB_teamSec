// ===== บัญชีทีม ↔ Google Sheet (sync สองทาง ผ่าน Apps Script ของชีต: tools/sheet-sync/Code.gs) =====
// เว็บเป็นคนกลาง: อ่าน "สถานะ" ของชีต เทียบกับฐาน (สถานะตอน sync ครั้งก่อน) แล้วรวม 3 ทาง
//   ชีตเปลี่ยนจากฐาน -> ใส่เข้า ledger   ·   เว็บเปลี่ยนจากฐาน -> เขียนลงชีต   ·   ชนช่องเดียวกัน -> เว็บชนะ
// สถานะ = map แบน key -> ค่า (ไม่มี id — จับคู่ด้วยเนื้อหา ชีตจึงเรียง/ลบ/เพิ่มแถวได้อิสระ)
//   cfg⇥start · sites (ลำดับเว็บ) · m⇥i⇥name|opening · r⇥เว็บ (สัดส่วน) · rt⇥เว็บ (ยอดรวมช่องเดียว)
//   f⇥i⇥name|amount|from|to|payer · s⇥เรื่อง · b⇥รอบ⇥เว็บ⇥เรื่อง · x⇥วันที่⇥ประเภท⇥รายละเอียด⇥เงิน⇥ออกก่อน⇥n · p⇥วันที่⇥สมาชิก⇥เงิน⇥หมายเหตุ⇥n
// ฐาน + URL เก็บใน ledger (id 'lg_sync') — เดินทางไปพร้อมข้อมูล เครื่องที่ข้อมูลยังไม่ล่าสุดจึงมีฐานเก่าคู่กัน ไม่ย้อนของคนอื่น
const LGS = '\t';
let lgSyncBusy = false;
let lgSyncStatus = '';
let lgSyncAt = 0;
let lgLastSent = '';     // สถานะที่เพิ่งเขียนลงชีต + rev ของชีตตอนนั้น (กันเขียนซ้ำวนเมื่อชีตเก็บบางค่าไม่ได้)
let lgLastRev = '';
let lgSyncHeld = 0;      // >0 = หยุด sync อยู่ เพราะชีตหายไปเท่านี้รายการในครั้งเดียว

function lgNum(v){ return Math.round((Number(v) || 0) * 100) / 100; }
function lgHash(s){
  let a = 5381, b = 52711;
  for(let i = 0; i < s.length; i++){ const c = s.charCodeAt(i); a = (a * 33 ^ c) >>> 0; b = (b * 31 + c) >>> 0; }
  return a.toString(36) + b.toString(36);
}
function lgSame(a, b){
  if(a === undefined || a === null || b === undefined || b === null) return (a === undefined || a === null) && (b === undefined || b === null);
  return typeof a === 'number' && typeof b === 'number' ? Math.abs(a - b) < 0.005 : String(a) === String(b);
}
// key ที่ to ต่างจาก from -> ค่าใหม่ (null = หายไป)
function lgDelta(from, to){
  const out = {};
  new Set(Object.keys(from).concat(Object.keys(to))).forEach(k=>{ if(!lgSame(from[k], to[k])) out[k] = to[k] === undefined ? null : to[k]; });
  return out;
}
// ชีตหายไปเกินครึ่งในครั้งเดียว (ลบทั้งตาราง / รัน setup ซ้ำ) -> จำนวนที่หาย · ปกติ = 0
function lgMassGone(base, sheet){
  const data = k => ['b', 'x', 'p', 'm', 'f'].indexOf(k.split(LGS)[0]) >= 0;
  const had = Object.keys(base).filter(data), gone = had.filter(k=>!(k in sheet)).length;
  return gone >= 10 && gone * 2 > had.length ? gone : 0;
}
function lgSyncCfg(){ return ledger.find(x=>x.id === 'lg_sync') || null; }
function lgFixedSorted(){ return lgKind('fixed').sort((a, b)=>a.id < b.id ? -1 : a.id > b.id ? 1 : 0); }

function lgToState(){
  const S = {}, start = lgCfg().start || '';
  const members = lgSorted('member'), sites = lgSorted('site');
  const mName = {}, sName = {}, siteOk = {};
  const put = (k, v)=>{ if(v !== '' && v !== undefined && v !== null) S[k] = v; };
  put('cfg' + LGS + 'start', start);
  S.sites = sites.map(s=>s.key).join(LGS);
  members.forEach((m, i)=>{ mName[m.id] = m.name; put(['m', i, 'name'].join(LGS), String(m.name)); S[['m', i, 'opening'].join(LGS)] = lgNum(m.opening); });
  sites.forEach(s=>{ siteOk[s.key] = true; S['r' + LGS + s.key] = String(Number(s.rate) || 0); if(s.total) S['rt' + LGS + s.key] = 1; });
  lgFixedSorted().forEach((f, i)=>{
    put(['f', i, 'name'].join(LGS), String(f.name || ''));
    S[['f', i, 'amount'].join(LGS)] = lgNum(f.amount);
    put(['f', i, 'from'].join(LGS), f.from); put(['f', i, 'to'].join(LGS), f.to);
    put(['f', i, 'payer'].join(LGS), f.payer ? mName[f.payer] : '');
  });
  lgKind('story').forEach(s=>{ sName[s.id] = s.name; S['s' + LGS + s.name] = 1; });
  lgKind('bal').slice().sort((a, b)=>a.month < b.month ? -1 : a.month > b.month ? 1 : 0).forEach(b=>{
    if(!siteOk[b.site] || (b.story && !(b.story in sName))) return;
    const month = b.month === LG_BASE || (start && b.month < start) ? LG_BASE : b.month;
    S[['b', month, b.site, b.story ? sName[b.story] : ''].join(LGS)] = lgNum(b.amount);
  });
  const seen = {};
  const count = c => { seen[c] = (seen[c] || 0) + 1; S[c + LGS + (seen[c] - 1)] = 1; };
  lgKind('exp').forEach(e=>count(['x', e.date, e.type, e.detail || '', lgNum(e.amount), e.payer ? mName[e.payer] || '' : ''].join(LGS)));
  lgKind('pay').forEach(p=>{ if(mName[p.member]) count(['p', p.date, mName[p.member], lgNum(p.amount), p.note || ''].join(LGS)); });
  const sorted = {};
  Object.keys(S).sort().forEach(k=>{ sorted[k] = S[k]; });
  return sorted;
}

// ใส่การเปลี่ยนแปลงจากชีตเข้า ledger — list: [[key, ค่าใหม่ | null]] · คืนจำนวนที่ใส่จริง
// รายการที่สร้างจากชีตใช้ id จาก hash ของ key: 2 เครื่องรับการแก้เดียวกันได้รายการเดียว
function lgApplyDelta(list){
  const rank = { cfg: 0, m: 1, r: 2, f: 3, s: 4, b: 5, x: 6, p: 7 };
  const at = new Date().toISOString(), by = 'Google Sheet';
  const members = lgSorted('member'), fixed = lgFixedSorted();
  // ชื่อก่อนเปลี่ยนก็ยังหาเจอ (ชีตเปลี่ยนชื่อที่ตั้งค่า แต่แถวเงินออกยังเป็นชื่อเดิม)
  const oldNames = {};
  members.forEach(m=>{ oldNames[m.name] = m.id; });
  const memberId = name => { const m = ledger.find(x=>x.kind === 'member' && x.name === name); return m ? m.id : oldNames[name] || ''; };
  const storyId = name => {
    let s = lgFindStory(name);
    if(!s){ s = { id: 'lgs_s' + lgHash(name), kind: 'story', name }; ledger.push(s); }
    return s.id;
  };
  const contentOf = x => x.kind === 'exp'
    ? ['x', x.date, x.type, x.detail || '', lgNum(x.amount), x.payer ? lgName(x.payer) : ''].join(LGS)
    : ['p', x.date, lgName(x.member), lgNum(x.amount), x.note || ''].join(LGS);
  let n = 0;
  list.slice().sort((a, b)=>{
    const pa = a[0].split(LGS), pb = b[0].split(LGS);
    return (rank[pa[0]] - rank[pb[0]]) || ((pb[2] === 'name') - (pa[2] === 'name'));
  }).forEach(([k, v])=>{
    const p = k.split(LGS), gone = v === null || v === undefined;
    if(p[0] === 'cfg' && p[1] === 'start' && !gone){
      let c = ledger.find(x=>x.kind === 'cfg');
      if(!c){ c = { id: 'lg_cfg', kind: 'cfg' }; ledger.push(c); }
      c.start = String(v); n++;
    } else if(p[0] === 'm'){
      const i = Number(p[1]);
      let m = members[i];
      if(p[2] === 'name'){
        if(!gone){
          if(m) m.name = String(v);
          else { m = { id: 'lgs_m' + i, kind: 'member', name: String(v), opening: 0, order: members.reduce((a, x)=>Math.max(a, (x.order || 0) + 1), 0) }; ledger.push(m); members[i] = m; }
          n++;
        } else if(m && !ledger.some(y=>(y.kind === 'pay' && y.member === m.id) || ((y.kind === 'exp' || y.kind === 'fixed') && y.payer === m.id))){
          ledger = ledger.filter(y=>y !== m); n++;
        }
      } else if(p[2] === 'opening' && m && !gone){ m.opening = Number(v) || 0; n++; }
    } else if(p[0] === 'r' && !gone){
      const s = ledger.find(x=>x.kind === 'site' && x.key === p[1]);
      if(s && !isNaN(parseFloat(v))){ s.rate = parseFloat(v); n++; }
    } else if(p[0] === 'f'){
      const i = Number(p[1]);
      let f = fixed[i];
      if(p[2] === 'name' && gone){ if(f){ ledger = ledger.filter(y=>y !== f); fixed[i] = null; n++; } return; }
      if(!f){
        if(p[2] !== 'name') return;
        f = { id: 'zf_' + i + '_' + lgHash(String(v)), kind: 'fixed', name: '', amount: 0, from: '', to: '', payer: '' };
        ledger.push(f); fixed[i] = f;
      }
      if(p[2] === 'amount') f.amount = gone ? 0 : Number(v) || 0;
      else if(p[2] === 'payer') f.payer = gone ? '' : memberId(String(v));
      else f[p[2]] = gone ? '' : String(v);
      n++;
    } else if(p[0] === 's'){
      if(!gone && !lgFindStory(p[1])){ storyId(p[1]); n++; }     // ลบเรื่องจากชีตไม่ได้ (ลบที่เว็บ)
    } else if(p[0] === 'b'){
      if(!ledger.some(x=>x.kind === 'site' && x.key === p[2])) return;
      const story = p[3] ? storyId(p[3]) : '';
      const start = lgCfg().start || '';
      const hit = ledger.filter(x=>x.kind === 'bal' && x.site === p[2] && (x.story || '') === story &&
        (p[1] === LG_BASE ? (x.month === LG_BASE || (start && x.month < start)) : x.month === p[1]));
      if(gone){ if(hit.length){ ledger = ledger.filter(x=>hit.indexOf(x) < 0); n++; } return; }
      if(hit.length){ hit.forEach(x=>{ x.amount = Number(v) || 0; x.at = at; x.by = by; }); }
      else ledger.push({ id: 'lgs_b' + lgHash(k), kind: 'bal', month: p[1], site: p[2], story, amount: Number(v) || 0, at, by });
      n++;
    } else if(p[0] === 'x' || p[0] === 'p'){
      const kind = p[0] === 'x' ? 'exp' : 'pay', content = p.slice(0, -1).join(LGS), id = 'lgs_' + p[0] + lgHash(k);
      if(gone){
        const same = ledger.filter(x=>x.kind === kind && contentOf(x) === content);
        if(same.length){ const last = same[same.length - 1]; ledger = ledger.filter(x=>x !== last); n++; }
      } else if(!ledger.some(x=>x.id === id)){
        if(kind === 'exp') ledger.push({ id, kind, date: p[1], type: p[2], detail: p[3], amount: Number(p[4]) || 0, payer: memberId(p[5]), at, by });
        else { const m = memberId(p[2]); if(!m) return; ledger.push({ id, kind, date: p[1], member: m, amount: Number(p[3]) || 0, note: p[4], at, by }); }
        n++;
      }
    }
  });
  return n;
}
// รวม 3 ทาง: ใส่สิ่งที่ชีตเปลี่ยนจากฐานเข้า ledger (เว้นช่องที่เว็บก็เปลี่ยน และของที่เว็บเป็นเจ้าของ)
function lgMergeFromSheet(base, sheet){
  const web = lgToState();
  const dS = lgDelta(base, sheet), dW = lgDelta(base, web);
  const todo = Object.keys(dS).filter(k=>!(k in dW) && k !== 'sites' && k.split(LGS)[0] !== 'rt' && !lgSame(web[k], dS[k]));
  return todo.length ? lgApplyDelta(todo.map(k=>[k, dS[k]])) : 0;
}

async function lgSheetCall(url, body){
  const res = await fetch(body ? url : url + (url.indexOf('?') < 0 ? '?' : '&') + 'op=state', body ? { method: 'POST', body: JSON.stringify(body) } : {});
  if(!res.ok) throw new Error('HTTP ' + res.status);
  const j = await res.json();
  if(!j || (!j.ok && !j.conflict)) throw new Error((j && j.error) || 'ชีตตอบผิดรูปแบบ');
  return j;
}
async function lgSyncNow(manual){
  const sc = lgSyncCfg();
  if(!sc || !sc.url || lgSyncBusy) return;
  lgSyncBusy = true;
  try{
    // ให้ข้อมูลในเครื่องล่าสุดก่อน (ฐานเดินทางมากับข้อมูล)
    await flushSaveNow();
    await pollOnce();
    const cur = lgRoundOf(todayDateStr());
    let applied = 0, wrote = false, held = 0;
    for(let attempt = 0; attempt < 3; attempt++){
      const got = await lgSheetCall(sc.url);
      let base = {};
      try{ base = sc.base ? JSON.parse(sc.base) : {}; }catch(e){}
      const gone = lgMassGone(base, got.state || {});
      if(gone){
        // ไม่ลบตามชีตเอง — ให้คนเลือกก่อน
        let pick = '';
        if(manual){
          if(await uiConfirm(`ข้อมูลในชีตหายไป ${gone} รายการในครั้งเดียว (เกินครึ่ง) — อาจมีคนลบผิด หรือรัน setup ซ้ำ\n\nตกลง = เขียนข้อมูลจากเว็บกลับลงชีต (แนะนำ)\nยกเลิก = ไปเลือกว่าจะลบในเว็บตามชีตไหม`, 'ชีตหายไปเยอะผิดปกติ')) pick = 'restore';
          else if(await uiConfirm(`ลบ ${gone} รายการนี้ออกจากเว็บตามชีต?\nลบแล้วย้อนไม่ได้`, 'ลบในเว็บตามชีต')) pick = 'accept';
        }
        if(!pick){ held = gone; break; }
        if(pick === 'restore'){ base = got.state || {}; lgLastSent = ''; }   // มองว่าชีตไม่ได้แก้อะไร -> เว็บเขียนทับกลับ
        else logActivity(`บัญชีทีม: ยืนยันลบ ${gone} รายการตาม Google Sheet`);
      }
      applied += lgMergeFromSheet(base, got.state || {});
      const web = lgToState(), webJson = JSON.stringify(web);
      const differs = Object.keys(lgDelta(got.state || {}, web)).length > 0 || got.cur !== cur;
      let nextBase = webJson;
      if(differs && !(webJson === lgLastSent && got.rev === lgLastRev)){
        const r = await lgSheetCall(sc.url, { op: 'write', state: web, rev: got.rev, cur });
        if(r.conflict) continue;      // มีคนแก้ชีตระหว่างทาง -> อ่านใหม่
        lgLastSent = webJson; lgLastRev = r.rev;
        nextBase = JSON.stringify(r.state || web);   // ฐาน = สิ่งที่ชีตเก็บได้จริง
        wrote = true;
      } else if(differs) nextBase = sc.base || webJson;
      if(got.url) sc.sheetUrl = got.url;
      if(sc.base !== nextBase || applied){
        sc.base = nextBase; sc.at = new Date().toISOString();
        if(applied) logActivity(`บัญชีทีม: รับ ${applied} รายการจาก Google Sheet`);
        persistData(false);
      }
      break;
    }
    lgSyncAt = Date.now();
    lgSyncHeld = held;
    if(held){
      lgSyncStatus = `⏸ หยุด sync — ข้อมูลในชีตหายไป ${held} รายการในครั้งเดียว · เว็บยังไม่ลบตาม · กด "Sync ตอนนี้" เพื่อเลือกว่าจะกู้ชีตหรือลบตาม`;
      lgSyncPaint();
      if(activeTab === 'ledger') showToast('หยุด sync กับ Google Sheet — ชีตหายไปเยอะผิดปกติ');
      return;
    }
    lgSyncStatus = '✓ sync ล่าสุด ' + new Date().toLocaleTimeString('th-TH') + (applied ? ` · รับจากชีต ${applied}` : '') + (wrote ? ' · เขียนลงชีตแล้ว' : '');
    if(applied && activeTab === 'ledger' && !isBusyEditing()) renderLedger();
    else lgSyncPaint();
    if(manual) showToast('Sync กับ Google Sheet แล้ว');
  }catch(e){
    lgSyncAt = Date.now();
    lgSyncStatus = '⚠ sync ไม่สำเร็จ — ' + (e.message || e);
    lgSyncPaint();
    if(manual) showToast(lgSyncStatus);
  }finally{ lgSyncBusy = false; }
}
function lgSyncPaint(){ const el = document.getElementById('lgSyncStatus'); if(el) el.textContent = lgSyncStatus; }
// มีอะไรในเว็บที่ยังไม่ลงชีต = sync เลย · เปิดแท็บบัญชีอยู่ = ถามชีตทุก 30 วิ
function lgSyncTick(){
  const sc = lgSyncCfg();
  if(!sc || !sc.url || lgSyncBusy || document.hidden || saveWaiter || saveTimer || saveInFlight) return;
  if(lgSyncHeld && Date.now() - lgSyncAt < 30000) return;    // หยุดอยู่ -> ถามชีตแค่ทุก 30 วิ
  const json = JSON.stringify(lgToState());
  const dirty = json !== sc.base && json !== lgLastSent;
  if(dirty) setTimeout(()=>{ const s = lgSyncCfg(); if(s && JSON.stringify(lgToState()) !== s.base) lgSyncNow(); }, Math.random() * 3000);
  else if(activeTab === 'ledger' && Date.now() - lgSyncAt > 30000) lgSyncNow();
}
setInterval(lgSyncTick, 5000);

async function lgSetSyncUrl(raw){
  const url = String(raw || '').trim();
  if(url && !/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(url)){ showToast('URL ต้องเป็นแบบ https://script.google.com/macros/s/…/exec'); renderLedger(); return; }
  let sc = lgSyncCfg();
  if(!sc){ sc = { id: 'lg_sync', kind: 'sync' }; ledger.push(sc); }
  if(sc.url === url) return;
  sc.url = url; sc.base = ''; sc.sheetUrl = '';
  lgLastSent = ''; lgLastRev = ''; lgSyncHeld = 0;
  logActivity(url ? 'บัญชีทีม: เชื่อม Google Sheet' : 'บัญชีทีม: เลิกเชื่อม Google Sheet');
  await persistData(false);
  renderLedger();
  if(url) lgSyncNow(true);
}
function lgSyncHtml(){
  const sc = lgSyncCfg() || {};
  return `<h3 class="lg-h">เชื่อม Google Sheet (sync สองทาง)</h3>
    <div class="lg-form">
      <input type="text" class="lg-input" style="flex:1;min-width:260px" placeholder="URL ของ web app (…/exec)" value="${esc(sc.url || '')}" onchange="lgSetSyncUrl(this.value)">
      ${sc.url ? `<button class="btn btn-ghost" onclick="lgSyncNow(true)">🔄 Sync ตอนนี้</button>` : ''}
      ${sc.sheetUrl ? `<a class="btn btn-ghost" href="${esc(sc.sheetUrl)}" target="_blank" rel="noopener">เปิดชีต ↗</a>` : ''}
    </div>
    <div class="coin-note"><span id="lgSyncStatus">${esc(lgSyncStatus || (sc.url ? 'เชื่อมแล้ว' : 'ยังไม่ได้เชื่อม'))}</span> · กรอกในชีต → เข้าเว็บภายใน ~30 วิ (ต้องมีคนเปิดแท็บบัญชีทีมอยู่) · กรอกในเว็บ → ลงชีตภายใน ~10 วิ · แก้ช่องเดียวกันพร้อมกัน = เว็บชนะ · ใครมี URL นี้อ่าน/แก้ชีตได้ อย่าแชร์</div>`;
}
