'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { generateKeyPairSync } = require('node:crypto');
const { createRuntime } = require('../src/runtime');
const { expiryWarning } = require('../src/licensing/expiry-warning');
const { InstallAdmin } = require('../src/licensing/install-admin');
const { CompanyCredentialRecovery } = require('../src/licensing/recovery-credential');
const { requestWire, issue, verifyResponse } = require('../tools/recovery/protocol');
const { recoverRestore, saveRestorePhase } = require('../src/database/backupRestoreJournal');
const { sidecar } = require('../src/database/backupManifest');

const tmp = (t, beforeCleanup = () => {}) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-release-'));
  t.after(() => {
    beforeCleanup();
    fs.rmSync(dir, { recursive: true, force: true });
  });
  return dir;
};

test('nhắc hạn Việt Nam theo từng hồ sơ, 30/15/7/3/1, không lặp và dừng khi hết hạn', (t) => {
  const dir = tmp(t);
  const expiresAt = Date.parse('2027-02-01T23:59:59+07:00') / 1000;
  const license = { company: { ma_so_thue: '0300000001' }, expiresAt };
  assert.equal(expiryWarning(dir, license, expiresAt - 31 * 86400), null);
  for (const step of [30, 15, 7, 3, 1]) {
    const now = expiresAt - step * 86400;
    assert.deepEqual(expiryWarning(dir, license, now), { daysLeft: step, threshold: step, expiresAt });
    assert.equal(expiryWarning(dir, license, now + 1), null);
  }
  assert.equal(expiryWarning(dir, license, expiresAt), null);
  const now = expiresAt - 86400;
  const branch = { ...license, company: { ma_so_thue: '0300000001-001' } };
  assert.equal(expiryWarning(dir, branch, now).daysLeft, 1);
  assert.equal(expiryWarning(dir, { ...license, expiresAt: expiresAt + 14 * 86400 }, now), null);
  assert.equal(expiryWarning(dir, { ...license, expiresAt: expiresAt + 14 * 86400 }, now + 86400).threshold, 15);
});

test('Install Admin xác thực chủ sở hữu, ràng SID, giới hạn quyền và thay mã phục hồi một lần', async (t) => {
  const dir = tmp(t);
  const old = 'S-1-5-21-777-1001', newer = 'S-1-5-21-777-1002';
  let proof = { sid: old, currentSid: old, ownerSid: newer };
  let saved, now = 1, current = true;
  const gate = new InstallAdmin(dir, { verifyWindows: async () => proof, saveRecovery: async file => { saved = file; return true; }, now: () => now });
  const ctx = () => current;
  await assert.rejects(gate.stepUp('ADD', 'A', ctx), /sở hữu/);
  proof.ownerSid = old;
  const commit = await gate.stepUp('ADD', 'A', ctx);
  assert.throws(() => commit('ADD', 'B'), /phạm vi/);
  commit('ADD', 'A');
  assert.throws(() => commit('ADD', 'A'), /hết hạn|phạm vi/);
  const expired = await gate.stepUp('REMOVE', 'A', ctx);
  now += 120_000;
  assert.throws(() => expired('REMOVE', 'A'), /hết hạn/);
  const recovery = saved;
  proof = { sid: newer, currentSid: newer, ownerSid: old };
  await assert.rejects(gate.stepUp('ADD', 'A', ctx), /không khớp/);
  await gate.recover(recovery, ctx);
  await assert.rejects(gate.recover(recovery, ctx), /không khớp/);
  assert.equal(gate.read().sid, newer);
  const bound = await gate.stepUp('ADD', 'A', ctx);
  current = false;
  assert.throws(() => bound('ADD', 'A'), /phạm vi/);
});

