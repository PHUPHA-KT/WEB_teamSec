// ===== บัญชีทีม: รายได้จากเว็บ − ค่าโฆ / Fixed / ค่าตอน ÷ จำนวนคน =====
// มาแทนชีต "บัญชีรายรับ ระบบใหม่" — รอบ 'YYYY-MM' = ตัดยอดวันที่ 25 ของเดือนนั้น (ค่าใช้จ่ายลงวันที่ 26 เดือนก่อน → 25 เดือนนั้น)
// ledger = รายการหลายชนิดใน collection เดียว แยกด้วย kind (merge ทีละรายการเหมือน collection อื่น)
//   cfg    { start }                                 รอบแรกของระบบ
//   member { name, opening, order }                  สมาชิกที่หาร · opening = ยอดยกมา
//   site   { key, name, rate, total, order }         rate = สัดส่วนที่เราได้หลังเว็บหัก · total = กรอกยอดรวมทั้งเว็บช่องเดียว
//   story  { name }
//   bal    { month, site, story, amount }            ยอดสะสมล่าสุดที่เว็บแสดง ณ รอบนั้น (LG_BASE = ฐานก่อนเริ่มระบบ)
//   exp    { date, type, detail, amount, payer }     ค่าใช้จ่ายที่หารทุกคน · payer = สมาชิกที่ออกเงินก่อน (ได้คืนเต็มจำนวน)
//   fixed  { name, amount, from, to, payer }         จ่ายทุกเดือน from..to ('YYYY-MM', to ว่าง = ยังจ่ายอยู่)
//   pay    { date, member, amount, note }            เงินที่โอนถึงมือสมาชิกจริง
//   sync   { url, base, sheetUrl }                   เชื่อม Google Sheet (ดู 42-ledger-sync.js)
const LG_BASE = '0000-00';
const LG_TYPES = ['ค่าโฆษณา Facebook', 'ค่าโฆษณา TikTok', 'ค่าทำคลิป/ตัดต่อ TikTok', 'ค่าตอน', 'ค่าใช้จ่ายอื่น'];
let lgMonth = '';            // รอบที่ดูอยู่
let lgView = 'sum';          // sum | input | out | history | settings
let lgSearch = '';
let lgOnlyMissing = false;
let lgOutAll = false;        // เงินออก: ดูทุกรอบ

