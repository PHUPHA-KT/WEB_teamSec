// ===== สถานะ backup อัตโนมัติ (สคริปต์ backup เขียน backup_status ทุกครั้งที่สำเร็จ) =====
const BACKUP_STALE_HOURS = 36;
let backupStatusAt = null, backupCheckedAt = 0;
async function refreshBackupStatus(){
  backupCheckedAt = Date.now();
  try{
    const r = await window.storage.get('backup_status', true);
    const v = r && r.value ? JSON.parse(r.value) : null;
    const at = v && v.at ? Date.parse(v.at) : NaN;
    const next = isNaN(at) ? null : at;
    if(next !== backupStatusAt){ backupStatusAt = next; renderStats(); }
  }catch(e){}   // อ่านไม่ได้ = ไม่เตือน (ไม่อยากให้เตือนผิดตอนเน็ตหลุด)
}
function backupStaleChip(){
  if(!backupStatusAt) return '';
  const h = (Date.now() - backupStatusAt) / 3600000;
  if(h < BACKUP_STALE_HOURS) return '';
  const label = h < 48 ? Math.floor(h) + ' ชม.' : Math.floor(h / 24) + ' วัน';
  return `<div class="stat-chip" style="background:rgba(224,64,58,.45);" title="สคริปต์ backup ในเครื่องที่ตั้งไว้ไม่ได้รันมา ${label} — เปิดเครื่องนั้น หรือดู backup.log">⚠ backup ล่าสุด ${label}ก่อน</div>`;
}

async function pollOnce(){
  if(Date.now() - backupCheckedAt > 30 * 60000) refreshBackupStatus();
  // มีงานรอเซฟ (debounce) หรือกำลังเซฟ -> ข้ามรอบนี้ กัน setColl() ทับการแก้ที่ยังไม่ได้ส่ง
  if(saveWaiter || saveTimer || saveInFlight) return;
  await maybeWeeklyReset();
  if(saveWaiter || saveTimer || saveInFlight) return;
  let changed = false;
  // ถ้าเปิดเว็บค้างไว้แล้วข้ามเวลา 2 ทุ่ม (หรือข้ามวัน) ให้เลื่อนตัวกรองไปวันใหม่อัตโนมัติ
  if(autoTodayFilter && activeTab==='recurring' && dayFilter !== todayThaiDay() && !isBusyEditing()){
    // เลื่อนเฉพาะถ้าผู้ใช้ยังอยู่ที่ "วันเดิมที่ระบบเคยตั้งให้" (ไม่แย่งถ้าเขาเลือกวันอื่นเอง)
    if(dayFilter === lastAutoDay){
      dayFilter = todayThaiDay();
      lastAutoDay = dayFilter;
      pendingExternalRender = true;
    }
  }
  let remote = null;
  // กำลังเซฟอยู่ → ข้ามรอบนี้ (persistDataNow จะ merge กับ remote ให้เองอยู่แล้ว) กันเอา remote มาทับงานที่ยังเซฟไม่เสร็จ
  if(!saveInFlight){
    try{
      const res = await window.storage.get('appdata', true); // อ่านก้อนเดียว
      if(res && res.value) remote = JSON.parse(res.value);
    }catch(e){ remote = null; }
  }
  // A2: ระหว่างรอ remote ผู้ใช้อาจกดอะไรไปแล้ว -> มีงานรอเซฟ = ปล่อยให้เซฟรอบนั้น merge เอง
  if(saveWaiter || saveTimer || saveInFlight) remote = null;
  let localPending = false;
  if(remote && typeof remote==='object'){
    for(const k of DATA_KEYS){
      if(!Array.isArray(remote[k])) continue;
      const val = JSON.stringify(remote[k]);
      if(val !== lastSeen[k]){
        const local = getColl(k) || [];
        if(JSON.stringify(local) !== lastSeen[k]){
          // ในเครื่องมีการแก้ที่ยังไม่ได้เซฟ (เช่นเซฟล้มแล้วรอ retry) -> รวม ไม่ทับ แล้วเซฟผลรวม
          const base = lastSeen[k] ? JSON.parse(lastSeen[k]) : remote[k];
          applyCollKeepRefs(k, mergeById(base, local, remote[k]));
          localPending = true;
        } else {
          applyCollKeepRefs(k, remote[k]);
        }
        lastSeen[k] = val;
        changed = true;
      }
    }
  }
  if(localPending) persistData(false);
  if(changed) pendingExternalRender = true;

  // วาดใหม่เฉพาะตอนที่ปลอดภัย (ไม่ได้พิมพ์/แก้อะไรค้างอยู่)
  if(pendingExternalRender && !isBusyEditing()){
    pendingExternalRender = false;
    renderStats(); renderTab();
    if(document.getElementById('modalTrash').classList.contains('show')) renderTrash();
    if(document.getElementById('modalHistory').classList.contains('show')) renderHistory();
    if(document.getElementById('modalDayArchive').classList.contains('show')) renderDayLinksArchive();
    if(changed) showToast('🔄 อัปเดตข้อมูลจากทีมแล้ว');
  }
}

// Realtime: ทีมเห็นการแก้ของกันภายใน <1 วิ — poll เหลือไว้เป็นตัวสำรองเฉยๆ
let rtState = null;
let currentPollMs = 0;

function startRealtimeSync(){
  if(pollTimer) return;
  if(window.storage && window.storage.subscribe){
    try{
      rtState = window.storage.subscribe('appdata', true, ()=>{ pollOnce(); });
      window.__rtState = rtState;   // ให้ storage.realtimeInfo() อ่านได้
    }catch(e){ rtState = null; }
  }
  startPollTimer();
  // พักการซิงก์เมื่อสลับไปแท็บอื่น (และเขียนของค้างให้จบก่อน)
  document.addEventListener('visibilitychange', ()=>{
    if(document.hidden){
      flushActivityNow();
      flushSaveNow();
      stopPollTimer();
    } else {
      pollOnce();       // ดึงข้อมูลล่าสุดทันทีที่กลับมา
      startPollTimer(); // เริ่มซิงก์ต่อ
      // มือถือมักตัด websocket ตอนหน้าจอดับ — ต่อใหม่เมื่อกลับมา
      if(rtState && rtState.reconnect && rtState.status !== 'SUBSCRIBED') rtState.reconnect();
    }
  });
  // เขียนของที่ค้างก่อนปิดหน้า
  window.addEventListener('beforeunload', ()=>{ flushActivityNow(); flushSaveNow(); });
  // beforeunload ไม่รับประกันว่าคำขอจะออกทัน — pagehide ยิงในกรณีที่ beforeunload ไม่ยิง (มือถือ)
  window.addEventListener('pagehide', ()=>{ flushActivityNow(); flushSaveNow(); });
}

// poll คงที่ 12 วิ ตลอด — ตอนนี้มันถามแค่ updated_at (~200 bytes) ถูกมาก
// realtime เป็นแค่ตัวเร่งให้เห็นไวขึ้น ถ้ามันเงียบก็ยังได้ 12 วิเหมือนเดิม ไม่แย่ลง
const POLL_MS = 12000;
function startPollTimer(){
  if(pollTimer) return;
  currentPollMs = POLL_MS;
  pollTimer = setInterval(pollOnce, POLL_MS);
}
function stopPollTimer(){
  if(pollTimer){ clearInterval(pollTimer); pollTimer = null; }
}


