import type React from "react";
import { ChevronDown, ChevronLeft, ChevronRight, X } from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { SOURCE_TONE } from "../categories";
import { dateFull, dateShort, isoDay, SOURCE_NAME, vnd, vndShort } from "../format";
import { useStore, type Mood } from "../store";
import { Flower } from "./WeekBranch";
import { reducedMotion, useCountUp } from "../motion";

/* ------------------------------------------------------------------ linh vật */

/** Đạo cụ vẽ thêm quanh mặt Mai, toạ độ theo khung ảnh 100×100 (đầu Mai nằm giữa, hai góc trên và góc dưới trái trống). */
type Prop = "tim" | "sao" | "so" | "phao-giay" | "cham-than" | "kinh-lup" | "bong-den" | "vuong-mien" | "mo-hoi" | "zzz";

/** Tâm trạng → mặt Mai (ảnh trong public/mascot, dựng bằng scripts/build_mascot.py) + đạo cụ + cách phản ứng khi hiện. */
const LOOK: Record<Mood, { face: string; prop?: Prop; react?: "hop" | "droop"; talk?: boolean; alt: string }> = {
  "chao-don": { face: "mac-dinh", prop: "tim", talk: true, alt: "Mai cười chào, bên cạnh trái tim" },
  "huong-dan": { face: "mac-dinh", prop: "so", talk: true, alt: "Mai cười, bên cạnh cuốn sổ mở" },
  "thanh-cong": { face: "mac-dinh-nham", prop: "sao", alt: "Mai cười híp mắt, bên cạnh ngôi sao lấp lánh" },
  "nhac-nho": { face: "lo-lang", prop: "cham-than", react: "droop", alt: "Mai hơi lo, bên cạnh dấu chấm than" },
  "an-mung": { face: "mat-sao", prop: "phao-giay", react: "hop", alt: "Mai mắt lấp lánh, pháo giấy bay quanh" },
  "buon": { face: "xin-loi", alt: "Mai chắp tay xin lỗi" },
  "dang-phan-tich": { face: "suy-nghi", prop: "kinh-lup", alt: "Mai chống cằm suy nghĩ, bên cạnh kính lúp" },
  "tim-thay": { face: "ngac-nhien", prop: "bong-den", alt: "Mai tròn mắt, bên cạnh bóng đèn sáng" },
  "dat-muc-tieu": { face: "mat-sao", prop: "vuong-mien", react: "hop", alt: "Mai mắt lấp lánh, bên cạnh vương miện" },
  "tam-biet": { face: "mac-dinh", alt: "Mai mỉm cười" },
  "suy-nghi": { face: "suy-nghi", alt: "Mai chống cằm suy nghĩ" },
  "buon-ngu": { face: "buon-ngu", prop: "zzz", alt: "Mai buồn ngủ, ngáp" },
  "phong-ma": { face: "phong-ma", alt: "Mai phồng má dỗi" },
  "like": { face: "like", react: "hop", alt: "Mai nháy mắt, giơ ngón cái" },
  "om-heo": { face: "om-heo", alt: "Mai ôm heo đất" },
  "che-mat": { face: "che-mat", alt: "Mai lấy tay che mắt" },
  "ngai-ngung": { face: "ngai-ngung", prop: "mo-hoi", alt: "Mai gãi đầu cười ngượng" },
  "cam-on": { face: "mat-tim", prop: "tim", react: "hop", alt: "Mai mắt hình trái tim" },
};
/** Mặt nào có ảnh chớp mắt / hé miệng vẽ đè đúng khung (scripts/build_mascot.py ghép từ ảnh của Alice). */
const FRAMES: Record<string, { blink: string; talk: string }> = { "mac-dinh": { blink: "mac-dinh-chop", talk: "mac-dinh-mo" } };

