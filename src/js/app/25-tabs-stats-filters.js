function switchTab(tab){
  activeTab = tab;
  searchText = '';   // คำค้นเป็นตัวแปรเดียวใช้ร่วมกัน 2 แท็บ — ไม่ล้างแล้วอีกแท็บโดนกรองแบบไม่รู้ตัว
  document.querySelectorAll('.tab-btn').forEach(b=>b.classList.toggle('active', b.dataset.tab===tab));
  render();
}
document.querySelectorAll('.tab-btn').forEach(b=>b.addEventListener('click', ()=>switchTab(b.dataset.tab)));
document.getElementById('epAddBtn').addEventListener('click', addEpisodes);
document.getElementById('epAddInput').addEventListener('keydown', e=>{ if(e.key==='Enter') addEpisodes(); });
document.getElementById('epClearBtn').addEventListener('click', clearAllEpisodes);

function openModal(id){
  const m = document.getElementById(id);
  m.classList.add('show');
  setTimeout(()=>{ if(!m.contains(document.activeElement)){ const f = m.querySelector('input:not([type=checkbox]):not([type=hidden]), select, textarea'); if(f) f.focus(); } }, 60);
}
function closeModal(id){
  document.getElementById(id).classList.remove('show');
  // ถ้ามีข้อมูลจากทีมรอวาดอยู่ระหว่างเปิด modal ให้วาดทันทีที่ปิด
  if(pendingExternalRender && !isBusyEditing()){ pendingExternalRender = false; renderStats(); renderTab(); }
}

function renderStats(){
  applyTeams();
  renderTeamBar();
  const active = recurring.filter(r=>!isEffectivelyDropped(r) && inView(r));
  const total = active.length;
  const doneToday = active.reduce((n,r)=> n + itemDays(r).filter(d=>dayStatus(r,d)==='done').length, 0);
  const storiesOverdue = active.filter(r=>pendingEpCount(r)>0).length;
  const episodesOverdue = active.reduce((s,r)=>s+pendingEpCount(r),0);
  const totalSpent = expenses.reduce((s,e)=>s+Number(e.amount||0),0);
  const upcoming = scheduleEntries.filter(e=>e.status!=='opened' && e.date && daysUntil(e.date)>=0).length;
  document.getElementById('statRow').innerHTML = `
    <div class="stat-chip stat-min"><b>${total}</b> เรื่องประจำ</div>
    <div class="stat-chip"><b>${doneToday}</b> ทำแล้วสัปดาห์นี้</div>
    ${episodesOverdue ? `<div class="stat-chip" style="background:rgba(224,64,58,.35);"><b>${episodesOverdue}</b> ตอนค้าง (${storiesOverdue} เรื่อง)</div>` : ''}
    <div class="stat-chip stat-min"><b>${newStories.filter(inView).length}</b> เรื่องเปิดใหม่</div>
    ${upcoming ? `<div class="stat-chip stat-min"><b>${upcoming}</b> เรื่องจะเปิดเร็วๆนี้</div>` : ''}
    <div class="stat-chip stat-min"><b>${totalSpent.toLocaleString('th-TH')}</b> บาทที่ใช้ไป</div>
    ${backupStaleChip()}
  `;
  renderPendingAlert(episodesOverdue, storiesOverdue);
}

let pendingAlertDismissed = false;
function renderPendingAlert(episodesOverdue, storiesOverdue){
  const el = document.getElementById('pendingAlert');
  if(!el) return;
  if(!episodesOverdue || pendingAlertDismissed){ el.style.display = 'none'; return; }
  el.style.display = 'flex';
  el.innerHTML = `
    <span style="font-size:18px;">⚠️</span>
    <div><b>มีงานค้างอยู่ ${episodesOverdue} ตอน</b> จาก ${storiesOverdue} เรื่อง — อย่าลืมเคลียร์นะ</div>
    <button class="pa-btn" onclick="jumpToPending()">ดูงานค้าง</button>
    <button class="pa-close" onclick="dismissPendingAlert()" title="ปิดการแจ้งเตือน">✕</button>
  `;
}
function dismissPendingAlert(){
  pendingAlertDismissed = true;
  document.getElementById('pendingAlert').style.display = 'none';
}
// ไปที่งานประจำ แล้วแสดงเฉพาะเรื่องที่มีตอนค้าง
function jumpToPending(){
  activeTab = 'recurring';
  document.querySelectorAll('.tab-btn').forEach(b=>b.classList.toggle('active', b.dataset.tab==='recurring'));
  dayFilter = 'ทั้งหมด';
  personFilter = 'ทั้งหมด';
  showDropped = false;
  showOnlyPending = true;
  renderRecurring();
  window.scrollTo({top:0, behavior:'smooth'});
}

function dayPillStyle(day){
  const map = {
    'จันทร์':['#fdecec','#c0392b'], 'อังคาร':['#fdf3e3','#b9791b'], 'พุธ':['#eafaf0','#1a9c6b'],
    'พฤหัสบดี':['#f1eafd','#7b3fd4'], 'ศุกร์':['#eaf2fd','#1c6fd1'], 'เสาร์':['#fdf1e6','#e07a29'],
    'อาทิตย์':['#fdecec','#c0392b'], 'ตามวันที่':['#e4f5f7','#0e7c86'], 'ไม่ระบุวัน':['#f1f3f6','#8a94a3'], 'จบแล้ว':['#f1f3f6','#5b6472']
  };
  const [bg,fg] = map[day] || ['#f1f3f6','#5b6472'];
  return `background:${bg};color:${fg}`;
}

