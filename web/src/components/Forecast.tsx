/* Thẻ "Dự báo cuối tháng" (mô-đun 5, src/forecast.ts): chi cả tháng dự kiến, thu − chi, và số dư cuối tháng
   khi mọi ví đều có cột số dư. Ngày có thể hết tiền nói thẳng, kèm khoản gây ra, không doạ. */
import { TriangleAlert } from "lucide-react";
import { useMemo, type CSSProperties } from "react";
import { dateShort, SOURCE_NAME, vnd, vndShort } from "../format";
import { forecastMonth } from "../forecast";
import { useStore } from "../store";

export function ForecastCard({ style }: { style?: CSSProperties }) {
  const { data, today, you, plan } = useStore();
  const f = useMemo(() => (data ? forecastMonth(data.transactions, data.recurring, data.taxonomy, today, plan) : null), [data, today, plan]);
  if (!f || f.daysLeft === 0) return null;
  const debits = f.events.filter((e) => e.direction === "debit");
  const [y, m, d] = f.end.split("-").map(Number);
  const k = new Date(y, m, 0).getDate() === d ? "tháng" : "kỳ";   // tính theo kỳ lương thì kỳ không kết thúc ở ngày cuối tháng
  const cause = f.balance?.negative ? f.events.find((e) => e.direction === "debit" && e.date <= f.balance!.negative!) : undefined;

  return (
    <section className="card pad-lg forecast" aria-labelledby="fc-h" style={style}>
      <h2 id="fc-h" style={{ margin: 0 }}>Dự báo cuối {k}</h2>
      <p className="fc-big">Cả {k} chi khoảng <b className="num">{vndShort(f.spendEnd)}</b></p>
      <div className="breakdown">
        <div><span>Thu cả {k}{f.incomeLeft > 0 ? " (kể cả khoản chưa nhận)" : ""}</span><span className="num">{vnd(f.income + f.incomeLeft)}</span></div>
        <div><span>Đã chi tới hôm nay</span><span className="num">−{vnd(f.spent)}</span></div>
        <div><span>Khoản cố định còn lại{debits.length ? ` (${debits.length})` : ""}</span><span className="num">−{vnd(f.fixedLeft)}</span></div>
        <div><span>Chi linh hoạt {f.daysLeft} ngày tới (~{vndShort(f.dailyRate)}/ngày)</span><span className="num">−{vnd(f.variableLeft)}</span></div>
        {f.saved > 0 && <div><span>Để dành</span><span className="num">−{vnd(f.saved)}</span></div>}
        <div className="total"><span>Cuối {k} {f.net < 0 ? "thiếu" : "còn dư"}</span><b className={`num${f.net < 0 ? " fc-neg" : ""}`}>{vnd(Math.abs(f.net))}</b></div>
        {f.balance && <div><span>Số dư các ví cuối {k}</span><span className={`num${f.balance.end < 0 ? " fc-neg" : ""}`}>{vnd(f.balance.end)}</span></div>}
      </div>
      {f.balance?.negative && (
        <p className="fc-warn" role="note">
          <TriangleAlert size={18} aria-hidden="true" />
          <span>Khoảng ngày <b>{dateShort(f.balance.negative)}</b> các ví có thể hết tiền{cause ? <>, đúng lúc trừ <b>{cause.name}</b> ({vndShort(cause.amount)})</> : null}. {you.charAt(0).toUpperCase() + you.slice(1)} để sẵn tiền trước ngày đó nha.</span>
        </p>
      )}
      {debits.length > 0 && (
        <ul className="fc-events" aria-label={`Khoản định kỳ còn lại trong ${k}`}>
          {debits.slice(0, 4).map((e) => <li key={e.date + e.name}><span>{dateShort(e.date)} · {e.name}</span><span className="num">{vndShort(e.amount)}</span></li>)}
        </ul>
      )}
      <p className="muted fc-note">
        {f.history ? `Đoán theo mức chi ${f.history} tháng trước và các khoản định kỳ.` : `Chưa có tháng trước nên đoán theo tốc độ chi ${k} này (không tính món lớn nhất), sẽ chuẩn dần.`}
        {f.missingBalance.length > 0 && <> Chưa dự báo số dư: sao kê {f.missingBalance.map((s) => SOURCE_NAME[s]).join(", ")} không có cột số dư.</>}
      </p>
    </section>
  );
}
