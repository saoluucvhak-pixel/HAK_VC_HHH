'use strict';
/**
 * Bộ cấp phép THỬ (khóa thử) dùng cho kiểm thử tự động. Mô phỏng đúng HAK-CapPhep.html (createSetup + mã HAKA4.).
 * KHÔNG dùng khóa chính thức; khóa riêng của HAK chỉ nằm trong file .hakkey trên máy quản trị HAK.
 */
const crypto = require('node:crypto');
const { encode, decode, readRequest, FILE_FORMAT } = require('../../src/licensing/protocol');

function newIssuer() {
  const { privateKey, publicKey } = crypto.generateKeyPairSync('ed25519');
  return { privateKey, x: publicKey.export({ format: 'jwk' }).x };
}
const sign = (issuer, text) => encode(crypto.sign(null, Buffer.from(text, 'utf8'), issuer.privateKey));

function issue(issuer, wire, { issuedAt = Math.floor(Date.now() / 1000) - 60, expiresAt = issuedAt + 86400 * 90, company = {} } = {}) {
  const request = readRequest(wire);
  const eph = crypto.generateKeyPairSync('x25519');
  const recipient = crypto.createPublicKey({ key: { kty: 'OKP', crv: 'X25519', x: request.key }, format: 'jwk' });
  const shared = crypto.diffieHellman({ privateKey: eph.privateKey, publicKey: recipient });
  const context = Buffer.from(wire, 'utf8');
  const key = Buffer.from(crypto.hkdfSync('sha256', shared, context, 'hak-company-v4', 32));
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(context);
  const ct = Buffer.concat([cipher.update(Buffer.from(JSON.stringify(company), 'utf8')), cipher.final(), cipher.getAuthTag()]);
  const body = encode(Buffer.from(JSON.stringify({ request: wire, issuedAt, expiresAt, ephemeral: eph.publicKey.export({ format: 'jwk' }).x, iv: encode(iv), ciphertext: encode(ct) }), 'utf8'));
  const file = Buffer.from(JSON.stringify({ format: FILE_FORMAT, body, signature: sign(issuer, 'hak-setup-v4\n' + body) }), 'utf8');
  return { file, response: 'HAKA4.' + sign(issuer, 'hak-unlock-v4\n' + wire) };
}

module.exports = { newIssuer, issue, sign, decode };
