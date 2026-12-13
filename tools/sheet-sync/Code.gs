/**
 * บัญชีทีม ↔ เว็บ (sync สองทาง) — วางใน Extensions → Apps Script ของ Google Sheet เปล่า
 * 1) รัน setup() หนึ่งครั้ง (สร้างแท็บ + สูตร)   2) Deploy → Web app (Execute as: Me · Access: Anyone)
 * 3) เอา URL …/exec ไปใส่ที่เว็บ: บัญชีทีม → ตั้งค่า → เชื่อม Google Sheet
 * @OnlyCurrentDoc  (ขอสิทธิ์เฉพาะชีตไฟล์นี้ ไม่ใช่ทุกไฟล์ใน Drive)
 * สคริปต์นี้ไม่เก็บรหัสผ่านอะไร — แค่อ่าน/เขียนช่องข้อมูลของชีตนี้ตามที่เว็บขอ (ตรรกะรวมข้อมูลอยู่ฝั่งเว็บ: 42-ledger-sync.js)
 */
const SEP = '\t', BASE = '0000-00', TOTAL_ROW = '(ยอดรวมเว็บ)';
const T = { sum: 'สรุป', month: 'ยอดรายเดือน', web: 'ยอดเว็บ', out: 'เงินออก', cfg: 'ตั้งค่า' };
const MAXM = 10, MAXS = 8, MAXF = 20, R_M = 8, R_S = 21, R_F = 34, MONTHS = 60;
const TYPES = ['ค่าโฆษณา Facebook', 'ค่าโฆษณา TikTok', 'ค่าทำคลิป/ตัดต่อ TikTok', 'ค่าตอน', 'ค่าใช้จ่ายอื่น'];
const C_YEL = '#FFF7CC', C_GREY = '#EEF1F5', C_HEAD = '#1F3A5F', C_CARD = '#E8F1FB';
const NUM = '#,##0.00;[red]-#,##0.00', RND = '"25-"mm"-"yyyy', DMY = 'dd/mm/yyyy';

function doGet(){ return out_(function(){ const st = readState_(); return { ok: true, state: st, rev: rev_(st), cur: PropertiesService.getDocumentProperties().getProperty('cur') || '', url: SpreadsheetApp.getActive().getUrl() }; }); }
function doPost(e){
  return out_(function(){
    const req = JSON.parse(e.postData.contents);
    if(req.op !== 'write' || !req.state) return { ok: false, error: 'คำสั่งไม่ถูกต้อง' };
    const lock = LockService.getScriptLock();
    lock.waitLock(25000);
    try{
      if(req.rev && rev_(readState_()) !== req.rev) return { ok: false, conflict: true };   // มีคนแก้ชีตหลังเว็บอ่าน
      writeState_(req.state, req.cur || '');
      SpreadsheetApp.flush();
      const st = readState_();
      return { ok: true, state: st, rev: rev_(st) };
    } finally { lock.releaseLock(); }
  });
}
function out_(fn){
  let res;
  try{ res = fn(); }catch(err){ res = { ok: false, error: String(err && err.message || err) }; }
  return ContentService.createTextOutput(JSON.stringify(res)).setMimeType(ContentService.MimeType.JSON);
}
function rev_(st){
  const keys = Object.keys(st).sort(), parts = keys.map(function(k){ return k + '=' + st[k]; });
  return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, parts.join('\n'), Utilities.Charset.UTF_8));
}
function num_(v){ return Math.round((Number(v) || 0) * 100) / 100; }
function shiftYm_(ym, d){ const p = ym.split('-').map(Number), t = new Date(p[0], p[1] - 1 + d, 1); return t.getFullYear() + '-' + ('0' + (t.getMonth() + 1)).slice(-2); }

