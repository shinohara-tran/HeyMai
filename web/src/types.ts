export type Direction = "debit" | "credit";
export type Source = "VCB" | "TCB" | "MOMO" | "MB" | "BIDV" | "MANUAL";

export interface Category {
  code: string;
  name: string;
  group: "chi_tieu" | "tich_luy" | "tien_vao" | "luan_chuyen";
  essential: "co" | "khong" | null;
  custom?: boolean;
}

export interface Transaction {
  id: string;
  source: Source;
  time: string;
  has_time: boolean;
  description: string;
  merchant: string;
  amount: number;
  direction: Direction;
  category: string;
  category_source: "user_rule" | "owner" | "merchant" | "keyword" | "type" | "transfer" | "unknown" | "manual" | "manual_match";
  category_match: string | null;
  transfer_id: string | null;
  keyword: string | null;
  teach: "unknown" | "guess" | null;
  counterparty: string | null;
  counterparty_bank: string | null;
  recurring_id: string | null;   // thuộc khoản định kỳ nào (mã ổn định giữa các lần phân tích)
  balance_after?: number | null; // số dư sau giao dịch, chỉ nguồn có cột số dư (không có ở MoMo, ghi tay)
}

export interface Transfer {
  id: string;
  from: Source;
  to: Source;
  debit_id: string;
  credit_id: string;
  debit_time: string;
  credit_time: string;
  debit_has_time: boolean;
  credit_has_time: boolean;
  sent: number;
  received: number;
  fee: number;
  status: "auto" | "review";
  ambiguous: boolean;
  evidence: string[];
  debit_description: string | null;
  credit_description: string | null;
  confirmed: boolean;
}

export interface MonthSummary {
  month: string; // "2026-09"
  days: number;
  covered_from: string;
  covered_to: string;
  partial: boolean;
  spending: number;
  income: number;
  saved: number;
  saving_withdrawn: number;
  transfer_out: number;
  transfer_count: number;
  unknown_count: number;
  unknown_amount: number;
  essential: number;
  discretionary: number;
  unclassified: number;
  by_category: Record<string, number>;
  daily: number[];
  transactions: number;
}

export interface PriceChange {
  date: string;        // ngày đầu tiên ở mức mới
  old: number;
  new: number;
  confirmed: boolean;  // mức mới đã lặp lại ít nhất hai lần
  up: boolean;
  pct: number;
}

export type RecurringKind = "income" | "saving" | "bill" | "subscription" | "other";

/** Khoản định kỳ máy chủ tự phát hiện từ sao kê (src/vnfin/recurring.py) */
export interface RecurringSeries {
  id: string;
  key: string;
  name: string;
  direction: Direction;
  category: string;
  kind: RecurringKind;
  pattern: "fixed" | "variable";
  period: "weekly" | "biweekly" | "monthly" | "quarterly";
  period_days: number;
  count: number;
  first_date: string;
  last_date: string;
  typical_day: number | null;
  amount: number;            // dự kiến lần tới (khoản biến động: trung vị 3 lần gần nhất)
  amount_min: number;
  amount_max: number;
  monthly_amount: number;
  next_date: string | null;
  seen_until: string;
  active: boolean;
  overdue: boolean;
  changes: PriceChange[];
}

export interface FileReport {
  name: string;
  source: Source;
  rows_read: number;
  rows_skipped: number;
  duplicates_removed: number;
  transactions: number;
}

export interface Analysis {
  meta: {
    mode: "sample" | "upload" | "plan";
    generated_at: string;
    owner_names: string[];
    rules_applied: number;
    files: FileReport[];
    cross_file_duplicates: number;
    manual_entries: number;
    manual_matches: { manual_id: string; txn_id: string; days: number; category: string; note: string }[];
  };
  taxonomy: Category[];
  transactions: Transaction[];
  transfers: Transfer[];
  months: MonthSummary[];
  recurring: RecurringSeries[];
}

export type Rules = Record<string, string>;

/* ------------------------------------------------------------------ dữ liệu người dùng (lưu trong trình duyệt) */

export interface ManualEntry {
  id: string;
  date: string;            // "2026-10-11" hoặc "2026-10-11T12:30:00"
  amount: number;
  direction: Direction;
  category: string;
  note: string;
  cash?: boolean;          // trả bằng tiền mặt đã rút: máy chủ trừ dần vào lần rút tiền mặt, không đếm hai lần
}

export interface CustomCategory { code: string; name: string; group: "chi_tieu" | "tich_luy" | "tien_vao" }

/** Khoản cố định trong kế hoạch.
 *  Có ``recurring``: gắn với một khoản định kỳ Mai tìm thấy, chỉ đúng các giao dịch của khoản đó là cố định.
 *  Không có: cả danh mục được coi là cố định (cách cũ, cho khoản người dùng tự thêm). */
export interface FixedItem { id: string; name: string; amount: number; category: string; day: number | null; recurring?: string | null }

export interface Plan {
  income: number;              // thu nhập dự kiến mỗi tháng (thu nhập không đều: lấy mức thấp nhất)
  payday: number | null;       // ngày nhận lương
  byPayday?: boolean;          // tính tiền tiêu theo kỳ lương (từ ngày nhận lương) thay vì tháng dương lịch
  irregular: boolean;
  fixed: FixedItem[];          // khoản cố định: nhà, điện nước, trả góp…
  savings: number;             // để dành mỗi tháng
  budgets: Record<string, number>;   // hạn mức từng danh mục chi linh hoạt
  extra: Record<string, number>;     // thu nhập thêm theo tháng ("2026-10": 500000)
  createdFrom: "statement" | "manual";
  createdAt?: string;          // ngày lập kế hoạch: trước ngày này cành mai để trống
}

export interface FileCheck {
  name: string;
  ok: boolean;
  source?: Source;
  source_name?: string;
  transactions?: number;
  from?: string | null;
  to?: string | null;
  error?: string;
}
