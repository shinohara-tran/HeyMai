# 09 · Chống quên: chuỗi chốt sổ, hạt mai, nhắc qua lịch

**Trạng thái:** xong · 12/10/2026
**Kiểm tra:** 51 phép kiểm tra phần web (16 phép mới cho chuỗi và file lịch) · chạy thử luồng đứt chuỗi → chốt bù → chốt sổ trên trình duyệt

## Bài toán

Người dùng lười hoặc quên: không ghi thu chi, không mở app, rồi bỏ hẳn. Cách tự nhiên nhất là để app tự lấy giao dịch từ ngân hàng. Cách đó chưa làm được, lý do ở mục cuối. Nên bài toán đổi thành: **làm sao để người dùng nhìn tiền của mình mỗi ngày, mà việc đó tốn ít công nhất.**

## Ý chính: chuỗi đo thói quen nhìn tiền, không đo chuyện tiêu trong mức

Trước đây chuỗi trên trang chủ đếm những ngày "bông nở", tức là có ghi chép **và** tiêu trong mức. Lỡ tiêu lố một hôm là mất chuỗi. Như vậy là phạt người dùng đúng lúc họ cần app nhất.

Nghiên cứu về chuỗi ủng hộ cách tách này:

- Duolingo: người học giữ được chuỗi 7 ngày thì khả năng học hết khoá cao gấp **3,6 lần**. Cho giữ tối đa 2 lần "đóng băng chuỗi" làm số người dùng mỗi ngày tăng 0,38%. [Duolingo Blog]
- Silverman & Barasch (Journal of Consumer Research): **đứt chuỗi làm người ta dễ bỏ luôn**, nhất là khi họ tự trách mình. Tác động này **nhẹ đi khi có cách nối lại chuỗi**. [CU Boulder]

Với app tiền bạc cho sinh viên, cảm giác tự trách còn nặng hơn học ngoại ngữ. Vì vậy:

| | Trước | Bây giờ |
| --- | --- | --- |
| Một ngày giữ chuỗi khi | ghi chép **và** tiêu trong mức | chốt sổ (bấm "Đủ rồi"), **hoặc** ghi một khoản trong ngày, **hoặc** chốt bù |
| Tiêu lố | mất chuỗi | vẫn giữ chuỗi, hoa vẫn nở nhưng rơi hai cánh (trước 12/10 là nụ, xem quyết định 10) |
| Quên một hôm | mất chuỗi | hạt mai giữ giúp; hết hạt thì 2 ngày để chốt bù |
| Chốt sổ | chỉ từ 17h | lúc nào cũng được ("Chốt sổ ngay"), 17h thì Mai hỏi thăm |

Mỗi ngày chỉ cần chưa tới 10 giây: mở app, nhìn "hôm nay còn tiêu được", bấm "Đủ rồi". **Ghi đủ từng khoản không bắt buộc**: sao kê cuối tháng sẽ bù những ngày quên ghi. Mục đích của thói quen là *nhìn* tiền, không phải làm kế toán.

## Luật chuỗi (`web/src/streak.ts`)

- **Hạt mai:** cứ đủ 7 ngày liền được một hạt, giữ tối đa 2 hạt (giống Duolingo). Ngày quên tự dùng một hạt: chuỗi không đứt, nhưng ngày đó cũng không được cộng.
- **Chốt bù:** hết hạt mà quên thì chuỗi đứt. Trong 2 ngày, người dùng mở lại những ngày lỡ, xem các khoản của ngày đó, ghi thêm nếu thiếu, rồi bấm "Xong" là nối lại được chuỗi cũ. Kể cả khi hôm qua đã bắt đầu chuỗi mới, chốt bù hôm kia vẫn nối được. Bài chốt bù cũng là việc có ích: nó bắt người dùng nhìn lại đúng những ngày bị bỏ sót.
- **Hôm nay chưa chốt** thì chưa tính là quên.
- **Không lưu số đếm nào.** Nhật ký chỉ có danh sách những ngày đã giữ chuỗi (`heymai.streak` trong trình duyệt). Chuỗi, kỷ lục, số hạt, ngày được hạt giữ giúp, ngày có thể chốt bù đều tính lại từ nhật ký mỗi lần, nên không bao giờ lệch.
- **Khi cập nhật**, những ngày đã chốt sổ trước đây được chép sang nhật ký mới, nên không ai mất chuỗi.

## Phần thưởng: vườn mai, không lấy lại

- **Huy hiệu theo kỷ lục:** 7 ngày "Nụ đầu tiên", 30 "Cành mai vàng", 100 "Chậu mai Tết", 365 "Vườn mai cả năm". Đứt chuỗi thì chuỗi về 0, nhưng kỷ lục và huy hiệu vẫn giữ.
- **Cành mai các tuần trước:** mỗi tuần thành một cành, đốt nào nở thì có hoa, lỡ vượt thì hoa rơi cánh, chưa ghi gì thì là nụ (từ quyết định 10). Đây cũng là mục "xem lại cành mai các tuần trước" trong danh sách việc cần làm.
- **Ăn mừng** khi đạt mốc mới hoặc được thêm hạt mai. Theo Duolingo, chỉ riêng hoạt ảnh mốc chuỗi đã tăng 1,7% số người mới còn dùng app sau 7 ngày.
- **Chưa làm:** mở khoá trang phục cho Mai. Cần bộ ảnh Mai mới; móc sẵn ở mốc huy hiệu.

