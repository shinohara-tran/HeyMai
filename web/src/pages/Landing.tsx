import { ChevronRight, FileSpreadsheet, Lock, Target } from "lucide-react";
import { ProfileAvatar } from "../components/TopBar";
import { useState } from "react";
import { BackupRestore } from "../components/Backup";
import { MascotImg, Sheet } from "../components/ui";
import { PROFILE_ID, readRegistry, switchProfile } from "../persist";
import { useStore } from "../store";

/** Trang chào: hai cửa vào (có sao kê / lập kế hoạch) và xem thử dữ liệu mẫu. */
export function Landing() {
  const { navigate, useSample, loading, settings } = useStore();
  const [restoring, setRestoring] = useState(false);
  // Hồ sơ mới chưa làm quen vẫn quay về được hồ sơ khác trên máy.
  const others = readRegistry().list.filter((p) => p.id !== PROFILE_ID);
  const you = settings.nickname ? settings.pronoun : "bạn";
  const hi = settings.nickname ? `${settings.pronoun} ${settings.nickname}` : "bạn";
  return (
    <div className="landing">
      <div className="landing-inner">
        {/* Màn chào kiểu mockup: khối vàng có logo, Mai chào, một câu nói rõ app làm gì */}
        <div className="landing-hero">
          <div className="lh-top">
            <img className="landing-logo" src={`${import.meta.env.BASE_URL}brand/logo.svg`} alt="HeyMai" />
            <span>Không cần tài khoản</span>
          </div>
          <div className="lh-mai">
            <MascotImg name="chao-vay" alt="Mai vẫy tay chào" className="lh-face bob" width={150} height={150} draggable={false} />
            <p>Chào {hi}! Mình là Mai. Tiền đi đâu, Mai kể {you} nghe ✿</p>
          </div>
          <h1 className="landing-title">Mỗi ngày biết mình còn tiêu được bao nhiêu.</h1>
          <p className="landing-lead">Mai đọc sao kê, gạt bỏ tiền tự chuyển giữa các ví, rồi chia phần còn lại vào từng phong bì cho {you}.</p>
        </div>
        <p className="landing-ask">{you.charAt(0).toUpperCase() + you.slice(1)} muốn bắt đầu kiểu nào?</p>

        <div className="door-grid">
          <button className="door" onClick={() => navigate("lam-quen", { path: "statement" })}>
            <span className="icon-tile lg tone-blue" aria-hidden="true"><FileSpreadsheet size={26} /></span>
            <span className="door-text">
              <span className="t">Mình có sao kê ngân hàng</span>
              <span className="d">Tải file sao kê (MB Bank, ví điện tử…), Mai đọc giúp tiền đi đâu, rồi gợi ý kế hoạch từ chi tiêu thật.</span>
            </span>
            <ChevronRight size={20} aria-hidden="true" className="door-go" />
          </button>
          <button className="door" onClick={() => navigate("lam-quen", { path: "plan" })}>
            <span className="icon-tile lg tone-violet" aria-hidden="true"><Target size={26} /></span>
            <span className="door-text">
              <span className="t">Mình muốn lập kế hoạch chi tiêu</span>
              <span className="d">Chưa có sao kê cũng được: nhập thu nhập, chia tiền cho từng mục, tiêu gì ghi nhanh, Mai nhắc mỗi ngày.</span>
            </span>
            <ChevronRight size={20} aria-hidden="true" className="door-go" />
          </button>
        </div>

        <button className="btn btn-ghost" onClick={() => { void useSample(); navigate("tong-quan"); }} disabled={loading}>
          {loading ? "Đang mở…" : "Xem thử với dữ liệu mẫu trước"}
        </button>
        <button className="btn btn-ghost" onClick={() => setRestoring(true)}>Mình có file sao lưu từ máy khác</button>
        <Sheet open={restoring} onClose={() => setRestoring(false)} title="Khôi phục từ file sao lưu"><BackupRestore /></Sheet>

        {others.length > 0 && (
          <div className="profile-row landing-profiles" role="group" aria-label="Chuyển sang hồ sơ khác">
            {others.map((p) => (
              <button key={p.id} className="profile-chip" onClick={() => switchProfile(p.id)}>
                <ProfileAvatar name={p.name || "Hồ sơ chính"} tone={p.tone} size={34} />
                <span className="main-col"><b>{p.name || "Hồ sơ chính"}</b><span>quay về hồ sơ này</span></span>
              </button>
            ))}
          </div>
        )}

        <p className="privacy-note">
          <Lock size={14} aria-hidden="true" />
          Không cần tài khoản. Hồ sơ, kế hoạch và file sao kê chỉ lưu trong trình duyệt của bạn; {import.meta.env.VITE_DEMO === "1" ? "sao kê được đọc ngay trên máy bạn, không gửi đi đâu." : "máy chủ đọc sao kê xong là bỏ."}
        </p>
      </div>
    </div>
  );
}