function lgKind(k){ return ledger.filter(x=>x.kind === k); }
function lgSorted(k){ return lgKind(k).sort((a, b)=>((a.order || 0) - (b.order || 0)) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)); }
function lgCfg(){ return ledger.find(x=>x.kind === 'cfg') || {}; }
// วันที่ 'YYYY-MM-DD' -> รอบที่นับ (หลังวันที่ 25 = รอบเดือนถัดไป)
function lgRoundOf(date){
  const p = String(date || '').split('-').map(Number);
  if(!p[0] || !p[1]) return '';
  const m = p[0] + '-' + String(p[1]).padStart(2, '0');
  return p[2] > 25 ? shiftMonth(m, 1) : m;
}
function lgMoney(n){
  const v = Math.round((Number(n) || 0) * 100) / 100;
  return (v < 0 ? '−' : '') + Math.abs(v).toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
function lgName(id){ const m = ledger.find(x=>x.id === id); return m ? m.name : '(ลบแล้ว)'; }

// คำนวณทั้งบัญชี: ทุกรอบตั้งแต่รอบแรก ถึงรอบปัจจุบัน (หรือรอบสุดท้ายที่มีข้อมูล)
function lgCompute(nowRound){
  const members = lgSorted('member'), sites = lgSorted('site'), fixed = lgKind('fixed');
  const n = members.length || 1;
  const cur = nowRound || lgRoundOf(todayDateStr());
  const start = lgCfg().start || cur;
  let end = cur;
  ledger.forEach(x=>{
    const m = x.kind === 'bal' ? x.month : x.kind === 'exp' ? lgRoundOf(x.date) : '';
    if(m && m !== LG_BASE && m > end) end = m;
  });
  const rounds = [];
  for(let m = start; m <= end && rounds.length < 240; m = shiftMonth(m, 1)) rounds.push(m);
  const R = {};
  rounds.forEach(m=>{ R[m] = { month: m, sites: {}, stories: {}, income: 0, exp: {}, fixed: 0, fixedItems: [], refund: {}, expTotal: 0, net: 0, share: 0, missing: [], lower: [] }; });

  // รายได้ของรอบ = (ยอดสะสมรอบนี้ − ยอดสะสมครั้งล่าสุดก่อนหน้า) × สัดส่วนที่เราได้
  // รอบที่ข้ามไม่ได้กรอก = 0 บาท แล้วรอบถัดไปที่กรอกจะได้ส่วนต่างทั้งหมดเอง (ยอดไม่หาย)
  const rate = {};
  sites.forEach(s=>{ rate[s.key] = Number(s.rate) || 0; });
  const series = {};
  lgKind('bal').forEach(b=>{ const k = b.site + '|' + (b.story || ''); (series[k] = series[k] || []).push(b); });
  Object.keys(series).forEach(k=>{
    const site = k.split('|')[0], story = k.split('|')[1];
    if(!(site in rate)) return;
    const list = series[k].sort((a, b)=>a.month < b.month ? -1 : a.month > b.month ? 1 : 0);
    const at = {};
    list.forEach(b=>{ at[b.month] = b; });
    let prev = 0;
    const months = [...new Set(list.map(b=>b.month).concat(rounds))].sort();
    months.forEach(m=>{
      const b = at[m], r = R[m];
      if(!b){ if(r && prev) r.missing.push(k); return; }
      const amt = Number(b.amount) || 0;
      if(r){
        const earned = (amt - prev) * rate[site];
        r.sites[site] = (r.sites[site] || 0) + earned;
        if(story) (r.stories[story] = r.stories[story] || {})[site] = earned;
        r.income += earned;
        if(amt < prev) r.lower.push(k);
      }
      prev = amt;
    });
  });

  lgKind('exp').forEach(e=>{
    const r = R[lgRoundOf(e.date)];
    if(!r) return;
    const a = Number(e.amount) || 0;
    r.exp[e.type] = (r.exp[e.type] || 0) + a;
    if(e.payer) r.refund[e.payer] = (r.refund[e.payer] || 0) + a;
  });
  rounds.forEach(m=>{
    const r = R[m];
    fixed.forEach(f=>{
      if(!f.from || f.from > m || (f.to && m > f.to)) return;
      const a = Number(f.amount) || 0;
      r.fixed += a; r.fixedItems.push(f);
      if(f.payer) r.refund[f.payer] = (r.refund[f.payer] || 0) + a;
    });
    r.expTotal = Object.keys(r.exp).reduce((s, t)=>s + r.exp[t], 0) + r.fixed;
    r.net = r.income - r.expTotal;
    r.share = r.net / n;
  });

  const paid = {};
  lgKind('pay').forEach(p=>{ paid[p.member] = (paid[p.member] || 0) + (Number(p.amount) || 0); });
  const shareSum = rounds.reduce((s, m)=>s + R[m].share, 0);
  const people = members.map(mb=>{
    const refund = rounds.reduce((s, m)=>s + (R[m].refund[mb.id] || 0), 0);
    const opening = Number(mb.opening) || 0, p = paid[mb.id] || 0;
    return { id: mb.id, name: mb.name, opening, share: shareSum, refund, paid: p, balance: opening + shareSum + refund - p };
  });
  return { rounds, R, people, n, members, sites, cur };
}
// ยอดสะสมครั้งล่าสุดก่อนรอบ month ของ (เว็บ, เรื่อง)
function lgPrev(site, story, month){
  let best = null;
  ledger.forEach(b=>{
    if(b.kind === 'bal' && b.site === site && (b.story || '') === (story || '') && b.month < month && (!best || b.month > best.month)) best = b;
  });
  return best ? Number(best.amount) || 0 : 0;
}
function lgBal(site, story, month){
  return ledger.find(b=>b.kind === 'bal' && b.site === site && (b.story || '') === (story || '') && b.month === month) || null;
}

// ---------- หน้าจอ ----------
function lgRoundLabel(m){
  if(m === LG_BASE) return 'ฐานเริ่มต้น';
  return 'รอบ 25 ' + monthThaiLabel(m);
}
function lgRangeLabel(m){
  const TH = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
  const a = Number(shiftMonth(m, -1).split('-')[1]), b = Number(m.split('-')[1]);
  return `26 ${TH[a - 1]} – 25 ${TH[b - 1]}`;
}
function lgCell(n, strong){
  const v = Math.round((Number(n) || 0) * 100) / 100;
  return `<td class="${v < 0 ? 'coin-warn' : strong ? 'inc-profit' : ''}">${v ? lgMoney(v) : '-'}</td>`;
}
function lgOptions(list, sel, blank){
  return (blank === undefined ? '' : `<option value="">${esc(blank)}</option>`) +
    list.map(x=>`<option value="${esc(x.id)}"${x.id === sel ? ' selected' : ''}>${esc(x.name)}</option>`).join('');
}

function renderLedger(){
  const el = document.getElementById('mainContent');
  if(!lgKind('member').length && !lgKind('site').length){
    el.innerHTML = `<div class="empty-state"><div style="font-size:15px;font-weight:700;margin-bottom:6px;">ยังไม่ได้ตั้งบัญชีทีม</div>
      <div style="margin-bottom:14px;">สร้างค่าเริ่มต้น: สมาชิก 5 คน (น๊อต เฟรม อิท คิม กาย) · 5 เว็บ (RR RT Chaply Kairew Ducktoon) · ค่า Fixed · รอบแรก 25 พ.ย. 69<br>แก้ทีหลังได้ทั้งหมดที่ "ตั้งค่า"</div>
      <button class="btn btn-primary" onclick="lgInit()">เริ่มใช้บัญชีทีม</button></div>`;
    return;
  }
  const C = lgCompute();
  if(!lgMonth) lgMonth = C.cur;
  const views = [['sum', 'สรุป'], ['input', 'กรอกยอดเว็บ'], ['out', 'เงินออก / โอน'], ['history', 'ยอดรายเดือน'], ['settings', 'ตั้งค่า']];
  const r = C.R[lgMonth];
  const warn = r ? r.missing.length + r.lower.length : 0;
  const bar = `<div class="toolbar">
      ${views.map(v=>`<div class="filter-chip ${lgView === v[0] ? 'active' : ''}" onclick="lgView='${v[0]}';renderLedger()">${v[1]}${v[0] === 'input' && warn ? ' ⚠' + warn : ''}</div>`).join('')}
      <span style="flex:1"></span>
      ${lgView === 'history' || lgView === 'settings' ? '' : `<button class="btn btn-ghost" onclick="lgMonth=shiftMonth(lgMonth,-1);renderLedger()">◀</button>
      <input type="month" class="inc-month" value="${lgMonth}" onchange="if(this.value){lgMonth=this.value;renderLedger()}">
      <button class="btn btn-ghost" onclick="lgMonth=shiftMonth(lgMonth,1);renderLedger()">▶</button>`}
    </div>`;
  const body = lgView === 'input' ? lgInputHtml(C) : lgView === 'out' ? lgOutHtml(C) : lgView === 'history' ? lgHistoryHtml(C) : lgView === 'settings' ? lgSettingsHtml(C) : lgSumHtml(C);
  el.innerHTML = bar + body;
}

function lgSumHtml(C){
  const m = lgMonth, r = C.R[m];
  if(!r) return `<div class="empty-state">${esc(lgRoundLabel(m))} อยู่นอกช่วงของระบบ (รอบแรก ${esc(lgRoundLabel(C.rounds[0] || m))}) — เปลี่ยนรอบที่มุมขวาบน หรือแก้รอบแรกที่ "ตั้งค่า"</div>`;
  const per = v => v / C.n, pct = Math.round(1000 / C.n) / 10;
  const fb = r.exp[LG_TYPES[0]] || 0, tt = r.exp[LG_TYPES[1]] || 0;
  const cards = [['รายได้รวม (ก่อนหักค่าใช้จ่าย)', r.income], ['ค่าใช้จ่ายรอบนี้', r.expTotal], ['หลังหักทุกอย่าง', r.net], [`ได้คนละ (${pct}%)`, r.share]]
    .map(c=>`<div class="exp-card"><div class="exp-card-label">${c[0]}</div><div class="exp-card-val${c[1] < 0 ? ' coin-warn' : ''}">${lgMoney(c[1])}</div></div>`).join('');
  const notes = [];
  if(r.missing.length) notes.push(`⚠ ยังไม่กรอกยอดล่าสุด ${r.missing.length} ช่อง (นับเป็น 0 บาทรอบนี้)`);
  if(r.lower.length) notes.push(`⚠ ยอดล่าสุดน้อยกว่ารอบก่อน ${r.lower.length} ช่อง`);
  const row2 = (a, v)=>`<tr><td>${esc(a)}</td>${lgCell(v)}${lgCell(per(v))}</tr>`;
  const others = LG_TYPES.slice(2).map(t=>row2(t, r.exp[t] || 0)).join('') +
    Object.keys(r.exp).filter(t=>LG_TYPES.indexOf(t) < 0).map(t=>row2(t, r.exp[t])).join('') +
    r.fixedItems.map(f=>row2('Fixed · ' + f.name, Number(f.amount) || 0)).join('');
  const otherSum = r.expTotal - fb - tt;
  const thisRefund = id => r.refund[id] || 0;
  const people = C.people.map(p=>`<tr><td><b>${esc(p.name)}</b></td>${lgCell(p.opening)}${lgCell(r.share)}${lgCell(thisRefund(p.id))}${lgCell(p.share)}${lgCell(p.refund)}${lgCell(p.paid)}${lgCell(p.balance, true)}
      <td><b>${lgMoney(Math.max(0, Math.floor(p.balance * 100) / 100))}</b></td></tr>`).join('');
  const sum = k => C.people.reduce((s, p)=>s + p[k], 0);
  const stories = Object.keys(r.stories).map(id=>({ id, by: r.stories[id], total: Object.keys(r.stories[id]).reduce((s, k)=>s + r.stories[id][k], 0) }))
    .filter(x=>Math.abs(x.total) >= 0.005).sort((a, b)=>b.total - a.total);
  const storySites = C.sites.filter(s=>!s.total);
  return `<div class="exp-dash">${cards}</div>
    <div class="coin-note">${esc(lgRoundLabel(m))} · รายได้ที่ตัดยอดวันที่ 25 และค่าใช้จ่ายที่ลงวันที่ ${lgRangeLabel(m)} · หาร ${C.n} คน${notes.length ? ' · <span class="coin-warn">' + notes.join(' · ') + '</span>' : ''}</div>
    <div class="lg-cols">
      <div class="table-wrap"><table class="data-table lg-table">
        <thead><tr><th>① ค่าโฆษณารอบนี้</th><th>ยอด</th><th>หักคนละ</th></tr></thead>
        <tbody>${row2('Facebook', fb)}${row2('TikTok', tt)}</tbody>
        <tfoot><tr><th>รวมค่าโฆ</th><th>${lgMoney(fb + tt)}</th><th>${lgMoney(per(fb + tt))}</th></tr></tfoot>
      </table></div>
      <div class="table-wrap"><table class="data-table lg-table">
        <thead><tr><th>② รายได้แต่ละเว็บ (หลังเว็บหัก)</th><th>ได้รอบนี้</th><th>คนละ</th></tr></thead>
        <tbody>${C.sites.map(s=>row2(s.name, r.sites[s.key] || 0)).join('')}</tbody>
        <tfoot><tr><th>รวมก่อนหัก</th><th>${lgMoney(r.income)}</th><th>${lgMoney(per(r.income))}</th></tr></tfoot>
      </table></div>
      <div class="table-wrap"><table class="data-table lg-table">
        <thead><tr><th>③ ค่าใช้จ่ายอื่น + Fixed</th><th>บาท</th><th>หักคนละ</th></tr></thead>
        <tbody>${others}</tbody>
        <tfoot><tr><th>รวม</th><th>${lgMoney(otherSum)}</th><th>${lgMoney(per(otherSum))}</th></tr></tfoot>
      </table></div>
    </div>
    <h3 class="lg-h">④ ยอดของแต่ละคน</h3>
    <div class="table-wrap"><table class="data-table lg-table">
      <thead><tr><th>สมาชิก</th><th>ยอดยกมา</th><th>ส่วนแบ่งรอบนี้</th><th>คืนเงินที่ออกก่อน (รอบนี้)</th><th>ส่วนแบ่งสะสม</th><th>คืนเงินสะสม</th><th>โอนไปแล้ว</th><th>คงเหลือ</th><th>โอนได้ตอนนี้</th></tr></thead>
      <tbody>${people}</tbody>
      <tfoot><tr><th>รวม ${C.people.length} คน</th><th>${lgMoney(sum('opening'))}</th><th>${lgMoney(r.share * C.people.length)}</th><th>${lgMoney(C.people.reduce((s, p)=>s + thisRefund(p.id), 0))}</th><th>${lgMoney(sum('share'))}</th><th>${lgMoney(sum('refund'))}</th><th>${lgMoney(sum('paid'))}</th><th>${lgMoney(sum('balance'))}</th><th></th></tr></tfoot>
    </table></div>
    <div class="coin-note">ส่วนแบ่ง = (รายได้ − ค่าใช้จ่ายทั้งหมด) ÷ ${C.n} · คนที่ออกเงินก่อน (ค่าตอน/ค่าโฆ/Fixed) ได้คืนเต็มจำนวน · คงเหลือ = ยกมา + ส่วนแบ่งสะสม + คืนเงินสะสม − โอนไปแล้ว · ติดลบ = ยังโอนไม่ได้</div>
    <h3 class="lg-h">⑤ รายได้แต่ละเรื่อง ${esc(lgRoundLabel(m))} (มากไปน้อย หลังเว็บหัก)</h3>
    <div class="table-wrap"><table class="data-table lg-table">
      <thead><tr><th>เรื่อง</th>${storySites.map(s=>`<th>${esc(s.key)}</th>`).join('')}<th>รวม</th></tr></thead>
      <tbody>${stories.map(x=>`<tr><td>${esc(lgName(x.id))}</td>${storySites.map(s=>lgCell(x.by[s.key] || 0)).join('')}${lgCell(x.total, true)}</tr>`).join('') || `<tr><td colspan="${storySites.length + 2}" class="empty-state">ยังไม่มียอดรอบนี้ — ไปที่ "กรอกยอดเว็บ"</td></tr>`}</tbody>
    </table></div>`;
}

function lgInputHtml(C){
  const m = lgMonth, r = C.R[m];
  const sites = C.sites.filter(s=>!s.total), totals = C.sites.filter(s=>s.total);
  const q = lgSearch.trim().toLowerCase();
  const missing = new Set(r ? r.missing.concat(r.lower) : []);
  let stories = lgKind('story').sort((a, b)=>String(a.name).localeCompare(String(b.name), 'th'));
  if(q) stories = stories.filter(s=>String(s.name).toLowerCase().includes(q));
  if(lgOnlyMissing) stories = stories.filter(s=>sites.some(x=>missing.has(x.key + '|' + s.id)));
  const cell = (site, storyId)=>{
    const b = lgBal(site.key, storyId, m), prev = lgPrev(site.key, storyId, m);
    const k = site.key + '|' + storyId;
    const earned = b ? ((Number(b.amount) || 0) - prev) * (Number(site.rate) || 0) : 0;
    const bad = missing.has(k);
    return `<td><input type="number" step="any" class="lg-input lg-in${bad ? ' lg-bad' : ''}" data-k="${esc(k)}" value="${b ? esc(b.amount) : ''}" placeholder="${prev ? lgMoney(prev) : ''}" onchange="lgSetBal('${esc(site.key)}','${esc(storyId)}',this.value)" title="รอบก่อน ${lgMoney(prev)}"></td>
      <td class="${earned < 0 ? 'coin-warn' : 'lg-earn'}">${b ? lgMoney(earned) : bad ? '⚠' : ''}</td>`;
  };
  const rows = stories.map(s=>{
    const tot = r && r.stories[s.id] ? Object.keys(r.stories[s.id]).reduce((a, k)=>a + r.stories[s.id][k], 0) : 0;
    return `<tr><td class="lg-story"><span onclick="lgRenameStory('${s.id}')" title="กดเพื่อแก้ชื่อ / ลบ">${esc(s.name)}</span></td>${sites.map(x=>cell(x, s.id)).join('')}${lgCell(tot, true)}</tr>`;
  }).join('');
  const totalRows = totals.map(s=>`<div class="lg-total"><b>${esc(s.name)}</b> (ยอดรวมทั้งเว็บ) <table class="lg-mini"><tr>${cell(s, '')}</tr></table></div>`).join('');
  const isBase = m === LG_BASE;
  return `<div class="toolbar">
      <input type="text" placeholder="ค้นชื่อเรื่อง…" value="${esc(lgSearch)}" oninput="lgSearch=this.value;lgRefresh(this)" id="lgSearchBox" class="lg-input">
      <div class="filter-chip ${lgOnlyMissing ? 'active' : ''}" onclick="lgOnlyMissing=!lgOnlyMissing;renderLedger()">${lgOnlyMissing ? '✓ ' : ''}เฉพาะที่ต้องเช็ค${missing.size ? ' (' + missing.size + ')' : ''}</div>
      <div class="filter-chip ${isBase ? 'active' : ''}" onclick="lgMonth=${isBase ? `'${C.cur}'` : 'LG_BASE'};renderLedger()" title="ยอดสะสม ณ วันเริ่มระบบ ใช้เป็น 'รอบก่อน' ของรอบแรก">${isBase ? '✓ ' : ''}ฐานเริ่มต้น</div>
      <button class="btn btn-ghost" onclick="lgAddStory()">＋ เพิ่มเรื่อง</button>
      <button class="btn btn-ghost" onclick="lgExportRound()">📤 Export Excel</button>
      <button class="btn btn-ghost" onclick="lgImportRound()" title="ไฟล์ Excel/CSV: คอลัมน์ เรื่อง + ชื่อเว็บ (${esc(C.sites.map(s=>s.key).join(', '))}) = ยอดสะสมล่าสุด">📥 Import Excel</button>
    </div>
    <div class="coin-note"><b>${esc(lgRoundLabel(m))}</b> — ${isBase ? 'ยอดสะสมก่อนเริ่มระบบ (ไม่นับเป็นรายได้)' : 'วันที่ 25 กรอก "ยอดสะสมล่าสุด" ที่เว็บแสดง · ตัวเทาในช่อง = ยอดรอบก่อน · ขวาของช่อง = ได้รอบนี้ (หลังเว็บหัก) · เว้นว่าง = 0 บาทรอบนี้ แล้วรอบหน้าคิดส่วนต่างให้เอง'}${r ? ` · รวมรอบนี้ <b>${lgMoney(r.income)}</b>` : ''}</div>
    ${totalRows}
    <div class="table-wrap"><table class="data-table lg-table">
      <thead><tr><th>เรื่อง (${stories.length})</th>${sites.map(s=>`<th>${esc(s.name)} ✏</th><th>ได้ ×${esc(s.rate)}</th>`).join('')}<th>รวมเรื่องนี้</th></tr></thead>
      <tbody>${rows || `<tr><td colspan="${sites.length * 2 + 2}" class="empty-state">ไม่มีเรื่อง — กด "＋ เพิ่มเรื่อง" หรือ Import Excel</td></tr>`}</tbody>
      ${r ? `<tfoot><tr><th>รวม</th>${sites.map(s=>`<th></th><th>${lgMoney(r.sites[s.key] || 0)}</th>`).join('')}<th>${lgMoney(sites.reduce((a, s)=>a + (r.sites[s.key] || 0), 0))}</th></tr></tfoot>` : ''}
    </table></div>`;
}

function lgOutHtml(C){
  const m = lgMonth, today = todayDateStr();
  const inRound = d => lgOutAll || lgRoundOf(d) === m;
  const byDate = (a, b)=>String(b.date).localeCompare(String(a.date));
  const exps = lgKind('exp').filter(e=>inRound(e.date)).sort(byDate);
  const pays = lgKind('pay').filter(p=>inRound(p.date)).sort(byDate);
  const del = id => `<td><button class="btn btn-ghost lg-x" onclick="lgDelete('${id}')" title="ลบ">✕</button></td>`;
  const expSum = exps.reduce((s, e)=>s + (Number(e.amount) || 0), 0), paySum = pays.reduce((s, p)=>s + (Number(p.amount) || 0), 0);
  return `<div class="toolbar"><div class="filter-chip ${lgOutAll ? 'active' : ''}" onclick="lgOutAll=!lgOutAll;renderLedger()">${lgOutAll ? '✓ ' : ''}ดูทุกรอบ</div>
      <span class="coin-note">${lgOutAll ? 'ทุกรอบ' : esc(lgRoundLabel(m)) + ' = รายการลงวันที่ ' + lgRangeLabel(m)}</span></div>
    <div class="lg-cols lg-cols2">
    <div>
      <h3 class="lg-h">ค่าใช้จ่ายที่หาร ${C.n} คน</h3>
      <div class="lg-form">
        <input type="date" id="lgXDate" value="${today}" class="lg-input">
        <select id="lgXType" class="lg-input">${LG_TYPES.map(t=>`<option>${esc(t)}</option>`).join('')}</select>
        <input type="text" id="lgXDetail" placeholder="รายละเอียด" class="lg-input">
        <input type="number" step="any" id="lgXAmount" placeholder="จำนวนเงิน" class="lg-input lg-in">
        <select id="lgXPayer" class="lg-input" title="ใครออกเงินก่อน — คนนั้นได้คืนเต็มจำนวน">${lgOptions(C.members, '', 'จ่ายจากกองกลาง')}</select>
        <button class="btn btn-primary" onclick="lgAddExp()">＋ บันทึก</button>
      </div>
      <div class="table-wrap"><table class="data-table lg-table lg-left2">
        <thead><tr><th>วันที่</th><th>ประเภท</th><th>รายละเอียด</th><th>จำนวนเงิน</th><th>ออกก่อน</th><th>รอบ</th><th></th></tr></thead>
        <tbody>${exps.map(e=>`<tr><td>${esc(e.date)}</td><td>${esc(e.type)}</td><td>${esc(e.detail || '')}</td>${lgCell(e.amount)}<td>${e.payer ? esc(lgName(e.payer)) : '-'}</td><td>${C.R[lgRoundOf(e.date)] ? esc(lgRoundLabel(lgRoundOf(e.date))) : '<span class="coin-warn">นอกช่วงระบบ</span>'}</td>${del(e.id)}</tr>`).join('') || '<tr><td colspan="7" class="empty-state">ยังไม่มีรายการ</td></tr>'}</tbody>
        <tfoot><tr><th colspan="3">รวม ${exps.length} รายการ</th><th>${lgMoney(expSum)}</th><th colspan="3">หักคนละ ${lgMoney(expSum / C.n)}</th></tr></tfoot>
      </table></div>
      <div class="coin-note">ค่าโฆลงทันทีที่เติมเงินเข้า Facebook/TikTok · นับเข้ารอบตามวันที่ (เติม 28 พ.ย. = รอบ 25 ธ.ค.)</div>
    </div>
    <div>
      <h3 class="lg-h">เงินที่โอนถึงมือสมาชิกจริง</h3>
      <div class="lg-form">
        <input type="date" id="lgPDate" value="${today}" class="lg-input">
        <select id="lgPMember" class="lg-input">${lgOptions(C.members, '')}</select>
        <input type="number" step="any" id="lgPAmount" placeholder="จำนวนที่โอน" class="lg-input lg-in">
        <input type="text" id="lgPNote" placeholder="หมายเหตุ" class="lg-input">
        <button class="btn btn-primary" onclick="lgAddPay()">＋ บันทึก</button>
      </div>
      <div class="table-wrap"><table class="data-table lg-table lg-left1">
        <thead><tr><th>วันที่โอน</th><th>สมาชิก</th><th>จำนวน</th><th>หมายเหตุ</th><th></th></tr></thead>
        <tbody>${pays.map(p=>`<tr><td>${esc(p.date)}</td><td>${esc(lgName(p.member))}</td>${lgCell(p.amount)}<td>${esc(p.note || '')}</td>${del(p.id)}</tr>`).join('') || '<tr><td colspan="5" class="empty-state">ยังไม่มีรายการ</td></tr>'}</tbody>
        <tfoot><tr><th colspan="2">รวม ${pays.length} รายการ</th><th>${lgMoney(paySum)}</th><th colspan="2"></th></tr></tfoot>
      </table></div>
      <div class="coin-note">คงเหลือตอนนี้: ${C.people.map(p=>`${esc(p.name)} <b class="${p.balance < 0 ? 'coin-warn' : ''}">${lgMoney(p.balance)}</b>`).join(' · ')}</div>
    </div></div>`;
}

// ตารางรายเดือน (ใช้ทั้งหน้าจอและ export)
function lgHistoryRows(C){
  const other = r => Object.keys(r.exp).filter(t=>LG_TYPES.slice(0, 4).indexOf(t) < 0).reduce((s, t)=>s + r.exp[t], 0);
  const head = ['รอบ'].concat(C.sites.map(s=>s.key), ['รวมก่อนหัก', 'ค่าโฆ Facebook', 'ค่าโฆ TikTok', 'ค่าคลิป/ตัดต่อ', 'ค่าตอน', 'ค่าใช้จ่ายอื่น', 'ค่า Fixed', 'รวมค่าใช้จ่าย', 'หลังหักทุกอย่าง', 'ได้คนละ']);
  const rows = C.rounds.map(m=>{
    const r = C.R[m];
    return [lgRoundLabel(m)].concat(C.sites.map(s=>r.sites[s.key] || 0), [r.income, r.exp[LG_TYPES[0]] || 0, r.exp[LG_TYPES[1]] || 0, r.exp[LG_TYPES[2]] || 0, r.exp[LG_TYPES[3]] || 0, other(r), r.fixed, r.expTotal, r.net, r.share]);
  });
  const total = ['รวมทั้งหมด'].concat(head.slice(1).map((h, i)=>rows.reduce((s, row)=>s + row[i + 1], 0)));
  return { head, rows, total };
}
function lgHistoryHtml(C){
  const H = lgHistoryRows(C);
  const tr = (row, tag)=>`<tr>${row.map((v, i)=>i === 0 ? `<${tag === 'th' ? 'th' : 'td'}>${esc(v)}</${tag === 'th' ? 'th' : 'td'}>` : tag === 'th' ? `<th>${lgMoney(v)}</th>` : lgCell(v, i >= row.length - 2)).join('')}</tr>`;
  return `<div class="toolbar"><button class="btn btn-ghost" onclick="lgExportHistory()">📤 Export Excel</button>
      <span class="coin-note">"ก่อนหัก" = รายได้จากเว็บหลังเว็บหักส่วนของเว็บแล้ว · ยังไม่รวมยอดยกมาของแต่ละคน (ดูที่ "สรุป" ④)</span></div>
    <div class="table-wrap"><table class="data-table lg-table">
      <thead><tr>${H.head.map(h=>`<th>${esc(h)}</th>`).join('')}</tr></thead>
      <tbody>${H.rows.slice().reverse().map(r=>tr(r, 'td')).join('')}</tbody>
      <tfoot>${tr(H.total, 'th')}</tfoot>
    </table></div>`;
}

function lgSettingsHtml(C){
  const inp = (id, f, v, type, extra)=>`<input type="${type || 'text'}" ${type === 'number' ? 'step="any"' : ''} class="lg-input ${type === 'number' ? 'lg-in' : ''}" value="${esc(v == null ? '' : v)}" onchange="lgSetField('${id}','${f}',this.value,${type === 'number'})" ${extra || ''}>`;
  const del = id => `<td><button class="btn btn-ghost lg-x" onclick="lgDelete('${id}')" title="ลบ">✕</button></td>`;
  const cfg = lgCfg();
  return `<div class="lg-cols lg-cols2">
    <div>
      <h3 class="lg-h">สมาชิกที่หาร (${C.members.length} คน = คนละ ${Math.round(1000 / C.n) / 10}%)</h3>
      <div class="table-wrap"><table class="data-table lg-left1"><thead><tr><th>ชื่อ</th><th>ยอดยกมา ณ เริ่มระบบ</th><th></th></tr></thead>
        <tbody>${C.members.map(x=>`<tr><td>${inp(x.id, 'name', x.name)}</td><td>${inp(x.id, 'opening', x.opening, 'number')}</td>${del(x.id)}</tr>`).join('')}</tbody></table></div>
      <button class="btn btn-ghost" onclick="lgAddRow('member')">＋ เพิ่มสมาชิก</button>
      <h3 class="lg-h">เว็บ</h3>
      <div class="table-wrap"><table class="data-table lg-left1"><thead><tr><th>ชื่อ</th><th>ตัวย่อ</th><th>สัดส่วนที่เราได้</th><th title="กรอกยอดรวมทั้งเว็บช่องเดียว ไม่แยกเรื่อง">ยอดรวมช่องเดียว</th><th></th></tr></thead>
        <tbody>${C.sites.map(x=>`<tr><td>${inp(x.id, 'name', x.name)}</td><td>${esc(x.key)}</td><td>${inp(x.id, 'rate', x.rate, 'number')}</td><td><input type="checkbox" ${x.total ? 'checked' : ''} onchange="lgSetField('${x.id}','total',this.checked)"></td>${del(x.id)}</tr>`).join('')}</tbody></table></div>
      <button class="btn btn-ghost" onclick="lgAddRow('site')">＋ เพิ่มเว็บ</button>
    </div>
    <div>
      <h3 class="lg-h">ค่า Fixed รายเดือน</h3>
      <div class="table-wrap"><table class="data-table lg-left1"><thead><tr><th>รายการ</th><th>บาท/เดือน</th><th>เริ่มรอบ</th><th>ถึงรอบ (ว่าง = ยังจ่าย)</th><th>ออกก่อน</th><th></th></tr></thead>
        <tbody>${lgKind('fixed').map(x=>`<tr><td>${inp(x.id, 'name', x.name)}</td><td>${inp(x.id, 'amount', x.amount, 'number')}</td><td>${inp(x.id, 'from', x.from, 'month')}</td><td>${inp(x.id, 'to', x.to, 'month')}</td>
          <td><select class="lg-input" onchange="lgSetField('${x.id}','payer',this.value)">${lgOptions(C.members, x.payer || '', 'กองกลาง')}</select></td>${del(x.id)}</tr>`).join('')}</tbody></table></div>
      <button class="btn btn-ghost" onclick="lgAddRow('fixed')">＋ เพิ่ม Fixed</button>
      <h3 class="lg-h">รอบแรกของระบบ</h3>
      <div class="lg-form">${inp('lg_cfg', 'start', cfg.start, 'month')}<span class="coin-note">รอบก่อนหน้านี้ไม่ถูกคิด · ยอดสะสมก่อนเริ่มระบบกรอกที่ "กรอกยอดเว็บ → ฐานเริ่มต้น"</span></div>
      ${lgSyncHtml()}
    </div></div>
    <div class="coin-note">แก้แล้วบันทึกเองเมื่อออกจากช่อง · ลบสมาชิก/เว็บที่มีรายการผูกอยู่ไม่ได้</div>`;
}

// ---------- แก้ข้อมูล ----------
// วาดใหม่โดยไม่ให้ช่องที่กำลังพิมพ์/ช่องถัดไปหลุด focus
function lgRefresh(keep){
  const ae = keep || document.activeElement;
  const key = ae && ae.dataset ? ae.dataset.k : '', id = ae && ae.id, pos = ae && ae.selectionStart;
  renderLedger();
  const next = key ? [...document.querySelectorAll('.lg-in')].find(x=>x.dataset.k === key) : id ? document.getElementById(id) : null;
  if(next){ next.focus(); if(id === 'lgSearchBox' && pos != null) next.setSelectionRange(pos, pos); }
}
function lgBy(){ return myPerson || currentUserName() || ''; }
function lgInit(){
  if(lgKind('member').length || lgKind('site').length) return;
  // id ตายตัว — 2 เครื่องกดพร้อมกันก็ได้ชุดเดียว
  ['น๊อต', 'เฟรม', 'อิท', 'คิม', 'กาย'].forEach((name, i)=>ledger.push({ id: 'lg_m' + (i + 1), kind: 'member', name, opening: 0, order: i }));
  [['RR', 'ReadRealm (RR)', 0.73], ['RT', 'ReadToon (RT)', 0.84], ['Chaply', 'Chaply', 0.8], ['Kairew', 'Kairew', 0.84], ['Ducktoon', 'Ducktoon', 0.85]]
    .forEach((s, i)=>ledger.push({ id: 'lg_s' + (i + 1), kind: 'site', key: s[0], name: s[1], rate: s[2], total: s[0] === 'Ducktoon', order: i }));
  ledger.push({ id: 'lg_f1', kind: 'fixed', name: 'Vercel + Supabase', amount: 1867, from: '2026-12', to: '', payer: '' });
  ledger.push({ id: 'lg_f2', kind: 'fixed', name: 'ChatGPT', amount: 699, from: '2026-12', to: '', payer: '' });
  ledger.push({ id: 'lg_cfg', kind: 'cfg', start: '2026-11' });
  logActivity('เริ่มใช้บัญชีทีม (สมาชิก 5 คน · 5 เว็บ)');
  lgView = 'settings';
  renderLedger();
  persistData(false);
}
function lgSetBal(site, story, raw){
  const v = String(raw).trim() === '' ? null : parseFloat(raw);
  if(v !== null && isNaN(v)){ showToast('ใส่ตัวเลข'); return; }
  const b = lgBal(site, story, lgMonth);
  if(v === null){ if(!b) return; ledger = ledger.filter(x=>x !== b); }
  else if(b){ if(Number(b.amount) === v) return; b.amount = v; b.at = new Date().toISOString(); b.by = lgBy(); }
  else ledger.push({ id: uid('lb'), kind: 'bal', month: lgMonth, site, story: story || '', amount: v, at: new Date().toISOString(), by: lgBy() });
  setTimeout(()=>lgRefresh(), 0);   // รอให้ focus ย้ายไปช่องถัดไปก่อน แล้วค่อยวาดใหม่
  persistData(false);
}
function lgFindStory(name){
  const n = String(name || '').trim().toLowerCase();
  return lgKind('story').find(s=>String(s.name).trim().toLowerCase() === n) || null;
}
async function lgAddStory(){
  const name = await uiPrompt('ชื่อเรื่องใหม่');
  if(!name) return;
  if(lgFindStory(name)){ showToast('มีเรื่องนี้อยู่แล้ว'); return; }
  ledger.push({ id: uid('ls'), kind: 'story', name });
  lgSearch = name; lgOnlyMissing = false;
  renderLedger();
  await persistData(false);
}
async function lgRenameStory(id){
  const s = ledger.find(x=>x.id === id);
  if(!s) return;
  const name = await uiPrompt('แก้ชื่อเรื่อง (ลบชื่อให้ว่าง = ลบเรื่องนี้)', { value: s.name });
  if(name === null || name === s.name) return;
  if(name === ''){
    const n = ledger.filter(x=>x.kind === 'bal' && x.story === id).length;
    if(!await uiConfirm(`ลบ "${s.name}" และยอดที่กรอกไว้ ${n} ช่อง (ทุกรอบ)?\nรายได้ของเรื่องนี้ในรอบเก่าจะหายจากบัญชีด้วย`, 'ลบเรื่อง')) return;
    ledger = ledger.filter(x=>x !== s && !(x.kind === 'bal' && x.story === id));
    logActivity(`บัญชีทีม: ลบเรื่อง "${s.name}" (${n} ยอด)`);
  } else {
    if(lgFindStory(name)){ showToast('มีชื่อนี้อยู่แล้ว'); return; }
    s.name = name;
  }
  renderLedger();
  await persistData(false);
}
async function lgAddExp(){
  const g = id => document.getElementById(id).value.trim();
  const amount = parseFloat(g('lgXAmount')), date = g('lgXDate');
  if(!date || !(amount > 0)){ showToast('ใส่วันที่และจำนวนเงิน'); return; }
  const e = { id: uid('lx'), kind: 'exp', date, type: g('lgXType'), detail: g('lgXDetail'), amount, payer: g('lgXPayer'), at: new Date().toISOString(), by: lgBy() };
  ledger.push(e);
  logActivity(`บัญชีทีม: ${e.type} ${lgMoney(amount)} (${date})${e.payer ? ' · ' + lgName(e.payer) + ' ออกก่อน' : ''}`);
  renderLedger();
  await persistData(true);
}
async function lgAddPay(){
  const g = id => document.getElementById(id).value.trim();
  const amount = parseFloat(g('lgPAmount')), date = g('lgPDate'), member = g('lgPMember');
  if(!date || !member || !(amount > 0)){ showToast('ใส่วันที่ สมาชิก และจำนวนเงิน'); return; }
  ledger.push({ id: uid('lp'), kind: 'pay', date, member, amount, note: g('lgPNote'), at: new Date().toISOString(), by: lgBy() });
  logActivity(`บัญชีทีม: โอนให้ ${lgName(member)} ${lgMoney(amount)} (${date})`);
  renderLedger();
  await persistData(true);
}
async function lgDelete(id){
  const x = ledger.find(y=>y.id === id);
  if(!x) return;
  if(x.kind === 'member' && ledger.some(y=>(y.kind === 'pay' && y.member === id) || ((y.kind === 'exp' || y.kind === 'fixed') && y.payer === id))){ showToast('ลบไม่ได้ — มีรายการโอน/ออกเงินก่อนของคนนี้'); return; }
  if(x.kind === 'site' && ledger.some(y=>y.kind === 'bal' && y.site === x.key)){ showToast('ลบไม่ได้ — มียอดที่กรอกไว้ของเว็บนี้'); return; }
  const what = x.kind === 'exp' ? `${x.type} ${lgMoney(x.amount)} (${x.date})` : x.kind === 'pay' ? `โอนให้ ${lgName(x.member)} ${lgMoney(x.amount)} (${x.date})` : x.name;
  if(!await uiConfirm(`ลบ "${what}"?`, 'ลบรายการ')) return;
  ledger = ledger.filter(y=>y !== x);
  logActivity(`บัญชีทีม: ลบ ${what}`);
  renderLedger();
  await persistData(false);
}
function lgSetField(id, field, raw, isNum){
  let x = ledger.find(y=>y.id === id);
  if(!x && id === 'lg_cfg'){ x = { id: 'lg_cfg', kind: 'cfg' }; ledger.push(x); }
  if(!x) return;
  const v = isNum ? (String(raw).trim() === '' ? 0 : parseFloat(raw)) : typeof raw === 'string' ? raw.trim() : raw;
  if(isNum && isNaN(v)){ showToast('ใส่ตัวเลข'); return; }
  if(field === 'name' && !v){ showToast('ชื่อว่างไม่ได้'); renderLedger(); return; }
  if(x[field] === v) return;
  logActivity(`บัญชีทีม: ตั้งค่า ${x.name || 'ระบบ'} · ${field} ${x[field] == null ? '' : x[field]} → ${v}`);
  x[field] = v;
  setTimeout(()=>lgRefresh(), 0);
  persistData(false);
}
async function lgAddRow(kind){
  const name = await uiPrompt(kind === 'member' ? 'ชื่อสมาชิก' : kind === 'site' ? 'ชื่อเว็บ (ใช้เป็นตัวย่อด้วย)' : 'ชื่อรายการ Fixed');
  if(!name) return;
  const order = lgKind(kind).reduce((m, x)=>Math.max(m, (x.order || 0) + 1), 0);
  if(kind === 'member') ledger.push({ id: uid('lm'), kind, name, opening: 0, order });
  else if(kind === 'site'){
    if(lgKind('site').some(s=>s.key.toLowerCase() === name.toLowerCase())){ showToast('มีเว็บนี้อยู่แล้ว'); return; }
    ledger.push({ id: uid('lw'), kind, key: name.replace(/\|/g, ''), name, rate: 1, total: false, order });
  } else ledger.push({ id: uid('lf'), kind, name, amount: 0, from: lgRoundOf(todayDateStr()), to: '', payer: '' });
  logActivity(`บัญชีทีม: เพิ่ม${kind === 'member' ? 'สมาชิก' : kind === 'site' ? 'เว็บ' : ' Fixed'} "${name}"`);
  renderLedger();
  await persistData(false);
}

// ---------- Excel ----------
function lgExportRound(){
  const C = lgCompute(), m = lgMonth, r = C.R[m];
  const sites = C.sites.filter(s=>!s.total), totals = C.sites.filter(s=>s.total);
  const rows = [['เรื่อง'].concat(C.sites.map(s=>s.key), sites.map(s=>'ได้รอบนี้ ' + s.key), ['รวมเรื่องนี้'])];
  totals.forEach(t=>{
    const b = lgBal(t.key, '', m);
    rows.push(['(ยอดรวมเว็บ ' + t.key + ')'].concat(C.sites.map(s=>s === t && b ? Number(b.amount) : ''), sites.map(()=>''), [r ? r.sites[t.key] || 0 : '']));
  });
  lgKind('story').sort((a, b)=>String(a.name).localeCompare(String(b.name), 'th')).forEach(s=>{
    const by = r && r.stories[s.id] || {};
    rows.push([s.name].concat(C.sites.map(x=>{ const b = x.total ? null : lgBal(x.key, s.id, m); return b ? Number(b.amount) : ''; }),
      sites.map(x=>by[x.key] || ''), [Object.keys(by).reduce((a, k)=>a + by[k], 0) || '']));
  });
  downloadXlsx(`บัญชีทีม-${m === LG_BASE ? 'ฐานเริ่มต้น' : '25-' + m}.xlsx`, lgRoundLabel(m), rows, [44].concat(rows[0].slice(1).map(()=>14)));
}
function lgExportHistory(){
  const H = lgHistoryRows(lgCompute());
  const round2 = row => row.map(v=>typeof v === 'number' ? Math.round(v * 100) / 100 : v);
  downloadXlsx('บัญชีทีม-ยอดรายเดือน.xlsx', 'ยอดรายเดือน', [H.head].concat(H.rows.map(round2), [round2(H.total)]), [16].concat(H.head.slice(1).map(()=>14)));
}
function lgImportRound(){
  const inp = document.createElement('input');
  inp.type = 'file';
  inp.accept = '.xlsx,.csv';
  inp.onchange = ()=>{ if(inp.files[0]) lgImportFile(inp.files[0]); };
  inp.click();
}
// แถวจากไฟล์ -> แผนการใส่ยอด [{ site, name, amount }] (คอลัมน์ "เรื่อง" + หัวคอลัมน์ที่ตรงกับตัวย่อ/ชื่อเว็บ)
function lgImportPlan(rows, sites){
  const norm = s => String(s == null ? '' : s).trim().toLowerCase();
  const hi = rows.findIndex(r=>r.some(c=>norm(c) === 'เรื่อง'));
  if(hi < 0) return null;
  const H = rows[hi].map(norm), cName = H.indexOf('เรื่อง');
  const cols = sites.map(s=>({ s, c: H.findIndex(h=>h && (h === norm(s.key) || h === norm(s.name))) })).filter(x=>x.c >= 0);
  const plan = [];
  rows.slice(hi + 1).forEach(r=>{
    const name = String(r[cName] == null ? '' : r[cName]).trim();
    cols.forEach(x=>{
      const raw = r[x.c];
      if(raw === '' || raw == null) return;
      const amount = typeof raw === 'number' ? raw : parseFloat(String(raw).replace(/[,฿\s]/g, ''));
      if(isNaN(amount)) return;
      if(x.s.total) plan.push({ site: x.s.key, name: '', amount });
      else if(name && name[0] !== '(') plan.push({ site: x.s.key, name, amount });
    });
  });
  return plan;
}
async function lgImportFile(file){
  let rows;
  try{ rows = await readSheetFile(file); }catch(e){ showToast('อ่านไฟล์ไม่ได้ — ' + (e.message || e)); return; }
  const sites = lgSorted('site'), m = lgMonth;
  const plan = lgImportPlan(rows, sites);
  if(!plan){ showToast('ไม่พบหัวตาราง — ต้องมีคอลัมน์ "เรื่อง" และชื่อเว็บ'); return; }
  if(!plan.length){ showToast('ไม่มียอดให้ใส่ — หัวคอลัมน์ต้องเป็น ' + sites.map(s=>s.key).join(' / ')); return; }
  const newNames = [...new Set(plan.filter(p=>p.name && !lgFindStory(p.name)).map(p=>p.name))];
  if(!await uiConfirm(`ไฟล์ ${file.name}\nใส่ลง: ${lgRoundLabel(m)}\n${plan.length} ยอด · รวม ${lgMoney(plan.reduce((s, p)=>s + p.amount, 0))}`
    + (newNames.length ? `\nเรื่องใหม่ ${newNames.length}: ${newNames.slice(0, 6).join(', ')}${newNames.length > 6 ? ' …' : ''}` : '')
    + '\n\nช่องที่มียอดอยู่แล้วจะถูกแทนด้วยยอดในไฟล์', 'นำเข้ายอดเว็บ')) return;
  const now = new Date().toISOString(), by = lgBy();
  newNames.forEach(name=>ledger.push({ id: uid('ls'), kind: 'story', name }));
  plan.forEach(p=>{
    const story = p.name ? lgFindStory(p.name).id : '';
    const b = lgBal(p.site, story, m);
    if(b){ b.amount = p.amount; b.at = now; b.by = by; }
    else ledger.push({ id: uid('lb'), kind: 'bal', month: m, site: p.site, story, amount: p.amount, at: now, by });
  });
  logActivity(`บัญชีทีม: นำเข้ายอดเว็บ ${lgRoundLabel(m)} · ${plan.length} ยอด${newNames.length ? ' · เรื่องใหม่ ' + newNames.length : ''}`);
  renderLedger();
  await persistData(false);
  showToast(`นำเข้าแล้ว ${plan.length} ยอด`);
}
