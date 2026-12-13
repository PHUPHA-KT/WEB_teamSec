// ===== ตารางปฏิทิน: ภาพรวมงานประจำ จัดกลุ่มตามคน แยกรายวัน (สร้างจากข้อมูลจริง) =====
// ===== ตารางปฏิทิน (แทน renderCalendar เดิม) — ลากเรื่องย้ายวัน/ย้ายคนได้ =====
// - แต่ละเรื่องเป็น chip ลากไปวางช่อง คน × วัน ไหนก็ได้
// - เมาส์: กดลากได้เลย / มือถือ: แตะค้าง 0.3 วิ แล้วลาก (กันชนกับการเลื่อนหน้า)
// - วางแล้วเปลี่ยน day (+ person ถ้าข้ามการ์ด) -> เซฟ + ลงประวัติ
const CAL_DAYS = ['จันทร์','อังคาร','พุธ','พฤหัสบดี','ศุกร์','เสาร์','อาทิตย์','ตามวันที่','ไม่ระบุวัน','จบแล้ว'];
const CAL_DAY_LABEL = { 'จันทร์':'วันจันทร์','อังคาร':'วันอังคาร','พุธ':'วันพุธ','พฤหัสบดี':'วันพฤหัสบดี','ศุกร์':'วันศุกร์','เสาร์':'วันเสาร์','อาทิตย์':'วันอาทิตย์','ตามวันที่':'ตามวันที่','ไม่ระบุวัน':'ไม่ระบุวัน','จบแล้ว':'จบแล้ว' };

