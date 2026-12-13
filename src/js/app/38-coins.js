// ===== เหรียญ: เติมจากบัญชีกลาง · ใช้แยกตามทีม =====
// - เติม = รายการค่าใช้จ่ายที่ใส่จำนวนเหรียญ (e.coins) -> ราคาเฉลี่ยต่อเหรียญของแต่ละเว็บ
// - ใช้ = coin_usage [{ id, at, date, team, platform, coins, eps, code, storyId, by, note }]
//   บันทึกเองตอน "ใส่ตอนค้าง" (โหลดตอนมาแล้ว) ตอนละ coinsPerEp ของเรื่อง · ใส่เองเพิ่มได้ (เรื่องเปิดใหม่ / ปรับยอด)
// - ค่าใช้จ่ายของทีม = เหรียญที่ทีมใช้ × ราคาเฉลี่ยต่อเหรียญ
const COIN_PLATFORMS = {
  ridi:    { label: 'Ridi',    host: 'ridibooks.com', perEp: 300, unit: '캐시',
             packs: [[5000, 175], [10000, 350], [20000, 700], [30000, 1050], [50000, 1750], [100000, 3525], [200000, 7075]] },
  lezhin:  { label: 'Lezhin',  host: 'lezhin.com',    perEp: 3,   unit: '코인',
             packs: [[25, '5,000₩'], [60, '10,000₩'], [140, '20,000₩'], [350, '50,000₩'], [650, '90,000₩']] },
  toptoon: { label: 'Toptoon', host: 'toptoon.com',   perEp: 3,   unit: '코인',
             packs: [[50, '11,000₩'], [122, '22,000₩'], [203, '33,000₩'], [383, '55,000₩'], [795, '99,000₩'], [1590, '198,000₩']] },
  mrblue:  { label: 'Mr.Blue', host: 'mrblue.com',    perEp: 300, unit: '캐시',
             packs: [[3000, '3,000₩'], [5000, '5,000₩'], [10000, '10,000₩'], [30000, '30,000₩'], [50000, '50,000₩'], [100000, '100,000₩'], [150000, '150,000₩'], [200000, '200,000₩'], [300000, '300,000₩']] },
};
// ชื่อแพลตฟอร์มที่พิมพ์ในค่าใช้จ่าย ("Ridi", "Mrblue", "Mr.Blue") -> key
function coinPlatformKey(s){
  const k = String(s || '').toLowerCase().replace(/[^a-z]/g, '');
  return COIN_PLATFORMS[k] ? k : null;
}
function storyPlatform(item){
  const s = item && sourceInfo(item.link);
  return s ? (Object.keys(COIN_PLATFORMS).find(k=>COIN_PLATFORMS[k].host === s.host) || null) : null;
}
// เหรียญต่อตอนของเรื่อง: ตั้งรายเรื่องได้ (Lezhin 1–4) ไม่ตั้ง = ค่าของเว็บ
function coinsPerEp(item){
  const n = Number(item && item.coinsPerEp);
  if(n > 0) return n;
  const p = storyPlatform(item);
  return p ? COIN_PLATFORMS[p].perEp : 0;
}
// โหลดตอนมาแล้ว (ใส่ตอนค้าง) = ซื้อแล้ว -> บันทึกเหรียญให้ทีมของเรื่อง
function recordCoinUse(item, eps){
  const p = storyPlatform(item), per = coinsPerEp(item);
  if(!p || !per || !eps || !eps.length) return;
  const now = new Date();
  coinUsage.push({ id: uid('cu'), at: now.toISOString(), date: todayDateStr(), team: teamOf(item), platform: p,
    coins: per * eps.length, eps: eps.map(e=>String(e)), code: item.code || '', storyId: item.id, by: myPerson || currentUserName() || '' });
}

