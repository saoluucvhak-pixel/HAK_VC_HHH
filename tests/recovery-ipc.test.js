'use strict';
// Cổng IPC phục hồi với module giả: chỉ cửa sổ chính được gọi, không có trong kênh 'api', đọc file đúng giới hạn.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { register, CHANNELS } = require('../electron/recovery-ipc');

function harness({ file, canceled = false, valid = true, dialogResult = null } = {}) {
  const handlers = {}; const calls = [];
  const win = { webContents: { id: 'main', mainFrame: {} } };
  let context = {};
  const flow = {
    _need() {}, start: () => { calls.push('start'); return { request: 'HAK4.x' }; }, verifyResponse: (t) => { calls.push('verify:' + t); },
    importFile: (b) => { calls.push('import:' + b.length); return { admins: ['admin'] }; }, reset: (a) => { calls.push('reset:' + a.ten_dang_nhap); return { ok: true }; }, cancel: () => calls.push('cancel'),
  };
  let resets = 0;
  register({ ipcMain: { handle: (ch, fn) => { handlers[ch] = fn; } }, dialog: { showOpenDialog: async () => dialogResult || { canceled, filePaths: file ? [file] : [] } },
    getWindow: () => win, getContext: () => context, flow, onReset: () => { resets++; }, isLicenseValid: () => valid });
  return { handlers, calls, win, event: { sender: win.webContents, senderFrame: win.webContents.mainFrame }, switchContext: () => { context = {}; }, resets: () => resets };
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
    const h = harness({ file: f }); const ev = h.event;
    assert.deepEqual(await h.handlers['recover.start'](ev), { ok: true, request: 'HAK4.x' });
    assert.deepEqual(await h.handlers['recover.verify'](ev, ' HAKA4.abc '), { ok: true });
    assert.deepEqual(await h.handlers['recover.import'](ev), { ok: true, admins: ['admin'] });
    assert.deepEqual(await h.handlers['recover.reset'](ev, { ten_dang_nhap: 'admin', mat_khau: 'a', mat_khau_lai: 'a' }), { ok: true, ok: true });
    assert.equal(h.resets(), 1);
    assert.deepEqual(h.calls, ['start', 'verify: HAKA4.abc ', 'import:8', 'reset:admin']);
    const expired = harness({ valid: false });
    assert.equal((await expired.handlers['recover.start'](expired.event)).code, 'EXPIRED');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('file quá 32 KB hoặc người dùng hủy chọn file', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vcrecipc-'));
  try {
    const big = path.join(dir, 'big.haksetup'); fs.writeFileSync(big, Buffer.alloc(40000, 65));
    const h = harness({ file: big }); const ev = h.event;
    await h.handlers['recover.start'](ev);
    const r = await h.handlers['recover.import'](ev);
    assert.equal(r.ok, false); assert.deepEqual(h.calls, ['start']);
    const c = harness({ canceled: true }); await c.handlers['recover.start'](c.event); assert.deepEqual(await c.handlers['recover.import'](c.event), { ok: true, canceled: true });
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('từ chối iframe và kết quả chọn tệp thuộc hồ sơ hoặc yêu cầu cũ', async () => {
  for (const action of ['context', 'request', 'cancel']) {
    let resolve;
    const h = harness({ dialogResult: new Promise((done) => { resolve = done; }) });
    assert.equal((await h.handlers['recover.start']({ ...h.event, senderFrame: {} })).ok, false);
    await h.handlers['recover.start'](h.event);
    const importing = h.handlers['recover.import'](h.event);
    if (action === 'context') h.switchContext();
    else await h.handlers[action === 'request' ? 'recover.start' : 'recover.cancel'](h.event);
    resolve({ canceled: false, filePaths: ['khong-duoc-doc.haksetup'] });
    assert.equal((await importing).code, 'CONTEXT', action);
    assert.ok(!h.calls.some((call) => call.startsWith('import:')));
  }
});
