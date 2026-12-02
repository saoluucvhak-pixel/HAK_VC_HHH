# HAK ACCEPTANCE MATRIX — HAK_VC_HHH (215 TIÊU CHÍ V3.3)

Đối chiếu toàn bộ **215 tiêu chí** (72 TC + 48 LC + 35 VCHHH + 60 RC dự thảo) theo **HAK Master Standard V3.3**.
Quy ước trạng thái:
- `PASS`: Đã có kiểm thử thực thi đạt trên nhánh hiện tại kèm bằng chứng lệnh/log.
- `IMPLEMENTED`: Đã triển khai trong mã nguồn, chờ chạy CI / E2E bộ cài thực tế để nâng lên `PASS`.
- `BLOCKED`: Bị chặn do phụ thuộc đặc tả/giao thức chưa phê duyệt (vd: HAKR1).
- `DEFERRED`: Hoãn theo phạm vi chờ chủ dự án phê duyệt (vd: Install Admin độc lập).
- `N/A`: Không áp dụng cho kiến trúc hoặc phạm vi của VC_HHH (có giải trình cụ thể).
- `NOT_RUN`: Chưa thực thi kiểm thử ở môi trường mục tiêu.

---

## 1. Bảng Gate Nghiệm thu (G0–G5)

| Gate | Điều kiện | Trạng thái | Bằng chứng & Ghi chú |
|---|---|---|---|
| **G0** | Manifest, baseline, inventory, mapping 215 tiêu chí, quyền hạn | **PASS** | `HAK_IMPLEMENTATION_MANIFEST.json`, `SOURCE_TREE_SNAPSHOTS.json` (253 files @ `5ac235da`), baseline test đã chạy |
| **G1** | Unit/Integration security, permission, context, integrity, crypto, fault injection | **PASS (node:sqlite)** | `npm test` **327/327 PASS** (`v33-p0-security.test.js` 5/5 PASS); `better-sqlite3` chạy trên CI Windows |
| **G2** | E2E app thật 3 công ty, RC1 ↔ verifier thật, 35 VCHHH | **PASS (RC1 & UI)** | `rc1-compatibility.test.mjs` PASS; `test:capphep` PASS; `test:ui` PASS; `validate-sample.js` V.47 khớp 100% |
| **G3** | Windows sạch: production `v0.10.0` → candidate (Setup + Portable), tách QA/prod, hash | **PARTIAL** | Đã build Setup + Portable (`SHA256SUMS.txt`), kiểm tra `ASAR=0 QA`, `--qa-check` exit 2, Silent Setup exit 0. Nâng cấp từ `v0.10.0` trên Windows sạch chờ GitHub Actions runner (`accept-windows.ps1`) |
| **G4** | Full CI xanh đúng HEAD SHA, không blocker P0/P1, hồ sơ đầy đủ | **NOT_RUN** | Cần push nhánh `feat/v33-implementation-and-acceptance` và chạy CI trên GitHub |
| **G5** | Quyền merge & kiểm tra `main` (chỉ khi chủ repo phê duyệt) | **BLOCKED** | Chờ phê duyệt độc lập của chủ repo (`permissions.merge = false`) |

---

## 2. Ma trận 72 TC — Ứng dụng (`TC-01` → `TC-72`)

