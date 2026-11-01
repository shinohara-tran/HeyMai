# 10 · Giao diện "Cành mai kể chuyện" (thay "Kẹo dẻo")

**Trạng thái:** xong · 12/10/2026
**Kiểm tra:** 206 test Python · 51 phép kiểm tra phần tính kế hoạch, cành mai, chuỗi (`cd web && npm test`) · build sạch · chạy bằng Playwright mọi trang với dữ liệu mẫu (điện thoại sáng / tối, máy tính), cả ngày tiêu lố, không lỗi nào trong console · font tải đúng 2 họ, có phần dấu tiếng Việt

## Vì sao đổi

Alice và Hoàng thấy "Kẹo dẻo" vẫn còn basic: thẻ nào cũng phồng, cũng bo to, cũng có bóng, nên không có điểm nhấn. Chữ thì có lúc vỡ. Xem 12 app tham khảo xong, cả nhóm chốt hướng B "Cành mai kể chuyện". Bản vẽ: canvas "HeyMai · Cành mai kể chuyện" (8 màn). Sau đó Alice làm bộ UI Art Kit v1.0, Fiona chỉnh thành v1.1 rồi đưa vào app.

## Ba luật

1. **Một màn, một tiêu điểm.** Hôm nay = con số "còn tiêu được" thật to. Giao dịch = số ngày to đứng đầu mỗi nhóm. Báo cáo = một cột được tô (tháng / ngày cao nhất), các cột khác màu cát.
2. **Bông mai kể chuyện,** không làm icon trang trí. Mỗi trạng thái luôn có chữ hoặc số đi kèm.
3. **Phẳng, có một khối nhấn.** Danh sách kẻ dòng, không bọc từng thẻ. Mỗi màn chỉ một khối màu đậm (khối vàng ở Hôm nay).

## Đổi gì trong app

| Phần | Trước (Kẹo dẻo) | Giờ (Cành mai) |
| --- | --- | --- |
| Chữ | Nunito + Baloo 2 | **Be Vietnam Pro** cho giao diện, **Barlow Condensed** cho số tiền lớn và tiêu đề ngắn (theo kit của Alice). Tự chứa bằng @fontsource, nạp cả phần dấu tiếng Việt |
| Thẻ | phồng, viền trong + đáy đậm 6px | phẳng, viền mảnh 1.5px, bo 18px, không bóng |
| Nút chính | tím đặc | **vàng có bóng lệch cứng** (đen mực); nút thường là mực đặc hoặc viền mực; bo 8px |
| Thẻ "Hôm nay còn tiêu được" | tím, Mai thò đầu | **khối vàng**, số to "334" + ".000đ" nhỏ dịu; **nét cười** ngắn dần khi tiêu; lời Mai ở trong khối; hai nút ghi nhanh nằm luôn trong khối (nút mực, vì vàng không đè lên vàng) |
| Lỡ tiêu quá | thẻ cam cháy | khối **hồng**, "Hôm nay đã tiêu quá", hoa rơi hai cánh, ghi rõ mức từ mai |
| Thanh điều hướng | viên thuốc nổi | thanh phẳng sát đáy, nút + vàng vuông, mục đang mở có gạch vàng; máy tính: thanh bên gọn, vạch vàng bên trái |
| Danh mục | ô màu theo danh mục | ô giấy, nét mực (không tô màu theo danh mục) |
| Ban đêm | tím than | **mực ấm, đèn vàng:** nền #1B1428, số màu kem, quầng vàng sau số, nút chính vàng |
| Màn trống | Mai to | cành mai chỉ có nụ + Mai |

Màu theo vai: kem nền, mực chữ, vàng một khối + nút chính, tím cho chức năng (link, mục đang chọn, điểm dữ liệu nổi bật), hồng cho lỡ tay, oải hương cho lời Mai. Đỏ (mâm xôi) chỉ dùng cho chữ "vượt" và phần vượt của thanh tiến độ, luôn kèm chữ.

## Nghĩa của bông mai (đổi so với 09)

| Ngày | Trước | Giờ |
| --- | --- | --- |
| Có ghi / chốt sổ, trong mức | bông nở | bông nở |
| Lỡ tiêu quá mức | nụ | **bông nở rơi hai cánh** (vẫn giữ chuỗi, không héo, không xám, không đỏ) |
| Chưa ghi gì | để trống | **nụ** (chưa nở, không phán xét) |
| Hôm nay chưa chốt | bông nét đứt | bông nét đứt |

Lý do: "nụ" nghĩa là "chưa nở" thì hợp với ngày chưa có gì hơn là ngày lỡ tay; ngày lỡ tay vẫn là ngày có chăm sóc nên hoa vẫn nở. Trong code, trạng thái `bud` đổi tên thành `over` (`planMath.ts`).

## Bộ kit của Alice: dùng gì, chỉnh gì

Dùng: cặp font, token màu và bo góc, nút vàng bóng lệch cứng, bộ lọc nền mực, gạch chân vàng cho tab, số ngày to, thanh tiến độ tím mảnh, nét cành mai.

Chỉnh thành kit v1.1 (chi tiết trong README của kit): hoa về đúng màu logo (bản cũ xen cánh hồng / tím), thêm 4 trạng thái bông mai, sửa ô vuông lỗi chữ trong bảng xem trước, render lại bằng đúng font, sửa "Tiến vào" → "Tiền vào", icon dùng `currentColor`.

Không dùng bộ icon của Alice trong app: bộ có 24 icon, app cần khoảng 60, trộn hai bộ icon là phạm luật "một bộ nét" của chính kit. App giữ Lucide (cùng kiểu nét tròn); icon của Alice để dùng cho ảnh truyền thông.

## Hai điều về font cần nhớ

- Be Vietnam Pro bản Google Fonts **không có số cùng độ rộng**, nên số tiền trong danh sách dùng Barlow Condensed để thẳng cột.
- Barlow Condensed **không có ký tự ₫**: app viết "đ" thường nên không sao. Hai font cũng không có "→" và "✓": chỗ nào cần thì dùng icon.
