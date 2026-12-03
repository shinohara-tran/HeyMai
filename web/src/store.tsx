import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { analyze, ApiError } from "./api";
import { isoDay } from "./format";
import { clearAll, KEYS, loadAnalysis, loadFiles, PROFILE_ID, readJson, renameProfile, saveAnalysis, saveFiles, writeJson } from "./persist";
import { planStatus, suggestPlan, weekBlooms, type PlanStatus } from "./planMath";
import { computeStreak, EMPTY_LOG, logDay, sampleLog, type StreakLog, type StreakState } from "./streak";
import { summarizeMonths } from "./summary";
import { petalRain, withTransition } from "./motion";
import { savingsStatus, type SavingsGoal, type SavingsStatus } from "./savings";
import { normalize } from "./text";
import type { Analysis, CustomCategory, ManualEntry, MonthSummary, Plan, Rules, Transaction } from "./types";

/* ------------------------------------------------------------------ hồ sơ người dùng */

export type QuickPreset = Partial<ManualEntry> & { shared?: string };
export type ThemeMode = "light" | "dark" | "system";
export type Accent = "tim" | "hong" | "xanh" | "la" | "cam" | "do" | "ngoc" | "nau" | "den";
export type Pronoun = string;   // cách Mai gọi người dùng: "bạn", "anh", "cô"… hoặc tự gõ

/** Cặp xưng hô có sẵn: người dùng là `you`, Mai xưng `me`. Người lớn tuổi không thích bị gọi kiểu bạn bè. */
export const PRONOUNS: { you: string; me: string }[] = [
  { you: "bạn", me: "mình" }, { you: "anh", me: "em" }, { you: "chị", me: "em" },
  { you: "cô", me: "cháu" }, { you: "chú", me: "cháu" }, { you: "bác", me: "cháu" }, { you: "ông", me: "cháu" }, { you: "bà", me: "cháu" },
];
/** Mai xưng gì: theo cặp có sẵn, không thì theo ô tự gõ, không có nữa thì "em" (cài đặt cũ chỉ lưu anh / chị). */
export const selfWord = (s: Pick<Settings, "pronoun" | "me">) =>
  s.me?.trim() || PRONOUNS.find((p) => p.you === s.pronoun)?.me || "em";
export type Mode = "statement" | "plan" | "sample";

export interface Settings {
  theme: ThemeMode;
  accent: Accent;
  pronoun: Pronoun;
  me?: string;              // Mai tự xưng, chỉ có khi người dùng tự đặt cặp xưng hô
  nickname: string;
  ownerNames: string;       // tên chủ tài khoản như in trên sao kê, nhiều cách viết cách nhau bằng dấu phẩy
  wallets: string[];        // ví người dùng nói là có dùng: MB, VCB, TCB, MOMO, OTHER
  mode: Mode | null;        // bắt đầu từ sao kê, từ kế hoạch, hay đang xem dữ liệu mẫu
  onboarded: boolean;
  reminderTime: string;     // giờ nhắc chốt sổ qua lịch điện thoại, "21:00"
  reminderAt: string | null; // ngày đã thêm nhắc vào lịch (để thôi gợi ý)
  view: string;             // đang xem tiền của ví nào: "all" hoặc mã nguồn (MB, VCB, TCB, MOMO, MANUAL)
}

/** Bản cũ có chế độ "amoled" (Đen tuyền là chế độ): nay là chế độ tối + màu chủ đạo "den", để các màu khác vẫn chọn được ở chế độ tối thường. */
export function migrateSettings(s: Settings): Settings {
  return (s.theme as string) === "amoled" ? { ...s, theme: "dark", accent: "den" } : s;
}

const DEFAULT_SETTINGS: Settings = {
  theme: "system", accent: "tim", pronoun: "bạn", nickname: "", ownerNames: "",
  wallets: [], mode: null, onboarded: false, reminderTime: "21:00", reminderAt: null, view: "all",
};

export interface Decisions { confirm: string[]; reject: string[] }
const NO_DECISIONS: Decisions = { confirm: [], reject: [] };

/* ------------------------------------------------------------------ điều hướng */

