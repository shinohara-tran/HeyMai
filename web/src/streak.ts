/* Chuỗi chốt sổ: giữ thói quen nhìn tiền mỗi ngày.
 *
 * Một ngày "giữ chuỗi" khi người dùng chốt sổ (bấm "Đủ rồi"), ghi một khoản trong ngày, hoặc chốt bù.
 * Tiêu lố KHÔNG làm mất chuỗi: chuỗi đo thói quen nhìn tiền, còn tiêu trong mức hay không là việc của
 * cành mai (bông nở / nụ). Phạt đúng lúc người dùng cần app nhất là cách nhanh nhất để họ bỏ app.
 *
 * Luật:
 *  - Cứ đủ 7 ngày liền được một hạt mai, giữ tối đa 2 hạt. Ngày quên chốt sổ tự dùng một hạt:
 *    chuỗi không đứt nhưng cũng không cộng thêm ngày đó.
 *  - Hết hạt mà quên thì chuỗi đứt, nhưng trong 7 ngày có thể chốt bù để nối lại (bỏ quên vài hôm vẫn kịp).
 *    Quá hạn thì báo rõ chuỗi đã đứt từ hôm nào, không im lặng về 0.
 *  - Hôm nay chưa chốt thì chưa tính là quên (còn cả ngày).
 *
 * Toàn bộ suy ra từ nhật ký (những ngày đã giữ chuỗi), không lưu số đếm nào: không bao giờ lệch. */

import { isoDay } from "./format";

export const SEED_EVERY = 7;
export const SEED_MAX = 2;
export const REPAIR_DAYS = 7;

export interface StreakLog {
  days: string[];       // "2026-10-12": những ngày đã giữ chuỗi (kể cả ngày chốt bù)
  repaired: string[];   // trong đó, ngày nào là chốt bù
}
export const EMPTY_LOG: StreakLog = { days: [], repaired: [] };

export interface Milestone { days: number; id: string; name: string; note: string }
export const MILESTONES: Milestone[] = [
  { days: 7, id: "nu", name: "Nụ đầu tiên", note: "7 ngày liền nhìn tiền mỗi ngày" },
  { days: 30, id: "canh", name: "Cành mai vàng", note: "Tròn một tháng giữ thói quen" },
  { days: 100, id: "chau", name: "Chậu mai Tết", note: "100 ngày, thói quen đã thành nếp" },
  { days: 365, id: "vuon", name: "Vườn mai cả năm", note: "Một năm không bỏ ngày nào" },
];

export type DayMark = "done" | "repaired" | "seed" | "missed" | "open" | "none";

export interface StreakState {
  current: number;          // chuỗi hiện tại (tính cả hôm nay nếu đã giữ)
  best: number;             // kỷ lục
  seeds: number;            // hạt mai đang giữ
  doneToday: boolean;
  atRisk: boolean;          // đang có chuỗi mà hôm nay chưa giữ
  seedUsedOn: string[];     // những ngày hạt mai đã giữ chuỗi giúp
  repairable: string[];     // ngày lỡ có thể chốt bù để nối lại chuỗi vừa đứt (cũ trước)
  lost: number;             // chuỗi vừa đứt dài bao nhiêu ngày (0 nếu không có gì để nối)
  expired: { day: string; run: number } | null;   // chuỗi đứt quá hạn chốt bù: đứt từ ngày nào, dài bao nhiêu
  nextSeedIn: number;       // còn mấy ngày giữ chuỗi nữa thì được hạt tiếp (0: đã đủ 2 hạt)
  reached: Milestone[];     // mốc đã đạt, theo kỷ lục
  next: Milestone | null;   // mốc kế tiếp, theo chuỗi hiện tại
  marks: Record<string, DayMark>;   // trạng thái từng ngày từ ngày đầu tiên tới hôm nay
}

const noon = (key: string) => new Date(`${key}T12:00:00`);
export const addDays = (key: string, n: number) => {
  const d = noon(key);
  d.setDate(d.getDate() + n);
  return isoDay(d);
};

