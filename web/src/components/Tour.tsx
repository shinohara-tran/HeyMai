/* Mai hướng dẫn lần đầu: mỗi trang chính mở lần đầu thì Mai chỉ từng chỗ (khoanh sáng chỗ đó, phần còn lại tối đi).
   Bước nào không có trên màn hình (chưa có kế hoạch, màn rộng không có nút giữa…) thì tự bỏ qua.
   Đã xem trang nào thì lưu lại theo hồ sơ; vào Cài đặt bấm "Xem lại hướng dẫn" là xem lại từ đầu. */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { KEYS, readJson, writeJson } from "../persist";
import { useStore, type Route } from "../store";
import { Mascot } from "./ui";

interface Step { at: string; title: string; say: (you: string, me: string) => string }

// "a, b": lấy cái đầu tiên đang hiện trên màn hình (điện thoại có nút Ghi chi giữa thanh dưới, máy tính có nút bên trái).
const TOURS: Partial<Record<Route, Step[]>> = {
  "tong-quan": [
    { at: ".pagetop .big-money", title: "Hôm nay còn tiêu được", say: (you, me) => `Mỗi lần mở app, ${me} báo ${you} hôm nay còn tiêu được bao nhiêu. Tiêu ít hôm nay thì mai được nhiều hơn chút.` },
    { at: ".pagetop :has(> .week-branch-svg)", title: "Cành mai tuần này", say: (you) => `Mỗi ngày ${you} chốt sổ là một bông mai nở. Lỡ tiêu quá thì bông rụng cánh, không sao, mai làm lại.` },
    { at: ".nav-fab button, .side-actions .btn-yellow", title: "Ghi chi", say: (you) => `Tiêu gì thì bấm nút này, gõ kiểu “phở 45k” là xong. ${you.charAt(0).toUpperCase() + you.slice(1)} ghi càng đều, con số càng đúng.` },
    { at: ".quick-actions", title: "Làm nhanh", say: (_you, me) => `Tải sao kê mới, ghi tiền vào, dạy ${me} xếp các khoản lạ, hay thử xem mua một món có kham nổi không.` },
    { at: ".pot-chip", title: "Ví tiết kiệm", say: (you, me) => `Chậu mai này là ví tiết kiệm của ${you}. Để dành đều thì cây lớn, đủ mục tiêu thì trổ bông. Bấm vào để đặt mục tiêu nha, ${me} giữ giùm cho.` },
    { at: ".streak-chip", title: "Chuỗi ngày", say: (you) => `Số ngày liền ${you} ghi sổ: ghi một khoản hay bấm chốt sổ đều tính. Lỡ quên một hôm thì có hạt mai giữ chuỗi giúp.` },
    { at: ".topbar .bell", title: "Việc đang chờ", say: (you, me) => `Khoản nào ${me} chưa rõ, file nào thiếu, ${me} để hết ở đây cho ${you} xem lúc rảnh.` },
  ],
  "ke-hoach": [
    { at: ".pocket-grid", title: "Túi tiền", say: () => `Tiền tiêu mỗi tháng chia thành từng túi. Bấm vào một túi để xem đã tiêu bao nhiêu, hay chuyển tiền qua lại giữa các túi.` },
    { at: ".page-head .btn", title: "Sửa kế hoạch", say: (you) => `Lương đổi, tiền nhà đổi thì ${you} bấm Sửa. Tháng nào có thêm thu nhập thì bấm “Có thêm thu nhập”, khỏi sửa cả kế hoạch.` },
  ],
  "giao-dich": [
    { at: ".search", title: "Tìm giao dịch", say: () => `Gõ tên quán, tên người hay số tiền để tìm. Bấm vào một giao dịch để xem vì sao nó nằm ở mục đó, hoặc đổi mục.` },
  ],
  "day-em": [
    { at: ".teach-layout", title: "Dạy Mai", say: (you, me) => `Các khoản ${me} chưa biết xếp vào đâu nằm ở đây, gom theo cửa hàng hay người nhận. ${you.charAt(0).toUpperCase() + you.slice(1)} dạy một lần, các tháng sau ${me} tự nhớ.` },
  ],
};

type Seen = Partial<Record<Route, true>>;

const visible = (sel: string) =>
  sel.split(",").map((s) => document.querySelector<HTMLElement>(s.trim())).find((el) => el && el.getClientRects().length > 0 && el.offsetWidth > 0) ?? null;

