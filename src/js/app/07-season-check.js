// ===== ตรวจเรื่องจบซีประจำเดือน =====
// เรื่องที่ลงวัน "จบแล้ว" (จบซี รอซีใหม่) จะขึ้นในแถบให้ตรวจเดือนละครั้ง
// กด "ยังไม่มีซีใหม่" = ตรวจแล้วเดือนนี้ (seasonCheckedAt/By) -> หายจากแถบ แล้วกลับมาใหม่ต้นเดือนหน้า
// กด "มีซีใหม่" = เปิดหน้าแก้ไข ให้เลือกวันลงใหม่
const ENDED_DAY = 'จบแล้ว';
let endCheckOpen = false;
// monthKeyOf(วันที่) อยู่ที่ 28-day-links-activity.js (รับได้ทั้ง Date และ ISO string)
function endCheckDue(item){
  if(isEffectivelyDropped(item) || !itemDays(item).includes(ENDED_DAY)) return false;
  if(String(item.code || '').trim().startsWith('0-')) return false;   // รหัส 0- = จบถาวร ไม่ต้องตรวจ
  if(!inView(item)) return false;    // เฉพาะทีมที่ดูอยู่
  if(!item.seasonCheckedAt) return true;
  const d = new Date(item.seasonCheckedAt);
  return isNaN(d) || monthKeyOf(d) !== monthKeyOf(new Date());
}
function endCheckRows(){
  return recurring.filter(endCheckDue)
    .filter(r=>personFilter === 'ทั้งหมด' || r.person === personFilter || !PEOPLE.includes(r.person))
    .sort((a, b)=>String(a.code || '').localeCompare(String(b.code || ''), 'th', { numeric: true }));
}
function endCheckStripHtml(){
  if(showDropped) return '';
  const rows = endCheckRows();
  if(!rows.length) return '';
  return `<div class="missed-strip endcheck-strip">
    <div class="missed-head" onclick="endCheckOpen=!endCheckOpen;renderRecurring()">
      <span>🔍 เรื่องจบซี — ตรวจประจำเดือน${esc(TH_MON[new Date().getMonth()])} ว่ามีซีใหม่หรือยัง <b>${rows.length}</b> เรื่อง</span>
      <span class="missed-toggle">${endCheckOpen ? 'ซ่อน ▴' : 'ดู ▾'}</span>
    </div>
    ${endCheckOpen ? `<div class="missed-list">${rows.map(item=>{
      const last = item.seasonCheckedAt ? 'ตรวจล่าสุด ' + fmtShortDate(item.seasonCheckedAt) + (item.seasonCheckedBy ? ' · ' + item.seasonCheckedBy : '') : 'ยังไม่เคยตรวจ';
      return `<div class="missed-row">
        <span class="missed-name">${item.code ? esc(item.code) + ' · ' : ''}${esc(displayName(item) || '(ไม่มีชื่อ)')}<small>${esc(item.person || 'ไม่ระบุคน')} · ${esc(last)}</small></span>
        ${item.link ? `<a class="lc-btn" href="${safeUrl(item.link)}" target="_blank" rel="noopener">🔗 เปิดลิงก์</a>` : ''}
        <button type="button" class="lc-btn lc-btn-ok" onclick="endCheckNoNew('${item.id}')">✓ ยังไม่มีซีใหม่</button>
        <button type="button" class="lc-btn" onclick="openRecurringModal('${item.id}')" title="เปิดหน้าแก้ไข เลือกวันลงใหม่">✎ มีซีใหม่</button>
      </div>`;
    }).join('')}
    </div>` : ''}
  </div>`;
}
async function endCheckNoNew(id){
  const item = recurring.find(r=>r.id === id);
  if(!item) return;
  item.seasonCheckedAt = new Date().toISOString();
  if(myPerson) item.seasonCheckedBy = myPerson; else delete item.seasonCheckedBy;
  logActivity(`ตรวจเรื่องจบซี "${item.name || item.code}" — ยังไม่มีซีใหม่`);
  renderRecurring(); renderStats();
  showToast(`"${item.name || item.code}" ตรวจแล้ว — จะขึ้นให้ตรวจอีกเดือนหน้า`);
  await persistRecurring(false);
}

function missedStripHtml(){
  if(showDropped) return '';
  const rows = missedRows();
  if(!rows.length) return '';
  const who = personFilter !== 'ทั้งหมด' ? ' ของ' + esc(personFilter) : '';
  return `<div class="missed-strip">
    <div class="missed-head" onclick="missedOpen=!missedOpen;renderRecurring()">
      <span>🕗 ผ่านวันแล้วยังไม่ได้ทำ${who} <b>${rows.length}</b> รายการ</span>
      <span class="missed-toggle">${missedOpen ? 'ซ่อน ▴' : 'ดู ▾'}</span>
    </div>
    ${missedOpen ? `<div class="missed-list">${rows.map(({item, day})=>`
      <div class="missed-row">
        <span class="day-pill" style="${dayPillStyle(day)}">${day === MONTH_DAY ? esc(occLabel(currentOccurrence(item))) : day}</span>
        <span class="missed-name">${item.code ? esc(item.code) + ' · ' : ''}${esc(displayName(item) || '(ไม่มีชื่อ)')}<small>${esc(item.person || '')}</small></span>
        <button type="button" class="lc-btn lc-btn-ok" onclick="missedDone('${item.id}','${day}')">✓ ทำแล้ว</button>
        <button type="button" class="lc-btn" onclick="missedToBacklog('${item.id}','${day}')" title="ยังไม่ได้ทำตอนนี้ — ใส่เข้าตอนค้าง แล้วตั้งวันนั้นเป็น เลื่อน">＋ ค้าง</button>
      </div>`).join('')}
    </div>` : ''}
  </div>`;
}
async function missedDone(id, day){
  await updateStatus(id, 'done', day);
}
async function missedToBacklog(id, day){
  const item = recurring.find(r=>r.id===id);
  if(!item) return;
  const raw = await uiPrompt(`"${displayName(item) || item.code}" (${day}) ตอนที่ยังไม่ได้ทำ — ใส่เข้าตอนค้าง`, { value: String(guessNextEp(item)), placeholder: 'เช่น 24, 9.5, พิเศษ' });
  if(raw === null || raw === undefined) return;
  const eps = parseEpisodeInput(raw);
  if(!eps.length){ showToast('ใส่เลขตอน หรือชื่อตอน เช่น 24, 9.5, พิเศษ'); return; }
  const have = new Map((item.pendingEpisodes || []).map(e=>[epKey(e), e]));
  const added = eps.filter(e=>!have.has(epKey(e)));
  eps.forEach(e=>{ if(!have.has(epKey(e))) have.set(epKey(e), e); });
  item.pendingEpisodes = sortEpisodes([...have.values()]);
  recordCoinUse(item, added);   // โหลดตอนมาแล้ว = ใช้เหรียญ
  setDayStatus(item, day, 'delayed');
  item.pendingSinceDate = null;
  logActivity(`ใส่ตอนค้าง "${displayName(item) || item.code}" ${eps.map(epLabel).join(', ')} (ยังไม่ได้ทำ${isMultiDay(item) ? ' ' + day : ''})`);
  renderRecurring(); renderStats();
  await persistRecurring(false);
  showToast('ใส่ตอนค้างแล้ว — ' + eps.map(epLabel).join(', '));
}

