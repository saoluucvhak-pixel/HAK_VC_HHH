'use strict';
/**
 * Cổng cấp phép HAK v4 của VC Cost (tiến trình chính Electron).
 *  - ensure(): mỗi lần mở app kiểm tra lại giấy phép; chưa có/không hợp lệ → màn kích hoạt, không mở chức năng làm việc.
 *  - enrollInstall(): chế độ Setup (`--enroll-install`): luôn tạo yêu cầu MỚI, không mở CSDL/cửa sổ chính.
 *  - Lệnh --qa-* chỉ tồn tại khi build có policy.qa.json (bản kiểm thử CI); bản phát hành từ chối mọi lệnh này.
 */
const path = require('node:path');
const fs = require('node:fs');
const { BrowserWindow, ipcMain, dialog, clipboard, safeStorage } = require('electron');
const lic = require('../src/licensing');
const { parseCompany } = require('../src/licensing/company');
const { checkBinding, readBindingFile } = require('../src/licensing/binding');

function licenseDir(app, policy) {
  if (policy.qa && process.env.VCCOST_LICENSE_DIR) return process.env.VCCOST_LICENSE_DIR;   // chỉ bản kiểm thử
  return path.join(process.env.LOCALAPPDATA || app.getPath('appData'), 'HAK', 'VCCost');
}

const ASYNC_QA = ['--qa-auth-enable', '--qa-recover-start', '--qa-recover-apply', '--qa-login'];

function osProtector() {
  // Windows: DPAPI CurrentUser trực tiếp (không phụ thuộc khóa Local State của Electron, xem src/licensing/dpapi.js).
  if (process.platform === 'win32') return require('../src/licensing/dpapi').dpapi();
  return {   // chỉ để chạy dev/CI ngoài Windows; app phát hành là Windows
    encrypt: (buf) => {
      if (!safeStorage.isEncryptionAvailable()) throw new Error('Hệ điều hành chưa sẵn sàng vùng lưu trữ bảo vệ.');
      return safeStorage.encryptString(buf.toString('utf8'));
    },
    decrypt: (buf) => Buffer.from(safeStorage.decryptString(buf), 'utf8'),
  };
}