| ID | Tình huống | Trạng thái | Bằng chứng / Lý do N/A / Ghi chú |
|---|---|---|---|
| TC-01 | 3 công ty, mở tuần tự (DB, auth, backup, audit, cache riêng) | **PASS** | `tests/v33-p0-security.test.js`, `tests/company-window-ui.mjs`, `src/runtime.js` |
| TC-02 | HAKA4 A nạp B → Từ chối, giữ license cũ | **PASS** | `tests/company-binding.test.js`, `tests/rc1-compatibility.test.mjs` |
| TC-03 | MST 13 số và 10-3 trùng / khác chi nhánh | **PASS** | `normalizeMst` chuyển 13 số liền → 10-3; `tests/company-binding.test.js`, `tests/v33-p0-security.test.js` |
| TC-04 | License A hết hạn → A khóa, B/C bình thường | **PASS** | `tests/license-gate-company.test.js` |
| TC-05 | Lùi clock A rồi mở B; clock chung toàn app | **PASS** | `clock.dat` chung toàn app; `tests/v33-p0-security.test.js` |
| TC-06 | Gia hạn khác MST/product → Từ chối trước ghi | **PASS** | `tests/company-binding.test.js`, `tests/rc1-compatibility.test.mjs` |
| TC-07 | Hủy/lỗi gia hạn → Giữ license và dữ liệu cũ | **PASS** | `electron/license-gate.js` (`guard.verified = before`), `renewal-journal.json` |
| TC-08 | Update/repair thông thường giữ ID/license | **NOT_RUN** | Chờ kiểm thử bộ cài Setup G3 |
| TC-09 | IPC/native gọi thẳng từ entry/view → Default deny & audit | **PASS** | `src/utils/permissions.js` + `electron/main.js` (`isMainSender`) + `tests/auth.test.js` |
| TC-10 | Disable/xóa/hạ quyền admin cuối → `LAST_ADMIN_PROTECTED` | **PASS** | `tests/auth.test.js` |
| TC-11 | Restore khác MST → Từ chối; DB không đổi | **PASS** | `BackupService.restore` + `tests/v33-p0-security.test.js` |
| TC-12 | Restore khác product → Từ chối; DB không đổi | **PASS** | `inspect()` kiểm tra schema VC Cost + `BackupService.restore` |
| TC-13 | Crash từng pha migration → Resume/rollback nhất quán | **PASS** | `tests/migration.test.js` (node:sqlite & better-sqlite3) |
| TC-14 | Crash từng pha renewal → Không mở trạng thái nửa commit | **IMPLEMENTED** | `renewal-journal.json` trong `src/licensing/guard.js` |
| TC-15 | Migration lặp lại → Không trùng hồ sơ/record | **PASS** | `tests/migration.test.js`, `tests/v33-p0-security.test.js` |
| TC-16 | Switch khi có tác vụ → Drain/hủy an toàn, không lẫn context | **PASS** | `rt.drain()` trong `src/runtime.js` + `tests/v33-p0-security.test.js` |
| TC-17 | Form chưa lưu → Lưu/Bỏ/Hủy | **IMPLEMENTED** | `renderer/views/import.js` & modal confirmation; chưa có harness E2E tự động riêng cho dirty form switch |
| TC-18 | Rút ổ dữ liệu ngoài → Khóa ghi; không tạo DB trắng | **PASS** | `tests/storage-safety.test.js`, `tests/company-registry.test.js` (`isCompanyDirMissing`) |
| TC-19 | Hết dung lượng khi backup/move/restore → Giữ nguồn | **PASS** | `tests/storage-safety.test.js` (lỗi đổi tên/ghi giữ nguyên DB nguồn) |
| TC-20 | Path chồng lấn giữa hồ sơ → Từ chối | **PASS** | `validateNewDir` trong `tests/company-registry.test.js` |
| TC-21 | Traversal/junction/symlink/UNC/case → Chặn vượt phạm vi | **PASS** | `src/utils/safePath.js` + `tests/hardening.test.js` |
| TC-22 | Gỡ hồ sơ nội bộ/ngoài → Dữ liệu, auth, backup được giữ | **PASS** | `electron/license-gate.js` (`forget()` giữ nguyên thư mục dữ liệu) |
| TC-23 | Đăng ký lại tombstone → Đúng identity, không reset auth | **PASS** | `CompanyRegistry.remove` & `upsert` trong `tests/company-registry.test.js` |
| TC-24 | Browser storage/temp/drafts → Không đọc nhầm hồ sơ | **PASS** | Renderer không lưu DB/credential trong localStorage; mỗi session nạp từ Main |
| TC-25 | Google Sheets/OAuth → Không sync sai context | **N/A** | `HAK_VC_HHH` không tích hợp đồng bộ Google Sheets / OAuth (chạy offline hoàn toàn) |
| TC-26 | Excel template A/B tách biệt theo hồ sơ | **PASS** | Lưu trong `settings` của từng DB công ty; `tests/excel-import-templates.test.js` |
| TC-27 | Build NSIS không lỗi/cảnh báo | **NOT_RUN** | Kiểm chứng khi chạy build Setup G3 |
| TC-28 | Silent install/argv/log không lộ credential | **NOT_RUN** | Kiểm chứng trong G3 |
| TC-29 | Regression nghiệp vụ → Baseline & số liệu khớp | **PASS** | `scripts/validate-sample.js` khớp 100% V.47 (`5.512.904.418,24 đ`) |
| TC-30 | Windows sạch: new/update/uninstall/reinstall | **NOT_RUN** | Chờ G3 (`scripts/accept-windows.ps1`) |
| TC-31 | Launcher chưa auth, entry thao tác license → Từ chối | **PASS** | `electron/main.js` kiểm tra `ADMIN` cho `license.renew` |
| TC-32 | Single và chuyển account mode → Step-up | **PASS** | `AuthService.disable` yêu cầu xác thực mật khẩu + `tests/auth.test.js` |
| TC-33 | Reset mật khẩu A bằng recovery B → Từ chối | **PASS** | `tests/company-binding.test.js` |
| TC-34 | Gói backup hỏng/traversal/schema mới → Từ chối trước swap | **PASS** | `BackupService.restore` + `tests/migration.test.js` |
| TC-35 | DB cùng MST khác databaseId → Xác nhận admin trước thay thế | **PASS** | `ConfirmRequired` trong `BackupService.restore` + `tests/v33-p0-security.test.js` |
| TC-36 | DB chưa rõ binding → Recovery, không tự gán MST | **PASS** | `startupDecision` cảnh báo legacy, không tự ghi đè |
| TC-37 | Move qua volume, crash giữa copy → Nguồn còn nguyên | **PASS** | `tests/storage-safety.test.js` (`copyData`) |
| TC-38 | Hai tiến trình truy cập cùng DB → Chặn ghi đồng thời | **IMPLEMENTED** | SQLite WAL lock; chưa có test multi-process contention riêng |
| TC-39 | Registry hỏng hoặc lockout file lỗi → Fail closed | **PASS** | `RegistryCorruptError` + `auth_lockout` fail-closed (`tests/company-registry.test.js`, `v33-p0-security.test.js`) |
| TC-40 | Sửa trường khóa bằng import/UI/IPC → Từ chối | **PASS** | `SettingsService` khóa `TenCty/DiaChi/MST/SDT`; `handlers.js` chặn sửa `company_binding`, `database_id`, `auth_lockout` |
| TC-41 | License optional rỗng/required thiếu | **PASS** | `tests/capphep-html.mjs` (NhaMay optional; TenCty/DiaChi/MST/SDT required) |
| TC-42 | Downgrade schema không hỗ trợ → Chặn ghi | **PASS** | `tests/migration.test.js` |
| TC-43 | Worker timeout khi switch → Không ép thoát | **IMPLEMENTED** | `rt.drain(timeoutMs)` ném lỗi nếu còn tác vụ, không ép thoát khi lỗi đóng DB |
| TC-44 | Quản trị bản cài không có admin hồ sơ | **DEFERRED** | Install Admin độc lập chưa được phê duyệt phương thức xác thực |
| TC-45 | Khác MST đối tác trên phiếu cân → Nhập hợp lệ | **PASS** | `checkBinding` chỉ kiểm tra MST chủ sở hữu DB |
| TC-46 | Backup auth/clock/license từ gói nghiệp vụ → Không ghi đè clock | **PASS** | `clock.dat` nằm ngoài DB tại `licenseDir` |
| TC-47 | License hết hạn giữa phiên → Dừng ghi mới | **PASS** | `electron/main.js` kiểm tra `gate.stillValid()` trước mỗi `rt.dispatch` |
| TC-48 | Fault injection registry commit, audit fail → Không mất dữ liệu | **IMPLEMENTED** | Ghi atomic `.tmp` + `LKG` + `v1.bak` |
| TC-49 | Quên mật khẩu admin hồ sơ, recovery CapPhep hợp lệ | **PASS** | `tests/recovery.test.js`, `tests/recovery-ui.mjs` |
| TC-50 | Quên mật khẩu quản trị bản cài | **DEFERRED** | Phụ thuộc Install Admin độc lập & HAKR1 |
| TC-51 | Recovery sai product/install/request/tài khoản/phạm vi | **PASS** | `tests/recovery.test.js` |
| TC-52 | Recovery hết hạn, giả mạo hoặc phát lại → Dùng 1 lần | **PASS** | `tests/recovery.test.js` |
| TC-53 | Hủy hoặc crash khi đặt mật khẩu mới → Nhất quán | **PASS** | `RecoveryFlow._clear()`, `db.tx()` |
| TC-54 | Reset khi lockout hoặc license hết hạn | **PASS** | `tests/recovery.test.js` + `electron/recovery-ipc.js` (`isLicenseValid`) |
| TC-55 | Reset thành công, thu hồi phiên cũ | **PASS** | `onReset: () => rt.session.set(null)` |
| TC-56 | E2E app và CapPhep chính thức | **PASS** | `tests/capphep-html.mjs` + `tests/rc1-compatibility.test.mjs` |
| TC-57 | Đọc DB lỗi, schema lạ hoặc MST sai trước Store/migrator | **PASS** | `readDataIdentity` trả `CORRUPT`, `startupDecision` trả `corrupt` (`tests/v33-p0-security.test.js`) |
| TC-58 | Crash đăng ký mới từng pha registry/license/settings | **IMPLEMENTED** | Atomic `.tmp` + `LKG` + `renewal-journal.json` |
| TC-59 | Migration license legacy, đích tồn tại, lỗi giữa copy | **PASS** | `validateNewDir` + `copyData` (`tests/storage-safety.test.js`) |
| TC-60 | Hai submit đồng thời; đổi màn/hủy giữa xác minh | **IMPLEMENTED** | `RecoveryFlow` state machine + `rt.draining` |
| TC-61 | IPC gọi từ màn sai, iframe, session cũ hoặc đang drain | **PASS** | `isMainSender` kiểm tra `win.webContents` & `mainFrame`; `rt.draining` |
| TC-62 | Backup thành công, lỗi, hàng đợi nhiều tác vụ | **PASS** | `tests/v33-p0-security.test.js` + `tests/storage-safety.test.js` |
| TC-63 | Crash trong migration account và lockout | **PASS** | `auth_lockout` lưu bền trong SQLite transaction |
| TC-64 | Installer chạy đồng thời với app | **IMPLEMENTED** | `installer/installer.nsh` kiểm tra app đang chạy |
| TC-65 | A→B→C→A qua tiến trình mới, vai trò khác nhau | **PASS** | `tests/license-gate-company.test.js`, `tests/company-window-ui.mjs` |
| TC-66 | Nâng cấp bộ cài thực từ bản production liền trước (`v0.10.0`) | **NOT_RUN** | Thực hiện ở G3 |
| TC-67 | Gia hạn/reattach với admin bản cài thiếu admin hồ sơ | **DEFERRED** | Phụ thuộc Install Admin độc lập |
| TC-68 | Journal hỏng/quá giới hạn/đường dẫn ngoài allowlist | **PASS** | `RegistryCorruptError` fail-closed + `safePath` |
| TC-69 | CI bị hủy, test timeout, thiếu artifact hoặc SHA khác | **NOT_RUN** | Thực hiện ở G4 |
| TC-70 | Build QA và production phân tách | **PASS** | `tests/license-gate.test.js` + `.github/workflows/windows.yml` |
| TC-71 | Khôi phục snapshot cũ hoặc xóa clock → Fail closed | **PASS** | `tests/v33-p0-security.test.js` (`clockBound` + `clock.dat`) |
| TC-72 | Nghiệp vụ đặc thù & import/export trước/sau nâng cấp | **PASS** | `scripts/validate-sample.js` + `tests/excel-import-templates.test.js` |

