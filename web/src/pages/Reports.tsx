import { ArrowDown, ArrowUp, Minus, Sparkles } from "lucide-react";
import { useEffect, useState } from "react";
import { CategoryIcon, UNKNOWN } from "../categories";
import { DailyBars, Donut, MonthlyBars } from "../components/Charts";
import { maiStories, MonthRecap } from "../components/Recap";
import { RecurringSection } from "../components/Recurring";
import { catName } from "../components/Tx";
import { Empty, MaiSays, MonthPicker, Sheet } from "../components/ui";
import { dateShort, monthLabel, monthName, pct, pctValue, vnd } from "../format";
import { useStore } from "../store";

export function Reports() {
  const { data, months, current: cur, previous: prev, setMonth, you, routeParams, me } = useStore();
  const [recap, setRecap] = useState<string | null>(null);
  useEffect(() => {
    if (routeParams.recap && months.some((m) => m.month === routeParams.recap)) { setMonth(routeParams.recap); setRecap(routeParams.recap); }
  }, [routeParams.recap, months, setMonth]);
  if (!data) return null;
  if (!cur) {
    return (
      <div className="page">
        <div className="page-head"><h1>Báo cáo</h1></div>
        <div className="card"><Empty mood="tam-biet" title="Chưa có gì để báo cáo">{`Khi có giao dịch (ghi tay hoặc từ sao kê), ${me} tổng hợp theo tháng ở đây cho ${you}.`}</Empty></div>
      </div>
    );
  }

  const comparable = prev && !cur.partial && !prev.partial && prev.spending > 0;
  const delta = comparable ? (cur.spending - prev!.spending) / prev!.spending : null;
  const codes = [...new Set([...Object.keys(cur.by_category), ...Object.keys(prev?.by_category ?? {})])]
    .sort((a, b) => (cur.by_category[b] ?? 0) - (cur.by_category[a] ?? 0));
  const maxCat = Math.max(...Object.values(cur.by_category), 1);
  const peakDay = cur.daily.indexOf(Math.max(...cur.daily));
  const stories = maiStories(cur, prev, data.recurring, (c) => catName(data.taxonomy, c));

  const slices = [
    { key: "essential", label: "Thiết yếu", value: cur.essential, color: "var(--viz-essential)" },
    { key: "discretionary", label: "Tuỳ ý", value: cur.discretionary, color: "var(--viz-discretionary)" },
    { key: "other", label: "Khác", value: cur.unclassified, color: "var(--viz-other)" },
  ];

  return (
    <div className="page">
      <div className="page-head">
        <h1>Báo cáo</h1>
        <div className="row-actions">
          <button className="btn btn-secondary btn-sm btn-tight" onClick={() => setRecap(cur.month)}><Sparkles size={16} aria-hidden="true" /> Tổng kết</button>
          <MonthPicker />
        </div>
      </div>
      <Sheet open={recap !== null} onClose={() => setRecap(null)} title={`Tổng kết tháng ${Number((recap ?? cur.month).slice(5))}`}>
        {recap && <MonthRecap month={recap} />}
      </Sheet>

      <div className="reports-grid">
        {stories.length > 0 && (
          <section className="card pad-lg span-2" aria-labelledby="mai-h">
            <h2 id="mai-h" className="sr-only">Mai để ý thấy</h2>
            <MaiSays mood="huong-dan" size={76}>
              {stories[0]}
              {stories.slice(1).map((s) => <span key={s} style={{ display: "block", marginTop: 6, fontSize: "var(--fs-meta)" }}>{s}</span>)}
            </MaiSays>
          </section>
        )}
        <section className="card pad-lg" aria-labelledby="sum-h">
          <h2 id="sum-h" className="muted" style={{ fontSize: "var(--fs-body)", margin: 0, fontWeight: 600 }}>Tổng chi tiêu {monthLabel(cur.month).toLowerCase()}</h2>
          <div className="display num" style={{ fontSize: "var(--fs-display)", lineHeight: 1.15 }}>{vnd(cur.spending)}</div>
          {delta !== null && prev && (
            <div className="text-2" style={{ fontSize: "var(--fs-body)", display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
              <span className={`chip ${delta <= 0 ? "success" : "warning"}`}>
                {delta <= 0 ? <ArrowDown size={14} aria-hidden="true" /> : <ArrowUp size={14} aria-hidden="true" />}
                {delta <= 0 ? "Giảm" : "Tăng"} {pctValue(Math.abs(delta))}
              </span>
              so với {monthName(prev.month)} ({vnd(prev.spending)})
            </div>
          )}
          {cur.partial && (
            <div className="chip warning" style={{ marginTop: 4 }}>
              Sao kê chỉ có {dateShort(cur.covered_from)}–{dateShort(cur.covered_to)}, chưa đủ cả tháng
            </div>
          )}
          <div className="kv" style={{ marginTop: 16 }}>
            <dt>Tiền vào</dt><dd className="num">{vnd(cur.income)}</dd>
            <dt>Để dành</dt><dd className="num">{vnd(cur.saved)}</dd>
            <dt>Còn lại sau chi tiêu và để dành</dt><dd className="num">{vnd(cur.income - cur.spending - cur.saved)}</dd>
            <dt>Tự chuyển giữa các ví (không tính)</dt><dd className="num">{vnd(cur.transfer_out)}</dd>
          </div>
        </section>

        <section className="card pad-lg" aria-labelledby="split-h">
          <h2 id="split-h" style={{ fontSize: "var(--fs-body)", margin: "0 0 12px" }}>Thiết yếu hay tuỳ ý?</h2>
          <div className="donut-wrap">
            <Donut slices={slices} centerLabel="Tổng chi" />
            <div className="legend">
              {slices.map((s) => (
                <div key={s.key} className="legend-item">
                  <i className="sw" style={{ background: s.color }} />
                  <span>{s.label}</span>
                  <span className="lv num">{vnd(s.value)}</span>
                  <span className="lp num">{pct(s.value, cur.spending)}</span>
                </div>
              ))}
              <p className="muted" style={{ fontSize: "var(--fs-meta)", margin: 0 }}>Khác: khoản chưa rõ và tiền chuyển cho người khác.</p>
            </div>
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
          <div>
            {codes.map((code) => {
              const v = cur.by_category[code] ?? 0;
              const before = prev?.by_category[code] ?? 0;
              const diff = v - before;
              return (
                <div key={code} className={`cat-row${UNKNOWN.has(code) ? " unknown" : ""}`}>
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
                </div>
              );
            })}
          </div>
          {comparable && (
            <p className="muted" style={{ fontSize: "var(--fs-meta)", marginBottom: 0 }}>
              Mũi tên lên là {you} chi nhiều hơn tháng trước, mũi tên xuống là chi ít hơn.
            </p>
          )}
        </section>

        <RecurringSection />
      </div>
    </div>
  );
}