const INK = "#251C3B";
/** Đặt một đạo cụ: nhóm ngoài lo vị trí, nhóm trong (.pi) để CSS cho chuyển động mà không đè mất vị trí. */
const at = (x: number, y: number, k: number, r: number, el: ReactNode) => (
  <g key={`${x}-${y}`} transform={`translate(${x} ${y}) rotate(${r}) scale(${k})`}><g className="pi">{el}</g></g>
);
const SPARK = <path d="M0-7Q1-1 7 0 1 1 0 7-1 1-7 0-1-1 0-7Z" fill="#FFD13F" />;
const PROPS: Record<Prop, ReactNode> = {
  tim: at(85, 17, 1.25, 14, <>
    <path d="M0 5C-8-1-8-9-3-9-1-9 0-7.5 0-6.5 0-7.5 1-9 3-9 8-9 8-1 0 5Z" fill="#FF8FB3" />
    <ellipse cx="-3.6" cy="-5.6" rx="1.6" ry="1.1" fill="#fff" stroke="none" />
  </>),
  sao: <>{at(12, 18, 1.3, 0, SPARK)}{at(89, 30, 0.85, 0, SPARK)}{at(82, 9, 0.6, 0, SPARK)}</>,
  so: at(13, 81, 1.1, -12, <>
    <path d="M-11-5V7Q-5.5 5 0 7 5.5 5 11 7V-5Q5.5-7 0-5-5.5-7-11-5Z" fill="#6D4BE5" />
    <path d="M-10-6V5Q-5 3.5 0 5.5V-5Q-5-7.5-10-6Z" fill="#fff" />
    <path d="M10-6V5Q5 3.5 0 5.5V-5Q5-7.5 10-6Z" fill="#fff" />
    <path d="M-7.5-2.5Q-4.5-3.5-2-2.3M-7.5 .5Q-4.5-.5-2 .7M2-2.3Q4.5-3.5 7.5-2.5" fill="none" stroke="#C4B0FF" strokeWidth={0.7} />
  </>),
  "phao-giay": <>
    {at(11, 85, 1, -35, <><path d="M-4 8H4L0-8Z" fill="#FFD13F" /><path d="M-2.6 3.5H2.6M-1.5-1H1.5" stroke="#FF8FB3" strokeWidth={1.3} /></>)}
    {([[9, 12, "#FF8FB3", 20], [22, 6, "#FFD13F", -30], [79, 6, "#6D4BE5", 15], [93, 17, "#FFD13F", 40], [94, 42, "#FF8FB3", -20], [6, 42, "#6D4BE5", 30]] as const)
      .map(([x, y, c, r]) => at(x, y, 1, r, <rect x={-1.6} y={-2.6} width={3.2} height={5.2} rx={0.8} fill={c} />))}
  </>,
  "cham-than": at(13, 21, 1.15, 0, <>
    <path d="M0-9 9 7H-9Z" fill="#FFD13F" />
    <rect x="-1.2" y="-4" width="2.4" height="6.6" rx="1.2" fill={INK} stroke="none" />
    <circle cy="4.7" r="1.4" fill={INK} stroke="none" />
  </>),
  "kinh-lup": at(83, 19, 1, 0, <>
    <path d="M5 5 11.5 11.5" stroke="#6D4BE5" strokeWidth={3.4} strokeLinecap="round" />
    <circle r="7.5" fill="#DFF3FF" stroke="#6D4BE5" strokeWidth={2.2} />
    <path d="M-4.2-1.5Q-3.6-4.2-1-4.6" fill="none" stroke="#fff" strokeWidth={1.4} strokeLinecap="round" />
  </>),
  "bong-den": at(14, 22, 1, 0, <>
    <path d="M-9-4-12-6M-8-11-10.5-14M0-15V-18M8-11 10.5-14M9-4 12-6" stroke="#FFC52E" strokeWidth={1.7} strokeLinecap="round" />
    <path d="M0-11C-5.5-11-8-7-8-3.5-8 0-5 2-3.6 4H3.6C5 2 8 0 8-3.5 8-7 5.5-11 0-11Z" fill="#FFE27A" />
    <rect x="-3.8" y="4" width="7.6" height="4.2" rx="1.2" fill="#C4B0FF" />
    <path d="M-2.5-5Q-3.5-8-.5-8.5" fill="none" stroke="#fff" strokeWidth={1.2} strokeLinecap="round" />
  </>),
  "vuong-mien": at(83, 14, 1.15, 16, <>
    <path d="M-9 5-10-5-4.5-.5 0-8 4.5-.5 10-5 9 5Z" fill="#FFD13F" />
    <circle cy="1.5" r="1.6" fill="#FF8FB3" />
    <circle cx="-5.5" cy="2.2" r="1.1" fill="#6D4BE5" />
    <circle cx="5.5" cy="2.2" r="1.1" fill="#6D4BE5" />
  </>),
  "mo-hoi": at(86, 30, 1.1, 0, <path d="M0-8C-2-3-4.5 0-4.5 3a4.5 4.5 0 0 0 9 0C4.5 0 2-3 0-8Z" fill="#8FD3FF" />),
  zzz: <>{([[80, 24, 7], [87, 15, 9], [94, 5, 11]] as const).map(([x, y, f]) => at(x, y, 1, -8,
    <text textAnchor="middle" fontSize={f} fontWeight={800} fontFamily="Barlow Condensed, sans-serif" fill="#6D4BE5" stroke="none">z</text>))}</>,
};

