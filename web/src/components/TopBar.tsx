/* Thanh trên cùng (B+): một nút đổi cả hồ sơ lẫn ví đang xem, chuỗi chốt sổ, chuông gom việc đang chờ.
   Trên máy tính: tiêu đề trang bên trái, ô tìm giao dịch + chuỗi + chuông bên phải (nút đổi hồ sơ nằm ở thanh bên). */
import { ArrowLeftRight, Bell, CalendarCheck, ChevronDown, ChevronRight, CircleAlert, FileUp, LayoutGrid, Moon, Pencil, Plus, Search, Settings, Sparkles, TrendingDown, TrendingUp, ShieldCheck, User } from "lucide-react";
import { lastBackupAt } from "./Backup";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { dateFull, dateShort, isoDay, monthKeyOf, monthName, pct, SOURCE_NAME, vnd, vndShort } from "../format";
import { createProfile, readRegistry, renameProfile, switchProfile, type ProfileInfo } from "../persist";
import { recentChanges } from "../recurring";
import { PRONOUNS, useStore, type Route } from "../store";
import { CHECKIN_HOUR } from "./Checkin";
import { Bloom } from "./Flower";
import { usePending } from "./Nav";
import { PotChip } from "./Savings";
import { Garden } from "./Streak";
import { afterSheetClose, Avatar, Sheet } from "./ui";

/* ------------------------------------------------------------------ việc đang chờ (chuông) */

export interface Task { key: string; icon: ReactNode; title: string; detail: ReactNode; tone?: "pink" | "neutral"; go: () => void }

const tile = (tone: string, icon: ReactNode) => <span className={`icon-tile tone-${tone}`} aria-hidden="true">{icon}</span>;

