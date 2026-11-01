# 12 · Bản demo tĩnh, Mai bộ v3, đo trên dữ liệu thật

**Trạng thái:** xong · 21/10/2026
**Kiểm tra:** 227 test Python · 97 phép kiểm tra phần tính toán (`cd web && npm test`) · 18 bước luồng giao diện trên bản thường và 6 bước trên bản demo chạy ở thư mục con như GitHub Pages (`scripts/e2e_flows.py`) · build thường không kéo theo mã demo

## Vì sao làm

Góp ý lần hai: tính năng đang đi nhanh hơn bằng chứng. Người xem phải chạy được máy chủ Python mới thấy app, và chưa có số nào đo trên dữ liệu thật ngoài một sao kê MB. Cùng đợt, Hoàng muốn làm lại linh vật (ảnh cũ lộ viền, lỗ, răng cưa) và đã nhờ Alice vẽ bộ v3.

## Bản demo tĩnh

- `npm run build:demo` ra `web/dist-demo/`, đường dẫn tương đối nên chạy được ở thư mục con (`https://<tên>.github.io/heymai/`). `.github/workflows/pages.yml` tự build và đưa lên GitHub Pages mỗi lần đẩy lên `main`.
- Không có máy chủ: dữ liệu mẫu là đúng file `web/tests/fixtures/sample-analysis.json` (kết quả API thật, test giữ luôn mới), nạp riêng khi cần (~24KB đã nén). Phần người xem thêm vào tính ngay trong trình duyệt (`web/src/demo.ts`): ghi tay, mục riêng, dạy em (áp cho đúng nhóm từ khoá), đúng / không phải cặp chuyển ví; số liệu tháng tính lại bằng `summary.ts` (đã khớp `summary.py`).
- Mở là vào dữ liệu mẫu, dải thông báo ghi "Bản demo" kèm link mã nguồn. Tải sao kê thì báo cần chạy app trên máy, không treo.
- Chưa làm trong demo, có ghi `shortcut:` trong code: khớp ghi tay với dòng sao kê, tính lại khoản định kỳ.
- Ảnh và mô tả khi dán link (Zalo, Messenger, LinkedIn): `og:*`, ảnh `web/public/og.jpg` 1200×630; địa chỉ tuyệt đối do workflow điền (`VITE_SITE_URL`).
- Service worker và manifest dùng đường dẫn tính theo thư mục của app, nên cùng một mã chạy cả ở gốc (máy chủ) lẫn thư mục con (Pages).

## Mai bộ v3

- Alice vẽ 15 biểu cảm, không viền, không đạo cụ rời (theo bảng yêu cầu). `scripts/build_mascot.py` đưa về cùng một khung (bề ngang tóc bằng nhau, mép trên tóc cùng hàng), làm đặc phần thân, thêm viền kem 6px quanh đường bao đã làm mượt, xuất webp 512 (~40KB, bản gốc ~1,5MB để ngoài repo). Avatar cắt từ `mac-dinh`.
- Viền kem thay cho viền trắng + tím cũ: rõ trên cả nền vàng và nền tối, nhẹ hơn. Không viền thì tóc tối chìm vào nền ban đêm.
- Đạo cụ (tim, sổ, sao, pháo giấy, chấm than, kính lúp, bóng đèn, vương miện) vẽ bằng SVG cạnh ảnh, viền kem bằng bộ lọc nở đường bao, để đợt animation cho chuyển động riêng. Tâm trạng cũ giữ nguyên tên trong code, chỉ đổi sang mặt mới + đạo cụ (bảng `LOOK` trong `web/src/components/ui.tsx`), nên không phải sửa chỗ gọi.
- Bỏ hẳn 11 sticker cũ cho cả app một nét vẽ.
- `mac-dinh-nham` / `mac-dinh-noi` không vẽ đè trên `mac-dinh` (mái, mắt khác nhau khắp nơi), nên chưa dùng để chớp mắt; tạm dùng làm "cười híp" và "đang nói". Cắt ghép vùng mắt không được vì mái tóc che ngang mắt.

## Đo trên dữ liệu thật

`scripts/du_lieu_that.py`, dữ liệu không rời máy, mỗi người một thư mục trong `data/private/`:

- `che`: giữ nguyên cấu trúc file (để làm parser ngân hàng mới), che tên người, số tài khoản, nội dung riêng. Chỉ giữ chữ thuộc danh sách từ khoá danh mục và chữ thường gặp trong sao kê; chữ nào cũng có thể là tên người (Tiến, Nam, Hoa, Hằng…) chỉ được giữ khi đi trong cụm ("chuyen tien", "hoa don"). Số tài khoản, mã giao dịch thành số giả cùng độ dài (khác nhau vẫn khác nhau). Mọi số tiền nhân cùng một hệ số bí mật 2–9: không ai biết số thật mà số dư vẫn khớp từng dòng, phần đọc file vẫn kiểm tra được.
- `gan-nhan`: lấy ngẫu nhiên ~100 giao dịch, chính chủ tài khoản điền danh mục đúng. Điều app đoán cất riêng (`gan-nhan.app.csv`) để người gán nhãn không bị dẫn dắt. Không ghi đè file đã gán nhãn.
- `cham`: bảng "mô phỏng với thật" cùng một cách đo cho hai cột (số dư khớp; phân loại đúng theo giao dịch và theo tiền; tỉ lệ chưa rõ; từng danh mục; nhầm nhiều nhất). Chỉ in tỉ lệ và số dòng, dán thẳng được vào README.
- CI chặn nếu có file nào trong `data/private` (trừ README) lọt lên Git.

## Tin nhắn MB thật

Hoàng gửi tin nhắn MB thật; test dùng bản thay tên, số tiền, số tài khoản bằng số giả, giữ nguyên định dạng. Số tiền, chiều tiền, ngày đã đúng từ trước. Thêm: ghi chú gọn (bỏ tiền tố `MBVCB.…`, `MBBIZ….IBPS.`, đuôi liên ngân hàng `.CT tu … toi … - Ma GD …`, mã ở đầu / cuối, giữ "thang 10/2026" và số nhà), ghi chú in hoa hết thì viết lại cho dễ đọc; "SMS Banking" vào Phí ngân hàng; "gia sư" là thu nhập phụ; nạp ví điện tử (`bank2wallet`, `CASHIN`) báo là tiền tự chuyển, không điền sẵn khoản chi.

## Chưa làm, vì sao

- **Số dư từ tin nhắn** (tin MB có sẵn số dư): ý hay nhưng là tính năng mới, để sau khi có bằng chứng.
- **Animation:** đã làm ở đợt 2 (quyết định 13).
- **LICENSE:** Hoàng chọn. Repo công khai mà không có giấy phép thì mặc định giữ mọi quyền.
