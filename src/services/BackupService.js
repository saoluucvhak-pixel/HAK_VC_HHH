'use strict';
/**
 * Backup/Restore SQLite (offline).
 * - backupNow / preMigration: `VACUUM INTO` từ kết nối đang mở → file nhất quán kể cả khi đang WAL, được mở lại kiểm tra; ghi backup_log + sha256.
 * - autoDaily: nếu bản AUTO gần nhất cũ hơn 1 ngày → backup.
 * - retention: AUTO giữ `keepDaily` bản gần nhất + 1 bản/tháng cho `keepMonthly` tháng; loại khác giữ 20 bản gần nhất.
 *   Không bao giờ xóa bản backup ngoài quy tắc này.
 * - restore: backup PRE_RESTORE trước, đóng DB, chép file, mở lại (callback reopen).
 */
const fs = require('fs');
const path = require('path');
const { hashFile, packImports, stageImports } = require('../database/backupImports');
const { uniqueBackupPath, vacuumInto, inspect, openFile, driverOf, latestVersion } = require('../database/snapshot');
const { Db } = require('../database/connection');
const { migrate } = require('../database/migrator');
const { readDataIdentity, canonicalMstKey } = require('../licensing/binding');
const { ConfirmRequired } = require('../utils/duyet');

const PROTECTED_SETTINGS = "key IN ('company_binding', 'database_id', 'phan_quyen', 'auth_lockout') OR key GLOB 'qa_recovery_*'";
const USER_COLUMNS = 'id, ten_dang_nhap, ho_ten, vai_tro, mat_khau_hash, trang_thai, dang_nhap_cuoi, created_at, updated_at';

function preserveProfileSecurity(active, stagedFile) {
  const current = active.tx(() => ({
    users: active.all(`SELECT ${USER_COLUMNS} FROM nguoi_dung ORDER BY id`),
    settings: active.all(`SELECT key, value_json, updated_at FROM settings WHERE ${PROTECTED_SETTINGS}`),
  }));
  const raw = openFile(stagedFile, active.driver, { readOnly: false });
  const stage = new Db(raw, active.driver);
  try {
    raw.exec('PRAGMA journal_mode = DELETE');
    migrate(raw);
    stage.tx(() => {
      stage.run('DELETE FROM nguoi_dung');
      for (const u of current.users) {
        stage.run(`INSERT INTO nguoi_dung (${USER_COLUMNS}) VALUES (?,?,?,?,?,?,?,?,?)`,
          [u.id, u.ten_dang_nhap, u.ho_ten, u.vai_tro, u.mat_khau_hash, u.trang_thai, u.dang_nhap_cuoi, u.created_at, u.updated_at]);
      }
      stage.run(`DELETE FROM settings WHERE ${PROTECTED_SETTINGS}`);
      for (const row of current.settings) {
        stage.run('INSERT INTO settings (key, value_json, updated_at) VALUES (?,?,?)', [row.key, row.value_json, row.updated_at]);
      }
    });
  } finally {
    stage.close();
  }
}

class BackupService {
  constructor({ getDb, dbFile, backupsDir, importsDir, settings, reopen }) {
    Object.assign(this, { getDb, dbFile, backupsDir, importsDir, settings, reopen });
    fs.mkdirSync(backupsDir, { recursive: true });
  }

  /**
   * Tạo bản sao nhất quán từ kết nối `raw` (VACUUM INTO → gồm cả giao dịch còn trong WAL), kiểm tra bằng kết nối riêng
   * (integrity_check, schema đúng phiên bản nguồn). Lỗi ở bất kỳ bước nào → xóa bản sao dở dang và ném lỗi.
   */
  _snapshot(raw, kind, note, { expectVersion = null, protect = [], logFn = null } = {}) {
    const file = uniqueBackupPath(this.backupsDir, kind);
    try {
      vacuumInto(raw, file);
      if (this.importsDir && kind !== 'PRE_IMPORT') packImports(file, driverOf(raw), this.importsDir);
      const chk = inspect(file, driverOf(raw), { expectVersion });
      if (!chk.ok) throw new Error(chk.reason);
    } catch (e) {
      try { fs.unlinkSync(file); } catch { /* chưa tạo */ }
      throw new Error(`Không tạo/xác minh được bản sao lưu ${kind}: ${e.message}`);
    }
    const size = fs.statSync(file).size;
    const sha = hashFile(file);
    if (logFn) { try { logFn(file, size, sha); } catch (e) { /* DB chỉ đọc / bảng chưa có */ } }
    this.applyRetention(file, protect);

    // Tự động sao chép sang thư mục thứ hai (Google Drive / NAS / Mạng nội bộ) nếu có cấu hình
    const secondary = this._mirrorToSecondary(file, sha);
    if (secondary) {
      try { fs.writeFileSync(this._secondaryStatusFile(), JSON.stringify(secondary)); } catch { /* trả trạng thái cho người gọi */ }
    }

    return { file, size, sha256: sha, secondary };
  }

