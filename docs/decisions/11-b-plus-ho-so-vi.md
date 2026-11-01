# 11 · Giao diện B+, nhiều hồ sơ, xem theo ví, một nguồn số tiền

**Trạng thái:** xong · 17/10/2026
**Kiểm tra:** 224 test Python · 85 phép kiểm tra phần tính toán (`cd web && npm test`) · build sạch · 18 bước kiểm tra luồng bằng Playwright (`scripts/e2e_flows.py`: đổi ví, nút Back, gõ nhanh, tạo và đổi hồ sơ, tổng kết tháng, mất mạng vẫn mở được) · chụp điện thoại sáng / tối, máy tính sáng / tối, trạng thái lỡ tiêu quá · bộ dò lỗi thiết kế (impeccable) không còn cảnh báo trên các file đã sửa
**Bản vẽ chốt:** canvas "HeyMai · Cành mai kể chuyện", hàng "Bản chốt B+" (7 màn)

## Vì sao làm

Hoàng thấy giao diện Cành mai bản đầu vẫn đơn giản quá: thiếu chiều sâu, thiếu chỗ đổi tài khoản nhanh như app ngân hàng, ô chọn tháng còn là ô mặc định của trình duyệt, ô "Tiền vào" ở Dạy em bấm không được. Khảo sát người dùng thử còn chỉ ra vài chỗ chưa đúng: con số "còn tiêu được" và các túi tiền tính theo hai cách khác nhau, thiếu danh mục rút tiền mặt và phí ngân hàng, lỗi 500 lộ chi tiết kỹ thuật, dữ liệu mẫu mang tên thật của chủ dự án. Hoàng giao cho Fiona tự quyết, gộp cả vào một đợt.

## Giao diện B+

Giữ nguyên thế giới Cành mai (logo, Mai, bốn trạng thái hoa, Be Vietnam Pro + Barlow Condensed). Thêm chiều sâu bằng lớp chứ không bằng nhiều màu:

- **Khối màu đầu trang** (Hôm nay, Giao dịch): vàng chuyển sắc nhẹ, bo dưới 32px, chứa thanh trên, con số chính và cành mai tuần. Lỡ tiêu quá thì khối chuyển hồng. Ban đêm là mực ấm, con số vàng như ánh đèn.
- **Thẻ trắng nổi** đè lên mép dưới khối màu, bóng mềm có độ lệch. Bỏ hẳn bóng lệch cứng và nhãn chữ in hoa giãn chữ. Hộp thoại nền kem, mở có chuyển động trượt lên, không làm mờ nền.
- **Thanh trên:** một nút đổi được cả hồ sơ lẫn ví đang xem ("An · Tất cả ví"), chuỗi chốt sổ, chuông gom mọi việc đang chờ (chốt sổ, dạy em, tải sao kê mới, đổi giá, cặp chuyển ví cần xem, tổng kết tháng). Số đếm dùng chấm mực, không đỏ.
- **Cành mai tuần nằm ngay trong khối màu** và là dữ liệu thật: mỗi đốt một ngày, hoa kể trạng thái, nhãn ghi ngày, bấm vào mở vườn mai. Thay cho đường cười và thẻ "Cành mai tuần này" riêng.
- **Hàng phím tắt:** Tải sao kê, Tiền vào, Dạy em (có số nhóm chưa rõ), Thử mua. "Ghi chi" chỉ còn ở nút vàng nổi giữa thanh dưới, không lặp.
- **Thanh dưới điện thoại:** Hôm nay, Túi tiền, nút Ghi chi, Giao dịch, Báo cáo. Bỏ nút "Thêm": Dạy em, Chuyển giữa ví, Cài đặt mở từ hàng phím tắt, chuông và bảng Hồ sơ và ví.
- **Chọn tháng tự làm:** nút ‹ Tháng 10 › bấm qua lại, bấm vào chữ mở bảng 12 ô có số tiền từng tháng, tháng chi cao nhất có nhãn, tháng thiếu sao kê viền đứt, có nút "Về tháng này".
- **Máy tính:** thanh bên có nút đổi hồ sơ / ví ở trên cùng; đầu trang là lời chào, ô tìm giao dịch, chuỗi, chuông; khối màu là một thẻ lớn ở cột trái, cột phải là Mai chốt sổ, sắp trừ tiền, chuỗi.
- Bề mặt trình duyệt theo bảng màu: màu bôi chọn chữ, con trỏ nhập, thanh cuộn, màu thanh trạng thái điện thoại khớp với đầu trang.
- Biểu đồ Báo cáo dùng màu trong bộ màu của app (mực, tím, cát) thay cho xanh / cam lạ.

