'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { randomBytes, randomUUID, createHash, timingSafeEqual } = require('node:crypto');
const { atomicJson } = require('../database/backupManifest');

const SID = /^S-1-\d+(?:-\d+){1,15}$/;
const hash = (key) => createHash('sha256').update(key).digest();
const validKey = (key) => typeof key === 'string' && /^[a-f0-9]{64}$/.test(key);

class InstallAdmin {
  constructor(dir, { verifyWindows, saveRecovery, now = Date.now }) {
    Object.assign(this, { dir, verifyWindows, saveRecovery, now });
    this.file = path.join(dir, 'install-admin.json');
    this.auditFile = path.join(dir, 'install-admin-audit.jsonl');
  }

  read() {
    let value;
    try { value = JSON.parse(fs.readFileSync(this.file, 'utf8')); }
    catch (e) { if (e.code === 'ENOENT') return null; throw e; }
    if (value?.version !== 1 || !SID.test(value.sid) || !validKey(value.recoveryHash) ||
        !/^[a-f0-9-]{36}$/.test(value.installId)) throw new Error('Định danh quản trị bản cài bị lỗi');
    return value;
  }

  audit(action, target) {
    fs.appendFileSync(this.auditFile, JSON.stringify({ at: new Date(this.now()).toISOString(), action, target }) + '\n');
  }

  async register(previous, proof, context) {
    if (!proof || !SID.test(proof.sid) || proof.sid !== proof.currentSid || (!previous && proof.sid !== proof.ownerSid)) {
      throw new Error('Cần xác thực tài khoản Windows sở hữu bản cài để đăng ký');
    }
    const installId = previous?.installId || randomUUID();
    const key = randomBytes(32).toString('hex');
    if (!context() || !(await this.saveRecovery({ installId, key })) || !context()) {
      throw new Error('Đăng ký quản trị bản cài đã hủy');
    }
    if (JSON.stringify(this.read()) !== JSON.stringify(previous)) throw new Error('Định danh bản cài đã thay đổi');
    this.audit(previous ? 'RECOVERY' : 'BOOTSTRAP', installId);
    const state = { version: 1, installId, sid: proof.sid, recoveryHash: hash(key).toString('hex') };
    atomicJson(this.file, state);
    return state;
  }

  async stepUp(action, target, context) {
    if (this.busy) throw new Error('Đang xác thực quản trị bản cài');
    this.busy = true;
    try {
      if (!context()) throw new Error('Ngữ cảnh quản trị bản cài đã đóng');
      const previous = this.read();
      const proof = await this.verifyWindows(action, previous?.sid);
      if (!context() || !proof || (previous && proof.sid !== previous.sid)) {
        throw new Error('Tài khoản Windows không khớp quản trị bản cài hoặc đã hủy');
      }
      const state = previous || await this.register(null, proof, context);
      if (this.read()?.sid !== state.sid) throw new Error('Quản trị bản cài đã thay đổi');
      const start = this.now();
      let used = false;
      return (operation, resource) => {
        const now = this.now();
        const current = this.read();
        if (used || operation !== action || resource !== target || !context() ||
            now < start || now - start >= 120_000 || JSON.stringify(current) !== JSON.stringify(state)) {
          throw new Error('Quyền quản trị bản cài đã hết hạn hoặc sai phạm vi');
        }
        this.audit(operation, resource);
        used = true;
      };
    } finally { this.busy = false; }
  }

  async recover(recovery, context) {
    if (this.busy) throw new Error('Đang xác thực quản trị bản cài');
    this.busy = true;
    try {
      const previous = this.read();
      if (!context() || !previous || recovery?.installId !== previous.installId || !validKey(recovery.key) ||
          !timingSafeEqual(hash(recovery.key), Buffer.from(previous.recoveryHash, 'hex'))) {
        throw new Error('Tệp phục hồi không khớp bản cài hiện tại');
      }
      const proof = await this.verifyWindows('RECOVERY');
      return await this.register(previous, proof, context);
    } finally { this.busy = false; }
  }
}

module.exports = { InstallAdmin };
