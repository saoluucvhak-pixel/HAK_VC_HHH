# VC Cost 0.11.16 — Chặn đơn giá ≤ 0, kỳ giá dầu đổi bình quân

- Tạo phiên bản giá báo lỗi rõ khi đơn giá gốc ≤ 0, khoảng cách km hoặc định mức dầu âm, hoặc đơn giá áp dụng tính ra ≤ 0 (cả qua bảng tính đơn giá và duyệt kỳ giá dầu).
- Kỳ giá dầu: nếu giá dầu kỳ tham chiếu bị thêm, sửa hay ghi đè sau khi tạo kỳ, xem trước hiện bình quân thực dùng kèm cảnh báo và không cho duyệt; xóa kỳ nháp rồi tạo lại.

Ứng dụng dùng SQLite schema 10 và cấp phép HAK offline. Tạo bản sao lưu, đóng ứng dụng và đối chiếu bộ cài với SHA256SUMS.txt trước khi nâng cấp.

---

# VC Cost 0.11.15 — Vá thư viện công cụ dựng bộ cài

- semver trong công cụ dựng bộ cài (app-builder-lib) lên 7.8.6, vá lỗi ReDoS GHSA-rfgr-cjwv-66j6. Chức năng, giá và dữ liệu không đổi so với 0.11.14.

Ứng dụng dùng SQLite schema 10 và cấp phép HAK offline. Tạo bản sao lưu, đóng ứng dụng và đối chiếu bộ cài với SHA256SUMS.txt trước khi nâng cấp.

---

# VC Cost 0.11.14 — Áp dụng giá dầu cho cả bảng giá riêng

- "Áp dụng thành bảng giá mới" trong bảng tính đơn giá mở phiên bản mới cho cả bảng giá riêng theo đơn vị vận chuyển hoặc loại hàng thuộc loại điều chỉnh theo dầu. Trước đây chỉ giá chung của tuyến được đổi, phiếu dùng giá riêng (ví dụ HHH) giữ giá cũ.
- Bảng giá thiếu thông số hoặc đã có phiên bản bắt đầu đúng ngày áp dụng được bỏ qua và nêu lý do.
- Số phiếu tính lại ở bước xem trước (cả kỳ giá dầu) đếm theo đúng bảng giá mà phiếu sẽ dùng.

Sau khi nâng cấp, giá và phiếu đã có không tự đổi; chỉ lần áp dụng giá dầu tiếp theo mới tác động tới bảng giá riêng. Kiểm danh sách bảng giá ở bước xem trước rồi mới áp dụng.

Ứng dụng dùng SQLite schema 10 và cấp phép HAK offline. Tạo bản sao lưu, đóng ứng dụng và đối chiếu bộ cài với SHA256SUMS.txt trước khi nâng cấp.

---

# VC Cost 0.11.13 — Đối chiếu đối tác không phụ thuộc thứ tự dòng, báo phiếu bỏ qua khi tính lại

- Khi bảng kê đối tác có hai dòng cùng số phiếu nhưng khác biển số, dòng khớp đủ số phiếu và biển số được ghép trước. Kết quả đối chiếu không còn phụ thuộc thứ tự dòng trong tệp.
- "Tính lại tất cả phiếu" báo số phiếu bị bỏ qua vì đơn vị vận chuyển mới thuộc kỳ đã chốt.

Ứng dụng dùng SQLite schema 10 và cấp phép HAK offline. Tạo bản sao lưu, đóng ứng dụng và đối chiếu bộ cài với SHA256SUMS.txt trước khi nâng cấp.

---

# VC Cost 0.11.12 — Sửa tạo phiên bản giá, VAT và áp dụng giá dầu

- Khi đổi tuyến hoặc đơn vị, form phiên bản giá tải lại thông số theo tuyến, đơn vị và ngày hiệu lực.
- Bảng giá đầu tiên yêu cầu VAT. Thuế suất hợp lệ từ 0% đến 100%, gồm cả 0%.
- Xem trước và áp dụng giá dầu dùng bảng giá hiệu lực của ngày liền trước. Khi xóa phiên bản giá, ứng dụng mở lại bảng giá mà phiên bản đó đã đóng.

Ứng dụng dùng SQLite schema 10 và cấp phép HAK offline. Tạo bản sao lưu, đóng ứng dụng và đối chiếu bộ cài với SHA256SUMS.txt trước khi nâng cấp.

---

# VC Cost 0.11.11 — Tên tệp sao lưu và tháng giữ bản sao lưu theo giờ Việt Nam

- Tệp sao lưu được đặt tên theo ngày giờ Việt Nam; bản sao lưu lúc 0h đến 7h sáng không còn mang ngày hôm trước.
- Khi dọn bản sao lưu cũ, bản giữ lại cho mỗi tháng được tính theo tháng Việt Nam, nên bản tự sao lưu lúc rạng sáng ngày 1 thuộc đúng tháng mới.
- Các bản sao lưu đã có giữ nguyên tên cũ. Đọc và xuất Excel, bảng kê, báo cáo và số liệu giữ nguyên như bản 0.11.10.