  _secondaryStatusFile() { return path.join(this.backupsDir, 'secondary-status.json'); }

  _mirrorToSecondary(sourceFile, sha256) {
    let dir;
    try { dir = String(this.settings?.get('backup')?.secondaryDir || '').trim(); } catch { return null; }
    if (!dir) return null;
    const at = new Date().toISOString();
    const out = path.join(path.resolve(dir), path.basename(sourceFile));
    const tmp = out + '.partial-' + require('node:crypto').randomUUID();
    try {
      if (fs.realpathSync(dir) === fs.realpathSync(this.backupsDir)) throw new Error('Chọn thư mục phụ khác thư mục sao lưu chính');
      fs.copyFileSync(sourceFile, tmp, fs.constants.COPYFILE_EXCL);
      if (hashFile(tmp) !== sha256) throw new Error('SHA-256 của bản sao phụ không khớp');
      if (fs.existsSync(out)) throw new Error('Thư mục phụ đã có tệp cùng tên');
      fs.renameSync(tmp, out);
      return { ok: true, dir, at, file: path.basename(out), sha256 };
    } catch (e) {
      try { fs.unlinkSync(tmp); } catch { /* tệp tạm chưa tạo */ }
      return { ok: false, dir, at, error: e.code ? 'Không thể chép vào thư mục sao lưu phụ' : e.message };
    }
  }

  backupNow(kind = 'MANUAL', note = null, { protect = [] } = {}) {
    const db = this.getDb();
    return this._snapshot(db.raw, kind, note, { protect, logFn: (file, size, sha) =>
      db.run('INSERT INTO backup_log(kind, file_path, size_bytes, sha256, note) VALUES (?,?,?,?,?)', [kind === 'PRE_IMPORT' ? 'MANUAL' : kind, file, size, sha, note || kind]) });
  }

  /** Bản sao trước migration, lấy từ kết nối đang mở của migrator (xác minh đúng phiên bản `from`). */
  preMigration({ raw, from }) {
    return this._snapshot(raw, 'PRE_MIGRATION', `Trước khi nâng cấp CSDL từ v${from}`, { expectVersion: from, logFn: (file, size, sha) =>
      raw.prepare('INSERT INTO backup_log(kind, file_path, size_bytes, sha256, note) VALUES (?,?,?,?,?)').run('PRE_MIGRATION', file, size, sha, `Trước khi nâng cấp CSDL từ v${from}`) });
  }

  list() {
    return fs.readdirSync(this.backupsDir).filter((f) => f.endsWith('.db')).map((f) => {
      const st = fs.statSync(path.join(this.backupsDir, f));
      const m = f.match(/_(AUTO|MANUAL|PRE_RESTORE|PRE_MIGRATION|PRE_IMPORT)\.db$/);
      return { file: path.join(this.backupsDir, f), name: f, size: st.size, time: st.mtime.toISOString(), kind: m ? m[1] : 'KHAC' };
    }).sort((a, b) => (a.time < b.time ? 1 : -1));
  }

  /** Gọi khi mở phần mềm: sao lưu nếu bản AUTO gần nhất đã quá `intervalDays` ngày (0 = tắt; mặc định 1). */
  autoDaily() {
    const cfg = (this.settings && this.settings.get('backup')) || {};
    const days = cfg.intervalDays === undefined || cfg.intervalDays === null ? 1 : Number(cfg.intervalDays);
    if (!(days > 0)) return null;
    const last = this.list().find((b) => b.kind === 'AUTO');
    if (!last || Date.now() - Date.parse(last.time) >= days * 24 * 3600 * 1000) return this.backupNow('AUTO');
    return null;
  }

