function openScheduleWithCode(code){
  openScheduleModal();
  document.getElementById('sTitle').value = code + '-';
  setTimeout(()=>{ const t = document.getElementById('sTitle'); t.focus(); t.selectionStart = t.selectionEnd = t.value.length; }, 50);
}

function renderSchedule(){
  const container = document.getElementById('mainContent');
  let html = `
    <div class="toolbar">
      <button class="btn btn-primary" onclick="openScheduleModal()">+ เพิ่มกำหนดการ</button>
      ${codeSerialBarHtml()}
    </div>
  `;
  if(!scheduleEntries.length){
    html += `<div class="empty-state">ยังไม่มีกำหนดการเปิดเรื่อง — กดปุ่ม "+ เพิ่มกำหนดการ" เพื่อวางแผนล่วงหน้า</div>`;
    container.innerHTML = html;
    return;
  }

  const byDateAsc = (a,b)=>{ if(!a.date) return 1; if(!b.date) return -1; return a.date.localeCompare(b.date); };
  const byNextAsc = (a,b)=>{ const x = scheduleNextDate(a), y = scheduleNextDate(b); if(!x) return 1; if(!y) return -1; return x.localeCompare(y); };
  const upcoming = scheduleEntries.filter(e=>e.status!=='opened').sort(byNextAsc);
  const openedAll = scheduleEntries.filter(e=>e.status==='opened').sort((a,b)=>byDateAsc(b,a));
  const cutoff = Date.now() - SCHEDULE_OPENED_KEEP_DAYS * 86400000;
  const isRecent = e => !e.date || Date.parse(e.date + 'T00:00:00') >= cutoff;
  const opened = showAllOpened ? openedAll : openedAll.filter(isRecent);
  const hiddenCount = openedAll.length - opened.length;

  const rowHtml = e => {
    const st = SCHEDULE_STATUS[e.status] || SCHEDULE_STATUS.planned;
    return `<tr>
      <td style="white-space:nowrap;">${scheduleDateHtml(e)}</td>
      <td>${countdownLabel(e)}</td>
      <td><b>${esc(e.title)}</b>${e.link?` <a href="${safeUrl(e.link)}" target="_blank" style="font-size:12px;color:#1c6fd1;">🔗</a>`:''}</td>
      <td>${e.person?esc(e.person):'—'}</td>
      <td><span class="status-badge" style="background:${st.bg};color:${st.fg};">${st.label}</span></td>
      <td>${e.note?esc(e.note):'—'}</td>
      <td style="white-space:nowrap;">${scheduleActionsHtml(e)}</td>
    </tr>`;
  };
  const cardHtml = e => {
    const st = SCHEDULE_STATUS[e.status] || SCHEDULE_STATUS.planned;
    return `<div class="new-card sched-card">
      <div class="new-card-top">
        <div>
          <div class="new-code">${esc(e.title)}${e.link?` <a href="${safeUrl(e.link)}" target="_blank" style="font-size:12px;color:#1c6fd1;">🔗</a>`:''}</div>
          <div class="sched-meta">${e.firstDate ? 'ตอนแรก ' + thaiDateLabel(e.firstDate) + ' · ที่เหลือ ' : ''}${thaiDateLabel(e.date)}${e.person?' · '+esc(e.person):''} ${countdownLabel(e)}</div>
        </div>
        <span class="status-badge" style="background:${st.bg};color:${st.fg};white-space:nowrap;">${st.label}</span>
      </div>
      ${e.note?`<div class="sched-note">${esc(e.note)}</div>`:''}
      <div class="sched-actions">${scheduleActionsHtml(e)}</div>
    </div>`;
  };
  const section = (title, list, extra) => {
    if(!list.length && !extra) return '';
    return `<div class="sched-section-head"><span>${title} <small>${list.length}</small></span>${extra||''}</div>`
      + (list.length ? `
        <div class="table-wrap sched-table"><table class="data-table">
          <thead><tr><th>วันที่เปิด</th><th>นับถอยหลัง</th><th>เรื่อง</th><th>คนทำ</th><th>สถานะ</th><th>หมายเหตุ</th><th></th></tr></thead>
          <tbody>${list.map(rowHtml).join('')}</tbody>
        </table></div>
        <div class="sched-cards">${list.map(cardHtml).join('')}</div>` : '');
  };

  html += section('📅 กำลังจะเปิด', upcoming);
  if(!upcoming.length) html += `<div class="empty-state" style="padding:18px 10px;">ไม่มีเรื่องที่รอเปิด</div>`;
  const toggle = hiddenCount
    ? `<button class="btn btn-ghost" style="font-size:12px;padding:5px 10px;" onclick="showAllOpened=true;renderSchedule()">ดูทั้งหมด (+${hiddenCount})</button>`
    : (showAllOpened && openedAll.length ? `<button class="btn btn-ghost" style="font-size:12px;padding:5px 10px;" onclick="showAllOpened=false;renderSchedule()">ซ่อนที่เก่ากว่า ${SCHEDULE_OPENED_KEEP_DAYS} วัน</button>` : '');
  if(openedAll.length) html += section('✅ เปิดแล้ว', opened, toggle);

  container.innerHTML = html;
}

