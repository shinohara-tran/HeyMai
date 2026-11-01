# 04 · Giao diện web

**Trạng thái:** bản đầu chạy được · 11/10/2026
**Gồm:** API FastAPI (`src/vnfin_api/`) + giao diện React (`web/`) · 140 test Python

## Cách làm

```
trình duyệt  ──(file sao kê + quy tắc riêng + tên chủ tài khoản)──▶  POST /api/analyze
                                                                    load → ghép cặp → phân loại → tổng hợp tháng
trình duyệt  ◀──────────(giao dịch, cặp tự chuyển, số liệu tháng)──
```

Bản build của giao diện được chính FastAPI phục vụ, nên chạy một lệnh `python -m vnfin_api` là có cả app.

Sáu màn hình: Tổng quan, Giao dịch, Dạy em một lần, Chuyển giữa các ví, Báo cáo, Cài đặt. Điện thoại dùng thanh điều hướng dưới với nút Tải sao kê ở giữa; từ 1024px trở lên đổi sang thanh bên và bố cục nhiều cột.

## Các quyết định

### 1. Máy chủ không lưu gì

Sao kê có số tài khoản, tên người nhận, số dư. API đọc file trong bộ nhớ, trả kết quả rồi bỏ. Quy tắc riêng và cài đặt nằm trong `localStorage` của trình duyệt và được gửi kèm mỗi lần phân tích. Đổi lại: tải lại trang thì phải tải file lần nữa. Với một công cụ cá nhân, đánh đổi này đáng.

### 2. Tổng hợp số liệu ở Python, không ở trình duyệt

`vnfin.summary.monthly_summary` tính chi tiêu, tiền vào, để dành, tự chuyển, thiết yếu / tuỳ ý, theo danh mục, theo ngày. Giao diện chỉ hiển thị. Cùng một định nghĩa "chi tiêu" cho cả dòng lệnh lẫn web, và có test.

### 3. "Dạy em một lần" gom theo cửa hàng

`suggest_keyword` bỏ tiền tố loại giao dịch ("Thanh Toan Qr", "TT THE 97048017"…) để "Thanh Toan Qr Katinat Saigon Kafe" và "Mua Hang Katinat Saigon Kafe" thành cùng một câu hỏi `KATINAT SAIGON KAFE`. Người dùng sửa được từ khoá trước khi lưu; tắt "ghi nhớ" thì quy tắc chỉ khớp đúng mô tả đó. Quy tắc tải về được dưới dạng `user_rules.csv`, dùng chung với bản dòng lệnh.

### 4. Linh vật chỉ nói điều số liệu chứng minh được

Lời nhắn ở Tổng quan chọn theo số thật: chi ít hơn tháng trước thì khen kèm số tiền chênh, chi nhiều hơn trên 10% thì chỉ ra danh mục tăng nhiều nhất. Các tư thế gắn với tính năng chưa có (vượt ngân sách, giao dịch lặp lại) chưa được dùng.

### 5. Màu

- Sáng / Tối / Theo máy, cộng năm màu chủ đạo. Nền, viền, nền phụ pha từ màu chủ đạo bằng `color-mix`, nên đổi một biến là cả app đổi.
- Mọi cặp chữ / nền đã kiểm tỉ lệ tương phản ≥ 4,5:1, kể cả chữ trắng trên năm màu chủ đạo.
- Biểu đồ dùng bộ màu đã kiểm định cho người mù màu, tách khỏi màu chủ đạo. Biểu đồ vành khuyên chỉ có ba phần (thiết yếu / tuỳ ý / khác) vì mười mấy danh mục không thể có mười mấy màu phân biệt được; danh mục dùng thanh ngang một màu.

## Giới hạn đã biết

- **Thiếu ví thì tính nhầm.** Chỉ tải Vietcombank và MoMo mà không tải Techcombank thì các khoản chuyển sang Techcombank không ghép được cặp và bị tính là "chuyển cho người khác". Đã thử nhận diện bằng tên chủ tài khoản trong mô tả nhưng không an toàn: nhiều ngân hàng ghi sẵn tên người gửi vào nội dung chuyển khoản, nên khoản nào chuyển đi cũng chứa tên chủ. Hiện chỉ nhắc người dùng tải đủ mọi ví.
- Tên hiển thị không có dấu vì sao kê không có dấu.
- Ảnh linh vật là bản tạm cắt từ ảnh mẫu, viền còn lem nhẹ ở chế độ tối.
