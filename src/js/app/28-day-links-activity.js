// ===== ลิงก์ดาวน์โหลดรายวัน (แชร์ทั้งทีม) =====
async function persistDayLinks(toast=false){
  await persistData(toast);
}
// ===== ประวัติกิจกรรม =====
async function persistActivity(){
  await persistData(false);
}
// บันทึกกิจกรรมแบบรวมกลุ่ม (debounce) — สะสมไว้แล้วเขียนทีเดียว ลดจำนวนคำสั่ง storage
let activityFlushTimer = null;
let activityDirty = false;
function flushActivity(){
  activityFlushTimer = null;
  if(!activityDirty) return;
  activityDirty = false;
  persistActivity();
}
// บันทึกกิจกรรม (ใครทำอะไร) — เก็บ 30 วันล่าสุด (สูงสุด 1500), เขียนจริงหน่วงไว้ ~8 วิ
// ชื่อสำหรับประวัติ: ชื่อในบัญชี Supabase (user_metadata.name) > ชื่อที่ตั้งเองผ่าน ⭐ > ส่วนหน้าอีเมล
function currentUserName(){
  const u = (window.storage && window.storage.currentUser) ? window.storage.currentUser() : null;
  if(u && u.name) return u.name;
  if(myPerson) return myPerson;
  if(u && u.email) return u.email.split('@')[0];
  return 'ไม่ระบุ';
}
const ACTIVITY_KEEP_DAYS = 30;
const ACTIVITY_MAX = 1500;
function pruneActivity(){
  const cutoff = new Date(Date.now() - ACTIVITY_KEEP_DAYS*86400000).toISOString();
  activity = activity.filter(a=>!a.at || a.at >= cutoff);
  if(activity.length > ACTIVITY_MAX){
    activity.sort((a,b)=>(a.at||'').localeCompare(b.at||''));
    activity = activity.slice(-ACTIVITY_MAX);
  }
}
function logActivity(text){
  const entry = { id: uid('a'), who: currentUserName(), text, at: new Date().toISOString() };
  activity.push(entry);
  pruneActivity();
  activityDirty = true;
  if(!activityFlushTimer) activityFlushTimer = setTimeout(flushActivity, 8000);
}
// เขียนประวัติที่ค้างทันที (ตอนเปิดหน้าประวัติ หรือก่อนออก) เพื่อไม่ให้ตกหล่น
function flushActivityNow(){
  if(activityFlushTimer){ clearTimeout(activityFlushTimer); activityFlushTimer = null; }
  if(activityDirty){ activityDirty = false; persistActivity(); }
}
function dayLinksOf(day){
  return dayLinks.filter(x=>x.day===day);
}
let dayLinksExpanded = false;
function toggleDayLinks(){ dayLinksExpanded=!dayLinksExpanded; renderRecurring(); }
// ลิงก์ที่ไม่ได้ตั้งชื่อ: โชว์โดเมนแทนข้อความกลางๆ จะได้แยกออกว่าอันไหน (drive.google.com / mega.nz)
function linkHostLabel(url){
  try{ return new URL(String(url)).hostname.replace(/^www\./, ''); }catch(e){ return 'เปิดโฟลเดอร์โหลด'; }
}
function dayLinksBarHtml(){
  const days = ['จันทร์','อังคาร','พุธ','พฤหัสบดี','ศุกร์','เสาร์','อาทิตย์'];
  const daysWithLinks = days.filter(d=>dayLinksOf(d).length).length;
  const totalLinks = dayLinks.length;
  if(!dayLinksExpanded){
    return `<div class="daylinks-bar">
      <button class="btn btn-ghost" style="font-size:12.5px;padding:7px 12px;" onclick="toggleDayLinks()">📥 ลิงก์โหลดรายวัน${totalLinks?` (${totalLinks} ลิงก์)`:''} ▾</button>
    </div>`;
  }
  const rows = days.map(d=>{
    const links = dayLinksOf(d);
    const linkItems = links.map(l=>`
      <div class="daylink-item" draggable="true" data-link="${l.id}">
        <span class="daylink-grip" title="ลากเพื่อย้ายวัน / สลับลำดับ">⠿</span>
        <a class="btn btn-ghost" draggable="false" style="font-size:12px;padding:6px 10px;flex:1;justify-content:flex-start;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" href="${safeUrl(l.url)}" target="_blank">📥 ${esc(l.label || linkHostLabel(l.url))}</a>
        <button class="icon-btn" onclick="editDayLink('${l.id}')" title="แก้ลิงก์" style="color:#6b7480;">✎</button>
        <button class="icon-btn" onclick="removeDayLink('${l.id}')" title="ลบลิงก์นี้">✕</button>
      </div>`).join('');
    return `<div class="daylink-day" data-day="${d}">
      <div class="daylink-day-head">
        <span class="day-pill" style="${dayPillStyle(d)}">${d}</span>
        ${links.length ? `<span style="font-size:11px;color:var(--ink-soft);">${links.length} ลิงก์</span>` : `<span style="font-size:12px;color:var(--ink-soft);">— ยังไม่มีลิงก์ —</span>`}
        <button class="btn-ep" style="margin-left:auto;padding:4px 9px;" onclick="addDayLink('${d}')" title="เพิ่มลิงก์ของวันนี้">＋ ลิงก์</button>
      </div>
      ${linkItems}
    </div>`;
  }).join('');
  return `<div class="daylinks-bar expanded">
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
      <b style="font-size:13px;">📥 ลิงก์โหลดรายวัน</b>
      <button class="btn btn-ghost" style="font-size:12px;padding:5px 10px;" onclick="toggleDayLinks()">ย่อ ▴</button>
    </div>
    ${rows}
    <div style="display:flex; gap:8px; margin-top:8px;">
      ${totalLinks ? `<button class="btn btn-danger-ghost" style="flex:1;justify-content:center;font-size:12.5px;" onclick="clearAllDayLinks()">🧹 ล้าง+เก็บเข้าคลัง (${totalLinks})</button>` : ''}
      ${dayLinksArchive.length ? `<button class="btn btn-ghost" style="flex:1;justify-content:center;font-size:12.5px;" onclick="openDayLinksArchive()">📚 คลังย้อนหลัง (${dayLinksArchive.length})</button>` : ''}
    </div>
  </div>`;
}
async function persistDayLinksArchive(toast=false){
  await persistData(toast);
}
async function clearAllDayLinks(){
  const n = dayLinks.length;
  if(!n) return;
  if(!await uiConfirm('เก็บลิงก์ชุดนี้ ('+n+' ลิงก์) เข้าคลังย้อนหลัง แล้วล้างเพื่อตั้งชุดใหม่?', 'ล้าง + เก็บเข้าคลัง')) return;
  // เก็บชุดปัจจุบันเข้าคลังก่อนล้าง
  dayLinksArchive.push({
    id: uid('dla'),
    savedAt: new Date().toISOString(),
    by: myPerson || 'ไม่ระบุ',
    links: dayLinks.map(x=>({day:x.day, url:x.url, label:x.label||''}))
  });
  if(dayLinksArchive.length > 52) dayLinksArchive = dayLinksArchive.slice(-52); // เก็บไม่เกิน ~1 ปี
  await persistDayLinksArchive();
  dayLinks = [];
  logActivity('เก็บลิงก์โหลดรายวันเข้าคลัง แล้วล้างชุดปัจจุบัน');
  renderRecurring();
  await persistDayLinks();
  showToast('เก็บเข้าคลังแล้ว ล้างลิงก์เรียบร้อย');
}
function fmtDateTime(iso){
  const d = new Date(iso);
  return d.getDate()+'/'+(d.getMonth()+1)+'/'+d.getFullYear()+' '+String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0');
}
let archiveExpanded = {};   // เก็บว่าชุดไหนถูกกางอยู่
function toggleArchiveBlock(id){ archiveExpanded[id] = !archiveExpanded[id]; renderDayLinksArchive(); }
function monthKeyOf(iso){
  const d = new Date(iso);
  return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0');
}
function monthLabelOf(key){
  const TH = ['ม.ค.','ก.พ.','มี.ค.','เม.ย.','พ.ค.','มิ.ย.','ก.ค.','ส.ค.','ก.ย.','ต.ค.','พ.ย.','ธ.ค.'];
  const [y,m] = key.split('-');
  return TH[parseInt(m,10)-1] + ' ' + y;
}
function openDayLinksArchive(){ archiveExpanded = {}; renderDayLinksArchive(); openModal('modalDayArchive'); }
function renderDayLinksArchive(){
  const el = document.getElementById('dayArchiveList');
  const monthSel = document.getElementById('archMonth');
  if(!dayLinksArchive.length){
    if(monthSel) monthSel.innerHTML = '<option value="">ทุกเดือน</option>';
    el.innerHTML = '<div class="empty-state" style="padding:24px 10px;">ยังไม่มีลิงก์ในคลัง</div>';
    return;
  }
  const DAYS = ['จันทร์','อังคาร','พุธ','พฤหัสบดี','ศุกร์','เสาร์','อาทิตย์'];
  const sorted = [...dayLinksArchive].sort((a,b)=> (b.savedAt||'').localeCompare(a.savedAt||''));

  // เติมตัวเลือกเดือน (ทำครั้งเดียว / อัปเดตให้ตรงเสมอ)
  const months = [...new Set(sorted.map(s=>monthKeyOf(s.savedAt)))];
  const curMonth = monthSel ? monthSel.value : '';
  if(monthSel){
    monthSel.innerHTML = '<option value="">ทุกเดือน</option>' + months.map(mk=>`<option value="${mk}" ${curMonth===mk?'selected':''}>${monthLabelOf(mk)}</option>`).join('');
  }

  const q = (document.getElementById('archSearch')?.value || '').toLowerCase().trim();
  let list = sorted;
  if(curMonth) list = list.filter(s=>monthKeyOf(s.savedAt)===curMonth);
  if(q) list = list.filter(s=>{
    if(fmtDateTime(s.savedAt).toLowerCase().includes(q)) return true;
    if((s.by||'').toLowerCase().includes(q)) return true;
    return s.links.some(l=>((l.url||'')+' '+(l.label||'')).toLowerCase().includes(q));
  });

  if(!list.length){
    el.innerHTML = '<div class="empty-state" style="padding:24px 10px;">ไม่พบชุดที่ตรงกับตัวกรอง</div>';
    return;
  }

  el.innerHTML = list.map(snap=>{
    const open = !!archiveExpanded[snap.id];
    return `<div class="arch-block">
      <div class="arch-head" style="cursor:pointer;" onclick="toggleArchiveBlock('${snap.id}')">
        <span style="font-size:13px;">${open?'▾':'▸'}</span>
        <b>${fmtDateTime(snap.savedAt)}</b>
        <span style="font-size:11.5px;color:var(--ink-soft);">${esc(snap.by||'ไม่ระบุ')} · ${snap.links.length} ลิงก์</span>
        <button class="icon-btn" onclick="event.stopPropagation(); deleteArchiveSnapshot('${snap.id}')" title="ลบชุดนี้จากคลัง" style="margin-left:auto;">✕</button>
      </div>
      ${open ? DAYS.map(d=>{
        const dayLinksList = snap.links.filter(x=>x.day===d);
        if(!dayLinksList.length) return '';
        return dayLinksList.map((l,i)=>`<div class="arch-link">
          <span class="day-pill" style="${dayPillStyle(d)}">${i===0?d:''}</span>
          <a href="${safeUrl(l.url)}" target="_blank" style="font-size:12px;color:var(--blue);flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">📥 ${esc(l.label || l.url)}</a>
        </div>`).join('');
      }).join('') : ''}
    </div>`;
  }).join('');
}
async function deleteArchiveSnapshot(id){
  if(!await uiConfirm('ลบลิงก์ชุดนี้ออกจากคลัง?', 'ลบจากคลัง')) return;
  dayLinksArchive = dayLinksArchive.filter(s=>s.id!==id);
  await persistDayLinksArchive();
  renderDayLinksArchive();
}
async function addDayLink(day){
  const url = await uiPrompt('เพิ่มลิงก์โฟลเดอร์ดาวน์โหลดของวัน'+day, {placeholder:'https://drive.google.com/...'});
  if(url === null || url==='') return;
  const label = await uiPrompt('ตั้งชื่อลิงก์นี้ (ไม่บังคับ เช่น "ตอนหลัก", "ตอนพิเศษ")', {placeholder:'เว้นว่างได้'});
  if(label === null) return; // กดยกเลิก
  dayLinks.push({ id: uid('dl'), day, url, label });
  renderRecurring();
  await persistDayLinks();
  showToast('เพิ่มลิงก์แล้ว');
}
async function editDayLink(id){
  const l = dayLinks.find(x=>x.id===id);
  if(!l) return;
  const url = await uiPrompt('แก้ลิงก์ (เว้นว่างเพื่อลบ)', {value: l.url});
  if(url === null) return;
  if(url===''){ dayLinks = dayLinks.filter(x=>x.id!==id); renderRecurring(); await persistDayLinks(); return; }
  const label = await uiPrompt('ชื่อลิงก์ (ไม่บังคับ)', {value: l.label || ''});
  if(label === null) return;
  l.url = url;
  l.label = label;
  renderRecurring();
  await persistDayLinks();
}
async function removeDayLink(id){
  const l = dayLinks.find(x=>x.id===id);
  if(!l) return;
  if(!await uiConfirm('ลบลิงก์นี้?', 'ลบลิงก์')) return;
  dayLinks = dayLinks.filter(x=>x.id!==id);
  renderRecurring();
  await persistDayLinks();
}