function create(app, { policyFile, getDataDbFile = () => null } = {}) {
  const policy = lic.loadPolicy(policyFile);
  const guard = new lic.LicenseGuard({ file: path.join(licenseDir(app, policy), 'license.haklic'), protector: osProtector(), publicKey: policy.publicKey, identity: () => lic.readIds() });
  const pendingQa = guard.file + '.pending-qa';

  /** Nạp giấy phép với đủ kiểm tra: chữ ký/yêu cầu/máy/hạn/giải mã, công ty đủ thông tin, và (trừ 'new') CÙNG MST với dữ liệu hiện có. Dùng chung cho cửa sổ kích hoạt và lệnh kiểm thử. */
  function acceptWithChecks(enrollment, bytes, mode) {
    const company = parseCompany(enrollment.verifyFile(bytes).config);
    if (mode !== 'new') {
      const chk = checkBinding(readBindingFile(getDataDbFile()), company);
      if (!chk.ok) throw new lic.LicenseError(chk.message, chk.code);
    }
    return enrollment.accept(bytes);
  }

  /**
   * mode: 'run' (khởi động, chưa/không còn giấy phép) | 'renew' (cập nhật khi đang dùng) | 'update' (Setup: cập nhật giữ dữ liệu) | 'new' (Setup: cài mới).
   * Mọi mode trừ 'new' phải CÙNG mã số thuế với dữ liệu hiện có; 'new' lấy công ty theo giấy phép (xử lý dữ liệu cũ ở lần mở đầu).
   */
  function activationWindow({ install = false, renew = false, mode = install ? 'update' : renew ? 'renew' : 'run', reason = '' }) {
    return new Promise((resolve) => {
      let enrollment; let verified = false; let done = false;
      try { enrollment = guard.newEnrollment(); } catch (e) {
        dialog.showErrorBox('Kích hoạt HAK', 'Không tạo được mã yêu cầu trên máy này. ' + e.message);
        return resolve(false);
      }
      const win = new BrowserWindow({
        width: 700, height: 700, resizable: false, minimizable: true, maximizable: false, show: false, autoHideMenuBar: true, backgroundColor: '#F1EFE9',
        title: 'Kích hoạt ' + lic.PRODUCT_NAME,
        webPreferences: { preload: path.join(__dirname, 'license-preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true },
      });
      const mine = (e) => e.sender === win.webContents;
      const finish = (ok) => {
        if (done) return; done = true;
        for (const ch of ['license.info', 'license.copy', 'license.verify', 'license.import', 'license.close']) ipcMain.removeHandler(ch);
        if (!win.isDestroyed()) win.destroy();
        resolve(ok);
      };
      ipcMain.handle('license.info', (e) => (mine(e) ? { productName: lic.PRODUCT_NAME, request: enrollment.wire, install: !!install, renew: !!renew, mode, reason } : null));
      ipcMain.handle('license.copy', (e) => { if (!mine(e)) return { ok: false }; try { clipboard.writeText(enrollment.wire); return { ok: true }; } catch { return { ok: false }; } });
      ipcMain.handle('license.verify', (e, text) => {
        if (!mine(e)) return { ok: false, error: 'Không hợp lệ' };
        try { enrollment.verifyResponse(String(text || '')); verified = true; return { ok: true }; } catch (err) { verified = false; return { ok: false, error: err.message }; }
      });
      ipcMain.handle('license.import', async (e) => {
        if (!mine(e)) return { ok: false, error: 'Không hợp lệ' };
        if (!verified) return { ok: false, error: 'Kiểm tra mã trả lời HAKA4 trước khi nạp file.' };
        const r = await dialog.showOpenDialog(win, { title: 'Chọn file .haksetup do HAK cấp', properties: ['openFile'], filters: [{ name: 'File cài đặt HAK (.haksetup)', extensions: ['haksetup'] }] });
        if (r.canceled || !r.filePaths[0]) return { ok: false, canceled: true };
        try {
          const size = fs.statSync(r.filePaths[0]).size;
          if (size <= 0 || size > lic.MAX_FILE_BYTES) throw new lic.LicenseError('File .haksetup không hợp lệ.');
          acceptWithChecks(enrollment, fs.readFileSync(r.filePaths[0]), mode);
        } catch (err) { return { ok: false, error: err instanceof lic.LicenseError ? err.message : 'Không nạp được file: ' + err.message }; }
        setTimeout(() => finish(true), 600);
        return { ok: true };
      });
      ipcMain.handle('license.close', (e) => { if (mine(e)) finish(false); });
      win.on('closed', () => finish(false));
      win.webContents.on('will-navigate', (e) => e.preventDefault());
      win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
      win.webContents.session.setPermissionRequestHandler((_wc, _p, cb) => cb(false));
      win.loadFile(path.join(__dirname, '..', 'renderer', 'activation.html'));
      win.once('ready-to-show', () => win.show());
    });
  }

  const qaWrite = (data) => { if (process.env.VCCOST_QA_OUT) fs.writeFileSync(process.env.VCCOST_QA_OUT, JSON.stringify(data, null, 2)); };

  return {
    policy, guard,
    check: () => guard.check(),
    stillValid: () => guard.stillValid(),

    /** Trả true khi đã có giấy phép hợp lệ (sau khi kiểm tra lại, hoặc sau khi người dùng kích hoạt xong). */
    async ensure() {
      const first = guard.check();
      if (first.ok) return true;
      if (!(await activationWindow({ install: false, reason: first.code === 'MISSING' ? '' : first.reason }))) return false;
      return guard.check().ok;
    },

    /** Cấp lại/cập nhật giấy phép khi đang dùng (đổi công ty, gia hạn): yêu cầu MỚI; thất bại hoặc hủy thì giữ giấy phép cũ. */
    async renew() {
      const before = guard.verified;
      const ok = await activationWindow({ install: false, renew: true });
      if (!ok) { guard.verified = before; return false; }
      return guard.check().ok;
    },

    company: () => guard.company(),
    /** Tóm tắt giấy phép cho giao diện (app.info.license). */
    info: () => { const s = guard.summary(); return s ? { ...s, product: lic.PRODUCT, productName: lic.PRODUCT_NAME } : null; },

    /** Chế độ Setup: luôn yêu cầu mới. Trả mã thoát cho bộ cài (0 = đã kích hoạt). */
    async enrollInstall(mode = 'update') { return (await activationWindow({ install: true, mode: mode === 'new' ? 'new' : 'update' })) && guard.check().ok ? 0 : 1; },

    /** Lệnh kiểm thử tự động (chỉ bản có policy.qa.json). Trả mã thoát, hoặc null nếu không phải lệnh kiểm thử. */
    /** Lệnh kiểm thử cần mở CSDL (chỉ bản có policy.qa.json): bật tài khoản, phục hồi mật khẩu bằng giấy phép, đăng nhập. */
    async qaCommandAsync(argv) {
      const i = argv.findIndex((a) => ASYNC_QA.includes(a));
      if (i < 0) return null;
      if (!policy.qa) return 2;
      const [cmd, ...args] = argv.slice(i);
      const { createRuntime } = require('../src/runtime');
      const { RecoveryFlow } = require('../src/licensing/recovery');
      const dataDir = path.dirname(path.dirname(getDataDbFile()));
      const pendingRec = guard.file + '.pending-qa-recover';
      let rt = null;
      try {
        guard.check();   // giấy phép hiện hành (nếu có) cung cấp công ty cho ràng buộc MST của dữ liệu
        rt = createRuntime({ dataDir, version: 'qa', licenseCompany: () => guard.company() });
        await rt.ready;
        const flow = () => new RecoveryFlow({ guard, auth: () => rt.app.auth, getBinding: () => rt.app.settings.get('company_binding') });
        if (cmd === '--qa-auth-enable') {                 // <tài khoản> <mật khẩu>
          const r = await rt.dispatch('auth.enable', { ten_dang_nhap: args[0], ho_ten: 'Quản trị QA', mat_khau: args[1] });
          qaWrite(r.ok ? { ok: true } : { ok: false, error: r.error }); return r.ok ? 0 : 1;
        }
        if (cmd === '--qa-login') {                       // <tài khoản> <mật khẩu>
          const r = await rt.dispatch('auth.login', { ten_dang_nhap: args[0], mat_khau: args[1] });
          qaWrite({ ok: r.ok, error: r.error }); return r.ok ? 0 : 1;
        }
        if (cmd === '--qa-recover-start') {               // <ra.json>
          const f = flow(); const r = f.start();
          fs.writeFileSync(pendingRec, guard.protector.encrypt(Buffer.from(JSON.stringify(f.enrollment.session), 'utf8')));
          fs.writeFileSync(args[0], JSON.stringify({ device: r.request })); return 0;
        }
        if (cmd === '--qa-recover-apply') {               // <file.haksetup> <phan-hoi.txt> <tài khoản> <mật khẩu mới>
          const session = JSON.parse(guard.protector.decrypt(fs.readFileSync(pendingRec)).toString('utf8'));
          fs.unlinkSync(pendingRec);
          const f = flow(); f.enrollment = guard.enrollmentFrom(session); f.state = 'started';
          f.verifyResponse(fs.readFileSync(args[1], 'utf8'));
          f.importFile(fs.readFileSync(args[0]));
          f.reset({ ten_dang_nhap: args[2], mat_khau: args[3], mat_khau_lai: args[3] });
          qaWrite({ ok: true }); return 0;
        }
      } catch (e) { qaWrite({ ok: false, error: e.message, code: e.code }); return 1; } finally { try { rt && rt.close(); } catch { /* đã đóng */ } }
      return 2;
    },

    qaCommand(argv) {
      const i = argv.findIndex((a) => a.startsWith('--qa-'));
      if (i < 0) return null;
      if (!policy.qa) return 2;   // bản phát hành: từ chối
      const [cmd, ...args] = argv.slice(i);
      if (ASYNC_QA.includes(cmd)) return null;   // chạy ở qaCommandAsync (cần CSDL)
      try {
        if (cmd === '--qa-prepare') {                        // --qa-prepare <ra.json>: tạo yêu cầu mới, giữ phiên đã bảo vệ trên máy
          const en = guard.newEnrollment();
          fs.mkdirSync(path.dirname(pendingQa), { recursive: true });
          fs.writeFileSync(pendingQa, guard.protector.encrypt(Buffer.from(JSON.stringify(en.session), 'utf8')));
          fs.writeFileSync(args[0], JSON.stringify({ device: en.wire }));
          return 0;
        }
        if (cmd === '--qa-accept') {                         // --qa-accept <file.haksetup> <phan-hoi.txt>
          const session = JSON.parse(guard.protector.decrypt(fs.readFileSync(pendingQa)).toString('utf8'));
          fs.unlinkSync(pendingQa);
          const en = guard.enrollmentFrom(session);
          en.verifyResponse(fs.readFileSync(args[1], 'utf8'));
          acceptWithChecks(en, fs.readFileSync(args[0]), process.env.VCCOST_QA_MODE === 'new' ? 'new' : 'update');
          return 0;
        }
        if (cmd === '--qa-check') { const r = guard.check(); qaWrite(r); return r.ok ? 0 : 1; }
        if (cmd === '--qa-check-other-machine') {            // mô phỏng chép giấy phép sang máy khác
          const other = new lic.LicenseGuard({ file: guard.file, protector: guard.protector, publicKey: policy.publicKey, machine: () => lic.fingerprint(() => ({ machine: 'MAY-KHAC-QA', serial: 'QA' })) });
          const r = other.check(); qaWrite(r); return r.code === 'DEVICE' ? 31 : 1;
        }
      } catch (e) { qaWrite({ ok: false, error: e.message, code: e.code, stack: String(e.stack || '').split('\n').slice(0, 4) }); return 1; }
      return 2;
    },
  };
}

module.exports = { create };
