'use strict';
/**
 * Phục hồi mật khẩu quản trị bằng giấy phép HAK v4.
 * Luồng: start() → verifyResponse(HAKA4) → importFile(.haksetup) → reset({tài khoản, mật khẩu mới}).
 * Dùng đúng bộ xác minh của kích hoạt (chữ ký HAK, yêu cầu đang chờ, mã app, mã máy, hạn). Quyền đặt lại chỉ tồn tại trong bộ nhớ
 * của đối tượng này, dùng một lần, hết hạn sau 10 phút, và KHÔNG được mở qua kênh API chung của app.
 */
const crypto = require('node:crypto');
const { LicenseError } = require('./protocol');
const { parseCompany } = require('./company');
const { checkBinding } = require('./binding');
const { RECOVERY_PROOF } = require('../services/AuthService');

const TTL_MS = 10 * 60 * 1000;
const MAX_RESET_ATTEMPTS = 5;

class RecoveryFlow {
  /** guard: LicenseGuard; auth: () => AuthService (hàm, vì app có thể mở lại DB sau khôi phục); now: () => ms */
  constructor({ guard, auth, getBinding = () => null, now = () => Date.now(), ttlMs = TTL_MS }) { Object.assign(this, { guard, getAuth: auth, getBinding, now, ttlMs }); this._clear(); }

  _clear() { this.state = 'idle'; this.enrollment = null; this.proof = null; this.attempts = 0; }
  _auth() { return this.getAuth(); }
  _need(states, message) { if (!states.includes(this.state)) throw new LicenseError(message, 'STATE'); }
  _fresh() {
    if (this.state === 'verified' && this.proof.expires <= this.now()) { this._clear(); throw new LicenseError('Phiên phục hồi đã hết hạn (10 phút). Bắt đầu lại.', 'EXPIRED'); }
  }

  /** Bắt đầu: yêu cầu HAK4. mới (nonce + X25519 mới); hủy mọi phiên phục hồi trước đó. */
  start() {
    const auth = this._auth();
    if (!auth.enabled()) throw new LicenseError('Phân quyền đang tắt nên không có mật khẩu để phục hồi.', 'DISABLED');
    if (auth.activeAdminNames().length === 0) throw new LicenseError('Không có tài khoản quản trị đang hoạt động.', 'NO_ADMIN');
    this._clear();
    this.enrollment = this.guard.newEnrollment();
    this.state = 'started';
    return { request: this.enrollment.wire };
  }

  verifyResponse(text) {
    this._need(['started', 'responseOk'], 'Bắt đầu phục hồi trước.');
    try { this.enrollment.verifyResponse(text); } catch (e) { this.state = 'started'; throw e; }
    this.state = 'responseOk';
  }

  /** Nạp file .haksetup (đã đọc, ≤ 32 KB). Thành công → cấp quyền đặt lại một lần. */
  importFile(bytes) {
    this._need(['responseOk'], 'Kiểm tra mã trả lời HAKA4 trước khi nạp file.');
    const opened = this.enrollment.verifyFile(bytes);   // ném LicenseError nếu sai chữ ký/yêu cầu/máy/hạn/giải mã
    // Công ty trong giấy phép phải CÙNG mã số thuế với dữ liệu của app, nếu không giấy phép của công ty khác sẽ đặt lại được mật khẩu dữ liệu này.
    const company = parseCompany(opened.config);
    const chk = checkBinding(this.getBinding(), company);
    if (!chk.ok) throw new LicenseError(chk.message, chk.code);
    this.proof = { expires: this.now() + this.ttlMs, issuedAt: opened.issuedAt, expiresAt: opened.expiresAt,
      yeuCau: crypto.createHash('sha256').update(this.enrollment.wire).digest('hex').slice(0, 8) };
    this.state = 'verified';
    return { admins: this._auth().activeAdminNames() };
  }

  /** Đặt mật khẩu quản trị mới. Chỉ thành công khi đã verified và còn hạn; dùng một lần. */
  reset({ ten_dang_nhap, mat_khau, mat_khau_lai } = {}) {
    this._need(['verified'], 'Cần xác minh mã HAKA4 và file .haksetup trước.');
    this._fresh();
    if (typeof mat_khau !== 'string' || mat_khau !== mat_khau_lai) throw new LicenseError('Hai mật khẩu phải giống nhau.', 'INPUT');
    try {
      this._auth().resetAdminByRecovery(RECOVERY_PROOF, { ten_dang_nhap, mat_khau, issuedAt: this.proof.issuedAt, expiresAt: this.proof.expiresAt, yeuCau: this.proof.yeuCau });
    } catch (e) {   // lỗi nhập (mật khẩu yếu, sai tên…) không đốt quyền, nhưng giới hạn số lần thử
      if (++this.attempts >= MAX_RESET_ATTEMPTS) this._clear();
      throw e;
    }
    this._clear();   // dùng một lần
    return { ok: true };
  }

  cancel() { this._clear(); }
}

module.exports = { RecoveryFlow, TTL_MS };
