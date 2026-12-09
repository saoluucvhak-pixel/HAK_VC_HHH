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
  app.price.createVersion({
    tuyen_id: route, tu_ngay: '2026-01-01', phuong_thuc: 'DIEU_CHINH_DAU', don_gia_goc: 116700, vat_percent: 8,
    gia_dau_co_so: 21345.55, gia_dau_ap_dung: 21345.55, khoang_cach_km: 100,
    dinh_muc_dau: 35.5, khoi_luong_binh_quan: 19.25,
  });
  app.db.run("INSERT INTO gia_dau(ngay, loai_dau, gia) VALUES ('2026-01-02', 'DO 0,05S-II', 22500500)");
  app.price.createFuelPeriod({ ma_ky: 'DAU-QA', tu_ngay_tham_chieu: '2026-01-02', den_ngay_tham_chieu: '2026-01-02', ngay_ap_dung: '2026-01-03' });
  const lock = app.db.run("INSERT INTO chot_ky(ma, loai, trang_thai) VALUES ('CHOT-QA', 'KY', 'DA_CHOT')").id;
  const ticket = app.db.run(`INSERT INTO phieu_can(so_phieu, ngay_gio_can_1, bien_so_goc, bien_so, bien_so_chuan,
    kl_hang_kg, noi_xuat_goc, business_key, strong_key, fingerprint, chot_ky_id, tai_xe)
    VALUES ('00007', '2026-01-02T08:00:00', '92H-00903', '92H-00903', '92H00903', 19250,
    'Kho QA', 'qa-ticket', 'qa-strong', 'qa-fingerprint', ?, 'Lái thử QA')`, [lock]).id;

  const executablePath = process.env.CHROMIUM_PATH;
  browser = await chromium.launch({ ...(executablePath ? { executablePath } : { channel: 'chromium' }), args: ['--no-sandbox'] });
  const page = await browser.newPage();
  page.setDefaultTimeout(10000);
  const errors = [];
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
  assert.equal(await nativeValue(average), '19,25');
  assert.equal(await nativeValue(modal.getByLabel('Định mức dầu (L/100km)')), '35,5');
  assert.equal(await nativeValue(modal.getByLabel('Giá dầu áp dụng (đ/lít)')), '21.345,55');
  await page.waitForFunction(() => [...document.querySelectorAll('.modal input:disabled')].some((el) => Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').get.call(el) === '116.700'));
  await modal.getByLabel('Áp dụng từ ngày').fill('2026-01-04');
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

  await navigate('fuel');
  await page.getByRole('button', { name: 'Xem trước & duyệt', exact: true }).click();
  await modal.getByText(/= 35,50L/).waitFor();
  await modal.getByRole('button', { name: 'Đóng', exact: true }).click();

  await navigate('tickets');
  await page.getByRole('row').filter({ hasText: 'Lái thử QA' }).waitFor();
  await page.evaluate((id) => App.explainTicket(id), ticket);
  await modal.getByRole('heading', { name: /phiếu 00007/ }).waitFor();
  assert.equal(await modal.getByRole('button', { name: 'Xóa phiếu này', exact: true }).count(), 0);
  assert.equal(await modal.getByRole('button', { name: /Sửa phiếu/ }).count(), 0);
  assert.deepEqual(errors, []);
  console.log('PASS Chromium: giá thập phân, giá dầu, tài xế và phiếu đã chốt.');
} finally {
  if (browser) await browser.close();
  srv.close();
  fs.rmSync(srv.dir, { recursive: true, force: true });
}
