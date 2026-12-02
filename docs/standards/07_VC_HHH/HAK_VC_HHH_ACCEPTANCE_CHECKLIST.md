# HAK_VC_HHH — ACCEPTANCE CHECKLIST V1.0

Checkpoint 01/12/2026: [5ac235da](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/commit/5ac235da234a45b5e202ef5d99a40a7152d9355d), main; release v0.10.0; CI [46375936411](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/actions/runs/46375936411), Windows [46375936409](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/actions/runs/46375936409), Release [46378756142](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/actions/runs/46378756142) thành công; không PR mở lúc khảo sát. Không phải nghiệm thu V3.3.

Mẫu nghiệm thu: NOT_RUN không phải PASS. RC là dự thảo; N/A cần lý do.

## Gate nghiệm thu

| Gate | Điều kiện | Trạng thái | Bằng chứng |
|---|---|---|---|
| G0 | Manifest, baseline, quyền hạn | NOT_RUN | — |
| G1 | Security/unit/integration/fault injection | NOT_RUN | — |
| G2 | E2E thật và nghiệp vụ | NOT_RUN | — |
| G3 | Bộ cài, upgrade, QA/production | NOT_RUN | — |
| G4 | Full CI đúng SHA và không blocker | NOT_RUN | — |
| G5 | Quyền merge và kiểm tra main (nếu được phép) | NOT_RUN | — |

## TC — ứng dụng

