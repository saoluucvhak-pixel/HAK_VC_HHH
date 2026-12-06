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
   - `npm test`: **352 pass + 1 skip (DPAPI chỉ-Windows) trên Linux**; trên Windows (`windows.yml`) chạy cả test DPAPI (`tests/*.test.js` gồm `v33-p0-security.test.js`, `v33-e2e-real.test.js`, `v33-gap-closure.test.js`, `v33-final-closure.test.js`)
   - `npm run test:ui`: **6/6 PASS** (`ui-smoke.mjs`, `excel-import-templates-ui.mjs`, `activation-ui.mjs`, `recovery-ui.mjs`, `company-ui.mjs`, `company-window-ui.mjs`)
   - `npm run test:rc1`: **PASS** (`RC1 COMPATIBILITY E2E OK`)
   - `npm run test:capphep`: **PASS** (`HAK-CapPhep chuẩn OK`)
   - `npm run validate -- tests/fixtures/sample-v47.xlsx <out>`: **PASS** (khớp 100% V.47: `2.035` phiếu, `38.563.700 kg`, `5.512.904.418,24 đ`)
   - `powershell -NoProfile -ExecutionPolicy Bypass -File electron/install-admin-windows.ps1 -CompileOnly`: **PASS** (exit `0`)
   - Kiểm tra artifact phát hành chính thức từ GitHub Actions Run `47611901956` / Release `v0.11.0` (Run `47614007451`, `sourceSha: f885feed5f595ae700930a76fdddb1c687f73602`, hậu kiểm `47622291886` & `47622496280`: `ASAR_QA_COUNT=0`, 5 cờ `--qa-*` exit `2`, payload equivalence `5449` vs `5450` tệp chỉ khác `policy.qa.json`, `NSIS_INTERACTIVE_GUI_PASS`, `NSIS_EDGE_CASES_PASS`, `P2.LIFECYCLE`):
     - `VC-Cost-0.11.0-Setup.exe` SHA-256: `f59fdae09a0c7a9c299e2c9b1186736133f2d8878df06b4e2568a8779bad52eb`
     - `VC-Cost-0.11.0-Portable.exe` SHA-256: `5a0fa147b06dd1a497ba4f21370dbef716878655682679af66e76d54e4562aa9`
     - *Ghi chú dựng lại EXE*: Bộ cài được dựng lại sau khi bộ cài ứng viên ban đầu (`3e92b2ae…`/`73fcc86c…`) được nghiệm thu; chỉ thay đổi `docs/` giữa `977791c` và `f885feed`, mã ứng dụng không đổi.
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
| **B01** | **PARTIAL** — `P2.LIFECYCLE` (`47633943518`/`146033662071`) & V.47 (`CI` `47636060904`) đạt theo phần; `b01-release-exe-results.json` (MST `0401447476`) chưa gắn `run/job`, `installId` và kiểm chứng `licenseRequired: false` sau mở lại trên hồ sơ đã kích hoạt | Xem [PRODUCTION_LICENSE_REQUEST_GUIDE.md](PRODUCTION_LICENSE_REQUEST_GUIDE.md) |
| **B02** | **PARTIAL** — Đã đạt trên EXE phát hành (`f59fdae0…`): `NSIS_INTERACTIVE_GUI_PASS`, `NSIS_EDGE_CASES_PASS`, `P2.LIFECYCLE`, `CREDU_ACL_DPAPI_PASS`, `W08` ACL/LogonUser, và 2 ca Standard User `P4.SU.QA_CHECK`/`P4.SU.GATE`/`UI_WINDOW` trên Windows cô lập (`su-two-cases-results.json`, trong khi runner headless `47633943518` bị `BLOCKED_ENV`); phần CredUI desktop tương tác (`W08`) chờ nhân sự KCS | Xem [WINDOWS_MANUAL_ACCEPTANCE_CHECKLIST.md](WINDOWS_MANUAL_ACCEPTANCE_CHECKLIST.md) |
| **B05** | Recovery `HAKR1`/`HAKRA1` mới ở mức QA (chưa bật production) | Chờ phê duyệt wire/trust/cutover O04 |
| **B06** | KCS độc lập kiểm định trên bản sạch đúng HEAD SHA & ký xác nhận | Chủ sở hữu chỉ định người/Agent kiểm độc lập |
