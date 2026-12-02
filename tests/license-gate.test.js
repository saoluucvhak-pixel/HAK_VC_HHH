'use strict';
// Kiểm tra cổng cấp phép của Electron với module `electron` giả (không cần cài Electron): lệnh --qa-*, bảo vệ và từ chối trên bản phát hành.
const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const store = { enc: (s) => Buffer.from(s, 'utf8').reverse() };
const electronMock = {
  BrowserWindow: class {}, ipcMain: { handle() {}, removeHandler() {} }, dialog: {}, clipboard: {},
  safeStorage: { isEncryptionAvailable: () => true, encryptString: (s) => store.enc(s), decryptString: (b) => Buffer.from(b).reverse().toString('utf8') },
};
const load = Module._load;
Module._load = function (request, ...rest) { return request === 'electron' ? electronMock : load.call(this, request, ...rest); };
const gateModule = require('../electron/license-gate');
const { newIssuer, issue } = require('./helpers/test-issuer');

function setup({ qa }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vcgate-'));
  const issuer = newIssuer();
  const policyFile = path.join(dir, 'policy.qa.json');
  if (qa) fs.writeFileSync(policyFile, JSON.stringify({ publicKey: issuer.x }));
  process.env.VCCOST_LICENSE_DIR = path.join(dir, 'lic'); process.env.VCCOST_QA_OUT = path.join(dir, 'qa.json');
  const gate = gateModule.create({ getPath: () => dir }, { policyFile });
  return { dir, issuer, gate, out: () => JSON.parse(fs.readFileSync(process.env.VCCOST_QA_OUT, 'utf8')) };
}

test('bản kiểm thử: prepare → accept → check → mở lại → máy khác bị từ chối (31)', () => {
  const s = setup({ qa: true });
  try {
    assert.equal(s.gate.policy.qa, true);
    assert.equal(s.gate.qaCommand(['--qa-check']), 1); assert.equal(s.out().code, 'MISSING');
    const dev = path.join(s.dir, 'device.json');
    assert.equal(s.gate.qaCommand(['--qa-prepare', dev]), 0);
    const { file, response } = issue(s.issuer, JSON.parse(fs.readFileSync(dev, 'utf8')).device);
    fs.writeFileSync(path.join(s.dir, 'a.haksetup'), file); fs.writeFileSync(path.join(s.dir, 'r.txt'), response);
    assert.equal(s.gate.qaCommand(['--qa-accept', path.join(s.dir, 'a.haksetup'), path.join(s.dir, 'r.txt')]), 0);
    assert.equal(s.gate.check().ok, true);
    const reopened = gateModule.create({ getPath: () => s.dir }, { policyFile: path.join(s.dir, 'policy.qa.json') });
    assert.equal(reopened.check().ok, true, 'mở lại sau khởi động');
    assert.equal(reopened.qaCommand(['--qa-check-other-machine']), 31);
    assert.equal(s.gate.qaCommand(['--qa-accept', path.join(s.dir, 'a.haksetup'), path.join(s.dir, 'r.txt')]), 1, 'phiên chờ chỉ dùng một lần');
    assert.equal(s.gate.qaCommand(['--khong-phai-qa']), null);
  } finally { fs.rmSync(s.dir, { recursive: true, force: true }); }
});

test('bản phát hành: khóa chính thức, mọi lệnh --qa-* bị từ chối, chưa kích hoạt thì bị khóa', () => {
  const prevLocal = process.env.LOCALAPPDATA;
  const fakeLocal = fs.mkdtempSync(path.join(os.tmpdir(), 'vc-local-'));
  process.env.LOCALAPPDATA = fakeLocal;
  const s = setup({ qa: false });
  try {
    assert.equal(s.gate.policy.qa, false);
    assert.equal(s.gate.policy.publicKey, 'aS9Vy_CfraLPjzI_TEcJWjDoccAnhxdN_E54iPQOE_E');
    for (const c of ['--qa-prepare', '--qa-accept', '--qa-check', '--qa-check-other-machine']) assert.equal(s.gate.qaCommand([c, 'x', 'y']), 2, c);
    assert.equal(fs.existsSync(path.join(s.dir, 'lic')), false, 'không ghi gì khi lệnh bị từ chối');
    assert.equal(s.gate.check().ok, false);
    assert.equal(s.gate.stillValid(), false);
  } finally {
    if (prevLocal === undefined) delete process.env.LOCALAPPDATA; else process.env.LOCALAPPDATA = prevLocal;
    fs.rmSync(fakeLocal, { recursive: true, force: true });
    fs.rmSync(s.dir, { recursive: true, force: true });
  }
});