// คลิกเลือกเรื่องในปฏิทิน แล้วคลิกช่องปลายทาง (แทนการลากด้วยเมาส์)
let calSel = null, calJustDragged = false;
function calClearSel(){
  calSel = null;
  document.querySelectorAll('.cal-chip-selected').forEach(c=>c.classList.remove('cal-chip-selected'));
  const g = document.getElementById('calCapture'); if(g) g.classList.remove('cal-selecting');
}
function calSelectChip(chip){
  const same = calSel && calSel.id === chip.dataset.id && calSel.from === chip.dataset.from && calSel.newId === chip.dataset.new;
  calClearSel();
  if(same) return;
  calSel = { id: chip.dataset.id, from: chip.dataset.from, newId: chip.dataset.new };
  chip.classList.add('cal-chip-selected');
  const g = document.getElementById('calCapture'); if(g) g.classList.add('cal-selecting');
}
// กล่องเรื่องเปิดใหม่ (ยังไม่เข้างานประจำ) — ลาก/คลิกไปวางช่องคน×วัน
function calNewTrayHtml(){
  // ไม่รวมเรื่องที่อยู่ในงานประจำแล้ว (promotedId หรือเลขรหัสชุดเดียวกันมีในงานประจำ — ข้อมูลก่อนมี promotedId)
  const inRecurring = n => CODE_SERIES.some(s=>{ const k = codeSerialOf(n.code, s); return k !== null && recurring.some(r=>codeSerialOf(r.code, s) === k); });
  // รหัสขึ้นต้นด้วย 0- = เรื่องจบแล้ว ไม่ต้องวางลงปฏิทิน
  const ended = n => String(n.code || '').trim().startsWith('0-');
  // ไม่มีรหัสเรื่อง (ต้องขึ้นต้นด้วย ตัวเลข-ตัวเลข เช่น 18-28, 7-18-53) = งานอื่น/โน้ต ไม่ต้องลงปฏิทิน
  const isDigits = s => s !== '' && [...s].every(ch=>ch >= '0' && ch <= '9');
  const hasCode = n => { const p = String(n.code || '').trim().split('-'); return p.length >= 2 && isDigits(p[0]) && isDigits(p[1]); };
  // เรื่องเปิดใหม่ของทุกทีม (ยังไม่ลงตาราง) — ทีมไหนหยิบไปวางก็ได้ ทีมของเรื่องจะตามคนที่วาง
  const list = newStories.filter(n=>!promotedTarget(n) && !inRecurring(n) && !ended(n) && hasCode(n));
  // งานประจำที่ยังไม่ระบุคนทำ (ไม่ใช่รหัส 0-) — ลากไปวางช่องคน × วันเพื่อให้คนทำ
  const noOwner = recurring.filter(r=>!PEOPLE.includes(r.person) && inView(r) && !isEffectivelyDropped(r) && !String(r.code || '').trim().startsWith('0-'));
  if(!list.length && !noOwner.length) return '';
  return `<div class="cal-tray">
    <div class="cal-tray-head">🆕 เรื่องเปิดใหม่${noOwner.length ? ' · ❔ ยังไม่ระบุคนทำ' : ''} <small>ลากไปวางช่องคน × วัน เพื่อย้ายเข้างานประจำ · ดับเบิลคลิกเพื่อแก้</small></div>
    <div class="cal-tray-items">${list.map(n=>`<span class="cal-chip cal-new-chip" data-new="${n.id}" title="ลากไปวางช่องคน × วัน">${esc(n.code || '(ไม่มีรหัส)')}${multiTeam() && viewTeam && teamOf(n) !== viewTeam ? `<span class="cal-chip-tag">${esc(teamName(teamOf(n)))}</span>` : ''}</span>`).join('')}${noOwner.map(r=>`<span class="cal-chip cal-noowner-chip" data-id="${r.id}" data-from="${esc(itemDays(r)[0] || '')}" title="ยังไม่ระบุคนทำ — ลากไปวางช่องคน × วัน · ดับเบิลคลิกเพื่อแก้">❔ ${esc((r.code ? r.code + '-' : '') + displayName(r))}</span>`).join('')}</div>
  </div>`;
}
// วางเรื่องเปิดใหม่ลงช่อง -> เปิดหน้าต่างย้ายเข้างานประจำ กรอกคน+วันตามช่อง (เหลือใส่ชื่อแปลแล้วบันทึก)
function placeNewStory(newId, person, day){
  if(day === 'จบแล้ว'){ showToast('วางในช่อง "จบแล้ว" ไม่ได้ — เลือกวันที่ลง'); return; }
  const n = newStories.find(x=>x.id===newId);
  if(!n) return;
  promoteNewToRecurring(newId);
  setPersonField(teamOfPerson(person) || teamOf(n), person);
  setDayChecks([day]);
  syncMonthDatesField();
  document.getElementById('recurringModalTitle').textContent = 'ย้ายเข้างานประจำ — ' + person + ' · ' + (CAL_DAY_LABEL[day] || day);
  setTimeout(()=>{ const f = document.getElementById(day === MONTH_DAY ? 'rMonthDates' : 'rName'); if(f) f.focus(); }, 80);
}
function renderCalendar(){
  calSel = null;
  const container = document.getElementById('mainContent');
  const active = recurring.filter(r=>!isEffectivelyDropped(r));

  let html = `<div class="cal-grid">`;
  const unassigned = active.filter(r=>!PEOPLE.includes(r.person) && inView(r) && String(r.code || '').trim().startsWith('0-'));
  [...PEOPLE, ...(unassigned.length ? [''] : [])].forEach(person=>{
    const mine = person ? active.filter(r=>r.person===person) : unassigned;
    const color = person ? PERSON_COLOR[person] : 'gray';
    html += `<div class="cal-card cal-${color}${person ? '' : ' cal-unassigned'}">
      <div class="cal-head cal-head-${color}">${person ? esc(person) : '❔ ยังไม่ระบุคนทำ'} <span style="opacity:.85;font-weight:700;">(${mine.length} เรื่อง · ${weekEpTotal(mine)} ตอน/สัปดาห์)</span></div>
      <table class="cal-table"><tbody>
        ${CAL_DAYS.map(d=>{
          const items = mine.filter(r=>itemDays(r).includes(d));
          const chips = items.map(r=>{
            const eps = pendingEpCount(r);
            const by = pendingEpsByPerson(r);
            const owner = hasForeignBacklog(r) ? ' · ' + esc(Object.keys(by).filter(p=>p!==r.person).map(p=>p+' '+by[p]).join(', ')) : '';
            const badge = eps ? ` <span class="cal-chip-eps">(ค้าง ${eps}${owner})</span>` : '';
            return `<span class="cal-chip${isMultiDay(r) ? ' cal-multi' : ''}${isDateType(r) ? ' cal-monthly' : ''}" data-id="${r.id}" data-from="${esc(d)}" title="ลากหรือคลิกเพื่อย้ายวัน/ย้ายคน${isMultiDay(r)?' (ย้ายเฉพาะวันนี้)':''} · ดับเบิลคลิกเพื่อแก้ไข${isPaused(r) ? ' · พักถึง ' + esc(thaiDateLabel(r.pauseUntil)) : ''}">${isPaused(r) ? '⏸ ' : ''}${esc((r.code?r.code+'-':'') + displayName(r))}${isMultiDay(r) ? `<span class="cal-chip-tag">×${itemDays(r).length}/สัปดาห์</span>` : ''}${isDateType(r) ? `<span class="cal-chip-tag">📅 ${esc(monthDates(r).join('·'))}</span>` : ''}${badge}</span>`;
          }).join('');
          return `<tr>
            <td class="cal-day">${CAL_DAY_LABEL[d]}</td>
            <td class="cal-items ${items.length?'':'cal-empty'}" ${person ? `data-person="${esc(person)}"` : ''} data-day="${esc(d)}">${chips || '-'}</td>
          </tr>`;
        }).join('')}
      </tbody></table>
    </div>`;
  });
  html += `</div>`;

  container.innerHTML = `<div class="toolbar" style="justify-content:space-between;">
      <span style="font-size:13px;color:var(--ink-soft);">ลากเรื่องไปวางช่องอื่น หรือคลิกเรื่องแล้วคลิกช่องที่จะย้ายไป (Esc ยกเลิก) · ดับเบิลคลิกเพื่อแก้ไข · มือถือแตะค้างแล้วลาก (ไม่รวมเรื่องที่ดรอป)</span>
      <button class="btn btn-primary" onclick="exportCalendarImage()">📷 บันทึกเป็นรูป</button>
    </div>
    <div class="cal-legend"><span class="cal-chip cal-multi">เรื่อง<span class="cal-chip-tag">×3/สัปดาห์</span></span> ลงหลายวันต่อสัปดาห์ <span class="cal-chip cal-monthly">เรื่อง<span class="cal-chip-tag">📅 8·18·28</span></span> ลงตามวันที่ของเดือน</div>
    ${calNewTrayHtml()}
    <div id="calCapture">${html}</div>`;
  bindCalendarDrag(container);
}

