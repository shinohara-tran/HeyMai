/* Bản demo tĩnh (Cloudflare Pages, `npm run build:demo`): không có máy chủ Python.
   Dữ liệu mẫu đã phân tích sẵn (tests/fixtures/sample-analysis.json, do scripts/export_sample.py ghi và được test giữ
   luôn mới), phần người xem thêm vào (ghi tay, dạy em, xác nhận chuyển ví, mục riêng) tính lại ngay trong trình duyệt. */
import { ApiError, type AnalyzeInput } from "./api";
import { summarizeMonths } from "./summary";
import { normalize } from "./text";
import type { Analysis, Transaction } from "./types";

export const DEMO_UPLOAD =
  "Bản demo chạy hoàn toàn trên trình duyệt nên chưa đọc được sao kê. Bản dùng sao kê thật sẽ có sau, giờ bạn thử ghi tay và xem dữ liệu mẫu nha.";

// shortcut: không khớp khoản ghi tay với dòng sao kê, luật "dạy em" chỉ áp đúng nhóm từ khoá đang hiện, không tính lại
// khoản định kỳ. Đủ cho người xem thử; bản chạy trên máy (có máy chủ) thì làm đủ.
export async function demoAnalyze(input: AnalyzeInput): Promise<Analysis> {
  if (input.files.length) throw new ApiError(DEMO_UPLOAD);
  const base = structuredClone((await import("../tests/fixtures/sample-analysis.json")).default) as unknown as Analysis;
  const a: Analysis = input.sample ? base : {
    ...base, transactions: [], transfers: [], recurring: [], months: [],
    meta: { ...base.meta, mode: "plan", files: [], owner_names: [] },
  };
  a.taxonomy = [...a.taxonomy, ...input.customCategories.map((c) => ({ ...c, essential: null, custom: true }))];
  const names = Object.fromEntries(a.taxonomy.map((c) => [c.code, c.name]));

  // "Đúng, anh tự chuyển" / "Không phải": cặp bị từ chối thì hai giao dịch quay về chưa rõ để dạy em.
  const key = (t: Analysis["transfers"][number]) => `${t.debit_id}>${t.credit_id}`;
  const confirm = new Set(input.decisions.confirm), reject = new Set(input.decisions.reject);
  const freed = new Set(a.transfers.filter((t) => reject.has(key(t))).flatMap((t) => [t.debit_id, t.credit_id]));
  a.transfers = a.transfers.filter((t) => !reject.has(key(t)))
    .map((t) => (confirm.has(key(t)) ? { ...t, status: "auto", confirmed: true } : t));

  a.transactions = a.transactions.map((t): Transaction => {
    if (freed.has(t.id)) {
      return { ...t, transfer_id: null, category: t.direction === "debit" ? "chua_ro_chi" : "chua_ro_thu",
        category_source: "unknown", teach: "unknown", keyword: normalize(t.merchant) };
    }
    const rule = t.keyword ? input.rules[t.keyword] : undefined;
    return rule ? { ...t, category: rule, category_source: "user_rule", category_match: t.keyword, teach: null } : t;
  });

  // shortcut: bản demo không trừ khoản "trả bằng tiền mặt" vào lần rút (dữ liệu mẫu không có lần rút tiền mặt nào), máy chủ thật thì có (apply_cash)
  for (const e of input.entries) {
    const text = e.note || names[e.category] || e.category;
    a.transactions.push({
      id: `MANUAL:${e.id}`, source: "MANUAL", time: e.date.length > 10 ? e.date : `${e.date}T00:00:00`,
      has_time: e.date.length > 10, description: text, merchant: text, amount: e.amount, direction: e.direction,
      category: e.category, category_source: "manual", category_match: null, transfer_id: null, keyword: null,
      teach: null, counterparty: null, counterparty_bank: null, recurring_id: null,
    });
  }
  a.months = summarizeMonths(a.transactions, a.taxonomy);
  a.meta = { ...a.meta, rules_applied: Object.keys(input.rules).length, manual_entries: input.entries.length, manual_matches: [] };
  return a;
}
