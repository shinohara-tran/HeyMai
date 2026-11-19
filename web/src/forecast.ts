/* Dự báo dòng tiền tháng này (mô-đun 5).
   Chi cả tháng = đã chi tới hôm nay + khoản định kỳ còn lại (đúng ngày, đúng số dự kiến)
                + chi linh hoạt mỗi ngày (trung vị 3 tháng trước, không tính khoản định kỳ) × số ngày còn lại.
   Số dư cuối tháng chỉ tính khi mọi ví đang dùng đều có cột số dư; thiếu ví nào thì nói rõ, không đoán.
   Có kế hoạch thì lấy thêm từ kế hoạch, không cộng trùng: thu nhập và để dành lấy số lớn hơn (giao dịch / kế hoạch),
   khoản cố định còn lại lấy số lớn hơn (định kỳ còn chờ / phần kế hoạch chưa trả), và khoản thuộc mục cố định
   không tính vào chi linh hoạt. Người chưa có sao kê thì lương, tiền nhà… chỉ nằm trong kế hoạch.
   Kế hoạch bật "tính theo kỳ lương" thì "tháng" ở đây là kỳ lương (planPeriod): từ ngày nhận lương tới hôm trước kỳ sau.
   Chấm điểm: web/tests/planMath.check.ts dự báo lại 3 tháng cuối của dữ liệu mẫu, so với số thật và với cách
   "chia đều theo tốc độ đầu tháng". */
import { daysInMonth, isoDay, monthKeyOf } from "./format";
import { fixedSeriesIds, isFixedTx, planPeriod, wideFixedCategories } from "./planMath";
import { lastPaidMap, nextAfter } from "./recurring";
import type { Category, Plan, RecurringSeries, Source, Transaction } from "./types";

export interface ForecastEvent { date: string; name: string; amount: number; direction: "debit" | "credit"; category: string }

export interface Forecast {
  monthKey: string;          // khoá của kỳ (tháng của ngày đầu kỳ)
  end: string;               // ngày cuối kỳ "2026-11-30" (hoặc hôm trước kỳ lương sau)
  daysLeft: number;          // số ngày còn lại sau hôm nay
  dailyRate: number;         // chi linh hoạt mỗi ngày còn lại (= variableLeft / daysLeft), dùng cho đường số dư
  spent: number;             // đã chi tới hết hôm nay (nhóm chi tiêu)
  fixedLeft: number;         // khoản định kỳ còn phải trả trong tháng (nhóm chi tiêu)
  variableLeft: number;      // chi linh hoạt dự kiến cho các ngày còn lại
  spendEnd: number;          // chi cả tháng dự kiến
  income: number;            // tiền vào đã nhận (không tính tự chuyển)
  incomeLeft: number;        // khoản thu định kỳ còn chờ trong tháng (lương…)
  saved: number;             // để dành cả tháng (nhóm tích luỹ: đã chuyển + khoản định kỳ còn chờ)
  net: number;               // thu − chi − để dành cả tháng (dự kiến); âm = tháng này hụt
  events: ForecastEvent[];   // khoản định kỳ còn lại, theo ngày
  balance: {
    now: number;             // tổng số dư các ví (giao dịch cuối tới hôm nay)
    end: number;             // số dư dự kiến cuối tháng
    low: { date: string; amount: number };   // điểm thấp nhất từ mai tới cuối tháng
    negative: string | null; // ngày đầu tiên dự kiến âm tiền
  } | null;
  missingBalance: Source[];  // ví đang dùng mà sao kê không có số dư (khi đó không dự báo số dư)
  history: number;           // số tháng trước dùng để đoán chi linh hoạt (0 = theo tốc độ tháng này)
}

const DAY = 86_400_000;
const median = (xs: number[]) => { const s = [...xs].sort((x, y) => x - y), h = s.length >> 1; return s.length % 2 ? s[h] : Math.round((s[h - 1] + s[h]) / 2); };

