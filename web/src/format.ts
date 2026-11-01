const nf = new Intl.NumberFormat("vi-VN");

/** 11989728 → "11.989.728đ" */
export const vnd = (n: number) => `${nf.format(Math.round(n))}đ`;

/** Có dấu: tiền ra "-25.000đ", tiền vào "+16.000.000đ" */
export const signedVnd = (n: number, direction: "debit" | "credit") =>
  `${direction === "credit" ? "+" : "-"}${vnd(n)}`;

/** Gọn cho trục biểu đồ: 1.500.000 → "1,5tr", 250.000 → "250k" */
export function vndShort(n: number, digits = 1): string {
  if (n >= 1_000_000) return `${new Intl.NumberFormat("vi-VN", { maximumFractionDigits: digits }).format(n / 1_000_000)}tr`;
  if (n >= 1_000) return `${Math.round(n / 1_000)}k`;
  return `${n}`;
}

export const pct = (part: number, whole: number, digits = 0) =>
  whole ? `${new Intl.NumberFormat("vi-VN", { maximumFractionDigits: digits }).format((part / whole) * 100)}%` : "0%";

export const pctValue = (x: number, digits = 1) =>
  `${new Intl.NumberFormat("vi-VN", { maximumFractionDigits: digits }).format(x * 100)}%`;

/** "2026-09" → { year: 2026, month: 9 } */
export const parseMonth = (m: string) => ({ year: Number(m.slice(0, 4)), month: Number(m.slice(5, 7)) });
export const monthLabel = (m: string) => {
  const { year, month } = parseMonth(m);
  return `Tháng ${month}/${year}`;
};
export const monthShort = (m: string) => `T${parseMonth(m).month}`;
export const monthName = (m: string) => `tháng ${parseMonth(m).month}`;

const WEEKDAYS = ["Chủ nhật", "Thứ hai", "Thứ ba", "Thứ tư", "Thứ năm", "Thứ sáu", "Thứ bảy"];
const pad = (n: number) => String(n).padStart(2, "0");

/** Chuỗi ISO không múi giờ → ngày theo lịch người dùng thấy trên sao kê */
const toDate = (iso: string) => new Date(iso.length === 10 ? `${iso}T00:00:00` : iso);

export const dayKey = (iso: string) => iso.slice(0, 10);
export const dateShort = (iso: string) => {
  const d = toDate(iso);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}`;
};
export const dateFull = (iso: string) => {
  const d = toDate(iso);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
};
export const weekdayName = (d: Date) => WEEKDAYS[d.getDay()];
export const dayHeading = (iso: string) => `${WEEKDAYS[toDate(iso).getDay()]}, ${dateFull(iso)}`;
export const timeOf = (iso: string) => {
  const d = toDate(iso);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

export const SOURCE_NAME: Record<string, string> = { VCB: "Vietcombank", TCB: "Techcombank", MOMO: "MoMo", MB: "MB Bank", BIDV: "BIDV", MANUAL: "Ghi tay" };

/** Ngày theo giờ máy người dùng: "2026-10-11" */
export const isoDay = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const monthKeyOf = (d: Date) => isoDay(d).slice(0, 7);
export const daysInMonth = (d: Date) => new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();

/** Làm tròn lên bội số (để gợi ý số tiền gọn: 1.234.000 → 1.250.000) */
export const roundTo = (n: number, step = 50_000) => Math.max(0, Math.round(n / step) * step);

/** "1.500.000" ↔ 1500000 cho ô nhập tiền */
export const parseMoney = (s: string) => Number(s.replace(/[^\d]/g, "")) || 0;
export const formatMoneyInput = (n: number) => (n ? nf.format(n) : "");

export const WALLETS: { code: string; name: string; supported: "real" | "sample" | "no" }[] = [
  { code: "MB", name: "MB Bank", supported: "real" },
  { code: "BIDV", name: "BIDV", supported: "real" },
  { code: "TCB", name: "Techcombank", supported: "real" },
  { code: "VCB", name: "Vietcombank", supported: "sample" },
  { code: "MOMO", name: "MoMo", supported: "sample" },
  { code: "OTHER", name: "Ngân hàng / ví khác", supported: "no" },
];
