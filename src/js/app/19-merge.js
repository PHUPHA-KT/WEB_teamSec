// ===== รวมการแก้ของ 2 เครื่องทีละช่อง (ไม่ใช่ทั้งเรื่อง) =====
// A เปลี่ยนสถานะ + B เพิ่มตอนค้าง เรื่องเดียวกันพร้อมกัน -> ได้ทั้งคู่
// - ช่องที่มีคนเดียวแก้ -> เอาของคนนั้น
// - object (statusByDay, pendingOwners, contrib) -> รวมทีละ key
// - array ค่าธรรมดา (pendingEpisodes, days) -> ใครเพิ่มก็เก็บ ใครลบก็ลบ
// - ชนกันจริง (แก้ช่องเดียวกันเป็นคนละค่า) -> ของเครื่องนี้ชนะ
function isPlainObj(x){ return x !== null && typeof x === 'object' && !Array.isArray(x); }
function mergeField(b, o, t){
  const S = x => x === undefined ? null : JSON.stringify(x);
  if(S(o) === S(b)) return t;
  if(S(t) === S(b) || S(o) === S(t)) return o;
  if(isPlainObj(o) && isPlainObj(t)){
    const base = isPlainObj(b) ? b : {};
    const out = {};
    new Set([...Object.keys(o), ...Object.keys(t)]).forEach(k=>{
      const v = mergeField(base[k], o[k], t[k]);
      if(v !== undefined) out[k] = v;
    });
    return out;
  }
  if(Array.isArray(o) && Array.isArray(t) && [...o, ...t].every(x=>x === null || typeof x !== 'object')){
    const base = new Set((Array.isArray(b) ? b : []).map(S));
    const inT = new Set(t.map(S)), inO = new Set(o.map(S));
    const out = o.filter(x=>!(base.has(S(x)) && !inT.has(S(x))));      // เขาลบ -> ลบ
    t.forEach(x=>{ if(!base.has(S(x)) && !inO.has(S(x))) out.push(x); }); // เขาเพิ่ม -> เพิ่ม
    return out;
  }
  return o;
}
function mergeItemFields(b, o, t){
  const m = mergeField(b, o, t);
  // สถานะสรุปของเรื่องหลายวันต้องตรงกับ statusByDay ที่รวมแล้ว
  if(isPlainObj(m) && Array.isArray(m.days) && typeof normalizeDays === 'function') normalizeDays(m);
  return m;
}

function mergeById(baseArr, oursArr, theirsArr){
  const bm = {}, om = {}, tm = {};
  // ถังขยะเก็บเป็น trashId ไม่มี id — ไม่งั้นทุกชิ้นได้ key เดียวกันแล้วเหลือชิ้นเดียว
  const mergeKey = x => (x && x.id !== undefined) ? x.id : (x && x.trashId);
  (baseArr||[]).forEach(x=>bm[mergeKey(x)]=x);
  (oursArr||[]).forEach(x=>om[mergeKey(x)]=x);
  (theirsArr||[]).forEach(x=>tm[mergeKey(x)]=x);
  const S = x => x===undefined ? null : JSON.stringify(x);
  // ลำดับ: ยึดของเราก่อน แล้วต่อท้ายด้วยรายการที่มีเฉพาะฝั่งเขา (เพื่อความเสถียร)
  const orderIds = [];
  const seen = new Set();
  (oursArr||[]).forEach(x=>{ const k = mergeKey(x); if(!seen.has(k)){orderIds.push(k);seen.add(k);} });
  (theirsArr||[]).forEach(x=>{ const k = mergeKey(x); if(!seen.has(k)){orderIds.push(k);seen.add(k);} });
  const result = [];
  for(const id of orderIds){
    const b = bm[id], o = om[id], t = tm[id];
    const weChanged = S(o) !== S(b);     // รวมกรณีเพิ่ม (b ไม่มี) และลบ (o ไม่มี)
    const theyChanged = S(t) !== S(b);
    if(o === undefined){            // เราลบ
      if(theyChanged && t !== undefined) result.push(t); // เขาแก้ทีหลัง → คงของเขาไว้
      continue;                                          // ไม่งั้นลบตามเรา
    }
    if(t === undefined){            // เขาลบ
      if(weChanged) result.push(o); // เราแก้ → คงของเราไว้
      continue;                                          // ไม่งั้นลบตามเขา
    }
    if(weChanged && theyChanged) result.push(b === undefined ? o : mergeItemFields(b, o, t));   // แก้ทั้งคู่ -> รวมทีละช่อง
    else if(weChanged) result.push(o);
    else if(theyChanged) result.push(t);
    else result.push(o);
  }
  return result;
}

// เซฟแบบรวมข้อมูลก่อน กันงานของคนอื่นที่แก้พร้อมกันหาย
