import { BellRing, CalendarCheck, ChevronRight, Sprout } from "lucide-react";
import { useMemo, useState, type CSSProperties } from "react";
import { dateShort, dayHeading } from "../format";
import { pastWeeks, type BloomDay } from "../planMath";
import { useStore } from "../store";
import { addDays, MILESTONES, REPAIR_DAYS, SEED_EVERY, SEED_MAX } from "../streak";
import { Bloom } from "./Flower";
import { ReminderSetup } from "./Reminder";
import { TxRow } from "./Tx";
import { MaiSays, Sheet } from "./ui";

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

/* ------------------------------------------------------------------ thẻ chuỗi trên trang chủ */

/** Chuỗi chốt sổ + cành mai tuần này. Chuỗi đo thói quen nhìn tiền; bông nở hay nụ mới nói chuyện tiêu trong mức. */
export function StreakCard({ onCheckinNow, style }: { onCheckinNow: () => void; style?: CSSProperties }) {
  const { streak: s, settings, today, you, me } = useStore();
  const [sheet, setSheet] = useState<null | "garden" | "remind">(null);
  if (!s) return null;

  const hour = today.getHours();
  let msg: string;
  if (s.doneToday) msg = `Hôm nay ${you} giữ chuỗi rồi ✓ Mai gặp lại nha!`;
  else if (s.current === 0) msg = s.best > 0
    ? `Bắt đầu chuỗi mới nha! Kỷ lục của ${you} là ${s.best} ngày, mình phá kỷ lục thôi.`
    : `Chốt sổ hôm nay để bắt đầu chuỗi đầu tiên. Chỉ cần xem con số rồi bấm “Đủ rồi”, chưa tới 10 giây.`;
  else msg = (hour < 17 ? `Hôm nay chưa chốt sổ. Tối ${me} nhắc, hoặc ${you} chốt luôn bây giờ cũng được.` : `Chốt sổ hôm nay để giữ chuỗi ${s.current} ngày nha!`)
    + (s.seeds > 0 ? " Lỡ quên thì có hạt mai giữ giúp." : "");
  const toSeed = SEED_EVERY - s.nextSeedIn;

  return (
    <section className="card streak-card" id="canh-mai" aria-labelledby="streak-h" style={style}>
      <div className="streak-top">
        <div className="streak-count">
          <Bloom size={44} dashed={!s.doneToday && s.current === 0} />
          <div>
            <h2 id="streak-h" className="sr-only">Chuỗi chốt sổ</h2>
            <b className="num">{s.current}</b>
            <span>ngày liền chốt sổ</span>
          </div>
        </div>
        <div className="seed-slots" aria-label={`Đang giữ ${s.seeds} hạt mai, tối đa ${SEED_MAX}`}>
          <span className="seed-row">{Array.from({ length: SEED_MAX }, (_, i) => <SeedIcon key={i} filled={i < s.seeds} />)}</span>
          <small>hạt mai</small>
        </div>
      </div>

      <p className="streak-msg">{msg}</p>
      {!s.doneToday && (
        <button className="btn btn-primary btn-sm" style={{ alignSelf: "flex-start" }} onClick={onCheckinNow}>
          <CalendarCheck size={16} aria-hidden="true" /> Chốt sổ ngay
        </button>
      )}
      {s.seeds < SEED_MAX && (
        <div className="seed-progress">
          <span>Còn <b>{s.nextSeedIn}</b> ngày nữa được hạt mai</span>
          <span className="seed-steps" aria-hidden="true">
            {Array.from({ length: SEED_EVERY }, (_, i) => <i key={i} className={i < toSeed ? "on" : ""} />)}
          </span>
        </div>
      )}

      <div className="row-actions wrap">
        <button className="link-btn small" onClick={() => setSheet("garden")}><Sprout size={15} aria-hidden="true" /> Vườn mai của {you}</button>
        {!settings.reminderAt && <button className="link-btn small" onClick={() => setSheet("remind")}><BellRing size={15} aria-hidden="true" /> Mai nhắc mỗi tối</button>}
      </div>

      <Sheet open={sheet === "garden"} onClose={() => setSheet(null)} title={`Vườn mai của ${you}`}>
        <Garden />
      </Sheet>
      <Sheet open={sheet === "remind"} onClose={() => setSheet(null)} title="Nhắc chốt sổ mỗi tối">
        <ReminderSetup onDone={() => setSheet(null)} />
      </Sheet>
    </section>
  );
}

/* ------------------------------------------------------------------ vườn mai */

export function Garden() {
  const { streak: s, plan, data, today, checkinDays, you } = useStore();
  const weeks = useMemo(() => (plan && data ? pastWeeks(plan, data.transactions, data.taxonomy, today, checkinDays) : []), [plan, data, today, checkinDays]);
  if (!s) return null;
  const full = weeks.filter((w) => w.blooms === 7).length;
  return (
    <div className="garden">
      <p className="bloom-note">
        Bông nở là ngày tiêu trong mức, lỡ vượt thì hoa rơi hai cánh, ngày chưa ghi gì còn là nụ, hôm nay chờ chốt sổ là nét đứt.
        Tiêu lố không làm mất chuỗi đâu, chỉ cần {you} chốt sổ mỗi ngày.
      </p>
      <div className="garden-stats">
        <div><b className="num">{s.current}</b><span>chuỗi hiện tại</span></div>
        <div><b className="num">{s.best}</b><span>kỷ lục</span></div>
        <div><b className="num">{s.seeds}/{SEED_MAX}</b><span>hạt mai</span></div>
      </div>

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

/** Chuỗi vừa đứt: mời chốt bù những ngày lỡ để nối lại (trong 2 ngày). */
export function RepairCard({ style }: { style?: CSSProperties }) {
  const { streak: s, data, repairStreak, openQuickAdd, toast, you, You, me } = useStore();
  const [open, setOpen] = useState(false);
  if (!s || !s.repairable.length || !data) return null;
  const days = s.repairable;
  const deadline = addDays(days[0], REPAIR_DAYS);
  const label = days.map((d) => dateShort(d)).join(" và ");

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
              <button className="btn btn-secondary btn-sm" onClick={() => { setOpen(false); openQuickAdd({ direction: "debit", date: d }); }}>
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
