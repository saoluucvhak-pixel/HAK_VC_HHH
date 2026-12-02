// Kiểm thử màn kích hoạt HAK (renderer/activation.html) với licenseApi giả: luồng đúng thứ tự mã → file, báo lỗi, bàn phím.
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright-core');
import path from 'path';
import { pathToFileURL } from 'url';

const errors = [];
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, channel: process.env.CHROMIUM_PATH ? undefined : 'chromium', args: ['--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 700, height: 700 } });
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
await page.addInitScript(() => {
  window.__calls = [];
  window.licenseApi = {
    info: async () => ({ productName: 'VC Cost', request: 'HAK4.MA-YEU-CAU-THU', install: location.search === '?install' }),
    copy: async () => { window.__calls.push('copy'); return { ok: true }; },
    verify: async (t) => { window.__calls.push('verify:' + t); return t.trim() === 'HAKA4.dung' ? { ok: true } : { ok: false, error: 'Phản hồi thiếu chữ ký hợp lệ của HAK hoặc đã bị sửa.' }; },
    importFile: async () => { window.__calls.push('import'); return window.__importResult || { ok: true }; },
    close: async () => { window.__calls.push('close'); },
  };
});
const url = pathToFileURL(path.resolve('renderer/activation.html')).href;
const check = (ok, msg) => { if (!ok) errors.push(msg); };

await page.goto(url);
await page.waitForFunction(() => document.getElementById('request').value);
check((await page.textContent('#appName')) === 'VC Cost', 'hiện tên app');
check((await page.inputValue('#request')) === 'HAK4.MA-YEU-CAU-THU', 'hiện mã yêu cầu của phiên');
check(await page.locator('#import').isDisabled(), 'nút nạp file phải khóa khi chưa kiểm tra mã');
await page.click('#copy');
check((await page.textContent('#status')).includes('Đã sao chép'), 'báo đã sao chép');
await page.fill('#response', 'HAKA4.sai');
await page.click('#verify');
check((await page.textContent('#status')).includes('chữ ký'), 'báo lỗi mã sai');
check(await page.locator('#import').isDisabled(), 'mã sai không được mở nút nạp file');
await page.fill('#response', ' HAKA4.dung ');
await page.click('#verify');
check(await page.locator('#import').isEnabled(), 'mã đúng mở nút nạp file');
await page.click('#import');
check((await page.textContent('#status')).includes('Đã kích hoạt VC Cost'), 'báo kích hoạt xong');
await page.fill('#response', 'HAKA4.sai'); await page.click('#verify');
check(await page.locator('#import').isDisabled(), 'sửa lại mã sai phải khóa nút nạp file');
await page.click('#close');
check((await page.evaluate(() => window.__calls)).includes('close'), 'nút Đóng gọi close');
check(await page.evaluate(() => getComputedStyle(document.getElementById('status')).minHeight) !== '0px', 'vùng trạng thái cố định chiều cao');
await page.screenshot({ path: process.env.ACTIVATION_SCREENSHOT || '/tmp/activation.png' });

await page.goto(url + '?install');
await page.waitForFunction(() => document.getElementById('request').value);
check((await page.textContent('#subtitle')).includes('cần giấy phép hợp lệ cho hồ sơ'), 'chế độ Setup nói rõ điều kiện khi phải kích hoạt');

await browser.close();
if (errors.length) { console.error('Activation UI FAIL:\n' + errors.join('\n')); process.exit(1); }
console.log('Activation UI OK');
