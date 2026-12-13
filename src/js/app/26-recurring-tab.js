function renderRecurring(){
  const container = document.getElementById('mainContent');
  const activeEl = document.activeElement;
  const searchWasFocused = activeEl && activeEl.id === 'searchBox';
  const dayChips = ['ทั้งหมด', ...DAY_ORDER];
  const personChips = ['ทั้งหมด', ...PEOPLE];

  let html = `
    <div class="toolbar">
      ${searchBoxHtml('searchBox', 'ค้นหารหัสหรือชื่อเรื่อง...')}
      <button class="btn btn-primary" onclick="openRecurringModal()">+ เพิ่มเรื่อง</button>
      <button class="btn btn-ghost" onclick="resetDailyDone()">รีเซ็ตสถานะที่ทำ/งด/เลื่อนแล้ว</button>
    </div>
    ${dayLinksBarHtml()}
    ${missedStripHtml()}
    ${endCheckStripHtml()}
    ${filterToggleHtml()}
    <div class="filter-panel${filtersOpen?' open':''}">
    ${workloadPanelHtml()}
    <div class="chip-scroll" style="margin-bottom:6px;">
      <div class="filter-chip ${personFilter===myPerson && myPerson?'active':''}" style="${myPerson?'':'opacity:.5'}"
           onclick="${myPerson?`setPersonFilter('${esc(myPerson)}')`:'promptSetMe()'}">⭐ งานของฉัน${myPerson?' ('+esc(myPerson)+')':''}</div>
      <div class="filter-chip" onclick="promptSetMe()" title="ตั้งว่าฉันคือใคร">⚙️</div>
      <div class="filter-chip ${showOnlyPending && myPerson && personFilter===myPerson?'active':''}" onclick="showMyPending()" title="เฉพาะเรื่องที่ฉันมีตอนค้างต้องเคลียร์">⚠️ งานค้างของฉัน${myPerson ? ' (' + myPendingEpTotal() + ')' : ''}</div>
      <div class="filter-chip ${showDropped?'active':''}" onclick="toggleShowDropped()">${showDropped?'⬅ กลับงานปกติ':'📥 ดูเรื่องดรอป/จบ'}</div>
      ${showOnlyPending?`<div class="filter-chip active" style="background:#c0392b;color:#fff;border-color:#c0392b;" onclick="setDayFilter('ทั้งหมด')">⚠️ เฉพาะงานค้าง${personFilter!=='ทั้งหมด' ? 'ของ' + esc(personFilter) : ''} (กดเพื่อออก)</div>`:''}
    </div>
    <div class="chip-scroll" style="margin-bottom:6px;">
      <div class="filter-chip" style="background:${autoTodayFilter?'var(--green-bg)':'transparent'};color:${autoTodayFilter?'var(--green)':'var(--ink-soft)'};border-color:${autoTodayFilter?'var(--green)':'var(--line)'};" onclick="toggleAutoToday()" title="เปิดเว็บแล้วกรองมาที่วันนี้อัตโนมัติ">${autoTodayFilter?'📍 วันนี้อัตโนมัติ: เปิด':'📍 วันนี้อัตโนมัติ: ปิด'}</div>
      ${dayChips.map(d=>`<div class="filter-chip ${dayFilter===d?'active':''}" onclick="setDayFilter('${d}')">${d===todayThaiDay()?'📍 ':''}${d}</div>`).join('')}
    </div>
    <div class="chip-scroll" style="margin-bottom:14px;">
      ${personChips.map(p=>`<div class="filter-chip ${personFilter===p?'active':''}" onclick="setPersonFilter('${p}')">${p}</div>`).join('')}
    </div>
    </div>
  `;

  const groups = {};
  PEOPLE.concat(['']).forEach(p=>groups[p]=[]);
  recurring.forEach(item=>{
    if(!matchesFilters(item)) return;
    const key = isTeam2(item) ? 'T2:' + (team2Names().includes(item.person) ? item.person : '') : (PEOPLE.includes(item.person) ? item.person : '');
    (groups[key] = groups[key] || []).push(item);
  });

  const order = [...PEOPLE, '', ...team2Names().map(n=>'T2:' + n), 'T2:'];
  let any = false;
  order.forEach(person=>{
    const items = groups[person] || [];
    if(!items.length) return;
    any = true;
    // เรื่องหลายวัน = หลายแถว (แถวละวัน สถานะแยกกัน) — ถ้ากรองวันอยู่ โชว์เฉพาะวันนั้น
    const rows = [];
    items.forEach(it=>itemDays(it).filter(d=>dayFilter==='ทั้งหมด' || d===dayFilter || (d===MONTH_DAY && dayFilter===todayThaiDay() && isDateToday(it))).forEach(d=>rows.push({ item: it, rowDay: d })));
    rows.sort((a,b)=> DAY_ORDER.indexOf(a.rowDay) - DAY_ORDER.indexOf(b.rowDay));
    const t2 = person.startsWith('T2:');
    const color = t2 ? 'team2' : (person ? PERSON_COLOR[person] : 'gray');
    const label = t2 ? '🏷 ทีม2 · ' + esc(person.slice(3) || 'ยังไม่ระบุคนทำ') : (person || 'ยังไม่ระบุคนทำ');
    html += `<div class="person-section">
      <div class="person-head" style="background:var(--${color})">
        <span>${label}</span><small>${items.length} เรื่อง · ${weekEpTotal(items)} ตอน/สัปดาห์</small>
      </div>`;
    rows.forEach(({ item, rowDay })=>{
      const effDropped = isEffectivelyDropped(item);
      const dropBadge = item.dropped
        ? (effDropped
            ? ` <span class="drop-badge drop-badge-edit" title="กดเพื่อเปลี่ยนเหตุผล" onclick="changeDropReason('${item.id}')" style="background:${DROP_META[item.dropped].bg};color:${DROP_META[item.dropped].fg};">${DROP_META[item.dropped].label} ▾</span>`
            : ` <span class="drop-badge drop-badge-edit" title="กดเพื่อเปลี่ยนเหตุผล" onclick="changeDropReason('${item.id}')" style="background:#fdf3e3;color:#b9791b;">⏳ รอดรอป (${DROP_META[item.dropped].label}) · เคลียร์ตอนค้างก่อน ▾</span>`)
        : '';
      html += `<div class="item-row${isPaused(item) ? ' item-paused' : ''}">
        <div class="item-main">
          <div class="item-code">${sourceBadgeHtml(item)}${item.code ? esc(item.code)+' · ' : ''}${esc(displayName(item))||'(ไม่มีชื่อ)'}${isMultiDay(item)?` <span class="multi-badge" title="${esc(itemDays(item).join(' · '))}">${itemDays(item).length} วัน/สัปดาห์</span>`:''}${dropBadge}${pauseBadgeHtml(item)}<span class="copy-btns"><button type="button" class="copy-btn${copyBtnCls(item.id,'link:' + rowDay)}" data-copy="${item.id}:link:${rowDay}" ${item.link ? '' : 'disabled'} onclick="copyStoryField('${item.id}','link','${rowDay}')" title="${item.link ? 'คัดลอกลิงก์ต้นทาง' : 'ยังไม่มีลิงก์ต้นทาง'}" aria-label="คัดลอกลิงก์ต้นทาง">🔗</button><button type="button" class="copy-btn${copyBtnCls(item.id,'name:' + rowDay)}" data-copy="${item.id}:name:${rowDay}" onclick="copyStoryField('${item.id}','name','${rowDay}')" title="คัดลอกรหัส · ชื่อเรื่อง" aria-label="คัดลอกรหัสและชื่อเรื่อง">📋</button></span></div>
          ${origNameHtml(item)}
          <div class="ep-line">${lastEpBadgeHtml(item)}</div>
          ${overdueBadgeHtml(item)}
        </div>
        <span class="day-pill" style="${dayPillStyle(rowDay)}"${rowDay===MONTH_DAY ? ` title="รอบนี้ ${esc(occLabel(currentOccurrence(item)))} · รอบถัดไป ${esc(occLabel(nextOccurrence(item)))}"` : ''}>${rowDay===MONTH_DAY ? esc(monthDatesLabel(item)) : rowDay}</span>
        ${effDropped ? `
          <button class="btn btn-ghost" style="padding:6px 12px;font-size:12.5px;" onclick="undropStory('${item.id}')">↩ เอากลับ</button>
          <button class="icon-btn" onclick="openRecurringModal('${item.id}')" title="แก้ไข" style="color:#6b7480;">✎</button>
          <button class="icon-btn" onclick="deleteRecurring('${item.id}')">✕</button>
        ` : `
          <button class="btn-ep" onclick="openEpisodeManager('${item.id}')" title="จัดการตอนที่ค้าง">＋ ตอน</button>
          <a class="link-btn ${item.link?'':'empty'}" href="${safeUrl(item.link)}" target="_blank" title="ลิงก์ต้นทาง"
             onclick="${item.link?'':'event.preventDefault(); promptLink(\''+item.id+'\')'}">🔗</a>
          <a class="link-btn ${item.gdrive?'':'empty'}" href="${safeUrl(item.gdrive)}" target="_blank" title="ลิงก์ Google Drive"
             onclick="${item.gdrive?'':'event.preventDefault(); promptDriveLink(\''+item.id+'\')'}">📁</a>
          ${statusCtlHtml(item, rowDay)}
          <button type="button" class="icon-btn row-more" onclick="openRowMenu(this,'${item.id}')" title="แก้ไข / ดรอป / ลบ" aria-label="เมนูเรื่องนี้">⋯</button>
        `}
      </div>`;
    });
    html += `</div>`;
  });
  if(!any){
    html += `<div class="empty-state">${showDropped ? 'ยังไม่มีเรื่องที่ดรอป/จบซีซั่น' : 'ไม่พบเรื่องที่ตรงกับตัวกรอง'}</div>`;
  }
  container.innerHTML = html;
  const sb = document.getElementById('searchBox');
  sb.addEventListener('input', e=>{
    searchText = e.target.value; debounceSearch(renderRecurring);
  });
  // โฟกัสช่องค้นหาเฉพาะตอนที่กำลังพิมพ์ค้นหาอยู่ ไม่ใช่ทุกครั้งที่วาดใหม่ (กันหน้าเด้งขึ้นบน)
  if(searchWasFocused){
    sb.focus({preventScroll:true});
    sb.selectionStart = sb.selectionEnd = sb.value.length;
  }
}

