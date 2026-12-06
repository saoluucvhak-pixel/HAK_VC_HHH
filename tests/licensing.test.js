'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const L = require('../src/licensing');
const { newIssuer, issue, sign, DEFAULT_COMPANY } = require('./helpers/test-issuer');

const MACHINE_A = L.fingerprint(() => ({ machine: 'GUID-A', serial: 'SERIAL-A' }));
const MACHINE_B = L.fingerprint(() => ({ machine: 'GUID-B', serial: 'SERIAL-B' }));
const NOW = 1_800_000_000;

function protector() {
  const key = crypto.randomBytes(32);
  return {
    encrypt: (b) => { const iv = crypto.randomBytes(12); const c = crypto.createCipheriv('aes-256-gcm', key, iv); const e = Buffer.concat([c.update(b), c.final()]); return Buffer.concat([iv, c.getAuthTag(), e]); },
    decrypt: (b) => { const d = crypto.createDecipheriv('aes-256-gcm', key, b.subarray(0, 12)); d.setAuthTag(b.subarray(12, 28)); return Buffer.concat([d.update(b.subarray(28)), d.final()]); },
  };
}
function env({ machine = MACHINE_A, now = NOW } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vclic-'));
  const issuer = newIssuer(); const prot = protector(); const file = path.join(dir, 'license.haklic');
  const clock = { now };
  const guard = (over = {}) => new L.LicenseGuard({ file, protector: prot, publicKey: issuer.x, machine: () => machine, now: () => clock.now, ...over });
  return { dir, issuer, prot, file, clock, guard, done: () => fs.rmSync(dir, { recursive: true, force: true }) };
}
const grant = (e, enrollment, opts) => issue(e.issuer, enrollment.wire, { issuedAt: NOW - 60, expiresAt: NOW + 86400, ...opts });
const msg = (fn) => { try { fn(); } catch (err) { return err.message; } return null; };
const code = (fn) => { try { fn(); } catch (err) { return err.code || err.message; } return null; };

test('khóa công khai HAK trong app khớp SHA-256 chính thức; bản phát hành không có khóa thử', () => {
  const policy = L.loadPolicy(path.join(os.tmpdir(), 'khong-ton-tai.json'));
  assert.equal(policy.qa, false);
  assert.equal(policy.publicKey, 'aS9Vy_CfraLPjzI_TEcJWjDoccAnhxdN_E54iPQOE_E');
  assert.equal(crypto.createHash('sha256').update(L.decode(policy.publicKey, 32)).digest('hex'), 'd30874bfa60984599b21222284e9b1a14bcd41146f947771531b99b3cf07b34a');
  assert.equal(fs.existsSync(path.join(__dirname, '..', 'src', 'licensing', 'policy.qa.json')), false);
});

test('mã yêu cầu HAK4.: đúng định dạng, nonce 16 byte, khóa X25519 32 byte, mỗi phiên khác nhau', () => {
  const a = L.newSession(MACHINE_A); const b = L.newSession(MACHINE_A);
  assert.match(a.wire, /^HAK4\.[A-Za-z0-9_-]+$/);
  const json = JSON.parse(Buffer.from(a.wire.slice(5), 'base64url').toString('utf8'));
  assert.deepEqual(Object.keys(json), ['product', 'machine', 'nonce', 'key']);
  assert.equal(json.product, 'com.hakgroup.vccost');
  assert.equal(json.machine, MACHINE_A);
  assert.equal(L.decode(json.nonce, 16).length, 16);
  assert.equal(L.decode(json.key, 32).length, 32);
  assert.notEqual(a.wire, b.wire);
  assert.notEqual(JSON.parse(Buffer.from(b.wire.slice(5), 'base64url')).nonce, json.nonce);
  assert.equal(L.decode(a.secret, 32).length, 32);
});

