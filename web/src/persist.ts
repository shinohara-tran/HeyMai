/* Lưu dữ liệu ngay trong trình duyệt của người dùng.
   - localStorage: hồ sơ, kế hoạch, khoản ghi tay, quy tắc, quyết định (nhỏ, dạng JSON)
   - IndexedDB: file sao kê (có thể vài MB, dạng nhị phân)
   Bộ nhớ trình duyệt có thể bị chặn (tab ẩn danh, chặn cookie): mọi hàm đều nuốt lỗi,
   app vẫn chạy, chỉ là không nhớ.

   Nhiều hồ sơ trên cùng máy (không đăng nhập): mỗi hồ sơ có bộ khoá riêng.
   Hồ sơ đầu tiên ("main") giữ nguyên tên khoá cũ để người đang dùng không mất gì.
   Đổi hồ sơ = ghi hồ sơ đang dùng rồi tải lại trang, nên mọi khoá tính một lần lúc mở app. */

export const MAIN_PROFILE = "main";
const REGISTRY = "heymai.profiles";

export interface ProfileInfo { id: string; name: string; pronoun: string; tone: string }
export interface ProfileRegistry { active: string; list: ProfileInfo[] }

export function readRegistry(): ProfileRegistry {
  try {
    const v = JSON.parse(localStorage.getItem(REGISTRY) ?? "null") as ProfileRegistry | null;
    if (v && Array.isArray(v.list) && v.list.some((p) => p.id === v.active)) return v;
  } catch {
    /* hỏng thì coi như chưa có */
  }
  return { active: MAIN_PROFILE, list: [{ id: MAIN_PROFILE, name: "", pronoun: "bạn", tone: "ink" }] };
}

export function writeRegistry(r: ProfileRegistry) {
  try { localStorage.setItem(REGISTRY, JSON.stringify(r)); } catch { /* không nhớ được thì thôi */ }
}

/** Hồ sơ đang dùng, tính một lần khi mở app. */
export const PROFILE_ID = readRegistry().active;

const BASE_KEYS = {
  settings: "vnfin.settings",      // giữ tên cũ: index.html đọc khoá này để áp giao diện trước khi vẽ
  rules: "vnfin.rules",
  plan: "heymai.plan",
  entries: "heymai.entries",
  customCategories: "heymai.customCategories",
  decisions: "heymai.decisions",
  checkin: "heymai.checkin",
  streak: "heymai.streak",          // nhật ký chuỗi chốt sổ: những ngày đã giữ chuỗi (không giới hạn 90 ngày)
  greeted: "heymai.greeted",
  savings: "heymai.savings",        // ví tiết kiệm: mục tiêu + khoản tự bỏ vào / rút ra
  tour: "heymai.tour",              // đã xem hướng dẫn những trang nào
  onboarding: "heymai.onboarding",  // đang làm quen dở: lối nào, bước mấy (đóng tab rồi mở lại thì làm tiếp)
} as const;

/** Khoá của một hồ sơ: hồ sơ chính dùng tên cũ, hồ sơ khác thêm tiền tố. index.html dùng đúng quy tắc này. */
export const keyFor = (profile: string, key: string) => (profile === MAIN_PROFILE ? key : `heymai.p.${profile}.${key}`);

export const KEYS = Object.fromEntries(
  Object.entries(BASE_KEYS).map(([name, key]) => [name, keyFor(PROFILE_ID, key)]),
) as { [K in keyof typeof BASE_KEYS]: string };

const FILES_KEY = PROFILE_ID === MAIN_PROFILE ? "files" : `files:${PROFILE_ID}`;
/** Kết quả phân tích lần gần nhất: mở app thấy số ngay, mất mạng vẫn xem được. */
const ANALYSIS_KEY = `analysis:${PROFILE_ID}`;

/** Tạo hồ sơ mới (ghi sẵn tên gọi và cách xưng hô) rồi chuyển sang hồ sơ đó. */
export function createProfile(name: string, pronoun: ProfileInfo["pronoun"], tone: string): string {
  const reg = readRegistry();
  const id = `p${Date.now().toString(36)}`;
  writeJson(keyFor(id, BASE_KEYS.settings), { nickname: name.trim(), pronoun });
  writeRegistry({ active: id, list: [...reg.list, { id, name: name.trim(), pronoun, tone }] });
  return id;
}

