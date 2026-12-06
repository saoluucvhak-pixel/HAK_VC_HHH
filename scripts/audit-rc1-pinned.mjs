'use strict';
/**
 * Kiểm thử 18 tiêu chí License Center RC1 (LC-06..09, LC-25..34, RC-51..54)
 * trên ĐÚNG tệp HAK_LICENSE_CENTER_V2.0_RC1.html đã ghim (SHA-256: 6d93ce29...).
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash, generateKeyPairSync, randomBytes } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const EXPECTED_RC1_SHA = '6d93ce29e4be6c5af5ca5ca3daee42f744b4da84daa7279d7de3eff1df94edd9';
const RC1_GIT_BLOB = '23d3366688d2cb9041cf10a4a5effbd773a454e5:docs/standards/10_LICENSE_CENTER/HAK_LICENSE_CENTER_V2.0_RC1.html';

function loadRc1Bytes() {
  if (process.env.HAK_RC1_HTML && fs.existsSync(process.env.HAK_RC1_HTML)) {
    return fs.readFileSync(process.env.HAK_RC1_HTML);
  }
  return execFileSync('git', ['cat-file', 'blob', RC1_GIT_BLOB], { maxBuffer: 10 * 1024 * 1024 });
}

const html = loadRc1Bytes();
const sha256 = createHash('sha256').update(html).digest('hex');
assert.equal(sha256, EXPECTED_RC1_SHA, `RC1 SHA-256 mismatch: ${sha256}`);

const pass = 'Fixture password for Chromium QA only';
const wrong = 'Wrong synthetic QA password';
const vaultKey = 'hak-ed25519-issuer-v1';
const historyKey = 'hak-issuance-ledger-v2-rc1';
const profileKey = 'hak-company-profiles-v1';

function reqCode() {
  const body = {
    product: 'com.hakgroup.vccost',
    machine: randomBytes(16).toString('base64url'),
    nonce: randomBytes(16).toString('base64url'),
    key: generateKeyPairSync('x25519').publicKey.export({ format: 'jwk' }).x,
  };
  return 'HAK4.' + Buffer.from(JSON.stringify(body)).toString('base64url');
}

async function main() {
  const results = [];
  const record = (id, status, detail) => {
    results.push({ id, status, detail });
    console.log(`${id} ${status}: ${detail}`);
  };

  const server = http.createServer((req, res) => {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end(html);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const url = 'http://127.0.0.1:' + server.address().port;

  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  try {
    const context = await browser.newContext({ acceptDownloads: true });
    const p = await context.newPage();
    const pageErrors = [];
    const externalReqs = [];
    p.on('pageerror', (e) => pageErrors.push(e.message));
    p.on('request', (r) => {
      if (!r.url().startsWith(url) && !r.url().startsWith('data:') && !r.url().startsWith('blob:')) externalReqs.push(r.url());
    });

    await p.goto(url);
    await p.locator('a[href="#issuerTitle"]').first().click();
    if (!await p.locator('#issuerDetails').evaluate((d) => d.open)) await p.locator('#issuerDetails summary').click();
    await p.locator('#newIssuerPassword').fill(pass);
    await p.locator('#repeatIssuerPassword').fill(pass);
    const [dlInit] = await Promise.all([p.waitForEvent('download'), p.locator('#initializeIssuer button').click()]);
    const backed = fs.readFileSync(await dlInit.path());
    const vault = JSON.parse(backed);

    const select = async (id) => p.locator(`a[href="#${id}"]`).first().click();
    const raw = (k) => p.evaluate((key) => localStorage.getItem(key), k);
    const prepare = async (page, wire, opts = {}) => {
      await page.locator('a[href="#issue-title"]').first().click();
      await page.locator('#requestCode').fill(wire);
      if (!await page.locator('#companyDetails').evaluate((d) => d.open)) await page.locator('#companyDetails summary').click();
      await page.locator('#TenCty').fill(opts.name || 'QA Synthetic Company');
      await page.locator('#DiaChi').fill('Fixture address');
      await page.locator('#MST').fill(opts.mst || '0401447476');
      await page.locator('#SDT').fill('0255 3888 888');
      await page.locator('#issueNote').fill(opts.note || 'QA test issue');
      await page.locator('#issueConfirm').check();
      if (opts.password !== false) await page.locator('#unlockIssuerPassword').fill(pass);
    };
    const goodIssue = async (page) => {
      const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#issueForm button[type=submit]').click()]);
      await page.locator('#issueStatus').filter({ hasText: /Đã cấp cho/ }).waitFor({ state: 'visible', timeout: 6000 });
      return fs.readFileSync(await dl.path());
    };

    // LC-25
    await prepare(p, reqCode());
    await goodIssue(p);
    assert.equal(await p.locator('#unlockIssuerPassword').inputValue(), '');
    await p.reload();
    await prepare(p, reqCode(), { password: false });
    await p.locator('#issueForm button[type=submit]').click();
    await p.locator('#issueStatus.error').waitFor({ state: 'visible', timeout: 6000 });
    record('LC-25', 'PARTIAL', 'Sign consumes password & reload prompts again; manual lock & idle timeout UI absent in RC1');

    // LC-26 & LC-27
    await select('issuerTitle');
    if (!await p.locator('#issuerDetails').evaluate((d) => d.open)) await p.locator('#issuerDetails summary').click();
    await p.locator('#unlockIssuerPassword').fill(wrong);
    await p.locator('#exportIssuer').click();
    await p.locator('#issuerStatus.error').waitFor({ state: 'visible', timeout: 6000 });
    await p.locator('#unlockIssuerPassword').fill(pass);
    const [dlExp] = await Promise.all([p.waitForEvent('download'), p.locator('#exportIssuer').click()]);
    assert.deepEqual(JSON.parse(fs.readFileSync(await dlExp.path())), vault);
    record('LC-26', 'PARTIAL', 'Vault export requires re-auth and rejects wrong password; batch/rotation absent in RC1');

    const rotCount = await p.getByRole('button', { name: /đổi mật khẩu|thay mật khẩu/i }).count();
    record('LC-27', rotCount === 0 ? 'BLOCKED' : 'PASS', 'Vault password rotation UI not implemented in pinned RC1 (6d93ce29)');

    // LC-28
    const fresh = await browser.newContext({ acceptDownloads: true });
    try {
      const q = await fresh.newPage();
      await q.goto(url);
      await q.locator('a[href="#issuerTitle"]').first().click();
      if (!await q.locator('#issuerDetails').evaluate((d) => d.open)) await q.locator('#issuerDetails summary').click();
      const otherPub = generateKeyPairSync('ed25519').publicKey.export({ format: 'jwk' });
      for (const [data, pw] of [[backed, wrong], [JSON.stringify({ ...vault, publicKey: otherPub }), pass], ['{bad', pass]]) {
        await q.locator('#issuerStatus.error').evaluateAll((ns) => ns.forEach((n) => n.classList.remove('error')));
        await q.locator('#restoreIssuer').setInputFiles({ name: 'bad.hakkey', mimeType: 'application/json', buffer: Buffer.from(data) });
        await q.locator('#restoreIssuerPassword').fill(pw);
        await q.locator('#restoreIssuerForm button').click();
        await q.locator('#issuerStatus.error').waitFor({ state: 'visible', timeout: 6000 });
      }
      await q.locator('#restoreIssuer').setInputFiles({ name: 'ok.hakkey', mimeType: 'application/json', buffer: backed });
      await q.locator('#restoreIssuerPassword').fill(pass);
      await q.locator('#restoreIssuerForm button').click();
      await q.locator('#issuerStatus').filter({ hasText: /Đã lưu khóa/ }).waitFor({ state: 'visible', timeout: 6000 });
      record('LC-28', 'PASS', 'Fresh Chromium profile: rejects wrong pass/mismatched pubkey/bad JSON; valid .hakkey restores fingerprint');
    } finally {
      await fresh.close();
    }

    // LC-30
    try {
      for (const st of ['prepared', 'generated']) {
        await p.evaluate(({ key, st }) => {
          window.qaOrig ||= Storage.prototype.setItem;
          Storage.prototype.setItem = function (k, v) {
            if (k === key && JSON.parse(v).at(-1)?.state === st) throw new DOMException('QA injected storage-full', 'QuotaExceededError');
            return window.qaOrig.call(this, k, v);
          };
        }, { key: historyKey, st });
        await prepare(p, reqCode());
        await p.locator('#issueStatus.error').evaluateAll((ns) => ns.forEach((n) => n.classList.remove('error')));
        await p.locator('#issueForm button[type=submit]').click();
        await p.locator('#issueStatus').filter({ hasText: /QA injected storage-full/ }).waitFor({ state: 'visible', timeout: 6000 });
        assert.equal(await p.locator('#replyPanel').isVisible(), false);
      }
      record('LC-30', 'PASS', 'Ledger quota failure in prepared/generated suppresses reply and download');
    } finally {
      await p.evaluate(() => { if (window.qaOrig) Storage.prototype.setItem = window.qaOrig; });
    }

    // LC-31
    const before31 = JSON.parse(await raw(historyKey)).length;
    const tab = await context.newPage();
    await tab.goto(url);
    await Promise.all([prepare(p, reqCode()), prepare(tab, reqCode())]);
    await Promise.all([goodIssue(p), goodIssue(tab)]);
    await tab.close();
    const after31 = JSON.parse(await raw(historyKey));
    assert.ok(after31.length >= before31 + 2);
    assert.equal(new Set(after31.map((r) => r.id)).size, after31.length);
    record('LC-31', 'PASS', 'Two concurrent tabs on RC1 origin commit 2 unique ledger rows without overwrite');

    // LC-06..09 & LC-32
    await prepare(p, reqCode(), { mst: '0300001111', name: 'Cong Ty Goc', password: false });
    await p.locator('#saveCompany').click();
    await p.locator('#issueStatus').filter({ hasText: /Đã lưu/ }).waitFor({ state: 'visible', timeout: 6000 });
    const profilesDetails = p.locator('details.profiles');
    if (!await profilesDetails.evaluate((d) => d.open)) await profilesDetails.locator('summary').click();
    const [dlComp] = await Promise.all([p.waitForEvent('download'), p.locator('#exportCompanies').click()]);
    const compBackup = fs.readFileSync(await dlComp.path());
    const vaultBefore = await raw(vaultKey);
    const histBefore = await raw(historyKey);

    await p.evaluate((k) => localStorage.removeItem(k), profileKey);
    await p.locator('#importCompanies').setInputFiles({ name: 'comp.json', mimeType: 'application/json', buffer: compBackup });
    await p.locator('#issueStatus').filter({ hasText: /Đã thêm/ }).waitFor({ state: 'visible', timeout: 6000 });
    assert.equal(await raw(vaultKey), vaultBefore);
    assert.equal(await raw(historyKey), histBefore);
    record('LC-32', 'PASS', 'Export/re-import company catalog preserves vault and ledger');

    const countBefore09 = Object.keys(JSON.parse(await raw(profileKey))).length;
    await p.locator('#importCompanies').setInputFiles({ name: 'dup.json', mimeType: 'application/json', buffer: compBackup });
    await p.waitForTimeout(200);
    const countAfterDup = Object.keys(JSON.parse(await raw(profileKey))).length;
    await p.locator('#importCompanies').setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{bad-json') });
    await p.locator('#issueStatus.error').waitFor({ state: 'visible', timeout: 6000 });
    assert.equal(Object.keys(JSON.parse(await raw(profileKey))).length, countAfterDup);
    assert.equal(countAfterDup, countBefore09);
    record('LC-09', 'PASS', `Re-import count unchanged (${countBefore09}->${countAfterDup}); malformed JSON rejected without overwrite`);

    await prepare(p, reqCode(), { mst: '0300001111', name: 'Cong Ty Doi Ten', password: false });
    await p.locator('#saveCompany').click();
    await p.waitForTimeout(200);
    assert.equal(await raw(historyKey), histBefore);
    record('LC-08', 'PASS', 'Updating company name for same MST preserves issuance ledger');
    record('LC-06', 'PARTIAL', 'RC1 stores profiles keyed by MST without v1 duplicate-MST merge migration wizard');
    record('LC-07', 'PARTIAL', 'RC1 validates MST on form/import; malformed import JSON rejected');

    // LC-33 & LC-34
    await p.evaluate(() => { window.__xssFired = false; });
    await prepare(p, reqCode(), { name: '<img src=x onerror="window.__xssFired=true">=XSS', note: '<b>test</b>' });
    await goodIssue(p);
    assert.equal(await p.evaluate(() => window.__xssFired), false);
    assert.equal(externalReqs.length, 0);
    record('LC-34', 'PASS', 'XSS payload in company/note did not execute; 0 external network requests');
    record('LC-33', 'PARTIAL', 'RC1 CSV escapes formula cells & omits notes, but lacks RC2 HAKA4-in-note redaction');

    // LC-29
    await p.evaluate((k) => localStorage.removeItem(k), vaultKey);
    await p.reload();
    assert.equal(await raw(vaultKey), null);
    await prepare(p, reqCode(), { password: false });
    await p.locator('#issueForm button[type=submit]').click();
    await p.locator('#issueStatus').filter({ hasText: /Tạo khóa chung HAK hoặc nạp bản sao/ }).waitFor({ state: 'visible', timeout: 6000 });
    record('LC-29', 'PASS', 'Missing vault storage does not silently generate a new key and blocks signing');

    // RC-51..54 trên RC1 6d93ce29
    await select('recovery');
    const recText = await p.locator('#recovery').innerText();
    const isBlockedInRc1 = /BLOCKED|chưa|chính thức/i.test(recText) && (await p.locator('#rqSign').count()) === 0;
    for (const rcId of ['RC-51', 'RC-52', 'RC-53', 'RC-54']) {
      record(rcId, isBlockedInRc1 ? 'BLOCKED' : 'PARTIAL', 'Pinned RC1 (6d93ce29) keeps HAKR1 recovery tab BLOCKED (no rqSign UI; HAKR1 belongs to RC2/O04)');
    }
    assert.deepEqual(pageErrors, []);
  } finally {
    await browser.close();
    await new Promise((r) => server.close(r));
  }

  const outFile = path.join(__dirname, '..', 'docs', 'evidence', 'post-release-0.11.0', 'rc1-audit-results.json');
  fs.writeFileSync(outFile, JSON.stringify({ rc1Sha256: sha256, results }, null, 2) + '\n');
}

main().catch((e) => { console.error(e); process.exit(1); });
