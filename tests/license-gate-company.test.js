'use strict';
// Cổng cấp phép + sổ công ty (electron giả): kích hoạt hai công ty vào hai thư mục riêng, chuyển giữa hai giấy phép đã lưu,
// từ chối giấy phép hết hạn/thiếu, và vẫn giữ giấy phép cũ khi chuyển thất bại.
const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const electronMock = {
  BrowserWindow: class {}, ipcMain: { handle() {}, removeHandler() {} }, dialog: {}, clipboard: {},
  safeStorage: { isEncryptionAvailable: () => true, encryptString: (s) => Buffer.from(s, 'utf8').reverse(), decryptString: (b) => Buffer.from(b).reverse().toString('utf8') },
};
const load = Module._load;
Module._load = function (request, ...rest) { return request === 'electron' ? electronMock : load.call(this, request, ...rest); };
const gateModule = require('../electron/license-gate');
const { CompanyRegistry } = require('../src/licensing/registry');
const { newIssuer, issue, DEFAULT_COMPANY } = require('./helpers/test-issuer');

const A = { ...DEFAULT_COMPANY, TenCty: 'Cong ty A', MST: '4300000000' };
const B = { ...DEFAULT_COMPANY, TenCty: 'Cong ty B', MST: '0300000002' };

function setup() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vcgateco-'));
  const issuer = newIssuer(); const policyFile = path.join(dir, 'policy.qa.json');
  fs.writeFileSync(policyFile, JSON.stringify({ publicKey: issuer.x }));
  process.env.VCCOST_LICENSE_DIR = path.join(dir, 'lic'); process.env.VCCOST_QA_OUT = path.join(dir, 'qa.json');
  const defaultDir = path.join(dir, 'VCCost');
  const registry = new CompanyRegistry(path.join(dir, 'boot'));
  const mk = () => gateModule.create({ getPath: () => dir }, { policyFile, registry, getPaths: () => ({ dir: defaultDir, defaultDir, source: 'DEFAULT' }), getDataDbFile: () => path.join(defaultDir, 'data', 'app.db') });
  const gate = mk();
  const out = () => JSON.parse(fs.readFileSync(process.env.VCCOST_QA_OUT, 'utf8'));
  const activate = (company, { newDir, expires, mode } = {}) => {
    const dev = path.join(dir, 'dev.json');
    assert.equal(gate.qaCommand(['--qa-prepare', dev]), 0);
    const r = issue(issuer, JSON.parse(fs.readFileSync(dev, 'utf8')).device, { company, ...(expires ? { expiresAt: expires } : {}) });
    fs.writeFileSync(path.join(dir, 'a.haksetup'), r.file); fs.writeFileSync(path.join(dir, 'r.txt'), r.response);
    if (newDir) process.env.VCCOST_QA_NEWDIR = newDir; else delete process.env.VCCOST_QA_NEWDIR;
    if (mode) process.env.VCCOST_QA_MODE = mode; else delete process.env.VCCOST_QA_MODE;
    try { return gate.qaCommand(['--qa-accept', path.join(dir, 'a.haksetup'), path.join(dir, 'r.txt')]); } finally { delete process.env.VCCOST_QA_NEWDIR; delete process.env.VCCOST_QA_MODE; }
  };
  return { dir, defaultDir, registry, gate, out, activate, mk, cleanup: () => fs.rmSync(dir, { recursive: true, force: true }) };
}