/** Mọi việc đang chờ người dùng, theo thứ tự nên làm. Trang chủ và chuông dùng chung. */
export function useTasks(): Task[] {
  const { data, settings, needsReupload, setUploadOpen, navigate, today, todayKey, entries, you, You, plan, lastCheckin, route, me, Me } = useStore();
  const pending = usePending();
  const lastStatement = useMemo(() => {
    const t = data?.transactions.filter((x) => x.source !== "MANUAL").slice(-1)[0];
    return t ? t.time.slice(0, 10) : null;
  }, [data]);
  if (!data) return [];

  const items: Task[] = [];
  const go = (r: Route, after?: () => void) => () => { navigate(r); if (after) setTimeout(after, 140); };
  if (plan && lastCheckin !== todayKey && today.getHours() >= CHECKIN_HOUR) items.push({
    key: "chot", tone: "neutral", icon: tile("amber", <CalendarCheck size={20} />), title: "Chốt sổ hôm nay",
    detail: `Xem lại con số rồi bấm “Đủ rồi” là giữ chuỗi. Chưa tới 10 giây.`,
    go: go("tong-quan", () => document.getElementById("chot-so")?.scrollIntoView({ behavior: "smooth", block: "center" })),
  });
  if (needsReupload && settings.mode === "statement") items.push({
    key: "re", icon: tile("amber", <CircleAlert size={20} />), title: `${Me} chưa thấy file sao kê đã lưu`,
    detail: `Trình duyệt không giữ được file. ${You} tải lại giúp ${me} nha.`, tone: "pink", go: () => setUploadOpen(true),
  });
  // Hết một tháng mà sao kê chưa phủ tới cuối tháng đó: nhắc tải sao kê mới để khớp các khoản ghi tay.
  const prevEnd = isoDay(new Date(today.getFullYear(), today.getMonth(), 0));
  if (settings.mode === "statement" && lastStatement && lastStatement < prevEnd) {
    const unmatched = entries.filter((e) => e.date.slice(0, 10) > lastStatement).length;
    items.push({
      key: "stale", icon: tile("blue", <FileUp size={20} />),
      title: `Tải sao kê ${monthName(monthKeyOf(new Date(today.getFullYear(), today.getMonth() - 1, 1)))} nha`,
      detail: <>Sao kê mới nhất đến {dateFull(lastStatement)}.{unmatched ? ` ${Me} sẽ khớp ${unmatched} khoản ${you} ghi tay với sao kê.` : ""}</>,
      go: () => setUploadOpen(true),
    });
  }
  if (pending.teach > 0) items.push({
    key: "teach", tone: "neutral", icon: <Avatar />, title: `Có ${pending.teach} nhóm giao dịch ${me} chưa rõ`,
    detail: `${You} dạy ${me} một lần, các tháng sau ${me} tự nhớ.`, go: go("day-em"),
  });
  // Dịch vụ vừa đổi giá (2 tháng gần đây): người dùng hay không để ý tới khi đã bị trừ cả năm.
  for (const { s, c } of recentChanges(data.recurring, today).slice(0, 2)) items.push({
    key: `gia-${s.id}-${c.date}`, tone: "neutral",
    icon: tile(c.up ? "amber" : "teal", c.up ? <TrendingUp size={20} /> : <TrendingDown size={20} />),
    title: `${s.name} ${c.up ? "tăng" : "giảm"} giá ${pct(Math.abs(c.new - c.old), c.old)}`,
    detail: <>Từ {dateShort(c.date)}: {vnd(c.old)} → {vnd(c.new)}{c.confirmed ? "" : " (mới thấy một lần)"}. {c.up ? `${You} còn dùng thường xuyên không?` : "Đỡ được chút rồi nè!"}</>,
    go: go("bao-cao", () => document.getElementById("dinh-ky")?.scrollIntoView({ behavior: "smooth", block: "start" })),
  });
  // Đầu tháng (ngày 1–7): mời xem tổng kết tháng trước.
  const prevMonth = monthKeyOf(new Date(today.getFullYear(), today.getMonth() - 1, 1));
  if (today.getDate() <= 7 && data.months.some((m) => m.month === prevMonth)) items.push({
    key: "recap", tone: "neutral", icon: tile("violet", <Sparkles size={20} />),
    title: `Tổng kết ${monthName(prevMonth)} đã có`, detail: "Bao nhiêu ngày nở hoa, túi nào lố, tháng này chỉnh gì.",
    go: () => navigate("bao-cao", { recap: prevMonth }),
  });
  // Chưa sao lưu, hoặc lần gần nhất đã quá 7 ngày, mà trên máy có thứ đáng giữ: nhắc trước khi lỡ hỏng máy.
  const backedUp = lastBackupAt();
  if (settings.mode !== "sample" && (plan || entries.length > 0) && (!backedUp || Date.now() - Date.parse(backedUp) > 7 * 86_400_000)) items.push({
    key: "backup", tone: "neutral", icon: tile("teal", <ShieldCheck size={20} />),
    title: backedUp ? "Đã hơn một tuần chưa sao lưu" : "Sao lưu dữ liệu kẻo mất",
    detail: `Dữ liệu chỉ nằm trên máy này. Một file có mật khẩu gửi vào Zalo hay Drive là hỏng máy cũng không mất.`,
    go: go("cai-dat", () => document.getElementById("sao-luu")?.scrollIntoView({ behavior: "smooth", block: "start" })),
  });
  if (pending.review > 0) items.push({
    key: "review", tone: "neutral", icon: tile("violet", <ArrowLeftRight size={20} />),
    title: `${pending.review} lần chuyển ví ${me} chưa chắc`, detail: `${You} xác nhận giúp ${me}: Đúng hay Không phải.`, go: go("chuyen-vi"),
  });
  // Việc đang làm dở ngay trên trang hiện tại thì không nhắc lại.
  return items.filter((t) => !(t.key === "teach" && route === "day-em") && !(t.key === "review" && route === "chuyen-vi"));
}

export function TaskList({ tasks, onPick }: { tasks: Task[]; onPick?: () => void }) {
  return (
    <div className="nudge-stack">
      {tasks.map((t) => (
        <button key={t.key} className={`nudge${t.tone === "neutral" ? " neutral" : ""}`} onClick={() => { if (onPick) { onPick(); afterSheetClose(t.go); } else t.go(); }}>
          {t.icon}
          <span>
            <span className="t" style={{ display: "block" }}>{t.title}</span>
            <span className="d">{t.detail}</span>
          </span>
          <span className="go" aria-hidden="true"><ChevronRight size={18} /></span>
        </button>
      ))}
    </div>
  );
}

function TasksSheet({ open, onClose, tasks }: { open: boolean; onClose: () => void; tasks: Task[] }) {
  const { you } = useStore();
  return (
    <Sheet open={open} onClose={onClose} title="Việc đang chờ">
      {tasks.length ? <TaskList tasks={tasks} onPick={onClose} /> : (
        <p className="text-2" style={{ margin: 0 }}>Không còn việc gì đang chờ {you} hết. Nhẹ cả người ha!</p>
      )}
    </Sheet>
  );
}