// แก้เหรียญต่อตอนของเรื่องทีหลัง: คิดตอนที่ใส่ไปแล้วของเรื่องนี้ใหม่ตามค่าใหม่ (ถามก่อน)
// เฉพาะรายการที่ระบบบันทึกเองจากตอนค้าง (มีเลขตอน) — รายการที่ใส่เองไม่แตะ
async function recalcCoinUse(item){
  const per = coinsPerEp(item);
  const rows = coinUsage.filter(u=>u.storyId === item.id && u.eps && u.eps.length && u.coins !== per * u.eps.length);
  if(!per || !rows.length) return;
  const before = rows.reduce((s, u)=>s + Number(u.coins || 0), 0);
  const after = rows.reduce((s, u)=>s + per * u.eps.length, 0);
  const name = displayName(item) || item.code || '';
  if(!await uiConfirm(`คิดเหรียญของตอนที่ใส่ไปแล้วใหม่ด้วยไหม?\n"${name}" ${rows.length} รายการ (${rows.reduce((s, u)=>s + u.eps.length, 0)} ตอน): ${fmtCoin(before)} → ${fmtCoin(after)} เหรียญ\nไม่คิดใหม่ = รายการเดิมคงเดิม ค่าใหม่ใช้กับตอนที่ใส่ต่อจากนี้`, 'คิดใหม่')) return;
  rows.forEach(u=>{ u.coins = per * u.eps.length; });
  logActivity(`คิดเหรียญใหม่ "${name}" ${fmtCoin(before)} → ${fmtCoin(after)} (ตอนละ ${per})`);
}

// ราคาเฉลี่ย (บาท/เหรียญ) จากรายการเติมที่ใส่จำนวนเหรียญ
function coinStats(){
  const st = {};
  Object.keys(COIN_PLATFORMS).forEach(k=>{ st[k] = { baht: 0, bought: 0, used: 0 }; });
  expenses.forEach(e=>{
    const k = coinPlatformKey(e.platform), c = Number(e.coins);
    if(k && c > 0){ st[k].baht += Number(e.amount || 0); st[k].bought += c; }
  });
  coinUsage.forEach(u=>{ if(st[u.platform]) st[u.platform].used += Number(u.coins || 0); });
  Object.values(st).forEach(s=>{ s.rate = s.bought ? s.baht / s.bought : 0; });
  return st;
}
function fmtCoin(n){ return Number(n || 0).toLocaleString('th-TH'); }

