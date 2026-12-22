# Nghiệm thu HAK_VC_HHH theo Master V4.0

Phạm vi gồm danh mục xe, nhà vận chuyển, địa điểm, tuyến, đợt/tàu, hợp đồng, giá và kỳ điều chỉnh dầu. Quy trình gồm nhập, sửa, xóa, duyệt phiếu cân, tính cước, tổng hợp, đối chiếu, xuất chứng từ, chốt kỳ và bảo vệ dữ liệu theo công ty. Bảng kê xác định giá trị thanh toán. Theo dõi số dư và thu chi công nợ nằm ngoài phạm vi.

## Nghiệm thu thay đổi v0.11.12

- Bảng giá nạp thông số theo tuyến, đơn vị và ngày hiệu lực. Backend kiểm VAT từ 0% đến 100%. Xem trước và áp dụng giá dầu dùng cùng bảng giá gốc của ngày liền trước. [PR #84](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/pull/84)
- Commit nguồn trên `main` là `9f71cfecaacad4a6557038f7a37bea5903a79a06`. CI Linux và Windows xanh trên PR và main. V.47 khớp 2.035 phiếu, 38.563.700 kg và 5.512.904.418,24 đ. [Linux PR 51070827715](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/actions/runs/51070827715) · [Windows PR 51070827759](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/actions/runs/51070827759) · [Linux main 51074150920](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/actions/runs/51074150920) · [Windows main 51074150826](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/actions/runs/51074150826)
- Setup và Portable đã qua cài đặt, nâng cấp, kiểm thư mục dữ liệu, cổng giấy phép và vòng đời từ mốc v0.11.4. Windows chạy tay với `installers=true` trên đúng commit nguồn. [Windows build và nghiệm thu 51074157786](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/actions/runs/51074157786/job/157702148963)
- Stable v0.11.12 đã đăng từ artifact Windows đã nghiệm thu. Đã tải lại bốn tệp, tính SHA-256 độc lập và đối chiếu `BUILD_INFO.json` với tag và commit nguồn. [Release 51080250528](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/actions/runs/51080250528) · [Stable v0.11.12](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/releases/tag/v0.11.12)
- Hậu kiểm trên đúng hai EXE đã đăng đạt 46/46 pha, gồm nâng cấp và rollback. Hai EXE khớp từng byte với artifact Windows, ASAR khớp bản dựng đối chiếu sau khi loại tệp cấu hình QA khỏi phép so sánh, và NSIS Wizard, NSIS Edge, ACL/DPAPI đều đạt. Standard User nhận mã 2 ở `QA_CHECK` và mã 1 ở `GATE`. Cổng giấy phép chặn mở cơ sở dữ liệu. [Release Audit 51080657843](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/actions/runs/51080657843) · [Artifact hậu kiểm 17555364808](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/actions/runs/51080657843/artifacts/17555364808)

| Tệp Windows x64 | SHA-256 |
|---|---|
| [VC-Cost-0.11.12-Setup.exe](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/releases/download/v0.11.12/VC-Cost-0.11.12-Setup.exe) | `cf323145c68e76f461d0838787707af171ab1b6900de132fb9a3fb123e234001` |
| [VC-Cost-0.11.12-Portable.exe](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/releases/download/v0.11.12/VC-Cost-0.11.12-Portable.exe) | `5b3d735769572dc85cd2ed6c0dd02a6695786b43cecb6c9844194dcc5de08fc7` |
| [SHA256SUMS.txt](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/releases/download/v0.11.12/SHA256SUMS.txt) | `5c5b1d97473f8c128143842f9983ed1be81e4c7a3e6ecb7940f3ae82e4e2207e` |
| [BUILD_INFO.json](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/releases/download/v0.11.12/BUILD_INFO.json) | `476d9ed738e41de9870b068297dac3ad4b66630d34a96bc85dafa6cf2be81afc` |

## Nghiệm thu thay đổi v0.11.11

- Tên tệp sao lưu lấy ngày giờ Việt Nam: `stamp` trong `src/database/snapshot.js` cộng 7 giờ trước khi định dạng. Dọn bản sao lưu cũ nhóm bản giữ hằng tháng theo tháng Việt Nam (`todayVN` trong `src/services/BackupService.js`). Có `tests/sao-luu-gio-vn.test.js`. Bản sao lưu đã có giữ tên cũ; danh sách vẫn sắp theo thời gian sửa tệp. Không đổi Product ID hay khóa giấy phép. [PR #79](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/pull/79) · [PR #80](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/pull/80)
- Commit nguồn trên main `d6402787d5ec5649c171d6981d3ce68e685907c3`. Linux đạt 409/410 ca ở mỗi driver SQLite, 1 ca DPAPI dành cho Windows. Windows đạt 410/410 cả node:sqlite và better-sqlite3. Bộ tổng hợp đạt 100%, ma trận 0 dòng bị gắn cờ, Excel V.47 khớp mọi chỉ tiêu. [Linux PR #79 49748888372](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/actions/runs/49748888372) · [Windows PR #79 49748888338](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/actions/runs/49748888338) · [Linux main 49826274302](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/actions/runs/49826274302) · [Windows main 49826274335](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/actions/runs/49826274335)
- Windows nghiệm thu `49826277220`, job `153522033387`, chạy tay với bộ cài trên đúng commit nguồn; Setup và Portable dựng được bằng electron-builder 26.18.1, bản phát hành `ASAR_QA_COUNT=0`. [Windows build và nghiệm thu](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/actions/runs/49826277220/job/153522033387)
- Stable v0.11.11 được đăng từ artifact Windows trên. SHA-256 của hai EXE trong SHA256SUMS.txt khớp log Windows build và digest GitHub của tài sản Release; tag và BUILD_INFO cùng trỏ đúng source SHA và Windows run. [Release 49831395237](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/actions/runs/49831395237) · [Stable v0.11.11](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/releases/tag/v0.11.11)
- Hậu kiểm độc lập đạt 46/46 pha vòng đời trên đúng hai EXE đã đăng, 0 FAIL; nâng cấp và rollback với mốc v0.11.4. Artifact Windows khớp từng byte với tài sản Release. So payload app.asar, NSIS Wizard, NSIS Edge và ACL/DPAPI đều đạt. Tài khoản Standard User cài và gỡ được, `QA_CHECK` trả mã 2, `GATE` trả mã 1 với `licenseRequired=true` và `appDbCreated=false`. [Release Audit 49831831329](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/actions/runs/49831831329) · [Artifact hậu kiểm 17016602594](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/actions/runs/49831831329/artifacts/17016602594)

| Tệp Windows x64 | SHA-256 |
|---|---|
| [VC-Cost-0.11.11-Setup.exe](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/releases/download/v0.11.11/VC-Cost-0.11.11-Setup.exe) | `65ed2609ce265555e822f31c4ab108927e111d39bf1a3d8625d671270575e8d5` |
| [VC-Cost-0.11.11-Portable.exe](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/releases/download/v0.11.11/VC-Cost-0.11.11-Portable.exe) | `acc4c27383e92b6804510d02a68fe9854716400b2b2d6462415f49794fdb2f78` |
| [SHA256SUMS.txt](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/releases/download/v0.11.11/SHA256SUMS.txt) | `588f97b9430d78a4a7881aef05479219f56efdf95ee4c9a191193263983d6f3b` |
| [BUILD_INFO.json](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/releases/download/v0.11.11/BUILD_INFO.json) | `e156a6d930725a66d4137c489dc69db9515d95132048b397ca3e52f137edb844` |

## Nghiệm thu thay đổi v0.11.10

- Vá lỗ hổng thư viện bằng `overrides`: unzipper 0.10.14 → 0.12.5, glob 7.2.3 → 14.0.9, cross-spawn 7.0.6 → 7.1.2, tar 7.5.23 → 8.1.8, node-gyp 12.4.0 → 13.2.0 (node-gyp 12 không giải nén được bằng tar 8, làm npm bỏ better-sqlite3), minimatch 11.0.9 → 11.0.13 (asar giữ nhánh 3). Electron 45.3.3 → 45.7.0. `npm audit` trước 18 lỗi (1 nghiêm trọng, 3 cao, 13 trung bình, 1 thấp), sau 0; `--omit=dev` trước 7, sau 0. Tên tệp nhật ký `app_YYYY-MM-DD.log` lấy ngày theo giờ Việt Nam (`todayVN`), có `tests/ten-nhat-ky-gio-vn.test.js` chạy với TZ=UTC lúc 00:30 giờ VN. B01 bỏ qua kèm lời nhắn khi bản clone thiếu tag v0.10.0 ngoài CI, trên CI vẫn báo lỗi. Không đổi Product ID hay khóa giấy phép. [PR #76](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/pull/76) · [PR #77](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/pull/77)
- Commit nguồn trên main `11ee681d1e691e055ac5e2dc90c96844e169967d`. Linux đạt 408/409 ca ở mỗi driver SQLite, 1 ca DPAPI dành cho Windows. Windows đạt 409/409 cả node:sqlite và better-sqlite3. Bộ tổng hợp đạt, ma trận 0 dòng bị gắn cờ, Excel V.47 khớp mọi chỉ tiêu, exceljs đọc đủ 6 sheet mẫu. [Linux PR #76 49443546528](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/actions/runs/49443546528) · [Windows PR #76 49443546518](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/actions/runs/49443546518) · [Linux main 49465897842](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/actions/runs/49465897842) · [Windows main 49465897848](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/actions/runs/49465897848)
- Windows nghiệm thu `49465904632`, job `152274156215`, chạy tay với bộ cài trên đúng commit nguồn; Setup và Portable dựng được bằng electron-builder 26.18.1 với Electron 45.7.0. [Windows build và nghiệm thu](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/actions/runs/49465904632/job/152274156215)
- Stable v0.11.10 được đăng từ artifact Windows trên. Đã tải lại bốn tệp và tính SHA-256 độc lập: hai EXE khớp SHA256SUMS.txt, tag và BUILD_INFO cùng trỏ đúng source SHA và Windows run. [Release 49477691402](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/actions/runs/49477691402) · [Stable v0.11.10](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/releases/tag/v0.11.10)
- Hậu kiểm độc lập đạt 46/46 pha vòng đời trên đúng hai EXE đã đăng, 0 FAIL. Hai EXE khớp từng byte với artifact nguồn. NSIS Wizard, NSIS Edge và ACL/DPAPI đều đạt. Tài khoản Standard User cài và gỡ được, `QA_CHECK` trả mã 2, `GATE` trả mã 1 với `licenseRequired=true` và `appDbCreated=false`. [Release Audit 49477801735](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/actions/runs/49477801735) · [Artifact hậu kiểm 16849954700](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/actions/runs/49477801735/artifacts/16849954700)

| Tệp Windows x64 | SHA-256 |
|---|---|
| [VC-Cost-0.11.10-Setup.exe](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/releases/download/v0.11.10/VC-Cost-0.11.10-Setup.exe) | `50543b25592231a07a17575fda456bbcd22496079adb55417facff27b9ab364f` |
| [VC-Cost-0.11.10-Portable.exe](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/releases/download/v0.11.10/VC-Cost-0.11.10-Portable.exe) | `5ffb0d3b9fe628275ca333c3a96d38416728dcc391ae8d9cf6bd04a40cf45673` |
| [SHA256SUMS.txt](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/releases/download/v0.11.10/SHA256SUMS.txt) | `f389e8d098db8f7c981654f26ce30c9f4d76c4c34a10bd31060aa4b7ce7363cc` |
| [BUILD_INFO.json](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/releases/download/v0.11.10/BUILD_INFO.json) | `61d72d27e0259297716637a398ad8fc47664f6ff20896718191bf4eca1530fe1` |

## Nghiệm thu thay đổi v0.11.9

- Quyền: `recon.weight` và `price.previewFuel` (chỉ đọc) hạ xuống mức Xem; `recon.resolve`, `lock.create`, `price.approveFuel` giữ mức Duyệt. Dashboard so KL giám định với KL cân của mọi phiếu đã duyệt, cùng cơ sở với Báo cáo theo đợt. Báo cáo không hiện đơn giá/tiền của phiếu chưa tính giá; `chua_tinh_gia` đếm theo `NOT(pr)`. KL kg giữ phần lẻ trên Bảng kê HTML/PDF, Excel và báo cáo; tổng cộng bằng Decimal; `CHOT_LECH_SO_LIEU` dung sai 1e-6. Phiếu thiếu ngày là `UNKNOWN_CARRIER`. Sửa địa điểm, tuyến, bảng giá tính lại phiếu chưa chốt liên quan. Nút ghi ẩn theo quyền; sao lưu nhận số kiểu Việt Nam; "đ/chuyến" trên bảng tính đơn giá. TC-38 bắt tay `LOCKED_READY`; `tests/v0119-regressions.test.js` phủ 9 mục. [PR #74](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/pull/74)
- Commit nguồn trên main `8463a84bb59dffcf76b4596c4ce754d0c3680c07`. Linux đạt 405/406 ca ở mỗi driver SQLite, 1 ca DPAPI dành cho Windows. Windows đạt cả bước node:sqlite và bước driver bản đóng gói better-sqlite3. Bộ tổng hợp 25/25, ma trận 0 dòng bị gắn cờ, Excel V.47 khớp mọi chỉ tiêu. [Linux PR #74 49065106151](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/actions/runs/49065106151) · [Windows PR #74 49065106162](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/actions/runs/49065106162) · [Linux main 49066429332](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/actions/runs/49066429332) · [Windows main 49066429301](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/actions/runs/49066429301)
- Windows nghiệm thu `49066440150`, job `150929764229`, chạy tay với bộ cài trên đúng commit nguồn. [Windows build và nghiệm thu](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/actions/runs/49066440150/job/150929764229)
- Stable v0.11.9 được đăng từ artifact Windows trên. Đã tải lại bốn tệp và tính SHA-256 độc lập: hai EXE khớp SHA256SUMS.txt, tag và BUILD_INFO cùng trỏ đúng source SHA và Windows run. [Release 49068639480](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/actions/runs/49068639480) · [Stable v0.11.9](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/releases/tag/v0.11.9)
- Hậu kiểm độc lập đạt 46/46 pha vòng đời trên đúng hai EXE đã đăng, 0 FAIL. NSIS Wizard và NSIS Edge đều đạt. [Release Audit 49068716288](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/actions/runs/49068716288) · [Artifact hậu kiểm 16656459092](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/actions/runs/49068716288/artifacts/16656459092)

| Tệp Windows x64 | SHA-256 |
|---|---|
| [VC-Cost-0.11.9-Setup.exe](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/releases/download/v0.11.9/VC-Cost-0.11.9-Setup.exe) | `7e3fff829488dcfc12512490d3bb10b35d521f835811523b2274e6ccaea69235` |
| [VC-Cost-0.11.9-Portable.exe](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/releases/download/v0.11.9/VC-Cost-0.11.9-Portable.exe) | `831c1913daad1cfe27d011e8c37162030025dfb61865f41475db0b02f188a057` |
| [SHA256SUMS.txt](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/releases/download/v0.11.9/SHA256SUMS.txt) | `86423b9c2538249ab108214a2451abe828c2e0ec08ad3d70ae7f2620b8288711` |
| [BUILD_INFO.json](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/releases/download/v0.11.9/BUILD_INFO.json) | `9b699f0dcc1cd8f9f4993e3337b1bffcb0d2fd89bff7095cdc31ddb16e4dcda3` |

## Nghiệm thu thay đổi v0.11.8

- Phiếu đã Khớp/Lệch về "Chưa đối chiếu" khi tính lại làm đổi đơn vị vận chuyển, đơn giá hoặc số tiền (ghi `RESET_DOI_CHIEU`), và khi sửa loại hàng. "Áp dụng bảng tính đơn giá" bỏ qua tuyến đã có bảng giá bắt đầu đúng ngày áp dụng, vẫn tạo cho các tuyến còn lại và trả `{created, skipped}`. Bảng giá nhận số kiểu Việt Nam như "38,5". Ngày mặc định khi in lấy theo giờ máy. [PR #71](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/pull/71)
- Đồng bộ giao diện: chữ trên nút thương hiệu và nút đỏ/vàng đọc rõ ở chế độ tối, bỏ biến màu không tồn tại và màu cứng chỉ hợp nền sáng, cửa sổ Kích hoạt và Chọn công ty dùng chung font, token màu, bo góc 8px và chế độ sáng/tối. Ô số ở Đối chiếu và Cài đặt đọc kiểu Việt Nam. [PR #72](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/pull/72)
- Commit nguồn trên main `6a031fd3bc8249186d46ede0aea6923c5595643e`. Linux đạt 396/397 ca, 1 ca DPAPI dành cho Windows. Windows đạt 397/397. Bộ tổng hợp 25/25, ma trận 0 dòng bị gắn cờ, Excel V.47 khớp mọi chỉ tiêu. B01 bốn vai trò đạt từ 0.10.0 lên 0.11.8 và rollback trên bản sao. [Linux PR #71 49053418339](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/actions/runs/49053418339) · [Windows PR #71 49053418361](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/actions/runs/49053418361) · [Linux PR #72 49055639152](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/actions/runs/49055639152) · [Windows PR #72 49055639142](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/actions/runs/49055639142) · [Linux main 49056699915](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/actions/runs/49056699915) · [Windows main 49056699806](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/actions/runs/49056699806)
- Windows nghiệm thu `49057072372`, job `150899644714`, chạy tay với bộ cài trên đúng commit nguồn. [Windows build và nghiệm thu](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/actions/runs/49057072372/job/150899644714)
- Stable v0.11.8 được đăng từ artifact Windows trên. Đã tải lại bốn tệp và tính SHA-256 độc lập: hai EXE khớp SHA256SUMS.txt, tag và BUILD_INFO cùng trỏ đúng source SHA và Windows run. [Release 49059397883](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/actions/runs/49059397883) · [Stable v0.11.8](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/releases/tag/v0.11.8)
- Hậu kiểm độc lập đạt 46/46 pha vòng đời trên đúng hai EXE đã đăng, 0 FAIL. ASAR khớp bản dựng đối chiếu sau khi loại tệp policy QA. NSIS Wizard, NSIS Edge và ACL/DPAPI đều đạt. Tài khoản Standard User cài và gỡ được, `QA_CHECK` trả mã 2, `GATE` trả mã 1 với `licenseRequired=true` và `appDbCreated=false`. [Release Audit 49059475757](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/actions/runs/49059475757) · [Artifact hậu kiểm 16653371939](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/actions/runs/49059475757/artifacts/16653371939)

| Tệp Windows x64 | SHA-256 |
|---|---|
| [VC-Cost-0.11.8-Setup.exe](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/releases/download/v0.11.8/VC-Cost-0.11.8-Setup.exe) | `4cc75bf955ef056226b8bcc7870d2a6eab772a6f9d3a6f7b802d1fc428ca463b` |
| [VC-Cost-0.11.8-Portable.exe](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/releases/download/v0.11.8/VC-Cost-0.11.8-Portable.exe) | `437250c6d36afb8d3d54c66ef20947624d8979abd388c18baf0727ac4feaf927` |
| [SHA256SUMS.txt](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/releases/download/v0.11.8/SHA256SUMS.txt) | `8d30f04df784d8f01de73644a47e3b5bf9ee787752cf80edd2b7f67691c56e2e` |
| [BUILD_INFO.json](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/releases/download/v0.11.8/BUILD_INFO.json) | `de436bfd6554917acbd0e01a72124d911d7f5545acbdf604731f268d936285e6` |

## Nghiệm thu thay đổi v0.11.6

- Sửa chuyển đổi số thập phân trên Bảng giá và Bảng tính đơn giá, hiển thị số lít/chuyến trong kỳ điều chỉnh giá dầu, giới hạn IPC mở vị trí tệp và kiểm thao tác phiếu đã chốt. Tài xế hiện nhất quán trong danh sách, tìm kiếm và Excel. [PR #66](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/pull/66)
- Commit nguồn trên main `ab7919b4de4e4f309b92bcb5f1437ff94c3436f5`. Linux đạt 372 ca ở mỗi driver SQLite, 1 ca DPAPI dành cho Windows. Windows đạt 373/373 ở mỗi driver, Playwright 7/7, RC1, CapPhep, 25/25 ca tổng hợp và ma trận không có lỗi. B01 bốn vai trò đạt trên dữ liệu kiểm thử tạo từ mã nguồn v0.10.0. V.47 khớp 2.035 phiếu, 38.563.700 kg và 5.512.904.418,24 đ. [Linux PR 48223789140](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/actions/runs/48223789140) · [Windows PR 48223789079](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/actions/runs/48223789079) · [Linux main 48227146406](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/actions/runs/48227146406)
- Windows nghiệm thu `48227149254`, job `148041596226`, trên đúng commit nguồn. Kiểm Launcher, cài, nâng cấp, backup/restore, Portable, migration và cổng giấy phép trên Setup và Portable cuối cùng. [Windows build và nghiệm thu](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/actions/runs/48227149254/job/148041596226)
- Stable v0.11.6 được đăng từ artifact Windows trên. Đã tải lại bốn tệp và tính SHA-256 độc lập. Tag và BUILD_INFO khớp đúng source SHA và Windows run. [Release 48230463424](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/actions/runs/48230463424) · [Stable v0.11.6](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/releases/tag/v0.11.6)
- Hậu kiểm độc lập đạt 46/46 pha vòng đời trên đúng hai EXE đã đăng. Hai EXE khớp từng byte với artifact nguồn. ASAR khớp bản dựng đối chiếu sau khi loại tệp policy QA khỏi phép so sánh. NSIS Wizard, NSIS Edge và ACL/DPAPI đều đạt. Tài khoản Standard User bị từ chối ghi vào Program Files. `QA_CHECK` trả mã 2. `GATE` trả mã 1, với `licenseRequired=true` và `appDbCreated=false`. [Release Audit 48230597328](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/actions/runs/48230597328) · [Artifact hậu kiểm 16249323955](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/actions/runs/48230597328/artifacts/16249323955)

| Tệp Windows x64 | SHA-256 |
|---|---|
| [VC-Cost-0.11.6-Setup.exe](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/releases/download/v0.11.6/VC-Cost-0.11.6-Setup.exe) | `fcaa74f64a78c9fcd848553867323a09a06f2be7fcfe6339d5caf4bcba5ed783` |
| [VC-Cost-0.11.6-Portable.exe](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/releases/download/v0.11.6/VC-Cost-0.11.6-Portable.exe) | `62b801e258d164cd06837062fa8d5869691080a556bc8e5cc5614576360897d6` |
| [SHA256SUMS.txt](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/releases/download/v0.11.6/SHA256SUMS.txt) | `868fc71542c9c2adacf3c0e4a028798a7620c4131b619497cc6471dcee7f22ff` |
| [BUILD_INFO.json](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/releases/download/v0.11.6/BUILD_INFO.json) | `68b31a1d4f05b762c53781c8c1ddb7cf6b902ce7517b09fa18129951b5838e65` |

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

PASS ghi nhận phạm vi bằng chứng nêu trong từng dòng. Nghiệp vụ giữ nguyên dùng lại bằng chứng đã có. Ca thay đổi và EXE phát hành dùng bằng chứng v0.11.6. **Kết quả v0.11.6: 30 PASS / 0 PARTIAL.**

| Tiêu chí | Trạng thái | Bằng chứng |
|---|---|---|
| TC01 Nghiệp vụ | PASS | Danh mục, phiếu cân, kỳ, bảng giá, đối chiếu và chốt kỳ trong CI nguồn. |
| TC02 Công thức | PASS | Bộ kiểm engine và báo cáo V.47, 2.035 phiếu, 38.563.700 kg, 5.512.904.418,24 đ. [Đối chiếu](docs/EXCEL_VS_APP_VALIDATION.md) |
| TC03 Nhập, sửa, xóa | PASS | v0.11.6 kiểm sửa phiếu, hiển thị tài xế, chặn xóa phiếu đã chốt. Dùng lại bằng chứng nhập lô, duyệt, hủy và hoàn tác. |
| TC04 Sai và trùng | PASS | Kiểm khối lượng, ngày giờ, phiếu trùng và xung đột. Chromium v0.11.6 kiểm dữ liệu số sai ở Bảng giá, cấu hình và Đối chiếu. |
| TC05 Tổng hợp và đối chiếu | PASS | Test tích hợp, đối chiếu V.47 và phép tính VAT, gồm ca 0% và nhiều mức. |
| TC06 Excel | PASS | v0.11.6 kiểm nhập/xuất, mẫu nhiều dòng, tải workbook và giữ tên tài xế, số phiếu và địa điểm dưới dạng văn bản. |
| TC07 Chứng từ in | PASS | Chromium v0.11.6 kiểm xem trước A4 và tải Excel. Windows smoke kiểm PDF từ bản đóng gói. Hồi quy giữ quy cách chứng từ và nhãn VAT. |
| TC08 Bố cục và chữ ký | PASS | Playwright v0.11.6 kiểm mở khung A4 và nội dung báo cáo. Bằng chứng đã đạt kiểm bảng kê 5 trang, đủ 110 phiếu, tiêu đề phụ lục lặp, số trang và chữ ký hai bên. [Bằng chứng in](docs/evidence/v4/print-inspection.json) |
| TC09 Lưu trữ | PASS | Kiểm SQLite trên hai driver, toàn vẹn và lưu trữ trong CI. |
| TC10 Cách ly công ty | PASS | Suite công ty, đường dẫn, hồ sơ, chuyển công ty và kiểm Launcher. |
| TC11 Phân quyền | PASS | Bốn vai trò và khóa đăng nhập được kiểm bằng bộ dữ liệu QA. |
| TC12 Sao lưu | PASS | Kiểm sao lưu, lịch và đích phụ. |
| TC13 Khôi phục | PASS | Kiểm restore, đối chiếu MST/định danh và journal phục hồi. |
| TC14 Dữ liệu khi nâng cấp | PASS | Windows cài bộ cài chính thức rồi kiểm giữ fixture và test migration schema 4/6/7/8/9 lên 10. |
| TC15 Phục hồi nâng cấp lỗi | PASS | Kiểm rollback migration và restore journal. Windows kiểm gỡ/đổi bản trên dữ liệu cô lập. |
| TC16 Bảo mật nghiêm trọng | PASS | CI v0.11.6 kiểm IPC, tách công ty, khóa đăng nhập và chặn QA trên production. Ca mới giới hạn tệp mở vị trí, gồm từ chối đường dẫn thoát qua junction. |
| TC17 Cấp phép offline | PASS | Luồng HAK4/HAKA4 và tương thích RC1. |
| TC18 Kích hoạt hợp lệ | PASS | Windows cấp phép QA tự động, mở lại bản đóng gói và E2E Launcher. |
| TC19 Từ chối giấy phép lỗi | PASS | CI kiểm chữ ký sai, mã sai, hết hạn, khóa QA trên bản production. |
| TC20 Giữ giấy phép hợp lệ khi nâng cấp | PASS | Windows chạy đúng điểm vào Setup update với giấy phép QA hợp lệ. Bằng chứng EXE thực một người dùng được lưu riêng tại PR #61. |
| TC21 Bảo vệ khóa ký | PASS | Chính sách HAK offline và kiểm nội dung ASAR production; chạy CI chỉ có khóa thử riêng của lượt chạy. |
| TC22 QA cách ly | PASS | Windows build lại EXE không có policy QA và xác nhận mã thoát khi chạy lệnh kiểm thử. |
| TC23 Bộ cài Windows | PASS | Setup và Portable v0.11.6 được dựng và nghiệm thu trên GitHub-hosted Windows, run 48227149254. |
| TC24 Cài, chạy và gỡ | PASS | Windows kiểm cài mới, mở, gỡ và cài lại. Hậu kiểm đạt Standard User, gồm cài/gỡ, QA_CHECK trả 2 và GATE trả 1, không tạo app.db. |
| TC25 Nâng cấp | PASS | v0.11.6 đạt nâng cấp từ bộ cài v0.10.0, Portable và rollback trong hậu kiểm. B01 bốn vai trò có bằng chứng riêng trên fixture sinh từ mã nguồn v0.10.0. |
| TC26 Lỗi nghiêm trọng | PASS | Hồi quy v0.11.6 đạt số thập phân khi tạo và áp dụng bảng giá, lít/chuyến, dữ liệu tài xế, phiếu đã chốt và giới hạn IPC. |
| TC27 Giao diện | PASS | v0.11.6 đạt Electron Launcher và 7/7 bộ kiểm Chromium trên Windows, gồm mẫu Excel, giá thập phân và xem trước A4. |
| TC28 Kiểm thử bắt buộc | PASS | CI Linux và Windows xanh trên PR #66 và main. Windows build 48227149254 đạt trên đúng source SHA v0.11.6. |
| TC29 Phiên bản, SHA-256, commit | PASS | Tag, BUILD_INFO, source SHA và artifact khớp. Đã tải lại bốn tệp v0.11.6 và tính SHA-256 độc lập. |
| TC30 KCS và bàn giao | PASS | Release Audit 48230597328 đạt 46/46 pha vòng đời trên EXE tải từ GitHub Release v0.11.6. NSIS Wizard, Edge, ACL/DPAPI và so ASAR đạt. |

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
