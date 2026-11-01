# 02 · Ghép cặp tiền tự chuyển

**Trạng thái:** xong · 10/10/2026
**Kết quả:** 48/48 cặp ghép tự động, 0 ghép nhầm, 0 hoà điểm · 13/13 cặp lệch phí · loại xong thì tổng chi khớp đáp án đến từng đồng · 22 test

## Vấn đề

Người dùng chuyển 1.500.000đ từ Vietcombank sang MoMo. Tiền vẫn là của họ, nhưng Vietcombank ghi một khoản chi, MoMo ghi một khoản thu. Cộng thẳng hai nguồn thì chi tiêu bị đếm hai lần: lúc nạp ví và lúc tiêu tiền trong ví.

Trên dữ liệu mẫu, **không loại tự chuyển thì bị đếm lố 79 triệu một năm, bằng 45% chi tiêu thật** (175,7 triệu). Tổng tiền ra cộng thẳng là 272,7 triệu, sau khi loại tự chuyển còn 193,7 triệu — trong đó 18 triệu là gửi tiết kiệm, không phải chi tiêu; phần đó do bộ phân loại tách ra.

## Kết quả đo

| Kiểm tra | Kết quả | Tiêu chí plan |
| --- | --- | --- |
| Tầng tự động tìm đúng | 48 / 48 (100%) | ≥ 90% |
| Tầng tự động ghép nhầm | 0 (0%) | ≤ 5% |
| Cặp bị trừ phí tìm được | 13 / 13 | |
| Cặp chọn giữa các ứng viên ngang điểm | 0 | |
| Tổng tiền ra sau khi loại | 193.702.477đ = đáp án | |

Chạy lại: `python scripts/evaluate_transfers.py`

## Bật dần từng tín hiệu

Mỗi dòng thêm một tín hiệu so với dòng trên. Tính mọi cặp được ghép, kể cả tầng cần xác nhận.

| Cấu hình | Đúng | Nhầm | Sót | Hoà điểm | Tự động | Recall |
| --- | --- | --- | --- | --- | --- | --- |
| 1. Khớp tuyệt đối số tiền, cùng ngày | 33 | 2 | 15 | 7 | 0 | 68,8% |
| 2. + chấp nhận lệch phí | 46 | 2 | 2 | 7 | 0 | 95,8% |
| 3. + tên ngân hàng/ví trong mô tả | 48 | 0 | 0 | 3 | 24 | 100% |
| 4. + tên chủ tài khoản | 48 | 0 | 0 | 0 | 48 | 100% |
| 5. + cho bên nhận ghi sau 1 ngày (cấu hình dùng) | 48 | 0 | 0 | 0 | 48 | 100% |
| 6. Như 5 nhưng ghép tham lam | 48 | 0 | 0 | 0 | 48 | 100% |

Đọc bảng:

- **Dòng 1 → 2:** 13 cặp bị trừ phí là toàn bộ chỗ sót của cách khớp tuyệt đối.
- **Dòng 2 → 3:** tên nguồn trong mô tả xử lý được các cặp MoMo, nhưng bên Techcombank mô tả không nhắc tên ngân hàng nên vẫn còn 3 ca hoà điểm.
- **Dòng 3 → 4:** tên chủ tài khoản phá nốt 3 ca hoà, và đưa toàn bộ 48 cặp lên tầng tự động.
- **Dòng 5:** cho phép lệch một ngày không làm phát sinh ghép nhầm nào.
- **Dòng 6:** trên dữ liệu này ghép tham lam cho kết quả y hệt ghép tối ưu. Xem quyết định 1 cho trường hợp hai cách khác nhau.

---

## Các quyết định

### 1. Mô hình hoá thành bài toán ghép cặp hai phía có trọng số

**Chọn.** Mỗi khoản tiền ra và mỗi khoản tiền vào là một đỉnh, mỗi ứng viên là một cạnh có trọng số bằng điểm bằng chứng. Mỗi giao dịch thuộc tối đa một cặp. Tìm tập cặp có tổng điểm lớn nhất bằng thuật toán Hungarian (`scipy.optimize.linear_sum_assignment`).

**Vì sao không ghép tham lam.** Cách tham lam lần lượt lấy cặp điểm cao nhất còn trống. Nó có thể chiếm mất chỗ của cặp đúng. Ví dụ: hai lần nạp ví cùng 1 triệu vào hai ngày liền nhau. Cặp điểm cao nhất lại là cặp lệch ngày (nhiều bằng chứng văn bản hơn). Tham lam lấy nó trước, thế là hai giao dịch còn lại không ghép được với ai: 1 cặp, sai. Ghép tối ưu chọn hai cặp cùng ngày: 2 cặp, đúng.

