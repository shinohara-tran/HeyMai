import { useEffect, useRef } from "react";
import { BottomNav, Sidebar } from "./components/Nav";
import { TopBar } from "./components/TopBar";
import { Tour } from "./components/Tour";
import { QuickAddSheet } from "./components/QuickAdd";
import { IncomeAskSheet } from "./components/Checkin";
import { UploadSheet } from "./components/Upload";
import { Empty, Mascot, Toasts } from "./components/ui";
import { Home } from "./pages/Home";
import { Landing } from "./pages/Landing";
import { Onboarding } from "./pages/Onboarding";
import { PlanPage } from "./pages/Plan";
import { Reports } from "./pages/Reports";
import { SettingsPage } from "./pages/Settings";
import { Teach } from "./pages/Teach";
import { Transactions } from "./pages/Transactions";
import { Transfers } from "./pages/Transfers";
import { StoreProvider, useStore } from "./store";

function Page() {
  const { route, data, loading, error, retry, settings, me, Me } = useStore();

  if (!data && loading) {
    return (
      <div className="loading-screen" aria-live="polite">
        <div className="empty">
          <Mascot mood="dang-phan-tich" size={180} className="bob busy" />
          <div className="t">{settings.mode === "statement" || settings.mode === "sample" ? `${Me} đang đọc sao kê…` : `${Me} đang mở sổ…`}</div>
          <div className="d">Một chút xíu thôi nha!</div>
        </div>
      </div>
    );
  }
  if (!data) {
    return (
      <div className="loading-screen" role="alert">
        <Empty mood="buon" title={`Hic, ${me} chưa lấy được dữ liệu`} action={<button className="btn btn-primary" onClick={retry}>Thử lại</button>}>
          {error ?? "Máy chủ chưa trả lời."}
        </Empty>
      </div>
    );
  }

  switch (route) {
    case "ke-hoach": return <PlanPage />;
    case "giao-dich": return <Transactions />;
    case "day-em": return <Teach />;
    case "chuyen-vi": return <Transfers />;
    case "bao-cao": return <Reports />;
    case "cai-dat": return <SettingsPage />;
    default: return <Home />;
  }
}

const FIELD_ROUTES = ["tong-quan", "giao-dich", "ke-hoach", "bao-cao"];

function Shell() {
  const { loading, data, settings, route, resolvedTheme, openQuickAdd, toast, you } = useStore();
  // Chia sẻ vào HeyMai (manifest share_target, Android): app ngân hàng / tin nhắn mở "./?text=…".
  // Có dữ liệu của người dùng rồi mới mở Ghi nhanh; xoá chữ khỏi địa chỉ để tải lại không mở lần nữa.
  // Chưa thiết lập: giữ tin nhắn, thiết lập xong thì mở. Đang xem dữ liệu mẫu: không ghi vào mẫu, nhắc chia sẻ lại.
  const toldShare = useRef(false);
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    // nội dung nằm ở "text"; "title" thường chỉ là tên app gửi, ghép vào thì dễ đọc nhầm tin nhắn
    const shared = (q.get("text") || [q.get("title"), q.get("url")].filter(Boolean).join(" ")).trim();
    if (!shared) return;
    const clear = () => history.replaceState(null, "", location.pathname + location.hash);
    if (settings.mode === "sample") {
      clear();
      toast({ text: `Đang xem dữ liệu mẫu nên mình chưa ghi tin nhắn này. ${you.charAt(0).toUpperCase() + you.slice(1)} dùng HeyMai của mình rồi chia sẻ lại nha.` });
      return;
    }
    if (!settings.onboarded) {
      if (!toldShare.current) { toldShare.current = true; toast({ text: `Mình giữ tin nhắn này, ${you} thiết lập xong là mình mở ra ghi luôn nha.` }); }
      return;
    }
    if (!data) return;
    clear();
    openQuickAdd({ shared });
  }, [data, settings.mode, settings.onboarded]); // eslint-disable-line react-hooks/exhaustive-deps
  // Thanh trạng thái điện thoại cùng màu với đầu trang: khối màu ở Hôm nay / Giao dịch, nền kem ở trang khác.
  useEffect(() => {
    const top = document.querySelector(".pagetop");
    const color = (top && getComputedStyle(top).backgroundColor) || getComputedStyle(document.body).backgroundColor;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", color);
  }, [route, resolvedTheme, data]);
  // Chưa làm quen (và không xem dữ liệu mẫu): chỉ có màn hình chào và các bước làm quen.
  const gated = !settings.onboarded && settings.mode !== "sample";
  if (gated) {
    return (
      <div className="app-full">
        {route === "lam-quen" ? <Onboarding /> : <Landing />}
        <Toasts />
      </div>
    );
  }
  return (
    <div className="app">
      {loading && data && <div className="top-progress" role="progressbar" aria-label="Đang cập nhật"><span /></div>}
      <a href="#main" className="sr-only">Bỏ qua điều hướng</a>
      <Sidebar />
      <main className="main" id="main">
        {/* Hôm nay và Giao dịch tự vẽ thanh trên trong khối màu đầu trang */}
        {data && !FIELD_ROUTES.includes(route) && <TopBar />}
        <Page />
      </main>
      <BottomNav />
      <UploadSheet />
      <QuickAddSheet />
      <IncomeAskSheet />
      <Tour />
      <Toasts />
    </div>
  );
}

export default function App() {
  return (
    <StoreProvider>
      <Shell />
    </StoreProvider>
  );
}
