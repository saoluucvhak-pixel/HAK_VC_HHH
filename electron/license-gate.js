'use strict';
/**
 * Cổng cấp phép HAK v4 của VC Cost (tiến trình chính Electron).
 *  - ensure(): mỗi lần mở app kiểm tra lại giấy phép; chưa có/không hợp lệ → màn kích hoạt, không mở chức năng làm việc.
 *  - enrollInstall(): Setup giữ giấy phép hợp lệ cùng hồ sơ khi cập nhật.
 *  - Lệnh --qa-* chỉ tồn tại khi build có policy.qa.json (bản kiểm thử CI); bản phát hành từ chối mọi lệnh này.
 */
const path = require('node:path');
const fs = require('node:fs');
const { BrowserWindow, ipcMain, dialog, clipboard, safeStorage } = require('electron');
const lic = require('../src/licensing');
const { parseCompany } = require('../src/licensing/company');
const { checkBinding, readBindingFile, readDataIdentity, canonicalMstKey } = require('../src/licensing/binding');
const { LicenseStore, validateNewDir, suggestDir, hasData, isCompanyDirMissing } = require('../src/licensing/registry');
const { HwHealth } = require('../src/licensing/hwhealth');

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

/**
 * registry: sổ công ty (src/licensing/registry.js) — mỗi công ty một thư mục dữ liệu + một bản giấy phép; null = không dùng sổ.
 * getPaths(): { dir, defaultDir, source } thư mục dữ liệu hiện hành; askNewDir(): mở màn "tạo dữ liệu mới" (electron/company-window.js).
 */