test('HAKR1 QA từ issuer Ed25519 thật qua SQLite, consume rồi đăng nhập lại', async (t) => {
  let rt;
  const dir = tmp(t, () => rt?.close());
  rt = createRuntime({ dataDir: dir });
  await rt.ready;
  const old = { ten_dang_nhap: 'admin', mat_khau: 'fixture-old-password' };
  assert.equal((await rt.dispatch('auth.enable', { ...old, xac_nhan: true, ho_ten: 'QA' })).ok, true);
  await rt.dispatch('auth.login', old);
  const accountId = rt.session.get().id;
  const keys = generateKeyPairSync('ed25519');
  const wrong = generateKeyPairSync('ed25519');
  let now = Date.now();
  const ledger = [];
  const r = new CompanyCredentialRecovery({
    auth: rt.app.auth, readBinding: () => ({ mst: '0300000001-001', databaseId: 'test-db', installId: 'test-install', machineId: 'machine' }),
    verify: (wire, state) => verifyResponse(wire, state, keys.publicKey, now), now: () => now,
  });
  const req = r.begin(accountId);
  const wire = requestWire(req);
  assert.throws(() => issue(wire, { ...keys, now, authorize: () => false, record: () => {} }));
  const reply = issue(wire, { ...keys, now, authorize: (item) => item.mst === '0300000001-001', record: item => ledger.push(item) });
  assert.equal(ledger.length, 1);
  assert.throws(() => verifyResponse(reply, req, wrong.publicKey, now));
  assert.throws(() => verifyResponse(reply, { ...req, installId: 'other-install' }, keys.publicKey, now));
  assert.throws(() => verifyResponse(reply, req, keys.publicKey, now + 900_000));
  const grant = r.verifyResponse(req, reply);
  const password = 'fixture-new-password';
  r.reset(req, grant, password, password);
  assert.equal(rt.session.get(), null);
  assert.throws(() => r.verifyResponse(req, reply));
  assert.equal((await rt.dispatch('auth.login', old)).ok, false);
  assert.equal((await rt.dispatch('auth.login', { ...old, mat_khau: password })).ok, true);
  const install = { scope: 'INSTALL_ADMIN', product: req.product, installId: req.installId, machineId: req.machineId,
    accountId: 'install-credential', requestId: 'install-request', startedAt: now };
  const installReply = issue(requestWire(install), { ...keys, now, authorize: () => true, record: row => ledger.push(row) });
  assert.equal(verifyResponse(installReply, install, keys.publicKey, now).scope, 'INSTALL_ADMIN');
  assert.throws(() => verifyResponse(installReply, req, keys.publicKey, now));
});

test('restore journal sau gián đoạn giữ DB và imports cùng một phiên bản', (t) => {
  const dir = tmp(t);
  const db = path.join(dir, 'app.db');
  const imports = path.join(dir, 'imports');
  const stage = fs.mkdtempSync(path.join(dir, '.restore-imports-'));
  fs.mkdirSync(imports);
  fs.writeFileSync(path.join(imports, 'data'), 'cũ');
  fs.writeFileSync(db, 'cũ');
  saveRestorePhase(db, stage, 'pending');
  fs.renameSync(db, db + '.restore-old');
  fs.writeFileSync(db, 'mới');
  fs.renameSync(imports, path.join(stage, 'previous'));
  fs.mkdirSync(imports);
  fs.writeFileSync(path.join(imports, 'data'), 'mới');
  recoverRestore(db, imports);
  assert.equal(fs.readFileSync(db, 'utf8'), 'cũ');
  assert.equal(fs.readFileSync(path.join(imports, 'data'), 'utf8'), 'cũ');
  assert.equal(fs.existsSync(stage), false);
});

test('manifest sao lưu chạy thực, đối chiếu Product, từ chối thiếu sidecar và giữ backup ngoài sổ', async (t) => {
  let rt;
  const dir = tmp(t, () => rt?.close());
  rt = createRuntime({ version: '0.10.0', dataDir: dir, licenseCompany: () => ({ ma_so_thue: '0300000001-002', ten: 'QA' }) });
  await rt.ready;
  const { file } = rt.backup.backupNow();
  const metadata = JSON.parse(fs.readFileSync(sidecar(file), 'utf8'));
  assert.equal(metadata.fullMst, '0300000001-002');
  assert.equal(metadata.companyId, metadata.fullMst);
  assert.equal(metadata.appVersion, '0.10.0');
  const foreign = path.join(rt.dirs.backups, 'foreign_MANUAL.db');
  fs.copyFileSync(file, foreign);
  assert.throws(() => rt.backup.restore(foreign), /Thiếu Manifest/);
  fs.writeFileSync(sidecar(foreign), JSON.stringify({ ...metadata, productId: 'com.hakgroup.fsc' }));
  assert.throws(() => rt.backup.restore(foreign), /Product ID/);
  rt.backup.applyRetention();
  assert.ok(fs.existsSync(foreign));
});

