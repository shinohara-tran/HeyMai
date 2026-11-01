# 01 · Parser ba định dạng sao kê

**Trạng thái:** xong · 10/10/2026
**Kết quả:** 691/691 giao dịch khớp đáp án · đối chiếu số dư Vietcombank 170/170 dòng · 55 test
*(Số liệu theo bộ dữ liệu v3, cập nhật khi thêm danh mục ở bước 3.)*

## Kết quả đo

| Kiểm tra | Kết quả |
| --- | --- |
| Giao dịch tìm thấy so với đáp án | 691 / 691 |
| Sai số tiền / sai chiều / sai ngày | 0 / 0 / 0 |
| Đối chiếu số dư Vietcombank (có khử trùng) | 170 / 170 dòng |
| Đối chiếu số dư Vietcombank (không khử trùng) | 51 / 173 dòng — một dòng lương trùng làm lệch 122 dòng phía sau |
| Chạy được trên | pandas 2.2 và pandas 3.0 |

Chạy lại: `python scripts/evaluate_parser.py` và `python scripts/reconcile_vcb.py --no-dedup`.

---

## Các quyết định

### 1. Dấu phân cách nghìn khai báo theo từng nguồn, không tự đoán

**Vấn đề.** `1.500` là một nghìn năm trăm đồng theo cách viết Việt Nam, nhưng là một phẩy năm theo cách viết tiếng Anh. Vietcombank dùng dấu chấm, Techcombank và MoMo dùng dấu phẩy.

**Chọn.** Mỗi parser truyền dấu phân cách của nguồn mình vào `parse_vnd(..., thousands=".")`. Hàm còn kiểm tra đúng nhóm 3 chữ số, nên `1.50` bị từ chối thay vì đọc thành 150.

**Vì sao.** Đoán sai thì số tiền lệch nghìn lần mà không có lỗi nào được báo. Truyền nhầm dấu phân cách thì hàm nổ lỗi, không trả về con số sai.

**Test:** `test_truyen_nham_dau_phan_cach_thi_bao_loi_chu_khong_tra_so_sai`

### 2. Định dạng ngày khai báo cứng, không để pandas tự đoán

**Vấn đề.** pandas mặc định đọc tháng trước ngày. `05/10/2025` thành ngày 10 tháng 5. Ngày từ 13 trở đi thì pandas báo lỗi, nhưng ngày 1 đến 12 thì bị đảo **ngầm** — dữ liệu sai đúng một nửa mà không có lỗi nào hiện ra. Đây là kiểu lỗi nguy hiểm nhất: không phải sai hết, mà sai một phần và trông như đúng.

**Chọn.** Mỗi parser ghi rõ định dạng (`%d/%m/%Y`, `%Y-%m-%d %H:%M:%S`, `%d-%m-%Y %H:%M`). Ngày nào không khớp thì dừng và báo đúng dòng.

**Test:** `test_vcb_doc_ngay_truoc_thang`. Khi cố tình đổi sang `%m/%d/%Y`, 6 test đỏ.

### 3. Thiếu giờ thì đánh dấu `has_time = False`, không bịa ra giờ

**Vấn đề.** Sao kê Vietcombank chỉ có ngày. Pandas sẽ điền 00:00.

**Chọn.** Giữ 00:00 nhưng thêm cột `has_time` để mọi mô-đun phía sau biết 00:00 đó là giả.

**Vì sao.** Mô-đun ghép cặp tự chuyển tiền sẽ so thời gian giữa hai đầu. Không có cờ này, nó sẽ tưởng mọi khoản chuyển từ Vietcombank đều xảy ra lúc nửa đêm và ghép sai hàng loạt. Thứ tự giao dịch trong ngày của Vietcombank vẫn giữ được nhờ cột `row_no`.

### 4. Khử trùng theo mã tham chiếu, không theo nội dung

**Vấn đề.** Dòng trùng xuất hiện khi xuất sao kê chồng kỳ (tháng 1–6 và tháng 5–12). Cách hay gặp là khử theo bộ (ngày, số tiền, mô tả).

**Chọn.** Khử theo `txn_id = nguồn:mã tham chiếu`. Thêm kiểm tra: cùng mã mà nội dung khác nhau thì báo lỗi `DataIntegrityError`, không chọn bừa một bản. Parser từ chối dòng thiếu mã tham chiếu, vì không có mã thì không khử trùng an toàn được.

**Vì sao.** Hai ly cà phê cùng quán, cùng giá, cùng ngày là hai giao dịch thật có nội dung giống hệt nhau. Khử theo nội dung sẽ xoá mất một ly.