/** Đạo cụ kiểu sticker: nét mực mảnh, viền kem bằng bộ lọc nở đường bao (id riêng mỗi lần vẽ). */
function MascotProp({ kind }: { kind: Prop }) {
  const id = useId();
  return (
    <svg className={`mascot-prop prop-${kind}`} viewBox="0 0 100 100" aria-hidden="true" focusable="false">
      <filter id={id} x="-10%" y="-10%" width="120%" height="120%">
        <feMorphology in="SourceAlpha" operator="dilate" radius="1.4" result="grow" />
        <feFlood floodColor="#FFF7E7" />
        <feComposite in2="grow" operator="in" result="halo" />
        <feMerge><feMergeNode in="halo" /><feMergeNode in="SourceGraphic" /></feMerge>
      </filter>
      <g filter={`url(#${id})`} stroke={INK} strokeWidth={0.7} strokeLinejoin="round">{PROPS[kind]}</g>
    </svg>
  );
}

export const mascotSrc = (name: string) => `${import.meta.env.BASE_URL}mascot/${name}.webp`;

/** Ảnh trong public/mascot theo tên file (mặt Mai hoặc avatar). */
export function MascotImg({ name, ...rest }: { name: string } & Omit<React.ImgHTMLAttributes<HTMLImageElement>, "src">) {
  return <img {...rest} src={mascotSrc(name)} />;
}

/** Mai theo tâm trạng: mặt + đạo cụ. Vừa hiện (hoặc đổi tâm trạng) thì nảy nhẹ, chớp mắt vài lần, nói thì hé miệng. */
export function Mascot({ mood, size = 120, className = "", decorative = false }: {
  mood: Mood; size?: number; className?: string; decorative?: boolean;
}) {
  const look = LOOK[mood];
  const frames = FRAMES[look.face];
  const img = { width: size, height: size, alt: "", draggable: false };
  return (
    <span className={`mascot ${className}`} style={{ width: size, height: size }}
      {...(decorative ? { "aria-hidden": true } : { role: "img", "aria-label": look.alt })}>
      <span key={mood} className={`mascot-body ${look.react ?? ""}`}>
        <MascotImg name={look.face} {...img} />
        {frames && <MascotImg name={frames.blink} className="frame blink" {...img} />}
        {frames && look.talk && <MascotImg name={frames.talk} className="frame talk" {...img} />}
        {look.prop && <MascotProp kind={look.prop} />}
      </span>
    </span>
  );
}