test('HAKR1 QA Install Admin xoay credential nội bộ khi commit và chặn replay sau khi mở lại', async (t) => {
  const { InstallCredentialRecovery } = require('../tools/recovery/install-credential');
  const { createHash, timingSafeEqual } = require('node:crypto');
  let rt;
  const dir = tmp(t, () => rt?.close());
  rt = createRuntime({ dataDir: dir });
  await rt.ready;
  const { db } = rt.app;
  const keys = generateKeyPairSync('ed25519');
  const now = Date.now();
  const id = 'fixture-admin';
  const sid = 'S-1-5-21-777-1001';
  const digest = (key) => createHash('sha256').update(key).digest();
  const old = require('node:crypto').randomBytes(32).toString('hex');
  const next = require('node:crypto').randomBytes(32).toString('hex');
  db.exec('CREATE TABLE test_install_credential(id TEXT PRIMARY KEY, sid TEXT, hash BLOB)');
  db.run('INSERT INTO test_install_credential VALUES (?,?,?)', [id, sid, digest(old)]);
  const account = (key) => {
    const row = db.get('SELECT * FROM test_install_credential WHERE id=?', [key]);
    if (!row) throw new Error('Sai tài khoản Install Admin');
    return row;
  };
  const flow = () => new InstallCredentialRecovery({
    db, readBinding: () => ({ installId: 'install-fixture', machineId: 'machine-fixture' }), account,
    changeCredential: (user, key) => {
      if (!/^[a-f0-9]{64}$/.test(key)) throw new Error('Mã phục hồi không hợp lệ');
      db.run('UPDATE test_install_credential SET hash=? WHERE id=?', [digest(key), user.id]);
    },
    verify: (reply, state) => verifyResponse(reply, state, keys.publicKey, now), now: () => now,
  });
  const req = flow().begin(id);
  assert.throws(() => flow().begin('company-admin'), /Sai tài khoản/);
  const ledger = [];
  const reply = issue(requestWire(req), { ...keys, now, authorize: item => item.scope === 'INSTALL_ADMIN', record: row => ledger.push(row) });
  const grant = flow().verifyResponse(req, reply);
  flow().reset(req, grant, next, next);
  assert.equal(ledger[0].scope, 'INSTALL_ADMIN');
  assert.equal(account(id).sid, sid);
  assert.equal(timingSafeEqual(account(id).hash, digest(old)), false);
  assert.equal(timingSafeEqual(account(id).hash, digest(next)), true);
  assert.throws(() => flow().verifyResponse(req, reply), { code: 'REPLAY' });
});

test('kiểm vector dùng chung HAKR1 bằng khóa Ed25519 công khai trong fixture', () => {
  const { createPublicKey } = require('node:crypto');
  const { keys, cases } = require('./fixtures/hak-recovery-qa-vectors.json');
  for (const v of cases) {
    const publicKey = createPublicKey({ key: keys.ed25519, format: 'jwk' });
    assert.equal(requestWire(v.request), v.requestWire);
    assert.equal(verifyResponse(v.responseWire, v.request, publicKey, v.now).scope, v.request.scope);
    assert.throws(() => verifyResponse(v.responseWire, v.request, publicKey, v.now + 900000));
  }
});

test('lần mở app sau tiến trình chết giữa restore tự trả lại DB và imports cũ', async (t) => {
  const { spawnSync } = require('node:child_process');
  let restored;
  const dir = tmp(t, () => restored?.close());
  const target = createRuntime({ dataDir: dir });
  await target.ready;
  const src = path.join(target.dirs.imports, 'fixture.xlsx');
  fs.writeFileSync(src, 'trong bản sao');
  const backup = target.backup.backupNow().file;
  fs.writeFileSync(src, 'trước restore');
  target.app.db.run("INSERT INTO audit_log(action,entity) VALUES ('JUST_BEFORE_RESTORE','qa')");
  target.close();
  const child = spawnSync(process.execPath, ['-e', `
    const fs = require('node:fs');
    const path = require('node:path');
    const { createRuntime } = require('./src/runtime');
    const [root, backup] = process.argv.slice(1);
    const rt = createRuntime({ dataDir: root });
    const rename = fs.renameSync;
    fs.renameSync = function(from, to) {
      rename(from, to);
      if (path.basename(from) === 'incoming' && to === rt.dirs.imports) process.exit(77);
    };
    rt.backup.restore(backup);
  `, dir, backup], { timeout: 15000, encoding: 'utf8' });
  assert.equal(child.status, 77, child.error?.message || child.stderr);
  restored = createRuntime({ dataDir: dir });
  assert.equal(fs.readFileSync(src, 'utf8'), 'trước restore');
  assert.equal(restored.app.db.get("SELECT COUNT(*) n FROM audit_log WHERE action='JUST_BEFORE_RESTORE'").n, 1);
});
