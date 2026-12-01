# HeyMai: ghi tiến trình dự án

*Cập nhật: 20/11/2026, sau đợt 8 (Vietcombank thật, tin nhắn 7 ngân hàng, demo Pyodide, kỳ lương, khung giao diện mới, sửa / xoá còn thiếu). Dùng để mở chat mới mà không phải kể lại từ đầu.*

- **Repo GitHub:** https://github.com/shinohara-tran/HeyMai (nhánh `main`, commit theo email noreply `281707792+shinohara-tran@users.noreply.github.com`).
- **Giấy phép:** cố ý chưa có LICENSE (07/11): giữ toàn quyền. Repo GitHub đã private (07/11); demo ở Cloudflare Pages vẫn build từ repo private.
- **Demo:** https://heymai.pages.dev/ (Cloudflare Pages tự build khi đẩy lên `main`; repo để private).

## 1. Dự án là gì

**HeyMai** (*"Tiền đi đâu, Mai kể bạn nghe."*) là web app quản lý chi tiêu cá nhân cho người Việt. App đọc sao kê ngân hàng và ví điện tử, gộp về một bảng giao dịch chung, loại bỏ tiền tự chuyển giữa các ví, xếp từng khoản vào danh mục, tự tìm các khoản định kỳ và báo khi dịch vụ đổi giá. Sau đó app giúp lập kế hoạch tháng, và mỗi ngày cho biết **"hôm nay còn tiêu được bao nhiêu"**. Trợ lý linh vật tên **Mai**, một cô gái chibi.

- **Chủ dự án:** Trần Hoàng, sinh viên Fintech PTIT.
- **Mục đích:**
  - Tuyến 1: một dự án trong portfolio Data Analyst để xin việc fintech hoặc ngân hàng số. Không bắt buộc, nhà tuyển dụng sẽ không xoáy sâu.
  - Tuyến 2: biến chính bộ máy đó thành app tiêu dùng cho sinh viên và người mới đi làm, đồng thời Hoàng tự dùng thật.
- **Cách làm:** Hoàng "vibe code", AI viết toàn bộ code và tự chạy, kiểm tra từ đầu tới cuối. Thiết kế và mascot thì Hoàng làm cùng một trợ lý AI khác tên "Alice".
- **Tên trong code:** gói `vnfin` (xử lý dữ liệu), `vnfin_api` (máy chủ web). "HeyMai" là tên người dùng nhìn thấy.
- **Nhận diện thương hiệu:**
  - Màu (bộ logo và app dùng chung): Tím Mai `#6D4BE5`, Vàng hoa mai `#FFD13F`, Hồng Mai `#FF9DBC`, Mực `#251C3B`, Kem `#FFF7E7`.
  - Logo: Hoàng thiết kế (bộ v1.0), Fiona chỉnh thành v1.1: bông hoa là mai vàng 5 cánh nhuỵ hồng, thêm icon đầy nền cho store và favicon gọn. Chỉ dùng bản `*-outlined.svg` hoặc PNG (bản gốc cần font Comfortaa).

## 2. Quy tắc khi làm việc (giữ nguyên ở chat mới)

- **AI là "Fiona":** trợ lý Gen Z nhí nhảnh, nói tiếng Việt, gọi Hoàng là "anh", xưng "em", dùng icon dễ thương.
- **Hoàng muốn AI:** tự phát hiện và báo vấn đề, tự chạy code từ đầu tới cuối, hướng dẫn cụ thể từng bước. Phần việc của đồng đội thì chờ được bảo mới sửa.
- **Sao kê thật chỉ nằm trong `data/private/`:**
  - Thư mục này bị Git bỏ qua, không bao giờ đưa vào zip, test hay repo.
  - Test chỉ dùng dữ liệu giả.
  - Ảnh chụp có dữ liệu thật chỉ gửi riêng cho Hoàng.
- **Không lưu số tiền hay số dư thật** của Hoàng vào trí nhớ hay tài liệu.
- **Cách giao code (từ 02/11):** repo chính là `F:\project cá nhân\mới\vn-finance-analyzer`, đã có Git (nhánh `main`). AI làm thẳng trong repo, mỗi việc một nhánh, commit rồi merge vào `main` khi Hoàng đồng ý. Không giao zip chép đè nữa (cách cũ từng làm lệch bản: repo ở ổ F dừng ở 12/10 trong khi zip mới cần file đợt 3 không có trên máy). Máy Hoàng có `.venv` riêng, chạy bằng VS Code và PowerShell.
  - `data/private/` bị `.gitignore` bỏ qua, chỉ README được lên Git.
  - Thư mục cũ `F:\project cá nhân\vn-finance-analyzer` và các zip đã cũ, không dùng nữa.

## 3. Công nghệ và cách chạy

- **Backend:** Python, pandas, scipy, openpyxl, FastAPI, uvicorn.
- **Frontend:** React 18 + Vite 5 + TypeScript, icon lucide-react, font SN Pro (giao diện) và Baloo 2 (số tiền, tiêu đề), bản biến thiên tự chứa bằng @fontsource-variable (không gọi Google Fonts, đủ dấu tiếng Việt).
- **Lưu dữ liệu:** không có tài khoản. Mọi thứ nằm trong trình duyệt: `localStorage` cho hồ sơ, kế hoạch, khoản ghi tay, quy tắc; IndexedDB cho file sao kê và kết quả phân tích lần gần nhất. Nhiều hồ sơ trên cùng máy, mỗi hồ sơ một bộ khoá riêng (hồ sơ đầu giữ tên khoá cũ). Mỗi lần phân tích, trình duyệt gửi lại toàn bộ lên máy chủ, máy chủ đọc xong là bỏ.

```powershell
pip install -r requirements.txt
pip install -e .
python -m vnfin_api                 # mở http://localhost:8000 (giao diện đã build sẵn trong web/dist)
python -m pytest                    # 236 test
python scripts/evaluate_recurring.py   # chấm mô-đun định kỳ
cd web; npm install; npm test       # 132 phép kiểm tra (thêm: sao lưu mã hoá, số liệu dùng thử, cho vay, phong bì khi lố, bàn phím số, tiền vào ghi tay, Mai kể chuyện, ví tiết kiệm, lịch, xưng hô): kế hoạch, túi tiền, khoản định kỳ, chuỗi, file lịch, cành mai, ô nhập tiền, gõ nhanh / tin nhắn, số liệu theo ví, thử trước khi mua, so khớp summary.ts với summary.py
HEYMAI_BROWSER=chrome python scripts/e2e_flows.py   # 34 bước luồng giao diện bằng Chrome có sẵn (cần playwright và máy chủ đang chạy)
HEYMAI_BROWSER=chrome python scripts/readme_shots.py # chụp lại ảnh README (cần pillow)
python scripts/export_sample.py     # ghi lại file mẫu cho npm test sau khi sửa summary.py / dữ liệu mẫu / luật phân loại
cd web; npm run build:demo          # bản demo tĩnh (web/dist-demo), Cloudflare Pages tự build khi đẩy lên main
python scripts/du_lieu_that.py che|gan-nhan|cham ...   # đo trên sao kê thật của bạn bè, xem data/private/README.md
python scripts/build_mascot.py <thư mục ảnh gốc>     # dựng lại ảnh Mai (cần pip install pillow)
python scripts/build_icons.py <thư mục icon của Alice>  # dựng lại web/src/categoryIcons.ts từ 23 file SVG
cd web; npm run build               # chỉ cần khi sửa giao diện
```

