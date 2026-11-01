# 05 · Sao kê thật đầu tiên: MB Bank

**Trạng thái:** xong · 11/10/2026
**Kết quả trên sao kê thật 3 tháng (239 giao dịch):** đọc 239/239 · đối chiếu số dư 239/239 · tổng phát sinh nợ / có và số dư đầu / cuối kỳ khớp đúng từng đồng với dòng tổng của chính file · 155 test

File thật chỉ nằm ở `data/private/` (Git bỏ qua). Test dùng file Excel giả lập đúng bố cục, số liệu bịa (`tests/test_mbbank.py`).

## Đời thật khác dữ liệu mô phỏng ở đâu

| Điều | Mô phỏng | MB thật | Cách xử lý |
| --- | --- | --- | --- |
| Định dạng | CSV, dòng đầu là tiêu đề | `.xlsx`, bảng nằm giữa phần đầu (kỳ sao kê, số dư đầu kỳ) và phần cuối (tổng, chữ ký); thêm một dòng tiêu đề tiếng Anh | Loader tìm dòng tiêu đề bằng cách hỏi từng parser; parser MB tự nhận và bỏ các dòng không phải giao dịch. Dòng lạ khác thì báo lỗi kèm số dòng Excel |
| Mã tham chiếu | Duy nhất | Phí SMS ghi 2 dòng (phí + thuế) chung một mã, khác số tiền | Cùng mã, khác nội dung → thêm hậu tố `#2`. Cùng mã, giống hệt → vẫn khử trùng. Hai lần xuất chồng kỳ vẫn khử trùng đúng |
| Mô tả | Có tên cửa hàng | Đa số là chuyển khoản cho cá nhân (quét QR quán xá); quẹt thẻ chỉ có mã máy POS | Dùng cột **người nhận / người chuyển** mà MB có sẵn |
| Tên chủ tài khoản trong mô tả | Chỉ xuất hiện khi tự chuyển | MB tự chèn tên người gửi vào **mọi** khoản chuyển đi | Bằng chứng "ghi tên chủ tài khoản" chỉ lấy từ cột người nhận khi sao kê có cột đó |
| Ngắt dòng | Không | Mô tả bị ngắt cứng giữa từ: `STARBU CKS`, `TRAN MINH HOA NG` | So khớp chịu được một chỗ ngắt (nối từng cặp từ liền nhau rồi so có ranh giới từ). Không so trên chuỗi bỏ hết dấu cách vì `SHOPEE` sẽ khớp nhầm `SHOPEEPAY` — lỗi này đã xảy ra ở bản đầu và được sửa |
| Kỳ sao kê | Tròn 12 tháng | 11/07 – 11/10: tháng đầu và tháng cuối thiếu | Mỗi tháng có cờ `partial`; giao diện không so sánh tháng thiếu với tháng đủ |

## Quyết định

### 1. Luật theo người nhận, có chiều tiền

`@-TEN` chỉ áp cho tiền ra, `@+TEN` chỉ cho tiền vào, `@TEN` cho cả hai. Cần tách chiều vì cùng một tên có thể là hai việc: tiền nhận từ tài khoản khác đứng tên mình là tự chuyển, còn tiền nộp vào tài khoản ảo đứng tên mình (học phí) lại là chi tiêu. Luật theo người nhận không bao giờ so với mô tả.

### 2. Khoản "đoán theo loại giao dịch" cũng vào hàng chờ dạy

Chuyển khoản cho cá nhân được luật loại giao dịch đoán là "Chuyển cho người khác". Ở Việt Nam đó thường là trả tiền quán, chỉ người dùng biết. Nên những khoản này, nếu có tên người nhận, cũng vào "Dạy em một lần" với lựa chọn đoán sẵn để người dùng xác nhận một chạm.

### 3. Không tự đoán tiền tự chuyển một phía

Khoản chuyển cho tài khoản đứng tên chính mình ở ngân hàng chưa tải lên vẫn bị tính là chi tiêu, trừ khi người dùng dạy. Tự đoán theo tên người nhận sẽ sai với tài khoản ảo đứng tên mình (học phí, ví điện tử). Người dùng có lựa chọn "Tự chuyển giữa tài khoản" khi dạy.

## Kết quả phân loại trước khi dạy

94/239 giao dịch có danh mục, 76 nhóm cần dạy (gom theo người nhận hoặc cửa hàng). Nhóm lớn nhất 21 giao dịch. Đây là con số thật của sao kê thật — thấp hơn nhiều so với 77,5% trên dữ liệu mô phỏng, đúng như dự đoán ở ghi chú 03: phần lớn tiền ra không có chữ nào cho biết đó là gì.
