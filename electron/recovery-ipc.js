'use strict';
/**
 * Kênh IPC riêng cho phục hồi mật khẩu quản trị bằng giấy phép HAK. KHÔNG đi qua ipcMain.handle('api') / rt.dispatch:
 * kênh nghiệp vụ không thể gọi đặt lại mật khẩu. Chỉ cửa sổ chính được gọi (kiểm tra event.sender).
 */
const fs = require('node:fs');
const { LicenseError, MAX_FILE_BYTES } = require('../src/licensing/protocol');

const CHANNELS = ['recover.start', 'recover.verify', 'recover.import', 'recover.reset', 'recover.cancel'];

function register({ ipcMain, dialog, getWindow, flow, onReset, isLicenseValid = () => true }) {
  const guarded = (fn) => async (event, arg) => {
    const win = getWindow();
    if (!win || event.sender !== win.webContents) return { ok: false, error: 'Không hợp lệ' };
    if (!isLicenseValid()) return { ok: false, error: 'Giấy phép HAK đã hết hạn. Đóng và mở lại VC Cost để kích hoạt lại.', code: 'EXPIRED' };
    try { return { ok: true, ...(await fn(arg, win)) }; } catch (e) {
      return { ok: false, error: e && e.message ? e.message : 'Lỗi không xác định', code: e instanceof LicenseError ? e.code : undefined };
    }
  };
  ipcMain.handle('recover.start', guarded(() => flow.start()));
  ipcMain.handle('recover.verify', guarded((text) => { flow.verifyResponse(String(text || '')); return {}; }));
  ipcMain.handle('recover.import', guarded(async (_a, win) => {
    flow._need(['responseOk'], 'Kiểm tra mã trả lời HAKA4 trước khi nạp file.');
    const r = await dialog.showOpenDialog(win, { title: 'Chọn file .haksetup do HAK cấp', properties: ['openFile'], filters: [{ name: 'File cài đặt HAK (.haksetup)', extensions: ['haksetup'] }] });
    if (r.canceled || !r.filePaths[0]) return { canceled: true };
    const size = fs.statSync(r.filePaths[0]).size;
    if (size <= 0 || size > MAX_FILE_BYTES) throw new LicenseError('File .haksetup không hợp lệ.');
    return flow.importFile(fs.readFileSync(r.filePaths[0]));
  }));
  ipcMain.handle('recover.reset', guarded((args) => { const out = flow.reset(args || {}); onReset(); return out; }));
  ipcMain.handle('recover.cancel', guarded(() => { flow.cancel(); return {}; }));
}

module.exports = { register, CHANNELS };