**Lỗi hay gặp:**
- `npm` báo không thấy `package.json`: phải `cd web` trước.
- `No module named vnfin_api.__main__`: thư mục `src` trên máy bị cũ hoặc chép thiếu. Chép đè lại `src` rồi chạy `pip install -e .`, hoặc chạy thẳng `python -m uvicorn vnfin_api.app:app --port 8000`.
- Ảnh mascot: thả file `.png` vào `web/public/mascot/` là app tự dùng. Thiếu `.png` thì máy chủ trả bản `.webp`.

## 4. Đã làm xong

| Phần | Kết quả |
| --- | --- |
| Đọc 3 định dạng sao kê mô phỏng (Vietcombank, Techcombank, MoMo) | 691/691 giao dịch khớp đáp án, đối chiếu số dư 170/170 |
| Ghép cặp tiền tự chuyển giữa các ví | 48/48 cặp, 0 ghép nhầm. Không loại thì chi tiêu bị đếm lố 45%. Mỗi cặp có lý do ghép |
| Phân loại danh mục (luật + từ khoá + quy tắc người dùng dạy) | Tập test: 77,5% theo số giao dịch, 96% theo số tiền; đúng 97% trên các khoản đã quyết |
| Sao kê thật đầu tiên: MB Bank (.xlsx) | Đọc 239/239 giao dịch, số dư khớp 239/239. Dạy theo người nhận (`@-TEN`, `@+TEN`) |
| Web app FastAPI + React | Điện thoại + máy tính, sáng/tối, 5 màu chủ đạo |
| Hành trình 2 luồng (06) | Màn chào 2 cửa vào + dữ liệu mẫu · làm quen · tải sao kê có đọc thử từng file và nhắc thiếu ví · kế hoạch tháng (thu nhập → cố định → để dành → chia vừa hết) · "hôm nay còn tiêu được X" · ghi nhanh (`50k`, `1tr5`) · hỏi thăm buổi tối từ 17h, vượt thì 3 cách chỉnh · khoản ghi tay tự khớp với sao kê · xác nhận Đúng/Không phải cho cặp chuyển ví · Dạy em · Cài đặt (ví, xoá dữ liệu, làm lại làm quen) |
| Giao diện "Kẹo dẻo" (07) | Bề mặt phồng như kẹo, Mai thò đầu ra khỏi thẻ chính, nút vàng cho hành động chính, đổi tên "Hôm nay" / "Túi tiền" |
| Giao diện "Cành mai kể chuyện" (10), thay Kẹo dẻo | Font Be Vietnam Pro + Barlow Condensed (theo kit Alice). Khối vàng duy nhất với số "còn tiêu được" thật to và nét cười ngắn dần; tiêu lố thì khối hồng. Thẻ phẳng viền mảnh, nút vàng bóng lệch cứng, thanh điều hướng phẳng. Giao dịch có số ngày to, báo cáo tô một cột cao nhất. Ban đêm "mực ấm, đèn vàng". Bông mai: nụ = chưa ghi, nở = trong mức, rơi cánh = lỡ vượt, nét đứt = hôm nay. Kit của Alice chỉnh thành v1.1 |
| Cành mai tuần này | Ngày có ghi chép và tiêu trong mức thì nở một bông, vượt thì là nụ, không ghi thì để trống, có chuỗi ngày liên tiếp |
| Chuỗi chốt sổ, nhắc qua lịch (09) | Chuỗi tính theo việc chốt sổ (bấm "Đủ rồi", ghi một khoản trong ngày, hoặc chốt bù); **tiêu lố không mất chuỗi**. Hạt mai: đủ 7 ngày được 1 hạt, giữ tối đa 2, tự giữ chuỗi ngày quên. Chốt bù trong 2 ngày để nối lại chuỗi. Vườn mai: huy hiệu 7/30/100/365 ngày theo kỷ lục, cành mai các tuần trước. "Chốt sổ ngay" lúc nào cũng được. Nhắc mỗi tối qua lịch điện thoại (.ics / Google Calendar), không cần máy chủ |
| Logo v1.1 trong app | Logo ở thanh bên và màn chào (bản sáng/tối), favicon, apple-touch-icon, manifest, cài ra màn hình chính được |
| Linh vật v3.1 | Bộ sticker đầu Mai 11 tâm trạng (Hoàng vẽ v3), Fiona sửa lỗi tách nền: bỏ ô caro dính, mảnh khung thừa, viền đứt; dựng lại viền trắng + tím nhạt; cả bộ chung một khung để đổi tâm trạng không bị nhảy. App dùng `.webp` 512px (~50KB/ảnh), avatar cắt riêng cho khung tròn |
| Giao diện B+, hồ sơ, ví (11) | Khối màu đầu trang có thanh trên (đổi hồ sơ + ví, chuỗi, chuông gom việc), con số và cành mai tuần; thẻ trắng nổi, bóng mềm; hàng phím tắt; thanh dưới có nút vàng nổi; chọn tháng tự làm (bảng 12 ô); lỡ tiêu quá thì khối hồng + 3 cách bù. Nhiều hồ sơ trên một máy (không mật khẩu). Xem theo từng ví (số liệu tháng tính lại trong trình duyệt). "Còn tiêu được" chia đúng theo túi. Gõ nhanh "phở 45k", dán tin nhắn ngân hàng, thử trước khi mua, tổng kết tháng + ảnh chia sẻ giấu số tiền, mở app khi mất mạng. Dọn dẹp: ẩn chi tiết lỗi 500, chặn file .xlsx độc, hết giờ 60 giây, dữ liệu mẫu tên giả định, danh mục rút tiền mặt và phí ngân hàng, bộ lọc trên địa chỉ, nút Back đóng hộp thoại |
| Sửa sau góp ý lần hai (11) | Dán tin nhắn VCB không còn ra 10đ (bỏ ngày giờ, số dư; nhiều ứng viên thì không đoán). Gõ nhanh so có dấu ("ăn với Trung" không còn là trứng). Tên hiển thị bỏ mã hợp đồng / dãy số cuối. Phí VAT vào Phí ngân hàng. Test hết tên thật. So khớp summary.ts với summary.py tự động. Luồng giao diện 18 bước nằm trong repo, CI GitHub Actions, ảnh README (dữ liệu mẫu) |
| Đợt 1 sau góp ý (12) | **Mai bộ v3** (Alice vẽ): 15 biểu cảm, chuẩn hoá cùng khung, viền kem 6px, ~40KB/ảnh, đạo cụ vẽ bằng SVG (tim, sổ, sao, pháo giấy, chấm than, kính lúp, bóng đèn, vương miện); bỏ 11 sticker cũ. **Tin nhắn MB thật:** ghi chú gọn (bỏ MBVCB…, đuôi CT tu… toi…, mã), phí SMS → Phí ngân hàng, gia sư → thu nhập phụ, nạp ví → báo là tự chuyển. **Bộ công cụ dữ liệu thật** `scripts/du_lieu_that.py` (che / gán nhãn / chấm, không in số tiền hay tên). **Bản demo tĩnh** (`npm run build:demo`, GitHub Pages, ảnh chia sẻ link). CI chặn sao kê thật lọt lên Git. Hướng dẫn đưa lên GitHub (HUONG-DAN-CHAY mục 8) |
| Đợt 2: chuyển động (13) | Không thêm thư viện (CSS + Web Animations + View Transitions). Mai: nảy khi hiện, chớp mắt 3 lần, nhép miệng khi nói, nhảy khi vui, cúi khi lỡ tiêu (không lắc, không đỏ); khung chớp mắt / hé miệng ghép tự động từ ảnh Alice (canh khớp tỉ lệ + vị trí rồi chỉ dán vùng mắt / miệng). Đạo cụ động riêng. Số "còn tiêu được" lăn khi đổi. Chuyển trang mờ / trồi. Hộp thoại trượt lên / xuống, vuốt để đóng, Esc cũng trượt. Thanh túi tiền chạy dần, thẻ Hôm nay hiện lần lượt, hoa nở khi chốt sổ, mưa cánh mai ở mốc chuỗi. Mọi chuyển động tự chạy dưới 5 giây (WCAG 2.2.2), "giảm chuyển động" thì tắt. Gắn 8 biểu cảm mới vào đúng chỗ. Báo cáo tìm hiểu ở `docs/nghien-cuu/chuyen-dong.md` |
| Sao kê thật BIDV, Techcombank | Phần đọc mới cho BIDV (.xlsx mẫu CT001/KH) và Techcombank "sổ phụ" thật (tiêu đề song ngữ trong một ô, bảng nhiều trang, trả lãi không có số bút toán). Bộ đọc Excel tự đo lại kích thước bảng (Techcombank ghi sai). Test bằng file giả cùng bố cục |
| Sao kê thật MoMo xuất từ app (05/11) | Phần đọc mới `momo_app.py` cho file .xlsx "Lịch sử giao dịch" của app MoMo (2 người, 213 dòng): số tiền có dấu, ngày giờ đủ giây, người bên kia (người nhận khi tiền ra, người chuyển khi tiền vào). Túi Thần Tài: bỏ dòng "túi nhận tiền từ ví" (mặt kia của lần nạp, tránh đếm hai lần), nạp túi = tự chuyển, tiền lời mỗi ngày = thu nhập phụ. Không đối chiếu số dư vì cột số dư lẫn giữa ví và túi. Thêm 4 luật MoMo: "chưa rõ" giảm 94% → 37% và 78% → 56%; phần còn lại chủ yếu là quét QR trả cho cá nhân (dạy theo người nhận). Test bằng file giả cùng bố cục |
| Đợt 3: dữ liệu thật + góp ý người dùng thử (14) | **Chấm thật lần đầu** (106 dòng chính chủ gán nhãn, BIDV + Techcombank): lần đoán đầu đúng 12,3% theo giao dịch / 30,6% theo tiền, 75,5% "chưa rõ" (mô phỏng 77,5% / 96% / 20%). Thêm mục "Nhận từ người khác", luật tự chuyển theo tên chủ tài khoản (cả khi chỉ có một sao kê), ví sinh lời, tiền lãi, thưởng: 28,3% / 48,4% / 8,5% (đo trên chính dữ liệu đã dùng để chỉnh). `cham` in cả hai cột. **Ví tiết kiệm cây mai** ở thanh trên (lớn / rũ / héo / trổ bông, ảnh chậu của Hoàng). **Mai hướng dẫn lần đầu** mỗi trang. **Xưng hô** mặc định bạn – mình, có cô / chú / bác / ông / bà – cháu, tự đặt; "Dạy em" thành "Dạy Mai". **Khoản cố định điền sẵn** khi lập từ đầu. **Ô chọn, lịch, giờ tự vẽ** (Popover API) |
| Đợt 4: giao diện gọn + Git (02/11) | **Repo có Git**, gộp đủ đợt 3 + Mai hỏi nhanh. **Mai kể chuyện** (`maiStories` trong Recap): tối đa 3 câu từ số thật (danh mục đổi nhiều nhất so với tháng trước từ 100k và 20%, dịch vụ đổi giá quy ra cả năm, phần chi chưa rõ từ 20%), hiện ở tổng kết tháng và đầu trang Báo cáo; bỏ câu "hay tiêu vào thứ mấy" vì một tháng chỉ 4–5 ngày mỗi thứ, toàn nhiễu. **Hôm nay gọn** (điện thoại 2.812px → 1.164px): một thẻ "việc tiếp theo" (chốt sổ → lỡ tiêu → chốt bù → Mai hỏi → chuỗi → sắp trừ tiền) và 3 giao dịch; máy tính vẫn hiện đủ cột phải. **Tinh gọn**: 4 cỡ chữ (`--fs-meta/body/head/display` 13/16/22/36px), bỏ ô màu bọc icon, khối chính màu phẳng, thẻ đứng yên hết bóng. **Khối màu mỗi tab**: Túi tiền tím Mai (hồng khi lố), Giao dịch tím nhạt, Báo cáo mực số vàng; hồng chỉ để báo lỡ tiêu. Nút co `scale(0.97)` khi nhấn. Tương phản đo lại đều ≥ 4,5:1 (sáng và tối) |
| Đợt 5: giao diện mới theo mockup (03/11) | Theo bộ mockup "new UI" (34 màn). **Hôm nay**: chip mức / đã chi, nút **Chốt sổ** ngay trong khối (dùng chung `useFinishCheckin`, lố thì hiện ba cách bù), **Phong bì hôm nay** Gọn / Chi tiết (màu theo danh mục, cộng lại bằng số to, ô "Có tiền vào"), cột phải máy tính Vừa ghi / Sắp trừ tiền / **Vườn mai** gọn (thay thẻ chuỗi lớn). **Túi tiền**: hàng ô các ngày trong tháng, phong bì tô màu. **Giao dịch**: cột phải có bộ lọc, Mai hỏi người nhận, **Theo nguồn**. **Báo cáo**: thanh thiết yếu / tuỳ ý / khác thay donut. **Tổng kết**: câu Mai để ý thấy thành bong bóng. **Ghi khoản chi**: bàn phím số trên điện thoại (giữ ô Gõ nhanh), dòng "Phong bì … còn bao nhiêu hôm nay". Màu chủ đạo đổi cả bộ màu (color-mix). Sửa theo góp ý: bảng chọn cuộn được, Ghi nhanh giữ số tiền tự nhập, Sửa khoản ghi tay mở đúng hộp (`afterSheetClose`), tiền vào ghi tay (trừ lương) cộng vào tiền tiêu. Phần sau của đợt: **màn chào** khối vàng + logo + "Không cần tài khoản", **khối đầu trang phụ** (`PageHero`: Dạy Mai, Chuyển ví), **lịch Vườn mai** cả tháng (mỗi ngày một bông, chú thích nở / rơi cánh / nụ), **ví dạng thẻ** 2 cột trong Hồ sơ và ví, **bước tạo kế hoạch là bông mai**, ảnh Mai vẫy tay (Alice) thay avatar cũ và ở màn chào, **phong bì Alice vẽ** (SVG tô màu theo danh mục) |
| Đợt 6: sửa sau đợt test (03/11) | Test cả luồng người dùng mới trên demo rồi sửa. **Logic:** người mới làm quen xong được xem hướng dẫn (trước bị dấu "đã xem" của bản demo chặn); lố một phong bì thì chỉ phong bì đó báo "lố", phong bì khác giữ phần của mình (trước về 0 hết); Ghi nhanh cảnh báo trước khi làm lố phong bì; Túi tiền dùng cùng số "mỗi ngày" với trang chủ; Báo cáo khi chỉ lập kế hoạch lấy thu nhập kế hoạch, bỏ dòng "Sao kê chỉ có…"; chuỗi gọi là "ngày liền ghi sổ" (ghi chi hay chốt sổ đều tính); chưa đặt tên thì avatar là hình người (không phải chữ "B"); **Ăn uống là thiết yếu** (cả máy chủ, demo, test); ẩn Chuyển giữa ví khi chỉ lập kế hoạch; bỏ "−0đ". **Màu:** ô số chính nền trắng (tối: nền kem), số mực đậm ở Giao dịch, Túi tiền, Báo cáo. **Ảnh Alice** (làm sạch chấm mờ, 21–56KB): Mai trỏ vào số trang chủ (cười / gãi đầu khi lố), cành Vườn mai trên thẻ Vườn mai, Mai cầm sổ, khung tròn / vuông (`MaiFrame`) để Mai không trôi trên nền thẻ. **Bố cục:** Túi tiền hai cột cân (lệch 546px → 36px), danh mục và khoản định kỳ ở Báo cáo chia 2 cột, hàng chờ Dạy Mai dính khi cuộn, nắp phong bì nông để chữ không đè. **Font:** SN Pro + Baloo 2 thay Be Vietnam Pro + Barlow Condensed (thử cả Bricolage Grotesque: quá rộng; Vina Sans: một độ đậm nên nhoè), số tiền lớn thu cỡ 16%, ảnh tổng kết tháng dùng font mới. Đo không tràn chữ ở 360 / 375 / 1280px, tương phản ≥ 4,5:1 cả sáng và tối |
| Đợt 7: dữ liệu MoMo thật + bằng chứng (07/11) | **Chấm trên 105 dòng chính chủ gán nhãn** (MoMo, 2 người): 55,2% → 60,0% theo giao dịch sau 3 luật chung (tiền điện CTĐL / điện lực, tiền hoàn), 64,8% khi có tên chủ ví; sai còn lại gần như toàn là để "chưa rõ" (trả cá nhân qua QR), không đoán nhầm mục. **Sao lưu ra file có mật khẩu** (05/11). **Xuất số liệu dùng thử ẩn danh** ở Cài đặt (ngày mở app, ngày chốt sổ, số khoản ghi tay mỗi ngày; không tiền, ghi chú, danh mục, tên). **Mục "Cho vay, cho mượn"** (nhóm luân chuyển: đưa đi và được trả lại không tính chi tiêu hay thu nhập). **Phong bì tiền mặt**: tick "Trả bằng tiền mặt" khi ghi nhanh, máy chủ tách lần rút thành phần đã ghi (tự chuyển sang ví tiền mặt) + phần chưa ghi (vẫn là Rút tiền mặt), không khớp nhầm với dòng sao kê. Luồng giao diện chạy lại 34/34 bằng Chrome có sẵn, ảnh README chụp lại |
| Sao kê thật Vietcombank (16/11) | Phần đọc mới `vietcombank_app.py` cho file .xlsx "SAO KÊ TÀI KHOẢN" xuất từ VCB Digibank (1 người, 3 tháng, 146 dòng): tiêu đề song ngữ trong một ô, ô ngày gộp ngày + số chứng từ (làm mã tham chiếu), không có giờ. Số dư khớp 146/146. Không có cột người nhận: tách từ nội dung (`toi <TK> TEN tai NGAN HANG`, `TEN chuyen tien`), có bên kia ở 100/117 khoản chi và 18/29 khoản vào. "Chưa rõ" 21,9% theo giao dịch / 31,0% theo tiền; chưa chấm độ đúng vì file gán nhãn chưa điền. Test bằng file giả cùng bố cục |
| Dán thông báo ngân hàng / ví khác (16/11) | Chép cấu trúc từ ảnh chụp thật của 7 nguồn (BIDV, MB, TPBank, Techcombank, Vietcombank, VietinBank, ZaloPay; ảnh MoMo chỉ là màn chi tiết giao dịch, không có thông báo để chép) thành 13 mẫu giả trong test. Sửa: "Số dư cuối / hiện tại / khả dụng" không còn bị đọc thành số tiền; bỏ nhãn "giao dịch:", "Mã giao dịch", "SO GD" khỏi ghi chú; MB "DEN: <cửa hàng>" làm ghi chú; ngày yyyy-mm-dd (thẻ MB); Techcombank không có "ND:" thì lấy nội dung sau số dư; bỏ mã ở giữa ghi chú, mã dính gạch nối / dính chữ; ".COM" không còn là "cơm"; ZaloPay "thanh toán thành công … với số tiền" và "Nhận …đ" (tiền vào). Thẻ tiêu ngoại tệ (SGD) không đoán |
| Demo đọc sao kê trong trình duyệt (17/11) | Bản demo (heymai.pages.dev) đọc được sao kê thật mà không cần máy chủ: chạy đúng mã Python của máy chủ (`src/vnfin`, `src/vnfin_api/core.py`) bằng Pyodide 0.26.4 tải từ jsDelivr (`web/src/pyodide.ts`). File không rời máy. Phần tính của API tách khỏi FastAPI sang `core.py`, máy chủ và trình duyệt gọi chung nên ra cùng kết quả (3 file mẫu: 691 giao dịch, 48 cặp, 11 khoản định kỳ, khớp bản máy chủ). Lần đầu tải khoảng 30MB, đo 34 giây trên máy dev; lần sau 1–2 giây. Đọc thử từng file (inspect) cũng chạy trong trình duyệt. Câu chữ về quyền riêng tư đổi theo bản demo |
| Tính tiền theo kỳ lương (17/11) | Bật "Tính tiền theo kỳ lương" khi lập kế hoạch (có ngày nhận lương > 1): kỳ chạy từ ngày nhận lương tới hôm trước lần lương sau (lương ngày 31 gặp tháng ngắn lấy ngày cuối tháng). "Còn tiêu được", túi tiền, tiền vào ghi tay, hỏi cộng tiền vào đều tính theo kỳ. Túi tiền hiện "Kỳ 10/11 – 9/12". Mặc định vẫn tháng dương lịch |
| Áp gợi ý tổng kết (17/11) | Nút "Áp gợi ý vào túi tiền" ở tổng kết tháng: túi lố nâng lên mức đã tiêu (làm tròn 50k), tiền lấy từ phần chưa chia rồi bớt túi còn dư theo tỉ lệ phần dư; không túi nào xuống dưới mức đã tiêu, tổng không vượt tiền linh hoạt |
| Đợt 8: khung giao diện (20/11) | Theo góp ý của Hoàng (17 ảnh, 9 điểm) và quy tắc ui-ux-pro-max. **Ô số phụ** dưới số chính chia đều hết hàng (không ô lẻ, không khoảng trống phải), số 30px (điện thoại 24px), căn giữa, cao ≥ 80px; ô số chính rộng hết cột. **Cụm trang trí** từ bộ Vườn mai (cành góc có cánh rơi, cành rủ, cành ngang, lá, cánh hoa; webp ~92KB) thay một cành đơn: ô số chính, thẻ Tiền linh hoạt / Tổng kết, khối Dạy Mai / Chuyển ví (Mai to hơn đứng trên cành), khối vàng trang chủ (≥ 1280px). **Cài đặt**: tiêu đề từng phần 22px, icon riêng, căn giữa, kẻ đứt. **Vườn mai** mở bằng cảnh Mai tưới cành mai (`canh-vuon`). **Thẻ ví**: số tiền thành khối riêng 30px. Điện thoại: Mai không chạm đuôi số tiền, hàng ô màu lẻ dồn giữa. Đo ở 375 / 768 / 1440px, sáng và tối, không tràn ngang. Bộ đà điểu trong FINAMI_VUON_MAI_ASSETS không thuộc HeyMai, không dùng |
| Sửa / xoá còn thiếu (20/11) | Mục riêng: đổi tên, xoá (đang dùng ở khoản ghi tay / quy tắc / túi > 0đ thì báo, không xoá; túi 0đ xoá theo). Thu nhập thêm của tháng / kỳ: nút "Bỏ". Ví tiết kiệm: xoá một lần bỏ vào / rút ra tự ghi. Lỡ chốt sổ: "Bỏ chốt", hôm nay chưa ghi khoản nào thì bỏ luôn ngày khỏi chuỗi (hạt mai tính lại). Dự báo cuối tháng chạy theo kỳ lương khi bật (chạy lùi trên mẫu vẫn 13,8%) |
| Mỗi tháng một cây mai (21/11) | Giữ chân bằng "khởi đầu mới" thay cho reset: mỗi ngày tiêu trong mức gắn một bông lên cây của tháng (ngày lỡ vượt là hoa rơi cánh, chỗ trống là nụ). Đủ 20 bông (tháng đầu: số ngày còn lại từ ngày lập kế hoạch) thì cây nở rộ. Sang tháng là cây mới, cây cũ giữ trong "Vườn cây các tháng" (tối đa 12). Thanh "còn N bông nữa là cây nở rộ" (hiệu ứng gần đích). Tính từ dữ liệu sẵn có, không lưu thêm. Vẽ SVG bằng bông của lịch Vườn mai (`MonthTree.tsx`, `monthTrees` trong planMath). Không reset khi lố, không gacha, không đổi quà tiền thật |
| Chấm MB của Ca (01/12) | 100 dòng chính chủ gán nhãn (MB, 295 giao dịch, số dư khớp 295/295). Lần đoán đầu: 20,0% theo giao dịch, 59% "chưa rõ" (người dùng thẻ Mastercard mua game / dịch vụ nhiều). Sửa chung: tiền vào bỏ tên người chuyển trước khi so từ khoá ("LUU LUONG…" không còn là Lương); tiền vào có tên người / công ty mà không luật nào khớp thì đoán "Nhận từ người khác" (Mai hỏi lại); CASHOUT ví điện tử là tự chuyển; thêm STEAMGAMES, YouTube Premium, Discord, Patreon, Clash of Clans, OpenAI / ChatGPT (Học tập), AEON. Sau sửa: Ca 59,0% (lạc quan vì chỉnh trên chính dữ liệu này), Linh 61,4% → 64,8%, Hoàn giữ 52,9%, mô phỏng giữ 77,5%. Hoàn / Linh mất file đoán đầu ở chat cũ: dựng lại bằng cách khớp ngày + chiều + nội dung (Linh khớp 88/100) |
| Khoản định kỳ, đổi giá (08) | 11/11 khoản, 0 báo nhầm, không tách đôi; đổi mức tiền 3/3 (Netflix tăng, Spotify giảm, lương tăng), 0 báo nhầm, điện nước là "biến động". Chỉ 3 tháng sao kê vẫn 11/11. Chạy lùi 9 tháng: ngày lần tới lệch trung bình 0,7 ngày. Trong app: gợi ý khoản cố định khi lập kế hoạch (kèm ngày lương), "Sắp trừ tiền" 7 ngày tới, nhắc đổi giá, "Đã trừ dd/mm" ở Túi tiền, mục "Khoản định kỳ" ở Báo cáo |

