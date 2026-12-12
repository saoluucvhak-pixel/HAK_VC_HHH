'use strict';
/**
 * Giữ giao diện đồng bộ (không cần trình duyệt):
 *  - Nút xuất file ghi đúng "Xuất Excel" / "Xuất PDF" (giống cửa sổ Xem trước bản in), không dùng ký hiệu ⬇.
 *  - Nút xóa trong bảng có viền đỏ (danger-t); nút xác nhận xóa trong hộp thoại màu đỏ (danger).
 *  - Nút thao tác không gắn emoji; biểu tượng chỉ dùng ở menu điều hướng.
 *  - Hộp thoại: nút đóng/hủy luôn ở dạng phụ (ghost).
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const R = path.join(__dirname, '..', 'renderer');
const files = ['app.js', 'company.js', ...fs.readdirSync(path.join(R, 'views')).filter((f) => f.endsWith('.js')).map((f) => path.join('views', f))];
const src = Object.fromEntries(files.map((f) => [f, fs.readFileSync(path.join(R, f), 'utf8')]));

// h('button', { ...thuộc tính (cho phép ngoặc nhọn lồng 2 cấp)... }, NHÃN)
const BUTTON = /h\('button', \{((?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*)\}, ([^)]*?)\)/g;
const buttons = () => files.flatMap((f) => [...src[f].matchAll(BUTTON)].map((m) => ({ file: f, attrs: m[1], label: m[2] })));

test('nút xuất file: nhãn "Xuất Excel…" / "Xuất PDF…"', () => {
  const exports = buttons().filter((b) => /exportXlsx\(/.test(b.attrs));
  assert.ok(exports.length >= 8, `chỉ thấy ${exports.length} nút xuất file — biểu thức tìm nút có còn đúng?`);
  for (const b of exports) {
    const labels = [...b.label.matchAll(/'([^']*)'/g)].map((m) => m[1]);
    assert.ok(labels.length, `${b.file}: nút xuất không có nhãn chữ`);
    for (const l of labels) assert.match(l, /^Xuất /, `${b.file}: nhãn nút xuất "${l}"`);
  }
  for (const f of files) assert.ok(!/Excel \(in\/ký\)|⬇|↓ Xuất/.test(src[f]), `${f}: còn nhãn xuất kiểu cũ (⬇ / Excel (in/ký))`);
});

test('nút xóa trong bảng có viền đỏ; xác nhận xóa dùng nút đỏ', () => {
  // nút xóa được nhận theo data-act (row-del, child-del, del…); lớp CSS đứng ngay trước data-act
  const dels = files.flatMap((f) => [...src[f].matchAll(/h\('button', \{ class: '([^']*)', 'data-act': '(row-del|child-del|del[a-z-]*)'/g)].map((m) => ({ file: f, cls: m[1], act: m[2] })));
  assert.ok(dels.length >= 6, `chỉ thấy ${dels.length} nút xóa`);
  for (const b of dels) assert.match(b.cls, /\bdanger(-t)?\b/, `${b.file}: nút xóa ${b.act} chưa đỏ`);
  for (const f of files) {
    // confirmBox(tiêu đề, nội dung, nhãn nút, kiểu): nhãn bắt đầu bằng "Xóa" thì phải có kiểu 'danger'
    for (const m of src[f].matchAll(/confirmBox\(((?:[^()]|\((?:[^()]|\([^()]*\))*\))*)\)/g)) {
      assert.ok(!/'Xóa[^']*'\s*$/.test(m[1]), `${f}: confirmBox xóa thiếu kiểu 'danger': ${m[0].slice(0, 120)}`);
    }
    for (const m of src[f].matchAll(/\{ label: '(Xóa[^']*)'([^}]*)/g)) {
      assert.match(m[2], /cls: 'danger'/, `${f}: nút "${m[1]}" trong hộp thoại chưa đỏ`);
    }
  }
});

test('nút thao tác không gắn emoji (chỉ menu điều hướng có biểu tượng)', () => {
  const EMOJI = /(?![\u2713\u2715])[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B07}]/u;   // ✓ ✕ là ký hiệu chữ, được phép
  for (const b of buttons()) {
    for (const l of [...b.label.matchAll(/'([^']*)'|`([^`]*)`/g)].map((m) => m[1] ?? m[2])) {
      assert.ok(!EMOJI.test(l), `${b.file}: nhãn nút có emoji "${l}"`);
    }
  }
  for (const f of files) {
    for (const m of src[f].matchAll(/\{ label: '([^']*)'/g)) assert.ok(!EMOJI.test(m[1]), `${f}: nút hộp thoại có emoji "${m[1]}"`);
  }
});

test('hộp thoại: nút Hủy/Đóng là nút phụ', () => {
  for (const f of files) {
    for (const m of src[f].matchAll(/\{ label: '(Hủy|Đóng)'([^}]*)\}/g)) {
      assert.match(m[2], /primary: false|cls: 'ghost'/, `${f}: nút "${m[1]}" trong hộp thoại phải là nút phụ`);
    }
  }
});
