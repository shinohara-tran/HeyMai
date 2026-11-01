/* Các khối của màn Hôm nay (B+): hàng phím tắt, "còn lại theo túi", thử trước khi mua. */
import { ChevronRight, Download, ShoppingCart, Tag, Upload } from "lucide-react";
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

/* ------------------------------------------------------------------ còn lại theo túi */

const SERIES = ["var(--viz-1)", "var(--viz-2)", "var(--viz-3)", "var(--viz-4)", "var(--viz-5)"];
const MAX_SHOWN = 5;

/** "Hôm nay còn tiêu được" giải thích bằng túi tiền: các phần cộng lại đúng bằng số to. */
export function TodayPockets({ style }: { style?: CSSProperties }) {
  const { status: st, data, navigate } = useStore();
  if (!st || !data || st.pockets.length === 0) return null;
  const name = (code: string) => (code === OTHER_POCKET ? "Khác" : catName(data.taxonomy, code));
  // Nhiều túi quá thì gộp phần nhỏ vào "Khác" cho dễ đọc; tổng vẫn giữ nguyên.
  const named = st.pockets.filter((p) => p.code !== OTHER_POCKET);
  const shown = named.slice(0, MAX_SHOWN - 1);
  const rest = [...named.slice(MAX_SHOWN - 1), ...st.pockets.filter((p) => p.code === OTHER_POCKET)];
  const rows = [...shown.map((p) => ({ code: p.code, left: p.left })), ...(rest.length ? [{ code: OTHER_POCKET, left: rest.reduce((a, p) => a + p.left, 0) }] : [])]
    .filter((r) => r.code !== OTHER_POCKET || r.left > 0);
  const spent = st.spentTodayFlex;
  const label = rows.map((r) => `${name(r.code)} ${vnd(r.left)}`).join(", ") + (spent ? `; đã chi hôm nay ${vnd(spent)}` : "");
  return (
    <section className="card today-pockets" aria-labelledby="tp-h" style={style}>
      <div className="card-head">
        <h2 id="tp-h">Còn lại theo túi</h2>
        <button className="link-btn small" onClick={() => navigate("ke-hoach")}>Túi tiền <ChevronRight size={16} aria-hidden="true" /></button>
      </div>
      <div className="seg-bar" role="img" aria-label={label}>
        {rows.map((r, i) => r.left > 0 && <span key={r.code} style={{ flexGrow: r.left, background: r.code === OTHER_POCKET ? "var(--viz-other-pocket)" : SERIES[i % SERIES.length] }} />)}
        {spent > 0 && <span className="spent" style={{ flexGrow: spent }} />}
      </div>
      <ul className="seg-legend">
        {rows.map((r, i) => (
          <li key={r.code}>
            <i style={{ background: r.code === OTHER_POCKET ? "var(--viz-other-pocket)" : SERIES[i % SERIES.length] }} aria-hidden="true" />
            <span>{name(r.code)}</span>
            <b className="num">{vndShort(r.left)}</b>
          </li>
        ))}
        {spent > 0 && <li className="is-spent"><i className="spent" aria-hidden="true" /><span>Đã chi hôm nay</span><b className="num">{vndShort(spent)}</b></li>}
      </ul>
    </section>
  );
}
