# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Người trẻ Việt Nam, gồm hai nhóm thiết kế chung:
- sinh viên và người mới đi làm (18–25 tuổi), thu nhập nhỏ, hay hụt tiền cuối tháng;
- dân văn phòng 25–35 tuổi, lương ổn định, nhiều ví và tài khoản, có khoản cố định (nhà, trả góp, điện nước, gói dịch vụ).

Việc họ cần làm: biết tiền đi đâu, và mỗi ngày biết mình còn tiêu được bao nhiêu mà không phải tự cộng trừ.

Dùng ngang nhau trên điện thoại và máy tính: ghi nhanh, chốt sổ trên điện thoại; tải sao kê, xem báo cáo trên máy tính.

## Product Purpose

HeyMai (gói mã `vnfin`, `vnfin_api`) đọc sao kê ngân hàng và ví điện tử, gộp về một bảng giao dịch, loại tiền tự chuyển giữa các ví, xếp danh mục, tìm khoản định kỳ và báo đổi giá. Sau đó giúp lập kế hoạch tháng và mỗi ngày trả lời một câu: "hôm nay còn tiêu được bao nhiêu".

Mục tiêu 6 tháng: làm portfolio xin việc Data Analyst / fintech trước (có link demo, case study), rồi mở dần cho người dùng thật dùng thử.

## Positioning

- Không xin mật khẩu ngân hàng, không liên kết tài khoản: đọc file sao kê người dùng tự tải.
- Không đếm lố tiền tự chuyển giữa các ví (ghép cặp tối ưu; không loại thì chi tiêu bị đếm lố khoảng 45% trên dữ liệu mẫu).
- "Không trách phạt": tiêu lố vẫn giữ chuỗi, đưa cách chỉnh thay vì cảnh báo đỏ.
- Thương hiệu Việt: linh vật Mai, xưng hô chọn được (anh / chị / bạn), bông mai kể trạng thái từng ngày.

Chưa đúng, không được quảng bá: "dữ liệu không rời máy". Hiện sao kê vẫn gửi lên máy chủ để đọc (máy chủ không lưu).

## Operating Context

- Vòng lặp hằng ngày: xem "còn tiêu được", ghi nhanh (gõ tắt `50k`, `1tr5`), buổi tối chốt sổ, giữ chuỗi.
- Định kỳ: tải sao kê mới (MB Bank .xlsx là định dạng thật duy nhất đã đọc được), dạy app các khoản chưa rõ.
- Đầu tháng: lập kế hoạch (thu nhập, khoản cố định, để dành, chia túi).
- Nhắc chốt sổ qua lịch điện thoại (.ics / Google Calendar), không có máy chủ đẩy thông báo.

## Capabilities and Constraints

- Web app: FastAPI (không cơ sở dữ liệu, không lưu trạng thái) + React/Vite. Dữ liệu người dùng nằm trong trình duyệt (localStorage, IndexedDB).
- Không có tài khoản đăng nhập. Đã chốt hướng làm trước: **nhiều hồ sơ trên cùng máy, không đăng nhập**; đăng nhập thật có mã hoá đầu-cuối để sau, khi mở cho người dùng.
- "Đổi tài khoản" trong giao diện gồm hai việc: đổi ví đang xem (Tất cả / từng ngân hàng / ví / ghi tay) và đổi hồ sơ.
- Thuật ngữ: Hôm nay, Túi tiền, Giao dịch, Dạy em, Chuyển giữa ví, Báo cáo, Chốt sổ, Hạt mai, Vườn mai, Khoản cố định, Khoản định kỳ.
- Đã có (17/10): nhiều hồ sơ trên một máy, xem theo ví, PWA (mở được khi mất mạng), danh mục rút tiền mặt và phí ngân hàng.
- Chưa quyết: chạy phần đọc sao kê ngay trong trình duyệt.

## Brand Commitments

- Tên HeyMai, khẩu hiệu "Tiền đi đâu, Mai kể bạn nghe." Logo v1.1 (`web/public/brand/`).
- Linh vật Mai: cô gái chibi, sticker 11 tâm trạng v3.1 (`web/public/mascot/`). Không cho Mai mắng hay trách người dùng.
- Bông mai: 5 cánh vàng, nhuỵ hồng. Bốn trạng thái ngày: nụ = chưa ghi, nở = trong mức, rơi hai cánh = lỡ vượt (vẫn giữ chuỗi), nét đứt = hôm nay chờ chốt sổ. Không hoa héo, xám, đỏ.
- Giọng: ấm, gần gũi, khích lệ; Mai xưng "em".
- Alice (đồng thiết kế) đã giao quyền quyết giao diện cho Fiona (AI). Bộ UI Art Kit v1.1 của Alice là tài liệu tham khảo.

## Evidence on Hand

- Kết quả đo trên dữ liệu mô phỏng tự sinh: parser 691/691, ghép cặp 48/48, định kỳ 11/11, phân loại 77,5% theo giao dịch.
- Một sao kê thật MB Bank (239/239 giao dịch, số dư khớp), chỉ nằm ở `data/private/`, không bao giờ dùng trong demo hay ảnh chụp.
- Chưa có người dùng thật, chưa có lời nhận xét hay số liệu người dùng: không được bịa.

## Product Principles

1. Một con số đáng tin: "hôm nay còn tiêu được" phải giải thích được từ các túi tiền.
2. Không trách phạt: chỉ ra cách chỉnh, không làm người dùng thấy có lỗi.
3. Ít việc tay nhất có thể: sao kê, gõ tắt, nhắc qua lịch thay cho nhập liệu dài.
4. Riêng tư thật: chỉ hứa điều đang đúng.

## Accessibility & Inclusion

Tiếng Việt có dấu phải hiển thị đúng ở mọi cỡ chữ. Không dùng màu làm tín hiệu duy nhất cho trạng thái tiền. Tôn trọng chế độ giảm chuyển động. Vùng chạm tối thiểu 44px.
