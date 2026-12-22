import assert from 'node:assert/strict';
import fs from 'node:fs';
import { chromium } from 'playwright-core';
import devServer from '../tools/dev-server.js';

const srv = await devServer.start({ port: 0 });
let browser;
try {
  const app = srv.rt.app;
  const from = app.db.run("INSERT INTO dia_diem(ma, ten) VALUES ('X-UI', 'Kho QA')").id;
  const to = app.db.run("INSERT INTO dia_diem(ma, ten) VALUES ('D-UI', 'Bến QA')").id;
  const route = app.db.run("INSERT INTO tuyen_van_chuyen(ma_tuyen, noi_xuat_id, noi_den_id) VALUES ('QA-UI', ?, ?)", [from, to]).id;
  const unpricedRoute = app.db.run("INSERT INTO tuyen_van_chuyen(ma_tuyen, noi_xuat_id, noi_den_id) VALUES ('QA-NO-PRICE', ?, ?)", [to, from]).id;
  const carrier = app.db.run("INSERT INTO don_vi_van_chuyen(ma, ten) VALUES ('QA', 'Nhà xe QA')").id;
  app.price.createVersion({
    tuyen_id: route, tu_ngay: '2026-01-01', phuong_thuc: 'DIEU_CHINH_DAU', don_gia_goc: 116700, vat_percent: 8,
    gia_dau_co_so: 21345.55, gia_dau_ap_dung: 21345.55, khoang_cach_km: 100,
    dinh_muc_dau: 35.5, khoi_luong_binh_quan: 19.25,
  });
  app.db.run("INSERT INTO gia_dau(ngay, loai_dau, gia) VALUES ('2026-01-02', 'DO 0,05S-II', 22500500)");
  app.price.createFuelPeriod({ ma_ky: 'DAU-QA', tu_ngay_tham_chieu: '2026-01-02', den_ngay_tham_chieu: '2026-01-02', ngay_ap_dung: '2026-01-03' });
  const lock = app.db.run("INSERT INTO chot_ky(ma, loai, trang_thai) VALUES ('CHOT-QA', 'KY', 'DA_CHOT')").id;
  app.db.run(`INSERT INTO phieu_can(so_phieu, ngay_gio_can_1, bien_so_goc, bien_so, bien_so_chuan,
    kl_hang_kg, noi_xuat_goc, business_key, strong_key, fingerprint, chot_ky_id, tai_xe)
    VALUES ('00007', '2026-01-02T08:00:00', '92H-00903', '92H-00903', '92H00903', 19250,
    'Kho QA', 'qa-ticket', 'qa-strong', 'qa-fingerprint', ?, 'Lái thử QA')`, [lock]);

  const executablePath = process.env.CHROMIUM_PATH;
  browser = await chromium.launch({ ...(executablePath ? { executablePath } : { channel: 'chromium' }), args: ['--no-sandbox'] });
  const page = await browser.newPage();
  page.setDefaultTimeout(10000);
  const errors = [];
  const requests = [];
  page.on('request', (request) => { if (request.url().includes('/api/')) requests.push(request); });
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('http://127.0.0.1:' + srv.server.address().port);
  const navigate = (id) => page.locator(`[data-nav="${id}"]`).click();
  const modal = page.locator('.modal').last();
  const nativeValue = (locator) => locator.evaluate((el) => Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').get.call(el));
  const getMethod = (name) => (response) => response.url().endsWith('/api/' + name);
  const fillDecimal = (input, value) => input.evaluate((el, text) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, text);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }, value);

  await navigate('prices');
  await page.getByRole('button', { name: '+ Phiên bản giá mới', exact: true }).click();
  const average = modal.getByLabel('KL bình quân (tấn/chuyến)');
  const routeSelect = modal.locator('select').first();
  const carrierSelect = modal.locator('select').nth(1);
  const basePrice = modal.getByLabel('Đơn giá gốc (đ/tấn)');
  const vat = modal.getByLabel('VAT (%)');
  const effective = modal.getByLabel('Áp dụng từ ngày');
  await routeSelect.selectOption(String(route));
  await effective.fill('2026-01-04');
  assert.equal(await nativeValue(average), '19,25');
  assert.equal(await nativeValue(modal.getByLabel('Định mức dầu (L/100km)')), '35,5');
  assert.equal(await nativeValue(modal.getByLabel('Giá dầu áp dụng (đ/lít)')), '21.345,55');
  await page.waitForFunction(() => [...document.querySelectorAll('.modal input:disabled')].some((el) => Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').get.call(el) === '116.700'));
  await routeSelect.selectOption(String(unpricedRoute));
  assert.equal(await nativeValue(basePrice), '');
  assert.equal(await nativeValue(vat), '');
  assert.equal(await nativeValue(average), '');
  assert.equal(await nativeValue(modal.getByLabel('Đơn giá áp dụng (tự tính)')), '');
  await fillDecimal(basePrice, '100.000');
  await modal.getByRole('button', { name: 'Tạo', exact: true }).click();
  await page.getByText('Cần nhập VAT cho bảng giá đầu tiên.', { exact: true }).waitFor();
  await routeSelect.selectOption(String(route));
  await carrierSelect.selectOption(String(carrier));
  assert.equal(await nativeValue(basePrice), '');
  assert.equal(await nativeValue(vat), '');
  await carrierSelect.selectOption('');
  await effective.fill('2025-12-31');
  assert.equal(await nativeValue(basePrice), '');
  await effective.fill('2026-01-04');
  assert.equal(await nativeValue(basePrice), '116.700');
  await fillDecimal(vat, '120');
  await modal.getByRole('button', { name: 'Tạo', exact: true }).click();
  await page.getByText('VAT phải trong khoảng 0–100%.', { exact: true }).waitFor();
  await fillDecimal(vat, '8');
  await fillDecimal(average, '-');
  await modal.getByRole('button', { name: 'Tạo', exact: true }).click();
  await page.getByText('KL bình quân (tấn/chuyến): nhập số hợp lệ.', { exact: true }).waitFor();
  assert.equal(await average.evaluate((el) => el === document.activeElement), true);
  await fillDecimal(average, '19,25');
  const added = page.waitForResponse(getMethod('price.createVersion'));
  await modal.getByRole('button', { name: 'Tạo', exact: true }).click();
  const response = await added;
  const payload = response.request().postDataJSON();
  assert.deepEqual([payload.khoi_luong_binh_quan, payload.dinh_muc_dau, payload.gia_dau_ap_dung], [19.25, 35.5, 21345.55]);
  assert.equal((await response.json()).ok, true);
  await modal.waitFor({ state: 'hidden' });

  await navigate('pricecalc');
  const fuel = page.getByLabel('Giá dầu áp dụng (đ/lít)', { exact: false });
  await fillDecimal(fuel, '-');
  await page.getByRole('button', { name: 'Tính', exact: true }).click();
  await page.getByText('Giá dầu áp dụng (đ/lít): nhập số lớn hơn 0.', { exact: true }).waitFor();
  await fillDecimal(fuel, '22.500,5');
  const sheet = page.waitForResponse(getMethod('price.sheet'));
  await page.getByRole('button', { name: 'Tính', exact: true }).click();
  const sheetResponse = await sheet;
  assert.equal(sheetResponse.request().postDataJSON().gia_dau, 22500.5);
  assert.equal((await sheetResponse.json()).ok, true);

  const applying = page.getByRole('button', { name: 'Áp dụng thành bảng giá mới', exact: true });
  await fillDecimal(fuel, '0');
  await applying.click();
  await page.getByText('Giá dầu áp dụng (đ/lít): nhập số lớn hơn 0.', { exact: true }).last().waitFor();
  assert.equal(await modal.count(), 0);
  await fillDecimal(fuel, '22.500,5');
  await applying.click();
  await modal.locator('input[type=date]').fill('2026-01-06');
  const preview = page.waitForResponse(getMethod('price.previewApply'));
  await modal.getByRole('button', { name: 'Áp dụng', exact: true }).click();
  const applyPreview = await preview;
  assert.equal(applyPreview.request().postDataJSON().gia_dau, 22500.5);
  const apply = page.waitForResponse(getMethod('price.applySheet'));
  await modal.getByRole('button', { name: 'Xác nhận tạo 1 bảng giá', exact: true }).click();
  const applied = await apply;
  assert.equal(applied.request().postDataJSON().gia_dau, 22500.5);
  assert.equal((await applied.json()).ok, true);
  await page.keyboard.press('Escape');

  await navigate('fuel');
  await page.getByRole('button', { name: 'Xem trước & duyệt', exact: true }).click();
  await modal.getByText(/= 35,50L/).waitFor();
  await modal.getByRole('button', { name: 'Đóng', exact: true }).click();

  await navigate('tickets');
  await page.getByRole('row').filter({ hasText: 'Lái thử QA' }).click();
  await modal.getByRole('heading', { name: /phiếu 00007/ }).waitFor();
  assert.equal(await modal.getByRole('button', { name: 'Xóa phiếu này', exact: true }).count(), 0);
  assert.equal(await modal.getByRole('button', { name: /Sửa phiếu/ }).count(), 0);
  await modal.getByRole('button', { name: 'Đóng', exact: true }).click();

  await navigate('settings');
  for (const [group, label, action, message] of [
    ['Tính cước & bảng kê', 'Thành tiền mỗi dòng — số chữ số', 'save-rounding', 'Chữ số thành tiền'],
    ['Phiếu cân & duyệt', 'Tối thiểu (kg)', 'save-kl', 'Khối lượng tối thiểu'],
    ['Phiếu cân & duyệt', 'Hai chuyến liên tiếp cách nhau tối thiểu (phút)', 'save-time-anomaly', 'Khoảng cách giữa hai chuyến'],
  ]) {
    await page.getByRole('tab', { name: group, exact: true }).click();
    const input = page.getByLabel(label, { exact: true });
    await fillDecimal(input, '-');
    await page.locator(`[data-act="${action}"]`).click();
    await page.getByText(`${message}: nhập số hợp lệ.`, { exact: true }).waitFor();
    assert.equal(await input.evaluate((el) => el === document.activeElement), true);
  }
  assert.equal(requests.filter((request) => request.url().endsWith('/api/settings.set')).length, 0);

  await navigate('reconcile');
  await page.getByRole('button', { name: '+ Đối chiếu mới', exact: true }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: /Chọn file/ }).click();
  await (await chooser).setFiles({
    name: 'doi-chieu.csv', mimeType: 'text/csv',
    buffer: Buffer.from('Số phiếu,Biển số,Ngày cân,Khối lượng\n00007,92H-00903,02/01/2026,19250\n'),
  });
  const tolerance = page.getByLabel('Dung sai KL (kg)', { exact: true });
  await fillDecimal(tolerance, '-1');
  await page.getByRole('button', { name: 'Chạy đối chiếu', exact: true }).click();
  await page.getByText('Dung sai khối lượng phải là số không âm.', { exact: true }).waitFor();
  assert.equal(requests.filter((request) => request.url().endsWith('/api/recon.run')).length, 0);
  assert.deepEqual(errors, []);
  console.log('PASS Chromium: giá, dầu, tài xế, phiếu đã chốt, cài đặt và đối chiếu.');
} finally {
  if (browser) await browser.close();
  srv.close();
  fs.rmSync(srv.dir, { recursive: true, force: true });
}
