// ===== ทีม =====
// teams = [{ id, name, members:[ชื่อ], splitRotate?, splitLast? }] เก็บในก้อน appdata (key 'teams') — แก้ได้จากปุ่ม ⚙️ ทีม
// เรื่อง (งานประจำ / เรื่องเปิดใหม่) บอกทีมที่ item.team (ไม่มี = ทีม 1) · ชื่อคนห้ามซ้ำข้ามทีม -> รู้ทีมจากชื่อคนได้
// viewTeam = ทีมที่ดูอยู่ในเครื่องนี้ (0 = ทุกทีม) · PEOPLE / PERSON_COLOR = สมาชิกของทีมที่ดู (แก้ในตัว ให้โค้ดเดิมใช้ต่อได้)
const DEFAULT_TEAM1 = { id: 1, name: 'ทีม1', members: PEOPLE.slice(), splitRotate: ['บิ๊ก','ยูตะ','เหนือ'], splitLast: 'น๊อต' };
const PERSON_PALETTE = ['blue','green','purple','orange'];

function teamOf(item){ const t = Number(item && item.team); return t > 0 ? t : 1; }
function setTeam(item, id){ if(!id || id === 1) delete item.team; else item.team = id; }
function teamById(id){ return (teams || []).find(t=>t.id === id) || null; }
function teamName(id){ const t = teamById(id); return t ? t.name : 'ทีม' + id; }
function teamMembers(id){ const t = teamById(id); return t ? t.members.slice() : []; }
function allMembers(){ return (teams || []).flatMap(t=>t.members); }
function teamOfPerson(name){ const t = name ? (teams || []).find(t=>t.members.includes(name)) : null; return t ? t.id : 0; }
function multiTeam(){ return (teams || []).length > 1; }
function inView(item){ return !viewTeam || teamOf(item) === viewTeam; }
// ทีมของเรื่องที่สร้างใหม่: ทีมที่ดูอยู่ (ดูทุกทีม = ทีมของฉัน)
function defaultTeam(){ return viewTeam || teamOfPerson(myPerson) || 1; }
// เรื่องเปิดใหม่: สมาชิกทีมของเรื่องติ๊กครบหรือยัง
function newStoryAllDone(n){ const m = teamMembers(teamOf(n)); return m.length > 0 && m.every(p=>(n.contrib || {})[p]); }

// ครั้งแรกที่ยังไม่มี teams: ทีม1 = 4 คนเดิม · ทีม2 = จาก team2_members เดิม
function ensureTeams(){
  if(Array.isArray(teams) && teams.length) return false;
  teams = [JSON.parse(JSON.stringify(DEFAULT_TEAM1))];
  const t2 = (team2Members || []).map(m=>m && m.name).filter(Boolean);
  if(t2.length || recurring.some(r=>teamOf(r) === 2)) teams.push({ id: 2, name: 'ทีม2', members: t2 });
  return true;
}
function applyTeams(){
  if(viewTeam && !teamById(viewTeam)) viewTeam = 1;
  const list = viewTeam ? teamMembers(viewTeam) : allMembers();
  PEOPLE.splice(0, PEOPLE.length, ...list);
  Object.keys(PERSON_COLOR).forEach(k=>{ delete PERSON_COLOR[k]; });
  (teams || []).forEach(t=>t.members.forEach((m, i)=>{ PERSON_COLOR[m] = PERSON_PALETTE[i % PERSON_PALETTE.length]; }));
  if(personFilter !== 'ทั้งหมด' && !PEOPLE.includes(personFilter)) personFilter = 'ทั้งหมด';
}
async function loadViewTeam(){
  let n = NaN;
  try{ const r = await window.storage.get('view_team', false); n = parseInt(r && r.value, 10); }catch(e){}
  viewTeam = isNaN(n) ? (teamOfPerson(myPerson) || 1) : n;
  applyTeams();
}
async function setViewTeam(id){
  viewTeam = id;
  applyTeams();
  render();
  try{ await window.storage.set('view_team', String(id), false); }catch(e){}
}
function renderTeamBar(){
  const el = document.getElementById('teamBar');
  if(!el) return;
  const btn = (id, label) => `<button type="button" class="team-btn${viewTeam === id ? ' active' : ''}" onclick="setViewTeam(${id})">${esc(label)}</button>`;
  el.innerHTML = (teams || []).map(t=>btn(t.id, t.name + (myPerson && t.members.includes(myPerson) ? ' ⭐' : ''))).join('')
    + (multiTeam() ? btn(0, 'ทุกทีม') : '')
    + `<button type="button" class="team-btn team-gear" onclick="openTeamsEditor()" title="เพิ่มทีม / แก้ชื่อทีม / แก้สมาชิก">⚙️ จัดการทีม</button>`;
}

