// ===== ทีม2 =====
// เรื่องที่ติด tag ทีม2 (item.team === 2) แยกจากทีมหลัก 4 คน: ไม่นับในการ์ดคน/สถิติ/งานค้าง/งานของฉัน
// สมาชิกทีม2 เก็บใน team2_members [{id, name}] (ก้อน appdata) — แก้ได้จากปุ่ม ⚙️ ในหน้าปฏิทิน
function isTeam2(item){ return !!item && item.team === 2; }
function team2Names(){ return (team2Members || []).map(m=>m && m.name).filter(Boolean); }

// ช่อง "คนทำ" ในหน้าแก้ไขเรื่อง: ติ๊ก ทีม2 = รายชื่อทีม2 / ไม่ติ๊ก = 4 คนทีมหลัก
function setPersonField(team2, value){
  const cb = document.getElementById('rTeam2');
  const sel = document.getElementById('rPerson');
  if(!cb || !sel) return;
  cb.checked = !!team2;
  const names = team2 ? team2Names() : PEOPLE.slice();
  if(value && !names.includes(value)) names.push(value);   // ชื่อเดิมที่ไม่อยู่ในรายชื่อแล้ว ยังเลือกค้างไว้ได้
  sel.innerHTML = `<option value="">— ยังไม่ระบุ —</option>` + names.map(n=>`<option value="${esc(n)}">${esc(n)}</option>`).join('');
  sel.value = value || '';
}

async function editTeam2Members(){
  const cur = team2Names();
  const txt = await uiPrompt('ชื่อสมาชิกทีม2 คั่นด้วย , (เช่น เอ, บี, ซี) · ลบชื่อออก = เรื่องของคนนั้นไปอยู่ "ยังไม่ระบุคน" ของทีม2', { value: cur.join(', '), placeholder: 'เอ, บี, ซี' });
  if(txt === null) return;
  const names = [];
  String(txt).split(/[,\n]/).map(s=>s.trim()).filter(Boolean).forEach(n=>{ if(!names.includes(n)) names.push(n); });
  const clash = names.filter(n=>PEOPLE.includes(n));
  if(clash.length){ showToast('ชื่อซ้ำกับทีมหลัก: ' + clash.join(', ')); return; }
  const byName = new Map((team2Members || []).map(m=>[m.name, m]));
  team2Members = names.map(n=>byName.get(n) || { id: uid('t2'), name: n });
  const added = names.filter(n=>!cur.includes(n)), removed = cur.filter(n=>!names.includes(n));
  if(added.length || removed.length){
    logActivity('สมาชิกทีม2' + (added.length ? ' +' + added.join(', +') : '') + (removed.length ? ' −' + removed.join(', −') : ''));
  }
  renderTab();
  await persistData(false);
}

// การ์ดชิปของปฏิทิน (แบบเดียวกับทีมหลัก)
function team2ChipHtml(r, d){
  const eps = pendingEpCount(r);
  const tags = (isMultiDay(r) ? `<span class="cal-chip-tag">×${itemDays(r).length}/สัปดาห์</span>` : '')
    + (isDateType(r) ? `<span class="cal-chip-tag">📅 ${esc(monthDates(r).join('·'))}</span>` : '');
  return `<span class="cal-chip${isMultiDay(r) ? ' cal-multi' : ''}${isDateType(r) ? ' cal-monthly' : ''}" data-id="${r.id}" data-from="${esc(d)}" title="ลากหรือคลิกเพื่อย้ายวัน/ย้ายคน · ดับเบิลคลิกเพื่อแก้ไข">${isPaused(r) ? '⏸ ' : ''}${esc((r.code ? r.code + '-' : '') + displayName(r))}${tags}${eps ? ` <span class="cal-chip-eps">(ค้าง ${eps})</span>` : ''}</span>`;
}
// ตารางทีม2 ใต้ตารางทีมหลัก (อยู่นอก #calCapture -> ไม่ติดในรูปที่บันทึก)
function team2CalendarHtml(active){
  const names = team2Names();
  const list = active.filter(isTeam2);
  const noOwner = list.filter(r=>!names.includes(r.person));
  const cols = [...names, ...(noOwner.length ? [''] : [])];
  const cards = cols.map(person=>{
    const mine = person ? list.filter(r=>r.person === person) : noOwner;
    return `<div class="cal-card cal-team2${person ? '' : ' cal-unassigned'}">
      <div class="cal-head cal-head-team2">${person ? esc(person) : '❔ ยังไม่ระบุคนทำ'} <span style="opacity:.85;font-weight:700;">(${mine.length} เรื่อง · ${weekEpTotal(mine)} ตอน/สัปดาห์)</span></div>
      <table class="cal-table"><tbody>
        ${CAL_DAYS.map(d=>{
          const items = mine.filter(r=>itemDays(r).includes(d));
          return `<tr>
            <td class="cal-day">${CAL_DAY_LABEL[d]}</td>
            <td class="cal-items ${items.length ? '' : 'cal-empty'}" ${person ? `data-person="${esc(person)}"` : ''} data-day="${esc(d)}">${items.map(r=>team2ChipHtml(r, d)).join('') || '-'}</td>
          </tr>`;
        }).join('')}
      </tbody></table>
    </div>`;
  }).join('');
  return `<div class="cal-team2-wrap">
    <div class="cal-team2-bar"><span>🏷 ทีม2 <small>${list.length} เรื่อง · ไม่นับรวมกับทีมหลัก</small></span>
      <button type="button" class="btn btn-ghost" onclick="editTeam2Members()">⚙️ สมาชิกทีม2</button></div>
    ${cols.length ? `<div class="cal-grid">${cards}</div>` : `<div class="empty-state">ยังไม่มีสมาชิกทีม2 — กด ⚙️ สมาชิกทีม2 เพื่อเพิ่มชื่อ</div>`}
  </div>`;
}