/* ------------------------------------------------------------------ hồ sơ và ví */

const TONES = ["ink", "pink", "teal", "violet", "amber"];
const WALLET_ORDER = ["MB", "BIDV", "TCB", "VCB", "MOMO", "MANUAL"];

export function ProfileAvatar({ name, tone = "ink", size = 40 }: { name: string; tone?: string; size?: number }) {
  const letter = name.trim()[0]?.toUpperCase();   // chưa đặt tên: hình người, không lấy chữ "B" của "bạn"
  return <span className={`p-avatar av-${tone}`} style={{ width: size, height: size, fontSize: Math.round(size * 0.42) }} aria-hidden="true">{letter ?? <User size={Math.round(size * 0.5)} strokeWidth={2.4} />}</span>;
}

export function AccountSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { data, settings, view, setView, setUploadOpen, navigate, profileId, updateSettings, resolvedTheme, name, you } = useStore();
  const pending = usePending();
  const reg = readRegistry();
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState("");
  const [newYou, setNewYou] = useState<ProfileInfo["pronoun"]>("bạn");

  const wallets = useMemo(() => {
    if (!data) return [];
    const group = new Map(data.taxonomy.map((c) => [c.code, c.group]));
    const month = data.months[data.months.length - 1]?.month;
    const out = new Map<string, { last: string; spent: number; count: number }>();
    for (const t of data.transactions) {
      const w = out.get(t.source) ?? { last: "", spent: 0, count: 0 };
      if (t.time > w.last) w.last = t.time;
      if (t.time.startsWith(month ?? "-")) {
        w.count++;
        if (t.direction === "debit" && group.get(t.category) === "chi_tieu") w.spent += t.amount;
      }
      out.set(t.source, w);
    }
    return WALLET_ORDER.filter((s) => out.has(s)).map((s) => ({ code: s, ...out.get(s)! }));
  }, [data]);
  const total = data?.months[data.months.length - 1];
  const pick = (v: string) => { setView(v); onClose(); };
  const add = () => {
    if (!newName.trim()) return;
    renameProfile(profileId, settings.nickname, settings.pronoun);   // để hồ sơ hiện tại hiện đúng tên ở danh sách
    createProfile(newName, newYou, TONES[reg.list.length % TONES.length]);
    window.location.hash = "";
    window.location.reload();
  };
  const me = reg.list.find((p) => p.id === profileId);

  return (
    <Sheet open={open} onClose={onClose} title="Hồ sơ và ví" className="account-sheet">
      <div className="me-card">
        <ProfileAvatar name={name} tone={me?.tone} size={52} />
        <span className="main-col">
          <b>{name || "Hồ sơ của " + you}</b>
          <span>Mai gọi là “{settings.pronoun}” · lưu trong trình duyệt này</span>
        </span>
        <button className="btn btn-secondary btn-sm" onClick={() => { onClose(); afterSheetClose(() => navigate("cai-dat")); }}>
          <Pencil size={15} aria-hidden="true" /> Sửa
        </button>
      </div>

      {wallets.length > 0 && (
        <section aria-labelledby="ac-wallets">
          <div className="sheet-sub">
            <h3 id="ac-wallets">Đang xem tiền của</h3>
            <button className="link-btn small" onClick={() => { onClose(); afterSheetClose(() => setUploadOpen(true)); }}><Plus size={15} aria-hidden="true" /> Thêm ví</button>
          </div>
          <div className="wallet-pick" role="radiogroup" aria-labelledby="ac-wallets">
            <button role="radio" aria-checked={view === "all"} className="wp-row" onClick={() => pick("all")}>
              <span className="wp-tile all" aria-hidden="true"><LayoutGrid size={19} /></span>
              <span className="main-col"><b>Tất cả ví</b><span>gộp {wallets.length} nguồn</span></span>
              {total && <span className="wp-amt num">{vndShort(total.spending)}</span>}
              <span className="radio" aria-hidden="true" />
            </button>
            {wallets.map((w) => (
              <button key={w.code} role="radio" aria-checked={view === w.code} className="wp-row" onClick={() => pick(w.code)}>
                <span className={`wp-tile src-${w.code}`} aria-hidden="true">{(SOURCE_NAME[w.code] ?? w.code)[0]}</span>
                <span className="main-col">
                  <b>{SOURCE_NAME[w.code] ?? w.code}</b>
                  <span>{w.code === "MANUAL" ? `${w.count} khoản tháng này` : `sao kê đến ${dateShort(w.last)}`}</span>
                </span>
                <span className="wp-amt num">{vndShort(w.spent)}</span>
                <span className="radio" aria-hidden="true" />
              </button>
            ))}
          </div>
          {view !== "all" && <p className="hint-line">Số “hôm nay còn tiêu được” và chuỗi chốt sổ vẫn tính mọi ví.</p>}
          {(data!.transfers.length > 0 || pending.review > 0) && (
            <button className="link-row" onClick={() => { onClose(); afterSheetClose(() => navigate("chuyen-vi")); }}>
              <ArrowLeftRight size={18} aria-hidden="true" />
              <span>Tiền tự chuyển giữa các ví</span>
              {pending.review > 0 && <span className="count">{pending.review}</span>}
              <ChevronRight size={18} aria-hidden="true" className="muted" />
            </button>
          )}
        </section>
      )}

      <section aria-labelledby="ac-profiles">
        <div className="sheet-sub"><h3 id="ac-profiles">Hồ sơ trên máy này</h3></div>
        <div className="profile-row">
          {reg.list.map((p) => {
            const label = p.id === profileId ? (name || p.name || "Hồ sơ chính") : (p.name || "Hồ sơ chính");
            return (
              <button key={p.id} className="profile-chip" aria-current={p.id === profileId ? "true" : undefined}
                onClick={() => (p.id === profileId ? onClose() : switchProfile(p.id))}>
                <ProfileAvatar name={label} tone={p.tone} size={34} />
                <span className="main-col"><b>{label}</b><span>{p.id === profileId ? "đang dùng" : "chuyển sang"}</span></span>
              </button>
            );
          })}
          {!adding && (
            <button className="profile-chip add" onClick={() => setAdding(true)} aria-label="Thêm hồ sơ">
              <Plus size={22} aria-hidden="true" />
            </button>
          )}
        </div>
        {adding && (
          <div className="profile-add">
            <input type="text" value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Tên gọi, VD: Mẹ, Nhóm trọ"
              aria-label="Tên hồ sơ mới" maxLength={30} autoFocus onKeyDown={(e) => { if (e.key === "Enter") add(); }} />
            <div className="pron-grid" role="group" aria-label="Mai gọi người này là">
              {PRONOUNS.map((p) => <button key={p.you} type="button" className="tab" aria-pressed={newYou === p.you} onClick={() => setNewYou(p.you)}>{p.you} <span className="pron-me">– {p.me}</span></button>)}
            </div>
            <p className="hint-line">Hồ sơ mới có sổ riêng: sao kê, kế hoạch, chuỗi đều tách biệt. Không cần mật khẩu, nên chỉ dùng trên máy của mình nha.</p>
            <div className="row-actions">
              <button className="btn btn-ghost btn-sm" onClick={() => { setAdding(false); setNewName(""); }}>Huỷ</button>
              <button className="btn btn-primary btn-sm" style={{ flex: 1 }} disabled={!newName.trim()} onClick={add}>Tạo và chuyển sang</button>
            </div>
          </div>
        )}
      </section>

      <div className="row-actions sheet-foot">
        <button className="btn btn-secondary" style={{ flex: 1 }} onClick={() => { onClose(); afterSheetClose(() => navigate("cai-dat")); }}>
          <Settings size={18} aria-hidden="true" /> Cài đặt
        </button>
        <label className="btn btn-secondary theme-switch" style={{ flex: 1.2 }}>
          <Moon size={18} aria-hidden="true" /> Ban đêm
          <span className="switch sm">
            <input type="checkbox" role="switch" checked={resolvedTheme === "dark"}
              onChange={(e) => updateSettings({ theme: e.target.checked ? "dark" : "light" })} />
            <span />
          </span>
        </label>
      </div>
    </Sheet>
  );
}

