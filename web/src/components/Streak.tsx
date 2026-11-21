import { ChevronRight } from "lucide-react";
import { useMemo, useState, type CSSProperties } from "react";
import { dateShort, dayHeading } from "../format";
import { dayBloom, monthTrees, pastWeeks, type BloomDay } from "../planMath";
import { MonthTreeArt, treeLine } from "./MonthTree";
import { useStore } from "../store";
import { addDays, MILESTONES, REPAIR_DAYS, SEED_MAX } from "../streak";
import { Bloom } from "./Flower";
import { TxRow } from "./Tx";
import { Flower } from "./WeekBranch";
import { afterSheetClose, MaiSays, mascotSrc, Sheet } from "./ui";

/* ------------------------------------------------------------------ hình vẽ */

/** Hạt mai: giữ chuỗi giúp khi lỡ quên một hôm */
export function SeedIcon({ filled = true, size = 22 }: { filled?: boolean; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className={`seed${filled ? "" : " seed-off"}`}>
      <path d="M12 3.5c3.6 3.4 5.5 6.6 5.5 9.6a5.5 5.5 0 0 1-11 0c0-3 1.9-6.2 5.5-9.6Z"
        fill={filled ? "#FFD13F" : "none"} stroke={filled ? "#C98A00" : "currentColor"} strokeWidth="1.6" strokeDasharray={filled ? undefined : "2.2 1.8"} />
      {filled && <path d="M10 11.5c.4-1.6 1.2-2.8 2.4-3.8" stroke="#FFF3C4" strokeWidth="1.6" strokeLinecap="round" fill="none" />}
    </svg>
  );
}

const PETALS = [0, 72, 144, 216, 288];

/** Cành mai của một tuần: 7 đốt. Nở = trong mức, nở rơi cánh = lỡ vượt, nụ = chưa ghi gì, chấm = chưa tới. */
export function Branch({ days, width = 168 }: { days: BloomDay[]; width?: number }) {
  // Đường cong bậc hai từ gốc (trái dưới) lên ngọn (phải trên)
  const P0 = [8, 40], P1 = [86, 44], P2 = [160, 12];
  const at = (t: number) => [
    (1 - t) ** 2 * P0[0] + 2 * (1 - t) * t * P1[0] + t ** 2 * P2[0],
    (1 - t) ** 2 * P0[1] + 2 * (1 - t) * t * P1[1] + t ** 2 * P2[1],
  ];
  return (
    <svg width={width} height={(width * 52) / 168} viewBox="0 0 168 52" className="branch" aria-hidden="true">
      <path d={`M${P0} Q${P1} ${P2}`} fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
      {days.map((d, i) => {
        const [x, y] = at(0.08 + (i * 0.86) / 6);
        const up = i % 2 === 0 ? -1 : 1;
        const fx = x + 2, fy = y + up * 9;
        return (
          <g key={d.key}>
            <path d={`M${x} ${y} L${fx} ${fy}`} stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
            {d.state === "bloom" || d.state === "over" ? (
              <g>
                {PETALS.filter((a) => d.state === "bloom" || a === 0 || a === 144 || a === 216).map((a) =>
                  <ellipse key={a} cx={fx} cy={fy - 4.2} rx="2.6" ry="3.6" fill="#FFD13F" stroke="#D99A00" strokeWidth=".6" transform={`rotate(${a} ${fx} ${fy})`} />)}
                <circle cx={fx} cy={fy} r="1.9" fill="#FF9DBC" />
                {d.state === "over" && <ellipse cx={fx + 4} cy={fy + 9} rx="1.8" ry="2.4" transform={`rotate(40 ${fx + 4} ${fy + 9})`} fill="#FFD13F" stroke="#D99A00" strokeWidth=".5" opacity=".8" />}
              </g>
            ) : d.state === "empty" ? (
              <ellipse cx={fx} cy={fy} rx="2.4" ry="3.4" fill="#FFE59A" stroke="#D99A00" strokeWidth=".6" />
            ) : (
              <circle cx={fx} cy={fy} r="1.5" fill="currentColor" opacity=".35" />
            )}
          </g>
        );
      })}
    </svg>
  );
}

