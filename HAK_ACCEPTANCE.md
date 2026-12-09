# Nghiệm thu HAK_VC_HHH theo Master V4.0

Phạm vi gồm danh mục xe, nhà vận chuyển, địa điểm, tuyến, đợt/tàu, hợp đồng, giá và kỳ điều chỉnh dầu. Quy trình gồm nhập, sửa, xóa, duyệt phiếu cân, tính cước, tổng hợp, đối chiếu, xuất chứng từ, chốt kỳ và bảo vệ dữ liệu theo công ty. Bảng kê xác định giá trị thanh toán. Theo dõi số dư và thu chi công nợ nằm ngoài phạm vi.

## Nghiệm thu thay đổi v0.11.5

- PR #65 sửa luồng nhập số và lưu tài xế khi sửa phiếu, làm mới badge và màn hình hiện hành, bổ sung xem trước A4 cho báo cáo, cập nhật tiến độ Import và giữ định dạng văn bản cho cột địa điểm trong Excel. Source trên `main` là `4ac9359ed12e077eac4cca507201bd898b5fa926`. Cây mã khớp HEAD PR đã kiểm thử `1fd6b83b8f762fea5bfb9421bd5a5b174a7b3763`. [PR #65](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/pull/65)
- CI Linux và Windows đạt trước và sau khi gộp. Linux trên main đạt 370 kiểm thử với từng driver SQLite, 1 ca DPAPI dành cho Windows. Kiểm cú pháp đạt, bộ tổng hợp đạt 25/25, ma trận lịch sử có 0 lỗi và 0 dòng bị gắn cờ. Excel V.47 khớp 2.035 phiếu, 38.563.700 kg và 5.512.904.418,24 đ. B01 kiểm bốn vai trò trên fixture sinh từ nguồn tag v0.10.0, gồm nâng cấp và khôi phục bản sao. [Linux PR 48193486627](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/actions/runs/48193486627) · [Windows PR 48193486646](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/actions/runs/48193486646) · [Linux main 48215158154](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/actions/runs/48215158154) · [Windows main 48215158138](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/actions/runs/48215158138)
- Build Windows `48215162214`, job `148001000971`, đạt trên đúng commit nguồn. Hai driver SQLite đều đạt 371/371 ca, gồm DPAPI. Đã kiểm Playwright 6/6, RC1, CapPhep, biên dịch CredUI, Launcher, PDF, backup/restore, migration lên schema 10, thư mục tùy chỉnh và vòng đời EXE chính thức từ v0.10.0 theo V4.0. Setup và Portable cuối cùng chặn khi thiếu giấy phép, `--qa-check` trả mã 2 và `ASAR_QA_COUNT=0`. Phạm vi kích hoạt dùng giấy phép QA. [Windows build và nghiệm thu](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/actions/runs/48215162214/job/148001000971)
- **Stable v0.11.5 đã phát hành.** Lượt phát hành `48218569817` đăng artifact từ Windows build trên. Đã tải lại bốn tệp đã đăng, tính SHA-256 độc lập, đối chiếu bảng kiểm tổng và xác nhận `BUILD_INFO.json`, commit nguồn và tag cùng trỏ đến mã đã nghiệm thu. [Release run](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/actions/runs/48218569817) · [Stable v0.11.5](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/releases/tag/v0.11.5)
- **Hậu kiểm độc lập:** Tệp Release khớp từng byte với artifact nguồn. So sánh ASAR từ đúng commit phát hành ghi nhận 0 chênh lệch ngoài `policy.qa.json` của bản QA. NSIS Wizard, NSIS Edge, ACL/DPAPI và kiểm production OFF đạt. Vòng đời đạt 44/46 pha, gồm cài, nâng cấp, sửa cài đặt, gỡ, cài lại, rollback và Portable. Tài khoản Standard User cài/gỡ thành công và bị từ chối ghi vào Program Files. Hai pha `P4.SU.QA_CHECK` và `P4.SU.GATE` ở trạng thái `BLOCKED_ENV`. Task Scheduler trả `267011` (tác vụ chưa chạy), nên chưa xác minh được mã thoát và kết quả chặn giấy phép trong phiên Standard User. Workflow hậu kiểm kết luận failure. Điều kiện đóng hai ca là chạy đúng Setup đã đối chiếu SHA-256 dưới tài khoản Standard User có phiên desktop tương tác. [Release Audit 48218669711, job 148012929023](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/actions/runs/48218669711/job/148012929023) · [Artifact hậu kiểm 16243738189](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/actions/runs/48218669711/artifacts/16243738189)

