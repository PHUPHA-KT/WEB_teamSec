// ===== เรื่องเปิดใหม่ (แทน renderNewStories เดิม) =====
// - แบ่ง กำลังทำ / ยังไม่เริ่ม / เสร็จแล้ว (เสร็จแล้วยุบไว้)
// - badge บอก 2/4 + บอกว่าใครยังไม่ติ๊ก
// - ชิป ⭐ ที่ฉันยังไม่ติ๊ก
// - เพิ่มเมื่อ X วันก่อน (จาก createdAt — ของเก่าไม่มีก็ไม่โชว์)
// - ปุ่ม → ย้ายเข้างานประจำ ได้ทุกการ์ด ไม่ต้องรอติ๊กครบ (กรอก modal ให้)
//   ครบแล้ว = การ์ดลงถังขยะทันที / ยังไม่ครบ = การ์ดอยู่ต่อ (promotedId) จนคนสุดท้ายติ๊กแล้วลงถังขยะเอง
let newShowDone = false;
let newMineOnly = false;
let promoteFromNewId = null;   // เรื่องเปิดใหม่ที่กำลังถูกย้ายเข้างานประจำ (saveNewRecurring ใช้)

function newStoryProgress(item){
  const c = item.contrib || {};
  const members = teamMembers(teamOf(item));
  const missing = members.filter(p=>!c[p]);
  return { done: members.length - missing.length, total: members.length, missing };
}
// งานประจำที่การ์ดนี้ถูกย้ายไปแล้ว (ถ้างานประจำถูกลบไป = ถือว่ายังไม่ได้ย้าย)
function promotedTarget(item){
  return item.promotedId ? recurring.find(r=>r.id===item.promotedId) || null : null;
}
function agoLabel(iso){
  if(!iso) return '';
  const d = Math.floor((Date.now() - Date.parse(iso)) / 86400000);
  if(isNaN(d) || d < 0) return '';
  if(d === 0) return 'เพิ่มวันนี้';
  if(d === 1) return 'เพิ่มเมื่อวาน';
  if(d < 30) return 'เพิ่มเมื่อ ' + d + ' วันก่อน';
  return 'เพิ่มเมื่อ ' + Math.floor(d/30) + ' เดือนก่อน';
}
// "3-18-30-선생님과 산다!" -> {code:"3-18-30", name:"선생님과 산다!"} / "18-25" -> {code:"18-25", name:"18-25"}
function splitCodeName(str){
  // ชื่อต้องมีตัวอักษรที่ไม่ใช่เลข/ขีด ไม่งั้น "18-25" จะถูกแยกเป็น 18 กับ 25
  const m = String(str||'').trim().match(/^((?:\d+-)*\d+)-(.*[^\d-].*)$/);
  if(m) return { code: m[1], name: m[2].trim() };
  return { code: String(str||'').trim(), name: String(str||'').trim() };
}

