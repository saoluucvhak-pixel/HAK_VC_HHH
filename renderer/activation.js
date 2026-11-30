'use strict';
(async () => {
  const $ = (id) => document.getElementById(id);
  const status = (text, ok) => { $('status').textContent = text; $('status').classList.toggle('ok', !!ok); };
  const api = window.licenseApi;
  const info = await api.info();
  document.title = 'Kích hoạt ' + info.productName;
  $('appName').textContent = info.productName;
  $('request').value = info.request;
  if (info.reason) status(info.reason);
  if (info.expect) $('subtitle').textContent = 'Cấp lại giấy phép cho ' + info.expect.ten + ' (MST ' + info.expect.mst + '): HAK cấp mã và file đúng công ty này. Giữ cửa sổ này mở trong lúc chờ HAK phản hồi.';
  else if (info.renew) $('subtitle').textContent = 'Cập nhật giấy phép ' + info.productName + ': HAK cấp lại mã và file khi đổi công ty hoặc gia hạn. Giấy phép đang dùng giữ nguyên cho tới khi nạp xong. Giữ cửa sổ này mở trong lúc chờ HAK phản hồi.';
  if (info.mode === 'new') $('subtitle').textContent = 'Cài mới ' + info.productName + ': thông tin công ty lấy đúng theo giấy phép HAK. Mỗi lần cài cần HAK phê duyệt lại. Giữ cửa sổ này mở trong lúc chờ HAK phản hồi.';
  else if (info.mode === 'update') $('subtitle').textContent = 'Cập nhật ' + info.productName + ' (giữ dữ liệu): giấy phép phải cùng mã số thuế với dữ liệu hiện có. Giữ cửa sổ này mở trong lúc chờ HAK phản hồi.';
  else if (info.install) $('subtitle').textContent = 'Cài ' + info.productName + ': mỗi lần cài cần HAK phê duyệt lại. Giữ cửa sổ này mở trong lúc chờ HAK phản hồi.';

  $('copy').addEventListener('click', async () => {
    const r = await api.copy();
    if (r.ok) status('Đã sao chép. Gửi mã yêu cầu cho người duyệt của HAK.', true);
    else { $('request').focus(); $('request').select(); status('Bộ nhớ tạm đang bận. Bấm Ctrl+C để sao chép mã.'); }
  });
  $('verify').addEventListener('click', async () => {
    $('import').disabled = true;
    const r = await api.verify($('response').value);
    if (r.ok) { $('import').disabled = false; status('Mã hợp lệ. Bấm Nạp file HAK… và chọn file .haksetup HAK gửi.', true); $('import').focus(); }
    else status(r.error);
  });
  $('import').addEventListener('click', async () => {
    $('import').disabled = true;
    const r = await api.importFile();
    if (r.ok) { status('Đã kích hoạt ' + info.productName + '.', true); return; }
    $('import').disabled = r.canceled ? false : true;
    if (!r.canceled) status(r.error);
  });
  $('close').addEventListener('click', () => api.close());
  $('response').focus();
})();