/** Các lần đến hạn còn lại trong tháng (sau hôm nay) của khoản định kỳ còn hoạt động. Khoản quá hạn chưa thấy thì bỏ qua lần đó. */
function remainingEvents(recurring: RecurringSeries[], tx: Transaction[], todayKey: string, end: string): ForecastEvent[] {
  const paid = lastPaidMap(tx, todayKey);
  const out: ForecastEvent[] = [];
  for (const s of recurring) {
    const last = paid.get(s.id);
    if (!s.active || !last) continue;
    let d = nextAfter(s, last);
    for (let guard = 0; guard < 40 && isoDay(d) <= end; guard++) {
      const k = isoDay(d);
      if (k > todayKey) {
        out.push({ date: k, name: s.name, amount: s.amount, direction: s.direction, category: s.category });
      }
      d = nextAfter(s, k);
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || b.amount - a.amount);
}

export function forecastMonth(transactions: Transaction[], recurring: RecurringSeries[] | undefined, tax: Category[], today: Date, plan?: Plan | null): Forecast {
  const group = new Map(tax.map((c) => [c.code, c.group]));
  const period = planPeriod(plan ?? { payday: null }, today);
  const monthKey = period.key;
  const todayKey = isoDay(today);
  const inPeriod = (t: Transaction) => t.time.slice(0, 10) >= period.start;
  const tx = transactions.filter((t) => t.time.slice(0, 10) <= todayKey);   // dữ liệu mẫu có cả ngày "sau hôm nay"
  const isSpend = (t: Transaction) => t.direction === "debit" && group.get(t.category) === "chi_tieu";

  // Chi linh hoạt còn lại = mức chi mỗi ngày × số ngày còn lại. Mức mỗi ngày: trung vị của 3 tháng đủ ngay trước
  // (một tháng tiêu đột biến không kéo cả dự báo); chưa có tháng nào thì theo tốc độ tháng này.
  // Đã thử trên dữ liệu mẫu (6 lần đo): trung bình 13,2% · trung vị 13,8% · theo đúng khoảng ngày còn lại 14–20%; chọn trung vị vì dữ liệu thật hay có tháng đột biến.
  const prev = new Set<string>();
  for (let i = 1; i <= 3; i++) prev.add(monthKeyOf(new Date(today.getFullYear(), today.getMonth() - i, 1)));
  const seen = new Set(tx.map((t) => t.time.slice(0, 7)));
  const months = [...prev].filter((m) => seen.has(m));
  const wide = plan ? wideFixedCategories(plan) : new Set<string>(), series = plan ? fixedSeriesIds(plan) : new Set<string>();
  const isVar = (t: Transaction) => isSpend(t) && !t.recurring_id && !isFixedTx(t, wide, series);
  const day = period.days - period.daysLeft + 1;      // số ngày đã qua của kỳ, tính cả hôm nay
  const daysLeft = period.daysLeft - 1;
  const rateOf = (m: string) => tx.reduce((a, t) => a + (isVar(t) && t.time.startsWith(m) ? t.amount : 0), 0) / daysInMonth(new Date(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1, 1));
  // Chưa có tháng trước: theo tốc độ tháng này, bỏ khoản lớn nhất nếu đã có từ 3 khoản (món lớn một lần như tủ lạnh
  // không lặp lại mỗi tuần; để vào thì vài ngày đầu đoán cả tháng gấp mấy lần).
  const nowVar = tx.filter((t) => isVar(t) && inPeriod(t)).map((t) => t.amount);
  const nowSum = nowVar.reduce((a, x) => a + x, 0) - (nowVar.length >= 3 ? Math.max(...nowVar) : 0);
  const variableLeft = months.length
    ? Math.round(median(months.map(rateOf)) * daysLeft)
    : Math.round(nowSum / day * daysLeft);
  const dailyRate = daysLeft ? Math.round(variableLeft / daysLeft) : 0;

  const inMonth = tx.filter(inPeriod);
  const spent = inMonth.reduce((a, t) => a + (isSpend(t) ? t.amount : 0), 0);
  const income = inMonth.reduce((a, t) => a + (t.direction === "credit" && group.get(t.category) === "tien_vao" ? t.amount : 0), 0);
  const events = remainingEvents(recurring ?? [], tx, todayKey, period.end);
  const fixedPaid = inMonth.reduce((a, t) => a + (isSpend(t) && isFixedTx(t, wide, series) ? t.amount : 0), 0);
  const fixedPlanLeft = plan ? Math.max(0, plan.fixed.reduce((a, f) => a + f.amount, 0) - fixedPaid) : 0;
  const fixedLeft = Math.max(fixedPlanLeft, events.reduce((a, e) => a + (e.direction === "debit" && group.get(e.category) === "chi_tieu" ? e.amount : 0), 0));
  // thu cả tháng theo kế hoạch: lương dự kiến + thu thêm + tiền vào ghi tay (không tính "Lương", đã nằm trong kế hoạch) — như planStatus
  const planIncome = plan ? plan.income + (plan.extra[monthKey] ?? 0) + inMonth.reduce((a, t) => a + (t.source === "MANUAL" && t.direction === "credit" && t.category !== "luong" && group.get(t.category) === "tien_vao" ? t.amount : 0), 0) : 0;
  const incomeEvents = events.reduce((a, e) => a + (e.direction === "credit" && group.get(e.category) === "tien_vao" ? e.amount : 0), 0);
  const incomeLeft = Math.max(incomeEvents, planIncome - income);
  const spendEnd = spent + fixedLeft + variableLeft;
  const savedTx = inMonth.reduce((a, t) => a + (t.direction === "debit" && group.get(t.category) === "tich_luy" ? t.amount : 0), 0)
    + events.reduce((a, e) => a + (e.direction === "debit" && group.get(e.category) === "tich_luy" ? e.amount : 0), 0);
  const saved = Math.max(savedTx, plan?.savings ?? 0);

  // Số dư: giao dịch cuối (tới hôm nay) của từng ví có cột số dư. Ví có giao dịch 35 ngày gần đây mà không có số dư thì thiếu.
  const recent = isoDay(new Date(today.getTime() - 35 * DAY));
  const lastBal = new Map<Source, { time: string; amount: number }>();
  const active = new Set<Source>();
  for (const t of tx) {
    if (t.source === "MANUAL") continue;
    if (t.time.slice(0, 10) >= recent) active.add(t.source);
    const cur = lastBal.get(t.source);
    if (t.balance_after != null && (!cur || t.time >= cur.time)) lastBal.set(t.source, { time: t.time, amount: t.balance_after });
  }
  const missingBalance = [...active].filter((s) => !lastBal.has(s));
  let balance: Forecast["balance"] = null;
  if (active.size && !missingBalance.length) {
    const now = [...active].reduce((a, s) => a + (lastBal.get(s)?.amount ?? 0), 0);
    let b = now, low = { date: todayKey, amount: now }, negative: string | null = null;
    for (let i = 1; i <= daysLeft; i++) {
      const k = isoDay(new Date(today.getFullYear(), today.getMonth(), today.getDate() + i));
      b -= dailyRate;
      for (const e of events) if (e.date === k) b += e.direction === "credit" ? e.amount : -e.amount;
      if (b < low.amount) low = { date: k, amount: b };
      if (b < 0 && !negative) negative = k;
    }
    balance = { now, end: b, low, negative };
  }

  return { monthKey, end: period.end, daysLeft, dailyRate, spent, fixedLeft, variableLeft, spendEnd, income, incomeLeft,
    saved, net: income + incomeLeft - spendEnd - saved, events, balance, missingBalance, history: months.length };
}

