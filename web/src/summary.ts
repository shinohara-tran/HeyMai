/* Số liệu từng tháng tính ngay trong trình duyệt, cùng cách tính với src/vnfin/summary.py.
   Dùng khi người dùng chỉ xem một ví: lọc giao dịch của ví đó rồi tính lại, không phải gửi file lên máy chủ lần nữa. */
import type { Category, MonthSummary, Transaction } from "./types";

const UNKNOWN_OUT = "chua_ro_chi";
const UNKNOWN_IN = "chua_ro_thu";
const TRANSFER = "tu_chuyen";

const pad = (n: number) => String(n).padStart(2, "0");

/** Số liệu từng tháng, cũ trước mới sau. */
export function summarizeMonths(tx: Transaction[], tax: Category[]): MonthSummary[] {
  if (tx.length === 0) return [];
  const group = new Map(tax.map((c) => [c.code, c.group]));
  const essential = new Map(tax.map((c) => [c.code, c.essential ?? ""]));
  const days = tx.map((t) => t.time.slice(0, 10)).sort();
  const first = days[0], last = days[days.length - 1];

  const byMonth = new Map<string, Transaction[]>();
  for (const t of tx) {
    const m = t.time.slice(0, 7);
    const list = byMonth.get(m);
    if (list) list.push(t); else byMonth.set(m, [t]);
  }

  return [...byMonth.keys()].sort().map((month) => {
    const list = byMonth.get(month)!;
    const [y, mo] = month.split("-").map(Number);
    const dim = new Date(y, mo, 0).getDate();
    const start = `${month}-01`, end = `${month}-${pad(dim)}`;
    const from = first > start ? first : start;
    const to = last < end ? last : end;
    const s: MonthSummary = {
      month, days: dim, covered_from: from, covered_to: to, partial: from > start || to < end,
      spending: 0, income: 0, saved: 0, saving_withdrawn: 0, transfer_out: 0, transfer_count: 0,
      unknown_count: 0, unknown_amount: 0, essential: 0, discretionary: 0, unclassified: 0,
      by_category: {}, daily: Array(dim).fill(0), transactions: list.length,
    };
    const cats: Record<string, number> = {};
    for (const t of list) {
      const g = group.get(t.category);
      if (t.category === UNKNOWN_OUT || t.category === UNKNOWN_IN) s.unknown_count++;
      if (t.category === TRANSFER && t.direction === "debit") { s.transfer_out += t.amount; s.transfer_count++; }
      if (g === "tien_vao") s.income += t.amount;
      if (g === "tich_luy") { if (t.direction === "debit") s.saved += t.amount; else s.saving_withdrawn += t.amount; }
      if (g !== "chi_tieu") continue;
      s.spending += t.amount;
      if (t.category === UNKNOWN_OUT) s.unknown_amount += t.amount;
      const e = essential.get(t.category) ?? "";
      if (e === "co") s.essential += t.amount; else if (e === "khong") s.discretionary += t.amount; else s.unclassified += t.amount;
      cats[t.category] = (cats[t.category] ?? 0) + t.amount;
      s.daily[Number(t.time.slice(8, 10)) - 1] += t.amount;
    }
    s.by_category = Object.fromEntries(Object.entries(cats).sort((a, b) => b[1] - a[1]));
    return s;
  });
}
