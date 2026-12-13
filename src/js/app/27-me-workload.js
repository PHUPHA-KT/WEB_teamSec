// ===== "ฉันคือใคร" + งานของฉัน =====
async function promptSetMe(){
  const opts = PEOPLE.map(p=>({ value: p, label: p + (p === myPerson ? ' ⭐' : ''), bg: 'var(--' + PERSON_COLOR[p] + '-bg)', fg: 'var(--' + PERSON_COLOR[p] + ')' }));
  if(myPerson) opts.push({ value: '', label: 'ล้าง', hint: 'ไม่ระบุว่าเป็นใคร', bg: 'var(--gray-bg)', fg: 'var(--ink-soft)' });
  const choice = await uiPick('ฉันคือใคร', 'เลือกชื่อของคุณ (จำไว้เฉพาะเครื่องนี้)', opts);
  if(choice === null) return;
  myPerson = choice;
  try{ await window.storage.set('me', myPerson, false); }catch(e){}
  if(myPerson) personFilter = myPerson;
  renderRecurring();
}

// ===== ภาระแต่ละคน (นับเฉพาะเรื่องที่ยังไม่ดรอป) =====
function workloadPanelHtml(){
  const stat = {};
  PEOPLE.forEach(p=>stat[p]={stories:0, eps:0, week:0});
  recurring.forEach(r=>{
    if(r.dropped) return;
    if(!PEOPLE.includes(r.person)) return;
    stat[r.person].stories++;
    stat[r.person].week += weekEpCount(r);
    const by = pendingEpsByPerson(r);
    for(const p of Object.keys(by)) if(PEOPLE.includes(p)) stat[p].eps += by[p];
  });
  const cards = PEOPLE.map(p=>{
    const s = stat[p];
    const mine = p===myPerson;
    return `<div class="wl-card ${mine?'wl-mine':''}" style="border-color:var(--${PERSON_COLOR[p]});" onclick="setPersonFilter('${p}')">
      <div class="wl-name" style="color:var(--${PERSON_COLOR[p]})">${p}${mine?' ⭐':''}</div>
      <div class="wl-nums"><b>${s.stories}</b> เรื่อง · <b>${s.week}</b> ตอน/สัปดาห์ · <b style="color:${s.eps?'#c0392b':'inherit'}">${s.eps}</b> ตอนค้าง</div>
    </div>`;
  }).join('');
  return `<div class="wl-wrap">${cards}</div>`;
}

