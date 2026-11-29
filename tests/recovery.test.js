'use strict';
/** Phục hồi mật khẩu quản trị bằng giấy phép HAK v4 (khóa thử, mật mã thật; không cần Electron). */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const L = require('../src/licensing');
const { RecoveryFlow } = require('../src/licensing/recovery');
const { createRuntime } = require('../src/runtime');
const { AuthService } = require('../src/services/AuthService');
const { newIssuer, issue, sign } = require('./helpers/test-issuer');

const MACHINE_A = L.fingerprint(() => ({ machine: 'GUID-A', serial: 'S-A' }));
const MACHINE_B = L.fingerprint(() => ({ machine: 'GUID-B', serial: 'S-B' }));
const NOW = 1_800_000_000;
const PW = 'matkhau-manh-1';
const NEW_PW = 'mat-khau-moi-9';

function protector() {
  const key = crypto.randomBytes(32);
  return {
    encrypt: (b) => { const iv = crypto.randomBytes(12); const c = crypto.createCipheriv('aes-256-gcm', key, iv); const e = Buffer.concat([c.update(b), c.final()]); return Buffer.concat([iv, c.getAuthTag(), e]); },
    decrypt: (b) => { const d = crypto.createDecipheriv('aes-256-gcm', key, b.subarray(0, 12)); d.setAuthTag(b.subarray(12, 28)); return Buffer.concat([d.update(b.subarray(28)), d.final()]); },
  };
}
async function setup({ authOn = true } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vcrec-'));
  const rt = createRuntime({ dataDir: path.join(dir, 'data'), driver: 'node:sqlite' });
  await rt.ready;
  const call = (ch, a) => rt.dispatch(ch, a || {});
  if (authOn) {
    assert.equal((await call('auth.enable', { ten_dang_nhap: 'admin', ho_ten: 'Quản trị', mat_khau: PW })).ok, true);
    assert.equal((await call('auth.createUser', { ten_dang_nhap: 'nhap1', ho_ten: 'Người nhập', vai_tro: 'NHAP', mat_khau: PW })).ok, true);
  }
  const issuer = newIssuer(); const clock = { ms: NOW * 1000 };
  const mkGuard = (machine = MACHINE_A) => new L.LicenseGuard({ file: path.join(dir, 'license.haklic'), protector: protector(), publicKey: issuer.x, machine: () => machine, now: () => Math.floor(clock.ms / 1000) });
  const flow = (over = {}) => new RecoveryFlow({ guard: mkGuard(), auth: () => rt.app.auth, now: () => clock.ms, ...over });
  const grant = (f, opts) => issue(issuer, f.enrollment.wire, { issuedAt: NOW - 60, expiresAt: NOW + 86400, ...opts });
  return { dir, rt, call, issuer, clock, flow, mkGuard, grant, done: () => { rt.close(); fs.rmSync(dir, { recursive: true, force: true }); } };
}
const code = (fn) => { try { fn(); } catch (e) { return e.code || e.message; } return null; };
const goVerified = (f, e, opts) => { f.start(); const g = e.grant(f, opts); f.verifyResponse(g.response); f.importFile(g.file); };

test('đúng: yêu cầu → HAKA4 → file → mật khẩu mới; đăng nhập bằng mật khẩu mới, mật khẩu cũ không còn, tài khoản khác giữ nguyên', async () => {
  const e = await setup();
  try {
    const f = e.flow();
    const { request } = f.start();
    assert.match(request, /^HAK4\./);
    const g = e.grant(f);
    f.verifyResponse(g.response);
    assert.deepEqual(f.importFile(g.file), { admins: ['admin'] });
    const before = e.rt.app.auth.list().length;
    assert.deepEqual(f.reset({ ten_dang_nhap: 'Admin', mat_khau: NEW_PW, mat_khau_lai: NEW_PW }), { ok: true });
    assert.equal((await e.call('auth.login', { ten_dang_nhap: 'admin', mat_khau: PW })).ok, false);
    assert.equal((await e.call('auth.login', { ten_dang_nhap: 'admin', mat_khau: NEW_PW })).ok, true);
    assert.equal((await e.call('auth.login', { ten_dang_nhap: 'nhap1', mat_khau: PW })).ok, true, 'tài khoản khác giữ nguyên');
    assert.equal(e.rt.app.auth.list().length, before);
    const log = e.rt.app.db.get(`SELECT * FROM audit_log WHERE action='AUTH_RESET_BY_LICENSE'`);
    assert.ok(log);
    assert.ok(!JSON.stringify(log).includes(NEW_PW) && !JSON.stringify(log).includes(PW), 'nhật ký không chứa mật khẩu');
    assert.ok(!JSON.stringify(log).includes(request), 'nhật ký không chứa mã yêu cầu đầy đủ');
    assert.match(JSON.parse(log.new_value).yeu_cau, /^[0-9a-f]{8}$/);
  } finally { e.done(); }
});