function renderNewStories(){
  const container = document.getElementById('mainContent');
  const activeEl = document.activeElement;
  const searchWasFocused = activeEl && activeEl.id === 'searchBox2';

  const mineChip = myPerson
    ? `<div class="filter-chip ${newMineOnly?'active':''}" onclick="newMineOnly=!newMineOnly;renderNewStories()">⭐ ที่ฉันยังไม่ติ๊ก (${esc(myPerson)})</div>`
    : `<div class="filter-chip" style="opacity:.6" onclick="promptSetMe()">⭐ ที่ฉันยังไม่ติ๊ก — ตั้งชื่อก่อน</div>`;
  let html = `
    <div class="toolbar">
      ${searchBoxHtml('searchBox2', 'ค้นหา...')}
      <button class="btn btn-primary" onclick="openNewModal()">+ เพิ่มเรื่องเปิดใหม่</button>
      <button class="btn btn-ghost" onclick="openNewHistory()" title="เรื่องเปิดใหม่ทั้งหมด: มาเมื่อ / ใครได้ตอนไหน / เสร็จวันไหน">📜 ประวัติ</button>
    </div>
    <div class="chip-scroll" style="margin-bottom:10px;">${mineChip}</div>
  `;

  const q = searchText.toLowerCase();
  const filtered = newStories.filter(item=>{
    if(!inView(item)) return false;
    if(q && !((item.code||'').toLowerCase().includes(q) || (item.name||'').toLowerCase().includes(q))) return false;
    if(newMineOnly && myPerson && ((item.contrib||{})[myPerson] || !teamMembers(teamOf(item)).includes(myPerson))) return false;
    return true;
  });

  const groups = { progress: [], none: [], done: [] };
  filtered.forEach(item=>{
    const pr = newStoryProgress(item);
    if(pr.done === pr.total) groups.done.push(item);
    else if(pr.done > 0) groups.progress.push(item);
    else groups.none.push(item);
  });
  // ใหม่สุดก่อน (ของเก่าไม่มี createdAt ไปท้าย)
  const byNewest = (a,b)=> (b.createdAt||'').localeCompare(a.createdAt||'');
  Object.values(groups).forEach(g=>g.sort(byNewest));

  const cardHtml = item => {
    const pr = newStoryProgress(item);
    const isDone = pr.done === pr.total;
    let statusClass='status-none', statusLabel='ยังไม่เริ่ม';
    if(isDone){ statusClass='status-done'; statusLabel='เสร็จแล้ว'; }
    else if(pr.done>0){ statusClass='status-progress'; statusLabel=`กำลังทำ ${pr.done}/${pr.total}`; }
    const ago = agoLabel(item.createdAt);
    const promoted = promotedTarget(item);
    const metaBits = [];
    if(!isDone && pr.done>0 && !promoted) metaBits.push('เหลือ: ' + pr.missing.map(esc).join(', '));
    if(ago) metaBits.push(ago);
    return `<div class="new-card">
      <div class="new-card-top">
        <div>
          <div class="new-code">${esc(item.code)}${newDaysBadgeHtml(item)}</div>
          ${item.link?`<a href="${safeUrl(item.link)}" target="_blank" style="font-size:12px;color:#1c6fd1;margin-right:8px;">🔗 ลิงก์</a>`:''}
          ${item.gdrive?`<a href="${safeUrl(item.gdrive)}" target="_blank" style="font-size:12px;color:#1a9c6b;">📁 Drive</a>`:''}
          ${metaBits.length?`<div class="sched-meta">${metaBits.join(' · ')}</div>`:''}
        </div>
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;justify-content:flex-end;">
          <span class="status-badge ${statusClass}">${statusLabel}</span>
          ${promoted
            ? `<span class="promoted-badge" title="เข้างานประจำแล้ว การ์ดนี้จะหายเองเมื่อทุกคนติ๊กครบ">✓ อยู่ในงานประจำแล้ว${pr.missing.length ? ' · รอ: ' + pr.missing.map(esc).join(', ') : ''}</span>`
            : `<button class="btn btn-ghost sched-act ${isDone?'sched-act-ok':''}" onclick="promoteNewToRecurring('${item.id}')" title="ย้ายไปเป็นงานประจำรายสัปดาห์ (ไม่ต้องรอติ๊กครบ)">→ งานประจำ</button>`}
          <button class="btn btn-ghost sched-act" onclick="openSplitModal('${item.id}')" title="แบ่งตอนให้สมาชิกทีม">✂ ${item.split ? 'ตอน ' + item.split.from + '–' + item.split.to : 'แบ่งตอน'}</button>
          <button class="icon-btn" onclick="openNewModal('${item.id}')" title="แก้ไข" style="color:#6b7480;">✎</button>
          <button class="icon-btn" onclick="deleteNewStory('${item.id}')">✕</button>
        </div>
      </div>
      <div class="contrib-grid">
        ${!viewTeam && multiTeam() ? `<span class="contrib-team">${esc(teamName(teamOf(item)))}</span>` : ''}${teamMembers(teamOf(item)).map(p=>`
          <label class="contrib-item ${(item.contrib||{})[p]?'on':''}">
            <input type="checkbox" ${(item.contrib||{})[p]?'checked':''} onchange="toggleContrib('${item.id}','${p}')">
            ${p}${splitEpsLabel(item, p)}
          </label>`).join('')}
      </div>
    </div>`;
  };
  const section = (title, list, extra, count) =>
    `<div class="sched-section-head"><span>${title} <small>${count==null?list.length:count}</small></span>${extra||''}</div>` + list.map(cardHtml).join('');

  if(!filtered.length){
    html += `<div class="empty-state">${newStories.length ? 'ไม่มีเรื่องที่ตรงตัวกรอง' : 'ยังไม่มีเรื่องเปิดใหม่ — กดปุ่ม "+ เพิ่มเรื่องเปิดใหม่"'}</div>`;
  } else {
    if(groups.progress.length) html += section('🔧 กำลังทำ', groups.progress);
    if(groups.none.length) html += section('⬜ ยังไม่เริ่ม', groups.none);
    if(!groups.progress.length && !groups.none.length) html += `<div class="empty-state" style="padding:18px 10px;">ไม่มีเรื่องที่ค้างอยู่ 🎉</div>`;
    if(groups.done.length){
      const toggle = `<button class="btn btn-ghost" style="font-size:12px;padding:5px 10px;" onclick="newShowDone=!newShowDone;renderNewStories()">${newShowDone?'ซ่อน':'ดู'}</button>`;
      html += section('✅ เสร็จแล้ว', newShowDone ? groups.done : [], toggle, groups.done.length);
    }
  }

  container.innerHTML = html;
  const sb2 = document.getElementById('searchBox2');
  sb2.addEventListener('input', e=>{ searchText=e.target.value; debounceSearch(renderNewStories); });
  if(searchWasFocused){
    sb2.focus({preventScroll:true});
    sb2.selectionStart = sb2.selectionEnd = sb2.value.length;
  }
}

