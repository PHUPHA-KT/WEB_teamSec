// ===== รายได้รายเรื่อง (แยกทีม) =====
// income = [{ id, month:'YYYY-MM', storyId, code, team, amount, at, by }] — 1 รายการต่อเรื่องต่อเดือน
// team เก็บตอนกรอก (เรื่องย้ายทีมทีหลัง รายได้เดือนเก่ายังเป็นของทีมเดิม)
// กำไร = รายได้ − ค่าเหรียญของเรื่องในเดือนนั้น (coin_usage × ราคาเฉลี่ยต่อเหรียญ)
let incomeMonth = todayDateStr().slice(0, 7);
let incomeShowAll = false;   // รวมเรื่องดรอป/จบที่ยังไม่มียอดเดือนนี้

function shiftMonth(key, d){
  const [y, m] = key.split('-').map(Number);
  const t = new Date(y, m - 1 + d, 1);
  return t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0');
}
function incomeEntry(storyId, month){ return income.find(x=>x.storyId === storyId && x.month === month) || null; }
// ค่าเหรียญเป็นบาท แยกตามเรื่อง (และทีม) ของเดือน
function coinCostByStory(month){
  const st = coinStats(), out = {};
  coinUsage.forEach(u=>{
    if((u.date || '').slice(0, 7) !== month || !u.storyId) return;
    const o = out[u.storyId] = out[u.storyId] || { baht: 0, coins: 0, team: u.team };
    o.coins += Number(u.coins || 0);
    o.baht += Number(u.coins || 0) * (st[u.platform] ? st[u.platform].rate : 0);
  });
  return out;
}
// ค่าเหรียญรวมของทีมในเดือน (รวมรายการที่ใส่เอง ไม่ผูกเรื่อง)
function coinCostByTeam(month){
  const st = coinStats(), out = {};
  coinUsage.forEach(u=>{
    if((u.date || '').slice(0, 7) !== month) return;
    out[u.team] = (out[u.team] || 0) + Number(u.coins || 0) * (st[u.platform] ? st[u.platform].rate : 0);
  });
  return out;
}
function money(n){ const v = Math.round(n || 0); return (v < 0 ? '−฿' : '฿') + fmtBaht(Math.abs(v)); }

