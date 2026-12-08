'use strict';

const path = require('node:path');
const { AuthService } = require('../src/services/AuthService');
const { AuditService } = require('../src/services/AuditService');
const { Db } = require('../src/database/connection');
const { openFile } = require('../src/database/snapshot');
const { readDataIdentity, canonicalMstKey } = require('../src/licensing/binding');

// Cửa sổ Launcher chỉ xác minh credential của đúng hồ sơ, không migrate hoặc khởi chạy nghiệp vụ.
function verifyProfile(entry, credentials) {
  if (!entry) throw new Error('Hồ sơ chưa được đăng ký');
  const file = path.join(entry.dir, 'data', 'app.db');
  const matches = () => {
    const id = readDataIdentity(file);
    return id.status === 'OK' && canonicalMstKey(id.binding?.mst) === entry.mst
      && (!entry.databaseIdBound || id.databaseId === entry.databaseId);
  };
  if (!matches()) throw new Error('Không xác minh được hồ sơ để thực hiện thao tác');
  let driver = process.env.VCCOST_DRIVER;
  if (!driver) {
    try { require.resolve('better-sqlite3'); driver = 'better-sqlite3'; }
    catch (error) { if (error.code !== 'MODULE_NOT_FOUND') throw error; driver = 'node:sqlite'; }
  }
  if (driver !== 'better-sqlite3' && driver !== 'node:sqlite') throw new Error(`Driver CSDL không hỗ trợ: ${driver}`);
  const open = (readOnly) => new Db(openFile(file, driver, { readOnly }), driver);
  const db = open(false);
  let account;
  try {
    const auth = new AuthService(db, new AuditService(db));
    if (auth.setupRequired()) throw new Error('Hồ sơ chưa hoàn tất thiết lập');
    if (auth.enabled()) {
      const { user, password } = credentials || {};
      if (typeof user !== 'string' || !user.trim() || user.length > 32
          || typeof password !== 'string' || !password || password.length > 128) throw new Error('Nhập tài khoản quản trị của công ty');
      const actor = auth.login(user.trim(), password);
      if (actor.vai_tro !== 'ADMIN') throw new Error('Cần tài khoản quản trị của công ty');
      const { id, mat_khau_hash } = auth.user(actor.id);
      account = { id, hash: mat_khau_hash };
    }
  } finally { db.close(); }
  const until = Date.now() + 120_000;
  return {
    companyAuthorized: !!account,
    current: () => {
      try {
        if (Date.now() >= until || !matches()) return false;
        const checked = open(true);
        try {
          const auth = new AuthService(checked, null);
          if (auth.setupRequired() || auth.enabled() !== !!account) return false;
          if (!account) return true;
          const u = auth.user(account.id);
          return u?.trang_thai === 'ACTIVE' && u.vai_tro === 'ADMIN' && u.mat_khau_hash === account.hash;
        } finally { checked.close(); }
      } catch { return false; }
    },
  };
}

module.exports = { verifyProfile };