**Các quyết định thiết kế đã chốt** nằm trong `docs/decisions/`: 01 parser · 02 ghép cặp · 03 phân loại · 04 web · 05 MB Bank · 06 hai luồng · 07 kẹo dẻo (đã thay) · 08 định kỳ · 09 chuỗi chốt sổ · 10 giao diện cành mai · 11 giao diện B+, hồ sơ, ví, một nguồn số tiền · 12 demo tĩnh, Mai v3, đo trên dữ liệu thật · 13 chuyển động · 14 đo thật, ví tiết kiệm, hướng dẫn, xưng hô. Những quyết định quan trọng nhất:
- Dữ liệu nằm trong trình duyệt.
- Nhắc ngoài app qua lịch điện thoại, không cần máy chủ. Thông báo đẩy để khi deploy, máy chủ chỉ lưu giờ nhắc, không lưu tiền.
- Chưa tự lấy giao dịch từ ngân hàng (Thông tư 64 cần pháp nhân và hợp đồng với từng ngân hàng; trung gian như SePay chỉ thấy tiền vào với MB). Lý do đầy đủ ở quyết định 09.
- Chuỗi đo thói quen nhìn tiền, không phạt tiêu lố.
- Thu nhập không đều thì lấy tháng thấp nhất.

**Công thức "hôm nay còn tiêu được":**
- Tiền linh hoạt = thu nhập + thu nhập thêm tháng này − khoản cố định − để dành.
- Mức hôm nay = (tiền linh hoạt − đã tiêu trước hôm nay) ÷ số ngày còn lại, làm tròn xuống 1.000đ.
- Khoản cố định lấy từ khoản định kỳ (có mã `recurring`): chỉ đúng giao dịch của khoản đó không tính vào tiền linh hoạt (Netflix cố định, vé CGV cùng mục Giải trí vẫn linh hoạt).
- Khoản cố định tự gõ tay: cả danh mục của nó không tính vào tiền linh hoạt (như cũ). Khoản "chưa rõ" vẫn tính.
- Chia theo túi (11, sửa 03/11): mức hôm nay chia cho các túi theo phần còn lại của từng túi (túi đã lố cả tháng không có phần hôm nay); tiêu hôm nay trừ vào đúng túi của nó, túi nào tiêu quá phần hôm nay thì âm ("lố"), túi khác giữ nguyên. Phần chưa chia và khoản chưa rõ vào túi "Khác". Tổng các túi luôn bằng số to (làm tròn 1.000đ).

