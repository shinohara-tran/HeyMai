/* Các khối của màn Hôm nay (B+): hàng phím tắt, "còn lại theo túi", thử trước khi mua. */
import { Download, ShoppingCart, Tag, Upload, Wallet } from "lucide-react";
import { CategoryIcon, lookOf } from "../categories";
import { useState, type CSSProperties } from "react";
import { vnd, vndShort } from "../format";
import { OTHER_POCKET, whatIf } from "../planMath";
import { useStore } from "../store";
import { MoneyInput } from "./Money";
import { usePending } from "./Nav";
import { catName } from "./Tx";
import { MaiSays, Sheet } from "./ui";

/* ------------------------------------------------------------------ hàng phím tắt */

export function QuickActions({ style }: { style?: CSSProperties }) {
  const { setUploadOpen, openQuickAdd, navigate, status } = useStore();
  const pending = usePending();
  const [tryOpen, setTryOpen] = useState(false);
  const items = [
    { key: "up", label: "Tải sao kê", icon: <Upload size={24} aria-hidden="true" />, go: () => setUploadOpen(true) },
    { key: "in", label: "Tiền vào", icon: <Download size={24} aria-hidden="true" />, go: () => openQuickAdd({ direction: "credit" }) },
    { key: "teach", label: "Dạy Mai", icon: <Tag size={24} aria-hidden="true" />, go: () => navigate("day-em"), badge: pending.teach },
    ...(status ? [{ key: "try", label: "Thử mua", icon: <ShoppingCart size={24} aria-hidden="true" />, go: () => setTryOpen(true) }] : []),
  ];
  return (
    <nav className="quick-actions lift" aria-label="Làm nhanh" style={style}>
      {items.map((it) => (
        <button key={it.key} onClick={it.go}>
          <span className="qa-tile">
            {it.icon}
            {!!it.badge && <span className="dot-count" aria-label={`${it.badge} nhóm chưa rõ`}>{it.badge}</span>}
          </span>
          <span>{it.label}</span>
        </button>
      ))}
      <Sheet open={tryOpen} onClose={() => setTryOpen(false)} title="Thử trước khi mua">
        <TryBeforeBuy onDone={() => setTryOpen(false)} />
      </Sheet>
    </nav>
  );
}

/* ------------------------------------------------------------------ thử trước khi mua */

function TryBeforeBuy({ onDone }: { onDone: () => void }) {
  const { status: st, openQuickAdd, you, You, Me } = useStore();
  const [amount, setAmount] = useState(0);
  if (!st) return null;
  const w = amount > 0 ? whatIf(st, amount) : null;
  const tight = w && !w.fitsToday && w.fromTomorrowAfter < w.fromTomorrowNow * 0.6;
  return (
    <>
      <MoneyInput big value={amount} onChange={setAmount} label={`Món ${you} định mua giá bao nhiêu?`} autoFocus
        hint={`Gõ tắt được: 350k, 1tr2. ${Me} chỉ tính thử, chưa ghi vào sổ.`} />
      {w && (
        <div className="try-result" aria-live="polite">
          {w.fitsToday ? (
            <MaiSays mood="thanh-cong" size={72}>
              Mua hôm nay vẫn trong mức nha {you}. Hôm nay còn dư <b>{vnd(w.todayLeft)}</b>, các ngày sau không đổi.
            </MaiSays>
          ) : (
            <MaiSays mood={tight ? "nhac-nho" : "suy-nghi"} size={72}>
              Mua hôm nay thì từ mai mỗi ngày còn <b>{vnd(w.fromTomorrowAfter)}</b> (đang là {vnd(w.fromTomorrowNow)}).
              {tight ? ` Hơi căng đó ${you}.` : ""}
            </MaiSays>
          )}
          <dl className="kv">
            <dt>Bằng tiền tiêu linh hoạt cả tháng</dt><dd className="num">{Math.round(w.monthShare * 100)}%</dd>
            <dt>Để dành dần {vndShort(w.savePerDay)} mỗi ngày</dt><dd className="num">đủ sau {w.saveDays} ngày</dd>
          </dl>
          <div className="row-actions">
            <button className="btn btn-secondary" style={{ flex: 1 }} onClick={onDone}>Để suy nghĩ thêm</button>
            <button className="btn btn-primary" style={{ flex: 1 }} onClick={() => { onDone(); openQuickAdd({ direction: "debit", amount }); }}>
              Mua, ghi luôn
            </button>
          </div>
          <p className="hint-line">{You} có thể chờ qua đêm rồi mở lại đây: món nào sáng mai vẫn muốn thì mới là món cần.</p>
        </div>
      )}
    </>
  );
}

/* ------------------------------------------------------------------ phong bì hôm nay */

