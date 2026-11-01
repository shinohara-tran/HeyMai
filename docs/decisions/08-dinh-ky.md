# 08 · Khoản định kỳ, dịch vụ đăng ký và đổi giá

**Trạng thái:** xong · 12/10/2026
**Kết quả trên dữ liệu mẫu 12 tháng:** tìm đúng **11/11** khoản định kỳ · báo nhầm **0** · không tách đôi khoản nào · đúng loại và đúng kiểu số tiền 11/11 · đổi mức tiền **3/3** (Netflix tăng, Spotify giảm, lương tăng), báo nhầm **0** · 206 test Python + 35 phép kiểm tra phần web

Chấm điểm: `python scripts/evaluate_recurring.py`. Code: `src/vnfin/recurring.py`.

## Bài toán

Sao kê không có cột nào nói khoản nào là định kỳ. Phải nhìn hành vi: cùng một nơi nhận tiền, đều đặn theo chu kỳ. Khó ở chỗ mỗi lần trừ tiền đều khác lần trước một chút:

| Điều thay đổi giữa các lần | Ví dụ | Cách xử lý |
| --- | --- | --- |
| Mã thẻ, mã hoá đơn, tháng/năm trong mô tả | `TT THE 97041234 NETFLIX.COM`, `TRA GOP KY 3 HD 554433`, `LUONG THANG 10/2025` | Khoá nhóm bỏ mọi từ có chữ số, bỏ tiền tố loại giao dịch |
| Ngày trừ tiền | Netflix ngày 14, 15 hoặc 16 | Chu kỳ tháng chấp nhận khoảng cách 25–36 ngày |
| Lỡ một kỳ | Tháng đó trả bằng thẻ khác | Khoảng cách gấp đôi vẫn tính là đều |
| Số tiền đổi hẳn | Netflix 260k → 299k từ tháng 4 | Một khoản duy nhất, kèm một lần **đổi giá** |
| Số tiền lên xuống liên tục | Tiền điện mùa hè gấp 1,6 lần | Khoản **biến động**, không bao giờ báo đổi giá |
| Cùng người nhận, nhiều việc | Chủ nhà nhận tiền nhà 3,5 triệu và vài khoản lặt vặt | Cả nhóm không đều thì tách theo từng mức tiền |

## Cách làm

1. **Gom nhóm** theo tên nơi nhận (sau khi bỏ số và tiền tố) và chiều tiền. Sao kê có cột người nhận (MB) thì gom theo người nhận.
2. **Tìm chu kỳ** trong từng nhóm: tuần (cần ≥ 5 lần), hai tuần (≥ 4), tháng (≥ 3), quý (≥ 3). Cho phép tối đa 10% khoảng cách lạc nhịp.
3. **Cả nhóm không đều** thì thử từng mức tiền riêng, chỉ nhận khoản cố định.
4. **Cố định hay biến động:** chia dãy số tiền thành các đoạn liền nhau cùng mức (lệch ≤ 3%). Các đoạn dài từ hai lần phủ ≥ 80% số lần thì là cố định; mỗi lần chuyển đoạn là một lần đổi giá.
5. **Còn hay đã ngừng:** so lần cuối với ngày cuối của **chính sao kê chứa khoản đó**. Quá một chu kỳ cộng 7 ngày mà không thấy thì coi là đã ngừng trừ tiền.
6. **Phân loại:** tiền vào nhóm Tiền vào → thu nhập; nhóm Tích luỹ → để dành; danh mục Nhà ở, Hoá đơn, Trả nợ, Bảo hiểm → hoá đơn; khoản cố định ở danh mục khác → dịch vụ đăng ký; còn lại (chuyển cho một người mỗi tháng, chưa rõ) → khác.

Mỗi khoản có mã băm từ khoá nhóm, nên giữ nguyên qua các lần phân tích. Kế hoạch tháng lưu mã này.

## Kết quả

### Bật dần từng bước

