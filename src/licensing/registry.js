'use strict';
/**
 * Sổ công ty trên máy: mỗi công ty (theo MST, 10 số đầu) có thư mục dữ liệu riêng và một bản giấy phép riêng.
 *   - vccost-companies.json (cạnh vccost-location.json): { v:1, last, companies: { <mst10>: { ten, mst, dir, addedAt, lastOpened } } }
 *   - licenses/<mst10>.haklic (cùng thư mục với license.haklic, vẫn được bảo vệ DPAPI): bản giấy phép đã kích hoạt của công ty đó,
 *     để mở app có thể chuyển sang công ty khác mà không phải xin HAK cấp lại.
 * Khi cấp phép (kích hoạt) đường dẫn dữ liệu của công ty được ghi vào sổ; app mở dữ liệu theo công ty đang chọn.
 * Mô-đun này không phụ thuộc Electron nên kiểm thử được bằng Node.
 */
const fs = require('node:fs');
const path = require('node:path');
const { mstCore } = require('./binding');
const { isInside } = require('../utils/safePath');

const FILE = 'vccost-companies.json';
const SUBDIRS = ['data', 'backups', 'imports', 'exports', 'logs'];

const keyOf = (mst) => { const k = mstCore(mst); if (!k) throw new Error('Mã số thuế không hợp lệ'); return k; };
const hasData = (dir) => fs.existsSync(path.join(dir, 'data', 'app.db'));

class CompanyRegistry {
  /** @param {string} dir thư mục chứa file sổ (bootstrapDir). */
  constructor(dir) { this.dir = dir; this.file = path.join(dir, FILE); }

  _read() {
    try {
      const j = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      if (j && j.v === 1 && j.companies && typeof j.companies === 'object' && !Array.isArray(j.companies)) return { v: 1, last: typeof j.last === 'string' ? j.last : null, companies: j.companies };
    } catch { /* chưa có hoặc hỏng → sổ trống (không làm hỏng dữ liệu công ty) */ }
    return { v: 1, last: null, companies: {} };
  }

  _write(data) {
    fs.mkdirSync(this.dir, { recursive: true });
    const tmp = this.file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
    fs.renameSync(tmp, this.file);
  }

  list() {
    const { companies, last } = this._read();
    return Object.entries(companies)
      .filter(([, c]) => c && typeof c.dir === 'string' && c.dir)
      .map(([key, c]) => ({ key, mst: c.mst || key, ten: c.ten || '', dir: c.dir, addedAt: c.addedAt || null, lastOpened: c.lastOpened || null, last: key === last }))
      .sort((a, b) => (b.lastOpened || '').localeCompare(a.lastOpened || '') || a.ten.localeCompare(b.ten));
  }

  get(mst) { const k = mstCore(mst); return k ? this.list().find((c) => c.key === k) || null : null; }
  dirFor(mst) { const c = this.get(mst); return c ? c.dir : null; }
  last() { const l = this._read().last; return l && this.list().some((c) => c.key === l) ? l : null; }
  /** Công ty đang giữ thư mục này (so sánh đường dẫn đã chuẩn hóa), nếu có. */
  ownerOf(dir) { const r = path.resolve(dir).toLowerCase(); return this.list().find((c) => path.resolve(c.dir).toLowerCase() === r) || null; }

  /** Thêm hoặc cập nhật công ty. Một thư mục chỉ thuộc một công ty. */
  upsert({ mst, ten, dir, now = () => new Date() }) {
    const key = keyOf(mst);
    if (!dir || typeof dir !== 'string') throw new Error('Thiếu thư mục dữ liệu');
    const owner = this.ownerOf(dir);
    if (owner && owner.key !== key) throw new Error(`Thư mục này đã là dữ liệu của công ty ${owner.ten || owner.mst}. Chọn thư mục khác.`);
    const data = this._read();
    const old = data.companies[key] || {};
    data.companies[key] = { ten: String(ten || old.ten || '').slice(0, 200), mst: String(mst), dir: path.resolve(dir), addedAt: old.addedAt || now().toISOString(), lastOpened: old.lastOpened || null };
    this._write(data);
    return this.get(mst);
  }

