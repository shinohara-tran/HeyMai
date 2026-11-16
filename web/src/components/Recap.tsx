/* Tổng kết tháng: tháng vừa rồi tiêu bao nhiêu, bao nhiêu ngày nở hoa, túi nào lố, tháng sau chỉnh gì.
   Kèm ảnh tổng kết để lưu / chia sẻ, mặc định giấu số tiền (chỉ để phần trăm và số ngày). */
import { Download, Share2 } from "lucide-react";
import { useMemo, useState } from "react";
import { UNKNOWN } from "../categories";
import { pct, pctValue, vnd, vndShort } from "../format";
import { applyRecap, dayBloom, planStatus } from "../planMath";
import { useStore } from "../store";
import type { MonthSummary, RecurringSeries } from "../types";
import { catName } from "./Tx";
import { MaiSays, Mascot } from "./ui";

interface RecapData {
  month: MonthSummary;
  prev: MonthSummary | null;
  top: [string, number][];
  bloom: number;
  over: number;
  tracked: number;          // số ngày có kế hoạch trong tháng
  flexBudget: number | null;
  flexSpent: number | null;
  overCats: { code: string; spent: number; budget: number }[];
  cats: { code: string; spent: number; budget: number }[];   // mọi túi của tháng: túi dư nhường tiền cho túi lố khi áp gợi ý
}

function useRecap(month: string): RecapData | null {
  const { data, months, plan, checkinDays, today } = useStore();
  return useMemo(() => {
    const i = months.findIndex((m) => m.month === month);
    if (!data || i < 0) return null;
    const m = months[i];
    const top = Object.entries(m.by_category).slice(0, 3);
    let bloom = 0, over = 0, tracked = 0, flexBudget: number | null = null, flexSpent: number | null = null;
    let overCats: RecapData["overCats"] = [], cats: RecapData["cats"] = [];
    if (plan) {
      const [y, mo] = month.split("-").map(Number);
      const last = new Date(y, mo, 0, 23, 59);
      const end = last < today ? last : today;
      const checkins = new Set(checkinDays);
      const active = new Set(data.transactions.map((t) => t.time.slice(0, 10)));
      for (let d = 1; d <= end.getDate(); d++) {
        const st = dayBloom(plan, data.transactions, data.taxonomy, new Date(y, mo - 1, d, 12), today, checkins, active, plan.createdAt ?? null);
        if (st.state === "bloom") bloom++;
        if (st.state === "over") over++;
        if (!plan.createdAt || st.key >= plan.createdAt) tracked++;
      }
      const st = planStatus(plan, data.transactions, data.taxonomy, end);
      flexBudget = st.flexBudget;
      flexSpent = st.spentFlex;
      cats = st.categories.map((c) => ({ code: c.code, spent: c.spent, budget: c.budget }));
      overCats = cats.filter((c) => c.budget > 0 && c.spent > c.budget);
    }
    return { month: m, prev: i > 0 ? months[i - 1] : null, top, bloom, over, tracked, flexBudget, flexSpent, overCats, cats };
  }, [data, months, plan, checkinDays, today, month]);
}

/* ------------------------------------------------------------------ Mai kể chuyện */

