// ===== แบ่งตอนเรื่องเปิดใหม่ (แจกวนทีละคน) =====
// - ลำดับของแต่ละทีม (splitConf): คนท้ายสุดคงที่ (ทีม1 = น๊อต ได้น้อยสุดหรือเท่า) ที่เหลือผลัดกันเป็นคนแรก (ได้เยอะสุด)
// - ผลัดทุกครั้งที่แบ่งเรื่องใหม่ — จำรอบไว้ที่ key split_next (ทีม1) / split_next_<id> (ทีมอื่น) ใช้ร่วมทั้งทีม
// - เก็บผลไว้ที่ item.split = { from, to, order, at, by }  (แบ่งใหม่เรื่องเดิม = ไม่วนรอบเพิ่ม)
let splitNext = 0;          // คนแรกของเรื่องถัดไป = rotate[splitNext] ของทีมเรื่องที่เปิดอยู่
let splitDraft = null;      // { id, from, to, order }

// { rotate, last } ของทีม: ลำดับผลัดที่ตั้งไว้ (เฉพาะคนที่ยังอยู่) + สมาชิกใหม่ต่อท้าย
function splitConf(teamId){
  const t = teamById(teamId), members = t ? t.members : [];
  const last = t && t.splitLast && members.includes(t.splitLast) ? t.splitLast : '';
  const base = ((t && t.splitRotate) || []).filter(p=>members.includes(p) && p !== last);
  return { rotate: base.concat(members.filter(p=>p !== last && !base.includes(p))), last };
}
function splitNextKey(teamId){ return teamId === 1 ? 'split_next' : 'split_next_' + teamId; }
async function loadSplitNext(teamId){
  const n0 = splitConf(teamId).rotate.length || 1;
  splitNext = 0;
  try{
    const r = await window.storage.get(splitNextKey(teamId), true);
    const n = parseInt(r && r.value, 10);
    splitNext = isNaN(n) ? 0 : ((n % n0) + n0) % n0;
  }catch(e){}
}
// ลำดับแบ่งตอน: เริ่มที่ rotate[first] วนครบ แล้วต่อด้วยคนท้ายสุด
function splitOrderFrom(first, rotate, last){
  const n = rotate.length || 1;
  const i = ((first % n) + n) % n;
  return [...rotate.slice(i), ...rotate.slice(0, i), ...(last ? [last] : [])];
}
function computeSplit(from, to, order){
  const out = {};
  order.forEach(p=>{ out[p] = []; });
  if(!(to >= from)) return out;
  for(let ep = from, i = 0; ep <= to; ep++, i++) out[order[i % order.length]].push(ep);
  return out;
}
// ป้ายเล็กในช่องติ๊กของแต่ละคน: " · 0, 4, 8"
function splitEpsLabel(item, person){
  if(!item.split) return '';
  const eps = computeSplit(item.split.from, item.split.to, item.split.order)[person] || [];
  return eps.length ? `<span class="split-eps">${eps.join(', ')}</span>` : '';
}
function splitText(item, from, to, order){
  const m = computeSplit(from, to, order);
  return [item.code + (displayName(item) ? ' ' + displayName(item) : '') + ` (ตอน ${from}–${to})`]
    .concat(order.map(p=>`${p}: ตอนที่ ${m[p].join(', ') || '—'} (${m[p].length} ตอน)`)).join('\n');
}

