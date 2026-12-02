import { isoDay, monthKeyOf, roundTo } from "./format";
import type { Category, FixedItem, MonthSummary, Plan, RecurringSeries, Transaction } from "./types";

const UNKNOWN_OUT = "chua_ro_chi";
const FIXED_CANDIDATES = ["nha_o", "tra_no", "bao_hiem", "hoa_don"];

export const spendingCategories = (tax: Category[]) =>
  tax.filter((c) => c.group === "chi_tieu" && c.code !== UNKNOWN_OUT);

/* ------------------------------------------------------------------ khoản cố định */

/** Danh mục cố định CẢ danh mục: khoản cố định người dùng tự thêm, không gắn với khoản định kỳ nào. */
export const wideFixedCategories = (plan: Pick<Plan, "fixed">) =>
  new Set(plan.fixed.filter((f) => !f.recurring).map((f) => f.category));

/** Mã các khoản định kỳ đã đưa vào kế hoạch: chỉ đúng giao dịch của khoản đó là cố định. */
export const fixedSeriesIds = (plan: Pick<Plan, "fixed">) =>
  new Set(plan.fixed.map((f) => f.recurring).filter((x): x is string => !!x));

/** Giao dịch này có thuộc phần cố định của kế hoạch không.
 *  Netflix nằm trong Giải trí: thêm Netflix làm khoản cố định thì chỉ Netflix là cố định, vé CGV vẫn tính linh hoạt. */
export const isFixedTx = (t: Pick<Transaction, "category" | "recurring_id">, wide: Set<string>, series: Set<string>) =>
  (!!t.recurring_id && series.has(t.recurring_id)) || wide.has(t.category);

/** Khoản định kỳ nên gợi ý làm khoản cố định: tiền ra, còn hoạt động, có danh mục chi rõ ràng (không tính để dành). */
export const fixedCandidates = (recurring: RecurringSeries[] | undefined, tax: Category[]) => {
  const codes = new Set(spendingCategories(tax).map((c) => c.code));
  return (recurring ?? []).filter((s) => s.active && s.direction === "debit" && s.kind !== "saving" && codes.has(s.category));
};

/** Khoản cố định lấy từ một khoản định kỳ. Khoản biến động (điện, nước) làm tròn lên 10.000đ cho dư dả. */
export const fixedFromSeries = (s: RecurringSeries): FixedItem => ({
  id: `co-dinh-${s.id}`,
  name: s.name,
  amount: s.pattern === "variable" ? Math.ceil(s.monthly_amount / 10_000) * 10_000 : s.monthly_amount,
  category: s.category,
  day: s.typical_day,
  recurring: s.id,
});

export interface CategoryStatus { code: string; budget: number; spent: number; left: number; over: boolean }

/** Một túi trong con số "hôm nay còn tiêu được". ``code`` = "khac" là phần chưa chia vào túi nào
 *  (thu nhập linh hoạt chưa chia, danh mục chưa có hạn mức, khoản chưa rõ). */
export interface TodayPocket { code: string; share: number; spentToday: number; left: number }
export const OTHER_POCKET = "khac";

/* ------------------------------------------------------------------ kỳ tính tiền: tháng hoặc kỳ lương */

export interface PlanPeriod { key: string; start: string; end: string; days: number; daysLeft: number }
const atNoon = (y: number, m: number, d: number) => new Date(y, m, d, 12);

/** Kỳ tính tiền chứa ``today``. Mặc định là tháng dương lịch. Bật "tính theo kỳ lương" thì kỳ chạy từ ngày nhận lương
 *  tới hôm trước ngày nhận lương tháng sau (lương ngày 31 mà tháng chỉ có 30 ngày thì lấy ngày cuối tháng).
 *  ``key`` là tháng của ngày đầu kỳ: "thu nhập thêm" của kỳ lưu theo khoá này. */
