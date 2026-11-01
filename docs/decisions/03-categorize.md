# 03 · Phân loại danh mục

**Trạng thái:** xong · 10/10/2026
**Kết quả:** dev 100% · test **77,5%** theo số giao dịch, **96,0% theo số tiền** · khi đã quyết thì đúng **97,3%** · 119 test

## Cách làm

Một bảng luật từ khoá trong `src/vnfin/data/category_rules.csv`, chia ba mức ưu tiên:

| Mức | Loại luật | Ví dụ | Số luật |
| --- | --- | --- | --- |
| 1 | Cửa hàng / dịch vụ cụ thể, chỉ lấy những gì thấy ở 9 tháng đầu | `HIGHLANDS COFFEE` → Ăn uống | 35 |
| 2 | Từ khoá theo nghĩa, để đoán cả cửa hàng chưa từng gặp | `NHA THUOC` → Sức khoẻ | 76 |
| 3 | Loại giao dịch | `CHUYEN TIEN` → Chuyển cho người khác | 4 |

Với mỗi giao dịch: lấy mọi luật khớp, bỏ luật ngược chiều tiền, chọn luật có mức ưu tiên cao nhất; cùng mức thì từ khoá dài hơn thắng. **Luật riêng của người dùng** (`user_rules.csv`) đứng trên tất cả. Không luật nào khớp thì để "chưa rõ".

Mỗi giao dịch ghi lại từ khoá đã khớp (cột `category_match`) để người dùng thấy vì sao.

## Kết quả

| Chỉ số | Dev (9 tháng đầu) | Test (3 tháng cuối) |
| --- | --- | --- |
| Đúng | 100% | 77,5% |
| Đúng theo số tiền | 100% | 96,0% |
| Xếp "chưa rõ" | 0% | 20,3% |
| Đúng khi đã quyết | 100% | 97,3% |
| Mốc: luôn đoán danh mục phổ biến nhất | 28,4% | 25,4% |
| Mốc: học thuộc tên cửa hàng ở 9 tháng đầu | 100% | 69,6% |

Tập test chỉ chạy **một lần**, luật không được chỉnh theo kết quả đó.

### Đọc kết quả

- **Khi đã quyết thì gần như luôn đúng:** chỉ 3 trên 110 giao dịch được quyết bị sai. Phần thua điểm gần như toàn là "chưa rõ", không phải đoán sai.
- **96% số tiền được xếp đúng** dù chỉ 77,5% số giao dịch. Những gì chưa rõ là quán xá nhỏ: ly trà sữa, tô phở, chứ không phải tiền nhà hay hoá đơn.
- **Cửa hàng mới mà tên không chứa từ chỉ nghĩa thì không cách nào đoán từ chữ.** "KATINAT", "TOCO TOCO", "HASAKI" không có chữ nào cho biết đó là quán cà phê, quán trà sữa hay shop mỹ phẩm. Muốn đoán được phải có cơ sở dữ liệu cửa hàng từ bên ngoài, hoặc người dùng dạy một lần. Project chọn cách thứ hai: `build_transactions.py` liệt kê những mô tả chưa rõ xuất hiện nhiều nhất, người dùng thêm vào `user_rules.csv`, từ tháng sau tự xếp đúng.
- **3 giao dịch sai đều cùng một kiểu:** một cửa hàng giao đồ ăn có tên bắt đầu bằng tên hãng xe công nghệ. Luật cửa hàng cụ thể (mức 1) thắng luật từ khoá theo nghĩa (mức 2). Đây là giới hạn của việc ưu tiên theo mức: luật cụ thể không biết mình chỉ khớp một phần tên.

## Các quyết định

### 1. Bảng luật chứ không phải mô hình học máy

Dữ liệu huấn luyện chỉ có khoảng 30 cửa hàng mô phỏng. Một mô hình học trên đó sẽ không tổng quát hoá được sang quán xá thật. Bảng luật thì đọc được, sửa được bằng tay, và giải thích được từng quyết định. Khi có sao kê thật đủ nhiều, đáng thử lại học máy.

### 2. Để "chưa rõ" thay vì đoán

Người dùng tin vào con số trên màn hình. Xếp nhầm một khoản vào "Ăn uống" làm sai cả báo cáo mà không ai biết; để "chưa rõ" thì người dùng thấy ngay và sửa được. Kết quả xác nhận lựa chọn này: đúng 97,3% khi đã quyết.

### 3. Lọc theo chiều tiền trước khi chọn luật

"HOAN TIEN MUA HANG CIRCLE K" khớp cả `HOAN TIEN` lẫn `CIRCLE K`. Vì đây là tiền vào, luật Ăn uống (chỉ áp cho tiền ra) bị loại trước, nên ra Hoàn tiền. Chiều tiền lấy từ nhóm của danh mục trong `taxonomy.csv`, không phải khai báo lại trong bảng luật.

### 4. Luật riêng của người dùng là tầng cao nhất

Đây là cách thực tế duy nhất để xử lý cửa hàng mà tên không nói gì về nó. Luật riêng nằm trong `data/private/user_rules.csv`, cùng chỗ với sao kê thật, không lên Git.

## Về độ tin cậy của điểm test

Danh sách cửa hàng mới ở 3 tháng cuối là do chính người viết bộ phân loại tạo ra. Tên cửa hàng không được chép vào luật, và có test chặn việc đó (`test_khong_ten_cua_hang_nao_cua_3_thang_cuoi_nam_trong_luat_hay_code`). Nhưng việc chọn những từ khoá chung như `MART`, `TAXI`, `NHA SACH` vẫn có thể bị ảnh hưởng một phần. **Điểm test 77,5% nên được coi là hơi lạc quan.** Bài kiểm tra thật là sao kê thật.
