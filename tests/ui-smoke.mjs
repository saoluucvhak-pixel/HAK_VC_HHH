// Chạy: node tests/ui-smoke.mjs  — dev server + Playwright, chụp màn hình vào docs/screenshots
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright-core');
const { start } = require('../tools/dev-server.js');
import fs from 'fs'; import path from 'path'; import os from 'os';
const out = path.resolve('docs/screenshots'); fs.mkdirSync(out, { recursive: true });
const srv = await start({ port: 5191, firstRunSetup: true });
const errors = [];
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, channel: process.env.CHROMIUM_PATH ? undefined : 'chromium', args: ['--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
const shot = async (n) => { await page.waitForTimeout(250); await page.screenshot({ path: path.join(out, n + '.png') }); };
const nav = async (id) => { await page.click(`[data-nav="${id}"]`); await page.waitForTimeout(400); };
// Nhánh tạo tài khoản ở lần mở đầu dùng cơ sở dữ liệu riêng.
{
  const fresh = await start({ port: 0, firstRunSetup: true });
  const setupPage = await browser.newPage();
  try {
    await setupPage.goto('http://127.0.0.1:' + fresh.server.address().port + '/');
    await setupPage.locator('[data-account-setup]').getByRole('button', { name: 'Dùng tài khoản đăng nhập' }).click();
    const create = setupPage.locator('.modal').filter({ has: setupPage.getByRole('heading', { name: 'Tạo tài khoản quản trị', exact: true }) });
    await create.getByLabel('Tên đăng nhập quản trị').fill('quantri');
    await create.getByLabel('Họ và tên (khi tạo mới)').fill('Quản trị kiểm thử');
    await create.getByLabel('Mật khẩu', { exact: true }).fill('matkhau-manh-1');
    await create.getByLabel('Nhập lại mật khẩu').fill('matkhau-khac-1');
    await create.getByRole('button', { name: 'Lưu và bật đăng nhập' }).click();
    await setupPage.getByText('Hai mật khẩu phải giống nhau', { exact: true }).waitFor();
    await create.getByLabel('Nhập lại mật khẩu').fill('matkhau-manh-1');
    await create.getByRole('button', { name: 'Lưu và bật đăng nhập' }).click();
    await setupPage.locator('[data-user=quantri]').waitFor();
    await setupPage.locator('[data-account-setup]').waitFor({ state: 'hidden' });
  } finally {
    await setupPage.close();
    await new Promise((resolve) => fresh.server.close(resolve));
    fresh.rt.close();
    fs.rmSync(fresh.dir, { recursive: true, force: true });
  }
}
await page.goto('http://127.0.0.1:5191/');
await page.locator('[data-account-setup]').getByRole('button', { name: 'Bỏ qua' }).click();
await page.waitForSelector('#sidebar .nav-item');
await page.reload();
await page.waitForSelector('#sidebar .nav-item');
if (await page.locator('[data-account-setup], [data-login]').count()) errors.push('Bỏ qua phải được lưu sau khi mở lại');
await shot('00-dashboard-empty');
// seed
await nav('settings');
const settingsTabs = page.getByRole('tablist', { name: 'Nhóm cài đặt' });
const excelTab = settingsTabs.getByRole('tab', { name: 'Mẫu nhập Excel' });
if (await settingsTabs.getByRole('tab').count() !== 7) errors.push('Cài đặt: thiếu tab nhóm chức năng');
await excelTab.press('ArrowRight');
if (await settingsTabs.getByRole('tab', { name: 'Phiếu cân & duyệt' }).getAttribute('aria-selected') !== 'true' ||
    await page.getByRole('tabpanel').count() !== 1 ||
    await page.getByRole('tabpanel').getAttribute('id') !== 'settings-tickets') {
  errors.push('Cài đặt: phím mũi tên phải đổi sang đúng nhóm và chỉ hiện một nội dung');
}
await page.click('[data-settings-tab=system]'); page.once('dialog', () => {});
await page.click('[data-act=seed]'); await page.click('.modal .btn:not(.ghost)'); await page.waitForTimeout(800);
// import vehicles + tickets
const fx = path.resolve('tests/fixtures/sample-v47.xlsx');
await nav('import');
const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('button:has-text("Import danh mục xe")')]);
await fc.setFiles(fx); await page.waitForSelector('.modal'); await shot('01-import-vehicles');
await page.click('.modal .btn:has-text("Ghi danh mục xe")'); await page.waitForTimeout(800);
await nav('import');
const [fc2] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Chọn file phiếu cân' }).press('Enter')]);
await fc2.setFiles(fx);
await page.waitForSelector('[data-act=commit]');
await page.getByRole('button', { name: '‹ Quay lại' }).click();
await page.waitForSelector('[data-act=preview]');
{
  // kiểm tra NGAY khi ghép cột
  const ck = (ok, msg) => { if (!ok) errors.push('nhập liệu: ' + msg); };
  await page.waitForSelector('[data-check] table.t', { timeout: 15000 });
  const txt = async () => await page.textContent('[data-check]');
  let t = await txt();
  ck(/Đọc được 2\.035 dòng — không có dòng lỗi/.test(t), 'tóm tắt đọc file: ' + t.slice(0, 160));
  ck(/Đọc thử 8 dòng đầu/.test(t) && /✓ Quế Sơn/.test(t), 'đọc thử các dòng đầu + nhận ra nơi xuất');
  ck(await page.isEnabled('[data-act=preview]'), 'nút Xem trước phải bật khi đủ cột');
  await shot('02-import-mapping');
  // bỏ ghép cột Biển số → chặn ngay, nêu lý do
  await page.selectOption('[data-map=bien_so]', ''); await page.waitForFunction(() => /Chưa ghép cột "Biển số"/.test(document.querySelector('[data-check]').textContent), null, { timeout: 5000 }).catch(() => ck(false, 'không báo thiếu cột Biển số'));
  ck(!(await page.isEnabled('[data-act=preview]')), 'nút Xem trước phải tắt khi thiếu cột bắt buộc');
  ck(/^✗ Chưa ghép cột "Biển số"/.test(await page.textContent('[data-verdict]')), 'kết luận 1 dòng cạnh ô ghép cột: ' + await page.textContent('[data-verdict]'));
  await shot('02b-import-mapping-loi');
  // ghép lại cột như cũ
  const idx = await page.evaluate(() => [...document.querySelector('[data-map=bien_so]').options].find((o) => /biển số|bien so/i.test(o.textContent) )?.value);
  await page.selectOption('[data-map=bien_so]', idx); await page.waitForFunction(() => /không có dòng lỗi/.test(document.querySelector('[data-check]').textContent), null, { timeout: 5000 }).catch(() => ck(false, 'ghép lại cột không bỏ cảnh báo'));
  ck(await page.isEnabled('[data-act=preview]'), 'nút Xem trước bật lại');
}
await page.click('[data-act=preview]'); await page.waitForSelector('[data-act=commit]'); await shot('03-import-preview');
{ const t = await page.textContent('[data-kl-check]'); if (!/Khớp dòng "Tổng cộng"/.test(t) || !/38\.563\.700 kg/.test(t)) errors.push('đối chiếu KL preview: ' + t); }
await page.getByRole('button', { name: 'Trang sau ›', exact: true }).click();
await page.getByText('Dòng 301–600 / 2.035', { exact: true }).waitFor();
await page.locator('.kpi small').filter({ hasText: /^Mới$/ }).click();
await page.getByText('Dòng 1–300 / 2.035', { exact: true }).waitFor();
await page.click('[data-act=commit]'); await page.click('.modal .btn:has-text("Import")'); await page.waitForSelector('text=Import hoàn tất', { timeout: 60000 }); await shot('04-import-done');
{
  const ck = (ok, msg) => { if (!ok) errors.push('nhập liệu: ' + msg); };
  const t = await page.textContent('[data-result]');
  ck(/Việc tiếp theo/.test(t) && /Đối chiếu/.test(t) && /Chốt kỳ/.test(t), 'khối "Việc tiếp theo": ' + t.slice(0, 200));
  ck((await page.locator('[data-result] [data-act=undo]').count()) === 1, 'nút hoàn tác lần import');
}
await nav('tickets');
await page.keyboard.press('Control+k');
await page.getByPlaceholder(/Tìm phiếu cân, biển số xe/).fill('1688');
await page.locator('.quick-results').getByText('#1688', { exact: true }).first().click();
await page.getByRole('heading', { name: 'Vì sao phiếu 1688 có giá này?' }).waitFor();
await page.locator('.modal').getByRole('button', { name: 'Sửa phiếu', exact: true }).click();
const ticketEditor = page.locator('.modal').filter({ has: page.getByRole('heading', { name: 'Sửa phiếu cân 1688' }) });
await ticketEditor.getByLabel('Ghi chú', { exact: true }).fill('Ghi chú smoke test');
await ticketEditor.getByRole('button', { name: 'Lưu thay đổi' }).click();
await page.getByText('Cần ghi lý do sửa phiếu', { exact: true }).waitFor();
await ticketEditor.getByLabel('Lý do sửa (bắt buộc)', { exact: true }).fill('Kiểm tra giao diện sửa phiếu');
const weightInput = ticketEditor.getByLabel('Cân lần 1 (kg)', { exact: true });
const weightBefore = await weightInput.inputValue();
await weightInput.fill('không phải số');
await ticketEditor.getByRole('button', { name: 'Lưu thay đổi' }).click();
await page.getByText('Cân lần 1 (kg): nhập số hợp lệ.', { exact: true }).waitFor();
await weightInput.fill(weightBefore);
await ticketEditor.getByLabel('Tài xế', { exact: true }).fill('Nguyễn Tài Xế');
await ticketEditor.getByRole('button', { name: 'Lưu thay đổi' }).click();
await ticketEditor.waitFor({ state: 'hidden', timeout: 5000 }).catch(async (err) => {
  const toasts = await page.locator('#toasts').innerText();
  const invalid = await ticketEditor.locator(':invalid').evaluateAll((nodes) => nodes.map((node) => [node.value, node.validationMessage]));
  throw new Error(`Lưu phiếu cân: ${toasts}; ô không hợp lệ: ${JSON.stringify(invalid)}`, { cause: err });
});
await page.getByText('Đã lưu phiếu cân', { exact: true }).waitFor();
await page.keyboard.press('Control+k');
await page.getByPlaceholder(/Tìm phiếu cân, biển số xe/).fill('1688');
await page.locator('.quick-results').getByText('#1688', { exact: true }).first().click();
await page.locator('.modal').getByText('Nguyễn Tài Xế', { exact: true }).waitFor();
await page.locator('.modal').getByRole('button', { name: 'Đóng', exact: true }).click();