  /** Đánh dấu công ty vừa mở (để lần sau chọn sẵn). */
  touch(mst, now = () => new Date()) {
    const key = keyOf(mst); const data = this._read();
    if (!data.companies[key]) return;
    data.companies[key].lastOpened = now().toISOString(); data.last = key;
    this._write(data);
  }

  remove(mst) { const key = keyOf(mst); const data = this._read(); delete data.companies[key]; if (data.last === key) data.last = null; this._write(data); }
}

/**
 * Kiểm tra thư mục đích cho dữ liệu công ty MỚI. Không bao giờ ghi đè: thư mục phải chưa có dữ liệu VC Cost, ghi được,
 * không nằm trong/chứa thư mục dữ liệu của công ty khác (đã có trong sổ hoặc thư mục `avoid`).
 */
function validateNewDir(dir, registry, avoid = []) {
  if (!dir || typeof dir !== 'string' || !dir.trim()) return { ok: false, error: 'Chưa chọn thư mục.' };
  const t = path.resolve(dir);
  if (path.parse(t).root === t) return { ok: false, error: 'Không dùng thư mục gốc của ổ đĩa. Hãy chọn hoặc tạo một thư mục riêng.' };
  const others = [...registry.list().map((c) => c.dir), ...avoid.filter(Boolean)].map((d) => path.resolve(d));
  for (const o of others) {
    if (o.toLowerCase() === t.toLowerCase() || isInside(o, t) || isInside(t, o)) return { ok: false, error: `Thư mục này trùng hoặc lồng với thư mục dữ liệu khác (${o}). Chọn thư mục khác.` };
  }
  if (hasData(t)) return { ok: false, error: 'Thư mục này đã có dữ liệu VC Cost. Chọn thư mục trống để tạo dữ liệu mới.' };
  try {
    fs.mkdirSync(t, { recursive: true });
    const probe = path.join(t, '.vccost-write-test'); fs.writeFileSync(probe, 'ok'); fs.unlinkSync(probe);
  } catch (e) { return { ok: false, error: `Không ghi được vào thư mục này: ${e.message}` }; }
  return { ok: true, dir: t };
}

/** Tên thư mục gợi ý cho công ty mới, cạnh thư mục dữ liệu mặc định: <mặc định>-<MST>. */
function suggestDir(defaultDir, mst) { return `${defaultDir}-${mstCore(mst) || 'moi'}`; }

/** Kho giấy phép theo công ty: copy nguyên file đã mã hóa DPAPI (cùng người dùng Windows, cùng máy nên giải mã được). */
class LicenseStore {
  constructor(activeFile) { this.activeFile = activeFile; this.dir = path.join(path.dirname(activeFile), 'licenses'); }
  fileOf(mst) { return path.join(this.dir, `${keyOf(mst)}.haklic`); }
  has(mst) { try { return fs.existsSync(this.fileOf(mst)); } catch { return false; } }
  /** Lưu bản giấy phép đang dùng thành giấy phép của công ty `mst`. */
  save(mst) { fs.mkdirSync(this.dir, { recursive: true }); this._copy(this.activeFile, this.fileOf(mst)); }
  /** Đặt giấy phép của công ty `mst` làm giấy phép đang dùng. */
  activate(mst) { this._copy(this.fileOf(mst), this.activeFile); }
  _copy(src, dst) {
    const tmp = `${dst}.${process.pid}.tmp`;
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.copyFileSync(src, tmp); fs.renameSync(tmp, dst);
  }
}

/**
 * Thư mục dữ liệu của công ty có bị coi là "mất" (ổ USB rút ra…) không? Thư mục MẶC ĐỊNH chưa tồn tại là lần chạy đầu sau khi cài
 * (giấy phép đã ghi sổ trước khi app tạo dữ liệu) — không phải mất dữ liệu, app tạo mới như trước đây.
 */
function isCompanyDirMissing(dir, defaultDir, exists = fs.existsSync) {
  if (exists(dir)) return false;
  return path.resolve(dir).toLowerCase() !== path.resolve(defaultDir).toLowerCase();
}

module.exports = { isCompanyDirMissing, CompanyRegistry, LicenseStore, validateNewDir, suggestDir, hasData, SUBDIRS, FILE };
