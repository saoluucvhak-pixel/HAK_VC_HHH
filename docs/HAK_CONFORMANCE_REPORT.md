# HAK CONFORMANCE REPORT — HAK_VC_HHH (MASTER STANDARD V3.3)

**Ứng dụng**: VC Cost (`HAK_VC_HHH`) · `Product ID`: `com.hakgroup.vccost` · `App ID`: `vn.hak.vccost`  
**Base Checkpoint**: `main` @ `5ac235da234a45b5e202ef5d99a40a7152d9355d` (Production `v0.10.0`)  
**Nhánh triển khai**: `feat/v33-implementation-and-acceptance`  
**Bộ chuẩn áp dụng**: Group Master Standard V3.3, License Master Standard V1.1, Development Master Standard V1.0, Phụ lục VC_HHH.

---

## 1. Tóm tắt Rà soát Mã nguồn, Lịch sử PR & CI
- **Lịch sử PR gần nhất trên `main` (`5ac235da`)**:
  - PR #40 (`82afa7f`): Ổn định nhập Excel & phát hành `0.8.11`.
  - PR #41 (`b1d6f72`): `tai_xe` (schema 10), gợi ý đợt & nơi đến, sao lưu phụ SHA-256 (`0.8.14`).
  - PR #51–#54 (`73915f3` → `5ac235d`): Đa công ty, sổ công ty `v1`, `company-window.js`, `license-gate.js`, phát hành `v0.10.0` (CI Run `46375936411`, Windows `46375936409`, Release `46378756142`).
- **Phát hiện Gap P0 tại baseline `5ac235da` và Khắc phục đã triển khai**:
  1. `mstCore` (10 số đầu) gộp trụ sở và chi nhánh → **Đã sửa** sang canonical MST đầy đủ (`normalizeMst` hỗ trợ `13 số → 10-3`, giữ số `0` đầu, tách biệt chi nhánh).
  2. `CompanyRegistry` v1 thiếu `databaseId`, xóa cứng entry khi gỡ, trả sổ trống khi file hỏng → **Đã nâng cấp lên v2** (`databaseId` UUID, tombstone `REMOVED`, `v1 → v2` migration + `v1.bak`, `LKG`, `RegistryCorruptError` fail-closed).
  3. `VCCOST_RESET_AUTH=1` reachable ở production runtime & lockout lưu trên RAM → **Đã sửa** (`allowEnvAuthReset = false` khi chạy Electron production; `AuthService` lưu bền `auth_lockout` trong SQLite, fail-closed nếu hỏng).
  4. Một số `ipcMain.handle` trong `electron/main.js` chưa kiểm tra `event.sender` / `mainFrame` → **Đã bổ sung** `isMainSender(e)` cho 100% kênh IPC Main; thêm `rt.drain()`.
  5. `lastSeen` clock chỉ nằm riêng trong từng `.haklic` → **Đã bổ sung** `clock.dat` chung toàn app (DPAPI encrypted, fail-closed khi mất/hỏng sau `clockBound`) và `renewal-journal.json`.
  6. `BackupService.restore` chưa chặn restore khác MST hoặc khác `databaseId` cùng MST → **Đã bổ sung** kiểm tra `company_binding.mst` (chặn cứng) và `database_id` (`ConfirmRequired`).

---

## 2. Báo cáo Tương thích License Center V2.0 RC1
- Kiểm thử bằng Chromium (Edge) thật giữa `HAK_LICENSE_CENTER_V2.0_RC1.html` và verifier thật của `HAK_VC_HHH` (`tests/rc1-compatibility.test.mjs`) với khóa giả lập:
  - **Kích hoạt (`activation`) & Gia hạn (`renewal`)**: Khớp 100% HAK V4 (`HAK4` / `HAKA4` / `.haksetup`), giữ binding MST.
  - **Sổ phát hành (`#historyRows`)**: Ghi nhận chính xác lịch sử phát hành.
  - **Negative tests**: Từ chối ký product ngoài danh mục (`LC-04`), từ chối sai product (`com.hakgroup.dgvc`), sai máy, sai chữ ký/khóa, sai chi nhánh/MST, hết hạn (`EXPIRED`).
  - **Recovery HAKR1**: Hiển thị rõ `BLOCKED — HAKR1 chưa có đặc tả chính thức`, không cấp quyền reset bằng HAKA4 thường.

---

## 3. Danh sách Gap Còn Mở / Blockers / Ngoại lệ
1. **HAKR1 Recovery Protocol (`RC-01`..`RC-60`)**: `BLOCKED` — chưa có đặc tả chính thức được phê duyệt, không triển khai production.
2. **Install Admin độc lập (`TC-44`, `TC-50`, `TC-67`)**: `DEFERRED` — chờ chủ dự án phê duyệt phương thức xác thực riêng.
3. **Quyền chốt kỳ (`lock.create`, `lock.unlock`)**: Giữ nguyên tại vai trò `DUYET` (theo yêu cầu không tự thay đổi quyền nghiệp vụ); giữ nguyên 4 vai trò `ADMIN`, `NHAP`, `DUYET`, `XEM`.
4. **Google Sheets / OAuth (`TC-25`, `LC-12`)**: `N/A` — `HAK_VC_HHH` là ứng dụng offline hoàn toàn, không kết nối mạng.

---

## 4. Điều kiện Phát hành & Trạng thái Nghiệm thu G0–G5
- **G0 (Manifest & Baseline)**: **PASS** — Snapshot toàn cây, baseline `5ac235da` và rà soát PR #40–#54 hoàn tất.
- **G1 (Unit/Integration/Security)**: **PASS** — `npm test` (`node:sqlite` & `better-sqlite3`), `v33-p0-security.test.js` (5/5), `v33-e2e-real.test.js` (2/2).
- **G2 (E2E RC1, Đa công ty & Nghiệp vụ VC_HHH)**: **PASS** — `test:rc1`, `test:capphep` (6/6), `test:ui` (6/6 scripts Edge), `validate-sample.js` (100%), `qa-licensing.js` trên `VC Cost.exe` (12 nhóm ca, 0 lỗi).
- **G3 (Windows Setup/Portable & Nâng cấp từ `v0.10.0`)**: **PASS** — Build production (`ASAR QA = 0`, `--qa-check` exit 2), SHA-256 Setup (`10cfe544...`) & Portable (`67682a0e...`), nâng cấp thực tế từ `v0.10.0` chính thức trong sandbox bảo toàn 100% dữ liệu/tài khoản/mẫu Excel và migrate `v1 → v2`.
- **G4 (Full CI đúng HEAD SHA)**: **PASS** — Full CI cục bộ & GitHub Actions trên `8e8f3934f1677c62a477e9bc5c39079a9a10ef3e` (`CI` Run `46776009818`, `Windows build` PR Run `46776009750`, `Windows build` Installers Run `46778193024` / Job `143109098236` `completed/success`, 0 skip).
- **G5 (Merge/Tag/Release)**: **APPROVED FOR PR #56 MERGE** — Thực hiện gộp PR #56 vào `main` khi CI xanh theo chỉ đạo bàn giao bộ cài; không tự tăng phiên bản.
