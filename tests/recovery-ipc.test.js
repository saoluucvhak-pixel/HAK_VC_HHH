'use strict';
// Cổng IPC phục hồi với module giả: chỉ cửa sổ chính được gọi, không có trong kênh 'api', đọc file đúng giới hạn.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { register, CHANNELS } = require('../electron/recovery-ipc');

function harness({ file, canceled = false, valid = true } = {}) {
  const handlers = {}; const calls = [];
  const win = { webContents: { id: 'main' } };
  const flow = {
    _need() {}, start: () => { calls.push('start'); return { request: 'HAK4.x' }; }, verifyResponse: (t) => { calls.push('verify:' + t); },
    importFile: (b) => { calls.push('import:' + b.length); return { admins: ['admin'] }; }, reset: (a) => { calls.push('reset:' + a.ten_dang_nhap); return { ok: true }; }, cancel: () => calls.push('cancel'),
  };
  let resets = 0;
  register({ ipcMain: { handle: (ch, fn) => { handlers[ch] = fn; } }, dialog: { showOpenDialog: async () => ({ canceled, filePaths: file ? [file] : [] }) },
    getWindow: () => win, flow, onReset: () => { resets++; }, isLicenseValid: () => valid });
  return { handlers, calls, win, resets: () => resets };
}

test('đăng ký đúng 5 kênh recover.*; từ chối người gọi không phải cửa sổ chính', async () => {
  const h = harness();
  assert.deepEqual(Object.keys(h.handlers).sort(), [...CHANNELS].sort());
  for (const ch of CHANNELS) assert.deepEqual(await h.handlers[ch]({ sender: { id: 'khac' } }, {}), { ok: false, error: 'Không hợp lệ' }, ch);
  assert.deepEqual(h.calls, []);
  assert.equal(h.resets(), 0);
});

test('luồng đúng từ cửa sổ chính; reset xong hủy phiên đăng nhập; giấy phép hết hạn thì từ chối', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vcrecipc-'));
  try {
    const f = path.join(dir, 'a.haksetup'); fs.writeFileSync(f, 'noi-dung');
    const h = harness({ file: f }); const ev = { sender: h.win.webContents };
    assert.deepEqual(await h.handlers['recover.start'](ev), { ok: true, request: 'HAK4.x' });
    assert.deepEqual(await h.handlers['recover.verify'](ev, ' HAKA4.abc '), { ok: true });
    assert.deepEqual(await h.handlers['recover.import'](ev), { ok: true, admins: ['admin'] });
    assert.deepEqual(await h.handlers['recover.reset'](ev, { ten_dang_nhap: 'admin', mat_khau: 'a', mat_khau_lai: 'a' }), { ok: true, ok: true });
    assert.equal(h.resets(), 1);
    assert.deepEqual(h.calls, ['start', 'verify: HAKA4.abc ', 'import:8', 'reset:admin']);
    const expired = harness({ valid: false });
    assert.equal((await expired.handlers['recover.start']({ sender: expired.win.webContents })).code, 'EXPIRED');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('file quá 32 KB hoặc người dùng hủy chọn file', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vcrecipc-'));
  try {
    const big = path.join(dir, 'big.haksetup'); fs.writeFileSync(big, Buffer.alloc(40000, 65));
    const h = harness({ file: big }); const ev = { sender: h.win.webContents };
    const r = await h.handlers['recover.import'](ev);
    assert.equal(r.ok, false); assert.equal(h.calls.length, 0);
    const c = harness({ canceled: true }); assert.deepEqual(await c.handlers['recover.import']({ sender: c.win.webContents }), { ok: true, canceled: true });
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
