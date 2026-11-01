import { isoDay } from "./format";
import type { PriceChange, RecurringKind, RecurringSeries, Transaction } from "./types";

export const KIND_ORDER: RecurringKind[] = ["income", "saving", "bill", "subscription", "other"];
export const KIND_LABEL: Record<RecurringKind, string> = {
  income: "Thu nhập đều đặn",
  saving: "Để dành đều đặn",
  bill: "Hoá đơn",
  subscription: "Dịch vụ đăng ký",
  other: "Khoản đều đặn khác",
};
const PERIOD_LABEL: Record<RecurringSeries["period"], string> = {
  weekly: "hằng tuần", biweekly: "hai tuần một lần", monthly: "hằng tháng", quarterly: "mỗi quý",
};

/** "ngày 15 hằng tháng", "hằng tuần" */
export const scheduleText = (s: RecurringSeries) =>
  s.typical_day ? `ngày ${s.typical_day} ${PERIOD_LABEL[s.period]}` : PERIOD_LABEL[s.period];

const noon = (iso: string) => new Date(`${iso.slice(0, 10)}T12:00:00`);
const DAY = 86_400_000;

function addMonthsAt(d: Date, months: number, day: number) {
  const last = new Date(d.getFullYear(), d.getMonth() + months + 1, 0).getDate();
  return new Date(d.getFullYear(), d.getMonth() + months, Math.min(day, last), 12);
}

/** Lần trả gần nhất của từng khoản, chỉ tính tới hết hôm nay (dữ liệu mẫu có cả những ngày "sau hôm nay"). */
export function lastPaidMap(transactions: Transaction[], todayKey: string) {
  const out = new Map<string, string>();
  for (const t of transactions) {
    if (!t.recurring_id || t.time.slice(0, 10) > todayKey) continue;
    const d = t.time.slice(0, 10);
    if ((out.get(t.recurring_id) ?? "") < d) out.set(t.recurring_id, d);
  }
  return out;
}

/** Ngày dự kiến kế tiếp sau một lần trả */
export function nextAfter(s: RecurringSeries, paid: string): Date {
  const last = noon(paid);
  if (s.period === "monthly") return addMonthsAt(last, 1, s.typical_day ?? last.getDate());
  if (s.period === "quarterly") return addMonthsAt(last, 3, s.typical_day ?? last.getDate());
  return new Date(last.getTime() + s.period_days * DAY);
}

export interface Upcoming { s: RecurringSeries; due: Date; inDays: number }

/** Khoản sắp bị trừ tiền trong ``horizon`` ngày tới (tính cả hôm nay). Khoản đã qua ngày mà chưa thấy thì
 *  không nhắc: có thể chỉ là sao kê chưa tải lên, nhắc sai làm người dùng mất tin. */
export function upcomingCharges(recurring: RecurringSeries[] | undefined, transactions: Transaction[], today: Date,
                                horizon = 7): Upcoming[] {
  const todayKey = isoDay(today);
  const paid = lastPaidMap(transactions, todayKey);
  const base = noon(todayKey).getTime();
  const out: Upcoming[] = [];
  for (const s of recurring ?? []) {
    if (!s.active || s.direction !== "debit") continue;
    const last = paid.get(s.id);
    if (!last) continue;
    const due = nextAfter(s, last);
    const inDays = Math.round((due.getTime() - base) / DAY);
    if (inDays >= 0 && inDays <= horizon) out.push({ s, due, inDays });
  }
  return out.sort((a, b) => a.inDays - b.inDays || b.s.monthly_amount - a.s.monthly_amount);
}

export interface RecentChange { s: RecurringSeries; c: PriceChange; daysAgo: number }

/** Lần đổi giá gần đây (mặc định ~2 tháng tới hôm nay), mới nhất trước. Chỉ khoản tiền ra còn hoạt động. */
export function recentChanges(recurring: RecurringSeries[] | undefined, today: Date, days = 62): RecentChange[] {
  const base = noon(isoDay(today)).getTime();
  const out: RecentChange[] = [];
  for (const s of recurring ?? []) {
    if (!s.active || s.direction !== "debit") continue;
    for (const c of s.changes) {
      const daysAgo = Math.round((base - noon(c.date).getTime()) / DAY);
      if (daysAgo >= 0 && daysAgo <= days) out.push({ s, c, daysAgo });
    }
  }
  return out.sort((a, b) => a.daysAgo - b.daysAgo);
}

/** "hôm nay", "ngày mai", "còn 3 ngày" */
export const dueText = (inDays: number) => (inDays === 0 ? "hôm nay" : inDays === 1 ? "ngày mai" : `còn ${inDays} ngày`);

/** Tổng tiền ra định kỳ mỗi tháng (hoá đơn, đăng ký, khác) và thu nhập đều đặn mỗi tháng — chỉ khoản còn hoạt động. */
export function recurringTotals(recurring: RecurringSeries[] | undefined) {
  const active = (recurring ?? []).filter((s) => s.active);
  const out = active.filter((s) => s.direction === "debit" && s.kind !== "saving").reduce((a, s) => a + s.monthly_amount, 0);
  const income = active.filter((s) => s.kind === "income").reduce((a, s) => a + s.monthly_amount, 0);
  const saving = active.filter((s) => s.kind === "saving").reduce((a, s) => a + s.monthly_amount, 0);
  return { out, income, saving };
}
