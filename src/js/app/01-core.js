const SEED_RECURRING = []; // ข้อมูลจริงย้ายไป Supabase แล้ว (backup: seed-backup.json)
const SEED_NEW = []; // ข้อมูลจริงย้ายไป Supabase แล้ว (backup: seed-backup.json)
const CODE_GDRIVE_MAP = {}; // ข้อมูลจริงย้ายไป Supabase แล้ว (backup: seed-backup.json)
const CODE_PENDING_MAP = {}; // ข้อมูลจริงย้ายไป Supabase แล้ว (backup: seed-backup.json)
const SEED_EXPENSES = []; // ข้อมูลจริงย้ายไป Supabase แล้ว (backup: seed-backup.json)
const SEED_SCHEDULE = []; // ข้อมูลจริงย้ายไป Supabase แล้ว (backup: seed-backup.json)


// PEOPLE / PERSON_COLOR = สมาชิกของทีมที่ดูอยู่ — applyTeams() (16-teams.js) แก้ในตัวตามข้อมูล teams
const PEOPLE = ['เหนือ','บิ๊ก','ยูตะ','น๊อต'];
const PERSON_COLOR = {'เหนือ':'blue','บิ๊ก':'green','ยูตะ':'purple','น๊อต':'orange'};
const DAY_ORDER = ['จันทร์','อังคาร','พุธ','พฤหัสบดี','ศุกร์','เสาร์','อาทิตย์','ตามวันที่','ไม่ระบุวัน','จบแล้ว'];
const STATUS_META = {
  pending: {label:'ยังไม่ทำ', bg:'#f1f3f6', fg:'#5b6472'},
  done:    {label:'ทำแล้ว',   bg:'#e6f7ee', fg:'#1a9c6b'},
  skipped: {label:'งด',       bg:'#fdf3e3', fg:'#b9791b'},
  delayed: {label:'เลื่อน',   bg:'#f1eafd', fg:'#7b3fd4'},
};
const WEEKDAY_ONLY = DAY_ORDER.slice(0,7); // days that carry real overdue meaning

// วันทำงานเปลี่ยนตอน 2 ทุ่ม ไม่ใช่เที่ยงคืน — ก่อน 20:00 ยังนับเป็น "เมื่อวาน"
// ทุกอย่างที่เกี่ยวกับ "วันนี้คือวันอะไร" (ตัวกรอง, เลยกำหนด, รีเซ็ตรายสัปดาห์) ต้องใช้ตัวนี้ตัวเดียว
const DAY_ROLLOVER_HOUR = 20;
function effectiveNow(){
  const d = new Date();
  d.setHours(d.getHours() - DAY_ROLLOVER_HOUR);   // เลื่อนถอย 20 ชม. -> 19:59 กลายเป็น 23:59 ของเมื่อวาน
  return d;
}
function todayWeekdayIndex(){
  // JS getDay(): 0=Sun..6=Sat -> convert to 0=Mon..6=Sun to match WEEKDAY_ONLY order
  return (effectiveNow().getDay() + 6) % 7;
}
function todayDateStr(){
  const d = new Date();
  return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
}
// วันของเรื่องนี้ผ่านไปแล้วในสัปดาห์ปัจจุบันหรือยัง (ไม่สนสถานะ)
function dayHasPassedThisWeek(item){
  const idx = WEEKDAY_ONLY.indexOf(item.day);
  if(idx === -1) return false; // ไม่ระบุวัน / จบแล้ว - ไม่มีวันตายตัว
  return idx < todayWeekdayIndex();
}
// ค้าง = ยัง pending และ (วันผ่านไปแล้วสัปดาห์นี้ หรือเคยเริ่มนับค้างมาจากสัปดาห์ก่อนแล้ว)
// ใช้ pendingSinceDate เป็นตัวคงสถานะข้ามสัปดาห์ ไม่ให้ป้ายหายไปเองตอนขึ้นสัปดาห์ใหม่
function isOverdue(item){
  if(item.status !== 'pending') return false;
  return dayHasPassedThisWeek(item) || !!item.pendingSinceDate;
}
// จำนวนสัปดาห์เต็มที่ผ่านไปตั้งแต่เรื่องนี้เริ่มค้าง (0 = เพิ่งค้างในสัปดาห์นี้, 1 = ค้างข้ามมา 1 สัปดาห์แล้ว, ...)
function weeksOverdueCount(item){
  if(!item.pendingSinceDate) return 0;
  const then = new Date(item.pendingSinceDate + 'T00:00:00');
  const now = new Date(todayDateStr() + 'T00:00:00');
  const days = Math.floor((now - then) / (24*60*60*1000));
  return Math.max(0, Math.floor(days / 7));
}
const OVERDUE_COLORS = ['#e0403a','#c0392b','#922b21','#641e16'];
// จำนวนตอนที่ค้างของเรื่องนี้
// ตอนค้างเก็บได้ทั้งตัวเลข (12, 9.5) และข้อความ (พิเศษ, ตอนพิเศษ 2)
// เลขเรียงก่อนจากน้อยไปมาก ข้อความต่อท้ายเรียงตามตัวอักษร
function epKey(ep){ return typeof ep === 'number' ? 'n:' + ep : 's:' + String(ep).trim().toLowerCase(); }
function epLabel(ep){ return typeof ep === 'number' ? 'ตอน ' + ep : String(ep); }
function sortEpisodes(arr){
  return (arr || []).slice().sort((a, b)=>{
    const an = typeof a === 'number', bn = typeof b === 'number';
    if(an && bn) return a - b;
    if(an) return -1;
    if(bn) return 1;
    return String(a).localeCompare(String(b), 'th');
  });
}
// แปลงข้อความที่พิมพ์เป็นรายการตอน: คั่นด้วย , หรือขึ้นบรรทัดใหม่
// ก้อนที่เป็นเลขล้วนคั่นด้วยช่องว่าง ("12 13 14") แยกให้อีกชั้น ก้อนที่มีตัวอักษรเก็บทั้งก้อน ("ตอนพิเศษ 2")
function parseEpisodeInput(raw){
  const out = [];
  String(raw || '').split(/[,\n]+/).forEach(chunk=>{
    chunk = chunk.trim();
    if(!chunk) return;
    const parts = /^[\d.\s]+$/.test(chunk) ? chunk.split(/\s+/) : [chunk];
    parts.forEach(t=>{
      t = t.trim();
      if(!t) return;
      if(/^-?\d+(\.\d+)?$/.test(t)){ const n = parseFloat(t); if(n > 0) out.push(n); }   // เลข <= 0 ทิ้ง
      else if(t.length <= 30) out.push(t);
    });
  });
  return out;
}
