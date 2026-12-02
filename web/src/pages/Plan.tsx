import { Coins, Pencil, RotateCcw, Sparkles, Trash2 } from "lucide-react";
import { useState } from "react";
import { CategoryIcon } from "../categories";
import { BudgetRows, ExtraIncome, OverOptions } from "../components/Checkin";
import { ForecastCard } from "../components/Forecast";
import { PlanWizard } from "../components/PlanWizard";
import { ChangeChip } from "../components/Recurring";
import { catName } from "../components/Tx";
import { PageTop, TopBar } from "../components/TopBar";
import { BigMoney, MaiSays, SampleBanner, Sheet } from "../components/ui";
import { dateShort, pct, vnd, vndShort } from "../format";
import { debtSummary, emptyPlan, periodLabel, suggestPlan } from "../planMath";
import { recentChanges } from "../recurring";
import { useStore } from "../store";
import type { Plan } from "../types";

/** Các ngày trong kỳ (tháng, hoặc kỳ lương) thành một hàng ô: đã qua, hôm nay (vàng), còn lại. Nhìn là biết kỳ đi được bao nhiêu. */
function MonthDays({ today, st }: { today: Date; st: { start: string; end: string; daysLeft: number } }) {
  const dm = (iso: string) => `${Number(iso.slice(8))}/${Number(iso.slice(5, 7))}`;
  const [y, mo, da] = st.start.split("-").map(Number);
  const total = Math.round((new Date(st.end.replace(/-/g, "/")).getTime() - new Date(y, mo - 1, da).getTime()) / 86_400_000) + 1;
  const now = total - st.daysLeft + 1, todayDm = `${today.getDate()}/${today.getMonth() + 1}`;
  return (
    <div className="month-days" role="img" aria-label={`Hôm nay ngày ${todayDm}, còn ${st.daysLeft - 1} ngày nữa hết kỳ`}>
      <div className="md-cells">{Array.from({ length: total }, (_, i) => <i key={i} className={i + 1 < now ? "past" : i + 1 === now ? "now" : ""} />)}</div>
      <div className="md-legend" aria-hidden="true"><span>{dm(st.start)}</span><span>Hôm nay {todayDm}</span><span>{dm(st.end)}</span></div>
    </div>
  );
}

