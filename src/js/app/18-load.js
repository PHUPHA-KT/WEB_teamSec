function showLoadFailed(){
  const el = document.getElementById('mainContent');
  if(el){
    el.innerHTML = '<div class="empty-state" style="padding:40px 16px; text-align:center;">' +
      '<div style="font-size:15px; font-weight:700; margin-bottom:6px;">โหลดข้อมูลไม่สำเร็จ</div>' +
      '<div style="font-size:13px; color:var(--ink-soft); margin-bottom:16px;">' +
      'ต่อเน็ตไม่ได้ หรือเซสชันหมดอายุ — ข้อมูลบนเซิร์ฟเวอร์ยังอยู่ครบ ไม่ได้ถูกแตะ</div>' +
      '<button class="btn btn-primary" onclick="location.reload()">ลองใหม่</button></div>';
  }
  showToast('โหลดข้อมูลไม่สำเร็จ — ยังไม่ได้แก้ไขอะไรบนเซิร์ฟเวอร์');
}

async function loadAll(){
  await loadTheme();
  // อ่านข้อมูลรวมทั้งก้อนในคำสั่งเดียว (ย้ายจาก key เก่าอัตโนมัติถ้ามี)
  let app;
  try{
    app = await getAppData();
  }catch(e){
    showLoadFailed();   // อ่านข้อมูลไม่ได้ -> ห้าม seed ห้ามเขียน ไม่งั้นทับข้อมูลทีมด้วยค่าว่าง
    return;
  }
  recurring       = (app && Array.isArray(app.recurring_stories)) ? app.recurring_stories : null;
  newStories      = (app && Array.isArray(app.new_stories))       ? app.new_stories : null;
  expenses        = (app && Array.isArray(app.expenses))          ? app.expenses : null;
  scheduleEntries = (app && Array.isArray(app.schedule_entries))  ? app.schedule_entries : null;
  trash           = (app && Array.isArray(app.trash))             ? app.trash : [];
  dayLinks        = (app && Array.isArray(app.day_links))         ? app.day_links : [];
  dayLinksArchive = (app && Array.isArray(app.day_links_archive)) ? app.day_links_archive : [];
  activity        = (app && Array.isArray(app.activity))          ? app.activity : [];
  newStoryHistory = (app && Array.isArray(app.new_story_history)) ? app.new_story_history : [];
  team2Members    = (app && Array.isArray(app.team2_members))     ? app.team2_members : [];
  teams           = (app && Array.isArray(app.teams))             ? app.teams : [];
  coinUsage       = (app && Array.isArray(app.coin_usage))        ? app.coin_usage : [];
  income          = (app && Array.isArray(app.income))            ? app.income : [];
  ledger          = (app && Array.isArray(app.ledger))            ? app.ledger : [];

  let needSave = false;
  if(!recurring){ recurring = SEED_RECURRING; needSave = true; }
  if(!newStories){ newStories = SEED_NEW; needSave = true; }
  if(!expenses){ expenses = SEED_EXPENSES; needSave = true; }
  if(!scheduleEntries){ scheduleEntries = SEED_SCHEDULE; needSave = true; }
  // lastSeen = ค่าจาก remote ก่อนแปลงใดๆ — migration/รีเซ็ตด้านล่างจะได้นับเป็นการแก้ของเรา
  // (ถ้า snapshot หลังแก้ merge ตอนเซฟจะเห็นว่าเราไม่ได้แก้ แล้วเอาค่าเก่าจาก remote กลับมาทับ)
  snapshotAll();

  // migration: backfill Google Drive links + ตอนค้าง สำหรับข้อมูลที่บันทึกก่อนมีฟิลด์นี้
  let migrated = ensureTeams();   // ยังไม่มีทีม -> สร้างจากทีมเดิม (4 คน + ทีม2)
  const codeCounts = {};
  recurring.forEach(it=>{ codeCounts[it.code] = (codeCounts[it.code]||0)+1; });
  const codeUnique = code => codeCounts[code] === 1;
  recurring.forEach(item=>{
    if(!item.gdrive && CODE_GDRIVE_MAP[item.code] && codeUnique(item.code)){
      item.gdrive = CODE_GDRIVE_MAP[item.code]; migrated = true;
    }
    if(item.name && !item.origName && !hasThai(item.name) && hasCJK(item.name)){
      item.origName = item.name; item.name = ''; migrated = true;
    }
    if(!item.status){
      item.status = item.done ? 'done' : 'pending'; delete item.done; migrated = true;
    }
    if(item.status==='pending' && dayHasPassedThisWeek(item) && !item.pendingSinceDate){
      item.pendingSinceDate = todayDateStr(); migrated = true;
    }
    if(item.status!=='pending' && item.pendingSinceDate){
      item.pendingSinceDate = null; migrated = true;
    }
    if(item.pendingEpisodes === undefined){
      item.pendingEpisodes = (CODE_PENDING_MAP[item.code] && codeUnique(item.code)) ? [...CODE_PENDING_MAP[item.code]] : [];
      migrated = true;
    }
  });

  // รีเซ็ตอัตโนมัติเมื่อขึ้นสัปดาห์ใหม่ (แตะเฉพาะเรื่องที่ทำแล้ว/งด/เลื่อน ไม่แตะเรื่องค้าง)
  let lastResetWeek = null;
  try{
    const w = await window.storage.get('last_reset_week', true);
    lastResetWeek = w ? w.value : null;
  }catch(e){ lastResetWeek = null; }
  const thisWeekMonday = currentWeekMondayStr();
  weekCheckedFor = thisWeekMonday;
  let weekReset = false;
  if(lastResetWeek !== thisWeekMonday){
    if(resetNonPendingToPending(recurring)) weekReset = true;
    try{ await window.storage.set('last_reset_week', thisWeekMonday, true); }catch(e){}
    if(lastResetWeek !== null){
      showToast('ขึ้นสัปดาห์ใหม่ — รีเซ็ตสถานะที่ทำ/งด/เลื่อนแล้วให้อัตโนมัติ');
    }
  }

  try{
    const me = await window.storage.get('me', false);
    myPerson = me && me.value ? me.value : '';
  }catch(e){ myPerson = ''; }
  if(!myPerson){
    const u = (window.storage && window.storage.currentUser) ? window.storage.currentUser() : null;
    if(u && u.name && allMembers().includes(u.name)){
      myPerson = u.name;
      try{ await window.storage.set('me', myPerson, false); }catch(e){}
    }
  }
  try{
    const atf = await window.storage.get('auto_today', false);
    autoTodayFilter = atf ? (atf.value === '1') : true; // ค่าเริ่มต้น: เปิด
  }catch(e){ autoTodayFilter = true; }
  await loadViewTeam();
  applyTodayFilter();

  // บันทึกครั้งเดียวถ้ามีการ seed/migrate/reset (เขียน appdata ก้อนเดียว)
  if(needSave || migrated || weekReset) await persistData(false);
  render();
  refreshBackupStatus();
  startRealtimeSync();
}

// รวมข้อมูล 2 ฝั่งแบบรายรายการ (ใช้ id เป็นตัวจับคู่) โดยเทียบกับฐาน (สถานะที่รู้ล่าสุด)
// - รายการที่เราแก้ → ใช้ของเรา
// - รายการที่คนอื่นแก้ (เราไม่ได้แตะ) → ใช้ของเขา
// - รายการที่เพิ่มใหม่ทั้งสองฝั่ง → เก็บไว้ทั้งคู่
// - รายการที่ถูกลบ → ลบก็ต่อเมื่ออีกฝั่งไม่ได้แก้ (ถ้าอีกฝั่งแก้ ให้คงไว้ กันงานหาย)