Ứng dụng dùng SQLite schema 10 và cấp phép HAK offline. Tạo bản sao lưu, đóng ứng dụng và đối chiếu bộ cài với SHA256SUMS.txt trước khi nâng cấp.

---

# VC Cost 0.11.10 — Vá lỗ hổng thư viện, Electron 45.7.0, ngày tệp nhật ký theo giờ Việt Nam

- Vá các lỗ hổng bảo mật trong thư viện, gồm lỗi Zip Slip của thư viện giải nén dùng khi đọc tệp Excel; kiểm tra bảo mật thư viện (npm audit) không còn lỗ hổng nào.
- Nâng Electron lên 45.7.0.
- Tệp nhật ký của ngày được đặt tên theo ngày giờ Việt Nam, không còn lùi một ngày khi mở app từ 0h đến 7h sáng.
- Đọc và xuất Excel, bảng kê, báo cáo và số liệu giữ nguyên như bản 0.11.9.

Ứng dụng dùng SQLite schema 10 và cấp phép HAK offline. Tạo bản sao lưu, đóng ứng dụng và đối chiếu bộ cài với SHA256SUMS.txt trước khi nâng cấp.

---

# VC Cost 0.11.9 — Quyền chỉ đọc, giám định theo KL cân, không lộ đơn giá phiếu chưa tính giá, KL kg lẻ, tính lại khi sửa danh mục

- Vai trò Xem và Nhập xem được KL đối chiếu theo xe và xem trước kỳ giá dầu; các thao tác xử lý đối chiếu, chốt kỳ và duyệt giá dầu vẫn cần quyền Duyệt.
- Dashboard so KL giám định với KL cân của cả đợt (gồm phiếu chưa tính giá), khớp với Báo cáo theo đợt.
- Báo cáo không còn hiện đơn giá của phiếu chưa tính giá; nhóm toàn phiếu chưa tính giá có tiền bằng 0.
- KL (kg) trên Bảng kê, Excel và báo cáo giữ phần lẻ như 19.250,5; tổng tiền và kg cộng chính xác; kiểm tra toàn vẹn không còn báo lệch giả ở kỳ đã chốt có KL lẻ.
- Phiếu thiếu ngày cân không còn bị tự gán đơn vị vận chuyển.
- Sửa địa điểm, tuyến hoặc bảng giá thì các phiếu chưa chốt liên quan được tính lại ngay; phiếu đã chốt giữ nguyên.
- Nút ghi dữ liệu ẩn đúng theo quyền; Cài đặt sao lưu nhận số kiểu Việt Nam; bảng tính đơn giá ghi "đ/chuyến" cho tuyến tính theo chuyến.

Ứng dụng dùng SQLite schema 10 và cấp phép HAK offline. Tạo bản sao lưu, đóng ứng dụng và đối chiếu bộ cài với SHA256SUMS.txt trước khi nâng cấp.

---

# VC Cost 0.11.8 — Đối chiếu lại khi tiền đổi, áp dụng bảng tính bỏ qua tuyến trùng ngày, số kiểu VN ở Bảng giá, ngày in theo giờ VN

- Phiếu đã Khớp hoặc Lệch tự về "Chưa đối chiếu" khi tính lại làm đổi đơn vị vận chuyển, đơn giá hoặc số tiền, và khi sửa loại hàng; mỗi lần đưa về được ghi vào nhật ký.
- "Áp dụng bảng tính đơn giá" bỏ qua tuyến đã có bảng giá bắt đầu đúng ngày áp dụng (xem trước báo rõ lý do) và vẫn tạo bảng giá cho các tuyến còn lại.
- Bảng giá nhận số thập phân kiểu Việt Nam như "38,5" hoặc "19.250,5" ở định mức dầu, tấn bình quân và giá dầu áp dụng.
- Ngày mặc định khi in hợp đồng, bảng tính đơn giá và ở màn "Bảng tính đơn giá" lấy theo giờ Việt Nam, không còn lùi một ngày vào sáng sớm.
- Giao diện đồng bộ hơn: chữ trên nút đọc rõ ở chế độ tối, cửa sổ Kích hoạt và Chọn công ty cùng font, màu và chế độ sáng/tối với màn hình chính.
- Dung sai ở Đối chiếu và các ô số trong Cài đặt nhận số kiểu Việt Nam như "0,5".

Ứng dụng dùng SQLite schema 10 và cấp phép HAK offline. Tạo bản sao lưu, đóng ứng dụng và đối chiếu bộ cài với SHA256SUMS.txt trước khi nâng cấp.

---

# VC Cost 0.11.7 — Sửa luồng dữ liệu số, khóa business_key, hoàn tác import và phiên xem trước

