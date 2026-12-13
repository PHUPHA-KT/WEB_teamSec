# ระบบจัดการงานคัดเรื่อง — GitHub Pages + Supabase

Live: https://phupha-kt.github.io/WEB_teamSec/

| ไฟล์ | คืออะไร |
|---|---|
| `index.html` | ตัวที่ deploy — **สร้างจาก `src/` ห้ามแก้ตรงๆ** |
| `staging/index.html` | เว็บทดลอง (`/staging/`) — สร้างจาก `src/` เหมือนกัน |
| `src/` | โค้ดต้นฉบับ (ดู "แก้โค้ด") |
| `tools/build.js` | ประกอบ `src/` เป็น `index.html` + `staging/index.html` |
| `tools/test.js` | เทสทั้งหมด + เช็คว่า build ตรงกับไฟล์ที่ commit |
| `supabase-setup.sql` | SQL สร้างตาราง + RLS + realtime (รันครั้งเดียวตอนตั้งค่า) |
| `tools/preview.js` | พรีวิวในเครื่องด้วยข้อมูลจำลอง ไม่แตะ Supabase |
| `tools/backup/` | backup อัตโนมัติรายวันด้วย GitHub Actions (repo private แยก) — ดู `tools/backup/README.md` |
| `seed-backup.json` | ข้อมูลทีม ณ วันย้ายขึ้น Supabase — backup, ไม่ขึ้น git **อย่าลบ** |

---

## ตั้งค่าครั้งแรก

### 1. Supabase

1. สมัคร https://supabase.com → New project (Free)
2. **SQL Editor** → วางทั้งไฟล์ `supabase-setup.sql` → **Run** (มี `drop policy if exists` — Supabase จะเตือน กด Run ได้ ไม่มีคำสั่งลบข้อมูล)
3. **Authentication → Providers → Email** → ปิด **Enable email signups**
4. **Authentication → Users → Add user** ทีละคน — ติ๊ก **Auto Confirm User** ไม่งั้นล็อกอินไม่ได้
5. **Project Settings → API** → copy `Project URL` + `anon public` key

### 2. ใส่คีย์

ใน `src/js/supabase-shim.js` หา 2 บรรทัดนี้ แล้วรัน `node tools/build.js` + `node tools/build.js --staging`:

```js
const SUPABASE_URL      = 'https://xxxxx.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOi...';
```

anon key เปิดเผยในหน้าเว็บได้ — RLS + login เป็นตัวกันจริง. **ห้ามใส่ `service_role` key**

### 3. GitHub Pages

push ขึ้น repo public → **Settings → Pages** → Source: `Deploy from a branch` → `main` / `/ (root)`

### 4. เช็ค

1. เปิด URL → หน้า login → ล็อกอิน → ข้อมูลขึ้น
2. แก้อะไรสักอย่าง → "บันทึกแล้ว" → refresh ยังอยู่
3. เปิด 2 เครื่อง แก้เครื่องนึง อีกเครื่องเด้ง "🔄 อัปเดตข้อมูลจากทีมแล้ว" ภายใน 1-2 วิ
4. ถ้าช้า 12 วิ = realtime ไม่ทำงาน — F12 → Console → `storage.realtimeInfo()` ดู `eventsSeen`

---

## แก้โค้ด

ต้นฉบับอยู่ใน `src/` — `index.html` กับ `staging/index.html` สร้างจากที่นี่ **แก้ไฟล์ที่สร้างแล้วตรงๆ จะโดนทับ**

| ไฟล์ | คืออะไร |
|---|---|
| `src/page.html` | โครงหน้า — บรรทัด `@@include <ไฟล์>@@` ใส่ไฟล์นั้นตรงจุดนั้น, `@@staging <ไฟล์>@@` ใส่เฉพาะเว็บทดลอง |
| `src/body.html` | HTML ของหน้า (header, แท็บ, modal ทั้งหมด) |
| `src/css/main.css` · `auth.css` · `staging.css` | สไตล์หลัก · หน้า login · แถบม่วงเว็บทดลอง |
| `src/js/supabase-shim.js` | ชั้น Supabase: login, cache, เซฟแบบเช็คเวอร์ชัน, realtime |
| `src/js/app/NN-*.js` | แอป แยกตามเรื่อง รันตามลำดับเลข (ห้ามสลับลำดับ — ตัวแปร `let`/`const` ระดับบนต้องประกาศก่อนใช้) |
| `src/js/staging.js` | เว็บทดลอง: เติม `stg_` หน้าทุก key + แถบม่วง |

