// Giao diện thông tin công ty theo giấy phép HAK: trường bị khóa, thẻ Giấy phép, cảnh báo sắp hết hạn, nút cấp lại.
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright-core');
const { start } = require('../tools/dev-server.js');

const NOW = Math.floor(Date.now() / 1000);
const lic = { company: { ten: 'Công ty Giấy Phép', ma_so_thue: '4300999999', dia_chi: '9 Phan Đình Phùng', dien_thoai: '0255 111 222' }, expiresAt: NOW + 86400 * 20, daysLeft: 20 };
const srv = await start({ port: 0, licenseCompany: () => lic.company, licenseInfo: () => lic });
const port = srv.server.address().port;
const errors = []; const check = (ok, msg) => { if (!ok) errors.push(msg); };
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, channel: process.env.CHROMIUM_PATH ? undefined : 'chromium', args: ['--no-sandbox'] });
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
check((await page.textContent('#sidebar .lic-warn')).includes('còn 20 ngày'), 'cảnh báo giấy phép sắp hết hạn (≤ 30 ngày)');

await page.click('[data-nav=settings]');
await page.getByRole('tab', { name: 'Thông tin công ty' }).click();
await page.waitForSelector('[data-license-card]');
const card = await page.textContent('[data-license-card]');
check(card.includes('Công ty Giấy Phép') && card.includes('còn 20 ngày'), 'thẻ pháp lý hiện công ty và số ngày còn lại');
// Thông tin pháp lý: hiển thị (có dấu *), KHÔNG có ô sửa; thông tin khác: form sửa tay
const legal = page.locator('[data-license-card] [data-legal]');
check(await legal.count() === 4, '4 trường pháp lý hiển thị trong thẻ pháp lý');
const legalValues = await legal.evaluateAll((els) => els.map((e) => e.textContent));
check(legalValues.join('|') === 'Công ty Giấy Phép|4300999999|9 Phan Đình Phùng|0255 111 222', 'giá trị pháp lý lấy từ giấy phép: ' + legalValues.join('|'));
const legalLabels = await page.locator('[data-license-card] dt').allTextContents();
check(legalLabels.length === 4 && legalLabels.every((t) => t.trim().endsWith('*')), 'mỗi trường pháp lý đánh dấu *: ' + legalLabels.join('|'));
check(await page.locator('[data-license-card] input').count() === 0, 'thẻ pháp lý không có ô nhập');
check((await page.textContent('[data-license-card] h3')).includes('Thông tin pháp lý'), 'tiêu đề mục pháp lý');
check((await page.textContent('[data-other-card] h3')).includes('Thông tin khác'), 'tiêu đề mục thông tin khác');
const otherInputs = page.locator('[data-other-card] input');
check(await otherInputs.count() === 6, 'form sửa tay chỉ có 6 trường khác, không có trường pháp lý: ' + await otherInputs.count());
const otherLabels = (await page.locator('[data-other-card] label').allTextContents()).join('|');
for (const hidden of ['Tên công ty', 'Mã số thuế', 'Địa chỉ', 'Điện thoại']) check(!otherLabels.includes(hidden), 'form sửa tay phải ẩn trường pháp lý: ' + hidden);
check(await page.locator('input[placeholder="Giám đốc"]').isEditable(), 'chức danh sửa được');
await page.fill('input[placeholder="Giám đốc"]', 'Tổng giám đốc');
await page.click('[data-act=save-company]');
await page.waitForTimeout(400);
const saved = await page.evaluate(async () => (await window.vcApi.invoke('settings.all', {})).data.company);
check(saved.chuc_vu === 'Tổng giám đốc' && saved.ten === 'Công ty Giấy Phép', 'lưu tay trường khác, pháp lý vẫn theo giấy phép');
await page.screenshot({ path: process.env.COMPANY_SCREENSHOT || '/tmp/company.png' });

await page.click('[data-act=renew-license]');
await page.waitForTimeout(400);
check(await page.evaluate(() => window.__renewed) === 1, 'nút “Đề nghị cập nhật từ giấy phép” gọi kênh license.renew');
check((await page.textContent('[data-act=renew-license]')) === 'Đề nghị cập nhật từ giấy phép', 'tên nút đề nghị cập nhật');

// đổi công ty (HAK cấp lại) → app đọc công ty mới sau khi làm mới thông tin
lic.company = { ten: 'Công ty Mới', ma_so_thue: '1', dia_chi: 'Mới', dien_thoai: '2' }; lic.daysLeft = 80; lic.expiresAt = NOW + 86400 * 80;
await page.reload(); await page.waitForSelector('#sidebar [data-company]');
check((await page.textContent('#sidebar [data-company]')) === 'Công ty Mới', 'công ty mới sau khi cấp lại');
check(await page.locator('#sidebar .lic-warn').count() === 0, 'hết cảnh báo khi còn > 30 ngày');

await browser.close(); srv.close();
if (errors.length) { console.error('Company UI FAIL:\n' + errors.join('\n')); process.exit(1); }
console.log('Company UI OK');