test('mở khóa tài khoản đang bị khóa do sai mật khẩu nhiều lần', async () => {
  const e = await setup();
  try {
    for (let i = 0; i < 5; i++) await e.call('auth.login', { ten_dang_nhap: 'admin', mat_khau: 'sai-mat-khau-' + i });
    assert.match((await e.call('auth.login', { ten_dang_nhap: 'admin', mat_khau: PW })).error, /Sai quá nhiều lần/);
    const f = e.flow(); goVerified(f, e);
    f.reset({ ten_dang_nhap: 'admin', mat_khau: NEW_PW, mat_khau_lai: NEW_PW });
    assert.equal((await e.call('auth.login', { ten_dang_nhap: 'admin', mat_khau: NEW_PW })).ok, true);
  } finally { e.done(); }
});

test('từ chối đúng lý do: khóa khác, mã của yêu cầu khác, yêu cầu cũ, máy khác, hết hạn, file/mã bị sửa', async () => {
  const e = await setup();
  try {
    const f = e.flow(); f.start();
    assert.equal(code(() => f.verifyResponse(issue(newIssuer(), f.enrollment.wire).response)), 'SIGNATURE');
    const other = e.flow(); other.start();
    assert.equal(code(() => f.verifyResponse(e.grant(other).response)), 'SIGNATURE');
    const old = e.grant(f); f.start();   // bắt đầu lại → yêu cầu cũ mất hiệu lực
    assert.equal(code(() => f.verifyResponse(old.response)), 'SIGNATURE');
    const g = e.grant(f); f.verifyResponse(g.response);
    assert.equal(code(() => f.importFile(old.file)), 'REQUEST');
    const wrongMachine = new RecoveryFlow({ guard: e.mkGuard(MACHINE_B), auth: () => e.rt.app.auth, now: () => e.clock.ms }); wrongMachine.start();
    const gb = e.grant(wrongMachine); wrongMachine.verifyResponse(gb.response);
    const asA = e.flow(); asA.start(); asA.verifyResponse(e.grant(asA).response);
    assert.equal(code(() => asA.importFile(gb.file)), 'REQUEST', 'file cấp cho máy khác');
    const exp = e.flow(); exp.start(); const ge = e.grant(exp, { issuedAt: NOW - 100, expiresAt: NOW - 1 }); exp.verifyResponse(ge.response);
    assert.equal(code(() => exp.importFile(ge.file)), 'EXPIRED');
    const tam = e.flow(); tam.start(); const gt = e.grant(tam); tam.verifyResponse(gt.response);
    const bad = Buffer.from(gt.file); bad[bad.length - 8] ^= 1;
    assert.ok(code(() => tam.importFile(bad)));
    assert.equal(code(() => tam.importFile(Buffer.alloc(40000, 65))), 'INVALID');
    assert.equal(tam.state, 'responseOk', 'thất bại không cấp quyền');
    assert.equal(code(() => tam.reset({ ten_dang_nhap: 'admin', mat_khau: NEW_PW, mat_khau_lai: NEW_PW })), 'STATE');
    assert.equal((await e.call('auth.login', { ten_dang_nhap: 'admin', mat_khau: PW })).ok, true, 'mật khẩu cũ vẫn nguyên sau mọi lần từ chối');
  } finally { e.done(); }
});

test('đúng thứ tự: không nạp file trước khi mã HAKA4 đạt, không đặt lại trước khi xác minh', async () => {
  const e = await setup();
  try {
    const f = e.flow();
    assert.equal(code(() => f.verifyResponse('HAKA4.x')), 'STATE');
    f.start(); const g = e.grant(f);
    assert.equal(code(() => f.importFile(g.file)), 'STATE');
    assert.equal(code(() => f.reset({ ten_dang_nhap: 'admin', mat_khau: NEW_PW, mat_khau_lai: NEW_PW })), 'STATE');
    f.verifyResponse(g.response);
    assert.equal(code(() => f.reset({ ten_dang_nhap: 'admin', mat_khau: NEW_PW, mat_khau_lai: NEW_PW })), 'STATE');
  } finally { e.done(); }
});

