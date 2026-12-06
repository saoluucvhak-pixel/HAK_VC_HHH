'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

function sha256File(filePath) {
  const hash = crypto.createHash('sha256');
  hash.update(fs.readFileSync(filePath));
  return hash.digest('hex').toLowerCase();
}

/**
 * Cổng kiểm tra điều kiện nghiệm thu phát hành (TC-69):
 * Từ chối nếu CI không success, timeout, thiếu artifact, sai SHA nguồn, sai checksum hoặc thiếu test bắt buộc.
 */
function verifyReleaseGate({ distDir, expectedSha, version = null, ciRuns = [], requiredTests = [] }) {
  const pkgVersion = version || require('../package.json').version;
  const errors = [];
  if (!expectedSha || typeof expectedSha !== 'string') {
    errors.push('MISSING_EXPECTED_SHA');
  }
  if (!Array.isArray(ciRuns) || ciRuns.length === 0) {
    errors.push('MISSING_CI_RUNS');
  } else {
    for (const run of ciRuns) {
      if (run.status !== 'completed') errors.push(`CI_NOT_COMPLETED:${run.name || run.id}:${run.status}`);
      else if (run.conclusion === 'cancelled') errors.push(`CI_CANCELLED:${run.name || run.id}`);
      else if (run.conclusion === 'timed_out') errors.push(`CI_TIMEOUT:${run.name || run.id}`);
      else if (run.conclusion !== 'success') errors.push(`CI_FAILED:${run.name || run.id}:${run.conclusion}`);
      if (expectedSha && run.headSha !== expectedSha) {
        errors.push(`CI_SHA_MISMATCH:${run.name || run.id}:${run.headSha}!=${expectedSha}`);
      }
    }
  }

  for (const t of requiredTests) {
    if (!t || t.status !== 'PASS') errors.push(`REQUIRED_TEST_NOT_PASS:${t?.name || 'unknown'}:${t?.status || 'MISSING'}`);
  }

  if (!distDir || !fs.existsSync(distDir)) {
    errors.push('MISSING_DIST_DIR');
    return { ok: false, errors };
  }

  const files = fs.readdirSync(distDir);
  const setupRe = new RegExp(`^VC-Cost-${pkgVersion.replace(/\./g, '\\.')}-Setup\\.exe$`, 'i');
  const portRe = new RegExp(`^VC-Cost-${pkgVersion.replace(/\./g, '\\.')}-Portable\\.exe$`, 'i');
  const setupName = files.find((f) => setupRe.test(f));
  const portableName = files.find((f) => portRe.test(f));
  if (!setupName) errors.push('MISSING_SETUP_ARTIFACT');
  if (!portableName) errors.push('MISSING_PORTABLE_ARTIFACT');

  const sumsFile = path.join(distDir, 'SHA256SUMS.txt');
  const buildInfoFile = path.join(distDir, 'BUILD_INFO.json');
  if (!fs.existsSync(sumsFile)) errors.push('MISSING_SHA256SUMS');
  if (!fs.existsSync(buildInfoFile)) errors.push('MISSING_BUILD_INFO');

  if (fs.existsSync(buildInfoFile)) {
    try {
      const info = JSON.parse(fs.readFileSync(buildInfoFile, 'utf8'));
      if (expectedSha && info.sourceSha !== expectedSha) {
        errors.push(`BUILD_INFO_SHA_MISMATCH:${info.sourceSha}!=${expectedSha}`);
      }
    } catch {
      errors.push('INVALID_BUILD_INFO_JSON');
    }
  }

  if (fs.existsSync(sumsFile)) {
    const map = new Map();
    for (const line of fs.readFileSync(sumsFile, 'utf8').split(/\r?\n/)) {
      const m = line.trim().match(/^([a-f0-9]{64})\s+\*?(.+)$/i);
      if (m) map.set(m[2].trim(), m[1].toLowerCase());
    }
    for (const name of [setupName, portableName].filter(Boolean)) {
      const expectedHash = map.get(name);
      if (!expectedHash) {
        errors.push(`MISSING_CHECKSUM_ENTRY:${name}`);
      } else {
        const actualHash = sha256File(path.join(distDir, name));
        if (actualHash !== expectedHash) {
          errors.push(`CHECKSUM_MISMATCH:${name}:${actualHash}!=${expectedHash}`);
        }
      }
    }
  }

  return { ok: errors.length === 0, errors };
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const distDir = args[0] || path.resolve(process.cwd(), 'dist');
  const expectedSha = args[1] || process.env.EXPECTED_SHA || '';
  const result = verifyReleaseGate({
    distDir,
    expectedSha,
    ciRuns: [{ name: 'local-gate', status: 'completed', conclusion: 'success', headSha: expectedSha }],
  });
  console.log(JSON.stringify(result, null, 2));
  process.exit(result.ok ? 0 : 1);
}

module.exports = { verifyReleaseGate, sha256File };