export function planPeriod(plan: Pick<Plan, "payday" | "byPayday">, today: Date): PlanPeriod {
  const p = plan.byPayday && plan.payday && plan.payday > 1 ? plan.payday : 1;
  const startIn = (y: number, m: number) => atNoon(y, m, Math.min(p, new Date(y, m + 1, 0).getDate()));
  let start = startIn(today.getFullYear(), today.getMonth());
  if (today.getDate() < start.getDate()) start = startIn(today.getFullYear(), today.getMonth() - 1);
  const next = startIn(start.getFullYear(), start.getMonth() + 1);
  const end = atNoon(next.getFullYear(), next.getMonth(), next.getDate() - 1);
  const dayNo = (d: Date) => Math.round(atNoon(d.getFullYear(), d.getMonth(), d.getDate()).getTime() / 86_400_000);
  return { key: monthKeyOf(start), start: isoDay(start), end: isoDay(end), days: dayNo(end) - dayNo(start) + 1, daysLeft: dayNo(end) - dayNo(today) + 1 };
}

/** "Tháng 11/2026" hoặc "Kỳ 10/11 – 9/12" khi tính theo kỳ lương. */
export const periodLabel = (st: Pick<PlanStatus, "monthKey" | "start" | "end">) => {
  if (st.start.endsWith("-01")) { const [y, m] = st.monthKey.split("-"); return `Tháng ${Number(m)}/${y}`; }
  const dm = (iso: string) => `${Number(iso.slice(8))}/${Number(iso.slice(5, 7))}`;
  return `Kỳ ${dm(st.start)} – ${dm(st.end)}`;
};

export interface PlanStatus {
  monthKey: string;         // khoá của kỳ (tháng của ngày đầu kỳ)
  start: string;            // ngày đầu kỳ "2026-11-10"
  end: string;              // ngày cuối kỳ
  income: number;           // gồm cả thu nhập thêm của tháng này
  fixedTotal: number;
  flexBudget: number;       // tiền chi linh hoạt cả tháng = thu nhập − cố định − để dành
  allocated: number;        // tổng hạn mức đã chia cho các danh mục
  spentFlex: number;
  spentFixed: number;
  spentUnknown: number;
  spentTodayFlex: number;
  daysLeft: number;         // tính cả hôm nay
  leftMonth: number;        // tiền chi linh hoạt còn lại của tháng (âm = đã vượt cả tháng)
  allowanceToday: number;   // hôm nay được tiêu bao nhiêu (tính từ đầu ngày)
  remainingToday: number;   // còn được tiêu hôm nay (âm = đã vượt)
  fromTomorrow: number;     // nếu hôm nay dừng ở đây thì từ mai mỗi ngày được tiêu bao nhiêu
  todayCount: number;       // số khoản chi hôm nay
  categories: CategoryStatus[];
  over: CategoryStatus[];   // danh mục vượt hạn mức (không tính "chưa rõ")
  /** Mức hôm nay chia theo túi: tổng ``share`` đúng bằng ``allowanceToday``, tổng ``left`` đúng bằng phần còn lại hôm nay. */
  pockets: TodayPocket[];
}

/** Tiền vào được dạy là "Thu nhập phụ" / "Nhận từ người khác" thì hỏi có cộng vào tiền tiêu không.
    Lương không hỏi (đã nằm trong thu nhập kế hoạch), hoàn tiền / tự chuyển cũng không. */
const EXTRA_IN = new Set(["thu_nhap_phu", "nhan_tu_nguoi_khac"]);

/** Phần tiền vào của tháng kế hoạch (tới hôm nay) trong các khoản vừa dạy vào ``code``; 0 thì không cần hỏi.
    shortcut: chỉ hỏi lúc dạy; lần sau cùng người gửi tự xếp đúng mục nên không hỏi lại, khi đó dùng "Có thêm thu nhập". */
export function incomeToAsk(items: Transaction[], code: string, st: Pick<PlanStatus, "start"> | null, todayKey: string): number {
  if (!st || !EXTRA_IN.has(code)) return 0;
  return items.reduce((s, t) => s + (t.direction === "credit" && t.time.slice(0, 10) >= st.start && t.time.slice(0, 10) <= todayKey ? t.amount : 0), 0);
}

