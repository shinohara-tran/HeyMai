import { Search } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { UNKNOWN } from "../categories";
import { DailyBars } from "../components/Charts";
import { PageTop, TopBar } from "../components/TopBar";
import { catName, TxDetail, TxRow } from "../components/Tx";
import { BigMoney, Empty, MaiSays, MonthPicker, SourceBadge } from "../components/ui";
import { AskParty } from "../components/AskParty";
import { dateShort, dayHeading, dayKey, SOURCE_NAME, vnd, vndShort, weekdayName } from "../format";
import { parseMoneyLoose } from "../components/Money";
import { Select } from "../components/Pickers";
import { useStore } from "../store";
import type { Transaction } from "../types";
import { normalize } from "../text";

type Filter = "all" | "out" | "in" | "internal" | "unknown";
const FILTERS: { key: Filter; label: string }[] = [
  { key: "all", label: "Tất cả" },
  { key: "out", label: "Chi" },
  { key: "in", label: "Thu" },
  { key: "internal", label: "Chuyển ví" },
  { key: "unknown", label: "Chưa rõ" },
];

const groupOf = (t: Transaction, groups: Map<string, string>) => groups.get(t.category);

/** Bộ lọc nằm trên địa chỉ (#/giao-dich?filter=unknown&q=pho) để tải lại trang vẫn giữ. */
function keepInUrl(params: Record<string, string>) {
  const q = new URLSearchParams(Object.entries(params).filter(([, v]) => v && v !== "all")).toString();
  history.replaceState(history.state, "", `#/giao-dich${q ? `?${q}` : ""}`);
}

