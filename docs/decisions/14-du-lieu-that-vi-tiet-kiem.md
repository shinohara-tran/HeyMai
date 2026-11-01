# 14 · Đo trên dữ liệu thật, ví tiết kiệm cây mai, hướng dẫn lần đầu, xưng hô

**Trạng thái:** xong · 27/10/2026
**Dựa trên:** nhãn do chính chủ tài khoản gán (3 người quen) và góp ý của họ sau khi dùng thử. Cập nhật 28/10: thêm người thứ 3; 01/11: người thứ 4.

## 1. Đo phân loại trên dữ liệu thật

Lần 1 (27/10): 106 dòng có nhãn của 2 người (BIDV, Techcombank). Luật được chỉnh sau khi xem các dòng này.

| Chỉ số | Mô phỏng | Thật, lần đoán đầu | Thật, luật hiện tại* |
| --- | --- | --- | --- |
| Đọc sao kê: dòng có số dư khớp | 170/170 | 106/106 | |
| Phân loại đúng, theo số giao dịch | 77,5% | 12,3% | 28,3% |
| Phân loại đúng, theo số tiền | 96,0% | 30,6% | 48,4% |
| Xếp vào "chưa rõ" | 20,3% | 75,5% | 8,5% |

\* Luật được chỉnh sau khi xem chính các dòng này, nên con số lạc quan hơn thực tế. Số khách quan là cột "lần đoán đầu" (app đoán trước khi có nhãn, cất trong `gan-nhan.app.csv`), và cột "luật hiện tại" trên người **mới** gán nhãn sau lần chỉnh.

**Lần 2 (28/10): người thứ 3 (MB, 100 dòng), chưa từng dùng để chỉnh luật, nên là số khách quan:** lần đoán đầu 7% theo số giao dịch, 2,7% theo số tiền, 54% "chưa rõ"; luật hiện tại 9% / 3,6% / 38%. Gộp cả 3 người (206 dòng): 9,7% → 18,9% theo số giao dịch, 23,9% → 37,6% theo số tiền. Kết luận thẳng: sửa luật từ khoá gần như không giúp người mới. Người này trả tiền ăn, mua đồ chủ yếu bằng chuyển khoản / quét QR vào tài khoản cá nhân của người bán ("NGUYEN GIA LOC chuyen tien", bên kia là tên một người): chữ trên sao kê không nói gì về món mua.

**Dạy theo người nhận mới là đường chính:** giả lập người dùng đã dạy danh mục cho các người nhận đã gặp (mỗi dòng lấy nhãn của các dòng khác cùng người nhận, cùng chiều tiền): 18,9% → 49,5% trên 206 dòng; 115/206 dòng có người nhận đã gặp ít nhất một lần nữa. App đã có dạy theo người nhận (`@-TEN`); việc tiếp theo là để Mai chủ động hỏi những người nhận lặp lại nhiều lần.

`cham` so tên danh mục người gán nhãn gõ tay theo khoá nới lỏng (bỏ dấu, "&", "và", "các", "tiền"): "Hóa đơn&Viễn Thông", "Chuyển tiền cho người khác", "Tự chuyển giữa các tài khoản" vẫn khớp đúng mục.

**Lần 3 (01/11): người thứ 4 (BIDV, 97 dòng chấm được), lần đoán đầu dùng luật đã sửa nên cũng khách quan:** đúng 2,1% theo số giao dịch, "chưa rõ" 27,8%. Người này mua đồ ở WinMart qua chuyển khoản tới "WINCOMMERCE…" (công ty vận hành WinMart); thêm luật WINCOMMERCE → Nhu yếu phẩm thì lên 13,4% (chỉnh sau khi xem, không khách quan). Cả 4 người (303 dòng): lần đầu 7,3% → luật hiện tại 16,8% theo số giao dịch; **giả lập đã dạy theo người nhận 46,5% theo giao dịch, 55,7% theo tiền**. Lệnh `cham` giờ in luôn dòng giả lập này.

