'use strict';
/**
 * Khóa công khai Ed25519 dùng chung của HAK (nguồn: HAK_AI_AGENT_CONTROL_CENTER/config/licensing/HAK-PublicKey.jwk).
 * Tự đối chiếu SHA-256 của 32 byte khóa mỗi lần nạp: sửa nhầm một ký tự là app từ chối chạy.
 *
 * policy.qa.json (KHÔNG commit, chỉ do CI dựng bản kiểm thử tạo ra) thay khóa bằng khóa thử và bật các lệnh kiểm thử.
 * Bản phát hành không có file này nên luôn dùng khóa chính thức và không có lệnh kiểm thử nào.
 */
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { decode } = require('./protocol');

const HAK_PUBLIC_KEY_X = 'aS9Vy_CfraLPjzI_TEcJWjDoccAnhxdN_E54iPQOE_E';
const HAK_PUBLIC_KEY_SHA256 = 'd30874bfa60984599b21222284e9b1a14bcd41146f947771531b99b3cf07b34a';

function sha256Hex(x) { return crypto.createHash('sha256').update(decode(x, 32)).digest('hex'); }

function loadPolicy(file) {
  file = file || path.join(__dirname, 'policy.qa.json');
  if (sha256Hex(HAK_PUBLIC_KEY_X) !== HAK_PUBLIC_KEY_SHA256) throw new Error('Khóa công khai HAK trong app không khớp SHA-256 chính thức.');
  let qa = null;
  try { qa = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { if (e.code !== 'ENOENT') throw e; }
  if (qa) { decode(qa.publicKey, 32); return { publicKey: qa.publicKey, qa: true }; }
  return { publicKey: HAK_PUBLIC_KEY_X, qa: false };
}

module.exports = { HAK_PUBLIC_KEY_X, HAK_PUBLIC_KEY_SHA256, loadPolicy };