// ย้ายเรื่องไปช่องใหม่ (ใช้ร่วมกันทั้งเมาส์/ทัช)
async function moveCalendarItem(id, person, day, fromDay){
  const item = recurring.find(r=>r.id===id);
  if(!item) return;
  const days = itemDays(item);
  fromDay = fromDay && days.includes(fromDay) ? fromDay : days[0];
  if(day === MONTH_DAY && fromDay !== day && !monthDates(item).length){
    showToast('ตั้งวันที่ของเดือนก่อน — ดับเบิลคลิกเรื่องเพื่อแก้ไข');
    renderCalendar(); return;
  }
  if(item.person === person && fromDay === day) return;
  // เรื่องหลายวัน: วางทับวันที่มีอยู่แล้ว = วันหาย + สถานะโดนทับ -> ไม่ย้าย
  // (ข้ามคน + วันที่มีอยู่แล้ว = ย้ายแค่คน วันคงเดิม)
  if(fromDay !== day && days.includes(day)){
    if(item.person === person){
      showToast(`"${item.name||item.code}" ลง${CAL_DAY_LABEL[day] || day}อยู่แล้ว`);
      renderCalendar(); return;
    }
    day = fromDay;
  }
  // เรื่องหลายวัน -> ไม่ระบุวัน/จบแล้ว: ต้องเป็นวันเดียวทั้งเรื่อง (เหมือนใน modal) ถามก่อน
  let collapse = false;
  if(fromDay !== day && isMultiDay(item) && DAY_EXCLUSIVE.includes(day)){
    if(!await uiConfirm(`เปลี่ยนทั้งเรื่อง "${item.name||item.code}" เป็น "${day}"?\n(เอาทุกวันออก: ${days.join(', ')})`, 'เปลี่ยนเป็น ' + day)){ renderCalendar(); return; }
    collapse = true;
  }
  const from = `${item.person||'ไม่ระบุ'} / ${collapse ? days.join(', ') : (fromDay||'ไม่ระบุวัน')}`;
  const undoSnap = snapItem('recurring_stories', id);
  // ย้ายคนทั้งที่มีตอนค้าง -> ถามว่าหนี้เก่าให้ใครเคลียร์ (ปิดกล่อง = ยกเลิกการย้าย)
  if(person !== item.person && !(await resolveBacklogOnReassign(item, person))){ renderCalendar(); return; }
  item.person = person;
  if(teamOfPerson(person)) setTeam(item, teamOfPerson(person));   // วางช่องคนทีมอื่น = ย้ายทีมตามคน
  if(collapse){
    item.days = [day];
    normalizeDays(item);
  } else if(fromDay !== day){
    // เรื่องหลายวัน: ย้ายเฉพาะวันที่ลาก สถานะของวันนั้นติดไปด้วย
    const st = dayStatus(item, fromDay);
    if(isMultiDay(item)){ item.statusByDay = item.statusByDay || {}; delete item.statusByDay[fromDay]; item.statusByDay[day] = st; }
    item.days = days.map(d=>d===fromDay ? day : d);
    normalizeDays(item);
  }
  const name = item.name || item.code;
  const note = hasForeignBacklog(item) ? ` (${foreignBacklogLabel(item)} เคลียร์ต่อ)` : '';
  logActivity(`ย้าย "${name}" ${from} → ${person} / ${day}${note}`);
  offerUndo(`ย้าย "${name}" → ${person} · ${CAL_DAY_LABEL[day] || day}`, [undoSnap]);
  renderCalendar(); renderStats();
  showToast(`ย้าย "${name}" → ${person} · ${CAL_DAY_LABEL[day] || day}`);
  await persistRecurring(false);
}

