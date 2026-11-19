/* Ví tiết kiệm: chậu mai ở thanh trên. Cây lớn dần theo số tiền để dành, trổ bông khi đạt mục tiêu,
   rũ khi tháng này tiêu lố lấn vào phần để dành, héo khi rút tiền để dành ra. Không trách, chỉ nhắc. */
import { ArrowDownToLine, ArrowUpFromLine, Pencil, X } from "lucide-react";
import { useState } from "react";
import { dateShort, isoDay, monthKeyOf, monthName, vnd, vndShort } from "../format";
import { newMove, type PotState, type SavingsGoal } from "../savings";
import { useStore } from "../store";
import { MoneyInput } from "./Money";
import { Select } from "./Pickers";
import { mascotSrc, Sheet } from "./ui";

const POT_IMG: Record<PotState, string> = { lon: "chau-lon", ru: "chau-lon", heo: "chau-heo", no: "chau-no" };

export function Pot({ state, size }: { state: PotState; size: number }) {
  return <img className={`pot pot-${state}`} src={mascotSrc(POT_IMG[state])} width={size} height={size} alt="" draggable={false} />;
}

/** Nút chậu mai trên thanh trên: luôn hiện, chưa có mục tiêu thì mời đặt. */
export function PotChip() {
  const { savings, savingsInfo } = useStore();
  const [open, setOpen] = useState(false);
  const state = savingsInfo?.state ?? "lon";
  return (
    <>
      <button className={`pot-chip${savings ? "" : " no-goal"}`} onClick={() => setOpen(true)} aria-haspopup="dialog" data-tour="pot"
        aria-label={savings && savingsInfo ? `Ví tiết kiệm ${savings.name}: đã để dành ${savingsInfo.pct}%` : "Ví tiết kiệm: chưa đặt mục tiêu"}>
        <Pot state={state} size={38} />
        <b className="num">{savingsInfo ? `${savingsInfo.pct}%` : "+"}</b>
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Ví tiết kiệm" className="savings-sheet">
        <SavingsPanel />
      </Sheet>
    </>
  );
}

const SAY: Record<PotState, (you: string, me: string) => string> = {
  lon: (you) => `Cây đang lớn nè! Mỗi lần ${you} bỏ thêm tiền vào, cây lại cao thêm chút.`,
  ru: (you, me) => `Tháng này ${you} tiêu lố hơn kế hoạch, lấn vào phần để dành rồi, cây hơi rũ. Mấy ngày tới tiêu nhẹ tay là cây tươi lại, ${me} tin ${you} mà.`,
  heo: (you) => `${you.charAt(0).toUpperCase() + you.slice(1)} vừa rút tiền để dành ra nên cây héo mất rồi. Bỏ lại vào là cây hồi liền nha.`,
  no: (you) => `Cây trổ bông rồi! ${you.charAt(0).toUpperCase() + you.slice(1)} để dành đủ mục tiêu rồi đó, giỏi ghê ✿`,
};

