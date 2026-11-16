import { Check, Plus, Sparkles, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { CategoryIcon } from "../categories";
import { roundTo, vnd } from "../format";
import { defaultBudgets, fixedFromSeries, spendingCategories, STARTER_FIXED, wideFixedCategories } from "../planMath";
import { useStore } from "../store";
import type { FixedItem, Plan, RecurringSeries } from "../types";
import { MoneyInput } from "./Money";
import { Select } from "./Pickers";
import { RecurringPicks } from "./Recurring";
import { MaiSays, StepDots } from "./ui";

// Bấm thêm nhanh: khoản điền sẵn đã bị bỏ (thêm lại kèm số gợi ý) và vài khoản không phải ai cũng có.
const FIXED_PRESETS: { name: string; category: string; amount: number }[] = [
  ...STARTER_FIXED,
  { name: "Trả góp", category: "tra_no", amount: 0 },
  { name: "Bảo hiểm", category: "bao_hiem", amount: 0 },
  { name: "Học phí", category: "hoc_tap", amount: 0 },
];
const DEFAULT_CATS = ["an_uong", "nhu_yeu_pham", "di_chuyen", "mua_sam", "giai_tri", "suc_khoe"];
const TITLES = ["Thu nhập", "Khoản cố định", "Để dành", "Chia tiền"];

let seq = 0;
const newId = () => `cd-${Date.now().toString(36)}-${seq++}`;

/** Lập (hoặc sửa) kế hoạch tháng: thu nhập → cố định → để dành → chia phần còn lại cho từng danh mục. */
export function PlanWizard({ initial, onDone, onCancel, doneLabel = "Chốt kế hoạch", showDots = true }: {
  initial: Plan; onDone: (p: Plan) => void; onCancel?: () => void; doneLabel?: string; showDots?: boolean;
}) {
  const { data, addCustomCategory, toast, you, You, Me } = useStore();
  const [step, setStep] = useState(0);
  const [p, setP] = useState<Plan>(initial);
  const [included, setIncluded] = useState<string[]>(() => {
    const had = Object.entries(initial.budgets).filter(([, v]) => v > 0).map(([k]) => k);
    return had.length ? had : DEFAULT_CATS;
  });
  const [newCat, setNewCat] = useState("");
  const [adding, setAdding] = useState(false);

  const tax = data?.taxonomy ?? [];
  const fixedTotal = p.fixed.reduce((a, f) => a + f.amount, 0);
  const flex = p.income - fixedTotal - p.savings;
  // Chỉ khoản cố định cả danh mục mới làm danh mục đó biến mất khỏi bước chia tiền (Netflix không xoá mục Giải trí).
  const fixedCats = useMemo(() => wideFixedCategories(p), [p]);
  const salary = useMemo(() => (data?.recurring ?? []).filter((s) => s.active && s.kind === "income" && s.typical_day)
    .sort((a, b) => b.monthly_amount - a.monthly_amount)[0], [data]);
  // Mục đã có khoản định kỳ cố định (Nhà ở có tiền nhà) mà chưa được chọn chia tiền thì khỏi hiện cho đỡ rối.
  const linkedCats = new Set(p.fixed.filter((f) => f.recurring).map((f) => f.category));
  const cats = spendingCategories(tax).filter((c) => !fixedCats.has(c.code) && (!linkedCats.has(c.code) || included.includes(c.code)));
  const live = included.filter((c) => !fixedCats.has(c) && cats.some((x) => x.code === c));
  const allocated = live.reduce((a, c) => a + (p.budgets[c] ?? 0), 0);
  const rest = flex - allocated;

  // Vào bước chia tiền mà chưa chia gì: chia sẵn theo gợi ý để khỏi đứng hình trước ô trống.
  useEffect(() => {
    if (step === 3 && allocated === 0 && flex > 0) setP((x) => ({ ...x, budgets: defaultBudgets(flex, live) }));
  }, [step]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!data) return <div className="card"><div className="empty"><span className="spinner" /></div></div>;

  const set = (patch: Partial<Plan>) => setP((x) => ({ ...x, ...patch }));
  const setFixed = (id: string, patch: Partial<FixedItem>) => set({ fixed: p.fixed.map((f) => (f.id === id ? { ...f, ...patch } : f)) });
  const setBudget = (code: string, v: number) => set({ budgets: { ...p.budgets, [code]: v } });
  const addSeries = (items: RecurringSeries[]) => set({ fixed: [...p.fixed, ...items.map(fixedFromSeries)] });
  const toggle = (code: string) => {
    if (live.includes(code)) {
      setIncluded(included.filter((c) => c !== code));
      const b = { ...p.budgets };
      delete b[code];
      set({ budgets: b });
    } else {
      setIncluded([...included, code]);
    }
  };

  const addCat = async () => {
    const code = await addCustomCategory(newCat, "chi_tieu");
    if (code) {
      setIncluded([...included, code]);
      setNewCat("");
      setAdding(false);
    } else {
      toast({ text: `${Me} chưa thêm được mục này, ${you} thử tên khác nha.`, kind: "error" });
    }
  };

  const canNext = [
    p.income > 0,
    p.fixed.every((f) => f.amount > 0 || !f.name.trim()),
    flex >= 0,
    rest === 0 && flex >= 0,
  ][step];

  const next = () => {
    if (step === 1) set({ fixed: p.fixed.filter((f) => f.name.trim() && f.amount > 0) });
    if (step < 3) { setStep(step + 1); return; }
    const budgets = Object.fromEntries(live.map((c) => [c, p.budgets[c] ?? 0]));
    onDone({ ...p, budgets });
  };

  const back = () => (step === 0 ? onCancel?.() : setStep(step - 1));

  return (
    <div className="card pad-lg wizard">
      <div className="wizard-head">
        {showDots && <StepDots total={4} current={step} label="Các bước lập kế hoạch" />}
        <span className="muted" style={{ fontSize: "var(--fs-meta)", fontWeight: 600 }}>{showDots ? `Bước ${step + 1}/4 · ` : "Lập kế hoạch · "}{TITLES[step]}</span>
      </div>

      {step === 0 && (
        <>
          <MaiSays mood="huong-dan">
            {p.createdFrom === "statement"
              ? <>{Me} lấy tháng có ít tiền vào nhất trong 3 tháng gần đây cho chắc ăn. {You} chỉnh lại nếu chưa đúng nha.</>
              : <>Mỗi tháng {you} có khoảng bao nhiêu tiền vào? Lương, trợ cấp, tiền nhà gửi… cộng hết lại nha.</>}
          </MaiSays>
          <MoneyInput big value={p.income} onChange={(v) => set({ income: v })} label="Thu nhập mỗi tháng" autoFocus
            hint="Gõ tắt được: 8tr = 8.000.000đ" />
          <div className="settings-row">
            <div>
              <div className="t" id="irr-l">Thu nhập không đều</div>
              <div className="d">Làm tự do, theo ca, theo dự án… Khi đó {you} nhập <b>tháng thấp nhất</b>, tháng nào dư thì cộng thêm sau.</div>
            </div>
            <label className="switch">
              <input type="checkbox" role="switch" checked={p.irregular} onChange={(e) => set({ irregular: e.target.checked })} aria-labelledby="irr-l" />
              <span />
            </label>
          </div>
          <div className="field">
            <label htmlFor="payday">Ngày nhận lương <span className="muted">(không bắt buộc)</span></label>
            <Select id="payday" label="Ngày nhận lương" cols={7} value={String(p.payday ?? "")}
              onChange={(v) => set({ payday: v ? Number(v) : null })}
              options={[{ value: "", label: "Không cố định", wide: true }, ...Array.from({ length: 31 }, (_, i) => ({ value: String(i + 1), label: String(i + 1), long: `Ngày ${i + 1}` }))]} />
            {salary && p.payday !== salary.typical_day && (
              <p className="hint" style={{ margin: 0 }}>
                {Me} thấy “{salary.name}” về tài khoản khoảng ngày {salary.typical_day} hằng tháng.{" "}
                <button className="link-inline" onClick={() => set({ payday: salary.typical_day })}>Chọn ngày {salary.typical_day}</button>
              </p>
            )}
          </div>
          {!!p.payday && p.payday > 1 && (
            <div className="settings-row">
              <div>
                <div className="t" id="cycle-l">Tính tiền theo kỳ lương</div>
                <div className="d">Mỗi kỳ chạy từ ngày {p.payday} tới hết ngày {p.payday - 1} tháng sau, nên “còn tiêu được” chia đúng cho số ngày tới lần lương tới.</div>
              </div>
              <label className="switch">
                <input type="checkbox" role="switch" checked={!!p.byPayday} onChange={(e) => set({ byPayday: e.target.checked })} aria-labelledby="cycle-l" />
                <span />
              </label>
            </div>
          )}
        </>
      )}

      {step === 1 && (
        <>
          <MaiSays mood="huong-dan">
            Có khoản nào tháng nào cũng phải trả không? Tiền nhà, điện nước, trả góp… {Me} để riêng ra trước, không tính vào tiền tiêu hằng ngày.
          </MaiSays>
          <RecurringPicks fixed={p.fixed} onAdd={addSeries} />
          <div className="preset-chips" role="group" aria-label="Thêm nhanh">
            {FIXED_PRESETS.filter((x) => !p.fixed.some((f) => f.name === x.name)).map((x) => (
              <button key={x.name} className="tab" onClick={() => set({ fixed: [...p.fixed, { id: newId(), name: x.name, amount: x.amount, category: x.category, day: null }] })}>
                <Plus size={14} aria-hidden="true" /> {x.name}
              </button>
            ))}
          </div>
          {p.fixed.some((f) => f.id.startsWith("goi-y-")) && (
            <p className="hint" style={{ margin: 0 }}>Số điền sẵn theo mức sinh viên ở trọ thành phố. Bấm vào số để sửa, khoản nào không có thì bấm thùng rác.</p>
          )}
          {p.fixed.length === 0 ? (
            <p className="text-2" style={{ margin: 0, fontSize: "var(--fs-body)" }}>Chưa có khoản cố định nào. Không có thì {you} bấm “Tiếp” luôn nha.</p>
          ) : (
            <div className="fixed-list">
              {p.fixed.map((f) => (
                <div key={f.id} className={`fixed-item${f.recurring ? " linked" : ""}`}>
                  <input type="text" value={f.name} onChange={(e) => setFixed(f.id, { name: e.target.value })} aria-label="Tên khoản" placeholder="Tên khoản" />
                  {f.recurring && <span className="fixed-tag">{Me} tự khớp với sao kê{f.day ? ` · ngày ${f.day}` : ""}</span>}
                  <MoneyInput value={f.amount} onChange={(v) => setFixed(f.id, { amount: v })} />
                  <Select value={f.category} onChange={(v) => setFixed(f.id, { category: v })} ariaLabel={`Danh mục của ${f.name || "khoản này"}`}
                    className="fixed-cat" options={spendingCategories(tax).map((c) => ({ value: c.code, label: c.name, icon: <CategoryIcon code={c.code} /> }))} />
                  <button className="icon-btn" aria-label={`Bỏ ${f.name || "khoản này"}`} onClick={() => set({ fixed: p.fixed.filter((x) => x.id !== f.id) })}>
                    <Trash2 size={16} />
                  </button>
                </div>
              ))}
            </div>
          )}
          <button className="btn btn-secondary btn-sm" style={{ alignSelf: "flex-start" }}
            onClick={() => set({ fixed: [...p.fixed, { id: newId(), name: "", amount: 0, category: "hoa_don", day: null }] })}>
            <Plus size={16} aria-hidden="true" /> Khoản khác
          </button>
          {fixedTotal > 0 && <div className="sum-line"><span>Tổng cố định</span><b className="num">{vnd(fixedTotal)}</b></div>}
        </>
      )}

      {step === 2 && (
        <>
          <MaiSays mood="om-heo">
            {You} muốn để dành bao nhiêu mỗi tháng? Để dành trước rồi mới tiêu, chứ không phải tiêu xong còn bao nhiêu mới để dành nha ✿
          </MaiSays>
          <MoneyInput big value={p.savings} onChange={(v) => set({ savings: v })} label="Để dành mỗi tháng" />
          <div className="preset-chips" role="group" aria-label="Gợi ý">
            {[0.1, 0.2, 0.3].map((r) => {
              const v = roundTo(p.income * r, 50_000);
              return <button key={r} className="tab" aria-pressed={p.savings === v} onClick={() => set({ savings: v })}>{r * 100}% · {vnd(v)}</button>;
            })}
            <button className="tab" aria-pressed={p.savings === 0} onClick={() => set({ savings: 0 })}>Tháng này chưa</button>
          </div>
          <div className="breakdown">
            <div><span>Thu nhập</span><span className="num">{vnd(p.income)}</span></div>
            <div><span>Khoản cố định</span><span className="num">−{vnd(fixedTotal)}</span></div>
            <div><span>Để dành</span><span className="num">−{vnd(p.savings)}</span></div>
            <div className={`total${flex < 0 ? " bad" : ""}`}><span>Còn để tiêu linh hoạt</span><b className="num">{vnd(flex)}</b></div>
          </div>
          {flex < 0 && <div className="callout danger" role="alert">Để dành nhiều hơn số tiền còn lại rồi {you} ơi. Bớt một chút nha.</div>}
        </>
      )}

      {step === 3 && (
        <>
          <MaiSays mood="huong-dan">
            Còn <b>{vnd(flex)}</b> để tiêu linh hoạt.{" "}
            {p.createdFrom === "statement"
              ? <>{Me} điền sẵn theo mức {you} tiêu trung bình 3 tháng gần đây. Còn dư thì dồn vào để dành hoặc chia thêm cho mục {you} muốn nha.</>
              : <>{Me} chia gợi ý sẵn rồi, {you} chỉnh lại cho hợp nha.</>}{" "}
            Chia vừa hết thì mới chốt được, để đồng nào cũng có chỗ.
          </MaiSays>
          <div className="alloc-list">
            {cats.map((c) => {
              const on = live.includes(c.code);
              return (
                <div key={c.code} className={`alloc-row${on ? "" : " off"}`}>
                  <button className="alloc-toggle" aria-pressed={on} onClick={() => toggle(c.code)} aria-label={`${on ? "Bỏ" : "Thêm"} ${c.name}`}>
                    <span className="box" aria-hidden="true">{on && <Check size={14} strokeWidth={3} />}</span>
                    <CategoryIcon code={c.code} />
                    <span className="n">{c.name}</span>
                  </button>
                  {on && <MoneyInput value={p.budgets[c.code] ?? 0} onChange={(v) => setBudget(c.code, v)} />}
                </div>
              );
            })}
          </div>
          {adding ? (
            <div className="inline-add">
              <input type="text" value={newCat} onChange={(e) => setNewCat(e.target.value)} placeholder="VD: Nuôi mèo" aria-label="Tên mục riêng"
                maxLength={40} autoFocus onKeyDown={(e) => { if (e.key === "Enter" && newCat.trim()) void addCat(); }} />
              <button className="btn btn-secondary btn-sm" onClick={() => setAdding(false)}>Huỷ</button>
              <button className="btn btn-primary btn-sm" disabled={!newCat.trim()} onClick={addCat}>Thêm</button>
            </div>
          ) : (
            <button className="btn btn-secondary btn-sm" style={{ alignSelf: "flex-start" }} onClick={() => setAdding(true)}>
              <Plus size={16} aria-hidden="true" /> Thêm mục riêng
            </button>
          )}
          <div className={`alloc-foot ${rest === 0 ? "ok" : rest > 0 ? "warn" : "bad"}`} aria-live="polite">
            <span>
              {rest === 0 ? <>Vừa hết, đồng nào cũng có chỗ <Check size={16} aria-hidden="true" /></>
                : rest > 0 ? <>Còn <b className="num">{vnd(rest)}</b> chưa chia</>
                  : <>Chia lố <b className="num">{vnd(-rest)}</b>, bớt một chút nha</>}
            </span>
            <span className="alloc-actions">
              <button className="btn btn-ghost btn-sm" onClick={() => set({ budgets: defaultBudgets(flex, live) })}>
                <Sparkles size={16} aria-hidden="true" /> Chia theo gợi ý
              </button>
              {rest > 0 && (
                <button className="btn btn-secondary btn-sm" onClick={() => set({ savings: p.savings + rest })}>Dồn vào để dành</button>
              )}
            </span>
          </div>
        </>
      )}

      <div className="row-actions">
        {(step > 0 || onCancel) && <button className="btn btn-ghost" onClick={back}>{step === 0 ? "Huỷ" : "Quay lại"}</button>}
        <button className="btn btn-primary" style={{ marginLeft: "auto", minWidth: 140 }} disabled={!canNext} onClick={next}>
          {step === 3 ? doneLabel : "Tiếp"}
        </button>
      </div>
    </div>
  );
}
