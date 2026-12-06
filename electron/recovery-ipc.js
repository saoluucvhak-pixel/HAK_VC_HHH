'use strict';
// Phục hồi mật khẩu chỉ qua IPC của main frame và phiên phục hồi hiện tại.
const fs = require('node:fs');
const { LicenseError, MAX_FILE_BYTES } = require('../src/licensing/protocol');

const CHANNELS = ['recover.start', 'recover.verify', 'recover.import', 'recover.reset', 'recover.cancel'];

function register({ ipcMain, dialog, getWindow, getContext, flow, onReset, isLicenseValid }) {
  let pending = null;
  const isCaller = (event, win) => !!(win && !win.isDestroyed?.() && event?.sender === win.webContents
    && event.senderFrame && event.senderFrame === win.webContents.mainFrame);
  const requirePending = (context) => {
    if (!pending || pending.context !== context) throw new LicenseError('Phiên phục hồi không còn thuộc hồ sơ hiện tại.', 'CONTEXT');
    return pending;
  };
  const guarded = (fn) => async (event, arg) => {
    const win = getWindow();
    if (!isCaller(event, win)) return { ok: false, error: 'Không hợp lệ' };
    if (!isLicenseValid()) return { ok: false, error: 'Giấy phép HAK đã hết hạn. Đóng và mở lại VC Cost để kích hoạt lại.', code: 'EXPIRED' };
    const context = getContext();
    if (!context) return { ok: false, error: 'Hồ sơ dữ liệu không còn mở.', code: 'CONTEXT' };
    try { return { ok: true, ...(await fn(arg, win, context, event)) }; } catch (e) {
      return { ok: false, error: e && e.message ? e.message : 'Lỗi không xác định', code: e instanceof LicenseError ? e.code : undefined };
    }
  };
  ipcMain.handle('recover.start', guarded((_arg, _win, context) => {
    pending = null;
    const out = flow.start();
    pending = { context };
    return out;
  }));
  ipcMain.handle('recover.verify', guarded((text, _win, context) => {
    requirePending(context);
    pending = { context };
    flow.verifyResponse(String(text || ''));
    return {};
  }));
  ipcMain.handle('recover.import', guarded(async (_arg, win, context, event) => {
    const started = requirePending(context);
    flow._need(['responseOk'], 'Kiểm tra mã trả lời HAKA4 trước khi nạp file.');
    const r = await dialog.showOpenDialog(win, { title: 'Chọn file .haksetup do HAK cấp', properties: ['openFile'], filters: [{ name: 'File cài đặt HAK (.haksetup)', extensions: ['haksetup'] }] });
    if (!isCaller(event, getWindow()) || !isLicenseValid() || context !== getContext() || started !== pending) {
      throw new LicenseError('Phiên phục hồi đã thay đổi trong khi chọn tệp.', 'CONTEXT');
    }
    if (r.canceled || !r.filePaths[0]) return { canceled: true };
    const fd = fs.openSync(r.filePaths[0], 'r');
    try {
      const stat = fs.fstatSync(fd);
      if (!stat.isFile() || stat.size <= 0 || stat.size > MAX_FILE_BYTES) throw new LicenseError('File .haksetup không hợp lệ.');
      const bytes = Buffer.alloc(MAX_FILE_BYTES + 1);
      const size = fs.readSync(fd, bytes, 0, bytes.length, null);
      if (size !== stat.size || size > MAX_FILE_BYTES) throw new LicenseError('File .haksetup không hợp lệ.');
      return flow.importFile(bytes.subarray(0, size));
    } finally { fs.closeSync(fd); }
  }));
  ipcMain.handle('recover.reset', guarded((args, _win, context) => {
    requirePending(context);
    const out = flow.reset(args || {});
    pending = null;
    onReset();
    return out;
  }));
  ipcMain.handle('recover.cancel', guarded((_arg, _win, context) => {
    if (pending?.context === context) {
      pending = null;
      flow.cancel();
    }
    return {};
  }));
}

module.exports = { register, CHANNELS };
