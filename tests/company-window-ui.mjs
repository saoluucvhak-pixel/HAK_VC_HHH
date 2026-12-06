// Kiểm thử màn chọn công ty và màn "Tạo dữ liệu mới" (renderer/company.html) với companyApi giả: thứ tự thao tác, lỗi, bàn phím.
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright-core');
import path from 'path';
import { pathToFileURL } from 'url';

const errors = [];
const check = (ok, msg) => { if (!ok) errors.push(msg); };
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, channel: process.env.CHROMIUM_PATH ? undefined : 'chromium', args: ['--no-sandbox'] });
const url = pathToFileURL(path.resolve('renderer/company.html')).href;

async function open(info) {
  const page = await browser.newPage({ viewport: { width: 720, height: 640 } });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await page.addInitScript((i) => {
    window.__calls = []; window.__folder = null;
    window.companyApi = {
      info: async () => i,
      pickFolder: async (s) => { window.__calls.push('pick:' + s); return window.__folder; },
      validate: async (d) => { window.__calls.push('validate:' + d); return /da-co/.test(d) ? { ok: false, error: 'Thư mục này đã có dữ liệu VC Cost.' } : { ok: true, dir: d }; },
      submit: async (d) => { window.__calls.push('submit:' + JSON.stringify(d)); return window.__submit ? window.__submit(d) : { ok: true }; },
      cancel: async () => { window.__calls.push('cancel'); },
    };
  }, info);
  await page.goto(url);
  await page.waitForSelector('h1');
  return page;
}

// --- Chọn công ty
const items = [
  { key: '4300000000', mst: '4300000000', ten: 'Cong ty A', dir: 'D:\\A', last: false, active: false, dirExists: true, license: { ok: true, daysLeft: 40 } },
  { key: '0300000002', mst: '0300000002', ten: 'Cong ty B', dir: 'E:\\B', last: true, active: true, dirExists: true, license: { ok: true, daysLeft: 12 } },
  { key: '0900000009', mst: '0900000009', ten: 'Cong ty C', dir: 'F:\\C', last: false, active: false, dirExists: false, license: { ok: false, reason: 'Giấy phép hết hạn.' } },
];
{
  const page = await open({ mode: 'pick', items });
  check((await page.locator('.co-item').count()) === 3, 'liệt kê đủ 3 công ty');
  check(await page.locator('input[value="0300000002"]').isChecked(), 'chọn sẵn công ty mở gần nhất còn dùng được');
  check((await page.textContent('.co-list')).includes('Giấy phép còn 40 ngày') && (await page.textContent('.co-list')).includes('Giấy phép hết hạn.'), 'hiện tình trạng giấy phép từng công ty');
  check((await page.textContent('.co-list')).includes('không tìm thấy thư mục dữ liệu'), 'cảnh báo thư mục dữ liệu không còn');
  await page.click('input[value="4300000000"]');
  await page.click('#open');
  check((await page.evaluate(() => window.__calls)).includes('submit:{"key":"4300000000"}'), 'mở đúng công ty đã chọn');
  await page.evaluate(() => { window.__submit = async () => ({ ok: false, error: 'Giấy phép của công ty này không dùng được.' }); });
  await page.click('input[value="0900000009"]');
  check(await page.locator('#open').isDisabled(), 'công ty không dùng được thì nút Mở bị khóa');
  check((await page.locator('[data-renew]').count()) === 3, 'mỗi dòng công ty có nút Cấp lại giấy phép');
  check((await page.locator('[data-remove]').count()) === 2 && (await page.locator('[data-remove="0300000002"]').count()) === 0, 'công ty đang dùng giấy phép không có nút Xóa');
  await page.click('[data-renew="0900000009"]');
  check((await page.evaluate(() => window.__calls)).includes('submit:{"renew":"0900000009"}'), 'Cấp lại giấy phép gửi đúng công ty (kể cả công ty hết hạn)');
  await page.click('[data-remove="4300000000"]');
  check(!(await page.evaluate(() => window.__calls)).some((c) => c.startsWith('submit:{"remove"')), 'Xóa cần bấm lần hai để xác nhận');
  check((await page.textContent('[data-remove="4300000000"]')).includes('Bấm lại'), 'nút Xóa đổi nhãn xin xác nhận');
  await page.click('[data-remove="4300000000"]');
  check((await page.evaluate(() => window.__calls)).includes('submit:{"remove":"4300000000"}'), 'bấm lần hai mới xóa khỏi danh sách');
  await page.click('#add');
  check((await page.evaluate(() => window.__calls)).includes('submit:{"add":true}'), 'nút Thêm công ty / cấp lại giấy phép');
  await page.click('#quit'); check((await page.evaluate(() => window.__calls)).includes('cancel'), 'nút Thoát');
  await page.screenshot({ path: process.env.COMPANY_SCREENSHOT_DIR ? path.join(process.env.COMPANY_SCREENSHOT_DIR, 'chon-cong-ty.png') : '/tmp/chon-cong-ty.png' });
  await page.close();
}

