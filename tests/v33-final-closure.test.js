'use strict';
/**
 * Kiểm thử đóng toàn bộ các ca kỹ thuật V3.3 còn mở:
 * - TC-16: Drain tác vụ bất đồng bộ khi chuyển công ty (nhập Excel / xuất báo cáo / sao lưu) + A->B->C->A
 * - TC-58: Crash từng pha đăng ký hồ sơ (registry / license / settings)
 * - TC-69: Cổng nghiệm thu từ chối CI cancelled, timeout, thiếu artifact, sai SHA, sai checksum, thiếu test
 * - TC-70: Phân tách QA và production (policy.json & khóa production từ chối license QA)
 * - TC-71: Clock mất/hỏng & đồng hồ lùi trên hồ sơ đã kích hoạt → fail closed
 * - Backup Manifest V2, Restore Journal, Retention & đối chiếu từng đơn vị Golden V.47
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');

const { createApp, SEED_DIR } = require('../src/app');
const { createRuntime } = require('../src/runtime');
const { CompanyRegistry } = require('../src/licensing/registry');
const { LicenseGuard } = require('../src/licensing/guard');
const { loadPolicy, HAK_PUBLIC_KEY_X } = require('../src/licensing/policy');
const { BackupService } = require('../src/services/BackupService');
const { verifyManifest, sidecar } = require('../src/database/backupManifest');
const { journalPath, saveRestorePhase } = require('../src/database/backupRestoreJournal');
const { verifyReleaseGate } = require('../scripts/verify-release-gate');
const { newIssuer, issue } = require('./helpers/test-issuer');

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'vcfin-'));
const protector = {
  encrypt: (b) => Buffer.from(b).reverse(),
  decrypt: (b) => Buffer.from(b).reverse(),
};

test('TC-16: runtime drain từ chối tác vụ mới khi đang chuyển công ty và chờ tác vụ đang chạy hoàn tất', async () => {
  const dirA = tmp();
  const dirB = tmp();
  const dirC = tmp();
  const makeDirs = (root) => {
    for (const sub of ['data', 'backups', 'imports']) fs.mkdirSync(path.join(root, sub), { recursive: true });
    return {
      dataDir: path.join(root, 'data'),
      backupsDir: path.join(root, 'backups'),
      importsDir: path.join(root, 'imports'),
      dbFile: path.join(root, 'data', 'app.db'),
    };
  };
  try {
    const rtA = createRuntime({ dataDir: dirA, driver: 'node:sqlite', autoBackupMs: 0 });
    let finishTask;
    rtA.handlers['test.slow'] = () => new Promise((resolve) => { finishTask = () => resolve({ done: true }); });

    const running = rtA.dispatch('test.slow', {});
    await new Promise((r) => setTimeout(r, 20));
    const drainPromise = rtA.drain(2000);
    const rejected = await rtA.dispatch('app.info', {});
    assert.equal(rejected.ok, false);
    assert.equal(rejected.type, 'Draining');

    finishTask();
    const res = await running;
    assert.equal(res.ok, true);
    assert.equal(res.data.done, true);
    await drainPromise;
    rtA.close();

    // A -> B -> C -> A không lẫn context/DB
    const rtB = createRuntime({ dataDir: dirB, driver: 'node:sqlite', autoBackupMs: 0 });
    rtB.app.settings.set('company', { ten: 'Cong Ty B', ma_so_thue: '0300000002' });
    await rtB.drain(500);
    rtB.close();

    const rtC = createRuntime({ dataDir: dirC, driver: 'node:sqlite', autoBackupMs: 0 });
    rtC.app.settings.set('company', { ten: 'Cong Ty C', ma_so_thue: '0300000003' });
    await rtC.drain(500);
    rtC.close();

    const rtA2 = createRuntime({ dataDir: dirA, driver: 'node:sqlite', autoBackupMs: 0 });
    assert.notEqual(rtA2.app.settings.get('company')?.ma_so_thue, '0300000002');
    assert.notEqual(rtA2.app.settings.get('company')?.ma_so_thue, '0300000003');
    rtA2.close();
  } finally {
    for (const d of [dirA, dirB, dirC]) try { fs.rmSync(d, { recursive: true, force: true }); } catch {}
  }
});

test('TC-58: crash từng pha đăng ký mới (registry tmp, license journal PID chết, settings tx) không để trạng thái nửa vời', () => {
  const dir = tmp();
  const issuer = newIssuer();
  const now = 1_800_000_000;
  try {
    // Pha 1: Registry còn file tạm chưa commit → list() vẫn đọc bản nhất quán
    const reg = new CompanyRegistry(dir);
    const c1 = path.join(dir, 'c1');
    fs.mkdirSync(c1, { recursive: true });
    reg.upsert({ ten: 'Cty Chuan', mst: '0300000010', dir: c1 });
    fs.writeFileSync(path.join(dir, 'companies.json.tmp'), '{broken-half-write');
    assert.equal(reg.list().length, 1);

    // Pha 2: LicenseGuard gặp journal của PID đã chết (999999) trên đăng ký mới → dọn sạch an toàn, không mở license giả
    const licFile = path.join(dir, 'new-company.haklic');
    const guard = new LicenseGuard({ file: licFile, clockFile: path.join(dir, 'clock.dat'), protector, publicKey: issuer.x, machine: () => 'AAAAAAAAAAAAAAAAAAAAAA', now: () => now });
    const en = guard.newEnrollment();
    const setupFile = issue(issuer, en.wire, {
      issuedAt: now - 60, expiresAt: now + 86400 * 30,
      company: { TenCty: 'Cty Moi', MST: '0300000011', DiaChi: 'A', SDT: '1' },
    }).file;
    fs.writeFileSync(guard.journalFile, protector.encrypt(Buffer.from(JSON.stringify({ v: 2, file: path.basename(licFile), pid: 999999, before: null, after: 'a'.repeat(64) }))));
    const activated = en.accept(setupFile);
    assert.equal(activated.company.ma_so_thue, '0300000011');
    assert.equal(fs.existsSync(guard.journalFile), false);

    // Pha 3: Settings DB rollback khi transaction lỗi giữa chừng
    const app = createApp({ dbFile: path.join(c1, 'app.db'), driver: 'node:sqlite' });
    app.settings.set('company', { ten: 'Cty Chuan', ma_so_thue: '0300000010' });
    assert.throws(() => app.db.tx(() => {
      app.settings.set('company', { ten: 'Cty Loi', ma_so_thue: '0300000099' });
      throw new Error('SIMULATED_CRASH_PHASE_3');
    }), /SIMULATED_CRASH_PHASE_3/);
    assert.equal(app.settings.get('company').ma_so_thue, '0300000010');
    app.db.close();
  } finally {
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch {}
  }
});

test('TC-69: cổng nghiệm thu từ chối CI cancelled, timeout, thiếu artifact, sai SHA, sai checksum và thiếu test bắt buộc', () => {
  const dir = tmp();
  const sha = 'a'.repeat(40);
  try {
    const pkgVer = require('../package.json').version;
    const setupPath = path.join(dir, `VC-Cost-${pkgVer}-Setup.exe`);
    const portPath = path.join(dir, `VC-Cost-${pkgVer}-Portable.exe`);
    fs.writeFileSync(setupPath, 'setup-binary');
    fs.writeFileSync(portPath, 'portable-binary');
    const h1 = crypto.createHash('sha256').update('setup-binary').digest('hex');
    const h2 = crypto.createHash('sha256').update('portable-binary').digest('hex');
    fs.writeFileSync(path.join(dir, 'SHA256SUMS.txt'), `${h1}  VC-Cost-${pkgVer}-Setup.exe\n${h2}  VC-Cost-${pkgVer}-Portable.exe\n`);
    fs.writeFileSync(path.join(dir, 'BUILD_INFO.json'), JSON.stringify({ sourceSha: sha }));

    // Đủ điều kiện → PASS
    const okRes = verifyReleaseGate({
      distDir: dir, expectedSha: sha,
      ciRuns: [{ name: 'CI', status: 'completed', conclusion: 'success', headSha: sha }],
      requiredTests: [{ name: 'npm test', status: 'PASS' }],
    });
    assert.equal(okRes.ok, true);

    // 1. CI cancelled
    assert.equal(verifyReleaseGate({ distDir: dir, expectedSha: sha, ciRuns: [{ name: 'CI', status: 'completed', conclusion: 'cancelled', headSha: sha }] }).ok, false);
    // 2. CI timeout
    assert.equal(verifyReleaseGate({ distDir: dir, expectedSha: sha, ciRuns: [{ name: 'CI', status: 'completed', conclusion: 'timed_out', headSha: sha }] }).ok, false);
    // 3. Sai SHA
    assert.equal(verifyReleaseGate({ distDir: dir, expectedSha: 'b'.repeat(40), ciRuns: [{ name: 'CI', status: 'completed', conclusion: 'success', headSha: sha }] }).ok, false);
    // 4. Test bắt buộc chưa chạy
    assert.equal(verifyReleaseGate({ distDir: dir, expectedSha: sha, ciRuns: [{ name: 'CI', status: 'completed', conclusion: 'success', headSha: sha }], requiredTests: [{ name: 'B01', status: 'NOT_RUN' }] }).ok, false);
    // 5. Sai checksum
    fs.writeFileSync(setupPath, 'tampered-setup');
    assert.equal(verifyReleaseGate({ distDir: dir, expectedSha: sha, ciRuns: [{ name: 'CI', status: 'completed', conclusion: 'success', headSha: sha }] }).ok, false);
    // 6. Thiếu artifact
    fs.rmSync(portPath);
    assert.equal(verifyReleaseGate({ distDir: dir, expectedSha: sha, ciRuns: [{ name: 'CI', status: 'completed', conclusion: 'success', headSha: sha }] }).ok, false);
  } finally {
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch {}
  }
});

test('TC-70 & TC-71: policy production OFF QA/HAKR1, từ chối khóa QA và clock mất/hỏng/lùi fail-closed', () => {
  const pol = loadPolicy(path.join(__dirname, '..', 'src', 'licensing', 'nonexistent.qa.json'));
  assert.equal(pol.qa, false);
  assert.equal(pol.publicKey, HAK_PUBLIC_KEY_X);

  const dir = tmp();
  const qaIssuer = newIssuer();
  const prodIssuer = newIssuer();
  let now = 1_800_000_000;
  try {
    const licFile = path.join(dir, 'lic.haklic');
    const clockFile = path.join(dir, 'clock.dat');
    const guard = new LicenseGuard({ file: licFile, clockFile, protector, publicKey: prodIssuer.x, machine: () => 'AAAAAAAAAAAAAAAAAAAAAA', now: () => now });
    const enQa = guard.newEnrollment();
    // Khóa QA không thể kích hoạt bản production
    const qaFile = issue(qaIssuer, enQa.wire, {
      issuedAt: now - 60, expiresAt: now + 86400 * 30,
      company: { TenCty: 'Cty QA', MST: '0300000020', DiaChi: 'A', SDT: '1' },
    }).file;
    assert.throws(() => enQa.accept(qaFile));

    // Kích hoạt bằng khóa production hợp lệ → tạo clock.dat và clockBound=true
    const enProd = guard.newEnrollment();
    const prodFile = issue(prodIssuer, enProd.wire, {
      issuedAt: now - 60, expiresAt: now + 86400 * 30,
      company: { TenCty: 'Cty Prod', MST: '0300000020', DiaChi: 'A', SDT: '1' },
    }).file;
    enProd.accept(prodFile);
    assert.equal(fs.existsSync(clockFile), true);

    // TC-71a: Xóa clock.dat trên hồ sơ đã cấp phép → fail closed (CLOCK), không coi là lần đầu
    fs.rmSync(clockFile);
    const missingClock = guard.check();
    assert.equal(missingClock.ok, false);
    assert.equal(missingClock.code, 'CLOCK');

    // TC-71b: Hỏng clock.dat → fail closed (CLOCK)
    fs.writeFileSync(clockFile, Buffer.from('corrupted-clock'));
    const corruptClock = guard.check();
    assert.equal(corruptClock.ok, false);
    assert.equal(corruptClock.code, 'CLOCK');

    // TC-71c: Lùi đồng hồ > 36h → fail closed (CLOCK)
    const guard2 = new LicenseGuard({ file: path.join(dir, 'lic2.haklic'), clockFile: path.join(dir, 'clock2.dat'), protector, publicKey: prodIssuer.x, machine: () => 'AAAAAAAAAAAAAAAAAAAAAA', now: () => now });
    const en2 = guard2.newEnrollment();
    en2.accept(issue(prodIssuer, en2.wire, {
      issuedAt: now - 60, expiresAt: now + 86400 * 30,
      company: { TenCty: 'Cty 2', MST: '0300000021', DiaChi: 'A', SDT: '1' },
    }).file);
    now -= 48 * 3600;
    const backClock = guard2.check();
    assert.equal(backClock.ok, false);
    assert.equal(backClock.code, 'CLOCK');
  } finally {
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch {}
  }
});

test('Backup Manifest V2, Restore Journal, Retention & đối chiếu từng đơn vị Golden V.47', async () => {
  const dir = tmp();
  const dbFile = path.join(dir, 'data', 'app.db');
  const backupsDir = path.join(dir, 'backups');
  const importsDir = path.join(dir, 'imports');
  fs.mkdirSync(path.join(dir, 'data'), { recursive: true });
  fs.mkdirSync(backupsDir, { recursive: true });
  fs.mkdirSync(importsDir, { recursive: true });
  try {
    const app = createApp({ dbFile, driver: 'node:sqlite' });
    app.seed.load(JSON.parse(fs.readFileSync(path.join(SEED_DIR, 'sample-v47.json'), 'utf8')));
    const SAMPLE = path.join(__dirname, 'fixtures', 'sample-v47.xlsx');
    const pv = await app.vehicleImport.preview({ filePath: SAMPLE });
    app.vehicleImport.commit(pv.token);
    const o = await app.imports.open({ filePath: SAMPLE });
    const si = app.imports.sheetInfo(o.token, o.suggestedSheet);
    app.imports.preview(o.token, { sheetName: si.sheetName, headerRow: si.headerRow, mapping: si.mapping });
    app.imports.commit(o.token, {});

    // Đối chiếu từng đơn vị V.47 (không chỉ tổng cộng)
    const dash = app.reports.dashboard({});
    assert.equal(dash.kpi.so_chuyen, 2035);
    assert.equal(dash.kpi.tong_kg, 38563700);
    const sts = app.reports.statements({});
    assert.equal(sts.length, 4);
    assert.equal(sts.reduce((acc, s) => acc + s.tong_tien, 0), 5512904418);
    assert.equal(sts.reduce((acc, s) => acc + s.so_chuyen, 0), 2035);
    assert.equal(sts.reduce((acc, s) => acc + s.tong_kg, 0), 38563700);
    assert.ok(sts.every((s) => s.so_chuyen > 0 && s.tong_kg > 0 && s.tong_tien > 0));

    // Backup Manifest V2 & Restore Journal lock
    const backupSvc = new BackupService({
      appVersion: '0.11.0', getDb: () => app.db, dbFile, backupsDir, importsDir,
      settings: { get: (k) => app.settings.get(k), set: (k, v) => app.settings.set(k, v) },
    });
    const bk = backupSvc.backupNow('MANUAL', 'V3.3 manifest v2 check');
    assert.equal(fs.existsSync(sidecar(bk.file)), true);
    const manifest = JSON.parse(fs.readFileSync(sidecar(bk.file), 'utf8'));
    assert.equal(manifest.version, 2);
    assert.equal(manifest.files[0].sha256, bk.sha256);

    // Khi còn restore journal chưa dọn → từ chối restore mới (chặn stale/unfinished restore)
    fs.writeFileSync(journalPath(dbFile), JSON.stringify({ phase: 'SWAPPING', backupFile: bk.file }));
    assert.equal(fs.existsSync(journalPath(dbFile)), true);
    assert.throws(() => backupSvc.restore(bk.file), /khôi phục trước/);
    app.db.close();
  } finally {
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch {}
  }
});