/** Cài đặt → "Xem lại hướng dẫn": xoá dấu đã xem, báo cho Tour đang chạy biết. */
export function resetTour() { writeJson(KEYS.tour, {}); window.dispatchEvent(new Event("heymai:tour")); }

export function Tour() {
  const { route, data, you, me, settings } = useStore();
  const [seen, setSeen] = useState<Seen>(() => readJson<Seen>(KEYS.tour, {}));
  const [i, setI] = useState(0);
  const [steps, setSteps] = useState<{ step: Step; el: HTMLElement }[] | null>(null);
  const [box, setBox] = useState<DOMRect | null>(null);
  const next = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const again = () => setSeen({});
    window.addEventListener("heymai:tour", again);
    return () => window.removeEventListener("heymai:tour", again);
  }, []);

  // Mở trang chưa xem: đợi trang vẽ xong (và hiệu ứng chuyển trang) rồi mới tìm các chỗ cần chỉ.
  useEffect(() => {
    setSteps(null);
    const list = TOURS[route];
    if (!list || seen[route] || !data || !settings.mode) return;
    const t = window.setTimeout(() => {
      if (document.querySelector("dialog[open]")) return;          // đang mở hộp thoại thì để lần sau
      const found = list.map((step) => ({ step, el: visible(step.at) })).filter((x): x is { step: Step; el: HTMLElement } => !!x.el);
      if (found.length) { setI(0); setSteps(found); }
    }, 700);
    return () => window.clearTimeout(t);
  }, [route, seen, data, settings.mode]);

  const done = useCallback(() => {
    const nextSeen = { ...seen, [route]: true as const };
    setSeen(nextSeen);
    writeJson(KEYS.tour, nextSeen);
    setSteps(null);
  }, [seen, route]);

  const cur = steps?.[i];
  useLayoutEffect(() => {
    if (!cur) return;
    cur.el.scrollIntoView({ block: "center", behavior: "instant" as ScrollBehavior });
    const measure = () => setBox(cur.el.getBoundingClientRect());
    measure();
    next.current?.focus();
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => { window.removeEventListener("resize", measure); window.removeEventListener("scroll", measure, true); };
  }, [cur]);

  useEffect(() => {
    if (!steps) return;
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") done();
      if (e.key !== "Tab") return;
      // Giữ con trỏ bàn phím trong thẻ hướng dẫn (phía sau đang bị che).
      const btns = [...document.querySelectorAll<HTMLElement>(".tour-card button")];
      const at = btns.indexOf(document.activeElement as HTMLElement);
      e.preventDefault();
      btns[(at + (e.shiftKey ? -1 : 1) + btns.length) % btns.length]?.focus();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [steps, done]);

  if (!steps || !cur || !box) return null;
  const last = i === steps.length - 1;
  const pad = 8;
  const below = box.bottom + 200 < window.innerHeight || box.top < 220;
  const cardTop = below ? Math.min(box.bottom + 14, window.innerHeight - 210) : undefined;
  const cardBottom = below ? undefined : window.innerHeight - box.top + 14;
  const cardW = Math.min(440, window.innerWidth - 24);
  const cardLeft = Math.min(Math.max(12, box.left + box.width / 2 - cardW / 2), window.innerWidth - cardW - 12);

  return (
    <div className="tour" role="dialog" aria-modal="true" aria-labelledby="tour-t" aria-describedby="tour-d">
      <div className="tour-hole" aria-hidden="true"
        style={{ top: box.top - pad, left: box.left - pad, width: box.width + pad * 2, height: box.height + pad * 2 }} />
      <div className="tour-card" style={{ top: cardTop, bottom: cardBottom, left: cardLeft, width: cardW }} key={i}>
        <Mascot mood={last ? "an-mung" : "huong-dan"} size={64} />
        <div className="tour-text">
          <b id="tour-t">{cur.step.title}</b>
          <p id="tour-d">{cur.step.say(you, me)}</p>
          <div className="tour-actions">
            <span className="tour-count" aria-label={`Bước ${i + 1} trên ${steps.length}`}>{i + 1}/{steps.length}</span>
            <button className="btn btn-ghost btn-sm" onClick={done}>{last ? "Đóng" : "Bỏ qua"}</button>
            <button ref={next} className="btn btn-primary btn-sm" onClick={() => (last ? done() : setI(i + 1))}>{last ? "Hiểu rồi" : "Tiếp"}</button>
          </div>
        </div>
      </div>
    </div>
  );
}