/** Tình hình kế hoạch tháng hiện tại, tính từ giao dịch thật (sao kê + ghi tay). */
export function planStatus(plan: Plan, transactions: Transaction[], tax: Category[], today: Date): PlanStatus {
  const period = planPeriod(plan, today);
  const monthKey = period.key;
  const todayKey = isoDay(today);
  const inPeriod = (t: Transaction) => t.time.slice(0, 10) >= period.start && t.time.slice(0, 10) <= todayKey;
  const group = new Map(tax.map((c) => [c.code, c.group]));
  const fixedCats = wideFixedCategories(plan);
  const fixedSeries = fixedSeriesIds(plan);
  // Tiền vào ghi tay trong tháng (thưởng, bán đồ, người nhà gửi…) cộng thêm vào tiền tiêu được. Không tính "Lương":
  // lương đã nằm trong thu nhập của kế hoạch. Tiền vào hôm nay dùng được ngay hôm nay, không chia cho các ngày còn lại.
  let manualIn = 0, manualInToday = 0;
  for (const t of transactions) {
    if (t.source !== "MANUAL" || t.direction !== "credit" || t.category === "luong" || group.get(t.category) !== "tien_vao") continue;
    if (!inPeriod(t)) continue;
    manualIn += t.amount;
    if (t.time.startsWith(todayKey)) manualInToday += t.amount;
  }
  const income = plan.income + (plan.extra[monthKey] ?? 0) + manualIn;
  const fixedTotal = plan.fixed.reduce((a, f) => a + f.amount, 0);
  const flexBudget = income - fixedTotal - plan.savings;

  const byCat: Record<string, number> = {};
  const byCatToday: Record<string, number> = {};
  let spentFlex = 0, spentFixed = 0, spentUnknown = 0, spentTodayFlex = 0, todayCount = 0;
  for (const t of transactions) {
    // chỉ tính tới hết hôm nay (dữ liệu mẫu có cả những ngày "sau hôm nay")
    if (!inPeriod(t)) continue;
    if (t.direction !== "debit" || group.get(t.category) !== "chi_tieu") continue;
    if (isFixedTx(t, fixedCats, fixedSeries)) { spentFixed += t.amount; continue; }
    spentFlex += t.amount;
    if (t.category === UNKNOWN_OUT) spentUnknown += t.amount;
    byCat[t.category] = (byCat[t.category] ?? 0) + t.amount;
    if (t.time.startsWith(todayKey)) { spentTodayFlex += t.amount; todayCount++; byCatToday[t.category] = (byCatToday[t.category] ?? 0) + t.amount; }
  }

  const daysLeft = period.daysLeft;
  // làm tròn xuống 1.000đ: con số gọn và hơi dè dặt một chút
  const floor1k = (n: number) => Math.max(0, Math.floor(n / 1000) * 1000);
  const allowanceToday = floor1k((flexBudget - manualInToday - (spentFlex - spentTodayFlex)) / daysLeft + manualInToday);
  const codes = new Set([...Object.keys(plan.budgets), ...Object.keys(byCat)]);
  const categories: CategoryStatus[] = [...codes]
    .filter((c) => c !== UNKNOWN_OUT && !fixedCats.has(c))
    .map((code) => {
      const budget = plan.budgets[code] ?? 0;
      const spent = byCat[code] ?? 0;
      return { code, budget, spent, left: budget - spent, over: spent > budget };
    })
    .sort((a, b) => b.budget - a.budget || b.spent - a.spent);

  const pockets = splitToday(categories, byCat, byCatToday, flexBudget, spentFlex, spentTodayFlex, daysLeft, allowanceToday);

  return {
    monthKey, start: period.start, end: period.end, income, fixedTotal, flexBudget,
    allocated: Object.values(plan.budgets).reduce((a, b) => a + b, 0),
    spentFlex, spentFixed, spentUnknown, spentTodayFlex, daysLeft,
    leftMonth: flexBudget - spentFlex,
    allowanceToday, remainingToday: allowanceToday - spentTodayFlex,
    fromTomorrow: daysLeft > 1 ? floor1k((flexBudget - spentFlex) / (daysLeft - 1)) : 0,
    todayCount,
    categories, over: categories.filter((c) => c.over && c.spent > 0),
    pockets,
  };
}

/** Giữ tỉ lệ giữa các phần dương, phần âm (túi đã lố) về 0, sao cho tổng đúng bằng ``total``.
 *  Túi lố tháng / lố hôm nay được bù bằng cách bớt đều các túi còn dư. */
function absorb(values: number[], total: number): number[] {
  const pos = values.map((v) => Math.max(0, v));
  const sum = pos.reduce((a, b) => a + b, 0);
  return total <= 0 || sum <= 0 ? values.map(() => 0) : pos.map((v) => (v * total) / sum);
}