async function markScheduleOpened(id){
  const e = scheduleEntries.find(x=>x.id===id);
  if(!e) return;
  e.status = 'opened';
  if(!e.date) e.date = todayDateStr();   // ไม่เคยใส่วันที่ = ถือว่าเปิดวันนี้
  logActivity(`เปิดเรื่อง "${e.title}" แล้ว`);
  renderSchedule(); renderStats();
  showToast('✓ ' + e.title + ' — เปิดแล้ว');
  await persistSchedule(false);
}

// ตอนแรกออกแล้ว: ทีมเริ่มทำได้ — ส่งเข้าเรื่องเปิดใหม่ แล้วรอตอนที่เหลือ
async function markScheduleFirstOut(id){
  const e = scheduleEntries.find(x=>x.id===id);
  if(!e) return;
  e.status = 'firstout';
  if(!e.firstDate) e.firstDate = todayDateStr();
  logActivity(`ตอนแรก "${e.title}" ออกแล้ว`);
  renderSchedule(); renderStats();
  showToast('✓ ' + e.title + ' — ตอนแรกออกแล้ว · กด → เรื่องเปิดใหม่ ให้ทีมเริ่มทำ');
  await persistSchedule(false);
}

// กรอก modal "เรื่องเปิดใหม่" จากกำหนดการ ไม่ต้องพิมพ์รหัส/ชื่อ/ลิงก์ซ้ำ
function scheduleToNewStory(id){
  const e = scheduleEntries.find(x=>x.id===id);
  if(!e) return;
  openNewModal();
  document.getElementById('nCode').value = e.title || '';
  document.getElementById('nLink').value = e.link || '';
  { const wd = e.date ? weekdayOfYmd(e.date) : null; if(wd) setNewDayChecks([wd], null); }
  document.getElementById('newModalTitle').textContent = 'เพิ่มเรื่องเปิดใหม่ (จากกำหนดการ)';
  scheduleSourceForNew = id;   // บันทึกแล้ว saveNewStory จะติด sentToNew ให้
}

function openScheduleModal(id){
  editingScheduleId = id || null;
  const entry = id ? scheduleEntries.find(e=>e.id===id) : null;
  document.getElementById('scheduleModalTitle').textContent = entry ? 'แก้ไขกำหนดการ' : 'เพิ่มกำหนดการเปิดเรื่อง';
  // โน้ต: เฉพาะตอนเพิ่มใหม่
  scheduleNoteEditing = false; scheduleNoteDraft = null;
  document.getElementById('schedNoteSlot').innerHTML = entry ? '' : scheduleNoteHtml();
  if(!entry) loadScheduleNote();
  document.getElementById('sDate').value = entry ? (entry.date||'') : '';
  document.getElementById('sFirstDate').value = entry ? (entry.firstDate||'') : '';
  document.getElementById('sTitle').value = entry ? (entry.title||'') : '';
  document.getElementById('sPerson').value = entry ? (entry.person||'') : '';
  document.getElementById('sStatus').value = entry ? (entry.status||'planned') : 'planned';
  document.getElementById('sLink').value = entry ? (entry.link||'') : '';
  document.getElementById('sNote').value = entry ? (entry.note||'') : '';
  openModal('modalSchedule');
}

async function saveSchedule(){
  const title = document.getElementById('sTitle').value.trim();
  if(!title){ showToast('กรุณาใส่รหัสหรือชื่อเรื่อง'); return; }
  {
    const prev = editingScheduleId ? scheduleEntries.find(e=>e.id===editingScheduleId) : null;
    if((!prev || (prev.title || '') !== title) && !await confirmCodeUnique('schedule', title, editingScheduleId)) return;
  }
  const data = {
    date: document.getElementById('sDate').value || '',
    firstDate: document.getElementById('sFirstDate').value || '',
    title,
    person: document.getElementById('sPerson').value,
    status: document.getElementById('sStatus').value,
    link: document.getElementById('sLink').value.trim(),
    note: document.getElementById('sNote').value.trim()
  };
  if(editingScheduleId){
    const entry = scheduleEntries.find(e=>e.id===editingScheduleId);
    if(!entry){ showToast('รายการนี้ถูกลบไปแล้ว'); closeModal('modalSchedule'); return; }
    Object.assign(entry, data);
  } else {
    scheduleEntries.push({ id: uid('s'), ...data });
    logActivity(`เพิ่มกำหนดการ "${data.title}"`);
  }
  editingScheduleId = null;
  closeModal('modalSchedule');
  renderSchedule(); renderStats();
  await persistSchedule();
}
async function deleteSchedule(id){
  if(!await uiConfirm('ลบกำหนดการนี้? (ย้ายไปถังขยะ กู้คืนได้)', 'ลบกำหนดการ')) return;
  const item = scheduleEntries.find(e=>e.id===id);
  if(item){ await moveToTrash('schedule', item); logActivity(`ลบกำหนดการ "${item.title}"`); }
  scheduleEntries = scheduleEntries.filter(e=>e.id!==id);
  renderSchedule(); renderStats();
  await persistSchedule();
}

