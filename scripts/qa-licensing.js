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
// sameData = true: dùng đúng thư mục dữ liệu của ca (để kiểm ràng buộc MST của dữ liệu)
let smokeRuns = 0;
const smoke = (c, sameData = false) => { const out = path.join(c.dir, 'smoke.json'); const r = app(c, [], { VCCOST_SMOKE: '1', VCCOST_SMOKE_OUT: out, VCCOST_DATA_DIR: sameData ? c.env.VCCOST_DATA_DIR : path.join(c.dir, 'data-' + (++smokeRuns)) }); let j = null; try { j = JSON.parse(fs.readFileSync(out, 'utf8')); } catch { /* không có */ } return { code: r.status, json: j }; };
const prepare = (c, name = 'device.json') => { const f = path.join(c.dir, name); const r = app(c, ['--qa-prepare', f]); if (r.status !== 0) throw new Error('--qa-prepare lỗi ' + r.status); return f; };
const issue = (c, req, out, more = []) => { const r = spawnSync(process.execPath, [path.join(__dirname, '..', 'tools', 'qa-license.js'), 'issue', '--key', keyFile, '--request', '@' + req, '--out', out, ...more], { encoding: 'utf8' }); if (r.status !== 0) throw new Error('issue lỗi: ' + r.stderr); return { setup: path.join(out, 'HAK-CaiDat.haksetup'), response: path.join(out, 'phan-hoi.txt') }; };
const accept = (c, g, mode) => {
  const r = app(c, ['--qa-accept', g.setup, g.response], mode ? { VCCOST_QA_MODE: mode } : {});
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

// ---- cấp lại / Cài mới / phục hồi mật khẩu với đối chiếu MST (CSDL thật, giấy phép thật trên VC Cost.exe)
const MST1 = '0300000001'; const MST2 = '0300000002';
const qa = (c) => { try { return JSON.parse(fs.readFileSync(c.env.VCCOST_QA_OUT, 'utf8')); } catch { return {}; } };
const check = (c) => { const r = app(c, ['--qa-check']); return { code: r.status, ...qa(c) }; };
let outN = 0;
const grant = (c, req, more = []) => issue(c, req, path.join(c.dir, 'cap' + (++outN)), more);
const activate = (c, ten, mst) => accept(c, grant(c, prepare(c, 'kh' + (++outN) + '.json'), ['--ten', ten, '--mst', mst]));
const recover = (c, mst, user, pw) => {
  const dev = path.join(c.dir, 'rec' + (++outN) + '.json'); const st = app(c, ['--qa-recover-start', dev]);
  if (st.status !== 0) { console.log('   [chẩn đoán] --qa-recover-start exit ' + st.status + ' ' + JSON.stringify(qa(c))); return 99; }
  const g = grant(c, dev, ['--ten', 'Cong ty A', '--mst', mst]); const r = app(c, ['--qa-recover-apply', g.setup, g.response, user, pw]);
  if (r.status !== 0) console.log('   [chẩn đoán] --qa-recover-apply exit ' + r.status + ' ' + JSON.stringify(qa(c)));
  return r.status;
};
run('8. Cấp lại giấy phép: cùng MST đổi được thông tin pháp lý, khác MST bị từ chối và giữ giấy phép cũ', () => {
  const c = fresh();
  ok('kích hoạt công ty A', activate(c, 'Cong ty A', MST1) === 0);
  ok('bật tài khoản (gắn MST của A vào dữ liệu)', app(c, ['--qa-auth-enable', 'admin', 'matkhau-cu-123']).status === 0, JSON.stringify(qa(c)));
  const other = accept(c, grant(c, prepare(c, 'a.json'), ['--ten', 'Cong ty B', '--mst', MST2]));
  ok('cấp lại bằng công ty KHÁC MST bị từ chối', other !== 0); ok('lý do là MST', qa(c).code === 'MST', JSON.stringify(qa(c)));
  ok('giấy phép cũ (công ty A) còn nguyên', check(c).company && check(c).company.ten === 'Cong ty A', JSON.stringify(check(c)));
  ok('cấp lại bằng CÙNG MST được', accept(c, grant(c, prepare(c, 'b.json'), ['--ten', 'Cong ty A doi ten', '--mst', MST1])) === 0);
  ok('thông tin pháp lý đổi theo giấy phép mới', check(c).company && check(c).company.ten === 'Cong ty A doi ten', JSON.stringify(check(c)));
  ok('app vẫn mở được sau khi cấp lại', (() => { const s = smoke(c); return s.code === 0 && s.json && s.json.ok === true; })());
});
run('9. Phục hồi mật khẩu quản trị bằng giấy phép: cùng MST được, khác MST bị từ chối', () => {
  const c = fresh();
  ok('kích hoạt công ty A', activate(c, 'Cong ty A', MST1) === 0);
  ok('bật tài khoản', app(c, ['--qa-auth-enable', 'admin', 'matkhau-cu-123']).status === 0, JSON.stringify(qa(c)));
  ok('phục hồi bằng giấy phép KHÁC MST bị từ chối', recover(c, MST2, 'admin', 'matkhau-moi-456') !== 0);
  ok('lý do là MST', qa(c).code === 'MST', JSON.stringify(qa(c)));
  ok('mật khẩu cũ vẫn đăng nhập được', app(c, ['--qa-login', 'admin', 'matkhau-cu-123']).status === 0);
  ok('phục hồi bằng giấy phép CÙNG MST được', recover(c, MST1, 'admin', 'matkhau-moi-456') === 0);
  ok('đăng nhập bằng mật khẩu mới', app(c, ['--qa-login', 'admin', 'matkhau-moi-456']).status === 0, JSON.stringify(qa(c)));
  ok('mật khẩu cũ không còn', app(c, ['--qa-login', 'admin', 'matkhau-cu-123']).status !== 0);
});
run('10. Cài mới bằng giấy phép công ty khác: nhận giấy phép nhưng không trộn dữ liệu cũ', () => {
  const c = fresh();
  ok('kích hoạt công ty A', activate(c, 'Cong ty A', MST1) === 0);
  ok('mở app lần đầu (gắn dữ liệu với MST của A)', (() => { const s = smoke(c, true); return s.code === 0 && s.json && s.json.ok === true; })());
  ok('Cài mới bằng công ty B (khác MST) được nhận', accept(c, grant(c, prepare(c, 'n.json'), ['--ten', 'Cong ty B', '--mst', MST2]), 'new') === 0);
  ok('giấy phép là của công ty B', check(c).company && check(c).company.ma_so_thue === MST2, JSON.stringify(check(c)));
  const s = smoke(c, true);
  ok('mở lại cùng thư mục dữ liệu bị chặn vì dữ liệu thuộc MST khác', s.code !== 0 && s.json && s.json.companyMismatch === true, JSON.stringify(s));
});

run('11. Nhiều công ty: mỗi công ty một thư mục dữ liệu + một giấy phép, chuyển công ty, tạo dữ liệu mới có chọn thư mục', () => {
  const c = fresh();
  const dirA = path.join(c.dir, 'DuLieu-A'); const dirB = path.join(c.dir, 'DuLieu-B');
  // không đặt VCCOST_DATA_DIR: app chọn thư mục theo sổ công ty (VCCOST_REGISTRY_DIR chỉ có ở bản kiểm thử); APPDATA riêng để không đụng máy chạy
  const reg = { VCCOST_DATA_DIR: undefined, VCCOST_REGISTRY_DIR: path.join(c.dir, 'boot'), APPDATA: path.join(c.dir, 'appdata') };
  const acceptReg = (g, extra) => { const r = app(c, ['--qa-accept', g.setup, g.response], { ...reg, ...extra }); if (r.status !== 0) console.log('   [chẩn đoán] --qa-accept exit ' + r.status + ' ' + JSON.stringify(qa(c))); return r.status; };
  const smokeReg = () => { const out = path.join(c.dir, 'smoke-reg-' + (++smokeRuns) + '.json'); const r = app(c, [], { ...reg, VCCOST_SMOKE: '1', VCCOST_SMOKE_OUT: out }); let j = null; try { j = JSON.parse(fs.readFileSync(out, 'utf8')); } catch { /* không có */ } return { code: r.status, json: j }; };
  const list = () => { app(c, ['--qa-companies'], reg); return qa(c).companies || []; };

  ok('kích hoạt công ty A vào thư mục do người dùng chọn', acceptReg(grant(c, prepare(c, 'a.json'), ['--ten', 'Cong ty A', '--mst', MST1]), { VCCOST_QA_NEWDIR: dirA, VCCOST_QA_MODE: 'new' }) === 0);
  const sa = smokeReg();
  ok('app mở dữ liệu của A đúng thư mục đã chọn', sa.code === 0 && sa.json && sa.json.acc && path.resolve(sa.json.acc.dataDir) === path.resolve(dirA), JSON.stringify(sa).slice(0, 600));
  ok('dữ liệu A được gắn MST của A', (() => { const b = require('../src/licensing/binding').readBindingFile(path.join(dirA, 'data', 'app.db')); return !!b && b.mst === MST1; })());

  // giấy phép khác công ty + muốn tạo mới: chọn thư mục riêng cho B; dữ liệu A không bị đụng
  ok('kích hoạt công ty B (khác MST) vào thư mục MỚI', acceptReg(grant(c, prepare(c, 'b.json'), ['--ten', 'Cong ty B', '--mst', MST2]), { VCCOST_QA_NEWDIR: dirB, VCCOST_QA_MODE: 'new' }) === 0);
  const sb = smokeReg();
  ok('app mở dữ liệu của B ở thư mục của B', sb.code === 0 && sb.json && sb.json.acc && path.resolve(sb.json.acc.dataDir) === path.resolve(dirB), JSON.stringify(sb).slice(0, 600));
  const items = list();
  ok('sổ có đủ hai công ty, mỗi công ty một thư mục, hai giấy phép đều dùng được', items.length === 2 && items.every((x) => x.license && x.license.ok) &&
    path.resolve(items.find((x) => x.key === MST1).dir) === path.resolve(dirA) && path.resolve(items.find((x) => x.key === MST2).dir) === path.resolve(dirB), JSON.stringify(items));

  // thư mục của công ty khác / đã có dữ liệu không được dùng cho công ty mới
  const c3 = grant(c, prepare(c, 'c3.json'), ['--ten', 'Cong ty C', '--mst', '0300000003']);
  ok('không dùng thư mục dữ liệu của A cho công ty C', acceptReg(c3, { VCCOST_QA_NEWDIR: dirA, VCCOST_QA_MODE: 'new' }) !== 0);
  ok('giấy phép đang dùng không đổi sau khi từ chối', check(c).company && check(c).company.ma_so_thue === MST2, JSON.stringify(check(c)));

  // chuyển về A bằng giấy phép đã lưu (không cần HAK cấp lại), mở lại thấy dữ liệu của A
  ok('chuyển sang công ty A bằng giấy phép đã lưu', app(c, ['--qa-switch', MST1], reg).status === 0, JSON.stringify(qa(c)));
  ok('giấy phép đang dùng là của A, dữ liệu A trong sổ', check(c).company && check(c).company.ma_so_thue === MST1 && list().some((x) => x.key === MST1 && x.active), JSON.stringify(list()));
  ok('không xóa được công ty đang dùng giấy phép', app(c, ['--qa-forget', MST1], reg).status !== 0);
  ok('xóa công ty B khỏi danh sách', app(c, ['--qa-forget', MST2], reg).status === 0 && !list().some((x) => x.key === MST2), JSON.stringify(list()));
  ok('xóa khỏi danh sách KHÔNG xóa thư mục dữ liệu của B', fs.existsSync(path.join(dirB, 'data', 'app.db')));
  ok('chuyển sang công ty chưa có giấy phép đã lưu bị từ chối', app(c, ['--qa-switch', '0900000009'], reg).status !== 0);
});

console.log(`\n${failed ? 'KHÔNG ĐẠT' : 'ĐẠT'}: ${n} nhóm ca, ${failed} lỗi`);
fs.rmSync(root, { recursive: true, force: true });
process.exit(failed ? 1 : 0);