/** Làm tròn từng phần xuống 1.000đ, phần lẻ dồn vào phần lớn nhất để tổng đúng bằng ``target``. */
function round1k(values: number[], target: number): number[] {
  const out = values.map((v) => Math.max(0, Math.floor(v / 1000) * 1000));
  if (!out.length) return out;
  const big = values.indexOf(Math.max(...values));
  out[big] = Math.max(0, out[big] + target - out.reduce((a, b) => a + b, 0));
  return out;
}

/** "Hôm nay còn tiêu được" chia theo túi: cùng một nguồn số với ``allowanceToday``, không tính hai lần. */
function splitToday(categories: CategoryStatus[], byCat: Record<string, number>, byCatToday: Record<string, number>,
                    flexBudget: number, spentFlex: number, spentTodayFlex: number, daysLeft: number, allowance: number): TodayPocket[] {
  const before = (code: string) => (byCat[code] ?? 0) - (byCatToday[code] ?? 0);
  const budgeted = categories.filter((c) => c.budget > 0);
  const rows = budgeted.map((c) => ({ code: c.code, left: c.budget - before(c.code), today: byCatToday[c.code] ?? 0 }));
  const otherBudget = flexBudget - budgeted.reduce((a, c) => a + c.budget, 0);
  const otherBefore = spentFlex - spentTodayFlex - budgeted.reduce((a, c) => a + before(c.code), 0);
  const otherToday = spentTodayFlex - rows.reduce((a, r) => a + r.today, 0);
  rows.push({ code: OTHER_POCKET, left: otherBudget - otherBefore, today: otherToday });

  const pool = flexBudget - (spentFlex - spentTodayFlex);
  const shares = round1k(absorb(rows.map((r) => r.left), pool).map((v) => v / Math.max(1, daysLeft)), allowance);
  // Mỗi túi giữ phần của riêng nó: túi nào lố thì âm, túi khác không bị kéo về 0. Tổng vẫn đúng bằng phần còn lại hôm nay.
  const lefts = shares.map((sh, i) => Math.round((sh - rows[i].today) / 1000) * 1000);
  const big = shares.indexOf(Math.max(...shares));
  if (big >= 0) lefts[big] += Math.round((allowance - spentTodayFlex) / 1000) * 1000 - lefts.reduce((a, b) => a + b, 0);
  return rows
    .map((r, i) => ({ code: r.code, share: shares[i], spentToday: r.today, left: lefts[i] }))
    .filter((p) => p.share > 0 || p.spentToday > 0)
    .sort((a, b) => (a.code === OTHER_POCKET ? 1 : b.code === OTHER_POCKET ? -1 : b.share - a.share));
}

/* ------------------------------------------------------------------ gợi ý kế hoạch */

const WEIGHTS: Record<string, number> = {
  an_uong: 30, nhu_yeu_pham: 15, di_chuyen: 10, mua_sam: 10, giai_tri: 10,
  suc_khoe: 6, hoc_tap: 6, chuyen_nguoi_khac: 5, cho_di: 3,
};

/** Chia tiền chi linh hoạt cho các danh mục theo tỉ lệ gợi ý, làm tròn 10.000đ, chia vừa hết. */
export function defaultBudgets(flex: number, cats: string[]): Record<string, number> {
  if (flex <= 0 || cats.length === 0) return Object.fromEntries(cats.map((c) => [c, 0]));
  const w = cats.map((c) => WEIGHTS[c] ?? 5);
  const total = w.reduce((a, b) => a + b, 0);
  const out: Record<string, number> = {};
  cats.forEach((c, i) => { out[c] = Math.floor((flex * w[i]) / total / 10_000) * 10_000; });
  const rest = flex - Object.values(out).reduce((a, b) => a + b, 0);
  const biggest = cats[w.indexOf(Math.max(...w))];
  out[biggest] += rest;
  return out;
}

/** Kế hoạch gợi ý từ sao kê: trung bình 3 tháng đủ gần nhất, thu nhập lấy tháng thấp nhất.
 *
 *  Có danh sách khoản định kỳ (``found``) thì khoản cố định lấy từ đó: đúng từng khoản (Netflix, tiền nhà…),
 *  có ngày trừ tiền, và hạn mức linh hoạt của từng danh mục trừ đi phần đã thành cố định.
 *  Danh mục "hay cố định" (nhà, trả góp, bảo hiểm, hoá đơn) mà không tìm thấy khoản định kỳ nào
 *  thì vẫn lấy trung bình cả danh mục như trước. */