// เปิด modal งานประจำโดยกรอกจากเรื่องเปิดใหม่ — เหลือเลือกแค่วันกับคนทำ
function promoteNewToRecurring(id){
  const item = newStories.find(n=>n.id===id);
  if(!item) return;
  if(promotedTarget(item)){ showToast('เรื่องนี้อยู่ในงานประจำแล้ว'); return; }
  openRecurringModal();
  const cn = splitCodeName(item.code);
  document.getElementById('rCode').value = cn.code;
  // ชื่อที่ติดมากับรหัส (เกาหลี/ญี่ปุ่น) = ต้นฉบับ -> เหลือกรอกชื่อแปลเอง
  const orig = cn.name !== cn.code ? cn.name : '';
  document.getElementById('rName').value = item.name || '';
  document.getElementById('rOrigName').value = orig;
  document.getElementById('rLink').value = item.link || '';
  document.getElementById('rDrive').value = item.gdrive || '';
  if(item.days && item.days.length){
    setDayChecks(item.days);
    document.getElementById('rMonthDates').value = item.monthDates ? item.monthDates.join(', ') : '';
    syncMonthDatesField();
  }
  const fromSchedule = schedulePersonFor(item);
  setPersonField(teamOfPerson(fromSchedule) || teamOf(item), fromSchedule);
  document.getElementById('recurringModalTitle').textContent = 'ย้ายเข้างานประจำ — เลือกวัน' + (fromSchedule ? ' (คนทำจากกำหนดการ: ' + fromSchedule + ')' : 'และคนทำ');
  promoteFromNewId = id;   // saveNewRecurring จะย้ายเรื่องเปิดใหม่ตัวนี้ลงถังขยะให้หลังบันทึก
}

