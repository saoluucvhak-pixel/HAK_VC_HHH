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
const { sidecar, makeManifest, verifyManifest } = require('../database/backupManifest');
const { journalPath, recoverRestore, saveRestorePhase } = require('../database/backupRestoreJournal');
const { ConfirmRequired } = require('../utils/duyet');
const { todayVN } = require('../utils/datetime');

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
  constructor({ getDb, dbFile, backupsDir, importsDir, settings, reopen, appVersion = 'dev' }) {
    Object.assign(this, { getDb, dbFile, backupsDir, importsDir, settings, reopen, appVersion });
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
      const packed = openFile(file, driverOf(raw), { readOnly: false });
      try { packed.exec('CREATE TABLE vc_backup_manifest_v2 (version INTEGER NOT NULL); INSERT INTO vc_backup_manifest_v2 VALUES (2)'); }
      finally { packed.close(); }
      const chk = inspect(file, driverOf(raw), { expectVersion });
      if (!chk.ok) throw new Error(chk.reason);
      makeManifest(file, driverOf(raw), { appVersion: this.appVersion, kind });
    } catch (e) {
      for (const output of [file, sidecar(file)]) fs.rmSync(output, { force: true });
      throw new Error(`Không tạo/xác minh được bản sao lưu ${kind}: ${e.message}`);
    }
    const size = fs.statSync(file).size;
    const sha = hashFile(file);
    if (logFn) { try { logFn(file, size, sha); } catch (e) { /* DB chỉ đọc / bảng chưa có */ } }
    this.applyRetention(file, protect, raw);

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
      this._publishCopy(sourceFile, tmp, out);
      return { ok: true, dir, at, file: path.basename(out), sha256 };
    } catch (e) {
      try { fs.unlinkSync(tmp); } catch { /* tệp tạm chưa tạo */ }
      return { ok: false, dir, at, error: e.code ? 'Không thể chép vào thư mục sao lưu phụ' : e.message };
    }
  }

  _publishCopy(source, temp, dest) {
    const manifest = sidecar(source);
    if (fs.existsSync(manifest)) fs.copyFileSync(manifest, sidecar(dest), fs.constants.COPYFILE_EXCL);
    try { fs.copyFileSync(temp, dest, fs.constants.COPYFILE_EXCL); }
    catch (error) {
      if (fs.existsSync(manifest)) fs.rmSync(sidecar(dest), { force: true });
      throw error;
    } finally { fs.rmSync(temp, { force: true }); }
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

  applyRetention(justCreated = null, protect = [], raw = null) {
    // Đang mở DB (migration) thì dịch vụ cài đặt có thể chưa sẵn sàng/đã đóng: dùng mặc định thay vì lỗi
    let cfg = {};
    try { cfg = (this.settings && this.settings.get('backup')) || {}; } catch (e) { cfg = {}; }
    // Số bản giữ lại phải là số nguyên dương hợp lệ; giá trị lạ (chữ, âm, 0, rất lớn) → mặc định, KHÔNG bao giờ dẫn tới xóa hàng loạt.
    const n = (x, d, hi) => (Number.isInteger(x) && x >= 1 ? Math.min(x, hi) : d);
    const keepDaily = n(cfg.keepDaily, 30, 3650), keepMonthly = n(cfg.keepMonthly, 12, 240);
    let dbId, logged;
    try {
      raw ||= this.getDb().raw;
      const setting = raw.prepare("SELECT value_json FROM settings WHERE key='database_id'").get();
      dbId = setting ? JSON.parse(setting.value_json) : null;
      logged = new Map(raw.prepare('SELECT file_path, sha256 FROM backup_log').all().map(row => [row.file_path, row.sha256]));
    } catch { return; }
    const all = this.list().filter(b => logged.has(b.file) && fs.existsSync(sidecar(b.file)));
    const keep = new Set();
    if (justCreated) keep.add(justCreated);       // bản vừa tạo không bao giờ bị xóa ngay
    for (const f of protect) keep.add(path.resolve(f));   // file đang được chọn để khôi phục không bị quy tắc lưu giữ dọn mất
    const auto = all.filter((b) => b.kind === 'AUTO');
    auto.slice(0, keepDaily).forEach((b) => keep.add(b.file));
    const months = new Map();
    for (const b of auto) { const m = todayVN(new Date(b.time)).slice(0, 7); if (!months.has(m)) months.set(m, b.file); }   // tháng theo giờ Việt Nam (b.time là giờ UTC)
    [...months.values()].slice(0, keepMonthly).forEach((f) => keep.add(f));
    for (const kind of ['MANUAL', 'PRE_RESTORE', 'PRE_MIGRATION', 'PRE_IMPORT', 'KHAC']) all.filter((b) => b.kind === kind).slice(0, 20).forEach((b) => keep.add(b.file));
    for (const b of all) if (!keep.has(b.file)) {
      try {
        const manifest = verifyManifest(sidecar(b.file), b.file, driverOf(raw), readDataIdentity(b.file));
        if (manifest?.databaseId !== dbId || manifest.files[0].sha256 !== logged.get(b.file)) continue;
        fs.unlinkSync(b.file);
        fs.unlinkSync(sidecar(b.file));
      } catch { /* giữ lại bản không thể xác minh */ }
    }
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
    verifyManifest(sidecar(full), full, this.getDb().driver, readDataIdentity(full));
    const base = path.basename(full, '.db');
    let out = path.join(dest, `${base}.db`);
    for (let i = 2; fs.existsSync(out) || fs.existsSync(sidecar(out)); i++) out = path.join(dest, `${base}-${i}.db`);
    const tmp = out + '.partial-' + require('node:crypto').randomUUID();
    let sha;
    try {
      fs.copyFileSync(full, tmp, fs.constants.COPYFILE_EXCL);
      sha = hashFile(tmp);
      if (sha !== hashFile(full)) throw new Error('Chép ra thư mục đích không khớp bản gốc (SHA-256)');
      this._publishCopy(full, tmp, out);
    } finally { fs.rmSync(tmp, { force: true }); }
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
    if (fs.existsSync(journalPath(this.dbFile))) throw new Error('Cần mở lại ứng dụng để xử lý lần khôi phục trước');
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
    try {
      const manifest = verifyManifest(sidecar(full), tmp, driver, bakId);
      if (canonicalMstKey(curBinding?.mst) && !manifest &&
        !this.getDb().get('SELECT 1 FROM backup_log WHERE file_path=? AND sha256=?', [full, hashFile(tmp)])) {
        throw new Error('Bản sao lưu legacy chưa xác minh được nguồn gốc');
      }
      if (canonicalMstKey(curBinding?.mst) && !canonicalMstKey(bakId.binding?.mst)) {
        throw new Error('Bản sao lưu thiếu MST của hồ sơ nguồn');
      }
    } catch (e) { cleanTmp(); throw e; }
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
    try {
      hasImports = incoming ? stageImports(tmp, driver, incoming) : false;
      const db = openFile(tmp, driver, { readOnly: false });
      try { db.exec('DROP TABLE IF EXISTS vc_backup_manifest_v2'); } finally { db.close(); }
    }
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
    if (exts.some(e => fs.existsSync(old + e))) {
      cleanTmp(); cleanStage();
      throw new Error('Còn tệp khôi phục cũ cần kiểm tra trước khi thay CSDL');
    }
    try { saveRestorePhase(this.dbFile, staged, 'pending'); }
    catch (e) { cleanTmp(); cleanStage(); throw e; }
    try { this.getDb().close(); }
    catch (e) {
      recoverRestore(this.dbFile, this.importsDir);
      throw e;
    }
    try {
      for (const e of exts) if (fs.existsSync(this.dbFile + e)) fs.renameSync(this.dbFile + e, old + e);
      fs.renameSync(tmp, this.dbFile);
      if (hasImports) {
        fs.renameSync(this.importsDir, previous);
        fs.renameSync(incoming, this.importsDir);
      }
      this.reopen();
      const r = this.getDb().get('SELECT MAX(version) v FROM schema_version');
      this.getDb().get('SELECT COUNT(*) n FROM phieu_can');
      if (!r || r.v !== latestVersion()) throw new Error('Phiên bản schema sau khi mở lại không đúng');
      saveRestorePhase(this.dbFile, staged, 'committed');
    } catch (err) {
      let back;
      try {
        try { this.getDb().close(); } catch { /* đã đóng */ }
        recoverRestore(this.dbFile, this.importsDir);
        this.reopen();
        const c = this.getDb().get('SELECT COUNT(*) n FROM phieu_can');
        back = `Đã quay về dữ liệu ban đầu (${c.n} phiếu cân), đọc/ghi bình thường.`;
      } catch (e) {
        back = `CẢNH BÁO: chưa mở được dữ liệu ban đầu (${e.message}). Giữ lại nhật ký và bản an toàn.`;
      }
      throw new Error(`Khôi phục thất bại (${err.message}). ${back} Bản an toàn trước khôi phục: ${path.basename(pre.file)}.`);
    }
    // Commit đã được ghi. Nếu ổ đĩa đang khóa tệp cũ, lần mở sau chỉ dọn phần staging.
    try { recoverRestore(this.dbFile, this.importsDir); } catch { /* giữ journal */ }
    return { importsRestored: hasImports, restored: path.basename(full), safetyBackup: pre.file, schemaFrom: chk.version, schemaTo: latestVersion(), migrated: chk.needsMigration, counts: chk.counts };
  }
}

module.exports = { BackupService };