/** Tối đa 3 câu Mai để ý thấy trong tháng (chưa kể "hay tiêu vào thứ mấy": một tháng chỉ 4–5 ngày mỗi thứ, toàn nhiễu). Chỉ dùng số có thật trong dữ liệu, không câu nào thì trả mảng rỗng. */
export function maiStories(m: MonthSummary, prev: MonthSummary | null, recurring: RecurringSeries[] | undefined,
  names: (code: string) => string): string[] {
  const out: string[] = [];
  if (prev && !prev.partial && !m.partial) {
    // danh mục đổi nhiều nhất so với tháng trước: lệch từ 100k và từ 20%
    let best: { code: string; diff: number; ratio: number } | null = null;
    for (const code of new Set([...Object.keys(m.by_category), ...Object.keys(prev.by_category)])) {
      const was = prev.by_category[code] ?? 0, diff = (m.by_category[code] ?? 0) - was;
      if (UNKNOWN.has(code) || was <= 0 || Math.abs(diff) < 100_000 || Math.abs(diff) / was < 0.2) continue;
      if (!best || Math.abs(diff) > Math.abs(best.diff)) best = { code, diff, ratio: Math.abs(diff) / was };
    }
    if (best) {
      const name = names(best.code), d = vndShort(Math.abs(best.diff));
      if (best.diff < 0 && best.ratio === 1) out.push(`Tháng này không có khoản ${name} nào (tháng trước ${d}).`);
      else if (best.diff > 0 && best.ratio >= 1) out.push(`${name} gấp ${new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 1 }).format(best.ratio + 1)} lần tháng trước (+${d}).`);
      else out.push(`${name} ${best.diff > 0 ? "tăng" : "giảm"} ${pctValue(best.ratio, 0)} so với tháng trước (${best.diff > 0 ? "+" : "−"}${d}).`);
    }
  }
  for (const s of recurring ?? []) {
    const c = s.changes.find((x) => x.date.slice(0, 7) === m.month);
    if (!c || s.direction !== "debit") continue;
    const year = Math.abs(c.new - c.old) * Math.round(365 / s.period_days);
    out.push(c.up
      ? `${s.name} tăng từ ${vndShort(c.old)} lên ${vndShort(c.new)}, cả năm tốn thêm ${vndShort(year)}.`
      : `${s.name} giảm từ ${vndShort(c.old)} xuống ${vndShort(c.new)}, cả năm đỡ được ${vndShort(year)}.`);
    break;
  }
  if (m.spending > 0 && m.unknown_amount / m.spending >= 0.2)
    out.push(`Còn ${pct(m.unknown_amount, m.spending)} tiền chi chưa rõ đi đâu. Dạy Mai vài người nhận là tháng sau rõ hơn nhiều.`);
  return out.slice(0, 3);
}

/* ------------------------------------------------------------------ ảnh tổng kết */