/* ------------------------------------------------------------------ thanh trên */

export function Switcher({ onOpen, block = false }: { onOpen: () => void; block?: boolean }) {
  const { name, you, view, profileId } = useStore();
  const me = readRegistry().list.find((p) => p.id === profileId);
  const wallet = view === "all" ? "Tất cả ví" : SOURCE_NAME[view] ?? view;
  return (
    <button className={`switcher${block ? " block" : ""}`} onClick={onOpen} aria-haspopup="dialog"
      aria-label={`Đổi hồ sơ hoặc ví. Đang xem: ${name || you}, ${wallet}`}>
      <ProfileAvatar name={name} tone={me?.tone} size={40} />
      <span className="sw-text"><b>{name || you}</b><span>{wallet}</span></span>
      <ChevronDown size={18} strokeWidth={2.4} aria-hidden="true" />
    </button>
  );
}

export function TopBar({ title, sub }: { title?: ReactNode; sub?: ReactNode }) {
  const { streak, navigate } = useStore();
  const tasks = useTasks();
  const [sheet, setSheet] = useState<null | "account" | "tasks" | "garden">(null);
  const [q, setQ] = useState("");
  return (
    <div className="topbar">
      <Switcher onOpen={() => setSheet("account")} />
      {title && <div className="tb-title"><h1>{title}</h1>{sub && <span>{sub}</span>}</div>}
      <span className="tb-gap" />
      <form className="tb-search search" role="search" onSubmit={(e) => { e.preventDefault(); navigate("giao-dich", q.trim() ? { q: q.trim() } : {}); setQ(""); }}>
        <Search size={18} aria-hidden="true" />
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm giao dịch, cửa hàng…" aria-label="Tìm giao dịch" />
      </form>
      {streak && (
        <button className={`streak-chip${streak.doneToday ? "" : " pending"}`} onClick={() => setSheet("garden")}
          aria-label={`Chuỗi chốt sổ ${streak.current} ngày${streak.doneToday ? "" : ", hôm nay chưa chốt"}. Mở vườn mai`}>
          <Bloom size={22} dashed={!streak.doneToday && streak.current === 0} />
          <b className="num">{streak.current}</b><span>ngày</span>
        </button>
      )}
      <PotChip />
      <button className="bell" onClick={() => setSheet("tasks")} aria-haspopup="dialog"
        aria-label={tasks.length ? `Việc đang chờ: ${tasks.length}` : "Việc đang chờ: không có"}>
        <Bell size={22} aria-hidden="true" />
        {tasks.length > 0 && <span className="dot-count" aria-hidden="true">{tasks.length}</span>}
      </button>

      <AccountSheet open={sheet === "account"} onClose={() => setSheet(null)} />
      <TasksSheet open={sheet === "tasks"} onClose={() => setSheet(null)} tasks={tasks} />
      <Sheet open={sheet === "garden"} onClose={() => setSheet(null)} title="Vườn mai">
        <Garden />
      </Sheet>
    </div>
  );
}

