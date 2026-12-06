# PHIẾU KIỂM ĐỊNH WINDOWS TƯƠNG TÁC — B02 / P0-01 / P0-03 (W01–W12)

**Mục đích:** Tách bạch rõ phần đã tự động hóa trên runner/máy Windows và phần cần người kiểm tra tương tác trực tiếp trên màn hình Windows thật (Wizard NSIS, CredUI, ACL, Standard User).  
**Nhánh ứng viên:** `codex/v33-licensing-acceptance` (PR #57)  
**Lưu ý bảo mật:** KHÔNG gửi mật khẩu, mã kích hoạt thật hoặc ảnh chụp chứa thông tin nhạy cảm lên GitHub.

---

## 1. Phần đã kiểm chứng tự động (Automated Evidence)

| Hạng mục | Lệnh / Script | Phạm vi đã chứng minh |
|---|---|---|
| Kiểm thử Wizard NSIS biên (App & DB WAL đang mở) | `scripts/test-nsis-edge-cases.ps1` (`VC-Cost-0.11.0-Setup.exe`) | **PASS** (`NSIS_EDGE_CASES_PASS`): Wizard hiển thị đúng khi `VC Cost.exe` đang mở và `app.db` đang giữ kết nối WAL; Setup nâng cấp đè giữ nguyên 100% `app.db`. |
| Kiểm thử Wizard NSIS tương tác thật | `scripts/test-nsis-interactive.ps1` (`VC-Cost-0.11.0-Setup.exe`) | **PASS** (`NSIS_INTERACTIVE_GUI_PASS`): mở trang chọn *Cài mới / Cập nhật (0.11.0)*, bấm Cancel thoát sạch; cài mới vào thư mục tùy chỉnh, khởi chạy `--enroll-install`, gỡ cài đặt exit `0`. |
| Vòng đời `v0.10.0` → `v0.11.0` | `VC-Cost-0.10.0` (SHA `8c0080...`/`06dabb...`) → `VC-Cost-0.11.0` | **PASS** (`V0110_LIFECYCLE_PASS`): nâng cấp Setup & Portable giữ nguyên `app.db`, `ASAR_QA_COUNT=0`, `--qa-check=2`, gỡ/cài lại giữ nguyên DB. |
| CredUI / ACL / DPAPI / HAKR1=OFF | `scripts/test-credui-acl.ps1` | **PASS** (`CREDU_ACL_DPAPI_PASS`): C# helper biên dịch sạch; ghi nhận thực tế Windows elevated Admin (`S-1-5-32-544` vs `S-1-5-21-...-500`); DPAPI CurrentUser hoạt động; `policy.qa=false`, `hakr1=false`. |
| Nghiệm thu bản đóng gói + `--qa-check` | `.github/workflows/windows.yml` | Cài mới, nâng cấp schema v4/v6/v7/v8/v9 → 10, thư mục tùy chỉnh, Portable, `ASAR QA = 0`, `--qa-check` exit `2`. |
| Launcher E2E đa công ty | `tests/ux-launcher-electron.mjs` | Electron thật với 3 công ty A→B→C→A, relaunch theo từng hồ sơ, giữ MST & dữ liệu riêng biệt. |

---

## 2. Bảng kiểm tay tối thiểu trên Windows thật (W01–W12)

> Người kiểm điền `PASS` / `FAIL` / `BLOCKED`, ghi rõ OS, thời điểm, người kiểm và đối chiếu SHA-256 bộ cài trước khi chạy.

| ID | Thao tác kiểm tra | Kết quả mong đợi (Expected) | Trạng thái | Ghi chú / Thực tế (Actual) |
|---|---|---|---|---|
| **W01** | Đối chiếu SHA-256 `VC-Cost-0.11.0-Setup.exe`, `VC-Cost-0.11.0-Portable.exe` với `SHA256SUMS.txt` và `BUILD_INFO.json` | Khớp 100% SHA-256, `sourceSha` khớp HEAD | NOT_RUN | |
| **W02** | Chạy Wizard NSIS tương tác: Cài mới → Chọn đường dẫn cài đặt → Mở offline → Kích hoạt bằng license hợp lệ | Hiển thị trang chọn *Cài mới / Cập nhật*, không bypass cổng license, tạo đúng hồ sơ | NOT_RUN | |
| **W03** | Nâng cấp từ production `v0.10.0` đã kích hoạt bằng Wizard NSIS (chế độ *Cập nhật thay đổi*) | Giữ nguyên dữ liệu, tài khoản, license, mẫu Excel và báo cáo V.47 | NOT_RUN | Phụ thuộc B01 |
| **W04** | Launcher A→B→C→A trên bản đã cài; kiểm tên/MST, PID khi đổi công ty | Mở đúng hồ sơ từng công ty, không lẫn dữ liệu/session | NOT_RUN | |
| **W05** | Thử **Lưu / Bỏ / Hủy** khi có form Mẫu Excel chưa lưu hoặc có tác vụ đang chạy rồi bấm đổi công ty | Hỏi xác nhận rõ ràng, không mất dữ liệu hoặc ghi chéo | NOT_RUN | |
| **W06** | Đăng nhập từng vai trò (`ADMIN`, `NHAP`, `DUYET`, `XEM`), thử thao tác bị cấm, đăng xuất/đổi công ty | Đúng quyền baseline, không giữ session cũ | NOT_RUN | |
| **W07** | Thử Install Admin / step-up khi gia hạn hoặc khôi phục (chế độ single vs account) | Không cấp quyền nghiệp vụ ngầm; chọn hồ sơ đã đăng ký không hỏi Install Admin | NOT_RUN | |
| **W08** | CredUI Windows (`install-admin-windows.ps1`): nhập đúng tài khoản, nhập sai, bấm Cancel, tài khoản Standard User không đủ quyền | Chỉ xác thực đúng chủ sở hữu mới cấp quyền tạm 120s; Cancel/sai không làm thay đổi dữ liệu | NOT_RUN | |
| **W09** | Kiểm ACL thư mục trạng thái Install Admin & DPAPI; Backup/Restore đúng hồ sơ, thử nạp backup sai MST | ACL đúng owner; backup sai MST bị từ chối trước swap; auth/license/clock giữ nguyên | NOT_RUN | |
| **W10** | Xuất Excel & PDF vào đường dẫn có dấu tiếng Việt, kiểm tra số liệu | File mở được, khớp golden V.47 (`5.512.904.418,24 đ`) | NOT_RUN | |
| **W11** | Wizard NSIS các tình huống đặc biệt: Hủy giữa chừng, Gỡ & cài đặt lại, Setup gặp app đang chạy / DB đang mở, Standard User | Đóng/cảnh báo app đang chạy gọn, hủy giữa chừng không hỏng cài đặt cũ, gỡ cài đặt giữ DB | NOT_RUN | |
| **W12** | Kiểm tra hết hạn / gia hạn và cảnh báo đồng hồ trên bản đã cài | Khóa ghi nghiệp vụ khi hết hạn; không tự đổi giờ hệ thống | NOT_RUN | |
