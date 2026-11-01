/* Cành mai tuần này, vẽ ngang trong khối màu đầu màn Hôm nay.
   Mỗi đốt là một ngày; hoa kể trạng thái (luôn kèm chữ ở nhãn và trong aria-label):
   nở = trong mức · rơi hai cánh = lỡ vượt, vẫn giữ chuỗi · nụ = chưa ghi · nét đứt = hôm nay chờ chốt sổ · mắt cành = chưa tới.
   Nét cành và viền hoa dùng currentColor để đọc rõ trên nền vàng, nền hồng và nền mực ban đêm. */
import { useEffect, useRef } from "react";
import { dateShort } from "../format";
import type { BloomDay, BloomState } from "../planMath";

const GOLD = "var(--petal)", PINK = "#FF9DBC";
const WORD: Record<BloomState, string> = {
  bloom: "nở, tiêu trong mức", over: "rơi hai cánh, lỡ tiêu quá nhưng vẫn giữ chuỗi",
  today: "hôm nay, chờ chốt sổ", empty: "nụ, chưa ghi gì", future: "chưa tới",
};

function Petals({ angles, fill, dashed = false }: { angles: number[]; fill: string; dashed?: boolean }) {
  return (
    <>
      {angles.map((a) => (
        <ellipse key={a} cx="12" cy="6.6" rx="3.5" ry="4.5" transform={`rotate(${a} 12 12)`} fill={fill}
          stroke="currentColor" strokeWidth={dashed ? 1.15 : 1.05} strokeDasharray={dashed ? "2 1.7" : undefined} />
      ))}
    </>
  );
}

function Flower({ state, x, y, s }: { state: BloomState; x: number; y: number; s: number }) {
  const t = `translate(${x - s / 2} ${y - s / 2}) scale(${s / 24})`;
  if (state === "future") return <circle cx={x} cy={y} r={3.2} fill="var(--field-bg-solid, #FFD13F)" stroke="currentColor" strokeWidth={1.4} />;
  return (
    <g transform={t}>
      {state === "bloom" && <><Petals angles={[0, 72, 144, 216, 288]} fill={GOLD} /><circle cx="12" cy="12" r="2.6" fill={PINK} stroke="currentColor" strokeWidth="1" /></>}
      {state === "over" && (
        <>
          <Petals angles={[0, 144, 216]} fill={GOLD} />
          <circle cx="12" cy="12" r="2.6" fill={PINK} stroke="currentColor" strokeWidth="1" />
          <ellipse cx="20.4" cy="19" rx="2.2" ry="2.9" transform="rotate(48 20.4 19)" fill={GOLD} stroke="currentColor" strokeWidth="1" />
          <ellipse cx="15.6" cy="24.4" rx="2" ry="2.7" transform="rotate(-24 15.6 24.4)" fill={GOLD} stroke="currentColor" strokeWidth="1" opacity="0.8" />
        </>
      )}
      {state === "today" && <><Petals angles={[0, 72, 144, 216, 288]} fill="none" dashed /><circle cx="12" cy="12" r="2.2" fill="none" stroke="currentColor" strokeWidth="1.1" /></>}
      {state === "empty" && (
        <>
          <path d="M12 17c-2.6 0-4.4-1.4-4.8-3.6 2.2 0 3.9.9 4.8 2.6Z" fill="#8CC9A0" stroke="currentColor" strokeWidth="0.9" />
          <path d="M12 17c2.6 0 4.4-1.4 4.8-3.6-2.2 0-3.9.9-4.8 2.6Z" fill="#8CC9A0" stroke="currentColor" strokeWidth="0.9" />
          <ellipse cx="12" cy="10.5" rx="3.4" ry="4.8" fill={GOLD} stroke="currentColor" strokeWidth="1.1" />
        </>
      )}
    </g>
  );
}

/** Cành 7 ngày. ``width`` theo khung chứa (đơn vị viewBox), co giãn theo chiều ngang. */
export function WeekBranch({ days, width = 358, onOpen }: { days: BloomDay[]; width?: number; onOpen?: () => void }) {
  const H = 52, col = width / 7;
  // Hoa vừa đổi trạng thái (chốt sổ xong thì nụ nở, lỡ tiêu thì rơi cánh) chạy hiệu ứng một lần; lần đầu mở trang thì đứng yên.
  const prev = useRef<Map<string, BloomState> | null>(null);
  const changed = (d: BloomDay) => prev.current !== null && prev.current.get(d.key) !== d.state;
  useEffect(() => { prev.current = new Map(days.map((d) => [d.key, d.state])); });
  const by = (x: number) => 40 + 5 * Math.sin((x / width) * Math.PI * 1.6 + 0.4);
  const line = Array.from({ length: 49 }, (_, i) => (i * width) / 48).map((x, i) => `${i ? "L" : "M"}${x.toFixed(1)} ${by(x).toFixed(1)}`).join(" ");
  const label = "Cành mai tuần này: " + days.map((d) => `${d.label} ${dateShort(d.key)} ${WORD[d.state]}`).join("; ");
  const body = (
    <>
      <svg className="week-branch-svg" viewBox={`0 0 ${width} ${H}`} preserveAspectRatio="none" aria-hidden="true">
        <g fill="none" stroke="currentColor" strokeLinecap="round">
          <path d={line} strokeWidth="2.6" vectorEffect="non-scaling-stroke" />
          {days.map((d, i) => d.state === "future" ? null : (
            <path key={d.key} d={`M${(i + 0.5) * col} ${by((i + 0.5) * col)} Q ${(i + 0.5) * col + 5} ${(by((i + 0.5) * col) + 18) / 2 + 4} ${(i + 0.5) * col} 18`} strokeWidth="1.5" />
          ))}
        </g>
      </svg>
      <span className="week-flowers" aria-hidden="true">
        {days.map((d, i) => (
          <span key={d.key} className={`wf is-${d.state}${changed(d) && d.state === "bloom" ? " just-bloom" : ""}${changed(d) && d.state === "over" ? " just-over" : ""}`}>
            <svg viewBox={`0 0 30 ${H}`} width="30" height={H}>
              <Flower state={d.state} x={15} y={d.state === "future" ? by((i + 0.5) * col) : 16} s={30} />
            </svg>
            <b>{d.state === "today" ? "Hôm nay" : d.label}</b>
          </span>
        ))}
      </span>
    </>
  );
  return onOpen ? (
    <button type="button" className="week-branch" onClick={onOpen} aria-label={`${label}. Mở vườn mai`}>{body}</button>
  ) : (
    <div className="week-branch" role="img" aria-label={label}>{body}</div>
  );
}