- Sửa luồng dữ liệu số, khóa business_key, hoàn tác import và phiên xem trước: parseNumber hiểu định dạng Việt Nam và giữ định dạng JS; Số hiển thị KL và trượt tara dùng định dạng Việt Nam; chặn trùng business_key khi sửa phiếu và phát hiện trùng khóa trong toàn vẹn; hoàn tác import khôi phục trạng thái đối chiếu và chặn khi đợt đã khóa; phiên xem trước TTL với giới hạn 10 phiên, tự xóa khi hết hạn và giải phóng sau khi chạy xong.
- Duyệt kỳ điều chỉnh giá dầu không còn tạo bảng giá thứ hai trùng ngày khi tuyến đã có bảng giá bắt đầu đúng ngày áp dụng (trước đây làm phiếu từ ngày đó báo nhiều bảng giá). Mã kỳ chốt lấy tháng theo giờ Việt Nam.
- Đồng bộ giao diện: nút xuất ghi "Xuất Excel" / "Xuất PDF", nút xóa màu đỏ, bỏ biểu tượng trên nút thao tác, nút Hủy/Đóng thống nhất.

Ứng dụng dùng SQLite schema 10 và cấp phép HAK offline. Tạo bản sao lưu, đóng ứng dụng và đối chiếu bộ cài với SHA256SUMS.txt trước khi nâng cấp.

---

# VC Cost 0.11.6 — Sửa đơn giá thập phân và giới hạn IPC mở vị trí tệp

- Giữ số thập phân trên Bảng giá và Bảng tính đơn giá, hiển thị lít/chuyến trong kỳ giá dầu.
- Giới hạn IPC mở vị trí tệp theo thư mục ứng dụng và tệp xuất đã lưu.
- Đồng bộ tài xế trong danh sách, tìm kiếm và Excel. Chặn xóa phiếu đã chốt từ màn chi tiết và kiểm đầu vào số trước khi lưu cấu hình.

---

# VC Cost 0.11.5 — Sửa phiếu cân, báo cáo A4 và hậu kiểm Windows

- Sửa phiếu cân kiểm dữ liệu khối lượng trước khi gửi, bổ sung tài xế và cập nhật số hiệu ở thanh bên sau khi lưu.
- Mở rộng xem trước A4 cho báo cáo tổng hợp. Hiển thị tiến độ chờ khi mở, nhận diện và ghi file nhập.
- Giữ các trường phiếu và địa điểm dưới dạng văn bản trong Excel. Dùng định dạng số chuẩn HAK trên chứng từ.
- Đồng bộ bộ cài NSIS, kiểm thử nâng cấp bốn tài khoản và quy trình hậu kiểm theo đúng commit nguồn.

Ứng dụng dùng SQLite schema 10 và cấp phép HAK offline. Tạo bản sao lưu, đóng ứng dụng và đối chiếu bộ cài với SHA256SUMS.txt trước khi nâng cấp.

---

# VC Cost 0.11.4 — Xem trước bản in A4 và ổn định môi trường dev

- Thêm xem trước A4 cho Bảng kê, Bảng tính đơn giá và hai biểu mẫu ký. Có thể in, xuất PDF hoặc Excel từ cửa sổ xem trước.
- Cải thiện tải tệp, Tra cứu nhanh và thông báo kết quả duyệt phiếu.
- Giới hạn tệp tĩnh và dữ liệu gửi lên máy chủ dev, xử lý lỗi URL và JSON, chuẩn hóa phân trang SQL.
- Cải thiện tương thích Node SQLite và môi trường dùng thử Linux/headless.

Ứng dụng dùng SQLite schema 10 và giấy phép HAK offline. Xuất bản sao lưu ra ổ khác và đóng ứng dụng trước khi chạy Setup. Đối chiếu các tệp tải về với `SHA256SUMS.txt`.

---

# VC Cost 0.11.3 — Import Excel, sửa phiếu cân và bảng giá

- Sửa lỗi bước xem trước Import khi gặp phiếu đã chờ kiểm tra. Thêm phân trang 300 dòng.
- Bổ sung sửa phiếu cân có lý do bắt buộc. Từ Dashboard, bấm cảnh báo để mở danh sách theo đúng số phiếu.
- Bỏ qua tuyến giá cố định trong kỳ giá dầu, tính lại một lượt khi áp dụng bảng giá và chặn tự gán phiếu vào kỳ đã chốt.
- Gộp cảnh báo theo phiếu. Xuất Excel giữ nguyên mã phiếu và các trường văn bản, kể cả khi bắt đầu bằng ký tự giống công thức.

Ứng dụng dùng SQLite schema 10 và giấy phép HAK offline. Xuất bản sao lưu ra ổ khác rồi đóng VC Cost trước khi chạy Setup. Đối chiếu bộ cài với `SHA256SUMS.txt`.

---

# VC Cost 0.11.2 — Sửa nhãn thuế trên chứng từ vận chuyển

- Bảng tính đơn giá PDF và Excel hiển thị thuế suất của phiếu đã duyệt trong kỳ, gồm thuế suất 0%. Kỳ có nhiều thuế suất hiển thị tổng thuế GTGT.
- Thuế và số tiền thanh toán tiếp tục dùng kết quả của Bảng kê. Cấu trúc cơ sở dữ liệu giữ ở schema 10.
- Nghiệm thu theo HAK Master V4.0. Kiểm thử cấp phép dùng giấy phép QA tự động trên GitHub-hosted Windows. Setup và Portable sử dụng cơ chế cấp phép HAK offline.

