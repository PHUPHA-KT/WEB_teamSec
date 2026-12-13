// ===== ระบบเก็บข้อมูลรวมก้อนเดียว (ลดจำนวนคำสั่ง storage เพื่อกัน rate limit) =====
// เก็บทุก collection ไว้ใน key เดียว 'appdata' — ทุกการเซฟ = อ่าน 1 + เขียน 1
const DATA_KEYS = ['recurring_stories','new_stories','expenses','schedule_entries','trash','day_links','day_links_archive','activity','new_story_history','team2_members','teams','coin_usage','income','ledger'];
function getColl(k){
  switch(k){
    case 'recurring_stories': return recurring;
    case 'new_stories': return newStories;
    case 'expenses': return expenses;
    case 'schedule_entries': return scheduleEntries;
    case 'trash': return trash;
    case 'day_links': return dayLinks;
    case 'day_links_archive': return dayLinksArchive;
    case 'activity': return activity;
    case 'new_story_history': return newStoryHistory;
    case 'team2_members': return team2Members;
    case 'teams': return teams;
    case 'coin_usage': return coinUsage;
    case 'income': return income;
    case 'ledger': return ledger;
  }
}
// แทนรายการด้วยค่าใหม่ แต่รายการที่มีอยู่แล้ว (id/trashId เดียวกัน) ใช้ object เดิมแล้วอัปเดตค่าในตัว
// โค้ดที่ถือ item ไว้ระหว่างรอกล่อง (uiPrompt/uiConfirm/uiPick) จะยังแก้ตัวที่อยู่ในรายการจริง
function applyCollKeepRefs(k, next){
  const cur = getColl(k) || [];
  const key = x => (x && x.id !== undefined) ? x.id : (x && x.trashId);
  const byKey = new Map();
  cur.forEach(x=>{ const kk = key(x); if(kk !== undefined && !byKey.has(kk)) byKey.set(kk, x); });
  const out = next.map(n=>{
    const o = n && byKey.get(key(n));
    if(!o || o === n || typeof o !== 'object' || typeof n !== 'object') return n;
    Object.keys(o).forEach(p=>{ if(!(p in n)) delete o[p]; });
    Object.assign(o, n);
    return o;
  });
  setColl(k, out);
}
function setColl(k, v){
  switch(k){
    case 'recurring_stories': recurring = v; break;
    case 'new_stories': newStories = v; break;
    case 'expenses': expenses = v; break;
    case 'schedule_entries': scheduleEntries = v; break;
    case 'trash': trash = v; break;
    case 'day_links': dayLinks = v; break;
    case 'day_links_archive': dayLinksArchive = v; break;
    case 'activity': activity = v; break;
    case 'new_story_history': newStoryHistory = v; break;
    case 'team2_members': team2Members = v; break;
    case 'teams': teams = v; break;
    case 'coin_usage': coinUsage = v; break;
    case 'income': income = v; break;
    case 'ledger': ledger = v; break;
  }
}
// อ่านข้อมูลรวมทั้งก้อน (1 คำสั่ง) — ถ้ายังไม่มี 'appdata' ให้ย้ายจาก key เก่า (migration)
// โยน READ_FAILED เมื่ออ่านไม่สำเร็จ — ห้ามให้ผู้เรียกเข้าใจผิดว่า "ยังไม่มีข้อมูล"
// แล้วไป seed ค่าว่างทับข้อมูลจริงของทีม
async function getAppData(){
  let obj = null;
  let readFailed = false;
  try{
    const res = await window.storage.get('appdata', true);
    if(res && res.value) obj = JSON.parse(res.value);
  }catch(e){ readFailed = true; }
  if(obj && typeof obj==='object') return obj;
  if(readFailed) throw new Error('READ_FAILED');
  // ย้ายข้อมูลจากระบบเก่า (key แยก) มารวม
  const legacy = {};
  let found = false;
  for(const k of DATA_KEYS){
    try{
      const r = await window.storage.get(k, true);
      if(r && r.value){ legacy[k] = JSON.parse(r.value); found = true; }
    }catch(e){}
  }
  if(found) return legacy;
  if(readFailed) throw new Error('READ_FAILED');
  return null;   // อ่านได้จริง แต่ยังไม่มีข้อมูล = เปิดใช้ครั้งแรก
}
// เซฟ: อ่านก้อนล่าสุด → merge ทุก collection เทียบฐาน (กันงานคนอื่นหาย) → เขียนกลับ 1 ครั้ง
// คิวเซฟ: ให้การเซฟทำทีละครั้ง ไม่ให้ซ้อนกันจนค่าเพี้ยน (เช่นกดเปลี่ยนสถานะรัวๆ)
let saveChain = Promise.resolve();
let saveInFlight = 0; // >0 = กำลังเซฟ (poll ต้องไม่เอา remote มาทับข้อมูลในเครื่องช่วงนี้)

// รวบการแก้ที่ติดๆ กันเป็นการเขียนครั้งเดียว (ติ๊ก 4 ช่องรวด = เขียน 1 ครั้ง ไม่ใช่ 4)
const SAVE_DEBOUNCE_MS = 700;
let saveTimer = null;
let saveWaiter = null;   // {promise, resolve} ของรอบที่กำลังรออยู่
let saveToastWanted = false;