## 5. Chưa làm được, hạn chế đã biết

**Chưa làm:**
- Dự báo dòng tiền: đã có bản đầu (07/11, xem mục 6). Còn thiếu: chạy lùi trên sao kê thật; số dư khi ví không có cột số dư (MoMo, Techcombank mẫu); khoản thu không định kỳ.
- Trợ lý hỏi đáp bằng câu tự nhiên (mô-đun 6): câu hỏi phải dịch thành truy vấn chạy trên dữ liệu thật, không để mô hình tự bịa số.
- Vietcombank thật đã đọc được (16/11). File PDF in lại (không có lớp chữ) chưa đọc được.
- Thông báo đẩy của trình duyệt: cần đưa app lên mạng và một máy chủ nhỏ chỉ lưu giờ nhắc. Bot Zalo / Telegram và dùng trên nhiều máy: cần tài khoản và máy chủ lưu dữ liệu, tức là phải đổi quyết định "dữ liệu chỉ nằm trong trình duyệt". (Nhắc qua lịch điện thoại đã có.)
- Kỳ lương (17/11) áp cho "còn tiêu được", Túi tiền và dự báo (20/11); tổng kết tháng và báo cáo vẫn theo tháng dương lịch.
- Kế hoạch vẫn giống nhau mọi tháng (gợi ý tổng kết áp được bằng một nút từ 17/11, áp cho kế hoạch chung chứ không riêng tháng sau).
- Đăng nhập thật có mã hoá đầu-cuối (hiện là nhiều hồ sơ trên một máy, không mật khẩu).
- Quay video hoặc GIF demo cho CV.

