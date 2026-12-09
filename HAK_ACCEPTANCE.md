# Nghiệm thu HAK_VC_HHH theo Master V4.0

Phạm vi gồm danh mục xe, nhà vận chuyển, địa điểm, tuyến, đợt/tàu, hợp đồng, giá và kỳ điều chỉnh dầu. Quy trình gồm nhập, sửa, xóa, duyệt phiếu cân, tính cước, tổng hợp, đối chiếu, xuất chứng từ, chốt kỳ và bảo vệ dữ liệu theo công ty. Bảng kê xác định giá trị thanh toán. Theo dõi số dư và thu chi công nợ nằm ngoài phạm vi.

## Nghiệm thu thay đổi v0.11.5

Đang chuẩn bị nghiệm thu mã nguồn, bộ cài và hậu kiểm EXE phát hành. Các bằng chứng v0.11.4 bên dưới giữ theo phiên bản tương ứng.

## Nghiệm thu thay đổi v0.11.4

- PR #64 bổ sung xem trước A4 và kiểm thử hồi quy cho dev server, phân trang SQL và bản in. Kiểm thử tại chỗ ghi nhận 367 ca Node đạt, 1 ca DPAPI chỉ chạy trên Windows, 25/25 ca tổng hợp và đối chiếu V.47 khớp Excel. Chromium hiển thị đủ bốn mẫu A4 và tải được PDF/Excel.
- PR #64 đạt [CI Linux](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/actions/runs/48168855095) và [CI Windows](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/actions/runs/48168854929) trên commit `d78e627523c6962244f9b10ad4d40ac95d2b02ba`. Bản kiểm thử tải tệp Excel kiểm tra tên và nội dung workbook tải xuống.
- **Stable v0.11.4 đã phát hành** từ commit gộp trên `main` `92a1ca8c287789ea720257264f756bf5ef15c450`. Windows run `48171179167`, job `147849282253`, đạt Launcher, cài mới, nâng cấp, thư mục dữ liệu, Portable, cổng cấp phép trên hai EXE cuối và vòng đời từ bản v0.10.0. Kích hoạt dùng giấy phép QA. [Windows build và nghiệm thu](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/actions/runs/48171179167/job/147849282253)
- Release run `48176209937` đã đối chiếu phiên bản, commit, SHA-256 và BUILD_INFO trước khi đăng. Đã tải lại Setup và Portable từ Release rồi tính SHA-256 độc lập. Kết quả khớp artifact Windows và tệp kiểm tổng. [Release run](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/actions/runs/48176209937) · [Tải v0.11.4](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/releases/tag/v0.11.4)

| Tệp phát hành | SHA-256 |
|---|---|
| VC-Cost-0.11.4-Setup.exe | `425c3c4ffd900d446ea2590aeee2dc26447f61be85e3ff99456abb85ad053976` |
| VC-Cost-0.11.4-Portable.exe | `95583a4e438eb6889970e9ac2d8f00007b37b45200aa2b881a75da3b13832958` |

## Nghiệm thu thay đổi v0.11.3