| ID | Tình huống | Expected | Trạng thái | Bằng chứng / lý do N/A |
|---|---|---|---|---|
| TC-01 | 3 công ty, mở tuần tự | DB, auth, backup, audit, cache riêng | NOT_RUN | — |
| TC-02 | HAKA4 A nạp B | Từ chối, license cũ nguyên vẹn | NOT_RUN | — |
| TC-03 | MST 13 số và 10-3 trùng | DUPLICATE_MST; input sai bị từ chối | NOT_RUN | — |
| TC-04 | License A hết hạn | A bị khóa nghiệp vụ, B/C bình thường | NOT_RUN | — |
| TC-05 | Lùi clock A rồi mở B; migration clock | Phát hiện theo policy, không reset mốc | NOT_RUN | — |
| TC-06 | Gia hạn khác MST/product | Từ chối trước ghi | NOT_RUN | — |
| TC-07 | Hủy/lỗi gia hạn | Giữ license và dữ liệu cũ | NOT_RUN | — |
| TC-08 | Update/repair thông thường | Giữ ID/license nếu policy cho phép | NOT_RUN | — |
| TC-09 | IPC/native gọi thẳng bằng entry/view | Default deny và audit | NOT_RUN | — |
| TC-10 | Disable/xóa/hạ quyền admin cuối | LAST_ADMIN_PROTECTED | NOT_RUN | — |
| TC-11 | Restore khác MST | Từ chối; DB không đổi | NOT_RUN | — |
| TC-12 | Restore khác product | Từ chối; DB không đổi | NOT_RUN | — |
| TC-13 | Crash từng pha migration | Resume/rollback nhất quán | NOT_RUN | — |
| TC-14 | Crash từng pha renewal | Không mở trạng thái nửa commit | NOT_RUN | — |
| TC-15 | Migration lặp lại | Không trùng hồ sơ/record | NOT_RUN | — |
| TC-16 | Switch khi backup/OCR/import/sync | Drain/hủy an toàn, không lẫn context | NOT_RUN | — |
| TC-17 | Form chưa lưu | Lưu/Bỏ/Hủy đúng lựa chọn | NOT_RUN | — |
| TC-18 | Rút ổ dữ liệu ngoài | Khóa ghi; không tạo DB trắng | NOT_RUN | — |
| TC-19 | Hết dung lượng khi backup/move/restore | Giữ nguồn và backup tốt | NOT_RUN | — |
| TC-20 | Path chồng lấn giữa hồ sơ | Từ chối; default backup cùng profile hợp lệ | NOT_RUN | — |
| TC-21 | Traversal/junction/symlink/UNC/case | Chặn vượt phạm vi | NOT_RUN | — |
| TC-22 | Gỡ hồ sơ nội bộ/ngoài | Dữ liệu, auth, backup được giữ | NOT_RUN | — |
| TC-23 | Đăng ký lại tombstone | Đúng identity, không reset auth | NOT_RUN | — |
| TC-24 | Browser storage/temp/drafts | Không đọc nhầm hồ sơ | NOT_RUN | — |
| TC-25 | Google Sheets/OAuth | Không sync sai spreadsheet/context | NOT_RUN | — |
| TC-26 | Excel template A/B | Mapping/default tách biệt nếu áp dụng | NOT_RUN | — |
| TC-27 | Build NSIS -WX | Không lỗi/cảnh báo nếu dùng NSIS | NOT_RUN | — |
| TC-28 | Silent install/argv/log | Không lộ credential, không bypass setup | NOT_RUN | — |
| TC-29 | Regression nghiệp vụ | Baseline và test mới đạt; tổng số liệu khớp | NOT_RUN | — |
| TC-30 | Windows sạch: new/update/uninstall/reinstall | Dữ liệu giữ, license theo policy | NOT_RUN | — |
| TC-31 | Launcher chưa auth, entry thao tác license | Từ chối mutation | NOT_RUN | — |
| TC-32 | Single và chuyển account mode | Step-up; không có đường bypass | NOT_RUN | — |
| TC-33 | Reset mật khẩu A bằng recovery B | Từ chối; không đổi mode | NOT_RUN | — |
| TC-34 | Gói backup hỏng/traversal/schema mới | Từ chối trước swap | NOT_RUN | — |
| TC-35 | DB cùng MST khác databaseId | Xác nhận admin trước thay thế | NOT_RUN | — |
| TC-36 | DB chưa rõ binding | Recovery, không tự gán MST | NOT_RUN | — |
| TC-37 | Move qua volume, crash giữa copy | Nguồn còn nguyên; registry nhất quán | NOT_RUN | — |
| TC-38 | Hai tiến trình truy cập cùng DB | Chặn ghi đồng thời ngoài policy | NOT_RUN | — |
| TC-39 | Registry hỏng hoặc lockout file lỗi | Recovery/fail closed, không reset âm thầm | NOT_RUN | — |
| TC-40 | Sửa trường khóa bằng import/UI/IPC | Từ chối hoặc sync theo mode, audit | NOT_RUN | — |
| TC-41 | License optional rỗng/required thiếu | Optional mở khóa đúng; required kiểm tra policy | NOT_RUN | — |
| TC-42 | Downgrade schema không hỗ trợ | Chặn ghi, hướng dẫn recovery | NOT_RUN | — |
| TC-43 | Worker timeout khi switch | Không ép thoát/không báo thành công | NOT_RUN | — |
| TC-44 | Quản trị bản cài không có admin hồ sơ | Không truy cập nghiệp vụ công ty | NOT_RUN | — |
| TC-45 | Khác MST đối tác trên phiếu cân | Nhập hợp lệ trong context; không nhầm owner binding | NOT_RUN | — |
| TC-46 | Backup auth/clock/license từ gói nghiệp vụ | Không ghi đè trạng thái bảo mật | NOT_RUN | — |
| TC-47 | License hết hạn giữa phiên | Dừng ghi mới và đóng giao dịch an toàn | NOT_RUN | — |
| TC-48 | Fault injection registry commit, audit fail | Không mất dữ liệu; journal phục hồi | NOT_RUN | — |
| TC-49 | Quên mật khẩu admin hồ sơ, recovery CapPhep hợp lệ | Đặt mật khẩu mới không cần mật khẩu cũ; đăng nhập lại, dữ liệu giữ nguyên | NOT_RUN | — |
| TC-50 | Quên mật khẩu quản trị bản cài | Recovery đúng phạm vi; không cấp quyền nghiệp vụ công ty | NOT_RUN | — |
| TC-51 | Recovery sai product/install/request/tài khoản hoặc phạm vi | Từ chối, không thay đổi auth | NOT_RUN | — |
| TC-52 | Recovery hết hạn, giả mạo hoặc phát lại | Từ chối; mỗi yêu cầu chỉ dùng một lần | NOT_RUN | — |
| TC-53 | Hủy hoặc crash khi đặt mật khẩu mới | Phục hồi nhất quán; không mất tài khoản hoặc tái sử dụng phản hồi đã commit | NOT_RUN | — |
| TC-54 | Reset khi lockout hoặc license hết hạn | Reset hợp lệ; không bỏ qua kiểm tra license khi mở nghiệp vụ | NOT_RUN | — |
| TC-55 | Reset thành công, phiên cũ và tài khoản khác | Thu hồi phiên đích; không đổi thông tin tài khoản khác | NOT_RUN | — |
| TC-56 | E2E app và CapPhep chính thức | Xác minh tương thích recovery; không có mật khẩu chung hoặc bypass | NOT_RUN | — |
| TC-57 | Đọc DB lỗi, schema lạ hoặc MST sai trước Store/migrator | Không ghi/migrate; lỗi phân biệt; không tạo DB trắng | NOT_RUN | — |
| TC-58 | Crash đăng ký mới từng pha registry/license/settings | Khôi phục nhất quán; giữ dữ liệu nguồn và pending hợp lệ | NOT_RUN | — |
| TC-59 | Migration license legacy, đích tồn tại, lỗi giữa copy và commit | Không ghi đè; giữ nguồn; xác minh bản sao trước commit | NOT_RUN | — |
| TC-60 | Hai submit đồng thời; đổi màn hoặc hủy giữa xác minh | Chỉ một giao dịch hợp lệ; không commit vào context khác | NOT_RUN | — |
| TC-61 | IPC gọi từ màn sai, iframe, session cũ hoặc đang drain | Default deny; không rò dữ liệu hoặc mutation | NOT_RUN | — |
| TC-62 | Backup thành công, lỗi, hàng đợi nhiều tác vụ | Tuần tự; chỉ tail hiện tại xóa busy; thử lại và đổi công ty được | NOT_RUN | — |
| TC-63 | Crash trong migration account và lockout | Không clone credential; không tự reset; replay an toàn | NOT_RUN | — |
| TC-64 | Installer chạy đồng thời với app hoặc journal chưa commit | Cùng khóa hoặc từ chối; check-only không mutate | NOT_RUN | — |
| TC-65 | A→B→C→A qua tiến trình mới, vai trò khác nhau | PID/context mới; dữ liệu, token, draft, backup, quyền độc lập | NOT_RUN | — |
| TC-66 | Nâng cấp bộ cài thực từ bản production liền trước | Dữ liệu, nghiệp vụ, license, account, cấu hình được bảo toàn | NOT_RUN | — |
| TC-67 | Gia hạn/reattach với admin bản cài nhưng thiếu admin hồ sơ | Từ chối; kiểm tra cả hai quyền theo ma trận | NOT_RUN | — |
| TC-68 | Journal hỏng/quá giới hạn/đường dẫn ngoài allowlist | Fail closed; không đọc ghi ngoài phạm vi; giữ bằng chứng | NOT_RUN | — |
| TC-69 | CI bị hủy, test timeout, thiếu artifact hoặc SHA khác | Không PASS; tái chạy đúng SHA, báo cáo đủ bằng chứng | NOT_RUN | — |
| TC-70 | Build QA và production | QA không thể phát hành; kiểm tra khóa ghim và không có bypass | NOT_RUN | — |
| TC-71 | Khôi phục snapshot cũ hoặc xóa clock trong hồ sơ đã cấp phép | Không tự coi lần đầu; recovery theo policy, nêu giới hạn offline | NOT_RUN | — |
| TC-72 | Nghiệp vụ đặc thù và import/export trước/sau nâng cấp | Kết quả, số liệu, template, quy tắc kỳ và định dạng được bảo toàn | NOT_RUN | — |

