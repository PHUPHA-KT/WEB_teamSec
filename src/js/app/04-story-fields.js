// ===== ตอนล่าสุดที่ทำแล้ว (item.lastEp) =====
// - เก็บเป็นตัวเลขหรือข้อความ เหมือนตอนค้าง (12, 9.5, พิเศษ)
// - อัปเดตเองเมื่อกด ✕ ตอนค้าง / เคลียร์ทุกตอน (เอาตอนที่สูงกว่าเดิม) — เปลี่ยนสถานะรายสัปดาห์ไม่บวกให้เอง
// - กดป้ายเพื่อแก้เอง
function epRank(ep){ return typeof ep === 'number' ? ep : parseFloat(String(ep)); }
// ep ใหม่ "สูงกว่า" ของเดิมไหม — ข้อความ (พิเศษ) เทียบตัวเลขไม่ได้ ให้ทับได้เฉพาะเมื่อของเดิมว่าง
function isLaterEp(ep, cur){
  if(cur === undefined || cur === null || cur === '') return true;
  const a = epRank(ep), b = epRank(cur);
  if(isNaN(a) || isNaN(b)) return false;
  return a > b;
}
function bumpLastEp(item, eps){
  (Array.isArray(eps) ? eps : [eps]).forEach(ep=>{ if(isLaterEp(ep, item.lastEp)) item.lastEp = ep; });
}
function lastEpBadgeHtml(item){
  const has = item.lastEp !== undefined && item.lastEp !== null && item.lastEp !== '';
  return `<span class="lastep-badge ${has?'':'lastep-empty'}" onclick="editLastEp('${item.id}')" title="กดเพื่อแก้ตอนล่าสุดที่ทำแล้ว">${has ? 'ล่าสุด ' + esc(epLabel(item.lastEp)) : 'ล่าสุด ?'}</span>`;
}
async function editLastEp(id){
  const item = recurring.find(r=>r.id===id);
  if(!item) return;
  const cur = item.lastEp === undefined || item.lastEp === null ? '' : String(item.lastEp);
  const raw = await uiPrompt(`ตอนล่าสุดที่ทำแล้วของ "${item.name||item.code}" (เว้นว่าง = ล้าง)`, { value: cur, placeholder: 'เช่น 24, 9.5, พิเศษ' });
  if(raw === null || raw === undefined) return;
  const eps = parseEpisodeInput(raw);
  if(raw.trim() && !eps.length){ showToast('ใส่เลขตอน หรือชื่อตอน เช่น 24, 9.5, พิเศษ'); return; }
  const val = eps.length ? sortEpisodes(eps)[eps.length-1] : undefined;
  if(epKey(val) === epKey(item.lastEp) && val !== undefined) return;
  if(val === undefined) delete item.lastEp; else item.lastEp = val;
  logActivity(`ตอนล่าสุด "${item.name||item.code}" → ${val === undefined ? 'ล้าง' : epLabel(val)}`);
  renderRecurring();
  await persistRecurring(false);
}

// ===== ป้ายเว็บต้นทาง (ย่อจากโดเมนของ item.link) =====
// เพิ่ม/แก้ตัวย่อที่นี่ที่เดียว — โดเมนที่ไม่อยู่ในตาราง ใช้ชื่อโดเมนส่วนแรก (vortexscans)
const SOURCE_ABBR = {
  'lezhin.com':          { abbr:'LZ',   bg:'#fdecec', fg:'#c0392b' },
  'ridibooks.com':       { abbr:'RIDI', bg:'#e6f0fb', fg:'#1f5fbf' },
  'page.kakao.com':      { abbr:'KKO',  bg:'#fff6d6', fg:'#9a6d00' },
  'toptoon.com':         { abbr:'TT',   bg:'#e8f7f1', fg:'#1a7f57' },
  'mrblue.com':          { abbr:'MRB',  bg:'#eaf2ff', fg:'#2b4c8c' },
  'mangadex.org':        { abbr:'MD',   bg:'#fdeee6', fg:'#b3541e' },
  'en-thunderscans.com': { abbr:'THS',  bg:'#f1ecfa', fg:'#6a3fb3' },
  'vortexscans.org':     { abbr:'VTX',  bg:'#f1ecfa', fg:'#6a3fb3' },
  'asurascans.com':      { abbr:'ASR',  bg:'#e4f5f7', fg:'#0e7c86' },
};
function sourceInfo(url){
  let host;
  try{ host = new URL(String(url)).hostname.replace(/^www\./, '').toLowerCase(); }catch(e){ return null; }
  const known = SOURCE_ABBR[host];
  if(known) return { host, ...known };
  // ไม่รู้จัก: เอาส่วนแรกของโดเมน (ตัด TLD) ยาวสุด 8 ตัว
  const parts = host.split('.');
  parts.pop();                                                        // ตัด TLD (.com .org .kr)
  if(parts.length > 1 && /^(co|com|net|org|ac|go|or|ne)$/.test(parts[parts.length-1])) parts.pop(); // .co.kr .com.tw
  const base = parts[parts.length-1] || host;
  return { host, abbr: base.slice(0, 8), bg:'var(--gray-bg)', fg:'var(--ink-soft)' };
}
function sourceBadgeHtml(item){
  const s = sourceInfo(item.link);
  if(!s) return '';
  return `<span class="src-badge" style="background:${s.bg};color:${s.fg};" title="${esc(s.host)}">${esc(s.abbr)}</span>`;
}

// ===== ชื่อเรื่อง 2 แบบ: ชื่อแปล (item.name) + ชื่อต้นฉบับ (item.origName) =====
// ไม่มีชื่อแปล = ใช้ชื่อต้นฉบับแสดงแทนทุกที่
function displayName(item){ return (item && (item.name || item.origName)) || ''; }
// บรรทัดชื่อต้นฉบับตัวเล็ก (โชว์เฉพาะเมื่อมีทั้ง 2 ชื่อ — ถ้ามีแต่ต้นฉบับ มันขึ้นเป็นชื่อหลักอยู่แล้ว)
function origNameHtml(item){
  return item.name && item.origName ? `<div class="orig-name">${esc(item.origName)}</div>` : '';
}
function nameMatches(item, q){
  return (item.name||'').toLowerCase().includes(q) || (item.origName||'').toLowerCase().includes(q);
}
// ข้อความมีตัวอักษรไทยไหม / เป็นอักษรเกาหลี-ญี่ปุ่น-จีนไหม (ใช้ย้ายชื่อเก่าที่ใส่ต้นฉบับไว้ในช่องชื่อแปล)
function hasThai(s){ return /[฀-๿]/.test(s || ''); }
function hasCJK(s){ return /[가-힯ᄀ-ᇿ぀-ヿ一-鿿]/.test(s || ''); }

