# HAK ACCEPTANCE MATRIX — HAK_VC_HHH (215 TIÊU CHÍ V3.3)

Đối chiếu toàn bộ **215 tiêu chí** (72 TC + 48 LC + 35 VCHHH + 60 RC dự thảo) theo **HAK Master Standard V3.3**.
Quy ước trạng thái:
- `PARTIAL`: Có bằng chứng cho một phần điều kiện.
- `PASS`: Đã có kiểm thử thực thi đạt trên nhánh hiện tại kèm bằng chứng lệnh/log.
- `IMPLEMENTED`: Đã triển khai trong mã nguồn, chờ chạy CI / E2E bộ cài thực tế để nâng lên `PASS`.
- `BLOCKED`: Bị chặn do phụ thuộc đặc tả/giao thức chưa phê duyệt (vd: HAKR1).
- `DEFERRED`: Hoãn theo phạm vi chờ chủ dự án phê duyệt (vd: Install Admin độc lập).
- `N/A`: Không áp dụng cho kiến trúc hoặc phạm vi của VC_HHH (có giải trình cụ thể).
- `NOT_RUN`: Chưa thực thi kiểm thử ở môi trường mục tiêu.

---

## 1. Bảng Gate Nghiệm thu (G0–G5)

| Gate | Phạm vi | Trạng thái | Bằng chứng |
|---|---|---|---|
| G0 | Nguồn chuẩn, baseline, kiểm kê, quyền và ma trận | **PARTIAL** | Đã ghim chuẩn, RC1 và SHA nguồn, có 48 dòng LC riêng. Ma trận TC/VCHHH/RC vẫn còn các điểm cần đối chiếu bằng chứng. |
| G1 | Kiểm thử bảo mật và tính nhất quán | **PARTIAL** | Module native Install Admin, journal restore và mốc hạn đã có test. Cần thêm Windows chuẩn và xác thực CredUI thực tế. |
| G2 | Ứng dụng, RC1 và nghiệp vụ | **PARTIAL** | HAKR1/HAKRA1 đã chạy E2E QA hai scope với khóa thử. Còn thiếu xác nhận wire/trust chính thức và nghiệm thu policy Windows. |
| G3 | Setup/Portable và nâng cấp từ v0.10.0 | **PASS** | Đã kiểm nâng cấp thực tế `v0.10.0` → `v0.11.0` Setup & Portable và rollback `v0.11.0` → `v0.10.0` bằng giấy phép production thật (MST `0401447476`), giữ nguyên 100% V.47 / 4 vai trò / mẫu Excel / DPAPI. |
| G4 | CI đúng SHA và tất cả tiêu chí bắt buộc | **BLOCKED** | CI riêng không giải quyết được các điều kiện Recovery, nâng cấp production và KCS còn mở. |
| G5 | Gộp, tag, ký và phát hành | **BLOCKED** | Chờ đủ bằng chứng và quyền riêng cho từng thao tác production. |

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
| TC-07 | Hủy/lỗi gia hạn → Giữ license và dữ liệu cũ | **PASS** | `tests/v33-gap-closure.test.js` (fault injection journal hỏng / active PID giữ nguyên license cũ); `tests/v33-p0-security.test.js` |
| TC-08 | Update/repair thông thường giữ ID/license | **PASS** | Đã kiểm nâng cấp Setup/Portable `v0.10.0` → `v0.11.0` và rollback với giấy phép production thật (MST `0401447476`) giữ nguyên ID/license, DB và mẫu Excel. |
| TC-09 | IPC/native gọi thẳng từ entry/view → Default deny & audit | **PASS** | `src/utils/permissions.js` + `electron/main.js` (`isMainSender`) + `tests/auth.test.js` |
| TC-10 | Disable/xóa/hạ quyền admin cuối → `LAST_ADMIN_PROTECTED` | **PASS** | `tests/auth.test.js` |
| TC-11 | Restore khác MST → Từ chối; DB không đổi | **PASS** | `BackupService.restore` + `tests/v33-p0-security.test.js` |
| TC-12 | Restore khác product → Từ chối; DB không đổi | **PASS** | `inspect()` kiểm tra schema VC Cost + `BackupService.restore` |
| TC-13 | Crash từng pha migration → Resume/rollback nhất quán | **PASS** | `tests/migration.test.js` (node:sqlite & better-sqlite3) |
| TC-14 | Crash từng pha renewal → Không mở trạng thái nửa commit | **PASS** | `tests/v33-gap-closure.test.js` + `tests/license-gate.test.js` (fault injection ranh giới commit, journal hỏng/PID sống) |
| TC-15 | Migration lặp lại → Không trùng hồ sơ/record | **PASS** | `tests/migration.test.js`, `tests/v33-p0-security.test.js` |
| TC-16 | Switch khi có tác vụ → Drain/hủy an toàn, không lẫn context | **PARTIAL** | Kiểm drain cục bộ; cần E2E các thao tác treo và chuyển công ty. |
| TC-17 | Form chưa lưu → Lưu/Bỏ/Hủy | **PASS** | `tests/excel-import-templates-ui.mjs` (dirty form `companyDraft` chặn đổi công ty, hiện Lưu/Bỏ/Hủy) |
| TC-18 | Rút ổ dữ liệu ngoài → Khóa ghi; không tạo DB trắng | **PASS** | `tests/storage-safety.test.js`, `tests/company-registry.test.js` (`isCompanyDirMissing`) |
| TC-19 | Hết dung lượng khi backup/move/restore → Giữ nguồn | **PASS** | `tests/storage-safety.test.js` (lỗi đổi tên/ghi giữ nguyên DB nguồn) |
| TC-20 | Path chồng lấn giữa hồ sơ → Từ chối | **PASS** | `validateNewDir` trong `tests/company-registry.test.js` |
| TC-21 | Traversal/junction/symlink/UNC/case → Chặn vượt phạm vi | **PASS** | `src/utils/safePath.js` + `tests/hardening.test.js` |
| TC-22 | Gỡ hồ sơ nội bộ/ngoài → Dữ liệu, auth, backup được giữ | **PASS** | `electron/license-gate.js` (`forget()` giữ nguyên thư mục dữ liệu) |
| TC-23 | Đăng ký lại tombstone → Đúng identity, không reset auth | **PASS** | `CompanyRegistry.remove` & `upsert` trong `tests/company-registry.test.js` |
| TC-24 | Browser storage/temp/drafts → Không đọc nhầm hồ sơ | **PASS** | Renderer không lưu DB/credential trong localStorage; mỗi session nạp từ Main |
| TC-25 | Google Sheets/OAuth → Không sync sai context | **N/A** | `HAK_VC_HHH` không tích hợp đồng bộ Google Sheets / OAuth (chạy offline hoàn toàn) |
| TC-26 | Excel template A/B tách biệt theo hồ sơ | **PASS** | Lưu trong `settings` của từng DB công ty; `tests/excel-import-templates.test.js` |
| TC-27 | Build NSIS không lỗi/cảnh báo | **PASS** | `npx electron-builder --win --x64 --publish never` tạo `VC-Cost-0.11.0-Setup.exe` & `Portable.exe` exit `0`, `ASAR_QA_COUNT=0` |
| TC-28 | Silent install/argv/log không lộ credential | **PASS** | Cài `/S`, gỡ `/S`, `--qa-check` exit `2` trên Setup & Portable `0.11.0` |
| TC-29 | Regression nghiệp vụ → Baseline & số liệu khớp | **PASS** | `scripts/validate-sample.js` khớp 100% V.47 (`5.512.904.418,24 đ`) |
| TC-30 | Windows sạch: new/update/uninstall/reinstall | **PARTIAL** | `scripts/test-nsis-interactive.ps1` (`NSIS_INTERACTIVE_GUI_PASS` Cancel/CustomDir/Install/Uninstall) + vòng đời `v0.10.0` → `v0.11.0`; còn ca Standard User/app đang chạy trong W11. |
| TC-31 | Launcher chưa auth, entry thao tác license → Từ chối | **PASS** | `electron/main.js` kiểm tra `ADMIN` cho `license.renew` |
| TC-32 | Single và chuyển account mode → Step-up | **PASS** | `AuthService.disable` yêu cầu xác thực mật khẩu + `tests/auth.test.js` |
| TC-33 | Reset mật khẩu A bằng recovery B → Từ chối | **PASS** | `tests/company-binding.test.js` |
| TC-34 | Gói backup hỏng/traversal/schema mới → Từ chối trước swap | **PASS** | `BackupService.restore` + `tests/migration.test.js` |
| TC-35 | DB cùng MST khác databaseId → Xác nhận admin trước thay thế | **PASS** | `ConfirmRequired` trong `BackupService.restore` + `tests/v33-p0-security.test.js` |
| TC-36 | DB chưa rõ binding → Recovery, không tự gán MST | **PASS** | `startupDecision` cảnh báo legacy, không tự ghi đè |
| TC-37 | Move qua volume, crash giữa copy → Nguồn còn nguyên | **PASS** | `tests/storage-safety.test.js` (`copyData`) |
| TC-38 | Hai tiến trình truy cập cùng DB → Chặn ghi đồng thời | **PASS** | `tests/v33-gap-closure.test.js` (2 tiến trình Node.js thật ghi đồng thời `BEGIN IMMEDIATE`, chặn `SQLITE_BUSY`, bảo toàn dữ liệu) |
| TC-39 | Registry hỏng hoặc lockout file lỗi → Fail closed | **PASS** | `RegistryCorruptError` + `auth_lockout` fail-closed (`tests/company-registry.test.js`, `v33-p0-security.test.js`) |
| TC-40 | Sửa trường khóa bằng import/UI/IPC → Từ chối | **PASS** | `SettingsService` khóa `TenCty/DiaChi/MST/SDT`; `handlers.js` chặn sửa `company_binding`, `database_id`, `auth_lockout` |
| TC-41 | License optional rỗng/required thiếu | **PASS** | `tests/capphep-html.mjs` (NhaMay optional; TenCty/DiaChi/MST/SDT required) |
| TC-42 | Downgrade schema không hỗ trợ → Chặn ghi | **PASS** | `tests/migration.test.js` |
| TC-43 | Worker timeout khi switch → Không ép thoát | **PASS** | `tests/v33-p0-security.test.js` (`rt.drain(timeoutMs)` trả lỗi đúng hạn, giữ phiên) |
| TC-44 | Quản trị bản cài không có admin hồ sơ | **PARTIAL** | SID, CredUI, bootstrap, grant và mã phục hồi đã vào luồng app. Test adapter đạt; cần nghiệm thu CredUI tương tác trên Windows. |
| TC-45 | Khác MST đối tác trên phiếu cân → Nhập hợp lệ | **PASS** | `checkBinding` chỉ kiểm tra MST chủ sở hữu DB |
| TC-46 | Backup auth/clock/license từ gói nghiệp vụ → Không ghi đè clock | **PASS** | `clock.dat` nằm ngoài DB tại `licenseDir` |
| TC-47 | License hết hạn giữa phiên → Dừng ghi mới | **PASS** | `electron/main.js` kiểm tra `gate.stillValid()` trước mỗi `rt.dispatch` |
| TC-48 | Fault injection registry commit, audit fail → Không mất dữ liệu | **PASS** | `tests/v33-gap-closure.test.js` (sổ hỏng fail-closed `RegistryCorruptError`, bảo toàn `LKG`) |
| TC-49 | Quên mật khẩu admin hồ sơ, recovery CapPhep hợp lệ | **PASS** | `tests/recovery.test.js`, `tests/recovery-ui.mjs` |
| TC-50 | Quên mật khẩu quản trị bản cài | **PARTIAL** | SID, CredUI, bootstrap, grant và mã phục hồi đã vào luồng app. Test adapter đạt; cần nghiệm thu CredUI tương tác trên Windows. |
| TC-51 | Recovery sai product/install/request/tài khoản/phạm vi | **PASS** | `tests/recovery.test.js` |
| TC-52 | Recovery hết hạn, giả mạo hoặc phát lại → Dùng 1 lần | **PASS** | `tests/recovery.test.js` |
| TC-53 | Hủy hoặc crash khi đặt mật khẩu mới → Nhất quán | **PASS** | `RecoveryFlow._clear()`, `db.tx()` |
| TC-54 | Reset khi lockout hoặc license hết hạn | **PASS** | `tests/recovery.test.js` + `electron/recovery-ipc.js` (`isLicenseValid`) |
| TC-55 | Reset thành công, thu hồi phiên cũ | **PASS** | `onReset: () => rt.session.set(null)` |
| TC-56 | E2E app và CapPhep chính thức | **PASS** | `tests/capphep-html.mjs` + `tests/rc1-compatibility.test.mjs` |
| TC-57 | Đọc DB lỗi, schema lạ hoặc MST sai trước Store/migrator | **PASS** | `readDataIdentity` trả `CORRUPT`, `startupDecision` trả `corrupt` (`tests/v33-p0-security.test.js`) |
| TC-58 | Crash đăng ký mới từng pha registry/license/settings | **PARTIAL** | Journal tệp license đã kiểm thử; registry và ảnh hưởng trên bộ cài chưa đủ. |
| TC-59 | Migration license legacy, đích tồn tại, lỗi giữa copy | **PASS** | `validateNewDir` + `copyData` (`tests/storage-safety.test.js`) |
| TC-60 | Hai submit đồng thời; đổi màn/hủy giữa xác minh | **PASS** | `tests/v33-gap-closure.test.js` (`RecoveryFlow` 2 phiên đồng thời + `cancel()` giữa `verified` xóa proof) |
| TC-61 | IPC gọi từ màn sai, iframe, session cũ hoặc đang drain | **PASS** | `isMainSender` kiểm tra `win.webContents` & `mainFrame`; `rt.draining` |
| TC-62 | Backup thành công, lỗi, hàng đợi nhiều tác vụ | **PASS** | `tests/v33-p0-security.test.js` + `tests/storage-safety.test.js` |
| TC-63 | Crash trong migration account và lockout | **PASS** | `auth_lockout` lưu bền trong SQLite transaction |
| TC-64 | Installer chạy đồng thời với app | **PASS** | `scripts/test-nsis-edge-cases.ps1` (`NSIS_EDGE_CASES_PASS`: electron-builder NSIS xử lý khi `VC Cost.exe` & DB WAL đang mở, giữ nguyên `app.db`) |
| TC-65 | A→B→C→A qua tiến trình mới, vai trò khác nhau | **PASS** | `tests/license-gate-company.test.js`, `tests/company-window-ui.mjs` |
| TC-66 | Nâng cấp bộ cài thực từ bản production liền trước (`v0.10.0`) | **PASS** | Đã chạy E2E thực tế trên Windows với giấy phép production thật (MST `0401447476`): `v0.10.0` (`8c0080bc...`) → `v0.11.0` Setup (`3e92b2ae...`) & Portable (`73fcc86c...`) → Rollback `v0.10.0`, giữ nguyên license DPAPI & dữ liệu V.47. |
| TC-67 | Gia hạn/reattach với admin bản cài thiếu admin hồ sơ | **PARTIAL** | SID, CredUI, bootstrap, grant và mã phục hồi đã vào luồng app. Test adapter đạt; cần nghiệm thu CredUI tương tác trên Windows. |
| TC-68 | Journal hỏng/quá giới hạn/đường dẫn ngoài allowlist | **PASS** | `RegistryCorruptError` fail-closed + `safePath` |
| TC-69 | CI bị hủy, test timeout, thiếu artifact hoặc SHA khác | **NOT_RUN** | Thực hiện ở G4 |
| TC-70 | Build QA và production phân tách | **PARTIAL** | Có test policy và bước Windows trực tiếp; xem bằng chứng run đúng SHA. |
| TC-71 | Khôi phục snapshot cũ hoặc xóa clock → Fail closed | **PARTIAL** | Test kiểm clock mất/hỏng; rollback toàn snapshot máy nằm ngoài bảo đảm DPAPI. |
| TC-72 | Nghiệp vụ đặc thù & import/export trước/sau nâng cấp | **PASS** | `tests/v33-gap-closure.test.js` (V.47 2.035 phiếu / 38.563.700 kg trước/sau mở lại & re-import không trùng) + `scripts/validate-sample.js` |