**Hạn chế đã biết:**
- Tiền tự chuyển sang một ví chưa tải sao kê sẽ bị tính là chi tiêu. Đã giảm bằng cảnh báo thiếu ví, và cho người dùng chọn "Tự chuyển giữa tài khoản" khi dạy.
- Hai khoản cùng số tiền trong vòng 4 ngày có thể khớp chéo khi đối chiếu ghi tay với sao kê. Tổng tiền vẫn đúng, chỉ có thể lệch ghi chú.
- Dữ liệu chỉ ở một trình duyệt, xoá dữ liệu duyệt web là mất (đã có **sao lưu ra file có mật khẩu**, 05/11: Cài đặt → "Sao lưu và chuyển máy", màn chào có "Mình có file sao lưu", chuông nhắc khi quá 7 ngày; chưa đồng bộ tự động giữa 2 máy). Hồ sơ không có mật khẩu.
- Tên hiển thị từ sao kê không dấu vẫn không dấu ("Tra Gop"); đã bỏ hậu tố pháp nhân nước ngoài và mã hợp đồng / dãy số ở cuối.
- Rút tiền mặt: khoản ghi tay có tick "Trả bằng tiền mặt" trừ dần vào lần rút cùng tháng (07/11), phần chưa ghi vẫn tính "Rút tiền mặt". Khoản ghi tay KHÔNG tick thì vẫn đếm hai lần. Bản demo tĩnh chưa trừ (dữ liệu mẫu không có lần rút nào).
- Bản demo tĩnh: khi xem dữ liệu mẫu (không tải sao kê) vẫn chưa khớp ghi tay với dòng sao kê, chưa tính lại khoản định kỳ sau khi dạy em. Tải sao kê thật thì chạy đủ như máy chủ (Pyodide, 17/11), nhưng lần đầu cần mạng và tải khoảng 30MB.
- Thanh "Vừa hết, đồng nào cũng có chỗ" ở bước chia tiền dính đáy màn hình, lúc cuộn che tạm một dòng (cố ý: luôn thấy còn bao nhiêu chưa chia).
- Ảnh nút "Vườn Mai" của Alice chưa dùng: chữ in trong ảnh nên không đổi cỡ, máy đọc màn hình không đọc được. Ảnh Mai vẫy tay bản quay phải (`mai-avatar-chao-don-phai.png`) để dành.
- Luồng giao diện `scripts/e2e_flows.py` chưa chạy lại sau đợt 5 và 6 (máy hiện không có Playwright); đã thử tay trên trình duyệt.
- Khung chớp mắt ghép tự động: phóng to thì mép trên mắt phải hơi khác lọn mái (ở cỡ trong app không thấy). Chỉ mặt `mac-dinh` chớp mắt / nhép miệng được.
- Phân loại trên dữ liệu thật: 303 dòng của 4 người. Luật từ khoá chỉ đúng ~2–17% vì phần lớn là chuyển khoản vào tài khoản cá nhân của người bán; dạy theo người nhận (giả lập) lên ~47%. 30% nhãn là tiền vào gán mục chi (người dùng nghĩ theo "tiền này để làm gì"). Đã có mục "Cho vay, cho mượn" (07/11). Nạp ví ShopeePay / ZaloPay / MoMo vẫn "chưa rõ" (chính chủ gán nhãn cũng không thống nhất). Các chỉ số khác vẫn đo trên dữ liệu mô phỏng; người dùng thử mới là bạn bè dùng thử ngắn.
- Ví tiết kiệm: một mục tiêu; chỉ tự cộng giao dịch sao kê thuộc nhóm tích luỹ (ví sinh lời đang tính là tự chuyển). Dán tin nhắn: MB đã thử theo định dạng tin nhắn thật (thay số giả), ngân hàng khác chưa có mẫu thật.
- Không nhập tên chủ tài khoản thì ghép cặp chuyển ví yếu hơn hẳn (dữ liệu mẫu: 24/48 cặp phải hỏi lại người dùng, so với 0 khi có tên).
- Khoản định kỳ cần ít nhất 3 lần mới nhận ra. Đổi giá dưới 3% bị coi là cùng mức. Hai khoản biến động trả cho cùng một người nhận thì chỉ tách được phần cố định. Chưa chạy trên sao kê thật.