---

# VC Cost 0.11.1 — schema SQLite 10 (không đổi)

## Đồng bộ phát hành chính thức sau hậu kiểm `v0.11.0` (`v0.11.1`)

- Đồng bộ bản phát hành chính thức từ `main` đã hoàn tất hậu kiểm (`a771c21`); không có thay đổi sửa lỗi mã nguồn sản phẩm so với `v0.11.0`, và giữ nguyên bản phát hành `v0.11.0`.
- Bổ sung đầy đủ bộ test hành vi (`tests/v33-behavior-closure.test.js`, `tests/v33-install-admin-behavior.test.js`), kiểm chứng `License Center V2.0 RC1` (`6d93ce29…`), kiểm chứng Standard User trên Windows cô lập (`P4.SU.QA_CHECK`, `P4.SU.GATE`, `P4.SU.UI_WINDOW`), gói kiểm thử `W08` và ma trận 215 tiêu chí (`151 PASS / 52 PARTIAL / 6 BLOCKED / 6 N/A`).
- Giữ nguyên **Product ID** (`com.hakgroup.vccost`), **App ID** (`vn.hak.vccost`), public key HAK V4, chính sách cấp phép, 4 vai trò (`ADMIN`, `NHAP`, `DUYET`, `XEM`), V.47 (`2.035` phiếu, `38.563.700 kg`, `5.512.904.418,24 đ`), `HAKR1`/`HAKRA1` production **OFF**, cùng các tồn đọng đã chấp thuận (`W08`, `B01`, chữ ký KCS nhân sự, nâng cấp `RC1` dùng chung).

---

# VC Cost 0.11.0 — schema SQLite 10 (không đổi)

## Phát hành V3.3 (`v0.11.0`, nâng cấp từ `v0.10.0`)

- Hoàn thiện toàn bộ tiêu chuẩn **HAK Group Master V3.3**, **License Master V1.1** và **Development Master V1.0** (`215` tiêu chí tách riêng trong [HAK_ACCEPTANCE_MATRIX.md](HAK_ACCEPTANCE_MATRIX.md)).
- Giữ nguyên **Product ID** (`com.hakgroup.vccost`), **App ID** (`vn.hak.vccost`), khóa công khai HAK V4, 4 vai trò (`ADMIN`, `NHAP`, `DUYET`, `XEM`), và toàn bộ công thức nghiệp vụ V.47 (`2.035` phiếu, `38.563.700 kg`, `5.512.904.418,24 đ`).
- Giữ `HAKR1`/`HAKRA1` production **OFF** theo quyết định `VCHHH-D04`; luồng QA test-key và legacy `RecoveryFlow` hoạt động đầy đủ.
- Đóng gói sạch không chứa `policy.qa.json` (`ASAR_QA_COUNT=0`, `--qa-check` trả mã `2`), đã nghiệm thu nâng cấp thực tế từ `v0.10.0` (Setup & Portable & Rollback) với giấy phép production thật, cùng kiểm thử Windows **Standard User** (`W08`, `W11-SU`).
- Phương án Rollback: gỡ `v0.11.0` (`/S`) và cài lại `v0.10.0` (`VC-Cost-0.10.0-Setup.exe` SHA-256 `8c0080bcf2dbe2414491f9fa5f8eb4f28b48e0069c0d205b194f6a11fca17f11`), dữ liệu và giấy phép được bảo toàn.

---

# VC Cost 0.10.0 — schema SQLite 10 (không đổi)

## Ứng viên nghiệm thu V3.3 (phiên bản nguồn 0.10.0)

- Bản sao lưu có tệp đi kèm `.db.manifest.json`. Khi chuyển máy, giữ cả hai tệp cùng tên gốc.
- Install Admin xác thực lại qua Windows CredUI trước khi thay đổi hồ sơ. Lần đầu, đăng ký SID của tài khoản sở hữu thư mục bản cài và lưu tệp phục hồi riêng.
- Cảnh báo hết hạn theo ngày Việt Nam ở các mốc 30, 15, 7, 3 và 1 ngày cho từng hồ sơ. Recovery HAKR1/HAKRA1 dùng khóa thử trong QA.

- Kiểm tra lại ngữ cảnh yêu cầu sau khi chọn tệp kích hoạt hoặc phục hồi.
- Journal kiểm tra trạng thái ghi gia hạn khi mở lại app sau sự cố và chặn phát lại phản hồi.
- Khôi phục dữ liệu nghiệp vụ ở hồ sơ có MST giữ tài khoản, khóa đăng nhập và định danh của hồ sơ đang dùng.
- Giấy phép HAK V4 giữ giao thức và trust policy hiện hành. HAKR1 production cùng bản nâng cấp có giấy phép thật đang chờ nghiệm thu.
- Kết quả từng gate và bằng chứng ứng viên nằm trong [HAK_PROGRESS.md](HAK_PROGRESS.md).

