#!/usr/bin/env node
'use strict';
/**
 * Công cụ KIỂM THỬ cấp phép (chỉ dùng trong CI/dev, dùng KHÓA THỬ — không bao giờ khóa chính thức của HAK).
 *   node tools/qa-license.js init <key.pem>     tạo khóa thử, ghi src/licensing/policy.qa.json (để dựng BẢN KIỂM THỬ)
 *   node tools/qa-license.js issue --key <key.pem> --request <HAK4...|@file.json> --out <thư-mục>
 *        [--product <mã app>] [--ten <tên công ty>] [--mst <MST>] [--issued-ago <giây>] [--expires-in <giây, có thể âm>]
 * Mô phỏng HAK-CapPhep.html: ghi HAK-CaiDat.haksetup và phan-hoi.txt (mã HAKA4.) vào thư mục --out.
 */
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { issue } = require('../tests/helpers/test-issuer');

const [cmd, ...rest] = process.argv.slice(2);
const opt = (name, def) => { const i = rest.indexOf('--' + name); return i >= 0 ? rest[i + 1] : def; };

if (cmd === 'init') {
  const { privateKey, publicKey } = crypto.generateKeyPairSync('ed25519');
  fs.writeFileSync(rest[0], privateKey.export({ type: 'pkcs8', format: 'pem' }));
  const policy = path.join(__dirname, '..', 'src', 'licensing', 'policy.qa.json');
  fs.writeFileSync(policy, JSON.stringify({ publicKey: publicKey.export({ format: 'jwk' }).x }));
  console.log('Đã tạo khóa thử và', policy, '(KHÔNG commit, KHÔNG phát hành bản dựng có file này)');
} else if (cmd === 'issue') {
  const privateKey = crypto.createPrivateKey(fs.readFileSync(opt('key')));
  let request = opt('request');
  if (request.startsWith('@')) request = JSON.parse(fs.readFileSync(request.slice(1), 'utf8')).device;
  const issuedAt = Math.floor(Date.now() / 1000) - Number(opt('issued-ago', 60));
  const expiresAt = Math.floor(Date.now() / 1000) + Number(opt('expires-in', 86400));
  let wire = request;
  const product = opt('product');
  if (product) {   // mô phỏng yêu cầu của app khác: dựng lại wire với product khác (HAK cấp theo wire nhận được)
    const body = JSON.parse(Buffer.from(request.slice(5), 'base64url'));
    wire = 'HAK4.' + Buffer.from(JSON.stringify({ ...body, product }), 'utf8').toString('base64url');
  }
  const { DEFAULT_COMPANY } = require('../tests/helpers/test-issuer');
  const company = { ...DEFAULT_COMPANY, ...(opt('ten') ? { TenCty: opt('ten') } : {}), ...(opt('mst') ? { MST: opt('mst') } : {}) };
  const r = issue({ privateKey }, wire, { issuedAt, expiresAt, company });
  fs.mkdirSync(opt('out'), { recursive: true });
  fs.writeFileSync(path.join(opt('out'), 'HAK-CaiDat.haksetup'), r.file);
  fs.writeFileSync(path.join(opt('out'), 'phan-hoi.txt'), r.response);
} else { console.error('Dùng: init | issue (xem đầu file)'); process.exit(2); }