## 6. Sắp tới, theo thứ tự ưu tiên

Góp ý lần hai (17/10, người xem chưa có sao kê thật): chấm 8,2/10 cho portfolio, 6,5/10 cho sản phẩm; tính năng đang đi nhanh hơn bằng chứng. Nên ưu tiên bằng chứng trước, tính năng sau:

1. ~~Đưa lên GitHub, bật link demo~~ (xong 02/11; icon danh mục và cảnh Mai của Alice cũng đã vào app).
   - Việc nhỏ còn lại: chạy lại `scripts/e2e_flows.py` (cài Playwright) và cập nhật các bước đổi theo đợt 5–6; chụp lại ảnh README theo giao diện mới.
2. **Dữ liệu thật, vòng 3** (01/11: 4 người, 303 dòng, bảng ở README và quyết định 14; đã có Mai hỏi nhanh người nhận lặp lại). (a) ~~tiền vào "để làm gì"~~ (xong 07/11: dạy tiền vào là Thu nhập phụ / Nhận từ người khác thì Mai hỏi "cộng vào túi nào?", chỉ hỏi lúc dạy); (b) ~~mục "Cho vay / cho mượn"~~ (xong 07/11). Còn: (c) đo lại sau 2 tuần dùng thật: tỉ lệ khoản đã dạy được.
3. **Tin nhắn ngân hàng khác:** ~~mỗi ngân hàng vài tin nhắn, làm test riêng~~ (xong 16/11: BIDV, MB, TPBank, Techcombank, Vietcombank, VietinBank, ZaloPay). Thông báo đẩy MoMo xong 21/11 (chuyển đi, thanh toán QR, nhận chuyển khoản, nhận từ ví MoMo, nạp / rút ngân hàng là tự chuyển, Quỹ tiền thưởng là hoàn tiền). Còn: ACB, VPBank, ZaloPay nạp / rút. Ưu tiên: Vietcombank, Techcombank, VPBank, BIDV, VietinBank, ACB, TPBank; thêm thông báo đẩy của MoMo / ZaloPay.
   - ~~**Chia sẻ thẳng vào HeyMai**~~ (xong 07/11, Web Share Target): trên Android, PWA đã cài nhận văn bản từ nút "Chia sẻ" của app tin nhắn / app ngân hàng, mở sẵn Ghi nhanh đã điền. Không cần máy chủ. (iPhone chưa hỗ trợ, vẫn dán tay.)