- **Nhiều công ty trên một máy**: mỗi công ty (theo mã số thuế) có thư mục dữ liệu riêng và giấy phép HAK riêng. Đường dẫn dữ liệu được ghi nhớ khi kích hoạt giấy phép; giấy phép từng công ty được giữ riêng nên đổi công ty không cần HAK cấp lại.
- **Mở app chọn công ty**: máy có từ 2 công ty thì hiện màn chọn (hạn giấy phép, thư mục dữ liệu). Trên từng dòng có **Cấp lại giấy phép…** (chỉ nhận giấy phép đúng công ty đó) và **Xóa khỏi danh sách** (không xóa dữ liệu).
- **Giấy phép khác công ty của dữ liệu hiện có** (hoặc **Cài mới**): màn **Tạo dữ liệu mới** theo đúng thông tin giấy phép, chọn thư mục lưu và tích xác nhận đúng công ty. Dữ liệu cũ không bị đổi tên hay xóa.
- Setup nhắc rõ bước chọn thư mục cài ứng dụng. Cài đặt → thư mục lưu trữ chỉ đổi thư mục của công ty đang mở.
- Báo rõ khi không đọc được số serial phần cứng từ 3 lần liên tiếp (PowerShell/WMI bị chặn?) kèm cách xử lý.
- Chống lùi đồng hồ (khóa nếu giờ máy lùi hơn 36 giờ so với lần dùng trước) và dung sai mã máy khi không đọc được serial.

Xuất bản sao lưu ra ổ khác và đóng VC Cost trước khi chạy Setup. Bộ cài chưa ký số. Kiểm tra SHA-256 trước khi chạy.

# VC Cost 0.9.0 — schema SQLite 10 (không đổi)

- **Cấp phép offline HAK v4**: Setup và app yêu cầu kích hoạt bằng mã trả lời `HAKA4` và file `.haksetup` do HAK cấp (mã app `com.hakgroup.vccost`). Giấy phép được kiểm tra lại mỗi lần mở app và lưu bằng DPAPI của Windows. App chạy trực tiếp hoặc bản Portable cũng phải kích hoạt.
- **Cài mới / Cập nhật thay đổi**: Setup có trang chọn. Cài mới dùng đúng công ty theo giấy phép. Cập nhật giữ dữ liệu và phải cùng mã số thuế.
- **Thông tin công ty lấy từ giấy phép**: Tên công ty, Mã số thuế, Địa chỉ, Điện thoại do HAK cấp (đánh dấu * trong Cài đặt → Thông tin công ty, không sửa tại app). Người ký, chức danh… vẫn sửa tay. Đổi công ty: HAK cấp lại mã và file, rồi bấm “Đề nghị cập nhật từ giấy phép”.
- **Đối chiếu mã số thuế**: cập nhật, cấp lại giấy phép và phục hồi mật khẩu quản trị phải cùng MST với dữ liệu. Nếu MST trong giấy phép khác thông tin công ty đã nhập tay trước đây, app cảnh báo lúc khởi động.
- **Quên mật khẩu quản trị**: phục hồi bằng giấy phép HAK (mã yêu cầu mới + `HAKA4` + `.haksetup`), không cần thao tác trên máy.
- Cảnh báo khi giấy phép còn từ 14 ngày trở xuống.

Giấy phép cấp trước 0.9.0 (không có đủ Tên, Địa chỉ, MST, Điện thoại) cần cấp lại bằng công cụ cấp phép chuẩn. Xuất bản sao lưu ra ổ khác và đóng VC Cost trước khi chạy Setup. Bộ cài chưa ký số. Kiểm tra SHA-256 trước khi chạy.

# VC Cost 0.8.14 — schema SQLite 10

- Nhập phiếu chỉ gợi ý đợt khi có một đợt mở bao phủ các ngày cân hợp lệ. Xác nhận đợt sẽ xem trước lại với nơi đến mặc định; ghi đúng các lựa chọn đã xem trước.
- Mẫu nhập hỗ trợ tối đa ba dòng tiêu đề. Ghép và lưu tên tài xế, giữ số 0 đầu của mã phiếu, và tách tổng khối lượng đọc được khỏi khối lượng các dòng hợp lệ.
- Tra cứu nhanh hiển thị tiền theo đồng và mở đúng phiếu. Bìa gói quyết toán hiển thị nhãn “THAM KHẢO” khi phạm vi lọc có phiếu đã chốt.
- Sao lưu phụ báo trạng thái riêng, kiểm tra SHA-256 và chỉ đưa tệp hoàn chỉnh vào thư mục đích.

Khi nâng cấp, xuất bản sao lưu ra ổ khác và đóng VC Cost trước khi chạy Setup. Bộ cài chưa ký số. Kiểm tra SHA-256 trước khi chạy.

## VC Cost 0.8.11 — schema SQLite 9