// จำนวนตอนค้างที่ฉันต้องเคลียร์ (รวมตอนค้างที่ติดชื่อฉันในเรื่องของคนอื่น)
function myPendingEpTotal(){
  if(!myPerson) return 0;
  return recurring.reduce((n, r)=>n + (isEffectivelyDropped(r) && !pendingEpCount(r) ? 0 : (pendingEpsByPerson(r)[myPerson] || 0)), 0);
}
async function showMyPending(){
  if(!myPerson){ await promptSetMe(); if(!myPerson) return; }   // เลือกชื่อแล้วเข้าโหมดงานค้างต่อเลย
  if(showOnlyPending && personFilter === myPerson){ showOnlyPending = false; renderRecurring(); return; }   // กดซ้ำ = ออก
  if(!PEOPLE.includes(myPerson) && teamOfPerson(myPerson)){ viewTeam = teamOfPerson(myPerson); applyTeams(); renderStats(); try{ await window.storage.set('view_team', String(viewTeam), false); }catch(e){} }   // ฉันอยู่ทีมอื่น -> สลับไปทีมของฉัน
  personFilter = myPerson;
  dayFilter = 'ทั้งหมด';
  showDropped = false;
  showOnlyPending = true;
  renderRecurring();
}
function matchesFilters(item){
  if(!inView(item)) return false;   // เฉพาะทีมที่ดูอยู่
  // เรื่องที่ดรอปจริง (ทำเครื่องหมาย + ไม่มีตอนค้าง) จะซ่อนไว้ ยกเว้นเปิดโหมดดูเรื่องดรอป
  const effDropped = isEffectivelyDropped(item);
  if(effDropped && !showDropped) return false;
  if(showDropped && !effDropped) return false;
  if(showOnlyPending && (personFilter==='ทั้งหมด' ? pendingEpCount(item)===0 : !pendingEpsByPerson(item)[personFilter])) return false; // โหมดดูเฉพาะงานค้าง
  if(dayFilter!=='ทั้งหมด' && !itemDays(item).includes(dayFilter) && !(dayFilter===todayThaiDay() && isDateToday(item))) return false;
  if(personFilter!=='ทั้งหมด' && !isPersonInvolved(item, personFilter)) return false;
  if(searchText){
    const s = searchText.toLowerCase();
    if(!(item.code||'').toLowerCase().includes(s) && !nameMatches(item, s)) return false;
  }
  return true;
}

// ตัวกรองบนมือถือ: ยุบไว้ใต้ปุ่ม (เดสก์ท็อปโชว์ตลอด — CSS จัดการเอง)
let filtersOpen = false;
function toggleFilters(){ filtersOpen = !filtersOpen; renderRecurring(); }
function filterSummary(){
  const bits = [];
  if(dayFilter && dayFilter !== 'ทั้งหมด') bits.push(dayFilter);
  if(personFilter && personFilter !== 'ทั้งหมด') bits.push(personFilter);
  if(showOnlyPending) bits.push('เฉพาะตอนค้าง');
  if(showDropped) bits.push('ดรอป/จบ');
  return bits.length ? ' · ' + bits.join(' · ') : '';
}
function filterToggleHtml(){
  const label = filtersOpen ? '✕ ปิดตัวกรอง' : '🔍 ตัวกรอง' + esc(filterSummary());
  return '<button class="btn btn-ghost filter-toggle" onclick="toggleFilters()" style="margin-bottom:10px;">' + label + '</button>';
}

// ช่องค้นหา + ปุ่ม ✕ (โผล่เฉพาะตอนมีข้อความ) — ใช้ร่วมกันทั้งแท็บงานประจำและเรื่องเปิดใหม่
function searchBoxHtml(id, placeholder){
  return '<div class="search-wrap">'
    + '<input type="text" id="' + id + '" placeholder="' + placeholder + '" value="' + esc(searchText) + '">'
    + (searchText ? '<button type="button" class="search-clear" onclick="clearSearch(\'' + id + '\')" title="ล้างคำค้น">✕</button>' : '')
    + '</div>';
}
function clearSearch(id){
  searchText = '';
  if(activeTab === 'newstories') renderNewStories(); else renderRecurring();
  const box = document.getElementById(id);
  if(box) box.focus({preventScroll:true});
}

// ช่องวันที่: Chrome เปิดปฏิทินเฉพาะตอนกดไอคอนเล็กๆ ขวาสุด กดกลางช่องได้แค่พิมพ์ — ให้กดตรงไหนก็เปิด
document.addEventListener('click', e=>{
  const el = e.target;
  if(el && el.tagName === 'INPUT' && el.type === 'date' && typeof el.showPicker === 'function'){
    try{ el.showPicker(); }catch(err){ /* บางเบราว์เซอร์ไม่ให้เรียกซ้อน — ปล่อยให้ใช้แบบเดิม */ }
  }
});
function setDateToday(id){
  const el = document.getElementById(id);
  if(el){ el.value = todayDateStr(); el.dispatchEvent(new Event('change', {bubbles:true})); }
}