export function suggestPlan(months: MonthSummary[], tax: Category[],
                            found?: { transactions: Transaction[]; recurring?: RecurringSeries[] }): Plan | null {
  const full = months.filter((m) => !m.partial).slice(-3);
  if (full.length === 0) return null;
  const avg = (f: (m: MonthSummary) => number) => full.reduce((a, m) => a + f(m), 0) / full.length;
  const incomes = full.map((m) => m.income);
  const minIncome = Math.min(...incomes);
  const maxIncome = Math.max(...incomes);
  const names = new Map(tax.map((c) => [c.code, c.name]));

  const series = fixedCandidates(found?.recurring, tax);
  const covered = new Set(series.map((s) => s.category));
  const wide = FIXED_CANDIDATES
    .filter((code) => !covered.has(code))
    .map((code) => ({ code, amount: roundTo(avg((m) => m.by_category[code] ?? 0), 10_000) }))
    .filter((x) => x.amount > 0)
    .map((x): FixedItem => ({ id: `co-dinh-${x.code}`, name: names.get(x.code) ?? x.code, amount: x.amount, category: x.code, day: null }));
  const fixed = [...series.map(fixedFromSeries), ...wide];
  const wideCats = new Set(wide.map((f) => f.category));

  // Phần chi của các khoản định kỳ trong những tháng đang lấy trung bình: không tính lại vào hạn mức linh hoạt.
  const ids = new Set(series.map((s) => s.id));
  const monthKeys = new Set(full.map((m) => m.month));
  const inSeries: Record<string, number> = {};
  for (const t of found?.transactions ?? []) {
    if (t.direction === "debit" && t.recurring_id && ids.has(t.recurring_id) && monthKeys.has(t.time.slice(0, 7)))
      inSeries[t.category] = (inSeries[t.category] ?? 0) + t.amount;
  }

  const budgets: Record<string, number> = {};
  for (const c of spendingCategories(tax)) {
    if (wideCats.has(c.code)) continue;
    const a = avg((m) => m.by_category[c.code] ?? 0) - (inSeries[c.code] ?? 0) / full.length;
    if (a >= 20_000) budgets[c.code] = Math.max(50_000, roundTo(a, 50_000));
  }

  const active = (found?.recurring ?? []).filter((s) => s.active);
  const salary = active.filter((s) => s.kind === "income" && s.period === "monthly")
    .sort((a, b) => b.monthly_amount - a.monthly_amount)[0];
  const saving = active.filter((s) => s.kind === "saving").reduce((a, s) => a + s.monthly_amount, 0);
  return {
    income: roundTo(minIncome, 100_000),
    payday: salary?.typical_day ?? null,
    irregular: maxIncome > 0 && (maxIncome - minIncome) / maxIncome > 0.15,
    fixed,
    savings: saving > 0 ? saving : roundTo(avg((m) => m.saved), 50_000),
    budgets,
    extra: {},
    createdFrom: "statement",
  };
}

/** Khoản cố định điền sẵn khi lập kế hoạch từ đầu, số theo mức sinh viên ở trọ thành phố.
 *  Người dùng chỉ việc sửa số hoặc bấm bỏ, khỏi bấm thêm từng khoản (góp ý của người dùng thử). */
export const STARTER_FIXED: FixedItem[] = [
  { id: "goi-y-nha", name: "Tiền nhà", amount: 2_500_000, category: "nha_o", day: null },
  { id: "goi-y-dien", name: "Tiền điện", amount: 300_000, category: "hoa_don", day: null },
  { id: "goi-y-nuoc", name: "Tiền nước", amount: 100_000, category: "hoa_don", day: null },
  { id: "goi-y-mang", name: "Mạng, 4G", amount: 100_000, category: "hoa_don", day: null },
  { id: "goi-y-xe", name: "Gửi xe", amount: 100_000, category: "di_chuyen", day: null },
];

export const emptyPlan = (): Plan => ({
  income: 0, payday: null, irregular: false, fixed: STARTER_FIXED.map((f) => ({ ...f })), savings: 0, budgets: {}, extra: {}, createdFrom: "manual",
});

