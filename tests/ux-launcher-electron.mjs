// E2E Windows trong app đóng gói với issuer QA. Chỉ hộp thoại chọn file được điền bởi harness.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { _electron as electron } from 'playwright-core';

const [exe, key] = process.argv.slice(2);
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'vc-launcher-e2e-'));
const windows = process.platform === 'win32';
const exePath = path.resolve(exe);
// Electron/Chromium nạp DLL của thư mục đang chạy. Dùng bản sao QA để tiến trình thử
// bị ngắt giữa chừng không khóa đầu vào của lần đóng gói tiếp theo.
const runtimeExe = windows ? path.join(root, 'app', path.basename(exePath)) : exePath;
if (windows) fs.cpSync(path.dirname(exePath), path.dirname(runtimeExe), { recursive: true });
const env = { ...process.env, APPDATA: path.join(root, 'appdata'), VCCOST_LICENSE_DIR: path.join(root, 'lic'),
  VCCOST_REGISTRY_DIR: path.join(root, 'registry') };
delete env.VCCOST_DATA_DIR;
delete env.VCCOST_SMOKE;
let session;
let sequence = 0;
let launches = 0;
const watchdog = setTimeout(() => {
  console.error('Timeout toàn bộ ca Launcher; đã mở', launches, 'tiến trình');
  const pid = session?.process().pid;
  if (pid && windows) {
    try { execFileSync('taskkill.exe', ['/PID', String(pid), '/T', '/F'], { timeout: 10_000, windowsHide: true, stdio: 'ignore' }); }
    catch { session.process().kill(); }
  } else if (pid) session.process().kill();
  process.exit(1);
}, 300_000);
const A = '0300000011';
const B = '0300000022';
const C = '0300000033';

async function waitView(file, selector) {
  // Các cửa sổ Electron có vòng đời riêng; Playwright có thể bắt gặp cửa sổ mới ở about:blank.
  const until = Date.now() + 40_000;
  while (Date.now() < until) {
    const page = session.windows().find(item => item.url().split('?')[0].endsWith('/' + file));
    if (page && await page.locator(selector).count()) return page;
    await new Promise(resolve => setTimeout(resolve, 125));
  }
  const open = await Promise.all(session.windows().map(async page => ({ page: path.basename(page.url()), status: await page.locator('#status').textContent({timeout: 1000}).catch(() => '') })));
  throw new Error('Không mở được ' + file + ' tại ' + selector + ': ' + JSON.stringify(open));
}

async function launch() {
  console.log('Launcher QA: bắt đầu tiến trình ' + (++launches));
  const application = await electron.launch({ executablePath: runtimeExe, env, timeout: 45_000 });
  console.log('Launcher QA: đã kết nối Electron ' + launches);
  return application;
}

async function activation(mst, dirty = false) {
  console.log('Launcher QA: tạo ' + mst);
  const page = await waitView('activation.html', '#request');
  await page.waitForFunction(() => document.querySelector('#request').value.startsWith('HAK4.'));
  const request = await page.locator('#request').inputValue();
  const out = path.join(root, 'issue-' + (++sequence));
  execFileSync(process.execPath, ['tools/qa-license.js', 'issue', '--key', key, '--request', request, '--out', out, '--mst', mst, '--ten', 'Công ty QA ' + mst]);
  await session.evaluate(({ dialog }, file) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [file] });
  }, path.join(out, 'HAK-CaiDat.haksetup'));
  await page.fill('#response', fs.readFileSync(path.join(out, 'phan-hoi.txt'), 'utf8'));
  await page.click('#verify');
  await page.waitForSelector('#import:enabled');
  console.log('Launcher QA: mã hợp lệ ' + mst);
  // Sự kiện click thật của nút khởi chạy IPC rồi mở cửa sổ modal. Không giữ
  // thao tác CDP ở cửa sổ cha vừa bị Win32 vô hiệu hóa để chờ modal đóng.
  await page.locator('#import').evaluate(button => button.click());
  if (dirty) {
    const create = await waitView('company.html', '#dir');
    console.log('Launcher QA: chọn thư mục ' + mst);
    // Cửa sổ con Win32 có thể vẫn chưa nhận focus trên runner. Đi qua các
    // sự kiện của form để kiểm tra chính luồng renderer và IPC của ứng dụng.
    await create.locator('#dir').evaluate((input, dir) => {
      input.value = dir;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      const confirm = document.querySelector('#confirm');
      if (!confirm.checked) confirm.click();
    }, path.join(root, 'company-' + mst));
    await create.locator('#create:enabled').evaluate(button => button.click());
    console.log('Launcher QA: đã gửi yêu cầu tạo dữ liệu ' + mst);
  }
}

async function openCompany(mst) {
  console.log('Launcher QA: mở ' + mst);
  const launcher = await waitView('company.html', '#open');
  await launcher.locator('input[name=company][value="' + mst + '"]').check();
  await launcher.click('#open');
  return waitView('index.html', '#sidebar');
}

try {
  session = await launch();
  await activation(A);
  for (const mst of [B, C]) {
    const launcher = await waitView('company.html', '#open');
    await launcher.click('#add');
    await activation(mst, true);
  }
  const a = await openCompany(A);
  await a.locator('[data-act=skip-account-setup]').click();
  await a.waitForSelector('[data-nav=dashboard]');
  assert.match(await a.locator('[data-company]').textContent(), new RegExp(A));
  assert.equal(await a.locator('[data-login]').count(), 0);
  await session.close();

  session = await launch();
  const b = await openCompany(B);
  await b.waitForSelector('[data-act=skip-account-setup]');
  await b.locator('[data-act=start-account-setup]').click();
  await b.getByLabel('Tên đăng nhập quản trị').fill('admin_b');
  await b.getByLabel('Họ và tên (khi tạo mới)').fill('Quản trị QA');
  await b.getByLabel('Mật khẩu', { exact: true }).fill('Qa-profile-password-01');
  await b.getByLabel('Nhập lại mật khẩu').fill('Qa-profile-password-01');
  await b.getByRole('button', { name: 'Lưu và bật đăng nhập' }).click();
  await b.waitForSelector('[data-nav=dashboard]');
  await session.close();

  session = await launch();
  const again = await openCompany(B);
  await again.waitForSelector('[data-login]');
  assert.equal((await again.evaluate(() => window.vcApi.invoke('app.info'))).type, 'AuthRequired');
  await again.locator('input[name=ten]').fill('admin_b');
  await again.locator('input[name=mk]').fill('Qa-profile-password-01');
  await again.locator('[data-act=login]').click();
  await again.waitForSelector('[data-nav=dashboard]');
  assert.match(await again.locator('[data-company]').textContent(), new RegExp(B));
  await session.close();
  session = await launch();
  const c = await openCompany(C);
  await c.locator('[data-act=skip-account-setup]').click();
  await c.waitForSelector('[data-nav=dashboard]');
  assert.match(await c.locator('[data-company]').textContent(), new RegExp(C));
  await session.close();

  session = await launch();
  const back = await openCompany(A);
  await back.waitForSelector('[data-nav=dashboard]');
  assert.match(await back.locator('[data-company]').textContent(), new RegExp(A));
  assert.equal(await back.locator('[data-login]').count(), 0);
  console.log('E2E Electron: tạo A/B/C với issuer QA, mở A → B → C → A và kiểm single/account');
} finally {
  try {
    await session?.close().catch(() => {});
    fs.rmSync(root, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 });
  } finally { clearTimeout(watchdog); }
}
