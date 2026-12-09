'use strict';
/**
 * Electron main process — chạy hoàn toàn offline.
 * Dữ liệu:
 *   - Bản Portable: thư mục "VCCost-data" cạnh file .exe (PORTABLE_EXECUTABLE_DIR)
 *   - Bản Setup   : %APPDATA%/VCCost
 *   - Người dùng đổi trong Cài đặt → ghi vccost-location.json (cạnh .exe / %APPDATA%/VCCost)
 *   - Ghi đè bằng biến môi trường VCCOST_DATA_DIR
 */
const path = require('path');
const fs = require('fs');
const { app, BrowserWindow, ipcMain, dialog, shell, Menu } = require('electron');
const { saveFilters } = require('./save-filters');
const { recoverRestore } = require('../src/database/backupRestoreJournal');
const { createRuntime } = require('../src/runtime');
const { existingFile, allowedFile } = require('./exportPaths');

function relaunch() {
  // Portable: chạy lại đúng file .exe gốc
  if (process.env.PORTABLE_EXECUTABLE_FILE) app.relaunch({ execPath: process.env.PORTABLE_EXECUTABLE_FILE });
  else app.relaunch();
  app.exit(0);
}
function dirSize(d) { let n = 0; try { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); n += e.isDirectory() ? dirSize(p) : fs.statSync(p).size; } } catch { /* bỏ qua */ } return n; }

let rt = null;
let win = null;

const loc = require('../src/utils/storageLocation');
const { CompanyRegistry, RegistryCorruptError } = require('../src/licensing/registry');
const { readDataIdentity, startupDecision, canonicalMstKey } = require('../src/licensing/binding');
let registry = null;     // sổ công ty (mỗi công ty một thư mục dữ liệu + một giấy phép); tạo khi app sẵn sàng
let companyDir = null;   // thư mục dữ liệu của công ty đang mở (theo giấy phép), null = chưa chọn / dùng cách cũ
const getAppData = () => (require('../src/licensing').loadPolicy().qa && process.env.APPDATA) || app.getPath('appData');
const where = () => {
  const base = loc.resolveDataDir({ env: process.env, portableDir: process.env.PORTABLE_EXECUTABLE_DIR || null, appData: getAppData() });
  if (companyDir && base.source !== 'ENV') return { ...base, dir: companyDir, source: 'COMPANY', missing: require('../src/licensing/registry').isCompanyDirMissing(companyDir, base.defaultDir) };
  return base;
};

