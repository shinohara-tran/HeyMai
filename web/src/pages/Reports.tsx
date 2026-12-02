import { ArrowDown, ArrowUp, Minus } from "lucide-react";
import { useEffect, useState } from "react";
import { CategoryIcon, UNKNOWN } from "../categories";
import { DailyBars, MonthlyBars } from "../components/Charts";
import { maiStories, MonthRecap } from "../components/Recap";
import { RecurringSection } from "../components/Recurring";
import { catName } from "../components/Tx";
import { PageTop, TopBar } from "../components/TopBar";
import { BigMoney, Empty, MaiSays, MonthPicker, Sheet } from "../components/ui";
import { dateShort, monthLabel, monthName, pct, pctValue, vnd } from "../format";
import { useStore } from "../store";

export function Reports() {
  const { data, months, current: cur, previous: prev, setMonth, you, routeParams, me, settings, status, navigate } = useStore();
  const [recap, setRecap] = useState<string | null>(null);
  useEffect(() => {
    if (routeParams.recap && months.some((m) => m.month === routeParams.recap)) { setMonth(routeParams.recap); setRecap(routeParams.recap); }
  }, [routeParams.recap, months, setMonth]);
  if (!data) return null;
  if (!cur) {
    return (
      <div className="page">
        <TopBar />
        <div className="page-head"><h1>Báo cáo</h1></div>
        <div className="card"><Empty mood="tam-biet" title="Chưa có gì để báo cáo">{`Khi có giao dịch (ghi tay hoặc từ sao kê), ${me} tổng hợp theo tháng ở đây cho ${you}.`}</Empty></div>
      </div>
    );
  }

  const comparable = prev && !cur.partial && !prev.partial && prev.spending > 0;
  // Chỉ lập kế hoạch (không sao kê): tiền vào không có trong giao dịch, lấy thu nhập của kế hoạch tháng này.
  const planOnly = settings.mode === "plan";
  const income = planOnly && status && status.monthKey === cur.month ? status.income : cur.income;
  const delta = comparable ? (cur.spending - prev!.spending) / prev!.spending : null;
  const codes = [...new Set([...Object.keys(cur.by_category), ...Object.keys(prev?.by_category ?? {})])]
    .sort((a, b) => (cur.by_category[b] ?? 0) - (cur.by_category[a] ?? 0));
  const maxCat = Math.max(...Object.values(cur.by_category), 1);
  const peakDay = cur.daily.indexOf(Math.max(...cur.daily));
  const stories = maiStories(cur, prev, data.recurring, (c) => catName(data.taxonomy, c));

  const slices = [
    { key: "essential", label: "Thiết yếu", hint: "nhà, hoá đơn, ăn uống, đi lại", value: cur.essential, color: "var(--viz-essential)" },
    { key: "discretionary", label: "Tuỳ ý", hint: "giải trí, mua sắm, cho đi", value: cur.discretionary, color: "var(--viz-discretionary)" },
    { key: "other", label: "Khác", hint: "chưa rõ, chuyển người khác", value: cur.unclassified, color: "var(--viz-other)" },
  ];

  return (
    <div className="page tx-page">
      <PageTop tone="muc" title="Báo cáo" sub={monthLabel(cur.month)}
        side={stories.length > 0 && (
          <MaiSays mood="huong-dan" size={96} framed="cam-so">
            {stories[0]}
            {stories.slice(1).map((s) => <span key={s} style={{ display: "block", marginTop: 6, fontSize: "var(--fs-meta)" }}>{s}</span>)}
          </MaiSays>
        )}>
        <div className="field-row">
          <h1 className="field-title">Báo cáo</h1>
          <MonthPicker onField />
        </div>
        <div className="hero-key">
        <div className="hero-label">Tổng chi tiêu {monthLabel(cur.month).toLowerCase()}</div>
        <BigMoney value={cur.spending} size={64} />
        <p className="hero-cap">
          {delta !== null && prev ? <>{delta <= 0 ? "Giảm" : "Tăng"} {pctValue(Math.abs(delta))} so với {monthName(prev.month)} · </> : null}
          <button className="link-inline" onClick={() => setRecap(cur.month)}>Xem tổng kết tháng</button>
        </p>
        </div>
      </PageTop>
      <Sheet open={recap !== null} onClose={() => setRecap(null)} title={`Tổng kết tháng ${Number((recap ?? cur.month).slice(5))}`}>
        {recap && <MonthRecap month={recap} />}
      </Sheet>

      <div className="reports-grid">
        {stories.length > 0 && (
          <section className="card pad-lg span-2 mobile-only" aria-labelledby="mai-h">
            <h2 id="mai-h" className="sr-only">Mai để ý thấy</h2>
            <MaiSays mood="huong-dan" size={76} framed="cam-so">
              {stories[0]}
              {stories.slice(1).map((s) => <span key={s} style={{ display: "block", marginTop: 6, fontSize: "var(--fs-meta)" }}>{s}</span>)}
            </MaiSays>
          </section>
        )}
        <section className="card pad-lg" aria-labelledby="sum-h">
          <h2 id="sum-h" style={{ margin: 0 }}>Tiền vào và ra</h2>
          {cur.partial && !planOnly && (
            <div className="chip warning" style={{ marginTop: 4 }}>
              Sao kê chỉ có {dateShort(cur.covered_from)}–{dateShort(cur.covered_to)}, chưa đủ cả tháng
            </div>
          )}
          <div className="kv" style={{ marginTop: 16 }}>
            <dt>{planOnly ? "Thu nhập theo kế hoạch" : "Tiền vào"}</dt><dd className="num">{vnd(income)}</dd>
            <dt>Để dành</dt><dd className="num">{vnd(cur.saved)}</dd>
            <dt>Còn lại sau chi tiêu và để dành</dt><dd className="num">{vnd(income - cur.spending - cur.saved)}</dd>
            {!planOnly && <><dt>Tự chuyển giữa các ví (không tính)</dt><dd className="num">{vnd(cur.transfer_out)}</dd></>}
          </div>
        </section>

        <section className="card pad-lg" aria-labelledby="split-h">
          <h2 id="split-h" style={{ margin: "0 0 12px" }}>Thiết yếu hay tuỳ ý?</h2>
          <div className="split-bar" role="img" aria-label={slices.map((s) => `${s.label} ${pct(s.value, cur.spending)}`).join(", ")}>
            {slices.map((s) => s.value > 0 && <span key={s.key} style={{ flexGrow: s.value, background: s.color }} />)}
          </div>
          <div className="split-cols">
            {slices.map((s) => (
              <div key={s.key}>
                <b className="num">{pct(s.value, cur.spending)}</b>
                <span className="t"><i className="sw" style={{ background: s.color }} aria-hidden="true" />{s.label}</span>
                <small>{s.hint} · {vnd(s.value)}</small>
              </div>
            ))}
          </div>
        </section>

        <section className="card pad-lg span-2" aria-labelledby="daily-h2">
          <div className="section-head" style={{ marginTop: 0 }}>
            <h2 id="daily-h2">Chi theo ngày</h2>
            <span className="muted" style={{ fontSize: "var(--fs-meta)" }}>
              Trung bình {vnd(cur.spending / cur.days)}/ngày · nhiều nhất ngày {peakDay + 1}
            </span>
          </div>
          <DailyBars daily={cur.daily} month={cur.month} />
        </section>

        <section className="card pad-lg span-2" aria-labelledby="trend-h">
          <div className="section-head" style={{ marginTop: 0 }}>
            <h2 id="trend-h">12 tháng</h2>
            <span className="muted" style={{ fontSize: "var(--fs-meta)" }}>Chạm vào cột để xem tháng đó</span>
          </div>
          <MonthlyBars months={months} selected={cur.month} onSelect={setMonth} />
        </section>

        <section className="card pad-lg span-2" aria-labelledby="bycat-h">
          <div className="section-head" style={{ marginTop: 0 }}>
            <h2 id="bycat-h">Theo danh mục</h2>
            {comparable && prev && <span className="muted" style={{ fontSize: "var(--fs-meta)" }}>So với {monthName(prev.month)}</span>}
          </div>
          <div className="cat-cols">
            {codes.map((code) => {
              const v = cur.by_category[code] ?? 0;
              const before = prev?.by_category[code] ?? 0;
              const diff = v - before;
              return (
                <button key={code} className={`cat-row${UNKNOWN.has(code) ? " unknown" : ""}`} onClick={() => navigate("giao-dich", { cat: code })}
                  aria-label={`${catName(data.taxonomy, code)} ${vnd(v)}: xem các giao dịch`}>
                  <CategoryIcon code={code} />
                  <span className="name">{catName(data.taxonomy, code)}</span>
                  <span className="val num">{vnd(v)}</span>
                  <span className="bar"><span style={{ width: `${(v / maxCat) * 100}%` }} /></span>
                  <span className="pct num" style={{ display: "inline-flex", alignItems: "center", gap: 2, justifyContent: "flex-end" }}>
                    {comparable ? (
                      diff === 0 ? <><Minus size={13} aria-hidden="true" /> như cũ</>
                        : <>{diff > 0 ? <ArrowUp size={13} aria-hidden="true" /> : <ArrowDown size={13} aria-hidden="true" />}
                          <span className="sr-only">{diff > 0 ? "tăng" : "giảm"}</span>{vnd(Math.abs(diff))}</>
                    ) : pct(v, cur.spending)}
                  </span>
                </button>
              );
            })}
          </div>
          <p className="muted" style={{ fontSize: "var(--fs-meta)", marginBottom: 0 }}>
            {comparable && <>Mũi tên lên là {you} chi nhiều hơn tháng trước, mũi tên xuống là chi ít hơn. </>}
            Bấm vào một mục để xem từng giao dịch trong mục đó.
          </p>
        </section>

        <RecurringSection />
      </div>
    </div>
  );
}
