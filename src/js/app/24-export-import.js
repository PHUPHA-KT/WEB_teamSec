// ===== สำรอง / กู้คืนข้อมูล =====
function exportData(auto){
  const payload = {
    app: 'ระบบจัดการงานคัดเรื่อง',
    version: 3,
    exportedAt: new Date().toISOString(),
    resetWeek: currentWeekMondayStr(),   // สถานะ ทำแล้ว/งด/เลื่อน เป็นของสัปดาห์นี้
    data: {
      recurring_stories: recurring,
      new_stories: newStories,
      expenses: expenses,
      schedule_entries: scheduleEntries,
      day_links: dayLinks,
      day_links_archive: dayLinksArchive,
      new_story_history: newStoryHistory,
      team2_members: team2Members,
      teams: teams,
      coin_usage: coinUsage,
      income: income,
      ledger: ledger
    }
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], {type:'application/json'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const d = new Date();
  const stamp = d.getFullYear()+String(d.getMonth()+1).padStart(2,'0')+String(d.getDate()).padStart(2,'0')
    +'-'+String(d.getHours()).padStart(2,'0')+String(d.getMinutes()).padStart(2,'0');
  a.href = url;
  a.download = (auto ? `ก่อนกู้คืน-คัดเรื่อง-${stamp}.json` : `backup-คัดเรื่อง-${stamp}.json`);
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  if(!auto) showToast('ดาวน์โหลดไฟล์สำรองแล้ว');
}

async function importData(event){
  await flushSaveNow();   // เขียนของค้างให้จบก่อน กันเซฟเก่าทับข้อมูลที่เพิ่งกู้คืน
  const file = event.target.files && event.target.files[0];
  event.target.value = ''; // ให้เลือกไฟล์เดิมซ้ำได้
  if(!file) return;
  let parsed;
  try{
    const text = await file.text();
    parsed = JSON.parse(text);
  }catch(e){
    showToast('อ่านไฟล์ไม่สำเร็จ — ไฟล์อาจเสียหาย');
    return;
  }
  const d = parsed && parsed.data;
  if(!d || !Array.isArray(d.recurring_stories)){
    showToast('ไฟล์นี้ไม่ใช่ไฟล์สำรองที่ถูกต้อง');
    return;
  }
  const counts = `งานประจำ ${d.recurring_stories.length} · เรื่องใหม่ ${(d.new_stories||[]).length} · ค่าใช้จ่าย ${(d.expenses||[]).length} · กำหนดการ ${(d.schedule_entries||[]).length}${Array.isArray(d.day_links)?' · ลิงก์รายวัน '+d.day_links.length:''}`;
  if(!await uiConfirm('จะเขียนทับข้อมูลปัจจุบันทั้งหมดด้วยไฟล์นี้:\n'+counts+'\n\nระบบจะดาวน์โหลดไฟล์สำรองของข้อมูลปัจจุบันให้ก่อนอัตโนมัติ\nทุกคนในทีมจะเห็นข้อมูลชุดใหม่แทน ยืนยันหรือไม่?', 'กู้คืนข้อมูล')) return;

  // สำรองข้อมูลปัจจุบันอัตโนมัติก่อนเขียนทับ (กันกู้คืนผิดแล้วย้อนไม่ได้)
  try{ exportData(true); }catch(e){}

  recurring = d.recurring_stories;
  // สถานะ ทำแล้ว/ยังไม่ทำ/เลื่อน/งด กลับมาตามไฟล์เสมอ — ไม่รีเซ็ตให้ (ทีมตัดสินใจ)
  // ถ้าไฟล์มาจากสัปดาห์อื่น แค่บอกไว้ ผู้ใช้กด "รีเซ็ตสถานะ" เองได้ถ้าต้องการ
  const fileWeek = parsed.resetWeek || null;
  const thisWeek = currentWeekMondayStr();
  let statusNote = '';
  if(fileWeek && fileWeek !== thisWeek){
    statusNote = ' · สถานะตามไฟล์ (สัปดาห์ ' + fileWeek + ')';
  }
  // กันรีเซ็ตรายสัปดาห์เด้งทับสถานะที่เพิ่งกู้คืน ตอนเปิดหน้าครั้งถัดไป
  try{ await window.storage.set('last_reset_week', thisWeek, true); }catch(e){}
  newStories = Array.isArray(d.new_stories) ? d.new_stories : [];
  expenses = Array.isArray(d.expenses) ? d.expenses : [];
  scheduleEntries = Array.isArray(d.schedule_entries) ? d.schedule_entries : [];
  // ลิงก์รายวัน + คลัง: ถ้าไฟล์มี (สำรองรุ่นใหม่) ให้กู้คืนด้วย; ถ้าไม่มี (ไฟล์เก่า) คงของเดิมไว้
  if(Array.isArray(d.day_links)) dayLinks = d.day_links;
  if(Array.isArray(d.day_links_archive)) dayLinksArchive = d.day_links_archive;
  if(Array.isArray(d.new_story_history)) newStoryHistory = d.new_story_history;
  if(Array.isArray(d.team2_members)) team2Members = d.team2_members;
  if(Array.isArray(d.teams)) teams = d.teams;
  if(Array.isArray(d.coin_usage)) coinUsage = d.coin_usage;
  if(Array.isArray(d.income)) income = d.income;
  if(Array.isArray(d.ledger)) ledger = d.ledger;

  // กู้คืน = เขียนทับทั้งหมดแบบตรงไปตรงมา (ข้าม merge เพราะผู้ใช้ตั้งใจแทนที่ทั้งชุด)
  // ถังขยะ/ประวัติเดิมคงไว้ (ไฟล์สำรองไม่รวมพวกนี้) แล้วเขียน appdata ก้อนเดียว
  try{
    const full = {
      recurring_stories: recurring,
      new_stories: newStories,
      expenses: expenses,
      schedule_entries: scheduleEntries,
      trash: trash || [],
      day_links: dayLinks || [],
      day_links_archive: dayLinksArchive || [],
      activity: activity || [],
      new_story_history: newStoryHistory || [],
      team2_members: team2Members || [],
      teams: teams || [],
      coin_usage: coinUsage || [],
      income: income || [],
      ledger: ledger || [],
    };
    const s = JSON.stringify(full);
    await window.storage.set('appdata', s, true);
    for(const k of DATA_KEYS) lastSeen[k] = JSON.stringify(full[k]);
  }catch(e){ showToast('กู้คืนไม่สำเร็จ ลองใหม่อีกครั้ง'); return; }

  closeModal('modalBackup');
  render();
  showToast('กู้คืนข้อมูลเรียบร้อยแล้ว' + statusNote);
}