/* ------------------------------------------------------------------ thẻ vườn mai trên trang chủ */

/** Thẻ gọn: số ngày liền chốt sổ, hạt mai đang giữ. Bấm mở vườn mai (các tuần trước, huy hiệu). Nhắc mỗi tối ở Cài đặt. */
export function GardenCard({ style }: { style?: CSSProperties }) {
  const { streak: s, today, you } = useStore();
  const [open, setOpen] = useState(false);
  if (!s) return null;
  const sub = s.seeds > 0 ? `còn ${s.seeds} hạt mai giữ chuỗi` : s.nextSeedIn > 0 ? `còn ${s.nextSeedIn} ngày nữa được hạt mai` : "";
  return (
    <>
      <button className="garden-card" style={style} onClick={() => setOpen(true)} aria-label={`Vườn mai: ${s.current} ngày liền ghi sổ${sub ? `, ${sub}` : ""}. Mở vườn mai`}>
        <img className="garden-art" src={mascotSrc("canh-vuon")} width={720} height={242} alt="" draggable={false} />
        <span className="garden-row">
          <span>
            <b>Vườn mai tháng {today.getMonth() + 1}</b>
            <small><b className="num">{s.current}</b> ngày liền ghi sổ{sub ? ` · ${sub}` : ""}</small>
          </span>
          <ChevronRight size={22} aria-hidden="true" />
        </span>
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title={`Vườn mai của ${you}`}>
        <Garden />
      </Sheet>
    </>
  );
}

/* ------------------------------------------------------------------ vườn mai */