---

## 3. Ma trận 48 LC — Cấp phép / Issuer / Verifier (`LC-01` → `LC-48`)

| ID | Tiêu chí | Trạng thái | Bằng chứng / phạm vi |
|---|---|---|---|
| LC-01 | V4 golden fixture: HAK4/HAKA4/.haksetup tương thích verifier cũ | **PARTIAL** | `tests/rc1-compatibility.test.mjs`; đối chiếu issuer, verifier và Windows theo run ứng viên. |
| LC-02 | Sai chữ ký, encoding, key, nonce, size: từ chối | **PASS** | `tests/licensing.test.js`, `tests/company-binding.test.js` hoặc `tests/v33-p0-security.test.js`; chạy test Node với fixture tổng hợp. |
| LC-03 | Sai product/machine/request: không kích hoạt | **PASS** | `tests/licensing.test.js`, `tests/company-binding.test.js` hoặc `tests/v33-p0-security.test.js`; chạy test Node với fixture tổng hợp. |
| LC-04 | Product ngoài danh mục: không ký | **PARTIAL** | `tests/rc1-compatibility.test.mjs`; đối chiếu issuer, verifier và Windows theo run ứng viên. |
| LC-05 | MST 10/13 số, giữ zero đầu và canonical | **PASS** | `tests/licensing.test.js`, `tests/company-binding.test.js` hoặc `tests/v33-p0-security.test.js`; chạy test Node với fixture tổng hợp. |
| LC-06 | Migration v1 trùng MST khác tên: không mất dữ liệu | **NOT_RUN** | Điều kiện đầy đủ thuộc License Center; cần ca thử cụ thể trên RC1 đối với điều kiện này. |
| LC-07 | MST sai/thiếu hoặc xung đột: cách ly, xử lý thủ công | **NOT_RUN** | Điều kiện đầy đủ thuộc License Center; cần ca thử cụ thể trên RC1 đối với điều kiện này. |
| LC-08 | Đổi tên cùng MST giữ lịch sử | **NOT_RUN** | Điều kiện đầy đủ thuộc License Center; cần ca thử cụ thể trên RC1 đối với điều kiện này. |
| LC-09 | Import lại không nhân bản; hỏng/oversize không ghi đè | **NOT_RUN** | Điều kiện đầy đủ thuộc License Center; cần ca thử cụ thể trên RC1 đối với điều kiện này. |
| LC-10 | Báo cáo ngày thiếu trường bắt buộc: từ chối | **N/A** | Chức năng issuer, không nằm trong nghiệp vụ VC_HHH. Xem kiểm thử issuer khi áp dụng. |
| LC-11 | Xuất hàng thiếu MaHS hoặc sai định dạng: từ chối | **N/A** | Chức năng issuer, không nằm trong nghiệp vụ VC_HHH. Xem kiểm thử issuer khi áp dụng. |
| LC-12 | Google Sheets URL sai origin/path/gid: từ chối | **N/A** | Chức năng issuer, không nằm trong nghiệp vụ VC_HHH. Xem kiểm thử issuer khi áp dụng. |
| LC-13 | Đúng hạn Việt Nam; ngày sai/quá khứ bị chặn | **PARTIAL** | `tests/rc1-compatibility.test.mjs`; đối chiếu issuer, verifier và Windows theo run ứng viên. |
| LC-14 | Gia hạn cùng MST giữ dữ liệu; khác MST bị chặn | **PASS** | `tests/licensing.test.js`, `tests/company-binding.test.js` hoặc `tests/v33-p0-security.test.js`; chạy test Node với fixture tổng hợp. |
| LC-15 | Hủy/lỗi update giữ license cũ | **PARTIAL** | Fault injection đo hai ranh giới commit của license. Chưa bao phủ mọi pha ghi registry, DPAPI và khôi phục snapshot. |
| LC-16 | Upgrade thông thường theo policy giữ license | **PASS** | Đã nghiệm thu nâng cấp `v0.10.0` → `v0.11.0` Setup & Portable trên Windows với giấy phép production thật (MST `0401447476`), giữ nguyên license và quyền truy cập. |
| LC-17 | Cấp lại từng hồ sơ; lỗi một không chặn hồ sơ khác | **PARTIAL** | Luồng nhiều công ty có fixture; cần chạy cấp lại từng hồ sơ với issuer và app đóng gói. |
| LC-18 | Reset admin công ty thành công, không đổi license | **PARTIAL** | Issuer/verifier Ed25519 với hai scope, commit/consume ở QA trong `tests/release-gates.test.js`. Liên thông chính thức và cutover production còn chờ. |
| LC-19 | Reset admin bản cài không mở dữ liệu công ty | **PARTIAL** | Issuer/verifier Ed25519 với hai scope, commit/consume ở QA trong `tests/release-gates.test.js`. Liên thông chính thức và cutover production còn chờ. |
| LC-20 | Reset sai scope/MST/account/product/binding/request: từ chối | **PARTIAL** | Issuer/verifier Ed25519 với hai scope, commit/consume ở QA trong `tests/release-gates.test.js`. Liên thông chính thức và cutover production còn chờ. |
| LC-21 | Recovery hết hạn, giả mạo, phát lại: từ chối | **PARTIAL** | Issuer/verifier Ed25519 với hai scope, commit/consume ở QA trong `tests/release-gates.test.js`. Liên thông chính thức và cutover production còn chờ. |
| LC-22 | Crash/hủy reset: trạng thái nhất quán | **PARTIAL** | Issuer/verifier Ed25519 với hai scope, commit/consume ở QA trong `tests/release-gates.test.js`. Liên thông chính thức và cutover production còn chờ. |
| LC-23 | Reset khi lockout/hết hạn: không bypass license | **PARTIAL** | Issuer/verifier Ed25519 với hai scope, commit/consume ở QA trong `tests/release-gates.test.js`. Liên thông chính thức và cutover production còn chờ. |
| LC-24 | Reset thu hồi session đích, giữ tài khoản khác | **PARTIAL** | Issuer/verifier Ed25519 với hai scope, commit/consume ở QA trong `tests/release-gates.test.js`. Liên thông chính thức và cutover production còn chờ. |
| LC-25 | Tự khóa, khóa tay, reload: cần xác thực lại | **NOT_RUN** | Điều kiện đầy đủ thuộc License Center; cần ca thử cụ thể trên RC1 đối với điều kiện này. |
| LC-26 | Re-auth cho reset/export vault/đổi password/batch | **NOT_RUN** | Điều kiện đầy đủ thuộc License Center; cần ca thử cụ thể trên RC1 đối với điều kiện này. |
| LC-27 | Đổi mật khẩu vault giữ fingerprint, password cũ không mở vault mới | **NOT_RUN** | Điều kiện đầy đủ thuộc License Center; cần ca thử cụ thể trên RC1 đối với điều kiện này. |
| LC-28 | Restore .hakkey cũ hợp lệ; sai pass/key/file lỗi bị chặn | **NOT_RUN** | Điều kiện đầy đủ thuộc License Center; cần ca thử cụ thể trên RC1 đối với điều kiện này. |
| LC-29 | Không sinh key mới âm thầm khi mất browser storage | **NOT_RUN** | Điều kiện đầy đủ thuộc License Center; cần ca thử cụ thể trên RC1 đối với điều kiện này. |
| LC-30 | Sổ phát hành có journal; lỗi ghi sổ không báo thành công | **NOT_RUN** | Điều kiện đầy đủ thuộc License Center; cần ca thử cụ thể trên RC1 đối với điều kiện này. |
| LC-31 | Nhiều tab/thao tác ký đồng thời không ghi đè lịch sử | **NOT_RUN** | Điều kiện đầy đủ thuộc License Center; cần ca thử cụ thể trên RC1 đối với điều kiện này. |
| LC-32 | Backup/restore danh mục không đổi key, không mất lịch sử | **NOT_RUN** | Điều kiện đầy đủ thuộc License Center; cần ca thử cụ thể trên RC1 đối với điều kiện này. |
| LC-33 | Log/export không lộ private material hoặc token; CSV an toàn | **NOT_RUN** | Điều kiện đầy đủ thuộc License Center; cần ca thử cụ thể trên RC1 đối với điều kiện này. |
| LC-34 | UI không thực thi nội dung nhập, không tải script mạng | **NOT_RUN** | Điều kiện đầy đủ thuộc License Center; cần ca thử cụ thể trên RC1 đối với điều kiện này. |
| LC-35 | Hết hạn một công ty không ảnh hưởng công ty khác | **PASS** | `tests/licensing.test.js`, `tests/company-binding.test.js` hoặc `tests/v33-p0-security.test.js`; chạy test Node với fixture tổng hợp. |
| LC-36 | Clock rollback/restore không hạ mốc đã xác minh | **PARTIAL** | Fault injection đo hai ranh giới commit của license. Chưa bao phủ mọi pha ghi registry, DPAPI và khôi phục snapshot. |
| LC-37 | Thu hồi offline hiển thị đúng giới hạn (nếu hỗ trợ) | **N/A** | Tiêu chí có điều kiện. Verifier hiện hỗ trợ V4; thu hồi offline/rotation chưa được phê duyệt. |
| LC-38 | Revision/key rotation được verifier thực thi (nếu được duyệt) | **N/A** | Tiêu chí có điều kiện. Verifier hiện hỗ trợ V4; thu hồi offline/rotation chưa được phê duyệt. |
| LC-39 | E2E CapPhep ↔ từng app bằng test key; reset và kích hoạt tách biệt | **PARTIAL** | `tests/rc1-compatibility.test.mjs`; đối chiếu issuer, verifier và Windows theo run ứng viên. |
| LC-40 | Chrome/Edge hỗ trợ Web Crypto, test reload/mất storage/bản cài Windows | **PARTIAL** | `tests/rc1-compatibility.test.mjs`; đối chiếu issuer, verifier và Windows theo run ứng viên. |
| LC-41 | Máy cũ offline sau chuyển thiết bị: không tuyên bố vô hiệu tức thì | **PASS** | `docs/CAP_PHEP_HAK_V4.md` ghi giới hạn máy cũ đang offline; không tuyên bố vô hiệu ngay. |
| LC-42 | Không có chức năng chưa hỗ trợ được báo PASS giả | **PARTIAL** | Đã đồng bộ hồ sơ ứng viên. Vẫn cần KCS kiểm độc lập UI, issuer và tài liệu. |
| LC-43 | HAKA4 kích hoạt thông thường đưa vào recovery | **BLOCKED** | RC1 không phát HAKR1. Legacy hiện hành dùng HAKA4/.haksetup; chuyển đổi production chờ O04. |
| LC-44 | Recovery Install Admin dùng phản hồi admin công ty và ngược lại | **PARTIAL** | Issuer/verifier Ed25519 với hai scope, commit/consume ở QA trong `tests/release-gates.test.js`. Liên thông chính thức và cutover production còn chờ. |
| LC-45 | Hai yêu cầu recovery cùng lúc, phản hồi cũ, crash sau consume | **PARTIAL** | Issuer/verifier Ed25519 với hai scope, commit/consume ở QA trong `tests/release-gates.test.js`. Liên thông chính thức và cutover production còn chờ. |
| LC-46 | Renewal thất bại ở từng pha ghi license/metadata | **PARTIAL** | Fault injection đo hai ranh giới commit của license. Chưa bao phủ mọi pha ghi registry, DPAPI và khôi phục snapshot. |
| LC-47 | Issuer và verifier khác phiên bản | **PARTIAL** | `tests/rc1-compatibility.test.mjs`; đối chiếu issuer, verifier và Windows theo run ứng viên. |
| LC-48 | Thiếu/khôi phục clock trên máy đã kích hoạt | **PASS** | `tests/licensing.test.js`, `tests/company-binding.test.js` hoặc `tests/v33-p0-security.test.js`; chạy test Node với fixture tổng hợp. |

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
| **VCHHH-35** | Nâng cấp Setup/Portable từ `v0.10.0` giữ dữ liệu, license, template, số liệu | **PASS** | Đã nghiệm thu E2E `v0.10.0` → `v0.11.0` Setup & Portable và rollback với giấy phép production thật (MST `0401447476`): giữ nguyên `2.035` phiếu, `38.563.700 kg`, `5.512.904.418 đ`, 4 vai trò (`ADMIN`/`NHAP`/`DUYET`/`XEM`) và mẫu Excel `excel_import_templates`. |