// ---------- อ่านชีต -> สถานะแบน ----------
function readState_(){
  const ss = SpreadsheetApp.getActive(), tz = ss.getSpreadsheetTimeZone(), S = {};
  const cfg = ss.getSheetByName(T.cfg);
  if(!cfg) return S;
  const ymd = function(v){ return v instanceof Date ? Utilities.formatDate(v, tz, 'yyyy-MM-dd') : String(v == null ? '' : v).trim(); };
  const ym = function(v){ const s = ymd(v); return /^\d{4}-\d{2}/.test(s) ? s.slice(0, 7) : ''; };
  const txt = function(v){ return String(v == null ? '' : v).trim(); };
  const put = function(k, v){ if(v !== '' && v !== null && v !== undefined) S[k] = v; };

  const start = ym(cfg.getRange('B5').getValue());
  put('cfg' + SEP + 'start', start);
  cfg.getRange(R_M, 1, MAXM, 2).getValues().forEach(function(r, i){
    if(!txt(r[0])) return;
    S[['m', i, 'name'].join(SEP)] = txt(r[0]); S[['m', i, 'opening'].join(SEP)] = num_(r[1]);
  });
  const keys = [], isTotal = {};
  cfg.getRange(R_S, 1, MAXS, 3).getValues().forEach(function(r){
    const k = txt(r[0]);
    if(!k) return;
    keys.push(k);
    S['r' + SEP + k] = String(Number(r[1]) || 0);
    if(r[2] === true){ S['rt' + SEP + k] = 1; isTotal[k] = true; }
  });
  S.sites = keys.join(SEP);
  cfg.getRange(R_F, 1, MAXF, 5).getValues().forEach(function(r, i){
    if(!txt(r[0])) return;
    S[['f', i, 'name'].join(SEP)] = txt(r[0]); S[['f', i, 'amount'].join(SEP)] = num_(r[1]);
    put(['f', i, 'from'].join(SEP), ym(r[2])); put(['f', i, 'to'].join(SEP), ym(r[3])); put(['f', i, 'payer'].join(SEP), txt(r[4]));
  });

  const w = ss.getSheetByName(T.web);
  if(w && w.getLastRow() >= 5){
    w.getRange(5, 1, w.getLastRow() - 4, 2 + MAXS).getValues().forEach(function(r){
      const d = ym(r[0]), name = txt(r[1]);
      if(!d || !name) return;
      const month = start && d < start ? BASE : d, tot = name === TOTAL_ROW;
      if(!tot) S['s' + SEP + name] = 1;
      keys.forEach(function(k, j){
        const v = r[2 + j];
        if(typeof v !== 'number' || tot !== !!isTotal[k]) return;
        S[['b', month, k, tot ? '' : name].join(SEP)] = num_(v);
      });
    });
  }
  const o = ss.getSheetByName(T.out);
  if(o && o.getLastRow() >= 5){
    const seen = {};
    const count = function(c){ seen[c] = (seen[c] || 0) + 1; S[c + SEP + (seen[c] - 1)] = 1; };
    o.getRange(5, 1, o.getLastRow() - 4, 11).getValues().forEach(function(r){
      if(r[0] instanceof Date && typeof r[3] === 'number' && r[3]) count(['x', ymd(r[0]), txt(r[1]) || TYPES[4], txt(r[2]), num_(r[3]), txt(r[4])].join(SEP));
      if(r[7] instanceof Date && typeof r[9] === 'number' && r[9] && txt(r[8])) count(['p', ymd(r[7]), txt(r[8]), num_(r[9]), txt(r[10])].join(SEP));
    });
  }
  return S;
}

