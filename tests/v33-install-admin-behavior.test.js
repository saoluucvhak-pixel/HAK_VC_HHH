'use strict';
/**
 * Kiểm thử hành vi thực tế cho TC-44, TC-50, TC-67:
 * - InstallAdmin không có Company Admin bị từ chối truy cập nghiệp vụ (không bypass IPC, không tự nâng quyền)
 * - Reset InstallAdmin không mở quyền nghiệp vụ công ty & giữ nguyên dữ liệu/tài khoản
 * - verifyProfile (gia hạn/reattach) kiểm tra đủ hai phạm vi quyền (InstallAdmin + Company Admin)
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { createRuntime } = require('../src/runtime');
const { InstallAdmin } = require('../src/licensing/install-admin');
const { bindIfNeeded } = require('../src/licensing/binding');
const { verifyProfile } = require('../electron/profile-authorization');

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'vcia-'));
const OWNER_SID = 'S-1-5-32-544';
const STD_SID = 'S-1-5-21-1690802660-607200479-1325346318-1010';

test('TC-44 & TC-50: InstallAdmin stepUp/recover không mở quyền nghiệp vụ công ty và không làm mất dữ liệu/tài khoản', async () => {
  const dir = tmp();
  const dataDir = path.join(dir, 'company');
  const iaDir = path.join(dir, 'install-admin');
  fs.mkdirSync(iaDir, { recursive: true });
  try {
    const rt = createRuntime({ dataDir, driver: 'better-sqlite3', autoBackupMs: 0 });
    const admin = rt.app.auth.enable({ ten_dang_nhap: 'compadmin', ho_ten: 'Company Admin', mat_khau: 'CompAdmin#2026' });
    rt.app.auth.createUser(admin, { ten_dang_nhap: 'nhap1', ho_ten: 'Nhan Vien Nhap', vai_tro: 'NHAP', mat_khau: 'User#2026' });
    rt.session.set(null);

    let savedRecovery = null;
    const ia = new InstallAdmin(iaDir, {
      verifyWindows: async () => ({ sid: OWNER_SID, currentSid: OWNER_SID, ownerSid: OWNER_SID }),
      saveRecovery: async (rec) => { savedRecovery = rec; return true; },
    });

    // Bootstrap & stepUp InstallAdmin
    const commit = await ia.stepUp('RENEW', '0401447476', () => true);
    commit('RENEW', '0401447476');
    assert.ok(savedRecovery && savedRecovery.key.length === 64);

    // TC-44: Dù InstallAdmin đã xác thực Windows Owner SID, rt.session vẫn null → mọi IPC nghiệp vụ bị chặn
    assert.equal(rt.session.get(), null);
    const blockedAuth = await rt.dispatch('auth.users', {});
    assert.equal(blockedAuth.ok, false);
    assert.equal(blockedAuth.type, 'AuthRequired');

    // Đăng nhập NHAP → vẫn không tự nâng quyền lên ADMIN
    rt.session.set(rt.app.auth.login('nhap1', 'User#2026'));
    const blockedNhap = await rt.dispatch('auth.users', {});
    assert.equal(blockedNhap.ok, false);
    assert.equal(blockedNhap.type, 'Forbidden');

    // TC-50: Reset InstallAdmin bằng recovery file → xoay recoveryHash nhưng không mở session hay xóa tài khoản công ty
    rt.session.set(null);
    const prevRec = savedRecovery;
    const nextState = await ia.recover(prevRec, () => true);
    assert.equal(nextState.installId, prevRec.installId);
    assert.notEqual(savedRecovery.key, prevRec.key);
    assert.equal(rt.session.get(), null);
    assert.equal(rt.app.auth.list().length, 2);
    assert.equal(rt.app.auth.login('compadmin', 'CompAdmin#2026').vai_tro, 'ADMIN');

    // Standard User SID khác Owner SID không thể bootstrap InstallAdmin
    const iaStd = new InstallAdmin(path.join(dir, 'ia-std'), {
      verifyWindows: async () => ({ sid: STD_SID, currentSid: STD_SID, ownerSid: OWNER_SID }),
      saveRecovery: async () => true,
    });
    fs.mkdirSync(path.join(dir, 'ia-std'), { recursive: true });
    await assert.rejects(() => iaStd.stepUp('RENEW', '0401447476', () => true), /xác thực tài khoản Windows sở hữu/);
    rt.close();
  } finally {
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch {}
  }
});

test('TC-67: verifyProfile (gia hạn/reattach) bắt buộc cả Company Admin và mất hiệu lực ngay khi tài khoản bị khóa/hạ quyền', async () => {
  const dir = tmp();
  const dataDir = path.join(dir, 'company');
  try {
    const rt = createRuntime({ dataDir, driver: 'better-sqlite3', autoBackupMs: 0, licenseCompany: { ma_so_thue: '0401447476', ten: 'Cty Chu' } });
    await rt.ready;
    bindIfNeeded(rt.app.settings, { ma_so_thue: '0401447476', ten: 'Cty Chu' });
    const dbId = rt.app.settings.get('database_id');
    const admin = rt.app.auth.enable({ ten_dang_nhap: 'compadmin', ho_ten: 'Company Admin', mat_khau: 'CompAdmin#2026' });
    const nhap = rt.app.auth.createUser(admin, { ten_dang_nhap: 'nhap1', ho_ten: 'Nhap', vai_tro: 'NHAP', mat_khau: 'User#2026' });
    rt.close();

    const entry = { mst: '0401447476', dir: dataDir, databaseId: dbId, databaseIdBound: true };

    // Thiếu Company Admin hoặc dùng NHAP → từ chối
    assert.throws(() => verifyProfile(entry, {}), /Nhập tài khoản quản trị/);
    assert.throws(() => verifyProfile(entry, { user: 'nhap1', password: 'User#2026' }), /Cần tài khoản quản trị/);
    assert.throws(() => verifyProfile(entry, { user: 'compadmin', password: 'WrongPassword' }), /Sai tên đăng nhập hoặc mật khẩu/);

    // Đúng Company Admin → cấp quyền xác minh tạm 120s
    const grant = verifyProfile(entry, { user: 'compadmin', password: 'CompAdmin#2026' });
    assert.equal(grant.companyAuthorized, true);
    assert.equal(grant.current(), true);

    // Nếu admin đổi mật khẩu → grant cũ mất hiệu lực ngay
    const rt2 = createRuntime({ dataDir, driver: 'better-sqlite3', autoBackupMs: 0 });
    rt2.app.auth.resetPassword(admin, admin.id, 'CompAdminNew#2026');
    rt2.close();
    assert.equal(grant.current(), false);
  } finally {
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch {}
  }
});
