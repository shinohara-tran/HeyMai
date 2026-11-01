# 06 · Hai cách bắt đầu, một vòng lặp hằng ngày

**Trạng thái:** xong bản đầu · 11/10/2026
**Kiểm tra:** 175 test Python · 18 phép kiểm tra phần tính kế hoạch (`cd web && npm test`) · chạy thử bằng Playwright cả ba hành trình (bắt đầu từ sao kê, bắt đầu từ kế hoạch, dữ liệu mẫu) trên điện thoại và máy tính, sáng và tối, không lỗi nào trong console

Không liên kết được ngân hàng, nên app có hai cửa vào. Người có sao kê bắt đầu từ số thật; người chưa có bắt đầu từ kế hoạch. Cả hai gặp nhau ở cùng một vòng lặp mỗi ngày, và người đi luồng kế hoạch có thể tải sao kê bất cứ lúc nào mà không mất gì.

## Hành trình

| Bước | Luồng sao kê | Luồng kế hoạch |
| --- | --- | --- |
| Màn chào | Hai cửa vào + "xem thử dữ liệu mẫu" | (chung) |
| Làm quen | Xưng hô, tên gọi · sáng / tối, màu chủ đạo | (chung) |
| | Đang dùng những ví nào · họ tên chủ tài khoản, gợi ý các cách sao kê hay in (`NGUYEN MINH AN`, `NGUYEN AN`, `MINH AN NGUYEN`) | |
| | Tải file: đọc thử **từng file** ngay khi chọn (ngân hàng nào, bao nhiêu giao dịch, từ ngày nào tới ngày nào); file sai báo lỗi riêng; thiếu ví đã chọn thì cảnh báo, bấm lần hai mới cho phân tích | |
| | Kết quả đầu tiên: số giao dịch, chi / thu tháng đủ gần nhất, số lần tự chuyển, số nhóm chưa rõ, ba mục tốn nhất | |
| Kế hoạch | Gợi ý từ chi tiêu thật, người dùng chỉnh | Thu nhập → khoản cố định → để dành → chia tiền |
| Xong | "Hôm nay tiêu tối đa X" + cách vòng lặp hằng ngày chạy | (chung) |

## Quyết định

### 1. Dữ liệu nằm trong trình duyệt, không có tài khoản

Hồ sơ, kế hoạch, khoản ghi tay, quy tắc, quyết định về cặp chuyển ví nằm trong `localStorage`; file sao kê (có thể vài MB, nhị phân) nằm trong IndexedDB. Mỗi lần phân tích, trình duyệt gửi lại toàn bộ lên máy chủ, máy chủ đọc xong là bỏ. Được: riêng tư, không cần đăng nhập, máy chủ không giữ dữ liệu tài chính của ai. Mất: chỉ dùng được trên một trình duyệt, xoá dữ liệu duyệt web là mất. Trình duyệt chặn bộ nhớ (tab ẩn danh) thì app vẫn chạy, chỉ không nhớ; mất file sao kê thì trang chính nhắc tải lại.

### 2. Nhắc nhở ngay trong app

Web app chỉ tự nhắc được khi người dùng đang mở. Muốn nhắc lúc đóng app cần thông báo trình duyệt (phải cài lên màn hình chính) hoặc bot Zalo / Telegram, cả hai đều cần máy chủ biết nhắc ai — trái với quyết định 1. Bản này: mỗi lần mở app, thẻ lớn nhất là "Hôm nay còn tiêu được X"; từ 17 giờ, Mai hỏi thăm buổi tối.

### 3. "Hôm nay còn tiêu được bao nhiêu"

```
tiền linh hoạt cả tháng = thu nhập + thu nhập thêm tháng này − khoản cố định − để dành
mức hôm nay            = (tiền linh hoạt − đã tiêu linh hoạt trước hôm nay) ÷ số ngày còn lại (tính cả hôm nay)
còn tiêu được hôm nay  = mức hôm nay − đã tiêu linh hoạt hôm nay
```

- Tính từ **đầu ngày**: tiêu trong ngày không làm mức hôm nay tụt theo, chỉ làm "còn tiêu được" giảm. Hôm nay tiêu ít thì mai được nhiều hơn chút, và ngược lại.
- Chi trong danh mục có khoản cố định (nhà ở, hoá đơn…) không tính vào tiền linh hoạt, vì đã để riêng ra trước.
- Khoản "chưa rõ" **vẫn tính** vào tiền đã tiêu: không biết là gì nhưng tiền đã đi.
- Làm tròn xuống 1.000đ: con số gọn và hơi dè dặt.
- Chỉ tính giao dịch tới hết hôm nay (dữ liệu mẫu có cả những ngày "sau hôm nay").

### 4. Thu nhập không đều: lấy tháng thấp nhất

Kế hoạch gợi ý từ sao kê lấy thu nhập của tháng thấp nhất trong 3 tháng đủ gần nhất, và tự đánh dấu "không đều" nếu tháng cao nhất hơn tháng thấp nhất trên 15%. Tháng nào có thêm thì bấm "Có thêm thu nhập", chỉ cộng cho tháng đó. Lập kế hoạch theo tháng cao rồi hụt thì cả tháng sau phải gồng; lập theo tháng thấp rồi dư thì chỉ là dư.