test('mã máy: công thức hak-device-v1, bỏ giá trị giả của nhà sản xuất, ổn định giữa các lần gọi', () => {
  const expected = crypto.createHash('sha256').update('hak-device-v1\nGUID-A\nSERIAL-A').digest().subarray(0, 16).toString('base64url');
  assert.equal(MACHINE_A, expected);
  assert.notEqual(MACHINE_A, MACHINE_B);
  for (const v of ['', '  ', '0000', 'FFFF', '00-00', 'Default string', 'To be filled by O.E.M.', 'unknown', 'None', 'Not Specified', 'System Serial Number']) assert.equal(L.normalize(v), null, v);
  assert.equal(L.normalize(' abc-1 '), 'ABC-1');
  assert.equal(L.fingerprint(() => ({ machine: 'GUID-A', serial: 'SERIAL-A' })), MACHINE_A);
  assert.throws(() => L.fingerprint(() => ({ machine: null, serial: 'X' })), /định danh/);
});

test('kích hoạt đủ cả mã HAKA4. và file .haksetup; lưu được và mở lại sau khởi động', () => {
  const e = env();
  try {
    const g = e.guard();
    assert.equal(g.check().ok, false);
    assert.equal(g.check().code, 'MISSING');
    const en = g.newEnrollment();
    const { file, response } = grant(e, en);
    en.verifyResponse(response);
    en.verifyResponse(response.replace('HAKA4.', 'HAKA4.\n  ').replace(/(.{20})/g, '$1 '));   // người dùng dán có khoảng trắng/xuống dòng
    assert.equal(g.check().ok, false, 'chưa nạp file thì chưa mở khóa');
    assert.equal(en.accept(file).expiresAt, NOW + 86400);
    assert.equal(g.check().ok, true);
    assert.equal(g.stillValid(), true);
    assert.equal(e.guard().check().ok, true, 'mở lại bằng đối tượng mới (như khởi động lại) vẫn hợp lệ');
    assert.ok(!fs.readFileSync(e.file).includes(Buffer.from(en.wire)), 'file lưu phải được mã hóa, không chứa mã yêu cầu dạng rõ');
  } finally { e.done(); }
});

test('từ chối: mã trả lời của khóa khác, mã trả lời của yêu cầu khác, file bị sửa, chữ ký bị sửa', () => {
  const e = env();
  try {
    const en = e.guard().newEnrollment(); const other = e.guard().newEnrollment();
    const good = grant(e, en);
    const stranger = newIssuer();
    assert.equal(code(() => en.verifyResponse(issue(stranger, en.wire).response)), 'SIGNATURE');
    assert.equal(code(() => en.verifyResponse(grant(e, other).response)), 'SIGNATURE');
    assert.match(msg(() => en.verifyResponse('abc')), /HAKA4/);
    const env_ = JSON.parse(good.file.toString());
    const body = JSON.parse(Buffer.from(env_.body, 'base64url'));
    const forged = (patch) => {
      const b = Buffer.from(JSON.stringify({ ...body, ...patch })).toString('base64url');
      return Buffer.from(JSON.stringify({ format: env_.format, body: b, signature: env_.signature }));
    };
    assert.equal(code(() => en.accept(forged({ expiresAt: body.expiresAt + 99999 }))), 'SIGNATURE', 'sửa hạn dùng');
    assert.equal(code(() => en.accept(Buffer.from(JSON.stringify({ ...env_, signature: sign(stranger, 'x') })))), 'SIGNATURE');
    const flipped = Buffer.from(good.file); flipped[flipped.length - 8] ^= 1;
    assert.ok(code(() => en.accept(flipped)));
    assert.match(msg(() => en.accept(Buffer.from(JSON.stringify({ ...env_, format: 'haksetup-ed25519-v3' })))), /\.haksetup do HAK/);
    assert.ok(code(() => en.accept(Buffer.alloc(0))));
    assert.ok(code(() => en.accept(Buffer.alloc(40000, 65))));
    assert.equal(e.guard().check().code, 'MISSING', 'mọi lần từ chối đều không được lưu gì');
    // chữ ký đúng nhưng thân file ký bởi khóa khác
    const reSigned = Buffer.from(JSON.stringify({ format: env_.format, body: env_.body, signature: sign(stranger, 'hak-setup-v4\n' + env_.body) }));
    assert.equal(code(() => en.accept(reSigned)), 'SIGNATURE');
    en.accept(good.file);
    assert.equal(e.guard().check().ok, true);
  } finally { e.done(); }
});

