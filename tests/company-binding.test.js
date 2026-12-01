'use strict';
/** Ràng buộc công ty ↔ dữ liệu bằng mã số thuế: cài mới / cập nhật / cấp lại / phục hồi mật khẩu. */
const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

// ---- module electron giả (cửa sổ kích hoạt điều khiển được từ test)
const handlers = {}; let lastWindow = null; let nextFile = null;
class FakeWindow {
  constructor() { lastWindow = this; this.webContents = { id: 'kich-hoat', on() {}, setWindowOpenHandler() {}, session: { setPermissionRequestHandler() {} } }; this.destroyed = false; }
  loadFile() {} once() {} on() {} show() {} isDestroyed() { return this.destroyed; } destroy() { this.destroyed = true; }
}
const electronMock = {
  BrowserWindow: FakeWindow, ipcMain: { handle: (c, f) => { handlers[c] = f; }, removeHandler: (c) => { delete handlers[c]; } },
  dialog: { showOpenDialog: async () => ({ canceled: false, filePaths: [nextFile] }) }, clipboard: {},
  safeStorage: { isEncryptionAvailable: () => true, encryptString: (s) => Buffer.from(s, 'utf8').reverse(), decryptString: (b) => Buffer.from(b).reverse().toString('utf8') },
};
const load = Module._load;
Module._load = function (request, ...rest) { return request === 'electron' ? electronMock : load.call(this, request, ...rest); };
const gateModule = require('../electron/license-gate');
const { createRuntime } = require('../src/runtime');
const { RecoveryFlow } = require('../src/licensing/recovery');
const L = require('../src/licensing');
const { normalizeMst, mstCore, checkBinding, readBindingFile } = require('../src/licensing/binding');
const { newIssuer, issue } = require('./helpers/test-issuer');

const A = { TenCty: 'Công ty A', MST: '0300000001', DiaChi: 'A', SDT: '1' };
const B = { TenCty: 'Công ty B', MST: '0300000002', DiaChi: 'B', SDT: '2' };
const PW = 'matkhau-manh-1';
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'vcbind-'));

test('normalizeMst/mstCore: 10 hoặc 13 số, 13 số liền → 10-3, bỏ khoảng trắng và dấu chấm; sai định dạng → null', () => {
  assert.equal(normalizeMst(' 0300 000 001 '), '0300000001');
  assert.equal(normalizeMst('0300000001-001'), '0300000001-001');
  assert.equal(normalizeMst('0300000001001'), '0300000001-001');
  assert.equal(normalizeMst('0300.000.001'), '0300000001');
  for (const bad of ['', null, undefined, '123', '03000000012', 'abcdefghij', '0300000001-1', '0300000001-0011']) assert.equal(normalizeMst(bad), null, String(bad));
  assert.equal(mstCore('0300000001-002'), '0300000001');
});

test('checkBinding: chưa ràng buộc → ghi; cùng canonical MST → qua; khác chi nhánh hoặc khác MST → từ chối (V3.3)', () => {
  const co = (m, ten = 'X') => ({ ten, ma_so_thue: m });
  assert.deepEqual(checkBinding(null, co('0300000001')), { ok: true, bind: true });
  assert.deepEqual(checkBinding({ mst: '0300000001-005' }, co('0300000001005')), { ok: true, bind: false });
  const branchDiff = checkBinding({ mst: '0300000001', ten: 'Công ty A' }, co('0300000001-005', 'Chi nhánh A5'));
  assert.equal(branchDiff.ok, false); assert.equal(branchDiff.code, 'MST');
  const r = checkBinding({ mst: '0300000001', ten: 'Công ty A' }, co('0300000002', 'Công ty B'));
  assert.equal(r.ok, false); assert.equal(r.code, 'MST');
  assert.match(r.message, /0300000002/); assert.match(r.message, /0300000001/); assert.match(r.message, /Cài mới/);
  assert.equal(checkBinding({ mst: '0300000001' }, co('')).ok, false);
  assert.equal(checkBinding({ mst: '0300000001' }, null).ok, false);
});

async function dataWith(company) {   // CSDL thật đã ràng buộc với công ty
  const dir = tmp();
  const rt = createRuntime({ dataDir: dir, driver: 'node:sqlite', licenseCompany: () => company });
  await rt.ready; const dbFile = rt.dirs.db; return { dir, dbFile, rt };
}

