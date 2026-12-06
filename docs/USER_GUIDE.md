# HƯỚNG DẪN SỬ DỤNG — VC COST (HAK_VC_HHH)

Ứng dụng quản lý, tính cước và đối chiếu chi phí vận chuyển hàng hóa chạy hoàn toàn offline trên Windows.

---

## 1. Quản lý Đa Công Ty & Giấy Phép (HAK V4)

### 1.1. Kích hoạt lần đầu
1. Mở **VC Cost**. Màn hình Kích hoạt sẽ hiển thị **Mã yêu cầu (`HAK4.…`)**.
2. Gửi mã yêu cầu cho bộ phận cấp phép HAK (qua **HAK CapPhep / License Center**).
3. Nhận **Mã trả lời (`HAKA4.…`)** và tệp **`.haksetup`**, dán mã trả lời → bấm **Kiểm tra** → nạp tệp `.haksetup`.
4. Chọn thư mục lưu dữ liệu cho công ty. Mỗi công ty được định danh riêng biệt theo **MST đầy đủ** (phân biệt cả mã chi nhánh `-001`, `-002`).

### 1.2. Chuyển đổi / Thêm công ty trên cùng máy
- Khi đã có từ 2 công ty trở lên trong sổ công ty, mỗi lần mở app sẽ hiển thị màn hình **Chọn công ty** (`company.html`).
- Dữ liệu DB, tài khoản đăng nhập, mẫu nhập Excel, thư mục sao lưu (`backups/`), tệp nguồn (`imports/`), và tệp xuất (`exports/`) của từng công ty được **cô lập hoàn toàn**.
- Bạn có thể thêm công ty mới, cấp lại giấy phép theo từng dòng công ty, hoặc gỡ công ty khỏi danh sách (dữ liệu trên đĩa vẫn được giữ nguyên).

---

## 2. Tài khoản & Phân quyền (4 vai trò)

Khi bật phân quyền trong **Hệ thống → Người dùng & phân quyền**, hệ thống áp dụng 4 vai trò cố định:

| Vai trò | Quyền hạn |
|---|---|
| **XEM** | Chỉ xem số liệu, báo cáo, bảng kê, tra cứu nhanh (`Ctrl+K`) và xuất Excel/PDF. |
| **NHAP** | Các quyền của `XEM` + nhập phiếu cân, sửa phiếu (về Nháp), quản lý danh mục xe/tuyến/đợt, chạy tính cước và backup thủ công. Không được duyệt phiếu hoặc chốt kỳ. |
| **DUYET** | Các quyền của `NHAP` + duyệt phiếu cân, xử lý xung đột import, hoàn tác lô nhập, duyệt giá dầu / bảng giá và chốt/mở khóa kỳ. |
| **ADMIN** | Toàn quyền hệ thống: quản lý người dùng, bật/tắt phân quyền, cấu hình hệ thống, quản lý mẫu nhập Excel mặc định, khôi phục sao lưu và gia hạn giấy phép. |

- **Khóa bảo vệ khi nhập sai**: Nhập sai mật khẩu 5 lần liên tiếp sẽ khóa tài khoản 60 giây (lưu bền qua khởi động lại).
- **Quên mật khẩu quản trị**: Chọn chức năng phục hồi qua giấy phép HAK (`RecoveryFlow`), sử dụng mã yêu cầu mới + mã `HAKA4` + file `.haksetup` của **đúng công ty (cùng MST)**.

---

## 3. Cài đặt → Mẫu nhập Excel

Truy cập **Cài đặt → Mẫu nhập Excel Doanh nghiệp**:
- **Quản lý mẫu**: Tạo mới, chỉnh sửa, sao chép, xóa hoặc đặt làm mẫu mặc định (`Tự nhận diện` hoặc một mẫu cụ thể). Mẫu đang áp dụng được hiển thị rõ trên màn hình.
- **Đọc thử file mẫu cục bộ**:
  1. Chọn file Excel (`.xlsx`) hoặc CSV mẫu trên máy tính. *(Hệ thống chỉ đọc để cấu hình và lưu **cấu hình mapping**, tuyệt đối không lưu bản sao file Excel mẫu vào hồ sơ).*
  2. Chọn **Sheet** và **Dòng tiêu đề** (hỗ trợ tiêu đề gộp **1 đến 3 tầng**).
  3. Ghép cột (`Số phiếu`, `Biển số *`, `Ngày giờ cân 1 *`, `KL hàng` hoặc `Cân lần 1` + `Cân lần 2`, `Đơn vị khối lượng`, `Kho / nơi xuất`, `Nơi đến`, `Tài xế`, `Ghi chú`, v.v.).
  4. Chọn **Đơn vị dự phòng** (`kg` hoặc `tấn` khi file thiếu cột ĐVT).
  5. Bấm **Đọc thử** để xem trước số dòng hợp lệ, tổng khối lượng đọc được so với dòng Tổng cộng và kiểm tra lỗi trước khi lưu.

