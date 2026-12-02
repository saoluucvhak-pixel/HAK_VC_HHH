'use strict';
/**
 * Sổ công ty v2 trên máy (Master V3.3):
 * - Định danh theo canonical MST đầy đủ (10 số hoặc 10-3). Không gộp chi nhánh.
 * - Mỗi công ty có `databaseId` (UUID), `dir`, `status` ('ACTIVE' | 'REMOVED' tombstone).
 * - Ghi atomic (.tmp → rename) + giữ Last Known Good (LKG).
 * - File sổ hỏng: fail closed (ném RegistryCorruptError thay vì âm thầm trả sổ trống).
 * - Migration v1 → v2 tự động, sao lưu v1.bak, idempotent, không tự gộp khi xung đột.
 */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { canonicalMstKey, normalizeMst, readDataIdentity } = require('./binding');
const { isInside } = require('../utils/safePath');

const FILE = 'vccost-companies.json';
const LKG_FILE = 'vccost-companies.lkg.json';
const SUBDIRS = ['data', 'backups', 'imports', 'exports', 'logs'];

class RegistryCorruptError extends Error {
  constructor(message) { super(message); this.name = 'RegistryCorruptError'; this.code = 'RECOVERY_REQUIRED'; }
}

const keyOf = (mst) => {
  const k = canonicalMstKey(mst);
  if (!k) throw new Error('Mã số thuế không hợp lệ');
  return k;
};
const hasData = (dir) => fs.existsSync(path.join(dir, 'data', 'app.db'));

class CompanyRegistry {
  /** @param {string} dir thư mục chứa file sổ (bootstrapDir). */
  constructor(dir) {
    this.dir = dir;
    this.file = path.join(dir, FILE);
    this.lkgFile = path.join(dir, LKG_FILE);
  }

  _readRaw(filePath) {
    const raw = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(raw);
  }

  _migrateV1(v1) {
    // Sao lưu nguyên bản v1 trước khi nâng cấp
    const bak = this.file + '.v1.bak';
    if (!fs.existsSync(bak)) {
      try { fs.copyFileSync(this.file, bak); } catch { /* bỏ qua nếu không copy được */ }
    }
    const next = { v: 2, last: null, companies: {}, conflicts: [] };
    for (const [oldKey, c] of Object.entries(v1.companies || {})) {
      if (!c || typeof c.dir !== 'string' || !c.dir) continue;
      let resolvedMst = normalizeMst(c.mst) || normalizeMst(oldKey);
      let dbId = null;
      const dbFile = path.join(c.dir, 'data', 'app.db');
      const id = readDataIdentity(dbFile);
      if (id.status === 'OK') {
        if (id.binding && normalizeMst(id.binding.mst)) resolvedMst = normalizeMst(id.binding.mst);
        dbId = id.databaseId;
      }
      if (!resolvedMst) {
        next.conflicts.push({ oldKey, reason: 'INVALID_MST', entry: c });
        continue;
      }
      if (next.companies[resolvedMst] && path.resolve(next.companies[resolvedMst].dir).toLowerCase() !== path.resolve(c.dir).toLowerCase()) {
        next.conflicts.push({ oldKey, resolvedMst, reason: 'DUPLICATE_MST', entry: c });
        continue;
      }
      next.companies[resolvedMst] = {
        ten: String(c.ten || '').slice(0, 200),
        mst: resolvedMst,
        databaseId: dbId || crypto.randomUUID(),
        databaseIdBound: !!dbId,
        dir: path.resolve(c.dir),
        status: 'ACTIVE',
        addedAt: c.addedAt || new Date().toISOString(),
        lastOpened: c.lastOpened || null,
        removedAt: null,
      };
      if (v1.last === oldKey) next.last = resolvedMst;
    }
    this._write(next);
    return next;
  }