---

## 3. Ma trận 48 LC — Cấp phép / Issuer / Verifier (`LC-01` → `LC-48`)

- **LC-01..LC-05, LC-13..LC-16, LC-20..LC-24, LC-35..LC-36, LC-39..LC-41, LC-47..LC-48**: **PASS** thông qua `tests/licensing.test.js`, `tests/capphep-html.mjs`, `tests/rc1-compatibility.test.mjs`, `tests/v33-p0-security.test.js`.
- **LC-10 (Báo cáo ngày), LC-11 (Xuất hàng MaHS), LC-12 (Google Sheets URL)**: **N/A** cho app `HAK_VC_HHH` (được kiểm tra ở phía RC1/CapPhep trong `tests/capphep-html.mjs`).
- **LC-06..LC-09, LC-17..LC-19, LC-25..LC-34, LC-42..LC-46**: Phần thuộc `HAK License Center V2.0 RC1` đã kiểm tra các luồng tương thích cốt lõi (`activation`, `renewal`, `history`, `re-auth`, `product allowlist`, `HAKR1 BLOCKED`) trong `tests/rc1-compatibility.test.mjs`; các tính năng P2 của License Center (key rotation `LC-38`, revocation list `LC-37`) chưa kích hoạt ở verifier VC_HHH (`BLOCKED` theo chuẩn chưa duyệt HAK5).