async function drawCard(r: RecapData, names: (c: string) => string, hide: boolean, who: string): Promise<Blob | null> {
  await Promise.all([
    document.fonts.load('800 160px "Baloo 2 Variable"'), document.fonts.load('700 40px "SN Pro Variable"'),
    document.fonts.load('500 32px "SN Pro Variable"'),
  ]).catch(() => undefined);
  const W = 1080, H = 1350, c = document.createElement("canvas");
  c.width = W; c.height = H;
  const g = c.getContext("2d");
  if (!g) return null;
  const ink = "#251C3B", sub = "#4A3A12";
  g.fillStyle = "#FFF7E7"; g.fillRect(0, 0, W, H);
  const grad = g.createLinearGradient(0, 0, W * 0.3, 640);
  grad.addColorStop(0, "#FFE27A"); grad.addColorStop(0.55, "#FFD13F"); grad.addColorStop(1, "#FFC52E");
  g.fillStyle = grad; g.beginPath(); g.roundRect(0, 0, W, 640, [0, 0, 64, 64]); g.fill();

  const [y, mo] = r.month.month.split("-");
  g.fillStyle = ink; g.font = '800 64px "Baloo 2 Variable"'; g.fillText("HeyMai", 80, 120);
  g.fillStyle = sub; g.font = '700 36px "SN Pro Variable"'; g.fillText(`Tổng kết tháng ${Number(mo)}/${y} của ${who}`, 80, 196);
  g.font = '700 34px "SN Pro Variable"';
  const delta = r.prev && !r.prev.partial && !r.month.partial && r.prev.spending > 0 ? (r.month.spending - r.prev.spending) / r.prev.spending : null;
  g.fillText(hide ? "Chi tiêu so với tháng trước" : "Đã chi", 80, 300);
  g.fillStyle = ink; g.font = '800 170px "Baloo 2 Variable"';
  const big = hide ? (delta === null ? "—" : `${delta <= 0 ? "−" : "+"}${Math.round(Math.abs(delta) * 100)}%`) : vndShort(r.month.spending);
  g.fillText(big, 72, 470);
  g.fillStyle = sub; g.font = '600 32px "SN Pro Variable"';
  if (!hide && delta !== null) g.fillText(`${delta <= 0 ? "Giảm" : "Tăng"} ${pctValue(Math.abs(delta))} so với tháng trước`, 80, 540);
  if (r.tracked > 0) g.fillText(`${r.bloom}/${r.tracked} ngày tiêu trong mức`, 80, hide ? 540 : 590);

  g.fillStyle = ink; g.font = '800 40px "SN Pro Variable"'; g.fillText("Tiền đi đâu nhiều nhất", 80, 750);
  const max = r.top[0]?.[1] ?? 1;
  r.top.forEach(([code, v], k) => {
    const top = 810 + k * 150;
    g.fillStyle = ink; g.font = '700 36px "SN Pro Variable"'; g.fillText(names(code), 80, top + 40);
    g.textAlign = "right"; g.font = '800 48px "Baloo 2 Variable"';
    g.fillText(hide ? pct(v, r.month.spending) : vndShort(v), W - 80, top + 44); g.textAlign = "left";
    g.fillStyle = "#F0E5CF"; g.beginPath(); g.roundRect(80, top + 70, W - 160, 22, 11); g.fill();
    g.fillStyle = ["#251C3B", "#6D4BE5", "#FF8FB3"][k]; g.beginPath(); g.roundRect(80, top + 70, Math.max(22, (W - 160) * (v / max)), 22, 11); g.fill();
  });
  g.fillStyle = "#6B6478"; g.font = '600 30px "SN Pro Variable"'; g.fillText("Tiền đi đâu, Mai kể nghe.", 80, H - 80);
  return new Promise((ok) => c.toBlob((b) => ok(b), "image/png"));
}

/* ------------------------------------------------------------------ nội dung tổng kết */

