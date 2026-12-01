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

## 4. Kết quả Kiểm thử & Đóng gói Candidate trên máy Windows
- **`npm test` (`node --test tests/*.test.js`)**: **327/327 PASS (0 FAIL)** (`duration ~247s`, gồm cả `tests/v33-p0-security.test.js`).
- **`npm run validate` (`sample-v47.xlsx`)**: **KHỚP 100%** mọi chỉ tiêu kế toán (`5.512.904.418,24 đ`).
- **`npm run test:capphep`** (Edge Chromium): **PASS 6/6**.
- **`npm run test:rc1`** (`tests/rc1-compatibility.test.mjs`, Edge Chromium): **RC1 COMPATIBILITY E2E OK** (kích hoạt, gia hạn, sổ phát hành, từ chối sai khóa/máy/product/MST/hết hạn, HAKR1 `BLOCKED`).
- **`npm run test:ui`** (Edge Chromium): **PASS 6/6 scripts** (`ui-smoke`, `excel-import-templates-ui`, `activation-ui`, `recovery-ui`, `company-ui`, `company-window-ui`).
- **Đóng gói bộ cài Candidate (`npm run dist:win`)**:
  - `VC-Cost-0.10.0-Setup.exe` — SHA-256: `d52d7babf646c1253293a066e9918960e6b1de5671d834a992786b7d014960d8` (Silent install `/S` exit `0`).
  - `VC-Cost-0.10.0-Portable.exe` — SHA-256: `bf0900ffb7bea9306c80816dd0c3a92e6b4401edb12440e1b4da025b828ef3d5`.
  - Kiểm tra tách QA/Production: `ASAR QA files count = 0`, `VC Cost.exe --qa-check` trả `exit 2`, chưa kích hoạt trả `licenseRequired: true`.

## 5. Lỗi còn mở / Blockers / Deferred
- **HAKR1 Recovery Production**: `BLOCKED` (chưa có đặc tả giao thức chính thức & issuer).
- **Install Admin độc lập**: `DEFERRED` (chưa có phê duyệt phương thức xác thực riêng từ chủ dự án).
- **Nghiệm thu Windows sạch (`accept-windows.ps1`) & Full CI đúng HEAD SHA**: cần chạy trên GitHub Actions (`windows-latest`) sau khi push nhánh `feat/v33-implementation-and-acceptance` (trên máy dev đang có dữ liệu `%APPDATA%\VCCost` thật nên không chạy xóa/tạo đè `%APPDATA%` thật).
- **Gate G5 (Merge/Tag/Release)**: Thuộc thẩm quyền chủ repo, không tự thực hiện.
