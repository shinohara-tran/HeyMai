/* Cành mai tuần này, vẽ ngang trong khối màu đầu màn Hôm nay.
   Mỗi đốt là một ngày; hoa kể trạng thái (luôn kèm chữ ở nhãn và trong aria-label):
   nở = trong mức · hoa rụng cánh = lỡ vượt, vẫn giữ chuỗi · nụ = chưa ghi · hé nở = hôm nay chờ chốt sổ · mắt cành = chưa tới.
   Nét cành và viền hoa dùng currentColor để đọc rõ trên nền vàng, nền hồng và nền mực ban đêm. */
import { useEffect, useRef } from "react";
import { dateShort } from "../format";
import type { BloomDay, BloomState } from "../planMath";

const WORD: Record<BloomState, string> = {
  bloom: "nở, tiêu trong mức", over: "rơi hai cánh, lỡ tiêu quá nhưng vẫn giữ chuỗi",
  today: "hôm nay, chờ chốt sổ", empty: "nụ, chưa ghi gì", future: "chưa tới",
};


// Hoa Alice vẽ (bộ Vườn mai): nở = trong mức, hé nở = hôm nay, nụ = chưa ghi, hoa rụng cánh = lỡ vượt.
const FLOWER_IMG: Record<Exclude<BloomState, "future">, string> = { bloom: "hoa-no", today: "hoa-he", empty: "nu", over: "hoa-rung" };
const decor = (n: string) => `${import.meta.env.BASE_URL}decor/${n}.webp`;

// Nụ và hoa hé có sẵn cuống trong ảnh: tỉ lệ ảnh và chỗ đầu cuống (tính theo bề rộng / bề cao ảnh)
const STEM: Partial<Record<BloomState, { ar: number; tx: number; ty: number }>> = {
  empty: { ar: 65 / 96, tx: 0.231, ty: 0.948 },
  today: { ar: 86 / 96, tx: 0.076, ty: 0.958 },
};

/** ``stemTip``: điểm cuối nhánh vẽ từ cành lên; ảnh có cuống thì đặt đầu cuống đúng điểm này để cuống không lòi ra cạnh nhánh. */
export function Flower({ state, x, y, s, stemTip }: { state: BloomState; x: number; y: number; s: number; stemTip?: number }) {
  if (state === "future") return <circle cx={x} cy={y} r={3.2} fill="var(--field, #FFD13F)" stroke="currentColor" strokeWidth={1.4} />;
  // nụ nhỏ hơn hoa nở; ảnh rụng cánh có cánh rơi quanh hoa nên khung to hơn để bông chính cùng cỡ
  const k = state === "empty" ? 0.8 : state === "over" ? 1.45 : 1.1;
  const st = stemTip !== undefined ? STEM[state] : undefined;
  if (st) {
    const h = s * k, w = h * st.ar;
    return <image href={decor(FLOWER_IMG[state])} x={x - st.tx * w} y={stemTip! - st.ty * h} width={w} height={h} />;
  }
  return <image href={decor(FLOWER_IMG[state])} x={x - (s * k) / 2} y={y - (s * k) / 2} width={s * k} height={s * k} />;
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
            <svg viewBox={`0 0 30 ${H}`} width="30" height={H} overflow="visible">
              <Flower state={d.state} x={15} y={d.state === "future" ? by((i + 0.5) * col) : 16} s={30} stemTip={18} />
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