/* ------------------------------------------------------------------ áp gợi ý tổng kết */

/** Gợi ý ở tổng kết: túi nào lố thì nâng lên đúng mức đã tiêu (làm tròn lên 50.000đ). Tiền nâng lấy trước từ phần
 *  chưa chia, thiếu thì bớt các túi còn dư tháng đó theo tỉ lệ phần dư (không túi nào bị bớt xuống dưới mức đã tiêu).
 *  Không đủ chỗ thì chỉ nâng được phần có. Tổng các túi không bao giờ vượt tiền linh hoạt của kế hoạch. */
export function applyRecap(plan: Plan, cats: { code: string; spent: number; budget: number }[]): { plan: Plan; changes: { code: string; from: number; to: number }[] } {
  const flex = plan.income - plan.fixed.reduce((a, f) => a + f.amount, 0) - plan.savings;
  const budgets = { ...plan.budgets };
  const over = cats.filter((c) => c.budget > 0 && c.spent > c.budget);
  const donors = cats.filter((c) => c.budget > 0 && c.spent < c.budget)
    .map((c) => ({ code: c.code, slack: Math.floor((c.budget - c.spent) / 10_000) * 10_000 })).filter((d) => d.slack > 0);
  const free = Math.max(0, flex - Object.values(budgets).reduce((a, b) => a + b, 0));
  const slack = donors.reduce((a, d) => a + d.slack, 0);
  const wants = over.map((c) => Math.ceil(c.spent / 50_000) * 50_000 - c.budget);
  const need = wants.reduce((a, b) => a + b, 0);
  const scale = need > free + slack ? (free + slack) / need : 1;
  const raises = wants.map((w) => (scale < 1 ? Math.floor((w * scale) / 10_000) * 10_000 : w));
  over.forEach((c, i) => { budgets[c.code] = c.budget + raises[i]; });
  const take = Math.max(0, raises.reduce((a, b) => a + b, 0) - free);     // luôn ≤ slack nhờ ``scale``
  if (take > 0) {
    const cut = donors.map((d) => Math.floor((take * d.slack) / slack / 10_000) * 10_000);
    let rest = take - cut.reduce((a, b) => a + b, 0);               // phần lẻ do làm tròn: bớt thêm ở túi dư nhiều nhất trước
    for (const i of donors.map((_, i) => i).sort((a, b) => donors[b].slack - donors[a].slack)) {
      const more = Math.min(rest, donors[i].slack - cut[i]); cut[i] += more; rest -= more;
    }
    donors.forEach((d, i) => { budgets[d.code] -= cut[i]; });
  }
  const changes = Object.keys(budgets).filter((k) => budgets[k] !== (plan.budgets[k] ?? 0))
    .map((code) => ({ code, from: plan.budgets[code] ?? 0, to: budgets[code] }));
  return { plan: { ...plan, budgets }, changes };
}

/* ------------------------------------------------------------------ cành mai tuần này */

export type BloomState = "bloom" | "over" | "today" | "empty" | "future";
export interface BloomDay { key: string; label: string; state: BloomState; spent: number; allowance: number }

const DAY_LABEL = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, 12);

/** Một ngày nở hoa khi: có ghi chép hoặc đã chốt sổ hôm đó, và tiêu linh hoạt không quá mức của ngày đó.
 *  Lỡ quá mức thì "over" (hoa vẫn nở, rơi hai cánh). Không ghi gì thì "empty" (vẽ là nụ: chưa biết nên không phán xét).
 *  Hôm nay chỉ nở sau khi chốt sổ. */
export function dayBloom(plan: Plan, transactions: Transaction[], tax: Category[], day: Date, today: Date,
                         checkins: Set<string>, activeDays: Set<string>, since: string | null): BloomDay {
  const key = isoDay(day);
  const todayKey = isoDay(today);
  const label = DAY_LABEL[day.getDay()];
  if (key > todayKey) return { key, label, state: "future", spent: 0, allowance: 0 };
  if (since && key < since) return { key, label, state: "empty", spent: 0, allowance: 0 };
  const st = planStatus(plan, transactions, tax, day);
  const within = st.spentTodayFlex <= st.allowanceToday;
  const base = { key, label, spent: st.spentTodayFlex, allowance: st.allowanceToday };
  if (key === todayKey) return { ...base, state: checkins.has(key) && within ? "bloom" : "today" };
  if (!activeDays.has(key) && !checkins.has(key)) return { ...base, state: "empty" };
  return { ...base, state: within ? "bloom" : "over" };
}

