/* Ghi nhanh bằng một dòng chữ: "phở 45k", "+2tr thưởng", hoặc dán nguyên tin nhắn biến động số dư của ngân hàng.
   Chỉ điền sẵn vào ô ghi tay; người dùng vẫn xem lại rồi mới lưu. Không chắc thì không đoán (trả null). */
import { normalize } from "./text";
import type { Direction, ManualEntry } from "./types";

export interface QuickGuess {
  amount: number;
  direction: Direction;
  note: string;
  category: string | null;
  date: string | null;      // "2026-10-17" khi tin nhắn có ngày
  fromSms: boolean;
  transfer?: boolean;       // tin nhắn nạp tiền vào ví điện tử: tiền chỉ đổi ví, không phải khoản chi
}

/** Từ khoá → danh mục, viết CÓ DẤU. Người dùng gõ có dấu thì so có dấu ("phố" ≠ "phở", "Trung" ≠ "trứng");
 *  từ nào người dùng gõ không dấu thì so bản bỏ dấu, trừ vài từ bỏ dấu là trùng nghĩa khác (AMBIGUOUS). */
const HINTS: [string[], string][] = [
  [["phở", "bún", "cơm", "bánh mì", "mì", "mì tôm", "mì xào", "hủ tiếu", "cháo", "xôi", "lẩu", "nướng", "ăn sáng", "ăn trưa", "ăn tối",
    "ăn vặt", "đồ ăn", "cà phê", "cafe", "coffee", "trà sữa", "trà đá", "nước mía", "sinh tố", "highlands", "phúc long", "katinat",
    "starbucks", "kfc", "lotteria", "jollibee", "pizza", "baemin", "shopeefood", "grabfood"], "an_uong"],
  [["grab", "xanh sm", "gojek", "taxi", "xăng", "gửi xe", "vé xe", "xe buýt", "bus", "metro", "sửa xe", "rửa xe", "vé máy bay",
    "vietjet", "vietnam airlines"], "di_chuyen"],
  [["điện", "nước", "internet", "wifi", "4g", "nạp thẻ", "cước điện thoại", "truyền hình", "gas"], "hoa_don"],
  [["thuốc", "khám", "bệnh viện", "nha khoa", "pharmacity", "long châu"], "suc_khoe"],
  [["shopee", "lazada", "tiki", "tiktok shop", "quần áo", "giày", "mỹ phẩm", "uniqlo"], "mua_sam"],
  [["phim", "cgv", "game", "netflix", "spotify", "karaoke", "du lịch", "concert", "nhậu"], "giai_tri"],
  [["sách", "học phí", "khoá học", "khóa học", "ielts", "toeic"], "hoc_tap"],
  [["siêu thị", "winmart", "bách hoá", "bách hóa", "coopmart", "rau", "trứng", "gạo", "đồ dùng"], "nhu_yeu_pham"],
  [["tiền nhà", "tiền phòng", "thuê nhà"], "nha_o"],
  [["quà tặng", "sinh nhật", "mừng cưới", "từ thiện", "ủng hộ"], "cho_di"],
  [["sms banking", "phí sms", "phí duy trì", "phí thường niên", "phí quản lý tài khoản", "phí chuyển tiền"], "phi_ngan_hang"],
];
const INCOME_HINTS: [string[], string][] = [
  [["lương"], "luong"],
  [["thưởng", "bán đồ", "làm thêm", "freelance", "hoa hồng", "tiền lãi", "gia sư", "dạy kèm"], "thu_nhap_phu"],
  [["hoàn tiền", "refund", "cashback"], "hoan_tien"],
];
/** Bỏ dấu là trùng chữ thường gặp khác: trứng/Trung, cháo/chào, mì/Mi, lẩu/lâu. Chỉ khớp khi người dùng gõ có dấu. */
const AMBIGUOUS = new Set(["trung", "chao", "mi", "lau"]);

const lower = (s: string) => s.normalize("NFC").toLowerCase();
const bare = (s: string) => normalize(s).toLowerCase();
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const word = (k: string) => new RegExp(`(?<![\\p{L}\\d])${esc(k)}(?![\\p{L}\\d])`, "u");