async function toggleContrib(id, person){
  const item = newStories.find(n=>n.id===id);
  if(!item) return;
  item.contrib = item.contrib || {};
  // B2: ติ๊กแทนคนอื่น -> ถามก่อน (กันกดผิดช่อง)
  if(myPerson && person !== myPerson
     && !await uiConfirm(`${item.contrib[person] ? 'เอาติ๊กของ' : 'ติ๊กแทน'} ${person} ใน "${item.code}"?`, item.contrib[person] ? 'เอาออก' : 'ติ๊กแทน')){
    renderNewStories(); return;
  }
  const undoSnap = snapItem('new_stories', id);
  item.contrib[person] = !item.contrib[person];
  item.contribAt = item.contribAt || {};
  if(item.contrib[person]) item.contribAt[person] = new Date().toISOString(); else delete item.contribAt[person];
  offerUndo(`${item.contrib[person] ? 'ติ๊ก' : 'เอาติ๊กออก'} ${person} "${item.code}"`, [undoSnap]);
  logActivity(`${item.contrib[person] ? 'ติ๊ก' : 'เอาติ๊กออก'} "${item.code}" ช่อง ${person}${myPerson && person !== myPerson ? ' (แทน)' : ''}`);
  // อยู่ในงานประจำแล้ว + คนสุดท้ายติ๊ก -> การ์ดลงถังขยะเอง
  if(promotedTarget(item) && !newStoryProgress(item).missing.length){
    await moveToTrash('newstories', item);
    newStories = newStories.filter(n=>n.id!==id);
    logActivity(`"${item.code}" ติ๊กครบแล้ว — เอาออกจากเรื่องเปิดใหม่ (อยู่ในงานประจำแล้ว)`);
    showToast('ติ๊กครบแล้ว — การ์ดย้ายลงถังขยะ (เรื่องอยู่ในงานประจำแล้ว)');
  }
  renderNewStories(); renderStats();
  await persistNew(false);
}
async function deleteNewStory(id){
  if(!await uiConfirm('ลบเรื่องนี้? (ย้ายไปถังขยะ กู้คืนได้)', 'ลบเรื่อง')) return;
  const item = newStories.find(n=>n.id===id);
  if(item){ await moveToTrash('newstories', item); logActivity(`ลบเรื่องเปิดใหม่ "${item.name||item.code}"`); }
  newStories = newStories.filter(n=>n.id!==id);
  renderNewStories(); renderStats();
  await persistNew();
}
let editingNewId = null;
function openNewModal(id){
  editingNewId = id || null;
  scheduleSourceForNew = null;   // เปิดปกติ = ไม่ได้มาจากกำหนดการ
  const item = id ? newStories.find(n=>n.id===id) : null;
  document.getElementById('newModalTitle').textContent = item ? 'แก้ไขเรื่องเปิดใหม่' : 'เพิ่มเรื่องเปิดใหม่';
  document.getElementById('nCode').value = item ? (item.code||'') : '';
  document.getElementById('nLink').value = item ? (item.link||'') : '';
  document.getElementById('nDrive').value = item ? (item.gdrive||'') : '';
  setNewDayChecks(item ? item.days : [], item ? item.monthDates : null);
  fillTeamSelect('nTeam', item ? teamOf(item) : defaultTeam());
  openModal('modalNew');
}
async function saveNewStory(){
  const code = document.getElementById('nCode').value.trim();
  if(!code){ showToast('กรุณาใส่รหัสหรือชื่อเรื่อง'); return; }
  {
    const prev = editingNewId ? newStories.find(n=>n.id===editingNewId) : null;
    if((!prev || (prev.code || '') !== code) && !await confirmCodeUnique('newstories', code, editingNewId)) return;
  }
  const data = {
    code,
    link: document.getElementById('nLink').value.trim(),
    gdrive: document.getElementById('nDrive').value.trim(),
    days: readNewDays().length ? readNewDays() : undefined,
    monthDates: readNewDays().includes(MONTH_DAY) ? parseMonthDates(document.getElementById('nMonthDates').value) : undefined,
  };
  const team = readTeamField('nTeam');
  if(data.days && data.days.includes(MONTH_DAY) && !data.monthDates.length){ showToast('ใส่วันที่ของเดือน เช่น 8, 18, 28'); document.getElementById('nMonthDates').focus(); return; }
  if(editingNewId){
    const item = newStories.find(n=>n.id===editingNewId);
    if(!item){ showToast('เรื่องนี้ถูกลบไปแล้ว'); closeModal('modalNew'); return; }
    Object.assign(item, data); // เก็บ contrib (ใครทำแล้วบ้าง) ไว้เหมือนเดิม
    setTeam(item, team);
  } else {
    newStories.push({ id: uid('n'), ...data, name:'', createdAt: new Date().toISOString(), contrib: Object.fromEntries(teamMembers(team).map(p=>[p, false])) });
    setTeam(newStories[newStories.length-1], team);
    logActivity(`เพิ่มเรื่องเปิดใหม่ "${data.code}"`);
    const src = scheduleSourceForNew && scheduleEntries.find(e=>e.id===scheduleSourceForNew);
    if(src){ src.sentToNew = true; newStories[newStories.length-1].fromScheduleId = src.id; }
  }
  scheduleSourceForNew = null;
  editingNewId = null;
  closeModal('modalNew');
  renderNewStories(); renderStats();
  await persistNew();
}