## Nhắc khi không mở app: qua lịch điện thoại

Lý do người dùng quên là họ không mở app, nên nhắc bên trong app không giải quyết được. Các cách nhắc ra ngoài app:

| Cách | Cần gì | Chọn? |
| --- | --- | --- |
| **Sự kiện lặp mỗi ngày trong lịch điện thoại** (file `.ics` hoặc Google Calendar) | Không cần máy chủ. Dữ liệu vẫn chỉ nằm trong trình duyệt | **Làm ngay** |
| Thông báo đẩy của trình duyệt | Đưa app lên mạng, thêm một máy chủ nhỏ **chỉ lưu giờ nhắc và "hôm nay đã chốt chưa"**, không lưu số tiền nào. iPhone phải thêm app ra màn hình chính | Khi deploy |
| Bot Telegram hoặc Zalo (nhắn "50k cà phê" là ghi) | Máy chủ giữ các khoản ghi tay, tức là phải bỏ quyết định "dữ liệu chỉ nằm trong trình duyệt" | Để sau |

Chi tiết file lịch:
- Giờ không gắn múi giờ, nên đi đâu cũng đúng 21:00 theo giờ máy.
- Có báo đúng giờ (`VALARM`). Dòng gập đúng chuẩn 75 byte.
- Có đường dẫn mở thẳng trang "Hôm nay".

**Giới hạn:** lịch không biết hôm đó đã chốt sổ chưa, nên vẫn nhắc. Khi app còn chạy trên máy tính (localhost), bấm vào lời nhắc trên điện thoại chưa mở được app; app có ghi chú điều này.

## Vì sao chưa tự lấy giao dịch từ ngân hàng

Câu hỏi đã được xem xét kỹ ngày 12/10/2026. Có ba đường:

1. **Đường chính thức theo Thông tư 64/2024/TT-NHNN (Open API).** Thông tư có hiệu lực từ 01/3/2025, các ngân hàng phải tuân thủ đầy đủ trước 01/3/2027. Bên thứ ba phải là một tổ chức và ký hợp đồng riêng với từng ngân hàng. Hệ thống của bên thứ ba phải được phân loại cấp độ an toàn thông tin. Người dùng phải xem và rút được sự đồng ý; thời hạn truy vấn sau khi đồng ý thường không quá 180 ngày. Một dự án cá nhân chưa có pháp nhân thì không ký được.
2. **Qua trung gian (SePay, Casso).** SePay nhận cả tài khoản cá nhân và có gói miễn phí 50 giao dịch/tháng. Nhưng dịch vụ này làm cho người bán hàng: theo trang webhook của SePay, phần lớn ngân hàng **chỉ đẩy giao dịch tiền vào**, trong đó có MB Bank. Chỉ Sacombank, TPBank, VietinBank có cả tiền ra. App chi tiêu không thấy tiền ra thì mất đúng phần quan trọng nhất.
3. **Giữ mật khẩu ngân hàng của người dùng để tự đăng nhập lấy dữ liệu: không làm.** Nghị định 356/2025 (hiệu lực 01/01/2026) xếp tên đăng nhập, mật khẩu ngân hàng và lịch sử giao dịch vào dữ liệu cá nhân nhạy cảm. Lộ dữ liệu phải báo trong 72 giờ.

Kiến trúc vẫn chừa sẵn chỗ cho nguồn tự động: mọi mô-đun phía sau chỉ đọc một schema chuẩn, nên khi có nguồn liên kết chỉ cần thêm một parser. Nên xem lại sau mốc 01/3/2027.

## Thương hiệu (cùng đợt)

- Logo v1.1 của Hoàng: bông hoa đổi thành **mai vàng 5 cánh, nhuỵ hồng**, cho khớp với tên Mai và cành mai trong app. Bông mai trong app cũng đổi theo.
- App dùng đúng mã màu của bộ logo: Tím Mai `#6D4BE5`, Vàng `#FFD13F`.
- Thanh bên và màn chào dùng logo chữ, có bản sáng và bản tối.
- Thêm favicon gọn (bỏ hoa vì ở 16px hoa chỉ còn một chấm), `apple-touch-icon`, `manifest.json` với icon thường và icon đầy nền (maskable), nên cài được ra màn hình chính.
- Chỉ dùng bản SVG đã đổi chữ thành hình (`*-outlined`): bản gốc cần font Comfortaa, máy không có font thì chữ vỡ.

## Nguồn

- Duolingo Blog, *How the Duolingo streak builds habit*: https://blog.duolingo.com/how-duolingo-streak-builds-habit
- CU Boulder, *On or Off Track: How (Broken) Streaks Affect Consumer Decisions*: https://www.colorado.edu/business/faculty-research/2023/04/19/or-track-how-broken-streaks-affect-consumer-decisions
- Tạp chí Ngân hàng, Thông tư 64/2024: https://tapchinganhang.gov.vn/bao-dam-an-toan-trong-viec-ket-noi-va-xu-ly-du-lieu-cua-khach-hang-khi-trien-khai-open-api-15537.html
- SePay, ngân hàng hỗ trợ webhook: https://developer.sepay.vn/en/sepay-webhooks/tai-khoan-ngan-hang · bảng giá: https://sepay.vn/bang-gia.html
- LSVN, Nghị định 356/2025: https://lsvn.vn/mot-so-thay-doi-can-luu-y-trong-xu-ly-du-lieu-ca-nhan-tu-01-01-2026-a167892.html
