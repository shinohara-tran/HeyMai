# Ảnh linh vật Mai (bộ v3, 2026-10)

Mai dạng đầu chibi, nền trong suốt, viền kem 6px, khung vuông 512×512 (`.webp`, khoảng 40KB/ảnh).
Cả bộ dùng chung một khung: tóc cùng bề ngang, mép trên tóc cùng một hàng, đổi tâm trạng không bị nhảy.

**Không sửa tay các file ở đây.** Bản vẽ gốc (PNG ~1,5MB/ảnh, Alice vẽ) để ngoài repo; dựng lại bằng:

    python scripts/build_mascot.py <thư mục ảnh gốc>

Ảnh chỉ có mặt và tay. Đạo cụ (tim, sao, sổ, pháo giấy, chấm than, kính lúp, bóng đèn, vương miện) vẽ bằng SVG
trong `web/src/components/ui.tsx` (`PROPS`), để sau này chuyển động riêng được. Tâm trạng nào dùng mặt nào + đạo cụ nào:
bảng `LOOK` cùng file.

| File | Mặt | Đang dùng cho |
| --- | --- | --- |
| `mac-dinh` | mỉm cười, mắt mở | chào đón (+ tim), hướng dẫn (+ sổ), trang trống; ảnh khuôn cho cả bộ |
| `mac-dinh-chop`, `mac-dinh-mo` | mac-dinh nhắm mắt / hé miệng, trùng khít | chồng lên mac-dinh để chớp mắt, nhép miệng |
| `mac-dinh-nham` | cười híp mắt | thành công (+ sao) |
| `lo-lang` | chau mày lo | nhắc nhở (+ chấm than) |
| `mat-sao` | mắt sao lấp lánh | ăn mừng (+ pháo giấy), đạt mục tiêu (+ vương miện) |
| `xin-loi` | chắp tay xin lỗi | lỗi, mất kết nối |
| `suy-nghi` | chống cằm | đang phân tích (+ kính lúp) |
| `ngac-nhien` | tròn mắt | tìm thấy (+ bóng đèn) |
| `buon-ngu`, `phong-ma`, `om-heo`, `like`, `che-mat`, `ngai-ngung`, `mat-tim` | | xem bảng `LOOK` (hỏi thăm khuya, chuỗi đứt, để dành, tổng kết tốt, giấu số tiền, sửa khoản đoán sai, cảm ơn) |
| `avatar` | Mai vẫy tay trong khung tròn tím (Alice vẽ, `mai-avatar-chao-don-trai.png`), 192×192 | ảnh tròn nhỏ (36–64px) |
| `chao-vay` | cùng ảnh, 480×480 | trang chào |
| `tro-vui`, `tro-lo` | Mai trỏ tay sang trái, cười / gãi đầu lo (Alice vẽ, `mai-tro-*.png`), cao 420 | khối số trang chủ: còn tiền / lỡ tiêu quá |
| `canh-vuon` | cành mai nở, Mai tưới cây (`canh-vuon-mai.png`), 720×242 | thẻ Vườn mai trang chủ |
| `cam-so` | Mai cầm sổ, bong bóng biểu đồ (`mai-cam-so-tai-chinh.png`), cao 420 | trong `khung-vuong`: Báo cáo, cột phải Giao dịch |
| `khung-tron`, `khung-vuong` | khung hoa tím, lòng trong suốt (`frame-*.png`), 360 | `MaiFrame` trong `ui.tsx`: khối đầu trang phụ, lời Mai |

Ảnh ở bảng trên làm sạch chấm mờ ở mép và thu nhỏ bằng script một lần (giữ mảng lớn, bỏ mảng < 0,05% ảnh), không qua `build_mascot.py`.
| `chau-lon`, `chau-no`, `chau-heo` | chậu mai đang lớn / trổ bông / héo, 384×384 | ví tiết kiệm ở thanh trên (Hoàng vẽ; đặt `chau-*.png` vào thư mục ảnh gốc, script tự đưa về cùng cỡ chậu) |

Chớp mắt / nhép miệng: đặt thêm `mac-dinh-chop.png` (nhắm mắt) và `mac-dinh-mo.png` (hé miệng) vào thư mục ảnh gốc. Không cần trùng
khung: script tự canh khớp rồi chỉ lấy vùng mắt / miệng dán lên `mac-dinh` (docs/decisions/13-chuyen-dong.md).
