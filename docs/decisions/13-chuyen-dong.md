# 13 · Chuyển động: Mai sống động, chuyển trang, hộp thoại, số lăn

**Trạng thái:** xong · 21/10/2026
**Dựa trên:** báo cáo tìm hiểu "Chuyển động giao diện HeyMai" (công nghệ web 2026, chuyển động trong app tài chính / thói quen, cách làm linh vật động từ ảnh vẽ)

## Nguyên tắc

- **Không thêm thư viện.** CSS + Web Animations API + View Transitions là đủ (0 kB). Thư viện chỉ đáng khi cần kéo thả theo vật lý hay hoạt cảnh phức tạp.
- **Chỉ đổi `transform` / `opacity`** để mượt trên điện thoại tầm trung.
- **Thời lượng** theo NN/g và Material 3: phản hồi chạm ~100ms, hộp thoại 200–320ms, tối đa ~400ms (trừ Mai và hoa). Vào thì chậm dần (`cubic-bezier(0.05, 0.7, 0.1, 1)`), ra nhanh hơn vào (`cubic-bezier(0.3, 0, 0.8, 0.15)`).
- **Ăn mừng thói quen, không bao giờ ăn mừng việc tiêu tiền** (bài học Robinhood 2021). Mưa cánh mai chỉ ở mốc chuỗi 7 / 30 / 100 / 365 ngày. Lỡ tiêu quá thì Mai cúi nhẹ, không lắc, không chớp đỏ.
- **WCAG 2.2.2:** mọi chuyển động tự chạy xong trong dưới 5 giây (Mai nhún 2 lần, chớp mắt 3 lần trong 4,8 giây, đạo cụ chạy 1–2 lần, hoa hôm nay "thở" 2 lần). Riêng Mai lúc đang tải dữ liệu nhún liên tục (đang có việc chạy).
- **"Giảm chuyển động" của máy** (Android: Cài đặt → Hỗ trợ tiếp cận → Xoá hiệu ứng động): CSS tắt hết; chuyển trang đổi ngay, hộp thoại đóng ngay, số không lăn, không mưa cánh mai (`src/motion.ts` tự kiểm tra).

## Làm gì, ở đâu

| Chỗ | Chuyển động | Code |
| --- | --- | --- |
| Đổi trang | trang cũ mờ đi 160ms, trang mới trồi lên 260ms (View Transitions, mọi trình duyệt chính từ 10/2025; không có thì đổi ngay) | `withTransition` trong `motion.ts`, gọi ở `navigate` và nút Back |
| Hôm nay | thẻ hiện lần lượt cách nhau 40ms | `.home-main > *` |
| Số "còn tiêu được" | lăn từ số cũ sang số mới ~600ms khi số đổi (ghi chi, chốt sổ); mở app thì đứng yên; trình đọc màn hình đọc ngay số cuối | `useCountUp`, `BigMoney` |
| Hộp thoại | điện thoại: trượt lên từ đáy; đóng: trượt xuống 200ms rồi mới `close()` (Safari, Firefox chưa làm được bằng CSS); vuốt thanh tiêu đề xuống quá 1/3 hoặc nhanh hơn 450px/s là đóng, không thì bật về; Esc cũng trượt | `Sheet` trong `ui.tsx` |
| Thanh túi tiền | chạy dần từ trái | `.seg-bar`, `.jelly` |
| Cành mai tuần | chốt sổ xong thì nụ bung thành hoa; ngày lỡ tiêu thì đung đưa nhẹ (hai cánh rơi đã vẽ sẵn) | `WeekBranch` |
| Mốc chuỗi | mưa cánh mai 1,6 giây trên một `<canvas>` | `petalRain` |
| Mai | vừa hiện / đổi tâm trạng: nảy nhẹ; chớp mắt 3 lần (~125ms mỗi lần); đang nói (chào, hướng dẫn): hé miệng xen kẽ 1,4 giây; vui (ăn mừng, đạt mục tiêu, "like", cảm ơn): nhảy; lo (lỡ tiêu): cúi | `Mascot`, `.mascot-body` |
| Đạo cụ | tim đập, sao lấp lánh, pháo giấy bay ra, chấm than lắc, kính lúp quét, bóng đèn sáng, vương miện rơi xuống, giọt mồ hôi chảy, chữ z bay lên | `.prop-*` |
| Thông báo | Mai trong thông báo nảy một cái | `.toast img` |

## Chớp mắt và nói khi ảnh không trùng khung

Công cụ vẽ của Alice lần nào cũng vẽ lại cả ảnh: hai ảnh nhắm mắt / hé miệng gửi lại lần 2 vẫn to hơn `mac-dinh` ~6% và lệch vài px, tóc khác ở khắp đường bao. `scripts/build_mascot.py`:

1. Canh khớp từng ảnh vào `mac-dinh` (dò tỉ lệ 0,88–1,08 và dịch ±48px, so vùng da mặt, bỏ mắt và miệng; dò trên ảnh thu nhỏ 4 lần cho nhanh).
2. Chớp mắt: tách đúng hai cụm mắt trên `mac-dinh` (tròng tím, lòng trắng, mi) rồi chỉ lấy vùng đó từ ảnh nhắm mắt, mép hoà mềm. Nói: lấy vùng miệng (hình bầu dục). Phần còn lại giữ nguyên `mac-dinh`, nên đường viền ngoài trùng khít.
3. App xếp chồng `mac-dinh-chop` / `mac-dinh-mo` lên `mac-dinh`, bật tắt bằng `opacity` (ảnh đã nằm sẵn trong trang, không nháy trắng). Chỉ mặt `mac-dinh` có hai khung này, đỡ tốn bộ nhớ (mỗi ảnh 512×512 giải nén ~1MB).

Ở cỡ hiển thị trong app (44–180px) và trong ~125ms mỗi lần chớp, không thấy đường ghép. Phóng to thì mép trên mắt phải còn hơi khác lọn mái.

## Biểu cảm mới gắn vào đâu

`buon-ngu` + chữ z: hỏi thăm buổi tối sau 22 giờ · `phong-ma`: chuỗi vừa đứt, mời chốt bù · `om-heo`: bước để dành khi lập kế hoạch · `suy-nghi`: thử trước khi mua (không căng) · `like`: tổng kết tháng trong kế hoạch · `che-mat`: bật "giấu số tiền" trong ảnh tổng kết · `ngai-ngung` + mồ hôi: sửa một khoản em đã đoán · `mat-tim` + tim: cảm ơn khi dạy em khoản chưa rõ · `xin-loi`: mất kết nối máy chủ.

## Chưa làm, vì sao

- **Công tắc "Mai đứng yên"** (báo cáo gợi ý cho WCAG 2.2.2): chưa cần vì không chuyển động nào tự chạy quá 5 giây. Nếu sau này thêm vòng lặp dài thì làm.
- **Rive / Live2D:** cần vẽ lại Mai thành các lớp để dựng khung xương; runtime Rive ~222KB và phải trả phí. Để sau nếu muốn Mai cử động nhiều.
- **Nhép miệng theo từng chữ** (kiểu Duolingo): cần nhiều hình miệng và rig; hiện chỉ hé / khép.
- **Chuyển cảnh riêng cho từng phần tử** (`view-transition-name` cho khối màu đầu trang): có thể làm thêm; giờ cả trang mờ / trồi.