export const moodFace = (mood: Mood) => LOOK[mood].face;

export const Avatar = ({ small = false }: { small?: boolean }) => (
  <MascotImg name="avatar" alt="" className={`avatar${small ? " sm" : ""}`} draggable={false} />
);

/* ------------------------------------------------------------------ nguồn tiền */

export function SourceBadge({ source }: { source: string }) {
  return (
    <span className={`source-badge tone-${SOURCE_TONE[source] ?? "gray"}`}>
      <i aria-hidden="true">{(SOURCE_NAME[source] ?? source).charAt(0)}</i>
      {SOURCE_NAME[source] ?? source}
    </span>
  );
}

/* ------------------------------------------------------------------ chọn tháng */

/** Chọn tháng tự làm: nút ‹ Tháng 10 › bấm qua lại, bấm vào chữ mở bảng 12 ô có số tiền từng tháng.
 *  ``onField``: nằm trong khối màu đầu trang (nền trong suốt nhạt thay cho nền giấy). */
export function MonthPicker({ onField = false }: { onField?: boolean }) {
  const { months, month, current, setMonth, today } = useStore();
  const [open, setOpen] = useState(false);
  const sel = current?.month ?? month;
  const [year, setYear] = useState(() => Number((sel ?? isoDay(today)).slice(0, 4)));
  if (!sel || months.length === 0) return null;
  const i = months.findIndex((m) => m.month === sel);
  const nowKey = isoDay(today).slice(0, 7);
  const label = (m: string) => (m.slice(0, 4) === nowKey.slice(0, 4) ? `Tháng ${Number(m.slice(5))}` : `T${Number(m.slice(5))}/${m.slice(0, 4)}`);
  const years = [...new Set([...months.map((m) => Number(m.month.slice(0, 4))), Number(nowKey.slice(0, 4))])].sort();
  const inYear = new Map(months.filter((m) => m.month.startsWith(String(year))).map((m) => [m.month, m]));
  const peak = Math.max(0, ...[...inYear.values()].map((m) => m.spending));
  const first = months[0].month;
  const pickMonth = (m: string) => { setMonth(m); setOpen(false); };

  return (
    <div className={`month-step${onField ? " on-field" : ""}`}>
      <button className="ms-arrow" aria-label="Tháng trước" disabled={i <= 0} onClick={() => setMonth(months[i - 1].month)}>
        <ChevronLeft size={20} strokeWidth={2.4} aria-hidden="true" />
      </button>
      <button className="ms-label" aria-haspopup="dialog" onClick={() => { setYear(Number(sel.slice(0, 4))); setOpen(true); }}>
        {label(sel)} <ChevronDown size={16} strokeWidth={2.4} aria-hidden="true" />
      </button>
      <button className="ms-arrow" aria-label="Tháng sau" disabled={i < 0 || i >= months.length - 1} onClick={() => setMonth(months[i + 1].month)}>
        <ChevronRight size={20} strokeWidth={2.4} aria-hidden="true" />
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Chọn tháng">
        <div className="ms-top">
          {years.length > 1 ? (
            <div className="seg-pill" role="group" aria-label="Năm">
              {years.map((y) => <button key={y} aria-pressed={y === year} onClick={() => setYear(y)}>{y}</button>)}
            </div>
          ) : <span className="muted" style={{ fontWeight: 700 }}>Năm {year}</span>}
          {months.some((m) => m.month === nowKey) && sel !== nowKey && (
            <button className="btn btn-secondary btn-sm" onClick={() => pickMonth(nowKey)}>Về tháng này</button>
          )}
        </div>
        <div className="ms-grid">
          {Array.from({ length: 12 }, (_, k) => {
            const key = `${year}-${String(k + 1).padStart(2, "0")}`;
            const m = inYear.get(key);
            if (!m) {
              const why = key > nowKey ? "chưa tới" : key < first ? "chưa có dữ liệu" : "chưa có sao kê";
              return <div key={key} className="ms-tile empty"><b>T{k + 1}</b><span>{why}</span></div>;
            }
            const isPeak = m.spending === peak && peak > 0 && inYear.size > 1;
            const note = m.partial ? (m.month === nowKey ? `đến ${dateShort(m.covered_to)}` : `${dateShort(m.covered_from)}–${dateShort(m.covered_to)}`) : "";
            return (
              <button key={key} className={`ms-tile${key === sel ? " on" : ""}${isPeak ? " peak" : ""}`} aria-current={key === sel ? "true" : undefined}
                aria-label={`Tháng ${k + 1}: chi ${vnd(m.spending)}${isPeak ? ", cao nhất năm" : ""}${note ? `, dữ liệu ${note}` : ""}`}
                onClick={() => pickMonth(key)}>
                <span className="ms-head"><b>T{k + 1}</b>{isPeak ? <i className="tag-peak">cao nhất</i> : note ? <i>{note}</i> : null}</span>
                <span className="ms-amt num">{vndShort(m.spending)}</span>
                <span className="ms-bar" aria-hidden="true"><span style={{ width: `${peak ? (m.spending / peak) * 100 : 0}%` }} /></span>
              </button>
            );
          })}
        </div>
        <p className="hint-line">Mỗi ô là tổng chi của tháng đó, chưa tính tiền tự chuyển giữa các ví.</p>
      </Sheet>
    </div>
  );
}