| Cách làm | Tìm | Báo nhầm | Tách đôi | Đổi giá |
| --- | --- | --- | --- | --- |
| 1. Gom theo tên + số tiền, tìm chu kỳ | 9/11 | 0 | 3 | 0/3 |
| 2. Gom theo tên, chưa loại tự chuyển | 11/11 | 2 | 0 | 3/3 |
| 3. Như 2, loại tự chuyển (bản dùng thật) | **11/11** | **0** | **0** | **3/3** |
| 4. Như 3 nhưng không nhập tên chủ tài khoản | 11/11 | 0 | 0 | 3/3 |

- **Cách 1** là cách nghĩ đầu tiên của nhiều người: "cùng tên, cùng số tiền, lặp lại là định kỳ". Nó tách Netflix, Spotify và lương thành hai khoản mỗi cái (trước và sau khi đổi giá), không bao giờ thấy đổi giá, và bỏ sót tiền điện nước vì không tháng nào giống tháng nào.
- **Cách 2** báo nhầm tiền nạp ví: Vietcombank → MoMo hai lần một tháng trông y như định kỳ. Tiền vẫn là của mình, đưa vào "khoản cố định" là đếm hai lần. Vì vậy mô-đun này chạy **sau** ghép cặp tự chuyển và bỏ qua cả những cặp đang chờ xác nhận (cách 4: không có tên chủ tài khoản thì 24/48 cặp phải chờ, vẫn không báo nhầm).

### Khi chỉ có 3 tháng sao kê

Sao kê thật thường xuất 3 tháng (sao kê MB của Hoàng: 11/07–11/10). Chạy lại từ đầu chỉ trên 07–09/2026: **tìm 11/11, báo nhầm 0**.

### Dự đoán lần trừ tiền kế tiếp

Chạy lùi: với mỗi tháng từ 01/2026 đến 09/2026, chỉ dùng dữ liệu **trước** tháng đó, đoán ngày và số tiền lần tới, rồi so với thật. 99 lần dự đoán:

| Chỉ số | Kết quả |
| --- | --- |
| Ngày lệch trung bình | 0,7 ngày (93% lệch ≤ 1 ngày, nhiều nhất 2 ngày) |
| Số tiền khoản cố định đúng từng đồng | 78/81 (3 lần sai đều rơi đúng tháng đổi giá, không thể biết trước) |
| Số tiền khoản biến động lệch trung bình | 22% |
| Khoản báo nhầm / đổi giá báo nhầm qua 9 lần chạy | 0 / 0 |

Với khoản biến động, đã thử sáu cách đoán (trung bình hay trung vị của 3, 6 lần gần nhất hoặc toàn bộ; lần gần nhất). Tất cả sai quanh 20–27%, **trung vị 3 lần gần nhất** sai ít nhất ở cả điện lẫn nước nên được chọn. Tiền điện trong dữ liệu mẫu là ngẫu nhiên đều trong một khoảng rồi nhân hệ số mùa hè, nên không cách nào đoán tốt hơn nhiều. Muốn đoán theo mùa phải có ít nhất 13 tháng (so với cùng tháng năm trước).

## Các quyết định

### 1. Luật trên hành vi, không học máy

Mô-đun không đọc nhãn nào: chỉ có ngày và số tiền. Mỗi quyết định giải thích được bằng một câu ("12 lần, cách nhau 28–33 ngày, cùng 299.000đ từ tháng 4"). Các ngưỡng (25–36 ngày, lệch 3%, phủ 80%) chọn từ hiểu biết về cách ngân hàng trừ tiền, không chỉnh theo điểm.

### 2. Đổi giá phải "đứng yên" ở mức mới