export function PlanPage() {
  const { plan, setPlan, data, status: st, toast, you, You, today, todayKey, me, Me } = useStore();
  const [editing, setEditing] = useState<Plan | null>(null);
  const [adjust, setAdjust] = useState<string | null>(null);
  const [extraOpen, setExtraOpen] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);
  if (!data) return null;

  const suggestion = suggestPlan(data.months, data.taxonomy, data);

  if (editing) {
    return (
      <div className="page narrow">
        <TopBar />
        <div className="page-head"><h1>{plan ? "Sửa túi tiền" : "Chia tiền vào túi"}</h1></div>
        <PlanWizard initial={editing} onCancel={() => setEditing(null)}
          onDone={(p) => {
            setPlan(p);
            setEditing(null);
            toast({ text: `Chốt kế hoạch rồi nè! Từ giờ mỗi ngày ${me} nhắc ${you} còn tiêu được bao nhiêu.`, mood: "dat-muc-tieu" });
          }} />
      </div>
    );
  }

  if (!plan) {
    return (
      <div className="page narrow">
        <TopBar />
        <div className="page-head"><h1>Túi tiền</h1></div>
        <SampleBanner />
        <div className="card pad-lg stack">
          <MaiSays mood="dat-muc-tieu" size={110}>
            {suggestion
              ? <>{Me} đã xem chi tiêu thật của {you} rồi, nên {me} gợi ý được kế hoạch sát thực tế luôn. {You} chỉ cần chỉnh lại thôi!</>
              : <>Mình lập kế hoạch tháng nha: thu nhập, khoản cố định, để dành, rồi chia phần còn lại cho từng mục. Mỗi ngày {me} sẽ nhắc {you} còn tiêu được bao nhiêu.</>}
          </MaiSays>
          <div className="row-actions">
            {suggestion && (
              <button className="btn btn-primary" onClick={() => setEditing(suggestion)}><Sparkles size={18} aria-hidden="true" /> Gợi ý từ sao kê</button>
            )}
            <button className={`btn ${suggestion ? "btn-secondary" : "btn-primary"}`} onClick={() => setEditing(emptyPlan())}>Tự lập từ đầu</button>
          </div>
        </div>
      </div>
    );
  }

  const fixedTotal = plan.fixed.reduce((a, f) => a + f.amount, 0);
  const extra = st ? plan.extra[st.monthKey] ?? 0 : 0;
  // Khoản cố định gắn với khoản định kỳ: tháng này đã trừ chưa, có vừa đổi giá không.
  const since = st?.start ?? `${todayKey.slice(0, 7)}-01`;
  const paidOn = new Map<string, string>();
  for (const t of data.transactions)
    if (t.recurring_id && t.time.slice(0, 10) >= since && t.time.slice(0, 10) <= todayKey) paidOn.set(t.recurring_id, t.time.slice(0, 10));
  const changed = new Map(recentChanges(data.recurring, today).map((x) => [x.s.id, x.c]));
  const debt = debtSummary(plan, data.recurring, data.transactions);
  // ba túi còn ít nhất (theo tỉ lệ), để nửa phải khối đầu trang trên máy tính
  const lowPockets = (st?.categories ?? []).filter((c) => c.budget > 0)
    .sort((a, b) => (a.budget - a.spent) / a.budget - (b.budget - b.spent) / b.budget).slice(0, 3);

  return (
    <div className="page tx-page">
      <PageTop tone={st && st.leftMonth < 0 ? "over" : "tim"} title="Túi tiền" sub={st ? periodLabel(st) : undefined}
        side={st && st.flexBudget > 0 && (
          <div className="hs">
            <h2 className="hs-title">Đã tiêu <b className="hs-pct num">{pct(st.spentFlex, st.flexBudget)}</b> tiền linh hoạt</h2>
            <div className="hs-bar" aria-hidden="true"><span style={{ width: pct(Math.min(st.spentFlex, st.flexBudget), st.flexBudget) }} /></div>
            <ul className="hs-list" aria-label="Túi sắp hết">
              {lowPockets.map((c) => (
                <li key={c.code}><CategoryIcon code={c.code} />{catName(data.taxonomy, c.code)}<b className="num">{c.spent > c.budget ? `lố ${vndShort(c.spent - c.budget)}` : `còn ${vndShort(c.budget - c.spent)}`}</b></li>
              ))}
            </ul>
          </div>
        )}>
        <div className="field-row">
          <h1 className="field-title">Túi tiền</h1>
          <button className="btn btn-secondary btn-sm" onClick={() => setEditing(plan)}><Pencil size={16} aria-hidden="true" /> Sửa</button>
        </div>
        {st && <>
          <div className="hero-key">
          <div className="hero-label">{st.leftMonth >= 0 ? `Còn để tiêu ${periodLabel(st).toLowerCase()}` : "Đã tiêu lố so với kế hoạch"}</div>
          <BigMoney value={Math.abs(st.leftMonth)} size={64} />
          {st.leftMonth >= 0 && <p className="hero-cap">mỗi ngày khoảng {vnd(st.allowanceToday)}, còn {st.daysLeft} ngày</p>}
          </div>
          <ul className="hero-stats">
            <li><b className="num">{vndShort(st.spentFlex)}</b><span>đã tiêu</span></li>
            <li><b className="num">{vndShort(plan.savings)}</b><span>để dành</span></li>
            <li><b className="num">{st.over.length}</b><span>túi lố</span></li>
          </ul>
          <MonthDays today={today} st={st} />
        </>}
      </PageTop>
      <SampleBanner />

      {/* hai cột cao gần bằng nhau: tiền tháng + khoản cố định | phong bì + làm lại kế hoạch */}
      <div className="plan-cols">
        <div className="stack">
          {st && (
            <section className="card pad-lg" aria-labelledby="pm-h">
              <h2 id="pm-h" style={{ margin: 0 }}>Tiền linh hoạt {st.start.endsWith("-01") ? "tháng" : "kỳ"} này</h2>
              <div className="progress big-progress" style={{ margin: "12px 0" }} aria-hidden="true">
                <span style={{ width: pct(Math.min(st.spentFlex, st.flexBudget), st.flexBudget || 1), background: st.leftMonth < 0 ? "var(--danger)" : undefined }} />
              </div>
              <div className="breakdown">
                <div><span>Thu nhập{plan.irregular ? " (tháng thấp nhất)" : ""}</span><span className="num">{vnd(plan.income)}</span></div>
                {extra > 0 && st && (
                  <div>
                    <span>Thu nhập thêm {st.start.endsWith("-01") ? "tháng" : "kỳ"} này{" "}
                      <button className="link-inline" aria-label="Bỏ khoản thu nhập thêm" onClick={() => {
                        const rest = { ...plan.extra }; delete rest[st.monthKey];
                        setPlan({ ...plan, extra: rest });
                        toast({ text: `Đã bỏ ${vnd(extra)} thu nhập thêm. Mỗi ngày còn lại tính lại theo kế hoạch.` });
                      }}>Bỏ</button>
                    </span>
                    <span className="num">+{vnd(extra)}</span>
                  </div>
                )}
                <div><span>Khoản cố định</span><span className="num">{fixedTotal > 0 ? "−" : ""}{vnd(fixedTotal)}</span></div>
                <div><span>Để dành</span><span className="num">{plan.savings > 0 ? "−" : ""}{vnd(plan.savings)}</span></div>
                <div className="total"><span>Tiêu linh hoạt</span><b className="num">{vnd(st.flexBudget)}</b></div>
                <div><span>Đã tiêu tới hôm nay ({today.getDate()}/{today.getMonth() + 1})</span><span className="num">{vnd(st.spentFlex)}</span></div>
              </div>
              <div className="row-actions" style={{ marginTop: 12 }}>
                <button className="btn btn-secondary btn-sm" onClick={() => setExtraOpen(true)}><Coins size={16} aria-hidden="true" /> Có thêm thu nhập</button>
              </div>
            </section>
          )}
          {st && <ForecastCard />}

          <section className="card" aria-labelledby="pf-h">
            <div className="section-head" style={{ marginTop: 0 }}>
              <h2 id="pf-h">Khoản cố định</h2>
              <span className="num" style={{ fontWeight: 700 }}>{vnd(fixedTotal)}</span>
            </div>
            {plan.fixed.length === 0 ? (
              <p className="text-2" style={{ margin: 0, fontSize: "var(--fs-body)" }}>Chưa có khoản cố định nào.</p>
            ) : (
              <div className="list">
                {plan.fixed.map((f) => (
                  <div key={f.id} className="row">
                    <CategoryIcon code={f.category} />
                    <span className="main-col">
                      <span className="title">{f.name}</span>
                      <span className="sub">
                        <span>{catName(data.taxonomy, f.category)}</span>
                        {f.day ? <span>· ngày {f.day}</span> : null}
                      </span>
                      {f.recurring && changed.get(f.recurring) && <span className="rec-chips"><ChangeChip c={changed.get(f.recurring)!} /></span>}
                    </span>
                    <span className="right-col">
                      <span className="amount num">{vnd(f.amount)}</span>
                      {f.recurring && paidOn.get(f.recurring) && <span className="chip success">Đã trừ {dateShort(paidOn.get(f.recurring)!)}</span>}
                    </span>
                  </div>
                ))}
              </div>
            )}
            {st && st.spentFixed > 0 && <p className="muted" style={{ fontSize: "var(--fs-meta)", margin: "8px 0 0" }}>Tháng này đã trả {vnd(st.spentFixed)} trong các mục cố định.</p>}
          </section>

          {(debt.lines.length > 0 || debt.lent > 0) && (
            <section className="card" aria-labelledby="pd-h">
              <div className="section-head" style={{ marginTop: 0 }}>
                <h2 id="pd-h">Nợ & trả góp</h2>
                {debt.monthly > 0 && <span className="num" style={{ fontWeight: 700 }}>{vnd(debt.monthly)}/tháng</span>}
              </div>
              {debt.lines.length > 0 && <>
                <div className="list">
                  {debt.lines.map((l) => (
                    <div key={l.id} className="row">
                      <CategoryIcon code="tra_no" />
                      <span className="main-col">
                        <span className="title">{l.name}</span>
                        {l.day ? <span className="sub"><span>ngày {l.day} hằng tháng</span></span> : null}
                      </span>
                      <span className="right-col">
                        <span className="amount num">{vnd(l.amount)}</span>
                        {l.recurring && paidOn.get(l.recurring) && <span className="chip success">Đã trừ {dateShort(paidOn.get(l.recurring)!)}</span>}
                      </span>
                    </div>
                  ))}
                </div>
                <p className="text-2" style={{ fontSize: "var(--fs-body)", margin: "12px 0 0" }}>
                  Mỗi tháng trả nợ {vnd(debt.monthly)}{plan.income > 0 && <>, bằng <b>{pct(debt.monthly, plan.income)}</b> thu nhập</>}.
                </p>
              </>}
              {debt.lent > 0 && (
                <p className="text-2" style={{ fontSize: "var(--fs-body)", margin: "8px 0 0" }}>
                  {You} đã cho người khác vay {vnd(debt.lent)}{debt.back > 0 ? `, nhận lại ${vnd(debt.back)}` : ""}
                  {debt.lent > debt.back ? <>, còn ngoài <b>{vnd(debt.lent - debt.back)}</b></> : ", đã nhận lại đủ"}.
                </p>
              )}
              <p className="muted" style={{ fontSize: "var(--fs-meta)", margin: "8px 0 0" }}>
                {Me} chỉ thấy các lần trả trong sao kê, chưa biết tổng còn nợ bao nhiêu.
              </p>
            </section>
          )}
        </div>
        <div className="stack">
          <section aria-labelledby="pc-h">
            <div className="section-head" style={{ marginTop: 0 }}>
              <h2 id="pc-h">Từng phong bì</h2>
              <span className="muted" style={{ fontSize: "var(--fs-meta)" }}>đã chi / hạn mức</span>
            </div>
            <BudgetRows onAdjust={setAdjust} />
            {st && st.allocated !== st.flexBudget && (
              <p className="callout warning" style={{ marginTop: 12 }}>
                {st.allocated < st.flexBudget ? `Còn ${vnd(st.flexBudget - st.allocated)} chưa chia cho mục nào.` : `Các mục đang chia lố ${vnd(st.allocated - st.flexBudget)}.`}{" "}
                <button className="link-inline" onClick={() => setEditing(plan)}>Chia lại</button>
              </p>
            )}
          </section>

          <section className="card" aria-labelledby="po-h">
            <h2 id="po-h" style={{ fontSize: "var(--fs-body)", margin: "0 0 8px" }}>Làm lại kế hoạch</h2>
            <p className="text-2" style={{ fontSize: "var(--fs-body)", margin: "0 0 12px" }}>
              Kế hoạch áp dụng cho mọi tháng. Tháng nào có thêm thu nhập thì {you} bấm “Có thêm thu nhập”, không cần sửa cả kế hoạch.
            </p>
            <div className="row-actions wrap">
              {suggestion && <button className="btn btn-secondary btn-sm" onClick={() => setEditing({ ...suggestion, extra: plan.extra })}><RotateCcw size={16} aria-hidden="true" /> Gợi ý lại từ sao kê</button>}
              <button className="btn btn-danger btn-sm" onClick={() => setConfirmDel(true)}><Trash2 size={16} aria-hidden="true" /> Xoá kế hoạch</button>
            </div>
          </section>
        </div>
      </div>

      <Sheet open={adjust !== null} onClose={() => setAdjust(null)} title="Điều chỉnh kế hoạch">
        {adjust && <OverOptions category={adjust} onDone={() => setAdjust(null)} />}
      </Sheet>
      <Sheet open={extraOpen} onClose={() => setExtraOpen(false)} title="Có thêm thu nhập">
        <ExtraIncome onDone={() => setExtraOpen(false)} />
      </Sheet>
      <Sheet open={confirmDel} onClose={() => setConfirmDel(false)} title="Xoá kế hoạch?">
        <p style={{ margin: 0 }}>{Me} sẽ thôi nhắc “hôm nay còn tiêu được bao nhiêu”. Các khoản {you} đã ghi vẫn giữ nguyên.</p>
        <div className="row-actions">
          <button className="btn btn-secondary" onClick={() => setConfirmDel(false)}>Thôi, giữ lại</button>
          <button className="btn btn-danger" style={{ marginLeft: "auto" }} onClick={() => { setConfirmDel(false); setPlan(null); toast({ text: "Đã xoá kế hoạch." }); }}>Xoá kế hoạch</button>
        </div>
      </Sheet>
    </div>
  );
}