await nav('rp:carrier');
await page.getByRole('button', { name: 'Xem trước bản in', exact: true }).click();
const reportPreview = page.locator('.modal iframe.print-preview-frame');
await reportPreview.contentFrame().locator('body').getByText(/TỔNG HỢP|THEO ĐƠN VỊ/i).first().waitFor();
if (!/@page.*A4/s.test(await reportPreview.getAttribute('srcdoc'))) errors.push('Bản in báo cáo thiếu CSS khổ A4');
await page.locator('.modal').getByRole('button', { name: 'Đóng', exact: true }).click();
await nav('dashboard');
await page.getByRole('button', { name: /Kiểm soát rủi ro/ }).click();
const riskRow = page.locator('.modal tbody tr').first();
const riskTicket = (await riskRow.locator('td').first().textContent()).trim();
await riskRow.click();
await page.locator('.modal').waitFor({ state: 'hidden' });
const riskSearch = page.locator('[data-sf=tickets] [data-sf-q]');
await riskSearch.waitFor();
if ((await riskSearch.inputValue()) !== riskTicket) errors.push('Kiểm soát rủi ro không đưa số phiếu vào ô tìm kiếm');
await page.locator('[data-sf=tickets] [data-sf-reset]').click();

for (const [id, n] of [['dashboard', '05-dashboard'], ['tickets', '06-tickets'], ['statements', '07-statements'], ['rp:vehicle', '08-report-vehicle'], ['rp:carrier', '09-report-carrier'], ['prices', '10-prices'], ['fuel', '11-fuel'], ['cat:xe', '12-cat-xe'], ['cat:dia_diem', '13-cat-diadiem'], ['alerts', '14-alerts'], ['batches', '15-batches'], ['audit', '16-audit'], ['backup', '17-backup'], ['settings', '18-settings'], ['review', '19-review'], ['vehicle', '20-vehicle'], ['lock', '21-lock'], ['cat:hop_dong', '24-hop-dong']]) {
  await nav(id); await shot(n);
  const bad = await page.evaluate(() => {
    const out = []; const isNum = /^[−-]?\d{1,3}(\.\d{3})*(,\d+)?%?$/; const isDate = /^\d{2}\/\d{2}\/\d{4}( \d{2}:\d{2}(:\d{2})?)?$/;
    document.querySelectorAll('table.t td').forEach((td) => {
      const t = td.textContent.trim(); if (!t || td.querySelector('button,input,select')) return; const al = getComputedStyle(td).textAlign;
      if (/^\d{4}-\d{2}-\d{2}/.test(t) || /^[−-]?\d+\.\d{1,2}%?$/.test(t)) out.push('định dạng không VN: ' + t);
      else if (isDate.test(t) && al !== 'center') out.push('ngày không canh giữa: ' + t);
      else if (isNum.test(t) && t.length > 3 && !td.classList.contains('mono') && al !== 'right' && al !== 'end') out.push('số không canh phải: ' + t + ' (' + al + ')');
    });
    return [...new Set(out)].slice(0, 6);
  });
  if (bad.length) errors.push(`Định dạng bảng ${id}: ${bad.join('; ')}`);
}
// bảng kê 1 đơn vị
await nav('statements'); await page.click('[data-fkey="sf:statements:don_vi_id"]'); await page.locator('[data-fpop] .fpop-row input').nth(0).check(); await page.click('[data-fpop] .btn.pri'); await page.waitForSelector('.stmt'); await shot('21-statement-one');

