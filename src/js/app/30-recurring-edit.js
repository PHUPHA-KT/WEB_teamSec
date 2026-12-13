// ===== ตัวจัดการตอนที่ค้าง =====
let epManagerId = null;
function renderEpChips(){
  const item = recurring.find(r=>r.id===epManagerId);
  const wrap = document.getElementById('epChips');
  const clearWrap = document.getElementById('epClearWrap');
  if(!item){
    wrap.innerHTML = '<span style="font-size:13px;color:#c0392b;">เรื่องนี้ถูกลบไปแล้ว (จากเครื่องอื่น)</span>';
    if(clearWrap) clearWrap.style.display = 'none';
    return;
  }
  if(!item.pendingEpisodes || !item.pendingEpisodes.length){
    wrap.innerHTML = '<span style="font-size:13px;color:var(--ink-soft);">ไม่มีตอนค้าง 🎉</span>';
    if(clearWrap) clearWrap.style.display = 'none';
    return;
  }
  if(clearWrap) clearWrap.style.display = '';
  item.pendingEpisodes = sortEpisodes(item.pendingEpisodes);   // เก็บแบบเรียงแล้ว ให้ index ตรงกับที่โชว์
  wrap.innerHTML = item.pendingEpisodes.map((ep, i)=>`<span class="ep-chip">${esc(epLabel(ep))}<button class="ep-done" onclick="removeEpisodeAt(${i})" title="ทำตอนนี้เสร็จแล้ว" aria-label="ทำตอนนี้เสร็จแล้ว">✓</button></span>`).join('');
}
function openEpisodeManager(id){
  epManagerId = id;
  const item = recurring.find(r=>r.id===id);
  document.getElementById('epModalTitle').textContent = 'ตอนที่ค้าง — ' + (item.name || item.code || '') + (hasForeignBacklog(item) ? ' · ' + foreignBacklogLabel(item) : '');
  document.getElementById('epAddInput').value = '';
  renderEpChips();
  openModal('modalEpisodes');
  setTimeout(()=>document.getElementById('epAddInput').focus(), 50);
}
async function removeEpisodeAt(i){
  const item = recurring.find(r=>r.id===epManagerId);
  if(!item){ renderEpChips(); return; }
  const eps = sortEpisodes(item.pendingEpisodes);
  if(i < 0 || i >= eps.length) return;
  const undoSnap = snapItem('recurring_stories', item.id);
  bumpLastEp(item, eps[i]);
  logActivity(`ทำตอนค้าง "${displayName(item) || item.code}" ${epLabel(eps[i])} แล้ว`);
  offerUndo(`ทำ${epLabel(eps[i])} "${displayName(item) || item.code}" แล้ว`, [undoSnap]);
  eps.splice(i, 1);
  item.pendingEpisodes = eps;
  clearPendingOwnerIfDone(item);
  renderEpChips();
  renderRecurring(); renderStats();
  await persistRecurring(false);
  if(item.dropped && pendingEpCount(item)===0){
    closeModal('modalEpisodes');
    showToast(`เคลียร์ตอนค้างหมดแล้ว — ย้าย "${item.name||item.code}" เข้าดรอป/จบให้เรียบร้อย`);
  }
}
async function addEpisodes(){
  const item = recurring.find(r=>r.id===epManagerId);
  if(!item){ renderEpChips(); return; }
  const raw = document.getElementById('epAddInput').value;
  const eps = parseEpisodeInput(raw);
  if(!eps.length){ showToast('ใส่เลขตอน หรือชื่อตอน เช่น 12, 9.5, พิเศษ'); return; }
  const have = new Map((item.pendingEpisodes || []).map(e=>[epKey(e), e]));
  const added = eps.filter(e=>!have.has(epKey(e)));
  eps.forEach(e=>{ if(!have.has(epKey(e))) have.set(epKey(e), e); });
  item.pendingEpisodes = sortEpisodes([...have.values()]);
  recordCoinUse(item, added);   // โหลดตอนมาแล้ว = ใช้เหรียญ
  if(added.length) logActivity(`ใส่ตอนค้าง "${displayName(item) || item.code}" ${added.map(epLabel).join(', ')}`);
  document.getElementById('epAddInput').value = '';
  renderEpChips();
  renderRecurring(); renderStats();
  await persistRecurring(false);
}
async function clearAllEpisodes(){
  const item = recurring.find(r=>r.id===epManagerId);
  if(!item || !(item.pendingEpisodes||[]).length) return;
  if(!await uiConfirm('ทำครบทุกตอนแล้ว เอาตอนที่ค้างออกทั้งหมด?', 'เคลียร์ทุกตอน')) return;
  logActivity(`เคลียร์ตอนค้าง "${displayName(item) || item.code}" ทั้งหมด (${sortEpisodes(item.pendingEpisodes).map(epLabel).join(', ')})`);
  bumpLastEp(item, item.pendingEpisodes);
  item.pendingEpisodes = [];
  clearPendingOwnerIfDone(item);
  renderEpChips();
  renderRecurring(); renderStats();
  await persistRecurring();
  if(item.dropped){
    closeModal('modalEpisodes');
    showToast(`เคลียร์ตอนค้างหมดแล้ว — ย้าย "${item.name||item.code}" เข้าดรอป/จบให้เรียบร้อย`);
  }
}