// ลาก-วางด้วย Pointer Events: เมาส์เริ่มทันที ทัชต้องกดค้างก่อน
function bindCalendarDrag(root){
  const HOLD_MS = 300;
  let drag = null;   // {id, ghost, startX, startY, started, holdTimer, pointerId}

  function cellAt(x, y){
    const el = document.elementFromPoint(x, y);
    return el ? el.closest('.cal-items[data-person]') : null;
  }
  function clearHover(){ root.querySelectorAll('.cal-drop-ok').forEach(c=>c.classList.remove('cal-drop-ok')); }
  function start(chip, x, y){
    drag.started = true;
    chip.classList.add('cal-chip-dragging');
    const g = chip.cloneNode(true);
    g.classList.add('cal-ghost');
    document.body.appendChild(g);
    drag.ghost = g;
    place(x, y);
    drag.scrollRaf = requestAnimationFrame(autoScroll);
  }
  function place(x, y){
    if(!drag || !drag.ghost) return;
    drag.lastX = x; drag.lastY = y;
    drag.ghost.style.left = (x + 10) + 'px';
    drag.ghost.style.top = (y - 14) + 'px';
    clearHover();
    const cell = cellAt(x, y);
    if(cell) cell.classList.add('cal-drop-ok');
  }
  // ลากใกล้ขอบบน/ล่างจอ -> เลื่อนหน้าให้ (การ์ดคนที่ 3-4 อยู่ล่างจอ)
  function autoScroll(){
    if(!drag || !drag.started) return;
    const EDGE = 70, y = drag.lastY;
    let dy = 0;
    if(y < EDGE) dy = -Math.ceil((EDGE - y) / 4);
    else if(y > innerHeight - EDGE) dy = Math.ceil((y - (innerHeight - EDGE)) / 4);
    if(dy){ window.scrollBy(0, dy); place(drag.lastX, drag.lastY); }
    drag.scrollRaf = requestAnimationFrame(autoScroll);
  }
  function end(x, y, cancelled){
    if(!drag) return;
    clearTimeout(drag.holdTimer);
    if(drag.scrollRaf) cancelAnimationFrame(drag.scrollRaf);
    const started = drag.started, id = drag.id, from = drag.from, newId = drag.newId;
    if(drag.ghost) drag.ghost.remove();
    root.querySelectorAll('.cal-chip-dragging').forEach(c=>c.classList.remove('cal-chip-dragging'));
    clearHover();
    drag = null;
    if(started) calJustDragged = true;
    if(!started || cancelled) return;
    const cell = cellAt(x, y);
    if(cell) newId ? placeNewStory(newId, cell.dataset.person, cell.dataset.day) : moveCalendarItem(id, cell.dataset.person, cell.dataset.day, from);
  }

  root.addEventListener('pointerdown', e=>{
    const chip = e.target.closest('.cal-chip');
    if(!chip || e.button !== 0) return;
    drag = { id: chip.dataset.id, newId: chip.dataset.new, from: chip.dataset.from, chip, startX: e.clientX, startY: e.clientY, started: false, pointerId: e.pointerId };
    if(e.pointerType === 'mouse'){
      e.preventDefault();   // เริ่มลากเมื่อขยับเกิน 5px — คลิกเฉยๆ = เลือกเรื่อง (ดู click ด้านล่าง)
    } else {
      // ทัช: รอกดค้าง — ถ้าเลื่อนนิ้วก่อนครบเวลา = ผู้ใช้ตั้งใจ scroll ไม่ใช่ลาก
      drag.holdTimer = setTimeout(()=>{ if(drag && !drag.started){ start(chip, drag.startX, drag.startY); if(navigator.vibrate) navigator.vibrate(20); } }, HOLD_MS);
    }
  });
  root.addEventListener('pointermove', e=>{
    if(!drag) return;
    if(!drag.started){
      const dist = Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY);
      if(e.pointerType === 'mouse'){ if(dist <= 5) return; calClearSel(); start(drag.chip, e.clientX, e.clientY); }
      else { if(dist > 10){ clearTimeout(drag.holdTimer); drag = null; } return; }
    }
    e.preventDefault();
    place(e.clientX, e.clientY);
  }, { passive:false });
  root.addEventListener('pointerup', e=>end(e.clientX, e.clientY, false));
  root.addEventListener('pointercancel', e=>end(e.clientX, e.clientY, true));
  root.addEventListener('click', e=>{
    if(calJustDragged){ calJustDragged = false; return; }
    const chip = e.target.closest('.cal-chip');
    if(chip){ calSelectChip(chip); return; }
    const cell = e.target.closest('.cal-items[data-person]');
    if(cell && calSel){ const s = calSel; calClearSel(); s.newId ? placeNewStory(s.newId, cell.dataset.person, cell.dataset.day) : moveCalendarItem(s.id, cell.dataset.person, cell.dataset.day, s.from); }
  });
  // ดับเบิลคลิกเรื่อง = เปิดหน้าต่างแก้ไข (2 คลิกแรกเลือก/ยกเลิกเลือกไปแล้ว — ล้างให้ก่อน)
  root.addEventListener('dblclick', e=>{
    const chip = e.target.closest('.cal-chip');
    if(!chip) return;
    calClearSel();
    if(chip.dataset.new) openNewModal(chip.dataset.new); else openRecurringModal(chip.dataset.id);
  });
  // ถ้ากำลังลากอยู่ ห้ามหน้าเลื่อนตาม (มือถือ)
  root.addEventListener('touchmove', e=>{ if(drag && drag.started) e.preventDefault(); }, { passive:false });
}