test('runtime ghi MST lần đầu, không ghi đè khi mở lại bằng công ty khác; UI không sửa được company_binding; đọc được từ file CSDL', async () => {
  const d = await dataWith({ ten: 'Công ty A', ma_so_thue: '0300000001', dia_chi: '', dien_thoai: '' });
  try {
    assert.equal(d.rt.app.settings.get('company_binding').mst, '0300000001');
    const hack = await d.rt.dispatch('settings.set', { key: 'company_binding', value: { mst: '0300000002', at: new Date().toISOString() } });
    assert.equal(hack.ok, false); assert.match(hack.error, /không sửa được/);
    d.rt.close();
    assert.equal(readBindingFile(d.dbFile).mst, '0300000001', 'đọc chỉ-đọc từ file CSDL');
    const again = createRuntime({ dataDir: d.dir, driver: 'node:sqlite', licenseCompany: () => ({ ten: 'Công ty B', ma_so_thue: '0300000002' }) });
    await again.ready;
    assert.equal(again.app.settings.get('company_binding').mst, '0300000001', 'không ghi đè ràng buộc có sẵn');
    again.close();
    assert.equal(readBindingFile(path.join(d.dir, 'khong-co.db')), null);
    const plain = tmp(); const rt2 = createRuntime({ dataDir: plain, driver: 'node:sqlite' }); await rt2.ready; rt2.close();
    assert.equal(readBindingFile(rt2.dirs.db), null, 'CSDL chưa ràng buộc → null');
    fs.rmSync(plain, { recursive: true, force: true });
  } finally { try { d.rt.close(); } catch { /* đã đóng */ } fs.rmSync(d.dir, { recursive: true, force: true }); }
});

// ---- Setup: Cài mới / Cập nhật qua cửa sổ kích hoạt (module electron giả)
async function setupGate(dbFile) {
  const dir = tmp(); const issuer = newIssuer();
  fs.writeFileSync(path.join(dir, 'policy.qa.json'), JSON.stringify({ publicKey: issuer.x }));
  process.env.VCCOST_LICENSE_DIR = path.join(dir, 'lic');
  const gate = gateModule.create({ getPath: () => dir }, { policyFile: path.join(dir, 'policy.qa.json'), getDataDbFile: () => dbFile });
  return { dir, issuer, gate };
}
async function runInstall(g, mode, company) {
  const done = g.gate.enrollInstall(mode);
  await new Promise((r) => setImmediate(r));
  const ev = { sender: lastWindow.webContents };
  const info = await handlers['license.info'](ev);
  assert.equal(info.mode, mode); assert.equal(info.install, true);
  const { file, response } = issue(g.issuer, info.request, { issuedAt: Math.floor(Date.now() / 1000) - 60, expiresAt: Math.floor(Date.now() / 1000) + 86400, company });
  nextFile = path.join(g.dir, 'a.haksetup'); fs.writeFileSync(nextFile, file);
  assert.deepEqual(await handlers['license.verify'](ev, response), { ok: true });
  const r = await handlers['license.import'](ev);
  if (!r.ok) { await handlers['license.close'](ev); assert.equal(await done, 1); } else assert.equal(await done, 0);
  return r;
}

test('Setup "Cập nhật": giấy phép CÙNG canonical MST được nhận; KHÁC chi nhánh hoặc KHÁC MST bị từ chối và giữ nguyên giấy phép cũ (V3.3)', async () => {
  const d = await dataWith({ ten: 'Công ty A', ma_so_thue: '0300000001' }); d.rt.close();
  const g = await setupGate(d.dbFile);
  try {
    const bad = await runInstall(g, 'update', B);
    assert.equal(bad.ok, false); assert.match(bad.error, /0300000002/); assert.match(bad.error, /0300000001/);
    assert.equal(g.gate.check().ok, false, 'không lưu giấy phép của công ty khác');
    const badBranch = await runInstall(g, 'update', { ...A, MST: '0300000001-002' });
    assert.equal(badBranch.ok, false, 'không tự gộp chi nhánh khác');
    const ok = await runInstall(g, 'update', A);
    assert.equal(ok.ok, true);
    assert.equal(g.gate.check().ok, true); assert.equal(g.gate.company().ma_so_thue, '0300000001');
  } finally { fs.rmSync(g.dir, { recursive: true, force: true }); fs.rmSync(d.dir, { recursive: true, force: true }); }
});

