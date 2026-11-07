# HeyMai · Hướng dẫn cài và chạy (Windows, PowerShell)

Cập nhật 27/10/2026. Đã thử trên một thư mục trống: cài từ đầu theo đúng các bước dưới đây, 232 test Python, 107 phép kiểm tra giao diện, 34 bước kiểm tra luồng, chuyển động và tính năng mới bằng trình duyệt và 7 bước của bản demo tĩnh đều qua, app mở được ở http://localhost:8000.

**Bản 17/10 có thư viện Python mới (`defusedxml`, chặn file Excel độc):** nhớ chạy lại `pip install -r requirements.txt` sau khi chép code mới.

Cần có: **Python 3.10 trở lên** và **Node.js 20 LTS trở lên** (đã thử Node 22). Kiểm tra bằng `python --version` và `node --version`.

Mọi lệnh dưới đây gõ trong PowerShell, đứng ở thư mục dự án:

```powershell
cd "F:\project cá nhân\vn-finance-analyzer"
```

Đường dẫn có dấu cách và dấu tiếng Việt nên luôn để trong ngoặc kép.

---

## 1. Cài (làm một lần, và làm lại mỗi khi nhận code mới)

```powershell
.\.venv\Scripts\Activate.ps1          # bật môi trường Python của anh (đầu dòng hiện (.venv))
pip install -r requirements.txt
pip install -e .
cd web
npm install                           # cài thư viện giao diện (có 2 font mới: Be Vietnam Pro, Barlow Condensed)
npm run build                         # dựng giao diện vào web\dist
cd ..
```

Chưa có `.venv` thì tạo trước: `python -m venv .venv` rồi mới chạy dòng `Activate.ps1`.

## 2. Chạy app

```powershell
.\.venv\Scripts\Activate.ps1
python -m vnfin_api
```

Mở **http://localhost:8000**. Muốn tắt thì bấm `Ctrl + C` trong cửa sổ PowerShell.

Lần đầu mở, Mai chào và cho chọn: bắt đầu từ sao kê, lập kế hoạch, hoặc **"Xem thử với dữ liệu mẫu trước"** (nhanh nhất để xem giao diện).

## 3. Khi sửa giao diện (xem thay đổi ngay, không cần build)

Mở **hai** cửa sổ PowerShell:

```powershell
# cửa sổ 1: máy chủ
.\.venv\Scripts\Activate.ps1
python -m vnfin_api
```

```powershell
# cửa sổ 2: giao diện, tự tải lại khi lưu file
cd web
npm run dev
```

Mở **http://localhost:5173** (không phải 8000). Sửa xong muốn dùng ở cổng 8000 thì `npm run build` rồi khởi động lại cửa sổ 1.

## 4. Kiểm tra mọi thứ còn chạy đúng

```powershell
python -m pytest                      # mong đợi: 232 passed
cd web
npm test                              # mong đợi: 107 dòng "ok", không có dòng "FAIL"
npm run build                         # mong đợi: "built in ..."
cd ..
```

Các lệnh chấm điểm từng mô-đun (tuỳ chọn):

```powershell
python scripts/evaluate_parser.py        # đọc sao kê
python scripts/evaluate_transfers.py     # ghép cặp tự chuyển tiền
python scripts/evaluate_categories.py    # phân loại danh mục
python scripts/evaluate_recurring.py     # khoản định kỳ, đổi giá
```

Kiểm tra luồng giao diện bằng trình duyệt thật (tuỳ chọn; 34 bước trên dữ liệu mẫu: đổi ví, nút Back, bộ lọc trên địa chỉ, gõ nhanh, tổng kết tháng, tạo / đổi hồ sơ, mất mạng vẫn mở được, Mai chớp mắt, hộp thoại trượt / vuốt để đóng, chuyển trang, máy bật "giảm chuyển động", Mai hướng dẫn lần đầu, ví tiết kiệm cây mai, ô chọn giờ / lịch tự vẽ, xưng hô, khoản cố định điền sẵn):

