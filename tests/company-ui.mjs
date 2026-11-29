// Giao diện thông tin công ty theo giấy phép HAK: trường bị khóa, thẻ Giấy phép, cảnh báo sắp hết hạn, nút cấp lại.
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright-core');
const { start } = require('../tools/dev-server.js');

const NOW = Math.floor(Date.now() / 1000);
const lic = { company: { ten: 'Công ty Giấy Phép', ma_so_thue: '4300999999', dia_chi: '9 Phan Đình Phùng', dien_thoai: '0255 111 222' }, expiresAt: NOW + 86400 * 9, daysLeft: 9 };
const srv = await start({ port: 0, licenseCompany: () => lic.company, licenseInfo: () => lic });
const port = srv.server.address().port;
const errors = []; const check = (ok, msg) => { if (!ok) errors.push(msg); };
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
await page.addInitScript(() => {
  window.__renewed = 0;
  window.vcApi = {
    isElectron: false,
    invoke: async (ch, args) => (await fetch('/api/' + ch, { method: 'POST', body: JSON.stringify(args || {}) })).json(),
    license: { renew: async () => { window.__renewed++; return { ok: true }; } },
  };
});
await page.goto(`http://127.0.0.1:${port}/`);
await page.waitForSelector('#sidebar .nav-item');
check((await page.textContent('#sidebar [data-company]')) === 'Công ty Giấy Phép', 'thanh bên hiện tên công ty theo giấy phép');
check((await page.textContent('#sidebar .lic-warn')).includes('còn 9 ngày'), 'cảnh báo giấy phép sắp hết hạn (≤ 14 ngày)');

await page.click('[data-nav=settings]');
await page.getByRole('tab', { name: 'Thông tin công ty' }).click();
await page.waitForSelector('[data-license-card]');
const card = await page.textContent('[data-license-card]');
check(card.includes('Công ty Giấy Phép') && card.includes('còn 9 ngày'), 'thẻ giấy phép hiện công ty và số ngày còn lại');
const locked = page.locator('input[data-locked="1"]');
check(await locked.count() === 4, '4 trường công ty bị khóa');
for (let i = 0; i < 4; i++) check(await locked.nth(i).getAttribute('readonly') !== null, 'trường khóa phải readonly');
const values = await locked.evaluateAll((els) => els.map((e) => e.value));
check(values.join('|') === 'Công ty Giấy Phép|4300999999|9 Phan Đình Phùng|0255 111 222', 'giá trị khóa lấy từ giấy phép: ' + values.join('|'));
check(await page.locator('input[placeholder="Giám đốc"]').isEditable(), 'chức danh vẫn sửa được');
check(await page.locator('input[placeholder="Giám đốc"]').getAttribute('readonly') === null, 'chức danh không bị khóa');
await page.fill('input[placeholder="Giám đốc"]', 'Tổng giám đốc');
await page.click('[data-act=save-company]');
await page.waitForTimeout(400);
const saved = await page.evaluate(async () => (await window.vcApi.invoke('settings.all', {})).data.company);
check(saved.chuc_vu === 'Tổng giám đốc' && saved.ten === 'Công ty Giấy Phép', 'lưu trường người ký, công ty vẫn theo giấy phép');
await page.screenshot({ path: process.env.COMPANY_SCREENSHOT || '/tmp/company.png' });

await page.click('[data-act=renew-license]');
await page.waitForTimeout(400);
check(await page.evaluate(() => window.__renewed) === 1, 'nút cấp lại gọi kênh license.renew');

// đổi công ty (HAK cấp lại) → app đọc công ty mới sau khi làm mới thông tin
lic.company = { ten: 'Công ty Mới', ma_so_thue: '1', dia_chi: 'Mới', dien_thoai: '2' }; lic.daysLeft = 80; lic.expiresAt = NOW + 86400 * 80;
await page.reload(); await page.waitForSelector('#sidebar [data-company]');
check((await page.textContent('#sidebar [data-company]')) === 'Công ty Mới', 'công ty mới sau khi cấp lại');
check(await page.locator('#sidebar .lic-warn').count() === 0, 'hết cảnh báo khi còn > 14 ngày');

await browser.close(); srv.close();
if (errors.length) { console.error('Company UI FAIL:\n' + errors.join('\n')); process.exit(1); }
console.log('Company UI OK');