function renderIncome(){
  const container = document.getElementById('mainContent');
  const month = incomeMonth;
  const cost = coinCostByStory(month);
  const inMonth = income.filter(x=>x.month === month);
  // แถว: เรื่องของทีมที่ดู (ยังไม่ดรอป) + เรื่องที่มีรายได้/ค่าเหรียญเดือนนี้ของทีมที่ดู
  const teamOk = t => !viewTeam || t === viewTeam;
  const ids = new Set();
  recurring.forEach(r=>{
    const has = inMonth.some(x=>x.storyId === r.id && teamOk(x.team)) || (cost[r.id] && teamOk(cost[r.id].team));
    if(has || (inView(r) && (incomeShowAll || !isEffectivelyDropped(r)))) ids.add(r.id);
  });
  const rows = recurring.filter(r=>ids.has(r.id))
    .sort((a, b)=>String(a.code || '').localeCompare(String(b.code || ''), 'th', { numeric: true }) || displayName(a).localeCompare(displayName(b), 'th'));
  // เรื่องที่ถูกลบออกจากงานประจำแล้ว แต่มีรายได้เดือนนี้
  const orphans = inMonth.filter(x=>teamOk(x.team) && !recurring.some(r=>r.id === x.storyId));

  // การ์ดสรุปทุกทีม
  const teamCost = coinCostByTeam(month);
  const cards = teams.map(t=>{
    const inc = inMonth.filter(x=>x.team === t.id).reduce((s, x)=>s + Number(x.amount || 0), 0);
    const c = teamCost[t.id] || 0;
    return `<div class="exp-card${viewTeam === t.id ? ' inc-card-on' : ''}"><div class="exp-card-label">${esc(t.name)} · ${esc(monthThaiLabel(month))}</div>
      <div class="exp-card-val">${money(inc - c)}</div>
      <div class="coin-sub">รายได้ ${money(inc)} − ค่าเหรียญ ${money(c)}</div></div>`;
  }).join('');

  let sumInc = 0, sumCost = 0;
  const rowHtml = r=>{
    const e = incomeEntry(r.id, month);
    const amt = e ? Number(e.amount || 0) : 0;
    const c = cost[r.id] ? cost[r.id].baht : 0;
    sumInc += amt; sumCost += c;
    const t = e ? e.team : teamOf(r);
    return `<tr${isEffectivelyDropped(r) ? ' class="inc-dropped"' : ''}>
      <td>${sourceBadgeHtml(r)}<b>${esc(r.code || '')}</b> ${esc(displayName(r))}${!viewTeam && multiTeam() ? ` <small class="inc-team">${esc(teamName(t))}</small>` : ''}</td>
      <td><input type="number" class="inc-input" data-id="${r.id}" value="${e ? esc(e.amount) : ''}" placeholder="0" onchange="setIncome('${r.id}', this.value)"></td>
      <td class="inc-cost" title="${cost[r.id] ? fmtCoin(cost[r.id].coins) + ' เหรียญ' : ''}">${c ? money(c) : '-'}</td>
      <td class="${amt - c < 0 ? 'coin-warn' : 'inc-profit'}">${amt || c ? money(amt - c) : '-'}</td>
    </tr>`;
  };
  const body = rows.map(rowHtml).join('') + orphans.map(x=>{
    sumInc += Number(x.amount || 0);
    return `<tr class="inc-dropped"><td><b>${esc(x.code || '')}</b> <small>(ลบจากงานประจำแล้ว)</small></td><td>${money(x.amount)}</td><td>-</td><td>${money(x.amount)}</td></tr>`;
  }).join('');

  container.innerHTML = `<div class="exp-dash">${cards}</div>
    <div class="toolbar">
      <button class="btn btn-ghost" onclick="incomeMonth=shiftMonth(incomeMonth,-1);renderIncome()">◀</button>
      <input type="month" value="${month}" onchange="if(this.value){incomeMonth=this.value;renderIncome()}" class="inc-month">
      <button class="btn btn-ghost" onclick="incomeMonth=shiftMonth(incomeMonth,1);renderIncome()">▶</button>
      <div class="filter-chip ${incomeShowAll ? 'active' : ''}" onclick="incomeShowAll=!incomeShowAll;renderIncome()">${incomeShowAll ? '✓ ' : ''}รวมเรื่องดรอป/จบ</div>
      <button class="btn btn-ghost" onclick="exportIncomeXlsx()" title="ดาวน์โหลดตารางเดือนนี้เป็นไฟล์ Excel">📤 Export Excel</button>
      <button class="btn btn-ghost" onclick="importIncomeXlsx()" title="นำเข้ายอดรายได้จากไฟล์ Excel/CSV: ต้องมีคอลัมน์ รหัส และ รายได้ (เดือน ไม่บังคับ)">📥 Import Excel</button>
    </div>
    <div class="coin-note">กรอกรายได้ของแต่ละเรื่องในเดือนนี้ (บาท) — บันทึกเองเมื่อกดออกจากช่อง · ค่าเหรียญคิดจากตอนที่ใส่ตอนค้างในเดือนนี้ × ราคาเฉลี่ยต่อเหรียญ · ${viewTeam ? 'แสดงเฉพาะ' + esc(teamName(viewTeam)) + ' (สลับทีมที่แถบบนสุด)' : 'แสดงทุกทีม'}</div>
    <div class="table-wrap"><table class="data-table inc-table">
      <thead><tr><th>เรื่อง</th><th>รายได้</th><th>ค่าเหรียญ</th><th>กำไร</th></tr></thead>
      <tbody>${body || '<tr><td colspan="4" class="empty-state">ไม่มีเรื่อง</td></tr>'}</tbody>
      <tfoot><tr><th>รวม ${rows.length + orphans.length} เรื่อง</th><th>${money(sumInc)}</th><th>${money(sumCost)}</th><th class="${sumInc - sumCost < 0 ? 'coin-warn' : 'inc-profit'}">${money(sumInc - sumCost)}</th></tr></tfoot>
    </table></div>`;
}
async function setIncome(storyId, raw){
  const r = recurring.find(x=>x.id === storyId);
  if(!r) return;
  const v = String(raw).trim() === '' ? null : parseFloat(raw);
  if(v !== null && isNaN(v)){ showToast('ใส่ตัวเลข'); return; }
  const e = incomeEntry(storyId, incomeMonth);
  const before = e ? Number(e.amount || 0) : null;
  if(v === null || v === 0){
    if(!e) return;
    income = income.filter(x=>x !== e);
  } else if(e){
    if(before === v) return;
    e.amount = v; e.at = new Date().toISOString(); e.by = myPerson || currentUserName() || '';
  } else {
    income.push({ id: uid('in'), month: incomeMonth, storyId, code: r.code || '', team: teamOf(r), amount: v, at: new Date().toISOString(), by: myPerson || currentUserName() || '' });
  }
  logActivity(`รายได้ ${monthThaiLabel(incomeMonth)} "${r.code || displayName(r)}" ${before === null ? '' : money(before) + ' → '}${v ? money(v) : 'ลบ'}`);
  renderIncome();
  // ไปช่องถัดไปต่อได้เลย (วาดใหม่แล้ว focus หาย)
  const inputs = [...document.querySelectorAll('.inc-input')];
  const i = inputs.findIndex(x=>x.dataset.id === storyId);
  if(i >= 0 && inputs[i + 1]) inputs[i + 1].focus();
  await persistData(false);
}