- Kiểm tra giờ cân ngay khi đọc thử và xem trước. Dòng có giờ sai được báo theo số dòng Excel. Hiển thị cả lần cân 2 và nơi đến đã nhận dạng khi người dùng ghép các cột này.
- Ưu tiên sheet đã lưu nếu đủ tiêu đề. Khi có nhiều sheet cùng khớp, yêu cầu chọn sheet. Giữ cách ghép thủ công theo tên tiêu đề khi đổi sheet và báo rõ tên thiếu hoặc trùng.
- Đọc CSV có dòng giới thiệu trước tiêu đề và dấu phân cách trong ngoặc kép. Cảnh báo các dòng giống phiếu cân dưới dòng tổng, kể cả khi chúng có lỗi.
- Mở tệp XLSX lớn bằng luồng nền. Chỉ chuyển toàn bộ sheet đã chọn thành bảng khi cần đọc dữ liệu.
- Chọn từ 1 đến 5.000 dòng nhập liệu khi tải mẫu. Mẫu giá dầu dùng cùng loại mặc định với kỳ điều chỉnh giá dầu là **DO 0,05S-II**.

Xuất bản sao lưu ra ổ khác rồi đóng VC Cost trước khi chạy Setup. Schema vẫn là 9. Bộ cài chưa ký số. Kiểm tra SHA-256 trước khi chạy.

## VC Cost 0.8.10 — schema SQLite 9

- **Nâng cấp Bộ Biểu Mẫu Doanh Nghiệp (Corporate Grade)**: Đồng bộ cả 4 file mẫu chuẩn (Phiếu cân `BM-01`, Danh sách xe `BM-02`, Bảng kê đối tác `BM-03`, Giá dầu `BM-04`) và mẫu tùy chỉnh theo palette Navy `#1F4E79` & Header Dark `#143452`. Cài đặt Sheet Protection bảo vệ ô công thức và tiêu đề, mở khóa vùng nhập liệu cho người dùng.
- **Xử lý ngày giờ linh hoạt**: Tự động ghép ngày và giờ khi nằm ở 2 cột riêng, hỗ trợ mọi định dạng văn bản (tiếng Việt `8h30`, `08h30p`, số thập phân ngày `0.5`, `1:30 PM`), kiểm tra chống xung đột thời gian.
- **Trực quan hóa màn hình Tạo mẫu Excel**: Bảng ghép cột hiển thị ngay dữ liệu mẫu thực tế của dòng 1 khi chọn cột nguồn, có hướng dẫn ghép ngày giờ chi tiết và xem trước ngày giờ đã ghép tại bước Đọc thử & đối chiếu.
- **Tải mẫu nhanh**: Tích hợp các nút tải mẫu chuẩn Doanh nghiệp trực tiếp tại màn hình Import và quản lý mẫu.

Cài đặt và nâng cấp: Xuất bản sao lưu ra ổ khác rồi đóng VC Cost trước khi chạy Setup. Schema vẫn là 9. Bộ cài chưa ký số. Kiểm tra SHA-256 trước khi chạy.

## VC Cost 0.8.9 — schema SQLite 9

- **Cài đặt → Mẫu nhập Excel → Tạo mẫu** trình bày thành ba bước. Bảng ghép cột hiển thị trường phiếu cân, cột nguồn và tiêu đề lưu theo mẫu.
- Phiếu cân và xem trước import dùng tiêu đề **Ngày giờ cân 1/2**. Tệp có ngày và giờ ở hai cột có thể ghép thành một giá trị datetime cho mỗi lần cân.
- Bao gồm bố cục Phiếu cân và các tab Cài đặt từ PR #38.

Xuất bản sao lưu ra ổ khác rồi đóng VC Cost trước khi chạy Setup. Schema vẫn là 9. Bộ cài chưa ký số. Kiểm tra SHA-256 trước khi chạy.

## VC Cost 0.8.8 — schema SQLite 9

- Đối chiếu phiếu cân quy đổi tấn sang kg. Dữ liệu đối tác không đọc được hoặc mâu thuẫn biển số, ngày cân được đưa vào **Cần kiểm tra**.
- Nhập phiếu theo **Nơi đến** trên từng dòng. Ô trống dùng mặc định, còn nơi đến lạ được báo lỗi trước khi ghi.
- Đọc thử cảnh báo đơn vị mâu thuẫn và đối chiếu cả tổng công bố ở đầu bảng. Dùng **Cài đặt → Mẫu nhập Excel → Tải file mẫu** để xuất file với tiêu đề đã lưu, hướng dẫn và ba dòng minh họa riêng.
- Nếu nạp dữ liệu ban đầu bị gián đoạn trên bản này, lần mở tiếp theo sẽ thử lại.

## Cài đặt và nâng cấp

Xuất bản sao lưu ra ổ khác rồi đóng VC Cost trước khi chạy Setup. Schema vẫn là 9. Setup và Portable chưa ký số. Đối chiếu tệp tải về với `SHA256SUMS.txt`.

## VC Cost 0.8.7 — schema SQLite 9

- Trong **Cài đặt → Mẫu nhập Excel**, quản trị viên có thể chọn sheet, ghép cột từ tiêu đề một hoặc hai dòng, đọc thử, rồi lưu và đặt mẫu mặc định.
- Ứng dụng ghép theo tên tiêu đề khi cột đổi vị trí, quy đổi kg/tấn, giữ số 0 đầu của mã phiếu và đối chiếu tổng công bố khi đọc được.
- Mở **Lịch sử import → Chi tiết** để xem cách đọc của lô và đọc lại đúng file nguồn theo cấu hình đã lưu.