/** 7 ngày từ thứ hai tới chủ nhật của tuần này, và chuỗi ngày nở hoa liên tiếp tính tới nay. */
export function weekBlooms(plan: Plan, transactions: Transaction[], tax: Category[], today: Date, checkinDays: string[]) {
  const checkins = new Set(checkinDays);
  const activeDays = new Set(transactions.map((t) => t.time.slice(0, 10)));
  const since = plan.createdAt ?? null;
  const monday = addDays(today, -((today.getDay() + 6) % 7));
  const days = Array.from({ length: 7 }, (_, i) => dayBloom(plan, transactions, tax, addDays(monday, i), today, checkins, activeDays, since));
  // chuỗi: hôm nay nở thì tính cả hôm nay, chưa thì đếm từ hôm qua lùi về (tối đa 60 ngày)
  let streak = 0;
  for (let i = 0; i < 60; i++) {
    const d = dayBloom(plan, transactions, tax, addDays(today, -i), today, checkins, activeDays, since);
    if (d.state === "today") continue;
    if (d.state !== "bloom") break;
    streak++;
  }
  return { days, streak, blooms: days.filter((d) => d.state === "bloom").length };
}

/** Cành mai các tuần trước (thứ hai → chủ nhật), mới nhất trước. Bỏ tuần trước ngày lập kế hoạch
 *  và tuần chưa có giao dịch hay lần chốt sổ nào. Dùng cho "vườn mai". */
export function pastWeeks(plan: Plan, transactions: Transaction[], tax: Category[], today: Date, checkinDays: string[], count = 8) {
  const checkins = new Set(checkinDays);
  const activeDays = new Set(transactions.map((t) => t.time.slice(0, 10)));
  const since = plan.createdAt ?? null;
  const monday = addDays(today, -((today.getDay() + 6) % 7));
  const out: { monday: string; days: BloomDay[]; blooms: number; overs: number }[] = [];
  for (let w = 1; w <= count; w++) {
    const start = addDays(monday, -7 * w);
    const end = addDays(start, 6);
    if (since && isoDay(end) < since) break;
    const days = Array.from({ length: 7 }, (_, i) => dayBloom(plan, transactions, tax, addDays(start, i), today, checkins, activeDays, since));
    if (days.every((d) => d.state === "empty")) continue;
    out.push({ monday: isoDay(start), days, blooms: days.filter((d) => d.state === "bloom").length, overs: days.filter((d) => d.state === "over").length });
  }
  return out;
}

/* ------------------------------------------------------------------ mỗi tháng một cây mai */

/** Một tháng gom đủ ngần này bông nở (ngày tiêu trong mức) thì cây "nở rộ". Tháng bắt đầu dùng giữa chừng thì
 *  mục tiêu là số ngày còn lại của tháng từ ngày lập kế hoạch, để tháng đầu vẫn có thể nở rộ. */
export const TREE_GOAL = 20;
/** Mốc của cây (Alice vẽ 6 ảnh): 0 chưa bông nào · 1 bông đầu · 2 từ 25% · 3 từ 50% · 4 từ 75% · 5 đủ mục tiêu (nở rộ). */
export type TreeStage = 0 | 1 | 2 | 3 | 4 | 5;
export interface MonthTree { month: string; blooms: number; overs: number; goal: number; stage: TreeStage }

/** Cây mai từng tháng, tháng này trước, lùi tối đa ``count`` tháng nhưng không trước tháng lập kế hoạch.
 *  Sang tháng mới là cây mới (cây cũ vẫn giữ trong vườn): không ai mất gì, chỉ có một khởi đầu mới. */