function fmtBaht(n){ return Number(n||0).toLocaleString('th-TH'); }

// เดือนของรายการ (YYYY-MM) — ถ้าไม่มีวันที่ = "ไม่ระบุเดือน"
function expenseMonthKey(e){ return e.date ? e.date.slice(0,7) : 'ไม่ระบุ'; }
function monthThaiLabel(key){
  if(key==='ไม่ระบุ') return 'ไม่ระบุเดือน';
  const TH=['ม.ค.','ก.พ.','มี.ค.','เม.ย.','พ.ค.','มิ.ย.','ก.ค.','ส.ค.','ก.ย.','ต.ค.','พ.ย.','ธ.ค.'];
  const [y,m]=key.split('-'); return TH[parseInt(m,10)-1]+' '+(parseInt(y,10)+543).toString().slice(2);
}
let expenseMonthFilter = 'all';   // 'all' หรือ YYYY-MM

function renderExpenses(){
  const container = document.getElementById('mainContent');

  // ----- คำนวณสรุป -----
  let grandTotal = 0, reimbursedTotal = 0;
  const byMonth = {};            // month -> total
  const byMonthReimb = {};       // month -> reimbursed total
  const byPlatform = {};
  expenses.forEach(e=>{
    const amt = Number(e.amount||0);
    grandTotal += amt;
    const mk = expenseMonthKey(e);
    byMonth[mk] = (byMonth[mk]||0) + amt;
    byMonthReimb[mk] = (byMonthReimb[mk]||0) + (e.reimbursed ? amt : 0);
    byPlatform[e.platform] = (byPlatform[e.platform]||0) + amt;
    if(e.reimbursed) reimbursedTotal += amt;
  });
  const outstandingTotal = grandTotal - reimbursedTotal;   // ค้างเบิก (บริษัทยังไม่คืน)
  const monthKeys = Object.keys(byMonth).filter(k=>k!=='ไม่ระบุ').sort();
  const realMonths = monthKeys.length;
  const thisMonthKey = todayDateStr().slice(0,7);
  const thisMonthTotal = byMonth[thisMonthKey] || 0;
  const avgPerMonth = realMonths ? Math.round(monthKeys.reduce((s,k)=>s+byMonth[k],0)/realMonths) : 0;
  // เดือนที่ "เคลียร์แล้ว" = มีรายการ และทุกรายการถูกเบิกคืนครบ
  const monthCleared = {};
  Object.keys(byMonth).forEach(mk=>{ monthCleared[mk] = byMonth[mk]>0 && byMonthReimb[mk]>=byMonth[mk]; });
  const outstandingMonths = Object.keys(byMonth).filter(mk=>!monthCleared[mk]).length;

  // ----- Dashboard cards -----
  let html = `<div class="exp-dash">
    <div class="exp-card"><div class="exp-card-label">รวมที่สำรองจ่าย</div><div class="exp-card-val">฿${fmtBaht(grandTotal)}</div></div>
    <div class="exp-card ${outstandingTotal>0?'outstanding':''}">
      <div class="exp-card-label">⏳ ค้างเบิก (บริษัทยังไม่คืน)</div>
      <div class="exp-card-val" style="color:${outstandingTotal>0?'#b9791b':'#1a9c6b'};">฿${fmtBaht(outstandingTotal)}</div>
      <div style="font-size:11px;color:var(--ink-soft);margin-top:2px;">${outstandingTotal>0?`ค้าง ${outstandingMonths} เดือน`:'เคลียร์ครบแล้ว 🎉'}</div>
    </div>
    <div class="exp-card"><div class="exp-card-label">✅ เบิกคืนแล้ว</div><div class="exp-card-val" style="color:#1a9c6b;">฿${fmtBaht(reimbursedTotal)}</div></div>
    <div class="exp-card"><div class="exp-card-label">เฉลี่ย/เดือน</div><div class="exp-card-val">฿${fmtBaht(avgPerMonth)}</div></div>
  </div>`;

  html += coinSectionHtml(expenseMonthFilter === 'all' ? todayDateStr().slice(0,7) : expenseMonthFilter);

  // ----- กราฟแท่งรายเดือน (เขียว=เคลียร์แล้ว, ส้ม=ยังค้างเบิก) -----
  if(monthKeys.length){
    const maxM = Math.max(...monthKeys.map(k=>byMonth[k]));
    const bars = monthKeys.slice(-12).map(k=>{
      const h = maxM ? Math.round(byMonth[k]/maxM*100) : 0;
      const cleared = monthCleared[k];
      const active = (expenseMonthFilter===k);
      return `<div class="exp-bar-col" onclick="setExpenseMonth('${k}')" title="${monthThaiLabel(k)}: ฿${fmtBaht(byMonth[k])} · ${cleared?'เคลียร์แล้ว':'ค้างเบิก'}">
        <div class="exp-bar-val">${byMonth[k]>=1000?(byMonth[k]/1000).toFixed(1)+'k':byMonth[k]}</div>
        <div class="exp-bar ${cleared?'exp-bar-cleared':'exp-bar-outstanding'} ${active?'exp-bar-active':''}" style="height:${Math.max(h,3)}%;"></div>
        <div class="exp-bar-label">${cleared?'✅':'⏳'} ${monthThaiLabel(k)}</div>
      </div>`;
    }).join('');
    html += `<div class="exp-chart-wrap"><div class="exp-chart-title">แนวโน้มรายเดือน · <span style="color:#1a9c6b;">■</span> เคลียร์แล้ว <span style="color:#e0a53a;">■</span> ค้างเบิก (กดแท่งเพื่อดูเฉพาะเดือน)</div><div class="exp-chart">${bars}</div></div>`;
  }

  // ----- แถบเครื่องมือ + ตัวกรองเดือน -----
  const monthOpts = ['<option value="all">ทุกเดือน</option>']
    .concat([...monthKeys].reverse().map(k=>`<option value="${k}" ${expenseMonthFilter===k?'selected':''}>${monthCleared[k]?'✅':'⏳'} ${monthThaiLabel(k)} · ฿${fmtBaht(byMonth[k])}</option>`))
    .concat(byMonth['ไม่ระบุ']?[`<option value="ไม่ระบุ" ${expenseMonthFilter==='ไม่ระบุ'?'selected':''}>${monthCleared['ไม่ระบุ']?'✅':'⏳'} ไม่ระบุเดือน · ฿${fmtBaht(byMonth['ไม่ระบุ'])}</option>`]:[]);
  html += `<div class="toolbar" style="margin-top:14px;">
      <button class="btn btn-primary" onclick="openExpenseModal()">+ เพิ่มค่าใช้จ่าย</button>
      <select onchange="setExpenseMonth(this.value)" style="padding:9px 10px;border-radius:9px;border:1px solid var(--line);background:var(--fill);color:var(--ink);font-size:13.5px;">${monthOpts.join('')}</select>
      ${expenseMonthFilter!=='all'?`<button class="btn btn-ghost" onclick="setExpenseMonth('all')">✕ ดูทุกเดือน</button>`:''}
    </div>`;

  // ----- ถ้าเลือกดูเดือนเดียว: แถบสถานะเคลียร์ + ปุ่มติ๊กทั้งเดือน -----
  if(expenseMonthFilter!=='all'){
    const mk = expenseMonthFilter;
    const cleared = monthCleared[mk];
    html += `<div class="exp-month-banner ${cleared?'cleared':'outstanding'}">
      <div>
        <b>${monthThaiLabel(mk)}</b> — ${cleared?'✅ บริษัทเคลียร์คืนครบแล้ว':`⏳ ค้างเบิก ฿${fmtBaht(byMonth[mk]-byMonthReimb[mk])} (จาก ฿${fmtBaht(byMonth[mk])})`}
      </div>
      <button class="btn ${cleared?'btn-ghost':'btn-primary'}" style="font-size:12.5px;padding:6px 12px;" onclick="setMonthReimbursed('${mk}', ${cleared?'false':'true'})">
        ${cleared?'↩ ยกเลิกเคลียร์ทั้งเดือน':'✅ ติ๊กเคลียร์ทั้งเดือน'}
      </button>
    </div>`;
  }

  // ----- รายการ -----
  let list = expenses;
  if(expenseMonthFilter!=='all') list = expenses.filter(e=>expenseMonthKey(e)===expenseMonthFilter);
  const viewByPlatform = {}; let viewTotal = 0, viewReimb = 0;
  list.forEach(e=>{ viewByPlatform[e.platform]=(viewByPlatform[e.platform]||0)+Number(e.amount||0); viewTotal+=Number(e.amount||0); if(e.reimbursed) viewReimb+=Number(e.amount||0); });
  html += `<div class="chip-scroll" style="margin:4px 0 12px; flex-wrap:wrap;">
      ${Object.keys(viewByPlatform).sort().map(p=>`<div class="stat-chip plain"><b>${fmtBaht(viewByPlatform[p])}</b> ${esc(p)}</div>`).join('')}
      <div class="stat-chip" style="background:var(--blue);color:#fff;"><b>${fmtBaht(viewTotal)}</b> ${expenseMonthFilter==='all'?'รวมทั้งหมด':'รวมเดือนนี้'}</div>
      ${viewTotal>viewReimb?`<div class="stat-chip" style="background:#fdf6e8;color:#b9791b;"><b>${fmtBaht(viewTotal-viewReimb)}</b> ค้างเบิก</div>`:''}
    </div>`;

  if(!list.length){
    html += `<div class="empty-state">${expenses.length?'ไม่มีรายการในเดือนที่เลือก':'ยังไม่มีรายการค่าใช้จ่าย — กดปุ่ม "+ เพิ่มค่าใช้จ่าย"'}</div>`;
  } else {
    const sorted = [...list].sort((a,b)=> (b.date||'').localeCompare(a.date||''));
    html += `<div class="table-wrap"><table class="data-table">
      <thead><tr><th>เบิกคืน</th><th>วันที่</th><th>แพลตฟอร์ม</th><th style="text-align:right;">จำนวนเงิน</th><th>หมายเหตุ</th><th></th></tr></thead>
      <tbody>
        ${sorted.map(e=>`<tr style="${e.reimbursed?'opacity:.65;':''}">
          <td style="text-align:center;"><input type="checkbox" ${e.reimbursed?'checked':''} onchange="toggleReimbursed('${e.id}')" title="บริษัทเคลียร์คืนแล้ว" style="width:18px;height:18px;cursor:pointer;"></td>
          <td>${e.date?esc(e.date):'—'}</td>
          <td><b>${esc(e.platform)}</b></td>
          <td style="text-align:right;">${fmtBaht(e.amount)}</td>
          <td>${e.note?esc(e.note):'—'}</td>
          <td style="white-space:nowrap;">
            <button class="icon-btn" onclick="openExpenseModal('${e.id}')" title="แก้ไข" style="color:#6b7480;">✎</button>
            <button class="icon-btn" onclick="deleteExpense('${e.id}')">✕</button>
          </td>
        </tr>`).join('')}
      </tbody>
    </table></div>`;
  }

  container.innerHTML = html;
}
function setExpenseMonth(m){ expenseMonthFilter = m; renderExpenses(); }
// ติ๊กเบิกคืนรายรายการ
async function toggleReimbursed(id){
  const e = expenses.find(x=>x.id===id);
  if(!e) return;
  e.reimbursed = !e.reimbursed;
  renderExpenses();
  await persistExpenses(false);
}
// ติ๊กเบิกคืนทั้งเดือน (ก้อนเดียว)
async function setMonthReimbursed(mk, val){
  expenses.forEach(e=>{ if(expenseMonthKey(e)===mk) e.reimbursed = val; });
  renderExpenses();
  await persistExpenses();
  showToast(val ? 'ติ๊กเคลียร์ทั้งเดือนแล้ว' : 'ยกเลิกเคลียร์ทั้งเดือนแล้ว');
}