// ช่อง "ทีม" + "คนทำ" ในหน้าแก้ไขเรื่องประจำ: เปลี่ยนทีม = รายชื่อคนทำเปลี่ยนตาม
function setPersonField(teamId, value){
  const tsel = document.getElementById('rTeam');
  const sel = document.getElementById('rPerson');
  if(!sel) return;
  teamId = teamById(teamId) ? teamId : defaultTeam();
  if(tsel){
    tsel.innerHTML = teams.map(t=>`<option value="${t.id}">${esc(t.name)}</option>`).join('');
    tsel.value = String(teamId);
    const wrap = tsel.closest('.team-pick'); if(wrap) wrap.style.display = multiTeam() ? '' : 'none';
  }
  const names = teamMembers(teamId);
  if(value && !names.includes(value)) names.push(value);   // ชื่อเดิมที่ไม่อยู่ในรายชื่อแล้ว ยังเลือกค้างไว้ได้
  sel.innerHTML = `<option value="">— ยังไม่ระบุ —</option>` + names.map(n=>`<option value="${esc(n)}">${esc(n)}</option>`).join('');
  sel.value = value || '';
}
function readTeamField(id){ const el = document.getElementById(id); const n = el ? parseInt(el.value, 10) : NaN; return teamById(n) ? n : defaultTeam(); }
// ช่องเลือกทีมแบบธรรมดา (หน้าเรื่องเปิดใหม่)
function fillTeamSelect(id, value){
  const el = document.getElementById(id);
  if(!el) return;
  el.innerHTML = teams.map(t=>`<option value="${t.id}">${esc(t.name)}</option>`).join('');
  el.value = String(teamById(value) ? value : defaultTeam());
  const wrap = el.closest('.team-pick'); if(wrap) wrap.style.display = multiTeam() ? '' : 'none';
}

// ช่องเลือกคน (ทุกทีม แยกกลุ่มตามทีม) — กำหนดการเปิดเรื่อง
function fillPersonSelect(id, value){
  const el = document.getElementById(id);
  if(!el) return;
  const opt = n => `<option value="${esc(n)}">${esc(n)}</option>`;
  let html = '<option value="">— ยังไม่ระบุ —</option>';
  html += multiTeam() ? teams.map(t=>`<optgroup label="${esc(t.name)}">${t.members.map(opt).join('')}</optgroup>`).join('') : allMembers().map(opt).join('');
  if(value && !allMembers().includes(value)) html += opt(value);
  el.innerHTML = html;
  el.value = value || '';
}

