/* Sao lưu / khôi phục toàn bộ dữ liệu trên máy vào một file, mã hoá bằng mật khẩu.
   Không có tài khoản: file này là cách duy nhất để không mất dữ liệu khi hỏng máy hoặc đổi máy.
   File thường được gửi qua Zalo, Drive, email… nên bắt buộc mã hoá:
   PBKDF2 (SHA-256, 310.000 vòng) ra khoá AES-GCM 256 bit; nội dung nén gzip trước khi mã hoá.
   Quên mật khẩu là không mở được, kể cả HeyMai. */
import { idbEntries, idbReplace } from "./persist";

const APP = "heymai-sao-luu";
const VERSION = 1;
const ITER = 310_000;
export const BACKUP_AT = "heymai.backupAt";     // lần sao lưu gần nhất trên máy này (không nằm trong file)

/** Khoá localStorage thuộc HeyMai: mọi hồ sơ, cài đặt, kế hoạch, quy tắc… */
const ours = (k: string) => k.startsWith("heymai.") || k.startsWith("vnfin.");

export interface BackupPayload {
  app: typeof APP;
  version: number;
  createdAt: string;
  local: Record<string, string>;
  idb: [string, unknown][];
}
interface BackupFile { app: typeof APP; version: number; iter: number; salt: string; iv: string; data: string }

/* ---------- base64 cho dữ liệu nhị phân ---------- */
const toB64 = (buf: ArrayBuffer | Uint8Array) => {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};
const fromB64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

/** File sao kê nằm trong IndexedDB dạng Blob: đổi sang chữ để cho vào JSON, rồi đổi ngược khi khôi phục. */
async function packBlobs(v: unknown): Promise<unknown> {
  if (v instanceof Blob) return { __blob: toB64(await v.arrayBuffer()), type: v.type };
  if (Array.isArray(v)) return Promise.all(v.map(packBlobs));
  if (v && typeof v === "object") return Object.fromEntries(await Promise.all(Object.entries(v).map(async ([k, x]) => [k, await packBlobs(x)])));
  return v;
}
function unpackBlobs(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(unpackBlobs);
  if (v && typeof v === "object") {
    const o = v as Record<string, unknown>;
    if (typeof o.__blob === "string") return new Blob([fromB64(o.__blob)], { type: String(o.type ?? "") });
    return Object.fromEntries(Object.entries(o).map(([k, x]) => [k, unpackBlobs(x)]));
  }
  return v;
}

/* ---------- nén + mã hoá ---------- */
async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
}
async function deriveKey(password: string, salt: Uint8Array, iter: number) {
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", salt, iterations: iter, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}

export async function encryptBackup(payload: BackupPayload, password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const zipped = await pipe(new TextEncoder().encode(JSON.stringify(payload)), new CompressionStream("gzip"));
  const data = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await deriveKey(password, salt, ITER), zipped);
  const file: BackupFile = { app: APP, version: VERSION, iter: ITER, salt: toB64(salt), iv: toB64(iv), data: toB64(data) };
  return JSON.stringify(file);
}

export class BackupError extends Error {}

/** Mở file sao lưu. Sai mật khẩu hay file bị sửa đều báo lỗi (AES-GCM tự kiểm tra), không ra dữ liệu rác. */
export async function decryptBackup(text: string, password: string): Promise<BackupPayload> {
  let f: BackupFile;
  try { f = JSON.parse(text); } catch { throw new BackupError("Đây không phải file sao lưu của HeyMai."); }
  if (!f || f.app !== APP || typeof f.data !== "string") throw new BackupError("Đây không phải file sao lưu của HeyMai.");
  if (f.version > VERSION) throw new BackupError("File này tạo từ bản HeyMai mới hơn. Cập nhật app rồi thử lại nha.");
  let plain: ArrayBuffer;
  try {
    plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: fromB64(f.iv) }, await deriveKey(password, fromB64(f.salt), f.iter), fromB64(f.data));
  } catch {
    throw new BackupError("Sai mật khẩu, hoặc file đã bị sửa.");
  }
  const p = JSON.parse(new TextDecoder().decode(await pipe(new Uint8Array(plain), new DecompressionStream("gzip")))) as BackupPayload;
  // kiểm tra hình dạng trước khi ghi đè dữ liệu trên máy
  if (p.app !== APP || !p.local || typeof p.local !== "object" || !Array.isArray(p.idb)
    || Object.entries(p.local).some(([k, v]) => !ours(k) || typeof v !== "string")) {
    throw new BackupError("File sao lưu bị hỏng.");
  }
  return p;
}

/* ---------- gom / khôi phục dữ liệu trên máy ---------- */

/** ``withFiles``: kèm file sao kê (nặng hơn). Kết quả phân tích luôn kèm để máy mới mở ra thấy số ngay. */
export async function collectBackup(withFiles: boolean): Promise<BackupPayload> {
  const local: Record<string, string> = {};
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i)!;
    if (ours(k) && k !== BACKUP_AT) local[k] = localStorage.getItem(k)!;
  }
  const entries = (await idbEntries().catch(() => [])).filter(([k]) => withFiles || !k.startsWith("files"));
  const idb = await Promise.all(entries.map(async ([k, v]) => [k, await packBlobs(v)] as [string, unknown]));
  return { app: APP, version: VERSION, createdAt: new Date().toISOString(), local, idb };
}

/** Thay toàn bộ dữ liệu HeyMai trên máy bằng bản sao lưu (đã hỏi người dùng trước). Gọi xong thì tải lại trang. */
export async function restoreBackup(p: BackupPayload): Promise<void> {
  const old = Object.fromEntries(Object.keys(localStorage).filter((k) => ours(k) && k !== BACKUP_AT).map((k) => [k, localStorage.getItem(k)!]));
  try {
    for (const k of Object.keys(old)) localStorage.removeItem(k);
    for (const [k, v] of Object.entries(p.local)) localStorage.setItem(k, v);
  } catch {
    // trình duyệt hết chỗ giữa chừng: trả lại dữ liệu cũ, không để máy ở trạng thái nửa nọ nửa kia
    for (const k of Object.keys(p.local)) localStorage.removeItem(k);
    for (const [k, v] of Object.entries(old)) localStorage.setItem(k, v);
    throw new BackupError("Trình duyệt hết chỗ lưu, chưa khôi phục được. Dữ liệu cũ vẫn giữ nguyên.");
  }
  await idbReplace(p.idb.map(([k, v]) => [k, unpackBlobs(v)]));
  localStorage.setItem(BACKUP_AT, new Date().toISOString());   // vừa khôi phục: chưa cần nhắc sao lưu ngay
}

export const backupFileName = (d = new Date()) =>
  `HeyMai-sao-luu-${String(d.getDate()).padStart(2, "0")}-${String(d.getMonth() + 1).padStart(2, "0")}-${d.getFullYear()}.txt`;   // .txt: chia sẻ qua Zalo, Drive trên điện thoại chỉ nhận vài đuôi quen thuộc