/** Chuỗi để so không dấu: chữ người dùng gõ CÓ dấu thì che lại, chỉ chữ gõ không dấu mới được so bằng bản bỏ dấu. */
function bareOnlyUnmarked(text: string): string {
  return lower(text).split(" ").map((w) => (bare(w) === w ? w : "§")).join(" ");
}

function hits(text: string, words: string[]): boolean {
  const marked = lower(text), unmarked = bareOnlyUnmarked(text);
  return words.some((k) => word(lower(k)).test(marked) || (!AMBIGUOUS.has(bare(k)) && word(bare(k)).test(unmarked)));
}

function guessCategory(note: string, direction: Direction, history: ManualEntry[]): string | null {
  if (!note.trim()) return null;
  // Đã từng ghi đúng ghi chú này: lấy lại danh mục người dùng chọn lần trước.
  const same = [...history].reverse().find((e) => e.direction === direction && bare(e.note) === bare(note));
  if (same) return same.category;
  for (const [words, cat] of direction === "debit" ? HINTS : INCOME_HINTS) if (hits(note, words)) return cat;
  return null;
}

/* ------------------------------------------------------------------ gõ tự do */

/** "45k" · "1tr2" · "1,5tr" · "45.000" · "45000đ" · "45 nghìn" → số đồng. Lấy số lớn nhất trong câu. */
function moneyToken(s: string): { value: number; index: number; length: number } | null {
  const re = /([+-])?\s?(\d+(?:[.,]\d+)*)\s?(k|nghin|ngan|tr|trieu|cu|m|vnd|d)?(\d{0,3})?(?![a-z\d])/gi;
  let best: { value: number; index: number; length: number } | null = null;
  for (const m of bare(s).matchAll(re)) {
    const [whole, , num, unit = "", tail = ""] = m;
    let v: number;
    const u = unit.toLowerCase();
    if (u === "k" || u === "nghin" || u === "ngan") v = Number(num.replace(",", ".")) * 1_000;
    else if (u === "tr" || u === "trieu" || u === "cu" || u === "m") v = (Number(num.replace(",", ".")) + (tail ? Number(`0.${tail}`) : 0)) * 1_000_000;
    else v = Number(num.replace(/[.,]/g, ""));
    // Số trơn dưới 1.000 (như "2 ly", "phòng 302") không phải số tiền.
    if (!u && v < 1_000) continue;
    if (!best || v > best.value) best = { value: Math.round(v), index: m.index ?? 0, length: whole.length };
  }
  return best;
}

/* ------------------------------------------------------------------ tin nhắn ngân hàng */

/** Dấu hiệu tin nhắn biến động số dư (không tính "VND" một mình: "grab 45000 vnd" vẫn là gõ tự do). */
const SMS = /\b(?:SD|SO DU|GD|TK|ND|BIEN DONG|NOI DUNG)\b/;
const CREDIT_WORDS = /\b(?:NHAN|GHI CO|CONG|TANG|CREDIT)\b/;

/** Số tiền giao dịch trong tin nhắn. Bỏ ngày giờ và số dư trước, chỉ nhận số có dấu chấm / phẩy ngăn nghìn hoặc
 *  đi kèm VND; nhiều hơn một ứng viên thì không đoán (null) để người dùng tự gõ. */
export function smsAmount(plain: string): { amount: number; direction: Direction } | null {
  const s = plain
    .replace(/\b\d{1,2}[/-]\d{1,2}[/-]\d{2,4}\b/g, " ")
    .replace(/\b\d{1,2}:\d{2}(?::\d{2})?\b/g, " ")
    .replace(/\b(?:SD|SO DU|S\.DU|SDC|BALANCE)\b\s*:?\s*[+-]?\s?[\d.,]+\s*(?:VND|D)?/g, " ");
  const re = /(?<![\w.,])([+-])?\s?(\d{1,3}(?:[.,]\d{3})+|\d+)\s?(VND|D)?(?![\w.,])/g;
  const signed: { amount: number; direction: Direction }[] = [];
  const plainNums: number[] = [];
  for (const m of s.matchAll(re)) {
    const [, sign, num, unit] = m;
    if (!/[.,]/.test(num) && !unit) continue;           // số tài khoản, mã giao dịch: không có dấu ngăn nghìn, không có VND
    const amount = Number(num.replace(/[.,]/g, ""));
    if (amount < 1_000) continue;
    if (sign) signed.push({ amount, direction: sign === "+" ? "credit" : "debit" });
    else plainNums.push(amount);
  }
  if (signed.length === 1) return signed[0];
  if (signed.length > 1) return null;
  if (plainNums.length === 1) return { amount: plainNums[0], direction: CREDIT_WORDS.test(s) ? "credit" : "debit" };
  return null;
}