async function openSplitModal(id){
  const item = newStories.find(n=>n.id===id);
  if(!item) return;
  const s = item.split;
  const conf = splitConf(teamOf(item));
  if(!s){
    if(!conf.rotate.length && !conf.last){ showToast(teamName(teamOf(item)) + ' ยังไม่มีสมาชิก — เพิ่มที่ ⚙️ จัดการทีม'); return; }
    await loadSplitNext(teamOf(item));   // เอารอบล่าสุดของทีม (เพื่อนอาจเพิ่งแบ่งเรื่องอื่นไป)
  }
  splitDraft = { id, team: teamOf(item), from: s ? s.from : 1, to: s ? s.to : '', order: s ? s.order.slice() : splitOrderFrom(splitNext, conf.rotate, conf.last) };
  const old = document.getElementById('modalSplit'); if(old) old.remove();
  const back = document.createElement('div');
  back.className = 'modal-backdrop show';
  back.id = 'modalSplit';
  back.innerHTML = `<div class="modal" style="max-width:480px;">
    <h3>✂ แบ่งตอน — ${esc(item.code)}</h3>
    <div class="split-range">
      <div class="field"><label>ตอนแรก</label><input id="splitFrom" type="number" min="0" value="${splitDraft.from}"></div>
      <div class="field"><label>ถึงตอน</label><input id="splitTo" type="number" min="0" value="${splitDraft.to}" placeholder="เช่น 21"></div>
    </div>
    <div class="split-order-row"><span>คนแรกได้เยอะสุด · ลาก ⠿ หรือกด ▲▼ เพื่อสลับ</span>
      <button type="button" class="btn btn-ghost" onclick="rotateSplitOrder()" title="ให้คนถัดไปเป็นคนได้เยอะ">↻ สลับ</button></div>
    <div id="splitPreview"></div>
    <div class="modal-actions">
      <button type="button" class="btn btn-ghost" onclick="closeModal('modalSplit')">ยกเลิก</button>
      <button type="button" class="btn btn-ghost" onclick="copySplit()">📋 คัดลอก</button>
      <button type="button" class="btn btn-primary" onclick="saveSplit()">บันทึก</button>
    </div>
  </div>`;
  back.addEventListener('click', e=>{ if(e.target === back) closeModal('modalSplit'); });
  document.body.appendChild(back);
  ['splitFrom', 'splitTo'].forEach(i=>document.getElementById(i).addEventListener('input', renderSplitPreview));
  renderSplitPreview();
  setTimeout(()=>{ const t = document.getElementById(s ? 'splitFrom' : 'splitTo'); if(t) t.focus(); }, 50);
}
function readSplitRange(){
  const from = parseInt(document.getElementById('splitFrom').value, 10);
  const to = parseInt(document.getElementById('splitTo').value, 10);
  return { from, to, ok: !isNaN(from) && !isNaN(to) && to >= from && from >= 0 && to - from < 2000 };
}
function renderSplitPreview(){
  const el = document.getElementById('splitPreview');
  if(!el || !splitDraft) return;
  const { from, to, ok } = readSplitRange();
  const m = ok ? computeSplit(from, to, splitDraft.order) : null;
  const n = splitDraft.order.length;
  el.innerHTML = `<table class="data-table split-table"><thead><tr><th></th><th>#</th><th>รายชื่อ</th><th>เลขตอนที่ได้</th><th>จำนวน</th><th></th></tr></thead><tbody>
    ${splitDraft.order.map((p, i)=>`<tr class="split-row" draggable="true" data-i="${i}">
      <td class="split-grip" title="ลากเพื่อสลับลำดับ">⠿</td><td>${i + 1}</td><td><b>${esc(p)}</b></td>
      <td>${m ? (m[p].length ? 'ตอนที่ ' + m[p].join(', ') : '—') : '<span style="color:var(--ink-soft)">ใส่ช่วงตอน</span>'}</td><td>${m ? m[p].length + ' ตอน' : ''}</td>
      <td class="split-move"><button type="button" ${i ? '' : 'disabled'} onclick="moveSplit(${i},-1)" aria-label="ขึ้น">▲</button><button type="button" ${i < n - 1 ? '' : 'disabled'} onclick="moveSplit(${i},1)" aria-label="ลง">▼</button></td>
    </tr>`).join('')}
  </tbody></table>`;
  // ลากแถวสลับลำดับ (คนแรก = ได้เยอะสุด)
  let dragFrom = null;
  el.querySelectorAll('.split-row').forEach(tr=>{
    tr.addEventListener('dragstart', e=>{ dragFrom = +tr.dataset.i; tr.classList.add('split-dragging'); e.dataTransfer.effectAllowed = 'move'; try{ e.dataTransfer.setData('text/plain', String(dragFrom)); }catch(_){} });
    tr.addEventListener('dragend', ()=>{ tr.classList.remove('split-dragging'); el.querySelectorAll('.split-over').forEach(x=>x.classList.remove('split-over')); });
    tr.addEventListener('dragover', e=>{ e.preventDefault(); el.querySelectorAll('.split-over').forEach(x=>x.classList.remove('split-over')); tr.classList.add('split-over'); });
    tr.addEventListener('drop', e=>{ e.preventDefault(); const target = +tr.dataset.i; if(dragFrom !== null && dragFrom !== target) reorderSplit(dragFrom, target); dragFrom = null; });
  });
}
function reorderSplit(from, to){
  const o = splitDraft.order.slice();
  const [p] = o.splice(from, 1);
  o.splice(to, 0, p);
  splitDraft.order = o;
  renderSplitPreview();
}
function moveSplit(i, dir){ const j = i + dir; if(j >= 0 && j < splitDraft.order.length) reorderSplit(i, j); }
function rotateSplitOrder(){
  if(!splitDraft) return;
  const last = splitConf(splitDraft.team).last;
  const r = splitDraft.order.filter(p=>p !== last);
  if(!r.length) return;
  splitDraft.order = [...r.slice(1), r[0], ...(splitDraft.order.includes(last) ? [last] : [])];
  renderSplitPreview();
}
async function copySplit(){
  const item = newStories.find(n=>n.id===(splitDraft && splitDraft.id));
  const { from, to, ok } = readSplitRange();
  if(!item || !ok){ showToast('ใส่ช่วงตอนให้ครบก่อน'); return; }
  try{ await navigator.clipboard.writeText(splitText(item, from, to, splitDraft.order)); showToast('คัดลอกแล้ว — วางในแชทได้เลย'); }
  catch(e){ showToast('คัดลอกไม่ได้ (เบราว์เซอร์ไม่อนุญาต)'); }
}
async function saveSplit(){
  const item = newStories.find(n=>n.id===(splitDraft && splitDraft.id));
  if(!item) return;
  const { from, to, ok } = readSplitRange();
  if(!ok){ showToast('ใส่ตอนแรกและถึงตอนให้ถูก (ถึงตอน ≥ ตอนแรก)'); return; }
  const firstTime = !item.split;
  item.split = { from, to, order: splitDraft.order.slice(), at: new Date().toISOString(), by: currentUserName() };
  logActivity(`แบ่งตอน "${item.code}" ตอน ${from}–${to} (${splitDraft.order[0]} ได้เยอะสุด)`);
  closeModal('modalSplit');
  renderNewStories();
  await persistNew(false);
  // เรื่องใหม่ = วนรอบให้คนถัดไปได้เยอะ (ต่อจากคนแรกที่ใช้จริง เผื่อกด ↻ เอง)
  if(firstTime){
    const rot = splitConf(teamOf(item)).rotate, n = rot.length || 1;
    const used = rot.indexOf(item.split.order[0]);
    splitNext = ((used < 0 ? splitNext : used) + 1) % n;
    try{ await window.storage.set(splitNextKey(teamOf(item)), String(splitNext), true); }catch(e){}
  }
  showToast('บันทึกการแบ่งตอนแล้ว');
}