## LC — cấp phép/issuer/verifier (theo phạm vi)

| ID | Tình huống / kết quả | Trạng thái | Bằng chứng / lý do N/A |
|---|---|---|---|
| LC-01 | V4 golden fixture: HAK4/HAKA4/.haksetup tương thích verifier cũ | NOT_RUN | — |
| LC-02 | Sai chữ ký, encoding, key, nonce, size: từ chối | NOT_RUN | — |
| LC-03 | Sai product/machine/request: không kích hoạt | NOT_RUN | — |
| LC-04 | Product ngoài danh mục: không ký | NOT_RUN | — |
| LC-05 | MST 10/13 số, giữ zero đầu và canonical | NOT_RUN | — |
| LC-06 | Migration v1 trùng MST khác tên: không mất dữ liệu | NOT_RUN | — |
| LC-07 | MST sai/thiếu hoặc xung đột: cách ly, xử lý thủ công | NOT_RUN | — |
| LC-08 | Đổi tên cùng MST giữ lịch sử | NOT_RUN | — |
| LC-09 | Import lại không nhân bản; hỏng/oversize không ghi đè | NOT_RUN | — |
| LC-10 | Báo cáo ngày thiếu trường bắt buộc: từ chối | NOT_RUN | — |
| LC-11 | Xuất hàng thiếu MaHS hoặc sai định dạng: từ chối | NOT_RUN | — |
| LC-12 | Google Sheets URL sai origin/path/gid: từ chối | NOT_RUN | — |
| LC-13 | Đúng hạn Việt Nam; ngày sai/quá khứ bị chặn | NOT_RUN | — |
| LC-14 | Gia hạn cùng MST giữ dữ liệu; khác MST bị chặn | NOT_RUN | — |
| LC-15 | Hủy/lỗi update giữ license cũ | NOT_RUN | — |
| LC-16 | Upgrade thông thường theo policy giữ license | NOT_RUN | — |
| LC-17 | Cấp lại từng hồ sơ; lỗi một không chặn hồ sơ khác | NOT_RUN | — |
| LC-18 | Reset admin công ty thành công, không đổi license | NOT_RUN | — |
| LC-19 | Reset admin bản cài không mở dữ liệu công ty | NOT_RUN | — |
| LC-20 | Reset sai scope/MST/account/product/binding/request: từ chối | NOT_RUN | — |
| LC-21 | Recovery hết hạn, giả mạo, phát lại: từ chối | NOT_RUN | — |
| LC-22 | Crash/hủy reset: trạng thái nhất quán | NOT_RUN | — |
| LC-23 | Reset khi lockout/hết hạn: không bypass license | NOT_RUN | — |
| LC-24 | Reset thu hồi session đích, giữ tài khoản khác | NOT_RUN | — |
| LC-25 | Tự khóa, khóa tay, reload: cần xác thực lại | NOT_RUN | — |
| LC-26 | Re-auth cho reset/export vault/đổi password/batch | NOT_RUN | — |
| LC-27 | Đổi mật khẩu vault giữ fingerprint, password cũ không mở vault mới | NOT_RUN | — |
| LC-28 | Restore .hakkey cũ hợp lệ; sai pass/key/file lỗi bị chặn | NOT_RUN | — |
| LC-29 | Không sinh key mới âm thầm khi mất browser storage | NOT_RUN | — |
| LC-30 | Sổ phát hành có journal; lỗi ghi sổ không báo thành công | NOT_RUN | — |
| LC-31 | Nhiều tab/thao tác ký đồng thời không ghi đè lịch sử | NOT_RUN | — |
| LC-32 | Backup/restore danh mục không đổi key, không mất lịch sử | NOT_RUN | — |
| LC-33 | Log/export không lộ private material hoặc token; CSV an toàn | NOT_RUN | — |
| LC-34 | UI không thực thi nội dung nhập, không tải script mạng | NOT_RUN | — |
| LC-35 | Hết hạn một công ty không ảnh hưởng công ty khác | NOT_RUN | — |
| LC-36 | Clock rollback/restore không hạ mốc đã xác minh | NOT_RUN | — |
| LC-37 | Thu hồi offline hiển thị đúng giới hạn (nếu hỗ trợ) | NOT_RUN | — |
| LC-38 | Revision/key rotation được verifier thực thi (nếu được duyệt) | NOT_RUN | — |
| LC-39 | E2E CapPhep ↔ từng app bằng test key; reset và kích hoạt tách biệt | NOT_RUN | — |
| LC-40 | Chrome/Edge hỗ trợ Web Crypto, test reload/mất storage/bản cài Windows | NOT_RUN | — |
| LC-41 | Máy cũ offline sau chuyển thiết bị: không tuyên bố vô hiệu tức thì | NOT_RUN | — |
| LC-42 | Không có chức năng chưa hỗ trợ được báo PASS giả | NOT_RUN | — |
| LC-43 | HAKA4 kích hoạt thông thường đưa vào recovery — Từ chối; không cấp quyền reset | NOT_RUN | — |
| LC-44 | Recovery Install Admin dùng phản hồi admin công ty và ngược lại — Từ chối cả hai chiều | NOT_RUN | — |
| LC-45 | Hai yêu cầu recovery cùng lúc, phản hồi cũ, crash sau consume — Chỉ request đúng còn hiệu lực; không replay | NOT_RUN | — |
| LC-46 | Renewal thất bại ở từng pha ghi license/metadata — Giữ license cũ, DB và pending nhất quán | NOT_RUN | — |
| LC-47 | Issuer và verifier khác phiên bản — Golden V4 vẫn đạt; capability không hỗ trợ bị chặn | NOT_RUN | — |
| LC-48 | Thiếu/khôi phục clock trên máy đã kích hoạt — Fail closed theo policy; không giả vờ chống snapshot toàn máy tuyệt đối | NOT_RUN | — |