function create(app, { policyFile, getDataDbFile = () => null, registry = null, getPaths = () => null, askNewDir = null, installAdmin = null } = {}) {
  const policy = lic.loadPolicy(policyFile);
  const guard = new lic.LicenseGuard({ file: path.join(licenseDir(app, policy), 'license.haklic'), protector: osProtector(), publicKey: policy.publicKey, identity: () => lic.readIds() });
  const pendingQa = guard.file + '.pending-qa';
  const store = new LicenseStore(guard.file);
  const health = new HwHealth(path.join(path.dirname(guard.file), 'hwstate.json'));
  const sameGuard = (file, identity = () => lic.readIds()) => new lic.LicenseGuard({ file, protector: guard.protector, publicKey: policy.publicKey, identity });
  const dbOf = (dir) => path.join(dir, 'data', 'app.db');
  const useRegistry = () => { const p = getPaths(); return !!(registry && p && p.source !== 'ENV'); };   // biến môi trường cố định thư mục → không dùng sổ công ty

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
   * Quyết định thư mục dữ liệu cho công ty của giấy phép vừa nhập:
   *  { dir } dùng thư mục này | { needDir, reason } cần người dùng chọn thư mục MỚI | { error, code } bị từ chối.
   * 'renew' (đang dùng app) bắt buộc cùng MST với dữ liệu đang mở; các mode khác tra sổ công ty theo MST.
   */
  function decideTarget(company, mode) {
    const paths = getPaths();
    if (!useRegistry()) {
      if (mode !== 'new') { const chk = checkBinding(readBindingFile(getDataDbFile()), company); if (!chk.ok) return { error: chk.message, code: chk.code }; }
      return { dir: null };
    }
    if (mode === 'renew') {
      const chk = checkBinding(readBindingFile(dbOf(paths.dir)), company);
      return chk.ok ? { dir: paths.dir } : { error: chk.message + ' Muốn dùng công ty khác: đóng VC Cost rồi chọn công ty ở màn hình mở app.', code: chk.code };
    }
    const known = registry.get(company.ma_so_thue);
    if (known) {
      const chk = checkBinding(readBindingFile(dbOf(known.dir)), company);
      return chk.ok ? { dir: known.dir } : { error: chk.message, code: chk.code };
    }
    if (mode === 'new') return { needDir: true, reason: 'new' };
    const chk = checkBinding(readBindingFile(getDataDbFile()), company);
    return chk.ok ? { dir: paths.dir } : { needDir: true, reason: 'mismatch', message: chk.message };
  }

  /** Thư mục gợi ý cho dữ liệu công ty mới: thư mục mặc định nếu còn trống, ngược lại <mặc định>-<MST>. */
  function suggestFor(company) {
    const paths = getPaths();
    return !hasData(paths.defaultDir) && !registry.ownerOf(paths.defaultDir) ? paths.defaultDir : suggestDir(paths.defaultDir, company.ma_so_thue);
  }

  /** Sau khi giấy phép được lưu: ghi giấy phép của công ty vào kho và đường dẫn dữ liệu vào sổ công ty. */
  function afterAccept(company, dir) {
    try { store.save(company.ma_so_thue); } catch { /* kho giấy phép là phần phụ: giấy phép đang dùng đã được lưu */ }
    if (dir && useRegistry()) { registry.upsert({ mst: company.ma_so_thue, ten: company.ten, dir }); registry.touch(company.ma_so_thue); }
  }

  /** Nạp giấy phép có chọn thư mục dữ liệu. { ok } | { canceled } | ném LicenseError. */
  async function acceptInteractive(enrollment, bytes, mode, parent, expect, isCurrent, companyAuthorized, createOnly) {
    const company = parseCompany(enrollment.verifyFile(bytes).config);
    if (expect && canonicalMstKey(company.ma_so_thue) !== expect.key) {   // cấp lại cho một công ty cụ thể: không nhận giấy phép của công ty khác
      throw new lic.LicenseError(`Giấy phép này thuộc công ty MST ${company.ma_so_thue} (${company.ten}). Cần giấy phép của ${expect.ten || 'công ty đã chọn'} (MST ${expect.mst}). Nhờ HAK cấp lại đúng công ty.`, 'MST');
    }
    if (createOnly && registry?.listAll().some(row => row.mst === canonicalMstKey(company.ma_so_thue))) {
      throw new lic.LicenseError('MST đã có trong sổ. Dùng cấp lại hoặc đăng ký lại hồ sơ hiện có.', 'DUPLICATE');
    }
    const t = decideTarget(company, mode);
    if (t.error) throw new lic.LicenseError(t.error, t.code);
    let dir = t.dir;
    if (t.needDir) {
      if (!askNewDir) throw new lic.LicenseError(t.message || 'Cần chọn thư mục dữ liệu cho công ty này.', 'MST');
      const paths = getPaths();
      dir = await askNewDir({ parent, company, reason: t.reason, message: t.message || '', suggested: suggestFor(company),
        validate: (d) => validateNewDir(d, registry, hasData(paths.dir) ? [paths.dir] : []) });
      if (!dir) return { canceled: true };
    }
    if (!isCurrent()) return { canceled: true };
    if (installAdmin && !policy.qa && !companyAuthorized) {
      const target = canonicalMstKey(company.ma_so_thue);
      const action = registry?.get(target) ? 'RENEW_PROFILE' : 'ADD_PROFILE';
      const commit = await installAdmin.stepUp(action, target, isCurrent);
      const current = decideTarget(company, mode);
      if (current.error || current.dir !== t.dir || current.needDir !== t.needDir
          || (current.needDir && !validateNewDir(dir, registry, hasData(getPaths().dir) ? [getPaths().dir] : []).ok)) {
        throw new lic.LicenseError('Hồ sơ đã thay đổi trong khi xác thực', 'CONTEXT');
      }
      commit(action, target);
    }
    if (createOnly && registry?.listAll().some(row => row.mst === canonicalMstKey(company.ma_so_thue))) {
      throw new lic.LicenseError('MST đã có trong sổ công ty.', 'DUPLICATE');
    }
    enrollment.accept(bytes);
    afterAccept(company, dir);
    return { ok: true };
  }

  /**
   * mode: 'run' (khởi động, chưa/không còn giấy phép) | 'renew' (cập nhật khi đang dùng) | 'update' (Setup: cập nhật giữ dữ liệu) | 'new' (Setup: cài mới).
   * Mọi mode trừ 'new' phải CÙNG mã số thuế với dữ liệu hiện có; 'new' lấy công ty theo giấy phép (xử lý dữ liệu cũ ở lần mở đầu).
   */
  let activationOpen = false;
  function activationWindow({ install = false, renew = false, mode = install ? 'update' : renew ? 'renew' : 'run', reason = '', expect = null, caller = () => true, companyAuthorized = false, createOnly = false }) {
    if (activationOpen || !caller()) return Promise.resolve(false);
    activationOpen = true;
    return new Promise((resolve) => {
      let enrollment; let verified = false; let done = false; let importing = false;
      try { enrollment = guard.newEnrollment(); } catch (e) {
        activationOpen = false;
        if (dialog && typeof dialog.showErrorBox === 'function') {
          dialog.showErrorBox('Kích hoạt HAK', 'Không tạo được mã yêu cầu trên máy này. ' + e.message);
        }
        return resolve(false);
      }
      const win = new BrowserWindow({
        width: 700, height: 700, resizable: false, minimizable: true, maximizable: false, show: false, autoHideMenuBar: true, backgroundColor: '#F1EFE9',
        title: 'Kích hoạt ' + lic.PRODUCT_NAME,
        webPreferences: { preload: path.join(__dirname, 'license-preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true },
      });
      const mine = (e) => !done && !win.isDestroyed() && e.sender === win.webContents && e.senderFrame === win.webContents.mainFrame;
      const finish = (ok) => {
        if (done) return; done = true; activationOpen = false;
        for (const ch of ['license.info', 'license.copy', 'license.verify', 'license.import', 'license.close']) ipcMain.removeHandler(ch);
        if (!win.isDestroyed()) win.destroy();
        resolve(ok);
      };
      ipcMain.handle('license.info', (e) => (mine(e) ? { productName: lic.PRODUCT_NAME, request: enrollment.wire, install: !!install, renew: !!renew, mode, reason, expect: expect ? { ten: expect.ten, mst: expect.mst } : null } : null));
      ipcMain.handle('license.copy', (e) => { if (!mine(e)) return { ok: false }; try { clipboard.writeText(enrollment.wire); return { ok: true }; } catch { return { ok: false }; } });
      ipcMain.handle('license.verify', (e, text) => {
        if (!mine(e)) return { ok: false, error: 'Không hợp lệ' };
        try { enrollment.verifyResponse(String(text || '')); verified = true; return { ok: true }; } catch (err) { verified = false; return { ok: false, error: err.message }; }
      });
      ipcMain.handle('license.import', async (e) => {
        if (!mine(e)) return { ok: false, error: 'Không hợp lệ' };
        if (importing) return { ok: false, error: 'Đang nạp giấy phép' };
        if (!verified) return { ok: false, error: 'Kiểm tra mã trả lời HAKA4 trước khi nạp file.' };
        importing = true;
        const isCurrent = () => mine(e) && verified && caller();
        try {
          const r = await dialog.showOpenDialog(win, { title: 'Chọn file .haksetup do HAK cấp', properties: ['openFile'], filters: [{ name: 'File cài đặt HAK (.haksetup)', extensions: ['haksetup'] }] });
          if (!isCurrent() || r.canceled || !r.filePaths[0]) return { ok: false, canceled: true };
          const size = fs.statSync(r.filePaths[0]).size;
          if (size <= 0 || size > lic.MAX_FILE_BYTES) throw new lic.LicenseError('File .haksetup không hợp lệ.');
          const res = await acceptInteractive(enrollment, fs.readFileSync(r.filePaths[0]), mode, win, expect, isCurrent, companyAuthorized, createOnly);
          if (res.canceled) return { ok: false, canceled: true, error: 'Chưa tạo dữ liệu mới nên giấy phép chưa được dùng. Nạp lại file khi sẵn sàng.' };
        } catch (err) { return { ok: false, error: err instanceof lic.LicenseError ? err.message : 'Không nạp được file: ' + err.message }; }
        finally { importing = false; }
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

  const api = {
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

    /** Thêm công ty / cấp lại giấy phép từ màn chọn công ty: yêu cầu MỚI; công ty khác dữ liệu hiện có → màn "Tạo dữ liệu mới". */
    async addCompany() {
      const before = guard.verified;
      const ok = await activationWindow({ install: false, mode: 'new', createOnly: true });
      if (!ok) { guard.verified = before; return false; }
      return guard.check().ok;
    },

    /** Cấp lại giấy phép cho MỘT công ty trong sổ (nút ngay trên dòng công ty): chỉ nhận giấy phép đúng MST của công ty đó. */
    async renewCompany(key, proof = {}) {
      const c = registry.list().find((x) => x.key === canonicalMstKey(key));
      if (!c) return false;
      const before = guard.verified;
      const ok = await activationWindow({ install: false, mode: 'run', expect: { key: c.key, ten: c.ten, mst: c.mst }, caller: proof.current, companyAuthorized: proof.companyAuthorized });
      if (!ok) { guard.verified = before; return false; }
      return guard.check().ok;
    },

    /** Xóa công ty khỏi sổ (KHÔNG xóa thư mục dữ liệu): đánh dấu tombstone trong sổ và bỏ giấy phép đã lưu. Không xóa công ty đang dùng giấy phép này. */
    forget(key, authorize = null) {
      const k = canonicalMstKey(key); const c = registry.list().find((x) => x.key === k);
      if (!c) return { ok: false, error: 'Công ty không có trong danh sách.' };
      const active = guard.company();
      if (active && canonicalMstKey(active.ma_so_thue) === k) return { ok: false, error: 'Đây là công ty đang dùng giấy phép hiện tại. Mở công ty khác trước, rồi mới xóa công ty này khỏi danh sách.' };
      if (installAdmin && !policy.qa) {
        if (!authorize) return { ok: false, error: 'Cần xác thực quản trị bản cài' };
        authorize('REMOVE_PROFILE', k);
      }
      registry.remove(k);
      try { fs.unlinkSync(store.fileOf(k)); } catch { /* chưa có */ }
      return { ok: true, dir: c.dir };
    },

    /** Thông báo khi không đọc được serial phần cứng nhiều lần liên tiếp (gọi sau khi giấy phép đã kiểm tra); null nếu bình thường. */
    hardwareNote() {
      const ids = guard.lastIds;
      if (!ids) return null;
      return health.message(health.record(!!ids.serial));
    },

    /** Cấp lại/cập nhật giấy phép khi đang dùng (đổi công ty, gia hạn): yêu cầu MỚI; thất bại hoặc hủy thì giữ giấy phép cũ. */
    async renew(caller = () => true, { companyAuthorized = false } = {}) {
      const before = guard.verified;
      const ok = await activationWindow({ install: false, renew: true, caller, companyAuthorized });
      if (!ok) { guard.verified = before; return false; }
      return guard.check().ok;
    },

    company: () => guard.company(),
    store,

    /** Đồng bộ sau khi giấy phép đang dùng đã kiểm tra đạt: lưu bản của công ty vào kho (để chuyển công ty không cần cấp lại). */
    sync() { const c = guard.company(); if (c) { try { store.save(c.ma_so_thue); } catch { /* phụ */ } } },

    /** Danh sách công ty trong sổ kèm tình trạng giấy phép đã lưu (còn hạn / hết hạn / chưa có). */
    companies() {
      const active = guard.company(); const activeKey = active ? canonicalMstKey(active.ma_so_thue) : null;
      let hardware;
      const readHardwareOnce = () => {
        if (!hardware) hardware = lic.readIds();
        return hardware;
      };
      return registry.list().map((c) => {
        let license = { ok: false, reason: 'Chưa có giấy phép đã lưu cho công ty này.' };
        if (c.key === activeKey) { const s = guard.summary(); license = s ? { ok: true, daysLeft: s.daysLeft, expiresAt: s.expiresAt } : license; }
        else if (store.has(c.mst)) {
          const g = sameGuard(store.fileOf(c.mst), readHardwareOnce); const r = g.check();
          license = r.ok ? { ok: true, daysLeft: g.summary().daysLeft, expiresAt: r.expiresAt } : { ok: false, reason: r.reason };
        }
        return { key: c.key, mst: c.mst, ten: c.ten, dir: c.dir, last: c.last, active: c.key === activeKey, dirExists: !isCompanyDirMissing(c.dir, getPaths()?.defaultDir || c.dir), accountMode: readDataIdentity(dbOf(c.dir)).accountMode || null, license };
      });
    },

    /** Chuyển giấy phép đang dùng sang công ty `mst` (dùng bản đã lưu, đã kiểm tra đạt). */
    switchTo(mst) {
      const key = canonicalMstKey(mst);
      if (!key || !store.has(key)) return { ok: false, error: 'Chưa có giấy phép đã lưu cho công ty này. Hãy kích hoạt giấy phép của công ty.' };
      const r = sameGuard(store.fileOf(key)).check();
      if (!r.ok) return { ok: false, error: r.reason };
      const prev = fs.existsSync(guard.file) ? fs.readFileSync(guard.file) : null;
      store.activate(key);
      const c = guard.check();
      if (!c.ok) { if (prev) fs.writeFileSync(guard.file, prev); guard.check(); return { ok: false, error: c.reason }; }
      return { ok: true, company: c.company };
    },
    /** Tóm tắt giấy phép cho giao diện (app.info.license). */
    info: () => { const s = guard.summary(); return s ? { ...s, product: lic.PRODUCT, productName: lic.PRODUCT_NAME } : null; },

    /** Cập nhật thường giữ giấy phép đã xác minh cho đúng dữ liệu. */
    async enrollInstall(mode = 'update') {
      if (mode === 'update') {
        const existing = guard.check();
        if (existing.ok) {
          const file = useRegistry() && registry.dirFor(existing.company.ma_so_thue)
            ? dbOf(registry.dirFor(existing.company.ma_so_thue)) : getDataDbFile();
          const data = readDataIdentity(file);
          const bound = canonicalMstKey(data.binding?.mst || data.legacy?.mst);
          const entry = useRegistry() ? registry.get(existing.company.ma_so_thue) : null;
          const expectedDb = entry?.databaseIdBound ? entry.databaseId : null;
          if (data.status !== 'OK' || bound !== canonicalMstKey(existing.company.ma_so_thue)
              || (expectedDb && data.databaseId !== expectedDb)) return 1;
          return 0;
        }
      }
      return (await activationWindow({ install: true, mode: mode === 'new' ? 'new' : 'update' })) && guard.check().ok ? 0 : 1;
    },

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
          const bytes = fs.readFileSync(args[0]); const mode = process.env.VCCOST_QA_MODE === 'new' ? 'new' : 'update';
          const company = parseCompany(en.verifyFile(bytes).config);
          if (useRegistry() && mode !== 'new') { const t = decideTarget(company, mode); if (t.error) throw new lic.LicenseError(t.error, t.code); }
          else if (!useRegistry()) acceptWithChecks(en, bytes, mode);
          if (useRegistry()) {   // thử nghiệm đường đi của app thật: thư mục dữ liệu do VCCOST_QA_NEWDIR chọn (thay cho cửa sổ chọn thư mục)
            const known = registry.get(company.ma_so_thue);
            const dir = known ? known.dir : (process.env.VCCOST_QA_NEWDIR || getPaths().dir);
            if (!known) { const v = validateNewDir(dir, registry, []); if (!v.ok && !(dir === getPaths().dir && !hasData(dir))) throw new lic.LicenseError(v.error, 'DIR'); }
            en.accept(bytes); afterAccept(company, dir);
          } else afterAccept(company, null);
          return 0;
        }
        if (cmd === '--qa-companies') { guard.check(); qaWrite({ ok: true, companies: registry ? api.companies() : [] }); return 0; }   // danh sách công ty + tình trạng giấy phép
        if (cmd === '--qa-switch') { const r = api.switchTo(args[0]); qaWrite({ ok: r.ok, error: r.error, company: r.company }); return r.ok ? 0 : 1; }
        if (cmd === '--qa-forget') { guard.check(); const r = api.forget(args[0]); qaWrite({ ok: r.ok, error: r.error }); return r.ok ? 0 : 1; }
        if (cmd === '--qa-check') { const r = guard.check(); qaWrite(r); return r.ok ? 0 : 1; }
        if (cmd === '--qa-check-other-machine') {            // mô phỏng chép giấy phép sang máy khác
          const other = new lic.LicenseGuard({ file: guard.file, protector: guard.protector, publicKey: policy.publicKey, machine: () => lic.fingerprint(() => ({ machine: 'MAY-KHAC-QA', serial: 'QA' })) });
          const r = other.check(); qaWrite(r); return r.code === 'DEVICE' ? 31 : 1;
        }
      } catch (e) { qaWrite({ ok: false, error: e.message, code: e.code, stack: String(e.stack || '').split('\n').slice(0, 4) }); return 1; }
      return 2;
    },
  };
  return api;
}

module.exports = { create };
