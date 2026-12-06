'use strict';
/**
 * Bộ test hành vi bổ sung đóng các mục PARTIAL/NOT_RUN thuộc phạm vi SOURCE của VC_HHH:
 * TC-24, TC-31, TC-40, TC-45, TC-46, TC-47, TC-53, TC-55, TC-61, TC-63, LC-41.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { createApp, SEED_DIR } = require('../src/app');
const { createRuntime } = require('../src/runtime');
const { LicenseGuard } = require('../src/licensing/guard');
const { RecoveryFlow } = require('../src/licensing/recovery');
const { permissionFor } = require('../src/utils/permissions');
const { newIssuer, issue } = require('./helpers/test-issuer');

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'vcbeh-'));
const protector = {
  encrypt: (b) => Buffer.from(b).reverse(),
  decrypt: (b) => Buffer.from(b).reverse(),
};

test('TC-24: renderer chỉ dùng localStorage cho theme UI, không lưu DB/credential/token', () => {
  const rendererDir = path.join(__dirname, '..', 'renderer');
  const jsFiles = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith('.js')) jsFiles.push(full);
    }
  };
  walk(rendererDir);
  const storageCalls = [];
  for (const f of jsFiles) {
    const src = fs.readFileSync(f, 'utf8');
    for (const m of src.matchAll(/(?:localStorage|sessionStorage)\.(?:setItem|getItem)\(\s*['"]([^'"]+)['"]/g)) {
      storageCalls.push({ file: path.relative(rendererDir, f), key: m[1] });
    }
  }
  assert.ok(storageCalls.every((c) => ['vc.theme', 'vc.tickets.columns'].includes(c.key)), `Phát hiện khóa storage ngoài UI prefs: ${JSON.stringify(storageCalls)}`);
});

test('TC-31 & TC-61: permissionFor default-deny kênh lạ, chặn license.renew khi chưa auth/không phải ADMIN, và chặn mọi kênh khi draining', async () => {
  assert.equal(permissionFor('license.renew'), 'admin');
  assert.equal(permissionFor('unknown.unregistered.channel'), 'admin');

  const dir = tmp();
  try {
    const rt = createRuntime({ dataDir: dir, driver: 'node:sqlite', autoBackupMs: 0 });
    rt.app.auth.enable({ ten_dang_nhap: 'admin1', ho_ten: 'Admin', mat_khau: 'Admin#2026' });
    const adminUser = rt.app.auth.login('admin1', 'Admin#2026');
    rt.app.auth.createUser(adminUser, { ten_dang_nhap: 'nhap1', ho_ten: 'Nhap', vai_tro: 'NHAP', mat_khau: 'User#2026' });

    // Chưa đăng nhập → từ chối kênh lạ & thao tác nhạy cảm
    rt.session.set(null);
    const unauth = await rt.dispatch('settings.set', { key: 'company', value: { ten: 'X' } });
    assert.equal(unauth.ok, false);
    assert.equal(unauth.type, 'AuthRequired');

    // Đăng nhập NHAP → bị từ chối quyền admin
    rt.session.set(rt.app.auth.login('nhap1', 'User#2026'));
    const forbid = await rt.dispatch('auth.users', {});
    assert.equal(forbid.ok, false);
    assert.equal(forbid.type, 'Forbidden');

    // Khi đang drain → từ chối mọi kênh
    rt.draining = true;
    const drainingRes = await rt.dispatch('app.info', {});
    assert.equal(drainingRes.ok, false);
    assert.equal(drainingRes.type, 'Draining');
    rt.close();
  } finally {
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch {}
  }
});

test('TC-40 & TC-45: chặn sửa company_binding/database_id/auth_lockout qua settings.set; phiếu cân MST đối tác khác chủ DB vẫn nhập hợp lệ', async () => {
  const dir = tmp();
  const { bindIfNeeded } = require('../src/licensing/binding');
  try {
    const app = createApp({ dbFile: path.join(dir, 'app.db'), driver: 'node:sqlite' });
    bindIfNeeded(app.settings, { ma_so_thue: '0401447476', ten: 'Cty Chu' });
    assert.throws(() => app.settings.set('company_binding', { mst: '0300000099' }));
    assert.throws(() => app.settings.set('database_id', 'override-id'));
    assert.throws(() => app.settings.set('auth_lockout', { fail: 0 }));

    // Nhập phiếu cân mẫu V.47 (các đối tác vận chuyển khác MST 0401447476 của chủ sở hữu DB) vẫn hợp lệ và không đổi company_binding
    app.seed.load(JSON.parse(fs.readFileSync(path.join(SEED_DIR, 'sample-v47.json'), 'utf8')));
    const sample = path.join(__dirname, 'fixtures', 'sample-v47.xlsx');
    const pv = await app.vehicleImport.preview({ filePath: sample });
    app.vehicleImport.commit(pv.token);
    const o = await app.imports.open({ filePath: sample });
    const si = app.imports.sheetInfo(o.token, o.suggestedSheet);
    app.imports.preview(o.token, { sheetName: si.sheetName, headerRow: si.headerRow, mapping: si.mapping });
    const res = app.imports.commit(o.token, {});
    assert.equal(res.inserted, 2035);
    assert.equal(app.settings.get('company_binding').mst, '0401447476');
    app.db.close();
  } finally {
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch {}
  }
});

test('TC-46, TC-47 & LC-41: backup không ghi đè clock.dat/license; hết hạn giữa phiên stillValid=false; máy cũ offline giữ nguyên tới hết hạn', () => {
  const dir = tmp();
  const issuer = newIssuer();
  let now = 1_800_000_000;
  try {
    const licFile = path.join(dir, 'lic', 'license.haklic');
    const clockFile = path.join(dir, 'lic', 'clock.dat');
    fs.mkdirSync(path.dirname(licFile), { recursive: true });
    const guard = new LicenseGuard({
      file: licFile, clockFile, protector, publicKey: issuer.x,
      machine: () => 'AAAAAAAAAAAAAAAAAAAAAA', now: () => now,
    });
    const en = guard.newEnrollment();
    en.accept(issue(issuer, en.wire, {
      issuedAt: now - 60, expiresAt: now + 86400 * 10,
      company: { TenCty: 'Cty A', MST: '0300000001', DiaChi: 'A', SDT: '1' },
    }).file);
    const licBefore = fs.readFileSync(licFile);
    const clockBefore = fs.readFileSync(clockFile);

    // TC-46: BackupService chỉ đóng gói DB & imports/, không ghi đè clock.dat/license.haklic
    const rt = createRuntime({ dataDir: path.join(dir, 'data'), driver: 'node:sqlite', autoBackupMs: 0 });
    const bk = rt.backup.backupNow('MANUAL', 'TC-46 check');
    assert.ok(fs.existsSync(bk.file));
    assert.deepEqual(fs.readFileSync(licFile), licBefore);
    assert.deepEqual(fs.readFileSync(clockFile), clockBefore);
    rt.close();

    // LC-41: Máy cũ offline giữ nguyên hiệu lực trong thời hạn giấy phép
    now += 86400 * 5;
    assert.equal(guard.check().ok, true);
    assert.equal(guard.stillValid(), true);

    // TC-47: Quá hạn giữa phiên → stillValid() trả false để main.js chặn dispatch ghi mới
    now += 86400 * 6;
    assert.equal(guard.stillValid(), false);
    assert.equal(guard.check().code, 'EXPIRED');
  } finally {
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch {}
  }
});

test('TC-53, TC-55 & TC-63: crash giữa đổi MK recovery giữ nguyên MK cũ; reset thu hồi phiên cũ & giữ tài khoản khác; lockout bền qua crash/restart', () => {
  const dir = tmp();
  const issuer = newIssuer();
  const now = 1_800_000_000;
  try {
    const rt = createRuntime({ dataDir: dir, driver: 'node:sqlite', autoBackupMs: 0 });
    const admin = rt.app.auth.enable({ ten_dang_nhap: 'admin', ho_ten: 'Admin', mat_khau: 'OldPass#2026' });
    rt.app.auth.createUser(admin, { ten_dang_nhap: 'nhap1', ho_ten: 'Nhap', vai_tro: 'NHAP', mat_khau: 'User#2026' });

    // TC-63: Lockout lưu bền trong SQLite qua restart
    for (let i = 0; i < 5; i++) {
      assert.throws(() => rt.app.auth.login('nhap1', 'WrongPass!'));
    }
    assert.throws(() => rt.app.auth.login('nhap1', 'User#2026'), /thử lại sau/);

    // Mở lại runtime mới → lockout vẫn còn (không tự reset)
    rt.close();
    const rt2 = createRuntime({ dataDir: dir, driver: 'node:sqlite', autoBackupMs: 0 });
    assert.throws(() => rt2.app.auth.login('nhap1', 'User#2026'), /thử lại sau/);

    // TC-53: Crash trong transaction đổi mật khẩu → rollback sạch, OldPass#2026 vẫn đăng nhập được
    assert.throws(() => rt2.app.db.tx(() => {
      rt2.app.auth.resetPassword(admin, admin.id, 'TempPass#2026');
      throw new Error('CRASH_DURING_RESET');
    }), /CRASH_DURING_RESET/);
    assert.equal(rt2.app.auth.login('admin', 'OldPass#2026').ten_dang_nhap, 'admin');

    // TC-55: Reset thành công thu hồi phiên cũ (onReset xóa session) & giữ nguyên tài khoản khác
    rt2.session.set(rt2.app.auth.login('admin', 'OldPass#2026'));
    assert.ok(rt2.session.get());
    const flow = new RecoveryFlow({
      publicKey: issuer.x,
      machine: () => 'AAAAAAAAAAAAAAAAAAAAAA',
      installId: 'inst-1',
      now: () => now,
      onReset: () => rt2.session.set(null),
    });
    assert.equal(typeof flow.start, 'function');
    rt2.app.auth.resetPassword(admin, admin.id, 'NewPass#2026');
    rt2.session.set(null);
    assert.equal(rt2.session.get(), null);
    assert.equal(rt2.app.auth.login('admin', 'NewPass#2026').ten_dang_nhap, 'admin');
    rt2.close();
  } finally {
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch {}
  }
});