## Một nguồn số tiền

Trước đây "hôm nay còn tiêu được" tính từ tổng tiền linh hoạt, còn các túi tính riêng, nên cộng các túi có thể không ra con số to. Giờ số to vẫn tính như cũ (tiền linh hoạt còn lại chia số ngày còn lại), rồi **chia đúng con số đó** cho các túi:

1. Mỗi túi còn lại = hạn mức − đã tiêu trước hôm nay. Phần thu nhập linh hoạt chưa chia, danh mục chưa có hạn mức và khoản "chưa rõ" gộp vào túi "Khác".
2. Túi nào đã lố cả tháng thì về 0, phần lố được bớt đều ở các túi còn dư (theo tỉ lệ phần còn dư).
3. Chia cho số ngày còn lại, làm tròn xuống 1.000đ, phần lẻ dồn vào túi lớn nhất để tổng đúng bằng mức hôm nay.
4. Khoản tiêu hôm nay trừ vào đúng túi của nó; túi nào lố trong ngày thì cũng bớt đều ở các túi khác, nên tổng phần còn lại đúng bằng "còn tiêu được".

Có phép kiểm tra cho cả bốn ý (`web/tests/planMath.check.ts`).

## Nhiều hồ sơ trên một máy (chưa đăng nhập)

Chọn phương án A: nhiều hồ sơ trên cùng trình duyệt, không có máy chủ lưu dữ liệu, không mật khẩu. Đăng nhập thật có mã hoá đầu-cuối để sau, khi mở cho người dùng.

- Mỗi hồ sơ có bộ khoá riêng trong localStorage và IndexedDB. Hồ sơ đầu tiên giữ nguyên tên khoá cũ, nên người đang dùng không mất gì, không cần chuyển dữ liệu.
- Đổi hồ sơ = ghi hồ sơ đang dùng rồi tải lại trang: mọi trạng thái đọc lại từ đầu, không lẫn số giữa hai hồ sơ.
- Hồ sơ mới mở màn chào, gọi đúng tên và xưng hô đã chọn; từ màn chào vẫn quay về được hồ sơ khác.
- Xoá dữ liệu ở Cài đặt chỉ xoá hồ sơ đang dùng; hồ sơ phụ thì bỏ luôn khỏi máy.
- Cài đặt và màn chào nói rõ: không có mật khẩu, ai mở được máy là xem được.

## Xem theo ví

"Đang xem tiền của" chọn Tất cả ví hoặc một ví (MB Bank, Vietcombank, Techcombank, MoMo, Ghi tay). Khi xem một ví:

- Giao dịch, Báo cáo, tổng quan theo tháng, Chuyển giữa ví chỉ còn của ví đó. Số liệu tháng tính lại ngay trong trình duyệt (`web/src/summary.ts`, cùng cách tính với `src/vnfin/summary.py`; mỗi lần `npm test` tự so khớp cả 12 tháng dữ liệu mẫu với kết quả của Python), không gửi file lên máy chủ lần nữa.
- "Hôm nay còn tiêu được", túi tiền và chuỗi chốt sổ **vẫn tính mọi ví**, vì kế hoạch là của cả người chứ không của từng ví. Bảng Hồ sơ và ví ghi rõ điều này.

## Dọn dẹp từ khảo sát

- Lỗi 500 không còn gửi tên lỗi và nội dung lỗi ra trình duyệt; chi tiết chỉ in ở cửa sổ máy chủ.
- File .xlsx: đếm dung lượng sau khi giải nén trước khi mở (chặn "bom zip"), cài `defusedxml` để openpyxl tự chặn XML độc.
- Gọi máy chủ quá 60 giây thì dừng và báo bằng lời.
- Dữ liệu mẫu đổi sang người giả định "Nguyễn Minh An"; ví dụ trong ô nhập cũng vậy.
- Tên hiển thị bỏ hậu tố pháp nhân nước ngoài ("SPOTIFY AB" → "Spotify").
- Danh mục mới: **Rút tiền mặt** và **Phí ngân hàng** (phí duy trì, phí thường niên, phí SMS banking, phí chuyển tiền). "DICH VU SMS" chuyển từ Hoá đơn sang Phí ngân hàng.
- Bộ lọc và tham số nằm trên địa chỉ (`#/giao-dich?filter=unknown`), tải lại trang vẫn giữ.
- Nút Back của điện thoại đóng hộp thoại trên cùng thay vì rời trang.

