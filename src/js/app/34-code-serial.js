// ===== เลขรันรหัสเรื่อง: [วัน-]18-<เลข>[-ชื่อ] =====
// หาเลขสูงสุดจากทุกแท็บ (กำหนดการ + เรื่องเปิดใหม่ + งานประจำ รวมดรอป) กันใช้เลขซ้ำ
// รหัสแบบอื่น (7-3, 5-11-1) ไม่นับ
function codeSerial(str){
  const m = String(str || '').trim().match(/(?:^|-)18-(\d+)(?!\d)/);
  return m ? Number(m[1]) : null;
}
// ชุดรหัสที่มีเลขรัน: [วัน-]<ชุด>-<เลข>[-ชื่อ] — เพิ่มชุดใหม่ที่นี่ที่เดียว
const CODE_SERIES = ['18', '11'];
function codeSerialOf(str, series){
  const m = String(str || '').trim().match(new RegExp('(?:^|-)' + series + '-(\\d+)(?!\\d)'));
  return m ? Number(m[1]) : null;
}
function codeSerialBarHtml(){
  const codes = [
    ...scheduleEntries.map(e=>e.title),
    ...newStories.map(n=>n.code),
    ...recurring.map(r=>r.code),
    ...(newStoryHistory || []).map(h=>h.code),   // เรื่องเปิดใหม่ที่ลบ/จบไปแล้ว — เลขนี้ใช้ไปแล้ว
  ];
  const rows = CODE_SERIES.map(series=>{
    const all = codes.map(c=>codeSerialOf(c, series)).filter(n=>n !== null);
    if(!all.length) return '';
    const max = Math.max(...all);
    const reserved = [...new Set(scheduleEntries.filter(e=>e.status !== 'opened').map(e=>codeSerialOf(e.title, series)).filter(n=>n !== null))].sort((a,b)=>a-b);
    return `<div class="code-serial-bar">
      <span>รหัสล่าสุด <b>${series}-${max}</b></span>
      <span>· เลขถัดไป <button type="button" class="code-next" onclick="openScheduleWithCode('${series}-${max+1}')" title="เพิ่มกำหนดการด้วยรหัสนี้">${series}-${max+1} ＋</button></span>
      ${reserved.length ? `<span>· จองไว้ยังไม่เปิด: ${reserved.map(n=>series + '-' + n).join(', ')}</span>` : ''}
    </div>`;
  }).filter(Boolean);
  return rows.length ? `<div class="code-serial-rows">${rows.join('')}</div>` : '';
}