// ---- Định dạng số/ngày theo chuẩn kế toán HAK (vi-VN): dấu chấm nghìn, phẩy thập phân, không "-0", dd/mm/yyyy
{
  const got = await page.evaluate(() => { const f = App.fmt; return {
    money: [f.money(1234567.5), f.money(-0.3), f.money(0), f.money(-1234.4), f.money(null), f.money('')],
    money2: [f.money2(1234567.891), f.money2(-0.004), f.money2(0.285)],
    kg: [f.kg(20090), f.kg(-0.2)], tan: [f.tan(20.09), f.tan(-0.0004)], pct: [f.pct(8), f.pct(12.345)],
    date: [f.date('2026-10-05'), f.date('')], dt: [f.dt('2026-10-05T07:08:09'), f.dts('2026-10-05T07:08:09')], min: [f.min(125), f.min(-5)] }; });
  const want = { money: ['1.234.568', '0', '0', '-1.234', '', ''], money2: ['1.234.567,89', '0,00', '0,29'], kg: ['20.090', '0'], tan: ['20,090', '0,000'], pct: ['8%', '12,35%'],
    date: ['05/10/2026', ''], dt: ['05/10/2026 07:08', '05/10/2026 07:08:09'], min: ['2g 5p', '−5p'] };
  if (JSON.stringify(got) !== JSON.stringify(want)) errors.push('định dạng chuẩn: ' + JSON.stringify(got) + ' ≠ ' + JSON.stringify(want));
}
// ---- Chế độ tối: bật bằng nút ở thanh bên, nhớ lựa chọn sau khi tải lại, đúng màu nền luxe tối
{
  const ck = (ok, msg) => { if (!ok) errors.push('chế độ tối: ' + msg); };
  await nav('dashboard');
  const theme = () => page.getAttribute('html', 'data-theme');
  const toDark = async () => { for (let i = 0; i < 3 && (await page.evaluate(() => localStorage.getItem('vc.theme'))) !== 'dark'; i++) { await page.click('[data-act=theme]'); await page.waitForTimeout(150); } };
  await page.evaluate(() => localStorage.removeItem('vc.theme'));
  await toDark();
  ck((await theme()) === 'dark', 'data-theme phải là dark: ' + (await theme()));
  const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor); ck(bg === 'rgb(11, 16, 26)', 'nền tối luxe: ' + bg);
  const inputBg = await page.evaluate(() => { const i = document.querySelector('[data-sf-q]'); return i ? getComputedStyle(i).backgroundColor : null; }); ck(inputBg === 'rgb(14, 20, 32)', 'ô nhập theo token tối: ' + inputBg);
  const cardBg = await page.evaluate(() => getComputedStyle(document.querySelector('.card')).backgroundColor); ck(cardBg === 'rgb(18, 25, 38)', 'thẻ theo token tối: ' + cardBg);
  await shot('34-dashboard-dark'); await nav('tickets'); await shot('35-tickets-dark'); await nav('import'); await shot('36-import-dark');
  await page.reload(); await page.waitForSelector('#sidebar .nav-item');
  ck((await theme()) === 'dark', 'sau khi tải lại vẫn tối');
  for (let i = 0; i < 3 && (await theme()) !== 'light'; i++) { await page.click('[data-act=theme]'); await page.waitForTimeout(150); }
  ck((await theme()) === 'light', 'chuyển lại sáng');
  const bgL = await page.evaluate(() => getComputedStyle(document.body).backgroundColor); ck(bgL === 'rgb(245, 242, 236)', 'nền sáng ivory: ' + bgL);
  await page.evaluate(() => localStorage.removeItem('vc.theme')); await page.reload(); await page.waitForSelector('#sidebar .nav-item');
}

// ---- Việc cần làm theo quy trình + menu theo luồng công việc + skin luxe
await nav('dashboard'); await page.waitForSelector('[data-todo]');
{
  const ck = (ok, msg) => { if (!ok) errors.push('quy trình: ' + msg); };
  ck((await page.locator('[data-todo] .todo-row').count()) === 6, 'phải có 6 bước');
  const groups = await page.locator('#sidebar .nav-group').allTextContents();
  ck(groups.join('|').includes('① NHẬP & KIỂM TRA') && groups.join('|').includes('④ BẢNG KÊ & BÁO CÁO'), 'nhóm menu: ' + groups.join('|'));
  ck((await page.getAttribute('html', 'data-skin')) === 'luxe', 'skin luxe');
  const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor); ck(bg === 'rgb(245, 242, 236)', 'nền ivory của luxe: ' + bg);
  const nums = await page.locator('[data-todo] .todo-c').allTextContents();
  ck(/2\.035 phiếu chưa chốt/.test(nums.join('|')) && /Xong/.test(nums.join('|')), 'đếm các bước: ' + nums.join('|'));
  await shot('33-dashboard-todo');
  await page.click('[data-todo] .btn:has-text("Chốt kỳ")'); await page.waitForTimeout(400);
  ck((await page.locator('#sidebar .nav-item.active[data-nav="lock"]').count()) === 1, 'nút "Chốt kỳ" phải mở màn Chốt kỳ');
  await nav('dashboard');
}

