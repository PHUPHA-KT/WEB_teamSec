// ===== โหมดมืด/สว่าง (บันทึกเฉพาะเครื่องผู้ใช้ ไม่แชร์) =====
function applyTheme(mode){
  const dark = mode === 'dark';
  document.body.classList.toggle('dark', dark);
  const btn = document.getElementById('themeBtn');
  if(btn) btn.textContent = dark ? '☀️ สว่าง' : '🌙 มืด';
}
async function toggleTheme(){
  const dark = !document.body.classList.contains('dark');
  const mode = dark ? 'dark' : 'light';
  applyTheme(mode);
  try{ await window.storage.set('theme', mode, false); }catch(e){}
}
async function loadTheme(){
  let mode = 'light';
  try{
    const t = await window.storage.get('theme', false);
    if(t && t.value) mode = t.value;
  }catch(e){}
  applyTheme(mode);
}

function showToast(msg){  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  setTimeout(()=>t.classList.remove('show'), 1800);
}

// กล่องยืนยันที่สร้างเอง (แทน confirm ของเบราว์เซอร์ ซึ่งถูกบล็อกใน sandbox)
function uiConfirm(message, title){
  return new Promise(resolve=>{
    const back = document.getElementById('modalConfirm');
    document.getElementById('confirmTitle').textContent = title || 'ยืนยัน';
    document.getElementById('confirmMsg').textContent = message || '';
    const okBtn = document.getElementById('confirmOk');
    const cancelBtn = document.getElementById('confirmCancel');
    function cleanup(result){
      back.classList.remove('show');
      okBtn.removeEventListener('click', onOk);
      cancelBtn.removeEventListener('click', onCancel);
      resolve(result);
    }
    function onOk(){ cleanup(true); }
    function onCancel(){ cleanup(false); }
    okBtn.addEventListener('click', onOk);
    cancelBtn.addEventListener('click', onCancel);
    back.classList.add('show');
  });
}

// กล่องกรอกข้อความที่สร้างเอง (แทน prompt ของเบราว์เซอร์)
// คืน string (อาจว่าง '') เมื่อกดตกลง, null เมื่อยกเลิก — opts:{value, placeholder}
function uiPrompt(message, opts){
  opts = opts || {};
  return new Promise(resolve=>{
    const back = document.getElementById('modalPrompt');
    document.getElementById('promptTitle').textContent = message || 'กรอกข้อมูล';
    const input = document.getElementById('promptInput');
    input.value = opts.value || '';
    input.placeholder = opts.placeholder || '';
    const okBtn = document.getElementById('promptOk');
    const cancelBtn = document.getElementById('promptCancel');
    function cleanup(result){
      back.classList.remove('show');
      okBtn.removeEventListener('click', onOk);
      cancelBtn.removeEventListener('click', onCancel);
      input.removeEventListener('keydown', onKey);
      resolve(result);
    }
    function onOk(){ cleanup(input.value.trim()); }
    function onCancel(){ cleanup(null); }
    function onKey(e){ if(e.key==='Enter') onOk(); if(e.key==='Escape') onCancel(); }
    okBtn.addEventListener('click', onOk);
    cancelBtn.addEventListener('click', onCancel);
    input.addEventListener('keydown', onKey);
    back.classList.add('show');
    setTimeout(()=>{ input.focus(); input.select(); }, 50);
  });
}

// อ่านข้อมูลไม่สำเร็จตอนเปิดหน้า — แสดงข้อความ ไม่แตะข้อมูลใดๆ