**Lưu ý.** Dữ liệu mẫu không có cặp nào trùng nội dung, nên test tích hợp không bắt được lỗi này. Khi cố tình đổi sang khử theo nội dung, chỉ đúng một test đỏ: `test_hai_giao_dich_noi_dung_giong_het_nhung_khac_ma_thi_giu_ca_hai`. Test đó tồn tại vì lý do này.

### 5. Gặp dữ liệu lạ thì dừng và chỉ đúng dòng, không bỏ qua

**Chọn.** Mọi lỗi định dạng đều nêu tên nguồn, số dòng (đếm như khi mở file, dòng 1 là tiêu đề) và cột. Ví dụ: `Vietcombank: dòng 4, cột 'So tien': số tiền '3.0.00' không đúng định dạng nhóm 3 chữ số`.

**Vì sao.** Với dữ liệu tài chính, một dòng bị bỏ qua lặng lẽ là một con số tổng sai mà không ai biết. Thà người dùng thấy lỗi còn hơn tin vào một báo cáo sai.

### 6. Parser giữ nguyên mô tả gốc

**Chọn.** Chỉ cắt khoảng trắng hai đầu. Không bỏ dấu, không đổi chữ hoa thường, không xoá mã thẻ.

**Vì sao.** Làm sạch mô tả là việc của bộ phân loại, và cách làm sạch phụ thuộc vào mục đích. Mô tả gốc còn cần để hiển thị cho người dùng khi họ bấm xem chi tiết một khoản chi.

### 7. MoMo: bỏ giao dịch thất bại, bắt buộc số tiền có dấu

**Chọn.** Dòng có trạng thái khác "Thành công" bị bỏ và được đếm trong báo cáo (`rows_skipped`). Số tiền thiếu dấu `+`/`-` thì báo lỗi.

**Vì sao.** Giao dịch thất bại không làm tiền dịch chuyển. MoMo không có cột chiều giao dịch riêng, dấu là thông tin duy nhất — thiếu dấu thì không biết tiền vào hay ra.

### 8. Đối chiếu số dư là phép thử chính

**Chọn.** Cộng dồn từng giao dịch từ số dư đầu kỳ, so với cột số dư Vietcombank ghi sau mỗi dòng.

**Vì sao.** Đọc sai **một** số tiền là mọi dòng từ đó trở đi đều lệch. Đây là phép thử mạnh hơn bất kỳ test nào tự viết.

**Nó đã bắt được gì.** Ngay khi viết, phép đối chiếu đã bắt hai lỗi trong chính bộ sinh dữ liệu:

1. Dòng trùng ở Vietcombank bị cộng vào cột số dư như một giao dịch mới. Sao kê thật không như vậy: dòng trùng do xuất chồng kỳ giống hệt dòng gốc, kể cả số dư.
2. Sửa xong lỗi 1 thì lộ ra lỗi lớn hơn: hai dòng lương bị trùng đã che giấu việc người dùng mô phỏng tiêu lố 20 triệu một năm, khiến tài khoản Vietcombank âm — điều không thể xảy ra với tài khoản thanh toán thường. Đã chỉnh lại lương và tiền nhà, và thêm chốt chặn: bộ sinh dừng lại nếu số dư âm.

---

## Câu hỏi phỏng vấn có thể gặp

**Sao không dùng `pd.to_datetime(dayfirst=True)` cho gọn?**
`dayfirst` chỉ là gợi ý cho pandas. Định dạng ghi cứng vừa chặt chẽ hơn, vừa báo lỗi rõ ràng khi ngân hàng đổi định dạng file, thay vì đọc ra một thứ khác mà vẫn chạy.

**Ngân hàng đổi định dạng file thì sao?**
Khâu nhận diện không khớp, hệ thống báo lỗi kèm danh sách cột đang có trong file. Hỗ trợ định dạng mới là thêm một lớp parser, không sửa phần phân tích phía sau, vì mọi thứ phía sau chỉ đọc schema chuẩn.

**Sao không làm một parser chung cấu hình bằng file YAML?**
Ba nguồn khác nhau ở logic chứ không chỉ ở tên cột: Techcombank tách hai cột ghi nợ/ghi có, MoMo cần lọc trạng thái và đọc dấu. File cấu hình sẽ phải chứa luôn logic, lúc đó khó đọc hơn code. Với ba nguồn, mỗi nguồn một lớp là đơn giản nhất. Khi lên khoảng mười nguồn thì đáng cân nhắc lại.

**Dữ liệu này là thật hay tự tạo?**
Tự tạo, vì sao kê thật chứa số tài khoản và số dư, không thể công khai. Bộ sinh mô phỏng đúng ba định dạng xuất file thật và gài sẵn các trường hợp khó. Đáp án nằm riêng trong `_ground_truth.csv`, chỉ dùng để chấm điểm.