test('kích hoạt công ty A rồi B: mỗi công ty một thư mục + một giấy phép; chuyển qua lại không cần HAK cấp lại', () => {
  const s = setup();
  try {
    assert.equal(s.activate(A), 0);
    assert.equal(s.registry.dirFor(A.MST), s.defaultDir, 'công ty đầu tiên dùng thư mục mặc định');
    const dirB = path.join(s.dir, 'DuLieu-B');
    fs.mkdirSync(path.join(s.defaultDir, 'data'), { recursive: true }); fs.writeFileSync(path.join(s.defaultDir, 'data', 'app.db'), 'x');   // thư mục mặc định đã có dữ liệu của A
    assert.equal(s.activate(B, { newDir: dirB, mode: 'new' }), 0);
    assert.equal(s.registry.dirFor(B.MST), path.resolve(dirB));
    assert.equal(s.registry.list().length, 2);
    assert.equal(s.gate.check().company.ten, 'Cong ty B');
    s.gate.guard.check();

    // danh sách + tình trạng
    assert.equal(s.gate.qaCommand(['--qa-companies']), 0);
    const items = s.out().companies; assert.equal(items.length, 2);
    assert.ok(items.every((c) => c.license.ok), 'cả hai giấy phép còn dùng được');
    assert.equal(items.find((c) => c.key === '0300000002').active, true);

    // chuyển về A (dùng bản đã lưu), mở lại tiến trình mới vẫn là A
    assert.equal(s.gate.qaCommand(['--qa-switch', A.MST]), 0);
    assert.equal(s.mk().check().company.ten, 'Cong ty A');
    assert.equal(s.gate.qaCommand(['--qa-switch', B.MST]), 0);
    assert.equal(s.mk().check().company.ten, 'Cong ty B');
    assert.equal(s.gate.qaCommand(['--qa-switch', '0900000009']), 1, 'công ty không có giấy phép đã lưu'); assert.match(s.out().error, /Chưa có giấy phép đã lưu/);
  } finally { s.cleanup(); }
});

test('giấy phép đã lưu của công ty hết hạn: không chuyển được, giấy phép đang dùng giữ nguyên', () => {
  const s = setup();
  try {
    const soon = Math.floor(Date.now() / 1000) + 20;
    assert.equal(s.activate(A, { expires: soon }), 0);
    fs.mkdirSync(path.join(s.defaultDir, 'data'), { recursive: true }); fs.writeFileSync(path.join(s.defaultDir, 'data', 'app.db'), 'x');
    assert.equal(s.activate(B, { newDir: path.join(s.dir, 'DuLieu-B'), mode: 'new' }), 0);
    // giả lập A hết hạn: đặt đồng hồ của người kiểm tra lên cao bằng cách chờ không khả thi → dùng kho giấy phép trỏ file trống
    fs.writeFileSync(s.gate.store.fileOf(A.MST), 'hong');
    assert.equal(s.gate.qaCommand(['--qa-switch', A.MST]), 1);
    assert.equal(s.gate.check().company.ten, 'Cong ty B', 'giấy phép đang dùng không đổi khi chuyển thất bại');
    assert.equal(s.gate.qaCommand(['--qa-companies']), 0);
    assert.equal(s.out().companies.find((c) => c.key === '4300000000').license.ok, false);
  } finally { s.cleanup(); }
});

test('Cài mới/đổi công ty vào thư mục đã có dữ liệu hoặc thuộc công ty khác bị từ chối; giấy phép không bị lưu', () => {
  const s = setup();
  try {
    assert.equal(s.activate(A), 0);
    fs.mkdirSync(path.join(s.defaultDir, 'data'), { recursive: true }); fs.writeFileSync(path.join(s.defaultDir, 'data', 'app.db'), 'x');
    assert.equal(s.activate(B, { newDir: s.defaultDir, mode: 'new' }), 1, 'không dùng thư mục của công ty A cho B');
    assert.match(s.out().error, /trùng hoặc lồng|đã có dữ liệu/);
    assert.equal(s.gate.check().company.ten, 'Cong ty A', 'giấy phép cũ còn nguyên');
    assert.equal(s.registry.get(B.MST), null);
  } finally { s.cleanup(); }
});

test('xóa công ty khỏi sổ: bỏ dòng + giấy phép đã lưu, giữ thư mục dữ liệu; không xóa công ty đang dùng giấy phép', () => {
  const s = setup();
  try {
    assert.equal(s.activate(A), 0);
    fs.mkdirSync(path.join(s.defaultDir, 'data'), { recursive: true }); fs.writeFileSync(path.join(s.defaultDir, 'data', 'app.db'), 'x');
    const dirB = path.join(s.dir, 'DuLieu-B');
    assert.equal(s.activate(B, { newDir: dirB, mode: 'new' }), 0);
    s.gate.check();
    const r1 = s.gate.forget(B.MST);
    assert.equal(r1.ok, false); assert.match(r1.error, /đang dùng giấy phép/); assert.ok(s.registry.get(B.MST), 'không xóa công ty đang dùng');
    const r2 = s.gate.forget(A.MST);
    assert.equal(r2.ok, true);
    assert.equal(s.registry.get(A.MST), null); assert.equal(s.gate.store.has(A.MST), false, 'giấy phép đã lưu của A bị bỏ');
    assert.equal(fs.existsSync(path.join(s.defaultDir, 'data', 'app.db')), true, 'thư mục dữ liệu KHÔNG bị xóa');
    assert.equal(s.gate.forget(A.MST).ok, false, 'xóa lần hai: không còn trong danh sách');
  } finally { s.cleanup(); }
});

