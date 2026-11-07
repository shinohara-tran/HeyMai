import { ChevronRight } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { CategoryIcon, UNKNOWN } from "../categories";
import { incomeToAsk } from "../planMath";
import { catName, CategoryGrid, isPartyRule, partyLabel, RuleBox } from "../components/Tx";
import { Empty, MaiScene, Mascot, PageHero, SourceBadge } from "../components/ui";
import { dateFull, dateShort, pct, timeOf, vnd, vndShort } from "../format";
import { useStore } from "../store";
import type { Transaction } from "../types";

interface Group { key: string; keyword: string; items: Transaction[]; total: number; latest: Transaction; guess: boolean }
interface Done { key: string; merchant: string; category: string; count: number; total: number; direction: "debit" | "credit" }
type Tab = "debit" | "credit" | "done";

export function Teach() {
  const { data, teach, toast, you, You, navigate, plan, rules, setUploadOpen, me, Me, status, todayKey, setIncomeAsk } = useStore();
  // null = tự chọn tab còn việc; bấm vào tab nào thì giữ đúng tab đó, kể cả khi tab đó đang trống
  const [tab, setTab] = useState<Tab | null>(null);
  const [done, setDone] = useState<Done[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [skipped, setSkipped] = useState<string[]>([]);
  const [cat, setCat] = useState<string | null>(null);
  const [general, setGeneral] = useState(true);
  const [keyword, setKeyword] = useState("");
  const [saving, setSaving] = useState(false);
  const initial = useRef<number | null>(null);

  // Gom theo từ khoá gợi ý + chiều tiền: "Thanh Toan Qr Katinat…" và "Mua Hang Katinat…" là một câu hỏi;
  // với sao kê có cột người nhận (MB), mọi khoản chuyển cho cùng một người là một câu hỏi.
  const groups = useMemo<Group[]>(() => {
    const m = new Map<string, Transaction[]>();
    for (const t of data?.transactions ?? []) {
      if (!t.keyword) continue;
      const key = `${t.keyword}|${t.direction}`;
      m.set(key, [...(m.get(key) ?? []), t]);
    }
    const list = [...m.entries()].map(([key, items]) => ({
      key, keyword: items[0].keyword!, items, total: items.reduce((a, t) => a + t.amount, 0),
      latest: items[items.length - 1], guess: items.every((t) => t.teach === "guess"),
    }));
    list.sort((a, b) => b.items.length - a.items.length || b.total - a.total);
    return [...list.filter((g) => !skipped.includes(g.key)), ...list.filter((g) => skipped.includes(g.key))];
  }, [data, skipped]);

  if (initial.current === null && data) initial.current = groups.length;
  const byDir = { debit: groups.filter((g) => g.latest.direction === "debit"), credit: groups.filter((g) => g.latest.direction === "credit") };
  const activeTab: Tab = tab ?? (byDir.debit.length > 0 ? "debit" : byDir.credit.length > 0 ? "credit" : "debit");
  const visible = activeTab === "done" ? [] : byDir[activeTab];
  const group = visible.find((g) => g.key === selected) ?? visible[0];

  useEffect(() => {
    if (!group) return;
    setCat(group.guess ? group.latest.category : null);   // đoán sẵn thì chọn sẵn, anh chỉ cần xác nhận
    setGeneral(true);
    setKeyword(group.keyword);
  }, [group?.key]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!data) return null;

  const progress = Math.max(0, (initial.current ?? groups.length) - groups.length);
  const totalAtStart = Math.max(initial.current ?? groups.length, 1);

  if (groups.length === 0 && !data.transactions.some((t) => t.source !== "MANUAL")) {
    return (
      <div className="page">
        <div className="page-head"><h1>Dạy Mai một lần</h1></div>
        <div className="card">
          <Empty mood="huong-dan" title="Chưa có sao kê nào"
            action={<button className="btn btn-primary" onClick={() => setUploadOpen(true)}>Tải sao kê</button>}>
            Khi {you} tải sao kê, khoản nào {me} chưa biết xếp vào đâu sẽ hiện ở đây. Dạy một lần, {me} nhớ cho mọi tháng.
          </Empty>
        </div>
      </div>
    );
  }

  if (groups.length === 0) {
    const stmt = data.transactions.filter((t) => t.source !== "MANUAL");
    const auto = stmt.filter((t) => !UNKNOWN.has(t.category)).length;
    return (
      <div className="page">
        <div className="page-head"><h1>Dạy Mai một lần</h1></div>
        <div className="card pad-lg done-card">
          <Mascot mood="an-mung" size={180} className="bob" />
          <h2 className="display" style={{ margin: 0, fontSize: "var(--fs-display)" }}>Xong hết rồi nè!</h2>
          <p className="text-2" style={{ margin: 0, textAlign: "center", maxWidth: 420 }}>
            {done.length > 0 ? <>Hôm nay {you} dạy {me} {done.length} nhóm. </> : null}
            Giờ {me} tự xếp được <b>{stmt.length ? pct(auto, stmt.length) : "100%"}</b> giao dịch trên sao kê, nhờ {Object.keys(rules).length} quy tắc {you} đã dạy. Có cửa hàng mới thì {me} hỏi tiếp nha.
          </p>
          <div className="row-actions center wrap">
            <button className="btn btn-secondary" onClick={() => navigate("tong-quan")}>Về Tổng quan</button>
            {!plan && <button className="btn btn-primary" onClick={() => navigate("ke-hoach")}>Lập kế hoạch tháng</button>}
          </div>
        </div>
      </div>
    );
  }

  const save = async () => {
    if (!cat || !group) return;
    const entries: Record<string, string> = general
      ? { [keyword.trim()]: cat }
      : Object.fromEntries([...new Set(group.items.map((t) => t.description.toUpperCase()))].map((d) => [d, cat]));
    setSaving(true);
    const ok = await teach(entries);
    setSaving(false);
    if (ok) {
      toast({ text: `Xong rồi! ${Me} đã xếp ${group.items.length} khoản vào ${catName(data.taxonomy, cat)}, lần sau ${me} tự nhớ.`, mood: "cam-on" });
      setDone((d) => [{ key: group.key, merchant: group.latest.merchant, category: cat, count: group.items.length, total: group.total, direction: group.latest.direction }, ...d]);
      setSelected(null);
      const extra = plan ? incomeToAsk(group.items, cat, status, todayKey) : 0;
      if (extra > 0) setIncomeAsk({ amount: extra, from: group.latest.merchant });
      // vừa dạy xong nhóm cuối của tab này thì tự sang tab còn việc
      if (activeTab !== "done" && byDir[activeTab].length <= 1) setTab(null);
    } else {
      toast({ text: `${Me} chưa lưu được, ${you} thử lại nha.`, kind: "error" });
    }
  };

  const skip = () => {
    if (!group) return;
    setSkipped((s) => [...s.filter((k) => k !== group.key), group.key]);
    setSelected(null);
  };

  const t = group?.latest;
  return (
    <div className="page">
      <PageHero title="Dạy Mai một lần" stat={groups.length} statLabel={`nhóm ${me} chưa rõ`} mood="tim-thay"
        stats={groups.length > 0 && <>
          <li><b className="num">{groups.reduce((a, g) => a + g.items.length, 0)}</b><span>khoản</span></li>
          <li><b className="num">{vndShort(groups.reduce((a, g) => a + g.total, 0))}</b><span>chưa rõ đi đâu</span></li>
        </>}>
        Mấy khoản này chữ trong sao kê không nói là gì. {You} chỉ {me} một lần, lần sau {me} tự xếp.
      </PageHero>
      <div className="tabs" role="tablist" aria-label="Nhóm cần dạy">
        <button className="tab" role="tab" aria-selected={activeTab === "debit"} onClick={() => { setTab("debit"); setSelected(null); }}>
          Khoản chi <span className="tab-count">{byDir.debit.length}</span>
        </button>
        <button className="tab" role="tab" aria-selected={activeTab === "credit"} onClick={() => { setTab("credit"); setSelected(null); }}>
          Tiền vào <span className="tab-count">{byDir.credit.length}</span>
        </button>
        <button className="tab" role="tab" aria-selected={activeTab === "done"} onClick={() => setTab("done")}>
          Đã xong <span className="tab-count">{done.length}</span>
        </button>
      </div>
      <p className="text-2" style={{ margin: "-8px 0 0", fontSize: "var(--fs-body)" }}>
        Các khoản {me} chưa rõ hoặc mới đoán đại, trong cả {data.months.length} tháng, gom theo cửa hàng hay người nhận. Dạy một lần, {me} nhớ cho mọi tháng.
      </p>
      <div className="progress" role="progressbar" aria-label="Tiến độ phân loại"
        aria-valuemin={0} aria-valuemax={totalAtStart} aria-valuenow={progress}>
        <span style={{ width: `${(progress / totalAtStart) * 100}%` }} />
      </div>

      {activeTab !== "done" && visible.length === 0 ? (
        <div className="card">
          <Empty mood="thanh-cong" title={activeTab === "credit" ? `Tiền vào ${me} đều rõ hết` : `Khoản chi ${me} đều rõ hết`}
            action={<button className="btn btn-secondary" onClick={() => setTab(activeTab === "credit" ? "debit" : "credit")}>
              Xem {activeTab === "credit" ? "khoản chi" : "tiền vào"} ({byDir[activeTab === "credit" ? "debit" : "credit"].length})
            </button>}>
            Không còn {activeTab === "credit" ? "khoản tiền vào" : "khoản chi"} nào {me} chưa biết xếp vào đâu.
          </Empty>
        </div>
      ) : activeTab === "done" || !group || !t ? (
        <div className="card">
          {done.length === 0 ? (
            <Empty mood="huong-dan" title="Chưa dạy nhóm nào">Dạy {me} nhóm nào thì nhóm đó hiện ở đây, kèm danh mục {you} đã chọn.</Empty>
          ) : (
            <div className="list">
              {done.map((d) => (
                <div key={d.key} className="row">
                  <CategoryIcon code={d.category} />
                  <span className="main-col">
                    <span className="title">{d.merchant}</span>
                    <span className="sub">→ {catName(data.taxonomy, d.category)} · {d.count} khoản{d.direction === "credit" ? " tiền vào" : ""}</span>
                  </span>
                  <span className="amount num">{vnd(d.total)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
      <div className="teach-layout">
        <div className="card pad-lg teach-card">
          <div className="mascot-row" style={{ alignItems: "center" }}>
            {group.guess ? <Mascot mood="tim-thay" size={96} /> : <MaiScene name="canh-kinh-lup" size={130} />}
            <div className="bubble tail-left" style={{ flex: 1 }}>
              {group.guess ? (
                <>{Me} thấy {you} {t.direction === "debit" ? "chuyển cho" : "nhận từ"} <b>{t.merchant}</b>
                  {group.items.length > 1 ? ` ${group.items.length} lần` : ""}. {Me} đang tạm xếp là “{catName(data.taxonomy, t.category)}”, đúng không {you}?</>
              ) : <>Khoản này {me} chưa biết xếp vào đâu. {You} chọn giúp {me} nhé!</>}
            </div>
          </div>

          <div className="card" style={{ background: "var(--surface-2)", boxShadow: "none" }}>
            <div className="sub muted" style={{ fontSize: "var(--fs-meta)", display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
              <SourceBadge source={t.source} />
              <span>{dateFull(t.time)}{t.has_time ? ` · ${timeOf(t.time)}` : ""}</span>
            </div>
            <div style={{ fontWeight: 700, fontSize: "var(--fs-body)", marginTop: 8 }}>{t.merchant}</div>
            {isPartyRule(group.keyword) && (
              <div className="text-2" style={{ fontSize: "var(--fs-meta)" }}>{partyLabel(t.direction)}: {t.counterparty}{t.counterparty_bank ? ` · ${t.counterparty_bank}` : ""}</div>
            )}
            <div className="muted" style={{ fontSize: "var(--fs-meta)", overflowWrap: "anywhere" }}>{t.description}</div>
            <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 8, marginTop: 4, flexWrap: "wrap" }}>
              <span className="display num" style={{ fontSize: "var(--fs-display)" }}>{vnd(t.amount)}</span>
              {group.items.length > 1 && (
                <span className="chip accent">gặp {group.items.length} lần · tổng {vnd(group.total)}</span>
              )}
            </div>
          </div>

          <div>
            <div style={{ fontWeight: 700, marginBottom: 8 }} id="pick">Chọn danh mục phù hợp</div>
            <CategoryGrid direction={t.direction} value={cat} onChange={setCat} />
          </div>

          <RuleBox keyword={keyword} setKeyword={setKeyword} general={general} setGeneral={setGeneral} direction={t.direction}
            description={group.items.length > 1 ? `${group.items.length} mô tả của nhóm này` : t.description} />

          <div style={{ display: "flex", gap: 8 }}>
            <button className="btn btn-ghost" onClick={skip} disabled={saving || visible.length < 2}>Bỏ qua</button>
            <button className="btn btn-primary" style={{ flex: 1 }} onClick={save}
              disabled={!cat || saving || (general && !keyword.trim())}>
              {saving && <span className="spinner" aria-hidden="true" />}
              {saving ? "Đang lưu…" : `Lưu, ${me} nhớ rồi`}
            </button>
          </div>
        </div>

        <section className="card" aria-labelledby="queue-h">
          <div className="section-head" style={{ marginTop: 0 }}>
            <h2 id="queue-h">{activeTab === "credit" ? "Tiền vào" : "Khoản chi"} đang chờ {you} ({visible.length})</h2>
            <span className="muted num" style={{ fontSize: "var(--fs-meta)" }}>{vnd(visible.reduce((a, g) => a + g.total, 0))}</span>
          </div>
          <div className="list">
            {visible.map((g) => (
              <button key={g.key} className="row" onClick={() => setSelected(g.key)}
                aria-current={g.key === group.key ? "true" : undefined}
                style={g.key === group.key ? { background: "var(--accent-soft)", borderRadius: 12 } : undefined}>
                <CategoryIcon code={g.latest.category} />
                <span className="main-col">
                  <span className="title">{g.latest.merchant}</span>
                  <span className="sub">{g.guess ? `${me} đoán · ` : ""}{g.items.length} lần · gần nhất {dateShort(g.latest.time)}</span>
                </span>
                <span className="amount num">{vnd(g.total)}</span>
                <ChevronRight size={16} aria-hidden="true" className="muted" />
              </button>
            ))}
          </div>
        </section>
      </div>
      )}
    </div>
  );
}