test('từ chối: yêu cầu cũ, máy khác, mã app khác, hết hạn, chưa hiệu lực', () => {
  const e = env();
  try {
    const old = e.guard().newEnrollment(); const fresh = e.guard().newEnrollment();
    assert.equal(code(() => fresh.accept(grant(e, old).file)), 'REQUEST', 'file của yêu cầu cũ');
    // máy khác: yêu cầu tạo trên máy B nhưng nạp trên máy A (giả mạo sao chép mã)
    const onB = env({ machine: MACHINE_B }); 
    const reqB = new L.LicenseGuard({ file: e.file, protector: e.prot, publicKey: e.issuer.x, machine: () => MACHINE_B, now: () => NOW }).newEnrollment();
    const asA = e.guard().newEnrollment();
    const fileB = issue(e.issuer, reqB.wire, { issuedAt: NOW - 1, expiresAt: NOW + 1000 }).file;
    assert.equal(code(() => asA.accept(fileB)), 'REQUEST');
    onB.done();
    // mã app khác: yêu cầu cho sản phẩm khác
    const wrongApp = L.newSession(MACHINE_A, 'com.hakgroup.baocaongay');
    const wrongFile = issue(e.issuer, wrongApp.wire, { issuedAt: NOW - 1, expiresAt: NOW + 1000 }).file;
    assert.equal(code(() => L.openSetup(wrongFile, e.issuer.x, wrongApp, MACHINE_A, { now: NOW })), 'DEVICE');
    assert.equal(code(() => L.openSetup(wrongFile, e.issuer.x, wrongApp, MACHINE_A, { product: 'com.hakgroup.baocaongay', now: NOW })), null, 'cùng cặp app khớp thì mở được (đối chứng)');
    // hết hạn / chưa hiệu lực
    const en = e.guard().newEnrollment();
    assert.equal(code(() => en.accept(grant(e, en, { issuedAt: NOW - 100, expiresAt: NOW - 1 }).file)), 'EXPIRED');
    assert.equal(code(() => en.accept(grant(e, en, { issuedAt: NOW + 100, expiresAt: NOW + 200 }).file)), 'EXPIRED');
    assert.equal(code(() => en.accept(grant(e, en, { issuedAt: NOW - 10, expiresAt: NOW - 10 }).file)), 'EXPIRED');
  } finally { e.done(); }
});

test('mỗi lần chạy kiểm tra lại: hết hạn, đổi máy, file bị sửa/xóa, sao chép sang máy khác đều bị khóa', () => {
  const e = env();
  try {
    const g = e.guard(); const en = g.newEnrollment();
    en.accept(grant(e, en).file);
    assert.equal(g.check().ok, true);
    e.clock.now = NOW + 86400 + 1;
    assert.equal(g.check().code, 'EXPIRED'); assert.equal(g.stillValid(), false);
    e.clock.now = NOW;
    assert.equal(e.guard({ machine: () => MACHINE_B }).check().code, 'DEVICE', 'chép file giấy phép sang máy khác');
    const bytes = fs.readFileSync(e.file); const tampered = Buffer.from(bytes); tampered[40] ^= 1; fs.writeFileSync(e.file, tampered);
    assert.equal(e.guard().check().ok, false, 'file lưu bị sửa');
    fs.writeFileSync(e.file, bytes); assert.equal(e.guard().check().ok, true);
    assert.equal(new L.LicenseGuard({ file: e.file, protector: protector(), publicKey: e.issuer.x, machine: () => MACHINE_A, now: () => NOW }).check().ok, false, 'không giải mã được bằng vùng bảo vệ khác');
    assert.equal(e.guard({ publicKey: newIssuer().x }).check().code, 'SIGNATURE', 'đổi khóa công khai của HAK');
    fs.unlinkSync(e.file); assert.equal(e.guard().check().code, 'MISSING');
  } finally { e.done(); }
});

test('cài lại cần phê duyệt tạo yêu cầu mới; file của lần cài trước không dùng lại được', () => {
  const e = env();
  try {
    const g = e.guard(); const first = g.newEnrollment(); const firstGrant = grant(e, first);
    first.accept(firstGrant.file);
    const second = g.newEnrollment();
    assert.notEqual(second.wire, first.wire);
    assert.equal(code(() => second.accept(firstGrant.file)), 'REQUEST');
    assert.equal(g.check().ok, true, 'thất bại khi cài lại không làm mất giấy phép đang dùng');
    second.accept(grant(e, second).file);
    assert.equal(g.check().ok, true);
  } finally { e.done(); }
});