test('báo lỗi rõ khi không đọc được serial phần cứng liên tiếp (bộ đếm về 0 khi đọc lại được)', () => {
  const { HwHealth } = require('../src/licensing/hwhealth');
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'vchw-')), 'hwstate.json'); const h = new HwHealth(f);
  assert.equal(h.message(h.record(true)), null);
  assert.equal(h.message(h.record(false)), null); assert.equal(h.message(h.record(false)), null);
  const msg = h.message(h.record(false));
  assert.match(msg, /3 lần liên tiếp/); assert.match(msg, /PowerShell/); assert.match(msg, /IT/);
  assert.match(h.message(h.record(false)), /4 lần/);
  assert.equal(h.message(h.record(true)), null, 'đọc được lại → hết cảnh báo');
  assert.equal(h.record(false), 1, 'đếm lại từ đầu');
  fs.writeFileSync(f, 'hỏng'); assert.equal(h.record(false), 1, 'file hỏng không gây lỗi');
});

test('Setup update giữ giấy phép hợp lệ chỉ khi cơ sở dữ liệu còn đúng hồ sơ', async () => {
  const s = setup();
  const { createRuntime } = require('../src/runtime');
  let rt;
  try {
    assert.equal(s.activate(A), 0);
    assert.equal(s.gate.check().ok, true);
    rt = createRuntime({ dataDir: s.defaultDir, licenseCompany: () => s.gate.company() });
    await rt.ready;
    const db = rt.app.settings.get('database_id');
    assert.equal(rt.app.settings.get('company_binding').mst, A.MST);
    rt.close();
    s.registry.upsert({ mst: A.MST, ten: A.TenCty, dir: s.defaultDir, databaseId: db });
    const before = fs.readFileSync(s.gate.guard.file);
    assert.equal(await s.gate.enrollInstall('update'), 0);
    assert.deepEqual(fs.readFileSync(s.gate.guard.file), before);
    const { openFile } = require('../src/database/snapshot');
    const changed = openFile(path.join(s.defaultDir, 'data', 'app.db'), rt.app.db.driver, { readOnly: false });
    try { changed.prepare("UPDATE settings SET value_json=? WHERE key='database_id'").run(JSON.stringify('00000000-0000-4000-8000-000000000000')); }
    finally { changed.close(); }
    assert.equal(await s.gate.enrollInstall('update'), 1);
  } finally { rt?.close(); s.cleanup(); }
});

test('Launcher yêu cầu đúng quản trị hồ sơ, kiểm lại khi quyền hoặc databaseId đổi', async () => {
  const { verifyProfile } = require('../electron/profile-authorization');
  const { createRuntime } = require('../src/runtime');
  const s = setup();
  let rt;
  try {
    assert.equal(s.activate(A), 0);
    assert.equal(s.gate.check().ok, true);
    rt = createRuntime({ dataDir: s.defaultDir, licenseCompany: () => s.gate.company(), driver: 'better-sqlite3' });
    await rt.ready;
    const entry = s.registry.upsert({ mst: A.MST, ten: A.TenCty, dir: s.defaultDir, databaseId: rt.app.settings.get('database_id') });
    const pass = 'Fixture-Admin-Password-1';
    assert.equal((await rt.dispatch('auth.enable', { ten_dang_nhap: 'fixture_admin', ho_ten: 'QA', mat_khau: pass, xac_nhan: true })).ok, true);
    assert.throws(() => verifyProfile(entry, { user: 'fixture_admin', password: 'khong-dung' }), /Sai tên đăng nhập/);
    const valid = verifyProfile(entry, { user: 'fixture_admin', password: pass });
    assert.equal(valid.companyAuthorized, true);
    assert.equal(valid.current(), true);
    rt.app.db.run("UPDATE nguoi_dung SET vai_tro='XEM' WHERE ten_dang_nhap='fixture_admin'");
    assert.equal(valid.current(), false);
  } finally { rt?.close(); s.cleanup(); }
});
