<img src="web/public/brand/logo.svg" alt="HeyMai" height="72">

# HeyMai · Phân tích hành vi tài chính cá nhân từ sao kê ngân hàng Việt Nam

**Dùng thử ngay trên trình duyệt (dữ liệu mẫu, không cần cài):** https://shinohara-tran.github.io/HeyMai/

*Tiền đi đâu, Mai kể anh nghe.* Mã nguồn dùng tên gói `vnfin` (xử lý dữ liệu) và `vnfin_api` (máy chủ web); HeyMai là tên app người dùng thấy.

Đọc sao kê của nhiều ngân hàng, ví điện tử về một bảng giao dịch chung, loại tiền tự chuyển giữa các ví, phân loại chi tiêu, tự tìm các khoản định kỳ (tiền nhà, trả góp, Netflix…) và báo khi dịch vụ đổi giá; rồi giúp người dùng lập kế hoạch tháng và mỗi ngày biết mình **còn tiêu được bao nhiêu**.

> Công cụ cá nhân, đang làm. Đọc được sao kê thật MB Bank, BIDV, Techcombank; Vietcombank, MoMo hiện chạy trên dữ liệu mô phỏng.
>
> **Số liệu nào là thật, số liệu nào là mô phỏng:** mọi con số trong bảng "Trạng thái" đo trên **dữ liệu mô phỏng** tự sinh (có đáp án để chấm), trừ dòng "Đọc sao kê thật" đo trên **một** sao kê MB Bank thật của chủ dự án. Sao kê thật không bao giờ nằm trong repo, ảnh chụp hay bản demo. Chưa có người dùng thật, nên không có số liệu người dùng nào ở đây.

<img src="docs/anh/dien-thoai.webp" alt="HeyMai trên điện thoại: Hôm nay còn tiêu được (sáng và tối), bảng Hồ sơ và ví, Giao dịch, trạng thái lỡ tiêu quá">

<img src="docs/anh/may-tinh.webp" alt="HeyMai trên máy tính: trang Hôm nay với khối số còn tiêu được, cành mai tuần, phong bì hôm nay, sắp trừ tiền, vườn mai">

*Ảnh chụp trên dữ liệu mẫu (người giả định "An"), không phải sao kê thật.*

## Hai cách bắt đầu

Không liên kết được ngân hàng, nên app có hai cửa vào, gặp nhau ở một vòng lặp hằng ngày:

- **Có sao kê:** làm quen (xưng hô, giao diện, đang dùng ví nào, tên chủ tài khoản) → tải file, app đọc thử từng file và nhắc khi thiếu ví → kết quả đầu tiên → kế hoạch tháng gợi ý từ chi tiêu thật.
- **Chưa có sao kê:** làm quen → thu nhập → khoản cố định → để dành → chia phần còn lại cho từng danh mục (chia vừa hết mới chốt được, thêm được mục riêng).
- **Mỗi ngày:** "Hôm nay còn tiêu được X" · ghi nhanh một khoản trong một hai chạm (gõ tắt `50k`, `1tr5`) · buổi tối Mai hỏi thăm, vượt kế hoạch thì đưa ba cách chỉnh · ngày nào có ghi chép và tiêu trong mức thì cành mai nở thêm một bông · tải sao kê mới thì khoản ghi tay tự khớp với dòng sao kê để không đếm hai lần.
- **Không để quên:** chuỗi chốt sổ (tiêu lố vẫn giữ chuỗi), hạt mai giữ chuỗi ngày quên, chốt bù trong 2 ngày, vườn mai và huy hiệu, nhắc mỗi tối qua lịch điện thoại ([quyết định](docs/decisions/09-chuoi-chot-so.md)).
- **Ít việc tay:** gõ một dòng "phở bò 45k" hoặc dán tin nhắn biến động số dư là điền sẵn khoản ghi; "thử trước khi mua" xem món sắp mua ảnh hưởng các ngày còn lại thế nào; đầu tháng có tổng kết tháng trước kèm ảnh chia sẻ (mặc định giấu số tiền).
- **Nhiều hồ sơ, nhiều ví:** nhiều hồ sơ trên cùng máy (sổ riêng, không mật khẩu); xem tiền của tất cả ví hoặc từng ví ([quyết định](docs/decisions/11-b-plus-ho-so-vi.md)).

Quyết định thiết kế: [`docs/decisions/06-hanh-trinh.md`](docs/decisions/06-hanh-trinh.md).

