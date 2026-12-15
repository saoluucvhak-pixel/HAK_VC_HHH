'use strict';
/**
 * B01 (phần nhiều tài khoản) — bằng chứng QA/INTEGRATION, KHÔNG phải bằng chứng production:
 * dùng MÃ NGUỒN THẬT của v0.10.0 (git archive tag) để tạo dữ liệu nhiều tài khoản/vai trò, rồi mở bằng mã hiện tại,
 * rồi mở lại bằng mã v0.10.0 (rollback trên bản sao). Giấy phép (ngoài DB) và installId được kiểm ở mức mô hình dữ liệu:
 * 0.10.0 không có installId; bản nâng cấp không được tự sinh hay đổi nó.
 * Cần tag v0.10.0 (CI: checkout fetch-depth 0). Trên CI (biến CI có giá trị) thiếu tag => FAIL, không skip.
 * Chạy ở máy với bản clone nông (không có tag) => tự bỏ qua kèm thông báo cách lấy tag.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const currentVersion = require('../package.json').version;
const PW = 'matkhau-manh-1';
const sha = (x) => crypto.createHash('sha256').update(x).digest('hex');
const call = (rt, ch, a) => rt.dispatch(ch, a || {});

const hasTag = (() => {
  try { execFileSync('git', ['-C', ROOT, 'rev-parse', '-q', '--verify', 'refs/tags/v0.10.0'], { stdio: 'ignore' }); return true; } catch { return false; }
})();
if (!hasTag && !process.env.CI) {
  const msg = 'Bỏ qua B01: không có tag v0.10.0 (bản clone nông). Chạy "git fetch --tags" hoặc clone đầy đủ để chạy bài này.';
  console.log(`# ${msg}`);
  test('B01: nâng cấp nhiều tài khoản từ v0.10.0', { skip: msg }, () => {});
  return;   // CommonJS cho phép return ở cấp module: không giải nén mã cũ khi thiếu tag
}

// Giải nén mã nguồn v0.10.0 vào thư mục trong repo (để require tìm được node_modules)
const OLD_DIR = fs.mkdtempSync(path.join(ROOT, '.b01-v0100-'));
const TAR = path.join(OLD_DIR, 'v0100.tar');
execFileSync('git', ['-C', ROOT, 'archive', '-o', TAR, 'v0.10.0', 'src', 'data', 'renderer', 'package.json'], { stdio: 'inherit' });
// Chạy tar trong chính thư mục đích với tên tệp tương đối: tar của Git for Windows hiểu "D:\..." là máy chủ từ xa "D:" và báo lỗi.
execFileSync('tar', ['-xf', path.basename(TAR)], { cwd: OLD_DIR, stdio: 'inherit' });
const oldVersion = JSON.parse(fs.readFileSync(path.join(OLD_DIR, 'package.json'), 'utf8')).version;
const OLD = { runtime: require(path.join(OLD_DIR, 'src', 'runtime')), perms: require(path.join(OLD_DIR, 'src', 'utils', 'permissions')) };
const NEW = { runtime: require('../src/runtime'), perms: require('../src/utils/permissions') };
test.after(() => fs.rmSync(OLD_DIR, { recursive: true, force: true }));

const open = (impl, dataDir) => impl.runtime.createRuntime({ dataDir, driver: 'node:sqlite' });

function snapshot(rt) {
  const db = rt.app.db;
  const users = db.all('SELECT id, ten_dang_nhap, ho_ten, vai_tro, trang_thai, mat_khau_hash FROM nguoi_dung ORDER BY id');
  const phieu = db.all('SELECT so_phieu, bien_so, kl_hang_kg, business_key, strong_key FROM phieu_can ORDER BY id');
  return {
    users: users.map((u) => ({ ...u, mat_khau_hash: sha(u.mat_khau_hash) })),            // chỉ băm của băm — không lộ hash thật
    phieu, phieuSha: sha(JSON.stringify(phieu)),
    nPhieu: phieu.length, sumKg: phieu.reduce((s, p) => s + p.kl_hang_kg, 0),
    duplicateKeys: db.get('SELECT COUNT(*) n FROM (SELECT business_key FROM phieu_can GROUP BY business_key HAVING COUNT(*)>1)').n,
    integrity: db.get('PRAGMA integrity_check')?.integrity_check,
    schema: db.get('SELECT MAX(version) v FROM schema_version').v,
    installIdInDb: db.get("SELECT COUNT(*) n FROM settings WHERE key LIKE '%install%'").n,
    databaseId: db.get("SELECT value_json FROM settings WHERE key='database_id'")?.value_json ?? null,
  };
}

const ROLES = [['admin', 'ADMIN'], ['nhap1', 'NHAP'], ['duyet1', 'DUYET'], ['xem1', 'XEM']];
const SAFE = ['app.info', 'auth.me', 'auth.users', 'reports.dashboard'];

test(`B01 nhiều tài khoản: 0.10.0 → ${currentVersion} → rollback 0.10.0 trên bản sao`, async () => {
  assert.equal(oldVersion, '0.10.0');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'b01-multi-'));
  const evidence = { scope: 'QA_INTEGRATION_REAL_0.10.0_SOURCE', production: false, oldVersion, currentVersion, steps: {} };
  try {
    // 1) Bản 0.10.0: bật phân quyền, tạo 4 tài khoản 4 vai trò, nạp dữ liệu
    let rt = open(OLD, dir);
    assert.equal((await call(rt, 'auth.enable', { ten_dang_nhap: 'admin', ho_ten: 'Quản trị', mat_khau: PW })).ok, true);
    for (const [u, role] of ROLES.slice(1)) {
      const r = await call(rt, 'auth.createUser', { ten_dang_nhap: u, ho_ten: 'Họ ' + u, vai_tro: role, mat_khau: PW });
      assert.equal(r.ok, true, r.error);
    }
    const ins = rt.app.db;
    for (let i = 1; i <= 25; i++) {
      ins.run(`INSERT INTO phieu_can(so_phieu, ngay_gio_can_1, ngay_gio_can_2, bien_so_goc, bien_so, bien_so_chuan, can_lan_1, can_lan_2, kl_hang_kg, noi_xuat_goc, business_key, strong_key, fingerprint)
               VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`, [`P${i}`, '2026-10-01T08:00:00', '2026-10-01T08:30:00', '92H-00903', '92H-00903', '92H00903', 30000 + i, 13000, 17000 + i, 'Quế Sơn', `P${i}|QUE SON`, `s${i}`, `f${i}`]);
    }
    const oldLogin = {};
    for (const [u, role] of ROLES) {
      const r = await call(rt, 'auth.login', { ten_dang_nhap: u, mat_khau: PW }); assert.equal(r.ok, true, r.error);
      oldLogin[u] = Object.fromEntries(await Promise.all(SAFE.map(async (c) => [c, (await call(rt, c)).ok])));
    }
    const before = snapshot(rt);
    assert.equal(before.users.length, 4);
    assert.deepEqual(before.users.map((u) => u.vai_tro).sort(), ['ADMIN', 'DUYET', 'NHAP', 'XEM']);
    assert.equal(before.installIdInDb, 0, '0.10.0 không có installId trong DB');
    rt.close();
    evidence.steps.before = { users: before.users.map(({ ten_dang_nhap, vai_tro, trang_thai }) => ({ ten_dang_nhap, vai_tro, trang_thai })), nPhieu: before.nPhieu, sumKg: before.sumKg, phieuSha: before.phieuSha, schema: before.schema, integrity: before.integrity, installId: 'KHÔNG_CÓ_Ở_0.10.0' };

    // 2) Nâng cấp: mở bằng mã hiện tại
    rt = open(NEW, dir);
    const after = snapshot(rt);
    const newLogin = {};
    for (const [u, role] of ROLES) {
      const r = await call(rt, 'auth.login', { ten_dang_nhap: u, mat_khau: PW });
      assert.equal(r.ok, true, `${u}: ${r.error}`);
      assert.equal(r.data.user.vai_tro, role, `${u}: vai trò đổi`);
      newLogin[u] = Object.fromEntries(await Promise.all(SAFE.map(async (c) => [c, (await call(rt, c)).ok])));
    }
    assert.deepEqual(after.users, before.users, 'tài khoản/vai trò/hash mật khẩu phải giữ nguyên');
    assert.equal(after.phieuSha, before.phieuSha, 'dữ liệu phiếu phải giữ nguyên');
    assert.equal(after.nPhieu, before.nPhieu); assert.equal(after.sumKg, before.sumKg); assert.equal(after.duplicateKeys, 0, 'không nhân đôi');
    assert.equal(after.integrity, 'ok'); assert.equal(after.schema, before.schema);
    assert.equal(after.installIdInDb, 0, 'nâng cấp không tự sinh installId trong DB');
    assert.deepEqual(newLogin, oldLogin, 'quyền thực tế từng vai trò không đổi so với 0.10.0');
    assert.deepEqual(NEW.perms.ROLE_PERMS, OLD.perms.ROLE_PERMS, 'bảng quyền theo vai trò không đổi');
    // v0.11.9: hai kênh CHỈ ĐỌC được hạ xuống mức xem có chủ đích (không ghi DB); mọi kênh khác phải giữ nguyên.
    const INTENDED = new Map([['recon.weight', 'xem'], ['price.previewFuel', 'xem']]);
    for (const [channel, permission] of OLD.perms.CHANNEL_PERM) {
      const current = NEW.perms.CHANNEL_PERM.get(channel);
      if (INTENDED.has(channel)) { assert.equal(current, INTENDED.get(channel), channel); continue; }
      if (current === undefined) {
        // A retired endpoint must not silently reappear in the dispatcher.
        assert.equal(Object.hasOwn(rt.handlers, channel), false, channel);
      } else assert.equal(current, permission, channel);
    }
    assert.equal((await call(rt, 'auth.login', { ten_dang_nhap: 'nhap1', mat_khau: 'sai-mat-khau-1' })).ok, false, 'mật khẩu sai vẫn bị từ chối');
    rt.close();
    evidence.steps.afterUpgrade = { loginAll4: true, rolesUnchanged: true, permissionsUnchanged: true, phieuSha: after.phieuSha, nPhieu: after.nPhieu, duplicateKeys: after.duplicateKeys, integrity: after.integrity, installIdCreatedByUpgrade: false };

    // 3) Rollback trên bản sao: mở lại bằng mã 0.10.0 sau khi bản mới đã chạy
    const copy = fs.mkdtempSync(path.join(os.tmpdir(), 'b01-rollback-'));
    try {
      fs.cpSync(dir, copy, { recursive: true });
      const rb = open(OLD, copy);
      for (const [u, role] of ROLES) {
        const r = await call(rb, 'auth.login', { ten_dang_nhap: u, mat_khau: PW });
        assert.equal(r.ok, true, `rollback ${u}: ${r.error}`); assert.equal(r.data.user.vai_tro, role);
      }
      const rolled = snapshot(rb);
      assert.deepEqual(rolled.users, before.users); assert.equal(rolled.phieuSha, before.phieuSha);
      assert.equal(rolled.integrity, 'ok'); assert.equal(rolled.duplicateKeys, 0);
      rb.close();
      evidence.steps.rollback = { loginAll4: true, usersEqualBefore: true, phieuShaEqualBefore: true, integrity: 'ok' };
    } finally { fs.rmSync(copy, { recursive: true, force: true }); }

    // 4) Hồ sơ gốc không bị ghi đè bởi rollback (bản sao riêng) và vẫn mở được bằng bản mới
    const again = open(NEW, dir); const s4 = snapshot(again); again.close();
    assert.equal(s4.phieuSha, before.phieuSha);
    if (process.env.B01_EVIDENCE_OUT) fs.writeFileSync(process.env.B01_EVIDENCE_OUT, JSON.stringify(evidence, null, 2));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