## Cài đặt và nâng cấp

Xuất bản sao lưu ra ổ khác rồi đóng VC Cost trước khi chạy Setup. Schema vẫn là 9. Setup và Portable chưa ký số. Đối chiếu tệp tải về với `SHA256SUMS.txt`.

## VC Cost 0.8.6 — schema SQLite 9

- Bản sao lưu thủ công và tự động mới chứa SQLite và tệp Excel/CSV nguồn trong cùng tệp `.db`. Khôi phục kiểm SHA-256 từng tệp. Bản sao lưu cũ và bản trước import vẫn khôi phục được dữ liệu SQLite.
- Bảng kê chốt mới giữ thông tin bên ký và hợp đồng. Với kỳ cũ, đối chiếu thông tin này với chứng từ gốc.
- Bảng kê lọc có phiếu đã chốt, nhưng không khớp trọn một lần chốt, có nhãn **Tham khảo** trên màn hình, Excel và PDF. Dùng **Lịch sử chốt kỳ** để lấy chứng từ in ký.

## Cài đặt và nâng cấp

Xuất bản sao lưu ra ổ khác rồi đóng VC Cost trước khi chạy Setup. Từ 0.8.5, schema vẫn là 9. Setup và Portable chưa ký số. Đối chiếu tệp tải về với `SHA256SUMS.txt`.

## VC Cost 0.8.5 — schema SQLite 9

- Mở khóa chốt toàn đợt sẽ mở lại đợt và giữ nguyên các phiếu còn khóa theo lần chốt riêng.
- Chốt theo khoảng ngày cho một đơn vị chỉ giới hạn nhập, sửa và duyệt phiếu thuộc phạm vi đó.
- Mở **Lịch sử chốt kỳ → Bảng kê đã chốt** để xem hoặc xuất Excel/PDF theo đúng dữ liệu và quy tắc làm tròn khi chốt. Với kỳ cũ, ứng dụng đối chiếu chi tiết dựng lại với tổng đã lưu. Nếu không khớp, cần dùng chứng từ gốc.
- Kiểm thử giao diện sẽ báo thất bại khi bảng vi phạm quy tắc hiển thị số, ngày hoặc căn lề.

## Nâng cấp
Tạo và xuất bản sao lưu ra thư mục riêng trong bản đang dùng, sau đó đóng ứng dụng rồi chạy Setup. Lần mở đầu tự tạo bản `PRE_MIGRATION` và nâng dữ liệu từ schema 8 lên 9. Để quay lại 0.8.4, dùng bản sao lưu trước nâng cấp. Setup và Portable chưa ký số. Kiểm tra tệp tải về theo `SHA256SUMS.txt`.

## VC Cost 0.8.4 — schema SQLite 8

Ứng dụng quản lý chi phí vận chuyển offline cho HAK. Bản vá sau đợt rà soát toàn diện (bảo mật, nghiệp vụ, kiểm thử, phát hành). Không đổi cấu trúc CSDL (vẫn schema 8), cài đè lên 0.8.3 không cần thao tác thêm.

## Thay đổi trong 0.8.4
- **An toàn**: tên tệp khi nhập/xuất được làm sạch; đọc Excel có giới hạn kích thước (chống tệp phình giải nén); chỉ Admin được xuất sao lưu.
- **Nhập liệu**: bản xem trước cũ được kiểm tra lại khi ghi (không mất dữ liệu âm thầm); nhận diện trùng trong cùng tệp kể cả khi tên địa điểm viết khác nhau.
- **Chốt kỳ/đợt**: chốt một phần nhà xe không khóa cả đợt; đổi quy tắc làm tròn khi đã có kỳ chốt phải xác nhận.
- **Báo cáo**: tiền chỉ tính cho phiếu đã có giá; theo nơi xuất không gộp nơi chưa khớp danh mục.
- **Duyệt phiếu**: chuyển đợt không đưa phiếu Đã duyệt về Nháp.


## 0.8.3
Ứng dụng quản lý chi phí vận chuyển offline cho HAK. Bản vá sau lần kiểm tra thứ hai trên 0.8.2. Không đổi cấu trúc CSDL (vẫn schema 8), cài đè lên 0.8.2 không cần nâng cấp dữ liệu.

### Thay đổi trong 0.8.3
- **Bảng giá**: đổi trạng thái một bảng giá đang có phiếu sử dụng phải xác nhận; hộp xác nhận nói rõ số phiếu sẽ được tính lại và số phiếu đã chốt giữ nguyên. Khi bật duyệt phiếu, phiếu đã duyệt bị đổi tiền được ghi nhật ký và báo ở Trung tâm cảnh báo.
- **Nhập liệu**: hoàn tác một lần import không làm mất dòng "Cần kiểm tra" mà lần import sau còn đang dựa vào.
- **Duyệt phiếu**: bật phân quyền khi duyệt phiếu đã bật mà chỉ có 1 người duyệt → cảnh báo và cho chọn bật luôn *Cho phép tự duyệt*.
- **Giao diện & sao lưu**: ẩn nút giá dầu với vai trò không đủ quyền; mốc xuất sao lưu ra ổ khác hiện giờ địa phương và không bị lùi khi khôi phục dữ liệu cũ.


