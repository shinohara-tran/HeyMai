# Thổi hồn HeyMai bằng chính trình duyệt

Vào cuối 2026, HeyMai không cần thư viện animation nào. Bốn khối có sẵn trong trình duyệt đủ cho mọi nhu cầu với 0 kB: View Transitions cho chuyển trang hash, `@starting-style` + `transition` cho phần tử xuất hiện, Web Animations API (`element.animate()`) cho hiệu ứng thoát, bottom sheet và phản ứng của Mai, và một `<canvas>` duy nhất cho cánh hoa. Lựa chọn thư viện gọn nhất còn đáng cân nhắc là Motion `m` + `LazyMotion`, vẫn tốn khoảng 29–43 kb. Mọi chuyển động chỉ chạm `transform` và `opacity`, và nằm trong dải 100–400 ms của token Material 3: 100 ms cho phản hồi chạm, 300–400 ms mở sheet với emphasized-decelerate, 200–250 ms đóng sheet. Chỉ các mốc hiếm (chuỗi 7/30/100/365 ngày, tổng kết tháng) mới được kéo dài quá 1 s. Nguyên tắc quan trọng nhất lại không thuộc về kỹ thuật: ăn mừng thói quen như điểm danh, giữ trong mức "còn tiêu được" hay khép lại tháng, và không bao giờ ăn mừng việc chi tiền. Robinhood đã phải gỡ confetti vì đúng lỗi này năm 2021. Với Mai, nút thắt là bộ ảnh chứ không phải code. Mười lăm ảnh sinh độc lập, không thẳng hàng, sẽ lộ "bóng ma" khi đổi khung. Cách sửa là đưa tất cả về một canvas chuẩn rồi inpaint riêng vùng mắt và miệng. Sau bước đó, Mai thở, chớp mắt khoảng 120 ms mỗi 2–6 s, nói bằng 3–4 khung miệng và phản ứng qua WAAPI, tất cả không cần runtime ngoài. Về tiếp cận, vòng idle chạy quá 5 s song song với nội dung rơi vào WCAG 2.2.2 cấp A, nên cần cơ chế dừng cho mọi người dùng. Còn "giảm chuyển động" nghĩa là thay chuyển động không gian bằng fade, không phải tắt sạch.

## Bốn API có sẵn thay cả thư viện, miễn là có dự phòng đúng chỗ

Bức tranh hỗ trợ vào tháng 10/2026 chia làm hai nhóm. Nhóm thứ nhất đã Baseline và dùng được ngay sau một lần kiểm tra tính năng. Nhóm thứ hai mới chỉ có trên Chromium và chỉ nên dùng như phần tăng cường. Trên Android tầm trung, Chrome và Samsung Internet đời mới nằm trọn ở nhóm thứ nhất. iOS Safari và Firefox chính là lý do bắt buộc phải có dự phòng.

