# HỒ SƠ KIỂM ĐỊNH ĐỘC LẬP KCS — B06 / P0-04

**Trạng thái kiểm định:** Đã chạy kiểm định đọc-chỉ độc lập bằng Subagent KCS (`Independent KCS Auditor`, conv `cc8dd13a-ebf3-4b78-9077-c64200dd00d7`, `0 P0`, `3 P1` thuộc B01/B05/CI SHA, `4 P2` đã khắc phục); phần ký duyệt nhân sự KCS độc lập giữ `SELF_REVIEW` chờ người kiểm định được chủ sở hữu chỉ định xác nhận.  
**Repository:** `https://github.com/saoluucvhak-pixel/HAK_VC_HHH`  
**Nhánh / PR:** `codex/v33-licensing-acceptance` ([PR #57](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/pull/57))  
**Base (`main`):** `adfe936741d74f0def1fdcfb2f0f618e2c53005c`  
**Bộ tiêu chuẩn hợp nhất:** `handoff/v33-consolidated-20261202` (`23d3366688d2cb9041cf10a4a5effbd773a454e5`)  
**Production liền trước:** `v0.10.0` (`5ac235da234a45b5e202ef5d99a40a7152d9355d`)  
**Phiên bản mục tiêu:** `0.11.0` (đã được chủ sở hữu phê duyệt tại `VCHHH-D01`; merge/tag/release chờ phê duyệt riêng).

---

## 1. Danh sách bằng chứng kỹ thuật để KCS đối chiếu

1. **Diff & Phạm vi mã nguồn**:
   - Lệnh đối chiếu: `git diff adfe936741d74f0def1fdcfb2f0f618e2c53005c..HEAD --stat`
   - Không sửa đổi `Product ID` (`com.hakgroup.vccost`), `App ID` (`vn.hak.vccost`), public key production, 4 vai trò (`ADMIN`, `NHAP`, `DUYET`, `XEM`), hoặc công thức nghiệp vụ đã duyệt.
   - Không chứa `policy.qa.json` hoặc `test-issuer` trong bản phát hành (`ASAR QA = 0`, `--qa-check` trả mã `2`).
2. **Kiểm thử tự động đã chạy thực tế**:
   - `npm test`: **353/353 PASS** (toàn bộ `tests/*.test.js` gồm `v33-p0-security.test.js`, `v33-e2e-real.test.js`, `v33-gap-closure.test.js`, `v33-final-closure.test.js`)
   - `npm run test:ui`: **6/6 PASS** (`ui-smoke.mjs`, `excel-import-templates-ui.mjs`, `activation-ui.mjs`, `recovery-ui.mjs`, `company-ui.mjs`, `company-window-ui.mjs`)
   - `npm run test:rc1`: **PASS** (`RC1 COMPATIBILITY E2E OK`)
   - `npm run test:capphep`: **PASS** (`HAK-CapPhep chuẩn OK`)
   - `npm run validate -- tests/fixtures/sample-v47.xlsx <out>`: **PASS** (khớp 100% V.47: `2.035` phiếu, `38.563.700 kg`, `5.512.904.418,24 đ`)
   - `powershell -NoProfile -ExecutionPolicy Bypass -File electron/install-admin-windows.ps1 -CompileOnly`: **PASS** (exit `0`)
   - Kiểm tra artifact đóng gói cục bộ Windows `0.11.0` (`ASAR_QA_COUNT=0`, `SETUP_QA_EXIT=2`, `PORTABLE_QA_EXIT=2`, `NSIS_INTERACTIVE_GUI_PASS`, `V0110_LIFECYCLE_PASS`, `CREDU_ACL_DPAPI_PASS`):
     - `VC-Cost-0.11.0-Setup.exe` SHA-256: `3e92b2ae9f730cd4661bcd029e27978c469623b25016ca3434380f6b9da8ef3b`
     - `VC-Cost-0.11.0-Portable.exe` SHA-256: `73fcc86c36fecdc06aadec0036a154f713a31ad3e51f6af98174e0a12794ea0b`
     - *Lưu ý*: Bộ cài chính thức phát hành luôn lấy từ run Windows CI trên đúng HEAD SHA của PR #57.
3. **Ma trận & Hồ sơ G0–G5**:
   - [HAK_ACCEPTANCE_MATRIX.md](HAK_ACCEPTANCE_MATRIX.md)
   - [HAK_CONFORMANCE_REPORT.md](HAK_CONFORMANCE_REPORT.md)
   - [HAK_PROGRESS.md](HAK_PROGRESS.md)
   - [HAK_IMPLEMENTATION_MANIFEST.json](HAK_IMPLEMENTATION_MANIFEST.json)
4. **Quy trình Rollback**:
   - Gỡ cài đặt bản ứng viên (`/S` hoặc Control Panel — giữ nguyên thư mục dữ liệu và `app.db`).
   - Cài lại `VC-Cost-0.10.0-Setup.exe` (SHA-256: `8c0080bcf2dbe2414491f9fa5f8eb4f28b48e0069c0d205b194f6a11fca17f11`) hoặc thay lại `VC-Cost-0.10.0-Portable.exe` (`06dabb2d40ea71abc59619b1ac9cbc29f2d9f87c5ebee8c7c74654a269e3b593`).
   - Nếu đã nâng cấp DB từ phiên bản cũ hơn, khôi phục bản sao `*_PRE_MIGRATION.db` trong thư mục `backups/`.

---

## 2. Khoảng trống & Phụ thuộc còn mở cần KCS / Chủ sở hữu xác nhận

| Blocker | Nội dung | Hướng dẫn xử lý |
|---|---|---|
| **B01** | **ĐÃ ĐẠT (PASS)** — Nghiệm thu nâng cấp `v0.10.0` → `v0.11.0` (Setup & Portable) và rollback bằng giấy phép **production** thật (MST `0401447476`), giữ nguyên V.47 / 4 vai trò / mẫu Excel / DPAPI | Xem [PRODUCTION_LICENSE_REQUEST_GUIDE.md](PRODUCTION_LICENSE_REQUEST_GUIDE.md) |
| **B02** | **PARTIAL** — Đã đạt tự động 10/12 mục (`W01..W07`, `W09`, `W10`, `W12`); chỉ còn 2 thao tác Standard User (`W08`, `W11-SU`) | Xem [WINDOWS_MANUAL_ACCEPTANCE_CHECKLIST.md](WINDOWS_MANUAL_ACCEPTANCE_CHECKLIST.md) |
| **B05** | Recovery `HAKR1`/`HAKRA1` mới ở mức QA (chưa bật production) | Chờ phê duyệt wire/trust/cutover O04 |
| **B06** | KCS độc lập kiểm định trên bản sạch đúng HEAD SHA & ký xác nhận | Chủ sở hữu chỉ định người/Agent kiểm độc lập |