## 0.8.2
Bản vá sau kiểm tra trên 0.8.1: sửa lỗi vượt quyền bảng giá, nút Duyệt khi bật phân quyền, kẹt duyệt ở chế độ 1 người, hàng chờ "Cần kiểm tra" bị nhân dòng, giao diện cha–con và độ tin cậy sao lưu.

## Thay đổi trong 0.8.2
- **Quyền theo bảng**: bảng giá và giá dầu chỉ người có quyền *Duyệt* mới thêm/sửa/xóa (trước đây quyền *Nhập* tạo được bảng giá riêng làm đổi tổng tiền). Thông số giá chỉ đổi qua "Phiên bản giá mới"; "Áp dụng" bảng tính đơn giá và duyệt kỳ giá dầu có xem trước tác động và xác nhận.
- **Duyệt phiếu**: sửa nút Duyệt bị ẩn khi bật phân quyền; tùy chọn *Cho phép tự duyệt* (mặc định tắt) cho chế độ 1 người; cảnh báo khi bật duyệt/khóa/hạ quyền làm còn dưới 2 người có quyền duyệt; nhãn "Tự duyệt" và nhật ký `tu_duyet`.
- **Nhập liệu**: nhập lại cùng dòng xung đột không tạo thêm dòng chờ; số liệu khác được nhóm theo phiếu; bước xem trước hiện riêng số dòng "đã chờ kiểm tra".
- **Giao diện danh mục cha–con**: xóa dòng con có xác nhận, tiêu đề đường dẫn, làm mới bảng cha sau mọi thay đổi.
- **Sao lưu**: kiểm tra sao lưu tự động mỗi 60 phút (mở qua đêm vẫn có bản AUTO), nhắc xuất ra ổ khác sau 7 ngày (cấu hình được), hộp thoại lưu chọn loại tệp theo đuôi.

## Đã có từ 0.8.1
- Khi bật duyệt, phiếu mới hoặc vừa sửa là Nháp. Phiếu vào số liệu sau khi được duyệt; tài khoản nhập/sửa cần người khác duyệt khi bật phân quyền.
- Backend bảo vệ Dashboard, tổng hợp, bảng kê, đối chiếu và biểu mẫu ký theo trạng thái đã duyệt. Bộ lọc Nháp cho kết quả rỗng ở các đầu ra này; mở rộng trạng thái vẫn giữ phạm vi đã duyệt.
- Màn Phiếu cân xem được Nháp. Excel mặc định chỉ xuất Đã duyệt, có ghi số Nháp bị bỏ qua; lọc Nháp rõ ràng thì xuất dữ liệu Nháp kèm trạng thái.
- Giữ kiểm tra phiên bản trước khi duyệt của 0.8.0; phiên bản bao gồm toàn bộ nội dung cần duyệt và tác vụ hàng loạt lấy đủ phiên bản các phiếu.
- Bộ đếm lọc theo đúng màn nhập/báo cáo; phản hồi đếm cũ được bỏ qua khi đổi lọc nhanh.
- Sửa trực tiếp đối chiếu KL hàng với hai số cân, kiểm tra số hữu hạn và lý do; xóa giờ cân 2 được xử lý đúng.
- Ghi import kiểm lại ngưỡng khối lượng hiện hành. Hoàn tác cập nhật số liệu khi bật duyệt đưa phiếu về Nháp để xác nhận lại.

## Nâng cấp
1. Trong app cũ, tạo bản sao lưu và xuất sang thư mục riêng. Ghi lại đường dẫn dữ liệu đang dùng, rồi đóng app.
2. Cài Setup mới hoặc dùng Portable với đúng thư mục dữ liệu.
3. Schema 6/7 nâng lên 8 (migration 008 dựng lại một bảng nhỏ, giữ nguyên dữ liệu); các phiếu cũ mang trạng thái Đã duyệt. Ứng dụng tạo PRE_MIGRATION trước khi nâng schema; duyệt phiếu mặc định tắt.
4. Nếu bật duyệt, mở Phiếu cân và lọc Nháp để xử lý. Báo cáo và chứng từ có ghi phạm vi đã duyệt.
5. Đối chiếu cùng bộ lọc sau nâng cấp. Giữ PRE_MIGRATION để phục hồi nếu cần dùng lại bản cũ phù hợp schema.

## Kiểm tra và giới hạn
Bộ cài được lấy từ Windows CI sau các bước kiểm thử, cài mới, nâng từ bản cũ lên schema 8, thư mục tùy chỉnh và Portable. Mỗi bộ cài có SHA-256 kèm theo.

Bộ cài chưa ký số. Tại lần kiểm tra dependency, runtime có 0 cảnh báo; cây công cụ build còn 9 mục high từ picomatch (GHSA-fc5q-39xc-vjpf), chờ bản vá upstream. Kết quả nghiệm thu dùng fixture và DB thử.
