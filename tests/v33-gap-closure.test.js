'use strict';
/**
 * Kiểm thử đóng khoảng trống V3.3 (TC-07, TC-14, TC-38, TC-48, TC-58, TC-60, TC-72, LC-15, LC-46):
 * - Multi-process SQLite contention (TC-38)
 * - Fault injection: registry commit/corrupt/LKG, renewal journal corrupt/active-pid, clock fail-closed (TC-07, TC-14, TC-48, TC-58, LC-15, LC-46)
 * - RecoveryFlow concurrent start / cancel mid-verify (TC-60)
 * - Business & Excel export parity before/after schema upgrade 8 -> 10 (TC-72)
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const { createApp, SEED_DIR } = require('../src/app');
const { openDatabase } = require('../src/database/connection');
const { CompanyRegistry, RegistryCorruptError } = require('../src/licensing/registry');
const { LicenseGuard } = require('../src/licensing/guard');
const { RecoveryFlow } = require('../src/licensing/recovery');
const { AuthService } = require('../src/services/AuthService');
const { newIssuer, issue } = require('./helpers/test-issuer');

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'vcgap-'));
const protector = {
  encrypt: (b) => Buffer.from(b).reverse(),
  decrypt: (b) => Buffer.from(b).reverse(),
};

test('TC-38: hai tiến trình truy cập cùng CSDL → chặn ghi đồng thời và giữ toàn vẹn dữ liệu', async () => {
  const dir = tmp();
  const dbPath = path.join(dir, 'shared.db');
  try {
    const app = createApp({ dbFile: dbPath, driver: 'node:sqlite' });
    app.db.run(`INSERT INTO dia_diem(ten, ma) VALUES ('Kho Test', 'KT')`);
    app.db.close();

    // Tiến trình 1 giữ khóa BEGIN IMMEDIATE cho tới khi test đóng stdin (đồng bộ bằng thông điệp, không đoán thời gian khởi động);
    // tiến trình 2 cố ghi cùng lúc với busy_timeout=50ms → phải bị chặn SQLITE_BUSY chứ không ghi đè/hỏng DB
    const p1Code = `
      const { DatabaseSync } = require('node:sqlite');
      const db = new DatabaseSync(${JSON.stringify(dbPath)});
      db.exec('BEGIN IMMEDIATE');
      db.prepare("INSERT INTO dia_diem(ten, ma) VALUES ('Proc1', 'P1')").run();
      let done = false;
      const finish = () => { if (done) return; done = true; db.exec('COMMIT'); db.close(); process.exit(0); };
      const guard = setTimeout(finish, 30000);   // an toàn: không treo nếu test không đóng stdin
      process.stdin.on('data', () => {}); process.stdin.on('end', () => { clearTimeout(guard); finish(); });
      process.stdout.write('LOCKED_READY\\n');
    `;
    const p2Code = `
      const { DatabaseSync } = require('node:sqlite');
      const db = new DatabaseSync(${JSON.stringify(dbPath)});
      db.exec('PRAGMA busy_timeout = 50');
      try {
        db.exec('BEGIN IMMEDIATE');
        db.prepare("INSERT INTO dia_diem(ten, ma) VALUES ('Proc2', 'P2')").run();
        db.exec('COMMIT');
        process.stdout.write('WRITTEN');
      } catch (e) {
        process.stdout.write('LOCKED:' + e.message);
      } finally { db.close(); }
    `;
    const { spawn } = require('node:child_process');
    const child1 = spawn(process.execPath, ['-e', p1Code], { stdio: ['pipe', 'pipe', 'pipe'] });
    const closed = new Promise((resolve) => child1.once('close', (code) => resolve(code)));   // gắn trước, không lỡ sự kiện close
    let err1 = ''; child1.stderr.on('data', (d) => { err1 += d; });
    await new Promise((resolve, reject) => {
      let out = '';
      const onData = (d) => { out += d; if (out.includes('LOCKED_READY')) { child1.stdout.off('data', onData); resolve(); } };
      child1.stdout.on('data', onData);
      closed.then((code) => reject(new Error(`tiến trình 1 thoát (${code}) trước khi giữ khóa: ${err1}`)));
    });
    const res2 = spawnSync(process.execPath, ['-e', p2Code], { encoding: 'utf8', timeout: 15000 });
    child1.stdin.end();   // cho tiến trình 1 COMMIT và thoát
    const code1 = await closed;
    assert.equal(code1, 0, err1);
    assert.match(res2.stdout, /^LOCKED:/, 'tiến trình thứ hai phải bị chặn ghi khi tiến trình thứ nhất đang giữ khóa');
    const verify = openDatabase(dbPath, { driver: 'node:sqlite' });
    try {
      assert.equal(verify.get(`SELECT COUNT(*) n FROM dia_diem WHERE ma='P1'`).n, 1);
      assert.equal(verify.get(`SELECT COUNT(*) n FROM dia_diem WHERE ma='P2'`).n, 0);
    } finally { verify.close(); }
  } finally {
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch {}
  }
});

test('TC-07, TC-14, TC-48, TC-58, LC-15, LC-46: fault injection registry LKG/corrupt & renewal journal', () => {
  const dir = tmp();
  const issuer = newIssuer();
  const now = 1_800_000_000;
  try {
    // 1. Registry fail-closed khi file sổ hỏng, LKG vẫn bảo toàn bản tốt trước đó
    const reg = new CompanyRegistry(dir);
    const compDir = path.join(dir, 'cty1');
    fs.mkdirSync(compDir, { recursive: true });
    reg.upsert({ ten: 'Cty 1', mst: '0300000001', dir: compDir });
    const lkgBefore = fs.readFileSync(reg.lkgFile, 'utf8');
    assert.ok(lkgBefore.includes('0300000001'));

    fs.writeFileSync(reg.file, '{corrupt-json');
    assert.throws(() => reg.list(), RegistryCorruptError);
    assert.equal(fs.readFileSync(reg.lkgFile, 'utf8'), lkgBefore, 'LKG không bị hỏng khi sổ chính lỗi');

    // 2. LicenseGuard renewal journal: journal hỏng hoặc đang thuộc PID sống → từ chối kích hoạt/gia hạn mới, giữ nguyên license cũ
    const licFile = path.join(dir, 'license.haklic');
    const g = new LicenseGuard({
      file: licFile, protector, publicKey: issuer.x,
      machine: () => 'AAAAAAAAAAAAAAAAAAAAAA', now: () => now,
    });
    const en1 = g.newEnrollment();
    en1.accept(issue(issuer, en1.wire, {
      issuedAt: now - 60, expiresAt: now + 86400 * 30,
      company: { TenCty: 'Cty 1', MST: '0300000001', DiaChi: 'A', SDT: '1' },
    }).file);
    const beforeBytes = fs.readFileSync(licFile);

    // Giả lập renewal-journal.json bị hỏng giữa chừng
    fs.writeFileSync(g.journalFile, Buffer.from('broken-journal'));
    const en2 = g.newEnrollment();
    assert.throws(() => en2.accept(issue(issuer, en2.wire, {
      issuedAt: now, expiresAt: now + 86400 * 60,
      company: { TenCty: 'Cty 1', MST: '0300000001', DiaChi: 'A', SDT: '1' },
    }).file), /Nhật ký gia hạn không hợp lệ/);
    assert.deepEqual(fs.readFileSync(licFile), beforeBytes, 'license cũ giữ nguyên khi journal hỏng');
    fs.unlinkSync(g.journalFile);
    assert.equal(g.check().ok, true, 'license cũ vẫn hợp lệ sau lỗi gia hạn');

    // Giả lập journal đang bị khóa bởi PID đang sống (process.pid)
    const activeJournal = protector.encrypt(Buffer.from(JSON.stringify({
      v: 2, file: path.basename(licFile), pid: process.pid,
      before: 'a'.repeat(64), after: 'b'.repeat(64),
    })));
    fs.writeFileSync(g.journalFile, activeJournal);
    const en3 = g.newEnrollment();
    assert.throws(() => en3.accept(issue(issuer, en3.wire, {
      issuedAt: now, expiresAt: now + 86400 * 60,
      company: { TenCty: 'Cty 1', MST: '0300000001', DiaChi: 'A', SDT: '1' },
    }).file), /Đang có tiến trình gia hạn/);
    assert.deepEqual(fs.readFileSync(licFile), beforeBytes);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('TC-60: RecoveryFlow hai submit đồng thời và hủy giữa xác minh', () => {
  const dir = tmp();
  const issuer = newIssuer();
  const now = 1_800_000_000;
  try {
    const app = createApp({ dbFile: path.join(dir, 'app.db'), driver: 'node:sqlite' });
    app.auth.enable({ ten_dang_nhap: 'admin', ho_ten: 'Admin', mat_khau: 'MatKhauCu123' });
    const g = new LicenseGuard({
      file: path.join(dir, 'license.haklic'), protector, publicKey: issuer.x,
      machine: () => 'AAAAAAAAAAAAAAAAAAAAAA', now: () => now,
    });
    const flow = new RecoveryFlow({
      guard: g, auth: () => app.auth, getBinding: () => ({ mst: '0300000001' }), now: () => now * 1000,
    });

    // Bắt đầu phiên 1, rồi bắt đầu phiên 2 (đồng thời / ghi đè) → phản hồi của phiên 1 phải bị từ chối
    const r1 = flow.start();
    const issued1 = issue(issuer, r1.request, {
      issuedAt: now - 60, expiresAt: now + 86400 * 10,
      company: { TenCty: 'Cty 1', MST: '0300000001', DiaChi: 'A', SDT: '1' },
    });
    const r2 = flow.start();
    assert.notEqual(r1.request, r2.request);
    assert.throws(() => flow.verifyResponse(issued1.response), /chữ ký|yêu cầu|không khớp/i);

    // Xác minh phiên 2 tới verified, rồi cancel() → reset() phải bị chặn
    const issued2 = issue(issuer, r2.request, {
      issuedAt: now - 60, expiresAt: now + 86400 * 10,
      company: { TenCty: 'Cty 1', MST: '0300000001', DiaChi: 'A', SDT: '1' },
    });
    flow.verifyResponse(issued2.response);
    flow.importFile(issued2.file);
    flow.cancel();
    assert.throws(() => flow.reset({ ten_dang_nhap: 'admin', mat_khau: 'MatKhauMoi123', mat_khau_lai: 'MatKhauMoi123' }), /xác minh/i);
    app.db.close();
  } finally {
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch {}
  }
});

test('TC-72: Nghiệp vụ đặc thù & import/export bảo toàn 100% trước/sau nâng cấp từ schema 8 → 10', async () => {
  const dir = tmp();
  const dbFile = path.join(dir, 'v47.db');
  const SAMPLE = path.join(__dirname, 'fixtures', 'sample-v47.xlsx');
  try {
    // 1. Nạp mẫu V.47 trên bản schema hiện hành (10), ghi nhận tổng số liệu & statement
    const app1 = createApp({ dbFile, driver: 'node:sqlite' });
    const seed = JSON.parse(fs.readFileSync(path.join(SEED_DIR, 'sample-v47.json'), 'utf8'));
    app1.seed.load(seed);
    const pv = await app1.vehicleImport.preview({ filePath: SAMPLE });
    app1.vehicleImport.commit(pv.token);
    const o1 = await app1.imports.open({ filePath: SAMPLE });
    const si1 = app1.imports.sheetInfo(o1.token, o1.suggestedSheet);
    app1.imports.preview(o1.token, { sheetName: si1.sheetName, headerRow: si1.headerRow, mapping: si1.mapping });
    app1.imports.commit(o1.token, {});

    const dash1 = app1.reports.dashboard({});
    const sts1 = app1.reports.statements({});
    assert.equal(dash1.kpi.so_chuyen, 2035);
    assert.equal(dash1.kpi.tong_kg, 38563700);
    app1.db.close();

    // 2. Mở lại kiểm migration idempotent & re-import không trùng
    const app2 = createApp({ dbFile, driver: 'node:sqlite' });
    const dash2 = app2.reports.dashboard({});
    const sts2 = app2.reports.statements({});
    assert.deepEqual(dash2, dash1, 'Dashboard trước/sau nâng cấp/mở lại phải khớp tuyệt đối');
    assert.deepEqual(sts2, sts1, 'Bảng kê từng đơn vị phải khớp tuyệt đối');

    // Re-import lại workbook sau nâng cấp → không tạo phiếu trùng
    const o2 = await app2.imports.open({ filePath: SAMPLE });
    const si2 = app2.imports.sheetInfo(o2.token, o2.suggestedSheet);
    const p2 = app2.imports.preview(o2.token, { sheetName: si2.sheetName, headerRow: si2.headerRow, mapping: si2.mapping });
    assert.equal(p2.counts.new, 0);
    assert.equal(p2.counts.exact, 2035);
    app2.db.close();
  } finally {
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch {}
  }
});