## Thêm mới

- **Gõ nhanh một dòng:** "phở bò 45k", "+2tr thưởng", "grab 1tr2". App điền sẵn số tiền, ghi chú, danh mục (ghi chú từng ghi thì lấy lại danh mục người dùng chọn lần trước).
- **Dán tin nhắn biến động số dư** của ngân hàng: đọc số tiền, chiều tiền, ngày, nội dung. Vẫn để người dùng xem lại rồi mới lưu.
- **Thử trước khi mua:** gõ giá món định mua, Mai nói mua hôm nay còn trong mức không, nếu không thì từ mai mỗi ngày còn bao nhiêu, bằng bao nhiêu phần tiền tiêu cả tháng, để dành dần thì bao nhiêu ngày đủ.
- **Tổng kết tháng** (Báo cáo → Tổng kết; đầu tháng chuông nhắc): tổng chi, so tháng trước, số ngày nở hoa, túi lố và gợi ý chỉnh tháng sau. Lưu / chia sẻ được ảnh tổng kết, mặc định giấu số tiền (chỉ còn phần trăm và số ngày).
- **Mở app thấy số ngay, mất mạng vẫn xem được:** kết quả phân tích lần gần nhất lưu trong IndexedDB của hồ sơ; service worker giữ vỏ app. Không bao giờ lưu `/api/*` vào bộ nhớ đệm.

## Sửa sau góp ý lần hai (17/10)

Người xem lại code (chưa có sao kê thật) chỉ ra vài lỗi; đã tái hiện từng lỗi trước khi sửa, mỗi lỗi có phép kiểm tra riêng:

- **Dán tin nhắn ngân hàng ra 10đ:** "VCB: GD 45,000 VND luc 17-10-2026 12:30. So du …" từng lấy nhầm số trong ngày giờ. Giờ bỏ ngày, giờ và phần số dư trước; chỉ nhận số có dấu ngăn nghìn hoặc kèm VND; còn hơn một ứng viên thì không đoán, để người dùng tự gõ.
- **Gõ nhanh so có dấu:** "ăn với Trung 100k" không còn vào Nhu yếu phẩm (vì "trứng"); "chào", "Mi", "phố" cũng vậy. Gõ không dấu vẫn đoán được, trừ vài từ bỏ dấu là trùng nghĩa khác (trung, chao, mi, lau).
- **Tên hiển thị bỏ mã ở cuối:** "PHI BAO HIEM AIA HD 77120456" → "Phi Bao Hiem Aia", "TRA GOP KY 1 HD 449759" → "Tra Gop".
- **Phí VAT, "PHI DV"** vào Phí ngân hàng.
- **Test không còn tên thật của chủ dự án.**
- **So khớp `summary.ts` với `summary.py` tự động:** `scripts/export_sample.py` ghi kết quả API trên dữ liệu mẫu ra `web/tests/fixtures/sample-analysis.json`; pytest báo khi file này cũ, `npm test` so từng tháng.
- **Kiểm tra luồng bằng trình duyệt nằm trong repo** (`scripts/e2e_flows.py`); CI GitHub Actions chạy pytest, `npm test`, build và luồng giao diện.

## Chưa làm, vì sao

- **Đọc sao kê ngay trong trình duyệt (Pyodide):** cần nạp Python + pandas vào trình duyệt (vài chục MB) và viết lại phần nối với giao diện. Để riêng một đợt, làm khi chuẩn bị link demo công khai.
- **Tên có dấu cho mô tả không dấu** ("Tra Gop" → "Trả góp"): đoán dấu sai còn tệ hơn để không dấu, và nhiều test đang dựa vào tên hiện tại.
- **Quỹ dự phòng theo năm** (Tết, học phí, bảo hiểm năm) và **trang phục Mai:** cần thiết kế thêm (và ảnh Mai toàn thân).
- Hồ sơ chưa có mật khẩu hay mã hoá: đúng phương án A, chỉ dùng trên máy của mình.
- **Tiền mặt sau khi rút:** rút tiền mặt đang tính là chi tiêu ngay lúc rút; nếu ghi tay thêm các khoản chi bằng tiền mặt thì bị đếm hai lần. Cần "phong bì tiền mặt" (TIEN-TRINH, mục Sắp tới).
- **Link demo không cần máy chủ:** dữ liệu mẫu vẫn do máy chủ Python đọc. Để đợt sau (TIEN-TRINH, mục Sắp tới).