| Tính năng | Hỗ trợ (caniuse, 10/2026) | Phủ toàn cầu | Vai trò trong HeyMai |
|---|---|---|---|
| `document.startViewTransition` (cùng tài liệu) | Chrome/Edge 111, Safari 18, Firefox 144, Samsung Internet 23; UC Browser không | 92.9% | Chuyển trang hash, sau kiểm tra tính năng ([caniuse](https://caniuse.com/view-transitions)) |
| `ViewTransition.types` | Chrome 125, Safari 18.2, Firefox 147, Samsung 27 | 90.05% | Phân biệt chiều tiến/lùi, luôn gọi qua `?.` ([caniuse](https://caniuse.com/mdn-api_viewtransition_types)) |
| `@starting-style` | Chrome 117, Safari 17.5, Firefox 129, Samsung 24 | 93.05% | Hiệu ứng vào của sheet, toast, thẻ ([caniuse](https://caniuse.com/mdn-css_at-rules_starting-style)) |
| `transition-behavior: allow-discrete` | Chrome 117, Safari 17.4, Samsung 24; Firefox 129 một phần | 90.97% (+2.16% một phần) | Chuyển cả `display:none` ([caniuse](https://caniuse.com/mdn-css_properties_transition-behavior)) |
| `overlay` | Chỉ Chrome/Edge 117, Samsung 24; mọi Safari và Firefox đều không | 74.25% | Không dựa vào; đóng dialog bằng WAAPI ([caniuse](https://caniuse.com/mdn-css_properties_overlay)) |
| `interpolate-size` / `calc-size()` | Chỉ Chrome/Edge 129, Samsung 28 | 71.74% | Tăng cường khi mở rộng tới `height:auto` ([caniuse](https://caniuse.com/mdn-css_properties_interpolate-size)) |
| `animation-timeline` (scroll-driven) | Chrome/Edge 115, Safari 26, Samsung 23; Firefox mới liệt kê từ 161 | 87.84% | Chỉ để trang trí, bọc trong `@supports` ([caniuse](https://caniuse.com/mdn-css_properties_animation-timeline)) |

### View Transitions cho chuyển trang hash, bọc `flushSync` vì app còn ở React 18

View Transitions cùng tài liệu đạt **Baseline Newly available ngày 14/10/2025**, khi Firefox 144 phát hành với `startViewTransition`, `view-transition-name`, `view-transition-class` và `match-element`. Bản Firefox đầu tiên này chưa có types ([web.dev](https://web.dev/blog/same-document-view-transitions-are-now-baseline-newly-available)). `ViewTransition.types` chỉ thành Baseline từ **tháng 1/2026** ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/ViewTransition/types)). React có component `<ViewTransition>` ổn định từ **React 19.3 (9/9/2026)**, nhưng component này chỉ animate những cập nhật được đánh dấu là Transition ([react.dev](https://react.dev/blog/2026/09/09/react-19-3)). HeyMai đang ở React 18 nên chưa dùng được. Con đường thực tế là một helper nhỏ, đúng như hướng dẫn của Chrome: gọi `flushSync` trong callback để state áp dụng đồng bộ, và cập nhật DOM ngay lập tức khi API không tồn tại ([Chrome for Developers](https://developer.chrome.com/docs/web-platform/view-transitions/same-document)).

```tsx
import { flushSync } from 'react-dom';

export function withTransition(update: () => void, type?: string) {
  if (!document.startViewTransition) { update(); return; }   // UC Browser, Safari < 18, Samsung < 23
  const vt = document.startViewTransition(() => flushSync(update));
  if (type) vt.types?.add(type);       // Safari < 18.2, Firefox < 147, Samsung < 27: không có types
  vt.ready.catch(() => {});            // animation bị bỏ qua (vd. trùng view-transition-name); DOM vẫn đã cập nhật
}

// trong App:
useEffect(() => {
  const onHash = () => withTransition(() => { setRoute(parseHash(location.hash)); scrollTo(0, 0); });
  addEventListener('hashchange', onHash);
  return () => removeEventListener('hashchange', onHash);
}, []);
```

Cơ chế này có bốn cái bẫy mà hướng dẫn của Chrome nêu rõ ([Chrome for Developers](https://developer.chrome.com/docs/web-platform/view-transitions/same-document)). Thứ nhất, **trang bị đóng băng cho tới khi promise của callback hoàn tất**, nên mọi fetch phải chạy xong *trước* khi gọi `startViewTransition()`. Thứ hai, nếu hai phần tử cùng mang một `view-transition-name`, transition bị bỏ qua và `ready` reject, nhưng DOM vẫn cập nhật. Vì vậy không được coi một transition hỏng là điều hướng hỏng. Thứ ba, khung cũ chỉ là ảnh chụp tĩnh, còn khung mới là DOM sống. Các group nằm phẳng trong một lớp phủ trên cùng, và animate `width`/`height` trên group sẽ chạy layout ở mọi khung hình. Thứ tư, Chrome ghi rằng transition có phạm vi chỉ chặn pointer "trong cây con của gốc transition" ([Chrome blog 2025](https://developer.chrome.com/blog/view-transitions-in-2025)). Điều này ngầm cho thấy transition cấp tài liệu chặn tương tác trên cả trang trong lúc chạy.

Từ đó rút ra ba quy tắc cho HeyMai. Giữ chuyển trang khoảng 200–300 ms. Chỉ đặt tên cho gốc và tối đa một hai phần tử, ví dụ số "còn tiêu được" hoặc thẻ túi ngân sách, vì mỗi tên là thêm một lớp snapshot. Tránh nested groups (chỉ Chrome 140) và scoped transitions (chỉ Chrome 147) ([Chrome blog 2025](https://developer.chrome.com/blog/view-transitions-in-2025)).

Với hash routing có một điểm cần kiểm thử, vì chưa nguồn nào mô tả. Khi `hashchange` bắn, URL đã đổi xong, nên transition chỉ animate phần hoán đổi DOM. `scrollTo(0, 0)` phải nằm trong callback để ảnh chụp cũ và trang mới khớp nhau. Samsung Internet có tiếng chậm theo nhịp Chromium; tiêu đề một thread trên diễn đàn nhà phát triển Samsung đã phàn nàn đúng điều này ([Samsung Developer Forum](https://forum.developer.samsung.com/t/why-have-browser-updates-to-upgrade-chromium-become-so-infrequent/42404)). Phiên bản Samsung Internet ổn định hiện tại chưa được xác nhận, nên kiểm tra tính năng là bắt buộc.

Khi nâng lên React 19.3, helper trên có thể thay bằng `<ViewTransition>` + `startTransition`. Bài công bố của React không nói gì về cách component hoạt động trên trình duyệt thiếu API, nên nhánh dự phòng vẫn phải kiểm thử lại.

### Bottom sheet vào bằng `@starting-style`, ra bằng WAAPI vì Safari và Firefox thiếu `overlay`

Công thức CSS-only của MDN cho dialog có hai phần. Phần vào dùng `@starting-style` đặt *sau* rule `:open`, vì hai rule có cùng độ đặc hiệu. Phần ra dùng `transition` trên `overlay` và `display` kèm `allow-discrete`, để phần tử còn hiển thị và còn ở top layer cho tới hết animation ([MDN `<dialog>`](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/dialog), [MDN @starting-style](https://developer.mozilla.org/en-US/docs/Web/CSS/@starting-style)). Vấn đề là **`overlay` không có trên bất kỳ Safari hay Firefox nào** ([caniuse](https://caniuse.com/mdn-css_properties_overlay)). Hiệu ứng thoát CSS-only vì thế chỉ chạy trên Chromium.

Giải pháp gọn nhất chạy được ở mọi nơi: vào bằng CSS, ra bằng `element.animate()`, rồi gọi `close()` khi `finished` hoàn tất. Easing lấy từ token Material 3 ở phần sau.

```css
dialog.sheet { margin: auto 0 0; width: 100%; max-width: 100%;
  transition: transform 350ms cubic-bezier(0.05, 0.7, 0.1, 1); }
dialog.sheet[open] { transform: translateY(0); }
@starting-style { dialog.sheet[open] { transform: translateY(100%); } }
:root[data-motion="reduce"] dialog.sheet { transition: opacity 150ms linear; }
:root[data-motion="reduce"] dialog.sheet[open] { opacity: 1; }
@starting-style { :root[data-motion="reduce"] dialog.sheet[open] { opacity: 0; transform: none; } }
```

```ts
async function closeSheet(d: HTMLDialogElement, reduce: boolean) {
  const a = d.animate(
    reduce ? [{ opacity: 1 }, { opacity: 0 }] : [{ transform: 'translateY(0)' }, { transform: 'translateY(100%)' }],
    { duration: reduce ? 150 : 220, easing: 'cubic-bezier(0.3, 0, 0.8, 0.15)', fill: 'forwards' });
  await a.finished;
  d.close();
  a.cancel();                     // trả lại style CSS cho lần mở sau
}
sheet.addEventListener('cancel', e => { e.preventDefault(); closeSheet(sheet, reduceMotion()); }); // Esc, nút back Android
```

Backdrop cần một `@starting-style` riêng ở cấp ngoài cùng, vì selector lồng nhau không biểu diễn được pseudo-element ([MDN `<dialog>`](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/dialog)). MUI ghi nhận rằng tắt transition của backdrop "có thể cải thiện FPS trên thiết bị yếu" ([MUI SwipeableDrawer](https://mui.com/api/swipeable-drawer/)). Trên máy yếu, hãy cho scrim hiện tức thì hoặc chỉ fade ngắn.

Vuốt xuống để đóng sheet không cần thư viện. Khi `pointerdown` trên tay nắm, gọi `setPointerCapture`, đặt `touch-action: none` cho tay nắm, và chỉ bắt đầu kéo khi vùng cuộn bên trong đang ở `scrollTop === 0`. Mỗi `pointermove` gán thẳng `translateY(max(0, dy))` mà không có transition. Khi `pointerup`, đóng sheet nếu vượt ngưỡng quãng đường *hoặc* ngưỡng vận tốc, ngược lại animate về 0.

Hai nguồn tham chiếu cho ngưỡng lệch nhau xa. MUI dùng `hysteresis` 0.52 kích thước ngăn kéo và `minFlingVelocity` **450 px/s**, và khuyên khoảng 250–1000 px/s ([MUI](https://mui.com/api/swipeable-drawer/)). Một bài phân tích repo của Emil Kowalski đưa ra ~150 px hoặc **0.11 px/ms** ([instagit](https://instagit.com/emilkowalski/skills/how-to-calculate-velocity-swipe-to-dismiss-gestures/)). Con số 0.11 px/ms trông như được chỉnh cho toast hơn là sheet. Điểm khởi đầu hợp lý cho HeyMai là 0.25–0.5 × chiều cao sheet hoặc khoảng 0.4–0.5 px/ms hướng xuống. Vận tốc nên tính trên 50–100 ms mẫu cuối, chặn trường hợp `dt > 0`, rồi tinh chỉnh trên máy thật.

Các tính năng còn lại xếp vào vai phụ. `interpolate-size: allow-keywords` khai báo một lần trên `:root` là đủ cho Chrome: trình duyệt khác chỉ không animate, không vỡ gì ([Chrome for Developers](https://developer.chrome.com/docs/css-ui/animate-to-height-auto)). Mẹo `grid-template-rows: 0fr → 1fr` là cách phổ biến để có hiệu ứng chạy đa trình duyệt, nhưng chưa được kiểm chứng trong nguồn. Scroll-driven animations có trên Safari 26, còn Firefox bản ổn định vẫn để sau cờ tính đến Firefox 152 (6/2026). Nguồn này cũng xác nhận tính năng "về mặt kỹ thuật chưa Baseline" ([buildmvpfast](https://www.buildmvpfast.com/blog/css-scroll-driven-animations-replace-js-2026)). Vì vậy chỉ dùng nó cho header thu gọn khi cuộn, và không bao giờ cho thông tin tài chính.

Phần tử bị React unmount thì CSS không animate thoát được, vì node đã biến mất. Có ba lựa chọn: giữ node và chuyển `display:none` bằng `allow-discrete`, hoãn unmount tới `transitionend`, hoặc chạy `el.animate(...).finished` rồi mới xóa.

### Thư viện chỉ đáng tiền trong ba trường hợp hẹp

WAAPI là hạ tầng mà chính các thư viện dựa vào. Bản `useAnimate` "mini" của Motion nặng 3.3 kb và "chỉ dùng WAAPI" ([motion.dev](https://motion.dev/docs/react-reduce-bundle-size)). Các prop `onEnter`/`onExit` của `<ViewTransition>` trong React 19.3 cũng được thiết kế để gắn animation WAAPI ([react.dev](https://react.dev/blog/2026/09/09/react-19-3)).

| Lựa chọn | Kích thước | Khi nào đáng dùng cho HeyMai |
|---|---|---|
| CSS + WAAPI + View Transitions | 0 kB | Mặc định cho mọi thứ |
| `@formkit/auto-animate` | <3 kB ([PkgPulse](https://www.pkgpulse.com/guides/framer-motion-vs-motion-one-vs-autoanimate-2026)) | Danh sách giao dịch/túi thêm, xóa, sắp xếp lại nhiều |
| Motion `m` + `LazyMotion` | ~5 kb + 24 kb (`domAnimation`) hoặc +38 kb (`domMax`) ([motion.dev](https://motion.dev/docs/react-reduce-bundle-size)) | Kéo thả có vật lý, shared layout trên nhiều component |
| Motion `motion` đầy đủ | 43 kb, không tree-shake được ([motion.dev](https://motion.dev/docs/react-reduce-bundle-size)) | Không nên |
| `@react-spring/web` | ~30 KB ([PkgPulse](https://www.pkgpulse.com/guides/best-react-animation-libraries-2026)) | Giao diện nặng về spring/gesture |
| GSAP | ~75 KB ([PkgPulse](https://www.pkgpulse.com/guides/best-react-animation-libraries-2026)) | Timeline phức tạp, quá tay với HeyMai |

Các con số không cùng thước đo. Motion tự công bố 43 kb, trong khi PkgPulse ghi ~30 kB gzip ở bài này và ~45 KB ở bài khác, nhiều khả năng do khác nhau giữa min và gzip. Tình trạng bản quyền GSAP cũng mâu thuẫn: PkgPulse còn nói cần Club GreenSock, còn Webflow đã công bố "GSAP 100% miễn phí" ([Webflow](https://webflow.com/blog/gsap-becomes-free)). Trước khi thêm bất kỳ gói nào, hãy tự đo bằng `vite build` + `rollup-plugin-visualizer`.

## Thời lượng 100–400 ms theo token Material 3 là khung chuẩn cho mọi tương tác

Ba nguồn hướng dẫn chính thống bổ sung cho nhau. NN/g đưa ra quy tắc số: phần lớn animation UI dài 100–500 ms, trên thực tế là 100–400 ms. Phản hồi đơn giản khoảng 100 ms, modal hoặc sheet 200–300 ms, còn 400 ms là "rất chậm, chỉ cho chuyển động lớn". NN/g cũng nói animation càng hay gặp thì càng phải ngắn và kín đáo, vào dài hơn ra (300 ms vào, 200–250 ms ra), và chuyển động tuyến tính trông "lạ và thiếu tự nhiên" ([NN/g](https://www.nngroup.com/articles/animation-duration/)). Material 3 cho bộ token đầy đủ: thời lượng từ 50 đến 1000 ms theo bước 50 ms. Easing gồm Standard `cubic-bezier(0.2, 0, 0, 1)`, EmphasizedDecelerate `cubic-bezier(0.05, 0.7, 0.1, 1)` cho phần tử vào và EmphasizedAccelerate `cubic-bezier(0.3, 0, 0.8, 0.15)` cho phần tử ra. Spring gồm DefaultSpatial (damping 0.9, stiffness 700) cho vị trí sheet và DefaultEffects (1.0 / 1600) cho opacity, loại không bao giờ vọt lố ([Material Components Android, Motion.md](https://raw.githubusercontent.com/material-components/material-components-android/master/docs/theming/Motion.md)). Apple HIG không đưa con số nào, nhưng đặt ra các nguyên tắc ràng buộc: tránh chuyển động trên tương tác diễn ra thường xuyên, cho người dùng hủy chuyển động, không bắt họ chờ animation, và không dùng chuyển động làm kênh duy nhất truyền thông tin quan trọng ([Apple HIG Motion](https://developer.apple.com/tutorials/data/design/human-interface-guidelines/motion.json)).

Bảng dưới áp các nguồn đó vào HeyMai. Đây là giá trị khởi điểm suy ra từ nguồn, không phải số do nguồn quy định cho app tài chính.

| Tương tác | Thời lượng | Easing / spring | Khi giảm chuyển động |
|---|---|---|---|
| Chạm nút, FAB, toggle | 100 ms (Short2) | Standard `cubic-bezier(0.2, 0, 0, 1)` | Giữ đổi màu, bỏ scale |
| Mở bottom sheet nhập chi tiêu | 300–400 ms (Medium2–4) | EmphasizedDecelerate, hoặc spring 0.9 / 700 | Fade 150 ms |
| Đóng bottom sheet | 200–250 ms | EmphasizedAccelerate | Fade 150 ms |
| Chuyển trang hash | ~300 ms | Shared-axis hoặc fade-through | Chỉ cross-fade opacity |
| Thanh tiến độ túi ngân sách | 300–500 ms | StandardDecelerate `cubic-bezier(0, 0, 0, 1)`, không vọt lố | Gán giá trị ngay |
| Số "còn tiêu được" sau khi lưu khoản chi | 300–750 ms | ease-out | Đổi ngay hoặc fade 150 ms |
| Điểm danh hằng ngày | ≤300 ms | Spring spatial nhẹ | Trạng thái tĩnh |
| Mốc chuỗi 7/30/100/365 ngày | 1.5–3 s, chạm để bỏ qua, luôn <5 s | Emphasized | Ảnh cành nở tĩnh + chữ |
| Tổng kết tháng | 500–1000 ms, xuất hiện so le; đếm số ~1 s | EmphasizedDecelerate | Hiện ngay |
| Vượt ngân sách (cánh hoa rơi) | 800–1200 ms, chạy một lần | ease-out nhẹ | Không rơi, chỉ màu + chữ |

Hai chi tiết cần cẩn thận khi chép token. Easing "Emphasized" gốc của Material là đường cong hai đoạn, CSS không biểu diễn được bằng một `cubic-bezier()`. Trên web nên dùng EmphasizedDecelerate hoặc xấp xỉ bằng `linear()`. Các giá trị 300/250 ms cho container transform và 150/75 ms cho fade đến từ thư viện transition MDC cũ, không phải token M3 hiện hành ([Motion.md](https://raw.githubusercontent.com/material-components/material-components-android/master/docs/theming/Motion.md)). Spring của Material cần một vòng lặp JS nhỏ hoặc xấp xỉ `linear()`, vì CSS không có spring gốc.

Con số "còn tiêu được" là thứ người dùng mở app để đọc, nên nó cần kỷ luật riêng. NumberFlow, thư viện số động phổ biến, mặc định quay chữ số 750 ms, fade 350 ms `ease-out`, và tự bỏ qua khi người dùng bật giảm chuyển động (`respectMotionPreference: true`) ([NumberFlow](https://number-flow.barvian.me/)). Hệ thiết kế CA.gov thì giới hạn bộ đếm cho dữ liệu quan trọng: không dùng ở nhiều mục trên cùng trang và không dùng cho ngày tháng ([CA.gov](https://template.webstandards.ca.gov/components/number-counter.html)).

Với HeyMai, quy tắc là **chỉ quay số khi giá trị đổi do chính người dùng**, ví dụ sau khi lưu khoản chi trong sheet: quay từ giá trị cũ sang mới trong 300–750 ms, nghiêng về đầu ngắn vì đây là thao tác hằng ngày. Không bao giờ đếm từ 0 mỗi lần mở app, vì như vậy là trì hoãn đúng con số người dùng cần, mỗi ngày một lần. WAAPI không tween được nội dung chữ, nên phần đếm cần khoảng 15 dòng `requestAnimationFrame`, hiển thị bằng `font-variant-numeric: tabular-nums` để số VND kiểu 1.250.000 ₫ không giật bề ngang. Về tiếp cận, theo thực hành phổ biến (không có nguồn trong ghi chú): đặt giá trị cuối vào DOM ngay (span ẩn hoặc `aria-label`), gắn `aria-hidden="true"` cho các chữ số đang chạy, và không đặt `aria-live` lên phần tử đang animate để trình đọc màn hình không đọc giá trị trung gian.

## Ăn mừng thói quen, không bao giờ ăn mừng việc tiêu tiền

Bài học rõ nhất từ ngành tài chính là một lần rút lui. Tháng 3/2021, Robinhood gỡ hiệu ứng confetti từng dùng để ăn mừng những "lần đầu" như giao dịch đầu tiên hay giới thiệu bạn bè thành công. Trưởng bộ phận sản phẩm nói nó "gây xao nhãng khi trọng tâm bắt đầu trượt sang những ngộ nhận". Việc này diễn ra trong lúc cơ quan quản lý Massachusetts cáo buộc công ty "dùng chiến lược game hóa để thao túng khách hàng", dù bài báo không nói confetti bị nêu tên cụ thể ([CNBC](https://www.cnbc.com/2021/03/31/robinhood-gets-rid-of-confetti-feature-amid-scrutiny-over-gamification.html)). SEC cũng mở cuộc xem xét về "digital engagement practices" năm 2021 ([Finextra](https://www.finextra.com/newsarticle/38728/sec-calls-for-feedback-on-trading-app-gamification)). Đề xuất quy định năm 2023 mọc ra từ cuộc xem xét đó đã bị rút vào tháng 6/2025 ([National Law Review](https://natlawreview.com/article/sec-formally-withdraws-fourteen-rule-proposals)). Hai nguồn SEC này chỉ được thấy qua tiêu đề, và chúng nhắm vào app giao dịch chứng khoán, không phải app ngân sách. Dù vậy, hướng đi đã rõ: phần thưởng gắn vào giao dịch tiền là vùng rủi ro.

Bằng chứng tích cực thì nhỏ nhưng có thật. Một thí nghiệm thực địa với **331 người trong 4 tuần** cho thấy nhóm có thanh tiến độ, huy hiệu mốc và bảng xếp hạng tiết kiệm được tỷ lệ mục tiêu cao hơn mỗi tuần. Tuy nhiên mức độ thích thú, tần suất ghi chép và ý định dùng tiếp không khác biệt, và số tiết kiệm là tự báo cáo ([Bayes Business School](https://www.bayes.citystgeorges.ac.uk/faculties-and-research/research/bayes-knowledge/2021/june/can-gamification-help-people-save)). Một khảo sát 208 người dùng Mint ghi nhận game hóa làm tăng động lực tự chủ và ý định sử dụng. Nghiên cứu này là cắt ngang và đo ý định chứ không đo hành vi ([Univ. Zaragoza](https://zaguan.unizar.es/record/110844?ln=en)). Một báo cáo ngược chiều cho rằng app ngân sách khiến người dùng tiêu nhiều hơn, nhưng mới chỉ thấy qua tiêu đề, chưa kiểm chứng ([Crowdfund Insider](https://www.crowdfundinsider.com/2021/01/171224-fintech-apps-for-budgeting-are-actually-leading-to-consumers-spending-more-money-instead-of-developing-good-savings-habits-report/)). Kết luận thực dụng: thanh tiến độ và huy hiệu mốc là cơ chế duy nhất có bằng chứng thực địa. Bảng xếp hạng không làm tăng sự thích thú mà lại rủi ro xã hội khi gắn với tiền, nên HeyMai nên bỏ.

Duolingo cho mẫu hình để mượn. Họ chỉ ăn mừng các mốc có tên (1 tuần, 1 tháng, 100 ngày, 1 năm). Họ bỏ cảnh linh vật cầm bóng bay số vì "dễ thương nhưng chưa đủ ăn mừng", thay bằng cảnh Duo hóa phượng hoàng, kèm thẻ chia sẻ mốc ngay trong app. Đáng chú ý, nghiên cứu của họ phát hiện ẩn dụ "on fire" không dịch được qua các nền văn hóa ([Duolingo Blog](https://blog.duolingo.com/streak-milestone-design-animation/)). Áp vào HeyMai: khoảnh khắc "phượng hoàng" chính là cành mai nở trọn, Mai đổi tư thế hoặc trang phục, rồi hiện thẻ chia sẻ. Cảnh này kéo dài 1.5–3 s, chạm để bỏ qua và luôn dưới 5 s. Sự trùng tên giữa linh vật Mai và hoa mai ngày Tết là một lợi thế văn hóa hiếm có, nhưng đúng như bài học "on fire", nó cần được thử với người dùng Việt chứ không nên mặc định là hiệu quả.

Điểm danh hằng ngày là tương tác tần suất cao nhất, nên phải nhẹ nhất, theo quy tắc tần suất của NN/g và Apple. Một nụ hé thêm một bước với scale khoảng 1.0 → 1.06 → 1.0 trong ≤300 ms, Mai gật đầu hoặc chớp mắt, không có lớp phủ toàn màn hình và không chặn thao tác. Xoay vòng 3–5 phản ứng nhỏ của Mai giúp đỡ nhàm, dù chưa có số liệu nào đo mức mệt mỏi với hiệu ứng ăn mừng. Thưởng ngẫu nhiên kiểu máy đánh bạc thì loại hẳn.

Trạng thái tiêu cực cần giọng điệu ngược với báo động. YNAB lập luận rằng "sự xấu hổ có hạn sử dụng ngắn". Cách họ xử lý một hạng mục bị chi lố là "chuyển tiền từ chỗ khác sang bù", tức một hành động tiếp theo mang tính xây dựng, không phải hình phạt ([YNAB](https://www.ynab.com/the-limited-shelf-life-of-shame)). Khi vượt ngân sách, HeyMai nên để vài cánh hoa rơi chậm trong 800–1200 ms, chạy một lần. Mai lộ vẻ lo lắng chứ không giận, và đi kèm đúng một nút hành động như "chuyển tiền từ túi khác". Khi người dùng quay lại đúng hướng, nụ mọc lại, để trạng thái xấu có thể đảo ngược bằng hình ảnh. Không rung lắc, không nháy đỏ, không lặp vòng, và không để con số lớn nhấp nháy đỏ: đổi màu kèm nhãn chữ như "Vượt ngân sách 120.000 ₫" là đủ. Ghi chú về linh vật từng gợi ý cho Mai lắc ngang khi chi lố. Báo cáo này bác bỏ gợi ý đó, vì rung lắc vừa đọc thành báo động vừa thêm rủi ro tiền đình. Thay vào đó là tư thế rũ xuống. Khi mất chuỗi cũng vậy: cành chỉ nghỉ hoặc hơi rủ, không vỡ, và luôn có đường phục hồi kiểu "streak freeze".

## Sửa bộ ảnh của Mai trước khi viết dòng animation đầu tiên

### Đưa 15 ảnh về một khung chuẩn và inpaint riêng mắt, miệng

Đổi khung giữa các ảnh sinh độc lập là gốc của mọi vết lỗi. Đường viền lệch vài pixel sẽ nhảy khi cắt cứng, và hiện "bóng ma" hai lớp viền khi cross-fade. Cách sửa rẻ nhất là sửa ngay ở nguồn ảnh, theo ba bước. Bước một là đặt mọi ảnh biểu cảm lên một canvas chuẩn, ví dụ 512×512 với chân trên một đường đáy cố định, căn theo mắt và đường viền đầu trong Krita, Photopea hoặc Photoshop. Bước hai là tạo khung nhắm mắt cho từng biểu cảm bằng cách che *chỉ* vùng mắt rồi inpaint, sau đó tạo 2–3 khung miệng bằng cách che *chỉ* vùng miệng. Hướng dẫn của Scenario mô tả đúng quy trình "chỉ che những nét cần đổi". Hướng dẫn này cũng liệt kê các model sửa ảnh ít trôi phong cách: Gemini 2.5 "Nano Banana" và Nano Banana Pro, Flux Kontext, Seedream 4.5, GPT-Image với Input Fidelity = High ([Scenario](https://help.scenario.com/en/articles/generate-facial-expressions-and-animated-portraits)). Bước ba là bước bảo hiểm. Ngay cả model "ít trôi" vẫn vẽ lại toàn ảnh và có thể xê dịch nét, nên chỉ dán *vùng đã che* ngược lại lên ảnh gốc bằng layer mask. Sau đó chồng các khung ở chế độ blend Difference: mọi điểm không đen ngoài vùng mắt và miệng là chỗ bị trôi.

Nếu chưa làm lại được ảnh, phương án tạm là lưu offset `dx, dy, scale` cho từng ảnh trong một file JSON, chỉnh bằng mắt trên một trang debug, rồi áp làm transform tĩnh cho `<img>` bên trong. Đổi biểu cảm nên rơi vào đỉnh cú nhún, vì mắt người bỏ qua thay đổi trong chuyển động nhanh. Cross-fade chỉ nên dài 100–150 ms và chỉ dùng khi hai bóng dáng gần trùng nhau. Dán miếng mắt nhắm lên mặt chỉ hiệu quả khi khuôn mặt bên dưới giống hệt nhau, nên vô dụng với 15 ảnh sinh độc lập.

### Một lớp vỏ để biến đổi, một chồng khung để đổi opacity

Cấu trúc runtime có hai tầng. Lớp vỏ ngoài mang mọi `transform`, với `transform-origin: 50% 100%` để cú nhún "bám đất". Bên trong là một ô CSS grid chồng toàn bộ khung của biểu cảm hiện tại: ảnh gốc, nhắm mắt và các khung miệng. Đổi khung bằng cách bật tắt `opacity`/`visibility` thay vì đổi `src`. Nhờ vậy khung nào cũng đã được giải mã sẵn, mỗi lần đổi chỉ là thay đổi ở compositor, và đổi biểu cảm không làm reset vòng idle. `HTMLImageElement.decode()` đã Baseline từ tháng 1/2020. Hàm này trả về Promise hoàn tất khi ảnh giải mã xong và reject với `EncodingError` khi lỗi, nên cần `await img.decode()` trước lần hiển thị đầu ([MDN decode()](https://developer.mozilla.org/en-US/docs/Web/API/HTMLImageElement/decode)).

Giới hạn thật trên Android tầm trung là bộ nhớ đã giải mã, không phải dung lượng file. Một khung 512×512 RGBA chiếm 512 × 512 × 4 = 1.048.576 byte, khoảng 1 MiB. Mười lăm biểu cảm × 5 khung (gốc, nhắm, 3 miệng) là khoảng 75 MiB nếu giữ hết, quá nhiều. Chỉ nên giữ bộ khung hiện tại (~5 MiB) cộng bộ kế tiếp có khả năng dùng. Các bộ khác được tải trước lúc rảnh bằng `new Image()` + `decode()`, và chỉ dùng `<link rel="preload" as="image">` cho khung đầu tiên nhìn thấy. Hiển thị ở 160–200 CSS px trên màn 2.5–3× DPR thì ảnh nguồn 512 px là vừa. Thêm một biến thể 256 px qua `srcset` cho các chỗ nhỏ sẽ tốn ¼ bộ nhớ. Container nên có `aspect-ratio: 1` hoặc `width`/`height` cố định để không bao giờ gây xô layout. WebP trong suốt là mặc định an toàn. AVIF thường nhỏ hơn nhưng giải mã chậm hơn trên CPU yếu, và với ảnh thật của Mai điều này cần đo bằng `cwebp -q 80 -alpha_q 90` và `avifenc` vì chưa có số liệu.

Các giá trị chuyển động dưới đây chỉ có thời lượng chớp mắt là có nguồn sinh lý học. Các con số còn lại là điểm khởi đầu từ thực hành, cần tinh chỉnh bằng mắt.

| Trạng thái | Cách làm | Giá trị khởi điểm |
|---|---|---|
| Thở (idle) | `scaleY` 1 → 1.015–1.03, `scaleX` hơi bù ngược, `alternate` | Chu kỳ 2.5–4 s, `ease-in-out` |
| Nhấp nhô (idle) | `translateY` 0 → −2..−4 px, lệch pha so với nhịp thở | Cùng chu kỳ |
| Chớp mắt | Hiện khung nhắm mắt rồi tắt | ~120 ms, ngẫu nhiên mỗi 2–6 s, 10–15% chớp đôi (cách ~150 ms) |
| Nói (không có audio) | Xoay 3–4 khung miệng gần ngẫu nhiên trong lúc bóng thoại gõ chữ, kết thúc ở miệng đóng | 80–120 ms mỗi khung |
| Vui (đạt mức trong ngân sách, điểm danh) | Nén `scale(1.06, 0.92)` → bật `translateY(-12px) scale(0.96, 1.06)` → nén khi chạm đất → lắng | Tổng ~450–550 ms, đổi biểu cảm ở đỉnh |
| Lo lắng (vượt ngân sách) | Rũ `translateY(4px) rotate(-3deg)`, không lắc | ~400 ms, `ease-in-out` |
| Nghiêng đầu | `rotate(±3–6deg)`, giữ 1–2 s rồi trở về | 250–350 ms |
| Mốc chuỗi | Bật cao + `scale` 1 → 1.15 → 1, đổi trang phục | 400–500 ms trong cảnh 1.5–3 s |

Chớp mắt ở người kéo dài **100–150 ms** (UCL 2005), có nguồn ghi tới 100–400 ms. Khoảng giữa hai lần chớp thường 2–10 s, và chớp thưa hơn khi đọc, còn khoảng 4–5 lần/phút ([Wikipedia: Blinking](https://en.wikipedia.org/wiki/Blinking)). Vì thế, khi người dùng đang đọc sao kê dài, hãy giãn nhịp chớp của Mai.

Phản ứng nên dùng WAAPI thay vì class CSS vì ba lý do: có promise `finished`, có `cancel()`, và nối được chuỗi chuẩn bị → hành động → lắng. Với `composite: 'add'`, cú nhún phản ứng cộng chồng lên vòng idle mà không phải dừng nó. Duolingo dùng hơn 20 khung miệng theo viseme, lấy từ thời gian âm vị trong giọng nói ([Duolingo Blog](https://blog.duolingo.com/world-character-visemes)). Với một chibi thì như vậy là thừa. Nếu sau này Mai có TTS, chỉ cần ánh xạ biên độ từ `AnalyserNode` sang 3 mức miệng đóng, hé, mở. Cũng đừng để Mai phản ứng theo từng phím khi người dùng gõ số tiền: chỉ phản ứng sau khi lưu xong.

### Rive, Spine, Live2D chỉ đáng khi vẽ lại Mai thành rig

Rive là runtime hợp nhất nếu chịu rig lại. Mesh của Rive biến dạng được ảnh raster qua bone, và mesh vẫn hoạt động sau khi đổi ảnh, nên các khuôn mặt thẳng hàng có thể dùng chung một rig ([Rive docs: Meshes](https://rive.app/docs/editor/manipulating-shapes/meshes)). Duolingo cũng chọn Rive cho state machine điều khiển nhân vật ([Duolingo Blog](https://blog.duolingo.com/world-character-visemes)). Cái giá là runtime web nhỏ nhất (canvas-lite) nặng **707 KB thô, 222 KB brotli**, còn bản webgl2 lên tới 648 KB brotli ([Rive docs](https://rive.app/docs/runtimes/runtime-sizes.md)). Để ship lên production gần như phải có gói trả phí. Gói Cadet giá $17/tháng hoặc $108/năm theo một trang tổng hợp tự nhận một phần đã cũ ([Front Desk Review](https://frontdeskreview.com/software/design-tools/rive.md)), và một bài trên blog Rive về gói "$9/mo" xác nhận mức giá này ([Rive blog](https://rive.app/blog/rive-s-new-9-mo-plan)).

Spine Essential ($69) không có mesh nên không biến dạng được khuôn mặt vẽ tay. Bậc thực tế là Professional ($379) ([Esoteric Software](https://esotericsoftware.com/spine-purchase)). Live2D tạo cảm giác "sống" nhất cho nhân vật anime vẽ tay, nhưng đòi một file PSD tách lớp kỹ và một người rig có tay nghề. Cá nhân và doanh nghiệp nhỏ được miễn phí bản quyền SDK ([Live2D](https://www.live2d.com/en/sdk/license/)). Giấy phép indie của Editor PRO áp dụng dưới 10 triệu JPY doanh thu ([Live2D help](https://help.live2d.com/en/?p=2172)), và sinh viên được giảm 76% cho gói PRO 3 năm ([Live2D](https://www.live2d.com/en/sdk/license/)). dotLottie công bố player 35–45 KB min+gz ([LottieFiles](https://docs.lottiefiles.com/en/runtimes)). Con số này nhiều khả năng chưa tính phần WASM, vì chính diễn đàn LottieFiles có thread hỏi cách giảm thời gian render ban đầu do WASM ([LottieFiles forum](https://forum.lottiefiles.com/t/how-to-reduce-dotlottie-initial-rendering-time-due-to-wasm/6802)). Lottie cũng thiên về vector After Effects, nên với tranh raster nó không hơn gì CSS.

Kết luận: giai đoạn này dùng CSS và WAAPI với 0 KB runtime. Chỉ chuyển sang Rive khi sẵn sàng vẽ lại Mai thành một tranh gốc với các lớp tách riêng: mặt, lòng trắng, tròng mắt, mí, lông mày, bộ miệng, tóc trước, tóc sau, thân. Lúc đó vấn đề lệch khung tự biến mất, và Mai có chuyển tiếp mượt giữa các biểu cảm.

## Vòng idle quá 5 giây là nghĩa vụ WCAG cấp A, không phải tùy chọn

SC 2.2.2 Pause, Stop, Hide là **cấp A**. Tiêu chí này áp cho mọi nội dung "chuyển động, nhấp nháy hoặc cuộn" thỏa cả ba điều kiện: tự bắt đầu, kéo dài quá năm giây, và hiện song song với nội dung khác. Khi đó phải có cơ chế để người dùng tạm dừng, dừng hoặc ẩn. "Tự bắt đầu" bao gồm cả chuyển động kích hoạt gián tiếp như khi cuộn tới, và "thiết yếu" được định nghĩa rất hẹp ([W3C Understanding 2.2.2](https://www.w3.org/WAI/WCAG22/Understanding/pause-stop-hide.html)). Một Mai thở và chớp mắt liên tục trên màn hình chính khớp cả ba điều kiện. W3C không nói rõ một nhịp thở tinh tế có tính là "chuyển động" hay không, nên an toàn nhất là coi nó thuộc phạm vi. Hệ quả quan trọng là chỉ tôn trọng `prefers-reduced-motion` *không đủ*, vì 2.2.2 đòi cơ chế cho mọi người dùng, không chỉ người đã bật cài đặt hệ thống.

Chính sách rõ ràng nhất là chạy idle theo đợt. Mỗi khi mở app hoặc sau một tương tác, Mai thở, nhấp nhô và chớp mắt trong ≤5 s rồi đứng yên, và đợt sau chỉ được kích hoạt bởi tương tác của người dùng, không bởi bộ hẹn giờ. Lặp đợt theo timer thì có thể bị coi là một chuyển động kéo dài, và W3C không phân xử trường hợp này. Kèm theo đó là một công tắc "Mai đứng yên" trong Cài đặt. Nếu muốn Mai chuyển động liên tục, phải có điều khiển dễ thấy. Một công tắc nằm sâu trong Cài đặt có đủ là "cơ chế" theo 2.2.2 hay không vẫn là vấn đề diễn giải. Các phản ứng ngắn dưới 1 s do người dùng kích hoạt thì nằm ngoài phạm vi 2.2.2. Thêm `IntersectionObserver` để `pause()` animation và hủy timer chớp mắt khi Mai ra khỏi màn hình, cùng `visibilitychange` cho tab nền, vừa giảm xao nhãng vừa tiết kiệm pin. Ảnh Mai nên có `alt=""` nếu chỉ trang trí. Cảnh báo ngân sách không bao giờ được truyền chỉ bằng nét mặt Mai mà luôn phải có chữ, đúng nguyên tắc "không dùng chuyển động làm kênh duy nhất" của Apple ([Apple HIG](https://developer.apple.com/tutorials/data/design/human-interface-guidelines/motion.json)).

"Giảm chuyển động" không có nghĩa là "không chuyển động". Chrome nói thẳng điều này. Chrome cũng cho một công tắc tắt toàn bộ animation của `::view-transition-*` dưới `prefers-reduced-motion`, nhưng khuyên ưu tiên một animation tinh tế hơn ([Chrome for Developers](https://developer.chrome.com/docs/web-platform/view-transitions/same-document)). Định nghĩa "motion animation" trong SC 2.3.3 (cấp AAA) loại trừ thay đổi màu và opacity không làm đổi kích thước, hình dạng hay vị trí. Một bản đính chính đã đưa *blur* trở lại thành chuyển động ([W3C Understanding 2.3.3](https://www.w3.org/WAI/WCAG22/Understanding/animation-from-interactions.html)). Vì vậy cross-fade opacity là sự thay thế hợp lệ, còn blur thì không. Dưới chế độ giảm, trượt trang và trượt sheet thành fade 150 ms, số quay thành đổi ngay, cành nở và cánh hoa rơi thành trạng thái tĩnh, và Mai đổi biểu cảm tức thì không nhún. Confetti của canvas-confetti có sẵn `disableForReducedMotion` ([canvas-confetti](https://github.com/catdad/canvas-confetti)). SC 2.3.1 (cấp A) cấm nháy quá 3 lần mỗi giây ([W3C 2.3.1](https://www.w3.org/WAI/WCAG22/Understanding/three-flashes-or-below-threshold.html)), nên mọi hiệu ứng lấp lánh ăn mừng phải nằm dưới ngưỡng này.

Về triển khai, nên có một nguồn sự thật duy nhất. Một hook dùng `useSyncExternalStore` đọc `matchMedia('(prefers-reduced-motion: reduce)')`, lắng nghe sự kiện `change`, và gộp với cài đặt "Giảm chuyển động" trong app (Theo hệ thống / Giảm / Đầy đủ). Kết quả được ghi vào `document.documentElement.dataset.motion`. CSS chỉ đặt chuyển động không gian dưới `:root[data-motion="full"]`. JS (phản ứng WAAPI, canvas cánh hoa, bộ đếm số, kiểu View Transition) đọc cùng giá trị đó. Cách này thỏa cả ba kỹ thuật đủ điều kiện của 2.3.3 là C39, SCR40 và cài đặt người dùng ([W3C 2.3.3](https://www.w3.org/WAI/WCAG22/Understanding/animation-from-interactions.html)). Nó cũng giúp những người không biết rằng Android 9+ có mục "Remove animations" trong Settings > Accessibility ([MDN prefers-reduced-motion](https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-motion)).

### Chỉ `transform` và `opacity`: khoảng 1% khung hình rơi thay vì 50%

Trong thử nghiệm của web.dev, animate `top`/`left` làm rơi **50% khung hình**, còn bản dùng `transform` chỉ rơi **khoảng 1%** ([web.dev](https://web.dev/articles/animations-guide)). Đây là quy tắc hiệu năng duy nhất không có ngoại lệ trong HeyMai. Thanh tiến độ túi ngân sách nên dùng `transform: scaleX()` thay vì `width`. Sắp xếp lại danh sách theo kiểu FLIP thì đo `getBoundingClientRect()` một lượt rồi animate `transform` bằng WAAPI, không xen kẽ đọc và ghi. Với `will-change`, MDN coi đây là "biện pháp cuối cùng". Lạm dụng nó làm chậm trang và tốn bộ nhớ, nên chỉ bật và tắt từ script quanh thời điểm thay đổi, không đặt trên `<body>` và không đặt trong `@keyframes`. Mẫu mã trên MDN dùng tên sự kiện `"animationEnd"`, nhưng sự kiện DOM thật là `animationend` và phân biệt hoa thường ([MDN will-change](https://developer.mozilla.org/en-US/docs/Web/CSS/will-change)).

Cánh hoa rơi và hiệu ứng ăn mừng nên vẽ trên một `<canvas>` toàn màn hình với `pointer-events: none`, không phải hàng chục node DOM định vị tuyệt đối. Thêm vài giới hạn khởi điểm: 30–60 hạt, giới hạn `devicePixelRatio` ở 2, chạy 1.5–3 s, dọn dẹp khi xong. Chưa có benchmark nào đo DOM so với canvas trên Android yếu. canvas-confetti là mẫu tham khảo tốt. Thư viện này mặc định 50 hạt, `ticks` 200, `decay` 0.9, có tùy chọn `useWorker` để chuyển việc vẽ sang worker, và có `shapeFromText` để dùng emoji hoặc chữ làm hạt ([canvas-confetti](https://github.com/catdad/canvas-confetti)). Nhưng một vòng lặp canvas tự viết khoảng 60 dòng cũng đủ và không thêm dependency.

## Kết luận

Thứ quyết định chất lượng chuyển động của HeyMai nằm ở hai chỗ ít ai nghĩ tới: quy trình ảnh của Mai và một cờ `data-motion` duy nhất. Cả hai đều nên làm trước mọi hiệu ứng. Đưa ảnh về khung chuẩn và inpaint vùng mắt, miệng là xong một lần, và giữ cho cánh cửa sang Rive còn mở, vì một bộ ảnh thẳng hàng có thể dùng chung một rig. Cờ chuyển động là hạ tầng chung để mọi hiệu ứng sau này đều tôn trọng cả WCAG 2.2.2 lẫn 2.3.3. Ngược lại, câu hỏi "dùng thư viện nào" đã gần như được nền tảng trả lời thay. Khoảng trống React 18 chỉ cần 10 dòng `flushSync`, và sẽ biến mất khi nâng lên React 19.3. Điểm yếu thật của nền tảng là `overlay`, `interpolate-size` và nested transitions vẫn chỉ có trên Chromium, và cả ba đều có đường vòng rẻ.

Ở tầng thiết kế, HeyMai có một lợi thế mà Duolingo phải đi tìm: một ẩn dụ tăng trưởng (cành mai nở) trùng tên với linh vật và gắn sẵn với Tết. Nhưng chính Duolingo cho thấy ẩn dụ phải được kiểm chứng với người dùng thật. Một số điều vẫn chưa biết và cần đo trên máy Android tầm trung thật trước khi chốt: ngưỡng vuốt đóng sheet, chi phí DOM so với canvas, độ dài cross-fade trước khi lộ bóng ma, và phiên bản Samsung Internet đang phổ biến tại Việt Nam. Ranh giới "ăn mừng thói quen, không ăn mừng giao dịch" thì không cần thử nghiệm thêm. Đó là bài học đã được trả giá bằng một lần rút lui công khai trong ngành, và nên được ghi thành nguyên tắc thiết kế trước khi bất kỳ hạt confetti nào được vẽ.
