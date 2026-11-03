import { CalendarClock, Plus, TrendingDown, TrendingUp } from "lucide-react";
import { useMemo } from "react";
import { CategoryIcon } from "../categories";
import { dateShort, isoDay, pct, vnd } from "../format";
import { fixedCandidates } from "../planMath";
import { dueText, KIND_LABEL, KIND_ORDER, recurringTotals, scheduleText, upcomingCharges } from "../recurring";
import { useStore } from "../store";
import type { FixedItem, PriceChange, RecurringSeries } from "../types";
import { catName } from "./Tx";

/** "Tăng 15% từ 15/04" — chip màu cảnh báo khi tăng, xanh khi giảm */
export function ChangeChip({ c }: { c: PriceChange }) {
  const Icon = c.up ? TrendingUp : TrendingDown;
  return (
    <span className={`chip ${c.up ? "warning" : "success"}`} title={`${vnd(c.old)} → ${vnd(c.new)}`}>
      <Icon size={13} aria-hidden="true" />
      {c.up ? "Tăng" : "Giảm"} {pct(Math.abs(c.new - c.old), c.old)} từ {dateShort(c.date)}
      {!c.confirmed && " · mới thấy 1 lần"}
    </span>
  );
}

function RecurringRow({ s }: { s: RecurringSeries }) {
  const { data } = useStore();
  const variable = s.pattern === "variable";
  const last = s.changes[s.changes.length - 1];
  return (
    <div className={`row rec-row${s.active ? "" : " stopped"}`}>
      <CategoryIcon code={s.category} />
      <span className="main-col">
        <span className="title">{s.name}</span>
        <span className="sub">
          <span>{scheduleText(s)}</span>
          <span>· {catName(data?.taxonomy ?? [], s.category)}</span>
        </span>
        {(last || variable || !s.active) && (
          <span className="rec-chips">
            {!s.active && <span className="chip">Không thấy trừ từ sau {dateShort(s.last_date)}</span>}
            {last && <ChangeChip c={last} />}
            {variable && <span className="chip">Lên xuống: {vnd(s.amount_min)} – {vnd(s.amount_max)}</span>}
          </span>
        )}
      </span>
      <span className="right-col">
        <span className={`amount num${s.direction === "credit" ? " in" : ""}`}>{variable ? "~" : ""}{vnd(s.amount)}</span>
        <span className="muted" style={{ fontSize: "var(--fs-meta)", fontWeight: 700 }}>{s.count} lần</span>
      </span>
    </div>
  );
}

/** Báo cáo: mọi khoản định kỳ em tìm thấy, chia theo loại */
export function RecurringSection() {
  const { data, you, You, me, Me } = useStore();
  const recurring = data?.recurring ?? [];
  const totals = useMemo(() => recurringTotals(recurring), [recurring]);
  if (!data || data.meta.mode === "plan") return null;

  return (
    <section className="card pad-lg span-2" id="dinh-ky" aria-labelledby="rec-h">
      <div className="section-head" style={{ marginTop: 0 }}>
        <h2 id="rec-h">Khoản định kỳ</h2>
        {recurring.length > 0 && <span className="muted" style={{ fontSize: "var(--fs-meta)" }}>{me} tự tìm từ sao kê</span>}
      </div>
      {recurring.length === 0 ? (
        <p className="text-2" style={{ fontSize: "var(--fs-body)", margin: 0 }}>
          {Me} chưa thấy khoản nào lặp lại đều đặn. Một khoản cần xuất hiện ít nhất 3 lần (ví dụ 3 tháng liền) thì {me} mới dám nói là định kỳ.
        </p>
      ) : (
        <>
          <p className="text-2" style={{ fontSize: "var(--fs-body)", margin: "0 0 4px" }}>
            Mỗi tháng có khoảng <b className="num">{vnd(totals.out)}</b> tự động đi vào hoá đơn và dịch vụ
            {totals.income > 0 && <>, bằng <b>{pct(totals.out, totals.income)}</b> thu nhập đều đặn của {you}</>}.
            {totals.saving > 0 && <> Ngoài ra {you} để dành đều <b className="num">{vnd(totals.saving)}</b> mỗi tháng.</>}
          </p>
          <div className="rec-cols">
          {KIND_ORDER.map((kind) => {
            const items = recurring.filter((s) => s.kind === kind);
            if (!items.length) return null;
            return (
              <div key={kind} className="rec-group">
                <h3>{KIND_LABEL[kind]}</h3>
                <div className="list">{items.map((s) => <RecurringRow key={s.id} s={s} />)}</div>
              </div>
            );
          })}
          </div>
          <p className="muted" style={{ fontSize: "var(--fs-meta)", margin: "12px 0 0" }}>
            Khoản có dấu ~ là khoản lên xuống mỗi tháng (như tiền điện): {me} đoán theo 3 lần gần nhất và không báo đổi giá cho mấy khoản này.
            {" "}{You} thấy khoản nào không đúng thì cứ bỏ qua, {me} chỉ dùng để gợi ý khi lập kế hoạch.
          </p>
        </>
      )}
    </section>
  );
}

