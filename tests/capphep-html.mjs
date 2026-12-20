// Kiểm thử HTML cấp phép CHUẨN (docs/hak-capphep/HAK-CapPhep-MoiApp.html, bản sao ghim của bản gốc trong HAK_BAOCAONGAY) trong Chromium thật với KHÓA THỬ → bộ xác minh của app.
//   node tests/capphep-html.mjs      (cần Chromium: CHROMIUM_PATH hoặc /opt/pw-browsers/chromium)
import { createRequire } from 'module';
import path from 'path';
import fs from 'fs';
import assert from 'assert';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright-core');
const L = require('../src/licensing');
const { parseCompany } = require('../src/licensing/company');
const HTML = path.resolve('docs/hak-capphep/HAK-CapPhep-MoiApp.html');
const machine = L.fingerprint(() => ({ machine: 'G', serial: 'S' }));
async function issue(product, company) {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, channel: process.env.CHROMIUM_PATH ? undefined : 'chromium', args: ['--no-sandbox'] });
  try {
    const ctx = await browser.newContext({ acceptDownloads: true }); const page = await ctx.newPage();
    await page.goto('file://' + HTML);
    await page.evaluate(() => { document.getElementById('issuerDetails').open = true; });
    await page.fill('#newIssuerPassword', 'mat-khau-thu-nghiem-1'); await page.fill('#repeatIssuerPassword', 'mat-khau-thu-nghiem-1');
    const d0 = page.waitForEvent('download'); await page.click('#initializeIssuer button'); await d0;
    const x = await page.evaluate(() => JSON.parse(localStorage.getItem('hak-ed25519-issuer-v1')).publicKey.x);
    const session = L.newSession(machine, product);
    await page.fill('#requestCode', session.wire);
    await page.evaluate(() => { document.getElementById('companyDetails').open = true; });
    for (const [k, v] of Object.entries(company)) await page.fill('#' + k, v);
    const dl = page.waitForEvent('download', { timeout: 6000 }).catch(() => null);
    await page.click('#issueForm button[type=submit]');
    const d = await dl; const status = await page.textContent('#issueStatus');
    const file = d ? fs.readFileSync(await d.path()) : null; const reply = file ? await page.inputValue('#replyCode') : null;
    return { x, session, file, reply, status };
  } finally { await browser.close(); }
}
(async () => {
  const OK = { TenCty: 'Công ty Mới App', DiaChi: '5 Hùng Vương', MST: '4300555666', SDT: '0255 3 888 888' };
  let r = await issue('com.hakgroup.vccost', OK);
  assert(r.file, r.status); assert(r.status.includes('Công ty Mới App') && r.status.includes('MST 4300555666') && /hết hạn \d/.test(r.status), 'thông báo cấp: ' + r.status);
  console.log('1 OK VC Cost không Nhà máy →', r.status.slice(0, 95));
  L.verifyResponse(r.reply, r.x, r.session); const o = L.openSetup(r.file, r.x, r.session, machine, { now: Math.floor(Date.now() / 1000) + 5 });
  console.log('  app đọc:', JSON.stringify(parseCompany(o.config)));
  for (const miss of ['TenCty', 'DiaChi', 'MST', 'SDT']) { r = await issue('com.hakgroup.vccost', { ...OK, [miss]: '' }); assert(!r.file, 'phải chặn thiếu ' + miss); }
  console.log('2 OK thiếu Tên/Địa chỉ/MST/SĐT đều bị chặn');
  for (const bad of ['abc xyz', '12345', '0255']) { r = await issue('com.hakgroup.vccost', { ...OK, SDT: bad }); assert(!r.file && /ít nhất 8 chữ số/.test(r.status), 'SĐT xấu phải chặn: ' + bad + ' → ' + r.status); }
  for (const good of ['0255 3 888 888', '+84 255 3888888', '(0255) 3.888.888 - 3.888.889']) { r = await issue('com.hakgroup.vccost', { ...OK, SDT: good }); assert(r.file, 'SĐT tốt phải cấp: ' + good + ' → ' + r.status); }
  console.log('3 OK SĐT: chặn abc/12345/0255; cho phép 0255 3 888 888, +84…, nhiều số');
  r = await issue('com.hakgroup.vccost', { ...OK, MST: '12345' }); assert(!r.file); r = await issue('com.hakgroup.vccost', { ...OK, MST: '0401447476001' });
  const o2 = L.openSetup(r.file, r.x, r.session, machine, { now: Math.floor(Date.now() / 1000) + 5 }); assert.equal(o2.config.MST, '0401447476-001'); console.log('4 OK MST sai bị chặn, 13 số liền → 0401447476-001');
  const full = { ...OK, DiaChiThuMua: 'x', MaHS: '4401220090', PhieuCan: 'https://docs.google.com/spreadsheets/d/e/2PACX-a/pub?output=csv', DNTT: 'https://docs.google.com/spreadsheets/d/e/2PACX-a/pub?output=csv' };
  r = await issue('com.hakgroup.baocaongay', full); assert(r.file, r.status);
  r = await issue('com.hakgroup.baocaongay', { ...full, MaHS: '' }); assert(!r.file && /Mã HS/.test(r.status)); r = await issue('com.hakgroup.baocaongay', { ...full, PhieuCan: '' }); assert(!r.file);
  r = await issue('com.hakgroup.baocaongay', { ...full, NhaMay: 'Nhà máy A' }); assert(r.file);
  console.log('5 OK Báo cáo ngày: cấp đủ/không Nhà máy; thiếu Mã HS hoặc Phiếu cân bị chặn');
  r = await issue('com.hakgroup.xuathang', { ...OK, MaHS: '4401220090' }); assert(r.file, r.status); r = await issue('com.hakgroup.xuathang', OK); assert(!r.file && /Mã HS/.test(r.status));
  console.log('6 OK Quản lý xuất hàng: cần Mã HS, không cần Nhà máy');
})().then(() => console.log('HAK-CapPhep chuẩn OK')).catch((e) => { console.error('FAIL', e.message); process.exit(1); });
