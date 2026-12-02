'use strict';
/**
 * Hai cửa sổ chọn công ty/thư mục dữ liệu của tiến trình chính (kênh IPC riêng, kiểm tra event.sender, không đi qua kênh `api`):
 *  - pickCompany(): lúc mở app, chọn dữ liệu của công ty nào (khi sổ công ty có từ 2 công ty).
 *  - askNewDir():   khi giấy phép nhập vào KHÁC công ty của dữ liệu đang có (hoặc Cài mới): màn "Tạo dữ liệu mới" theo đúng giấy phép, chọn thư mục lưu.
 */
const path = require('node:path');
const { BrowserWindow, ipcMain, dialog } = require('electron');

const CHANNELS = ['company.info', 'company.pickFolder', 'company.validate', 'company.submit', 'company.cancel'];

function openWindow({ parent = null, title, height = 620, payload, validate = null, onSubmit }) {
  return new Promise((resolve) => {
    let done = false;
    const win = new BrowserWindow({
      width: 720, height, resizable: false, minimizable: !parent, maximizable: false, show: false, autoHideMenuBar: true, backgroundColor: '#F1EFE9',
      title, parent: parent && !parent.isDestroyed() ? parent : undefined, modal: !!parent,
      webPreferences: { preload: path.join(__dirname, 'company-preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true },
    });
    const mine = (e) => !done && !win.isDestroyed() && e.sender === win.webContents && e.senderFrame === win.webContents.mainFrame;
    const finish = (value) => {
      if (done) return; done = true;
      for (const ch of CHANNELS) ipcMain.removeHandler(ch);
      if (!win.isDestroyed()) win.destroy();
      resolve(value);
    };
    ipcMain.handle('company.info', (e) => (mine(e) ? payload : null));
    ipcMain.handle('company.pickFolder', async (e, start) => {
      if (!mine(e)) return null;
      const r = await dialog.showOpenDialog(win, { title: 'Chọn thư mục lưu dữ liệu', defaultPath: typeof start === 'string' && start ? start : undefined, properties: ['openDirectory', 'createDirectory'] });
      return !mine(e) || r.canceled || !r.filePaths[0] ? null : r.filePaths[0];
    });
    ipcMain.handle('company.validate', (e, dir) => (mine(e) && validate ? validate(String(dir || '')) : { ok: false, error: 'Không hợp lệ' }));
    ipcMain.handle('company.submit', async (e, data) => {
      if (!mine(e)) return { ok: false, error: 'Không hợp lệ' };
      try {
        const r = await onSubmit(data || {});
        if (!mine(e)) return { ok: false, error: 'Phiên chọn công ty đã đóng' };
        if (r.ok) { setTimeout(() => finish(r.value), 300); return { ok: true }; }
        return { ok: false, error: r.error };
      } catch (err) { return { ok: false, error: err.message }; }
    });
    ipcMain.handle('company.cancel', (e) => { if (mine(e)) finish(null); });
    win.on('closed', () => finish(null));
    win.webContents.on('will-navigate', (e) => e.preventDefault());
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    win.webContents.session.setPermissionRequestHandler((_wc, _p, cb) => cb(false));
    win.loadFile(path.join(__dirname, '..', 'renderer', 'company.html'));
    win.once('ready-to-show', () => win.show());
  });
}

/**
 * Màn "Tạo dữ liệu mới" cho công ty trong giấy phép. validate(dir) → {ok, error?, dir?}. Trả thư mục đã chọn, hoặc null nếu hủy.
 * reason: 'mismatch' (giấy phép khác công ty của dữ liệu hiện có) | 'new' (Cài mới).
 */
function askNewDir({ parent, company, reason, message, suggested, validate }) {
  return openWindow({
    parent, title: 'Tạo dữ liệu mới — ' + company.ten, validate,
    payload: { mode: 'create', reason, message, suggested, company: { ten: company.ten, mst: company.ma_so_thue, dia_chi: company.dia_chi, dien_thoai: company.dien_thoai } },
    onSubmit: (d) => { if (d.confirmed !== true) return { ok: false, error: 'Hãy tích xác nhận đúng công ty trước khi tạo dữ liệu mới.' }; const v = validate(String(d.dir || '')); return v.ok ? { ok: true, value: v.dir } : { ok: false, error: v.error }; },
  });
}

/**
 * Màn chọn công ty lúc mở app. items: [{key, ten, mst, dir, last, active, dirExists, license:{ok, daysLeft?, reason?}}].
 * Trả { key } (mở), { add: true } (thêm công ty), { renew: key } (cấp lại giấy phép cho công ty), { remove: key } (xóa khỏi danh sách) hoặc null (thoát).
 */
function pickCompany({ items }) {
  return openWindow({
    title: 'VC Cost — Chọn công ty', height: 640,
    payload: { mode: 'pick', items: items.map(({ key, ten, mst, last, active, dirExists, accountMode, license }) => ({ key, ten, mst, last, active, dirExists, accountMode, license })) },
    onSubmit: (d) => {
      if (d.add) return { ok: true, value: { add: true } };
      if (d.renew || d.remove) {
        const it = items.find((x) => x.key === (d.renew || d.remove));
        if (!it) return { ok: false, error: 'Công ty không có trong danh sách.' };
        if (d.remove && it.active) return { ok: false, error: 'Đây là công ty đang dùng giấy phép hiện tại. Mở công ty khác trước, rồi mới xóa công ty này khỏi danh sách.' };
        const credentials = { user: d.user, password: d.password };
        if (it.accountMode === 'account' && (typeof d.user !== 'string' || !d.user || typeof d.password !== 'string' || !d.password)) {
          return { ok: false, error: 'Nhập tài khoản quản trị công ty.' };
        }
        return { ok: true, value: { ...(d.renew ? { renew: it.key } : { remove: it.key }), credentials } };
      }
      const it = items.find((x) => x.key === d.key);
      if (!it) return { ok: false, error: 'Chọn một công ty trong danh sách.' };
      if (!it.dirExists) return { ok: false, error: 'Không tìm thấy thư mục dữ liệu của công ty này. Cắm lại ổ đĩa/USB rồi chọn lại.' };
      if (!it.license.ok) return { ok: false, error: it.license.reason || 'Giấy phép của công ty này không dùng được. Chọn “Thêm công ty / cấp lại giấy phép” để kích hoạt lại.' };
      return { ok: true, value: { key: it.key } };
    },
  });
}

function askProfileAdmin(company) {
  return openWindow({
    title: 'Xác thực quyền quản trị công ty', height: 430,
    payload: { mode: 'auth', company: { ten: company.ten, mst: company.mst } },
    onSubmit: ({ user, password }) => typeof user === 'string' && user && typeof password === 'string' && password
      ? { ok: true, value: { user, password } } : { ok: false, error: 'Nhập đủ tài khoản và mật khẩu' },
  });
}
module.exports = { askNewDir, pickCompany, askProfileAdmin };
