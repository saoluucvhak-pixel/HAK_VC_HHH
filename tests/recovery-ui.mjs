// Kiểm thử màn "Quên mật khẩu quản trị" (renderer/views/recovery.js) với kênh recover giả: thứ tự bước, lỗi, bàn phím.
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright-core');
const { start } = require('../tools/dev-server.js');
import fs from 'fs';

const srv = await start({ port: 0 });
const port = srv.server.address().port;
const errors = [];
const check = (ok, msg) => { if (!ok) errors.push(msg); };
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, channel: process.env.CHROMIUM_PATH ? undefined : 'chromium', args: ['--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error' && !/401|403/.test(m.text())) errors.push('console: ' + m.text()); });

await page.addInitScript(() => {
  window.__calls = [];
  const rec = (n, v) => { window.__calls.push(n); return v; };
  window.vcApi = {
    isElectron: false,
    invoke: async (ch, args) => (await fetch('/api/' + ch, { method: 'POST', body: JSON.stringify(args || {}) })).json(),
    recover: {
      start: async () => rec('start', window.__startFail ? { ok: false, error: 'Phân quyền đang tắt nên không có mật khẩu để phục hồi.' } : { ok: true, request: 'HAK4.MA-PHUC-HOI-THU' }),
      verify: async (t) => rec('verify:' + t.trim(), t.trim() === 'HAKA4.dung' ? { ok: true } : { ok: false, error: 'Phản hồi thiếu chữ ký hợp lệ của HAK hoặc đã bị sửa.' }),
      importFile: async () => rec('import', window.__importResult || { ok: true, admins: ['admin', 'quantri2'] }),
      reset: async (a) => rec('reset:' + a.ten_dang_nhap + ':' + a.mat_khau, window.__resetResult || { ok: true }),
      cancel: async () => rec('cancel', { ok: true }),
    },
  };
});
await page.goto(`http://127.0.0.1:${port}/`);
await page.waitForSelector('#sidebar .nav-item');
// bật phân quyền rồi đăng xuất để hiện màn đăng nhập
await page.evaluate(async () => { await window.vcApi.invoke('auth.skipSetup', {}).catch(() => {}); await window.vcApi.invoke('auth.enable', { ten_dang_nhap: 'admin', ho_ten: 'Quản trị', mat_khau: 'matkhau-manh-1' }); await window.vcApi.invoke('auth.logout', {}); });
await page.reload();
await page.waitForSelector('[data-login]');
check(await page.locator('[data-act=forgot-pw]').count() === 1, 'màn đăng nhập có nút Quên mật khẩu quản trị');

await page.click('[data-act=forgot-pw]');
await page.waitForSelector('[data-recovery]');
await page.waitForFunction(() => document.querySelector('[data-recovery-request]').value);
check((await page.inputValue('[data-recovery-request]')) === 'HAK4.MA-PHUC-HOI-THU', 'hiện mã yêu cầu của phiên');
check(await page.locator('[data-act=recovery-verify]').isDisabled(), 'chưa nhập mã thì khóa nút kiểm tra');
check(await page.locator('[data-act=recovery-import]').isDisabled(), 'chưa kiểm tra mã thì khóa nút nạp file');
check(await page.locator('[data-recovery-reset]').isHidden(), 'chưa có giấy phép hợp lệ thì ẩn phần đặt mật khẩu');

await page.fill('[data-recovery-response]', 'HAKA4.sai');
await page.click('[data-act=recovery-verify]');
check((await page.textContent('[data-recovery] [role=status]')).includes('chữ ký'), 'báo lỗi mã sai');
check(await page.locator('[data-act=recovery-import]').isDisabled(), 'mã sai không mở nút nạp file');

await page.fill('[data-recovery-response]', ' HAKA4.dung ');
await page.click('[data-act=recovery-verify]');
check(await page.locator('[data-act=recovery-import]').isEnabled(), 'mã đúng mở nút nạp file');
await page.evaluate(() => { window.__importResult = { ok: false, error: 'File phản hồi thuộc mã yêu cầu khác.' }; });
await page.click('[data-act=recovery-import]');
check((await page.textContent('[data-recovery] [role=status]')).includes('mã yêu cầu khác'), 'báo lỗi file sai');
check(await page.locator('[data-recovery-reset]').isHidden(), 'file sai không mở phần đặt mật khẩu');
await page.evaluate(() => { delete window.__importResult; });
await page.click('[data-act=recovery-import]');
await page.waitForSelector('[data-recovery-reset]:not([hidden])');
check((await page.locator('[data-recovery-user] option').allTextContents()).join() === 'admin,quantri2', 'liệt kê tài khoản quản trị');
await page.screenshot({ path: process.env.RECOVERY_SCREENSHOT || '/tmp/recovery.png' });

await page.fill('[data-recovery-pw1]', 'ngan');
await page.click('[data-act=recovery-apply]');
check((await page.textContent('[data-recovery] [role=status]')).includes('từ 8 ký tự'), 'mật khẩu ngắn bị chặn ở giao diện');
await page.fill('[data-recovery-pw1]', 'mat-khau-moi-9'); await page.fill('[data-recovery-pw2]', 'khac-hoan-toan-1');
await page.click('[data-act=recovery-apply]');
check((await page.textContent('[data-recovery] [role=status]')).includes('giống nhau'), 'hai mật khẩu khác nhau bị chặn');
check(!(await page.evaluate(() => window.__calls)).some((c) => c.startsWith('reset:')), 'chưa gọi reset khi nhập sai');
await page.fill('[data-recovery-pw2]', 'mat-khau-moi-9');
await page.click('[data-act=recovery-apply]');
await page.waitForSelector('[data-recovery]', { state: 'detached' });
check((await page.evaluate(() => window.__calls)).includes('reset:admin:mat-khau-moi-9'), 'gọi reset đúng tài khoản và mật khẩu');
check(await page.locator('[data-login]').count() === 1, 'quay về màn đăng nhập');

// Escape đóng và hủy phiên; nút Đóng cũng hủy
await page.click('[data-act=forgot-pw]'); await page.waitForSelector('[data-recovery]');
await page.keyboard.press('Escape');
await page.waitForSelector('[data-recovery]', { state: 'detached' });
check((await page.evaluate(() => window.__calls.filter((c) => c === 'cancel').length)) >= 1, 'Escape hủy phiên phục hồi');

// lỗi từ start (phân quyền tắt)
await page.evaluate(() => { window.__startFail = true; });
await page.click('[data-act=forgot-pw]'); await page.waitForSelector('[data-recovery]');
await page.waitForFunction(() => document.querySelector('[data-recovery] [role=status]').textContent.includes('Phân quyền đang tắt'));
check(await page.locator('[data-recovery-response]').isDisabled(), 'start lỗi thì khóa ô nhập');

await browser.close(); srv.close();
if (errors.length) { console.error('Recovery UI FAIL:\n' + errors.join('\n')); process.exit(1); }
console.log('Recovery UI OK');