// ---- Bộ lọc thông minh (HAK Smart Filter): chọn nhiều, tìm không dấu, ngăn nâng cao, bộ lọc đã lưu, chip, dòng phạm vi
const check = (ok, msg) => { if (!ok) errors.push('filter: ' + msg); };
const sumNums = async () => { await page.waitForTimeout(500); const t = await page.textContent('[data-sf-summary]'); const m = t.match(/Hiển thị ([\d.]+) \/ ([\d.]+) dòng/); return m ? [Number(m[1].replace(/\./g, '')), Number(m[2].replace(/\./g, ''))] : null; };
await nav('tickets'); await page.waitForSelector('[data-sf=tickets]'); await page.click('[data-sf-reset]').catch(() => {});
const base = await sumNums(); check(base && base[0] === base[1] && base[1] > 1000, 'tổng ban đầu ' + JSON.stringify(base)); await shot('30-filter-default');
await page.click('[data-fkey="sf:tickets:don_vi_id"]'); await page.waitForSelector('[data-fpop]'); await shot('31-filter-multiselect');
const nOpt = await page.locator('[data-fpop] .fpop-row input').count(); check(nOpt >= 3, 'ít đơn vị để chọn: ' + nOpt);
await page.locator('[data-fpop] .fpop-row input').nth(0).check(); await page.locator('[data-fpop] .fpop-row input').nth(1).check(); await page.click('[data-fpop] .btn.pri');
const two = await sumNums(); check(two && two[0] < base[0] && two[0] > 0, 'chọn 2 đơn vị: ' + JSON.stringify(two));
check((await page.locator('[data-sf=tickets] .fchip').count()) === 1, 'phải có đúng 1 chip');
check(/Đơn vị vận chuyển: 2 mục/.test(await page.textContent('[data-sf=tickets] .fchips')), 'chip nêu "2 mục"');
check(/Phạm vi: Đơn vị vận chuyển: 2 mục/.test(await page.textContent('[data-sf-summary]')), 'dòng phạm vi');
await page.click('[data-sf=tickets] .fchip'); const back = await sumNums(); check(back[0] === base[0], 'bỏ chip → quay về tổng: ' + JSON.stringify(back));
await page.fill('[data-sf-q]', 'que son'); const q1 = await sumNums(); check(q1 && q1[0] > 0 && q1[0] <= base[0], 'tìm không dấu "que son": ' + JSON.stringify(q1));
await page.fill('[data-sf-q]', '92h 00903'); const q2 = await sumNums(); check(q2 && q2[0] > 0 && q2[0] < base[0], 'tìm biển số gõ khác kiểu: ' + JSON.stringify(q2));
await page.fill('[data-sf-q]', ''); await sumNums();
await page.fill('[data-sf-tu]', '15102026'); await page.fill('[data-sf-den]', '31/02/2026'); await page.dispatchEvent('[data-sf-den]', 'change');
check((await page.inputValue('[data-sf-tu]')) === '15/10/2026', 'ô ngày tự chèn dấu /: ' + (await page.inputValue('[data-sf-tu]')));
await page.click('[data-sf-reset]'); await sumNums();
await page.click('[data-sf-adv]'); await page.waitForSelector('[data-sf-drawer]'); await shot('32-filter-drawer');
await page.selectOption('[data-sf-field=trang_thai]', 'DA_TINH'); await page.click('.sfd-foot .btn.pri:has-text("Áp dụng")');
const priced = await sumNums(); check(priced && priced[0] === base[0], 'đã tính giá = tất cả (mẫu đã tính hết): ' + JSON.stringify(priced));
check(/Trạng thái tính giá: Đã tính giá/.test(await page.textContent('[data-sf=tickets] .fchips')), 'chip trạng thái tính giá');
// bộ lọc đã lưu theo màn hình
await page.click('[data-sf-adv]'); await page.waitForSelector('[data-sf-presets]'); await page.click('[data-sf-presets] button:has-text("Lưu bộ lọc hiện tại")');
await page.waitForSelector('.modal input'); await page.fill('.modal input', 'Chỉ đã tính giá'); await page.click('.modal .btn:not(.ghost)'); await page.waitForTimeout(300);
check((await page.locator('[data-sf-presets] option', { hasText: 'Chỉ đã tính giá' }).count()) === 1, 'bộ lọc đã lưu xuất hiện trong danh sách');
await page.click('.sfd-foot .btn:has-text("Hủy")'); await page.click('[data-sf-reset]'); await sumNums();
// bộ lọc đã lưu chỉ của màn hình này
await nav('statements'); await page.click('[data-sf-adv]'); await page.waitForSelector('[data-sf-presets]');
check((await page.locator('[data-sf-presets] option', { hasText: 'Chỉ đã tính giá' }).count()) === 0, 'bộ lọc đã lưu không lẫn sang màn khác');
await page.click('.sfd-foot .btn:has-text("Hủy")');
await nav('tickets'); await page.click('[data-sf-reset]'); await sumNums();
// Cửa sổ hẹp: tiêu đề giữ một dòng và cột cuối có thể cuộn vào vùng nhìn thấy.
await nav('tickets');
await page.setViewportSize({ width: 1100, height: 900 });
const ticketLayout = await page.locator('.tickets-table').evaluate((wrap) => {
  const title = document.querySelector('.tickets-heading h1');
  const range = document.createRange();
  range.selectNodeContents(title);
  const main = document.querySelector('#main');
  wrap.scrollLeft = wrap.scrollWidth;
  const status = wrap.querySelector('th:last-child').getBoundingClientRect();
  const frame = wrap.getBoundingClientRect();
  return range.getClientRects().length === 1 && main.scrollWidth <= main.clientWidth + 1 &&
    status.left >= frame.left && status.right <= frame.right + 1;
});
if (!ticketLayout) errors.push('Phiếu cân: tiêu đề hoặc cột Trạng thái bị cắt ở cửa sổ 1100px');
await page.setViewportSize({ width: 1440, height: 900 });
// xóa phiếu: chọn 2 dòng → hộp xóa (không bấm xóa)
await page.click('table.t tbody tr:nth-child(1) input[type=checkbox]'); await page.click('table.t tbody tr:nth-child(2) input[type=checkbox]');
await page.click('[data-act=del-selected]'); await page.waitForSelector('.modal'); await shot('23-delete-tickets');
await page.click('.modal .btn.ghost');
// explain
await nav('tickets'); await page.click('table.t tbody tr >> nth=0'); await page.waitForSelector('.modal'); await shot('22-explain');

// ---- Đối chiếu: file đối tác dựng từ phiếu HAK + lỗi cài sẵn
const { writeXlsx } = require('./helpers/xlsx.js');
const hakId = (await (await fetch('http://127.0.0.1:5191/api/catalog.options', { method: 'POST', body: JSON.stringify({ table: 'don_vi_van_chuyen' }) })).json()).data.find((x) => x.label === 'HAK').id;
const tk = (await (await fetch('http://127.0.0.1:5191/api/tickets.list', { method: 'POST', body: JSON.stringify({ filter: { don_vi_id: hakId }, limit: 1000 }) })).json()).data.rows;
const aoa = [['STT', 'Số phiếu', 'Biển số', 'Ngày', 'KL (kg)', 'Đơn giá', 'Thành tiền']];
tk.forEach((x, i) => aoa.push([i + 1, x.so_phieu, x.bien_so, x.ngay_can, x.kl_hang_kg, x.don_gia, x.tien_truoc_vat]));
aoa[2][4] += 100; aoa[3][5] = 200000; aoa.splice(4, 1);
const partner = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'vcui-')), 'doitac-hak.xlsx'); await writeXlsx(partner, aoa, 'BangKe');   // tệp sinh ra mỗi lần chạy: ghi vào thư mục tạm, không làm bẩn cây git
await page.click('.modal .btn:has-text("Đóng")');
await nav('reconcile'); await shot('23-recon-list');
await page.click('[data-act=new]'); await page.fill('[data-f=ten]', 'HAK – V.47');
await page.selectOption('[data-f=dv]', { label: 'HAK' });
const [fc3] = await Promise.all([page.waitForEvent('filechooser'), page.click('[data-act=pick]')]);
await fc3.setFiles(partner); await page.waitForSelector('[data-map=so_phieu]'); await shot('24-recon-mapping');
await page.click('[data-act=run]'); await page.waitForSelector('text=Kết quả: HAK'); await shot('25-recon-result');
const kq = await page.locator('.kpi small').allInnerTexts(); console.log('recon kpis', kq.join(' | '));
const info = await (await fetch('http://127.0.0.1:5191/api/app.info', { method: 'POST', body: '{}' })).json();
console.log('app.info', JSON.stringify(info.data.counts));
// ---- "Cần kiểm tra" ngay trong bước Kết quả của import: xử lý từng dòng / hàng loạt (giữ cũ, cập nhật có lý do)
{
  const ck = (ok, msg) => { if (!ok) errors.push('cần kiểm tra: ' + msg); };
  const api = async (c, a) => (await (await fetch('http://127.0.0.1:5191/api/' + c, { method: 'POST', body: JSON.stringify(a || {}) })).json()).data;
  const rows = (await api('tickets.list', { filter: {}, limit: 3 })).rows;
  const csv = ['Số phiếu,Biển số,Nơi xuất,Ngày giờ cân 1,KL hàng (kg)', ...rows.map((r) => `${r.so_phieu},${r.bien_so},${r.noi_xuat_goc || r.noi_xuat},${r.ngay_gio_can_1.slice(8, 10)}/${r.ngay_gio_can_1.slice(5, 7)}/${r.ngay_gio_can_1.slice(0, 4)} ${r.ngay_gio_can_1.slice(11, 19)},${r.kl_hang_kg + 100}`)].join('\n');
  const csvFile = path.join(out, 'xung-dot.csv'); fs.writeFileSync(csvFile, '\uFEFF' + csv);
  const runImport = async () => {
    await nav('import');
    const [fcx] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Chọn file phiếu cân' }).click()]);
    await fcx.setFiles(csvFile); await page.waitForSelector('[data-act=commit]');
    await page.click('[data-act=commit]'); await page.click('.modal .btn:has-text("Import")'); await page.waitForSelector('[data-result]', { timeout: 30000 });
  };
  await runImport();
  await page.waitForSelector('[data-review]'); await shot('37-import-can-kiem-tra');
  ck(/3 phiếu cần kiểm tra/.test(await page.textContent('[data-review]')), 'danh sách phải có 3 phiếu: ' + (await page.textContent('[data-review]')).slice(0, 120));
  await page.click('[data-act=bulk-keep]'); await page.click('.modal .btn:not(.ghost)'); await page.waitForTimeout(1500);
  ck((await page.locator('[data-review]').count()) === 0, 'giữ cũ tất cả → danh sách biến mất');
  ck((await api('tickets.list', { filter: { search: rows[0].so_phieu } })).rows.every((r) => r.kl_hang_kg === rows[0].kl_hang_kg || r.so_phieu !== rows[0].so_phieu), 'giữ cũ: KL không đổi');
  await runImport(); await page.waitForSelector('[data-review]');
  await page.click('[data-act=bulk-update]'); await page.waitForSelector('.modal input'); await page.fill('.modal input', 'Đối chiếu lại với phiếu cân gốc'); await page.click('.modal .btn:has-text("Đồng ý")');
  await page.waitForSelector('.modal .btn:not(.ghost)'); await page.click('.modal .btn:not(.ghost)'); await page.waitForTimeout(2000);
  ck((await page.locator('[data-review]').count()) === 0, 'cập nhật tất cả → danh sách biến mất');
  const after = (await api('tickets.list', { filter: { search: rows[0].so_phieu } })).rows.find((r) => r.so_phieu === rows[0].so_phieu);
  ck(after && after.kl_hang_kg === rows[0].kl_hang_kg + 100, 'cập nhật tất cả: KL phải đổi sang ' + (rows[0].kl_hang_kg + 100) + ', thực tế ' + (after && after.kl_hang_kg));
}