test('tải trọng cấu hình: cần thông tin công ty; {}/mảng/null bị từ chối; ciphertext sai bị từ chối', () => {
  const e = env();
  try {
    const g = e.guard();
    const none = g.newEnrollment();
    assert.equal(code(() => none.accept(grant(e, none, { company: {} }).file)), 'COMPANY', 'giấy phép {} không còn đủ: cần công ty');
    assert.equal(g.check().code, 'MISSING', 'không lưu gì khi thiếu thông tin công ty');
    const arr = g.newEnrollment();
    assert.equal(code(() => arr.accept(issue(e.issuer, arr.wire, { issuedAt: NOW - 1, expiresAt: NOW + 99, company: [] }).file)), 'INVALID');
    const nul = g.newEnrollment();
    assert.equal(code(() => nul.accept(issue(e.issuer, nul.wire, { issuedAt: NOW - 1, expiresAt: NOW + 99, company: null }).file)), 'INVALID');
    const real = g.newEnrollment();
    assert.ok(real.accept(grant(e, real).file).company.ten);
    assert.equal(g.check().ok, true);
    // sửa ciphertext rồi KÝ LẠI bằng khóa HAK: GCM phải bắt được
    const bad = g.newEnrollment(); const f = JSON.parse(issue(e.issuer, bad.wire, { issuedAt: NOW - 1, expiresAt: NOW + 99 }).file.toString());
    const b = JSON.parse(Buffer.from(f.body, 'base64url')); const ct = Buffer.from(b.ciphertext, 'base64url'); ct[0] ^= 1; b.ciphertext = ct.toString('base64url');
    const body = Buffer.from(JSON.stringify(b)).toString('base64url');
    const file = Buffer.from(JSON.stringify({ format: f.format, body, signature: sign(e.issuer, 'hak-setup-v4\n' + body) }));
    assert.equal(code(() => bad.accept(file)), 'DECRYPT');
    assert.equal(g.check().ok, true, 'giấy phép cũ vẫn nguyên sau lần nạp lỗi');
  } finally { e.done(); }
});

test('Base64URL nghiêm ngặt: từ chối đệm "=", ký tự lạ, độ dài sai, dạng không chuẩn', () => {
  for (const bad of ['', 'AAAA=', 'AA+A', 'AA/A', 'AA A', 'AB']) assert.throws(() => L.decode(bad), /không hợp lệ/, JSON.stringify(bad));
  assert.throws(() => L.decode('AAAA', 16), /không hợp lệ/);
  assert.equal(L.decode(Buffer.alloc(16, 7).toString('base64url'), 16).length, 16);
});

test('DPAPI (chỉ Windows): mã hóa/giải mã qua PowerShell, bị từ chối khi dữ liệu bị sửa', { skip: process.platform !== 'win32' }, () => {
  const { dpapi } = require('../src/licensing/dpapi');
  const p = dpapi();
  const secret = Buffer.from(JSON.stringify({ wire: 'HAK4.x', ghi_chu: 'tiếng Việt có dấu' }), 'utf8');
  const sealed = p.encrypt(secret);
  assert.ok(!sealed.includes(Buffer.from('HAK4')), 'dữ liệu đã mã hóa');
  assert.deepEqual(p.decrypt(sealed), secret);
  const bad = Buffer.from(sealed); bad[bad.length - 3] ^= 1;
  assert.throws(() => p.decrypt(bad));
});