---

## 4. Quy trình Nghiệp vụ Chuẩn

1. **Import phiếu cân (`Alt + I`)**: Kéo-thả hoặc chọn file cân. Hệ thống tự nhận diện mẫu, gợi ý Đợt/Tàu theo dải ngày, kiểm tra trùng lặp (`Số phiếu + Nơi xuất`) và mở bảng xem trước / xử lý xung đột theo nhóm. File nguồn lô nhập được lưu vết cùng lịch sử lô nhập.
2. **Duyệt phiếu & Kiểm soát rủi ro**: Sử dụng nút **`🛡 Kiểm soát rủi ro`** trên Dashboard để phát hiện quay vòng nhanh, nghịch đảo giờ cân, lệch xác xe rỗng hoặc tải trọng đột biến trước khi **Duyệt**.
3. **Bảng kê & Hồ sơ quyết toán (`Alt + B`)**: Xuất Bảng kê Excel, PDF hoặc **`📦 Gói quyết toán 1-Click`** (gộp Bìa quyết toán, Bảng kê, Chi tiết xe, Đối chiếu và Phụ lục phiếu cân).
4. **Chốt kỳ & Snapshot**: Chốt theo đơn vị hoặc toàn đợt; số liệu lịch sử được cố định bất biến trong snapshot.

---

## 5. Sao lưu & Khôi phục

- **Sao lưu tự động & Thủ công**: Tạo bản sao lưu nhất quán (`VACUUM INTO`) đóng gói kèm tệp nguồn `imports/` và mã kiểm tra `SHA-256`.
- **Sao lưu dự phòng Cloud / Mạng LAN**: Cấu hình `Thư mục sao lưu thứ hai` trong màn hình Backup để tự động nhân bản tệp sao lưu sang Google Drive / OneDrive / NAS (có đối chiếu SHA-256).
- **Khôi phục an toàn**: Chỉ cho phép khôi phục dữ liệu **cùng MST** của công ty hiện tại; tạo bản `PRE_RESTORE` trước khi thay thế và tự động rollback nếu lỗi.

## Kiểm tra khi nâng cấp bộ cài

Trước khi nâng cấp, tạo bản sao lưu từ app và giữ bản cài hiện tại. Chạy Setup tại vị trí đang dùng. Với Portable, đặt tệp chạy mới cạnh thư mục `VCCost-data` của bản đang dùng. Mở lại từng hồ sơ theo đúng MST và kiểm tra đăng nhập, phiếu cân, mẫu nhập Excel và báo cáo trước khi tiếp tục làm việc.

## Quản trị bản cài và sao lưu

Lần đầu thêm, sửa hoặc gỡ hồ sơ, VC Cost yêu cầu tài khoản Windows sở hữu thư mục cấu hình bản cài xác thực lại qua hộp thoại Windows. Sau bước đăng ký, cất tệp `.hakrecovery` riêng ở nơi kiểm soát quyền truy cập. Mỗi lần phục hồi sẽ thay tệp này bằng tệp mới. Nếu tài khoản cũ không còn sử dụng được, mở **Cài đặt → Tài khoản & đăng nhập → Phục hồi quản trị bản cài** hoặc chạy VC Cost với `--recover-install-admin`, chọn tệp được lưu và xác thực tài khoản Windows mới có quyền vào hồ sơ.

Khi chuyển một bản sao lưu V2, chép tệp `.db` và `.db.manifest.json` cùng tên vào thư mục sao lưu. VC Cost kiểm định danh và SHA-256 trước khi khôi phục. Bản legacy cần có nguồn xác minh nếu khôi phục vào hồ sơ đã gắn giấy phép.