// ---- Cửa sổ nhỏ (820×600): các màn chính không làm trang cuộn ngang; focus bàn phím nhìn thấy được; chế độ Tối vẫn đạt
{
  await page.setViewportSize({ width: 820, height: 600 });
  for (const id of ['dashboard', 'import', 'review', 'tickets', 'lock', 'backup', 'statements']) {
    await page.evaluate((v) => App.go(v), id); await page.waitForTimeout(500);
    const w = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
    if (w.sw > w.iw + 2) errors.push(`cửa sổ nhỏ: màn ${id} cuộn ngang (${w.sw} > ${w.iw})`);
  }
  await page.evaluate(() => App.go('backup')); await page.waitForTimeout(400);
  await page.keyboard.press('Tab'); await page.keyboard.press('Tab');
  const focus = await page.evaluate(() => { const e = document.activeElement; if (!e || e === document.body) return null; const c = getComputedStyle(e); return { tag: e.tagName, outline: c.outlineStyle, ow: c.outlineWidth, shadow: c.boxShadow }; });
  if (!focus || (focus.outline === 'none' && (!focus.shadow || focus.shadow === 'none'))) errors.push('focus bàn phím không nhìn thấy: ' + JSON.stringify(focus));
  await page.setViewportSize({ width: 1440, height: 900 });
}

// ---- Phản hồi về chậm không được ghi đè màn đang mở; "Việc cần làm" nêu phạm vi và khớp màn đích
{
  const ck = (ok, msg) => { if (!ok) errors.push('nhất quán màn hình: ' + msg); };
  await page.route('**/api/reports.dashboard', async (route) => { await new Promise((r) => setTimeout(r, 1500)); await route.continue(); });
  await page.evaluate(() => { App.go('dashboard'); App.go('batches'); });     // mở Dashboard (chậm) rồi chuyển ngay sang Lịch sử import
  await page.waitForTimeout(2600);
  const h1s = await page.$$eval('#view h1', (els) => els.map((e) => e.textContent));
  ck(h1s.length === 1 && /import/i.test(h1s[0]), 'phản hồi chậm của Dashboard đã ghi đè màn Lịch sử import: ' + JSON.stringify(h1s));
  await page.unroute('**/api/reports.dashboard');
  // Bộ lọc đang bật không được làm lệch số "Việc cần làm" so với danh sách đích
  await page.evaluate(() => App.go('dashboard')); await page.waitForSelector('[data-todo]');
  const scopeTxt = await page.textContent('[data-todo]');
  ck(/toàn hệ thống/i.test(scopeTxt), 'khối Việc cần làm không nêu phạm vi toàn hệ thống: ' + scopeTxt.slice(0, 120));
  // bật bộ lọc đơn vị rồi bấm "Xem phiếu" của bước chưa tính giá: danh sách đích phải khớp số đếm toàn hệ thống (không còn bộ lọc ngầm)
  const todoN = await page.evaluate(async () => (await App.api('workflow.todo')).chua_tinh_gia);
  await page.evaluate(() => { App.state.filter.don_vi_id = [1]; });
  await page.evaluate(() => App.go('dashboard')); await page.waitForSelector('[data-todo]');
  if (todoN > 0) {
    await page.click('[data-todo] .todo-row.open button:has-text("Xem phiếu")'); await page.waitForTimeout(700);
    const shown = await page.evaluate(async () => (await App.api('tickets.count', { filter: App.cleanFilter(App.state.filter) })).kept);
    ck(shown === todoN, `danh sách đích (${shown}) ≠ số đếm Việc cần làm (${todoN}) khi đang có bộ lọc`);
  }
  await page.evaluate(() => { Object.keys(App.state.filter).forEach((k) => delete App.state.filter[k]); });
}

// ---- Ngưỡng KL cấu hình được + tùy chọn đọc nhiều khối
{
  const ck = (ok, msg) => { if (!ok) errors.push('tùy chọn nhập liệu: ' + msg); };
  await page.evaluate(() => App.go('settings')); await page.click('[data-settings-tab=tickets]'); await page.waitForSelector('[data-act=save-kl]');
  await page.fill('[data-f=kl-min]', '50'); await page.click('[data-act=save-kl]'); await page.waitForTimeout(600);
  const set1 = await page.evaluate(async () => (await App.api('settings.all')).kl_hop_ly);
  ck(set1 && set1.min_kg === 50 && set1.max_kg === 100000, 'lưu ngưỡng KL: ' + JSON.stringify(set1));
  await page.fill('[data-f=kl-min]', '100'); await page.click('[data-act=save-kl]'); await page.waitForTimeout(600);   // trả về mặc định
  await page.evaluate(() => App.go('import'));
  const [fcm] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Chọn file phiếu cân' }).click()]); await fcm.setFiles(path.resolve('tests/fixtures/sample-v47.xlsx'));
  await page.waitForSelector('[data-act=commit]');
  await page.getByRole('button', { name: '‹ Quay lại' }).click();
  await page.waitForSelector('[data-f=multi-block]');
  ck((await page.locator('[data-f=multi-block]').isChecked()) === false, 'tùy chọn nhiều khối phải mặc định tắt');
  await page.evaluate(() => App.go('dashboard'));
}

// ---- Kiểm tra toàn vẹn dữ liệu (chỉ đọc) từ màn Backup
{
  await page.evaluate(() => App.go('backup')); await page.waitForSelector('[data-act=integrity]');
  await page.click('[data-act=integrity]'); await page.waitForSelector('.modal h2');
  const title = await page.textContent('.modal h2');
  if (!/toàn vẹn|nhóm lỗi/.test(title)) errors.push('toàn vẹn: tiêu đề hộp thoại lạ: ' + title);
  await page.click('.modal .btn');
}

