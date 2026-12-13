// ===== ไฟล์ Excel (.xlsx) แบบไม่พึ่ง library =====
// เขียน: zip แบบไม่บีบอัด (store) + sheet เดียว ข้อความเป็น inline string
// อ่าน: zip (store / deflate ผ่าน DecompressionStream) -> sheet แรก -> แถวของค่า (ข้อความ/ตัวเลข)
const CRC_TABLE = (()=>{ const t = new Uint32Array(256); for(let n = 0; n < 256; n++){ let c = n; for(let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(bytes){ let c = 0xFFFFFFFF; for(let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
function zipStore(files){   // files: [{ name, data:Uint8Array }]
  const enc = new TextEncoder(), parts = [], central = [];
  let offset = 0;
  const u16 = n => [n & 255, (n >>> 8) & 255], u32 = n => [n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255];
  files.forEach(f=>{
    const name = enc.encode(f.name), crc = crc32(f.data), size = f.data.length;
    const head = [...u16(20), ...u16(0x0800), ...u16(0), ...u16(0), ...u16(0x21), ...u32(crc), ...u32(size), ...u32(size), ...u16(name.length), ...u16(0)];
    parts.push(new Uint8Array([...u32(0x04034b50), ...head]), name, f.data);
    central.push(new Uint8Array([...u32(0x02014b50), ...u16(20), ...head, ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(offset)]), name);
    offset += 30 + name.length + size;
  });
  const cdSize = central.reduce((s, p)=>s + p.length, 0);
  return new Blob([...parts, ...central, new Uint8Array([...u32(0x06054b50), ...u16(0), ...u16(0), ...u16(files.length), ...u16(files.length), ...u32(cdSize), ...u32(offset), ...u16(0)])],
    { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
function xmlEsc(s){ return String(s).replace(/[&<>"]/g, c=>({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' }[c])).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, ''); }
function colName(i){ let s = ''; for(i++; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + (i - 1) % 26) + s; return s; }
// rows: array ของ array (ตัวเลข = เซลล์ตัวเลข, อื่นๆ = ข้อความ) · แถวแรกตัวหนา
function downloadXlsx(filename, sheetName, rows, colWidths){
  const enc = new TextEncoder();
  const sheetRows = rows.map((r, ri)=>`<row r="${ri + 1}">${r.map((v, ci)=>{
    const ref = colName(ci) + (ri + 1), s = ri === 0 ? ' s="1"' : '';
    if(v === null || v === undefined || v === '') return '';
    return typeof v === 'number' && isFinite(v) ? `<c r="${ref}"${s}><v>${v}</v></c>` : `<c r="${ref}" t="inlineStr"${s}><is><t xml:space="preserve">${xmlEsc(v)}</t></is></c>`;
  }).join('')}</row>`).join('');
  const cols = colWidths ? `<cols>${colWidths.map((w, i)=>`<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>` : '';
  const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const files = {
    '[Content_Types].xml': X + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>',
    '_rels/.rels': X + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    'xl/workbook.xml': X + `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${xmlEsc(String(sheetName).slice(0, 31))}" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': X + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>',
    'xl/styles.xml': X + '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2"><xf/><xf fontId="1" applyFont="1"/></cellXfs></styleSheet>',
    'xl/worksheets/sheet1.xml': X + `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${cols}<sheetData>${sheetRows}</sheetData></worksheet>`,
  };
  const blob = zipStore(Object.keys(files).map(name=>({ name, data: enc.encode(files[name]) })));
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(()=>URL.revokeObjectURL(a.href), 2000);
}

async function unzipEntries(buf){
  const dv = new DataView(buf), bytes = new Uint8Array(buf), dec = new TextDecoder();
  let eocd = -1;
  for(let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) if(dv.getUint32(i, true) === 0x06054b50){ eocd = i; break; }
  if(eocd < 0) throw new Error('ไม่ใช่ไฟล์ .xlsx');
  const count = dv.getUint16(eocd + 10, true);
  let p = dv.getUint32(eocd + 16, true);
  const out = {};
  for(let n = 0; n < count; n++){
    if(dv.getUint32(p, true) !== 0x02014b50) break;
    const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true);
    const nlen = dv.getUint16(p + 28, true), xlen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true), loff = dv.getUint32(p + 42, true);
    const name = dec.decode(bytes.subarray(p + 46, p + 46 + nlen));
    out[name] = { method, start: loff + 30 + dv.getUint16(loff + 26, true) + dv.getUint16(loff + 28, true), csize };
    p += 46 + nlen + xlen + clen;
  }
  return async name=>{
    const e = out[name];
    if(!e) return null;
    const raw = bytes.subarray(e.start, e.start + e.csize);
    if(e.method === 0) return dec.decode(raw);
    if(e.method !== 8 || typeof DecompressionStream === 'undefined') throw new Error('เปิดไฟล์นี้ไม่ได้ (เบราว์เซอร์เก่า)');
    const s = new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return await new Response(s).text();
  };
}
// อ่าน sheet แรกของไฟล์ .xlsx -> [[ค่า, ...], ...]
async function readXlsxRows(file){
  const get = await unzipEntries(await file.arrayBuffer());
  const P = s => new DOMParser().parseFromString(s, 'application/xml');
  const textOf = el => [...el.getElementsByTagName('t')].map(t=>t.textContent).join('');
  const ss = await get('xl/sharedStrings.xml');
  const shared = ss ? [...P(ss).getElementsByTagName('si')].map(textOf) : [];
  // sheet แรกตามลำดับใน workbook
  let path = 'xl/worksheets/sheet1.xml';
  const wb = await get('xl/workbook.xml'), rels = await get('xl/_rels/workbook.xml.rels');
  if(wb && rels){
    const first = P(wb).getElementsByTagName('sheet')[0];
    const rid = first && (first.getAttribute('r:id') || first.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id'));
    const rel = rid && [...P(rels).getElementsByTagName('Relationship')].find(r=>r.getAttribute('Id') === rid);
    if(rel){ const t = rel.getAttribute('Target').replace(/^\//, ''); path = t.startsWith('xl/') ? t : 'xl/' + t; }
  }
  const sheet = await get(path);
  if(!sheet) throw new Error('ไม่พบชีตในไฟล์');
  const colIdx = ref => { const m = /^([A-Z]+)/.exec(ref || ''); let n = 0; if(m) for(const ch of m[1]) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };
  return [...P(sheet).getElementsByTagName('row')].map(row=>{
    const out = [];
    [...row.getElementsByTagName('c')].forEach((c, i)=>{
      const t = c.getAttribute('t'), v = c.getElementsByTagName('v')[0];
      const idx = c.getAttribute('r') ? colIdx(c.getAttribute('r')) : i;
      let val = '';
      if(t === 's') val = shared[+(v && v.textContent)] || '';
      else if(t === 'inlineStr') val = textOf(c);
      else if(t === 'str' || t === 'b' || t === 'e') val = v ? v.textContent : '';
      else val = v ? Number(v.textContent) : '';
      out[idx] = val;
    });
    return Array.from(out, x=>x === undefined ? '' : x);
  });
}
// CSV (เผื่อ export จาก Google Sheets เป็น .csv)
function parseCsv(text){
  const rows = []; let row = [], cur = '', q = false;
  text = text.replace(/^﻿/, '');
  for(let i = 0; i < text.length; i++){
    const ch = text[i];
    if(q){ if(ch === '"'){ if(text[i + 1] === '"'){ cur += '"'; i++; } else q = false; } else cur += ch; }
    else if(ch === '"') q = true;
    else if(ch === ','){ row.push(cur); cur = ''; }
    else if(ch === '\n' || ch === '\r'){ if(ch === '\r' && text[i + 1] === '\n') i++; row.push(cur); rows.push(row); row = []; cur = ''; }
    else cur += ch;
  }
  if(cur !== '' || row.length){ row.push(cur); rows.push(row); }
  return rows;
}
async function readSheetFile(file){
  return /\.csv$/i.test(file.name) ? parseCsv(await file.text()) : readXlsxRows(file);
}