function persistData(toast){
  if(toast) saveToastWanted = true;
  if(!saveWaiter){
    let resolve;
    const promise = new Promise(r=>{ resolve = r; });
    saveWaiter = { promise, resolve };
  }
  const waiter = saveWaiter;
  if(saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(runQueuedSave, SAVE_DEBOUNCE_MS);
  return waiter.promise;
}

function runQueuedSave(){
  if(saveTimer){ clearTimeout(saveTimer); saveTimer = null; }
  const waiter = saveWaiter;
  if(!waiter) return saveChain;
  saveWaiter = null;
  const toast = saveToastWanted;
  saveToastWanted = false;
  saveInFlight++;
  saveChain = saveChain.then(()=>persistDataNow(toast)).catch(()=>{}).finally(()=>{ saveInFlight--; });
  saveChain.then(()=>waiter.resolve(), ()=>waiter.resolve());
  return saveChain;
}

// เขียนทันทีไม่ต้องรอ debounce — ใช้ตอนปิดหน้า/สลับแท็บ/ก่อนกู้คืนข้อมูล
function flushSaveNow(){
  return saveWaiter ? runQueuedSave() : saveChain;
}

// ลองเขียนใหม่เองเมื่อเน็ตกลับมา (ไม่ซ้อนกัน — มีตัวจับเวลาเดียว)
let saveRetryTimer = null;
function scheduleSaveRetry(){
  if(saveRetryTimer) return;
  saveRetryTimer = setTimeout(()=>{ saveRetryTimer = null; persistData(false); }, 5000);
}
function renderTab(){
  if(activeTab==='recurring') renderRecurring();
  else if(activeTab==='calendar') renderCalendar();
  else if(activeTab==='newstories') renderNewStories();
  else if(activeTab==='expenses') renderExpenses();
  else if(activeTab==='all') renderAllStories();
  else if(activeTab==='income') renderIncome();
  else if(activeTab==='ledger') renderLedger();
  else renderSchedule();
}
async function persistDataNow(toast){
  try{
    syncNewStoryHistory();
    let pulledExternal = false;
    let full = null;
    // ฐานของ merge: รอบแรก = ที่เห็นล่าสุด / ถ้าเขียนชน = remote ที่เพิ่ง merge ไปแล้ว (ของเราเทียบกับมัน = งานเราล้วนๆ)
    const bases = {};
    for(const k of DATA_KEYS) bases[k] = lastSeen[k] || null;
    for(let attempt = 0; ; attempt++){
      let remote = null;
      let readFailed = false;
      try{
        const res = await window.storage.get('appdata', true);
        if(res && res.value) remote = JSON.parse(res.value);
      }catch(e){ readFailed = true; }
      // อ่านของปัจจุบันไม่ได้ = ไม่รู้ว่ากำลังจะทับอะไร -> ไม่เขียน เก็บงานไว้ในเครื่องแล้วลองใหม่
      if(readFailed){
        showToast('เชื่อมต่อไม่ได้ ยังไม่ได้บันทึก — จะลองใหม่ให้เอง');
        scheduleSaveRetry();
        return;
      }
      // key ที่เว็บรุ่นนี้ไม่รู้จัก (เว็บรุ่นใหม่กว่าเพิ่มมา) เก็บไว้ตามเดิม ไม่ทิ้ง
      full = (remote && typeof remote === 'object') ? Object.assign({}, remote) : {};
      for(const k of DATA_KEYS){
        const ours = getColl(k) || [];
        const theirs = remote && Array.isArray(remote[k]) ? remote[k] : null;
        let merged = ours;
        if(theirs){
          const base = bases[k] ? JSON.parse(bases[k]) : theirs;
          merged = mergeById(base, ours, theirs);
          if(JSON.stringify(merged) !== JSON.stringify(ours)) pulledExternal = true;
          bases[k] = JSON.stringify(theirs);
        }
        applyCollKeepRefs(k, merged);
        full[k] = merged;
      }
      const s = JSON.stringify(full);
      // A3: เขียนเฉพาะเมื่อไม่มีใครเขียนแทรกตั้งแต่อ่าน — ชน = วนอ่านใหม่ merge ใหม่
      // ชนเกิน 3 รอบ (หรือไม่มี setIfUnchanged) = เขียนแบบเดิม ไม่ปล่อยงานค้างไม่ได้เซฟ
      const careful = attempt < 3 && typeof window.storage.setIfUnchanged === 'function';
      const write = () => careful ? window.storage.setIfUnchanged('appdata', s, true) : window.storage.set('appdata', s, true).then(()=>true);
      let wrote;
      try{ wrote = await write(); }
      catch(e1){ await new Promise(r=>setTimeout(r, 900)); wrote = await write(); }   // ล้มเหลวลองซ้ำ 1 ที (rate limit ชั่วคราว)
      if(wrote) break;
      if(attempt === 2){
        console.warn('save: เขียนชนติดกัน 3 รอบ — เขียนแบบไม่เช็คเวอร์ชัน');
        showToast('⚠ บันทึกแบบเช็คเวอร์ชันไม่สำเร็จ 3 รอบ — บันทึกแบบเดิมแล้ว (ถ้าขึ้นบ่อย แจ้งผู้ดูแล)');
      }
    }
    // อัปเดตฐานหลังเขียนสำเร็จเท่านั้น — ถ้าเขียนล้มเหลว ฐานยังเป็นค่าเก่า poll รอบหน้าจะ merge ใหม่ไม่ทับงานเรา
    for(const k of DATA_KEYS) lastSeen[k] = JSON.stringify(full[k]);
    if(toast) showToast('บันทึกแล้ว');
    if(pulledExternal && !isBusyEditing()){
      renderStats(); renderTab();
    }
  }catch(e){
    showToast('บันทึกไม่สำเร็จ — จะลองใหม่ให้เอง');
    scheduleSaveRetry();
  }
}

async function persistRecurring(toast=true){ await persistData(toast); }
async function persistNew(toast=true){ await persistData(toast); }
async function persistExpenses(toast=true){ await persistData(toast); }
async function persistSchedule(toast=true){ await persistData(toast); }
async function persistTrash(toast=false){ await persistData(toast); }