/* ------------------------------------------------------------------ hộp thoại */

/* Nút Back của điện thoại đóng hộp thoại trên cùng thay vì rời trang.
   Mỗi hộp thoại mở thêm một mục vào lịch sử trình duyệt ({heymaiSheet: độ sâu}).
   Bấm Back: trình duyệt lùi một mục, hộp thoại nào sâu hơn mục hiện tại thì đóng.
   Đóng bằng nút X / bấm ra ngoài: tự lùi mục của mình để lịch sử không dư. */
const openSheets: { close: () => void }[] = [];
let listening = false;
const depthNow = () => (typeof history.state?.heymaiSheet === "number" ? history.state.heymaiSheet : 0);

function onPop() {
  while (openSheets.length > depthNow()) openSheets.pop()!.close();
}

/** Đóng một hộp thoại rồi mở hộp khác ngay: hộp cũ đóng bằng history.back() (bất đồng bộ), nên phải chờ popstate của nó,
 *  không thì popstate tới sau đóng luôn hộp mới. Hẹn giờ dự phòng khi không có popstate (hộp cũ đã đóng bằng nút Back). */
export function afterSheetClose(fn: () => void) {
  let done = false;
  const run = () => { if (done) return; done = true; window.removeEventListener("popstate", run); setTimeout(fn, 0); };
  window.addEventListener("popstate", run);
  setTimeout(run, 400);
}

function useBackCloses(open: boolean, onClose: () => void) {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    if (!open) return;
    if (!listening) { window.addEventListener("popstate", onPop); listening = true; }
    const entry = { close: () => closeRef.current() };
    openSheets.push(entry);
    const depth = openSheets.length;
    history.pushState({ ...(history.state ?? {}), heymaiSheet: depth }, "");
    return () => {
      const i = openSheets.indexOf(entry);
      if (i < 0) return;                      // đã đóng bằng nút Back
      openSheets.splice(i, 1);
      if (depthNow() === depth) history.back();
    };
  }, [open]);
}

