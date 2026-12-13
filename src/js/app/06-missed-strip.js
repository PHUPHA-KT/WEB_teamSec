// ===== B1: วันผ่านไปแล้วแต่ยัง "ยังไม่ทำ" — แถบเตือนบนงานประจำ =====
// ไล่ทุกวันที่ผ่านไปแล้วในสัปดาห์นี้ (นับวันใหม่ตอน 2 ทุ่ม) ที่สถานะของวันนั้นยังเป็น pending
// ต่อแถว: ✓ ทำแล้ว (สถานะวันนั้น = done) / ＋ ค้าง (ใส่ตอนเข้าตอนค้าง แล้วตั้งวันนั้นเป็น เลื่อน)
// เคารพตัวกรองคน (งานของฉัน) · ไม่รวมเรื่องที่ดรอปจริง · ยุบไว้ได้
let missedOpen = false;

function missedRows(){
  const rows = [];
  recurring.forEach(item=>{
    if(isEffectivelyDropped(item) || isPaused(item) || isTeam2(item)) return;
    if(personFilter !== 'ทั้งหมด' && !isPersonInvolved(item, personFilter)) return;
    itemDays(item).forEach(day=>{
      if((day === MONTH_DAY ? dateOccPassed(item) : dayHasPassed(day)) && dayStatus(item, day) === 'pending') rows.push({ item, day });
    });
  });
  rows.sort((a,b)=> WEEKDAY_ONLY.indexOf(a.day) - WEEKDAY_ONLY.indexOf(b.day));
  return rows;
}
// ตอนถัดไปที่เดาได้: ตอนล่าสุด / ตอนค้างสูงสุด + 1 (ข้อความ เช่น พิเศษ เดาไม่ได้ = ว่าง)
function guessNextEp(item){
  const nums = [item.lastEp, ...(item.pendingEpisodes || [])].map(e=>typeof e === 'number' ? e : parseFloat(e)).filter(n=>!isNaN(n));
  return nums.length ? Math.floor(Math.max(...nums)) + 1 : '';
}