export function MonthRecap({ month }: { month: string }) {
  const { data, you, You, name, navigate, me, plan, setPlan, toast } = useStore();
  const r = useRecap(month);
  const [hide, setHide] = useState(true);
  const [busy, setBusy] = useState(false);
  if (!r || !data) return <p className="text-2" style={{ margin: 0 }}>Tháng này chưa có số liệu để tổng kết.</p>;
  const names = (c: string) => catName(data.taxonomy, c);
  const m = r.month;
  const comparable = r.prev && !r.prev.partial && !m.partial && r.prev.spending > 0;
  const under = r.flexBudget !== null && r.flexSpent !== null && r.flexSpent <= r.flexBudget;
  const stories = maiStories(m, r.prev, data.recurring, names);

  let say: string;
  if (r.flexBudget === null) say = `Tháng ${Number(m.month.slice(5))} ${you} chi ${vnd(m.spending)}. Lập kế hoạch để tháng sau ${me} đếm cả số ngày tiêu trong mức nha.`;
  else if (under) say = `Tháng này ${you} tiêu linh hoạt ${vnd(r.flexSpent!)}, trong kế hoạch ${vnd(r.flexBudget)}. Giữ được ${r.bloom} ngày nở hoa, giỏi ghê!`;
  else say = `Tháng này lố kế hoạch ${vnd(r.flexSpent! - r.flexBudget)}. Không sao, mình chỉnh túi tiền cho tháng sau sát hơn là được.`;

  const save = async (share: boolean) => {
    setBusy(true);
    const blob = await drawCard(r, names, hide, name ? `${you} ${name}` : you);
    setBusy(false);
    if (!blob) return;
    const file = new File([blob], `heymai-thang-${m.month}.png`, { type: "image/png" });
    if (share && navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title: "Tổng kết tháng với HeyMai" }).catch(() => undefined);
      return;
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = file.name; a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="recap">
      <MaiSays mood={under ? "like" : "huong-dan"} size={76} scene={under ? "canh-tung-giay" : undefined}>{say}</MaiSays>
      {stories.length > 0 && (
        <div>
          <h3 className="mini-h">Mai để ý thấy</h3>
          {stories.map((s) => <p key={s} className="story-bubble">{s}</p>)}
        </div>
      )}
      <dl className="kv">
        <dt>Tổng chi tiêu</dt><dd className="num">{vnd(m.spending)}</dd>
        {comparable && <><dt>So với tháng trước</dt><dd className="num">{m.spending <= r.prev!.spending ? "giảm" : "tăng"} {pctValue(Math.abs(m.spending - r.prev!.spending) / r.prev!.spending)}</dd></>}
        <dt>Tiền vào · để dành</dt><dd className="num">{vndShort(m.income)} · {vndShort(m.saved)}</dd>
        {r.tracked > 0 && <><dt>Ngày tiêu trong mức</dt><dd className="num">{r.bloom}/{r.tracked} ngày{r.over ? ` · ${r.over} ngày rơi cánh` : ""}</dd></>}
      </dl>
      <div>
        <h3 className="mini-h">Tiền đi đâu nhiều nhất</h3>
        <ul className="seg-legend recap-top">
          {r.top.map(([code, v]) => <li key={code}><span>{names(code)}</span><b className="num">{vndShort(v)}</b></li>)}
        </ul>
      </div>
      {r.overCats.length > 0 && (
        <div className="recap-next">
          <h3 className="mini-h">Tháng sau thử chỉnh</h3>
          {r.overCats.slice(0, 3).map((c) => (
            <p key={c.code} className="hint-line">
              {names(c.code)}: kế hoạch {vndShort(c.budget)}, thực tế {vndShort(c.spent)}. Nâng túi này lên khoảng {vndShort(Math.ceil(c.spent / 50_000) * 50_000)} hoặc bớt một chút ở túi khác.
            </p>
          ))}
          <div className="row-actions">
            {plan && (
              <button className="btn btn-primary btn-sm" onClick={() => {
                const { plan: next, changes } = applyRecap(plan, r.cats);
                if (!changes.length) { toast({ text: `Không còn túi nào dư để nhường, ${you} sửa tay giúp ${me} nha.` }); return; }
                setPlan(next);
                toast({ text: `Đã chỉnh: ${changes.map((c) => `${names(c.code)} ${vndShort(c.from)} → ${vndShort(c.to)}`).join(", ")}.`, mood: "dat-muc-tieu" });
              }}>Áp gợi ý vào túi tiền</button>
            )}
            <button className="btn btn-secondary btn-sm" onClick={() => navigate("ke-hoach")}>Sửa túi tiền</button>
          </div>
        </div>
      )}
      <label className="settings-row recap-hide">
        {hide && <Mascot mood="che-mat" size={44} decorative />}
        <span><span className="t">Giấu số tiền trong ảnh</span><br /><span className="d">Ảnh chỉ còn phần trăm và số ngày. {You} tắt nếu muốn giữ ảnh cho riêng mình.</span></span>
        <span className="switch"><input type="checkbox" role="switch" checked={hide} onChange={(e) => setHide(e.target.checked)} /><span /></span>
      </label>
      <div className="row-actions">
        <button className="btn btn-secondary" style={{ flex: 1 }} disabled={busy} onClick={() => save(false)}><Download size={18} aria-hidden="true" /> Lưu ảnh</button>
        {"share" in navigator && <button className="btn btn-primary" style={{ flex: 1 }} disabled={busy} onClick={() => save(true)}><Share2 size={18} aria-hidden="true" /> Chia sẻ</button>}
      </div>
    </div>
  );
}
