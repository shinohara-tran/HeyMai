/* Số liệu dùng thử ẩn danh: để biết thói quen mở app / chốt sổ / ghi tay có giữ được không.
   Chỉ có NGÀY và SỐ ĐẾM. Không số tiền, không ghi chú, không danh mục, không tên, không ngân hàng.
   Không tự gửi đi đâu: người dùng bấm xuất, xem trước, rồi tự gửi file cho nhóm làm HeyMai. */
import { KEYS } from "./persist";

export const OPENS_KEY = "heymai.opens";      // các ngày đã mở app trên máy này (YYYY-MM-DD, giữ 180 ngày gần nhất)

const day = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Ghi nhận hôm nay đã mở app (mỗi ngày một lần). */
export function recordOpen() {
  try {
    const days: string[] = JSON.parse(localStorage.getItem(OPENS_KEY) ?? "[]");
    const today = day();
    if (days[days.length - 1] !== today) localStorage.setItem(OPENS_KEY, JSON.stringify([...days, today].slice(-180)));
  } catch { /* không nhớ được thì thôi */ }
}

export interface UsageReport {
  app: "heymai-dung-thu"; version: 1; exportedAt: string;
  mode: string | null;
  hasPlan: boolean;
  daysOpened: string[];
  checkinDays: string[];
  streakDays: number;
  manualPerDay: Record<string, number>;
}

/** Gom số liệu từ kho (truyền ``get`` để kiểm tra được ngoài trình duyệt). */
export function collectUsage(get: (key: string) => string | null = (k) => localStorage.getItem(k)): UsageReport {
  const json = <T,>(k: string, fallback: T): T => { try { return (JSON.parse(get(k) ?? "null") as T) ?? fallback; } catch { return fallback; } };
  const entries = json<{ date?: string }[]>(KEYS.entries, []);
  const manualPerDay: Record<string, number> = {};
  for (const e of entries) if (typeof e?.date === "string") manualPerDay[e.date.slice(0, 10)] = (manualPerDay[e.date.slice(0, 10)] ?? 0) + 1;
  return {
    app: "heymai-dung-thu", version: 1, exportedAt: day(),
    mode: json<{ mode?: string | null }>(KEYS.settings, {}).mode ?? null,
    hasPlan: get(KEYS.plan) !== null,
    daysOpened: json<string[]>(OPENS_KEY, []).filter((d) => typeof d === "string"),
    checkinDays: json<{ days?: string[] }>(KEYS.checkin, {}).days ?? [],
    streakDays: (json<{ days?: string[] }>(KEYS.streak, {}).days ?? []).length,
    manualPerDay,
  };
}