// ---- Phân quyền tùy chọn: bật → đăng xuất → màn đăng nhập → đăng nhập → ẩn mục theo quyền → tắt
{
  const ck = (ok, msg) => { if (!ok) errors.push('phân quyền: ' + msg); };
  await nav('settings');
  await page.getByRole('tab', { name: 'Tài khoản & đăng nhập' }).click();
  ck((await page.locator('[data-account-mode]').textContent()).includes('Một người sử dụng'), 'mặc định là một người sử dụng');
  await page.locator('[data-act=enable-auth]').click();
  const create = page.locator('.modal').filter({ hasText: 'Tạo tài khoản quản trị' });
  await create.getByLabel('Tên đăng nhập quản trị').fill('admin');
  await create.getByLabel('Họ và tên (khi tạo mới)').fill('Quản trị viên');
  await create.getByLabel('Mật khẩu', { exact: true }).fill('matkhau-manh-1');
  await create.getByLabel('Nhập lại mật khẩu').fill('matkhau-manh-1');
  await create.getByRole('button', { name: 'Lưu và bật đăng nhập' }).click();
  await create.waitFor({ state: 'hidden' });
  await nav('users');
  await page.waitForSelector('[data-user=admin]'); await shot('40-phan-quyen-bat');
  ck((await page.locator('[data-act=add-user]').count()) === 1, 'quản trị thấy nút thêm người dùng');
  await page.click('[data-act=logout]'); await page.waitForSelector('[data-login]');
  ck((await page.locator('#view *').count()) === 0, 'đăng xuất: nội dung bị xóa');
  await page.fill('[data-login] input[name=ten]', 'admin'); await page.fill('[data-login] input[name=mk]', 'sai-mat-khau');
  await page.click('[data-act=login]'); await page.waitForSelector('[data-login] .tag.red');
  await page.fill('[data-login] input[name=mk]', 'matkhau-manh-1'); await page.click('[data-act=login]');
  await page.waitForSelector('[data-user=admin]'); await page.waitForFunction(() => !document.querySelector('[data-login]'));
  await nav('settings');
  await page.getByRole('tab', { name: 'Tài khoản & đăng nhập' }).click();
  await page.locator('[data-act=disable-auth]').click();
  const disable = page.locator('.modal').filter({ hasText: 'Chuyển sang một người sử dụng' });
  await disable.getByLabel('Tên đăng nhập quản trị').fill('admin-khac');
  await disable.getByLabel('Mật khẩu quản trị').fill('matkhau-manh-1');
  await disable.getByRole('button', { name: 'Chuyển chế độ' }).click();
  await page.getByText('Nhập tên đăng nhập và mật khẩu của quản trị đang dùng', { exact: true }).waitFor();
  ck(await disable.isVisible(), 'sai tài khoản phải giữ hộp xác thực');
  await disable.getByLabel('Tên đăng nhập quản trị').fill('admin');
  await disable.getByRole('button', { name: 'Chuyển chế độ' }).click();
  await disable.waitFor({ state: 'hidden' });
  await page.waitForSelector('[data-act=enable-auth]');
  ck((await page.locator('[data-user]').count()) === 0, 'tắt phân quyền: không còn ô người dùng');
}