**Trung thực về kết quả.** Trên dữ liệu mẫu, tham lam và tối ưu cho kết quả giống hệt nhau. Lợi ích của ghép tối ưu chỉ thể hiện ở tình huống trên, và có test riêng: `test_tham_lam_chiem_cho_cap_dung_con_toi_uu_thi_khong`.

### 2. Ghép theo ngày, không theo phút

**Vấn đề.** Sao kê Vietcombank không có giờ.

**Chọn.** Dùng cột `has_time` từ bước parser. Bên nào thiếu giờ thì chỉ so ngày: bên nhận ghi cùng ngày hoặc muộn hơn tối đa 1 ngày (chuyển lúc 23h50, bên kia ghi sau nửa đêm). Cả hai bên đều có giờ thì yêu cầu cách nhau không quá 60 phút, cho bên nhận ghi sớm hơn tối đa 5 phút vì đồng hồ hai tổ chức không đồng bộ tuyệt đối. Tiền không bao giờ được phép đến trước ngày đi.

**Vì sao.** Đây chính là lý do bước parser phải đánh dấu `has_time` thay vì để giờ 00:00 giả. Không có cờ đó, mọi khoản chuyển từ Vietcombank trông như xảy ra lúc nửa đêm.

### 3. Lệch phí: bên nhận ít hơn tối đa 11.000đ, không bao giờ nhiều hơn

**Chọn.** `0 ≤ tiền chuyển − tiền nhận ≤ 11.000đ`.

**Vì sao.** Phí chuyển khoản liên ngân hàng có thể trừ vào số tiền nhận. Bên nhận nhiều hơn bên chuyển là vô lý, nên không chấp nhận theo chiều đó.

### 4. Bằng chứng văn bản, kèm luật mâu thuẫn

**Bằng chứng mạnh** (đủ để ghép tự động):
- mô tả bên chuyển nhắc tới nguồn bên nhận (`NAP VI MOMO`), hoặc ngược lại (`Nạp tiền từ Vietcombank`)
- mô tả có tên chủ tài khoản — người dùng nhập một lần khi cài đặt
- cả hai bên có giờ và cách nhau vài phút

**Luật mâu thuẫn** (loại hẳn ứng viên):
- bên chuyển ghi `NAP VI MOMO` mà bên nhận là Techcombank
- khoản hoàn tiền không bao giờ được làm bên nhận

Luật mâu thuẫn quan trọng ngang bằng chứng: ngày 04/02/2026 có hai khoản 1,5 triệu rời Vietcombank, một sang MoMo, một sang Techcombank, cùng số tiền cùng ngày. Không có luật này thì hai cặp có thể bị ghép chéo.

### 5. Hai tầng, và tầng cần xác nhận vẫn tính là chi tiêu

**Chọn.** Cặp có ít nhất một bằng chứng mạnh → tầng `auto`, bị loại khỏi thống kê thu chi. Cặp chỉ khớp tiền và thời gian → tầng `review`, vẫn tính là chi tiêu cho tới khi người dùng xác nhận.

**Vì sao.** Khi không chắc thì không tự ý xoá tiền khỏi báo cáo. Báo chi tiêu cao hơn thực tế một chút rồi hỏi lại thì an toàn hơn giấu đi một khoản chi thật.

Tầng được quyết định bằng **logic có hay không có bằng chứng**, không bằng một ngưỡng điểm. Điểm số chỉ dùng để xếp hạng khi ghép. Lý do: một ngưỡng điểm thì phải chỉnh theo dữ liệu, và chỉnh trên dữ liệu tự tạo là tự lừa mình.

### 6. Ghép tầng chắc chắn trước

**Chọn.** Giải bài toán ghép cho các cặp `auto` trước. Chỉ những giao dịch còn lại mới được xét cho tầng `review`.

**Vì sao.** Ghép tối ưu tối đa hoá tổng điểm. Nếu gộp chung, về lý thuyết nó có thể phá một cặp chắc chắn để tạo ra nhiều cặp yếu có tổng điểm cao hơn. Ghép theo tầng loại bỏ khả năng đó.

### 7. Phát hiện hoà điểm thay vì chọn bừa