  applyRetention(justCreated = null, protect = []) {
    // Đang mở DB (migration) thì dịch vụ cài đặt có thể chưa sẵn sàng/đã đóng: dùng mặc định thay vì lỗi
    let cfg = {};
    try { cfg = (this.settings && this.settings.get('backup')) || {}; } catch (e) { cfg = {}; }
    // Số bản giữ lại phải là số nguyên dương hợp lệ; giá trị lạ (chữ, âm, 0, rất lớn) → mặc định, KHÔNG bao giờ dẫn tới xóa hàng loạt.
    const n = (x, d, hi) => (Number.isInteger(x) && x >= 1 ? Math.min(x, hi) : d);
    const keepDaily = n(cfg.keepDaily, 30, 3650), keepMonthly = n(cfg.keepMonthly, 12, 240);
    const all = this.list();
    const keep = new Set();
    if (justCreated) keep.add(justCreated);       // bản vừa tạo không bao giờ bị xóa ngay
    for (const f of protect) keep.add(path.resolve(f));   // file đang được chọn để khôi phục không bị quy tắc lưu giữ dọn mất
    const auto = all.filter((b) => b.kind === 'AUTO');
    auto.slice(0, keepDaily).forEach((b) => keep.add(b.file));
    const months = new Map();
    for (const b of auto) { const m = b.time.slice(0, 7); if (!months.has(m)) months.set(m, b.file); }
    [...months.values()].slice(0, keepMonthly).forEach((f) => keep.add(f));
    for (const kind of ['MANUAL', 'PRE_RESTORE', 'PRE_MIGRATION', 'PRE_IMPORT', 'KHAC']) all.filter((b) => b.kind === kind).slice(0, 20).forEach((b) => keep.add(b.file));
    for (const b of all) if (!keep.has(b.file)) { try { fs.unlinkSync(b.file); } catch { /* đang bị khóa: để lần sau */ } }
  }

  /**
   * Xuất MỘT bản sao lưu ra thư mục khác (ổ rời, ổ mạng…): chỉ nhận file nằm trong thư mục sao lưu, kiểm tra hợp lệ trước,
   * không ghi đè file có sẵn, chép xong đối chiếu SHA-256 với bản gốc. Bản trong thư mục sao lưu giữ nguyên.
   */
  exportTo(file, destDir) {
    const full = path.resolve(file);
    if (path.dirname(full) !== path.resolve(this.backupsDir) || !fs.existsSync(full)) throw new Error('File backup không hợp lệ');
    const dest = path.resolve(String(destDir || ''));
    if (!destDir || !fs.existsSync(dest) || !fs.statSync(dest).isDirectory()) throw new Error('Thư mục đích không tồn tại');
    if (dest === path.resolve(this.backupsDir)) throw new Error('Hãy chọn thư mục khác thư mục sao lưu hiện tại');
    const chk = inspect(full, this.getDb().driver);
    if (!chk.ok) throw new Error(`Bản sao lưu không hợp lệ, không xuất: ${chk.reason}`);
    const base = path.basename(full, '.db');
    let out = path.join(dest, `${base}.db`);
    for (let i = 2; fs.existsSync(out); i++) out = path.join(dest, `${base}-${i}.db`);
    fs.copyFileSync(full, out, fs.constants.COPYFILE_EXCL);
    const sha = hashFile(out);
    if (sha !== hashFile(full)) { try { fs.unlinkSync(out); } catch { /* bỏ qua */ } throw new Error('Chép ra thư mục đích không khớp bản gốc (SHA-256) — đã hủy, hãy thử ổ khác'); }
    // Ghi mốc "xuất ra ổ khác gần nhất" CHỈ khi đã chép và đối chiếu SHA-256 thành công
    const at = new Date().toISOString();
    try { if (this.settings && this.settings.set) this.settings.set('backup_export_last', { at }); } catch { /* không chặn việc xuất */ }
    // Ghi thêm ra file cạnh các bản sao lưu: khôi phục một DB cũ không làm lùi mốc này
    try { fs.writeFileSync(this._exportStatusFile(), JSON.stringify({ at, file: path.basename(out) })); } catch { /* không chặn việc xuất */ }
    return { path: out, size: fs.statSync(out).size, sha256: sha };
  }

  _exportStatusFile() { return path.join(this.backupsDir, 'export-status.json'); }

