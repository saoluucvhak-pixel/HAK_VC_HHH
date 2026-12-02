'use strict';
/**
 * Kiểm thử tuân thủ HAK Master Standard V3.3 (P0 Security, Registry v2, Clock, Backup, Drain, Fail-Closed).
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');

const { createRuntime } = require('../src/runtime');
const { CompanyRegistry, RegistryCorruptError, LicenseStore } = require('../src/licensing/registry');
const { normalizeMst, readDataIdentity, startupDecision } = require('../src/licensing/binding');
const { LicenseGuard } = require('../src/licensing/guard');
const { newIssuer, issue } = require('./helpers/test-issuer');

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'vcv33-'));
const protector = {
  encrypt: (b) => Buffer.from(b).reverse(),
  decrypt: (b) => Buffer.from(b).reverse(),
};

test('V3.3 Registry v1 -> v2 migration: sao lưu v1.bak, giữ canonical MST chi nhánh, không tự gộp', () => {
  const base = tmp();
  try {
    const v1Path = path.join(base, 'vccost-companies.json');
    const dirA = path.join(base, 'A');
    const dirA1 = path.join(base, 'A1');
    fs.mkdirSync(dirA, { recursive: true });
    fs.mkdirSync(dirA1, { recursive: true });
    fs.writeFileSync(v1Path, JSON.stringify({
      v: 1,
      last: '0300000001',
      companies: {
        '0300000001': { ten: 'Trụ sở A', mst: '0300000001', dir: dirA },
        '0300000001-001': { ten: 'Chi nhánh A1', mst: '0300000001-001', dir: dirA1 },
      },
    }));

    const reg = new CompanyRegistry(base);
    const list = reg.list();
    assert.equal(list.length, 2, 'trụ sở và chi nhánh không bị gộp');
    assert.ok(fs.existsSync(v1Path + '.v1.bak'), 'đã tạo backup v1 trước migration');
    assert.ok(fs.existsSync(reg.lkgFile), 'đã tạo LKG file');
    assert.ok(list.every((c) => typeof c.databaseId === 'string' && c.databaseId.length === 36));
    assert.equal(reg.last(), '0300000001');
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
});

test('V3.3 Clock chung toàn app & fail closed khi mất/hỏng clock.dat (TC-05, TC-71, LC-48)', () => {
  const base = tmp();
  const issuer = newIssuer();
  let now = 1_800_000_000;
  try {
    const licA = path.join(base, 'license.haklic');
    const store = new LicenseStore(licA);
    const mkGuard = (file) => new LicenseGuard({
      file,
      protector,
      publicKey: issuer.x,
      machine: () => 'AAAAAAAAAAAAAAAAAAAAAA',
      now: () => now,
    });

    const gA = mkGuard(licA);
    const enA = gA.newEnrollment();
    enA.accept(issue(issuer, enA.wire, {
      issuedAt: now - 60,
      expiresAt: now + 86400 * 30,
      company: { TenCty: 'Cty A', MST: '0300000001', DiaChi: 'A', SDT: '1' },
    }).file);
    store.save('0300000001');

    // Tiến tới ngày 10 trên công ty A
    now += 86400 * 10;
    assert.equal(gA.check().ok, true);

    // Chuyển sang công ty B, rồi lùi đồng hồ về ngày 2 (so với ngày 10 của A) → phải bị chặn bởi clock.dat chung!
    const enB = gA.newEnrollment();
    enB.accept(issue(issuer, enB.wire, {
      issuedAt: now - 86400 * 15,
      expiresAt: now + 86400 * 30,
      company: { TenCty: 'Cty B', MST: '0300000002', DiaChi: 'B', SDT: '2' },
    }).file);
    store.save('0300000002');
    now -= 86400 * 8; // lùi 8 ngày (> 36h)
    const gB = mkGuard(store.fileOf('0300000002'));
    const resClock = gB.check();
    assert.equal(resClock.ok, false);
    assert.equal(resClock.code, 'CLOCK');

    // Khôi phục giờ đúng, rồi xóa clock.dat → fail closed!
    now += 86400 * 8;
    assert.equal(gB.check().ok, true);
    fs.unlinkSync(gB.clockFile);
    const resMissingClock = gB.check();
    assert.equal(resMissingClock.ok, false);
    assert.equal(resMissingClock.code, 'CLOCK');

    // Ghi rác vào clock.dat → fail closed!
    fs.writeFileSync(gB.clockFile, 'corrupt-bytes');
    const resCorruptClock = gB.check();
    assert.equal(resCorruptClock.ok, false);
    assert.equal(resCorruptClock.code, 'CLOCK');
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
});

test('V3.3 Auth: durable lockout qua restart & chặn VCCOST_RESET_AUTH ở production (allowEnvAuthReset=false)', async () => {
  const dir = tmp();
  try {
    let rt = createRuntime({ dataDir: dir, driver: 'node:sqlite', allowEnvAuthReset: false });
    await rt.ready;
    await rt.dispatch('auth.enable', { ten_dang_nhap: 'admin', ho_ten: 'Admin', mat_khau: 'MatKhauManh123' });

    // 5 lần nhập sai mật khẩu
    for (let i = 0; i < 5; i++) {
      const r = await rt.dispatch('auth.login', { ten_dang_nhap: 'admin', mat_khau: 'sai' });
      assert.equal(r.ok, false);
    }
    rt.close();

    // Mở lại runtime mới (giả lập restart app) + đặt VCCOST_RESET_AUTH=1
    process.env.VCCOST_RESET_AUTH = '1';
    rt = createRuntime({ dataDir: dir, driver: 'node:sqlite', allowEnvAuthReset: false });
    await rt.ready;
    delete process.env.VCCOST_RESET_AUTH;

    // 1. Phân quyền KHÔNG bị tắt bởi VCCOST_RESET_AUTH=1 khi allowEnvAuthReset=false
    assert.equal(rt.app.auth.enabled(), true, 'production phải từ chối VCCOST_RESET_AUTH=1');
    // 2. Lockout vẫn còn hiệu lực sau khi restart app!
    const lockedLogin = await rt.dispatch('auth.login', { ten_dang_nhap: 'admin', mat_khau: 'MatKhauManh123' });
    assert.equal(lockedLogin.ok, false);
    assert.match(lockedLogin.error, /Sai quá nhiều lần/);
    rt.close();
  } finally {
    delete process.env.VCCOST_RESET_AUTH;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('V3.3 Backup/Restore: chặn khác MST (TC-11), xác nhận khác databaseId (TC-35), preflight corrupt DB (TC-57)', async () => {
  const dirA = tmp();
  const dirB = tmp();
  const rtA = createRuntime({ dataDir: dirA, driver: 'node:sqlite', licenseCompany: () => ({ ten: 'A', ma_so_thue: '0300000001' }) });
  const rtB = createRuntime({ dataDir: dirB, driver: 'node:sqlite', licenseCompany: () => ({ ten: 'B', ma_so_thue: '0300000002' }) });
  const rtA2 = createRuntime({ dataDir: tmp(), driver: 'node:sqlite', licenseCompany: () => ({ ten: 'A', ma_so_thue: '0300000001' }) });
  try {
    await rtA.ready; await rtB.ready; await rtA2.ready;
    const bakB = rtB.backup.backupNow('MANUAL', 'B').file;
    const bakA_in_A = path.join(rtA.dirs.backups, path.basename(bakB));
    fs.copyFileSync(bakB, bakA_in_A);
    fs.copyFileSync(bakB + '.manifest.json', bakA_in_A + '.manifest.json');

    // 1. Khôi phục DB của B vào A (khác MST) → bị từ chối!
    assert.throws(() => rtA.backup.restore(bakA_in_A), /Không thể khôi phục bản sao lưu của MST 0300000002 vào dữ liệu của MST 0300000001/);

    // 2. Khôi phục DB của A2 vào A (cùng MST nhưng khác databaseId) → yêu cầu ConfirmRequired!
    const sourceAccount = await rtA2.dispatch('auth.enable', { xac_nhan: true, ten_dang_nhap: 'source', ho_ten: 'Nguồn', mat_khau: 'fixture-source-pass' });
    assert.equal(sourceAccount.ok, true, sourceAccount.error);
    const targetAccount = await rtA.dispatch('auth.enable', { xac_nhan: true, ten_dang_nhap: 'target', ho_ten: 'Đích', mat_khau: 'fixture-target-pass' });
    assert.equal(targetAccount.ok, true, targetAccount.error);
    const targetDbId = rtA.app.settings.get('database_id');
    rtA.app.db.run('INSERT INTO settings(key,value_json) VALUES (?,?)', ['qa_recovery_company_admin:1', JSON.stringify({ status: 'CONSUMED' })]);
    await rtA.dispatch('auth.login', { ten_dang_nhap: 'target', mat_khau: 'fixture-wrong-pass' });
    const targetLockout = rtA.app.settings.get('auth_lockout');
    assert.ok(targetLockout.target);
    const bakA2 = rtA2.backup.backupNow('MANUAL', 'A2').file;
    const bakA2_in_A = path.join(rtA.dirs.backups, path.basename(bakA2));
    fs.copyFileSync(bakA2, bakA2_in_A);
    fs.copyFileSync(bakA2 + '.manifest.json', bakA2_in_A + '.manifest.json');
    assert.throws(() => rtA.backup.restore(bakA2_in_A), (err) => err.name === 'ConfirmRequired');
    // Có xác nhận thì cho phép
    const okRes = rtA.backup.restore(bakA2_in_A, { confirmDifferentDb: true });
    assert.ok(okRes.restored);
    assert.equal(rtA.app.settings.get('database_id'), targetDbId);
    assert.equal(rtA.app.auth.enabled(), true);
    assert.deepEqual(rtA.app.auth.activeAdminNames(), ['target']);
    assert.deepEqual(rtA.app.settings.get('auth_lockout'), targetLockout);
    const recovery = rtA.app.db.get('SELECT value_json FROM settings WHERE key=?', ['qa_recovery_company_admin:1']);
    assert.deepEqual(JSON.parse(recovery.value_json), { status: 'CONSUMED' });
    assert.equal((await rtA.dispatch('auth.login', { ten_dang_nhap: 'target', mat_khau: 'fixture-target-pass' })).ok, true);

    // 3. Preflight DB hỏng → status === 'CORRUPT', startupDecision === 'corrupt'
    const badDb = path.join(dirA, 'corrupt.db');
    fs.writeFileSync(badDb, 'not-a-sqlite-file');
    const idBad = readDataIdentity(badDb);
    assert.equal(idBad.status, 'CORRUPT');
    assert.equal(startupDecision(idBad, { ma_so_thue: '0300000001' }).action, 'corrupt');
  } finally {
    rtA.close(); rtB.close(); rtA2.close();
    fs.rmSync(dirA, { recursive: true, force: true });
    fs.rmSync(dirB, { recursive: true, force: true });
  }
});

test('V3.3 Runtime task drain: chặn tác vụ mới khi đang drain (TC-16)', async () => {
  const dir = tmp();
  const rt = createRuntime({ dataDir: dir, driver: 'node:sqlite' });
  try {
    await rt.ready;
    await rt.drain();
    const res = await rt.dispatch('app.info', {});
    assert.equal(res.ok, false);
    assert.equal(res.type, 'Draining');
  } finally {
    rt.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('V3.3 drain trả lỗi đúng hạn nếu tác vụ không hoàn thành', async () => {
  const dir = tmp();
  const rt = createRuntime({ dataDir: dir, driver: 'node:sqlite' });
  const hung = new Promise(() => {});
  try {
    await rt.ready;
    rt.activeTasks.add(hung);
    await assert.rejects(rt.drain(10), /tác vụ/i);
    assert.equal(rt.draining, false);
    assert.equal((await rt.dispatch('app.info', {})).ok, true);
  } finally {
    rt.activeTasks.delete(hung);
    rt.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