// --- Tạo dữ liệu mới (giấy phép khác công ty của dữ liệu hiện có)
const create = { mode: 'create', reason: 'mismatch', message: 'Giấy phép thuộc công ty MST 0300000002 (Cong ty B), nhưng dữ liệu hiện có thuộc MST 4300000000.', suggested: 'D:\\VCCost-0300000002',
  company: { ten: 'Cong ty B', mst: '0300000002', dia_chi: '2 Duong B', dien_thoai: '0255 111 222' } };
{
  const page = await open(create);
  const body = await page.textContent('#root');
  check(body.includes('Cong ty B') && body.includes('0300000002') && body.includes('2 Duong B') && body.includes('0255 111 222'), 'hiện đủ thông tin công ty theo giấy phép');
  check(body.includes('KHÔNG bị xóa'), 'nói rõ dữ liệu cũ không bị xóa');
  check((await page.inputValue('#dir')) === 'D:\\VCCost-0300000002', 'gợi ý sẵn thư mục');
  await page.evaluate(() => { window.__folder = 'E:\\Du-lieu-B'; });
  await page.click('#pick');
  await page.waitForFunction(() => document.getElementById('dir').value === 'E:\\Du-lieu-B');
  check(await page.locator('#create').isEnabled(), 'chọn thư mục hợp lệ thì cho tạo');
  await page.fill('#dir', 'E:\\da-co-du-lieu');
  await page.evaluate(() => { window.__folder = 'E:\\da-co-du-lieu'; });
  await page.click('#pick');
  await page.waitForFunction(() => document.getElementById('status').textContent.includes('đã có dữ liệu'));
  check(await page.locator('#create').isDisabled(), 'thư mục đã có dữ liệu → khóa nút Tạo');
  await page.fill('#dir', 'E:\\Du-lieu-B-moi');
  check(await page.locator('#create').isEnabled(), 'sửa tay đường dẫn → mở lại nút Tạo');
  check((await page.textContent('.co-confirm')).includes('Cong ty B') && (await page.textContent('.co-confirm')).includes('0300000002'), 'có ô xác nhận đúng tên + MST công ty');
  await page.press('#dir', 'Enter');   // chưa tích xác nhận → không gửi
  check(!(await page.evaluate(() => window.__calls)).some((c) => c.startsWith('submit:')), 'chưa tích xác nhận thì không tạo');
  check((await page.textContent('#status')).includes('xác nhận'), 'nhắc tích xác nhận');
  await page.check('#confirm');
  await page.press('#dir', 'Enter');
  await page.waitForFunction(() => window.__calls.some((c) => c.startsWith('submit:')));
  check((await page.evaluate(() => window.__calls)).includes('submit:{"dir":"E:\\\\Du-lieu-B-moi","confirmed":true}'), 'gửi đúng thư mục + xác nhận khi bấm Enter');
  await page.evaluate(() => { window.__submit = async () => ({ ok: false, error: 'Không ghi được vào thư mục này.' }); });
  await page.fill('#dir', 'Z:\\khong-ghi'); await page.click('#create');
  await page.waitForFunction(() => document.getElementById('status').textContent.includes('Không ghi được'));
  check(await page.locator('#create').isEnabled(), 'lỗi khi tạo → cho thử lại');
  await page.click('#cancel'); check((await page.evaluate(() => window.__calls)).includes('cancel'), 'nút Hủy');
  await page.screenshot({ path: process.env.COMPANY_SCREENSHOT_DIR ? path.join(process.env.COMPANY_SCREENSHOT_DIR, 'tao-du-lieu-moi.png') : '/tmp/tao-du-lieu-moi.png' });
  await page.close();
}
{
  const page = await open({ ...create, reason: 'new', message: '' });
  check(!(await page.textContent('#root')).includes('KHÔNG bị xóa') && (await page.textContent('h1')).includes('Cài mới'), 'Cài mới: không có khung cảnh báo lệch công ty');
  await page.close();
}

await browser.close();
if (errors.length) { console.error('FAIL company-window-ui:\n - ' + errors.join('\n - ')); process.exit(1); }
console.log('OK company-window-ui');