// บันทึกตารางเป็นรูป PNG (โหลด html2canvas จาก CDN แบบ lazy)
async function exportCalendarImage(){
  showToast('กำลังสร้างรูป...');
  function doCapture(){
    const el = document.getElementById('calCapture');
    window.html2canvas(el, {backgroundColor: getComputedStyle(document.body).getPropertyValue('--bg')||'#fff', scale:2,
      onclone: doc=>{ /* cal-export-clean */ doc.querySelectorAll('#calCapture .cal-unassigned, #calCapture .cal-chip-eps').forEach(x=>x.remove()); }}).then(canvas=>{
      const a = document.createElement('a');
      a.href = canvas.toDataURL('image/png');
      a.download = 'ตารางปฏิทิน-คัดเรื่อง.png';
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      showToast('บันทึกรูปแล้ว');
    }).catch(()=>showToast('สร้างรูปไม่สำเร็จ'));
  }
  if(window.html2canvas){ doCapture(); return; }
  const s = document.createElement('script');
  s.src = 'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js';
  s.integrity = 'sha512-BNaRQnYJYiPSqHHDb58B0yaPfCu+Wgds8Gp/gU33kqBtgNS4tSPHuGibyoeqMV/TJlSKda6FXzoEyYGjTe+vXA==';
  s.crossOrigin = 'anonymous';
  s.onload = doCapture;
  s.onerror = ()=>showToast('โหลดตัวสร้างรูปไม่สำเร็จ (ต้องต่อเน็ต)');
  document.head.appendChild(s);
}

