'use strict';
/**
 * Lưu giấy phép trong vùng bảo vệ của hệ điều hành và kiểm tra lại MỖI LẦN chạy:
 * chữ ký HAK, mã yêu cầu đã lưu, mã app, mã máy hiện tại, hạn dùng, giải mã cấu hình.
 * `protector` = { encrypt(Buffer)->Buffer, decrypt(Buffer)->Buffer } (Electron: safeStorage = DPAPI trên Windows).
 */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const protocol = require('./protocol');
const machineId = require('./machine');
const { parseCompany } = require('./company');

const MAX_STORED_BYTES = protocol.MAX_FILE_BYTES * 2;
const CLOCK_SKEW = 36 * 3600;     // đồng hồ lùi quá 36 giờ so với lần kiểm tra trước = nghi chỉnh lùi giờ để kéo dài giấy phép
const CLOCK_WRITE_EVERY = 3600;   // chỉ ghi lại mốc giờ khi đã qua ít nhất 1 giờ (tránh ghi/DPAPI mỗi lần mở)

class LicenseGuard {
  constructor({ file, protector, publicKey, machine = () => machineId.fingerprint(), identity = null, now = () => Math.floor(Date.now() / 1000), product = protocol.PRODUCT }) {
    if (!file || !protector || !publicKey) throw new Error('LicenseGuard thiếu cấu hình');
    Object.assign(this, { file, protector, publicKey, machineFn: machine, identity, now, product });
    this.verified = null;
  }

  /** Mã máy hiện tại (+ định danh gốc nếu có `identity`, để dung sai khi không đọc được serial). */
  _machine() {
    if (this.identity) { const ids = this.identity(); this.lastIds = ids; return { fp: machineId.fromIds(ids), ids }; }
    return { fp: this.machineFn(), ids: null };
  }

  /** Đọc + kiểm tra giấy phép đã lưu. Không ném lỗi: { ok, reason, expiresAt }. */
  check() {
    try {
      const stored = this._read();
      const now = this.now();
      const last = Number.isFinite(stored.lastSeen) ? stored.lastSeen : 0;
      if (last && now < last - CLOCK_SKEW) throw new protocol.LicenseError('Đồng hồ máy đang chậm hơn lần dùng trước. Hãy chỉnh lại đúng ngày giờ rồi mở lại VC Cost.', 'CLOCK');
      const { fp, ids } = this._machine();
      const open = (machine) => protocol.openSetup(Buffer.from(stored.authorization, 'base64'), this.publicKey, stored.session, machine, { product: this.product, now });
      let opened;
      try { opened = open(fp); } catch (e) {
        // Lần này không đọc được serial phần cứng (PowerShell chậm/lỗi) nhưng MachineGuid vẫn đúng: dùng serial đã lưu lúc kích hoạt.
        // Không nới ràng buộc máy: MachineGuid vẫn phải trùng, và serial đọc được mà khác thì vẫn bị từ chối.
        if (e && e.code === 'DEVICE' && ids && !ids.serial && !(stored.ids && ids.machine === stored.ids.machine && stored.ids.serial)) {
          throw new protocol.LicenseError('Giấy phép không khớp mã máy và VC Cost không đọc được số serial phần cứng (PowerShell/WMI bị chặn hoặc chậm?). Cho phép PowerShell/WMI cho tài khoản này rồi mở lại; nếu vẫn lỗi hãy báo HAK.', 'DEVICE');
        }
        if (!(e && e.code === 'DEVICE' && ids && stored.ids && ids.machine === stored.ids.machine && !ids.serial && stored.ids.serial)) throw e;
        opened = open(machineId.fromIds({ machine: ids.machine, serial: stored.ids.serial }));
      }
      const company = parseCompany(opened.config);   // giấy phép phải mang thông tin công ty do HAK cấp
      this.verified = { expiresAt: opened.expiresAt, issuedAt: opened.issuedAt, company };
      if (now - last > CLOCK_WRITE_EVERY) { try { this._write({ ...stored, lastSeen: now }); } catch { /* ghi mốc giờ là best-effort */ } }
      return { ok: true, expiresAt: opened.expiresAt, company };
    } catch (e) {
      this.verified = null;
      const code = e && e.code === 'ENOENT' ? 'MISSING' : (e && e.code) || 'INVALID';
      return { ok: false, reason: code === 'MISSING' ? 'Chưa kích hoạt VC Cost trên máy này.' : e.message, code };
    }
  }

  /** Kiểm tra nhẹ giữa các lần gọi trong một phiên chạy (không đọc lại đĩa): chỉ hạn dùng của giấy phép đã xác minh khi khởi động. */
  stillValid() { return !!this.verified && this.verified.expiresAt > this.now(); }

  /** Thông tin công ty của giấy phép đã xác minh (null nếu chưa xác minh/đã hết hạn). */
  company() { return this.stillValid() ? this.verified.company : null; }

  /** Tóm tắt giấy phép đã xác minh cho giao diện: công ty, hạn dùng, số ngày còn lại. */
  summary() {
    if (!this.stillValid()) return null;
    const { expiresAt, issuedAt, company } = this.verified;
    return { company, expiresAt, issuedAt, daysLeft: Math.max(0, Math.ceil((expiresAt - this.now()) / 86400)) };
  }

  /** Phiên yêu cầu mới (nonce + X25519 mới) gắn với mã máy tính lại ngay lúc này. */
  newEnrollment() {
    const { fp, ids } = this._machine();
    return this.enrollmentFrom(protocol.newSession(fp, this.product), fp, ids);
  }

  /** Dựng lại thao tác kích hoạt từ một phiên đã có (chỉ dùng cho kiểm thử tự động giữa các tiến trình). */
  enrollmentFrom(session, machine, ids) {
    const self = this;
    if (machine === undefined) ({ fp: machine, ids } = this._machine());
    return {
      wire: session.wire,
      session,
      verifyResponse(text) { protocol.verifyResponse(text, self.publicKey, session); },
      /** Chỉ xác minh (không lưu): dùng cho phục hồi mật khẩu. Cùng bộ kiểm tra với accept. */
      verifyFile(fileBytes) {
        return protocol.openSetup(fileBytes, self.publicKey, session, machine, { product: self.product, now: self.now() });
      },
      /** Xác minh file .haksetup theo đúng phiên này, rồi mới lưu (ghi nguyên tử). Không lưu nếu có bất kỳ lỗi nào. */
      accept(fileBytes) {
        const opened = protocol.openSetup(fileBytes, self.publicKey, session, machine, { product: self.product, now: self.now() });
        const company = parseCompany(opened.config);   // thiếu thông tin công ty → không lưu, giấy phép đang dùng giữ nguyên
        self._write({ v: 1, session, authorization: Buffer.from(fileBytes).toString('base64'), ids: ids || undefined, lastSeen: self.now() });
        self.verified = { expiresAt: opened.expiresAt, issuedAt: opened.issuedAt, company };
        return { expiresAt: opened.expiresAt, company };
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