/** Đầu trang có khối màu: thanh trên nằm trong khối, nội dung khối bên dưới. Mỗi tab một màu:
 *  "sun" vàng (Hôm nay), "tim" đậm màu chủ đạo (Túi tiền), "oai" nhạt màu chủ đạo (Giao dịch), "muc" mực (Báo cáo).
 *  "over" hồng chỉ dành cho lỡ tiêu quá, không dùng làm màu tab.
 *  ``side``: nửa phải của khối trên máy tính (điện thoại không hiện, khối đã vừa màn). */
export function PageTop({ title, sub, tone = "sun", side, children }: { title?: ReactNode; sub?: ReactNode; tone?: "sun" | "over" | "tim" | "oai" | "muc"; side?: ReactNode; children: ReactNode }) {
  const { resolvedTheme, settings } = useStore();
  const ref = useRef<HTMLElement>(null);
  // Thanh trạng thái điện thoại cùng màu khối (khối có thể hiện sau lúc App đặt màu, hoặc đổi sang hồng khi lỡ tiêu quá)
  useEffect(() => {
    // đợi một khung hình: store đặt data-theme trên <html> sau effect này
    const id = requestAnimationFrame(() => {
      const c = ref.current && getComputedStyle(ref.current).backgroundColor;
      if (c) document.querySelector('meta[name="theme-color"]')?.setAttribute("content", c);
    });
    return () => cancelAnimationFrame(id);
  }, [tone, resolvedTheme, settings.accent]);
  return (
    <header ref={ref} className={`pagetop tone-${tone}`}>
      <TopBar title={title} sub={sub} />
      <div className={`field-body${side ? " has-side" : ""}`}>
        {children}
        {side && <div className="field-side">{side}</div>}
      </div>
    </header>
  );
}