/** Mã tham chiếu, số tài khoản: "F2YGDDGM/011267", "8591333778", "B23DCTC044". */
const CODE = /^(?:[\d.,/:-]{4,}|(?=\S{5,})[A-Z\d/]*\d[A-Z\d/]*)$/i;
const isCode = (w: string) => CODE.test(w) && !/^\d{1,2}\/\d{2,4}$/.test(w);     // "10/2026" là tháng, giữ lại

/** Nội dung tin nhắn → ghi chú gọn: bỏ tiền tố tham chiếu ("MBVCB.123.456.", "MBBIZ123.IBPS."), bỏ đuôi
 *  liên ngân hàng (".CT tu <tk> … toi <tk> … - Ma GD …") và các mã ở đầu / cuối. */
export function smsNote(content: string): string {
  let s = content.replace(/^\S*\d\S*\.(?=\S)/, "").replace(/^MBCT\s+/i, "").replace(/\.?\s*CT tu\b.*$/i, "").replace(/\s*-?\s*Ma GD\b.*$/i, "");
  const words = s.replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
  while (words.length > 1 && isCode(words[words.length - 1])) words.pop();
  while (words.length > 1 && isCode(words[0])) words.shift();
  s = words.join(" ");
  if (s === s.toUpperCase() && /[A-Z]/.test(s)) s = s.toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase());
  return s.slice(0, 80);
}

function parseSms(raw: string, plain: string, history: ManualEntry[]): QuickGuess | null {
  const got = smsAmount(plain);
  if (!got) return null;
  const d = plain.match(/\b(\d{1,2})[/-](\d{1,2})[/-](\d{2}|\d{4})\b/);
  const date = d ? `${d[3].length === 2 ? `20${d[3]}` : d[3]}-${d[2].padStart(2, "0")}-${d[1].padStart(2, "0")}` : null;
  const m = plain.match(/(?:\bND\b|NOI DUNG|\bREF\b)\s*:?\s*(.+)$/);
  // raw và plain dài bằng nhau (xem parseQuick): lấy nội dung từ raw để giữ chữ hoa / thường như tin nhắn gốc.
  const content = !m ? "" : raw.length === plain.length ? raw.slice(plain.length - m[1].length) : m[1];
  if (/BANK2WALLET|WALLET2BANK|CASHIN|\bNAP (?:TIEN )?VI\b/.test(plain)) {
    return { ...got, note: "Nạp tiền vào ví điện tử", category: null, date, fromSms: true, transfer: true };
  }
  const note = smsNote(content);
  return { ...got, note, category: guessCategory(note, got.direction, history), date, fromSms: true };
}

/** Đọc một dòng gõ nhanh hoặc một tin nhắn ngân hàng. Không hiểu (hoặc không chắc) thì trả null. */
export function parseQuick(text: string, history: ManualEntry[] = []): QuickGuess | null {
  // Gọn khoảng trắng, dựng sẵn dấu (NFC) để chuỗi bỏ dấu dài đúng bằng chuỗi gốc: cắt ghi chú cùng vị trí.
  const raw = text.normalize("NFC").replace(/\s+/g, " ").trim();
  if (!raw) return null;
  const plain = normalize(raw);
  if (SMS.test(plain)) return parseSms(raw, plain, history);

  const tok = moneyToken(raw);
  if (!tok) return null;
  const direction: Direction = raw.startsWith("+") || INCOME_HINTS.some(([w]) => hits(raw, w)) ? "credit" : "debit";
  const cut = (s: string) => (s.slice(0, tok.index) + " " + s.slice(tok.index + tok.length)).replace(/^\s*[+-]/, "").replace(/\s+/g, " ").trim();
  const note = plain.length === raw.length ? cut(raw) : cut(plain).toLowerCase();
  return { amount: tok.value, direction, note, category: guessCategory(note, direction, history), date: null, fromSms: false };
}
