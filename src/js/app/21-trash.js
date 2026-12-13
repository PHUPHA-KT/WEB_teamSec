// ===== ถังขยะ: ลบแล้วเก็บไว้กู้คืนได้ =====
const COLLECTION_LABELS = { recurring:'งานประจำ', newstories:'เรื่องเปิดใหม่', expenses:'ค่าใช้จ่าย', schedule:'กำหนดการ' };
function trashLabelOf(coll, item){
  if(coll==='recurring' || coll==='newstories') return (item.code? item.code+' · ':'') + (displayName(item) || '(ไม่มีชื่อ)');
  if(coll==='expenses') return (item.platform||'') + ' · ' + fmtBaht(item.amount) + ' บาท';
  if(coll==='schedule') return item.title || '(ไม่มีชื่อ)';
  return '(รายการ)';
}
// ถังขยะโตไม่จำกัด = ทุกครั้งที่เซฟต้องเขียน blob ใหญ่ขึ้นเรื่อยๆ
const TRASH_MAX = 200;      // เก็บมากสุดกี่รายการ
const TRASH_KEEP_DAYS = 30; // เก็บนานกี่วัน
function pruneTrash(){
  const cutoff = Date.now() - TRASH_KEEP_DAYS * 86400000;
  trash = trash.filter(t=>{
    const ts = t.deletedAt ? Date.parse(t.deletedAt) : NaN;
    return isNaN(ts) ? true : ts >= cutoff;   // ไม่มีวันที่/อ่านไม่ออก = เก็บไว้ก่อน
  });
  if(trash.length > TRASH_MAX) trash = trash.slice(-TRASH_MAX);
}

async function moveToTrash(coll, item){
  trash.push({
    trashId: uid('t'),
    coll,
    deletedAt: new Date().toISOString(),
    label: trashLabelOf(coll, item),
    item
  });
  pruneTrash();
  await persistTrash();
}
async function restoreFromTrash(trashId){
  const idx = trash.findIndex(t=>t.trashId===trashId);
  if(idx<0) return;
  const entry = trash[idx];
  // กันไอดีชนถ้ามีการเพิ่มเรื่องใหม่ทับ — ถ้าไอดีเดิมมีอยู่แล้วให้สร้างไอดีใหม่
  const target = { recurring, newstories:newStories, expenses, schedule:scheduleEntries }[entry.coll];
  const it = entry.item;
  if(target.some(x=>x.id===it.id)) it.id = uid(entry.coll[0]);
  if(entry.coll==='recurring'){ recurring.push(it); await persistRecurring(false); }
  else if(entry.coll==='newstories'){ newStories.push(it); await persistNew(false); }
  else if(entry.coll==='expenses'){ expenses.push(it); await persistExpenses(false); }
  else if(entry.coll==='schedule'){ scheduleEntries.push(it); await persistSchedule(false); }
  trash.splice(idx,1);
  await persistTrash();
  logActivity(`กู้คืนจากถังขยะ: ${entry.label}`);
  renderStats(); renderTrash(); render();
  showToast('กู้คืนแล้ว: ' + entry.label);
}
async function deleteFromTrashPermanently(trashId){
  const entry = trash.find(t=>t.trashId===trashId);
  if(!entry) return;
  if(!await uiConfirm('ลบถาวร "'+entry.label+'" ออกจากถังขยะ? กู้คืนไม่ได้อีก', 'ลบถาวร')) return;
  trash = trash.filter(t=>t.trashId!==trashId);
  await persistTrash();
  renderTrash(); renderStats();
}
async function emptyTrash(){
  if(!trash.length) return;
  if(!await uiConfirm('ล้างถังขยะทั้งหมด '+trash.length+' รายการ? กู้คืนไม่ได้อีก', 'ล้างถังขยะ')) return;
  trash = [];
  await persistTrash();
  renderTrash(); renderStats();
}
function openTrash(){ renderTrash(); openModal('modalTrash'); }
function openHistory(){ flushActivityNow(); renderHistory(); openModal('modalHistory'); }
function renderHistory(){
  const el = document.getElementById('historyList');
  if(!activity.length){
    el.innerHTML = '<div class="empty-state" style="padding:24px 10px;">ยังไม่มีประวัติ</div>';
    return;
  }
  const sorted = [...activity].sort((a,b)=> (b.at||'').localeCompare(a.at||''));
  el.innerHTML = sorted.map(a=>`
    <div class="hist-row">
      <div class="hist-who">${esc(a.who||'ไม่ระบุ')}</div>
      <div style="flex:1; min-width:0;">
        <div style="font-size:13px;">${esc(a.text)}</div>
        <div style="font-size:11px; color:var(--ink-soft);">${timeAgo(a.at)}</div>
      </div>
    </div>`).join('');
}
async function clearHistory(){
  if(!activity.length) return;
  if(!await uiConfirm('ล้างประวัติกิจกรรมทั้งหมด? (กู้คืนไม่ได้)', 'ล้างประวัติ')) return;
  activity = [];
  await persistActivity();
  renderHistory();
}function timeAgo(iso){
  const diff = Date.now() - new Date(iso).getTime();
  const min = Math.floor(diff/60000);
  if(min < 1) return 'เมื่อสักครู่';
  if(min < 60) return min+' นาทีก่อน';
  const hr = Math.floor(min/60);
  if(hr < 24) return hr+' ชม.ก่อน';
  const day = Math.floor(hr/24);
  return day+' วันก่อน';
}
function renderTrash(){
  const el = document.getElementById('trashList');
  if(!trash.length){
    el.innerHTML = '<div class="empty-state" style="padding:24px 10px;">ถังขยะว่าง</div>';
    return;
  }
  const sorted = [...trash].sort((a,b)=> (b.deletedAt||'').localeCompare(a.deletedAt||''));
  el.innerHTML = sorted.map(t=>`
    <div class="trash-row">
      <div style="flex:1; min-width:0;">
        <div style="font-weight:700; font-size:13.5px; overflow:hidden; text-overflow:ellipsis;">${esc(t.label)}</div>
        <div style="font-size:11.5px; color:var(--ink-soft);">${COLLECTION_LABELS[t.coll]||t.coll} · ${timeAgo(t.deletedAt)}</div>
      </div>
      <button class="btn btn-ghost" style="padding:6px 12px; font-size:12.5px;" onclick="restoreFromTrash('${t.trashId}')">กู้คืน</button>
      <button class="icon-btn" onclick="deleteFromTrashPermanently('${t.trashId}')" title="ลบถาวร">✕</button>
    </div>`).join('');
}