---

## 5. Ma trận 60 RC — Recovery DRAFT (`RC-01` → `RC-60`, tham chiếu chưa phê duyệt)

| Nhóm | Tiêu chí | Trạng thái | Ghi chú |
|---|---|---|---|
| **RC-01..RC-56, RC-59..RC-60** | Giao thức `HAKR1` (purpose, scope, account binding, issuer/verifier mới) | **BLOCKED** | Theo quy chuẩn V3.3 & License V1.1: **chưa có đặc tả chính thức**, không được triển khai production. Luồng phục hồi hiện tại dùng `RecoveryFlow` legacy (HAKA4 + `.haksetup` gắn MST). |
| **RC-57, RC-58** | Tương thích issuer/verifier và kiểm bypass production | **PARTIAL** | RC1 giữ HAKR1 ở trạng thái chờ; tests Recovery QA sử dụng adapter kiểm thử. Bước Windows kiểm cổng production trên Setup/Portable. |

### Bằng chứng UX-01 và AUTO-ENV

Nguồn chuẩn `23d3366688d2cb9041cf10a4a5effbd773a454e5`. Đối chiếu theo SHA của [PR #57](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/pull/57/checks). Phần này dẫn các tiêu chí hiện hữu.

| Tiêu chí hiện hữu | Phạm vi trong PR | Bằng chứng |
|---|---|---|
| TC-01/44/67, VCHHH-01..02 | Launcher, chọn hồ sơ single/account, tạo công ty từ giấy phép thử | `tests/ux-launcher-electron.mjs` trên Electron Windows, `tests/license-gate-company.test.js` |
| TC-16, VCHHH-34 | Đổi công ty, bảo vệ lô nhập và mẫu Excel chưa lưu, drain và đóng phiên | `src/runtime.js`, `renderer/views/import*.js` |
| LC-16, VCHHH-35 | Kiểm Setup giữ license/binding ở điểm vào update, lifecycle trên hai artifact đúng SHA | `scripts/accept-windows.ps1`, `scripts/accept-production-upgrade.ps1`, `BUILD_INFO.json` |
| TC-11/35/57 | Step-up theo mode khi restore, giữ kiểm tra nguồn và định danh | `electron/main.js`, `tests/release-gates.test.js` |