/** Trang chủ: khoản sắp bị trừ tiền trong 7 ngày tới */
export function UpcomingCard({ style }: { style?: React.CSSProperties }) {
  const { data, today, navigate } = useStore();
  const items = useMemo(() => (data ? upcomingCharges(data.recurring, data.transactions, today) : []), [data, today]);
  if (!items.length) return null;
  const total = items.reduce((a, x) => a + x.s.amount, 0);
  return (
    <section className="card" aria-labelledby="up-h" style={style}>
      <div className="section-head" style={{ marginTop: 0 }}>
        <h2 id="up-h">Sắp trừ tiền</h2>
        <span className="muted num" style={{ fontSize: "var(--fs-meta)", fontWeight: 800 }}>{vnd(total)}</span>
      </div>
      <div className="list">
        {items.map(({ s, due, inDays }) => (
          <button key={s.id} className="row" onClick={() => navigate("bao-cao")}>
            <CategoryIcon code={s.category} />
            <span className="main-col">
              <span className="title">{s.name}</span>
              <span className="sub">{dueText(inDays)} · {dateShort(isoDay(due))}</span>
            </span>
            <span className="amount num">{s.pattern === "variable" ? "~" : ""}{vnd(s.amount)}</span>
          </button>
        ))}
      </div>
    </section>
  );
}

/** Lập kế hoạch, bước khoản cố định: các khoản định kỳ em thấy mà kế hoạch chưa có */
export function RecurringPicks({ fixed, onAdd }: { fixed: FixedItem[]; onAdd: (items: RecurringSeries[]) => void }) {
  const { data, you, Me } = useStore();
  const picks = useMemo(() => {
    const have = new Set(fixed.map((f) => f.recurring).filter(Boolean));
    return fixedCandidates(data?.recurring, data?.taxonomy ?? []).filter((s) => !have.has(s.id));
  }, [data, fixed]);
  if (!picks.length) return null;
  return (
    <div className="rec-picks" role="group" aria-labelledby="picks-h">
      <div className="rec-picks-head">
        <span id="picks-h"><CalendarClock size={16} aria-hidden="true" /> {Me} thấy {picks.length} khoản trừ tiền đều đặn trong sao kê của {you}</span>
        {picks.length > 1 && <button className="link-btn small" onClick={() => onAdd(picks)}>Thêm hết</button>}
      </div>
      <div className="list">
        {picks.map((s) => (
          <div key={s.id} className="row">
            <CategoryIcon code={s.category} />
            <span className="main-col">
              <span className="title">{s.name}</span>
              <span className="sub">
                <b className="num">{s.pattern === "variable" ? "~" : ""}{vnd(s.monthly_amount)}</b> · {scheduleText(s)}
                {s.pattern === "variable" ? " · lên xuống mỗi tháng" : ""}
              </span>
            </span>
            <button className="icon-btn" aria-label={`Thêm ${s.name} vào khoản cố định`} onClick={() => onAdd([s])}>
              <Plus size={18} />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
