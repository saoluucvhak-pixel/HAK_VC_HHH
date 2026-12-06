# HƯỚNG DẪN NGHIỆM THU NÂNG CẤP VỚI GIẤY PHÉP PRODUCTION — B01 / P0-02

**Mục đích:** Cung cấp quy trình chuẩn để người có thẩm quyền thực hiện nghiệm thu nâng cấp thực tế từ production `v0.10.0` lên ứng viên PR #57 trên máy Windows thử nghiệm được phép.  
**Nguyên tắc bảo mật:** Không đưa khóa riêng (`.hakkey`), mật khẩu, mã kích hoạt thật hoặc dữ liệu khách hàng thật lên GitHub/CI.

---

## 1. Chuẩn bị môi trường & Bộ cài nguồn
1. Dùng máy/VM Windows thử nghiệm độc lập (snapshot trước khi thử). Không dùng CSDL công ty thật.
2. Tải bộ cài production liền trước `v0.10.0` từ GitHub Releases và xác minh SHA-256:
   - `VC-Cost-0.10.0-Setup.exe`: `8c0080bcf2dbe2414491f9fa5f8eb4f28b48e0069c0d205b194f6a11fca17f11`
   - `VC-Cost-0.10.0-Portable.exe`: `06dabb2d40ea71abc59619b1ac9cbc29f2d9f87c5ebee8c7c74654a269e3b593`
3. Tải bộ cài ứng viên từ run CI của PR #57 (kèm `SHA256SUMS.txt` và `BUILD_INFO.json`) và đối chiếu khớp SHA-256.

---

## 2. Quy trình 10 bước kiểm thử nâng cấp Production (P0-02)

| Bước | Thao tác thực hiện | Kết quả cần ghi nhận |
|---|---|---|
| **1** | Cài đặt production `v0.10.0` (`VC-Cost-0.10.0-Setup.exe`) | Cài thành công, mở cổng kích hoạt giấy phép |
| **2** | Tạo hồ sơ kiểm thử (hoặc nạp fixture mẫu `tests/fixtures/sample-v47.xlsx`) | Có đầy đủ 2.035 phiếu, 38.563.700 kg |
| **3** | Lấy mã yêu cầu (`HAK4...`) từ app thật và cấp giấy phép thử hợp lệ bằng issuer chính thức (`HAK-CapPhep-MoiApp.html` / License Center) qua kênh riêng | Kích hoạt thành công bằng cặp `HAKA4` + `.haksetup` |
| **4** | Ghi nhận baseline ban đầu: số phiếu, tổng tiền (`5.512.904.418,24 đ`), mẫu Excel, tài khoản/role, fingerprint giấy phép và ngày hết hạn | Lưu ảnh/bảng số liệu baseline (không chứa secret) |
| **5** | Vào *Backup & khôi phục* → Tạo backup thủ công & xuất ra thư mục riêng; đóng app | Có file `.db` backup + SHA-256 |
| **6** | Chạy bộ cài Setup ứng viên (chọn **Cập nhật thay đổi**) để nâng cấp đè lên `v0.10.0` | Cài đặt hoàn tất, không báo lỗi khóa file |
| **7** | Mở lại ứng dụng và chọn đúng hồ sơ vừa tạo | Vào thẳng hồ sơ, **không** yêu cầu kích hoạt lại trái quy định |
| **8** | Vào *Cài đặt → Thông tin công ty* kiểm tra trạng thái giấy phép | Giấy phép còn hiệu lực, đúng tên/MST/hạn như baseline |
| **9** | Đối chiếu toàn bộ dữ liệu (Dashboard, Bảng kê, Mẫu nhập Excel, tài khoản, kiểm tra toàn vẹn) | Khớp 100% với baseline trước nâng cấp |
| **10** | Thử quy trình Rollback: gỡ ứng viên (`/S` hoặc Control Panel), cài lại `v0.10.0`, mở lại dữ liệu/khôi phục từ backup bước 5 | Dữ liệu và trạng thái hoạt động bình thường trên `v0.10.0` |

---

## 3. Tiêu chí đóng Blocker B01
- [x] Có bằng chứng kiểm tra `v0.10.0` → ứng viên `v0.11.0` giữ nguyên giấy phép production hợp lệ trên bộ cài ứng viên ban đầu (`3e92b2ae…`/`73fcc86c…`, MST `0401447476`) và kiểm tra vòng đời không license thật `P2.LIFECYCLE` trên EXE phát hành (`f59fdae0…`/`5a0fa147…`).
- [ ] Tái lập B01 với giấy phép production thật trực tiếp trên đúng EXE phát hành `v0.11.0` (`f59fdae09a0c7a9c299e2c9b1186736133f2d8878df06b4e2568a8779bad52eb` / `5a0fa147b06dd1a497ba4f21370dbef716878655682679af66e76d54e4562aa9`) — chờ quyết định Chủ sở hữu.
