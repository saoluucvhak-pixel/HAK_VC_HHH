#!/usr/bin/env node
'use strict';
/**
 * Nghiệm thu cấp phép trên BẢN ĐÓNG GÓI THẬT (bản kiểm thử có policy.qa.json), chạy trên Windows CI:
 *   node scripts/qa-licensing.js "<đường dẫn VC Cost.exe>" "<key.pem>"
 * Mỗi ca dùng thư mục giấy phép/dữ liệu riêng. Thoát 0 nếu mọi ca đạt; in từng ca PASS/FAIL.
 */
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const [exe, keyFile] = process.argv.slice(2);
if (!exe || !keyFile) { console.error('Dùng: node scripts/qa-licensing.js <VC Cost.exe> <key.pem>'); process.exit(2); }
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'vc-qa-lic-'));
let n = 0; let failed = 0;

function fresh() {
  const dir = path.join(root, 'case' + (++n)); fs.mkdirSync(dir, { recursive: true });
  return { dir, env: { ...process.env, VCCOST_LICENSE_DIR: path.join(dir, 'lic'), VCCOST_DATA_DIR: path.join(dir, 'data'), VCCOST_QA_OUT: path.join(dir, 'qa.json') } };
}
const app = (c, args, extra = {}) => spawnSync(exe, args, { env: { ...c.env, ...extra }, timeout: 180000, windowsHide: true });
// Mỗi lần smoke dùng thư mục dữ liệu riêng: smoke tự chốt/khôi phục phiếu nên không chạy lại được trên dữ liệu đã dùng; giấy phép (khác thư mục) vẫn giữ nguyên.
let smokeRuns = 0;
const smoke = (c) => { const out = path.join(c.dir, 'smoke.json'); const r = app(c, [], { VCCOST_SMOKE: '1', VCCOST_SMOKE_OUT: out, VCCOST_DATA_DIR: path.join(c.dir, 'data-' + (++smokeRuns)) }); let j = null; try { j = JSON.parse(fs.readFileSync(out, 'utf8')); } catch { /* không có */ } return { code: r.status, json: j }; };
const prepare = (c, name = 'device.json') => { const f = path.join(c.dir, name); const r = app(c, ['--qa-prepare', f]); if (r.status !== 0) throw new Error('--qa-prepare lỗi ' + r.status); return f; };
const issue = (c, req, out, more = []) => { const r = spawnSync(process.execPath, [path.join(__dirname, '..', 'tools', 'qa-license.js'), 'issue', '--key', keyFile, '--request', '@' + req, '--out', out, ...more], { encoding: 'utf8' }); if (r.status !== 0) throw new Error('issue lỗi: ' + r.stderr); return { setup: path.join(out, 'HAK-CaiDat.haksetup'), response: path.join(out, 'phan-hoi.txt') }; };
const accept = (c, g) => {
  const r = app(c, ['--qa-accept', g.setup, g.response]);
  if (r.status !== 0) { let d = '(không có qa.json)'; try { d = fs.readFileSync(c.env.VCCOST_QA_OUT, 'utf8'); } catch { /* không có */ } console.log(`   [chẩn đoán] --qa-accept exit ${r.status}: ${d} ${r.stderr ? String(r.stderr).slice(0, 300) : ''}`); }
  return r.status;
};
const flip = (file, at = 40) => { const b = fs.readFileSync(file); b[at] ^= 1; fs.writeFileSync(file, b); };

function ok(name, cond, detail = '') { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${cond ? '' : '  → ' + detail}`); }
function run(name, fn) { try { fn(); } catch (e) { failed++; console.log(`FAIL  ${name}  → ngoại lệ: ${e.message}`); } }

run('1. App chạy trực tiếp khi chưa kích hoạt bị khóa', () => {
  const c = fresh(); const s = smoke(c);
  ok('chưa kích hoạt: smoke bị từ chối (exit≠0, licenseRequired)', s.code !== 0 && s.json && s.json.licenseRequired === true, JSON.stringify(s));
});
run('2. Kích hoạt đúng → mở được, mở lại sau khởi động vẫn mở', () => {
  const c = fresh(); const g = issue(c, prepare(c), path.join(c.dir, 'out'));
  ok('nạp mã + file hợp lệ', accept(c, g) === 0);
  const a = smoke(c); ok('mở app sau khi duyệt', a.code === 0 && a.json && a.json.ok === true, JSON.stringify(a));
  const b = smoke(c); ok('mở lại sau khởi động (tiến trình mới)', b.code === 0 && b.json && b.json.ok === true, JSON.stringify(b));
  ok('--qa-check đạt', app(c, ['--qa-check']).status === 0);
  ok('máy khác bị từ chối (exit 31)', app(c, ['--qa-check-other-machine']).status === 31);
});
run('3. Mã app khác bị từ chối', () => {
  const c = fresh(); const g = issue(c, prepare(c), path.join(c.dir, 'out'), ['--product', 'com.hakgroup.baocaongay']);
  ok('file của app khác không nạp được', accept(c, g) !== 0);
  ok('vẫn bị khóa', smoke(c).json.licenseRequired === true);
});
run('4. Yêu cầu cũ bị từ chối', () => {
  const c = fresh(); const oldReq = prepare(c, 'old.json'); prepare(c, 'new.json');
  const g = issue(c, oldReq, path.join(c.dir, 'out'));
  ok('phản hồi của yêu cầu cũ không nạp được', accept(c, g) !== 0);
});
run('5. Phản hồi hết hạn bị từ chối', () => {
  const c = fresh(); const g = issue(c, prepare(c), path.join(c.dir, 'out'), ['--issued-ago', '7200', '--expires-in', '-3600']);
  ok('file hết hạn không nạp được', accept(c, g) !== 0);
  ok('vẫn bị khóa', smoke(c).json.licenseRequired === true);
});
run('6. Chữ ký hoặc file bị sửa', () => {
  let c = fresh(); let g = issue(c, prepare(c), path.join(c.dir, 'out')); flip(g.setup, 60);
  ok('file .haksetup bị sửa không nạp được', accept(c, g) !== 0);
  c = fresh(); g = issue(c, prepare(c), path.join(c.dir, 'out'));
  const t = fs.readFileSync(g.response, 'utf8'); fs.writeFileSync(g.response, t.slice(0, -3) + (t.endsWith('AAA') ? 'BBB' : 'AAA'));
  ok('mã HAKA4 bị sửa không nạp được', accept(c, g) !== 0);
  c = fresh(); g = issue(c, prepare(c), path.join(c.dir, 'out'));
  ok('đối chứng: bản chưa sửa nạp được', accept(c, g) === 0);
  flip(path.join(c.env.VCCOST_LICENSE_DIR, 'license.haklic'));
  const s = smoke(c); ok('file giấy phép đã lưu bị sửa → khóa', s.code !== 0 && s.json && s.json.licenseRequired === true, JSON.stringify(s));
});

console.log(`\n${failed ? 'KHÔNG ĐẠT' : 'ĐẠT'}: ${n} nhóm ca, ${failed} lỗi`);
fs.rmSync(root, { recursive: true, force: true });
process.exit(failed ? 1 : 0);