  /** Mốc xuất ra ổ khác gần nhất và có cần nhắc không (quá `remindExportDays`, mặc định 7 ngày; chưa từng xuất cũng nhắc). */
  exportStatus() {
    const get = (k) => (this.settings && this.settings.get ? this.settings.get(k) : null);
    let fileAt = null;
    try { fileAt = JSON.parse(fs.readFileSync(this._exportStatusFile(), 'utf8')).at || null; } catch { /* chưa có file */ }
    const valid = (x) => (x && !Number.isNaN(Date.parse(x)) ? x : null);
    const cands = [valid((get('backup_export_last') || {}).at), valid(fileAt)].filter(Boolean);
    const last = cands.length ? cands.sort((a, b) => Date.parse(b) - Date.parse(a))[0] : null;   // lấy mốc MỚI hơn trong DB và file
    const days = Number((get('backup') || {}).remindExportDays) || 7;
    const nhac = !last || Date.now() - Date.parse(last) > days * 24 * 3600 * 1000;
    const secondaryDir = String((get('backup') || {}).secondaryDir || '').trim();
    let secondary = null;
    try {
      const stored = JSON.parse(fs.readFileSync(this._secondaryStatusFile(), 'utf8'));
      if (stored.dir === secondaryDir) secondary = stored;
    } catch { /* chưa có kết quả */ }
    return { last, remindDays: days, nhac, secondaryDir, secondary };
  }

