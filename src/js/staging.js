// ===== เว็บทดลอง: ทุก key เก็บแยกเป็น stg_<key> — แตะข้อมูลเว็บหลักไม่ได้ =====
const STAGING_KEY_PREFIX = 'stg_';
(function(){
  const st = window.storage;
  const get = st.get.bind(st), set = st.set.bind(st), sub = st.subscribe && st.subscribe.bind(st);
  st.get = (key, shared) => get(STAGING_KEY_PREFIX + key, shared);
  st.set = (key, value, shared) => set(STAGING_KEY_PREFIX + key, value, shared);
  if(sub) st.subscribe = (key, shared, cb) => sub(STAGING_KEY_PREFIX + key, shared, cb);
  if(st.setIfUnchanged){ const siu = st.setIfUnchanged.bind(st); st.setIfUnchanged = (key, value, shared) => siu(STAGING_KEY_PREFIX + key, value, shared); }
  const bar = document.createElement('div');
  bar.className = 'staging-bar';
  bar.textContent = '🧪 เว็บทดลอง — ข้อมูลแยกจากเว็บหลัก แก้อะไรที่นี่ไม่กระทบงานจริง';
  document.body.prepend(bar);
  document.title = '🧪 ' + document.title;
})();
