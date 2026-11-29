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

class LicenseGuard {
  constructor({ file, protector, publicKey, machine = () => machineId.fingerprint(), now = () => Math.floor(Date.now() / 1000), product = protocol.PRODUCT }) {
    if (!file || !protector || !publicKey) throw new Error('LicenseGuard thiếu cấu hình');
    Object.assign(this, { file, protector, publicKey, machineFn: machine, now, product });
    this.verified = null;
  }

  /** Đọc + kiểm tra giấy phép đã lưu. Không ném lỗi: { ok, reason, expiresAt }. */
  check() {
    try {
      const stored = this._read();
      const opened = protocol.openSetup(Buffer.from(stored.authorization, 'base64'), this.publicKey, stored.session, this.machineFn(), { product: this.product, now: this.now() });
      const company = parseCompany(opened.config);   // giấy phép phải mang thông tin công ty do HAK cấp
      this.verified = { expiresAt: opened.expiresAt, issuedAt: opened.issuedAt, company };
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
    const machine = this.machineFn();
    return this.enrollmentFrom(protocol.newSession(machine, this.product), machine);
  }

  /** Dựng lại thao tác kích hoạt từ một phiên đã có (chỉ dùng cho kiểm thử tự động giữa các tiến trình). */
  enrollmentFrom(session, machine = this.machineFn()) {
    const self = this;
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
        self._write({ v: 1, session, authorization: Buffer.from(fileBytes).toString('base64') });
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