  /**
   * Khôi phục an toàn:
   *  1) chép file chọn vào tệp tạm cạnh DB, kiểm tra (SQLite hợp lệ, integrity_check, đúng DB VC Cost, phiên bản không mới hơn app);
   *  2) PRE_RESTORE nhất quán (file đang chọn được bảo vệ khỏi quy tắc lưu giữ);
   *  3) đóng DB, dời DB hiện tại + WAL/SHM sang tệp tạm (quay lui được), đổi tên bản đã kiểm tra thành app.db, mở lại + đọc thử;
   *  4) lỗi ở bước 3 → trả DB ban đầu về chỗ cũ, mở lại, xác minh đọc được rồi mới ném lỗi (nêu rõ đang dùng bộ dữ liệu nào).
   */
  restore(file, { confirmDifferentDb = false } = {}) {
    const full = path.resolve(file);
    if (path.dirname(full) !== path.resolve(this.backupsDir) || !fs.existsSync(full)) throw new Error('File backup không hợp lệ');
    const driver = this.getDb().driver;
    const tmp = this.dbFile + '.restore-tmp', old = this.dbFile + '.restore-old';
    const rm = (f) => { try { fs.unlinkSync(f); } catch { /* không có */ } };
    const cleanTmp = () => ['', '-wal', '-shm', '-journal'].forEach((e) => rm(tmp + e));
    // 1) kiểm tra trên bản sao tạm — DB đang dùng chưa bị đụng tới
    cleanTmp(); fs.copyFileSync(full, tmp);
    const chk = inspect(tmp, driver);
    if (!chk.ok) { cleanTmp(); throw new Error(`Không khôi phục được "${path.basename(full)}": ${chk.reason}. Dữ liệu hiện tại không bị thay đổi.`); }
    // Kiểm tra MST & databaseId (Master V3.3: chặn restore khác MST; cùng MST khác databaseId yêu cầu xác nhận)
    const curBinding = this.settings && this.settings.get ? this.settings.get('company_binding') : null;
    const curDbId = this.settings && this.settings.get ? this.settings.get('database_id') : null;
    const bakId = readDataIdentity(tmp);
    if (curBinding && curBinding.mst && bakId.binding && bakId.binding.mst) {
      if (canonicalMstKey(curBinding.mst) !== canonicalMstKey(bakId.binding.mst)) {
        cleanTmp();
        throw new Error(`Không thể khôi phục bản sao lưu của MST ${bakId.binding.mst} vào dữ liệu của MST ${curBinding.mst}. Dữ liệu hiện tại không bị thay đổi.`);
      }
      if (curDbId && bakId.databaseId && curDbId !== bakId.databaseId && !confirmDifferentDb) {
        cleanTmp();
        throw new ConfirmRequired(`Bản sao lưu này có mã CSDL khác (${bakId.databaseId.slice(0, 8)}…) với CSDL hiện tại (${String(curDbId).slice(0, 8)}…) dù cùng MST. Xác nhận khôi phục?`);
      }
    }
    // Giải nén tệp nguồn và xác minh băm trước khi thay đổi dữ liệu đang dùng.
    let staged;
    try { staged = this.importsDir ? fs.mkdtempSync(path.join(path.dirname(this.importsDir), '.restore-imports-')) : null; }
    catch (e) { cleanTmp(); throw e; }
    const incoming = staged && path.join(staged, 'incoming');
    const previous = staged && path.join(staged, 'previous');
    const cleanStage = () => { if (staged) fs.rmSync(staged, { recursive: true, force: true }); };
    let hasImports;
    try { hasImports = incoming ? stageImports(tmp, driver, incoming) : false; }
    catch (e) { cleanTmp(); cleanStage(); throw e; }
    if (canonicalMstKey(curBinding?.mst)) {
      try {
        preserveProfileSecurity(this.getDb(), tmp);
        const prepared = inspect(tmp, driver, { expectVersion: latestVersion() });
        if (!prepared.ok) throw new Error(prepared.reason);
      } catch (e) {
        cleanTmp(); cleanStage();
        throw new Error(`Không chuẩn bị được dữ liệu khôi phục: ${e.message}. Dữ liệu hiện tại không bị thay đổi.`);
      }
    }
    // 2) PRE_RESTORE
    let pre;
    try { pre = this.backupNow('PRE_RESTORE', `Trước khi khôi phục ${path.basename(full)}`, { protect: [full] }); }
    catch (e) { cleanTmp(); cleanStage(); throw new Error(`Không tạo được bản an toàn trước khi khôi phục, đã dừng: ${e.message}. Dữ liệu hiện tại không bị thay đổi.`); }
    if (!fs.existsSync(full)) { cleanTmp(); cleanStage(); throw new Error('File backup đã bị dọn trong lúc khôi phục — đã dừng, dữ liệu hiện tại không bị thay đổi.'); }
    // 3) thay thế
    const exts = ['', '-wal', '-shm'];
    const moved = [];
    let replacementInstalled = false;
    let importsMoved = false;
    let importsInstalled = false;
    const putBack = () => {
      // Trước khi thay thế, chỉ dọn đường dẫn đã dời đi thành công.
      // Nếu rename bị từ chối, DB/WAL còn tại chỗ vẫn là dữ liệu gốc.
      for (const e of replacementInstalled ? exts : moved) rm(this.dbFile + e);
      for (const e of moved) fs.renameSync(old + e, this.dbFile + e);
    };
    try { this.getDb().close(); }
    catch (e) { cleanTmp(); cleanStage(); throw e; }
    try {
      for (const e of exts) rm(old + e);
      for (const e of exts) if (fs.existsSync(this.dbFile + e)) { fs.renameSync(this.dbFile + e, old + e); moved.push(e); }
      fs.renameSync(tmp, this.dbFile);
      replacementInstalled = true;
      if (hasImports) {
        fs.renameSync(this.importsDir, previous);
        importsMoved = true;
        fs.renameSync(incoming, this.importsDir);
        importsInstalled = true;
      }
      this.reopen();
      const r = this.getDb().get('SELECT MAX(version) v FROM schema_version');
      this.getDb().get('SELECT COUNT(*) n FROM phieu_can');
      if (!r || r.v !== latestVersion()) throw new Error('Phiên bản schema sau khi mở lại không đúng');
    } catch (err) {
      // 4) quay lui về DB ban đầu
      let back = '';
      try { try { this.getDb().close(); } catch { /* đã đóng */ } } catch { /* bỏ qua */ }
      try {
        putBack();
        if (importsInstalled) fs.renameSync(this.importsDir, incoming);
        if (importsMoved) fs.renameSync(previous, this.importsDir);
        this.reopen();
        cleanStage();
        const c = this.getDb().get('SELECT COUNT(*) n FROM phieu_can');
        back = `Đã quay về dữ liệu ban đầu (${c.n} phiếu cân), đọc/ghi bình thường.`;
      } catch (e2) {
        back = `CẢNH BÁO: quay về dữ liệu ban đầu cũng lỗi (${e2.message}). Bản gốc nằm ở ${old}; tệp nguồn tạm: ${previous || "—"}; bản an toàn: ${pre.file}.`;
      }
      cleanTmp();
      throw new Error(`Khôi phục thất bại (${err.message}). ${back} Bản an toàn trước khôi phục: ${path.basename(pre.file)}.`);
    }
    for (const e of exts) rm(old + e);
    cleanTmp();
    cleanStage();
    return { importsRestored: hasImports, restored: path.basename(full), safetyBackup: pre.file, schemaFrom: chk.version, schemaTo: latestVersion(), migrated: chk.needsMigration, counts: chk.counts };
  }
}

module.exports = { BackupService };