export function Garden() {
  const { streak: s, plan, data, today, checkinDays, you } = useStore();
  const weeks = useMemo(() => (plan && data ? pastWeeks(plan, data.transactions, data.taxonomy, today, checkinDays) : []), [plan, data, today, checkinDays]);
  // Lịch tháng này: mỗi ngày một bông (nở / rơi cánh / nụ / hôm nay nét đứt / chưa tới)
  const month = useMemo(() => {
    if (!plan || !data) return [];
    const checkins = new Set(checkinDays), active = new Set(data.transactions.map((t) => t.time.slice(0, 10)));
    const y = today.getFullYear(), m = today.getMonth(), n = new Date(y, m + 1, 0).getDate();
    return Array.from({ length: n }, (_, i) => dayBloom(plan, data.transactions, data.taxonomy, new Date(y, m, i + 1, 12), today, checkins, active, plan.createdAt ?? null));
  }, [plan, data, today, checkinDays]);
  const trees = useMemo(() => (plan && data ? monthTrees(plan, data.transactions, data.taxonomy, today, checkinDays) : []), [plan, data, today, checkinDays]);
  if (!s) return null;
  const full = weeks.filter((w) => w.blooms === 7).length;
  const count = (st: string) => month.filter((d) => d.state === st).length;
  const lead = (new Date(today.getFullYear(), today.getMonth(), 1).getDay() + 6) % 7;   // tuần bắt đầu thứ Hai
  return (
    <div className="garden">
      {/* Cảnh mở đầu: Mai trong vườn mai, cành rủ hai bên, lá và cánh hoa rơi (ghép từ bộ Vườn mai) */}
      <div className="garden-scene" aria-hidden="true">
        <img src={`${import.meta.env.BASE_URL}mascot/canh-vuon.webp`} width={720} height={242} alt="" />
      </div>
      <div className="garden-stats">
        <div className="hot"><b className="num">{s.current}</b><span>ngày liền ghi sổ</span></div>
        <div><b className="num">{count("bloom")}</b><span>bông nở tháng này</span></div>
        <div><b className="num">{s.seeds}/{SEED_MAX}</b><span>hạt mai giữ chuỗi</span></div>
      </div>
      {trees[0] && (
        <section className="card tree-now" aria-labelledby="tree-h">
          <MonthTreeArt tree={trees[0]} />
          <div className="tree-text">
            <h3 id="tree-h">Cây mai tháng {Number(trees[0].month.slice(5))}</h3>
            <p>{treeLine(trees[0], true)}</p>
            <span className="tree-bar" aria-hidden="true"><i style={{ width: `${Math.min(100, (trees[0].blooms / trees[0].goal) * 100)}%` }} /></span>
            <small>Mỗi ngày tiêu trong mức là một bông. Sang tháng mới {you} có cây mới, cây cũ vẫn ở trong vườn.</small>
          </div>
        </section>
      )}

      {month.length > 0 && (
        <div className="card garden-cal">
          <div className="gc-grid" role="list" aria-label={`Tháng ${today.getMonth() + 1}: ${count("bloom")} ngày nở, ${count("over")} ngày rơi cánh, ${count("empty")} ngày chưa ghi`}>
            {["T2", "T3", "T4", "T5", "T6", "T7", "CN"].map((w) => <span key={w} className="gc-wd" aria-hidden="true">{w}</span>)}
            {Array.from({ length: lead }, (_, i) => <span key={`x${i}`} />)}
            {month.map((d, i) => (
              <span key={d.key} role="listitem" className={`gc-day${d.state === "today" ? " now" : ""}`}>
                <svg width="30" height="30" viewBox="0 0 30 30" aria-hidden="true"><Flower state={d.state} x={15} y={15} s={24} /></svg>
                <small>{i + 1}</small>
              </span>
            ))}
          </div>
          <p className="gc-legend">Nở: trong mức · Rơi cánh: lỡ vượt, vẫn giữ chuỗi ({count("over")}) · Nụ: chưa ghi ({count("empty")})</p>
        </div>
      )}

      {trees.length > 1 && <>
        <h3 className="mini-h">Vườn cây các tháng · {trees.slice(1).filter((t) => t.stage === "ro").length} cây nở rộ</h3>
        <div className="tree-grid">
          {trees.slice(1).map((t) => (
            <div key={t.month} className="tree-cell">
              <MonthTreeArt tree={t} width={120} />
              <b>Tháng {Number(t.month.slice(5))}/{t.month.slice(2, 4)}</b>
              <small>{treeLine(t, false)}</small>
            </div>
          ))}
        </div>
      </>}

      <h3 className="mini-h">Huy hiệu</h3>
      <div className="award-grid">
        {MILESTONES.map((m) => {
          const got = s.best >= m.days;
          return (
            <div key={m.id} className={`award${got ? " got" : ""}`}>
              <span className="award-ring" aria-hidden="true"><Bloom size={30} dashed={!got} /></span>
              <b>{m.name}</b>
              <small>{got ? m.note : `${m.days} ngày · còn ${Math.max(0, m.days - s.current)} ngày`}</small>
            </div>
          );
        })}
      </div>

      <h3 className="mini-h">Cành mai các tuần trước{full ? ` · ${full} cành trọn vẹn` : ""}</h3>
      {weeks.length === 0 ? (
        <p className="text-2" style={{ margin: 0, fontSize: "var(--fs-body)" }}>Hết tuần này, cành mai đầu tiên của {you} sẽ được cắm vào đây.</p>
      ) : (
        <div className="list">
          {weeks.map((w) => (
            <div key={w.monday} className="row garden-row">
              <span className="main-col">
                <span className="title">{dateShort(w.monday)} – {dateShort(addDays(w.monday, 6))}</span>
                <span className="sub">{w.blooms} bông nở{w.overs ? ` · ${w.overs} ngày rơi cánh` : ""}{w.blooms === 7 ? " · trọn vẹn 🌸" : ""}</span>
              </span>
              <Branch days={w.days} width={150} />
            </div>
          ))}
        </div>
      )}
      <p className="muted" style={{ fontSize: "var(--fs-meta)", margin: 0 }}>
        Huy hiệu tính theo kỷ lục, nên lỡ đứt chuỗi thì huy hiệu và các cành mai vẫn là của {you}.
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ chốt bù */

/** Chuỗi vừa đứt: mời chốt bù những ngày lỡ để nối lại (trong REPAIR_DAYS ngày). Quá hạn thì nói rõ, không im lặng. */
export function RepairCard({ style }: { style?: CSSProperties }) {
  const { streak: s, data, repairStreak, openQuickAdd, toast, you, You, me } = useStore();
  const [open, setOpen] = useState(false);
  if (!s || !data) return null;
  if (!s.repairable.length) {
    // vừa quay lại sau khi chuỗi đứt quá hạn: báo cho rõ thay vì về 0 trong im lặng
    if (!s.expired || s.current > 1) return null;
    return (
      <section className="card repair-card" aria-labelledby="repair-h" style={style}>
        <h2 id="repair-h" className="mini-h" style={{ margin: 0 }}>Chuỗi {s.expired.run} ngày đã đứt</h2>
        <MaiSays mood="phong-ma" size={64}>
          Chuỗi của {you} dừng từ {dateShort(s.expired.day)}, quá {REPAIR_DAYS} ngày nên không chốt bù được nữa.
          Không sao, {s.doneToday ? "hôm nay là ngày đầu của chuỗi mới rồi" : `ghi một khoản hay chốt sổ hôm nay là bắt đầu lại`} nha. Kỷ lục {s.best} ngày và huy hiệu vẫn là của {you}.
        </MaiSays>
      </section>
    );
  }
  const days = s.repairable;
  const deadline = addDays(days[0], REPAIR_DAYS);
  const label = days.length > 2 ? `${dateShort(days[0])} đến ${dateShort(days[days.length - 1])}` : days.map((d) => dateShort(d)).join(" và ");

  const finish = () => {
    repairStreak(days);
    setOpen(false);
    toast({ text: `Nối lại rồi nè! Chuỗi ${s.lost + days.length + s.current} ngày của ${you} tiếp tục nha 🌸`, mood: "an-mung" });
  };

  return (
    <section className="card repair-card" aria-labelledby="repair-h" style={style}>
      <h2 id="repair-h" className="mini-h" style={{ margin: 0 }}>Chuỗi {s.lost} ngày vừa đứt</h2>
      <MaiSays mood="phong-ma" size={64}>
        Mấy hôm nay {you} quên {me} rồi nha! Không sao, chốt bù ngày {label} là nối lại được, hạn tới hết ngày {dateShort(deadline)}.
      </MaiSays>
      <button className="btn btn-yellow btn-sm" style={{ alignSelf: "flex-start" }} onClick={() => setOpen(true)}>
        Chốt bù <ChevronRight size={16} aria-hidden="true" />
      </button>

      <Sheet open={open} onClose={() => setOpen(false)} title={`Chốt bù ${label}`}>
        <p className="text-2" style={{ margin: 0, fontSize: "var(--fs-body)" }}>
          {You} xem lại {days.length > 1 ? "mấy ngày" : "ngày"} đó có khoản nào chưa ghi không. Ghi xong (hoặc không có gì) thì bấm “Xong” là nối lại chuỗi.
        </p>
        {days.map((d) => {
          const tx = data.transactions.filter((t) => t.time.startsWith(d));
          return (
            <div key={d} className="repair-day">
              <div className="day-head"><span>{dayHeading(d)}</span><span>{tx.length} khoản</span></div>
              {tx.length ? <div className="list">{tx.slice(0, 8).map((t) => <TxRow key={t.id} t={t} onOpen={() => undefined} />)}</div>
                : <p className="muted" style={{ margin: "4px 0", fontSize: "var(--fs-meta)" }}>Chưa có khoản nào.</p>}
              <button className="btn btn-secondary btn-sm" onClick={() => { setOpen(false); afterSheetClose(() => openQuickAdd({ direction: "debit", date: d })); }}>
                Ghi thêm khoản ngày {dateShort(d)}
              </button>
            </div>
          );
        })}
        <button className="btn btn-primary" onClick={finish}>Xong, nối lại chuỗi</button>
      </Sheet>
    </section>
  );
}