test('Setup "Cài mới": giấy phép công ty nào cũng được nhận và app dùng đúng công ty đó; dữ liệu cũ khác MST bị phát hiện để xử lý riêng', async () => {
  const d = await dataWith({ ten: 'Công ty A', ma_so_thue: '0300000001' }); d.rt.close();
  const g = await setupGate(d.dbFile);
  try {
    const r = await runInstall(g, 'new', B);
    assert.equal(r.ok, true, r.error);
    assert.equal(g.gate.company().ten, 'Công ty B');
    assert.equal(g.gate.company().ma_so_thue, '0300000002');
    const chk = checkBinding(readBindingFile(d.dbFile), g.gate.company());
    assert.equal(chk.ok, false, 'dữ liệu của A không được trộn với giấy phép của B — main.js hỏi rồi tách dữ liệu mới');
    // dữ liệu mới (chưa ràng buộc) → dùng thẳng giấy phép mới
    assert.equal(checkBinding(null, g.gate.company()).ok, true);
  } finally { fs.rmSync(g.dir, { recursive: true, force: true }); fs.rmSync(d.dir, { recursive: true, force: true }); }
});

test('Setup "Cập nhật" trên máy chưa có dữ liệu: nhận giấy phép (chưa có gì để đối chiếu); thiếu MST hợp lệ thì từ chối', async () => {
  const g = await setupGate(path.join(tmp(), 'khong-co', 'app.db'));
  try {
    const noMst = await runInstall(g, 'update', { TenCty: 'Công ty C' });
    assert.equal(noMst.ok, false); assert.match(noMst.error, /mã số thuế/);
    assert.equal((await runInstall(g, 'update', A)).ok, true);
  } finally { fs.rmSync(g.dir, { recursive: true, force: true }); }
});

// ---- phục hồi mật khẩu quản trị phải cùng MST
test('phục hồi mật khẩu: giấy phép CÙNG MST được; KHÁC MST hoặc thiếu công ty bị từ chối đúng lý do; dữ liệu chưa ràng buộc thì cho qua', async () => {
  const d = await dataWith({ ten: 'Công ty A', ma_so_thue: '0300000001' });
  try {
    assert.equal((await d.rt.dispatch('auth.enable', { ten_dang_nhap: 'admin', ho_ten: 'QT', mat_khau: PW })).ok, true);
    const issuer = newIssuer(); const machine = L.fingerprint(() => ({ machine: 'G', serial: 'S' }));
    const now = Math.floor(Date.now() / 1000);
    const guard = new L.LicenseGuard({ file: path.join(d.dir, 'l.haklic'), protector: { encrypt: (b) => b, decrypt: (b) => b }, publicKey: issuer.x, machine: () => machine });
    const flow = (getBinding) => new RecoveryFlow({ guard, auth: () => d.rt.app.auth, getBinding });
    const attempt = (f, company) => { f.start(); const g = issue(issuer, f.enrollment.wire, { issuedAt: now - 60, expiresAt: now + 3600, company }); f.verifyResponse(g.response); try { f.importFile(g.file); return null; } catch (e) { return e; } };
    const bind = () => d.rt.app.settings.get('company_binding');

    let f = flow(bind); assert.equal(attempt(f, A), null); assert.equal(f.state, 'verified');
    f.reset({ ten_dang_nhap: 'admin', mat_khau: 'mat-khau-moi-9', mat_khau_lai: 'mat-khau-moi-9' });
    assert.equal((await d.rt.dispatch('auth.login', { ten_dang_nhap: 'admin', mat_khau: 'mat-khau-moi-9' })).ok, true);

    f = flow(bind); let e = attempt(f, B);
    assert.equal(e.code, 'MST'); assert.match(e.message, /0300000002/); assert.equal(f.state, 'responseOk', 'MST khác không cấp quyền đặt lại');
    f = flow(bind); e = attempt(f, { TenCty: 'Không MST' }); assert.equal(e.code, 'COMPANY');
    f = flow(bind); e = attempt(f, {}); assert.equal(e.code, 'COMPANY');
    f = flow(() => null); assert.equal(attempt(f, B), null, 'dữ liệu chưa ràng buộc: không có gì để đối chiếu');
    assert.equal((await d.rt.dispatch('auth.login', { ten_dang_nhap: 'admin', mat_khau: 'mat-khau-moi-9' })).ok, true, 'mật khẩu không đổi sau các lần bị từ chối');
  } finally { d.rt.close(); fs.rmSync(d.dir, { recursive: true, force: true }); }
});

// ---- cảnh báo khi MST giấy phép khác thông tin công ty NHẬP TAY cũ trong dữ liệu
const { startupDecision, readDataIdentity, checkLegacy } = require('../src/licensing/binding');

