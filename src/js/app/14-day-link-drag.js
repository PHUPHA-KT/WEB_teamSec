// ===== ลิงก์โหลดรายวัน: ลากย้ายวัน / สลับลำดับ =====
// ลากที่ ⠿ ไปวางกล่องวันอื่น = ย้ายไปต่อท้ายวันนั้น · วางทับลิงก์ = แทรกก่อนลิงก์นั้น
// ลำดับในวัน = ลำดับใน dayLinks (dayLinksOf กรองตามวันแบบคงลำดับ)
async function moveDayLink(id, toDay, beforeId){
  const i = dayLinks.findIndex(x=>x.id===id);
  if(i < 0 || beforeId === id) return;
  const link = dayLinks[i];
  const fromDay = link.day;
  const arr = dayLinks.slice();
  arr.splice(i, 1);
  const moved = { ...link, day: toDay };
  let at = beforeId ? arr.findIndex(x=>x.id===beforeId) : -1;
  if(at < 0){
    // ต่อท้ายลิงก์สุดท้ายของวันปลายทาง (ไม่มีเลย = ท้ายรายการ)
    let last = -1;
    arr.forEach((x, k)=>{ if(x.day === toDay) last = k; });
    at = last < 0 ? arr.length : last + 1;
  }
  arr.splice(at, 0, moved);
  if(JSON.stringify(arr) === JSON.stringify(dayLinks)) return;
  dayLinks = arr;
  if(fromDay !== toDay) logActivity(`ย้ายลิงก์โหลด "${link.label || linkHostLabel(link.url)}" จาก${fromDay} → ${toDay}`);
  renderRecurring();
  await persistDayLinks();
}
// ผูกครั้งเดียวที่ document — แถบลิงก์ถูกวาดใหม่ทุกครั้งที่ renderRecurring
(function(){
  let dragId = null;
  const clear = () => document.querySelectorAll('.daylink-over, .daylink-before').forEach(x=>x.classList.remove('daylink-over', 'daylink-before'));
  document.addEventListener('dragstart', e=>{
    const it = e.target.closest && e.target.closest('.daylink-item[data-link]');
    if(!it) return;
    dragId = it.dataset.link;
    it.classList.add('daylink-dragging');
    e.dataTransfer.effectAllowed = 'move';
    try{ e.dataTransfer.setData('text/plain', dragId); }catch(_){}
  });
  document.addEventListener('dragend', ()=>{ dragId = null; clear(); document.querySelectorAll('.daylink-dragging').forEach(x=>x.classList.remove('daylink-dragging')); });
  document.addEventListener('dragover', e=>{
    if(!dragId) return;
    const day = e.target.closest && e.target.closest('.daylink-day[data-day]');
    if(!day) return;
    e.preventDefault();
    clear();
    day.classList.add('daylink-over');
    const it = e.target.closest('.daylink-item[data-link]');
    if(it && it.dataset.link !== dragId) it.classList.add('daylink-before');
  });
  document.addEventListener('drop', e=>{
    if(!dragId) return;
    const day = e.target.closest && e.target.closest('.daylink-day[data-day]');
    if(!day) return;
    e.preventDefault();
    const it = e.target.closest('.daylink-item[data-link]');
    const id = dragId;
    dragId = null; clear();
    moveDayLink(id, day.dataset.day, it ? it.dataset.link : null);
  });
})();

// คัดลอกลิงก์ต้นทาง / รหัส · ชื่อเรื่อง (ชื่อแปล ถ้าไม่มีใช้ต้นฉบับ)
async function copyStoryField(id, field, day){
  const item = recurring.find(r=>r.id===id);
  if(!item) return;
  // ชื่อ = รหัส · ชื่อเรื่อง (เช่น 7-18-44 · การลงโทษ) ตามที่แสดงในแถว
  const name = [item.code, displayName(item)].filter(Boolean).join(' · ');
  const text = field === 'link' ? (item.link || '') : name;
  if(!text){ showToast(field === 'link' ? 'เรื่องนี้ยังไม่มีลิงก์ต้นทาง' : 'เรื่องนี้ยังไม่มีชื่อ'); return; }
  try{ await navigator.clipboard.writeText(text); showToast(field === 'link' ? 'คัดลอกลิงก์แล้ว' : 'คัดลอกชื่อแล้ว: ' + text); }
  catch(e){ showToast('คัดลอกไม่ได้ (เบราว์เซอร์ไม่อนุญาต)'); return; }
  // จำแยกตามแถววัน (เรื่องหลายวันมีหลายแถว)
  const key = field + (day ? ':' + day : '');
  markCopiedToday(id, key);
  document.querySelectorAll(`.copy-btn[data-copy="${id}:${key}"]`).forEach(b=>b.classList.add('copied'));
}
// ปุ่มที่กดแล้วสัปดาห์นี้เป็นสีเขียว (แยกตามแถววัน) — จำต่อเครื่อง (localStorage)
// ล้างพร้อมรีเซ็ตสถานะรายสัปดาห์ (จันทร์ 2 ทุ่ม = currentWeekMondayStr เปลี่ยน)
const COPIED_KEY = 'copied_today';
function copiedTodaySet(){
  try{
    const v = JSON.parse(localStorage.getItem(COPIED_KEY) || 'null');
    return new Set(v && v.d === currentWeekMondayStr() ? v.k : []);
  }catch(e){ return new Set(); }
}
function markCopiedToday(id, field){
  try{
    const s = copiedTodaySet(); s.add(id + ':' + field);
    localStorage.setItem(COPIED_KEY, JSON.stringify({ d: currentWeekMondayStr(), k: [...s] }));
  }catch(e){}
}
function copyBtnCls(id, field){ return copiedTodaySet().has(id + ':' + field) ? ' copied' : ''; }

