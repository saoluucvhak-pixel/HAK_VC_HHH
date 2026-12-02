'use strict';
// Hợp đồng QA dùng chung giữa issuer và verifier. Nằm ngoài gói ứng dụng production.
const { createHash, randomUUID, sign, verify } = require('node:crypto');

const purpose = 'RESET_ADMIN_PASSWORD';
const domain = Buffer.from('HAK-RECOVERY-QA-V1\0', 'utf8');
const keyOrder = (object) => JSON.stringify(Object.fromEntries(Object.keys(object).sort().map(key => [key, object[key]])));
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');
const fail = () => { throw new Error('Mã Recovery không hợp lệ hoặc không đúng phạm vi'); };
const token = (s) => typeof s === 'string' && /^[A-Za-z0-9._-]{1,128}$/.test(s);
const requestFields = ['accountId', 'companyId', 'databaseId', 'installId', 'machineId', 'mst', 'product', 'purpose', 'requestId', 'scope', 'startedAt', 'version'];
function checkRequest(request) {
  if (Object.keys(request).sort().join(',') !== requestFields.join(',') || request.version !== 1 ||
      request.purpose !== purpose || !/^com\.hakgroup\.[a-z0-9-]{1,64}$/.test(request.product) ||
      !['accountId', 'installId', 'machineId', 'requestId'].every(field => token(request[field])) ||
      !Number.isSafeInteger(request.startedAt) || request.startedAt <= 0) fail();
  if (request.scope === 'COMPANY_ADMIN') {
    if (!/^\d{10}(?:-\d{3})?$/.test(request.mst) || !token(request.companyId) || !token(request.databaseId)) fail();
  } else if (request.scope !== 'INSTALL_ADMIN' || request.companyId !== null || request.databaseId !== null || request.mst !== null) fail();
  return request;
}

function decodePart(piece) {
  if (!/^[A-Za-z0-9_-]+$/.test(piece)) fail();
  const bytes = Buffer.from(piece, 'base64url');
  if (bytes.toString('base64url') !== piece) fail();
  return bytes;
}

function decode(wire, prefix, length) {
  if (typeof wire !== 'string' || wire.length > 8192) fail();
  const parts = wire.split('.');
  if (parts.length !== length || parts.shift() !== prefix) fail();
  const bytes = decodePart(parts[0]);
  const s = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  const obj = JSON.parse(s);
  if (!obj || Array.isArray(obj) || typeof obj !== 'object' || keyOrder(obj) !== s) fail();
  return { obj, bytes, signature: parts[1] ? decodePart(parts[1]) : null };
}

function requestWire(state) {
  const request = {
    version: 1, purpose, scope: state.scope, product: state.product, mst: state.mst ?? null,
    companyId: state.companyId ?? state.mst ?? null, databaseId: state.databaseId ?? null,
    installId: state.installId, machineId: state.machineId, accountId: String(state.accountId),
    requestId: state.requestId, startedAt: state.startedAt,
  };
  checkRequest(request);
  return 'HAKR1.' + Buffer.from(keyOrder(request)).toString('base64url');
}

function issue(wire, { privateKey, publicKey, now, authorize, record, makeResponseId = randomUUID }) {
  const request = checkRequest(decode(wire, 'HAKR1', 2).obj);
  if (now < request.startedAt - 60_000 || now >= request.startedAt + 86_400_000 ||
      authorize(request) !== true) fail();
  const scope = { ...request, issuedAt: now, expiresAt: now + 900_000, requestHash: digest(wire), responseId: makeResponseId() };
  const bytes = Buffer.from(keyOrder(scope));
  const signed = Buffer.concat([domain, bytes]);
  const signature = sign(null, signed, privateKey);
  if (!verify(null, signed, publicKey, signature)) fail();
  record({ requestHash: scope.requestHash, responseId: scope.responseId, scope: scope.scope, issuedAt: now });
  return 'HAKRA1.' + bytes.toString('base64url') + '.' + signature.toString('base64url');
}

function verifyResponse(wire, expected, publicKey, now) {
  const { obj, bytes, signature } = decode(wire, 'HAKRA1', 3);
  if (signature.length !== 64 || !verify(null, Buffer.concat([domain, bytes]), publicKey, signature)) fail();
  const { issuedAt, expiresAt, requestHash, responseId, ...request } = obj;
  checkRequest(request);
  const original = requestWire(expected);
  if (requestHash !== digest(original) || keyOrder(request) !== keyOrder(decode(original, 'HAKR1', 2).obj) ||
      !token(responseId) || !Number.isSafeInteger(expiresAt) || !Number.isSafeInteger(issuedAt) ||
      expiresAt <= now || expiresAt <= issuedAt || expiresAt - issuedAt > 900_000 ||
      issuedAt < request.startedAt - 60_000 || issuedAt > now + 60_000 || now >= request.startedAt + 86_400_000) fail();
  return { ...obj, accountId: expected.accountId };
}

module.exports = { requestWire, issue, verifyResponse };
