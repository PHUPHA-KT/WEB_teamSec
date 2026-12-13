// ===== ทีม2 =====
// เรื่องที่ติด tag ทีม2 (item.team === 2) แยกจากทีมหลัก 4 คน: ไม่นับในการ์ดคน/สถิติ/งานค้าง/งานของฉัน
// สมาชิกทีม2 เก็บใน team2_members [{id, name}] (ก้อน appdata) — แก้ได้จากปุ่ม ⚙️ ในหน้าปฏิทิน
function isTeam2(item){ return !!item && item.team === 2; }
function team2Names(){ return (team2Members || []).map(m=>m && m.name).filter(Boolean); }

// ช่อง "คนทำ" ในหน้าแก้ไขเรื่อง: ติ๊ก ทีม2 = รายชื่อทีม2 / ไม่ติ๊ก = 4 คนทีมหลัก
function setPersonField(team2, value){
  const cb = document.getElementById('rTeam2');
  const sel = document.getElementById('rPerson');
  if(!cb || !sel) return;
  cb.checked = !!team2;
  const names = team2 ? team2Names() : PEOPLE.slice();
  if(value && !names.includes(value)) names.push(value);   // ชื่อเดิมที่ไม่อยู่ในรายชื่อแล้ว ยังเลือกค้างไว้ได้
  sel.innerHTML = `<option value="">— ยังไม่ระบุ —</option>` + names.map(n=>`<option value="${esc(n)}">${esc(n)}</option>`).join('');
  sel.value = value || '';
}

async function editTeam2Members(){
  const cur = team2Names();
  const txt = await uiPrompt('ชื่อสมาชิกทีม2 คั่นด้วย , (เช่น เอ, บี, ซี) · ลบชื่อออก = เรื่องของคนนั้นไปอยู่ "ยังไม่ระบุคน" ของทีม2', { value: cur.join(', '), placeholder: 'เอ, บี, ซี' });
  if(txt === null) return;
  const names = [];
  String(txt).split(/[,\n]/).map(s=>s.trim()).filter(Boolean).forEach(n=>{ if(!names.includes(n)) names.push(n); });
  const clash = names.filter(n=>PEOPLE.includes(n));
  if(clash.length){ showToast('ชื่อซ้ำกับทีมหลัก: ' + clash.join(', ')); return; }
  const byName = new Map((team2Members || []).map(m=>[m.name, m]));
  team2Members = names.map(n=>byName.get(n) || { id: uid('t2'), name: n });
  const added = names.filter(n=>!cur.includes(n)), removed = cur.filter(n=>!names.includes(n));
  if(added.length || removed.length){
    logActivity('สมาชิกทีม2' + (added.length ? ' +' + added.join(', +') : '') + (removed.length ? ' −' + removed.join(', −') : ''));
  }
  renderTab();
  await persistData(false);
}

// การ์ดชิปของปฏิทิน (แบบเดียวกับทีมหลัก)
function team2ChipHtml(r, d){
  const eps = pendingEpCount(r);
  const tags = (isMultiDay(r) ? `<span class="cal-chip-tag">×${itemDays(r).length}/สัปดาห์</span>` : '')
    + (isDateType(r) ? `<span class="cal-chip-tag">📅 ${esc(monthDates(r).join('·'))}</span>` : '');
  return `<span class="cal-chip${isMultiDay(r) ? ' cal-multi' : ''}${isDateType(r) ? ' cal-monthly' : ''}" data-id="${r.id}" data-from="${esc(d)}" title="ลากหรือคลิกเพื่อย้ายวัน/ย้ายคน · ดับเบิลคลิกเพื่อแก้ไข">${isPaused(r) ? '⏸ ' : ''}${esc((r.code ? r.code + '-' : '') + displayName(r))}${tags}${eps ? ` <span class="cal-chip-eps">(ค้าง ${eps})</span>` : ''}</span>`;
}
// ตารางทีม2 ใต้ตารางทีมหลัก (อยู่นอก #calCapture -> ไม่ติดในรูปที่บันทึก)
function team2CalendarHtml(active){
  const names = team2Names();
  const list = active.filter(isTeam2);
  const noOwner = list.filter(r=>!names.includes(r.person));
  const cols = [...names, ...(noOwner.length ? [''] : [])];
  const cards = cols.map(person=>{
    const mine = person ? list.filter(r=>r.person === person) : noOwner;
    return `<div class="cal-card cal-team2${person ? '' : ' cal-unassigned'}">
      <div class="cal-head cal-head-team2">${person ? esc(person) : '❔ ยังไม่ระบุคนทำ'} <span style="opacity:.85;font-weight:700;">(${mine.length} เรื่อง · ${weekEpTotal(mine)} ตอน/สัปดาห์)</span></div>
      <table class="cal-table"><tbody>
        ${CAL_DAYS.map(d=>{
          const items = mine.filter(r=>itemDays(r).includes(d));
          return `<tr>
            <td class="cal-day">${CAL_DAY_LABEL[d]}</td>
            <td class="cal-items ${items.length ? '' : 'cal-empty'}" ${person ? `data-person="${esc(person)}"` : ''} data-day="${esc(d)}">${items.map(r=>team2ChipHtml(r, d)).join('') || '-'}</td>
          </tr>`;
        }).join('')}
      </tbody></table>
    </div>`;
  }).join('');
  return `<div class="cal-team2-wrap">
    <div class="cal-team2-bar"><span>🏷 ทีม2 <small>${list.length} เรื่อง · ไม่นับรวมกับทีมหลัก</small></span>
      <button type="button" class="btn btn-ghost" onclick="editTeam2Members()">⚙️ สมาชิกทีม2</button></div>
    ${cols.length ? `<div class="cal-grid">${cards}</div>` : `<div class="empty-state">ยังไม่มีสมาชิกทีม2 — กด ⚙️ สมาชิกทีม2 เพื่อเพิ่มชื่อ</div>`}
  </div>`;
}