**Phát hiện mới, quan trọng cho thiết kế:** 91/303 dòng (30%) là tiền **vào** được gán một mục **chi**: mẹ gửi "tiền nhà" → Nhà ở, bố gửi học phí → Học tập, bạn trả tiền ăn → Ăn uống. Người dùng nghĩ về tiền vào theo "tiền này để trả việc gì", không theo "tiền này từ đâu". Cách app chấm hiện tại không bao giờ đúng ở các dòng này. Hướng xử lý (chưa làm): khi dạy một người chuyển tiền vào, hỏi thêm "cộng vào túi nào?" (giống "Có thêm thu nhập"), để tiền mẹ gửi làm túi Nhà ở tháng đó to ra. Ngoài ra có 3 dòng gán "Cho vay": danh mục chưa có (cho vay không phải chi tiêu vì sẽ thu lại).

**Mai hỏi nhanh** (`components/AskParty.tsx`): ở Hôm nay (cả khi chưa có kế hoạch), Mai hỏi người nhận / người chuyển lặp lại nhiều lần nhất mà chưa dạy: "Bạn chuyển cho X 6 lần (850k). Thường là trả tiền gì vậy?", một chạm vào mục là dạy luật `@-TÊN`, "Để sau" để hỏi người kế tiếp, "Mục khác…" mở Dạy Mai. Lựa chọn cho tiền ra có cả "Tự chuyển" (nạp MoMo, ZaloPay).

`cham` đọc được CSV Excel máy Việt Nam lưu bằng dấu chấm phẩy.

**Vì sao dữ liệu mô phỏng đánh giá quá cao:** sao kê thật toàn chuyển khoản giữa người với người ("NGUYEN VAN A chuyen tien"), nạp ví, ví sinh lời, tiền lãi vài đồng. Bộ sinh dữ liệu mô phỏng lại có nhiều quẹt thẻ ở cửa hàng có tên rõ ràng.

**Đã sửa (luật chung, không gắn với người nào):**
- Mục mới **"Nhận từ người khác"** (nhóm tiền vào): tiền người khác chuyển đến (bán hàng, bạn trả, người nhà gửi). Trước đây không có mục nào cho loại này, người gán nhãn đành chọn "Chuyển cho người khác" (mục chi). 45 dòng còn lệch là đúng loại này: nhãn ghi mục chi, app ghi mục thu.
- Một từ khoá được có hai luật nếu một luật cho tiền ra, một cho tiền vào ("CHUYEN TIEN": ra là chuyển cho người khác, vào là nhận từ người khác).
- **Tự chuyển một chiều theo tên chủ tài khoản:** bên kia đứng đúng tên chủ tài khoản, hoặc tiền vào ghi "<TÊN> chuyen", là tự chuyển, kể cả khi chỉ có một sao kê. Tiền ra chỉ xét cột người nhận, vì mô tả tiền ra thường có tên chính chủ là người chuyển. Lý do hiện ra trong app: "Người bên kia đứng đúng tên chủ tài khoản".
- Ví sinh lời ("SO DU SINH LOI") là tự chuyển; tiền lãi ("THANH TOAN LAI", "TRA LAI SO DU", "TIEN LAI") là thu nhập phụ; thưởng ("TIEN THUONG", "THUONG KPI") là lương.
- `cham` in hai cột (lần đầu / luật hiện tại) và từng danh mục "đúng lần đầu → luật hiện tại".

**Nhãn chưa thống nhất** (không sửa nhãn của người gán, chỉ ghi lại): tiền lãi ghi là "Phí ngân hàng" hoặc "Hoàn tiền"; bạn bè trả lại tiền ăn ghi là "Ăn uống" hoặc "Hoàn tiền"; nạp MoMo ghi là "Hoá đơn & viễn thông"; cùng một kiểu nạp ShopeePay lúc ghi "Mua sắm", lúc ghi "Tự chuyển"; tiền mẹ gửi ghi "Lương". Nạp ví ShopeePay / ZaloPay / MoMo vì vậy vẫn để "chưa rõ" cho người dùng dạy: đoán chiều nào cũng sai một nửa.

## 2. Góp ý của người dùng thử → tính năng