4. ~~Phong bì tiền mặt~~ (xong 07/11, xem đợt 7). Thẻ "Tiền mặt chưa ghi" ở Hôm nay cũng xong (07/11, chỉ tính lần rút trong tháng).
5. ~~**Dự báo dòng tiền có chạy lùi**~~ (xong 07/11, `web/src/forecast.ts`, thẻ "Dự báo cuối tháng" ở Túi tiền). Chi cả tháng = đã chi + khoản định kỳ còn lại (đúng ngày) + chi linh hoạt mỗi ngày (trung vị 3 tháng trước) × số ngày còn lại; cuối tháng còn dư / thiếu sau để dành; số dư cuối tháng và ngày có thể âm tiền khi mọi ví có cột số dư (API trả thêm `balance_after`). Chạy lùi trên dữ liệu mẫu, đứng ở ngày 10 và 20 của 3 tháng cuối: sai trung bình **13,8%**, cách chia đều theo tốc độ đầu tháng sai 38,2%. Phần định kỳ đoán đúng tuyệt đối; sai số nằm ở chi linh hoạt (tháng có khoản mua lớn). Đã thử trung bình (13,2%) và theo khoảng ngày còn lại (14–20%); chọn trung vị vì dữ liệu thật hay có tháng đột biến. Mới đo trên dữ liệu mô phỏng.
6. **Người dùng thử 5–10 người trong 2 tuần** (gửi link https://heymai.pages.dev/; người mới vào trang chào, 07/11): nút xuất số liệu dùng ẩn danh (số lần mở, chốt sổ, ghi tay; không tiền, không tên) để biết thói quen chốt sổ có giữ được không.
7. **Sau đó:** khoá hồ sơ bằng mã PIN và mã hoá dữ liệu trong trình duyệt (WebCrypto); quỹ dự phòng theo năm (Tết, học phí, bảo hiểm); Dockerfile; tranh cảnh Mai cho màn trống; Mai cử động nhiều hơn (Rive, cần vẽ lại thành lớp); thêm ngân hàng thật khi có file mẫu.
8. **Ghi nhận từ góp ý ngoài (07/11), làm khi có số liệu dùng thử:**
   - Trang phục cho Mai: đổi bằng hạt mai (thưởng giữ chuỗi chốt sổ) hoặc bán thẳng, biết trước nhận gì (áo dài Tết…). **Không** gacha / quay may rủi bằng tiền thật (ngược lời hứa tiêu tiền có kiểm soát, gần cờ bạc), không trang phục hở hang (lệch tính cách Mai).
   - Bản Pro: khoá tính năng nâng cao (dự báo dòng tiền, báo cáo sâu), không giới hạn số ví. Cần một máy chủ nhỏ xác nhận thanh toán; kiểm tra trên máy thì ai cũng mở khoá được.
   - Đồng bộ nhiều máy (nếu làm): gộp theo từng khoản (mã + thời điểm sửa), không ghi đè cả file.
   - Không làm: đọc ảnh chụp màn hình (OCR trên máy nặng ~10MB, đọc sai số tiền; OCR trên mạng phá lời hứa dữ liệu không rời máy). Thông báo cục bộ theo giờ: web không có API, đã thay bằng nhắc qua lịch điện thoại; chỉ làm nếu đóng gói app (Capacitor).

## 7. Tài liệu và link

- **Repo:** `README.md`, `docs/decisions/01–14`, `docs/nghien-cuu/`, file này (`docs/TIEN-TRINH.md`).
- **Doc kế hoạch dự án** (lộ trình, chi tiết 6 mô-đun, tiêu chí, rủi ro, tuyến 2): https://claude.ai/code/artifact/be7c990a-e4e8-4294-b97d-5eae97bf4b7f
- **Sơ đồ hai luồng người dùng:** https://claude.ai/artifact/6hPoSLFKaRtnt7MGkGNKG7
- **Canvas các hướng giao diện** (Kẹo dẻo, Sticker, Vở ô ly; đều đã thay): https://claude.ai/artifact/5gqbajNSwJFFtvNHsHkazA
- **Canvas "HeyMai · Cành mai kể chuyện"** (hướng đang dùng; hàng trên cùng là bản chốt B+, 7 màn): https://claude.ai/artifact/1tkbPsi2rMgzw4jQSLKU37

## 8. Bản đồ code (cho AI ở chat mới)

```
src/vnfin/
  parsers/        mỗi nguồn một parser (VCB, TCB, MoMo mô phỏng; MB Bank thật)
  loader.py       nhận diện file, đọc CSV/XLSX, khử trùng, ghép
  transfers.py    ghép cặp tự chuyển, quyết định Đúng/Không phải của người dùng
  categorize.py   phân loại (data/category_rules.csv + quy tắc người dùng, kể cả @-TEN / @+TEN)
  manual.py       khoản ghi tay, khớp với dòng sao kê
  summary.py      số liệu theo tháng, tên hiển thị, từ khoá gợi ý
  recurring.py    khoản định kỳ: gom nhóm, chu kỳ, cố định / biến động, đổi giá, ngày lần tới, còn / ngừng
  evaluation.py   chấm điểm so với đáp án (kể cả _recurring_truth.csv)
src/vnfin_api/app.py   API: /api/health, /api/taxonomy, POST /api/inspect, POST /api/analyze (trả cả "recurring"
                       và "recurring_id" trên từng giao dịch), /mascot/{tên}
scripts/evaluate_recurring.py   chấm định kỳ: bật dần từng bước, 3 tháng, chạy lùi
web/src/
  store.tsx       trạng thái chung, lưu trình duyệt, gọi API
  planMath.ts     hôm nay còn tiêu được, gợi ý kế hoạch (dùng khoản định kỳ), cành mai
  recurring.ts    sắp trừ tiền, đổi giá gần đây
  streak.ts       chuỗi chốt sổ (hạt mai, chốt bù, mốc), tạo file lịch .ics và link Google Calendar
  persist.ts      localStorage + IndexedDB
  savings.ts      ví tiết kiệm: tiền đã để dành (ghi tay + sao kê nhóm tích luỹ), trạng thái cây, mỗi tháng cần bao nhiêu
  pages/          Landing, Onboarding, Home, Plan (Túi tiền), Transactions, Teach, Transfers, Reports, Settings
  components/     QuickAdd, Checkin (3 cách chỉnh, ô túi tiền), PlanWizard, Recurring, Streak (thẻ chuỗi, chốt bù, vườn mai),
                  Reminder (nhắc qua lịch), Upload, Nav, Flower, Money, Tx, ui,
                  TopBar (thanh trên, hồ sơ và ví, chuông việc đang chờ, PageTop: khối màu đầu trang theo tab sun/tim/oai/muc/over),
                  Today (phím tắt, túi hôm nay, thử trước khi mua), WeekBranch (cành mai tuần),
                  Recap (tổng kết tháng, ảnh chia sẻ, maiStories: câu Mai để ý thấy),
                  Pickers (ô chọn, lịch tự vẽ), Savings (chậu mai, ví tiết kiệm), Tour (Mai hướng dẫn lần đầu),
                  AskParty (Mai hỏi nhanh người nhận lặp lại ở Hôm nay)
web/public/       favicon.svg, icon-*.png, apple-touch-icon.png, manifest.json, brand/ (logo sáng/tối), mascot/
  styles.css      giao diện Cành mai B+: token sáng / "mực ấm" tối, khối màu đầu trang, ô số chính `.hero-key`, font SN Pro + Baloo 2
  mascot/         ảnh Mai: bộ v3 + tro-vui / tro-lo / canh-vuon / cam-so / khung-tron / khung-vuong / chao-vay (bảng trong mascot/README.md)
  summary.ts      số liệu tháng tính trong trình duyệt khi xem một ví (cùng cách với summary.py)
  quickParse.ts   gõ nhanh "phở 45k", đọc tin nhắn biến động số dư
web/public/sw.js  service worker: giữ vỏ app khi mất mạng, không lưu /api
web/tests/planMath.check.ts   kiểm tra phần tính toán (npm test), so với web/tests/fixtures/sample-analysis.json
scripts/export_sample.py      ghi file mẫu ở trên từ API trên dữ liệu mẫu
scripts/e2e_flows.py          34 bước luồng giao diện + chuyển động + tính năng mới bằng Playwright (HEYMAI_DEMO=1: 7 bước trên bản demo tĩnh)
scripts/du_lieu_that.py       đo trên sao kê thật: che / gan-nhan / cham (chỉ in tỉ lệ)
scripts/build_mascot.py       dựng ảnh Mai từ bản vẽ gốc (chuẩn hoá khung, viền kem, webp 512, ghép khung chớp mắt / hé miệng)
web/src/motion.ts             chuyển trang, số lăn, mưa cánh mai; kiểm tra "giảm chuyển động"
web/src/demo.ts               bản demo tĩnh: tính ghi tay, dạy em, chuyển ví trong trình duyệt
.github/workflows/ci.yml      CI: pytest, npm test, build thường + demo, luồng giao diện, chặn data/private
docs/anh/                     ảnh README (dữ liệu mẫu)
tests/            232 test Python, toàn dữ liệu giả
```