export function Sheet({ open, onClose, title, children, labelledBy, className = "" }: {
  open: boolean; onClose: () => void; title: string; children: ReactNode; labelledBy?: string; className?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [mounted, setMounted] = useState(open);       // giữ nội dung trong lúc trượt xuống
  useBackCloses(open, onClose);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open) {
      setMounted(true);
      if (!d.open) {
        d.style.transform = "";
        d.showModal();
        // showModal() đưa con trỏ vào nút Đóng; ô nào xin tự focus (ô nhập tiền) thì trả lại cho ô đó.
        d.querySelector<HTMLElement>("[data-autofocus]")?.focus();
      }
      return;
    }
    if (!d.open) return;
    const done = () => { d.close(); d.style.transform = ""; setMounted(false); };
    if (reducedMotion() || typeof d.animate !== "function") { done(); return; }
    // Safari, Firefox chưa giữ được <dialog> trên màn trong lúc chạy hiệu ứng đóng bằng CSS: chạy bằng JS rồi mới close().
    const bottom = matchMedia("(max-width: 639px)").matches;
    const ease = { duration: 200, easing: "cubic-bezier(0.3, 0, 0.8, 0.15)" };
    const out = d.animate([{ transform: d.style.transform || "none", opacity: 1 },
      { transform: bottom ? "translateY(100%)" : "translateY(16px)", opacity: bottom ? 1 : 0 }], ease);
    try { d.animate([{ opacity: 1 }, { opacity: 0 }], { ...ease, pseudoElement: "::backdrop" }); } catch { /* trình duyệt cũ: nền tắt ngay */ }
    out.onfinish = done;
    return () => { out.onfinish = null; out.cancel(); };
  }, [open]);

  // Vuốt thanh tiêu đề xuống để đóng (chỉ khi hộp thoại nằm sát đáy, trên điện thoại).
  const drag = useRef<{ y: number; t: number; v: number } | null>(null);
  const onDown = (e: React.PointerEvent) => {
    if (!matchMedia("(max-width: 639px)").matches || (e.target as HTMLElement).closest("button")) return;
    drag.current = { y: e.clientY, t: e.timeStamp, v: 0 };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onMove = (e: React.PointerEvent) => {
    const g = drag.current, d = ref.current;
    if (!g || !d) return;
    const dy = Math.max(0, e.clientY - g.y);
    g.v = (dy - (parseFloat(d.dataset.dy ?? "0"))) / Math.max(1, e.timeStamp - g.t);
    g.t = e.timeStamp;
    d.dataset.dy = String(dy);
    d.style.transform = `translateY(${dy}px)`;
  };
  const onUp = () => {
    const g = drag.current, d = ref.current;
    drag.current = null;
    if (!g || !d) return;
    const dy = parseFloat(d.dataset.dy ?? "0");
    delete d.dataset.dy;
    // Kéo quá 1/3 chiều cao hoặc vuốt nhanh (> 0,45 px/ms ≈ 450 px/s) thì đóng; không thì bật về.
    if (dy > d.offsetHeight / 3 || g.v > 0.45) { onClose(); return; }
    d.animate?.([{ transform: d.style.transform }, { transform: "none" }], { duration: 180, easing: "cubic-bezier(0.2, 0, 0, 1)" });
    d.style.transform = "";
  };

  const id = labelledBy ?? `sheet-${title.replace(/\s+/g, "-")}`;
  return (
    <dialog
      ref={ref}
      className={`sheet ${className}`}
      aria-labelledby={id}
      onClose={onClose}
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onClick={(e) => { if (e.target === ref.current) onClose(); }}
    >
      {(open || mounted) && (
        <div className="sheet-inner">
          <div className="sheet-head" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
            <h2 id={id}>{title}</h2>
            <button className="icon-btn" onClick={onClose} aria-label="Đóng">
              <X size={20} />
            </button>
          </div>
          {children}
        </div>
      )}
    </dialog>
  );
}

/* ------------------------------------------------------------------ trạng thái rỗng */