let editingExpenseId = null;
function openExpenseModal(id){
  editingExpenseId = id || null;
  const e = id ? expenses.find(x=>x.id===id) : null;
  document.getElementById('expenseModalTitle').textContent = e ? 'แก้ไขค่าใช้จ่าย' : 'เพิ่มค่าใช้จ่าย';
  document.getElementById('xPlatform').value = e ? (e.platform||'') : '';
  document.getElementById('xAmount').value = e ? (e.amount||'') : '';
  document.getElementById('xDate').value = e ? (e.date||'') : todayDateStr();
  document.getElementById('xNote').value = e ? (e.note||'') : '';
  document.getElementById('xCoins').value = e && e.coins ? e.coins : '';
  renderCoinPacks();
  openModal('modalExpense');
}
async function saveExpense(){
  const platform = document.getElementById('xPlatform').value.trim();
  const amount = parseFloat(document.getElementById('xAmount').value);
  if(!platform){ showToast('กรุณาใส่ชื่อแพลตฟอร์ม'); return; }
  if(!amount || amount <= 0){ showToast('กรุณาใส่จำนวนเงินที่ถูกต้อง'); return; }
  const data = {
    platform,
    amount,
    date: document.getElementById('xDate').value || '',
    note: document.getElementById('xNote').value.trim(),
    coins: parseFloat(document.getElementById('xCoins').value) > 0 ? parseFloat(document.getElementById('xCoins').value) : undefined
  };
  if(editingExpenseId){
    const e = expenses.find(x=>x.id===editingExpenseId);
    if(!e){ showToast('รายการนี้ถูกลบไปแล้ว'); closeModal('modalExpense'); return; }
    Object.assign(e, data);
    if(e.coins === undefined) delete e.coins;
  } else {
    expenses.push({ id: uid('e'), ...data });
    if(data.coins === undefined) delete expenses[expenses.length-1].coins;
    logActivity(`เพิ่มค่าใช้จ่าย ${data.platform} ${fmtBaht(data.amount)} บาท`);
  }
  editingExpenseId = null;
  closeModal('modalExpense');
  renderExpenses(); renderStats();
  await persistExpenses();
}
async function deleteExpense(id){
  if(!await uiConfirm('ลบรายการนี้? (ย้ายไปถังขยะ กู้คืนได้)', 'ลบค่าใช้จ่าย')) return;
  const item = expenses.find(e=>e.id===id);
  if(item){ await moveToTrash('expenses', item); logActivity(`ลบค่าใช้จ่าย ${item.platform} ${fmtBaht(item.amount)} บาท`); }
  expenses = expenses.filter(e=>e.id!==id);
  renderExpenses(); renderStats();
  await persistExpenses();
}

