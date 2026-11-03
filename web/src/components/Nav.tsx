import { ArrowLeftRight, ChartColumn, List, Plus, Settings, Sparkles, Sun, Upload, Wallet } from "lucide-react";
import { useMemo, useState } from "react";
import { useStore, type Route } from "../store";
import { AccountSheet, Switcher } from "./TopBar";
import { Avatar } from "./ui";

export const APP_NAME = "HeyMai";

type Item = { route: Route; label: string; icon: typeof Sun };

const ITEMS: Item[] = [
  { route: "tong-quan", label: "Hôm nay", icon: Sun },
  { route: "ke-hoach", label: "Túi tiền", icon: Wallet },
  { route: "giao-dich", label: "Giao dịch", icon: List },
  { route: "bao-cao", label: "Báo cáo", icon: ChartColumn },
  { route: "day-em", label: "Dạy Mai", icon: Sparkles },
  { route: "chuyen-vi", label: "Chuyển giữa ví", icon: ArrowLeftRight },
  { route: "cai-dat", label: "Cài đặt", icon: Settings },
];

/** Số việc đang chờ người dùng: nhóm giao dịch chưa rõ, cặp tự chuyển cần xem lại */
export function usePending() {
  const { data } = useStore();
  return useMemo(() => ({
    teach: data ? new Set(data.transactions.filter((t) => t.keyword).map((t) => `${t.keyword}|${t.direction}`)).size : 0,
    review: data ? data.transfers.filter((p) => !p.confirmed && (p.status === "review" || p.ambiguous)).length : 0,
  }), [data]);
}

function countFor(r: Route, pending: { teach: number; review: number }) {
  return r === "day-em" ? pending.teach : r === "chuyen-vi" ? pending.review : 0;
}

/** Máy tính: thanh bên có nút đổi hồ sơ / ví ở trên cùng, rồi tới các trang. */
export function Sidebar() {
  const { route, navigate, setUploadOpen, openQuickAdd, you, settings } = useStore();
  const pending = usePending();
  const [account, setAccount] = useState(false);
  return (
    <aside className="sidebar" aria-label="Điều hướng">
      <div className="brand">
        <img className="brand-logo only-light" src={`${import.meta.env.BASE_URL}brand/logo.svg`} alt="HeyMai" width="183" height="52" />
        <img className="brand-logo only-dark" src={`${import.meta.env.BASE_URL}brand/logo-dark.svg`} alt="HeyMai" width="183" height="52" />
      </div>
      <Switcher block onOpen={() => setAccount(true)} />
      <nav aria-label="Trang">
        {/* chỉ lập kế hoạch thì chưa có ví nào để chuyển qua lại */}
        {ITEMS.filter((it) => it.route !== "chuyen-vi" || settings.mode !== "plan").map(({ route: r, label, icon: Icon }) => {
          const n = countFor(r, pending);
          return (
            <button key={r} className="side-item" aria-current={route === r ? "page" : undefined} onClick={() => navigate(r)}>
              <Icon size={20} strokeWidth={2.2} aria-hidden="true" />
              {label}
              {n > 0 && <span className="count" aria-label={`${n} việc đang chờ`}>{n}</span>}
            </button>
          );
        })}
      </nav>
      <div className="side-actions">
        <button className="btn btn-yellow" onClick={() => openQuickAdd({ direction: "debit" })}>
          <Plus size={18} strokeWidth={2.8} aria-hidden="true" /> Ghi khoản chi
        </button>
        <button className="btn btn-secondary" onClick={() => setUploadOpen(true)}>
          <Upload size={18} aria-hidden="true" /> Tải sao kê
        </button>
      </div>
      <div className="side-foot">
        <Avatar />
        <span><b>Tiền đi đâu, Mai kể {you} nghe.</b> Dữ liệu lưu trong trình duyệt này.</span>
      </div>
      <AccountSheet open={account} onClose={() => setAccount(false)} />
    </aside>
  );
}

/** Điện thoại: 4 trang chính + nút vàng nổi ở giữa để ghi khoản chi. Trang phụ mở từ nút hồ sơ, chuông và hàng phím tắt. */
export function BottomNav() {
  const { route, navigate, openQuickAdd } = useStore();
  const item = ({ route: r, label, icon: Icon }: Item) => (
    <button key={r} className="nav-item" aria-current={route === r ? "page" : undefined} onClick={() => navigate(r)}>
      <span className="nav-pill"><Icon size={22} strokeWidth={2.2} aria-hidden="true" /></span>
      {label}
    </button>
  );
  return (
    <nav className="bottom-nav" aria-label="Điều hướng chính">
      {item(ITEMS[0])}
      {item(ITEMS[1])}
      <div className="nav-fab">
        <button onClick={() => openQuickAdd({ direction: "debit" })} aria-label="Ghi khoản chi">
          <Plus size={28} strokeWidth={2.8} aria-hidden="true" />
        </button>
        <span aria-hidden="true">Ghi chi</span>
      </div>
      {item(ITEMS[2])}
      {item(ITEMS[3])}
    </nav>
  );
}