async function manualData(company) {   // dữ liệu cũ: công ty nhập tay, chưa từng dùng giấy phép
  const dir = tmp(); const rt = createRuntime({ dataDir: dir, driver: 'node:sqlite' }); await rt.ready;
  if (company) assert.equal((await rt.dispatch('settings.set', { key: 'company', value: company })).ok, true);
  rt.close(); return { dir, db: rt.dirs.db };
}
const lic = (mst, ten = 'Công ty theo giấy phép') => ({ ten, ma_so_thue: mst, dia_chi: 'x', dien_thoai: '1' });

test('dữ liệu cũ nhập tay: đọc được MST cũ; cùng MST (kể cả chi nhánh) qua; khác MST → cảnh báo nêu cả hai MST; không MST hợp lệ thì bỏ qua', async () => {
  const d = await manualData({ ten: 'Công ty cũ', ma_so_thue: '0300000001', dia_chi: 'Cũ' });
  try {
    const id = readDataIdentity(d.db);
    assert.equal(id.binding, null); assert.deepEqual(id.legacy, { mst: '0300000001', ten: 'Công ty cũ' });
    assert.deepEqual(startupDecision(id, lic('0300000001')), { action: 'ok' });
    assert.equal(startupDecision(id, lic('0300000001-002')).action, 'legacy', 'khác chi nhánh là công ty khác (V3.3)');
    const d2 = startupDecision(id, lic('0300000002'));
    assert.equal(d2.action, 'legacy'); assert.match(d2.message, /0300000002/); assert.match(d2.message, /0300000001/); assert.match(d2.message, /Công ty cũ/);
    assert.equal(checkLegacy(null, lic('0300000002')).ok, true);
  } finally { fs.rmSync(d.dir, { recursive: true, force: true }); }
  for (const co of [null, { ten: 'Chưa có MST' }, { ten: 'MST sai', ma_so_thue: '12345' }, { ten: 'Rỗng', ma_so_thue: '' }]) {
    const x = await manualData(co);
    try { assert.equal(readDataIdentity(x.db).legacy, null, JSON.stringify(co)); assert.equal(startupDecision(readDataIdentity(x.db), lic('0300000009')).action, 'ok'); }
    finally { fs.rmSync(x.dir, { recursive: true, force: true }); }
  }
});

test('đã gắn giấy phép thì chỉ xét ràng buộc (không cảnh báo nhập tay nữa); khác MST đã gắn → conflict; sau "vẫn dùng giấy phép này" dữ liệu được gắn MST mới', async () => {
  const d = await manualData({ ten: 'Công ty cũ', ma_so_thue: '0300000001' });
  try {
    let id = readDataIdentity(d.db);
    assert.equal(startupDecision(id, lic('0300000002')).action, 'legacy');
    // người dùng chọn “Vẫn dùng giấy phép này”: runtime gắn MST của giấy phép
    const rt = createRuntime({ dataDir: d.dir, driver: 'node:sqlite', licenseCompany: () => lic('0300000002') }); await rt.ready;
    assert.equal(rt.app.settings.get('company_binding').mst, '0300000002');
    assert.equal(rt.app.settings.get('company').ma_so_thue, '0300000002', 'pháp lý theo giấy phép');
    rt.close();
    id = readDataIdentity(d.db);
    assert.equal(id.binding.mst, '0300000002');
    assert.equal(startupDecision(id, lic('0300000002')).action, 'ok', 'MST cũ nhập tay không còn gây cảnh báo');
    assert.equal(startupDecision(id, lic('0300000001')).action, 'conflict', 'giờ dữ liệu đã gắn MST 0300000002');
  } finally { fs.rmSync(d.dir, { recursive: true, force: true }); }
});

