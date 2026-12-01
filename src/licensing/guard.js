'use strict';
/**
 * Lưu giấy phép trong vùng bảo vệ của hệ điều hành và kiểm tra lại MỖI LẦN chạy (Master V3.3):
 * - Chữ ký HAK, mã yêu cầu đã lưu, mã app, mã máy hiện tại, hạn dùng, giải mã cấu hình.
 * - Đồng hồ chống lùi (high-water clock) dùng chung toàn ứng dụng (`clock.dat` bảo vệ DPAPI).
 * - Khi đã gắn `clockBound`, mất/hỏng `clock.dat` → fail closed (`CLOCK`).
 * - Journal gia hạn (`renewal-journal.json`) bảo đảm atomic và rollback an toàn.
 */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const protocol = require('./protocol');
const machineId = require('./machine');
const { parseCompany } = require('./company');

const MAX_STORED_BYTES = protocol.MAX_FILE_BYTES * 2;
const CLOCK_SKEW = 36 * 3600;     // đồng hồ lùi quá 36 giờ so với lần kiểm tra trước = nghi chỉnh lùi giờ
const CLOCK_WRITE_EVERY = 3600;   // cập nhật mốc giờ tối thiểu mỗi 1 giờ

class LicenseGuard {
  constructor({ file, clockFile = null, protector, publicKey, machine = () => machineId.fingerprint(), identity = null, now = () => Math.floor(Date.now() / 1000), product = protocol.PRODUCT }) {
    if (!file || !protector || !publicKey) throw new Error('LicenseGuard thiếu cấu hình');
    const baseDir = path.basename(path.dirname(file)) === 'licenses' ? path.dirname(path.dirname(file)) : path.dirname(file);
    const resolvedClockFile = clockFile || path.join(baseDir, 'clock.dat');
    const journalFile = path.join(baseDir, 'renewal-journal.json');
    Object.assign(this, { file, clockFile: resolvedClockFile, journalFile, protector, publicKey, machineFn: machine, identity, now, product });
    this.verified = null;
  }

  _machine() {
    if (this.identity) { const ids = this.identity(); this.lastIds = ids; return { fp: machineId.fromIds(ids), ids }; }
    return { fp: this.machineFn(), ids: null };
  }

  _readClock() {
    if (!fs.existsSync(this.clockFile)) return { exists: false, lastSeen: 0 };
    try {
      const text = this.protector.decrypt(fs.readFileSync(this.clockFile)).toString('utf8');
      const obj = JSON.parse(text);
      if (!obj || !Number.isFinite(obj.lastSeen) || obj.lastSeen < 0) throw new Error('Invalid clock');
      return { exists: true, lastSeen: obj.lastSeen };
    } catch {
      throw new protocol.LicenseError('Tệp đồng hồ bảo mật của ứng dụng bị hỏng hoặc không hợp lệ. Cần khôi phục hoặc liên hệ HAK.', 'CLOCK');
    }
  }

  _writeClock(lastSeen) {
    const dir = path.dirname(this.clockFile);
    fs.mkdirSync(dir, { recursive: true });
    const tmp = path.join(dir, `.clock.${crypto.randomBytes(6).toString('hex')}.tmp`);
    try {
      const cur = fs.existsSync(this.clockFile) ? this._readClock().lastSeen : 0;
      const next = Math.max(cur, lastSeen);
      fs.writeFileSync(tmp, this.protector.encrypt(Buffer.from(JSON.stringify({ v: 1, lastSeen: next }), 'utf8')));
      fs.renameSync(tmp, this.clockFile);
      return next;
    } finally { try { fs.unlinkSync(tmp); } catch { /* đã đổi tên */ } }
  }

