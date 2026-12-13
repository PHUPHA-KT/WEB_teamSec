// ===== เรื่องเดียวมีหลายวันต่อสัปดาห์ =====
// item.days        = ['อาทิตย์','จันทร์','อังคาร']   (ไม่มี = ใช้ item.day วันเดียวเหมือนเดิม)
// item.statusByDay = { 'อาทิตย์':'done', 'จันทร์':'pending', ... }  สถานะแยกต่อวัน (เฉพาะหลายวัน)
// item.day         = วันแรก เก็บไว้ให้โค้ดเก่า/export อ่านได้เสมอ
// ตอนค้าง / ลิงก์ / คนทำ / ดรอป ใช้ร่วมกันทุกวัน — เป็นเรื่องเดียวกัน

function itemDays(item){
  return (Array.isArray(item.days) && item.days.length) ? item.days : [item.day || 'ไม่ระบุวัน'];
}
function isMultiDay(item){ return itemDays(item).length > 1; }
// ตอนต่อสัปดาห์ = จำนวนวันที่ลง (ไม่ระบุวัน = 1, จบแล้ว = 0)
function weekEpCount(item){ if(isPaused(item)) return 0; return itemDays(item).filter(d=>d !== 'จบแล้ว').length; }
function weekEpTotal(items){ return items.reduce((n, r)=>n + weekEpCount(r), 0); }
function dayStatus(item, day){
  if(isDateType(item)){ const occ = currentOccurrence(item); return (occ && (item.dateStatus || {})[occ]) || 'pending'; }
  if(!isMultiDay(item)) return item.status || 'pending';
  return (item.statusByDay || {})[day] || 'pending';
}
function setDayStatus(item, day, st){
  if(isDateType(item)){
    const occ = currentOccurrence(item);
    item.status = st;
    if(!occ) return;
    item.dateStatus = item.dateStatus || {};
    item.dateStatus[occ] = st;
    const keys = Object.keys(item.dateStatus).sort();       // เก็บ 6 รอบล่าสุดพอ
    keys.slice(0, Math.max(0, keys.length - 6)).forEach(k=>delete item.dateStatus[k]);
    return;
  }
  if(!isMultiDay(item)){ item.status = st; return; }
  item.statusByDay = item.statusByDay || {};
  item.statusByDay[day] = st;
  // สรุปเป็น item.status ให้ที่อื่นอ่านได้: ครบทุกวัน = done ไม่งั้น pending
  item.status = itemDays(item).every(d=>(item.statusByDay[d] || 'pending') === 'done') ? 'done' : 'pending';
}
function dayHasPassed(day){
  const idx = WEEKDAY_ONLY.indexOf(day);
  return idx !== -1 && idx < todayWeekdayIndex();
}
// หลังแก้วันใน modal / ลากในปฏิทิน: จัด day/days/statusByDay ให้สอดคล้อง
function normalizeDays(item){
  // ตามวันที่: จำวันที่ตั้งค่า (กันเตือนย้อนหลัง) / เลิกใช้ = ล้างข้อมูลรอบทิ้ง
  if(itemDays(item).includes(MONTH_DAY)){ if(!item.monthDatesSince) item.monthDatesSince = ymdOf(effDateOnly()); }
  else { delete item.monthDates; delete item.monthDatesSince; delete item.dateStatus; }
  const seen = new Set();
  const days = itemDays(item).filter(d=>{ if(seen.has(d)) return false; seen.add(d); return true; });
  item.day = days[0];
  if(days.length > 1){
    item.days = days;
    item.statusByDay = item.statusByDay || {};
    for(const k of Object.keys(item.statusByDay)) if(!days.includes(k)) delete item.statusByDay[k];
    item.status = days.every(d=>(item.statusByDay[d] || 'pending') === 'done') ? 'done' : 'pending';
  } else {
    // กลับเป็นวันเดียว: เอาสถานะของวันที่เหลือมาเป็นสถานะเรื่อง
    if(item.statusByDay && item.statusByDay[days[0]]) item.status = item.statusByDay[days[0]];
    delete item.days;
    delete item.statusByDay;
  }
}

// ---- modal: ติ๊กวันได้หลายวัน ----
const DAY_CHOICES = ['จันทร์','อังคาร','พุธ','พฤหัสบดี','ศุกร์','เสาร์','อาทิตย์','ตามวันที่','ไม่ระบุวัน','จบแล้ว'];
const DAY_EXCLUSIVE = ['ตามวันที่','ไม่ระบุวัน','จบแล้ว'];   // เลือกอันนี้แล้วเลือกวันอื่นไม่ได้
function dayChecksHtml(){
  const pill = d => `<label class="day-check"><input type="checkbox" value="${d}" onchange="onDayCheck(this)"><span>${d}</span></label>`;
  const week = DAY_CHOICES.filter(d=>WEEKDAY_ONLY.includes(d));
  const other = DAY_CHOICES.filter(d=>!WEEKDAY_ONLY.includes(d));
  return `<div class="day-check-group">${week.map(pill).join('')}</div><div class="day-check-group day-check-other">${other.map(pill).join('')}</div>`;
}
function setDayChecks(days){
  const set = new Set(days);
  document.querySelectorAll('#rDays input').forEach(cb=>{ cb.checked = set.has(cb.value); });
}
function readDayChecks(){
  const out = Array.from(document.querySelectorAll('#rDays input:checked')).map(cb=>cb.value);
  return out.length ? out : ['ไม่ระบุวัน'];
}
function onDayCheck(cb){
  setTimeout(syncMonthDatesField, 0);
  if(!cb.checked) return;
  const boxes = Array.from(document.querySelectorAll('#rDays input'));
  if(DAY_EXCLUSIVE.includes(cb.value)) boxes.forEach(b=>{ if(b !== cb) b.checked = false; });
  else boxes.forEach(b=>{ if(DAY_EXCLUSIVE.includes(b.value)) b.checked = false; });
}