Một lần lệch chen giữa hai đoạn cùng mức (tháng khuyến mãi nửa giá) không phải đổi giá. Mức mới mới thấy một lần thì vẫn báo nhưng ghi "mới thấy 1 lần". Đoạn một lần ở đầu hoặc cuối dãy chỉ được tính khi đoạn kề nó đã lặp ≥ 3 lần: lỗi này xuất hiện khi chạy lùi với 3 tháng đầu, hai hoá đơn nước tình cờ lệch nhau 1,2% làm em tưởng tháng thứ ba là "vừa đổi giá". Sau khi sửa, 9 lần chạy lùi không báo nhầm lần nào.

### 3. Ngày cuối theo từng nguồn

Người dùng có thể tải sao kê MoMo tới tháng 10 nhưng sao kê thẻ chỉ tới tháng 8. Nếu so với ngày cuối chung, Spotify trên thẻ sẽ bị báo "đã ngừng". Mỗi khoản so với ngày cuối của chính nguồn chứa nó.

### 4. Khoản cố định trong kế hoạch gắn với khoản định kỳ, không với cả danh mục

Trước đây kế hoạch coi **cả danh mục** của khoản cố định là cố định. Thêm Netflix (Giải trí) làm khoản cố định thì vé CGV, game Steam cũng bị coi là cố định và biến mất khỏi tiền tiêu hằng ngày. Đây đúng là bẫy "khoản cố định nằm trong danh mục linh hoạt" (phí gym thuộc Sức khoẻ) đã gài trong dữ liệu.

Bây giờ mỗi giao dịch mang mã khoản định kỳ (`recurring_id`). Khoản cố định lấy từ khoản định kỳ lưu mã đó, và chỉ đúng những giao dịch có mã đó là cố định. Khoản người dùng tự gõ tay vẫn tính theo cả danh mục như cũ, nên kế hoạch đã lập không bị ảnh hưởng.

### 5. Không nhắc khoản đã quá hạn

"Sắp trừ tiền" chỉ hiện khoản dự kiến trong 7 ngày tới. Khoản đã qua ngày mà chưa thấy trên sao kê thì không nhắc: thường chỉ là sao kê tháng này chưa được tải lên, nhắc sai làm người dùng mất tin.

## Trong app

- **Lập kế hoạch, bước khoản cố định:** "Em thấy N khoản trừ tiền đều đặn" với nút thêm từng khoản hoặc thêm hết; gợi ý kế hoạch từ sao kê dùng luôn các khoản này, ngày nhận lương lấy từ khoản lương.
- **Trang chủ:** thẻ "Sắp trừ tiền" (7 ngày tới) và lời nhắc khi một dịch vụ vừa đổi giá trong 2 tháng gần đây.
- **Túi tiền:** mỗi khoản cố định có ngày trừ, "Đã trừ dd/mm" khi tháng này đã thấy trên sao kê.
- **Báo cáo:** mục "Khoản định kỳ" chia theo thu nhập / để dành / hoá đơn / dịch vụ đăng ký / khác, kèm tổng tiền định kỳ mỗi tháng so với thu nhập đều đặn.

## Giới hạn đã biết

- **Cần ít nhất 3 lần** mới gọi là định kỳ. Sao kê 2 tháng thì chưa thấy gì.
- **Hai khoản biến động cùng một người nhận** (trả chủ nhà cả tiền nhà lẫn tiền điện, số tiền khác nhau mỗi tháng) thì chỉ tách được phần cố định.
- **Đổi giá nhỏ hơn 3%** bị coi là cùng mức (ngưỡng này để chịu được dịch vụ tính theo đô la, đổi ra tiền đồng nhích nhẹ mỗi tháng).
- **Dữ liệu mẫu khá "sạch"**: bộ sinh do chính người viết thuật toán tạo ra. Các tình huống khó hơn được thử bằng dữ liệu giả dựng tay trong `tests/test_recurring.py` (hai dịch vụ chung tên thanh toán, chủ nhà kèm khoản lặt vặt, quán cà phê quen, dịch vụ ngừng trừ tiền, tháng khuyến mãi chen giữa). Bài kiểm tra thật là sao kê thật.
