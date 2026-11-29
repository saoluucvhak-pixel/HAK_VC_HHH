'use strict';
/**
 * Giao thức cấp phép offline HAK v4 (Ed25519 + X25519 + HKDF-SHA256 + AES-256-GCM).
 * Tham chiếu: HAK_BAOCAONGAY desktop-app/licensing/LicenseProtocol.cs (installer-v2.6.0-16.1).
 * Chỉ dùng thư viện mật mã chuẩn của Node/Electron (node:crypto). Không có phụ thuộc ngoài.
 */
const crypto = require('node:crypto');

const PRODUCT = 'com.hakgroup.vccost';
const PRODUCT_NAME = 'VC Cost';
const FILE_FORMAT = 'haksetup-ed25519-v4';
const REQUEST_PREFIX = 'HAK4.';
const RESPONSE_PREFIX = 'HAKA4.';
const SETUP_DOMAIN = 'hak-setup-v4\n';
const UNLOCK_DOMAIN = 'hak-unlock-v4\n';
const KDF_INFO = 'hak-company-v4';
const MAX_FILE_BYTES = 32768;
const MAX_WIRE_CHARS = 1024;

const X25519_PKCS8 = Buffer.from('302e020100300506032b656e04220420', 'hex');
const BASE64URL = /^[A-Za-z0-9_-]+$/;

class LicenseError extends Error {
  constructor(message, code = 'INVALID') { super(message); this.name = 'LicenseError'; this.code = code; }
}
const fail = (message, code) => { throw new LicenseError(message, code); };

const encode = (bytes) => Buffer.from(bytes).toString('base64url');

/** Giải mã Base64URL không đệm, từ chối mọi biến thể (đệm "=", ký tự lạ, dạng không chuẩn) như bản tham chiếu. */
function decode(text, length = 0) {
  if (typeof text !== 'string' || !text || !BASE64URL.test(text)) fail('Dữ liệu cấp phép HAK không hợp lệ.');
  const bytes = Buffer.from(text, 'base64url');
  if ((length && bytes.length !== length) || bytes.toString('base64url') !== text) fail('Dữ liệu cấp phép HAK không hợp lệ.');
  return bytes;
}

const publicKeyFromX = (x, type) => crypto.createPublicKey({ key: { kty: 'OKP', crv: type, x: encode(decode(x, 32)) }, format: 'jwk' });

/** Tạo yêu cầu mới: nonce 16 byte + cặp X25519 mới. `secret` là khóa riêng X25519 (32 byte, Base64URL) — giữ trên máy này. */
function newSession(machine, product = PRODUCT) {
  decode(machine, 16);
  const { privateKey, publicKey } = crypto.generateKeyPairSync('x25519');
  const secret = privateKey.export({ format: 'der', type: 'pkcs8' }).subarray(-32);
  const key = publicKey.export({ format: 'jwk' }).x;
  const nonce = crypto.randomBytes(16);
  const json = JSON.stringify({ product, machine, nonce: encode(nonce), key });
  return { wire: REQUEST_PREFIX + encode(Buffer.from(json, 'utf8')), secret: encode(secret) };
}

function readRequest(wire) {
  if (typeof wire !== 'string' || wire.length > MAX_WIRE_CHARS || !wire.startsWith(REQUEST_PREFIX)) fail('Mã yêu cầu HAK không hợp lệ.');
  let request;
  try { request = JSON.parse(strictUtf8(decode(wire.slice(REQUEST_PREFIX.length)))); } catch { fail('Mã yêu cầu HAK không hợp lệ.'); }
  if (!request || typeof request !== 'object' || typeof request.product !== 'string' || typeof request.machine !== 'string') fail('Mã yêu cầu HAK không hợp lệ.');
  decode(request.machine, 16); decode(request.nonce, 16); decode(request.key, 32);
  return request;
}

function strictUtf8(bytes) { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); }

function verifySignature(issuerX, message, signature) {
  let ok = false;
  try { ok = crypto.verify(null, Buffer.from(message, 'utf8'), publicKeyFromX(issuerX, 'Ed25519'), signature); } catch { ok = false; }
  if (!ok) fail('Phản hồi thiếu chữ ký hợp lệ của HAK hoặc đã bị sửa.', 'SIGNATURE');
}