// Duyệt phiếu: cùng bộ lọc Nháp, màn nhập thấy phiếu còn bảng kê và số đếm báo cáo bằng 0.
{
  await page.evaluate(async () => {
    await App.api('settings.set', { key: 'duyet_phieu', value: { bat: true } });
    const data = await App.api('tickets.list', { filter: { chua_chot: true }, limit: 1 });
    const t = await App.api('tickets.get', { id: data.rows[0].id });
    await App.api('tickets.update', { id: t.id, data: { xe_tra_ve: t.xe_tra_ve ? 0 : 1 }, note: 'UI kiểm tra duyệt lại' });
    await App.refreshInfo();
    Object.keys(App.state.filter).forEach((k) => delete App.state.filter[k]);
    Object.assign(App.state.filter, { trang_thai: 'NHAP', don_vi_id: [t.don_vi_van_chuyen_id] });
  });
  await nav('tickets');
  await page.waitForSelector('[data-act=approve-filtered]');
  await page.waitForFunction(() => /Hiển thị 1\s*\//.test(document.body.innerText));
  await shot('41-phieu-nhap');
  await nav('statements');
  await page.waitForFunction(() => /Hiển thị 0\s*\//.test(document.body.innerText));
  if (!(await page.textContent('body')).includes('Số liệu báo cáo và chứng từ chỉ gồm phiếu đã duyệt.')) errors.push('thiếu phạm vi đã duyệt trên bảng kê');
  await shot('42-bang-ke-chan-nhap');
  await nav('tickets');
  await page.click('[data-act=approve-filtered]');
  await page.click('.modal .btn:not(.ghost)');
  await page.waitForFunction(() => /Hiển thị 0\s*\//.test(document.body.innerText));
  await page.evaluate(async () => {
    await App.api('settings.set', { key: 'duyet_phieu', value: { bat: false } });
    Object.keys(App.state.filter).forEach((k) => delete App.state.filter[k]);
  });
}

// Đổi lọc cùng màn: phản hồi rỗng về muộn phải bị bỏ qua sau phản hồi mới.
await nav('dashboard');
await page.route('**/api/reports.dashboard', async (route) => {
  const data = route.request().postDataJSON();
  if (data.search === 'NO-MATCH-RELEASE') await new Promise((resolve) => setTimeout(resolve, 800));
  await route.continue();
});
const delayed = page.waitForRequest((r) => r.url().endsWith('/api/reports.dashboard') && r.postDataJSON().search === 'NO-MATCH-RELEASE');
await page.fill('[data-sf-q]', 'NO-MATCH-RELEASE');
await delayed;
await page.fill('[data-sf-q]', '');
await page.waitForFunction(() => document.querySelector('.kpi b')?.textContent === '2.035');
await page.waitForTimeout(1100);
if (await page.textContent('.kpi b') !== '2.035') errors.push('phản hồi bộ lọc cũ ghi đè Dashboard');
await page.unroute('**/api/reports.dashboard');

// ---- 0.8.2: bảng giá chỉ sửa ghi chú/trạng thái; "Áp dụng" bảng tính đơn giá hiện xem trước + xác nhận
{
  const ck = (ok, msg) => { if (!ok) errors.push('bảng giá: ' + msg); };
  await nav('prices'); await page.waitForSelector('table.t tbody tr');
  await page.click('table.t tbody tr >> nth=0'); await page.waitForSelector('.modal');
  ck((await page.locator('.modal [data-f=don_gia_goc]').count()) === 0, 'cửa sổ sửa bảng giá không được còn ô đơn giá gốc');
  ck((await page.locator('.modal [data-f=vat_percent]').count()) === 0, 'cửa sổ sửa bảng giá không được còn ô VAT');
  ck((await page.locator('.modal [data-f=ghi_chu]').count()) === 1, 'phải còn ô ghi chú');
  ck((await page.locator('.modal [data-f=trang_thai]').count()) === 1, 'phải còn ô trạng thái');
  await shot('31-sua-bang-gia-han-che'); await page.click('.modal .btn.ghost');
  await nav('pricecalc'); await page.waitForSelector('[data-act=apply]');
  await page.locator('label.field:has-text("Giá dầu áp dụng") input').fill('25000'); await page.click('[data-act=apply]'); await page.waitForSelector('.modal');
  await page.fill('.modal input[type=date]', '2027-03-01'); await page.click('.modal .btn:not(.ghost)');
  await page.waitForSelector('.modal:has-text("Xem trước: mở giá mới")', { timeout: 10000 });
  ck((await page.locator('.modal:has-text("Xem trước: mở giá mới") th:has-text("Phiếu tính lại")').count()) >= 1, 'xem trước phải có cột số phiếu tính lại');
  ck((await page.locator('.modal:has-text("Xem trước: mở giá mới") th:has-text("Đóng giá cũ đến")').count()) >= 1, 'xem trước phải có cột đóng giá cũ');
  await shot('32-xem-truoc-ap-dung-gia'); await page.click('.modal:has-text("Xem trước") .btn.ghost');
}

// ---- 0.8.2: bật phân quyền + duyệt phiếu → nút theo vai trò (giao diện chỉ ẩn/hiện; máy chủ quyết định)
{
  const ck = (ok, msg) => { if (!ok) errors.push('vai trò: ' + msg); };
  const PW = 'matkhau-manh-1';
  const go = async (id) => { await page.evaluate((i) => App.go(i), id); await page.waitForTimeout(500); };
  const api = (c, a) => page.evaluate(async ([c, a]) => { try { return { ok: true, data: await App.api(c, a) }; } catch (e) { return { ok: false, error: e.message }; } }, [c, a || {}]);
  const loginAs = async (u) => { await page.evaluate(async ([u, pw]) => { await App.api('auth.login', { ten_dang_nhap: u, mat_khau: pw }); await App.refreshAuth(); await App.refreshInfo(); }, [u, PW]); };
  await page.evaluate(async (pw) => { await App.api('auth.enable', { ten_dang_nhap: 'admin', ho_ten: 'QT', mat_khau: pw }); await App.refreshAuth(); }, PW);
  for (const [u, r] of [['xem1', 'XEM'], ['nhap1', 'NHAP'], ['duyet1', 'DUYET']]) await api('auth.createUser', { ten_dang_nhap: u, ho_ten: u, vai_tro: r, mat_khau: PW });
  await api('settings.set', { key: 'duyet_phieu', value: { bat: true } });
  const t = (await api('tickets.list', { filter: { chua_chot: true }, limit: 1 })).data.rows[0];
  await api('tickets.update', { id: t.id, data: { xe_tra_ve: t.xe_tra_ve ? 0 : 1 }, note: 'UI vai trò' });
  await page.evaluate(() => { Object.keys(App.state.filter).forEach((k) => delete App.state.filter[k]); App.state.filter.trang_thai = 'NHAP'; });
  const visible = (sel) => page.evaluate((s) => [...document.querySelectorAll(s)].filter((e) => e.offsetParent !== null).length, sel);
  // DUYỆT: thấy nút duyệt
  await loginAs('duyet1'); await go('tickets'); await page.waitForSelector('table.t tbody tr');
  ck((await visible('[data-act=approve-selected]')) === 1, 'vai trò DUYET phải thấy nút duyệt phiếu đã chọn');
  ck((await visible('[data-act=approve-filtered]')) === 1, 'vai trò DUYET phải thấy nút duyệt tất cả Nháp');
  // NHẬP: không thấy nút duyệt; vẫn thấy nút xóa phiếu
  await loginAs('nhap1'); await go('tickets'); await page.waitForSelector('table.t tbody tr');
  ck((await visible('[data-act=approve-selected]')) === 0, 'vai trò NHAP không được thấy nút duyệt');
  ck((await visible('[data-act=del-selected]')) === 1, 'vai trò NHAP thấy nút xóa phiếu');
  await go('prices'); await page.waitForSelector('table.t tbody tr');
  ck((await visible('[data-act=newversion]')) === 0, 'vai trò NHAP không thấy "+ Phiên bản giá mới"');
  ck((await visible('[data-act=delprice]')) === 0, 'vai trò NHAP không thấy nút xóa bảng giá');
  // 0.8.3: nút giá dầu theo quyền BẢNG (gia_dau = duyet): NHAP không thấy nút xóa/thêm giá dầu
  await go('fuel'); await page.waitForSelector('[data-act=importfuel]', { state: 'attached' });
  ck((await page.locator('[data-act=delfuel]').count()) > 0, 'màn Giá dầu phải có nút xóa giá dầu trong DOM (dữ liệu mẫu có giá dầu)');
  ck((await visible('[data-act=delfuel]')) === 0, 'vai trò NHAP không thấy nút xóa giá dầu');
  ck((await visible('[data-act=addfuel]')) === 0, 'vai trò NHAP không thấy nút "+ Thêm giá" dầu');
  // XEM: không thấy bất kỳ nút ghi dữ liệu
  await loginAs('xem1'); await go('tickets'); await page.waitForSelector('table.t tbody tr');
  for (const a of ['approve-selected', 'approve-filtered', 'del-selected', 'del-filtered']) ck((await visible(`[data-act=${a}]`)) === 0, 'vai trò XEM không được thấy ' + a);
  await go('prices'); await page.waitForSelector('table.t tbody tr');
  for (const a of ['newversion', 'delprice']) ck((await visible(`[data-act=${a}]`)) === 0, 'vai trò XEM không được thấy ' + a);
  await go('lock');
  ck((await visible('[data-act=lock-create]')) === 0, 'vai trò XEM không thấy nút chốt kỳ');
  ck((await page.evaluate(() => window.__canWarnings.length)) === 0, 'App.can nhận chuỗi lạ: ' + (await page.evaluate(() => window.__canWarnings.join('; '))));
  const bad = await page.evaluate(() => App.can('tickets.approve')); ck(bad === false, 'can() với tên kênh phải trả false');
  ck((await page.evaluate(() => window.__canWarnings.length)) === 1, 'can() chuỗi lạ phải ghi cảnh báo');
  await page.evaluate(() => { window.__canWarnings.length = 0; });
  // dọn: đăng nhập admin, tắt phân quyền + duyệt
  await loginAs('admin');
  await api('settings.set', { key: 'duyet_phieu', value: { bat: false } }).catch(() => {});
  await page.evaluate(async (pw) => { await App.api('auth.disable', { ten_dang_nhap: 'admin', mat_khau: pw }); await App.refreshAuth(); await App.refreshInfo(); }, PW);
}

// ---- 0.8.2: cài đặt "Cho phép tự duyệt" + nhãn "Tự duyệt"
{
  const ck = (ok, msg) => { if (!ok) errors.push('tự duyệt: ' + msg); };
  await page.evaluate(() => document.querySelectorAll('.modal-bg, .modal-overlay, .overlay, .modal').forEach((m) => (m.closest('.modal-bg, .modal-overlay, .overlay') || m).remove()));
  await nav('settings'); await page.click('[data-settings-tab=tickets]'); await page.waitForSelector('[data-f=duyet-tu]');
  ck((await page.locator('[data-f=duyet-tu]').count()) === 1, 'phải có ô Cho phép tự duyệt');
  const st = await page.evaluate(() => App.api('settings.all'));
  ck(!st.duyet_phieu || !st.duyet_phieu.cho_tu_duyet, 'mặc định không cho tự duyệt');
}

// ---- 0.8.2: Cần kiểm tra — số liệu khác cho cùng phiếu thì NHÓM theo phiếu (k/n); nhập lại cùng dòng không nhân dòng chờ
{
  const ck = (ok, msg) => { if (!ok) errors.push('cần kiểm tra: ' + msg); };
  const res = await page.evaluate(async () => {
    const cand = (await App.api('tickets.list', { filter: { chua_chot: true }, limit: 200 })).rows.find((x) => x.ngay_gio_can_1 && x.ngay_gio_can_2 && x.can_lan_1 !== null && x.can_lan_1 !== undefined);
    const t = cand;
    const f = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)} ${iso.slice(11, 19)}`;
    const get = await App.api('tickets.get', { id: t.id });
    const mkRow = (extra) => [get.so_phieu, get.bien_so_goc, get.noi_xuat_goc, f(get.ngay_gio_can_1), f(get.ngay_gio_can_2), get.can_lan_1, get.can_lan_1 + 15000 + extra, 15000 + extra];
    const H = ['Số phiếu', 'Biển số', 'Nơi xuất', 'Giờ cân 1', 'Giờ cân 2', 'Cân 1', 'Cân 2', 'KL hàng'];
    const csv = (rows) => btoa(unescape(encodeURIComponent('\ufeff' + [H, ...rows].map((r) => r.join(';')).join('\r\n'))));
    const run = async (rows, name) => {
      const o = await App.api('import.open', { base64: csv(rows), fileName: name });
      const si = await App.api('import.sheetInfo', { token: o.token, sheetName: o.suggestedSheet });
      const pv = await App.api('import.preview', { token: o.token, sheetName: si.sheetName, headerRow: si.headerRow, mapping: si.mapping });
      await App.api('import.commit', { token: o.token }); return pv.counts;
    };
    const c1 = await run([mkRow(0)], 'x1.csv'); const c2 = await run([mkRow(0)], 'x2.csv'); const c3 = await run([mkRow(1000)], 'x3.csv');
    const g = (await App.api('import.pendingGroups')).find((x) => x.phieu_can_id === t.id);
    return { c1, c2, c3, n: g ? g.rows.length : 0, so_phieu: get.so_phieu, repeatedFile: csv([mkRow(0)]) };
  });
  ck(res.c1.conflict === 1, 'lần 1 phải là 1 dòng xung đột, thực tế ' + JSON.stringify(res.c1));
  ck(res.c2.pendingAlready === 1 && res.c2.conflict === 0, 'lần 2 (cùng dữ liệu) phải là "đã chờ kiểm tra", thực tế ' + JSON.stringify(res.c2));
  ck(res.c3.conflict === 1, 'lần 3 (số liệu khác) phải mở dòng chờ mới');
  ck(res.n === 2, 'nhóm phải có đúng 2 dòng chờ, thực tế ' + res.n);
  await nav('import');
  const [repeatedChooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Chọn file phiếu cân' }).click()]);
  await repeatedChooser.setFiles({ name: 'da-cho.csv', mimeType: 'text/csv', buffer: Buffer.from(res.repeatedFile, 'base64') });
  await page.locator('td .tag.gray').filter({ hasText: /^Đã chờ kiểm tra$/ }).waitFor();

  await page.evaluate(() => document.querySelectorAll('.modal-bg, .modal-overlay, .overlay, .modal').forEach((m) => (m.closest('.modal-bg, .modal-overlay, .overlay') || m).remove()));
  await nav('review'); await page.waitForSelector('[data-review] [data-group]');
  ck((await page.locator('[data-review] [data-group]').count()) === 2, 'màn Cần kiểm tra phải đánh dấu 2 dòng cùng phiếu (1/2, 2/2)');
  ck((await page.locator('[data-review] [data-group]:has-text("1/2"), [data-review] [data-group]:has-text("2/2")').count()) === 2, 'nhãn nhóm k/n');
  await shot('33-can-kiem-tra-nhom');
}

// ---- 0.8.2: danh mục cha–con: tiêu đề đường dẫn, xóa dòng con có xác nhận, đóng bằng click nền vẫn làm mới bảng cha
{
  const ck = (ok, msg) => { if (!ok) errors.push('cha–con: ' + msg); };
  await page.evaluate(() => document.querySelectorAll('.modal-bg, .modal-overlay, .overlay, .modal').forEach((m) => (m.closest('.modal-bg, .modal-overlay, .overlay') || m).remove()));
  await nav('cat:xe'); await page.waitForSelector('table.t tbody tr');
  const hits = []; const onReq = (rq) => { if (rq.url().endsWith('/api/catalog.list')) { try { hits.push(JSON.parse(rq.postData() || '{}')); } catch (e) { /* bỏ */ } } };
  page.on('request', onReq);
  await page.locator('table.t tbody tr >> nth=0').locator('button:has-text("Chi tiết")').click(); await page.waitForSelector('.modal h2');
  const title = await page.textContent('.modal h2');
  ck(/Xe .+ › Lịch sử đơn vị/.test(title), 'tiêu đề cửa sổ con phải dạng đường dẫn, thực tế "' + title + '"');
  await page.waitForSelector('.modal table.t tbody tr');
  // xóa dòng con: phải hỏi xác nhận (hộp thứ hai), Hủy thì không xóa
  const before = await page.locator('.modal table.t tbody tr').count();
  await page.locator('.modal table.t tbody tr >> nth=0').locator('[data-act=child-del]').click();
  await page.waitForFunction(() => document.querySelectorAll('.modal').length >= 2);
  ck((await page.locator('.modal').last().textContent()).includes('Xóa'), 'hộp xác nhận xóa dòng con');
  await shot('34-xoa-dong-con-xac-nhan');
  await page.locator('.modal').last().locator('.btn.ghost').click();
  await page.waitForTimeout(300);
  ck((await page.locator('.modal table.t tbody tr').count()) === before, 'Hủy xác nhận thì không được xóa dòng con');
  // đóng bằng click ra nền → bảng cha được tải lại (catalog.list table=xe không có parentId)
  hits.length = 0;
  await page.mouse.click(3, 3); await page.waitForTimeout(700);
  ck(hits.some((b) => b.table === 'xe' && !b.parentId), 'đóng cửa sổ con bằng click nền phải làm mới bảng cha, các gọi: ' + JSON.stringify(hits));
  page.off('request', onReq);
}

// ---- 0.8.2: màn Backup nhắc xuất ra ổ khác (chưa từng xuất → nhắc vàng; sau khi xuất → hết nhắc)
{
  const ck = (ok, msg) => { if (!ok) errors.push('backup: ' + msg); };
  await page.evaluate(() => document.querySelectorAll('.modal-bg, .modal-overlay, .overlay, .modal').forEach((m) => (m.closest('.modal-bg, .modal-overlay, .overlay') || m).remove()));
  await nav('backup'); await page.waitForSelector('[data-export-status]');
  ck((await page.getAttribute('[data-export-status]', 'data-export-status')) === 'nhac', 'chưa từng xuất ra ổ khác thì phải nhắc');
  ck((await page.textContent('[data-export-status]')).includes('Lần xuất ra ổ khác gần nhất'), 'phải hiện nhãn lần xuất gần nhất');
  await shot('35-backup-nhac-xuat');
}

console.log('errors:', errors.length ? errors : 'none');
await browser.close(); srv.close();
process.exit(errors.length ? 1 : 0);