// ===== Excel: export ตารางเดือนที่ดูอยู่ / import ยอดรายได้ (คอลัมน์ รหัส + รายได้ · เดือน ไม่บังคับ) =====
function exportIncomeXlsx(){
  const month = incomeMonth, cost = coinCostByStory(month);
  const rows = [['เดือน', 'รหัส', 'เรื่อง', 'ทีม', 'รายได้', 'ค่าเหรียญ', 'กำไร']];
  document.querySelectorAll('.inc-input').forEach(inp=>{
    const r = recurring.find(x=>x.id === inp.dataset.id);
    if(!r) return;
    const e = incomeEntry(r.id, month);
    const amt = e ? Number(e.amount || 0) : 0, c = Math.round(cost[r.id] ? cost[r.id].baht : 0);
    rows.push([month, r.code || '', displayName(r), teamName(e ? e.team : teamOf(r)), amt || '', c || '', amt || c ? amt - c : '']);
  });
  const tag = viewTeam ? teamName(viewTeam) : 'ทุกทีม';
  downloadXlsx(`รายได้-${tag}-${month}.xlsx`, `รายได้ ${month}`, rows, [10, 14, 36, 10, 12, 12, 12]);
}
function importIncomeXlsx(){
  const inp = document.createElement('input');
  inp.type = 'file';
  inp.accept = '.xlsx,.csv';
  inp.onchange = ()=>{ if(inp.files[0]) importIncomeFile(inp.files[0]); };
  inp.click();
}
function cellMonth(v, fallback){
  if(typeof v === 'number' && v > 20000){   // วันที่แบบ Excel (นับวันจาก 1899-12-30)
    const d = new Date(Math.round((v - 25569) * 86400000));
    return d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0');
  }
  const m = /(\d{4})[-/.](\d{1,2})/.exec(String(v || ''));
  return m ? m[1] + '-' + m[2].padStart(2, '0') : fallback;
}
async function importIncomeFile(file){
  let rows;
  try{ rows = await readSheetFile(file); }catch(e){ showToast('อ่านไฟล์ไม่ได้ — ' + (e.message || e)); return; }
  const norm = s => String(s == null ? '' : s).trim().toLowerCase();
  const hi = rows.findIndex(r=>r.some(c=>norm(c).includes('รหัส')) && r.some(c=>norm(c).includes('รายได้')));
  if(hi < 0){ showToast('ไม่พบหัวตาราง — ต้องมีคอลัมน์ "รหัส" และ "รายได้"'); return; }
  const H = rows[hi].map(norm);
  const cCode = H.findIndex(h=>h.includes('รหัส')), cAmt = H.findIndex(h=>h.includes('รายได้')), cMonth = H.findIndex(h=>h.includes('เดือน'));
  const plan = [], notFound = [], dup = [];
  rows.slice(hi + 1).forEach(r=>{
    const code = String(r[cCode] == null ? '' : r[cCode]).trim();
    const raw = r[cAmt];
    const amt = typeof raw === 'number' ? raw : parseFloat(String(raw || '').replace(/[,฿\s]/g, ''));
    if(!code || !amt) return;
    const hits = recurring.filter(x=>norm(x.code) === norm(code));
    if(!hits.length){ notFound.push(code); return; }
    if(hits.length > 1){ dup.push(code); return; }
    plan.push({ r: hits[0], amt, month: cellMonth(cMonth >= 0 ? r[cMonth] : '', incomeMonth) });
  });
  if(!plan.length){ showToast('ไม่มีแถวที่ใส่ได้' + (notFound.length ? ' — ไม่พบรหัส: ' + notFound.slice(0, 5).join(', ') : '')); return; }
  const months = [...new Set(plan.map(p=>p.month))].sort();
  const changed = plan.filter(p=>{ const e = incomeEntry(p.r.id, p.month); return !e || Number(e.amount) !== p.amt; });
  const total = plan.reduce((s, p)=>s + p.amt, 0);
  const msg = `ไฟล์ ${file.name}\nเดือน: ${months.map(monthThaiLabel).join(', ')}\nใส่ได้ ${plan.length} เรื่อง (เปลี่ยนจากเดิม ${changed.length}) · รวม ${money(total)}`
    + (notFound.length ? `\nไม่พบรหัส ${notFound.length}: ${notFound.slice(0, 8).join(', ')}${notFound.length > 8 ? ' …' : ''}` : '')
    + (dup.length ? `\nรหัสซ้ำหลายเรื่อง (ข้าม) ${dup.length}: ${dup.slice(0, 8).join(', ')}` : '')
    + '\n\nยอดของเรื่องที่มีอยู่แล้วจะถูกแทนด้วยยอดในไฟล์';
  if(!await uiConfirm(msg, 'นำเข้ารายได้')) return;
  const now = new Date().toISOString(), by = myPerson || currentUserName() || '';
  changed.forEach(p=>{
    const e = incomeEntry(p.r.id, p.month);
    if(e){ e.amount = p.amt; e.at = now; e.by = by; }
    else income.push({ id: uid('in'), month: p.month, storyId: p.r.id, code: p.r.code || '', team: teamOf(p.r), amount: p.amt, at: now, by });
  });
  logActivity(`นำเข้ารายได้จาก Excel ${months.map(monthThaiLabel).join(', ')} · ${changed.length} เรื่อง · รวม ${money(total)}`);
  if(months.length === 1) incomeMonth = months[0];
  renderIncome();
  await persistData(false);
  showToast(`นำเข้าแล้ว ${changed.length} เรื่อง`);
}