// ---- lệnh kiểm thử cần CSDL (dùng trong CI Windows trên VC Cost.exe thật): cấp lại, phục hồi mật khẩu, đối chiếu MST
test('lệnh kiểm thử: cấp lại cùng MST được / khác MST bị từ chối; phục hồi mật khẩu cùng MST được / khác MST bị từ chối; Cài mới khác MST được; bản phát hành từ chối', async () => {
  const dataDir = tmp(); const dbFile = path.join(dataDir, 'data', 'app.db');
  const g = await setupGate(dbFile);
  const qaOut = path.join(g.dir, 'qa.json'); process.env.VCCOST_QA_OUT = qaOut;
  const out = () => JSON.parse(fs.readFileSync(qaOut, 'utf8'));
  const PW1 = 'matkhau-cu-123'; const PW2 = 'matkhau-moi-456';
  const issueFor = (wire, company, name) => { const { file, response } = issue(g.issuer, wire, { issuedAt: Math.floor(Date.now() / 1000) - 60, expiresAt: Math.floor(Date.now() / 1000) + 86400, company }); const f = path.join(g.dir, name + '.haksetup'); const r = path.join(g.dir, name + '.txt'); fs.writeFileSync(f, file); fs.writeFileSync(r, response); return [f, r]; };
  const prepare = (name) => { const dev = path.join(g.dir, name + '.json'); assert.equal(g.gate.qaCommand(['--qa-prepare', dev]), 0); return JSON.parse(fs.readFileSync(dev, 'utf8')).device; };
  const accept = (name, company, mode) => { const [f, r] = issueFor(prepare(name), company, name); if (mode) process.env.VCCOST_QA_MODE = mode; try { return g.gate.qaCommand(['--qa-accept', f, r]); } finally { delete process.env.VCCOST_QA_MODE; } };
  const recover = async (name, company, user, pw) => { const dev = path.join(g.dir, name + '.json'); assert.equal(await g.gate.qaCommandAsync(['--qa-recover-start', dev]), 0); const [f, r] = issueFor(JSON.parse(fs.readFileSync(dev, 'utf8')).device, company, name); return g.gate.qaCommandAsync(['--qa-recover-apply', f, r, user, pw]); };
  try {
    assert.equal(accept('kh1', A), 0, 'kích hoạt công ty A');
    assert.equal(await g.gate.qaCommandAsync(['--qa-auth-enable', 'admin', PW1]), 0, 'bật tài khoản (và gắn MST của A vào dữ liệu)');
    assert.equal(readBindingFile(dbFile).mst, '0300000001');

    // cấp lại
    assert.equal(accept('cl-khac', B), 1); assert.equal(out().code, 'MST'); assert.match(out().error, /0300000002/);
    g.gate.check(); assert.equal(g.gate.company().ten, 'Công ty A', 'khác MST: giữ giấy phép cũ');
    assert.equal(accept('cl-cung', { ...A, TenCty: 'Công ty A đổi tên', DiaChi: 'Mới' }), 0);
    g.gate.check(); assert.equal(g.gate.company().ten, 'Công ty A đổi tên', 'cùng MST: đổi thông tin pháp lý theo giấy phép mới');

    // phục hồi mật khẩu
    assert.equal(await recover('pc-khac', B, 'admin', PW2), 1); assert.equal(out().code, 'MST');
    assert.equal(await g.gate.qaCommandAsync(['--qa-login', 'admin', PW1]), 0, 'khác MST: mật khẩu cũ giữ nguyên');
    assert.equal(await recover('pc-cung', A, 'admin', PW2), 0);
    assert.equal(await g.gate.qaCommandAsync(['--qa-login', 'admin', PW2]), 0, 'đăng nhập bằng mật khẩu mới');
    assert.equal(await g.gate.qaCommandAsync(['--qa-login', 'admin', PW1]), 1, 'mật khẩu cũ không còn');

    // Cài mới: nhận công ty khác; dữ liệu cũ bị phát hiện để main.js xử lý
    assert.equal(accept('moi', B, 'new'), 0); g.gate.check(); assert.equal(g.gate.company().ma_so_thue, '0300000002');
    assert.equal(checkBinding(readBindingFile(dbFile), g.gate.company()).ok, false);

    // bản phát hành (không có policy.qa.json): mọi lệnh bị từ chối, không ghi gì
    const rel = await setupGate(dbFile); fs.rmSync(path.join(rel.dir, 'policy.qa.json'));
    const relGate = gateModule.create({ getPath: () => rel.dir }, { policyFile: path.join(rel.dir, 'policy.qa.json'), getDataDbFile: () => dbFile });
    for (const c of ['--qa-auth-enable', '--qa-login', '--qa-recover-start', '--qa-recover-apply']) assert.equal(await relGate.qaCommandAsync([c, 'x', 'y', 'z', 'w']), 2, c);
    fs.rmSync(rel.dir, { recursive: true, force: true });
  } finally { delete process.env.VCCOST_QA_OUT; fs.rmSync(g.dir, { recursive: true, force: true }); fs.rmSync(dataDir, { recursive: true, force: true }); }
});