test('quyền đặt lại dùng một lần, hết hạn sau 10 phút, mất khi bắt đầu phiên mới', async () => {
  const e = await setup();
  try {
    let f = e.flow(); goVerified(f, e);
    f.reset({ ten_dang_nhap: 'admin', mat_khau: NEW_PW, mat_khau_lai: NEW_PW });
    assert.equal(code(() => f.reset({ ten_dang_nhap: 'admin', mat_khau: 'khac-mat-khau-3', mat_khau_lai: 'khac-mat-khau-3' })), 'STATE', 'dùng hai lần');
    f = e.flow(); goVerified(f, e);
    e.clock.ms += 10 * 60 * 1000 + 1;
    assert.equal(code(() => f.reset({ ten_dang_nhap: 'admin', mat_khau: NEW_PW, mat_khau_lai: NEW_PW })), 'EXPIRED');
    assert.equal(f.state, 'idle');
    f = e.flow(); goVerified(f, e);
    f.start();   // phiên mới hủy quyền cũ
    assert.equal(code(() => f.reset({ ten_dang_nhap: 'admin', mat_khau: NEW_PW, mat_khau_lai: NEW_PW })), 'STATE');
  } finally { e.done(); }
});

test('mật khẩu yếu/khác nhau/tên sai bị từ chối mà không đốt quyền; thử quá 5 lần thì hủy', async () => {
  const e = await setup();
  try {
    const f = e.flow(); goVerified(f, e);
    assert.equal(code(() => f.reset({ ten_dang_nhap: 'admin', mat_khau: NEW_PW, mat_khau_lai: 'khong-giong-1' })), 'INPUT');
    assert.match(code(() => f.reset({ ten_dang_nhap: 'admin', mat_khau: 'ngan', mat_khau_lai: 'ngan' })), /8 đến 128/);
    assert.match(code(() => f.reset({ ten_dang_nhap: 'nhap1', mat_khau: NEW_PW, mat_khau_lai: NEW_PW })), /quản trị đang hoạt động/, 'không phải quản trị');
    assert.match(code(() => f.reset({ ten_dang_nhap: 'khong-co', mat_khau: NEW_PW, mat_khau_lai: NEW_PW })), /quản trị đang hoạt động/);
    assert.equal(f.state, 'verified');
    assert.deepEqual(f.reset({ ten_dang_nhap: 'admin', mat_khau: NEW_PW, mat_khau_lai: NEW_PW }), { ok: true });
    const g = e.flow(); goVerified(g, e);
    for (let i = 0; i < 5; i++) code(() => g.reset({ ten_dang_nhap: 'admin', mat_khau: 'ngan', mat_khau_lai: 'ngan' }));
    assert.equal(g.state, 'idle', 'quá 5 lần thử sai thì hủy quyền');
  } finally { e.done(); }
});

test('chỉ khi phân quyền bật; AuthService không đặt lại được nếu thiếu bằng chứng của RecoveryFlow', async () => {
  const off = await setup({ authOn: false });
  try { assert.equal(code(() => off.flow().start()), 'DISABLED'); } finally { off.done(); }
  const e = await setup();
  try {
    const auth = e.rt.app.auth;
    assert.match(code(() => auth.resetAdminByRecovery(undefined, { ten_dang_nhap: 'admin', mat_khau: NEW_PW })), /xác nhận giấy phép/);
    assert.match(code(() => auth.resetAdminByRecovery('RECOVERY', { ten_dang_nhap: 'admin', mat_khau: NEW_PW })), /xác nhận giấy phép/);
    for (const ch of ['auth.resetAdminByRecovery', 'auth.recover', 'recover.reset', 'recover.start']) {
      const r = await e.call(ch, { ten_dang_nhap: 'admin', mat_khau: NEW_PW, mat_khau_lai: NEW_PW });
      assert.equal(r.ok, false, ch + ' không được có trong kênh API chung');
    }
    assert.equal((await e.call('auth.login', { ten_dang_nhap: 'admin', mat_khau: PW })).ok, true);
  } finally { e.done(); }
});

test('phục hồi không động tới giấy phép đang dùng; thất bại không làm mất giấy phép', async () => {
  const e = await setup();
  try {
    const guard = e.mkGuard(); const en = guard.newEnrollment();
    en.accept(issue(e.issuer, en.wire, { issuedAt: NOW - 60, expiresAt: NOW + 86400 }).file);
    const saved = fs.readFileSync(guard.file);
    const f = new RecoveryFlow({ guard, auth: () => e.rt.app.auth, now: () => e.clock.ms });
    goVerified(f, e);
    f.reset({ ten_dang_nhap: 'admin', mat_khau: NEW_PW, mat_khau_lai: NEW_PW });
    assert.deepEqual(fs.readFileSync(guard.file), saved, 'giấy phép đã lưu không bị ghi lại');
    assert.equal(guard.check().ok, true);
    const f2 = new RecoveryFlow({ guard, auth: () => e.rt.app.auth, now: () => e.clock.ms }); f2.start();
    assert.ok(code(() => f2.verifyResponse('HAKA4.sai')));
    assert.equal(guard.check().ok, true);
  } finally { e.done(); }
});