async function promptLink(id){
  const url = await uiPrompt('ใส่ลิงก์ต้นทางของเรื่องนี้', {placeholder:'https://'});
  if(!url) return;
  const item = recurring.find(r=>r.id===id);
  if(!item) return;
  item.link = url;
  logActivity(`ใส่ลิงก์ต้นทาง "${displayName(item) || item.code}"`);
  renderRecurring();
  await persistRecurring();
}
async function promptDriveLink(id){
  const url = await uiPrompt('ใส่ลิงก์ Google Drive ของเรื่องนี้', {placeholder:'https://drive.google.com/...'});
  if(!url) return;
  const item = recurring.find(r=>r.id===id);
  if(!item) return;
  item.gdrive = url;
  logActivity(`ใส่ลิงก์ Drive "${displayName(item) || item.code}"`);
  renderRecurring();
  await persistRecurring();
}
async function deleteRecurring(id){
  if(!await uiConfirm('ลบเรื่องนี้? (ย้ายไปถังขยะ กู้คืนได้)', 'ลบเรื่อง')) return;
  const item = recurring.find(r=>r.id===id);
  if(item){ await moveToTrash('recurring', item); logActivity(`ลบเรื่อง "${item.name||item.code}"`); }
  recurring = recurring.filter(r=>r.id!==id);
  renderRecurring(); renderStats();
  await persistRecurring();
}
async function resetDailyDone(){
  if(!await uiConfirm('รีเซ็ตสถานะเรื่องที่ "ทำแล้ว/งด/เลื่อน" กลับเป็น "ยังไม่ทำ"?\nเรื่องที่ยังค้างอยู่จะไม่ถูกแตะ ตัวนับสัปดาห์ค้างจะยังเดินต่อตามเดิม', 'รีเซ็ตสถานะ')) return;
  resetNonPendingToPending(recurring);
  renderRecurring(); renderStats();
  await persistRecurring();
}
let editingRecurringId = null;
function openRecurringModal(id){
  editingRecurringId = id || null;
  promoteFromNewId = null;   // เปิดปกติ = ไม่ได้ย้ายมาจากเรื่องเปิดใหม่
  const item = id ? recurring.find(r=>r.id===id) : null;
  document.getElementById('recurringModalTitle').textContent = item ? 'แก้ไขเรื่องประจำ' : 'เพิ่มเรื่องประจำ';
  document.getElementById('rCode').value = item ? (item.code||'') : '';
  document.getElementById('rName').value = item ? (item.name||'') : '';
  document.getElementById('rOrigName').value = item ? (item.origName||'') : '';
  document.getElementById('rCoins').value = item && item.coinsPerEp ? item.coinsPerEp : '';
  setPersonField(item ? teamOf(item) : defaultTeam(), item ? (item.person||'') : '');
  const rd = document.getElementById('rDays'); if(!rd.children.length) rd.innerHTML = dayChecksHtml();
  setDayChecks(item ? itemDays(item) : ['จันทร์']);
  document.getElementById('rMonthDates').value = item && item.monthDates ? monthDates(item).join(', ') : '';
  syncMonthDatesField();
  document.getElementById('rLink').value = item ? (item.link||'') : '';
  document.getElementById('rDrive').value = item ? (item.gdrive||'') : '';
  openModal('modalRecurring');
}
async function saveNewRecurring(){
  const name = document.getElementById('rName').value.trim();
  const origName = document.getElementById('rOrigName').value.trim();
  if(!name && !origName){ showToast('กรุณาใส่ชื่อเรื่อง (ชื่อแปลหรือต้นฉบับอย่างน้อย 1 ช่อง)'); return; }
  {
    const codeVal = document.getElementById('rCode').value.trim();
    const prev = editingRecurringId ? recurring.find(r=>r.id===editingRecurringId) : null;
    if((!prev || (prev.code || '') !== codeVal) && !await confirmCodeUnique('recurring', codeVal, editingRecurringId)) return;
  }
  const isMonthly = readDayChecks().includes(MONTH_DAY);
  const mDates = isMonthly ? parseMonthDates(document.getElementById('rMonthDates').value) : [];
  if(isMonthly && !mDates.length){ showToast('ใส่วันที่ของเดือน เช่น 8, 18, 28'); document.getElementById('rMonthDates').focus(); return; }
  const data = {
    code: document.getElementById('rCode').value.trim(),
    name,
    origName,
    day: readDayChecks()[0],
    days: readDayChecks(),
    monthDates: isMonthly ? mDates : undefined,
    person: document.getElementById('rPerson').value,
    team: readTeamField('rTeam'),
    link: document.getElementById('rLink').value.trim(),
    gdrive: document.getElementById('rDrive').value.trim(),
    coinsPerEp: parseFloat(document.getElementById('rCoins').value) > 0 ? parseFloat(document.getElementById('rCoins').value) : undefined,
  };
  if(editingRecurringId){
    const item = recurring.find(r=>r.id===editingRecurringId);
    if(!item){ showToast('เรื่องนี้ถูกลบไปแล้ว'); closeModal('modalRecurring'); return; }
    if(data.person !== item.person && !(await resolveBacklogOnReassign(item, data.person))) return;   // ปิดกล่อง = ไม่บันทึก
    const oldPer = coinsPerEp(item);
    Object.assign(item, data); // เก็บ status, ตอนค้าง, ฯลฯ ไว้เหมือนเดิม
    setTeam(item, item.team);
    if(item.coinsPerEp === undefined) delete item.coinsPerEp;
    if(coinsPerEp(item) !== oldPer) await recalcCoinUse(item);   // แก้เหรียญต่อตอน -> ถามว่าคิดตอนที่ใส่ไปแล้วใหม่ไหม
    normalizeDays(item);
  } else {
    recurring.push({ id: uid('r'), ...data, chapter:'', status:'pending', pendingSinceDate:null, pendingEpisodes:[] });
    setTeam(recurring[recurring.length-1], data.team);
    normalizeDays(recurring[recurring.length-1]);
    logActivity(`เพิ่มเรื่องประจำ "${data.name||data.code}"`);
    // ย้ายมาจากเรื่องเปิดใหม่: เอาตัวเดิมออก (ลงถังขยะ กู้ได้) จะได้ไม่มี 2 ที่
    if(promoteFromNewId){
      const src = newStories.find(n=>n.id===promoteFromNewId);
      if(src){
        const pr = newStoryProgress(src);
        if(pr.missing.length){
          // ยังติ๊กไม่ครบ: การ์ดอยู่ต่อ รอคนที่เหลือ แล้วลงถังขยะเองตอนครบ
          src.promotedId = recurring[recurring.length-1].id;
          logActivity(`ย้าย "${src.code}" เข้างานประจำ (เรื่องเปิดใหม่ยังรอ ${pr.missing.join(', ')})`);
          showToast('ย้ายเข้างานประจำแล้ว — การ์ดเรื่องเปิดใหม่รอ ' + pr.missing.join(', ') + ' ติ๊ก แล้วหายเอง');
        } else {
          await moveToTrash('newstories', src);
          newStories = newStories.filter(n=>n.id!==promoteFromNewId);
          logActivity(`ย้าย "${src.code}" จากเรื่องเปิดใหม่เข้างานประจำ`);
          showToast('ย้ายเข้างานประจำแล้ว — เรื่องเปิดใหม่ตัวเดิมอยู่ในถังขยะ');
        }
      }
    }
  }
  const wasEdit = !!editingRecurringId;
  promoteFromNewId = null;
  editingRecurringId = null;
  closeModal('modalRecurring');
  // เพิ่ม/ย้ายมาจากแท็บอื่น -> พาไปดูที่งานประจำ · แก้ไขเรื่องเดิม -> อยู่แท็บเดิม (เช่น แก้จากปฏิทิน)
  if(activeTab !== 'recurring' && activeTab !== 'calendar' && !wasEdit) switchTab('recurring'); else renderTab();
  renderStats();
  await persistRecurring();
}

