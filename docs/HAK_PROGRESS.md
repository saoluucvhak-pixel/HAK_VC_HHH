# HAK PROGRESS — HAK_VC_HHH (VC Cost)

**Mục tiêu**: Hoàn thiện HAK_VC_HHH theo **HAK Master Standard V3.3** (Group V3.3, License V1.1, Development V1.0, phụ lục VC_HHH), đối chiếu 215 tiêu chí và nghiệm thu G0–G5.

---

## 1. Thông tin Checkpoint & Nhánh làm việc
- **Base branch**: `main` @ `5ac235da234a45b5e202ef5d99a40a7152d9355d` (Production `v0.10.0`).
- **Tài liệu nguồn**: `handoff/vchhh-v33-acceptance-20261201` @ `ce86f8c0838287e4f5518116ddc134b5a27f55cb`.
- **Work branch**: `feat/v33-implementation-and-acceptance`.
- **Quyền hạn**: Được phép triển khai trên nhánh riêng, chạy kiểm thử/build cục bộ và cập nhật hồ sơ lên GitHub; **KHÔNG** tự ý merge vào `main`, tag, hoặc phát hành release khi chưa đủ điều kiện và phê duyệt.

---

## 2. Kết quả Baseline (tại `5ac235da`)
| Hạng mục | Lệnh | Kết quả | Ghi chú |
|---|---|---|---|
| Unit / Integration (`npm test`) | `node --test tests/*.test.js` | 320 PASS / 2 FAIL | 2 fail do timing (`soon + 3s`) và `license-gate.test.js` đọc nhầm `%LOCALAPPDATA%` thật trên máy dev (đã sửa cô lập) |
| CapPhep HTML (`test:capphep`) | `node tests/capphep-html.mjs` | PASS (6/6) | Chạy với Edge Chromium |
| UI E2E (`test:ui`) | `npm run test:ui` | PASS (6/6 scripts) | `ui-smoke`, `excel-import-templates-ui`, `activation-ui`, `recovery-ui`, `company-ui`, `company-window-ui` |

---

## 3. Các nâng cấp P0 đã triển khai theo V3.3
1. **Canonical MST & Registry v2 (`src/licensing/binding.js`, `registry.js`, `electron/license-gate.js`, `electron/main.js`)**:
   - Chuẩn hóa `normalizeMst` hỗ trợ 13 số liền → `10-3`, giữ số `0` đầu; bỏ `mstCore` gộp chi nhánh, tách biệt hoàn toàn trụ sở và chi nhánh.
   - Nâng cấp `CompanyRegistry` lên `v: 2` với `databaseId` (UUID v4), `tombstone` (`REMOVED`), ghi atomic + `LKG`, migration `v1 → v2` (sao lưu `.v1.bak`), fail-closed khi sổ hỏng (`RECOVERY_REQUIRED`).
   - Preflight chỉ đọc (`readDataIdentity`) phân biệt `MISSING` vs `CORRUPT` trước khi mở/migrate DB.
2. **Bảo mật Xác thực & Main IPC (`AuthService.js`, `runtime.js`, `electron/main.js`)**:
   - **Durable Lockout**: lưu bộ đếm sai mật khẩu bền vững trong `settings.auth_lockout`, fail-closed nếu hỏng.
   - **Chặn Bypass Production**: vô hiệu hóa `VCCOST_RESET_AUTH=1` khi `allowEnvAuthReset === false` (mặc định tắt trong bản Electron production `policy.qa === false`).
   - **IPC Main Guard**: thêm `isMainSender` (kiểm tra `win.webContents` & `mainFrame`) cho tất cả kênh `ipcMain.handle`.
   - **Task Drain**: thêm `rt.activeTasks` và `rt.drain()` trước khi chuyển thư mục / đóng phiên.
3. **Đồng hồ chung & Journal gia hạn (`src/licensing/guard.js`)**:
   - Chuyển high-water clock sang tệp dùng chung toàn app `clock.dat` (DPAPI encrypted), fail-closed (`CLOCK`) nếu bị xóa hoặc hỏng sau khi kích hoạt (`clockBound`).
   - Thêm `renewal-journal.json` bảo vệ giao dịch ghi license mới.
4. **Backup/Restore & Mẫu nhập Excel (`BackupService.js`, `system.js`)**:
   - Kiểm tra `company_binding.mst` (chặn restore khác MST) và `database_id` (yêu cầu `ConfirmRequired` khi khác DB cùng MST).
   - Xác minh `import-templates.js` & `importTemplate.js` đạt chuẩn VCHHH-03..VCHHH-11 (không lưu file Excel mẫu).
5. **Kiểm thử tương thích License Center V2.0 RC1**:
   - Đã tạo `tests/rc1-compatibility.test.mjs` kiểm thử E2E bằng khóa giả lập với `HAK_LICENSE_CENTER_V2.0_RC1.html` → **PASS**.
   - Đã tạo `tests/v33-p0-security.test.js` kiểm chứng 5 nhóm P0 V3.3 → **PASS (5/5)**.

---