หาโค้ด: ค้นชื่อฟังก์ชันใน `src/js/app/` เช่น `renderCalendar` อยู่ `37-calendar.js`, `mergeById` อยู่ `19-merge.js`

ขั้นตอน:

```bash
node tools/build.js --staging     # สร้างเว็บทดลอง
node tools/preview.js --data <backup.json>   # http://localhost:8010/staging
node tools/build.js               # พอใจแล้ว สร้างเว็บหลัก
node tools/test.js                # ต้องผ่านก่อน push ทุกครั้ง (มีเช็คว่า build ตรงกับไฟล์ที่ commit)
```

ลองฟีเจอร์ในเว็บทดลองก่อน: `node tools/build.js --freeze-live` (ล็อกเว็บหลักไว้ที่ commit ปัจจุบัน — เขียนลง `src/LIVE_COMMIT`) แล้วแก้ `src/` ได้เลย build `--staging` อย่างเดียว · พอใจแล้ว `node tools/build.js --promote` = รวมเข้าเว็บหลัก (ลบล็อก + build ทั้งสองเว็บ)

ระบบเก่า (`tools/rebuild.js` ต่อ patch ~70 ขั้นจากไฟล์ export) เลิกใช้แล้ว 13 ธ.ค. 2026 — ย้อนดูได้ที่ tag `before-restructure`

---

## หมายเหตุ