function setDayFilter(d){ dayFilter=d; showOnlyPending=false; renderRecurring(); }
// วันนี้เป็นภาษาไทย (จันทร์..อาทิตย์)
// เวลาที่ถือว่า "เปลี่ยนวัน" (2 ทุ่ม) — ก่อนเวลานี้ยังแสดงงานของวันก่อนหน้า, ถึง 2 ทุ่มค่อยเปลี่ยนเป็นวันปัจจุบัน
// (คงชื่อไว้ให้โค้ดเดิมเรียกได้ — ตอนนี้ todayWeekdayIndex() คิด 2 ทุ่มให้แล้ว)
function effectiveTodayIndex(){ return todayWeekdayIndex(); }
// วันนี้เป็นภาษาไทย (จันทร์..อาทิตย์) — นับวันเปลี่ยนตอน 2 ทุ่ม
function todayThaiDay(){ return WEEKDAY_ONLY[effectiveTodayIndex()]; }
// ตั้งตัวกรองเป็น "วันนี้" อัตโนมัติตอนเปิดเว็บ (ปิด/เปิดได้ต่อเครื่อง)
function applyTodayFilter(){
  if(autoTodayFilter){ dayFilter = todayThaiDay(); lastAutoDay = dayFilter; }
}
async function toggleAutoToday(){
  autoTodayFilter = !autoTodayFilter;
  try{ await window.storage.set('auto_today', autoTodayFilter?'1':'0', false); }catch(e){}
  if(autoTodayFilter){ dayFilter = todayThaiDay(); lastAutoDay = dayFilter; }  // เปิด = เด้งไปวันนี้เลย
  renderRecurring();
  showToast(autoTodayFilter ? 'เปิดเว็บแล้วจะกรองมาที่วันนี้อัตโนมัติ (เปลี่ยนวันตอน 2 ทุ่ม)' : 'ปิดการกรองวันนี้อัตโนมัติแล้ว');
}
function setPersonFilter(p){ personFilter=p; showOnlyPending=false; renderRecurring(); }
function toggleShowDropped(){ showDropped=!showDropped; showOnlyPending=false; renderRecurring(); }