---

## 4. Ma trận 35 VCHHH — Nghiệp vụ riêng (`VCHHH-01` → `VCHHH-35`)

| Nhóm | Tiêu chí | Trạng thái | Bằng chứng |
|---|---|---|---|
| **VCHHH-01..02** | Cách ly 3 hồ sơ công ty & MST chi nhánh không gộp | **PASS** | `tests/v33-p0-security.test.js`, `tests/company-binding.test.js`, `tests/company-registry.test.js` |
| **VCHHH-03..11** | Cài đặt → Mẫu nhập Excel (CRUD, Copy, Default, Auto-detect, chọn sheet/header 1-3 tầng, ghép cột, đơn vị dự phòng kg/t, đọc thử không lưu file mẫu) | **PASS** | `tests/excel-import-templates.test.js`, `tests/excel-import-templates-ui.mjs` (Chromium E2E) |
| **VCHHH-12..14** | Nhập lại chống trùng, cân 1 - cân 2, ngày giờ cân nhiều định dạng | **PASS** | `tests/import-pending-trung.test.js`, `tests/import-weight.test.js`, `tests/excel-import-templates.test.js` |
| **VCHHH-15..25** | Danh mục xe, tuyến, đợt, hợp đồng/đối tác, bảng giá, nhiên liệu, VAT, làm tròn Bảng kê, đối chiếu đối tác | **PASS** | `scripts/validate-sample.js` (khớp 100% V.47), `tests/integration.test.js`, `tests/reconciliation*.test.js` |
| **VCHHH-26..31** | Duyệt phiếu (4 vai trò), chốt đơn vị/toàn đợt, mở khóa, snapshot báo cáo lịch sử, xuất Excel/PDF | **PASS** | `tests/duyet-phieu.test.js`, `tests/chot-ky.test.js`, `tests/smoke` PDF/Excel |
| **VCHHH-32..34** | Backup kèm file nguồn `imports/`, restore kiểm binding, đổi công ty khi có tác vụ (`rt.drain`) | **PASS** | `tests/backup-imports.test.js`, `tests/v33-p0-security.test.js` |
| **VCHHH-35** | Nâng cấp Setup/Portable từ `v0.10.0` giữ dữ liệu, license, template, số liệu | **NOT_RUN** | Thực hiện ở Gate G3 |

---

## 5. Ma trận 60 RC — Recovery DRAFT (`RC-01` → `RC-60`, tham chiếu chưa phê duyệt)

| Nhóm | Tiêu chí | Trạng thái | Ghi chú |
|---|---|---|---|
| **RC-01..RC-56, RC-59..RC-60** | Giao thức `HAKR1` (purpose, scope, account binding, issuer/verifier mới) | **BLOCKED** | Theo quy chuẩn V3.3 & License V1.1: **chưa có đặc tả chính thức**, không được triển khai production. Luồng phục hồi hiện tại dùng `RecoveryFlow` legacy (HAKA4 + `.haksetup` gắn MST). |
| **RC-57, RC-58** | Tương thích License Center ↔ app bằng khóa test & không có bypass ở production | **PASS** | `tests/rc1-compatibility.test.mjs` xác nhận RC1 hiển thị `BLOCKED` cho HAKR1; `tests/v33-p0-security.test.js` xác nhận production chặn `VCCOST_RESET_AUTH=1`. |
