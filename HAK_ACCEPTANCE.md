# Nghiệm thu HAK_VC_HHH theo Master V4.0

Phạm vi gồm danh mục xe, nhà vận chuyển, địa điểm, tuyến, đợt/tàu, hợp đồng, giá và kỳ điều chỉnh dầu. Quy trình gồm nhập, sửa, xóa, duyệt phiếu cân, tính cước, tổng hợp, đối chiếu, xuất chứng từ, chốt kỳ và bảo vệ dữ liệu theo công ty. Bảng kê xác định giá trị thanh toán. Theo dõi số dư và thu chi công nợ nằm ngoài phạm vi.

## Mốc và bằng chứng

- Bản đang phát hành là **v0.11.1**, nguồn `7a19ac63c612d16fb5ecc58659989cac18d4cc71`. CI Linux [47661183749](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/actions/runs/47661183749), Windows build và nghiệm thu [47661186095](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/actions/runs/47661186095/job/146118882509), phát hành [47663433318](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/actions/runs/47663433318).
- Main khi bắt đầu rà là `c8597e1662303f7fa487fe5215fee9772b81fde6`. Hai thay đổi so với nguồn release là tài liệu. [CI Linux](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/actions/runs/48071912251) · [Windows và bộ cài](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/actions/runs/48071912312/job/147496678735).
- Ứng viên **v0.11.2** (phiên bản được chủ sở hữu phê duyệt riêng) sửa nhãn VAT trong Bảng tính đơn giá PDF/Excel. Nhãn thuế suất lấy từ các phiếu đã duyệt; nếu kỳ có nhiều mức thì dòng tổng ghi tổng thuế GTGT. Kiểm hồi quy cục bộ đạt với 0%, 10% và kỳ có cả hai mức. Kết quả Windows và bộ cài của ứng viên xem ở PR.
- KCS đối chiếu phạm vi CI, tái hiện nhãn 8% cho dữ liệu 0% ở cả hai định dạng và kiểm ranh giới QA/production. KCS chạy lại 3 ca hồi quy VAT và chứng từ in, đạt 3/3 trên bản sửa. Tình trạng phát hành hiện hành xem [Issue #55](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/issues/55).

## 30 tiêu chí

PASS ghi bằng chứng đã có trên phạm vi nêu trong từng dòng. Bằng chứng của bản 0.11.1 và main xuất phát được dùng lại cho phần ứng viên giữ nguyên. Các tiêu chí có liên quan đến thay đổi hoặc EXE của ứng viên cần kết quả trên đúng commit ứng viên.

| Tiêu chí | Trạng thái | Bằng chứng |
|---|---|---|
| TC01 Nghiệp vụ | PASS | Danh mục, phiếu cân, kỳ, bảng giá, đối chiếu và chốt kỳ trong CI nguồn. |
| TC02 Công thức | PASS | Bộ kiểm engine và báo cáo V.47, 2.035 phiếu, 38.563.700 kg, 5.512.904.418,24 đ. [Đối chiếu](docs/EXCEL_VS_APP_VALIDATION.md) |
| TC03 Nhập, sửa, xóa | PASS | Kiểm nhập lô, sửa phiếu, duyệt, hủy và hoàn tác trong CI. |
| TC04 Sai và trùng | PASS | Kiểm khối lượng, ngày giờ, phiếu trùng và xung đột. |
| TC05 Tổng hợp và đối chiếu | PASS | Test tích hợp, đối chiếu V.47 và phép tính VAT, gồm ca 0% và nhiều mức. |
| TC06 Excel | PASS | Kiểm nhập/xuất, mẫu nhiều dòng và kiểm workbook hồi quy VAT cục bộ. |
| TC07 Chứng từ in | PASS | Kiểm chứng từ, tạo PDF bản đóng gói và kiểm nội dung HTML hồi quy VAT cục bộ. |
| TC08 Bố cục và chữ ký | PASS | Chromium xuất A4: bảng kê 5 trang, đủ 110 phiếu, lặp tiêu đề phụ lục, có số trang và chữ ký hai bên. Bảng tính đơn giá một trang có đủ tổng thuế, tổng tiền và chữ ký. [Bằng chứng](docs/evidence/v4/print-inspection.json) |
| TC09 Lưu trữ | PASS | Kiểm SQLite trên hai driver, toàn vẹn và lưu trữ trong CI. |
| TC10 Cách ly công ty | PASS | Suite công ty, đường dẫn, hồ sơ, chuyển công ty và kiểm Launcher. |
| TC11 Phân quyền | PASS | Bốn vai trò và khóa đăng nhập được kiểm bằng bộ dữ liệu QA. |
| TC12 Sao lưu | PASS | Kiểm sao lưu, lịch và đích phụ. |
| TC13 Khôi phục | PASS | Kiểm restore, đối chiếu MST/định danh và journal phục hồi. |
| TC14 Dữ liệu khi nâng cấp | PASS | Windows cài bộ cài chính thức rồi kiểm giữ fixture và test migration schema 4/6/7/8/9 lên 10. |
| TC15 Phục hồi nâng cấp lỗi | PASS | Kiểm rollback migration và restore journal. Windows kiểm gỡ/đổi bản trên dữ liệu cô lập. |
| TC16 Bảo mật nghiêm trọng | PASS | CI kiểm IPC, tách công ty, khóa đăng nhập và chặn QA/reset trên bản production. |
| TC17 Cấp phép offline | PASS | Luồng HAK4/HAKA4 và tương thích RC1. |
| TC18 Kích hoạt hợp lệ | PASS | Windows cấp phép QA tự động, mở lại bản đóng gói và E2E Launcher. |
| TC19 Từ chối giấy phép lỗi | PASS | CI kiểm chữ ký sai, mã sai, hết hạn, khóa QA trên bản production. |
| TC20 Giữ giấy phép hợp lệ khi nâng cấp | PASS | Windows chạy đúng điểm vào Setup update với giấy phép QA hợp lệ. Bằng chứng EXE thực một người dùng được lưu riêng tại PR #61. |
| TC21 Bảo vệ khóa ký | PASS | Chính sách HAK offline và kiểm nội dung ASAR production; chạy CI chỉ có khóa thử riêng của lượt chạy. |
| TC22 QA cách ly | PASS | Windows build lại EXE không có policy QA và xác nhận mã thoát khi chạy lệnh kiểm thử. |
| TC23 Bộ cài Windows | FAIL | Bộ cài v0.11.1 có sẵn. Ứng viên cần kết quả Windows trên đúng commit. |
| TC24 Cài, chạy và gỡ | FAIL | Windows đã kiểm bản phát hành. Chờ Windows run của ứng viên. |
| TC25 Nâng cấp | FAIL | Windows đã kiểm bản phát hành. Chờ Windows run của ứng viên. |
| TC26 Lỗi nghiêm trọng | FAIL | Đã sửa nhãn VAT sai ở ứng viên. Chờ kiểm độc lập và hồi quy Windows. |
| TC27 Giao diện | PASS | Windows có E2E Launcher, giao diện và ảnh quy trình mẫu Excel. |
| TC28 Kiểm thử bắt buộc | FAIL | Chờ kết quả CI của ứng viên. |
| TC29 Phiên bản, SHA-256, commit | FAIL | Bản v0.11.1 có BUILD_INFO và SHA-256. Chủ sở hữu đã phê duyệt v0.11.2 tại repo HAK_VC_HHH. SHA-256 và BUILD_INFO của ứng viên lấy từ Windows run của đúng nguồn phát hành. |
| TC30 KCS và bàn giao | FAIL | Kiểm độc lập đã đối chiếu bản xuất phát. KCS đã đạt 3/3 kiểm tra bổ sung. Bàn giao bản phát hành sau khi kiểm và đối chiếu bộ cài v0.11.2. |

## Bộ cài đang phát hành

| Tệp v0.11.1 | SHA-256 |
|---|---|
| Setup | `2772e0e48427c38db3e027bb9c45c1eddb989b35b86d85b869365c1732fc6ea9` |
| Portable | `58155bb9bfa604342735343370f00f1c549e4987875792b2c73d5bbf1150fd48` |

[Release v0.11.1](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/releases/tag/v0.11.1). Bản này có trước bản sửa nhãn VAT. Master xem các kiểm thử Windows QA riêng, cấp phép production trong CI, ký mã, SmartScreen desktop và Artifact Attestation là ngoài cổng phát hành hiện tại.