function pendingEpCount(item){
  return (item.pendingEpisodes && item.pendingEpisodes.length) || 0;
}
// เรื่องที่ "ดรอปจริง" = ทำเครื่องหมายดรอปแล้ว และไม่มีตอนค้างเหลือ
// ถ้ากดดรอปแต่ยังมีตอนค้าง จะยังอยู่ในงานปกติจนกว่าจะเคลียร์หมด แล้วค่อยย้ายเข้าดรอปเอง
function isEffectivelyDropped(item){
  return !!item.dropped && pendingEpCount(item)===0;
}
// สีป้ายเข้มขึ้นตามจำนวนตอนที่ค้าง
function pendingEpColor(n){
  if(n >= 10) return '#641e16';
  if(n >= 6)  return '#922b21';
  if(n >= 3)  return '#c0392b';
  return '#e0403a';
}
// ป้ายค้าง: โชว์จำนวน + เลขตอนที่ค้างจริง แทนการนับสัปดาห์
function overdueBadgeHtml(item){
  const eps = sortEpisodes(item.pendingEpisodes);
  if(!eps.length) return '';
  const bg = pendingEpColor(eps.length);
  // แต่ละตอนเป็นชิป กด ✕ = ทำตอนนั้นเสร็จ (ตอนของคนอื่นบอกชื่อคนเคลียร์ใน title)
  const chip = (e, i, foreignOwner) => {
    const tip = 'ทำ' + epLabel(e) + ' เสร็จแล้ว' + (foreignOwner ? ' — ตอนนี้ ' + foreignOwner + ' ต้องเคลียร์ ไม่ใช่ของ ' + (item.person || 'คนทำปัจจุบัน') : '');
    const color = foreignOwner && PERSON_COLOR[foreignOwner] ? PERSON_COLOR[foreignOwner] : '';
    return `<span class="ep-inline${foreignOwner ? ' ep-foreign' : ''}"${color ? ` style="--own:var(--${color});--own-bg:var(--${color}-bg)"` : ''} title="${esc(tip)}">${esc(typeof e === 'number' ? String(e) : e)}<button type="button" onclick="finishEpInline('${item.id}', ${i})" aria-label="${esc(tip)}">✕</button></span>`;
  };
  const badge = `<span class="overdue-badge" style="background:${bg}">ค้าง ${eps.length} ตอน</span>`;
  if(!hasForeignBacklog(item)){
    return `<div class="ep-line">${badge} <span class="ep-list">ตอน</span>${eps.map((e, i)=>chip(e, i, '')).join('')}</div>`;
  }
  // มีตอนของคนเดิม: แยกแถวตามเจ้าของ — คนทำปัจจุบันก่อน แล้วคนเดิม (สีประจำตัว + กรอบประ)
  const groups = {};
  eps.forEach((e, i)=>{ const o = epOwner(item, e) || item.person || ''; (groups[o] = groups[o] || []).push([e, i]); });
  const owners = Object.keys(groups).sort((a, b)=>(a === item.person ? -1 : b === item.person ? 1 : 0));
  return `<div class="ep-line">${badge}</div>` + owners.map(o=>{
    const foreign = o !== item.person;
    const color = PERSON_COLOR[o] || 'gray';
    return `<div class="ep-owner-row${foreign ? ' ep-owner-foreign' : ''}">
      <span class="ep-owner" style="background:var(--${color}-bg);color:var(--${color});border-color:var(--${color})">${esc(o || 'ไม่ระบุ')}</span>
      ${groups[o].map(([e, i])=>chip(e, i, foreign ? o : '')).join('')}
      ${foreign ? `<span class="ep-owner-note">${esc(o)}ต้องเคลียร์</span>` : ''}
    </div>`;
  }).join('');
}
// กด ✕ ข้างเลขตอนในแถว = ทำตอนนั้นเสร็จ (เหมือนกด ✓ ในหน้าต่างตอนค้าง) + เลิกทำได้ 5 วิ
async function finishEpInline(id, i){
  const item = recurring.find(r=>r.id===id);
  if(!item) return;
  const eps = sortEpisodes(item.pendingEpisodes);
  if(i < 0 || i >= eps.length) return;
  const undoSnap = snapItem('recurring_stories', id);
  const ep = eps[i];
  bumpLastEp(item, ep);
  eps.splice(i, 1);
  item.pendingEpisodes = eps;
  clearPendingOwnerIfDone(item);
  logActivity(`ทำตอนค้าง "${displayName(item) || item.code}" ${epLabel(ep)} แล้ว`);
  offerUndo(`ทำ${epLabel(ep)} "${displayName(item) || item.code}" แล้ว`, [undoSnap]);
  renderRecurring(); renderStats();
  await persistRecurring(false);
  if(item.dropped && pendingEpCount(item) === 0) showToast(`เคลียร์ตอนค้างหมดแล้ว — ย้าย "${displayName(item) || item.code}" เข้าดรอป/จบให้เรียบร้อย`);
}
function currentWeekMondayStr(){
  const now = effectiveNow();      // สัปดาห์ใหม่เริ่มจันทร์ 2 ทุ่ม ให้ตรงกับนิยาม "วันนี้"
  const idx = (now.getDay()+6)%7; // 0=Mon..6=Sun
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate()-idx);
  return monday.getFullYear()+'-'+String(monday.getMonth()+1).padStart(2,'0')+'-'+String(monday.getDate()).padStart(2,'0');
}
// รีเซ็ตแบบไม่ทำลายประวัติเรื่องค้าง: แตะเฉพาะเรื่องที่ "ทำแล้ว/งด/เลื่อน" ให้กลับเป็นยังไม่ทำ
// ส่วนเรื่องที่ "ยังไม่ทำ" (ค้างอยู่) จะไม่ถูกแตะเลย ตัวนับสัปดาห์ค้างเดินต่อตามปกติ
function resetNonPendingToPending(items){
  let changed = false;
  items.forEach(item=>{
    if(isDateType(item)) return;
    if(isMultiDay(item)){
      const sb = item.statusByDay || {};
      if(itemDays(item).some(d=>(sb[d] || 'pending') !== 'pending')){ item.statusByDay = {}; item.status = 'pending'; item.pendingSinceDate = null; changed = true; }
      return;
    }
    if(item.status !== 'pending'){
      item.status = 'pending';
      item.pendingSinceDate = null;
      changed = true;
    }
  });
  return changed;
}

