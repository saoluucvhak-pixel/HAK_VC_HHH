'use strict';
/**
 * Kiểm toán cơ học ma trận 215 tiêu chí (docs/HAK_ACCEPTANCE_MATRIX.md): đếm trạng thái, ID trùng/thiếu, tệp bằng chứng được cite có tồn tại,
 * và loại bằng chứng của từng dòng PASS. Không tự đổi trạng thái — chỉ cờ hóa để KCS/Agent đối chiếu hành vi thực.
 *   node scripts/audit-matrix.js [--json=out.json] [--md=out.md]
 * Loại bằng chứng:  BEHAVIOR = có tệp test/script thực thi (tests/*, scripts/*) tồn tại;  STRUCTURE = chỉ trỏ mã nguồn (src/electron/…), không có test chạy;
 *                   PROSE = chỉ mô tả/tuyên bố;  MISSING_REF = trỏ tệp không tồn tại.
 */
const fs = require('node:fs'); const path = require('node:path');
const root = path.join(__dirname, '..');
const text = fs.readFileSync(path.join(root, 'docs/HAK_ACCEPTANCE_MATRIX.md'), 'utf8');
const arg = (k) => (process.argv.find((a) => a.startsWith(`--${k}=`)) || '').slice(k.length + 3);
const rows = [];
for (const line of text.split('\n')) {
  const m = /^\| ((?:TC|LC|VCHHH|RC)-\d+) \|/.exec(line); if (!m) continue;
  const cells = line.split('|').map((c) => c.trim()); // ['', id, ..., status, evidence, '']
  const status = (/\*\*([A-Z_\/]+)\*\*/.exec(line.slice(line.indexOf(m[1]) + m[1].length)) || [])[1] || '?';
  const evidence = cells.slice(-2, -1)[0] || '';
  const refs = [...new Set(evidence.match(/(?:tests|scripts|src|electron|tools|docs|renderer|installer)\/[A-Za-z0-9_.\/-]+\.(?:json|js|mjs|ps1|py|md|html|nsh)/g) || [])];
  const missing = refs.filter((r) => !fs.existsSync(path.join(root, r)));
  const existing = refs.filter((r) => !missing.includes(r));
  const exec = existing.filter((r) => /^(tests|scripts)\//.test(r) && /\.(js|mjs|ps1)$/.test(r));
  let kind = missing.length ? 'MISSING_REF' : exec.length ? 'BEHAVIOR' : existing.length ? 'STRUCTURE' : 'PROSE';
  rows.push({ id: m[1], status, kind, refs: existing, missing, evidence: evidence.slice(0, 200) });
}
const ids = rows.map((r) => r.id); const dup = ids.filter((x, i) => ids.indexOf(x) !== i);
const expect = []; for (const [p, n] of [['TC', 72], ['LC', 48], ['VCHHH', 35], ['RC', 60]]) for (let i = 1; i <= n; i++) expect.push(`${p}-${String(i).padStart(p === 'VCHHH' ? 2 : 2, '0')}`);
const absent = expect.filter((x) => !ids.includes(x)), extra = ids.filter((x) => !expect.includes(x));
const count = (f) => rows.filter(f).length; const st = {}; for (const r of rows) st[r.status] = (st[r.status] || 0) + 1;
const flagged = rows.filter((r) => r.status === 'PASS' && r.kind !== 'BEHAVIOR');
const out = { total: rows.length, unique: new Set(ids).size, duplicates: dup, absent, extra, statusCounts: st,
  passByKind: Object.fromEntries(['BEHAVIOR', 'STRUCTURE', 'PROSE', 'MISSING_REF'].map((k) => [k, count((r) => r.status === 'PASS' && r.kind === k)])),
  missingRefFiles: [...new Set(rows.flatMap((r) => r.missing))], flagged: flagged.map((r) => ({ id: r.id, kind: r.kind, missing: r.missing, evidence: r.evidence })), rows };
console.log(JSON.stringify({ ...out, rows: undefined, flagged: out.flagged.length }, null, 1));
if (arg('json')) fs.writeFileSync(arg('json'), JSON.stringify(out, null, 1));
if (arg('md')) fs.writeFileSync(arg('md'), ['| ID | Loại bằng chứng | Tệp thiếu | Bằng chứng (rút gọn) |', '|---|---|---|---|', ...flagged.map((r) => `| ${r.id} | ${r.kind} | ${r.missing.join(', ') || '—'} | ${r.evidence.replace(/\|/g, '/')} |`)].join('\n') + '\n');

if (dup.length || absent.length || extra.length || out.missingRefFiles.length || flagged.length) process.exitCode = 1;