```powershell
pip install playwright
python -m playwright install chromium
cd web; npm run build; cd ..
python -m vnfin_api                      # cửa sổ 1
python scripts/e2e_flows.py              # cửa sổ 2, mong đợi: 34 dòng "ok"
```

Sửa `src/vnfin/summary.py`, dữ liệu mẫu hay luật phân loại thì chạy lại `python scripts/export_sample.py` để ghi lại file mẫu `web/tests/fixtures/sample-analysis.json`, rồi sửa `web/src/summary.ts` cho khớp. `pytest` báo khi file mẫu cũ, `npm test` báo tháng nào hai bên lệch nhau.

Đưa repo lên GitHub thì `.github/workflows/ci.yml` tự chạy cả pytest, `npm test`, build và 18 bước luồng mỗi lần đẩy code, và chặn ngay nếu có file nào trong `data/private` lọt lên Git (mục 8).

Ảnh Mai trong `web/public/mascot/` không sửa tay: có bản vẽ gốc mới của Alice thì chạy `pip install pillow` rồi `python scripts/build_mascot.py <thư mục ảnh gốc>` (xem `web/public/mascot/README.md`).

## 5. Dùng sao kê thật

Đặt file sao kê (ví dụ file MB Bank `.xlsx`) vào `data\private\`. Thư mục này bị Git bỏ qua, không bao giờ lên GitHub.

- **Trong app:** tải file lên như bình thường. Máy chủ đọc xong là bỏ, không lưu lại.
- **Bằng lệnh:**

  ```powershell
  python scripts/build_transactions.py --samples data/private --out-dir data/private/processed
  ```

  Kết quả (bảng giao dịch, khoản định kỳ) nằm trong `data\private\processed\`.

**Đo trên sao kê thật của bạn bè** (mỗi người một thư mục `data\private\<tên>\`, hỏi ý bạn trước): xem `data/private/README.md`. Ba lệnh `python scripts/du_lieu_that.py che | gan-nhan | cham`. Không gửi file gốc vào chat; chỉ gửi bản đã che (để em làm phần đọc ngân hàng mới) và bảng kết quả của lệnh `cham` (chỉ có tỉ lệ).

## 6. Gặp lỗi thì xem ở đây

| Lỗi | Cách sửa |
| --- | --- |
| `Activate.ps1 cannot be loaded because running scripts is disabled` | Chạy một lần: `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`, chọn `Y`, rồi chạy lại |
| `No module named vnfin` hoặc `No module named fastapi` | Chưa bật `.venv` (đầu dòng không có `(.venv)`), hoặc chưa chạy `pip install -r requirements.txt` và `pip install -e .` |
| Mở localhost:8000 thấy `{"detail":"Not Found"}` | Chưa build giao diện: `cd web`, `npm run build`, rồi khởi động lại `python -m vnfin_api` |
| Giao diện vẫn là bản cũ / chữ vẫn font cũ | `cd web`, `npm install`, `npm run build`, khởi động lại máy chủ, rồi `Ctrl + F5` trên trình duyệt |
| `'npm' is not recognized` | Chưa cài Node.js: tải bản LTS ở nodejs.org, cài xong mở lại PowerShell |
| `Address already in use` / cổng 8000 bận | Còn một bản app đang chạy ở cửa sổ khác: tắt nó, hoặc chạy cổng khác: `$env:PORT=8001; python -m vnfin_api` |
| Ở cổng 5173 báo lỗi gọi API | Cửa sổ 1 (`python -m vnfin_api`) chưa chạy |
| Dữ liệu trong app lạ, muốn làm lại từ đầu | Trong app: Cài đặt → xoá dữ liệu (chỉ xoá hồ sơ đang dùng). Dữ liệu chỉ nằm trong trình duyệt |
| Đã build lại mà trình duyệt vẫn hiện giao diện cũ | App có service worker để mở được khi mất mạng. Tải lại trang lần nữa (bản mới được lấy về ở lần mở đầu tiên), hoặc `Ctrl + F5` |
| Muốn thêm sổ cho người khác (ví dụ bố mẹ) | Bấm nút tên mình ở góc trên (máy tính: đầu thanh bên) → Hồ sơ trên máy này → dấu cộng. Không có mật khẩu, chỉ dùng trên máy của mình |

## 7. Thư mục nào để làm gì

```
vn-finance-analyzer/
  src/vnfin/          đọc sao kê, ghép cặp, phân loại, khoản định kỳ (Python)
  src/vnfin_api/      máy chủ web (FastAPI): python -m vnfin_api
  web/                giao diện (React + Vite)
    src/styles.css      giao diện "Cành mai kể chuyện"
    public/mascot/      ảnh Mai (dựng bằng scripts/build_mascot.py, không sửa tay)
    public/brand/       logo sáng / tối
  tests/              test Python (python -m pytest)
  web/tests/          kiểm tra phần tính kế hoạch, chuỗi, cành mai (npm test)
  scripts/            lệnh chấm điểm, dựng bảng giao dịch
  data/samples/       sao kê mô phỏng (được lên Git)
  data/private/       sao kê THẬT của anh (Git bỏ qua)
  docs/TIEN-TRINH.md  tiến trình, việc tiếp theo
  docs/decisions/     các quyết định thiết kế 01 → 13
  docs/nghien-cuu/    báo cáo tìm hiểu (chuyển động)
  .github/workflows/  CI (kiểm tra mỗi lần đẩy code)