// ---------- สถานะแบน -> เขียนลงชีต ----------
function writeState_(S, cur){
  const ss = SpreadsheetApp.getActive();
  if(!ss.getSheetByName(T.cfg)) build_();
  const cfg = ss.getSheetByName(T.cfg), w = ss.getSheetByName(T.web), o = ss.getSheetByName(T.out);
  const start = S['cfg' + SEP + 'start'] || cur || '';
  const keys = (S.sites || '').split(SEP).filter(String).slice(0, MAXS);
  const grid = function(rows, cols){ const a = []; for(let i = 0; i < rows; i++){ a.push(new Array(cols).fill('')); } return a; };

  if(start) cfg.getRange('B5').setValue(start + '-01');
  const mem = grid(MAXM, 2), sites = grid(MAXS, 3), fixed = grid(MAXF, 5);
  for(let i = 0; i < MAXM; i++){ const n = S[['m', i, 'name'].join(SEP)]; if(n){ mem[i] = [n, S[['m', i, 'opening'].join(SEP)] || 0]; } }
  keys.forEach(function(k, i){ sites[i] = [k, Number(S['r' + SEP + k]) || 0, !!S['rt' + SEP + k]]; });
  for(let i = 0; i < MAXF; i++){
    const n = S[['f', i, 'name'].join(SEP)];
    if(!n) continue;
    const from = S[['f', i, 'from'].join(SEP)], to = S[['f', i, 'to'].join(SEP)];
    fixed[i] = [n, S[['f', i, 'amount'].join(SEP)] || 0, from ? from + '-01' : '', to ? to + '-01' : '', S[['f', i, 'payer'].join(SEP)] || ''];
  }
  cfg.getRange(R_M, 1, MAXM, 2).setValues(mem);
  cfg.getRange(R_S, 1, MAXS, 3).setValues(sites);
  cfg.getRange(R_F, 1, MAXF, 5).setValues(fixed);

  // ยอดเว็บ: ฐาน + ทุกรอบที่มียอด + รอบปัจจุบัน (ทุกเรื่อง ไว้กรอก)
  const bal = {}, months = {}, stories = [], totals = keys.filter(function(k){ return S['rt' + SEP + k]; });
  Object.keys(S).forEach(function(k){
    const p = k.split(SEP);
    if(p[0] === 's') stories.push(p[1]);
    if(p[0] === 'b'){ months[p[1]] = true; (bal[p[1] + SEP + p[3]] = bal[p[1] + SEP + p[3]] || {})[p[2]] = S[k]; }
  });
  if(cur) months[cur] = true;
  stories.sort(function(a, b){ return a.localeCompare(b, 'th'); });
  const rows = [];
  Object.keys(months).sort().forEach(function(m){
    const date = (m === BASE ? shiftYm_(start, -1) : m) + '-01';
    const line = function(name, label){
      const b = bal[m + SEP + name];
      if(!b && m !== cur) return;
      rows.push([date, label].concat(keys.map(function(k){ return b && k in b ? b[k] : ''; }), new Array(MAXS - keys.length).fill('')));
    };
    if(totals.length) line('', TOTAL_ROW);
    stories.forEach(function(s){ line(s, s); });
  });
  const need = rows.length + 300 + 4;
  if(w.getMaxRows() < need) w.insertRowsAfter(w.getMaxRows(), need - w.getMaxRows());
  w.getRange(5, 1, w.getMaxRows() - 4, 2 + MAXS).clearContent();
  if(rows.length) w.getRange(5, 1, rows.length, 2 + MAXS).setValues(rows);
  webFormulas_(w);
  for(let j = 0; j < MAXS; j++){
    if(j < keys.length){ w.showColumns(3 + j); w.showColumns(3 + MAXS + j); }
    else { w.hideColumns(3 + j); w.hideColumns(3 + MAXS + j); }
  }
  const mo = ss.getSheetByName(T.month);
  if(mo){ if(keys.length < MAXS) mo.hideColumns(2 + keys.length, MAXS - keys.length); if(keys.length) mo.showColumns(2, keys.length); }

  // เงินออก: ซ้าย = ค่าใช้จ่าย · ขวา = โอน
  const exps = [], pays = [];
  Object.keys(S).forEach(function(k){
    const p = k.split(SEP);
    if(p[0] === 'x') exps.push([p[1], p[2], p[3], Number(p[4]) || 0, p[5]]);
    if(p[0] === 'p') pays.push([p[1], p[2], Number(p[3]) || 0, p[4]]);
  });
  const byDate = function(a, b){ return a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0; };
  exps.sort(byDate); pays.sort(byDate);
  const needO = Math.max(exps.length, pays.length) + 300 + 4;
  if(o.getMaxRows() < needO) o.insertRowsAfter(o.getMaxRows(), needO - o.getMaxRows());
  o.getRange(5, 1, o.getMaxRows() - 4, 5).clearContent();
  o.getRange(5, 8, o.getMaxRows() - 4, 4).clearContent();
  if(exps.length) o.getRange(5, 1, exps.length, 5).setValues(exps);
  if(pays.length) o.getRange(5, 8, pays.length, 4).setValues(pays);
  outFormulas_(o);
  PropertiesService.getDocumentProperties().setProperty('cur', cur || '');
}
function col_(n){ let s = ''; for(; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + (n - 1) % 26) + s; return s; }
// คอลัมน์ "ได้รอบนี้" = (ยอดล่าสุด − ยอดครั้งล่าสุดก่อนหน้าของเรื่องเดียวกัน) × สัดส่วนเว็บ
function webFormulas_(w){
  const n = w.getMaxRows() - 4, e0 = 3 + MAXS;
  for(let j = 0; j < MAXS; j++){
    const c = col_(3 + j);
    w.getRange(5, e0 + j, n, 1).setFormula('=IF(OR($A5="",' + c + '5="",$A5<\'' + T.cfg + '\'!$B$5),0,(' + c + '5-IFERROR(SUMIFS(' + c + '$5:' + c + ',$B$5:$B,$B5,$A$5:$A,MAXIFS($A$5:$A,$B$5:$B,$B5,$A$5:$A,"<"&$A5,' + c + '$5:' + c + ',">=0")),0))*\'' + T.cfg + '\'!$B$' + (R_S + j) + ')');
  }
  const a = col_(e0), b = col_(e0 + MAXS - 1);
  w.getRange(5, e0 + MAXS, n, 1).setFormula('=IF($B5="","",SUM(' + a + '5:' + b + '5))');
  w.getRange(5, e0 + MAXS + 1, n, 1).setFormula('=IF($B5="","",IF(COUNTIFS($A$5:$A,$A5,$B$5:$B,$B5)>1,"⚠ ซ้ำ (รอบ+เรื่องเดียวกัน)",IF(MIN(' + a + '5:' + b + '5)<0,"⚠ ล่าสุดน้อยกว่ารอบก่อน",IF(AND($A5>=\'' + T.cfg + '\'!$B$5,COUNT(C5:' + col_(2 + MAXS) + '5)=0),"ยังไม่กรอก",""))))');
}
function outFormulas_(o){
  o.getRange(5, 6, o.getMaxRows() - 4, 1).setFormula('=IF(A5="","",DATE(YEAR(A5),MONTH(A5)+IF(DAY(A5)>25,1,0),1))');
}