/** Kiểm tra mã trả lời HAKA4.: chữ ký trên UTF-8("hak-unlock-v4\n" + mã HAK4. đầy đủ). */
function verifyResponse(response, issuerX, session) {
  const text = String(response || '').replace(/\s+/g, '');
  if (!text.startsWith(RESPONSE_PREFIX)) fail('Dán mã phản hồi HAKA4 do HAK cấp.');
  verifySignature(issuerX, UNLOCK_DOMAIN + session.wire, decode(text.slice(RESPONSE_PREFIX.length), 64));
}

/**
 * Mở file .haksetup. Trả { config, issuedAt, expiresAt }. Ném LicenseError nếu: sai định dạng/chữ ký, khác mã yêu cầu,
 * khác app, khác máy, hết hạn/chưa hiệu lực, khóa riêng không khớp yêu cầu hoặc giải mã GCM lỗi.
 */
function openSetup(file, issuerX, session, machine, { product = PRODUCT, now = Math.floor(Date.now() / 1000) } = {}) {
  if (!Buffer.isBuffer(file) || file.length === 0 || file.length > MAX_FILE_BYTES) fail('File .haksetup không hợp lệ.');
  let envelope;
  try { envelope = JSON.parse(strictUtf8(file)); } catch { fail('Chọn file .haksetup do HAK cấp cho bản này.'); }
  if (!envelope || envelope.format !== FILE_FORMAT || typeof envelope.body !== 'string' || !envelope.body || typeof envelope.signature !== 'string')
    fail('Chọn file .haksetup do HAK cấp cho bản này.');

  verifySignature(issuerX, SETUP_DOMAIN + envelope.body, decode(envelope.signature, 64));
  let setup;
  try { setup = JSON.parse(strictUtf8(decode(envelope.body))); } catch { fail('File .haksetup không hợp lệ.'); }
  if (!setup || typeof setup !== 'object' || setup.request !== session.wire) fail('File phản hồi thuộc mã yêu cầu khác.', 'REQUEST');

  const request = readRequest(session.wire);
  if (request.product !== product || request.machine !== machine) fail('Giấy phép thuộc ứng dụng hoặc thiết bị khác.', 'DEVICE');

  const { issuedAt, expiresAt } = setup;
  if (!Number.isSafeInteger(issuedAt) || !Number.isSafeInteger(expiresAt) || issuedAt > now || expiresAt <= now || expiresAt <= issuedAt)
    fail('Giấy phép đã hết hạn hoặc chưa có hiệu lực.', 'EXPIRED');

  const privateKey = crypto.createPrivateKey({ key: Buffer.concat([X25519_PKCS8, decode(session.secret, 32)]), format: 'der', type: 'pkcs8' });
  if (request.key !== crypto.createPublicKey(privateKey).export({ format: 'jwk' }).x) fail('Thông tin kích hoạt trên máy không hợp lệ.');

  const context = Buffer.from(session.wire, 'utf8');
  let shared; let key;
  try {
    shared = crypto.diffieHellman({ privateKey, publicKey: publicKeyFromX(setup.ephemeral, 'X25519') });
    key = Buffer.from(crypto.hkdfSync('sha256', shared, context, KDF_INFO, 32));
    const encrypted = decode(setup.ciphertext);
    if (encrypted.length < 16) fail('File phản hồi thiếu cấu hình mã hóa.');
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, decode(setup.iv, 12), { authTagLength: 16 });
    decipher.setAAD(context);
    decipher.setAuthTag(encrypted.subarray(encrypted.length - 16));
    const plain = Buffer.concat([decipher.update(encrypted.subarray(0, encrypted.length - 16)), decipher.final()]);
    let config;
    try { config = JSON.parse(strictUtf8(plain)); } catch { fail('Cấu hình trong file HAK không hợp lệ.'); }
    // VC Cost chỉ cần kích hoạt: tải trọng phải là đối tượng JSON (HAK cấp "{}"); nội dung không được dùng.
    if (!config || typeof config !== 'object' || Array.isArray(config)) fail('Cấu hình trong file HAK không hợp lệ.');
    return { config, issuedAt, expiresAt };
  } catch (e) {
    if (e instanceof LicenseError) throw e;
    throw new LicenseError('Không giải mã được file HAK (sai mã yêu cầu hoặc file bị sửa).', 'DECRYPT');
  } finally {
    if (key) key.fill(0);
    if (shared) shared.fill(0);
  }
}

module.exports = { PRODUCT, PRODUCT_NAME, FILE_FORMAT, MAX_FILE_BYTES, LicenseError, encode, decode, newSession, readRequest, verifyResponse, openSetup };