## VCHHH — nghiệp vụ riêng

| ID | Tình huống | Expected | Trạng thái | Bằng chứng |
|---|---|---|---|---|
| VCHHH-01 | Cách ly ba hồ sơ công ty | Mỗi hồ sơ có DB, auth, cache, template, imports, backups, exports riêng | NOT_RUN | — |
| VCHHH-02 | MST chi nhánh | 10 và 10-3 không bị gộp; migration có xác minh, không nhân bản dữ liệu | NOT_RUN | — |
| VCHHH-03 | CRUD mẫu nhập Excel | Tạo/sửa/sao chép/xóa đúng quyền và đúng hồ sơ | NOT_RUN | — |
| VCHHH-04 | Mẫu mặc định và tự nhận diện | Chỉ một mặc định; hiển thị mẫu đang dùng; Auto-detect đúng | NOT_RUN | — |
| VCHHH-05 | Chọn file mẫu và sheet | Đọc cục bộ, không lưu bản sao file mẫu; cấu hình riêng theo công ty | NOT_RUN | — |
| VCHHH-06 | Dòng tiêu đề nhiều tầng | Header dịch chuyển và 1–3 tầng nhận đúng theo quy ước hiện hữu | NOT_RUN | — |
| VCHHH-07 | Cột thay đổi vị trí | Ghép theo tiêu đề chuẩn hóa; cột trùng/mơ hồ yêu cầu xác nhận | NOT_RUN | — |
| VCHHH-08 | Trường phiếu cân | Số phiếu, biển số, ngày giờ, KL hàng, cân 1/2, đơn vị, kho, ghi chú theo khả năng schema | NOT_RUN | — |
| VCHHH-09 | Kiểm tra mapping bắt buộc | Thiếu trường cần thiết hoặc mapping mơ hồ không commit | NOT_RUN | — |
| VCHHH-10 | Đơn vị dự phòng | kg/tấn và cách ghi khác nhau được chuẩn hóa; không đoán khi mâu thuẫn | NOT_RUN | — |
| VCHHH-11 | Đọc thử mẫu | Preview khớp fixture; không tạo phiếu khi chỉ đọc thử | NOT_RUN | — |
| VCHHH-12 | Nhập lại phiếu cân | Không nhân đôi; kiểm soát xung đột và hoàn tác lô | NOT_RUN | — |
| VCHHH-13 | Khối lượng hàng | Đúng |cân 1 − cân 2| theo rule hiện hữu; lệch bị chặn | NOT_RUN | — |
| VCHHH-14 | Ngày giờ cân | Ngày/giờ Excel và lỗi ngày được xử lý đúng | NOT_RUN | — |
| VCHHH-15 | Danh mục phương tiện | Biển số, hiệu lực và liên kết xe không đổi sau migration | NOT_RUN | — |
| VCHHH-16 | Danh mục tuyến | Tuyến và điều kiện chọn giá giữ nguyên | NOT_RUN | — |
| VCHHH-17 | Đợt vận chuyển | Không thay đổi phạm vi đợt và liên kết phiếu | NOT_RUN | — |
| VCHHH-18 | Hợp đồng và đối tác | MST đối tác không bị áp binding của chủ DB | NOT_RUN | — |
| VCHHH-19 | Bảng giá | Đúng ngày hiệu lực và ưu tiên hiện hành | NOT_RUN | — |
| VCHHH-20 | Tính cước | Từng phiếu khớp golden baseline, không thay công thức | NOT_RUN | — |
| VCHHH-21 | VAT và làm tròn | Trước VAT, VAT, tổng tiền khớp fixture | NOT_RUN | — |
| VCHHH-22 | Nhập nhiên liệu | Đúng đối tượng, không trùng, giữ file nguồn nghiệp vụ theo policy | NOT_RUN | — |
| VCHHH-23 | Chi phí xe | Phân bổ và tổng chi phí đúng baseline | NOT_RUN | — |
| VCHHH-24 | Bảng kê vận chuyển | Chi tiết/tổng theo đối tác, xe, tuyến khớp | NOT_RUN | — |
| VCHHH-25 | Đối chiếu đối tác | Bảo toàn nghiệp vụ đối chiếu; không nhầm với restore khác MST | NOT_RUN | — |
| VCHHH-26 | Duyệt phiếu | NHAP không tự nhận quyền DUYET; audit đúng actor | NOT_RUN | — |
| VCHHH-27 | Chốt theo đơn vị | Chỉ khóa phiếu thuộc đơn vị được chốt | NOT_RUN | — |
| VCHHH-28 | Chốt toàn đợt | Snapshot đầy đủ; không chốt khi còn blocker | NOT_RUN | — |
| VCHHH-29 | Mở khóa kỳ | Đúng quyền, có lý do; không sửa snapshot lịch sử | NOT_RUN | — |
| VCHHH-30 | Báo cáo lịch sử | Đổi giá/mẫu sau chốt không làm sai snapshot | NOT_RUN | — |
| VCHHH-31 | Xuất Excel/PDF | Số liệu, bộ lọc và định dạng khớp; không mất dòng | NOT_RUN | — |
| VCHHH-32 | Backup hồ sơ import | File nguồn nghiệp vụ và DB nhất quán; hash đúng | NOT_RUN | — |
| VCHHH-33 | Restore và migration | Giữ license/auth/clock; kiểm binding, crash và rollback | NOT_RUN | — |
| VCHHH-34 | Đổi công ty lúc có tác vụ | Lưu/Bỏ/Hủy; không ghi chéo từ callback cũ | NOT_RUN | — |
| VCHHH-35 | Nâng cấp Setup/Portable | Đúng SHA; giữ dữ liệu, license, template, kết quả nghiệp vụ | NOT_RUN | — |