function SavingsPanel() {
  const { savings, setSavings, savingsInfo: info, you, me, toast, today } = useStore();
  const [editing, setEditing] = useState(false);
  const [move, setMove] = useState<null | "in" | "out">(null);
  const [amount, setAmount] = useState(0);

  if (!savings || editing) {
    return <GoalForm initial={savings} onDone={(g) => { setSavings(g); setEditing(false); }} onCancel={savings ? () => setEditing(false) : undefined} />;
  }
  if (!info) return null;

  const commit = () => {
    if (amount <= 0) return;
    const out = move === "out";
    setSavings({ ...savings, moves: [...savings.moves, newMove(out ? -Math.min(amount, info.saved) : amount, undefined, today)] });
    toast({ text: out ? `Đã rút ${vnd(Math.min(amount, info.saved))} khỏi ${savings.name}.` : `Đã bỏ ${vnd(amount)} vào ${savings.name}.`, mood: out ? "buon" : "om-heo" });
    setMove(null);
    setAmount(0);
  };

  return (
    <div className="savings">
      <div className="savings-hero">
        <Pot state={info.state} size={176} />
        <div className="savings-num">
          <span className="k">{savings.name}</span>
          <b className="num">{vnd(info.saved)}</b>
          <span className="s">trên {vnd(savings.target)} · {info.pct}%</span>
          <span className="bar" aria-hidden="true"><i style={{ width: `${info.pct}%` }} /></span>
        </div>
      </div>
      <p className="bubble savings-say">
        {info.saved === 0 && info.state === "lon" ? `Hạt vừa gieo xong! ${you.charAt(0).toUpperCase() + you.slice(1)} bỏ khoản đầu tiên vào là cây bắt đầu lớn.` : SAY[info.state](you, me)}
      </p>
      {info.state !== "no" && info.perMonth !== null && savings.deadline && (
        <p className="hint-line" style={{ margin: 0 }}>
          Để kịp {monthName(savings.deadline)}, mỗi tháng cần để dành khoảng <b>{vnd(info.perMonth)}</b> ({info.monthsLeft} tháng nữa).
        </p>
      )}

      {move ? (
        <div className="stack" style={{ gap: "var(--s3)" }}>
          <MoneyInput big autoFocus value={amount} onChange={setAmount} label={move === "in" ? "Bỏ vào bao nhiêu?" : "Rút ra bao nhiêu?"}
            hint={move === "out" ? "Rút ra thì cây héo, bỏ lại vào là cây hồi." : "Gõ tắt được: 500k, 1tr"} />
          <div className="row-actions">
            <button className="btn btn-ghost" onClick={() => { setMove(null); setAmount(0); }}>Huỷ</button>
            <button className={`btn ${move === "in" ? "btn-primary" : "btn-secondary"}`} style={{ flex: 1 }} disabled={amount <= 0} onClick={commit}>
              {move === "in" ? "Bỏ vào" : "Rút ra"}
            </button>
          </div>
        </div>
      ) : info.state === "no" ? (
        <div className="row-actions wrap">
          <button className="btn btn-primary" style={{ flex: 1 }} onClick={() => setSavings(null)}>Đặt mục tiêu mới</button>
          <button className="btn btn-secondary" onClick={() => setMove("in")}><ArrowDownToLine size={18} aria-hidden="true" /> Bỏ thêm</button>
        </div>
      ) : (
        <div className="row-actions">
          <button className="btn btn-primary" style={{ flex: 1.4 }} onClick={() => setMove("in")}><ArrowDownToLine size={18} aria-hidden="true" /> Bỏ thêm</button>
          <button className="btn btn-secondary" style={{ flex: 1 }} onClick={() => setMove("out")}><ArrowUpFromLine size={18} aria-hidden="true" /> Rút ra</button>
        </div>
      )}

      <section aria-labelledby="sv-h">
        <div className="sv-head">
          <h3 id="sv-h">Gần đây</h3>
          <button className="link-btn small" onClick={() => setEditing(true)}><Pencil size={14} aria-hidden="true" /> Sửa mục tiêu</button>
        </div>
        {info.flow.length === 0 ? (
          <p className="text-2" style={{ margin: 0, fontSize: "var(--fs-body)" }}>Chưa có khoản nào. Gửi tiết kiệm trên sao kê từ {dateShort(savings.start)} trở đi {me} tự cộng vào đây.</p>
        ) : (
          <ul className="sv-list">
            {info.flow.slice(0, 6).map((f) => (
              <li key={f.id}>
                <span>{f.note || (f.amount > 0 ? "Bỏ vào" : "Rút ra")}<small>{dateShort(f.date)} · {f.from === "statement" ? "từ sao kê" : "tự ghi"}</small></span>
                <b className={`num ${f.amount > 0 ? "pos" : "neg"}`}>{f.amount > 0 ? "+" : "−"}{vndShort(Math.abs(f.amount))}</b>
                {f.from !== "statement" && (
                  <button className="icon-btn" aria-label={`Xoá lần ${f.amount > 0 ? "bỏ vào" : "rút ra"} ngày ${dateShort(f.date)}`} onClick={() => {
                    setSavings({ ...savings, moves: savings.moves.filter((m) => m.id !== f.id) });
                    toast({ text: "Đã xoá lần ghi này." });
                  }}><X size={16} aria-hidden="true" /></button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function GoalForm({ initial, onDone, onCancel }: { initial: SavingsGoal | null; onDone: (g: SavingsGoal) => void; onCancel?: () => void }) {
  const { you, Me, today, plan } = useStore();
  const [name, setName] = useState(initial?.name ?? "Quỹ dự phòng");
  const [target, setTarget] = useState(initial?.target ?? 0);
  const [deadline, setDeadline] = useState(initial?.deadline ?? "");
  const months = Array.from({ length: 24 }, (_, i) => monthKeyOf(new Date(today.getFullYear(), today.getMonth() + i + 1, 1)));
  const ideas = [3_000_000, 5_000_000, 10_000_000, 20_000_000];

  return (
    <div className="savings stack">
      <div className="savings-hero">
        <Pot state="lon" size={132} />
        <p className="bubble" style={{ margin: 0 }}>
          {Me} gieo một chậu mai cho {you} nha! Đặt một mục tiêu để dành, cây lớn dần theo số tiền, đủ là trổ bông.
        </p>
      </div>
      <div className="field">
        <label htmlFor="sv-name">Để dành cho</label>
        <input id="sv-name" type="text" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} placeholder="VD: Quỹ dự phòng, mua laptop" />
      </div>
      <MoneyInput big value={target} onChange={setTarget} label="Mục tiêu" />
      <div className="preset-chips" role="group" aria-label="Gợi ý mục tiêu">
        {ideas.map((v) => <button key={v} type="button" className="tab" aria-pressed={target === v} onClick={() => setTarget(v)}>{vndShort(v)}</button>)}
      </div>
      <div className="field">
        <label htmlFor="sv-deadline">Muốn đủ trước <span className="muted">(không bắt buộc)</span></label>
        <Select id="sv-deadline" label="Hạn chót" cols={3} value={deadline} onChange={setDeadline}
          options={[{ value: "", label: "Không đặt hạn", wide: true }, ...months.map((m) => ({ value: m, label: `T${Number(m.slice(5))}/${m.slice(2, 4)}` }))]} />
        {plan && plan.savings > 0 && <span className="hint">Kế hoạch tháng của {you} đang để dành {vnd(plan.savings)} mỗi tháng.</span>}
      </div>
      <div className="row-actions">
        {onCancel && <button className="btn btn-ghost" onClick={onCancel}>Huỷ</button>}
        <button className="btn btn-primary" style={{ flex: 1 }} disabled={target <= 0 || !name.trim()}
          onClick={() => onDone({ name: name.trim(), target, deadline: deadline || null, start: initial?.start ?? isoDay(today), moves: initial?.moves ?? [] })}>
          {initial ? "Lưu mục tiêu" : "Gieo hạt"}
        </button>
      </div>
    </div>
  );
}