let recurring = [];
let newStories = [];
let expenses = [];
let scheduleEntries = [];
let trash = [];
let dayLinks = [];       // ลิงก์โหลดรายวัน (แชร์ทั้งทีม): [{id:'จันทร์', day, url}]
let dayLinksArchive = []; // คลังลิงก์โหลดย้อนหลัง (แชร์): [{id, savedAt, links:[{day,url}]}]
let myPerson = '';       // "ฉันคือใคร" เก็บเฉพาะเครื่อง (ไม่แชร์)
let autoTodayFilter = true;  // เปิดเว็บแล้วกรองมาที่วันนี้อัตโนมัติ (เก็บเฉพาะเครื่อง)
let lastAutoDay = '';        // วันที่ระบบตั้งให้ล่าสุด (ใช้ตรวจว่าผู้ใช้เปลี่ยนวันเองหรือยัง)
let team2Members = [];   // สมาชิกทีม2 [{id, name}]
let newStoryHistory = [];   // ประวัติเรื่องเปิดใหม่ (ถาวร)
let activity = [];       // ประวัติกิจกรรม (แชร์ทั้งทีม): [{id, who, text, at}]
let activeTab = 'recurring';
let dayFilter = 'ทั้งหมด';  // ตั้งเป็นวันนี้อัตโนมัติตอนโหลด (ดู applyTodayFilter)
let personFilter = 'ทั้งหมด';
let showDropped = false;   // แสดงเรื่องที่ดรอป/จบซีซั่นหรือไม่
let showOnlyPending = false; // แสดงเฉพาะเรื่องที่มีตอนค้าง (จากปุ่ม "ดูงานค้าง")
const DROP_META = {
  ended: {label:'จบซีซั่น', bg:'#eef1f6', fg:'#5b6472'},
  lc:    {label:'LC (ถูกลิขสิทธิ์)', bg:'#fdeaea', fg:'#c0392b'},
  hiatus:{label:'งดไม่มีกำหนด', bg:'#f1eafd', fg:'#7b3fd4'},
  finished:{label:'จบแล้ว', bg:'#e6f7ee', fg:'#1a9c6b'},
};
let searchText = '';

function uid(prefix){ return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2,6); }
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
// ลิงก์ที่ผู้ใช้กรอกเอง: อนุญาตแค่ http/https/mailto — กัน javascript: ที่กดแล้วรันโค้ด
function safeUrl(u){
  const s = String(u==null?'':u).trim();
  if(!s) return '#';
  const lower = s.toLowerCase();
  if(lower.startsWith('http://') || lower.startsWith('https://') || lower.startsWith('mailto:')) return esc(s);
  // ไม่มี scheme แต่หน้าตาเป็นโดเมน (drive.google.com/...) -> เติม https:// ให้
  if(/^[A-Za-z0-9][A-Za-z0-9.-]*\.[A-Za-z]{2,}([/?#]|$)/.test(s)) return esc('https://' + s);
  return '#';   // javascript:, data:, อย่างอื่น -> ตัดทิ้ง
}

