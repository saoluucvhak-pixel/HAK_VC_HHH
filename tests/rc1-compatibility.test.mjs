// Kiểm thử tương thích E2E: HAK License Center V2.0 RC1 ↔ Verifier thật của HAK_VC_HHH (bằng khóa giả lập).
// Chạy: node tests/rc1-compatibility.test.mjs
import { createRequire } from 'module';
import path from 'path';
import fs from 'fs';
import os from 'os';
import assert from 'assert';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright-core');
const L = require('../src/licensing');
const { LicenseGuard } = require('../src/licensing/guard');
const { checkBinding } = require('../src/licensing/binding');
const { parseCompany } = require('../src/licensing/company');

const HTML = path.resolve('tests/fixtures/HAK_LICENSE_CENTER_V2.0_RC1.html');
const machine = L.fingerprint(() => ({ machine: 'RC1-TEST-GUID', serial: 'RC1-SERIAL' }));
const protector = {
  encrypt: (b) => Buffer.from(b).reverse(),
  decrypt: (b) => Buffer.from(b).reverse(),
};

async function run() {
  const execPath = process.env.CHROMIUM_PATH || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
  const browser = await chromium.launch({ executablePath: execPath, args: ['--no-sandbox'] });
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vc-rc1-'));
  try {
    const ctx = await browser.newContext({ acceptDownloads: true });
    const page = await ctx.newPage();
    await page.goto('file://' + HTML);

    // 1. Kiểm tra mục Recovery HAKR1 bị BLOCKED đúng chuẩn
    const recText = await page.textContent('#recovery');
    assert(recText.includes('BLOCKED') && recText.includes('HAKR1'), 'RC1 phải đánh dấu Recovery HAKR1 là BLOCKED');
    console.log('1 OK: Recovery HAKR1 hiển thị BLOCKED đúng chuẩn');

    // 2. Khởi tạo Vault khóa giả lập (>= 12 ký tự)
    await page.evaluate(() => { document.getElementById('issuerDetails').open = true; });
    await page.fill('#newIssuerPassword', 'mat-khau-rc1-test-123');
    await page.fill('#repeatIssuerPassword', 'mat-khau-rc1-test-123');
    const dl0 = page.waitForEvent('download');
    await page.click('#initializeIssuer button');
    await dl0;
    const pubX = await page.evaluate(() => JSON.parse(localStorage.getItem('hak-ed25519-issuer-v1')).publicKey.x);
    assert(pubX && pubX.length === 43, 'Public key Ed25519 phải hợp lệ');

    // Hàm hỗ trợ ký trên RC1
    const issueOnRc1 = async (session, company, kind = 'activation', note = 'Test RC1') => {
      await page.fill('#unlockIssuerPassword', 'mat-khau-rc1-test-123');
      await page.fill('#requestCode', session.wire);
      await page.evaluate(() => { document.getElementById('companyDetails').open = true; });
      await page.fill('#TenCty', company.TenCty);
      await page.fill('#DiaChi', company.DiaChi);
      await page.fill('#MST', company.MST);
      await page.fill('#SDT', company.SDT);
      await page.selectOption('#issueKind', kind);
      await page.fill('#issueNote', note);
      await page.check('#issueConfirm');
      const dl = page.waitForEvent('download', { timeout: 6000 }).catch(() => null);
      await page.click('#issueForm button[type=submit]');
      const d = await dl;
      const status = await page.textContent('#issueStatus');
      const file = d ? fs.readFileSync(await d.path()) : null;
      const reply = file ? await page.inputValue('#replyCode') : null;
      return { file, reply, status };
    };

    // 3. Kích hoạt công ty A (MST 0300000001) & kiểm tra Verifier thật (LicenseGuard)
    const guard = new LicenseGuard({
      file: path.join(tmpDir, 'license.haklic'),
      protector,
      publicKey: pubX,
      machine: () => machine,
      now: () => Math.floor(Date.now() / 1000) + 5,
    });
    const en1 = guard.newEnrollment();
    const coA = { TenCty: 'Công ty RC1 A', DiaChi: 'Đà Nẵng', MST: '0300000001', SDT: '0236 3 888 999' };
    const r1 = await issueOnRc1(en1, coA, 'activation', 'Kích hoạt lần đầu');
    assert(r1.file && r1.reply, 'RC1 phải tạo được file .haksetup và mã HAKA4: ' + r1.status);
    en1.verifyResponse(r1.reply);
    const acc1 = en1.accept(r1.file);
    assert.equal(acc1.company.ma_so_thue, '0300000001');
    assert.equal(guard.check().ok, true);
    console.log('2 OK: Kích hoạt từ RC1 tương thích 100% với LicenseGuard');

    // 4. Gia hạn cùng MST trên RC1
    const en2 = guard.newEnrollment();
    const r2 = await issueOnRc1(en2, coA, 'renewal', 'Gia hạn kỳ mới');
    assert(r2.file && r2.reply, 'RC1 gia hạn phải thành công');
    en2.verifyResponse(r2.reply);
    const opened2 = en2.verifyFile(r2.file);
    const parsedCo2 = parseCompany(opened2.config);
    assert.equal(checkBinding({ mst: '0300000001', ten: 'Công ty RC1 A' }, parsedCo2).ok, true);
    en2.accept(r2.file);
    assert.equal(guard.check().ok, true);
    console.log('3 OK: Gia hạn từ RC1 thành công và giữ binding MST');

    // 5. Kiểm tra Sổ phát hành trên RC1
    const historyCount = await page.locator('#historyRows tr').count();
    assert.equal(historyCount, 2, 'Sổ phát hành RC1 phải ghi nhận 2 lần cấp');
    console.log('4 OK: Sổ phát hành RC1 ghi nhận đủ 2 bản ghi');

    // 6. Negative tests trên Verifier thật với file từ RC1:
    // 6a. Sai khóa công khai → SIGNATURE
    const wrongIssuer = L.newSession(machine);
    assert.throws(() => L.openSetup(r1.file, wrongIssuer.key || pubX.replace(/^./, pubX[0] === 'a' ? 'b' : 'a'), en1.session, machine), /chữ ký/i);
    // 6b. Sai máy → DEVICE
    assert.throws(() => L.openSetup(r1.file, pubX, en1.session, 'OTHER-MACHINE-16B'), /thiết bị khác/i);
    // 6c. Product ngoài danh mục → RC1 từ chối ký (LC-04); Product khác (dgvc) → verifier từ chối (DEVICE)
    const enUnknownProd = L.newSession(machine, 'com.hakgroup.unknown');
    const rUnknownProd = await issueOnRc1(enUnknownProd, coA, 'activation', 'Unknown product');
    assert.equal(rUnknownProd.file, null, 'RC1 phải từ chối ký product ngoài danh mục');

    const enWrongProd = L.newSession(machine, 'com.hakgroup.dgvc');
    const rWrongProd = await issueOnRc1(enWrongProd, coA, 'activation', 'Sai product');
    assert(rWrongProd.file, 'RC1 ký được cho dgvc');
    assert.throws(() => L.openSetup(rWrongProd.file, pubX, enWrongProd, machine, { product: 'com.hakgroup.vccost', now: Math.floor(Date.now() / 1000) + 5 }), /ứng dụng/i);
    // 6d. Sai MST / chi nhánh khác → MST binding từ chối
    const enBranch = guard.newEnrollment();
    const rBranch = await issueOnRc1(enBranch, { ...coA, MST: '0300000001001' }, 'activation', 'Chi nhánh');
    const parsedBranch = parseCompany(enBranch.verifyFile(rBranch.file).config);
    assert.equal(parsedBranch.ma_so_thue, '0300000001-001');
    assert.equal(checkBinding({ mst: '0300000001' }, parsedBranch).ok, false, 'chi nhánh -001 bị từ chối khi dữ liệu thuộc 0300000001');
    // 6e. Hết hạn → EXPIRED
    assert.throws(() => L.openSetup(r1.file, pubX, en1.session, machine, { now: Math.floor(Date.now() / 1000) + 86400 * 365 }), /hết hạn/i);
    console.log('5 OK: Toàn bộ negative checks (sai khóa, sai máy, sai product, sai MST/chi nhánh, hết hạn) đều bị chặn');

    console.log('RC1 COMPATIBILITY E2E OK');
  } finally {
    await browser.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

run().catch((e) => {
  console.error('RC1 FAIL:', e);
  process.exit(1);
});
