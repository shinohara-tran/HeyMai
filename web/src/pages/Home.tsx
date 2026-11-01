import { ChevronRight, FileUp, Plus, Sparkles, TrendingDown, TrendingUp } from "lucide-react";
import { useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { CategoryIcon, UNKNOWN } from "../categories";
import { DailyBars } from "../components/Charts";
import { BudgetRows, CHECKIN_HOUR, CheckinCard, OverOptions } from "../components/Checkin";
import { UpcomingCard } from "../components/Recurring";
import { Garden, RepairCard, StreakCard } from "../components/Streak";
import { QuickActions, TodayPockets } from "../components/Today";
import { PageTop, TopBar } from "../components/TopBar";
import { catName, TxDetail, TxRow } from "../components/Tx";
import { BigMoney, Empty, Mascot, MonthPicker, SampleBanner, Sheet } from "../components/ui";
import { WeekBranch } from "../components/WeekBranch";
import { AskParty } from "../components/AskParty";
import { dateShort, monthKeyOf, monthName, pct, pctValue, vnd, vndShort, weekdayName } from "../format";
import { suggestPlan } from "../planMath";
import { useStore, type Mood } from "../store";
import type { Transaction } from "../types";

/** Thứ tự trên điện thoại (máy tính chia hai cột) */
const o = (n: number) => ({ "--o": n }) as CSSProperties;

/* ------------------------------------------------------------------ có kế hoạch: vòng lặp hằng ngày */

const greet = (h: number) => (h < 11 ? "Chào buổi sáng" : h < 14 ? "Chào buổi trưa" : h < 18 ? "Chào buổi chiều" : "Chào buổi tối");

/** Lỡ tiêu quá hôm nay: không trách, đưa ba cách bù (lấy từ túi khác, giảm các ngày sau, có thêm thu nhập). */
function OverCard({ style }: { style?: CSSProperties }) {
  const [done, setDone] = useState(false);
  if (done) return null;
  return (
    <section className="card over-card" aria-label="Bù phần lố hôm nay" style={style}>
      <OverOptions onDone={() => setDone(true)} />
    </section>
  );
}

function HomePlan() {
  const { data, status: st, plan, today, todayKey, lastCheckin, you, name, navigate, openQuickAdd, bloom } = useStore();
  const [open, setOpen] = useState<Transaction | null>(null);
  const [adjust, setAdjust] = useState<string | null>(null);
  const [checkinNow, setCheckinNow] = useState(false);
  const [garden, setGarden] = useState(false);

  const todayTx = useMemo(() => (data?.transactions ?? []).filter((t) => t.time.startsWith(todayKey)).reverse(), [data, todayKey]);
  const recent = useMemo(() => {
    const m = monthKeyOf(today);
    return (data?.transactions ?? []).filter((t) => t.time.startsWith(m) && t.time.slice(0, 10) <= todayKey && !t.time.startsWith(todayKey)).slice(-4).reverse();
  }, [data, today, todayKey]);

  if (!data || !st || !plan) return null;
  const over = st.remainingToday < 0;
  const hour = today.getHours();
  const showCheckin = lastCheckin !== todayKey && (hour >= CHECKIN_HOUR || checkinNow);
  const checkinNowClick = () => {
    setCheckinNow(true);
    setTimeout(() => document.getElementById("chot-so")?.scrollIntoView({ behavior: "smooth", block: "center" }), 60);
  };

  return (
    <div className="page home-b">
      <PageTop tone={over ? "over" : "sun"} title={<>{greet(hour)}, {name ? `${you} ${name}` : you}</>}
        sub={`${weekdayName(today)}, ${today.getDate()} tháng ${today.getMonth() + 1}`}>
        <div className="hero-label" id="hero-label">{over ? "Hôm nay lỡ tiêu quá" : "Hôm nay còn tiêu được"}</div>
        <BigMoney value={Math.abs(st.remainingToday)} />
        <p className="hero-cap">
          Mức hôm nay {vndShort(st.allowanceToday)} · đã chi {st.spentTodayFlex ? vndShort(st.spentTodayFlex) : "0đ"}
          {over ? " · chuỗi vẫn giữ" : st.leftMonth <= 0 ? " · tiền linh hoạt tháng này đã hết" : ""}
        </p>
        {bloom && <WeekBranch days={bloom.days} onOpen={() => setGarden(true)} />}
      </PageTop>
      <QuickActions />

      <div className="home-main">
        <SampleBanner />
        <RepairCard style={o(2)} />
        <AskParty style={o(2)} />
        {over ? <OverCard style={o(3)} /> : <TodayPockets style={o(3)} />}

        <section className="card" aria-labelledby="today-h" style={o(6)}>
          <div className="card-head">
            <h2 id="today-h">Hôm nay · {todayTx.length} khoản</h2>
            <button className="link-btn small" onClick={() => navigate("giao-dich")}>Xem tất cả <ChevronRight size={16} aria-hidden="true" /></button>
          </div>
          {todayTx.length === 0 ? (
            <div className="mini-empty">
              <span>Chưa có khoản nào hôm nay.</span>
              <button className="btn btn-yellow btn-sm" onClick={() => openQuickAdd({ direction: "debit" })}><Plus size={16} aria-hidden="true" /> Ghi khoản chi</button>
            </div>
          ) : (
            <div className="list">{todayTx.map((t) => <TxRow key={t.id} t={t} onOpen={setOpen} />)}</div>
          )}
          {recent.length > 0 && (
            <>
              <div className="day-head"><span>Mấy ngày trước</span></div>
              <div className="list">{recent.map((t) => <TxRow key={t.id} t={t} onOpen={setOpen} showDate />)}</div>
            </>
          )}
        </section>

        <section className="card" aria-labelledby="tui-h" style={o(7)}>
          <div className="card-head">
            <h2 id="tui-h">Túi tiền tháng {today.getMonth() + 1}</h2>
            <button className="link-btn small" onClick={() => navigate("ke-hoach")}>Sửa <ChevronRight size={16} aria-hidden="true" /></button>
          </div>
          <p className="text-2" style={{ margin: "0 0 10px", fontSize: 14 }}>
            {st.leftMonth >= 0
              ? <>Còn <b className="num">{vnd(st.leftMonth)}</b> cho {st.daysLeft} ngày. Khoản cố định đã tách riêng.</>
              : <>Đã tiêu lố <b className="num">{vnd(-st.leftMonth)}</b> so với kế hoạch tháng.</>}
          </p>
          <BudgetRows limit={6} onAdjust={setAdjust} />
        </section>
      </div>

      <div className="home-side">
        {showCheckin && <div id="chot-so" style={o(4)}><CheckinCard force={checkinNow} /></div>}
        <UpcomingCard style={o(5)} />
        <StreakCard style={o(8)} onCheckinNow={checkinNowClick} />
      </div>

      <TxDetail t={open} onClose={() => setOpen(null)} />
      <Sheet open={adjust !== null} onClose={() => setAdjust(null)} title="Điều chỉnh túi tiền">
        {adjust && <OverOptions category={adjust} onDone={() => setAdjust(null)} />}
      </Sheet>
      <Sheet open={garden} onClose={() => setGarden(false)} title="Vườn mai">
        <Garden />
      </Sheet>
    </div>
  );
}

/* ------------------------------------------------------------------ chưa có kế hoạch: xem theo tháng */

function HomeMonth() {
  const { data, viewTx, current: cur, previous: prev, you, You, name, navigate, setUploadOpen, openQuickAdd, me, Me } = useStore();
  const [open, setOpen] = useState<Transaction | null>(null);

  const recent = useMemo(() => (cur ? viewTx.filter((t) => t.time.startsWith(cur.month)).slice(-6).reverse() : []), [viewTx, cur]);

  if (!data) return null;
  if (!cur) {
    return (
      <div className="page">
        <TopBar />
        <div className="page-head"><h1>Chào {you}{name ? ` ${name}` : ""}!</h1></div>
        <div className="card">
          <Empty mood="chao-don" title="Chưa có giao dịch nào"
            action={<div className="row-actions center wrap">
              <button className="btn btn-primary" onClick={() => navigate("ke-hoach")}><Sparkles size={18} aria-hidden="true" /> Lập kế hoạch</button>
              <button className="btn btn-secondary" onClick={() => setUploadOpen(true)}><FileUp size={18} aria-hidden="true" /> Tải sao kê</button>
            </div>}>
            {You} chia tiền vào các túi để {me} nhắc mỗi ngày, hoặc tải sao kê để {me} xem tiền đi đâu nha.
          </Empty>
        </div>
        <button className="btn btn-yellow" onClick={() => openQuickAdd({ direction: "debit" })}><Plus size={18} aria-hidden="true" /> Ghi một khoản chi trước</button>
      </div>
    );
  }

  const canSuggest = suggestPlan(data.months, data.taxonomy) !== null;
  // Tháng thiếu dữ liệu (đầu / cuối kỳ sao kê) thì không so sánh: so nửa tháng với cả tháng là sai.
  const comparable = prev && !cur.partial && !prev.partial && prev.spending > 0;
  const delta = comparable ? (cur.spending - prev!.spending) / prev!.spending : null;
  const cats = Object.entries(cur.by_category);
  const top = cats.slice(0, 5);
  const maxCat = top[0]?.[1] ?? 1;

  let mood: Mood = "chao-don";
  let message: ReactNode = cur.partial
    ? <>Sao kê chỉ có từ {dateShort(cur.covered_from)} đến {dateShort(cur.covered_to)} của tháng này, nên {me} chưa so với tháng trước nha.</>
    : <>Cùng xem {monthName(cur.month)} của {you} nha!</>;
  if (prev && delta !== null && cur.spending < prev.spending) {
    mood = "an-mung";
    message = <>Tháng này {you} chi ít hơn {monthName(prev.month)} tới <b>{vnd(prev.spending - cur.spending)}</b>. Giỏi quá trời luôn!</>;
  } else if (prev && delta !== null && delta > 0.1) {
    const rises = cats.filter(([c]) => !UNKNOWN.has(c)).map(([c, v]) => [c, v - (prev.by_category[c] ?? 0)] as const).sort((a, b) => b[1] - a[1]);
    mood = "nhac-nho";
    message = (
      <>Tháng này {you} chi nhiều hơn {monthName(prev.month)} {pctValue(delta)}
        {rises[0] && rises[0][1] > 0 && <>, tăng nhiều nhất ở <b>{catName(data.taxonomy, rises[0][0])}</b> (+{vnd(rises[0][1])})</>}. Mình xem lại chút nha?</>
    );
  }

  return (
    <div className="page home-m">
      <PageTop title={<>Chào {you}{name ? ` ${name}` : ""}!</>} sub={`Tháng ${Number(cur.month.slice(5))} của ${you}`}>
        <div className="field-row">
          <div className="hero-label" id="hero-label">Đã chi{cur.partial ? ` (${dateShort(cur.covered_from)}–${dateShort(cur.covered_to)})` : ""}</div>
          <MonthPicker onField />
        </div>
        <BigMoney value={cur.spending} />
        {delta !== null && prev && (
          <span className="delta">
            {delta <= 0 ? <TrendingDown size={15} aria-hidden="true" /> : <TrendingUp size={15} aria-hidden="true" />}
            {delta <= 0 ? "Giảm" : "Tăng"} {pctValue(Math.abs(delta))} so với {monthName(prev.month)}
          </span>
        )}
        <p className="hero-cap">
          Tiền vào {vnd(cur.income)} · để dành {vnd(cur.saved)}
          {cur.transfer_out > 0 && <> · không tính {vnd(cur.transfer_out)} tự chuyển <button className="link-inline" onClick={() => navigate("chuyen-vi")}>Xem</button></>}
        </p>
      </PageTop>
      <QuickActions />
      <SampleBanner />

      <div className="home-grid">
        <div className="area-talk">
          <div className="talk-card mascot-row">
            <Mascot mood={mood} size={150} className="talk-mascot" />
            <div className="bubble">{message}</div>
          </div>
          <AskParty />
          <button className="nudge neutral" onClick={() => navigate("ke-hoach")}>
            <span className="icon-tile tone-violet" aria-hidden="true"><Sparkles size={20} /></span>
            <span>
              <span className="t" style={{ display: "block" }}>{canSuggest ? "Chia tiền vào túi từ chi tiêu thật" : "Lập kế hoạch tháng"}</span>
              <span className="d">{canSuggest ? `${Me} đã biết ${you} tiêu bao nhiêu cho từng mục, gợi ý sẵn cho ${you} chỉnh.` : `Rồi mỗi ngày ${me} nhắc ${you} còn tiêu được bao nhiêu.`}</span>
            </span>
            <span className="go" aria-hidden="true"><ChevronRight size={18} /></span>
          </button>
          <UpcomingCard />
        </div>

        <section className="area-cats card" aria-labelledby="cats-h">
          <div className="section-head" style={{ marginTop: 0 }}>
            <h2 id="cats-h">Tiền đi đâu?</h2>
            <button className="link-btn" onClick={() => navigate("bao-cao")}>Xem chi tiết <ChevronRight size={16} aria-hidden="true" /></button>
          </div>
          <div>
            {top.map(([code, v]) => (
              <div key={code} className={`cat-row${UNKNOWN.has(code) ? " unknown" : ""}`}>
                <CategoryIcon code={code} />
                <span className="name">
                  {catName(data.taxonomy, code)}
                  {UNKNOWN.has(code) && <span className="chip warning">chờ {you}</span>}
                </span>
                <span className="val num">{vnd(v)}</span>
                <span className="bar"><span style={{ width: `${(v / maxCat) * 100}%` }} /></span>
                <span className="pct num">{pct(v, cur.spending)}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="area-daily card desktop-only" aria-labelledby="daily-h">
          <div className="section-head" style={{ marginTop: 0 }}>
            <h2 id="daily-h">Chi theo ngày</h2>
            <span className="muted" style={{ fontSize: 13 }}>Trung bình {vnd(cur.spending / cur.days)}/ngày</span>
          </div>
          <DailyBars daily={cur.daily} month={cur.month} />
        </section>

        <section className="area-recent card" aria-labelledby="recent-h">
          <div className="section-head" style={{ marginTop: 0 }}>
            <h2 id="recent-h">Giao dịch gần đây</h2>
            <button className="link-btn" onClick={() => navigate("giao-dich")}>Xem tất cả <ChevronRight size={16} aria-hidden="true" /></button>
          </div>
          <div className="list">
            {recent.map((t) => <TxRow key={t.id} t={t} onOpen={setOpen} showDate />)}
          </div>
        </section>

        <div className="area-side">
          <div className="card">
            <h3>Thiết yếu hay tuỳ ý?</h3>
            <p className="text-2" style={{ fontSize: 14, margin: "4px 0 12px" }}>
              {pct(cur.essential, cur.spending)} chi tiêu tháng này là khoản thiết yếu (nhà, hoá đơn, đi lại, sức khoẻ…).
            </p>
            <div className="progress" style={{ height: 14, display: "flex", gap: 3, background: "transparent" }} aria-hidden="true">
              <span style={{ width: pct(cur.essential, cur.spending), background: "var(--viz-essential)" }} />
              <span style={{ width: pct(cur.discretionary, cur.spending), background: "var(--viz-discretionary)" }} />
              <span style={{ width: pct(cur.unclassified, cur.spending), background: "var(--viz-other)" }} />
            </div>
            <div className="legend" style={{ marginTop: 12 }}>
              <div className="legend-item"><i className="sw" style={{ background: "var(--viz-essential)" }} /><span>Thiết yếu</span><span className="lv num">{vnd(cur.essential)}</span><span className="lp">{pct(cur.essential, cur.spending)}</span></div>
              <div className="legend-item"><i className="sw" style={{ background: "var(--viz-discretionary)" }} /><span>Tuỳ ý</span><span className="lv num">{vnd(cur.discretionary)}</span><span className="lp">{pct(cur.discretionary, cur.spending)}</span></div>
              <div className="legend-item"><i className="sw" style={{ background: "var(--viz-other)" }} /><span>Khác <span className="muted">(chưa rõ, chuyển người khác)</span></span><span className="lv num">{vnd(cur.unclassified)}</span><span className="lp">{pct(cur.unclassified, cur.spending)}</span></div>
            </div>
          </div>
        </div>
      </div>
      <TxDetail t={open} onClose={() => setOpen(null)} />
    </div>
  );
}

export function Home() {
  const { plan, status } = useStore();
  return plan && status ? <HomePlan /> : <HomeMonth />;
}
