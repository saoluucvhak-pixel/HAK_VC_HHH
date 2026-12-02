'use strict';

/**
 * Trusted credential stage, exercised with development/QA adapters.
 * The caller pins the verifier and translates its verified result. This module defines no wire format or trust key.
 */
const { randomUUID } = require('node:crypto');
const { LicenseError, PRODUCT } = require('./protocol');
const { canonicalMstKey } = require('./binding');
const { RECOVERY_PROOF } = require('../services/AuthService');

const PENDING_TTL = 24 * 60 * 60 * 1000;
const RESPONSE_TTL = 15 * 60 * 1000;
const GRANT_TTL = 5 * 60 * 1000;
const SKEW = 60 * 1000;

const demand = (ok, message, code) => { if (!ok) throw new LicenseError(message, code); };
const isMillis = (value) => Number.isSafeInteger(value) && value > 0;

class CredentialRecovery {
  constructor({ db, scope, verify, now = Date.now }) {
    if (typeof verify !== 'function') throw new TypeError('Cần bộ xác minh recovery từ trusted layer');
    Object.assign(this, { db, scope, verify, now });
  }

  key(accountId) { return 'qa_recovery_' + this.scope.toLowerCase() + ':' + accountId; }

  load(accountId) {
    const row = this.db.get('SELECT value_json FROM settings WHERE key=?', [this.key(accountId)]);
    if (!row) return null;
    try {
      const state = JSON.parse(row.value_json);
      if (state.version !== 1 || state.accountId !== accountId || typeof state.requestId !== 'string'
          || !isMillis(state.startedAt) || !['PENDING', 'VERIFIED', 'CONSUMED'].includes(state.status)
          || (state.status === 'VERIFIED' && (!isMillis(state.grantExpires) || typeof state.grant !== 'string'))) throw new Error();
      return state;
    } catch {
      throw new LicenseError('Nhật ký phục hồi không hợp lệ', 'RECOVERY_JOURNAL');
    }
  }

  save(state) {
    this.db.run('INSERT INTO settings(key,value_json) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value_json=excluded.value_json',
      [this.key(state.accountId), JSON.stringify(state)]);
  }

  begin(accountId) {
    return this.db.tx(() => {
      this.account(accountId);
      const old = this.load(accountId);
      const now = this.now();
      demand(!old || now >= old.startedAt - SKEW, 'Đồng hồ phục hồi bị lùi', 'CLOCK');
      const state = { ...this.binding(), version: 1, accountId, requestId: randomUUID(), startedAt: Math.max(now, old?.startedAt ?? 0), status: 'PENDING' };
      this.save(state);
      const { status, ...request } = state;
      return request;
    });
  }

  check(state, reference, status) {
    demand(state && state.status === status && state.requestId === reference.requestId, 'Phiên phục hồi đã thay đổi hoặc đã dùng', 'REPLAY');
    for (const [field, value] of Object.entries(this.binding())) demand(state[field] === value, 'Hồ sơ phục hồi đã thay đổi', 'CONTEXT');
    this.account(state.accountId);
    const now = this.now();
    demand(isMillis(now) && now >= state.startedAt - SKEW && (!state.verifiedAt || now >= state.verifiedAt - SKEW), 'Đồng hồ phục hồi bị lùi', 'CLOCK');
    demand(now < state.startedAt + PENDING_TTL, 'Yêu cầu phục hồi đã hết hạn', 'EXPIRED');
    return now;
  }

  verifyResponse(reference, bytes) {
    return this.db.tx(() => {
      const state = this.load(reference.accountId);
      const now = this.check(state, reference, 'PENDING');
      const authorization = this.verify(bytes, { ...state });
      for (const field of ['product', 'scope', 'mst', 'companyId', 'databaseId', 'installId', 'machineId', 'accountId', 'requestId']) {
        demand(authorization?.[field] === state[field], 'Phản hồi không khớp yêu cầu hoặc phạm vi phục hồi', 'CONTEXT');
      }
      demand(isMillis(authorization.issuedAt) && isMillis(authorization.expiresAt)
        && authorization.issuedAt >= state.startedAt - SKEW && authorization.issuedAt <= now + SKEW
        && authorization.expiresAt > now && authorization.expiresAt > authorization.issuedAt
        && authorization.expiresAt - authorization.issuedAt <= RESPONSE_TTL, 'Phản hồi phục hồi ngoài thời hạn', 'EXPIRED');
      const grant = randomUUID();
      this.save({ ...state, status: 'VERIFIED', verifiedAt: now, grant,
        grantExpires: Math.min(now + GRANT_TTL, authorization.expiresAt, state.startedAt + PENDING_TTL) });
      return grant;
    });
  }

  reset(reference, grant, password, repeat) {
    return this.db.tx(() => {
      const state = this.load(reference.accountId);
      const now = this.check(state, reference, 'VERIFIED');
      demand(now < state.grantExpires, 'Quyền đặt lại mật khẩu đã hết hạn', 'EXPIRED');
      demand(state.grant === grant, 'Quyền đặt lại mật khẩu không khớp', 'CONTEXT');
      demand(typeof password === 'string' && password === repeat, 'Hai mật khẩu phải giống nhau', 'INPUT');
      this.changeCredential(this.account(state.accountId), password, state.requestId);
      this.save({ ...state, status: 'CONSUMED', grant: null });
    });
  }
}

class CompanyCredentialRecovery extends CredentialRecovery {
  constructor({ auth, readBinding, verify, now }) {
    super({ db: auth.db, scope: 'COMPANY_ADMIN', verify, now });
    Object.assign(this, { auth, readBinding });
  }

  binding() {
    const context = this.readBinding();
    const mst = canonicalMstKey(context?.mst);
    demand(mst && context.databaseId && context.installId && context.machineId, 'Thiếu định danh hồ sơ phục hồi', 'CONTEXT');
    return { product: PRODUCT, scope: this.scope, mst, companyId: mst, databaseId: context.databaseId, installId: context.installId, machineId: context.machineId };
  }

  account(id) {
    const account = this.auth.user(id);
    demand(this.auth.enabled() && account?.vai_tro === 'ADMIN' && account.trang_thai === 'ACTIVE',
      'Chỉ phục hồi tài khoản quản trị đang hoạt động', 'ACCOUNT');
    return account;
  }

  changeCredential(account, password, requestId) {
    this.auth.resetAdminByRecovery(RECOVERY_PROOF, { ten_dang_nhap: account.ten_dang_nhap, mat_khau: password, yeuCau: requestId });
  }
}

module.exports = { CompanyCredentialRecovery, CredentialRecovery };