function createWindow() {
  win = new BrowserWindow({
    width: 1440, height: 900, minWidth: 1100, minHeight: 700, show: false, backgroundColor: '#F1EFE9',
    title: 'VC Cost — Chi phí vận chuyển',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  win.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
  win.once('ready-to-show', () => win.show());
  // App offline: từ chối mọi yêu cầu quyền của trang (camera, micro, vị trí, thông báo…) và không cho gắn <webview>
  win.webContents.session.setPermissionRequestHandler((_wc, _perm, cb) => cb(false));
  win.webContents.session.setPermissionCheckHandler(() => false);
  win.webContents.on('will-attach-webview', (e) => e.preventDefault());
  // Chặn mọi điều hướng ra Internet
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
}

/**
 * Chế độ kiểm tra khởi động cho CI (chỉ bật khi có biến môi trường VCCOST_SMOKE=1): mở cửa sổ thật, gọi app.info qua
 * preload → IPC → CSDL, kiểm tra module native (better-sqlite3) đã nạp trong bản đóng gói, ghi kết quả JSON vào
 * VCCOST_SMOKE_OUT rồi thoát (0 = đạt, 1 = lỗi). Không ảnh hưởng khi chạy bình thường.
 */
const smokeFinish = (ok, data) => {
  try { if (process.env.VCCOST_SMOKE_OUT) fs.writeFileSync(process.env.VCCOST_SMOKE_OUT, JSON.stringify({ ok, ...data }, null, 2)); } catch { /* bỏ qua */ }
  try { if (rt) rt.close(); } catch { /* bỏ qua */ }
  app.exit(ok ? 0 : 1);
};
const smokeFail = (error) => smokeFinish(false, { error: String(error) });
if (process.env.VCCOST_SMOKE) {   // bất kỳ lỗi không bắt hay treo nào cũng phải làm CI đỏ nhanh, không treo tới hết thời gian job
  process.on('uncaughtException', smokeFail);
  process.on('unhandledRejection', smokeFail);
  setTimeout(() => smokeFail('timeout 120s'), 120000);
}

function runSmoke() {
  let done = false;
  const finish = (ok, data) => { if (done) return; done = true; smokeFinish(ok, data); };
  win.webContents.once('did-finish-load', async () => {
    try {
      const initial = { migration: rt.app.db.migration, backups: rt.backup.list().map((b) => b.kind) };   // trạng thái ngay sau khi mở (trước sao lưu/khôi phục thử)
      const probe = `(async () => {
        const status = await window.vcApi.invoke('auth.status', {});
        if (status.data?.setupRequired) {
          const selector = '[data-act=skip-account-setup]';
          for (let i = 0; i < 50 && !document.querySelector(selector); i++) await new Promise((r) => setTimeout(r, 200));
          document.querySelector(selector)?.click();
          for (let i = 0; i < 50 && (await window.vcApi.invoke('auth.status', {})).data?.setupRequired; i++) {
            await new Promise((r) => setTimeout(r, 200));
          }
        }
        const info = await window.vcApi.invoke('app.info', {});
        for (let i = 0; i < 50 && !(document.getElementById('view') && document.getElementById('view').childElementCount); i++) await new Promise((r) => setTimeout(r, 200));
        const v = document.getElementById('view');
        return { title: document.title, info, viewChildren: v ? v.childElementCount : -1 };
      })()`;
      const r = await win.webContents.executeJavaScript(probe);
      const d = r.info && r.info.data;
      const problems = [];
      if (!r.info || !r.info.ok) problems.push('app.info lỗi: ' + (r.info && r.info.error));
      else {
        if (d.driver !== 'better-sqlite3') problems.push('driver CSDL = ' + d.driver + ' (cần better-sqlite3)');
        if (!(d.schema >= 1)) problems.push('schema không hợp lệ');
      }
      if (!(r.viewChildren > 0)) problems.push('giao diện chưa vẽ');
      // PDF thật qua Chromium của Electron (printToPDF): file phải bắt đầu bằng %PDF và không rỗng
      let pdf = null;
      try {
        const dv = rt.app.db.get('SELECT id FROM don_vi_van_chuyen ORDER BY id LIMIT 1');
        if (dv) {
          const res = await rt.dispatch('export.statementPdf', { filter: { don_vi_id: dv.id } });
          if (!res.ok) problems.push('xuất PDF lỗi: ' + res.error);
          else {
            const buf = fs.readFileSync(res.data.path);
            pdf = { bytes: buf.length, header: buf.subarray(0, 5).toString('latin1') };
            if (pdf.header !== '%PDF-' || pdf.bytes < 2000) problems.push('PDF không hợp lệ: ' + JSON.stringify(pdf));
          }
        }
      } catch (e) { problems.push('xuất PDF ngoại lệ: ' + (e && e.message)); }
      // Sao lưu → Khôi phục thật trên bản đóng gói (đổi tên tệp, WAL/SHM, mở lại): số liệu phải giữ nguyên, DB đọc/ghi được sau đó
      let backup = null;
      try {
        const before = rt.app.db.get('SELECT COUNT(*) n FROM phieu_can').n;
        const b = await rt.dispatch('backup.now', {});
        if (!b.ok) problems.push('sao lưu lỗi: ' + b.error);
        else {
          const x = await rt.dispatch('backup.restore', { file: b.data.file });
          if (!x.ok) problems.push('khôi phục lỗi: ' + x.error);
          else {
            const after = rt.app.db.get('SELECT COUNT(*) n FROM phieu_can').n;
            rt.app.db.run(`INSERT INTO audit_log(action, entity) VALUES ('SMOKE_RESTORE','smoke')`);
            backup = { before, after, safety: !!x.data.safetyBackup };
            if (before !== after) problems.push(`khôi phục làm đổi số phiếu: ${before} → ${after}`);
          }
        }
      } catch (e) { problems.push('sao lưu/khôi phục ngoại lệ: ' + (e && e.message)); }
      // Nghiệm thu trên bản đóng gói: xử lý trùng (nhập lại file mẫu), xuất Excel, chốt kỳ, toàn vẹn, nâng cấp từ bản cũ
      const acc = {};
      try {
        const upFrom = process.env.VCCOST_EXPECT_UPGRADE_FROM ? Number(process.env.VCCOST_EXPECT_UPGRADE_FROM) : null;
        acc.dataDir = rt.dirs.dataDir; acc.dbFile = rt.dirs.db; acc.migration = initial.migration; acc.backups = initial.backups;
        if (upFrom !== null) {
          if (initial.migration.from !== upFrom) problems.push(`nâng cấp: DB phải khởi đầu ở v${upFrom}, thực tế v${initial.migration.from}`);
          if (!acc.backups.includes('PRE_MIGRATION')) problems.push('nâng cấp: thiếu bản sao PRE_MIGRATION');
          const exp = Number(process.env.VCCOST_EXPECT_PHIEU || 0);
          if (rt.app.db.get('SELECT COUNT(*) n FROM phieu_can').n !== exp) problems.push(`nâng cấp: số phiếu sau nâng cấp khác ${exp}`);
          if (rt.app.db.get(`SELECT COUNT(*) n FROM audit_log WHERE action='BAN_CU'`).n !== 1) problems.push('nâng cấp: mất dòng audit của bản cũ');
        } else {
          const seed = path.join(__dirname, '..', 'data', 'seed', 'Tong-hop-chi-phi-VC-V47.xlsx');
          // V47 vượt ngưỡng dùng Worker, kiểm tra ngay trong bản đóng gói ASAR.
          const o = await rt.dispatch('import.open', { filePath: seed });
          if (!o.ok) throw new Error('Mở tệp mẫu V47: ' + o.error);
          const si = await rt.dispatch('import.sheetInfo', { token: o.data.token, sheetName: o.data.suggestedSheet });
          if (!si.ok) throw new Error('Đọc tiêu đề tệp mẫu V47: ' + si.error);
          const dot = rt.app.db.get('SELECT id FROM dot_van_chuyen LIMIT 1');
          const pv = await rt.dispatch('import.preview', { token: o.data.token, sheetName: si.data.sheetName, headerRow: si.data.headerRow, mapping: si.data.mapping, dotId: dot ? dot.id : null });
          const cm = await rt.dispatch('import.commit', { token: o.data.token });
          acc.reimport = { exact: pv.data.counts.exact, new: pv.data.counts.new, inserted: cm.data && cm.data.inserted };
          if (!cm.ok || cm.data.inserted !== 0 || pv.data.counts.exact !== 2035) problems.push('nhập lại file mẫu phải ra 2035 phiếu trùng hoàn toàn và 0 phiếu mới: ' + JSON.stringify(acc.reimport));
          const sourceCopy = cm.data?.savedCopy;
          if (!sourceCopy) throw new Error('Thiếu tệp nguồn sau khi nhập');
          const sourceBytes = fs.readFileSync(sourceCopy);
          const fullBackup = await rt.dispatch('backup.now', {});
          if (!fullBackup.ok) throw new Error('Không sao lưu được hồ sơ: ' + fullBackup.error);
          const restored = await rt.dispatch('backup.restore', { file: fullBackup.data.file });
          if (!restored.ok || !restored.data.importsRestored || !fs.readFileSync(sourceCopy).equals(sourceBytes)) {
            throw new Error('Khôi phục hồ sơ không giữ nguyên tệp nguồn');
          }
          acc.tep_nguon_khoi_phuc = true;
          const dv = rt.app.db.get('SELECT id FROM don_vi_van_chuyen ORDER BY id LIMIT 1');
          const x = await rt.dispatch('export.statement', { filter: { don_vi_id: dv.id, da_tinh_gia: true } });
          if (!x.ok) problems.push('xuất Excel lỗi: ' + x.error);
          else { const b = fs.readFileSync(x.data.path); acc.xlsx = { bytes: b.length, header: b.subarray(0, 2).toString('latin1') }; if (acc.xlsx.header !== 'PK' || b.length < 3000) problems.push('Excel không hợp lệ: ' + JSON.stringify(acc.xlsx)); }
          // Quy trình duyệt trên chính bản đóng gói: Nháp vẫn ở màn nhập, chứng từ chỉ có phiếu đã duyệt.
          const ticket = rt.app.db.get(`SELECT * FROM phieu_can WHERE trang_thai='ACTIVE' AND trang_thai_tinh_gia='OK' LIMIT 1`);
          await rt.dispatch('settings.set', { key: 'duyet_phieu', value: { bat: true } });
          const changed = await rt.dispatch('tickets.update', { id: ticket.id, data: { xe_tra_ve: ticket.xe_tra_ve ? 0 : 1 }, note: 'Nghiệm thu duyệt lại' });
          if (!changed.ok) throw new Error(changed.error);
          const draftFilter = { trang_thai_duyet: 'NHAP', moi_trang_thai: true, don_vi_id: ticket.don_vi_van_chuyen_id };
          const draftBill = await rt.dispatch('reports.statement', draftFilter);
          const draftCount = await rt.dispatch('tickets.count', { filter: draftFilter });
          if (!draftBill.ok || draftBill.data.so_chuyen !== 0 || draftCount.data.kept !== 1) problems.push('Phiếu Nháp lọt báo cáo hoặc mất khỏi màn nhập');
          const approved = await rt.dispatch('tickets.approve', { ids: [ticket.id], note: 'Đã kiểm tra bộ cài' });
          if (!approved.ok || approved.data.ok !== 1) problems.push('Duyệt phiếu trên bộ cài thất bại');
          await rt.dispatch('settings.set', { key: 'duyet_phieu', value: { bat: false } });
          acc.approval = { draftTripsInStatement: draftBill.data && draftBill.data.so_chuyen, draftVisible: draftCount.data && draftCount.data.kept, approved: approved.data && approved.data.ok };
          const lk = await rt.dispatch('lock.create', { loai: 'KY', tu_ngay: '2026-09-28', den_ngay: '2026-10-01' });
          if (!lk.ok) problems.push('chốt kỳ lỗi: ' + lk.error); else acc.chot = { so_phieu: lk.data.so_phieu };
          if (lk.ok) {
            const closed = await rt.dispatch('reports.statements', { chot_ky_id: lk.data.id });
            if (!closed.ok || !closed.data.length) throw new Error('Không mở được Bảng kê đã chốt');
            const before = closed.data[0];
            const filter = { chot_ky_id: lk.data.id, don_vi_id: before.don_vi.id };
            const change = await rt.dispatch('settings.set', { key: 'rounding',
              value: { level: 'STATEMENT', statement: { lineAmount: { digits: -3, mode: 'HALF_UP' } } } });
            const after = await rt.dispatch('reports.statement', filter);
            if (!change.ok || !after.ok || JSON.stringify(after.data) !== JSON.stringify(before)) {
              throw new Error('Bảng kê đã chốt thay đổi sau khi đổi làm tròn');
            }
            for (const [channel, magic] of [['export.statement', 'PK'], ['export.statementPdf', '%PDF']]) {
              const result = await rt.dispatch(channel, { filter });
              if (!result.ok || fs.readFileSync(result.data.path).subarray(0, magic.length).toString() !== magic) {
                throw new Error('Xuất Bảng kê đã chốt thất bại: ' + channel);
              }
            }
            acc.chot.bang_ke_giu_nguyen = true;
          }
          const lst = await rt.dispatch('lock.list', {}); if (!lst.ok || !lst.data.length) problems.push('danh sách kỳ chốt rỗng sau khi chốt');
        }
        const ig = await rt.dispatch('system.integrity', {}); acc.integrity = ig.ok ? { ok: ig.data.ok, loi: ig.data.loi } : null;
        if (!ig.ok || (upFrom === null && !ig.data.ok)) problems.push('kiểm tra toàn vẹn: ' + (ig.ok ? JSON.stringify(ig.data.checks.filter((c) => c.severity === 'LOI' && c.count).map((c) => c.id)) : ig.error));
      } catch (e) { problems.push('nghiệm thu ngoại lệ: ' + (e && e.message)); }
      finish(problems.length === 0, { version: app.getVersion(), platform: process.platform, electron: process.versions.electron, title: r.title, driver: d && d.driver, schema: d && d.schema, counts: d && d.counts, viewChildren: r.viewChildren, pdf, backup, acc, problems });
    } catch (e) { finish(false, { error: String(e && e.stack || e) }); }
  });
  win.webContents.once('did-fail-load', (_e, code, desc) => finish(false, { error: `did-fail-load ${code} ${desc}` }));
}

/**
 * Xác định công ty đang mở và thư mục dữ liệu của nó (sổ công ty). Trả false nếu người dùng thoát.
 *  1. Dữ liệu có sẵn đã gắn MST nhưng chưa có trong sổ (bản cũ) → ghi vào sổ.
 *  2. Sổ có từ 2 công ty → hỏi mở công ty nào (chuyển giấy phép đã lưu của công ty đó); có nút thêm công ty/cấp lại giấy phép.
 *  3. Công ty của giấy phép chưa có thư mục: dùng thư mục hiện tại nếu chưa thuộc công ty khác, ngược lại mở màn "Tạo dữ liệu mới".
 */
async function chooseCompany(gate, { pickCompany, askNewDir, interactive, installAdmin }) {
  const dbOf = (d) => path.join(d, 'data', 'app.db');
  { const w0 = where(); const id = readDataIdentity(dbOf(w0.dir));
    if (id.binding && canonicalMstKey(id.binding.mst) === canonicalMstKey(gate.company()?.ma_so_thue) && !registry.get(id.binding.mst) && !registry.ownerOf(w0.dir)) { try { registry.upsert({ mst: id.binding.mst, ten: id.binding.ten, dir: w0.dir }); } catch { /* sổ là phần phụ */ } } }
  gate.sync();
  while (interactive) {
    const items = gate.companies();
    if (!items.length) break;
    const pick = await pickCompany({ items });
    if (!pick) return false;
    if (pick.add) { await gate.addCompany(); continue; }
    if (pick.renew) {
      try {
        const entry = registry.get(pick.renew);
        const proof = require('./profile-authorization').verifyProfile(entry, pick.credentials);
        const current = () => registry.get(pick.renew)?.dir === entry.dir && proof.current();
        await gate.renewCompany(pick.renew, { ...proof, current });
      } catch (error) { dialog.showErrorBox('VC Cost', error.message); }
      continue;
    }
    if (pick.remove) {
      try {
        const original = registry.get(pick.remove);
        const proof = require('./profile-authorization').verifyProfile(original, pick.credentials);
        const context = () => registry.get(pick.remove)?.dir === original.dir && proof.current();
        const commit = await installAdmin.stepUp('REMOVE_PROFILE', pick.remove, context);
        const r = gate.forget(pick.remove, commit);
        if (!r.ok) throw new Error(r.error);
        dialog.showMessageBoxSync({ type: 'info', title: 'VC Cost', message: 'Đã gỡ hồ sơ khỏi danh sách.', detail: r.dir });
      } catch (e) { dialog.showErrorBox('VC Cost', e.message); }
      continue;
    }
    const cur = gate.company();
    if (!cur || canonicalMstKey(cur.ma_so_thue) !== pick.key) {
      const r = gate.switchTo(pick.key);
      if (!r.ok) { dialog.showErrorBox('VC Cost', r.error); continue; }
    }
    break;
  }
  const c = gate.company();
  if (!c) return false;
  let dir = registry.dirFor(c.ma_so_thue);
  if (!dir) {
    const w = where(); const dec = startupDecision(readDataIdentity(dbOf(w.dir)), c);
    if (dec.action === 'conflict') {   // thư mục hiện tại là của công ty khác: tạo dữ liệu mới theo giấy phép, KHÔNG đổi tên/xóa dữ liệu cũ
      const { validateNewDir, suggestDir, hasData } = require('../src/licensing/registry');
      if (process.env.VCCOST_SMOKE) { smokeFinish(false, { companyMismatch: true, error: dec.message }); return false; }
      dir = await askNewDir({ parent: null, company: c, reason: 'mismatch', message: dec.message, suggested: suggestDir(w.defaultDir, c.ma_so_thue),
        validate: (d) => validateNewDir(d, registry, hasData(w.dir) ? [w.dir] : []) });
      if (!dir) return false;
    } else dir = w.dir;
    registry.upsert({ mst: c.ma_so_thue, ten: c.ten, dir });
  }
  registry.touch(c.ma_so_thue);
  companyDir = dir;
  return true;
}

app.whenReady().then(async () => {
  Menu.setApplicationMenu(null);
  // ---- Cấp phép HAK v4: mọi lối mở app (biểu tượng, .exe trực tiếp, Portable) đều đi qua bước kiểm tra này trước khi mở CSDL/cửa sổ chính
  // Bản kiểm thử có thể đặt riêng thư mục sổ công ty (VCCOST_REGISTRY_DIR); bản phát hành luôn dùng thư mục cố định của app.
  const qaBuild = require('../src/licensing').loadPolicy().qa;
  const bootstrapDir = (qaBuild && process.env.VCCOST_REGISTRY_DIR) || loc.defaults({ portableDir: process.env.PORTABLE_EXECUTABLE_DIR || null, appData: getAppData() }).bootstrapDir;
  registry = new CompanyRegistry(bootstrapDir);
  const installAdmin = require('./install-admin').createInstallAdmin(bootstrapDir, dialog);
  const recoverInstallAdmin = async (context) => {
    const selected = await dialog.showOpenDialog({
      title: 'Chọn tệp phục hồi riêng của quản trị bản cài', properties: ['openFile'],
      filters: [{ name: 'Tệp phục hồi Install Admin', extensions: ['hakrecovery'] }],
    });
    if (selected.canceled || !context()) return false;
    const file = selected.filePaths[0];
    if (!file || fs.statSync(file).size > 4096) throw new Error('Tệp phục hồi không hợp lệ');
    await installAdmin.recover(JSON.parse(fs.readFileSync(file, 'utf8')), context);
    return true;
  };
  const { askNewDir, pickCompany, askProfileAdmin } = require('./company-window');
  const gate = require('./license-gate').create(app, {
    getDataDbFile: () => path.join(where().dir, 'data', 'app.db'),
    registry, askNewDir, installAdmin,
    getPaths: () => { const x = where(); return { dir: x.dir, defaultDir: x.defaultDir, source: x.source }; },
  });
  const argv = process.argv.slice(1);
  let qa = gate.qaCommand(argv);
  if (qa === null) qa = await gate.qaCommandAsync(argv);   // lệnh kiểm thử cần CSDL (chỉ bản có khóa thử)
  if (qa !== null) return app.exit(qa);
  if (argv.includes('--recover-install-admin')) {
    try {
      if (!(await recoverInstallAdmin(() => true))) return app.exit(1);
      dialog.showMessageBoxSync({ type: 'info', message: 'Đã đăng ký lại tài khoản Windows cho Install Admin.' });
      return app.exit(0);
    } catch (e) { dialog.showErrorBox('Install Admin', e.message); return app.exit(1); }
  }
  if (argv.includes('--enroll-install')) return app.exit(await gate.enrollInstall(((argv.find((a) => a.startsWith('--mode=')) || '').slice(7)) === 'new' ? 'new' : 'update'));   // do bộ cài Setup gọi (--mode=new|update), không mở app
  if (process.env.VCCOST_SMOKE) {
    const lc = gate.check();   // smoke không có đường vòng: phải có giấy phép hợp lệ như người dùng thật
    if (!lc.ok) return smokeFinish(false, { licenseRequired: true, error: lc.reason });
  } else {
    const checked = gate.check();
    let hasProfiles;
    try { hasProfiles = where().source !== 'ENV' && registry.list().length > 0; }
    catch (error) { dialog.showErrorBox('VC Cost — Cần khôi phục sổ công ty', error.message); return app.exit(1); }
    if (!checked.ok && !hasProfiles && !(await gate.ensure())) return app.exit(0);
  }
  const hardwareNotice = gate.hardwareNote();
  // ---- Chọn dữ liệu của công ty nào (sổ công ty). Biến môi trường VCCOST_DATA_DIR cố định thư mục → bỏ qua bước này.
  if (where().source !== 'ENV') {
    try {
      const chosen = await chooseCompany(gate, { pickCompany, askNewDir, installAdmin, interactive: !process.env.VCCOST_SMOKE });
      if (!chosen) return app.exit(0);
    } catch (e) {
      if (e instanceof RegistryCorruptError || e.code === 'RECOVERY_REQUIRED') {
        if (process.env.VCCOST_SMOKE) return smokeFinish(false, { recoveryRequired: true, error: e.message });
        dialog.showErrorBox('VC Cost — Cần khôi phục sổ công ty', e.message);
        return app.exit(1);
      }
      throw e;
    }
  }
  const w = where();
  if (w.missing && w.source === 'COMPANY') {
    // Thư mục dữ liệu của công ty (đã ghi trong sổ) không còn: không tạo dữ liệu trắng — cho tìm lại thư mục
    const r = dialog.showMessageBoxSync({ type: 'error', title: 'VC Cost', message: `Không tìm thấy thư mục dữ liệu của công ty:\n${w.dir}`, detail: 'Cắm lại ổ đĩa/USB rồi mở lại, hoặc chọn thư mục mới đang chứa dữ liệu công ty này (có data/app.db).', buttons: ['Thoát', 'Tìm lại thư mục…'], defaultId: 0, cancelId: 0 });
    if (r === 0) return app.quit();
    const pick = dialog.showOpenDialogSync({ title: 'Chọn thư mục chứa dữ liệu công ty', properties: ['openDirectory'] });
    if (!pick || !pick[0] || !loc.hasData(pick[0])) { dialog.showErrorBox('VC Cost', 'Thư mục này không chứa dữ liệu VC Cost (thiếu data/app.db).'); return app.exit(1); }
    try {
      const c = gate.company();
      const mst = canonicalMstKey(c?.ma_so_thue);
      const previous = registry.get(mst);
      const data = readDataIdentity(path.join(pick[0], 'data', 'app.db'));
      if (!previous || !data.accountMode || canonicalMstKey(data.binding?.mst) !== mst) throw new Error('Không xác minh được hồ sơ đã đăng ký');
      const credentials = data.accountMode === 'account' ? await askProfileAdmin(previous) : null;
      if (data.accountMode === 'account' && !credentials) return app.exit(0);
      const proof = require('./profile-authorization').verifyProfile({ ...previous, dir: pick[0] }, credentials);
      const context = () => canonicalMstKey(gate.company()?.ma_so_thue) === mst
        && registry.get(mst)?.dir === previous.dir && proof.current();
      const commit = await installAdmin.stepUp('REATTACH_PROFILE', mst, context);
      commit('REATTACH_PROFILE', mst);
      registry.upsert({ mst, ten: c.ten, dir: pick[0] });
    } catch (e) { dialog.showErrorBox('VC Cost', e.message); return app.exit(1); }
    return relaunch();
  }
  if (w.missing) {
    // Thư mục đã chọn không còn (rút USB…): không tạo CSDL trắng — hỏi người dùng
    const r = dialog.showMessageBoxSync({ type: 'error', title: 'VC Cost', message: `Không tìm thấy thư mục dữ liệu:\n${w.dir}`, detail: 'Cắm lại ổ đĩa/USB rồi mở lại, hoặc quay về thư mục mặc định (dữ liệu trong thư mục cũ vẫn được giữ nguyên).',
      buttons: ['Thoát', 'Dùng thư mục mặc định'], defaultId: 0, cancelId: 0 });
    if (r === 0) return app.quit();
    loc.writeCustom(w.bootstrapDir, null); return relaunch();
  }
  // ---- Dữ liệu hiện có phải cùng công ty (mã số thuế) với giấy phép.
  //   * Dữ liệu đã gắn MST khác: không trộn dữ liệu hai công ty — đổi tên thư mục dữ liệu cũ (giữ nguyên, không xóa) rồi tạo dữ liệu mới.
  //   * Dữ liệu cũ nhập tay (chưa gắn giấy phép) có MST khác giấy phép: CẢNH BÁO trước khi gắn (có thể MST nhập tay cũ bị sai).
  {
    const { startupDecision, readDataIdentity, canonicalMstKey } = require('../src/licensing/binding');
    const db = path.join(w.dir, 'data', 'app.db');
    try { recoverRestore(db, path.join(w.dir, 'imports')); }
    catch (e) {
      if (process.env.VCCOST_SMOKE) return smokeFinish(false, { error: e.message });
      dialog.showErrorBox('VC Cost — Cần xử lý bản khôi phục', e.message);
      return app.exit(1);
    }
    const identity = readDataIdentity(db);
    const expected = registry.get(gate.company()?.ma_so_thue);
    const dec = startupDecision(identity, gate.company());
    if (w.source === 'COMPANY' && expected?.databaseIdBound && identity.databaseId !== expected.databaseId) {
      dec.action = 'conflict';
      dec.message = 'Mã cơ sở dữ liệu khác hồ sơ đã đăng ký.';
    }
    if (dec.action === 'corrupt') {
      if (process.env.VCCOST_SMOKE) return smokeFinish(false, { corruptDb: true, error: dec.message });
      dialog.showErrorBox('VC Cost — Lỗi cơ sở dữ liệu', dec.message + '\n\nỨng dụng từ chối mở hoặc tạo CSDL trắng để bảo vệ dữ liệu.');
      return app.exit(1);
    }
    if (dec.action !== 'ok') {
      if (process.env.VCCOST_SMOKE) return smokeFinish(false, { companyMismatch: true, error: dec.message });
      dialog.showErrorBox('VC Cost — Không mở được hồ sơ', dec.message + '\nChọn lại hồ sơ đã đăng ký hoặc dùng luồng đăng ký lại.');
      return app.exit(1);
    }
  }
  const renderPdf = async (html) => {
    const tmp = path.join(app.getPath('temp'), `vccost-print-${Date.now()}.html`);
    fs.writeFileSync(tmp, html, 'utf8');
    const pw = new BrowserWindow({ show: false, webPreferences: { sandbox: true, contextIsolation: true, javascript: false } });
    try {
      await pw.loadFile(tmp);
      return await pw.webContents.printToPDF(require('../src/print/pdfOptions').pdfOptions());
    } finally { pw.destroy(); try { fs.unlinkSync(tmp); } catch { /* bỏ qua */ } }
  };
  try {
    rt = createRuntime({ dataDir: w.dir, version: app.getVersion(), autoInit: true, firstRunSetup: true, allowEnvAuthReset: !!qaBuild, licenseCompany: () => gate.company(), licenseInfo: () => gate.info(), renderPdf });
  } catch (e) {
    // Không mở được CSDL (thiếu module native, file hỏng…): báo rõ thay vì treo không cửa sổ
    if (process.env.VCCOST_SMOKE) return smokeFail('createRuntime: ' + (e && e.stack || e));
    dialog.showErrorBox('VC Cost', `Không khởi động được cơ sở dữ liệu:\n${e && e.message}\n\nThư mục dữ liệu: ${w.dir}`);
    return app.exit(1);
  }
  if (w.source === 'COMPANY') {
    const company = gate.company();
    const databaseId = rt.app.settings.get('database_id');
    if (company && typeof databaseId === 'string' && !registry.get(company.ma_so_thue)?.databaseIdBound) {
      registry.upsert({ mst: company.ma_so_thue, ten: company.ten, dir: w.dir, databaseId });
    }
  }
  const isMainSender = (e) => !!(win && !win.isDestroyed() && e && e.sender === win.webContents && e.senderFrame && e.senderFrame === win.webContents.mainFrame);
  ipcMain.handle('storage.info', (e) => (isMainSender(e) ? { current: w.dir, default: w.defaultDir, source: w.source, size: dirSize(w.dir) } : null));
  ipcMain.handle('dialog.pickFolder', async (e) => { if (!isMainSender(e)) return null; const r = await dialog.showOpenDialog(win, { properties: ['openDirectory', 'createDirectory'], title: 'Chọn thư mục' }); return r.canceled ? null : r.filePaths[0]; });
  ipcMain.handle('storage.change', async (e, { target, mode }) => {
    if (!isMainSender(e)) return { ok: false, error: 'Không hợp lệ' };
    if (rt.closed || rt.draining) return { ok: false, error: 'Ứng dụng đang đóng hoặc đang đổi thư mục lưu trữ' };
    if (rt.app.auth.setupRequired()) return { ok: false, error: 'Hãy chọn chế độ sử dụng VC Cost trước' };
    const canChangeStorage = () => !rt.app.auth.enabled() || rt.session.get()?.vai_tro === 'ADMIN';
    if (!canChangeStorage()) return { ok: false, error: 'Chỉ quản trị mới đổi được thư mục lưu trữ' };
    if (w.source === 'ENV') return { ok: false, error: 'Thư mục đang bị cố định bởi biến môi trường VCCOST_DATA_DIR' };
    const target_ = target === null ? w.defaultDir : target;
    const m = target === null ? 'USE' : mode;
    const v = loc.validateTarget({ current: w.dir, target: target_, mode: m });
    if (!v.ok) return v;
    let closed = false;
    let ownsDrain = false;
    try {
      const currentApp = rt.app;
      const context = () => isMainSender(e) && rt.app === currentApp && !rt.closed && gate.stillValid() && canChangeStorage();
      const mst = canonicalMstKey(gate.company()?.ma_so_thue);
      const authorize = !qaBuild ? await installAdmin.stepUp('MOVE_PROFILE', mst, context) : null;
      if (!context() || rt.draining) throw new Error('Phiên làm việc đã thay đổi');
      ownsDrain = true;
      await rt.drain();
      if (!isMainSender(e) || rt.app !== currentApp || rt.closed || !gate.stillValid() || !canChangeStorage()) {
        throw new Error('Phiên làm việc hoặc giấy phép đã thay đổi. Hãy thử lại.');
      }
      if (authorize) authorize('MOVE_PROFILE', mst);
      if (m === 'COPY') { rt.backup.backupNow('MANUAL', 'Trước khi đổi thư mục lưu trữ'); rt.close(); closed = true; loc.copyData(w.dir, target_); }
      if (w.source === 'COMPANY') { const c = gate.company(); registry.upsert({ mst: c.ma_so_thue, ten: c.ten, dir: path.resolve(target_) }); }   // thư mục của RIÊNG công ty này
      else loc.writeCustom(w.bootstrapDir, target === null ? null : path.resolve(target_));
    } catch (err) {
      if (closed) setTimeout(relaunch, 800);  // DB đã đóng: mở lại app với thư mục hiện hành
      else if (ownsDrain) rt.draining = false;
      return { ok: false, error: err.message + (closed ? ' — ứng dụng sẽ tự khởi động lại và vẫn dùng thư mục cũ.' : '') };
    }
    setTimeout(relaunch, 600);
    return { ok: true, target: target_, note: m === 'COPY' ? 'Đã chép dữ liệu. Thư mục cũ được giữ nguyên để bạn tự xóa khi chắc chắn.' : '' };
  });
  const profileContext = (e) => {
    const currentApp = rt.app;
    const accountMode = currentApp.auth.enabled();
    const account = rt.session.get();
    const current = () => isMainSender(e) && rt.app === currentApp && !rt.closed && !rt.draining
      && !currentApp.auth.setupRequired() && currentApp.auth.enabled() === accountMode
      && (!accountMode || (account?.id === rt.session.get()?.id && rt.session.get()?.vai_tro === 'ADMIN'));
    return { accountMode, account, current };
  };
  const verifyCompanyAdmin = (account, password) => {
    if (typeof password !== 'string' || !password || password.length > 128) throw new Error('Nhập lại mật khẩu quản trị công ty');
    rt.app.auth.login(account.ten_dang_nhap, password);
  };
  ipcMain.handle('license.renew', async (e, { password } = {}) => {
    if (!isMainSender(e)) return { ok: false, error: 'Không hợp lệ' };
    const { accountMode, account, current } = profileContext(e);
    if (!current()) return { ok: false, error: 'Cần quản trị hiện hành của hồ sơ' };
    try {
      if (accountMode) verifyCompanyAdmin(account, password);
      return { ok: await gate.renew(current, { companyAuthorized: accountMode }) };
    } catch (error) { return { ok: false, error: error.message }; }
  });
  ipcMain.handle('install-admin.recover', async (e) => {
    const context = () => isMainSender(e) && !rt.closed && !rt.draining;
    if (!context()) return { ok: false, error: 'Không hợp lệ' };
    try { return { ok: await recoverInstallAdmin(context) }; }
    catch (error) { return { ok: false, error: error.message }; }
  });
  // Phục hồi mật khẩu quản trị bằng giấy phép HAK: kênh riêng, không đi qua 'api'/dispatch (xem electron/recovery-ipc.js)
  require('./recovery-ipc').register({
    ipcMain, dialog, getWindow: () => win, getContext: () => rt.closed || rt.draining ? null : rt.app, isLicenseValid: () => gate.stillValid(),
    flow: new (require('../src/licensing/recovery').RecoveryFlow)({ guard: gate.guard, auth: () => rt.app.auth, getBinding: () => rt.app.settings.get('company_binding') }),
    onReset: () => rt.session.set(null),
  });
  ipcMain.handle('api', async (e, channel, args) => {
    if (!isMainSender(e)) return { ok: false, type: 'Forbidden', error: 'Nguồn gọi IPC không hợp lệ' };
    if (!gate.stillValid()) return { ok: false, type: 'LicenseExpired', error: 'Giấy phép HAK đã hết hạn. Đóng và mở lại VC Cost để kích hoạt lại.' };
    if (channel !== 'backup.restore') return rt.dispatch(channel, args);
    const { accountMode, account, current } = profileContext(e);
    const canRestore = () => current() && gate.stillValid();
    if (!canRestore()) return { ok: false, type: 'Forbidden', error: 'Cần quản trị hiện hành của hồ sơ' };
    try {
      const file = typeof args?.file === 'string' ? args.file : '';
      if (!file) throw new Error('Chọn bản sao lưu hợp lệ');
      if (accountMode) verifyCompanyAdmin(account, args?.password);
      else {
        const commit = await installAdmin.stepUp('RESTORE_PROFILE', file, canRestore);
        commit('RESTORE_PROFILE', file);
      }
      if (!canRestore()) throw new Error('Hồ sơ hoặc phiên đăng nhập đã thay đổi');
      return await rt.dispatch(channel, { file, xac_nhan: args?.xac_nhan });
    } catch (error) { return { ok: false, type: 'ValidationError', error: error.message }; }
  });
  ipcMain.handle('company.change', async (e) => {
    if (!isMainSender(e) || rt.closed || rt.draining || w.source === 'ENV') return { ok: false, error: 'Chưa thể đổi công ty' };
    try {
      await rt.drain();
      rt.app.audit.log('PROFILE_SWITCH', 'company', null, null, { destination: 'launcher' });
      rt.session.set(null);
      rt.close();
      setTimeout(relaunch, 0);
      return { ok: true };
    } catch (error) {
      if (!rt.closed) rt.draining = false;
      return { ok: false, error: error.message };
    }
  });
  ipcMain.handle('dialog.openFile', async (e, { filters } = {}) => {
    if (!isMainSender(e)) return null;
    const r = await dialog.showOpenDialog(win, { properties: ['openFile'], filters: filters || [{ name: 'Excel (.xlsx) / CSV', extensions: ['xlsx', 'csv'] }] });
    return r.canceled ? null : r.filePaths[0];
  });
  const savedExports = new Set();
  ipcMain.handle('dialog.saveExport', async (e, { path: src, fileName }) => {
    if (!isMainSender(e)) return null;
    const r = await dialog.showSaveDialog(win, { defaultPath: fileName, filters: saveFilters(fileName) });
    if (r.canceled) return null;
    // Chỉ chép file do chính app xuất ra (thư mục exports) — giao diện không được dùng kênh này để đọc file bất kỳ.
    const source = allowedFile(src, [rt.dirs.exports]);
    if (!source) throw new Error('Đường dẫn file xuất không hợp lệ');
    fs.copyFileSync(source, r.filePath);
    const saved = existingFile(r.filePath);
    if (saved) savedExports.add(saved);
    return r.filePath;
  });
  ipcMain.handle('shell.showItem', (e, p) => {
    if (!isMainSender(e)) return;
    const target = allowedFile(p, [rt.dirs.exports, rt.dirs.backups, rt.dirs.data], savedExports);
    if (target) shell.showItemInFolder(target);
  });
  createWindow();
  if (process.env.VCCOST_SMOKE) runSmoke();
  else {
    const { expiryWarning } = require('../src/licensing/expiry-warning');
    let previouslyValid = gate.stillValid();
    let hardwareNoticePending = hardwareNotice;
    const notifyLicense = () => {
      if (!win || win.isDestroyed() || win.webContents.isLoading()) return;
      if (hardwareNoticePending) {
        win.webContents.send('license.notice', { warning: hardwareNoticePending });
        hardwareNoticePending = null;
      }
      const valid = gate.stillValid();
      try {
        if (valid) {
          const notice = expiryWarning(path.dirname(gate.guard.clockFile), gate.guard.summary(), gate.guard.now());
          if (notice) win.webContents.send('license.notice', notice);
        } else if (previouslyValid) win.webContents.send('license.notice', { expired: true });
      } catch (error) { rt.log('Không lưu được cảnh báo giấy phép: ' + error.code); }
      previouslyValid = valid;
    };
    win.webContents.on('did-finish-load', () => setTimeout(notifyLicense, 150));
    const timer = setInterval(notifyLicense, 60_000);
    win.once('closed', () => clearInterval(timer));
  }
});

app.commandLine.appendSwitch('lang', 'vi'); // ô chọn ngày hiển thị dd/mm/yyyy
app.on('window-all-closed', () => {
  // Launcher và kích hoạt được thay cửa sổ trong cùng vòng khởi động.
  if (!win) return;
  if (rt) rt.close();
  app.quit();
});
