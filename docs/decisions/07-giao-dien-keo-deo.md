# 07 · Giao diện "Kẹo dẻo"

**Trạng thái:** xong · 12/10/2026
**Kiểm tra:** 175 test Python · 21 phép kiểm tra phần tính kế hoạch và cành mai (`cd web && npm test`) · chạy lại cả ba hành trình (sao kê, kế hoạch, dữ liệu mẫu) và luồng xác nhận chuyển ví bằng Playwright, điện thoại và máy tính, sáng và tối, không lỗi nào trong console

## Vì sao đổi

Khảo sát người dùng: giao diện cũ "đại trà", "không có dấu ấn", "nhìn như khung chat AI". Nguyên nhân: Mai nói chuyện toàn bằng bong bóng chat, nội dung là các thẻ trắng bo tròn giống nhau trên nền tím nhạt, màu tím chủ đạo trùng tông nhiều app AI.

## Đã thử những gì

| Hướng | Kết quả |
| --- | --- |
| 3 mockup của Alice: viền đen đổ bóng cứng, tạp chí, lai | Đều giữ nguyên bộ khung dashboard cũ, chỉ đổi màu. Chưa đưa "hôm nay còn tiêu được" lên trước |
| Vở ô ly: lịch bóc, phong bì, biên lai, nét chữ tay | Bỏ: cảm giác học thuật, ghi chép giấy; người trẻ và người nước ngoài không thấy thân |
| Sticker: mọi thứ là sticker bóc dán, hơi nghiêng | Không chọn: vui nhưng dễ rối ở màn nhiều chữ |
| **Kẹo dẻo** | **Chọn:** ưng mắt mà không lố |

Bản vẽ cả ba hướng nằm trên canvas "HeyMai hướng giao diện".

## Quy tắc của Kẹo dẻo

- **Mọi bề mặt là một viên kẹo:** viền trong 2px màu `--edge` cộng đáy đậm 6px màu `--shade` (`--candy` trong `styles.css`). Nút bấm xuống thì lún 3px. Không dùng bóng mờ xám dưới thẻ.
- **Màu có việc riêng:**
  - Màu chủ đạo (5 màu người dùng chọn) cho thẻ chính "Hôm nay còn tiêu được" và trạng thái đang chọn.
  - Vàng hoa mai `#FFC93C` chỉ cho hành động chính: nút "Ghi khoản chi", nút + ở giữa thanh điều hướng. Chữ trên nền vàng luôn màu mực `#2A1F4A`, vì vàng trên nền trắng chỉ đạt 1,5:1.
  - Mỗi túi tiền có tông riêng cho biểu tượng và thanh thạch, luôn đi kèm tên túi.
- **Chữ:** Nunito (tròn, có tiếng Việt) cho nội dung, Baloo 2 cho số tiền và tiêu đề.
- **Mai không nói bằng bong bóng chat ở trang chính:** Mai thò đầu ra khỏi góc thẻ chính, lời nhắn nằm ngay trong thẻ.
- **Tên gọi theo việc người dùng làm:** "Hôm nay" thay "Tổng quan", "Túi tiền" thay "Kế hoạch".
- **Chế độ tối:** cùng cấu trúc kẹo, nền tím đêm `#120E22`, đáy kẹo gần đen. Vàng giữ nguyên.

## Cành mai tuần này

Mỗi ngày từ thứ hai tới chủ nhật là một bông:

| Trạng thái | Khi nào |
| --- | --- |
| Nở | Có ghi chép (giao dịch, khoản ghi tay) hoặc đã chốt sổ hôm đó, và tiêu linh hoạt không quá mức của chính ngày đó |
| Nụ | Có ghi chép nhưng tiêu quá mức. Màu xanh lá, không héo, không đỏ |
| Trống | Không ghi gì hôm đó, hoặc trước ngày lập kế hoạch. Không biết thì không phán xét |
| Hôm nay | Chỉ nở sau khi chốt sổ buổi tối mà vẫn trong mức |

Chuỗi trên đầu trang là số ngày nở liền nhau tính tới hôm qua (hoặc hôm nay nếu đã nở). Chuỗi bằng 0 thì ẩn. Mức của từng ngày tính lại đúng như "hôm nay còn tiêu được" của ngày đó (`dayBloom` trong `planMath.ts`), nên một ngày tiêu ít làm các ngày sau dễ nở hơn.

Vì sao cần có ghi chép mới nở: với người dùng sao kê, những ngày sau ngày cuối sao kê mà không ghi tay thì app thấy tiêu 0đ. Cho nở cả những ngày đó là khen sai.

## Còn lại

- Các tư thế toàn thân của Mai (màn chào, khi trống, khi buồn) vẫn là bản tạm có kẹp bướm. Đợi bộ ảnh toàn thân mới có kẹp hoa mai.
- Chưa có màn xem lại cành mai các tuần trước, chưa có phần thưởng khi đủ 7 bông.
