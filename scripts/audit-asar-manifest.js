'use strict';
/**
 * Bảng kê nội dung app.asar (đường dẫn → SHA-256 từng tệp) và so sánh hai bảng kê.
 *   node scripts/audit-asar-manifest.js <app.asar> <out.json>
 *   node scripts/audit-asar-manifest.js --compare <a.json> <b.json> [--allow=policy.qa.json,...]
 * Dùng chứng minh "payload bản phát hành == payload bản kiểm thử cùng mã nguồn, chỉ khác khóa thử".
 */
const fs = require('node:fs');
const crypto = require('node:crypto');
const asar = require('@electron/asar');

const a = process.argv.slice(2);
if (a[0] === '--compare') {
  const [x, y] = [JSON.parse(fs.readFileSync(a[1], 'utf8')), JSON.parse(fs.readFileSync(a[2], 'utf8'))];
  const allow = new Set(((a.find((v) => v.startsWith('--allow=')) || '').slice(8) || '').split(',').filter(Boolean));
  const diffs = [];
  for (const k of new Set([...Object.keys(x.files), ...Object.keys(y.files)])) {
    if (x.files[k] !== y.files[k] && !allow.has(k.replace(/^\//, '').split('/').pop())) diffs.push({ file: k, a: x.files[k] || null, b: y.files[k] || null });
  }
  console.log(JSON.stringify({ a: a[1], b: a[2], filesA: Object.keys(x.files).length, filesB: Object.keys(y.files).length, allowed: [...allow], diffs }, null, 2));
  process.exit(diffs.length ? 1 : 0);
}
const [file, out] = a;
const files = {};
for (const f of asar.listPackage(file)) {
  const p = f.replace(/^[\\/]/, '');
  let buf; try { buf = asar.extractFile(file, p); } catch { continue; }   // thư mục
  files[p.replace(/\\/g, '/')] = crypto.createHash('sha256').update(buf).digest('hex');
}
const manifest = { asar: require('node:path').basename(file), asarSha256: crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex'), count: Object.keys(files).length, files };
fs.writeFileSync(out, JSON.stringify(manifest, null, 1));
console.log(`asar manifest: ${manifest.count} tệp, asar sha256=${manifest.asarSha256}`);
