import { ArrowRightLeft, CalendarMinus, ChevronRight, Coins, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { CategoryIcon, lookOf } from "../categories";
import { petalRain } from "../motion";
import { vnd } from "../format";
import type { CategoryStatus, PlanStatus } from "../planMath";
import { useStore } from "../store";
import type { Plan } from "../types";
import { MoneyInput } from "./Money";
import { Select } from "./Pickers";
import { catName } from "./Tx";
import { MaiSays, Sheet } from "./ui";

const ceil1k = (n: number) => Math.ceil(n / 1000) * 1000;

/* ------------------------------------------------------------------ các phép chỉnh kế hoạch */

/** Chuyển hạn mức từ một danh mục sang danh mục khác */
function moveBudget(plan: Plan, from: string, to: string, amount: number): Plan {
  const b = { ...plan.budgets };
  b[from] = Math.max(0, (b[from] ?? 0) - amount);
  b[to] = (b[to] ?? 0) + amount;
  return { ...plan, budgets: b };
}

/** Bù cho danh mục vượt bằng cách bớt đều các danh mục còn dư (theo tỉ lệ số còn dư) */
function spreadCut(plan: Plan, st: PlanStatus, target: string, amount: number): { plan: Plan; taken: number } {
  const donors = st.categories.filter((c) => c.code !== target && c.left > 0);
  const totalLeft = donors.reduce((a, c) => a + c.left, 0);
  const take = Math.min(amount, totalLeft);
  if (take <= 0) return { plan, taken: 0 };
  const b = { ...plan.budgets };
  let given = 0;
  donors.forEach((c) => {
    const part = Math.min(c.left, Math.floor((take * c.left) / totalLeft / 1000) * 1000);
    b[c.code] = (b[c.code] ?? 0) - part;
    given += part;
  });
  // phần lẻ do làm tròn: lấy từ danh mục còn dư nhiều nhất
  const rest = take - given;
  const big = donors.reduce((m, c) => (c.left > m.left ? c : m), donors[0]);
  b[big.code] = (b[big.code] ?? 0) - rest;
  b[target] = (b[target] ?? 0) + take;
  return { plan: { ...plan, budgets: b }, taken: take };
}

/** Thêm thu nhập cho tháng này, cộng luôn vào một danh mục */
export function addExtra(plan: Plan, monthKey: string, amount: number, to: string): Plan {
  return {
    ...plan,
    extra: { ...plan.extra, [monthKey]: (plan.extra[monthKey] ?? 0) + amount },
    budgets: { ...plan.budgets, [to]: (plan.budgets[to] ?? 0) + amount },
  };
}

/* ------------------------------------------------------------------ ba cách xử lý khi vượt */

/** Khi vượt kế hoạch: nêu số vượt, rồi cho chọn một trong ba cách. Không trách. */
export function OverOptions({ category, onDone }: { category?: string; onDone: () => void }) {
  const { plan, setPlan, status: st, data, toast, you, You, me, Me } = useStore();
  const [mode, setMode] = useState<"pick" | "move" | "extra">("pick");
  const [extra, setExtra] = useState(0);
  if (!plan || !st || !data) return null;

  const target: CategoryStatus | undefined = category ? st.categories.find((c) => c.code === category) : st.over[0];
  const catOver = target && target.spent > target.budget ? target.spent - target.budget : 0;
  const dayOver = Math.max(0, -st.remainingToday);
  const over = ceil1k(target ? catOver : dayOver);
  const name = (code: string) => catName(data.taxonomy, code);
  const donors = st.categories.filter((c) => c.code !== target?.code && c.left > 0).sort((a, b) => b.left - a.left);
  const biggest = [...st.categories].sort((a, b) => b.budget - a.budget)[0]?.code ?? "an_uong";

  const finish = (p: Plan | null, text: string) => {
    if (p) setPlan(p);
    toast({ text, mood: "thanh-cong" });
    onDone();
  };

  if (mode === "move" && target) {
    return (
      <div className="over-box">
        <div style={{ fontWeight: 700 }}>Lấy {vnd(over)} từ mục nào?</div>
        <div className="list">
          {donors.map((d) => {
            const amt = Math.min(over, d.left);
            return (
              <button key={d.code} className="row" onClick={() => finish(moveBudget(plan, d.code, target.code, amt),
                `Đã chuyển ${vnd(amt)} từ ${name(d.code)} sang ${name(target.code)}.${amt < over ? ` Vẫn còn vượt ${vnd(over - amt)}.` : ""}`)}>
                <CategoryIcon code={d.code} />
                <span className="main-col">
                  <span className="title">{name(d.code)}</span>
                  <span className="sub">còn dư {vnd(d.left)}{amt < over ? ` · chỉ bù được ${vnd(amt)}` : ""}</span>
                </span>
                <ChevronRight size={16} aria-hidden="true" className="muted" />
              </button>
            );
          })}
        </div>
        <button className="btn btn-ghost btn-sm" onClick={() => setMode("pick")}>Quay lại</button>
      </div>
    );
  }

  if (mode === "extra") {
    const to = target?.code ?? biggest;
    return (
      <div className="over-box">
        <MoneyInput value={extra} onChange={setExtra} label={`Tháng này ${you} có thêm bao nhiêu?`} autoFocus
          hint={`${Me} cộng vào thu nhập tháng này và vào mục ${name(to)}.`} />
        <div className="row-actions">
          <button className="btn btn-ghost btn-sm" onClick={() => setMode("pick")}>Quay lại</button>
          <button className="btn btn-primary btn-sm" style={{ marginLeft: "auto" }} disabled={extra <= 0}
            onClick={() => finish(addExtra(plan, st.monthKey, extra, to), `Đã cộng ${vnd(extra)} vào ngân sách tháng này. Mỗi ngày còn lại được tiêu nhiều hơn chút nha.`)}>
            Cộng vào
          </button>
        </div>
      </div>
    );
  }

  const spreadText = target
    ? (donors.length ? `Bớt đều các mục còn dư để bù. Từ mai mỗi ngày còn khoảng ${vnd(st.fromTomorrow)}.` : "Không còn mục nào dư để bù.")
    : `Từ mai mỗi ngày còn khoảng ${vnd(st.fromTomorrow)}.`;

  return (
    <div className="over-box">
      <div className="over-head">
        <TriangleAlert size={18} aria-hidden="true" />
        <span>
          {target && catOver > 0
            ? <>Mục <b>{name(target.code)}</b> đã chi {vnd(target.spent)}, vượt <b>{vnd(over)}</b> so với kế hoạch tháng.</>
            : <>Hôm nay {you} tiêu quá mức <b>{vnd(over)}</b>.</>}
          {" "}{You} muốn xử lý thế nào?
        </span>
      </div>
      <div className="option-list">
        <button className="option" disabled={!target || donors.length === 0} onClick={() => setMode("move")}>
          <span className="icon-tile tone-blue" aria-hidden="true"><ArrowRightLeft size={20} /></span>
          <span className="main-col">
            <span className="title">Lấy từ danh mục còn dư</span>
            <span className="sub">{!target ? "Dùng khi có một mục vượt hạn mức tháng." : donors.length ? `${You} chọn mục để lấy bù.` : "Mục nào cũng hết rồi."}</span>
          </span>
        </button>
        <button className="option" onClick={() => {
          if (target && catOver > 0) {
            const r = spreadCut(plan, st, target.code, over);
            finish(r.taken ? r.plan : null, r.taken
              ? `${Me} đã bớt ${vnd(r.taken)} ở các mục còn dư. Từ mai mỗi ngày tiêu tối đa ${vnd(st.fromTomorrow)} nha.`
              : `Ok ${you}! Từ mai mỗi ngày tiêu tối đa ${vnd(st.fromTomorrow)} là kịp bù.`);
          } else {
            finish(null, `Ok ${you}! Từ mai mỗi ngày tiêu tối đa ${vnd(st.fromTomorrow)} là vẫn đúng kế hoạch.`);
          }
        }}>
          <span className="icon-tile tone-amber" aria-hidden="true"><CalendarMinus size={20} /></span>
          <span className="main-col">
            <span className="title">Giảm hạn mức các ngày còn lại</span>
            <span className="sub">{spreadText}</span>
          </span>
        </button>
        <button className="option" onClick={() => { setExtra(over); setMode("extra"); }}>
          <span className="icon-tile tone-teal" aria-hidden="true"><Coins size={20} /></span>
          <span className="main-col">
            <span className="title">Tăng ngân sách vì có thêm thu nhập</span>
            <span className="sub">Thưởng, làm thêm, được cho… {me} cộng vào tháng này.</span>
          </span>
        </button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ hỏi thăm buổi tối */

export const CHECKIN_HOUR = 17;

/** Buổi tối Mai hỏi: còn khoản nào chưa ghi? Vượt thì đưa ba cách xử lý. */
/** Bấm "Đủ rồi" / "Chốt sổ": hôm nay không lố thì chốt luôn kèm lời khen (túi lố cả tháng chỉ nhắc kèm) và trả true; hôm nay lố thì trả false
 *  để nơi gọi hiện ba cách bù trước. Dùng chung cho thẻ hỏi thăm buổi tối và nút Chốt sổ trong khối Hôm nay. */
export function useFinishCheckin() {
  const { status: st, data, markCheckin, toast, streak, you, me } = useStore();
  return () => {
    if (!st) return false;
    // chỉ chặn khi HÔM NAY lố; túi lố cả tháng không làm người dùng mất lượt chốt sổ, chỉ nhắc kèm
    if (st.remainingToday < 0) return false;
    // Chuỗi sau khi chốt sổ hôm nay (nếu hôm nay đã giữ chuỗi bằng cách ghi một khoản thì giữ nguyên)
    const days = streak ? streak.current + (streak.doneToday ? 0 : 1) : 0;
    const keep = days > 1 ? ` Chuỗi ${days} ngày rồi đó!` : " Chuỗi bắt đầu từ hôm nay nha!";
    markCheckin();
    petalRain(18);   // chốt sổ trong mức: vài cánh mai rơi
    toast({
      text: (st.remainingToday > 0
        ? `Giỏi quá! Hôm nay ${you} còn dư ${vnd(st.remainingToday)}, ${me} dồn sang mấy ngày sau. Từ mai mỗi ngày được ${vnd(st.fromTomorrow)} nha.`
        : `Hôm nay vừa khít kế hoạch luôn, ${you} giỏi ghê!`) + keep
        + (st.over.length ? ` Mục ${st.over.map((c) => catName(data!.taxonomy, c.code)).join(", ")} đã lố tháng này, ${you} vào Túi tiền chỉnh nha.` : ""),
      mood: "an-mung",
    });
    return true;
  };
}

export function CheckinCard({ force = false, startOver = false }: { force?: boolean; startOver?: boolean }) {
  const { status: st, plan, lastCheckin, todayKey, today, markCheckin, openQuickAdd, you, You, me } = useStore();
  const [step, setStep] = useState<"ask" | "over">(startOver ? "over" : "ask");
  const finish = useFinishCheckin();
  if (!st || !plan || lastCheckin === todayKey || (!force && today.getHours() < CHECKIN_HOUR)) return null;
  const done = () => { if (!finish()) setStep("over"); };

  return (
    <section className="card checkin" aria-labelledby="checkin-h">
      <h2 id="checkin-h" className="sr-only">Hỏi thăm buổi tối</h2>
      {step === "ask" ? (
        <>
          <MaiSays mood={today.getHours() >= 22 ? "buon-ngu" : "chao-don"} size={84}>
            Tối rồi nè {you} ơi! Hôm nay {me} thấy {you} tiêu <b>{vnd(st.spentTodayFlex)}</b>
            {st.todayCount ? ` qua ${st.todayCount} khoản` : ""}{plan.fixed.length ? " (chưa tính khoản cố định)" : ""}. Còn khoản nào chưa ghi không?
          </MaiSays>
          <div className="row-actions">
            <button className="btn btn-secondary" onClick={() => openQuickAdd({ direction: "debit" })}>Còn, để {you} ghi</button>
            <button className="btn btn-primary" style={{ flex: 1 }} onClick={done}>Đủ rồi</button>
          </div>
        </>
      ) : (
        <>
          <MaiSays mood="nhac-nho" size={84}>
            Không sao đâu {you}, kế hoạch là để chỉnh mà. Tiêu lố không làm mất chuỗi đâu. {You} chọn một cách nha.
          </MaiSays>
          <OverOptions onDone={markCheckin} />
        </>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ hạn mức từng danh mục */

export function BudgetRows({ limit, onAdjust }: { limit?: number; onAdjust?: (code: string) => void }) {
  const { status: st, data } = useStore();
  if (!st || !data) return null;
  const rows = limit ? st.categories.filter((c) => c.budget > 0 || c.spent > 0).slice(0, limit) : st.categories;
  if (rows.length === 0) return <p className="text-2" style={{ margin: 0, fontSize: "var(--fs-body)" }}>Chưa chia tiền cho túi nào.</p>;
  return (
    <div className="pocket-grid">
      {rows.map((c) => {
        const name = catName(data.taxonomy, c.code);
        const leftShare = c.budget > 0 ? Math.max(0, Math.min(1, c.left / c.budget)) : 0;
        const low = !c.over && c.budget > 0 && leftShare < 0.2;
        return (
          <div key={c.code} className={`pocket tone-${lookOf(c.code).tone}${c.over ? " over" : ""}${c.over || low ? " has-tag" : ""}`}>
            <CategoryIcon code={c.code} />
            <span className="name">{name}</span>
            <span className="left-line">
              <small>{c.over ? "vượt" : "còn"}</small>
              <b className="num">{vnd(c.over ? c.spent - c.budget : c.left)}</b>
            </span>
            <span className="jelly" role="progressbar" aria-label={`Túi ${name} còn ${Math.round(leftShare * 100)}%`}
              aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(leftShare * 100)}>
              <span style={{ width: `${c.over ? 100 : leftShare * 100}%` }} />
            </span>
            <span className="of num">đã chi {vnd(c.spent)} / {vnd(c.budget)}</span>
            {c.over ? <span className="tag over">vượt</span> : low ? <span className="tag low">sắp hết</span> : null}
            {c.over && onAdjust && (
              <button className="btn btn-sm btn-secondary fix" onClick={() => onAdjust(c.code)}>Điều chỉnh</button>
            )}
          </div>
        );
      })}
    </div>
  );
}

/** Sheet chung: vừa dạy xong khoản tiền vào thì hỏi cộng vào túi nào (mở ở Dạy Mai và ở thẻ Mai hỏi nhanh) */
export function IncomeAskSheet() {
  const { incomeAsk, setIncomeAsk } = useStore();
  const close = () => setIncomeAsk(null);
  return (
    <Sheet open={incomeAsk !== null} onClose={close} title="Cộng vào túi nào?">
      {incomeAsk && <ExtraIncome key={incomeAsk.from} initial={incomeAsk.amount} from={incomeAsk.from} onDone={close} />}
    </Sheet>
  );
}

/** Ô "có thêm thu nhập tháng này". ``from``: tiền vừa dạy từ sao kê, điền sẵn số tiền và cho chọn không cộng. */
export function ExtraIncome({ onDone, initial = 0, from }: { onDone: () => void; initial?: number; from?: string }) {
  const { plan, setPlan, status: st, data, toast, you, Me } = useStore();
  const [amount, setAmount] = useState(initial);
  const options = st?.categories.filter((c) => c.budget > 0).map((c) => c.code) ?? [];
  const [to, setTo] = useState(options.includes("an_uong") ? "an_uong" : options[0] ?? "an_uong");
  if (!plan || !st || !data) return null;
  return (
    <>
      <MoneyInput big value={amount} onChange={setAmount} autoFocus={!from}
        label={from ? `Tháng này ${you} nhận ${vnd(initial)} từ ${from}. Cộng vào tiền tiêu bao nhiêu?` : `Tháng này ${you} có thêm bao nhiêu?`}
        hint={`Thưởng, làm thêm, được cho… ${Me} cộng vào ngân sách tháng này thôi, tháng sau về như cũ.`} />
      <div className="field">
        <label htmlFor="extra-to">Thêm tiền tiêu cho túi nào?</label>
        <Select id="extra-to" label="Túi chi tiêu" value={to} onChange={setTo}
          options={options.map((c) => ({ value: c, label: catName(data.taxonomy, c), icon: <CategoryIcon code={c} /> }))} />
        <span className="hint">Tiền thêm vào làm ngân sách túi này tháng này lớn hơn, các túi khác giữ nguyên.</span>
      </div>
      {(plan.extra[st.monthKey] ?? 0) > 0 && (
        <p className="muted" style={{ margin: 0, fontSize: "var(--fs-meta)" }}>Tháng này đã cộng thêm {vnd(plan.extra[st.monthKey])} trước đó.</p>
      )}
      <button className="btn btn-primary" disabled={amount <= 0} onClick={() => {
        setPlan(addExtra(plan, st.monthKey, amount, to));
        toast({ text: `Đã cộng ${vnd(amount)} vào tháng này.`, mood: "an-mung" });
        onDone();
      }}>Cộng vào tháng này</button>
      {from && <button className="btn btn-secondary" onClick={onDone}>Không cộng, đã tính trong thu nhập</button>}
    </>
  );
}