export function monthTrees(plan: Plan, transactions: Transaction[], tax: Category[], today: Date, checkinDays: string[], count = 12): MonthTree[] {
  const checkins = new Set(checkinDays);
  const activeDays = new Set(transactions.map((t) => t.time.slice(0, 10)));
  const since = plan.createdAt ?? null;
  const out: MonthTree[] = [];
  for (let k = 0; k < count; k++) {
    const y = today.getFullYear(), m = today.getMonth() - k;
    const n = new Date(y, m + 1, 0).getDate();
    const month = monthKeyOf(new Date(y, m, 1, 12));
    if (since && `${month}-${String(n).padStart(2, "0")}` < since) break;
    let blooms = 0, overs = 0, possible = 0;
    for (let d = 1; d <= n; d++) {
      const day = new Date(y, m, d, 12), key = isoDay(day);
      if (since && key < since) continue;
      possible++;
      if (key > isoDay(today)) continue;
      const st = dayBloom(plan, transactions, tax, day, today, checkins, activeDays, since).state;
      if (st === "bloom") blooms++;
      if (st === "over") overs++;
    }
    const goal = Math.max(1, Math.min(TREE_GOAL, possible));
    const stage: TreeStage = blooms >= goal ? 5 : blooms * 4 >= goal * 3 ? 4 : blooms * 2 >= goal ? 3 : blooms * 4 >= goal ? 2 : blooms > 0 ? 1 : 0;
    out.push({ month, blooms, overs, goal, stage });
  }
  return out;
}

/* ------------------------------------------------------------------ thử trước khi mua */

export interface WhatIf {
  fitsToday: boolean;        // mua hôm nay vẫn trong mức hôm nay
  todayLeft: number;         // còn tiêu được hôm nay sau khi mua (âm = vượt)
  fromTomorrowNow: number;   // mỗi ngày từ mai nếu không mua
  fromTomorrowAfter: number; // mỗi ngày từ mai nếu mua hôm nay
  monthShare: number;        // món này bằng bao nhiêu phần tiền tiêu linh hoạt cả tháng (0..1+)
  savePerDay: number;        // để dành dần mỗi ngày (1/5 mức hôm nay, ít nhất 10.000đ)
  saveDays: number;          // để dành dần như vậy thì sau bao nhiêu ngày đủ tiền
}

/** Nếu hôm nay mua một món ``amount`` thì các ngày còn lại của tháng ra sao. Không trách, chỉ đưa con số. */
export function whatIf(st: PlanStatus, amount: number): WhatIf {
  const floor1k = (n: number) => Math.max(0, Math.floor(n / 1000) * 1000);
  const todayLeft = st.remainingToday - amount;
  const rest = st.daysLeft - 1;
  const after = rest > 0 ? floor1k((st.flexBudget - st.spentFlex - amount) / rest) : 0;
  const savePerDay = Math.max(10_000, Math.floor(st.allowanceToday / 5 / 1000) * 1000);
  return {
    fitsToday: todayLeft >= 0,
    todayLeft,
    fromTomorrowNow: st.fromTomorrow,
    fromTomorrowAfter: todayLeft >= 0 ? st.fromTomorrow : after,
    monthShare: st.flexBudget > 0 ? amount / st.flexBudget : 1,
    savePerDay,
    saveDays: Math.ceil(amount / savePerDay),
  };
}

export interface DebtLine { id: string; name: string; amount: number; day: number | null; recurring: string | null }
/** Box "Nợ & trả góp": các khoản trả góp mỗi tháng (kế hoạch + khoản định kỳ Mai tìm thấy, không đếm trùng)
 *  và tiền cho người khác vay / đã nhận lại. Chỉ từ dữ liệu sẵn có: sao kê không cho biết còn nợ bao nhiêu. */
export function debtSummary(plan: Plan | null, recurring: RecurringSeries[] | undefined, txs: Transaction[]) {
  const fixed = (plan?.fixed ?? []).filter((f) => f.category === "tra_no");
  const linked = new Set(fixed.map((f) => f.recurring).filter(Boolean));
  const lines: DebtLine[] = [
    ...fixed.map((f) => ({ id: f.id, name: f.name, amount: f.amount, day: f.day, recurring: f.recurring ?? null })),
    ...(recurring ?? []).filter((s) => s.active && s.direction === "debit" && s.category === "tra_no" && !linked.has(s.id))
      .map((s) => ({ id: s.id, name: s.name, amount: s.monthly_amount, day: s.typical_day, recurring: s.id })),
  ];
  let lent = 0, back = 0;
  for (const t of txs) if (t.category === "cho_vay") { if (t.direction === "debit") lent += t.amount; else back += t.amount; }
  return { lines, monthly: lines.reduce((a, l) => a + l.amount, 0), lent, back };
}
