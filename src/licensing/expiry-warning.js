'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { atomicJson } = require('../database/backupManifest');
const { canonicalMstKey } = require('./binding');

const markers = [1, 3, 7, 15, 30];
const vnDay = (now) => Math.floor((now + 7 * 3600) / 86400);
const remainingDays = (expiresAt, now) => Math.max(1, vnDay(expiresAt) - vnDay(now));

function expiryWarning(dir, license, now) {
  const mst = canonicalMstKey(license?.company?.ma_so_thue);
  if (!mst || license.expiresAt <= now) return null;
  const daysLeft = remainingDays(license.expiresAt, now);
  const threshold = markers.find(n => daysLeft <= n);
  if (!threshold) return null;
  const day = vnDay(now);
  const file = path.join(dir, 'expiry-notices', mst + '.json');
  let previous;
  try { previous = JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  if (previous && (previous.day >= day || (previous.expiresAt === license.expiresAt && previous.threshold <= threshold))) return null;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const dailyClaim = path.join(path.dirname(file), mst + '-' + day + '.claim');
  try { fs.closeSync(fs.openSync(dailyClaim, 'wx')); }
  catch (error) { if (error.code === 'EEXIST') return null; throw error; }
  atomicJson(file, { day, expiresAt: license.expiresAt, threshold });
  return { daysLeft, threshold, expiresAt: license.expiresAt };
}

module.exports = { expiryWarning, remainingDays };