## RC — Recovery DRAFT (tham chiếu, chưa phê duyệt)

| ID | Tình huống | Expected | Trạng thái | Bằng chứng |
|---|---|---|---|---|
| RC-01 | Request hợp lệ | Parse thành công | NOT_RUN | — |
| RC-02 | Response hợp lệ | Xác minh thành công | NOT_RUN | — |
| RC-03 | Sai chữ ký | Từ chối | NOT_RUN | — |
| RC-04 | Sai khóa ghim | Từ chối | NOT_RUN | — |
| RC-05 | Sai signature domain | Từ chối | NOT_RUN | — |
| RC-06 | Sửa purpose | Từ chối | NOT_RUN | — |
| RC-07 | Sửa scope | Từ chối | NOT_RUN | — |
| RC-08 | Sửa request ID | Từ chối | NOT_RUN | — |
| RC-09 | Encoding không hợp lệ | Từ chối | NOT_RUN | — |
| RC-10 | Payload vượt giới hạn | Từ chối | NOT_RUN | — |
| RC-11 | Sai Product ID | Từ chối | NOT_RUN | — |
| RC-12 | Sai Machine binding | Từ chối | NOT_RUN | — |
| RC-13 | Sai Installation ID | Từ chối | NOT_RUN | — |
| RC-14 | Sai Company ID | Từ chối | NOT_RUN | — |
| RC-15 | Sai MST | Từ chối | NOT_RUN | — |
| RC-16 | Sai Account ID | Từ chối | NOT_RUN | — |
| RC-17 | COMPANY_ADMIN dùng cho INSTALL_ADMIN | Từ chối | NOT_RUN | — |
| RC-18 | INSTALL_ADMIN dùng cho COMPANY_ADMIN | Từ chối | NOT_RUN | — |
| RC-19 | Response app A dùng cho app B | Từ chối | NOT_RUN | — |
| RC-20 | HAKA4 thông thường dùng để reset | Từ chối | NOT_RUN | — |
| RC-21 | Request hết hạn | Từ chối | NOT_RUN | — |
| RC-22 | Response hết hạn | Từ chối | NOT_RUN | — |
| RC-23 | Response phát lại | Từ chối | NOT_RUN | — |
| RC-24 | Request cũ sau khi tạo request mới | Từ chối | NOT_RUN | — |
| RC-25 | Hai lần submit đồng thời | Chỉ một giao dịch hợp lệ | NOT_RUN | — |
| RC-26 | Lùi đồng hồ | Xử lý theo clock policy | NOT_RUN | — |
| RC-27 | Mất file clock | Không bypass | NOT_RUN | — |
| RC-28 | Khởi động lại trong phiên recovery | Không tự gia hạn | NOT_RUN | — |
| RC-29 | Hủy recovery | Không cấp quyền | NOT_RUN | — |
| RC-30 | Response cho tài khoản đã xóa | Từ chối | NOT_RUN | — |
| RC-31 | Reset admin hợp lệ | Mật khẩu mới hoạt động | NOT_RUN | — |
| RC-32 | Mật khẩu cũ sau reset | Không còn hoạt động | NOT_RUN | — |
| RC-33 | Mật khẩu mới không hợp lệ | Không commit | NOT_RUN | — |
| RC-34 | Xác nhận mật khẩu không khớp | Không commit | NOT_RUN | — |
| RC-35 | Crash trước commit | Credential cũ được bảo toàn | NOT_RUN | — |
| RC-36 | Crash sau commit | Không replay; credential mới giữ nguyên | NOT_RUN | — |
| RC-37 | Lỗi ghi journal | Không mutation không kiểm soát | NOT_RUN | — |
| RC-38 | Hết dung lượng | Rollback an toàn | NOT_RUN | — |
| RC-39 | Journal hỏng | Fail closed | NOT_RUN | — |
| RC-40 | Reset tài khoản A | Tài khoản B không đổi | NOT_RUN | — |
| RC-41 | Verify thành công nhưng chưa đổi mật khẩu | Không vào nghiệp vụ | NOT_RUN | — |
| RC-42 | Gọi IPC trực tiếp | Trusted authorization | NOT_RUN | — |
| RC-43 | Renderer tự khai admin | Từ chối | NOT_RUN | — |
| RC-44 | Reset khi license hết hạn | Không gia hạn hoặc bypass | NOT_RUN | — |
| RC-45 | Reset khi lockout | Chỉ xóa lockout đích sau commit | NOT_RUN | — |
| RC-46 | Reset thành công | Thu hồi phiên cũ của tài khoản đích | NOT_RUN | — |
| RC-47 | Reset Install Admin | Không mở nghiệp vụ công ty | NOT_RUN | — |
| RC-48 | Reset không đổi account mode | Mode được bảo toàn | NOT_RUN | — |
| RC-49 | So sánh license trước/sau | Không thay đổi | NOT_RUN | — |
| RC-50 | So sánh dữ liệu nghiệp vụ trước/sau | Không sai lệch | NOT_RUN | — |
| RC-51 | Product chưa đăng ký | Từ chối ký | NOT_RUN | — |
| RC-52 | Chưa xác minh quyền yêu cầu | Không phát hành | NOT_RUN | — |
| RC-53 | Vault chưa xác thực lại | Không phát hành | NOT_RUN | — |
| RC-54 | Lỗi ghi sổ phát hành | Không báo thành công | NOT_RUN | — |
| RC-55 | Golden fixture HAK V4 | Vẫn tương thích | NOT_RUN | — |
| RC-56 | Issuer mới, verifier chưa hỗ trợ | Capability bị chặn | NOT_RUN | — |
| RC-57 | E2E License Center ↔ app | Đạt bằng khóa test | NOT_RUN | — |
| RC-58 | Production artifact | Không bypass hoặc khóa test | NOT_RUN | — |
| RC-59 | Nâng cấp từ bản production trước | Credential/license/dữ liệu giữ nguyên | NOT_RUN | — |
| RC-60 | Kiểm thử hoàn chỉnh trên từng app | Bằng chứng đúng SHA | NOT_RUN | — |

