// ===== ซิงก์เรียลไทม์: ดึงข้อมูลใหม่จากทีมมาแสดงเอง ไม่ต้องรีเฟรช =====
let lastSeen = {};       // ค่าล่าสุดที่เรารู้ของแต่ละ key (กันไม่ให้ถือว่าการเซฟของเราเองเป็นการเปลี่ยนจากภายนอก)
let pollTimer = null;
let pendingExternalRender = false;

function snapshotAll(){
  lastSeen['recurring_stories'] = JSON.stringify(recurring);
  lastSeen['new_stories'] = JSON.stringify(newStories);
  lastSeen['expenses'] = JSON.stringify(expenses);
  lastSeen['schedule_entries'] = JSON.stringify(scheduleEntries);
  lastSeen['trash'] = JSON.stringify(trash);
  lastSeen['day_links'] = JSON.stringify(dayLinks);
  lastSeen['day_links_archive'] = JSON.stringify(dayLinksArchive);
  lastSeen['activity'] = JSON.stringify(activity);
  lastSeen['new_story_history'] = JSON.stringify(newStoryHistory);
  lastSeen['team2_members'] = JSON.stringify(team2Members);
  lastSeen['teams'] = JSON.stringify(teams);
  lastSeen['coin_usage'] = JSON.stringify(coinUsage);
  lastSeen['income'] = JSON.stringify(income);
  lastSeen['ledger'] = JSON.stringify(ledger);
}

// true ถ้ากำลังมีอะไรที่ไม่ควรถูกรบกวนด้วยการวาดใหม่ (พิมพ์ค้นหาอยู่ / เปิดหน้าต่างแก้ไขอยู่)
function isBusyEditing(){
  const ae = document.activeElement;
  if(ae && (ae.id==='searchBox' || ae.id==='searchBox2' || ae.classList.contains('inc-input') || ae.classList.contains('lg-input'))) return true;
  // เปิดหน้าต่างแก้ไขที่มีฟอร์มค้างอยู่ (เว้น modalHelp/modalBackup ที่ไม่กระทบข้อมูล)
  // (modalTrash/History/DayArchive เป็นหน้าดูอย่างเดียว วาดใหม่ได้เลย — pollOnce วาดให้)
  const editingModals = ['modalRecurring','modalNew','modalExpense','modalSchedule','modalEpisodes','modalConfirm','modalPrompt','modalTeams','modalSplit','modalCoinUse'];
  return editingModals.some(id=>{
    const el = document.getElementById(id);
    return el && el.classList.contains('show');
  });
}

// A6: เปิดเว็บค้างข้ามจันทร์ 2 ทุ่ม -> รีเซ็ตสถานะให้เลย ไม่ต้องรอใครรีโหลด
// เช็ค storage ทีเดียวต่อสัปดาห์ (weekCheckedFor) — เครื่องอื่นรีเซ็ตไปแล้วก็แค่จำไว้
let weekCheckedFor = null;
async function maybeWeeklyReset(){
  const wk = currentWeekMondayStr();
  if(weekCheckedFor === wk) return;
  let last;
  try{ const w = await window.storage.get('last_reset_week', true); last = w ? w.value : null; }
  catch(e){ return; }                                   // อ่านไม่ได้ = ลองรอบหน้า
  if(saveWaiter || saveTimer || saveInFlight) return;   // มีงานค้างเซฟ = ลองรอบหน้า
  weekCheckedFor = wk;
  if(last === wk) return;
  try{ await window.storage.set('last_reset_week', wk, true); }catch(e){ weekCheckedFor = null; return; }
  if(resetNonPendingToPending(recurring)){
    pendingExternalRender = true;
    showToast('ขึ้นสัปดาห์ใหม่ — รีเซ็ตสถานะที่ทำ/งด/เลื่อนแล้วให้อัตโนมัติ');
    await persistData(false);
  }
}