// ---------- สร้างแท็บ + สูตร (ครั้งแรก) ----------
function setup(){
  build_();
  SpreadsheetApp.getActive().toast('สร้างแท็บแล้ว — Deploy เป็น Web app แล้วเอา URL ไปใส่ที่เว็บ', 'บัญชีทีม', 8);
}
function build_(){
  const ss = SpreadsheetApp.getActive();
  if(/^(Untitled|สเปรดชีตไม่มีชื่อ)/.test(ss.getName())) ss.rename('บัญชีทีม (sync กับเว็บ)');
  ss.setSpreadsheetLocale('en_US');
  ss.setSpreadsheetTimeZone('Asia/Bangkok');
  const make = function(name){ let s = ss.getSheetByName(name); if(s){ s.clear(); s.getRange(1, 1, s.getMaxRows(), s.getMaxColumns()).clearDataValidations(); } else s = ss.insertSheet(name); return s; };
  const head = function(sh, row, col, labels){
    sh.getRange(row, col, 1, labels.length).setValues([labels]).setBackground(C_HEAD).setFontColor('#FFFFFF').setFontWeight('bold').setHorizontalAlignment('center').setWrap(true);
  };
  const title = function(sh, t, note){ sh.getRange('A1').setValue(t).setFontSize(14).setFontWeight('bold'); sh.getRange('A2').setValue(note).setFontSize(9).setFontColor('#5B6472'); };
  const Q = function(n){ return "'" + n + "'!"; };
  const CFG = Q(T.cfg), WEB = Q(T.web), OUT = Q(T.out), MON = Q(T.month);
  const S1 = R_S, S2 = R_S + MAXS - 1, F1 = R_F, F2 = R_F + MAXF - 1, M2 = R_M + MAXM - 1;
  const CUR = CFG + '$B$6', START = CFG + '$B$5', SHARE = CFG + '$B$4';

  // ตั้งค่า
  const c = make(T.cfg);
  title(c, 'ตั้งค่าบัญชี', 'แก้เฉพาะช่องสีเหลือง • ช่องสีเทาคำนวณเอง • เพิ่ม/ลบเว็บ ทำที่เว็บ');
  c.getRange('A3:A6').setValues([['จำนวนคนหาร'], ['ส่วนแบ่งต่อคน'], ['รอบแรกของระบบ (วันที่ 1 ของเดือน)'], ['รอบปัจจุบัน']]);
  c.getRange('B3').setFormula('=COUNTA(A' + R_M + ':A' + M2 + ')');
  c.getRange('B4').setFormula('=IF(B3=0,0,1/B3)').setNumberFormat('0.00%');
  c.getRange('B5').setNumberFormat(RND).setBackground(C_YEL);
  c.getRange('B6').setFormula('=DATE(YEAR(TODAY()),MONTH(TODAY())+IF(DAY(TODAY())>25,1,0),1)').setNumberFormat(RND);
  c.getRange('B3:B4').setBackground(C_GREY); c.getRange('B6').setBackground(C_GREY);
  head(c, R_M - 1, 1, ['สมาชิก', 'ยอดยกมา ณ เริ่มระบบ']);
  c.getRange(R_M, 1, MAXM, 1).setNumberFormat('@').setBackground(C_YEL);
  c.getRange(R_M, 2, MAXM, 1).setNumberFormat(NUM).setBackground(C_YEL);
  head(c, R_S - 1, 1, ['เว็บ', 'สัดส่วนที่เราได้ (หลังเว็บหัก)', 'ยอดรวมช่องเดียว']);
  c.getRange(R_S, 1, MAXS, 1).setNumberFormat('@').setBackground(C_GREY);
  c.getRange(R_S, 2, MAXS, 1).setBackground(C_YEL);
  c.getRange(R_S, 3, MAXS, 1).setBackground(C_GREY);
  head(c, R_F - 1, 1, ['ค่า Fixed รายเดือน', 'บาท/เดือน', 'เริ่มรอบ (วันที่ 1)', 'ถึงรอบ (ว่าง = ยังจ่าย)', 'ออกก่อน', '(ระบบ) ถึง', '(ระบบ) จำนวนเดือน', '(ระบบ) จ่ายไปแล้ว']);
  c.getRange(R_F, 1, MAXF, 1).setNumberFormat('@').setBackground(C_YEL);
  c.getRange(R_F, 2, MAXF, 1).setNumberFormat(NUM).setBackground(C_YEL);
  c.getRange(R_F, 3, MAXF, 2).setNumberFormat(RND).setBackground(C_YEL);
  c.getRange(R_F, 5, MAXF, 1).setNumberFormat('@').setBackground(C_YEL);
  c.getRange(R_F, 6, MAXF, 1).setFormula('=IF(OR(A' + F1 + '="",C' + F1 + '=""),"",IF(D' + F1 + '="",DATE(2100,1,1),D' + F1 + '))').setNumberFormat(RND);
  c.getRange(R_F, 7, MAXF, 1).setFormula('=IF(F' + F1 + '="",0,MAX(0,(YEAR(MIN(F' + F1 + ',$B$6))-YEAR(MAX(C' + F1 + ',$B$5)))*12+MONTH(MIN(F' + F1 + ',$B$6))-MONTH(MAX(C' + F1 + ',$B$5))+1))');
  c.getRange(R_F, 8, MAXF, 1).setFormula('=B' + F1 + '*G' + F1).setNumberFormat(NUM);
  c.getRange(R_F, 6, MAXF, 3).setBackground(C_GREY);
  const names = SpreadsheetApp.newDataValidation().requireValueInRange(c.getRange(R_M, 1, MAXM, 1), true).setAllowInvalid(false).build();
  c.getRange(R_F, 5, MAXF, 1).setDataValidation(names);
  c.setColumnWidth(1, 250); c.setColumnWidths(2, 7, 150);

  // ยอดเว็บ
  const w = make(T.web);
  title(w, 'ยอดเว็บ — ยอดสะสมล่าสุดของแต่ละเรื่อง ทุกรอบในแท็บเดียว', 'วันที่ 25 กรอก "ยอดสะสมล่าสุด" ที่เว็บแสดง ในแถวของรอบนั้น (ช่องเหลือง) • เว้นว่าง = 0 บาทรอบนี้ แล้วรอบหน้าคิดส่วนต่างให้เอง • แถวก่อนรอบแรก = ฐาน (ไม่นับเป็นรายได้) • เพิ่มเรื่องใหม่: พิมพ์แถวใหม่ล่างสุด (รอบ + ชื่อ)');
  const e0 = 3 + MAXS;
  w.getRange(3, 3, 1, MAXS).merge().setValue('ยอดสะสมล่าสุด ✏').setBackground(C_HEAD).setFontColor('#FFFFFF').setFontWeight('bold').setHorizontalAlignment('center');
  w.getRange(3, e0, 1, MAXS).merge().setValue('ได้รอบนี้ (หลังเว็บหัก)').setBackground(C_HEAD).setFontColor('#FFFFFF').setFontWeight('bold').setHorizontalAlignment('center');
  head(w, 4, 1, ['รอบ', 'เรื่อง']);
  const siteHead = [];
  for(let j = 0; j < MAXS; j++) siteHead.push('=' + CFG + '$A$' + (R_S + j));
  w.getRange(4, 3, 1, MAXS).setFormulas([siteHead]); w.getRange(4, e0, 1, MAXS).setFormulas([siteHead]);
  head(w, 4, e0 + MAXS, ['รวมเรื่องนี้', 'เช็ค']);
  w.getRange(4, 3, 1, MAXS * 2).setBackground(C_HEAD).setFontColor('#FFFFFF').setFontWeight('bold').setHorizontalAlignment('center');
  if(w.getMaxColumns() < e0 + MAXS + 1) w.insertColumnsAfter(w.getMaxColumns(), e0 + MAXS + 1 - w.getMaxColumns());
  const n = w.getMaxRows() - 4;
  w.getRange(5, 1, n, 1).setNumberFormat(RND).setBackground(C_YEL);
  w.getRange(5, 2, n, 1).setNumberFormat('@').setBackground(C_YEL);
  w.getRange(5, 3, n, MAXS).setNumberFormat(NUM).setBackground(C_YEL);
  w.getRange(5, e0, n, MAXS + 1).setNumberFormat(NUM).setBackground(C_GREY);
  w.getRange(5, e0 + MAXS + 1, n, 1).setBackground(C_GREY);
  w.setFrozenRows(4); w.setFrozenColumns(2);
  w.setColumnWidth(1, 95); w.setColumnWidth(2, 330); w.setColumnWidths(3, MAXS * 2 + 1, 95); w.setColumnWidth(e0 + MAXS + 1, 190);
  webFormulas_(w);

  // เงินออก
  const o = make(T.out);
  title(o, 'เงินออก', 'ซ้าย = ค่าใช้จ่ายที่หารทุกคน (ค่าโฆลงทันทีที่เติมเงินเข้า Facebook/TikTok) นับเข้ารอบตามวันที่ 26 เดือนก่อน → 25 เดือนนี้ • "ออกก่อน" = สมาชิกที่จ่ายเงินตัวเองไปก่อน ได้คืนเต็มจำนวน (ว่าง = กองกลาง) • ขวา = เงินที่โอนถึงมือสมาชิกจริง');
  head(o, 4, 1, ['วันที่', 'ประเภท', 'รายละเอียด', 'จำนวนเงิน', 'ออกก่อน', 'รอบ (อัตโนมัติ)']);
  head(o, 4, 8, ['วันที่โอน', 'สมาชิก', 'จำนวนที่โอนจริง', 'หมายเหตุ']);
  const m = o.getMaxRows() - 4;
  o.getRange(5, 1, m, 5).setBackground(C_YEL); o.getRange(5, 8, m, 4).setBackground(C_YEL);
  o.getRange(5, 1, m, 1).setNumberFormat(DMY); o.getRange(5, 8, m, 1).setNumberFormat(DMY);
  o.getRange(5, 3, m, 1).setNumberFormat('@'); o.getRange(5, 11, m, 1).setNumberFormat('@');
  o.getRange(5, 4, m, 1).setNumberFormat(NUM); o.getRange(5, 10, m, 1).setNumberFormat(NUM);
  o.getRange(5, 6, m, 1).setNumberFormat(RND).setBackground(C_GREY);
  o.getRange(5, 2, m, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(TYPES, true).setAllowInvalid(false).build());
  o.getRange(5, 5, m, 1).setDataValidation(names); o.getRange(5, 9, m, 1).setDataValidation(names);
  const isDate = SpreadsheetApp.newDataValidation().requireDate().setAllowInvalid(false).build();
  o.getRange(5, 1, m, 1).setDataValidation(isDate); o.getRange(5, 8, m, 1).setDataValidation(isDate);
  o.setFrozenRows(4);
  o.setColumnWidths(1, 11, 110); o.setColumnWidth(2, 190); o.setColumnWidth(3, 220); o.setColumnWidth(7, 20); o.setColumnWidth(11, 200);
  outFormulas_(o);

  // ยอดรายเดือน: A รอบ · B.. เว็บ · รวมก่อนหัก · FB · TikTok · คลิป · ค่าตอน · อื่น · Fixed · รวมค่าใช้จ่าย · หลังหัก · คนละ
  const mo = make(T.month);
  title(mo, 'ยอดรายเดือน — ดูย้อนหลังทุกรอบ (คำนวณเองทั้งหมด ห้ามแก้)', '"ก่อนหัก" = รายได้จากเว็บหลังเว็บหักส่วนของเว็บแล้ว • ค่าโฆ/ค่าตอน/อื่นๆ นับตามวันที่ 26 เดือนก่อน → 25 เดือนนี้ • Fixed หักถึงรอบปัจจุบัน • ยังไม่รวมยอดยกมาของแต่ละคน (ดูแท็บ สรุป)');
  const cInc = 2 + MAXS, cX = cInc + 1, cFix = cX + 5, cTot = cFix + 1, cNet = cTot + 1, cShare = cNet + 1;
  if(mo.getMaxColumns() < cShare) mo.insertColumnsAfter(mo.getMaxColumns(), cShare - mo.getMaxColumns());
  head(mo, 4, 1, ['รอบ']); mo.getRange(4, 2, 1, MAXS).setFormulas([siteHead]).setBackground(C_HEAD).setFontColor('#FFFFFF').setFontWeight('bold').setHorizontalAlignment('center');
  head(mo, 4, cInc, ['รวมก่อนหัก', 'ค่าโฆ Facebook', 'ค่าโฆ TikTok', 'ค่าคลิป/ตัดต่อ', 'ค่าตอน', 'ค่าใช้จ่ายอื่น', 'ค่า Fixed', 'รวมค่าใช้จ่าย', 'หลังหักทุกอย่าง', 'ได้คนละ']);
  const r1 = 6, r2 = r1 + MONTHS - 1;
  mo.getRange('A5').setValue('รวมทั้งหมด');
  mo.getRange(5, 2, 1, cShare - 1).setFormula('=SUM(B' + r1 + ':B' + r2 + ')');
  mo.getRange(r1, 1).setFormula('=' + START); mo.getRange(r1 + 1, 1, MONTHS - 1, 1).setFormula('=EDATE(A' + r1 + ',1)');
  mo.getRange(r1, 2, MONTHS, MAXS).setFormula('=SUMIFS(' + WEB + col_(e0) + '$5:' + col_(e0) + ',' + WEB + '$A$5:$A,$A' + r1 + ')');
  mo.getRange(r1, cInc, MONTHS, 1).setFormula('=SUM(B' + r1 + ':' + col_(1 + MAXS) + r1 + ')');
  for(let t = 0; t < 4; t++) mo.getRange(r1, cX + t, MONTHS, 1).setFormula('=SUMIFS(' + OUT + '$D$5:$D,' + OUT + '$B$5:$B,"' + TYPES[t] + '",' + OUT + '$F$5:$F,$A' + r1 + ')');
  mo.getRange(r1, cX + 4, MONTHS, 1).setFormula('=SUMIFS(' + OUT + '$D$5:$D,' + OUT + '$F$5:$F,$A' + r1 + ')-SUM(' + col_(cX) + r1 + ':' + col_(cX + 3) + r1 + ')');
  mo.getRange(r1, cFix, MONTHS, 1).setFormula('=IF($A' + r1 + '<=' + CUR + ',SUMIFS(' + CFG + '$B$' + F1 + ':$B$' + F2 + ',' + CFG + '$C$' + F1 + ':$C$' + F2 + ',"<="&$A' + r1 + ',' + CFG + '$F$' + F1 + ':$F$' + F2 + ',">="&$A' + r1 + '),0)');
  mo.getRange(r1, cTot, MONTHS, 1).setFormula('=SUM(' + col_(cX) + r1 + ':' + col_(cFix) + r1 + ')');
  mo.getRange(r1, cNet, MONTHS, 1).setFormula('=' + col_(cInc) + r1 + '-' + col_(cTot) + r1);
  mo.getRange(r1, cShare, MONTHS, 1).setFormula('=' + col_(cNet) + r1 + '*' + SHARE);
  mo.getRange(5, 1, MONTHS + 1, cShare).setBackground(C_GREY).setNumberFormat(NUM);
  mo.getRange(r1, 1, MONTHS, 1).setNumberFormat(RND);
  mo.getRange(5, 1, 1, cShare).setBackground(C_CARD).setFontWeight('bold');
  mo.setFrozenRows(5); mo.setFrozenColumns(1); mo.setColumnWidths(1, cShare, 105);

  // สรุป
  const s = make(T.sum);
  title(s, 'สรุปบัญชีทีม', 'เลือกรอบที่ช่อง B3 • รอบ 25-xx = รายได้ที่ตัดยอดวันที่ 25 และค่าใช้จ่ายที่ลงวันที่ 26 เดือนก่อน → 25 เดือนนั้น • ตัวเลขในหน้านี้คำนวณเอง ไม่ต้องแก้');
  const rng = MON + '$A$' + r1 + ':$A$' + r2;
  const ix = function(cn){ return 'IFERROR(INDEX(' + MON + '$' + col_(cn) + '$' + r1 + ':$' + col_(cn) + '$' + r2 + ',$K$3),0)'; };
  s.getRange('A3').setValue('เลือกรอบ ▶').setFontWeight('bold');
  s.getRange('B3').setFormula('=' + CUR).setNumberFormat(RND).setBackground(C_YEL)
    .setDataValidation(SpreadsheetApp.newDataValidation().requireValueInRange(mo.getRange(r1, 1, MONTHS, 1), true).setAllowInvalid(false).build());
  s.getRange('C3').setFormula('=IF(ISNUMBER(K3),"ค่าใช้จ่ายลงวันที่ "&TEXT(EDATE(B3,-1)+25,"d/m")&" – "&TEXT(B3+24,"d/m/yyyy"),"⚠ เลือกรอบตั้งแต่รอบแรกเป็นต้นไป")');
  s.getRange('J3').setValue('แถว:'); s.getRange('K3').setFormula('=MATCH(B3,' + rng + ',0)');
  [[1, 'รายได้รวม (ก่อนหักค่าใช้จ่าย)', cInc], [3, 'ค่าใช้จ่ายรอบนี้', cTot], [5, 'หลังหักทุกอย่าง', cNet], [7, 'ได้คนละ', cShare]].forEach(function(x){
    s.getRange(5, x[0], 1, 2).merge().setValue(x[1]).setBackground(C_CARD).setHorizontalAlignment('center').setFontSize(9);
    s.getRange(6, x[0], 1, 2).merge().setFormula('=' + ix(x[2])).setBackground(C_CARD).setHorizontalAlignment('center').setFontSize(16).setFontWeight('bold').setNumberFormat(NUM);
  });
  head(s, 8, 1, ['① ค่าโฆษณารอบนี้', 'ยอด', 'หักคนละ']);
  s.getRange('A9:A11').setValues([['Facebook'], ['TikTok'], ['รวมค่าโฆ']]);
  s.getRange('B9').setFormula('=' + ix(cX)); s.getRange('B10').setFormula('=' + ix(cX + 1)); s.getRange('B11').setFormula('=B9+B10');
  s.getRange('C9:C11').setFormula('=B9*' + SHARE);
  head(s, 13, 1, ['③ ค่าใช้จ่ายอื่น + Fixed', 'บาท', 'หักคนละ']);
  s.getRange('A14:A18').setValues([['ค่าทำคลิป/ตัดต่อ TikTok'], ['ค่าตอน'], ['ค่าใช้จ่ายอื่น'], ['ค่า Fixed'], ['รวม']]);
  [cX + 2, cX + 3, cX + 4, cFix].forEach(function(cn, i){ s.getRange(14 + i, 2).setFormula('=' + ix(cn)); });
  s.getRange('B18').setFormula('=SUM(B14:B17)'); s.getRange('C14:C18').setFormula('=B14*' + SHARE);
  head(s, 8, 5, ['② รายได้แต่ละเว็บ (หลังเว็บหัก)', 'ได้รอบนี้', 'คนละ']);
  for(let j = 0; j < MAXS; j++){
    s.getRange(9 + j, 5).setFormula('=' + CFG + '$A$' + (R_S + j));
    s.getRange(9 + j, 6).setFormula('=IF(E' + (9 + j) + '="","",' + ix(2 + j) + ')');
    s.getRange(9 + j, 7).setFormula('=IF(E' + (9 + j) + '="","",F' + (9 + j) + '*' + SHARE + ')');
  }
  const rs = 9 + MAXS;
  s.getRange(rs, 5).setValue('รวมก่อนหัก'); s.getRange(rs, 6).setFormula('=' + ix(cInc)); s.getRange(rs, 7).setFormula('=F' + rs + '*' + SHARE);
  s.getRange('A9:C11').setBackground(C_GREY).setNumberFormat(NUM); s.getRange('A14:C18').setBackground(C_GREY).setNumberFormat(NUM);
  s.getRange(9, 5, MAXS + 1, 3).setBackground(C_GREY).setNumberFormat(NUM);
  ['A11:C11', 'A18:C18'].forEach(function(a){ s.getRange(a).setFontWeight('bold'); }); s.getRange(rs, 5, 1, 3).setFontWeight('bold');
  const pm = 21;
  s.getRange(pm - 1, 1).setValue('④ ยอดของแต่ละคน').setFontWeight('bold');
  head(s, pm, 1, ['สมาชิก', 'ยอดยกมา', 'ส่วนแบ่งรอบนี้', 'คืนเงินที่ออกก่อน (รอบนี้)', 'ส่วนแบ่งสะสม', 'คืนเงินสะสม', 'โอนไปแล้ว', 'คงเหลือ', 'โอนได้ตอนนี้']);
  const XD = OUT + '$D$5:$D', XE = OUT + '$E$5:$E', XF = OUT + '$F$5:$F';
  const FB = CFG + '$B$' + F1 + ':$B$' + F2, FC = CFG + '$C$' + F1 + ':$C$' + F2, FE = CFG + '$E$' + F1 + ':$E$' + F2, FF = CFG + '$F$' + F1 + ':$F$' + F2, FH = CFG + '$H$' + F1 + ':$H$' + F2;
  const p1 = pm + 1, p2 = pm + MAXM;
  s.getRange(p1, 1, MAXM, 1).setFormula('=IF(' + CFG + 'A' + R_M + '="","",' + CFG + 'A' + R_M + ')');
  s.getRange(p1, 2, MAXM, 1).setFormula('=IF($A' + p1 + '="","",' + CFG + 'B' + R_M + ')');
  s.getRange(p1, 3, MAXM, 1).setFormula('=IF($A' + p1 + '="","",' + ix(cShare) + ')');
  s.getRange(p1, 4, MAXM, 1).setFormula('=IF($A' + p1 + '="","",SUMIFS(' + XD + ',' + XE + ',$A' + p1 + ',' + XF + ',$B$3)+IF($B$3<=' + CUR + ',SUMIFS(' + FB + ',' + FE + ',$A' + p1 + ',' + FC + ',"<="&$B$3,' + FF + ',">="&$B$3),0))');
  s.getRange(p1, 5, MAXM, 1).setFormula('=IF($A' + p1 + '="","",' + MON + '$' + col_(cShare) + '$5)');
  s.getRange(p1, 6, MAXM, 1).setFormula('=IF($A' + p1 + '="","",SUMIFS(' + XD + ',' + XE + ',$A' + p1 + ',' + XF + ',">="&' + START + ')+SUMIFS(' + FH + ',' + FE + ',$A' + p1 + '))');
  s.getRange(p1, 7, MAXM, 1).setFormula('=IF($A' + p1 + '="","",SUMIFS(' + OUT + '$J$5:$J,' + OUT + '$I$5:$I,$A' + p1 + '))');
  s.getRange(p1, 8, MAXM, 1).setFormula('=IF($A' + p1 + '="","",B' + p1 + '+E' + p1 + '+F' + p1 + '-G' + p1 + ')');
  s.getRange(p1, 9, MAXM, 1).setFormula('=IF($A' + p1 + '="","",MAX(0,ROUNDDOWN(H' + p1 + ',2)))');
  s.getRange(p2 + 1, 1).setValue('รวม'); s.getRange(p2 + 1, 2, 1, 7).setFormula('=SUM(B' + p1 + ':B' + p2 + ')');
  s.getRange(p1, 1, MAXM + 1, 9).setBackground(C_GREY).setNumberFormat(NUM);
  s.getRange(p2 + 1, 1, 1, 9).setBackground(C_CARD).setFontWeight('bold');
  s.getRange(p2 + 2, 1).setValue('ส่วนแบ่ง = (รายได้ − ค่าใช้จ่ายทั้งหมด) ÷ จำนวนคน • คนที่ออกเงินก่อนได้คืนเต็มจำนวน • คงเหลือ = ยกมา + ส่วนแบ่งสะสม + คืนเงินสะสม − โอนไปแล้ว • ติดลบ = ยังโอนไม่ได้').setFontSize(9).setFontColor('#5B6472');
  s.setColumnWidth(1, 220); s.setColumnWidths(2, 3, 150); s.setColumnWidth(5, 220); s.setColumnWidths(6, 4, 130);

  // เรียงแท็บ + ลบแท็บเปล่าเริ่มต้น
  [T.sum, T.month, T.web, T.out, T.cfg].forEach(function(name, i){ ss.setActiveSheet(ss.getSheetByName(name)); ss.moveActiveSheet(i + 1); });
  ss.getSheets().forEach(function(sh){ if([T.sum, T.month, T.web, T.out, T.cfg].indexOf(sh.getName()) < 0 && sh.getLastRow() === 0) ss.deleteSheet(sh); });
  ss.setActiveSheet(ss.getSheetByName(T.sum));
}