  /** Đọc + kiểm tra giấy phép đã lưu. Không ném lỗi: { ok, reason, expiresAt }. */
  check() {
    try {
      const stored = this._read();
      const clock = this._readClock();
      if (stored.clockBound && !clock.exists) {
        throw new protocol.LicenseError('Thiếu tệp đồng hồ bảo mật trên máy đã kích hoạt. Cần khôi phục đồng hồ hoặc kích hoạt lại qua HAK.', 'CLOCK');
      }
      const now = this.now();
      const storedLast = Number.isFinite(stored.lastSeen) ? stored.lastSeen : 0;
      const last = Math.max(storedLast, clock.lastSeen);
      if (last && now < last - CLOCK_SKEW) {
        throw new protocol.LicenseError('Đồng hồ máy đang chậm hơn lần dùng trước. Hãy chỉnh lại đúng ngày giờ rồi mở lại VC Cost.', 'CLOCK');
      }
      const { fp, ids } = this._machine();
      const open = (machine) => protocol.openSetup(Buffer.from(stored.authorization, 'base64'), this.publicKey, stored.session, machine, { product: this.product, now });
      let opened;
      try { opened = open(fp); } catch (e) {
        if (e && e.code === 'DEVICE' && ids && !ids.serial && !(stored.ids && ids.machine === stored.ids.machine && stored.ids.serial)) {
          throw new protocol.LicenseError('Giấy phép không khớp mã máy và VC Cost không đọc được số serial phần cứng (PowerShell/WMI bị chặn hoặc chậm?). Cho phép PowerShell/WMI cho tài khoản này rồi mở lại; nếu vẫn lỗi hãy báo HAK.', 'DEVICE');
        }
        if (!(e && e.code === 'DEVICE' && ids && stored.ids && ids.machine === stored.ids.machine && !ids.serial && stored.ids.serial)) throw e;
        opened = open(machineId.fromIds({ machine: ids.machine, serial: stored.ids.serial }));
      }
      const company = parseCompany(opened.config);
      this.verified = { expiresAt: opened.expiresAt, issuedAt: opened.issuedAt, company };
      if (now - last > CLOCK_WRITE_EVERY || !clock.exists) {
        try {
          const nextSeen = this._writeClock(Math.max(now, last));
          this._write({ ...stored, lastSeen: nextSeen, clockBound: true });
        } catch { /* giữ verified nếu chỉ lỗi IO không nghiêm trọng ở bước ghi định kỳ */ }
      }
      return { ok: true, expiresAt: opened.expiresAt, company };
    } catch (e) {
      this.verified = null;
      const code = e && e.code === 'ENOENT' ? 'MISSING' : (e && e.code) || 'INVALID';
      return { ok: false, reason: code === 'MISSING' ? 'Chưa kích hoạt VC Cost trên máy này.' : e.message, code };
    }
  }

  stillValid() { return !!this.verified && this.verified.expiresAt > this.now(); }
  company() { return this.stillValid() ? this.verified.company : null; }

  summary() {
    if (!this.stillValid()) return null;
    const { expiresAt, issuedAt, company } = this.verified;
    return { company, expiresAt, issuedAt, daysLeft: Math.max(0, Math.ceil((expiresAt - this.now()) / 86400)) };
  }

  newEnrollment() {
    const { fp, ids } = this._machine();
    return this.enrollmentFrom(protocol.newSession(fp, this.product), fp, ids);
  }

  enrollmentFrom(session, machine, ids) {
    const self = this;
    if (machine === undefined) ({ fp: machine, ids } = this._machine());
    return {
      wire: session.wire,
      session,
      verifyResponse(text) { protocol.verifyResponse(text, self.publicKey, session); },
      verifyFile(fileBytes) {
        return protocol.openSetup(fileBytes, self.publicKey, session, machine, { product: self.product, now: self.now() });
      },
      accept(fileBytes) {
        const opened = protocol.openSetup(fileBytes, self.publicKey, session, machine, { product: self.product, now: self.now() });
        const company = parseCompany(opened.config);
        const now = self.now();
        // Renewal journal: ghi vết trước khi ghi đè file giấy phép
        const jDir = path.dirname(self.journalFile);
        fs.mkdirSync(jDir, { recursive: true });
        fs.writeFileSync(self.journalFile, JSON.stringify({ v: 1, phase: 'COMMITTING', mst: company.ma_so_thue, at: now }));
        try {
          const clockSeen = self._writeClock(now);
          self._write({
            v: 1,
            session,
            authorization: Buffer.from(fileBytes).toString('base64'),
            ids: ids || undefined,
            lastSeen: clockSeen,
            clockBound: true,
          });
          // Xác minh đọc lại trước khi xóa journal
          self._read();
          self.verified = { expiresAt: opened.expiresAt, issuedAt: opened.issuedAt, company };
          return { expiresAt: opened.expiresAt, company };
        } finally {
          try { fs.unlinkSync(self.journalFile); } catch { /* đã dọn */ }
        }
      },
    };
  }

  _read() {
    const stat = fs.statSync(this.file);
    if (stat.size <= 0 || stat.size > MAX_STORED_BYTES) throw new protocol.LicenseError('Giấy phép đã lưu không hợp lệ.');
    const text = this.protector.decrypt(fs.readFileSync(this.file)).toString('utf8');
    const stored = JSON.parse(text);
    if (!stored || !stored.session || typeof stored.session.wire !== 'string' || typeof stored.session.secret !== 'string' || typeof stored.authorization !== 'string')
      throw new protocol.LicenseError('Cần mã phản hồi cho lần cài này.');
    return stored;
  }

  _write(data) {
    const dir = path.dirname(this.file);
    fs.mkdirSync(dir, { recursive: true });
    const tmp = path.join(dir, `.${crypto.randomBytes(6).toString('hex')}.tmp`);
    try {
      fs.writeFileSync(tmp, this.protector.encrypt(Buffer.from(JSON.stringify(data), 'utf8')));
      fs.renameSync(tmp, this.file);
    } finally { try { fs.unlinkSync(tmp); } catch { /* đã đổi tên */ } }
  }
}

module.exports = { LicenseGuard };