/** Tính trạng thái chuỗi tới hôm nay từ nhật ký. */
export function computeStreak(log: StreakLog, todayKey: string): StreakState {
  const active = new Set(log.days.filter((d) => d <= todayKey));
  const repaired = new Set(log.repaired);
  const marks: Record<string, DayMark> = {};
  let run = 0, best = 0, seeds = 0;
  let breakDay: string | null = null, lost = 0;
  const seedUsedOn: string[] = [];

  const sorted = [...active].sort();
  const keep = () => {
    run++;
    if (run % SEED_EVERY === 0) seeds = Math.min(SEED_MAX, seeds + 1);
    best = Math.max(best, run);
  };

  if (sorted.length) {
    for (let d = sorted[0]; d < todayKey; d = addDays(d, 1)) {
      if (active.has(d)) {
        keep();
        marks[d] = repaired.has(d) ? "repaired" : "done";
      } else if (run > 0 && seeds > 0) {
        seeds--;
        seedUsedOn.push(d);
        marks[d] = "seed";
      } else {
        if (run > 0) { breakDay = d; lost = run; }
        run = 0;
        marks[d] = "missed";
      }
    }
  }
  const doneToday = active.has(todayKey);
  if (doneToday) { keep(); marks[todayKey] = repaired.has(todayKey) ? "repaired" : "done"; }
  else marks[todayKey] = "open";

  // Chốt bù: chuỗi đứt lần gần nhất rơi vào REPAIR_DAYS ngày gần đây. Chốt bù những ngày lỡ từ đó tới hôm qua
  // là nối lại được chuỗi cũ (kể cả khi hôm qua đã bắt đầu chuỗi mới).
  let repairable: string[] = [];
  if (breakDay && breakDay >= addDays(todayKey, -REPAIR_DAYS)) {
    for (let d = breakDay; d < todayKey; d = addDays(d, 1)) if (!active.has(d)) repairable.push(d);
  }
  const expired = breakDay && !repairable.length && lost > 0 ? { day: breakDay, run: lost } : null;
  if (!repairable.length) lost = 0;

  const toSeed = SEED_EVERY - (run % SEED_EVERY);
  return {
    current: run, best, seeds, doneToday, atRisk: run > 0 && !doneToday, seedUsedOn,
    repairable, lost, expired,
    nextSeedIn: seeds >= SEED_MAX ? 0 : toSeed,
    reached: MILESTONES.filter((m) => best >= m.days),
    next: MILESTONES.find((m) => run < m.days) ?? null,
    marks,
  };
}

/** Thêm một ngày vào nhật ký (giữ thứ tự, không trùng). */
export function logDay(log: StreakLog, day: string, repair = false): StreakLog {
  const days = log.days.includes(day) ? log.days : [...log.days, day].sort();
  const rep = repair && !log.repaired.includes(day) ? [...log.repaired, day].sort() : log.repaired;
  return { days, repaired: rep };
}

/** Nhật ký mẫu cho dữ liệu mẫu: 6/9 → 19/9, quên 14/9 (hạt mai giữ giúp), hôm nay 20/9 chưa chốt. */
export function sampleLog(todayKey: string): StreakLog {
  const days: string[] = [];
  for (let i = 14; i >= 1; i--) if (i !== 6) days.push(addDays(todayKey, -i));
  return { days, repaired: [] };
}

/* ------------------------------------------------------------------ nhắc qua lịch điện thoại */

export interface ReminderEvent { time: string; url: string; startDay: string }

const icsText = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

/** Gập dòng dài theo chuẩn iCalendar (tối đa 75 byte mỗi dòng, dòng sau bắt đầu bằng dấu cách). */
function fold(line: string): string {
  const enc = new TextEncoder();
  if (enc.encode(line).length <= 75) return line;
  const out: string[] = [];
  let cur = "";
  for (const ch of line) {
    const limit = out.length ? 74 : 75;
    if (enc.encode(cur + ch).length > limit) { out.push(cur); cur = ch; } else cur += ch;
  }
  out.push(cur);
  return out.join("\r\n ");
}

const SUMMARY = "Chốt sổ với Mai 🌼";
const details = (url: string) =>
  `Mở HeyMai, xem hôm nay còn tiêu được bao nhiêu rồi bấm "Đủ rồi" để giữ chuỗi. Mất chưa tới 10 giây!\n${url}`;

/** File .ics: sự kiện lặp mỗi ngày, có báo đúng giờ. Giờ "trôi" theo máy (không gắn múi giờ) nên đi đâu cũng đúng 21:00. */
export function reminderIcs({ time, url, startDay }: ReminderEvent, now = new Date()): string {
  const [h, m] = time.split(":");
  const day = startDay.replace(/-/g, "");
  const stamp = now.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const lines = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//HeyMai//Nhac chot so//VI", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:heymai-chot-so-${day}-${h}${m}@heymai`,
    `DTSTAMP:${stamp}`,
    `DTSTART:${day}T${h}${m}00`,
    "DURATION:PT5M",
    "RRULE:FREQ=DAILY",
    `SUMMARY:${icsText(SUMMARY)}`,
    `DESCRIPTION:${icsText(details(url))}`,
    `URL:${url}`,
    "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${icsText(SUMMARY)}`, "TRIGGER:PT0M", "END:VALARM",
    "END:VEVENT", "END:VCALENDAR",
  ];
  return lines.map(fold).join("\r\n") + "\r\n";
}

/** Đường dẫn mở Google Calendar với sự kiện lặp mỗi ngày đã điền sẵn. */
export function googleCalendarUrl({ time, url, startDay }: ReminderEvent, tz?: string): string {
  const [h, m] = time.split(":").map(Number);
  const day = startDay.replace(/-/g, "");
  const pad = (n: number) => String(n).padStart(2, "0");
  const endMin = h * 60 + m + 5;
  const start = `${day}T${pad(h)}${pad(m)}00`;
  const end = `${day}T${pad(Math.floor(endMin / 60) % 24)}${pad(endMin % 60)}00`;
  const q = new URLSearchParams({ action: "TEMPLATE", text: SUMMARY, dates: `${start}/${end}`, details: details(url), recur: "RRULE:FREQ=DAILY" });
  if (tz) q.set("ctz", tz);
  return `https://calendar.google.com/calendar/render?${q.toString()}`;
}
