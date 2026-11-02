/* Ô chọn tự vẽ thay cho <select> và lịch của trình duyệt (mỗi máy hiện một kiểu, lịch Chrome còn ghi tiếng Anh).
   Bảng chọn dùng Popover API: nằm ở lớp trên cùng nên không bị hộp thoại cắt mất, bấm ra ngoài hay Esc là đóng. */
import { Check, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

// React 18 chưa có kiểu cho thuộc tính popover (React 19 mới có); thuộc tính chữ thường vẫn được đưa xuống DOM.
declare module "react" { interface HTMLAttributes<T> { popover?: "auto" | "manual" } }

/** ``long``: chữ hiện trên nút khi đã chọn, nếu khác chữ trong bảng (bảng ghi "4", nút ghi "Ngày 4"). */
export interface Option { value: string; label: string; long?: string; icon?: ReactNode; wide?: boolean }

type PopEl = HTMLDivElement & { showPopover?: () => void; hidePopover?: () => void };

/** Mở / đóng một bảng popover đặt sát dưới (hoặc trên, nếu dưới thiếu chỗ) nút bấm. */
function usePopover(onOpen?: (pop: HTMLDivElement) => void) {
  const btn = useRef<HTMLButtonElement>(null);
  const pop = useRef<PopEl>(null);
  const [open, setOpen] = useState(false);

  const place = () => {
    const b = btn.current?.getBoundingClientRect(), p = pop.current;
    if (!b || !p) return;
    const gap = 6, vw = window.innerWidth, vh = window.innerHeight;
    p.style.minWidth = `${Math.max(b.width, 220)}px`;
    p.style.maxHeight = "";
    const h = p.offsetHeight, w = p.offsetWidth;
    const below = vh - b.bottom - gap - 8, above = b.top - gap - 8;
    const up = h > below && above > below;
    p.style.maxHeight = `${Math.max(160, up ? above : below)}px`;
    p.style.left = `${Math.min(Math.max(8, b.left), vw - w - 8)}px`;
    p.style.top = up ? `${Math.max(8, b.top - gap - Math.min(h, above))}px` : `${b.bottom + gap}px`;
  };

  useLayoutEffect(() => {
    const p = pop.current;
    if (!p) return;
    const onToggle = (e: Event) => setOpen((e as Event & { newState?: string }).newState === "open");
    p.addEventListener("toggle", onToggle);
    return () => p.removeEventListener("toggle", onToggle);
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    place();
    onOpen?.(pop.current!);
    // cuộn chính bảng chọn thì không đặt lại: place() bỏ max-height để đo, làm bảng nhảy về đầu (cuộn không xuống được)
    const again = (e?: Event) => { if (!(e?.target instanceof Node && pop.current?.contains(e.target))) place(); };
    window.addEventListener("resize", again);
    window.addEventListener("scroll", again, true);
    return () => { window.removeEventListener("resize", again); window.removeEventListener("scroll", again, true); };
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const show = () => { pop.current?.showPopover?.(); };
  const hide = () => { pop.current?.hidePopover?.(); btn.current?.focus(); };
  return { btn, pop, open, show, hide };
}

/** Di chuyển con trỏ trong lưới ô bằng phím mũi tên (cols = 1 là danh sách dọc). */
function arrowMove(e: KeyboardEvent, items: HTMLElement[], cols: number) {
  const i = items.indexOf(document.activeElement as HTMLElement);
  const step: Record<string, number> = { ArrowDown: cols, ArrowUp: -cols, ArrowRight: cols > 1 ? 1 : 0, ArrowLeft: cols > 1 ? -1 : 0 };
  let to: number | null = null;
  if (e.key in step && step[e.key]) to = Math.min(items.length - 1, Math.max(0, (i < 0 ? 0 : i) + step[e.key]));
  if (e.key === "Home") to = 0;
  if (e.key === "End") to = items.length - 1;
  if (to === null) return;
  e.preventDefault();
  items[to]?.focus();
}

/** Ô chọn một trong nhiều. ``cols`` > 1: bảng dạng lưới (giờ, ngày trong tháng). */
export function Select({ value, onChange, options, id, label, ariaLabel, cols = 1, className = "" }: {
  value: string; onChange: (v: string) => void; options: Option[];
  id?: string; label?: string; ariaLabel?: string; cols?: number; className?: string;
}) {
  const auto = useId();
  const listId = `${id ?? auto}-list`;
  const { btn, pop, open, show, hide } = usePopover((p) => {
    (p.querySelector<HTMLElement>('[aria-selected="true"]') ?? p.querySelector<HTMLElement>("[role=option]"))?.focus({ preventScroll: false });
  });
  const cur = options.find((o) => o.value === value);
  const pick = (v: string) => { onChange(v); hide(); };

  return (
    <>
      <button ref={btn} id={id} type="button" className={`pick-btn ${className}`} aria-haspopup="listbox" aria-expanded={open}
        aria-controls={listId} aria-label={ariaLabel ? `${ariaLabel}: ${cur?.label ?? "chưa chọn"}` : undefined}
        onClick={() => (open ? hide() : show())}
        onKeyDown={(e) => { if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); show(); } }}>
        {cur?.icon}
        <span className="pick-val">{cur?.long ?? cur?.label ?? "Chọn…"}</span>
        <ChevronDown className="pick-caret" size={16} strokeWidth={2.4} aria-hidden="true" />
      </button>
      <div ref={pop} id={listId} popover="auto" className={`pick-pop${cols > 1 ? " grid" : ""}`} role="listbox"
        aria-label={label ?? ariaLabel} style={cols > 1 ? { gridTemplateColumns: `repeat(${cols}, 1fr)` } : undefined}
        onKeyDown={(e) => arrowMove(e, [...e.currentTarget.querySelectorAll<HTMLElement>("[role=option]")], cols)}>
        {open && options.map((o) => (
          <button key={o.value} type="button" role="option" aria-selected={o.value === value}
            className={`pick-opt${o.wide ? " wide" : ""}`} onClick={() => pick(o.value)}>
            {o.icon}
            <span className="pick-label">{o.label}</span>
            {cols === 1 && o.value === value && <Check className="pick-tick" size={16} strokeWidth={3} aria-hidden="true" />}
          </button>
        ))}
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ lịch */

const WEEKDAYS = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];
const pad = (n: number) => String(n).padStart(2, "0");
const keyOf = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`;

/** Các ô của một tháng, tuần bắt đầu từ thứ Hai: null là ô trống đầu tháng. */
export function monthCells(y: number, m: number): (number | null)[] {
  const lead = (new Date(y, m, 1).getDay() + 6) % 7;
  const days = new Date(y, m + 1, 0).getDate();
  return [...Array<null>(lead).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
}

/** Chọn ngày (yyyy-mm-dd). ``max``: không cho chọn sau ngày này (ghi chi tiêu thì không có ngày mai). */
export function DatePicker({ value, onChange, max, label = "Chọn ngày", children }: {
  value: string; onChange: (v: string) => void; max?: string; label?: string; children: ReactNode;
}) {
  const [view, setView] = useState(() => [Number(value.slice(0, 4)), Number(value.slice(5, 7)) - 1] as const);
  const { btn, pop, open, show, hide } = usePopover((p) => p.querySelector<HTMLElement>('[aria-selected="true"], .cal-day:not(:disabled)')?.focus());
  const [y, m] = view;
  const shift = (k: number) => setView(([yy, mm]) => [yy + Math.floor((mm + k) / 12), (mm + k + 12) % 12] as const);
  const canNext = !max || keyOf(m === 11 ? y + 1 : y, (m + 1) % 12, 1).slice(0, 7) <= max.slice(0, 7);

  return (
    <>
      <button ref={btn} type="button" className="tab" aria-haspopup="dialog" aria-expanded={open}
        onClick={() => { if (open) { hide(); return; } setView([Number(value.slice(0, 4)), Number(value.slice(5, 7)) - 1]); show(); }}>
        {children}
      </button>
      <div ref={pop} popover="auto" className="pick-pop cal" role="dialog" aria-label={label}>
        {open && (
          <>
            <div className="cal-head">
              <button type="button" className="ms-arrow" aria-label="Tháng trước" onClick={() => shift(-1)}><ChevronLeft size={20} aria-hidden="true" /></button>
              <b aria-live="polite">Tháng {m + 1}, {y}</b>
              <button type="button" className="ms-arrow" aria-label="Tháng sau" disabled={!canNext} onClick={() => shift(1)}><ChevronRight size={20} aria-hidden="true" /></button>
            </div>
            <div className="cal-grid" role="grid" onKeyDown={(e) => arrowMove(e, [...e.currentTarget.querySelectorAll<HTMLElement>(".cal-day:not(:disabled)")], 7)}>
              {WEEKDAYS.map((w) => <span key={w} className="cal-wd" aria-hidden="true">{w}</span>)}
              {monthCells(y, m).map((d, i) => {
                if (!d) return <span key={`x${i}`} />;
                const k = keyOf(y, m, d);
                return (
                  <button key={k} type="button" className="cal-day" aria-selected={k === value} disabled={!!max && k > max}
                    aria-label={`Ngày ${d} tháng ${m + 1}`} onClick={() => { onChange(k); hide(); }}>
                    {d}
                  </button>
                );
              })}
            </div>
          </>
        )}
      </div>
    </>
  );
}