// ===== หน้าจัดการทีม =====
let teamsDraft = null;
function openTeamsEditor(){
  teamsDraft = teams.map(t=>({ id: t.id, name: t.name, members: t.members.join(', ') }));
  const old = document.getElementById('modalTeams'); if(old) old.remove();
  const back = document.createElement('div');
  back.className = 'modal-backdrop show';
  back.id = 'modalTeams';
  back.innerHTML = `<div class="modal" style="max-width:600px;">
    <h3>⚙️ จัดการทีม</h3>
    <p class="teams-hint">ชื่อสมาชิกคั่นด้วย , · ชื่อคนห้ามซ้ำข้ามทีม<br>ย้ายชื่อไปอีกทีม = เรื่องของคนนั้นย้ายทีมตาม · เอาชื่อออก = เรื่องของคนนั้นไปอยู่ "ยังไม่ระบุคนทำ"</p>
    <div id="teamsRows"></div>
    <button type="button" class="btn btn-ghost" onclick="addTeamRow()">+ เพิ่มทีม</button>
    <div class="modal-actions">
      <button type="button" class="btn btn-ghost" onclick="closeModal('modalTeams')">ยกเลิก</button>
      <button type="button" class="btn btn-primary" onclick="saveTeams()">บันทึก</button>
    </div>
  </div>`;
  document.body.appendChild(back);
  renderTeamRows();
}
function renderTeamRows(){
  const el = document.getElementById('teamsRows');
  if(!el) return;
  el.innerHTML = teamsDraft.map((d, i)=>`<div class="team-row">
      <input type="text" class="team-row-name" value="${esc(d.name)}" placeholder="ชื่อทีม" oninput="teamsDraft[${i}].name=this.value">
      <input type="text" class="team-row-members" value="${esc(d.members)}" placeholder="สมาชิก เช่น เอ, บี, ซี" oninput="teamsDraft[${i}].members=this.value">
      ${d.id === 1 ? '<span class="team-row-del"></span>' : `<button type="button" class="icon-btn team-row-del" onclick="removeTeamRow(${i})" title="ลบทีมนี้">✕</button>`}
    </div>`).join('');
}
function addTeamRow(){
  const used = [...teams.map(t=>t.id), ...teamsDraft.map(d=>d.id), ...recurring.map(teamOf), ...newStories.map(teamOf)];
  const id = Math.max(1, ...used) + 1;
  teamsDraft.push({ id, name: 'ทีม' + id, members: '' });
  renderTeamRows();
  const rows = document.querySelectorAll('#teamsRows .team-row-members');
  if(rows.length) rows[rows.length - 1].focus();
}
function removeTeamRow(i){ teamsDraft.splice(i, 1); renderTeamRows(); }
function splitNames(s){
  const out = [];
  String(s || '').split(/[,\n]/).map(x=>x.trim()).filter(Boolean).forEach(n=>{ if(!out.includes(n)) out.push(n); });
  return out;
}
async function saveTeams(){
  const draft = teamsDraft.map(d=>({ id: d.id, name: String(d.name || '').trim(), members: splitNames(d.members) }));
  if(draft.some(d=>!d.name)){ showToast('ใส่ชื่อทีมให้ครบ'); return; }
  const tn = draft.map(d=>d.name);
  if(new Set(tn).size !== tn.length){ showToast('ชื่อทีมซ้ำกัน'); return; }
  const seen = new Map(), clash = [];
  draft.forEach(d=>d.members.forEach(m=>{ if(seen.has(m) && !clash.includes(m)) clash.push(m); seen.set(m, d.id); }));
  if(clash.length){ showToast('ชื่อซ้ำกันหลายทีม: ' + clash.join(', ')); return; }
  for(const t of teams){
    if(draft.some(d=>d.id === t.id)) continue;
    const n = recurring.filter(r=>teamOf(r) === t.id).length + newStories.filter(x=>teamOf(x) === t.id).length;
    if(n){ showToast(`ลบ${t.name}ไม่ได้ — ยังมี ${n} เรื่อง ย้ายไปทีมอื่นก่อน`); return; }
  }
  const log = [];
  draft.forEach(d=>{
    const o = teamById(d.id);
    if(!o){ log.push(`เพิ่ม${d.name}` + (d.members.length ? ' (' + d.members.join(', ') + ')' : '')); return; }
    if(o.name !== d.name) log.push(`${o.name} → ${d.name}`);
    const add = d.members.filter(m=>!o.members.includes(m)), rem = o.members.filter(m=>!d.members.includes(m));
    if(add.length || rem.length) log.push(d.name + (add.length ? ' +' + add.join(', +') : '') + (rem.length ? ' −' + rem.join(', −') : ''));
  });
  teams.filter(t=>!draft.some(d=>d.id === t.id)).forEach(t=>log.push('ลบ' + t.name));
  teams = draft.map(d=>{
    const o = teamById(d.id), t = { id: d.id, name: d.name, members: d.members };
    if(o && o.splitRotate) t.splitRotate = o.splitRotate;
    if(o && o.splitLast) t.splitLast = o.splitLast;
    return t;
  });
  // team2_members เดิม = สำรองรายชื่อทีม2 ไว้ (เว็บรุ่นเก่าที่ยังเปิดค้างอยู่ใช้)
  const t2 = teamById(2), oldT2 = new Map((team2Members || []).map(m=>[m.name, m]));
  team2Members = t2 ? t2.members.map(n=>oldT2.get(n) || { id: uid('t2'), name: n }) : [];
  // คนย้ายทีม = เรื่องของคนนั้นย้ายตาม
  let moved = 0;
  recurring.forEach(r=>{ const t = teamOfPerson(r.person); if(t && t !== teamOf(r)){ setTeam(r, t); moved++; } });
  if(moved) log.push(`ย้ายทีม ${moved} เรื่องตามคนทำ`);
  closeModal('modalTeams');
  document.getElementById('modalTeams').remove();
  if(!log.length) return;
  logActivity('ทีม: ' + log.join(' · '));
  applyTeams();
  render();
  await persistData(false);
  showToast('บันทึกทีมแล้ว');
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
let team2Members = [];   // ของเดิมก่อนมี teams (ใช้ตอนสร้าง teams ครั้งแรกเท่านั้น)
let teams = [];          // ทีมทั้งหมด (ดู ensureTeams)
let viewTeam = 1;        // ทีมที่ดูอยู่ในเครื่องนี้ (0 = ทุกทีม)
let coinUsage = [];      // การใช้เหรียญแยกทีม (ดู 38-coins.js)
let ledger = [];         // บัญชีทีม (ดู 41-ledger.js)
let income = [];         // รายได้รายเรื่องรายเดือน (ดู 39-income.js)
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