## Trạng thái

| Mô-đun | Trạng thái | Kết quả |
| --- | --- | --- |
| Parser 3 định dạng | ✅ Xong | 691/691 giao dịch khớp, đối chiếu số dư 170/170 |
| Ghép cặp tự chuyển tiền | ✅ Xong | 48/48 cặp, 0 ghép nhầm; không loại thì đếm lố 45% chi tiêu |
| Phân loại danh mục | ✅ Xong | test 77,5% theo giao dịch, 96% theo tiền; đúng 97% khi đã quyết |
| Giao diện web | ✅ "Cành mai kể chuyện" B+ | điện thoại + máy tính, sáng / tối, khối màu đầu trang chứa số "còn tiêu được" và cành mai tuần, thẻ nổi, đổi hồ sơ / ví ở thanh trên, mở được khi mất mạng ([10](docs/decisions/10-giao-dien-canh-mai.md), [11](docs/decisions/11-b-plus-ho-so-vi.md)) |
| Đọc sao kê thật | ✅ MB Bank, BIDV, Techcombank (.xlsx) | 4 sao kê thật (chủ dự án + 3 người quen): đọc đủ mọi giao dịch, số dư khớp từng dòng ở cả 4 |
| Hành trình 2 luồng + kế hoạch tháng | ✅ Bản đầu | làm quen, kế hoạch, ghi nhanh, hỏi thăm buổi tối, khớp ghi tay với sao kê, xác nhận cặp chuyển ví |
| Khoản định kỳ, đổi giá | ✅ Xong | 11/11 khoản, 0 báo nhầm; đổi giá 3/3, 0 báo nhầm; chỉ 3 tháng sao kê vẫn 11/11 ([quyết định](docs/decisions/08-dinh-ky.md)) |
| Chuỗi chốt sổ, nhắc qua lịch | ✅ Xong | hạt mai, chốt bù, vườn mai, file lịch .ics / Google Calendar ([quyết định](docs/decisions/09-chuoi-chot-so.md)) |
| Tổng kết tháng (kế hoạch với thực tế) | ✅ Bản đầu | số ngày nở hoa, túi lố, gợi ý chỉnh, ảnh chia sẻ |
| Dự báo dòng tiền | | |
| Kiểm tra tự động | ✅ CI GitHub Actions | 232 test Python · 107 phép kiểm tra web, gồm so khớp `summary.ts` với `summary.py` cả 12 tháng dữ liệu mẫu · 34 bước luồng giao diện, chuyển động và tính năng mới bằng Playwright (`scripts/e2e_flows.py`) + 7 bước trên bản demo tĩnh · chặn nếu sao kê thật lọt lên Git |
| Chuyển động | ✅ Đợt 2 | Mai chớp mắt, nhép miệng, nảy / cúi theo tâm trạng; đạo cụ động; số "còn tiêu được" lăn; chuyển trang; hộp thoại trượt và vuốt để đóng; mưa cánh mai ở mốc chuỗi; không thư viện, tôn trọng "giảm chuyển động", mọi chuyển động tự chạy dưới 5 giây ([quyết định](docs/decisions/13-chuyen-dong.md), [tìm hiểu](docs/nghien-cuu/chuyen-dong.md)) |
| Bản demo tĩnh | ✅ [Mở demo](https://shinohara-tran.github.io/HeyMai/) | chạy hoàn toàn trên trình duyệt với dữ liệu mẫu, tự đưa lên GitHub Pages mỗi lần đẩy code ([quyết định](docs/decisions/12-demo-mascot-du-lieu-that.md)) |
| Đo trên dữ liệu thật | ✅ 4 người, 303 dòng chính chủ gán nhãn | BIDV ×2, MB, Techcombank; đọc 330/330 giao dịch, số dư khớp từng dòng. **Luật từ khoá trên người chưa dùng để chỉnh** (2 người): 7% → 9% và 2% đúng theo số giao dịch. Cả 4 người với luật hiện tại: 16,8% (mô phỏng: 77,5%). Lý do: sao kê thật phần lớn là chuyển khoản / quét QR vào tài khoản cá nhân của người bán, chữ không nói món gì. **Giả lập đã dạy theo người nhận: 46,5% theo giao dịch, 55,7% theo tiền**, nên app chủ động hỏi người nhận lặp lại ngay ở Hôm nay. 30% nhãn là tiền vào được gán mục chi ("mẹ gửi tiền nhà" → Nhà ở): người dùng nghĩ theo "tiền này để làm gì". Cách đo: [`scripts/du_lieu_that.py`](scripts/du_lieu_that.py) ([quyết định](docs/decisions/14-du-lieu-that-vi-tiet-kiem.md)) |
| Ví tiết kiệm, hướng dẫn lần đầu, xưng hô | ✅ Đợt 3 | chậu mai ở thanh trên lớn theo tiền để dành (héo khi rút ra, rũ khi tiêu lố, trổ bông khi đủ); Mai chỉ từng chỗ ở lần đầu mở mỗi trang; xưng hô mặc định bạn – mình, có cô / chú / bác / ông / bà – cháu và tự đặt; khoản cố định điền sẵn; ô chọn, lịch, giờ tự vẽ thay ô của trình duyệt ([quyết định](docs/decisions/14-du-lieu-that-vi-tiet-kiem.md)) |

Quyết định thiết kế của từng mô-đun: [`docs/decisions/`](docs/decisions/).

## Chạy thử

Hướng dẫn từng bước cho Windows / PowerShell, kèm bảng xử lý lỗi hay gặp: [`docs/HUONG-DAN-CHAY.md`](docs/HUONG-DAN-CHAY.md).

```bash
pip install -r requirements.txt && pip install -e .
cd web && npm install && npm run build && cd ..   # build giao diện (một lần)
python -m vnfin_api                               # mở http://localhost:8000
```

Lần đầu mở, Mai chào và cho chọn: bắt đầu từ sao kê, lập kế hoạch, hoặc xem thử dữ liệu mẫu. Không cần tài khoản: hồ sơ, kế hoạch, khoản ghi tay và file sao kê lưu ngay trong trình duyệt; máy chủ đọc file xong là bỏ, không giữ lại gì.

Khi sửa giao diện: chạy `python -m vnfin_api` ở một cửa sổ và `cd web && npm run dev` ở cửa sổ khác, mở http://localhost:5173 (tự gọi API ở cổng 8000).

```bash
python scripts/evaluate_transfers.py   # chấm ghép cặp tự chuyển, kèm bảng so sánh từng tín hiệu
python scripts/evaluate_recurring.py   # chấm khoản định kỳ: bật dần từng bước, 3 tháng, đoán lần trừ tiền kế tiếp
python -m pytest                       # 206 test
cd web && npm test                     # kiểm tra phần tính kế hoạch, khoản định kỳ, chuỗi chốt sổ, file lịch, cành mai, ô nhập tiền
```

Các lệnh khác:

```bash
python data/generator/gen_statements.py     # sinh lại dữ liệu mẫu
python scripts/build_transactions.py        # bảng giao dịch đã ghép cặp + phân loại + khoản định kỳ → data/processed/
python scripts/evaluate_parser.py           # chấm parser so với đáp án
python scripts/evaluate_categories.py       # chấm phân loại danh mục (tập dev)
python scripts/reconcile_vcb.py             # đối chiếu số dư Vietcombank
python scripts/reconcile_vcb.py --no-dedup  # xem vì sao phải khử trùng
```

## Dùng với sao kê thật

Đặt file sao kê vào `data/private/` — thư mục này **bị Git bỏ qua**, không bao giờ lên GitHub:

```bash
python scripts/build_transactions.py --samples data/private --out-dir data/private/processed
```

Gặp cửa hàng hay bị xếp "chưa rõ" thì dạy một lần trong `data/private/user_rules.csv`:

```csv
tu_khoa,danh_muc
KATINAT,an_uong
CHU NHA,nha_o
```

Định dạng thật đang đọc được: **MB Bank**, **BIDV**, **Techcombank** (file .xlsx tải từ app / web ngân hàng). Vietcombank, MoMo hiện chỉ đọc định dạng CSV mô phỏng; mỗi ngân hàng thật cần một file mẫu để viết parser riêng.

Với sao kê có cột người nhận (MB), dạy theo người nhận bằng `@-TEN` (tiền ra) hoặc `@+TEN` (tiền vào):

```csv
tu_khoa,danh_muc
@-NGUYEN VAN A,an_uong
@+CONG TY ABC,luong
```

## Dùng trong code

```python
from vnfin import load_statements
from vnfin.transfers import MatchConfig, flow_totals, match_transfers

tx = load_statements(["vietcombank.csv", "techcombank.csv", "momo.csv"]).transactions
result = match_transfers(tx, MatchConfig(owner_names=("NGUYEN MINH AN",)))

result.pairs[["transfer_id", "from_source", "to_source", "amount_sent", "status", "evidence"]]
flow_totals(result.transactions).net_out    # tổng tiền ra sau khi loại tiền tự chuyển
```

Không cần chỉ định ngân hàng: hệ thống tự nhận diện từ tên cột. Mỗi cặp tự chuyển kèm lời giải thích vì sao được ghép, ví dụ `khớp số tiền · cùng ngày · bên chuyển nhắc tới MoMo · bên nhận nhắc tới Vietcombank`.

## Dữ liệu

Dữ liệu là **mô phỏng**. Sao kê thật chứa số tài khoản, tên người nhận và số dư nên không thể công khai. Bộ sinh trong `data/generator/` tạo 12 tháng giao dịch theo đúng ba định dạng xuất file thật, gài sẵn các trường hợp khó: chuyển tiền giữa các tài khoản của chính mình, gửi tiết kiệm (tiền rời tài khoản nhưng không phải chi tiêu), bản ghi trùng, dịch vụ đổi giá giữa kỳ, chi tiêu đột biến. Ba tháng cuối có những cửa hàng chưa từng xuất hiện trước đó, để kiểm tra bộ phân loại có tổng quát hoá được hay chỉ học thuộc lòng.

`data/samples/_ground_truth.csv` là đáp án (cột `ma_dinh_ky` đánh dấu 11 khoản định kỳ), `data/samples/_recurring_truth.csv` là đáp án từng khoản định kỳ và các lần đổi mức tiền. Hai file này **chỉ** dùng để chấm điểm, không mô-đun xử lý nào được đọc.

## Cấu trúc

```
data/generator/      bộ sinh dữ liệu mô phỏng
data/samples/        ba file sao kê mẫu + đáp án
data/private/        sao kê THẬT — bị Git bỏ qua
src/vnfin/
  parsers/           một parser cho mỗi nguồn (VCB, TCB, MoMo mô phỏng; MB Bank thật)
  loader.py          nhận diện, đọc, khử trùng, ghép
  schema.py          schema chuẩn mọi mô-đun dùng chung
  transfers.py       ghép cặp tiền tự chuyển giữa các tài khoản
  taxonomy.py        nhóm và danh mục (đọc từ data/taxonomy.csv)
  categorize.py      phân loại danh mục (luật trong data/category_rules.csv)
  text.py            chuẩn hoá mô tả (bỏ dấu, viết hoa)
  checks.py          đối chiếu số dư
  summary.py         số liệu theo tháng, tên hiển thị, từ khoá gợi ý
  manual.py          khoản ghi tay, khớp với dòng sao kê
  recurring.py       khoản định kỳ, dịch vụ đăng ký, đổi giá, ngày trừ tiền kế tiếp
  evaluation.py      chấm điểm so với đáp án
src/vnfin_api/       API FastAPI, phục vụ luôn giao diện đã build
web/                 giao diện React + TypeScript
  src/pages/         màn chào, làm quen, tổng quan, kế hoạch, giao dịch, dạy em, chuyển ví, báo cáo, cài đặt
  src/planMath.ts    tính kế hoạch: hôm nay còn tiêu được bao nhiêu (chia theo túi), cành mai tuần này, gợi ý kế hoạch, thử trước khi mua
  src/summary.ts     số liệu tháng khi xem một ví (cùng cách tính với summary.py)
  src/quickParse.ts  gõ nhanh "phở 45k", đọc tin nhắn biến động số dư
  src/recurring.ts   sắp trừ tiền, đổi giá gần đây (dùng kết quả khoản định kỳ của máy chủ)
  src/streak.ts      chuỗi chốt sổ, hạt mai, chốt bù, mốc huy hiệu; file lịch nhắc chốt sổ
  src/persist.ts     lưu trong trình duyệt (localStorage + IndexedDB), nhiều hồ sơ trên một máy
  tests/             kiểm tra phần tính kế hoạch (npm test)
  public/mascot/     ảnh linh vật theo tâm trạng (bản tạm)
  public/brand/      logo chữ bản sáng / tối (bộ logo v1.1); favicon, icon, manifest nằm ngay trong public/
scripts/             các lệnh chạy
tests/
docs/decisions/      quyết định thiết kế từng mô-đun
```