test('DPAPI: dựng đúng lệnh PowerShell và truyền dữ liệu qua stdin Base64 (kiểm bằng bộ chạy giả, mọi nền tảng)', () => {
  const { dpapi, SCRIPT } = require('../src/licensing/dpapi');
  const calls = [];
  const p = dpapi((file, args, opts) => { calls.push({ file, args, opts }); return Buffer.from('KET-QUA').toString('base64'); });
  assert.equal(p.encrypt(Buffer.from('abc')).toString(), 'KET-QUA');
  assert.equal(calls[0].file, 'powershell.exe');
  assert.equal(calls[0].opts.input, Buffer.from('abc').toString('base64'));
  assert.match(calls[0].args.at(-1), /ProtectedData\]::Protect\(/);
  assert.match(SCRIPT('Unprotect'), /Unprotect\(\$b,\$e,/);
  assert.match(SCRIPT('Protect'), /com\.hakgroup\.vccost/);
});

test('dung sai khi KHÔNG đọc được serial: dùng serial đã lưu lúc kích hoạt; serial khác hoặc MachineGuid khác vẫn bị từ chối', () => {
  const e = env();
  try {
    let ids = { machine: 'GUID-A', serial: 'SERIAL-A' };
    const g = e.guard({ identity: () => ids, machine: undefined });
    const en = g.newEnrollment();
    en.accept(issue(e.issuer, en.wire, { issuedAt: NOW - 60, expiresAt: NOW + 86400, company: DEFAULT_COMPANY }).file);
    assert.equal(g.check().ok, true);
    assert.deepEqual(g._read().ids, { machine: 'GUID-A', serial: 'SERIAL-A' }, 'định danh lúc kích hoạt được lưu trong kho bảo vệ');
    ids = { machine: 'GUID-A', serial: '' };
    assert.equal(g.check().ok, true, 'PowerShell không đọc được serial lần này nhưng MachineGuid đúng → vẫn mở');
    ids = { machine: 'GUID-A', serial: 'KHAC' };
    assert.equal(g.check().code, 'DEVICE', 'đọc được serial mà khác (đổi phần cứng) → từ chối');
    ids = { machine: 'GUID-B', serial: '' };
    assert.equal(g.check().code, 'DEVICE', 'MachineGuid khác (chép sang máy khác) → từ chối dù serial trống');
    assert.match(g.check().reason, /không đọc được số serial phần cứng.*PowerShell/, 'từ chối khi serial trống thì nói rõ nguyên nhân có thể là PowerShell/WMI');
    assert.equal(g.check().reason.includes('Giấy phép không khớp mã máy'), true);
    ids = { machine: 'GUID-B', serial: 'SERIAL-A' };
    assert.equal(g.check().code, 'DEVICE');
    // kích hoạt khi serial trống: không có gì để dung sai, mã máy vẫn ổn định
    ids = { machine: 'GUID-C', serial: '' };
    const g2 = e.guard({ identity: () => ids, machine: undefined }); const en2 = g2.newEnrollment();
    en2.accept(issue(e.issuer, en2.wire, { issuedAt: NOW - 60, expiresAt: NOW + 86400 }).file);
    assert.equal(g2.check().ok, true);
    ids = { machine: 'GUID-C', serial: 'MOI-XUAT-HIEN' };
    assert.equal(g2.check().code, 'DEVICE');
  } finally { e.done(); }
});

test('chống lùi đồng hồ: lùi quá 36 giờ so với lần kiểm tra trước bị khóa; lệch nhỏ thì cho qua; mốc giờ chỉ ghi khi qua 1 giờ', () => {
  const e = env();
  try {
    const g = e.guard(); const en = g.newEnrollment();
    en.accept(issue(e.issuer, en.wire, { issuedAt: NOW - 60, expiresAt: NOW + 86400 * 30, company: DEFAULT_COMPANY }).file);
    assert.equal(g._read().lastSeen, NOW, 'kích hoạt ghi mốc giờ');
    e.clock.now = NOW + 600; assert.equal(g.check().ok, true); assert.equal(g._read().lastSeen, NOW, 'chưa qua 1 giờ: không ghi lại');
    e.clock.now = NOW + 7200; assert.equal(g.check().ok, true); assert.equal(g._read().lastSeen, NOW + 7200, 'qua 1 giờ: ghi mốc mới');
    const D5 = NOW + 86400 * 5; e.clock.now = D5; assert.equal(g.check().ok, true); assert.equal(g._read().lastSeen, D5);
    e.clock.now = D5 - 10 * 3600; assert.equal(g.check().ok, true, 'lùi 10 giờ (đổi múi giờ/chỉnh nhẹ) vẫn cho qua');
    e.clock.now = D5 - 40 * 3600;
    const bad = g.check(); assert.equal(bad.ok, false); assert.equal(bad.code, 'CLOCK'); assert.match(bad.reason, /Đồng hồ máy/);
    assert.equal(g.company(), null, 'bị khóa thì không còn thông tin công ty');
    e.clock.now = D5 + 3600; assert.equal(g.check().ok, true, 'chỉnh lại đúng giờ thì mở lại');
    // kịch bản kéo dài giấy phép: dùng tới sát hạn, lùi đồng hồ về đầu hạn
    e.clock.now = NOW + 86400 * 29; assert.equal(g.check().ok, true);
    e.clock.now = NOW + 86400 * 2; assert.equal(g.check().code, 'CLOCK');
    // giấy phép cũ chưa có mốc giờ: không bị khóa oan, mốc được ghi từ lần kiểm tra đầu
    const stored = g._read(); delete stored.lastSeen; delete stored.clockBound; g._write(stored);
    if (require('node:fs').existsSync(g.clockFile)) require('node:fs').unlinkSync(g.clockFile);
    e.clock.now = NOW + 86400 * 20; assert.equal(g.check().ok, true); assert.equal(g._read().lastSeen, NOW + 86400 * 20);
  } finally { e.done(); }
});

test('gia hạn: tiến trình dừng trước/sau commit, mở lại đúng giấy phép và chặn phát lại', () => {
  const { spawnSync } = require('node:child_process');
  for (const phase of ['before', 'after']) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-renew-crash-'));
    try {
      const run = (mode) => spawnSync(process.execPath, ['-e', `
        const assert = require('node:assert/strict');
        const fs = require('node:fs');
        const path = require('node:path');
        const { LicenseGuard, fingerprint } = require('./src/licensing');
        const { newIssuer, issue } = require('./tests/helpers/test-issuer');
        const [dir, phase, mode] = process.argv.slice(1);
        const settings = path.join(dir, 'fixture.json');
        const fixture = fs.existsSync(settings) ? JSON.parse(fs.readFileSync(settings, 'utf8')) : { issuer: newIssuer() };
        // Chỉ trong test: dữ liệu giả và protector không phụ thuộc Windows/DPAPI.
        const g = new LicenseGuard({file: path.join(dir, 'license.haklic'),
          now: () => 1800000000, publicKey: fixture.issuer.x,
          protector: { encrypt: (b) => b, decrypt: (b) => b },
          machine: () => fingerprint(() => ({machine: 'QA', serial: 'QA'}))});
        const activate = (en, expiresAt) => issue(fixture.issuer, en.wire, {issuedAt: 1799999999, expiresAt}).file;
        if (mode === 'crash') {
          const first = g.newEnrollment();
          const initial = activate(first, 1800010000);
          g.enrollmentFrom(first.session).accept(initial);
          const second = g.newEnrollment();
          const next = activate(second, 1800020000);
          // Test issuer ephemeral; fixture chứa đúng hai credential thử và không vào repo.
          fs.writeFileSync(settings, JSON.stringify({issuer: {x: fixture.issuer.x}, first: first.session, initial: initial.toString('base64')}));
          const write = g._writeLicenseBytes.bind(g);
          g._writeLicenseBytes = (bytes) => {
            if (phase === 'after') write(bytes);
            process.exit(73);
          };
          g.enrollmentFrom(second.session).accept(next);
          assert.fail('đáng lẽ tiến trình đã dừng trong giao dịch');
        }
        assert.ok(fs.existsSync(g.journalFile));
        const result = g.check();
        assert.equal(result.ok, true, result.reason);
        assert.equal(result.expiresAt, phase === 'after' ? 1800020000 : 1800010000);
        assert.equal(fs.existsSync(g.journalFile), false);
        assert.throws(() => g.enrollmentFrom(fixture.first).accept(Buffer.from(fixture.initial, 'base64')), {code: 'REPLAY'});
      `, dir, phase, mode], { cwd: path.join(__dirname, '..'), encoding: 'utf8' });
      const crash = run('crash');
      assert.equal(crash.status, 73, crash.stderr);
      const recover = run('recover');
      assert.equal(recover.status, 0, recover.stderr);
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  }
});

test('journal gia hạn hỏng từ chối mở và giữ nguyên giấy phép', () => {
  const e = env();
  try {
    const g = e.guard(); const en = g.newEnrollment();
    en.accept(grant(e, en).file);
    const saved = fs.readFileSync(e.file);
    fs.writeFileSync(g.journalFile, '{}');
    assert.equal(g.check().code, 'RENEWAL_JOURNAL');
    assert.deepEqual(fs.readFileSync(e.file), saved);
  } finally { e.done(); }
});