// ส่วนสรุปในแท็บค่าใช้จ่าย: ราคาต่อเหรียญ · เหรียญคงเหลือ · ทีมไหนใช้ไปเท่าไหร่ (ตามเดือนที่เลือก)
let coinLogOpen = false;
function coinSectionHtml(month){
  const st = coinStats();
  const inMonth = u => month === 'all' || (u.date || '').slice(0, 7) === month;
  const used = coinUsage.filter(inMonth);
  const tids = [...new Set([...teams.map(t=>t.id), ...used.map(u=>u.team)])];
  const plats = Object.keys(COIN_PLATFORMS).filter(k=>st[k].bought || st[k].used);
  const byTeam = {};
  tids.forEach(t=>{ byTeam[t] = { baht: 0, plats: {} }; });
  used.forEach(u=>{
    const b = byTeam[u.team] = byTeam[u.team] || { baht: 0, plats: {} };
    b.plats[u.platform] = (b.plats[u.platform] || 0) + Number(u.coins || 0);
    b.baht += Number(u.coins || 0) * (st[u.platform] ? st[u.platform].rate : 0);
  });
  const label = month === 'all' ? 'ทั้งหมด' : monthThaiLabel(month);
  const teamCards = tids.map(t=>{
    const b = byTeam[t];
    const parts = Object.keys(b.plats).map(k=>`${COIN_PLATFORMS[k].label} ${fmtCoin(b.plats[k])}`).join(' · ');
    return `<div class="exp-card"><div class="exp-card-label">🪙 ${esc(teamName(t))} ใช้ไป (${esc(label)})</div>
      <div class="exp-card-val">≈ ฿${fmtBaht(Math.round(b.baht))}</div>
      <div class="coin-sub">${parts || 'ยังไม่มี'}</div></div>`;
  }).join('');
  const platRows = plats.map(k=>{
    const s = st[k], P = COIN_PLATFORMS[k];
    return `<tr><td><b>${P.label}</b></td>
      <td>${s.rate ? '฿' + s.rate.toFixed(s.rate < 1 ? 4 : 2) : '<span class="coin-warn">ยังไม่มียอดเติมที่ใส่เหรียญ</span>'}</td>
      <td>${fmtCoin(s.bought)}</td><td>${fmtCoin(s.used)}</td>
      <td class="${s.bought - s.used < 0 ? 'coin-warn' : ''}">${fmtCoin(s.bought - s.used)} ${P.unit}</td></tr>`;
  }).join('');
  const log = used.slice().sort((a, b)=>(b.at || '').localeCompare(a.at || ''));
  return `<div class="coin-wrap">
    <div class="coin-head"><span>🪙 เหรียญ — แยกตามทีม</span>
      <span><button class="btn btn-ghost" onclick="openCoinUseModal()">+ ใช้เหรียญ (ใส่เอง)</button>
      <button class="btn btn-ghost" onclick="coinLogOpen=!coinLogOpen;renderExpenses()">${coinLogOpen ? '▲ ซ่อนรายการ' : '▼ รายการใช้ (' + log.length + ')'}</button></span></div>
    <div class="exp-dash">${teamCards}</div>
    ${plats.length ? `<div class="table-wrap"><table class="data-table coin-table"><thead><tr><th>เว็บ</th><th>บาท/เหรียญ (เฉลี่ย)</th><th>เติม</th><th>ใช้</th><th>คงเหลือตามระบบ</th></tr></thead><tbody>${platRows}</tbody></table></div>
      <div class="coin-note">นับตั้งแต่เริ่มใส่จำนวนเหรียญ · ใส่ตอนค้าง 1 ตอน = ใช้เหรียญตามเว็บ (Ridi 300 · Toptoon 3 · Mr.Blue 300 · Lezhin ตั้งรายเรื่อง ค่าเริ่มต้น 3) · คงเหลือไม่ตรงกับในแอป = มีตอนที่ลืมใส่</div>` : ''}
    ${coinLogOpen ? `<div class="table-wrap"><table class="data-table coin-table"><thead><tr><th>วันที่</th><th>ทีม</th><th>เว็บ</th><th>เรื่อง / ตอน</th><th>เหรียญ</th><th>โดย</th><th></th></tr></thead><tbody>
      ${log.map(u=>`<tr><td>${esc(u.date || '')}</td><td>${esc(teamName(u.team))}</td><td>${esc(COIN_PLATFORMS[u.platform] ? COIN_PLATFORMS[u.platform].label : u.platform)}</td>
        <td>${esc(u.code || '')}${u.eps && u.eps.length ? ' · ' + esc(u.eps.join(', ')) : ''}${u.note ? ' · ' + esc(u.note) : ''}</td><td>${fmtCoin(u.coins)}</td><td>${esc(u.by || '')}</td>
        <td><button class="icon-btn" onclick="deleteCoinUse('${u.id}')" title="ลบรายการนี้ (บันทึกผิด)">✕</button></td></tr>`).join('') || '<tr><td colspan="7" class="empty-state">ยังไม่มีรายการ</td></tr>'}
    </tbody></table></div>` : ''}
  </div>`;
}
async function deleteCoinUse(id){
  const u = coinUsage.find(x=>x.id === id);
  if(!u || !await uiConfirm(`ลบรายการใช้ ${fmtCoin(u.coins)} เหรียญ (${u.code || COIN_PLATFORMS[u.platform].label})?`, 'ลบรายการ')) return;
  coinUsage = coinUsage.filter(x=>x.id !== id);
  logActivity(`ลบรายการใช้เหรียญ ${teamName(u.team)} ${fmtCoin(u.coins)} (${u.code || u.platform})`);
  renderExpenses();
  await persistData(false);
}
// ใช้เหรียญแบบใส่เอง (เรื่องเปิดใหม่ / ซื้อเกิน / ปรับยอด — ใส่ติดลบ = คืน)
function openCoinUseModal(){
  const old = document.getElementById('modalCoinUse'); if(old) old.remove();
  const back = document.createElement('div');
  back.className = 'modal-backdrop show';
  back.id = 'modalCoinUse';
  back.innerHTML = `<div class="modal" style="max-width:420px;">
    <h3>🪙 ใช้เหรียญ (ใส่เอง)</h3>
    <div class="field"><label>ทีม</label><select id="cuTeam">${teams.map(t=>`<option value="${t.id}">${esc(t.name)}</option>`).join('')}</select></div>
    <div class="field"><label>เว็บ</label><select id="cuPlat">${Object.keys(COIN_PLATFORMS).map(k=>`<option value="${k}">${COIN_PLATFORMS[k].label}</option>`).join('')}</select></div>
    <div class="field"><label>จำนวนเหรียญ (ติดลบ = คืน)</label><input id="cuCoins" type="number" placeholder="เช่น 900"></div>
    <div class="field"><label>หมายเหตุ</label><input id="cuNote" type="text" placeholder="เช่น 18-120 ตอน 1–3"></div>
    <div class="modal-actions">
      <button type="button" class="btn btn-ghost" onclick="closeModal('modalCoinUse')">ยกเลิก</button>
      <button type="button" class="btn btn-primary" onclick="saveCoinUse()">บันทึก</button>
    </div></div>`;
  document.body.appendChild(back);
  document.getElementById('cuTeam').value = String(defaultTeam());
  setTimeout(()=>document.getElementById('cuCoins').focus(), 50);
}
async function saveCoinUse(){
  const coins = parseFloat(document.getElementById('cuCoins').value);
  if(!coins){ showToast('ใส่จำนวนเหรียญ'); return; }
  const team = parseInt(document.getElementById('cuTeam').value, 10) || 1;
  const platform = document.getElementById('cuPlat').value;
  const note = document.getElementById('cuNote').value.trim();
  coinUsage.push({ id: uid('cu'), at: new Date().toISOString(), date: todayDateStr(), team, platform, coins, eps: [], code: '', note, by: myPerson || currentUserName() || '' });
  logActivity(`ใช้เหรียญ (ใส่เอง) ${teamName(team)} ${COIN_PLATFORMS[platform].label} ${fmtCoin(coins)}${note ? ' · ' + note : ''}`);
  closeModal('modalCoinUse');
  document.getElementById('modalCoinUse').remove();
  renderExpenses();
  await persistData(false);
}

// หน้าเพิ่มค่าใช้จ่าย: เลือกแพ็กเติมเงิน -> ใส่จำนวนเหรียญ (Ridi ใส่ราคาบาทให้ด้วย)
function renderCoinPacks(){
  const el = document.getElementById('xPacks');
  if(!el) return;
  const k = coinPlatformKey(document.getElementById('xPlatform').value);
  if(!k){ el.innerHTML = ''; return; }
  const P = COIN_PLATFORMS[k];
  el.innerHTML = P.packs.map(([c, price])=>`<button type="button" class="coin-pack" onclick="pickCoinPack(${c}, ${typeof price === 'number' ? price : 0})">${fmtCoin(c)} ${P.unit}<small>${typeof price === 'number' ? '฿' + fmtBaht(price) : price}</small></button>`).join('');
}
function pickCoinPack(coins, baht){
  document.getElementById('xCoins').value = coins;
  if(baht) document.getElementById('xAmount').value = baht;
  else document.getElementById('xAmount').focus();
}