- **scope**: `global` = ข้อมูลทีม, `u:<uuid>` = ธีม/ชื่อเรา/ตัวกรอง ของแต่ละคน
- **ลบไม่ได้**: ไม่มี delete policy — ถังขยะในแอปใช้ได้ปกติ แต่แถวใน DB ลบไม่ได้ กันหายถาวร
- **กู้คืน backup**: สถานะ ทำแล้ว/ยังไม่ทำ/เลื่อน/งด กลับมาตามไฟล์เสมอ ไม่รีเซ็ตให้ (ถ้าไฟล์จากสัปดาห์อื่นจะบอกไว้ กด "รีเซ็ตสถานะ" เองได้)
- **เรื่องหลายวัน/สัปดาห์**: ติ๊กหลายวันใน modal ได้ — เก็บเป็น `days` + `statusByDay` (สถานะแยกต่อวัน) ส่วน `day` = วันแรก ไว้ให้โค้ดเก่าอ่าน. เรื่องวันเดียวไม่มี 2 field นี้ ทำงานเหมือนเดิม
- **ตอนล่าสุดที่ทำแล้ว**: `lastEp` (ตัวเลข/ข้อความ เหมือนตอนค้าง) โชว์ป้าย "ล่าสุด ตอน N" ในงานประจำ + ทุกเรื่อง — อัปเดตเองตอนกด ✕ ตอนค้าง / เคลียร์ทุกตอน (เอาตอนที่สูงกว่า) กดป้ายแก้เองได้. เปลี่ยนสถานะรายสัปดาห์ **ไม่** บวกให้เอง (ตัดสินใจแล้ว)
- **ป้ายเว็บต้นทาง**: ตัวย่อจากโดเมนของ `link` (LZ / RIDI / KKO / TT / MRB / MD …) หน้าชื่อเรื่องในงานประจำ + ทุกเรื่อง ไม่ต้องกรอกเพิ่ม — เพิ่มเว็บใหม่ที่ `SOURCE_ABBR` ใน `src/js/app/04-story-fields.js` โดเมนที่ไม่รู้จักใช้ชื่อโดเมนย่อ
- **ย้ายเรื่องเปิดใหม่ก่อนติ๊กครบ**: ปุ่ม → งานประจำ ขึ้นทุกการ์ด ถ้ายังไม่ครบ การ์ดเก็บ `promotedId` (id งานประจำ) ขึ้นป้าย "อยู่ในงานประจำแล้ว · รอ: …" แล้วลงถังขยะเองเมื่อคนสุดท้ายติ๊ก. ถ้างานประจำตัวนั้นถูกลบ ปุ่มกลับมา
- **แก้พร้อมกัน**: `mergeById` รวมแบบ 3-way ทีละช่อง (`src/js/app/19-merge.js`) — 2 คนแก้คนละช่องของเรื่องเดียวกันได้ทั้งคู่, ตอนค้าง/วัน รวมแบบเซ็ต, object รวมทีละ key, ชนช่องเดียวกัน = เครื่องที่เซฟทีหลังชนะ
- **ประวัติ**: เก็บ 30 วัน (สูงสุด 1500 รายการ) แทน 150 รายการ
- **ชื่อ 2 แบบ**: `name` = ชื่อแปล, `origName` = ต้นฉบับ (`src/js/app/04-story-fields.js`) — ไม่มีชื่อแปลใช้ต้นฉบับแทน (`displayName`), ค้นหาได้ทั้งคู่, ย้ายจากเรื่องเปิดใหม่ใส่ชื่อที่ติดรหัสลงต้นฉบับ. โหลดครั้งแรกย้ายชื่อเก่าที่เป็นอักษรเกาหลี/ญี่ปุ่น/จีนล้วนไป `origName` ให้เอง
- **วันเปลี่ยนตอน 2 ทุ่ม**: ก่อน 20:00 ยังนับเป็นเมื่อวาน — ตัวกรอง/เลยกำหนด/รีเซ็ตรายสัปดาห์ ใช้กติกาเดียวกัน (`DAY_ROLLOVER_HOUR`)
- **Free tier**: Supabase หยุด project ถ้าไม่มีคนใช้ 7 วัน — **หยุดเกิน 90 วัน = ลบถาวร**. ตั้ง backup รายวัน (`tools/backup/`) แล้วจะไม่หยุดอีก เพราะมีการล็อกอินทุกวัน
- **library**: `supabase-js` pin ที่ `@2.116.0` ไม่ใช่ `@2` — ไม่พังเองตอน library ออกเวอร์ชันใหม่. อัปเดตเมื่อพร้อม: แก้เลขใน `src/body.html` ทดสอบ login + เซฟ + realtime ก่อน push
- **ชื่อในประวัติแก้ไข**: มาจาก `user_metadata.name` ของบัญชี (ตั้งด้วย SQL ข้อ 7 ใน `supabase-setup.sql`) — ไม่ตั้ง = ใช้ชื่อจาก ⭐ หรือส่วนหน้าอีเมล. ตั้งเป็นชื่อในทีมเป๊ะ (เหนือ/บิ๊ก/ยูตะ/น๊อต) แล้ว ⭐ งานของฉัน จะตั้งให้เองตอนล็อกอิน
- **บัญชีทีม** (`src/js/app/41-ledger.js`, เก็บใน `ledger`): แทนชีต "บัญชีรายรับ" — รอบ = ตัดยอดวันที่ 25 (ค่าใช้จ่ายลงวันที่ 26 เดือนก่อน → 25), รายได้ = ส่วนต่างยอดสะสม × สัดส่วนเว็บ, หารจำนวนสมาชิก, คนออกเงินก่อนได้คืนเต็ม. ไฟล์ตัวเลขจริงอยู่ `ชีทบัญชี/` (ไม่ขึ้น git)
- **debug realtime**: Console → `storage.realtimeInfo()`

## เว็บทดลอง (staging)
- `staging/index.html` (เปิดที่ `/staging/`) เก็บข้อมูลแยกด้วย key `stg_` — แตะข้อมูลเว็บหลักไม่ได้
- `node tools/preview.js --data <backup.json>` เปิดได้ทั้ง `/` และ `/staging` storage จำลองมีเวอร์ชัน (ทดสอบเซฟชนกันได้)
- รวมเข้าเว็บหลักทุกครั้ง: backup ข้อมูลก่อน (`run-backup.ps1`) + ทำ tag `before-<ชื่อ>-merge` ไว้ย้อนกลับ