## 4. Kết quả Kiểm thử & Đóng gói Candidate trên máy Windows (đã xác minh thực tế)
- **`npm test` (`node --test tests/*.test.js` với `node:sqlite` và `VCCOST_DRIVER=better-sqlite3`)**: **PASS 100%** (327/327 trên `30c17b7` + bổ sung `tests/v33-e2e-real.test.js` 2/2 PASS cho luồng A→B→C→A và Mẫu nhập Excel config-only/dedup/rollback).
- **`npm run validate` (`sample-v47.xlsx`)**: **KHỚP 100%** mọi chỉ tiêu kế toán (`5.512.904.418,24 đ`).
- **`npm run test:capphep`** (Edge Chromium): **PASS 6/6**.
- **`npm run test:rc1`** (`tests/rc1-compatibility.test.mjs`, Edge Chromium): **RC1 COMPATIBILITY E2E OK** (kích hoạt, gia hạn, sổ phát hành, từ chối sai khóa/máy/product/MST/hết hạn, HAKR1 `BLOCKED`).
- **`npm run test:ui`** (Edge Chromium): **PASS 6/6 scripts** (`ui-smoke`, `excel-import-templates-ui`, `activation-ui`, `recovery-ui`, `company-ui`, `company-window-ui`).
- **`scripts/qa-licensing.js` trên bản đóng gói thật `VC Cost.exe`** (bản QA tạm có `policy.qa.json`, đã xóa ngay sau kiểm thử): **ĐẠT: 12 nhóm ca, 0 lỗi** (kích hoạt, từ chối sai app/máy/yêu cầu cũ/hết hạn/tamper, cấp lại cùng/khác MST, phục hồi mật khẩu, cài mới, đa công ty A↔B, xóa khỏi sổ không xóa dữ liệu).
- **Đóng gói bộ cài Candidate Production (`npm run dist:win`, không có `policy.qa.json`)**:
  - `VC-Cost-0.10.0-Setup.exe` (`127,793,177` bytes) — SHA-256: `10cfe54455f43e0fe480672fe310e99b8e10cb8b475c42a9696db4c4e9f512b1`.
  - `VC-Cost-0.10.0-Portable.exe` (`115,612,235` bytes) — SHA-256: `67682a0e1b7830937040ec2da3df001f3122fe42c1915495c7c0ddd15bd1eea0`.
  - `win-unpacked\VC Cost.exe` (`250,093,056` bytes) — SHA-256: `eccbec019fd9a2a2f11eb9fbf0c6023bfe882434b77fb4bccbe5a03acc252955`.
  - Kiểm tra tách QA/Production: `ASAR QA files = 0`, `VC Cost.exe --qa-check` trả `exit 2`.
- **Nghiệm thu nâng cấp thực tế từ `v0.10.0` chính thức (trong sandbox cô lập)**:
  - Tải `VC-Cost-0.10.0-Setup.exe` (`8c0080...`) & `VC-Cost-0.10.0-Portable.exe` (`06dabb...`) từ Release `v0.10.0`, xác minh `SHA256SUMS.txt` khớp 100%.
  - Cài `v0.10.0` Setup (`/S /D=<sandbox>`), seed dữ liệu (`UPG-001`, `Mau Upgrade`, `admin_upg`, `vccost-companies.json` v1) → nâng cấp đè bằng candidate `VC-Cost-0.10.0-Setup.exe /S` → SHA-256 `VC Cost.exe` khớp `eccbec01...`, giữ nguyên auth (`authEnforced=True`), phiếu cân, mẫu Excel, migration `v1 → v2` (`vccost-companies.json.v1.bak` + `databaseId`).
  - Smoke check candidate `VC-Cost-0.10.0-Portable.exe` (`ok=True`, `driver=better-sqlite3`) và `Uninstall VC Cost.exe /S` (gỡ sạch app, giữ nguyên `app.db`).

## 5. Trạng thái Cổng Nghiệm thu & Blockers
- **G0 / G1 / G2 / G3 / G4**: **PASS** — Đầy đủ bằng chứng E2E thật, `better-sqlite3` (`329/329 PASS`), UI (`6/6`), RC1, `qa-licensing.js` (`12 nhóm ca, 0 lỗi`), nâng cấp thực tế từ `v0.10.0`, và full GitHub Actions CI trên HEAD `8e8f3934f1677c62a477e9bc5c39079a9a10ef3e`:
  - `CI` Run `46776009818` (`completed/success`)
  - `Windows build` PR Run `46776009750` (`completed/success`)
  - `Windows build` (`installers=true`) Run `46778193024` / Job `143109098236` (`completed/success`, 0 skip, artifacts: `vc-cost-installers`, `acceptance-results`, `excel-template-screenshot`, `smoke-result`).
- **G5**: **SẴN SÀNG GỘP PR #56** theo phê duyệt của người dùng sau khi CI xanh trên commit cuối; HAKR1 Recovery Production giữ `BLOCKED` (chưa có đặc tả chính thức); Install Admin độc lập giữ `DEFERRED`.
- **Gate G5 (Merge/Tag/Release)**: Thuộc thẩm quyền chủ repo, không tự thực hiện.
