import { useEffect, useRef, useState } from "react";
import { monthLabel, monthShort, vnd, vndShort } from "../format";
import type { MonthSummary } from "../types";

/* Quy ước chung (theo hướng dẫn dataviz + luật "một biểu đồ, một điểm được tô"):
   - cột màu cát trung tính; chỉ một điểm đáng kể (ngày / tháng cao nhất) được tô tím và gắn nhãn số
   - một chuỗi số liệu thì không cần chú giải; đầu cột bo 4px, gắn đáy
   - lưới mờ, nhãn trục bằng chữ phụ; rê chuột / chạm vào cột thì hiện số chính xác
   - chữ luôn dùng màu chữ, màu của dữ liệu chỉ nằm ở hình */

/** Bề rộng thật của khung chứa, để chữ trên trục luôn đúng cỡ 11px dù màn hình hẹp hay rộng. */
function useWidth(fallback: number) {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(fallback);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(260, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

function niceMax(v: number): number {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  const n = v / p;
  const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10;
  return step * p;
}

function barPath(x: number, y: number, w: number, h: number, r = 4) {
  if (h <= 0) return "";
  const rr = Math.min(r, w / 2, h);
  return `M${x},${y + h}V${y + rr}Q${x},${y} ${x + rr},${y}H${x + w - rr}Q${x + w},${y} ${x + w},${y + rr}V${y + h}Z`;
}

/* ------------------------------------------------------------------ chi theo ngày */

export function DailyBars({ daily, month }: { daily: number[]; month: string }) {
  const [active, setActive] = useState<number | null>(null);
  const [ref, W] = useWidth(640);
  const H = W < 480 ? 170 : W < 700 ? 300 : 240, L = 40, B = 24, T = 8;
  const max = niceMax(Math.max(...daily, 0));
  const plotW = W - L, plotH = H - B - T;
  const col = plotW / daily.length;
  const bw = Math.max(4, col * 0.62);
  const y = (v: number) => T + plotH - (v / max) * plotH;
  const ticks = [0, max / 2, max];
  const total = daily.reduce((a, b) => a + b, 0);
  const peak = daily.indexOf(Math.max(...daily));
  const mm = month.slice(5, 7);
  const marks = W < 480 ? [1, 10, 20, daily.length] : [1, 8, 15, 22, daily.length];

  return (
    <div className="chart" ref={ref}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img"
        aria-label={`Chi tiêu từng ngày ${monthLabel(month)}: tổng ${vnd(total)}, nhiều nhất ngày ${peak + 1} với ${vnd(daily[peak] ?? 0)}`}
        onMouseLeave={() => setActive(null)}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={L} x2={W} y1={y(t)} y2={y(t)} stroke="var(--grid)" strokeWidth={1} />
            <text x={L - 8} y={y(t) + 4} textAnchor="end" className="axis-label">{t === 0 ? "0" : vndShort(t)}</text>
          </g>
        ))}
        {daily.map((v, i) => {
          const x = L + i * col + (col - bw) / 2;
          return (
            <g key={i}>
              <path d={barPath(x, y(v), bw, T + plotH - y(v))}
                fill={i === peak && v > 0 ? "var(--accent)" : "var(--viz-bar)"} opacity={active === null || active === i ? 1 : 0.55} />
              <rect x={L + i * col} y={T} width={col} height={plotH} fill="transparent"
                onMouseEnter={() => setActive(i)} onPointerDown={() => setActive(i)} />
            </g>
          );
        })}
        {marks.map((d) => (
          <text key={d} x={L + (d - 0.5) * col} y={H - 6} textAnchor="middle" className="axis-label">{d}/{mm}</text>
        ))}
      </svg>
      {active !== null && (
        <div className="tooltip" style={{ left: `${((L + (active + 0.5) * col) / W) * 100}%`, top: `${(y(daily[active]) / H) * 100}%` }}>
          {vnd(daily[active])}
          <span>Ngày {active + 1}/{mm}</span>
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ 12 tháng */

export function MonthlyBars({ months, selected, onSelect }: {
  months: MonthSummary[]; selected: string; onSelect: (m: string) => void;
}) {
  const [active, setActive] = useState<number | null>(null);
  const [ref, W] = useWidth(640);
  const H = W < 480 ? 196 : 226, L = 40, B = 26, T = 28;
  const max = niceMax(Math.max(...months.map((m) => m.spending), 0));
  const plotW = W - L, plotH = H - B - T;
  const col = plotW / months.length;
  const bw = Math.min(36, col * 0.6);
  const y = (v: number) => T + plotH - (v / max) * plotH;
  const peak = months.reduce((b, m, i) => (m.spending > months[b].spending ? i : b), 0);

  return (
    <div className="chart" ref={ref}>
      <svg viewBox={`0 0 ${W} ${H}`} role="group" aria-label="Chi tiêu 12 tháng, chọn một cột để xem tháng đó"
        onMouseLeave={() => setActive(null)}>
        {[0, max / 2, max].map((t) => (
          <g key={t}>
            <line x1={L} x2={W} y1={y(t)} y2={y(t)} stroke="var(--grid)" strokeWidth={1} />
            <text x={L - 8} y={y(t) + 4} textAnchor="end" className="axis-label">{t === 0 ? "0" : vndShort(t)}</text>
          </g>
        ))}
        {months.map((m, i) => {
          const x = L + i * col + (col - bw) / 2;
          const on = m.month === selected;
          return (
            <g key={m.month} role="button" tabIndex={0}
              aria-label={`${monthLabel(m.month)}: ${vnd(m.spending)}${on ? ", đang chọn" : ""}`}
              aria-pressed={on}
              onClick={() => onSelect(m.month)}
              onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onSelect(m.month); } }}
              onMouseEnter={() => setActive(i)} onFocus={() => setActive(i)} onBlur={() => setActive(null)}
              style={{ cursor: "pointer", outline: "none" }}>
              <path d={barPath(x, y(m.spending), bw, T + plotH - y(m.spending))}
                fill={i === peak ? "var(--accent)" : on ? "var(--viz-bar-on)" : "var(--viz-bar)"} />
              {i === peak && (
                <g aria-hidden="true">
                  <rect x={L + (i + 0.5) * col - 26} y={y(m.spending) - 24} width={52} height={19} rx={5} fill="var(--accent)" />
                  <text x={L + (i + 0.5) * col} y={y(m.spending) - 10.5} textAnchor="middle" className="peak-label">{vndShort(m.spending)}</text>
                </g>
              )}
              <rect x={L + i * col} y={T} width={col} height={plotH + B} fill="transparent" />
              <text x={L + (i + 0.5) * col} y={H - 6} textAnchor="middle" className="axis-label"
                style={on ? { fill: "var(--text)", fontWeight: 700 } : undefined}>{monthShort(m.month)}</text>
            </g>
          );
        })}
      </svg>
      {active !== null && (
        <div className="tooltip" style={{ left: `${((L + (active + 0.5) * col) / W) * 100}%`, top: `${(y(months[active].spending) / H) * 100}%` }}>
          {vnd(months[active].spending)}
          <span>{monthLabel(months[active].month)}</span>
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ vành khuyên (≤ 3 phần) */

export interface Slice { key: string; label: string; value: number; color: string }

export function Donut({ slices, centerLabel }: { slices: Slice[]; centerLabel: string }) {
  const [active, setActive] = useState<string | null>(null);
  const total = slices.reduce((a, s) => a + s.value, 0);
  const R = 60, SW = 18, C = 2 * Math.PI * R, GAP = 3;
  let offset = 0;
  const shown = slices.find((s) => s.key === active);

  return (
    <div className="chart" style={{ width: 148, height: 148 }}>
      <svg viewBox="0 0 148 148" role="img" aria-label={slices.map((s) => `${s.label} ${vnd(s.value)}`).join(", ")}>
        <g transform="rotate(-90 74 74)">
          {slices.filter((s) => s.value > 0).map((s) => {
            const len = (s.value / total) * C;
            const dash = Math.max(0, len - GAP);
            const el = (
              <circle key={s.key} cx={74} cy={74} r={R} fill="none" stroke={s.color} strokeWidth={active === s.key ? SW + 4 : SW}
                strokeDasharray={`${dash} ${C - dash}`} strokeDashoffset={-offset}
                onMouseEnter={() => setActive(s.key)} onMouseLeave={() => setActive(null)}
                onPointerDown={() => setActive(s.key)} style={{ transition: "stroke-width .15s" }} />
            );
            offset += len;
            return el;
          })}
        </g>
        <text x={74} y={70} textAnchor="middle" style={{ fontSize: "var(--fs-meta)", fill: "var(--text-3)", fontWeight: 600 }}>
          {shown ? shown.label : centerLabel}
        </text>
        <text x={74} y={90} textAnchor="middle" style={{ fontSize: "var(--fs-body)", fill: "var(--text)", fontWeight: 800, fontFamily: "var(--font-display)" }}>
          {vndShort(shown ? shown.value : total, 2)}
        </text>
      </svg>
    </div>
  );
}