Tổng 210 mục, 150 TC/LC/VCNB và 60 RC dự thảo. Mọi mục chưa chạy độc lập: NOT_RUN; recovery phụ thuộc giao thức chính thức ghi BLOCKED khi đánh giá. CI hiện hữu chỉ là baseline tham chiếu. Ghi SHA, OS, lệnh, fixture, expected/actual, log/artifact, thời điểm và lý do N/A/BLOCKED; gate G0–G5 theo Development V1.0.



## Cập nhật thực thi 02/12/2026
Đọc [Execution Master](../11_ACCEPTANCE_EXECUTION/HAK_EXECUTION_MASTER_V3.3_CONSOLIDATED.md), [O04](../11_ACCEPTANCE_EXECUTION/HAK_O04_RECOVERY_IMPLEMENTATION_DIRECTIVE.md), [Data Ownership](../11_ACCEPTANCE_EXECUTION/HAK_DATA_OWNERSHIP_STANDARD.md). O04 development/QA thực hiện ngay; wire/trust/cutover production review riêng, production OFF trước gate. Chủ động sửa code/schema/migration tương thích, scoped review, focused test, full CI checkpoint; chỉ chặn dependency thật. Giữ ID/expected checklist gốc. Giữ com.hakgroup.vccost, vn.hak.vccost, ADMIN/NHAP/DUYET/XEM, MST đầy đủ; mẫu Excel CRUD/copy/delete/default/auto-detect, sheet/header/mapping/kg-t, sample chỉ local; bảo toàn giá cước/VAT/nhiên liệu/chốt đơn vị/đợt. Setup và Portable, kiểm forceDisable trên production artifact.

## Revision chung 02/12/2026 — chống tắc nghẽn
Áp dụng 01_MASTER đã cập nhật và mục 8 Execution Master. O01/O02/O04/O06 chỉ chặn đúng phần phụ thuộc; chủ động xử lý phần độc lập, Windows CI, QA khóa thử, fault injection, kiểm thử và cập nhật bằng chứng đúng SHA. Không tự thêm gate hoặc yêu cầu duyệt từng việc kỹ thuật đã được giao quyền. Authenticode chỉ bắt buộc theo policy áp dụng. Không coi tự rà soát là KCS độc lập, QA là production, hay fault injection là mất điện vật lý. Giữ nguyên quyền merge/release và phê duyệt wire/trust/production. Hoàn thiện draft đến mức có thể, không treo toàn dự án. Nguồn chung: https://github.com/saoluucvhak-pixel/HAK_APP_FSC/tree/cdeefe804464283d5982b0a02530e4d671cd50f2 .