**Chuyện đã xảy ra.** Bản đầu tiên cho kết quả 0 ghép nhầm ở cấu hình 3. Soi kỹ thì thấy 3 trong số đó là hoà điểm: giao dịch thật và giao dịch mồi có điểm bằng nhau, và giao dịch thật được chọn chỉ vì đứng trước trong file. Bộ sinh dữ liệu tạo giao dịch mồi sau giao dịch thật 20 phút, nên thứ tự dòng vô tình "tiết lộ" đáp án. Với dữ liệu thật, không có gì đảm bảo điều đó.

**Chọn.** Mọi cặp được chọn giữa các ứng viên ngang điểm đều bị đánh dấu `ambiguous`. Bảng so sánh có cột "Hoà điểm" để con số đẹp không che giấu chỗ ăn may. Giao diện sau này sẽ đưa các lựa chọn ra cho người dùng.

**Bài học.** Con số 100% chưa đủ để tin. Phải hỏi thêm: 100% đó đến từ đâu.

### 8. Mỗi cặp kèm lời giải thích

**Chọn.** Mỗi cặp có cột `evidence` viết bằng lời, ví dụ: `khớp số tiền · cùng ngày · bên chuyển nhắc tới MoMo · bên nhận nhắc tới Vietcombank`.

**Vì sao.** Người dùng phải hiểu vì sao một khoản tiền biến mất khỏi báo cáo chi tiêu của họ. Lời giải thích cũng giúp gỡ lỗi nhanh hơn nhiều so với nhìn một con số điểm.

---

## Vì sao cần unit test, khi dữ liệu mẫu đã đạt 48/48

Đã thử cố tình phá code ở 6 chỗ: bỏ luật mâu thuẫn, mặc định ghép tham lam, cho hoàn tiền làm bên nhận, xoá cả cặp cần xác nhận khỏi chi tiêu, cho bên nhận nhận nhiều hơn, tắt đánh dấu hoà điểm. **Cả 6 lần, dữ liệu mẫu vẫn cho 48/48.** Mỗi lỗi chỉ bị đúng một unit test bắt được. Dữ liệu mẫu chưa chứa đủ tình huống để lộ ra những lỗi này.

## Hạn chế

- **Từ khoá dựa trên mẫu mô tả mô phỏng.** Danh sách cách gọi tên ngân hàng/ví (`SOURCE_ALIASES`) và dấu hiệu hoàn tiền cần mở rộng khi có sao kê thật.
- **Tên chủ tài khoản do người dùng nhập.** Không nhập thì các cặp Vietcombank → Techcombank rơi xuống tầng cần xác nhận (dòng 3 của bảng).
- **Chưa xử lý chuyển một lần nhận nhiều lần, hoặc ngược lại.**
- **Điểm số đặt tay, không học từ dữ liệu.** Có chủ đích: chưa có dữ liệu thật có nhãn để học, và luật tường minh thì giải thích được.
- **Bộ sinh dùng số tài khoản ngẫu nhiên cho mỗi lần chuyển.** Thực tế số tài khoản của chính người dùng là cố định. Hướng mở rộng: sau vài lần người dùng xác nhận, hệ thống tự ghi nhớ số tài khoản của họ và dùng làm bằng chứng mạnh.
- **"Tiền vào" còn lẫn tiền hoàn.** Việc tách là của bộ phân loại.

## Câu hỏi phỏng vấn có thể gặp

**Sao không dùng machine learning?**
Không có dữ liệu thật có nhãn để học. Quan trọng hơn, đây là quyết định xoá một khoản tiền khỏi báo cáo tài chính của người dùng: phải giải thích được từng quyết định. Luật tường minh kèm lời giải thích làm được điều đó.

**Làm sao biết 48/48 không phải do khớp quá sát dữ liệu tự tạo?**
Không chắc chắn được hoàn toàn, và đó là một rủi ro thật. Có ba cách giảm rủi ro: tầng được quyết định bằng logic có bằng chứng hay không chứ không bằng ngưỡng chỉnh theo dữ liệu; hoà điểm được phát hiện và báo ra thay vì để may rủi quyết định; bảng bật dần tín hiệu cho thấy rõ tín hiệu nào đang gánh kết quả. Bước tiếp theo đúng là thử trên sao kê thật.

**Hai lần nạp ví cùng số tiền, cùng ngày thì sao?**
Nếu cả hai đều có bằng chứng thì cả hai đều là tự chuyển, nên ghép chéo cũng không làm sai tổng chi tiêu. Cặp đó vẫn bị đánh dấu mơ hồ để minh bạch.

**Độ phức tạp?**
Sinh ứng viên bằng phép nối theo ngày nên không phải xét mọi cặp. Hungarian là O(n³) trên số giao dịch có ứng viên — với 12 tháng dữ liệu chỉ vài chục đỉnh.