export function Empty({ mood, title, children, action }: {
  mood: Mood; title: string; children?: ReactNode; action?: ReactNode;
}) {
  return (
    <div className="empty">
      <div className="empty-art">
        <img className="branch-art" src={`${import.meta.env.BASE_URL}decor/canh-lat-phat.webp`} width={360} height={244} alt="" />
        <Mascot mood={mood} size={150} />
      </div>
      <div className="t">{title}</div>
      {children && <div className="d">{children}</div>}
      {action}
    </div>
  );
}

/* ------------------------------------------------------------------ thông báo */

export function Toasts() {
  const { toasts, dismissToast } = useStore();
  return (
    <div className="toast-wrap" role="status" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`toast${t.kind === "error" ? " error" : ""}`}>
          {t.mood && <MascotImg name={moodFace(t.mood)} alt="" />}
          <span>{t.text}</span>
          <button className="close" onClick={() => dismissToast(t.id)} aria-label="Đóng thông báo">
            <X size={16} />
          </button>
        </div>
      ))}
    </div>
  );
}

export function SampleBanner() {
  const { data, exitSample, today, you } = useStore();
  if (data?.meta.mode !== "sample") return null;
  return (
    <div className="banner-sample">
      <span>
        <b>{import.meta.env.VITE_DEMO === "1" ? "Bản demo" : "Dữ liệu mẫu"}</b> · giả sử hôm nay là {dateFull(isoDay(today))}, 8 giờ tối.
        {import.meta.env.VITE_REPO_URL && <> <a href={import.meta.env.VITE_REPO_URL} target="_blank" rel="noopener">Mã nguồn</a></>}
      </span>
      <button className="link-btn small" onClick={exitSample}>Dùng của {you}</button>
    </div>
  );
}

/** Mai nói: linh vật + bong bóng thoại */
/** Khối đầu trang cho trang phụ (Dạy Mai, Chuyển giữa ví, Cài đặt): tiêu đề, một con số to, một câu, Mai bên phải. */
export function PageHero({ title, stat, statLabel, tone = "lilac", mood = "huong-dan", aside, stats, children }: {
  title: string; stat?: number | string; statLabel?: string; tone?: "lilac" | "mint" | "cream"; mood?: Mood; aside?: ReactNode; stats?: ReactNode; children?: ReactNode;
}) {
  return (
    <header className={`page-hero ph-${tone}`}>
      <div className="ph-main">
        <div className="ph-title"><h1>{title}</h1>{aside}</div>
        {stat !== undefined && <p className="ph-stat"><b className="num">{stat}</b> <span>{statLabel}</span></p>}
        {children && <p className="ph-text">{children}</p>}
        {stats && <ul className="hero-stats">{stats}</ul>}
      </div>
      <MaiFrame shape="tron" size={150} className="ph-mai"><Mascot mood={mood} size={100} decorative /></MaiFrame>
    </header>
  );
}

/** Khung tròn / vuông Alice vẽ: Mai đặt trong khung thì không trôi lơ lửng trên nền thẻ. */
// url() trong biến CSS được tính theo file CSS (thư mục assets/), nên phải đưa đường dẫn đầy đủ
export function MaiFrame({ shape, size, className = "", children }: { shape: "tron" | "vuong"; size: number; className?: string; children: ReactNode }) {
  return (
    <span className={`mai-frame mf-${shape} ${className}`} style={{ width: size, height: size, "--frame": `url(${new URL(mascotSrc(`khung-${shape}`), document.baseURI).href})` } as React.CSSProperties} aria-hidden="true">
      {children}
    </span>
  );
}

/** Cảnh Mai vẽ cả thân (Alice): "canh-kinh-lup", "canh-hoa-don", "canh-tung-giay". Ảnh tĩnh, trang trí cạnh lời Mai. */
export function MaiScene({ name, size = 120 }: { name: string; size?: number }) {
  return <img className="mai-scene" src={`${import.meta.env.BASE_URL}mascot/${name}.png`} width={Math.round(size * 0.91)} height={size} alt="" aria-hidden="true" draggable={false} loading="lazy" />;
}

