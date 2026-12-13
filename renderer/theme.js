'use strict';
// Cửa sổ phụ (kích hoạt, chọn công ty) theo cùng chế độ sáng/tối người dùng đã chọn ở cửa sổ chính (khóa "vc.theme"; mặc định theo hệ thống).
(() => {
  let pref = 'auto';
  try { pref = localStorage.getItem('vc.theme') || 'auto'; } catch (e) { /* không đọc được: theo hệ thống */ }
  const dark = pref === 'dark' || (pref !== 'light' && !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches));
  document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
})();