```

## 8. Đưa lên GitHub (công khai) và có link demo

Làm một lần. **Bước 3 là quan trọng nhất:** repo công khai thì ai cũng xem được cả lịch sử commit, lỡ đẩy sao kê thật lên một lần là lộ vĩnh viễn, xoá sau cũng không hết.

**1. Tạo repo trống.** Đăng nhập github.com → nút **New** → tên `heymai`, chọn **Public**, **không** tick "Add a README" (để trống hoàn toàn).

**2. Đặt tên người commit.** Email trong commit ai cũng xem được, nên dùng email ẩn của GitHub: github.com → Settings → Emails → tick "Keep my email addresses private", chép địa chỉ dạng `...@users.noreply.github.com`.

```powershell
git config --global user.name "Tran Hoang"
git config --global user.email "<địa chỉ noreply vừa chép>"
cd "F:\project cá nhân\vn-finance-analyzer"
git status            # báo "not a git repository" thì chạy: git init
```

**3. Kiểm tra sao kê thật không lọt.**

```powershell
git log --all --oneline -- data/private     # phải KHÔNG in ra gì (thư mục mới git init thì luôn trống)
git add .
git ls-files data/private                   # chỉ được in đúng một dòng: data/private/README.md
git status                                  # đọc lướt: không có file .xlsx / .csv sao kê thật nào ngoài data/samples
```

Lệnh đầu in ra commit nào, hoặc lệnh thứ ba in thêm file khác ngoài README: **dừng lại, chưa đẩy**, gửi em kết quả để xoá khỏi lịch sử trước.

**4. Commit và đẩy lên.**

```powershell
git commit -m "HeyMai: bản công khai đầu tiên"
git branch -M main
git remote add origin https://github.com/<tên-github-của-anh>/heymai.git
git push -u origin main                     # lần đầu Git mở trình duyệt để anh đăng nhập
```

**5. Bật link demo.** Trên Cloudflare: Workers & Pages → Create → "Looking to deploy Pages?" → Import an existing Git repository → chọn repo. Framework preset None, Build command `npm run build:demo`, Build output `dist-demo`, Root directory `web`, biến `NODE_VERSION=20` và `VITE_SITE_URL=https://<tên-dự-án>.pages.dev/`. Từ đó mỗi lần đẩy code lên `main`, demo tự cập nhật (repo private vẫn được).

Bản demo chạy hoàn toàn trên trình duyệt với dữ liệu mẫu: xem số liệu, đổi ví, lập kế hoạch, ghi tay, dạy em, tổng kết tháng đều được; tải sao kê thì báo cần chạy app trên máy. Thử trên máy trước khi đẩy: `cd web; npm run build:demo` rồi mở thư mục `web/dist-demo` bằng một máy chủ tĩnh (ví dụ `python -m http.server --directory dist-demo`).