export function MaiSays({ mood, size = 96, scene, framed, children, className = "" }: { mood: Mood; size?: number; scene?: string; framed?: string; children: ReactNode; className?: string }) {
  return (
    <div className={`mascot-row mai-says ${className}`}>
      {framed ? <MaiFrame shape="vuong" size={Math.round(size * 1.5)}><img src={mascotSrc(framed)} alt="" draggable={false} /></MaiFrame>
        : scene ? <MaiScene name={scene} size={Math.round(size * 1.35)} /> : <Mascot mood={mood} size={size} />}
      <div className="bubble tail-left" style={{ flex: 1 }}>{children}</div>
    </div>
  );
}

/** Thanh tiến độ các bước (làm quen, lập kế hoạch) */
export function StepDots({ total, current, label }: { total: number; current: number; label: string }) {
  return (
    <div className="step-dots" role="progressbar" aria-label={label} aria-valuemin={1} aria-valuemax={total} aria-valuenow={current + 1}>
      {/* mỗi bước một bông: xong thì nở, bước đang làm nét đứt, còn lại là nụ (như cành mai) */}
      {Array.from({ length: total }, (_, i) => (
        <svg key={i} width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
          <Flower state={i < current ? "bloom" : i === current ? "today" : "empty"} x={12} y={12} s={i === current ? 22 : 18} />
        </svg>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ số tiền lớn */

/** Số tiền là tiêu điểm của màn: "334.000đ" → "334" to + ".000đ" nhỏ, dịu hơn. Đọc bằng máy đọc màn hình vẫn đủ số. */
export function BigMoney({ value, size, narrow = false }: { value: number; size?: number; narrow?: boolean }) {
  const full = vnd(value);
  const shown = vnd(useCountUp(value));          // chữ số lăn tới số mới; trình đọc màn hình đọc ngay số cuối (aria-label)
  const m = shown.match(/^(.*?)(\.\d{3}đ)$/);
  const [main, tail] = m ? [m[1], m[2]] : [shown, ""];
  // số càng dài thì chữ càng nhỏ, để không tràn màn điện thoại (theo số cuối, để chữ không co giãn khi đang lăn)
  const len = (full.match(/^(.*?)(\.\d{3}đ)$/)?.[1] ?? full).length;
  // narrow: khối số chừa cột phải cho Mai ngồi (điện thoại còn ~270px cho số)
  const bm = size ?? (narrow
    ? (len <= 3 ? 104 : len <= 5 ? 80 : len <= 6 ? 68 : len <= 7 ? 60 : 52)
    : (len <= 3 ? 104 : len <= 5 ? 88 : len <= 7 ? 72 : 60));
  // Số đổi (ghi khoản chi, chốt sổ, đổi tháng) thì nảy một cái; lần đầu hiện thì không.
  // element.animate chỉ đổi transform: chạy ngoài luồng chính, không render lại component.
  const ref = useRef<HTMLSpanElement>(null);
  const prev = useRef(value);
  useEffect(() => {
    if (prev.current === value) return;
    const up = value > prev.current;
    prev.current = value;
    if (reducedMotion()) return;
    ref.current?.animate(
      [{ transform: "none" }, { transform: up ? "translateY(-6%) scale(1.05)" : "translateY(4%) scale(0.96)" }, { transform: "none" }],
      { duration: 420, easing: "cubic-bezier(0.34, 1.56, 0.64, 1)" },
    );
  }, [value]);
  return (
    <span ref={ref} className="big-money" style={{ "--bm": `${bm}px` } as React.CSSProperties} aria-label={full}>
      <span className="m" aria-hidden="true">{main}</span>
      {tail && <span className="t" aria-hidden="true">{tail}</span>}
    </span>
  );
}

export const Chevron = () => <ChevronDown size={16} aria-hidden="true" />;