  _read() {
    if (!fs.existsSync(this.file)) {
      return { v: 2, last: null, companies: {}, conflicts: [] };
    }
    let j;
    try {
      j = this._readRaw(this.file);
    } catch (e) {
      throw new RegistryCorruptError(`Sổ danh mục công ty bị hỏng (${e.message}). Cần khôi phục hoặc kiểm tra lại tệp ${FILE}.`);
    }
    if (!j || typeof j !== 'object' || Array.isArray(j)) {
      throw new RegistryCorruptError(`Cấu trúc sổ danh mục công ty không hợp lệ.`);
    }
    if (j.v === 1 && j.companies && typeof j.companies === 'object' && !Array.isArray(j.companies)) {
      return this._migrateV1(j);
    }
    if (j.v === 2 && j.companies && typeof j.companies === 'object' && !Array.isArray(j.companies)) {
      return {
        v: 2,
        last: typeof j.last === 'string' ? j.last : null,
        companies: j.companies,
        conflicts: Array.isArray(j.conflicts) ? j.conflicts : [],
      };
    }
    throw new RegistryCorruptError(`Phiên bản sổ danh mục công ty không được hỗ trợ (v=${j.v}).`);
  }

  _write(data) {
    fs.mkdirSync(this.dir, { recursive: true });
    const payload = JSON.stringify({ ...data, v: 2 }, null, 2);
    const tmp = `${this.file}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
    fs.writeFileSync(tmp, payload);
    fs.renameSync(tmp, this.file);
    // Cập nhật Last Known Good (LKG)
    const tmpLkg = `${this.lkgFile}.${process.pid}.tmp`;
    try {
      fs.writeFileSync(tmpLkg, payload);
      fs.renameSync(tmpLkg, this.lkgFile);
    } catch {
      try { fs.unlinkSync(tmpLkg); } catch { /* bỏ qua */ }
    }
  }

  listAll() {
    const { companies, last } = this._read();
    return Object.entries(companies)
      .filter(([, c]) => c && typeof c.dir === 'string' && c.dir)
      .map(([key, c]) => ({
        key,
        mst: c.mst || key,
        ten: c.ten || '',
        databaseId: c.databaseId || null,
        databaseIdBound: c.databaseIdBound === true,
        dir: c.dir,
        status: c.status || 'ACTIVE',
        addedAt: c.addedAt || null,
        lastOpened: c.lastOpened || null,
        removedAt: c.removedAt || null,
        last: key === last && (c.status || 'ACTIVE') === 'ACTIVE',
      }))
      .sort((a, b) => (b.lastOpened || '').localeCompare(a.lastOpened || '') || a.ten.localeCompare(b.ten));
  }

  list() {
    return this.listAll().filter((c) => c.status !== 'REMOVED');
  }

  get(mst) {
    const k = canonicalMstKey(mst);
    return k ? this.list().find((c) => c.key === k) || null : null;
  }

  getTombstone(mst) {
    const k = canonicalMstKey(mst);
    return k ? this.listAll().find((c) => c.key === k) || null : null;
  }

  dirFor(mst) { const c = this.get(mst); return c ? c.dir : null; }

  last() {
    const l = this._read().last;
    return l && this.list().some((c) => c.key === l) ? l : null;
  }

  /** Công ty đang giữ thư mục này (kể cả tombstone để tránh ghi đè thư mục cũ chưa dọn). */
  ownerOf(dir, { includeRemoved = false } = {}) {
    const r = path.resolve(dir).toLowerCase();
    const pool = includeRemoved ? this.listAll() : this.list();
    return pool.find((c) => path.resolve(c.dir).toLowerCase() === r) || null;
  }

  /** Thêm, cập nhật hoặc kích hoạt lại công ty từ tombstone. Giữ nguyên databaseId cũ nếu có. */
  upsert({ mst, ten, dir, databaseId = null, now = () => new Date() }) {
    const key = keyOf(mst);
    if (!dir || typeof dir !== 'string') throw new Error('Thiếu thư mục dữ liệu');
    const owner = this.ownerOf(dir);
    if (owner && owner.key !== key) {
      throw new Error(`Thư mục này đã là dữ liệu của công ty ${owner.ten || owner.mst}. Chọn thư mục khác.`);
    }
    const data = this._read();
    const old = data.companies[key] || {};
    if (databaseId && old.databaseIdBound && databaseId !== old.databaseId) throw new Error('Mã cơ sở dữ liệu khác hồ sơ đã đăng ký');
    data.companies[key] = {
      ten: String(ten || old.ten || '').slice(0, 200),
      mst: key,
      databaseId: databaseId || old.databaseId || crypto.randomUUID(),
      databaseIdBound: !!databaseId || old.databaseIdBound === true,
      dir: path.resolve(dir),
      status: 'ACTIVE',
      addedAt: old.addedAt || now().toISOString(),
      lastOpened: old.lastOpened || null,
      removedAt: null,
    };
    this._write(data);
    return this.get(key);
  }

  /** Đánh dấu công ty vừa mở (để lần sau chọn sẵn). */
  touch(mst, now = () => new Date()) {
    const key = keyOf(mst);
    const data = this._read();
    if (!data.companies[key] || data.companies[key].status === 'REMOVED') return;
    data.companies[key].lastOpened = now().toISOString();
    data.last = key;
    this._write(data);
  }

  /** Gỡ công ty khỏi danh sách: đánh dấu tombstone (REMOVED), KHÔNG xóa entry để giữ databaseId khi đăng ký lại. */
  remove(mst, now = () => new Date()) {
    const key = keyOf(mst);
    const data = this._read();
    if (data.companies[key]) {
      data.companies[key].status = 'REMOVED';
      data.companies[key].removedAt = now().toISOString();
    }
    if (data.last === key) data.last = null;
    this._write(data);
  }
}

/**
 * Kiểm tra thư mục đích cho dữ liệu công ty MỚI. Không bao giờ ghi đè.
 */
function validateNewDir(dir, registry, avoid = []) {
  if (!dir || typeof dir !== 'string' || !dir.trim()) return { ok: false, error: 'Chưa chọn thư mục.' };
  const t = path.resolve(dir);
  if (path.parse(t).root === t) return { ok: false, error: 'Không dùng thư mục gốc của ổ đĩa. Hãy chọn hoặc tạo một thư mục riêng.' };
  const others = [...registry.list().map((c) => c.dir), ...avoid.filter(Boolean)].map((d) => path.resolve(d));
  for (const o of others) {
    if (o.toLowerCase() === t.toLowerCase() || isInside(o, t) || isInside(t, o)) {
      return { ok: false, error: `Thư mục này trùng hoặc lồng với thư mục dữ liệu khác (${o}). Chọn thư mục khác.` };
    }
  }
  if (hasData(t)) return { ok: false, error: 'Thư mục này đã có dữ liệu VC Cost. Chọn thư mục trống để tạo dữ liệu mới.' };
  try {
    fs.mkdirSync(t, { recursive: true });
    const probe = path.join(t, '.vccost-write-test');
    fs.writeFileSync(probe, 'ok');
    fs.unlinkSync(probe);
  } catch (e) {
    return { ok: false, error: `Không ghi được vào thư mục này: ${e.message}` };
  }
  return { ok: true, dir: t };
}

/** Tên thư mục gợi ý cho công ty mới: <mặc định>-<canonical MST>. */
function suggestDir(defaultDir, mst) {
  return `${defaultDir}-${canonicalMstKey(mst) || 'moi'}`;
}

/** Kho giấy phép theo công ty: dùng canonical MST đầy đủ để tách riêng từng chi nhánh. */
class LicenseStore {
  constructor(activeFile) {
    this.activeFile = activeFile;
    this.dir = path.join(path.dirname(activeFile), 'licenses');
  }
  fileOf(mst) { return path.join(this.dir, `${keyOf(mst)}.haklic`); }
  has(mst) { try { return fs.existsSync(this.fileOf(mst)); } catch { return false; } }
  save(mst) { fs.mkdirSync(this.dir, { recursive: true }); this._copy(this.activeFile, this.fileOf(mst)); }
  activate(mst) { this._copy(this.fileOf(mst), this.activeFile); }
  _copy(src, dst) {
    const tmp = `${dst}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.copyFileSync(src, tmp);
    fs.renameSync(tmp, dst);
  }
}

function isCompanyDirMissing(dir, defaultDir, exists = fs.existsSync) {
  if (exists(dir)) return false;
  return path.resolve(dir).toLowerCase() !== path.resolve(defaultDir).toLowerCase();
}

module.exports = {
  isCompanyDirMissing,
  CompanyRegistry,
  RegistryCorruptError,
  LicenseStore,
  validateNewDir,
  suggestDir,
  hasData,
  SUBDIRS,
  FILE,
  LKG_FILE,
};