| Tệp phát hành Windows x64 | SHA-256 |
|---|---|
| [VC-Cost-0.11.5-Setup.exe](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/releases/download/v0.11.5/VC-Cost-0.11.5-Setup.exe) | `ec9a0dd55b5cb69cffb82ce316ba07cc80db013063716febd29fa50fc84f5e2f` |
| [VC-Cost-0.11.5-Portable.exe](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/releases/download/v0.11.5/VC-Cost-0.11.5-Portable.exe) | `5f04168a53971bb37a7f3a52ae053aa5f25cf723038e827aa11fb00f155427c6` |
| [SHA256SUMS.txt](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/releases/download/v0.11.5/SHA256SUMS.txt) | `740ce8bbd39f563eef5126e0e5385952595a4f80575b5e09155eaf90ce427d4c` |
| [BUILD_INFO.json](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/releases/download/v0.11.5/BUILD_INFO.json) | `3981eb402a5a8deca2fe1534102d09627400876a60271c6091c1ce3c698ebf49` |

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

PASS ghi nhận phạm vi bằng chứng nêu trong từng dòng. Các nghiệp vụ giữ nguyên dùng lại bằng chứng đã có. Các ca thay đổi và bộ cài v0.11.5 dùng bằng chứng trên nguồn và EXE phát hành v0.11.5. **Kết quả v0.11.5: 28 PASS / 2 PARTIAL.** TC24 và TC30 chờ bằng chứng cho hai ca Standard User.

| Tiêu chí | Trạng thái | Bằng chứng |
|---|---|---|
| TC01 Nghiệp vụ | PASS | Danh mục, phiếu cân, kỳ, bảng giá, đối chiếu và chốt kỳ trong CI nguồn. |
| TC02 Công thức | PASS | Bộ kiểm engine và báo cáo V.47, 2.035 phiếu, 38.563.700 kg, 5.512.904.418,24 đ. [Đối chiếu](docs/EXCEL_VS_APP_VALIDATION.md) |
| TC03 Nhập, sửa, xóa | PASS | v0.11.5 kiểm nhập lô, sửa số cân và tài xế, duyệt, hủy và hoàn tác trong CI. |
| TC04 Sai và trùng | PASS | Kiểm khối lượng, ngày giờ, phiếu trùng và xung đột. |
| TC05 Tổng hợp và đối chiếu | PASS | Test tích hợp, đối chiếu V.47 và phép tính VAT, gồm ca 0% và nhiều mức. |
| TC06 Excel | PASS | v0.11.5 kiểm nhập/xuất, mẫu nhiều dòng, tải workbook và giữ nơi xuất/nơi đến ở dạng văn bản. |
| TC07 Chứng từ in | PASS | v0.11.5 kiểm xem trước A4 trên Chromium, PDF bản đóng gói và mẫu báo cáo dùng chung. Giữ bằng chứng hồi quy VAT. |
| TC08 Bố cục và chữ ký | PASS | Playwright v0.11.5 kiểm mở khung A4 và nội dung báo cáo. Bằng chứng đã đạt kiểm bảng kê 5 trang, đủ 110 phiếu, tiêu đề phụ lục lặp, số trang và chữ ký hai bên. [Bằng chứng in](docs/evidence/v4/print-inspection.json) |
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
| TC23 Bộ cài Windows | PASS | Setup và Portable v0.11.5 được dựng và kiểm trên GitHub-hosted Windows, run 48215162214. |
| TC24 Cài, chạy và gỡ | PARTIAL | Windows build v0.11.5 đạt cài mới, khởi động, gỡ, cài lại và cổng giấy phép trên hai EXE cuối. Hậu kiểm Standard User đạt cài/gỡ. Khởi chạy hai ca QA_CHECK và GATE dưới Standard User đang BLOCKED_ENV. |
| TC25 Nâng cấp | PASS | Windows build v0.11.5 kiểm vòng đời từ Setup chính thức v0.10.0 và dữ liệu Portable. B01 bốn vai trò chạy trên fixture từ nguồn tag v0.10.0. |
| TC26 Lỗi nghiêm trọng | PASS | Các hồi quy v0.11.5 cho giá trị số, lưu tài xế, xuất Excel và A4 đều đạt. Giữ bằng chứng ba ca kiểm độc lập cho bản sửa VAT. |
| TC27 Giao diện | PASS | Windows build v0.11.5 đạt Launcher và 6/6 Playwright gồm mẫu Excel, sửa phiếu và xem trước A4. |
| TC28 Kiểm thử bắt buộc | PASS | CI Linux và Windows đạt trên PR #65 và main. Windows build 48215162214 đạt trên đúng source SHA phát hành v0.11.5. |
| TC29 Phiên bản, SHA-256, commit | PASS | Tag v0.11.5, BUILD_INFO, source SHA và artifact khớp. Đã tính SHA-256 độc lập từ tệp đã đăng, xem bảng v0.11.5 ở trên. |
| TC30 KCS và bàn giao | PARTIAL | Tệp v0.11.5 đã được bàn giao và đối chiếu độc lập. Release Audit 48218669711 đạt 44/46 pha vòng đời. Còn hai ca Standard User bị chặn ở môi trường Windows Runner. |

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
