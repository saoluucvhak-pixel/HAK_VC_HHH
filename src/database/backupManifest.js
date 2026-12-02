'use strict';
const fs = require('node:fs');
const { randomUUID } = require('node:crypto');
const { PRODUCT } = require('../licensing/protocol');
const { canonicalMstKey, readDataIdentity } = require('../licensing/binding');
const { openFile } = require('./snapshot');
const { hashFile } = require('./backupImports');

const sidecar = (file) => file + '.manifest.json';
const hasTable = (db, name) => !!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(name);

function inventory(file, driver) {
  const db = openFile(file, driver);
  try {
    const files = [{ path: 'app.db', bytes: fs.statSync(file).size, sha256: hashFile(file) }];
    const imports = hasTable(db, 'vc_backup_imports');
    if (imports) {
      for (const row of db.prepare('SELECT name,length(content) AS bytes,sha256 FROM vc_backup_imports ORDER BY name COLLATE BINARY').iterate()) {
        files.push({ path: 'imports/' + row.name, bytes: row.bytes, sha256: row.sha256 });
      }
    }
    return { files, imports, marker: hasTable(db, 'vc_backup_manifest_v2') };
  } finally { db.close(); }
}

function atomicJson(file, data) {
  const temp = file + '.' + randomUUID() + '.tmp';
  try {
    const fd = fs.openSync(temp, 'wx');
    try { fs.writeFileSync(fd, JSON.stringify(data, null, 2)); fs.fsyncSync(fd); }
    finally { fs.closeSync(fd); }
    fs.renameSync(temp, file);
  } finally { fs.rmSync(temp, { force: true }); }
}

function makeManifest(file, driver, { appVersion, kind }) {
  const id = readDataIdentity(file);
  if (id.status !== 'OK') throw new Error('Không đọc được định danh bản sao lưu');
  const fullMst = canonicalMstKey(id.binding?.mst) || null;
  const { files, imports } = inventory(file, driver);
  const manifest = {
    version: 2, productId: PRODUCT, fullMst, companyId: fullMst, databaseId: id.databaseId,
    schemaVersion: id.schemaVersion, appVersion, createdAt: new Date().toISOString(),
    scope: imports ? ['database', 'imports'] : ['database'],
    origin: { kind, method: 'sqlite-vacuum', databaseId: id.databaseId }, files,
  };
  atomicJson(sidecar(file), manifest);
  return manifest;
}

function verifyManifest(manifestPath, file, driver, identity) {
  const { files, imports, marker } = inventory(file, driver);
  if (!fs.existsSync(manifestPath)) {
    if (marker) throw new Error('Thiếu Manifest V2 của bản sao lưu');
    return null;
  }
  if (fs.statSync(manifestPath).size > 16 * 1024 * 1024) throw new Error('Manifest V2 quá lớn');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  if (manifest?.version !== 2 || manifest.productId !== PRODUCT) throw new Error('Product ID hoặc phiên bản Manifest V2 không phù hợp');
  const fullMst = canonicalMstKey(identity.binding?.mst) || null;
  if (identity.status !== 'OK' || manifest.fullMst !== fullMst || manifest.companyId !== fullMst ||
      manifest.databaseId !== identity.databaseId || manifest.schemaVersion !== identity.schemaVersion ||
      typeof manifest.appVersion !== 'string' || !manifest.appVersion || !Number.isFinite(Date.parse(manifest.createdAt)) ||
      manifest.origin?.databaseId !== identity.databaseId || manifest.origin?.method !== 'sqlite-vacuum' ||
      !['AUTO', 'MANUAL', 'PRE_RESTORE', 'PRE_MIGRATION', 'PRE_IMPORT'].includes(manifest.origin?.kind) ||
      JSON.stringify(manifest.scope) !== JSON.stringify(imports ? ['database', 'imports'] : ['database'])) {
    throw new Error('Manifest V2 không khớp định danh hoặc phạm vi sao lưu');
  }
  if (!marker || !Array.isArray(manifest.files) || files.length !== manifest.files.length ||
      files.some((f, index) => {
        const expected = manifest.files[index];
        return !expected || expected.path !== f.path || expected.bytes !== f.bytes || expected.sha256 !== f.sha256;
      })) throw new Error('SHA-256, kích thước hoặc danh sách tệp không khớp Manifest V2');
  return manifest;
}

module.exports = { sidecar, atomicJson, makeManifest, verifyManifest };