const MAX_SHOWN = 5;
const MODE_KEY = "heymai.envelopes";
// Phong bì Alice vẽ (phong-bi-mai-base.svg), nắp nông lại để không đè chữ; màu lấy theo danh mục qua CSS.
const ENVELOPE = (
  <svg className="env-art" viewBox="104 134 816 684" preserveAspectRatio="none" aria-hidden="true">
    <rect className="env-paper" x="112" y="210" width="800" height="600" rx="66" />
    <path className="env-flap" d="M128 276 V230 Q128 226 130 220 Q145 142 220 142 H804 Q879 142 894 220 Q896 226 896 230 V276 L512 350Z" />
    <path className="env-shine" d="M190 226 Q206 180 260 180 H764" />
    <path className="env-seam" d="M130 276 L512 350 L894 276" />
  </svg>
);

/** "Hôm nay còn tiêu được" chia thành phong bì: các phong bì cộng lại đúng bằng số to.
 *  Gọn: phong bì to, mỗi cái một số. Chi tiết: thêm tiến độ cả tháng của từng túi. Chọn chế độ nào thì nhớ trong máy. */
export function Envelopes({ style }: { style?: CSSProperties }) {
  const { status: st, data, openQuickAdd } = useStore();
  const [mode, setMode] = useState<"gon" | "chi-tiet">(() => { try { return localStorage.getItem(MODE_KEY) === "chi-tiet" ? "chi-tiet" : "gon"; } catch { return "gon"; } });
  if (!st || !data || st.pockets.length === 0) return null;
  const pick = (m: "gon" | "chi-tiet") => { setMode(m); try { localStorage.setItem(MODE_KEY, m); } catch { /* chế độ riêng tư: không nhớ cũng được */ } };
  const name = (code: string) => (code === OTHER_POCKET ? "Khác" : catName(data.taxonomy, code));
  // Nhiều túi quá thì gộp phần nhỏ vào "Khác" cho dễ đọc; tổng vẫn giữ nguyên.
  const named = st.pockets.filter((p) => p.code !== OTHER_POCKET);
  const shown = named.slice(0, MAX_SHOWN - 1);
  const rest = [...named.slice(MAX_SHOWN - 1), ...st.pockets.filter((p) => p.code === OTHER_POCKET)];
  const rows = [...shown.map((p) => ({ code: p.code, left: p.left, share: p.share })),
    ...(rest.length ? [{ code: OTHER_POCKET, left: rest.reduce((a, p) => a + p.left, 0), share: rest.reduce((a, p) => a + p.share, 0) }] : [])]
    .filter((r) => r.code !== OTHER_POCKET || r.left !== 0);
  const month = new Map(st.categories.map((c) => [c.code, c]));

  return (
    <section className="envelopes" aria-labelledby="env-h" style={style}>
      <div className="env-head">
        <h2 id="env-h">Phong bì hôm nay</h2>
        <div className="segmented" role="group" aria-label="Cách xem phong bì">
          <button aria-pressed={mode === "gon"} onClick={() => pick("gon")}>Gọn</button>
          <button aria-pressed={mode === "chi-tiet"} onClick={() => pick("chi-tiet")}>Chi tiết</button>
        </div>
      </div>
      {mode === "gon" ? (
        <ul className="env-grid">
          {rows.map((r) => {
            const low = r.share > 0 && r.left < r.share * 0.2;
            return (
              <li key={r.code} className={`env tone-${lookOf(r.code).tone}`}>
                {ENVELOPE}
                <span className="env-name"><CategoryIcon code={r.code} />{name(r.code)}</span>
                <span className="env-left"><b className="num">{vndShort(Math.abs(r.left))}</b>{low && <i className="env-tag">{r.left > 0 ? "sắp hết" : r.left < 0 ? "lố" : "hết rồi"}</i>}</span>
              </li>
            );
          })}
          <li className="env env-add">
            <button onClick={() => openQuickAdd({ direction: "credit" })}><Wallet size={20} aria-hidden="true" /> Có tiền vào</button>
          </li>
        </ul>
      ) : (
        <ul className="env-list card">
          {rows.map((r) => {
            const c = month.get(r.code);
            const pct = c && c.budget > 0 ? Math.min(100, (c.spent / c.budget) * 100) : 0;
            return (
              <li key={r.code} className={`tone-${lookOf(r.code).tone}`}>
                <CategoryIcon code={r.code} />
                <span className="env-row-main">
                  <b>{name(r.code)}</b>
                  {c && c.budget > 0 && <span className={`env-bar${c.over ? " over" : ""}`} aria-hidden="true"><span style={{ width: `${pct}%` }} /></span>}
                </span>
                <span className="env-row-num">
                  <span>{r.left < 0 ? "lố" : "hôm nay"} <b className="num">{vndShort(Math.abs(r.left))}</b></span>
                  {c && c.budget > 0 && <small className="num">tháng {vndShort(c.spent)} / {vndShort(c.budget)}</small>}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
