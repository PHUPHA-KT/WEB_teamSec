// ===== กำหนดการเปิดเรื่อง (แทน renderSchedule เดิม) =====
// - ยังไม่เปิดขึ้นก่อน (ใกล้สุดก่อน) / เปิดแล้วไปท้าย (ใหม่สุดก่อน) และซ่อนที่เปิดเกิน 14 วัน
// - desktop = ตาราง, มือถือ = การ์ด (สลับด้วย CSS)
// - ปุ่ม ✓ เปิดแล้ว กดทีเดียว / ปุ่ม → สร้างเรื่องเปิดใหม่ กรอกให้จากกำหนดการ
// - เรื่องที่ตอนแรกออกก่อน (firstDate): ✓ ตอนแรกออก -> สถานะ firstout -> ส่งเข้าเรื่องเปิดใหม่ได้เลย
//   แล้วรอตอนที่เหลือตามวันที่เปิด (date) ค่อยกด ✓ เปิดแล้ว · sentToNew = ส่งเข้าเรื่องเปิดใหม่แล้ว กันซ้ำ
const SCHEDULE_OPENED_KEEP_DAYS = 14;
let showAllOpened = false;

const TH_DOW = ['อา.','จ.','อ.','พ.','พฤ.','ศ.','ส.'];
const TH_MON = ['ม.ค.','ก.พ.','มี.ค.','เม.ย.','พ.ค.','มิ.ย.','ก.ค.','ส.ค.','ก.ย.','ต.ค.','พ.ย.','ธ.ค.'];
// 2026-09-12 -> "ส. 12 ก.ย." (ใส่ปี พ.ศ. 2 หลักเฉพาะเมื่อไม่ใช่ปีนี้)
function thaiDateLabel(dateStr){
  if(!dateStr) return '—';
  const d = new Date(dateStr + 'T00:00:00');
  if(isNaN(d)) return esc(dateStr);
  const y = d.getFullYear();
  const yearPart = y === new Date().getFullYear() ? '' : ' ' + String(y + 543).slice(2);
  return TH_DOW[d.getDay()] + ' ' + d.getDate() + ' ' + TH_MON[d.getMonth()] + yearPart;
}

let scheduleSourceForNew = null;   // กำหนดการที่กำลังส่งเข้าเรื่องเปิดใหม่ (saveNewStory ใช้)

// วันถัดไปที่ต้องสนใจ: ยังไม่ถึงตอนแรก = วันตอนแรก, ไม่งั้น = วันเปิด (ตอนที่เหลือ)
function scheduleNextDate(e){
  return e.firstDate && e.status !== 'firstout' && e.status !== 'opened' ? e.firstDate : e.date;
}
function scheduleDateHtml(e){
  if(!e.firstDate) return thaiDateLabel(e.date);
  return `<div class="sched-first">ตอนแรก ${thaiDateLabel(e.firstDate)}</div><div>ที่เหลือ ${thaiDateLabel(e.date)}</div>`;
}