- Phạm vi thay đổi gồm xem trước và phân trang Import, sửa phiếu có phân quyền, điều hướng Dashboard, kỳ giá dầu, bảo vệ kỳ đã chốt và xuất Excel. SQLite schema 10 và cơ chế giấy phép offline giữ theo v0.11.2.
- PR #63 có bằng chứng tại chỗ cho 364 ca Node đạt, 1 ca DPAPI dành riêng cho Windows, đối chiếu V.47 khớp Excel, RC1 đạt và Chromium đạt cả luồng sửa phiếu, phân trang và trạng thái Đã chờ kiểm tra.
- **Stable v0.11.3 đã phát hành.** Nguồn bộ cài `74da8f15324e0cea8529c441321f162748549ea8` thuộc `main` và có cây mã trùng commit gộp `7aeba4d32a2c53b5deab8e7d0b4c06931a695df4`. [PR #63](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/pull/63) · [CI Linux 48153380969](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/actions/runs/48153380969) · [CI Windows 48153380878](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/actions/runs/48153380878)
- Windows build `48153408802`, job `147786247462`, đạt các bước Launcher, kích hoạt QA, cài mới, nâng cấp, thư mục dữ liệu, Portable, cổng cấp phép trên hai EXE cuối và kiểm vòng đời từ bộ cài chính thức v0.10.0. Ca production kiểm cổng cấp phép và bảo toàn fixture khi chưa kích hoạt. Kích hoạt bằng giấy phép production nằm ngoài lượt này. [Windows build](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/actions/runs/48153408802/job/147786247462)
- Lượt Release `48162606361` đối chiếu `BUILD_INFO.json` và SHA-256 trước khi đăng. Sau phát hành đã tải lại hai EXE, tính SHA-256 độc lập và xác nhận khớp cả artifact Windows lẫn `SHA256SUMS.txt`. Tag trỏ đúng commit nguồn. [Release run](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/actions/runs/48162606361) · [Tải v0.11.3](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/releases/tag/v0.11.3)

| Tệp phát hành | SHA-256 |
|---|---|
| VC-Cost-0.11.3-Setup.exe | `e0ee8ce0ce63b730917f5594989780d4c2cbf3ae67e01781cc78c3b098ad3bca` |
| VC-Cost-0.11.3-Portable.exe | `ff5c32a142faddf01def5e9b9b82258e41ce6805476f0fd86e072152259bc1ca` |

## Mốc và bằng chứng

- Mốc phát hành trước là **v0.11.1**, nguồn `7a19ac63c612d16fb5ecc58659989cac18d4cc71`. CI Linux [47661183749](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/actions/runs/47661183749), Windows build và nghiệm thu [47661186095](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/actions/runs/47661186095/job/146118882509), phát hành [47663433318](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/actions/runs/47663433318).
- Main khi bắt đầu rà là `c8597e1662303f7fa487fe5215fee9772b81fde6`. Hai thay đổi so với nguồn release là tài liệu. [CI Linux](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/actions/runs/48071912251) · [Windows và bộ cài](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/actions/runs/48071912312/job/147496678735).
- **Stable v0.11.2** sửa nhãn VAT Bảng tính đơn giá PDF/Excel. Hồi quy đạt ở 0%, 10% và kỳ có cả hai mức. Nguồn bộ cài `719f2e9736975d2b3e3e2c33840eb7797d2e46e9`. [CI PR](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/actions/runs/48106223326) · [Windows PR](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/actions/runs/48106223414) · [Windows phát hành](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/actions/runs/48107548769) · [Release run](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/actions/runs/48112880769)
- KCS đối chiếu phạm vi CI, tái hiện nhãn 8% cho dữ liệu 0% ở cả hai định dạng và kiểm ranh giới QA/production. KCS chạy lại 3 ca hồi quy VAT và chứng từ in, đạt 3/3 trên bản sửa. Tình trạng phát hành hiện hành xem [Issue #55](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/issues/55).

## 30 tiêu chí

PASS ghi bằng chứng đã có trên phạm vi nêu trong từng dòng. Bằng chứng trước đây được dùng lại cho nghiệp vụ giữ nguyên. Các ca chịu tác động và bộ cài v0.11.2 có bằng chứng trên đúng nguồn phát hành.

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
| TC23 Bộ cài Windows | PASS | Setup và Portable được dựng và kiểm trên GitHub-hosted Windows. |
| TC24 Cài, chạy và gỡ | PASS | Windows kiểm cài mới, khởi động, gỡ, cài lại, cổng giấy phép của hai EXE cuối cùng. |
| TC25 Nâng cấp | PASS | Windows kiểm nâng cấp từ bộ cài v0.10.0, giữ DB fixture và tách hồ sơ Portable. |
| TC26 Lỗi nghiêm trọng | PASS | Đã sửa nhãn VAT sai. Ba ca KCS độc lập, kiểm A4 và CI Windows đều đạt. |
| TC27 Giao diện | PASS | Windows có E2E Launcher, giao diện và ảnh quy trình mẫu Excel. |
| TC28 Kiểm thử bắt buộc | PASS | CI Linux và Windows đạt; lượt Windows phát hành riêng đạt trên đúng source SHA. |
| TC29 Phiên bản, SHA-256, commit | PASS | Đã tính SHA-256 độc lập từ artifact và đối chiếu BUILD_INFO, kết quả phát hành ở dưới. |
| TC30 KCS và bàn giao | PASS | KCS độc lập đối chiếu ca VAT và chứng từ. Issue #55 ghi kết quả và bộ cài Stable. |

## Bộ cài lịch sử v0.11.1

| Tệp v0.11.1 | SHA-256 |
|---|---|
| Setup | `2772e0e48427c38db3e027bb9c45c1eddb989b35b86d85b869365c1732fc6ea9` |
| Portable | `58155bb9bfa604342735343370f00f1c549e4987875792b2c73d5bbf1150fd48` |

[Release v0.11.1](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/releases/tag/v0.11.1). Bản này có trước bản sửa nhãn VAT. Master xem các kiểm thử Windows QA riêng, cấp phép production trong CI, ký mã, SmartScreen desktop và Artifact Attestation là ngoài cổng phát hành hiện tại.

## Bộ cài Stable v0.11.2

Nguồn `719f2e9736975d2b3e3e2c33840eb7797d2e46e9`, đã gộp vào main qua `fc6324a702d597c29d677b4f30947af294d3f3c8`. Cây mã của commit gộp khớp cây mã nguồn của bộ cài.

| Tệp Windows x64 | SHA-256 |
|---|---|
| [Setup](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/releases/download/v0.11.2/VC-Cost-0.11.2-Setup.exe) | `7444275b93ef1e6ac9d4d3dcff5f103feca492001eb8db780ad62a66ff4ec425` |
| [Portable](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/releases/download/v0.11.2/VC-Cost-0.11.2-Portable.exe) | `35f6f84aba92b8442a2d348e4744e3b5f9b1ac9cde39bee551c6336330e7a0ac` |

[Release v0.11.2](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/releases/tag/v0.11.2) · [BUILD_INFO.json](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/releases/download/v0.11.2/BUILD_INFO.json) · [SHA256SUMS.txt](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/releases/download/v0.11.2/SHA256SUMS.txt).

Nghiệm thu dùng giấy phép QA. Ca nâng cấp bốn tài khoản với giấy phép phát hành theo V3.3 giữ trạng thái chưa chạy trong hồ sơ lịch sử PR #61. Chẩn đoán phụ thuộc ghi nhận GHSA-2756-j7rr-9464 ở API giải nén ra đĩa của unzipper. Luồng Excel của sản phẩm dùng ExcelJS `xlsx.load` qua JSZip trong bộ nhớ; không gọi API bị ảnh hưởng.