### 5. Chia vừa hết mới chốt được

Bước chia tiền có ô "còn X chưa chia / chia lố X / vừa hết" luôn hiện ở đáy. Chưa về 0 thì nút chốt khoá. Hai lối tắt: "Chia theo gợi ý" (theo tỉ lệ có sẵn, làm tròn 10.000đ, phần lẻ dồn vào mục lớn nhất để tổng khớp từng đồng) và "Dồn vào để dành". Gợi ý từ sao kê điền mức chi trung bình từng mục (làm tròn 50.000đ) nên thường lệch với số tiền linh hoạt, và người dùng thấy ngay phần lệch đó.

Danh mục mở: thêm mục riêng ("Nuôi mèo") ở bước chia tiền hoặc khi ghi nhanh. Mục riêng phải thuộc một nhóm (chi tiêu / tiền vào), mã `rieng_…`, tối đa 30 mục, máy chủ kiểm tra.

### 6. Vượt kế hoạch: đưa ba lựa chọn, không trách

Hỏi thăm buổi tối: "còn khoản nào chưa ghi không?". Đủ rồi mà có mục vượt hạn mức tháng (hoặc hôm nay tiêu quá mức), Mai đổi sang biểu cảm "hơi lo", nêu số vượt, rồi cho chọn:

| Lựa chọn | Kế hoạch thay đổi thế nào |
| --- | --- |
| Lấy từ danh mục còn dư | Người dùng chọn mục, chuyển đúng số vượt (hoặc phần mục đó còn) sang mục vượt |
| Giảm hạn mức các ngày còn lại | Bớt đều các mục còn dư theo tỉ lệ số còn dư để bù; mức mỗi ngày từ mai tự giảm theo công thức |
| Tăng ngân sách vì có thêm thu nhập | Cộng vào thu nhập **tháng này** và vào mục vượt |

Thẻ hero chuyển sang màu cam đất khi vượt, không dùng đỏ báo lỗi.

### 7. Khoản ghi tay khớp với sao kê

Giữa hai lần tải sao kê, người dùng ghi tay. Tải sao kê mới thì mỗi khoản ghi tay được tìm một dòng sao kê cùng chiều tiền, **cùng số tiền**, ngày sao kê từ 1 ngày trước tới 3 ngày sau ngày ghi (ngân hàng hay ghi trễ), không phải tự chuyển. Nhiều ứng viên thì chọn gần ngày nhất, mỗi dòng sao kê chỉ khớp một lần. Khớp được thì bỏ khoản ghi tay (không đếm hai lần); dòng sao kê đang "chưa rõ" thì lấy luôn danh mục người dùng đã chọn khi ghi. Khoản không khớp (tiền mặt) giữ nguyên. Khoản quên ghi thì sao kê tự bù.

Rủi ro đã biết: hai lần mua cùng số tiền trong 4 ngày (hai ly cà phê 45.000đ) có thể khớp chéo nhau. Tổng tiền vẫn đúng, chỉ có thể lệch ghi chú giữa hai khoản.

### 8. Người dùng trả lời về cặp chuyển ví chưa chắc

Cặp "xem lại" (tín hiệu yếu hoặc hoà điểm) hiện ở đầu trang Chuyển giữa ví với hai nút **Đúng** / **Không phải**, nhiều cặp thì có "Đúng hết". Quyết định lưu theo khoá `mã tiền ra>mã tiền vào`, gửi lên mỗi lần phân tích: "Đúng" nâng cặp lên mức chắc chắn (kèm bằng chứng "anh đã xác nhận"), "Không phải" tách thành hai giao dịch thường. Đặt lại được trong Cài đặt. Chưa nhập tên chủ tài khoản thì trang này nhắc nhập, vì thiếu tên thì sao kê mô phỏng có 24/48 cặp phải hỏi thay vì 0.

### 9. Dữ liệu mẫu không trộn với dữ liệu thật

Chế độ dữ liệu mẫu giả sử hôm nay là 20 giờ ngày 20 của tháng mới nhất trong dữ liệu (để thấy được hỏi thăm buổi tối), tự lập một kế hoạch gợi ý từ chính dữ liệu mẫu, và mọi thứ người dùng ghi khi xem mẫu chỉ nằm trong bộ nhớ. Bấm "Dùng dữ liệu của anh" là về màn chào, dữ liệu thật không bị ảnh hưởng.

## Chưa làm

- Nhắc lúc đóng app (thông báo trình duyệt, Zalo / Telegram), dùng trên nhiều máy: cần tài khoản và máy chủ lưu dữ liệu.
- Ngày nhận lương mới chỉ được ghi lại; tháng vẫn tính theo lịch (1 → cuối tháng), chưa tính theo kỳ lương.
- Kế hoạch giống nhau mọi tháng; chưa có "cuối tháng so kế hoạch với thực tế rồi gợi ý tháng sau".
- Chưa tự phát hiện khoản định kỳ để gợi ý khoản cố định.
