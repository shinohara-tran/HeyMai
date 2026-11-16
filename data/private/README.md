# Sao kê thật để ở đây

Thư mục này **bị Git bỏ qua** (xem `.gitignore`): mọi file đặt ở đây sẽ không bao giờ bị commit hay đẩy lên GitHub, trừ chính file README này. CI cũng chặn nếu có file nào ở đây lọt lên Git.

Sao kê thật chứa số tài khoản, số dư, tên người nhận. Đừng bao giờ đặt chúng ở `data/samples/` hay bất kỳ chỗ nào khác trong repo.

## Sao kê của anh

```bash
python scripts/build_transactions.py --samples data/private --out-dir data/private/processed
```

Kết quả ghi vào `data/private/processed/`, cũng nằm trong vùng bị Git bỏ qua.

## Đo HeyMai trên sao kê của bạn bè

Hỏi ý bạn trước: file chỉ nằm trên máy anh, chỉ để đo độ chính xác; thứ đưa ra ngoài chỉ là tỉ lệ đúng / sai, không có số tiền hay tên ai; bạn muốn xoá lúc nào thì xoá.

Mỗi người một thư mục, ví dụ `data/private/minh/`, chép các file sao kê (.xlsx / .csv) của bạn ấy vào. `--ten` là họ tên chủ tài khoản đúng như sao kê in ra.

1. **Ngân hàng app chưa đọc được** (app báo không nhận ra file): che thông tin rồi gửi bản đã che cho Fiona viết phần đọc.

   ```bash
   python scripts/du_lieu_that.py che data/private/minh/sao-ke.xlsx --ten "LE VAN MINH"
   ```

   Ra `sao-ke.da-che.xlsx` cạnh file gốc: tên người, số tài khoản, nội dung riêng thành `XXX` / số giả; mọi số tiền nhân cùng một hệ số bí mật (số dư vẫn khớp từng dòng). **Mở ra xem lại trước khi gửi.** File `.xls` cũ thì mở bằng Excel rồi Lưu thành `.xlsx`; PDF thì chưa đọc được.

2. **Gán nhãn** (chính chủ tài khoản làm, khoảng 100 dòng, 10–15 phút):

   ```bash
   python scripts/du_lieu_that.py gan-nhan data/private/minh --ten "LE VAN MINH"
   ```

   Mở `gan-nhan.csv` bằng Excel, điền cột `danh_muc` bằng một tên trong `danh-muc.csv` (không nhớ khoản nào thì ghi `?`), lưu lại dạng CSV. App đoán gì được cất riêng trong `gan-nhan.app.csv` để người gán nhãn không bị dẫn dắt.

3. **Chấm** (gộp được nhiều người):

   ```bash
   python scripts/du_lieu_that.py cham data/private/minh data/private/lan --ten "LE VAN MINH" --ten "TRAN THI LAN"
   ```

   In bảng "mô phỏng với thật": số dòng có số dư khớp, phân loại đúng theo giao dịch và theo tiền, tỉ lệ "chưa rõ", từng danh mục, nhầm nhiều nhất. Hai cột "thật": **lần đoán đầu** (cất từ lúc xuất file, khách quan) và **luật hiện tại** (chạy lại; nếu luật đã chỉnh sau khi xem chính các dòng này thì số lạc quan hơn thực tế). `--ten` là tên chủ các tài khoản, để nhận ra tiền tự chuyển. Chỉ có tỉ lệ và số dòng: dán thẳng bảng này cho Fiona.

   Danh sách danh mục đã có thêm **"Nhận từ người khác"** (tiền người khác chuyển đến). Người gán nhãn mới thì xuất lại `danh-muc.csv` bằng `gan-nhan` để họ thấy mục này.

Đọc được sao kê thật **MB Bank, BIDV, Techcombank, Vietcombank (.xlsx)**. MoMo hiện mới chạy trên dữ liệu mô phỏng. File PDF "in ra PDF" không có lớp chữ: xin bản Excel từ app ngân hàng.
