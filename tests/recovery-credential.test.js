'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { CompanyCredentialRecovery } = require('../src/licensing/recovery-credential');
const { createRuntime } = require('../src/runtime');

test('Recovery QA: scope, thay request, TTL, restart, rollback và thu hồi phiên', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-rec-credential-'));
  const opts = { dataDir: dir, autoBackupMs: 0 };
  let rt = createRuntime(opts);
  t.after(() => { rt.close(); fs.rmSync(dir, { recursive: true, force: true }); });
  const pw = 'mat-khau-cu-qa21', next = 'mat-khau-moi-qa22';
  let now = 1800000000000;
  let context = { mst: '0300000001-001', databaseId: 'db-a', installId: 'install-a', machineId: 'machine-a' };
  // Adapter kiểm thử cho kết quả đã xác minh. Không phải codec/issuer HAKR1.
  const flow = () => new CompanyCredentialRecovery({ auth: rt.app.auth, readBinding: () => context,
    verify: (authorization) => authorization, now: () => now });
  const enable = await rt.dispatch('auth.enable', { ten_dang_nhap: 'admin', ho_ten: 'QA admin', mat_khau: pw });
  assert.equal(enable.ok, true);
  const id = enable.data.user.id;
  const obsolete = flow().begin(id);
  const current = flow().begin(id);
  assert.throws(() => flow().verifyResponse(obsolete, obsolete), { code: 'REPLAY' });
  const response = { ...current, issuedAt: now, expiresAt: now + 15 * 60000 };
  assert.throws(() => flow().verifyResponse(current, { ...response, mst: '0300000001' }), { code: 'CONTEXT' });
  assert.throws(() => flow().verifyResponse(current, { ...response, scope: 'INSTALL_ADMIN' }), { code: 'CONTEXT' });
  const grant = flow().verifyResponse(current, response);
  rt.close();
  rt = createRuntime(opts);
  await rt.ready;
  assert.throws(() => flow().verifyResponse(current, response), { code: 'REPLAY' });
  const active = await rt.dispatch('auth.login', { ten_dang_nhap: 'admin', mat_khau: pw });
  assert.equal(active.ok, true);
  context = { ...context, databaseId: 'another-db' };
  assert.throws(() => flow().reset(current, grant, next, next), { code: 'CONTEXT' });
  context = { ...context, databaseId: 'db-a' };
  assert.throws(() => flow().reset(current, grant, next, pw), { code: 'INPUT' });

  const failing = flow();
  failing.save = () => { throw Error('ENOSPC (QA)'); };
  assert.throws(() => failing.reset(current, grant, next, next), /ENOSPC/);
  assert.equal((await rt.dispatch('app.info')).ok, true, 'lỗi journal phải rollback cả credential');
  flow().reset(current, grant, next, next);
  assert.equal((await rt.dispatch('app.info')).type, 'AuthRequired');
  assert.equal((await rt.dispatch('auth.login', { ten_dang_nhap: 'admin', mat_khau: pw })).ok, false);
  assert.equal((await rt.dispatch('auth.login', { ten_dang_nhap: 'admin', mat_khau: next })).ok, true);
  assert.throws(() => flow().reset(current, grant, next, next), { code: 'REPLAY' });

  const expiring = flow().begin(id);
  const shorterGrant = flow().verifyResponse(expiring, { ...expiring, issuedAt: now, expiresAt: now + 120000 });
  now += 120000;
  assert.throws(() => flow().reset(expiring, shorterGrant, next, next), { code: 'EXPIRED' });
  const expired = flow().begin(id);
  now += 24 * 60 * 60000;
  assert.throws(() => flow().verifyResponse(expired, expired), { code: 'EXPIRED' });
});
