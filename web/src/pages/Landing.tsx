import { ChevronRight, FileSpreadsheet, Lock, Target } from "lucide-react";
import { ProfileAvatar } from "../components/TopBar";
import { Mascot } from "../components/ui";
import { PROFILE_ID, readRegistry, switchProfile } from "../persist";
import { useStore } from "../store";

/** Trang chào: hai cửa vào (có sao kê / lập kế hoạch) và xem thử dữ liệu mẫu. */
export function Landing() {
  const { navigate, useSample, loading, settings } = useStore();
  // Hồ sơ mới chưa làm quen vẫn quay về được hồ sơ khác trên máy.
  const others = readRegistry().list.filter((p) => p.id !== PROFILE_ID);
  const you = settings.nickname ? settings.pronoun : "bạn";
  const hi = settings.nickname ? `${settings.pronoun} ${settings.nickname}` : "bạn";
  return (
    <div className="landing">
      <div className="landing-inner">
        <div className="landing-hero">
          <Mascot mood="chao-don" size={180} className="bob" />
          <div>
            <h1 className="landing-title">
              <img className="landing-logo only-light" src={`${import.meta.env.BASE_URL}brand/logo.svg`} alt="HeyMai" />
              <img className="landing-logo only-dark" src={`${import.meta.env.BASE_URL}brand/logo-dark.svg`} alt="HeyMai" />
            </h1>
            <p className="landing-tag">Tiền đi đâu, Mai kể bạn nghe.</p>
            <p className="text-2 landing-lead">
              Chào {hi}! Mình là Mai, trợ lý chi tiêu của {you} nè ✿ Mình đọc sao kê giúp {you} xem tiền đi đâu,
              rồi mỗi ngày nhắc {you} còn tiêu được bao nhiêu. {you.charAt(0).toUpperCase() + you.slice(1)} muốn bắt đầu kiểu nào?
            </p>
          </div>
        </div>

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
          Không cần tài khoản. Hồ sơ, kế hoạch và file sao kê chỉ lưu trong trình duyệt của bạn; máy chủ đọc sao kê xong là bỏ.
        </p>
      </div>
    </div>
  );
}