export function switchProfile(id: string) {
  const reg = readRegistry();
  if (!reg.list.some((p) => p.id === id)) return;
  writeRegistry({ ...reg, active: id });
  window.location.hash = "";
  window.location.reload();
}

/** Giữ tên trong danh sách hồ sơ khớp với tên gọi trong cài đặt của hồ sơ đó. */
export function renameProfile(id: string, name: string, pronoun: ProfileInfo["pronoun"]) {
  const reg = readRegistry();
  const list = reg.list.map((p) => (p.id === id ? { ...p, name, pronoun } : p));
  if (list.some((p, i) => p !== reg.list[i])) writeRegistry({ ...reg, list });
}

export function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const v = JSON.parse(raw);
    return fallback && typeof fallback === "object" && !Array.isArray(fallback) ? { ...fallback, ...v } : v;
  } catch {
    return fallback;
  }
}

export function writeJson(key: string, value: unknown) {
  try {
    if (value === null || value === undefined) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* không nhớ được thì thôi */
  }
}

/* ------------------------------------------------------------------ IndexedDB */

const DB = "heymai";
const STORE = "kv";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise<T>((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const req = fn(t.objectStore(STORE));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  }).finally(() => db.close());
}

interface StoredFile { name: string; type: string; data: Blob }

export async function saveFiles(files: File[]): Promise<void> {
  try {
    const items: StoredFile[] = files.map((f) => ({ name: f.name, type: f.type, data: f }));
    await tx("readwrite", (s) => s.put(items, FILES_KEY));
  } catch {
    /* không lưu được: lần sau phải tải lại file */
  }
}

export async function loadFiles(): Promise<File[]> {
  try {
    const items = (await tx<StoredFile[] | undefined>("readonly", (s) => s.get(FILES_KEY))) ?? [];
    return items.map((it) => new File([it.data], it.name, { type: it.type }));
  } catch {
    return [];
  }
}

export async function saveAnalysis(value: unknown): Promise<void> {
  try {
    await tx("readwrite", (s) => s.put(value, ANALYSIS_KEY));
  } catch {
    /* không lưu được thì lần sau phân tích lại từ đầu */
  }
}

export async function loadAnalysis<T>(): Promise<T | null> {
  try {
    return ((await tx<T | undefined>("readonly", (s) => s.get(ANALYSIS_KEY))) ?? null);
  } catch {
    return null;
  }
}

/** Xoá dữ liệu của hồ sơ đang dùng (các hồ sơ khác giữ nguyên).
 *  ``dropProfile``: xoá luôn hồ sơ khỏi danh sách và quay về hồ sơ chính. */
export async function clearAll(dropProfile = false): Promise<void> {
  try {
    await tx("readwrite", (s) => s.delete(FILES_KEY));
    await tx("readwrite", (s) => s.delete(ANALYSIS_KEY));
  } catch {
    /* bỏ qua */
  }
  try {
    for (const k of Object.values(KEYS)) localStorage.removeItem(k);
  } catch {
    /* bỏ qua */
  }
  if (dropProfile && PROFILE_ID !== MAIN_PROFILE) {
    const reg = readRegistry();
    writeRegistry({ active: MAIN_PROFILE, list: reg.list.filter((p) => p.id !== PROFILE_ID) });
  }
}

/* ------------------------------------------------------------------ sao lưu: đọc / ghi đè cả kho */

/** Mọi mục trong kho IndexedDB (file sao kê, kết quả phân tích của mọi hồ sơ). */
export async function idbEntries(): Promise<[string, unknown][]> {
  const db = await open();
  return new Promise<[string, unknown][]>((resolve, reject) => {
    const out: [string, unknown][] = [];
    const req = db.transaction(STORE, "readonly").objectStore(STORE).openCursor();
    req.onsuccess = () => {
      const c = req.result;
      if (!c) { resolve(out); return; }
      out.push([String(c.key), c.value]);
      c.continue();
    };
    req.onerror = () => reject(req.error);
  }).finally(() => db.close());
}

/** Xoá sạch kho rồi ghi lại các mục (khôi phục bản sao lưu). */
export async function idbReplace(entries: [string, unknown][]): Promise<void> {
  const db = await open();
  await new Promise<void>((resolve, reject) => {
    const t = db.transaction(STORE, "readwrite");
    const s = t.objectStore(STORE);
    s.clear();
    for (const [k, v] of entries) s.put(v, k);
    t.oncomplete = () => resolve();
    t.onerror = () => reject(t.error);
  }).finally(() => db.close());
}