| Góp ý | Làm gì |
| --- | --- |
| Bước khoản cố định phải bấm thêm từng khoản, lười | Kế hoạch lập từ đầu điền sẵn 5 khoản theo mức sinh viên ở trọ thành phố: tiền nhà 2,5tr, điện 300k, nước 100k, mạng / 4G 100k, gửi xe 100k. Sửa số ngay trên dòng, bấm thùng rác để bỏ. Kế hoạch gợi ý từ sao kê vẫn lấy khoản định kỳ thật. |
| Không tìm thấy ví tiết kiệm, muốn thấy để nhớ mà bớt tiêu | Chậu mai luôn ở thanh trên, cạnh chuỗi ngày, kèm phần trăm. Bấm vào: đặt mục tiêu (tên, số tiền, hạn chót tuỳ chọn), bỏ thêm / rút ra, xem lịch sử. |
| Vào trang không biết cái gì ở đâu | Mai hướng dẫn lần đầu mở mỗi trang chính (Hôm nay 7 bước, Túi tiền 2, Giao dịch 1, Dạy Mai 1): khoanh sáng đúng chỗ, phần còn lại tối đi, "Tiếp" / "Bỏ qua" / Esc. Xem lại trong Cài đặt. |
| Người lớn không thích bị gọi kiểu bạn bè | Mặc định "bạn – mình". Chọn thêm anh / chị – em, cô / chú / bác / ông / bà – cháu, hoặc tự đặt cả hai từ (VD "mẹ – con"). Mọi câu Mai nói dùng đúng cặp đó. |
| Ô chọn ngày, giờ, danh mục trông "thô" | Tự vẽ thay ô của trình duyệt: lịch tuần bắt đầu thứ Hai, chữ tiếng Việt, khoá ngày tương lai; lưới giờ nhắc; lưới ngày nhận lương; danh sách danh mục có biểu tượng. |
| Hộp "Có thêm thu nhập" liệt kê mục chi | Không phải lỗi: tiền thêm được cộng vào ngân sách một túi chi. Đổi chữ thành "Thêm tiền tiêu cho túi nào?" và giải thích ngay dưới. |

## 3. Ví tiết kiệm: quy tắc cây

- **Đã để dành** = khoản tự ghi (bỏ vào / rút ra) + giao dịch sao kê thuộc nhóm tích luỹ (gửi tiết kiệm, đầu tư) từ ngày đặt mục tiêu. Gửi đi là cộng, rút về là trừ.
- **Trổ bông:** đủ mục tiêu.
- **Héo:** lần gần nhất trong tháng là rút tiền để dành ra. Bỏ lại vào là cây hồi.
- **Rũ nhẹ** (cây đang lớn, nghiêng và nhạt màu một chút): tháng này tiêu lố tới mức lấn vào phần để dành (tiền linh hoạt còn lại của tháng âm).
- **Đang lớn:** còn lại. Có hạn chót thì Mai nói mỗi tháng cần để dành bao nhiêu.
- Không trách, không màu đỏ. Trổ bông ngay lúc đang dùng thì mưa cánh mai (đây là thói quen để dành, không phải tiêu tiền).
- Ảnh 3 chậu của Hoàng đưa qua `scripts/build_mascot.py`: cùng bề ngang đĩa lót chậu, cùng đáy, viền kem 6px như Mai, không lấp khe giữa cành.

## 4. Kỹ thuật

- **Ô chọn** (`components/Pickers.tsx`) dùng Popover API: bảng chọn nằm ở lớp trên cùng nên không bị hộp thoại cắt, bấm ra ngoài hay Esc là đóng, không cần thư viện. Phím mũi tên / Home / End / Enter.
- **Xưng hô:** `settings.pronoun` vẫn là từ gọi người dùng (cài cũ "anh" / "chị" giữ nguyên, Mai vẫn xưng "em"); thêm `settings.me` khi tự đặt. Store trả `me` / `Me` cạnh `you` / `You`. Hơn 130 câu có "em" viết cứng đã đổi sang `me`; mục "Dạy em" đổi tên thành "Dạy Mai" (đường dẫn `#/day-em` giữ nguyên).
- **Hướng dẫn:** lưu trang đã xem theo hồ sơ (`heymai.tour`). Bước nào không có trên màn hình thì bỏ qua.

## Chưa làm

- Ảnh "mầm mới gieo" cho lúc vừa đặt mục tiêu (đang dùng cây đang lớn, Mai nói "Hạt vừa gieo xong").
- Nhiều mục tiêu tiết kiệm cùng lúc; tự lấy ví sinh lời ZaloPay / MoMo làm tiền để dành (hiện là tự chuyển).