export type Route = "chao" | "lam-quen" | "tong-quan" | "ke-hoach" | "giao-dich" | "day-em" | "chuyen-vi" | "bao-cao" | "cai-dat";
const ROUTES: Route[] = ["chao", "lam-quen", "tong-quan", "ke-hoach", "giao-dich", "day-em", "chuyen-vi", "bao-cao", "cai-dat"];
const routeFromHash = (fallback: Route): Route => {
  const h = window.location.hash.replace(/^#\/?/, "").split("?")[0] as Route;
  return ROUTES.includes(h) ? h : fallback;
};
/** Tham số nằm ngay trên địa chỉ (#/giao-dich?filter=unknown) để tải lại trang hay bấm Back vẫn giữ. */
const paramsFromHash = (): Record<string, string> =>
  Object.fromEntries(new URLSearchParams(window.location.hash.split("?")[1] ?? ""));

/* ------------------------------------------------------------------ thông báo */

export type Mood = "chao-don" | "huong-dan" | "thanh-cong" | "nhac-nho" | "an-mung" | "buon" | "dang-phan-tich" | "tim-thay" | "dat-muc-tieu" | "tam-biet"
  | "suy-nghi" | "buon-ngu" | "phong-ma" | "like" | "om-heo" | "che-mat" | "ngai-ngung" | "cam-on";
export interface Toast { id: number; text: string; kind?: "info" | "error"; mood?: Mood }

/* ------------------------------------------------------------------ kho chung */

/** Mọi thứ gửi lên máy chủ mỗi lần phân tích */
interface RunState {
  mode: Mode | null;
  files: File[];
  rules: Rules;
  owners: string;
  entries: ManualEntry[];
  sampleEntries: ManualEntry[];
  customCategories: CustomCategory[];
  decisions: Decisions;
}

interface Store {
  settings: Settings;
  updateSettings: (patch: Partial<Settings>) => void;
  resolvedTheme: "light" | "dark";
  you: string;
  You: string;
  me: string;               // Mai tự xưng: mình / em / cháu…
  Me: string;
  name: string;

  data: Analysis | null;
  loading: boolean;
  error: string | null;
  files: File[];
  needsReupload: boolean;
  retry: () => void;
  reanalyze: () => Promise<void>;

  startStatement: (files: File[]) => Promise<Analysis | null>;
  startPlanMode: () => Promise<boolean>;
  useSample: () => Promise<void>;
  exitSample: () => void;
  resetAll: (dropProfile?: boolean) => Promise<void>;
  profileId: string;

  rules: Rules;
  teach: (entries: Rules) => Promise<boolean>;
  removeRule: (keyword: string) => Promise<void>;
  clearRules: () => Promise<void>;

  plan: Plan | null;
  setPlan: (p: Plan | null) => void;
  status: PlanStatus | null;
  entries: ManualEntry[];
  saveEntry: (e: ManualEntry) => Promise<boolean>;
  removeEntry: (id: string) => Promise<void>;
  customCategories: CustomCategory[];
  addCustomCategory: (name: string, group: CustomCategory["group"]) => Promise<string | null>;
  /** Đổi tên (name) hoặc xoá (null) mục riêng. Trả câu báo lỗi nếu không làm được (mục đang được dùng). */
  editCustomCategory: (code: string, name: string | null) => Promise<string | null>;
  decisions: Decisions;
  decideTransfer: (key: string | string[], choice: "confirm" | "reject") => Promise<void>;
  clearDecisions: () => Promise<void>;
  lastCheckin: string | null;
  markCheckin: () => void;
  unmarkCheckin: () => void;
  bloom: ReturnType<typeof weekBlooms> | null;
  checkinDays: string[];
  /** Chuỗi chốt sổ: chỉ có khi đã có kế hoạch */
  streak: StreakState | null;
  /** Ghi nhận hôm nay đã giữ chuỗi (chốt sổ, ghi một khoản trong ngày) */
  markActive: () => void;
  /** Chốt bù những ngày lỡ để nối lại chuỗi vừa đứt */
  repairStreak: (days: string[]) => void;
  /** Ví tiết kiệm (chậu mai ở góc màn hình) */
  savings: SavingsGoal | null;
  setSavings: (g: SavingsGoal | null) => void;
  savingsInfo: SavingsStatus | null;

  today: Date;
  todayKey: string;

  month: string | null;
  setMonth: (m: string) => void;
  current: MonthSummary | null;
  previous: MonthSummary | null;
  /** Đang xem một ví: giao dịch và số liệu tháng chỉ của ví đó. Kế hoạch, chuỗi, "còn tiêu được" luôn tính mọi ví. */
  view: string;
  setView: (v: string) => void;
  viewTx: Transaction[];
  months: MonthSummary[];

  route: Route;
  navigate: (r: Route, params?: Record<string, string>) => void;
  routeParams: Record<string, string>;

  uploadOpen: boolean;
  setUploadOpen: (v: boolean) => void;
  /** ``shared``: chữ chia sẻ từ app khác (tin nhắn ngân hàng), Ghi nhanh đọc và điền sẵn */
  quickAdd: QuickPreset | null;
  openQuickAdd: (preset?: QuickPreset) => void;
  closeQuickAdd: () => void;
  /** Vừa dạy một khoản tiền vào (người nhà gửi, làm thêm): hỏi có cộng vào túi tiêu tháng này không */
  incomeAsk: { amount: number; from: string } | null;
  setIncomeAsk: (v: { amount: number; from: string } | null) => void;

  toasts: Toast[];
  toast: (t: Omit<Toast, "id">) => void;
  dismissToast: (id: number) => void;
}

const Ctx = createContext<Store | null>(null);

export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error("useStore phải nằm trong <StoreProvider>");
  return s;
}

