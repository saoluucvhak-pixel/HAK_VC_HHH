'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { allowedFile, existingFile } = require('../electron/exportPaths');

test('IPC mở vị trí chỉ nhận tệp trong thư mục ứng dụng hoặc đã lưu trong phiên', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vc-reveal-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const roots = ['exports', 'backups', 'data'].map((name) => path.join(dir, name));
  const outside = path.join(dir, 'exports-copy');
  for (const root of [...roots, outside]) fs.mkdirSync(root);
  const files = [...roots, outside].map((root) => {
    const file = path.join(root, 'output.xlsx');
    fs.writeFileSync(file, 'Kiểm thử');
    return file;
  });
  const unapproved = files.pop();
  const saved = new Set();
  for (const file of files) assert.equal(allowedFile(file, roots, saved), existingFile(file));
  assert.equal(allowedFile(unapproved, roots, saved), null);
  assert.equal(allowedFile(path.join(roots[0], '..', 'exports-copy', 'output.xlsx'), roots, saved), null);
  assert.equal(allowedFile(null, roots, saved), null);
  assert.equal(allowedFile(roots[0], roots, saved), null);
  const link = path.join(roots[0], 'external');
  fs.symlinkSync(outside, link, 'junction');
  assert.equal(allowedFile(path.join(link, 'output.xlsx'), roots, saved), null);
  saved.add(existingFile(unapproved));
  assert.equal(allowedFile(unapproved, roots, saved), existingFile(unapproved));
  assert.equal(allowedFile(unapproved, roots, new Set()), null);
  fs.rmSync(unapproved);
  assert.equal(allowedFile(unapproved, roots, saved), null);
});