const SCHEDULE_STATUS = {
  planned:   {label:'วางแผนไว้',   bg:'#eaf2fd', fg:'#1c6fd1'},
  preparing: {label:'กำลังเตรียม', bg:'#fdf3e3', fg:'#b9791b'},
  firstout:  {label:'ตอนแรกออกแล้ว', bg:'#f1ecfa', fg:'#6a3fb3'},
  opened:    {label:'เปิดแล้ว',    bg:'#e6f7ee', fg:'#1a9c6b'},
};
let editingScheduleId = null;

function daysUntil(dateStr){
  if(!dateStr) return null;
  const target = new Date(dateStr + 'T00:00:00');
  const now = new Date(todayDateStr() + 'T00:00:00');
  return Math.round((target - now) / (24*60*60*1000));
}
function countdownLabel(entry){
  if(entry.status === 'opened') return '';
  const target = scheduleNextDate(entry);
  const pre = entry.firstDate ? (target === entry.firstDate ? 'ตอนแรก ' : 'ที่เหลือ ') : '';
  const d = daysUntil(target);
  if(d === null) return '';
  if(d < 0) return `<span class="overdue-badge" style="background:#e0403a">${pre}เลยมา ${-d} วัน</span>`;
  if(d === 0) return `<span class="overdue-badge" style="background:#e07a29">${pre}วันนี้</span>`;
  if(d <= 3) return `<span class="overdue-badge" style="background:#b9791b">${pre}อีก ${d} วัน</span>`;
  return `<span style="font-size:12px;color:var(--ink-soft);">${pre}อีก ${d} วัน</span>`;
}

