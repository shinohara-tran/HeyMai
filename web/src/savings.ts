/* Ví tiết kiệm: một mục tiêu để dành, hiện thành chậu mai ở góc màn hình.
   Tiền đã để dành = khoản tự ghi (bỏ vào / rút ra) + giao dịch sao kê thuộc nhóm tích luỹ (gửi tiết kiệm, đầu tư)
   kể từ ngày đặt mục tiêu. Gửi đi là cộng, rút về là trừ. */
import { isoDay, monthKeyOf } from "./format";
import type { Category, Transaction } from "./types";

export interface SavingsMove { id: string; date: string; amount: number; note?: string }   // amount > 0 bỏ vào, < 0 rút ra
export interface SavingsGoal {
  name: string;
  target: number;
  deadline: string | null;   // "2027-06": hạn chót là hết tháng này
  start: string;             // ngày đặt mục tiêu: giao dịch sao kê trước ngày này không tính
  moves: SavingsMove[];
}

/** lon: đang lớn · ru: tháng này tiêu lố lấn vào phần để dành · heo: lần gần nhất trong tháng là rút tiền để dành ra
 *  (bỏ lại vào là hồi) · no: đạt mục tiêu */
export type PotState = "lon" | "ru" | "heo" | "no";

export interface SavingsFlow { id: string; date: string; amount: number; note: string; from: "manual" | "statement" }

export function savingsFlow(goal: SavingsGoal, transactions: Transaction[], tax: Category[]): SavingsFlow[] {
  const saving = new Set(tax.filter((c) => c.group === "tich_luy").map((c) => c.code));
  const fromStatement = transactions
    .filter((t) => saving.has(t.category) && t.source !== "MANUAL" && t.time.slice(0, 10) >= goal.start)
    .map((t): SavingsFlow => ({ id: t.id, date: t.time.slice(0, 10), amount: t.direction === "debit" ? t.amount : -t.amount, note: t.merchant, from: "statement" }));
  const manual = goal.moves.map((m): SavingsFlow => ({ ...m, note: m.note ?? "", from: "manual" }));
  // Mới nhất lên đầu; cùng ngày thì khoản ghi sau lên trước.
  return [...fromStatement, ...manual].map((f, i) => ({ f, i }))
    .sort((a, b) => (a.f.date < b.f.date ? 1 : a.f.date > b.f.date ? -1 : b.i - a.i)).map((x) => x.f);
}

export interface SavingsStatus {
  saved: number;
  pct: number;              // 0–100
  state: PotState;
  monthsLeft: number | null;
  perMonth: number | null;  // cần để dành mỗi tháng để kịp hạn
  flow: SavingsFlow[];
}

/** ``leftMonth``: tiền chi linh hoạt còn lại của tháng theo kế hoạch (âm là đã tiêu lố), null khi chưa có kế hoạch. */
export function savingsStatus(goal: SavingsGoal, transactions: Transaction[], tax: Category[], today: Date, leftMonth: number | null): SavingsStatus {
  const flow = savingsFlow(goal, transactions, tax);
  const saved = Math.max(0, flow.reduce((a, f) => a + f.amount, 0));
  const month = monthKeyOf(today);
  const inMonth = flow.filter((f) => f.date.startsWith(month));
  const state: PotState = saved >= goal.target ? "no" : (inMonth[0]?.amount ?? 0) < 0 ? "heo" : leftMonth !== null && leftMonth < 0 ? "ru" : "lon";
  let monthsLeft: number | null = null, perMonth: number | null = null;
  if (goal.deadline) {
    const [y, m] = goal.deadline.split("-").map(Number);
    monthsLeft = Math.max(1, (y - today.getFullYear()) * 12 + m - (today.getMonth() + 1) + 1);   // tính cả tháng này
    perMonth = Math.max(0, Math.ceil((goal.target - saved) / monthsLeft / 1000) * 1000);
  }
  return { saved, pct: goal.target > 0 ? Math.min(100, Math.round((saved / goal.target) * 100)) : 0, state, monthsLeft, perMonth, flow };
}

let seq = 0;
export const newMove = (amount: number, note?: string, today = new Date()): SavingsMove =>
  ({ id: `tk-${Date.now().toString(36)}-${seq++}`, date: isoDay(today), amount, ...(note ? { note } : {}) });