/** Số việc đang chờ người dùng: nhóm giao dịch chưa rõ, cặp tự chuyển cần xem lại */
export function usePending() {
  const { data } = useStore();
  return useMemo(() => ({
    teach: data ? new Set(data.transactions.filter((t) => t.keyword).map((t) => `${t.keyword}|${t.direction}`)).size : 0,
    review: data ? data.transfers.filter((p) => !p.confirmed && (p.status === "review" || p.ambiguous)).length : 0,
  }), [data]);
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<Settings>(() => migrateSettings(readJson(KEYS.settings, DEFAULT_SETTINGS)));
  const [rules, setRules] = useState<Rules>(() => readJson<Rules>(KEYS.rules, {}));
  const [realPlan, setRealPlan] = useState<Plan | null>(() => readJson<Plan | null>(KEYS.plan, null));
  const [realEntries, setRealEntries] = useState<ManualEntry[]>(() => readJson<ManualEntry[]>(KEYS.entries, []));
  // Dữ liệu mẫu: kế hoạch và khoản ghi tay chỉ giữ trong bộ nhớ, không trộn vào dữ liệu thật.
  const [samplePlan, setSamplePlan] = useState<Plan | null>(null);
  const [realSavings, setRealSavings] = useState<SavingsGoal | null>(() => readJson<SavingsGoal | null>(KEYS.savings, null));
  const [sampleSavings, setSampleSavings] = useState<SavingsGoal | null>(null);
  const [sampleEntries, setSampleEntries] = useState<ManualEntry[]>([]);
  const [customCategories, setCustom] = useState<CustomCategory[]>(() => readJson<CustomCategory[]>(KEYS.customCategories, []));
  const [decisions, setDecisions] = useState<Decisions>(() => readJson<Decisions>(KEYS.decisions, NO_DECISIONS));
  // Những ngày đã chốt sổ buổi tối (cho cành mai). Dữ liệu mẫu giữ riêng trong bộ nhớ.
  const [realCheckins, setRealCheckins] = useState<string[]>(() => {
    const v = readJson<{ last: string | null; days?: string[] }>(KEYS.checkin, { last: null, days: [] });
    return v.days?.length ? v.days : v.last ? [v.last] : [];
  });
  const [sampleCheckins, setSampleCheckins] = useState<string[]>([]);
  // Nhật ký chuỗi. Lần đầu: lấy luôn những ngày đã chốt sổ trước đây để không ai mất chuỗi khi cập nhật.
  const [realStreak, setRealStreak] = useState<StreakLog>(() => {
    const saved = readJson<StreakLog | null>(KEYS.streak, null);
    if (saved && Array.isArray(saved.days)) return { days: saved.days, repaired: saved.repaired ?? [] };
    const v = readJson<{ last: string | null; days?: string[] }>(KEYS.checkin, { last: null, days: [] });
    return { days: [...new Set(v.days?.length ? v.days : v.last ? [v.last] : [])].sort(), repaired: [] };
  });
  const [sampleStreak, setSampleStreak] = useState<StreakLog | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [needsReupload, setNeedsReupload] = useState(false);

  const [data, setData] = useState<Analysis | null>(null);
  const [loading, setLoading] = useState(settings.mode !== null);
  const [error, setError] = useState<string | null>(null);
  const [month, setMonthState] = useState<string | null>(null);
  // Làm quen dở (kể cả người dùng từ trước khi có khoá onboarding: đã đọc sao kê / bật kế hoạch) thì mở lại làm tiếp.
  const home: Route = settings.onboarded || settings.mode === "sample" ? "tong-quan"
    : readJson(KEYS.onboarding, null) || settings.mode ? "lam-quen" : "chao";
  const [route, setRoute] = useState<Route>(() => routeFromHash(home));
  const routeRef = useRef(route);       // trang đang tới (đặt ngay, trước khi chuyển cảnh xong)
  const [routeParams, setRouteParams] = useState<Record<string, string>>(paramsFromHash);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [quickAdd, setQuickAdd] = useState<QuickPreset | null>(null);
  const [incomeAsk, setIncomeAsk] = useState<{ amount: number; from: string } | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [systemDark, setSystemDark] = useState(() => matchMedia("(prefers-color-scheme: dark)").matches);
  const toastId = useRef(0);
  const request = useRef(0);

  const isSample = settings.mode === "sample";
  const you = settings.pronoun.trim() || "bạn";
  const You = you.charAt(0).toUpperCase() + you.slice(1);
  const me = selfWord(settings);
  const Me = me.charAt(0).toUpperCase() + me.slice(1);
  const name = settings.nickname || (isSample ? "An" : "");
  const plan = isSample ? samplePlan : realPlan;
  const savings = isSample ? sampleSavings : realSavings;
  const entries = isSample ? sampleEntries : realEntries;
  const checkinDays = isSample ? sampleCheckins : realCheckins;
  const lastCheckin = checkinDays.length ? checkinDays[checkinDays.length - 1] : null;

  /* ---------- giao diện ---------- */
  useEffect(() => {
    const mq = matchMedia("(prefers-color-scheme: dark)");
    const on = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  const resolvedTheme = settings.theme === "system" ? (systemDark ? "dark" : "light") : settings.theme;
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = resolvedTheme;
    root.dataset.accent = settings.accent;
  }, [resolvedTheme, settings.accent]);

  const updateSettings = useCallback((patch: Partial<Settings>) => {
    setSettings((s) => {
      const next = { ...s, ...patch };
      writeJson(KEYS.settings, next);
      if (patch.nickname !== undefined || patch.pronoun !== undefined) renameProfile(PROFILE_ID, next.nickname, next.pronoun);
      return next;
    });
  }, []);

  /* ---------- thông báo ---------- */
  const dismissToast = useCallback((id: number) => setToasts((ts) => ts.filter((t) => t.id !== id)), []);
  const toast = useCallback((t: Omit<Toast, "id">) => {
    const id = ++toastId.current;
    setToasts((ts) => [...ts.slice(-2), { ...t, id }]);
    window.setTimeout(() => dismissToast(id), t.kind === "error" ? 6500 : 4200);
  }, [dismissToast]);

  /* ---------- phân tích ---------- */
  const latest = useRef<RunState>(null as unknown as RunState);
  latest.current = {
    mode: settings.mode, files, rules, owners: settings.ownerNames,
    entries: realEntries, sampleEntries, customCategories, decisions,
  };

  /** Gửi trạng thái mới nhất (đè thêm `patch`) lên máy chủ. Trả về kết quả nếu thành công. */
  const run = useCallback(async (patch: Partial<RunState> = {}, newData = false): Promise<Analysis | null> => {
    const st = { ...latest.current, ...patch };
    if (!st.mode) { setLoading(false); return null; }
    const sample = st.mode === "sample";
    const id = ++request.current;
    setLoading(true);
    setError(null);
    try {
      const result = await analyze({
        sample,
        planOnly: st.mode === "plan" || (st.mode === "statement" && st.files.length === 0),
        files: st.mode === "statement" ? st.files : [],
        ownerNames: sample ? "" : st.owners,   // dữ liệu mẫu có chủ tài khoản riêng
        rules: st.rules,
        entries: sample ? st.sampleEntries : st.entries,
        customCategories: st.customCategories,
        decisions: st.decisions,
      });
      if (id !== request.current) return null;
      setData(result);
      if (!sample) void saveAnalysis(result);
      setMonthState((m) => {
        const months = result.months.map((x) => x.month);
        return !newData && m && months.includes(m) ? m : months[months.length - 1] ?? null;
      });
      return result;
    } catch (e) {
      if (id !== request.current) return null;
      setError(e instanceof ApiError ? e.message : "Có lỗi không mong muốn khi phân tích.");
      return null;
    } finally {
      if (id === request.current) setLoading(false);
    }
  }, []);
  const runOk = useCallback(async (patch: Partial<RunState> = {}, newData = false) => (await run(patch, newData)) !== null, [run]);

  // Mở app: hiện ngay kết quả lần trước (nếu có), rồi lấy lại file sao kê đã lưu và phân tích lại.
  // Phân tích lại lỗi (mất mạng, máy chủ tắt) thì vẫn xem được bản lần trước.
  useEffect(() => {
    (async () => {
      const cached = settings.mode && settings.mode !== "sample" ? await loadAnalysis<Analysis>() : null;
      if (cached && request.current === 0) {
        setData(cached);
        setMonthState(cached.months[cached.months.length - 1]?.month ?? null);
      }
      let ok: Analysis | null = null;
      if (settings.mode === "statement") {
        const saved = await loadFiles();
        setFiles(saved);
        if (saved.length === 0) setNeedsReupload(true);
        ok = await run({ files: saved }, true);
      } else if (settings.mode) {
        ok = await run({}, true);
      }
      if (!ok && cached) toast({ text: `${Me} chưa kết nối được máy chủ, đang cho xem số liệu lần trước nha.`, mood: "buon" });
    })();
    // chỉ chạy một lần khi mở app
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Dữ liệu mẫu: tự lập một kế hoạch gợi ý từ chính dữ liệu mẫu để xem được vòng lặp hằng ngày.
  useEffect(() => {
    if (isSample && data?.meta.mode === "sample" && !samplePlan) setSamplePlan(suggestPlan(data.months, data.taxonomy, data));
    // Ví tiết kiệm mẫu: mục tiêu đặt từ tháng đầu, đã đi được khoảng 60% để thấy chậu mai đang lớn.
    if (isSample && data?.meta.mode === "sample" && !sampleSavings && data.months.length) {
      const goal: SavingsGoal = { name: "Quỹ dự phòng", target: 0, deadline: null, start: `${data.months[0].month}-01`, moves: [] };
      const saved = savingsStatus({ ...goal, target: 1 }, data.transactions, data.taxonomy, new Date(), null).saved;
      setSampleSavings({ ...goal, target: Math.max(5_000_000, Math.round(saved / 0.6 / 1_000_000) * 1_000_000) });
    }
  }, [isSample, data, samplePlan, sampleSavings]);

  const retry = useCallback(() => { void run(); }, [run]);
  const reanalyze = useCallback(async () => { await run(); }, [run]);

  const startStatement = useCallback(async (next: File[]) => {
    const result = await run({ mode: "statement", files: next }, true);
    if (result) {
      setFiles(next);
      setNeedsReupload(false);
      void saveFiles(next);
      updateSettings({ mode: "statement" });
    }
    return result;
  }, [run, updateSettings]);

  const startPlanMode = useCallback(async () => {
    const ok = await runOk({ mode: "plan", files: [] }, true);
    if (ok) updateSettings({ mode: "plan" });
    return ok;
  }, [runOk, updateSettings]);

  const useSample = useCallback(async () => {
    updateSettings({ mode: "sample" });
    setSamplePlan(null);
    setSampleSavings(null);
    setSampleEntries([]);
    setSampleCheckins([]);
    setSampleStreak(null);
    await run({ mode: "sample", sampleEntries: [] }, true);
  }, [run, updateSettings]);

  const exitSample = useCallback(() => {
    request.current++;           // bỏ qua kết quả phân tích mẫu còn đang chạy
    setData(null);
    setLoading(false);
    setSamplePlan(null);
    setSampleEntries([]);
    setSampleCheckins([]);
    setSampleStreak(null);
    updateSettings({ mode: null, onboarded: false });
    window.location.hash = "/chao";
    setRoute("chao");
  }, [updateSettings]);

  const resetAll = useCallback(async (dropProfile = false) => {
    await clearAll(dropProfile);
    window.location.hash = "";
    window.location.reload();
  }, []);

  /* ---------- quy tắc ---------- */
  const teach = useCallback(async (add: Rules) => {
    const next = { ...latest.current.rules };
    for (const [k, v] of Object.entries(add)) next[k.trim().toUpperCase()] = v;
    const ok = await runOk({ rules: next });
    if (ok) { setRules(next); writeJson(KEYS.rules, next); }
    return ok;
  }, [runOk]);

  const removeRule = useCallback(async (keyword: string) => {
    const next = { ...latest.current.rules };
    delete next[keyword];
    setRules(next);
    writeJson(KEYS.rules, next);
    await run({ rules: next });
  }, [run]);

  const clearRules = useCallback(async () => {
    setRules({});
    writeJson(KEYS.rules, {});
    await run({ rules: {} });
  }, [run]);

  /* ---------- kế hoạch, ghi tay, danh mục riêng, quyết định ---------- */
  const setSavings = useCallback((g: SavingsGoal | null) => {
    if (latest.current.mode === "sample") { setSampleSavings(g); return; }
    setRealSavings(g);
    writeJson(KEYS.savings, g);
  }, []);

  const setPlan = useCallback((p: Plan | null) => {
    if (latest.current.mode === "sample") { setSamplePlan(p); return; }
    const next = p && !p.createdAt ? { ...p, createdAt: isoDay(new Date()) } : p;
    setRealPlan(next);
    writeJson(KEYS.plan, next);
  }, []);

  // Khoản ghi tay là dữ liệu của người dùng: lưu ngay, kể cả khi máy chủ lỗi.
  const saveEntry = useCallback(async (e: ManualEntry) => {
    const sample = latest.current.mode === "sample";
    const cur = sample ? latest.current.sampleEntries : latest.current.entries;
    const next = cur.some((x) => x.id === e.id) ? cur.map((x) => (x.id === e.id ? e : x)) : [...cur, e];
    if (sample) {
      setSampleEntries(next);
      return runOk({ sampleEntries: next });
    }
    setRealEntries(next);
    writeJson(KEYS.entries, next);
    return runOk({ entries: next });
  }, [runOk]);

  const removeEntry = useCallback(async (id: string) => {
    if (latest.current.mode === "sample") {
      const next = latest.current.sampleEntries.filter((x) => x.id !== id);
      setSampleEntries(next);
      await run({ sampleEntries: next });
      return;
    }
    const next = latest.current.entries.filter((x) => x.id !== id);
    setRealEntries(next);
    writeJson(KEYS.entries, next);
    await run({ entries: next });
  }, [run]);

  const addCustomCategory = useCallback(async (name: string, group: CustomCategory["group"]) => {
    const base = "rieng_" + normalize(name).toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 24);
    const taken = new Set([...(data?.taxonomy.map((c) => c.code) ?? []), ...latest.current.customCategories.map((c) => c.code)]);
    let code = base === "rieng_" ? "rieng_muc" : base;
    for (let i = 2; taken.has(code); i++) code = `${base}_${i}`;
    const next = [...latest.current.customCategories, { code, name: name.trim(), group }];
    const ok = await runOk({ customCategories: next });
    if (!ok) return null;
    setCustom(next);
    writeJson(KEYS.customCategories, next);
    return code;
  }, [runOk, data]);

  const editCustomCategory = useCallback(async (code: string, name: string | null) => {
    const cur = latest.current;
    if (name === null) {
      // Mục đang được dùng thì không xoá: khoản ghi tay, luật đã dạy, túi trong kế hoạch sẽ mất chỗ về.
      const used = cur.entries.filter((e) => e.category === code).length + cur.sampleEntries.filter((e) => e.category === code).length;
      const taught = Object.values(cur.rules).filter((c) => c === code).length;
      const inPlan = !!plan && ((plan.budgets[code] ?? 0) > 0 || plan.fixed.some((f) => f.category === code));
      if (used || taught || inPlan) {
        return `Mục này đang dùng ở ${[used && `${used} khoản ghi tay`, taught && `${taught} quy tắc đã dạy`, inPlan && "kế hoạch"].filter(Boolean).join(", ")}. Chuyển những chỗ đó sang mục khác rồi xoá nha.`;
      }
    } else if (!name.trim()) return "Tên mục không được để trống.";
    const next = name === null ? cur.customCategories.filter((c) => c.code !== code)
      : cur.customCategories.map((c) => (c.code === code ? { ...c, name: name.trim().slice(0, 40) } : c));
    if (!(await runOk({ customCategories: next }))) return "Chưa lưu được, thử lại nha.";
    setCustom(next);
    writeJson(KEYS.customCategories, next);
    if (name === null && plan && code in plan.budgets) {    // túi 0đ của mục vừa xoá: bỏ khỏi kế hoạch luôn
      const budgets = { ...plan.budgets }; delete budgets[code];
      setPlan({ ...plan, budgets });
    }
    return null;
  }, [runOk, plan, setPlan]);

  const decideTransfer = useCallback(async (key: string | string[], choice: "confirm" | "reject") => {
    const keys = Array.isArray(key) ? key : [key];
    const cur = latest.current.decisions;
    const next = {
      confirm: choice === "confirm" ? [...new Set([...cur.confirm, ...keys])] : cur.confirm.filter((k) => !keys.includes(k)),
      reject: choice === "reject" ? [...new Set([...cur.reject, ...keys])] : cur.reject.filter((k) => !keys.includes(k)),
    };
    setDecisions(next);
    writeJson(KEYS.decisions, next);
    await run({ decisions: next });
  }, [run]);

  const clearDecisions = useCallback(async () => {
    setDecisions(NO_DECISIONS);
    writeJson(KEYS.decisions, NO_DECISIONS);
    await run({ decisions: NO_DECISIONS });
  }, [run]);

  /* ---------- ngày "hôm nay" ---------- */
  // Dữ liệu mẫu nằm ở quá khứ: giả sử hôm nay là 20 giờ tối ngày 20 của tháng mới nhất trong dữ liệu.
  const today = useMemo(() => {
    if (isSample && data?.months.length) {
      const last = data.months[data.months.length - 1].month;
      return new Date(Number(last.slice(0, 4)), Number(last.slice(5, 7)) - 1, 20, 20);
    }
    return new Date();
  }, [isSample, data]);
  const todayKey = isoDay(today);

  /* ---------- chuỗi chốt sổ ---------- */
  // Dữ liệu mẫu: dựng sẵn một chuỗi 13 ngày (có một ngày hạt mai giữ giúp) để xem được cả vòng lặp.
  useEffect(() => {
    if (isSample && data?.meta.mode === "sample" && !sampleStreak) setSampleStreak(sampleLog(todayKey));
  }, [isSample, data, sampleStreak, todayKey]);
  const streakLog = isSample ? sampleStreak ?? EMPTY_LOG : realStreak;
  const streak = useMemo(() => (plan ? computeStreak(streakLog, todayKey) : null), [plan, streakLog, todayKey]);

  const updateStreak = useCallback((f: (l: StreakLog) => StreakLog) => {
    const before = computeStreak(streakLog, todayKey);
    const nextLog = f(streakLog);
    if (nextLog === streakLog) return;
    if (isSample) setSampleStreak(nextLog);
    else { setRealStreak(nextLog); writeJson(KEYS.streak, nextLog); }
    // Ăn mừng mốc mới và hạt mai mới (chỉ khi đang có kế hoạch, tức là đang dùng chuỗi)
    if (!plan) return;
    const after = computeStreak(nextLog, todayKey);
    const milestone = after.reached.find((m) => !before.reached.some((x) => x.id === m.id));
    if (milestone) petalRain();
    if (milestone) toast({ text: `Đạt mốc “${milestone.name}”: ${milestone.note}! ${Me} cắm thêm vào vườn mai rồi nha 🌸`, mood: "an-mung" });
    else if (after.seeds > before.seeds) toast({ text: `Đủ ${after.current} ngày liền, ${you} được thêm một hạt mai. Lỡ quên một hôm, hạt mai giữ chuỗi giúp ${you}.`, mood: "an-mung" });
  }, [streakLog, todayKey, isSample, plan, toast, you]);

  const markActive = useCallback(() => updateStreak((l) => (l.days.includes(todayKey) ? l : logDay(l, todayKey))), [updateStreak, todayKey]);
  const repairStreak = useCallback((days: string[]) => updateStreak((l) => days.reduce((acc, d) => logDay(acc, d, true), l)), [updateStreak]);

  const markCheckin = useCallback(() => {
    markActive();
    if (isSample) { setSampleCheckins((d) => (d.includes(todayKey) ? d : [...d, todayKey])); return; }
    setRealCheckins((d) => {
      const next = (d.includes(todayKey) ? d : [...d, todayKey]).slice(-90);
      writeJson(KEYS.checkin, { last: todayKey, days: next });
      return next;
    });
  }, [todayKey, isSample, markActive]);

  /** Lỡ bấm chốt sổ: bỏ chốt hôm nay (chỉ hôm nay, ngày cũ giữ nguyên để chuỗi không bị sửa ngược). */
  const unmarkCheckin = useCallback(() => {
    // Hôm nay chưa ghi khoản nào thì ngày giữ chuỗi chỉ đến từ lần chốt này: bỏ luôn (hạt mai vừa thưởng cũng tính lại).
    const own = isSample ? latest.current.sampleEntries : latest.current.entries;
    if (!own.some((e) => e.date.startsWith(todayKey))) updateStreak((l) => ({ ...l, days: l.days.filter((d) => d !== todayKey) }));
    if (isSample) { setSampleCheckins((d) => d.filter((x) => x !== todayKey)); return; }
    setRealCheckins((d) => {
      const next = d.filter((x) => x !== todayKey);
      writeJson(KEYS.checkin, { last: next[next.length - 1] ?? null, days: next });
      return next;
    });
  }, [todayKey, isSample, updateStreak]);

  const status = useMemo(
    () => (plan && data ? planStatus(plan, data.transactions, data.taxonomy, today) : null),
    [plan, data, today]);
  const savingsInfo = useMemo(
    () => (savings && data ? savingsStatus(savings, data.transactions, data.taxonomy, today, status?.leftMonth ?? null) : null),
    [savings, data, today, status]);
  // Chậu vừa trổ bông ngay trong lúc dùng (không phải lúc mở app): mưa cánh mai, như mốc chuỗi.
  const potWas = useRef<string | null>(null);
  useEffect(() => {
    const now = savingsInfo?.state ?? null;
    if (now === "no" && potWas.current && potWas.current !== "no") petalRain();
    potWas.current = now;
  }, [savingsInfo?.state]);
  const bloom = useMemo(
    () => (plan && data ? weekBlooms(plan, data.transactions, data.taxonomy, today, checkinDays) : null),
    [plan, data, today, checkinDays]);

  /* ---------- xem theo ví ---------- */
  const sources = useMemo(() => new Set(data?.transactions.map((t) => t.source) ?? []), [data]);
  const view = settings.view !== "all" && sources.has(settings.view as Transaction["source"]) ? settings.view : "all";
  const setView = useCallback((v: string) => updateSettings({ view: v }), [updateSettings]);
  const viewTx = useMemo(() => (!data ? [] : view === "all" ? data.transactions : data.transactions.filter((t) => t.source === view)), [data, view]);
  const months = useMemo(() => (!data ? [] : view === "all" ? data.months : summarizeMonths(viewTx, data.taxonomy)), [data, view, viewTx]);

  /* ---------- tháng ---------- */
  const { current, previous } = useMemo(() => {
    if (!month) return { current: null, previous: null };
    const i = months.findIndex((m) => m.month === month);
    if (i < 0) return { current: months[months.length - 1] ?? null, previous: months[months.length - 2] ?? null };
    return { current: months[i], previous: i > 0 ? months[i - 1] : null };
  }, [months, month]);

  /* ---------- điều hướng ---------- */
  useEffect(() => {
    const on = () => {
      const r = routeFromHash(home);
      // Bấm Back / Tiến của trình duyệt: có chuyển cảnh nếu thật sự sang trang khác.
      if (r === routeRef.current) setRouteParams(paramsFromHash());
      else { routeRef.current = r; withTransition(() => { setRoute(r); setRouteParams(paramsFromHash()); }); }
    };
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, [home]);
  const navigate = useCallback((r: Route, params: Record<string, string> = {}) => {
    setRouteParams(params);
    const q = new URLSearchParams(params).toString();
    const target = q ? `${r}?${q}` : r;
    const same = r === routeRef.current;
    routeRef.current = r;                 // để sự kiện hashchange ngay sau đây không chuyển cảnh lần nữa
    const go = () => { setRoute(r); window.scrollTo({ top: 0 }); };
    if (same) go(); else withTransition(go);
    if (window.location.hash.replace(/^#\/?/, "") !== target) window.location.hash = `/${target}`;
  }, []);


  const value: Store = {
    settings, updateSettings, resolvedTheme, you, You, me, Me, name,
    data, loading, error, files, needsReupload, retry, reanalyze,
    startStatement, startPlanMode, useSample, exitSample, resetAll, profileId: PROFILE_ID,
    rules, teach, removeRule, clearRules,
    plan, setPlan, status, entries, saveEntry, removeEntry, customCategories, addCustomCategory, editCustomCategory,
    decisions, decideTransfer, clearDecisions, lastCheckin, markCheckin, unmarkCheckin, bloom, checkinDays,
    streak, markActive, repairStreak, savings, setSavings, savingsInfo,
    today, todayKey,
    month, setMonth: setMonthState, current, previous, view, setView, viewTx, months,
    route, navigate, routeParams,
    uploadOpen, setUploadOpen,
    quickAdd, openQuickAdd: (preset = {}) => setQuickAdd(preset), closeQuickAdd: () => setQuickAdd(null),
    incomeAsk, setIncomeAsk,
    toasts, toast, dismissToast,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