export function Transactions() {
  const { data, viewTx, view, current, routeParams, you, You, openQuickAdd, setUploadOpen, me, Me } = useStore();
  const [filter, setFilter] = useState<Filter>((routeParams.filter as Filter) || "all");
  const [q, setQ] = useState(routeParams.q ?? "");
  const [cat, setCat] = useState(routeParams.cat ?? "");
  const [open, setOpen] = useState<Transaction | null>(null);

  useEffect(() => { setFilter((routeParams.filter as Filter) || "all"); setQ(routeParams.q ?? ""); setCat(routeParams.cat ?? ""); }, [routeParams.filter, routeParams.q, routeParams.cat]);
  useEffect(() => { keepInUrl({ filter, q, cat }); }, [filter, q, cat]);

  const groups = useMemo(() => new Map(data?.taxonomy.map((c) => [c.code, c.group]) ?? []), [data]);
  const inMonth = useMemo(() => (current ? viewTx.filter((t) => t.time.startsWith(current.month)) : []), [viewTx, current]);

  const counts = useMemo(() => {
    const c: Record<Filter, number> = { all: inMonth.length, out: 0, in: 0, internal: 0, unknown: 0 };
    for (const t of inMonth) {
      const g = groupOf(t, groups);
      if (g === "chi_tieu") c.out++;
      if (g === "tien_vao") c.in++;
      if (t.category === "tu_chuyen") c.internal++;
      if (UNKNOWN.has(t.category)) c.unknown++;
    }
    return c;
  }, [inMonth, groups]);
  // "Theo nguồn": chi tiêu tháng này theo từng ví / ngân hàng (cột phải trên máy tính)
  const bySource = useMemo(() => {
    const m = new Map<string, number>();
    for (const t of inMonth) if (t.direction === "debit" && groupOf(t, groups) === "chi_tieu") m.set(t.source, (m.get(t.source) ?? 0) + t.amount);
    return [...m].sort((a, b) => b[1] - a[1]);
  }, [inMonth, groups]);

  // Danh mục có giao dịch trong tháng, nhiều tiền nhất lên đầu: chọn một mục để xem nó gồm những khoản nào
  const catOptions = useMemo(() => {
    const m = new Map<string, number>();
    for (const t of inMonth) m.set(t.category, (m.get(t.category) ?? 0) + t.amount);
    return [{ value: "", label: "Mọi danh mục" },
      ...[...m].sort((a, b) => b[1] - a[1]).map(([code]) => ({ value: code, label: catName(data!.taxonomy, code) }))];
  }, [inMonth, data]);

  const shown = useMemo(() => {
    const nq = normalize(q);
    // gõ số tiền kiểu "74k", "1tr5", "74.000" thì tìm đúng số tiền đó, như ô Ghi nhanh
    const money = /^\d+([.,]\d+)*(k|tr|triệu|m)?\d*$/i.test(q.trim()) && /[^\d]/.test(q.trim()) ? parseMoneyLoose(q) : 0;
    return inMonth.filter((t) => {
      const g = groupOf(t, groups);
      if (filter === "out" && g !== "chi_tieu") return false;
      if (filter === "in" && g !== "tien_vao") return false;
      if (filter === "internal" && t.category !== "tu_chuyen") return false;
      if (filter === "unknown" && !UNKNOWN.has(t.category)) return false;
      if (cat && t.category !== cat) return false;
      if (money) return t.amount === money;
      if (nq) {
        const hay = normalize(`${t.description} ${t.merchant} ${catName(data!.taxonomy, t.category)} ${t.amount}`);
        if (!hay.includes(nq)) return false;
      }
      return true;
    }).reverse();
  }, [inMonth, filter, q, cat, groups, data]);

  const days = useMemo(() => {
    const m = new Map<string, Transaction[]>();
    for (const t of shown) {
      const k = dayKey(t.time);
      m.set(k, [...(m.get(k) ?? []), t]);
    }
    return [...m.entries()];
  }, [shown]);

  if (!data) return null;
  if (!current) {
    return (
      <div className="page">
        <TopBar />
        <div className="page-head"><h1>Giao dịch</h1></div>
        <div className="card">
          <Empty mood="tam-biet" title="Chưa có giao dịch nào"
            action={<div className="row-actions center wrap">
              <button className="btn btn-primary" onClick={() => openQuickAdd({ direction: "debit" })}>Ghi khoản chi</button>
              <button className="btn btn-secondary" onClick={() => setUploadOpen(true)}>Tải sao kê</button>
            </div>}>
            {`Ghi khoản chi đầu tiên hoặc tải sao kê, giao dịch sẽ hiện ở đây theo từng ngày.`}
          </Empty>
        </div>
      </div>
    );
  }

  return (
    <div className="page tx-page tx-list-page">
      <PageTop tone="oai" title="Giao dịch" sub={view === "all" ? "Mọi ví" : SOURCE_NAME[view]}
        side={<div className="hs"><h2 className="hs-title">Chi theo ngày</h2><DailyBars daily={current.daily} month={current.month} /></div>}>
        <div className="field-row">
          <h1 className="field-title">Giao dịch</h1>
          <MonthPicker onField />
        </div>
        <div className="hero-key">
        <div className="hero-label">Đã chi {current.partial ? `(${dateShort(current.covered_from)}–${dateShort(current.covered_to)})` : "tháng này"}</div>
        <BigMoney value={current.spending} size={64} />
        <p className="hero-cap">
          Thu {vnd(current.income)}
          {current.transfer_count > 0 && <> · {current.transfer_count} lần tự chuyển không tính</>}
        </p>
        </div>
        {(() => {
          // vài con số nhanh dưới ô chính: lấp chỗ trống bằng thông tin, không bằng trang trí
          const days = Number(current.covered_to.slice(8)) - Number(current.covered_from.slice(8)) + 1;
          const peak = current.daily.indexOf(Math.max(...current.daily));
          return (
            <ul className="hero-stats">
              <li><b className="num">{current.transactions}</b><span>giao dịch</span></li>
              <li><b className="num">{vndShort(Math.round(current.spending / Math.max(1, days)))}</b><span>mỗi ngày</span></li>
              {current.daily[peak] > 0 && <li><b className="num">{vndShort(current.daily[peak])}</b><span>nhiều nhất · {peak + 1}/{Number(current.month.slice(5))}</span></li>}
            </ul>
          );
        })()}
      </PageTop>

      <aside className="tx-aside">
      <div className="card tx-tools lift">
        <div className="search">
          <Search size={18} aria-hidden="true" />
          <input type="search" placeholder="Tìm giao dịch…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Tìm giao dịch" />
        </div>
        <div className="tabs chips" role="group" aria-label="Lọc theo loại">
          {FILTERS.map((f) => (f.key === "internal" && counts.internal === 0) ? null : (
            <button key={f.key} className="tab" aria-pressed={filter === f.key} onClick={() => setFilter(f.key)}>
              {f.label}
              {f.key === "unknown" && counts.unknown > 0 && <span className="dot-count" aria-label={`${counts.unknown} khoản`}>{counts.unknown}</span>}
            </button>
          ))}
        </div>
        <Select value={cat} onChange={setCat} options={catOptions} ariaLabel="Lọc theo danh mục" />
        {cat && (
          <p className="hint-line" style={{ margin: 0 }} aria-live="polite">
            {shown.length} giao dịch · tổng {vnd(shown.reduce((a, t) => a + t.amount, 0))}
          </p>
        )}
      </div>

      <div className="desktop-only tx-aside-more">
        <AskParty />
        {bySource.length > 1 && (
          <section className="card" aria-labelledby="src-h">
            <h2 id="src-h" style={{ margin: "0 0 var(--s2)" }}>Theo nguồn</h2>
            <ul className="src-list">
              {bySource.map(([s, v]) => <li key={s}><SourceBadge source={s} /><b className="num">{vnd(v)}</b></li>)}
            </ul>
          </section>
        )}
        <MaiSays mood="huong-dan" size={72} framed="cam-so" className="tx-mai">
          Bấm vào một giao dịch để xem vì sao {me} xếp nó vào mục đó. Xếp sai thì {you} đổi mục, {me} nhớ cho lần sau.
        </MaiSays>
      </div>
      </aside>

      <div className="tx-days">
        {days.length === 0 ? (
          <Empty mood="dang-phan-tich" title="Không thấy giao dịch nào">
            {cat && !shown.length ? `Tháng này không có khoản nào ở mục ${catName(data.taxonomy, cat)}.` : q ? `${Me} tìm không ra “${q}” trong tháng này. ${You} thử từ khác nha.` : `Tháng này chưa có giao dịch khớp bộ lọc của ${you}.`}
          </Empty>
        ) : days.map(([day, list]) => {
          const out = list.filter((t) => groupOf(t, groups) === "chi_tieu").reduce((a, t) => a + t.amount, 0);
          return (
            <section key={day} aria-label={dayHeading(day)}>
              <div className="day-head big">
                <span className="day-num" aria-hidden="true">{day.slice(8, 10)}</span>
                <span className="day-meta">
                  <b>{weekdayName(new Date(`${day}T12:00:00`))}</b>
                  <span>{dateShort(day)} · {list.length} giao dịch</span>
                </span>
                {out > 0 && <span className="day-out num" aria-label={`Chi ${vnd(out)}`}>−{vnd(out)}</span>}
              </div>
              <div className="list">
                {list.map((t) => <TxRow key={t.id} t={t} onOpen={setOpen} />)}
              </div>
            </section>
          );
        })}
      </div>
      <TxDetail t={open} onClose={() => setOpen(null)} />
    </div>
  );
}
