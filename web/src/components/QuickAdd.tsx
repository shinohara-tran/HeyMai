import { CalendarDays, Check, Plus, Trash2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { CategoryIcon, UNKNOWN } from "../categories";
import { dateShort, isoDay, vnd, vndShort } from "../format";
import { parseQuick } from "../quickParse";
import { useStore, type QuickPreset } from "../store";
import type { Category, Direction, ManualEntry } from "../types";
import { AmountChips, MoneyInput } from "./Money";
import { DatePicker } from "./Pickers";
import { catName } from "./Tx";
import { Sheet } from "./ui";

const pad = (n: number) => String(n).padStart(2, "0");

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "000", "0", "⌫"];
/** Một lần bấm bàn phím số: thêm chữ số vào cuối, ⌫ bỏ chữ số cuối. Tối đa 12 chữ số (dưới 1.000 tỷ). */
export function keypadPress(value: number, key: string): number {
  if (key === "⌫") return Math.floor(value / 10);
  const next = Number(`${value || ""}${key}`);
  return next < 1e12 ? next : value;
}

/** Bàn phím số trên điện thoại: bấm là ra số, không bật bàn phím máy. Máy tính gõ bằng bàn phím thật nên ẩn. */
function Keypad({ onKey }: { onKey: (key: string) => void }) {
  return (
    <div className="keypad" role="group" aria-label="Bàn phím số">
      {KEYS.map((k) => (
        <button key={k} type="button" onClick={() => onKey(k)} aria-label={k === "⌫" ? "Xoá một số" : k}>{k}</button>
      ))}
    </div>
  );
}

/** Danh mục dùng được cho khoản ghi tay: tiền ra thì chi tiêu + để dành, tiền vào thì các mục tiền vào. */
export function manualChoices(taxonomy: Category[], direction: Direction) {
  return taxonomy.filter((c) => !UNKNOWN.has(c.code) &&
    (direction === "debit" ? c.group === "chi_tieu" || c.group === "tich_luy" : c.group === "tien_vao"));
}

/** Ô chọn danh mục gọn, có nút thêm mục riêng */
export function CategoryPicker({ direction, value, onChange }: { direction: Direction; value: string | null; onChange: (c: string) => void }) {
  const { data, addCustomCategory, toast, you, Me } = useStore();
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  if (!data) return null;

  const add = async () => {
    if (!name.trim()) return;
    setBusy(true);
    const code = await addCustomCategory(name, direction === "debit" ? "chi_tieu" : "tien_vao");
    setBusy(false);
    if (code) {
      onChange(code);
      setAdding(false);
      setName("");
      toast({ text: `Đã thêm mục “${name.trim()}”.`, mood: "thanh-cong" });
    } else {
      toast({ text: `${Me} chưa thêm được mục này, ${you} thử tên khác nha.`, kind: "error" });
    }
  };

  return (
    <div className="field">
      <span className="label" id={`cat-${direction}`}>Danh mục</span>
      <div className="cat-grid compact" role="group" aria-labelledby={`cat-${direction}`}>
        {manualChoices(data.taxonomy, direction).map((c) => (
          <button key={c.code} type="button" className="cat-choice" aria-pressed={value === c.code} onClick={() => onChange(c.code)}>
            <span className="check" aria-hidden="true"><Check size={12} strokeWidth={3} /></span>
            <CategoryIcon code={c.code} />
            {c.name}
          </button>
        ))}
        {!adding && (
          <button type="button" className="cat-choice add" onClick={() => setAdding(true)}>
            <span className="icon-tile tone-gray" aria-hidden="true"><Plus size={20} /></span>
            Mục mới
          </button>
        )}
      </div>
      {adding && (
        <div className="inline-add">
          <input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="VD: Nuôi mèo, Quà người yêu"
            aria-label="Tên mục mới" maxLength={40} autoFocus onKeyDown={(e) => { if (e.key === "Enter") void add(); }} />
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => { setAdding(false); setName(""); }}>Huỷ</button>
          <button type="button" className="btn btn-primary btn-sm" disabled={!name.trim() || busy} onClick={add}>Thêm</button>
        </div>
      )}
    </div>
  );
}

function QuickAddForm({ preset }: { preset: QuickPreset }) {
  const { data, entries, saveEntry, removeEntry, closeQuickAdd, todayKey, today, status, plan, toast, you, markActive, me, Me } = useStore();
  const editing = !!preset.id && entries.some((e) => e.id === preset.id);
  const [direction, setDirection] = useState<Direction>(preset.direction ?? "debit");
  // tiền vào mặc định "Thu nhập phụ": lương đã nằm trong kế hoạch nên ghi là lương thì không cộng thêm tiền tiêu
  const lastCat = (d: Direction) => [...entries].reverse().find((e) => e.direction === d)?.category ?? (d === "debit" ? "an_uong" : "thu_nhap_phu");
  const [amount, setAmountRaw] = useState(preset.amount ?? 0);
  const [amountLocked, setAmountLocked] = useState(false);   // người dùng tự nhập số tiền (ô số, chip, "Hay ghi")
  const setAmount = (v: number) => { setAmountRaw(v); setAmountLocked(v > 0); };
  const [category, setCategory] = useState<string | null>(preset.category ?? lastCat(preset.direction ?? "debit"));
  const [note, setNote] = useState(preset.note ?? "");
  const [cash, setCash] = useState(preset.cash ?? false);
  const [date, setDate] = useState((preset.date ?? todayKey).slice(0, 10));
  const [saving, setSaving] = useState(false);
  const [quick, setQuick] = useState("");
  const [heard, setHeard] = useState<string | null>(null);

  const yesterday = useMemo(() => { const d = new Date(today); d.setDate(d.getDate() - 1); return isoDay(d); }, [today]);

  // "Hay ghi": các khoản lặp lại nhiều nhất, một chạm là điền sẵn.
  const frequent = useMemo(() => {
    const m = new Map<string, { e: ManualEntry; n: number; i: number }>();
    entries.forEach((e, i) => {
      if (e.direction !== direction) return;
      const k = `${e.category}|${e.amount}|${e.note.trim().toLowerCase()}`;
      const cur = m.get(k);
      m.set(k, { e, n: (cur?.n ?? 0) + 1, i });
    });
    return [...m.values()].sort((a, b) => b.n - a.n || b.i - a.i).slice(0, 4).map((x) => x.e);
  }, [entries, direction]);

  // Chia sẻ tin nhắn từ app khác vào HeyMai: đọc ngay như khi dán vào ô gõ nhanh
  const sharedDone = useRef(false);
  useEffect(() => {
    if (!data || !preset.shared || sharedDone.current) return;
    sharedDone.current = true;
    onQuick(preset.shared);
  }, [data]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!data) return null;
  const switchDir = (d: Direction) => { setDirection(d); setCategory(lastCat(d)); };

  /** Gõ "phở 45k" hoặc dán tin nhắn biến động số dư: điền sẵn các ô bên dưới để người dùng xem lại. */
  const onQuick = (text: string) => {
    setQuick(text);
    const g = parseQuick(text, entries);
    if (!g) { setHeard(text.trim() ? `${Me} chưa thấy số tiền, gõ kiểu “phở 45k” nha.` : null); return; }
    if (g.transfer) { setHeard(`Đây là ${vnd(g.amount)} chuyển giữa các ví của ${you} (${g.note.toLowerCase()}): tiền chỉ đổi ví nên không cần ghi là khoản chi hay thu nha.`); return; }
    // Chữ gõ tay chỉ đổi sang "Tiền vào" khi có dấu hiệu (+, lương, thưởng…); không có dấu hiệu thì giữ tab đang chọn.
    // Tin nhắn ngân hàng thì có dấu +/− thật nên theo tin nhắn.
    const dir: Direction = g.fromSms || g.direction === "credit" ? g.direction : direction;
    const cats = manualChoices(data!.taxonomy, dir).map((c) => c.code);
    const cat = g.category && cats.includes(g.category) ? g.category : dir === direction ? category : lastCat(dir);
    const money = amountLocked && amount > 0 ? amount : g.amount;   // số tiền người dùng đã tự nhập thì giữ nguyên
    setDirection(dir);
    setAmountRaw(money);
    setCategory(cat);
    setNote(g.note.slice(0, 80));
    const day = g.yesterday ? yesterday : g.date;
    if (day && day <= todayKey) setDate(day);
    setHeard(`${Me} hiểu: ${dir === "credit" ? "tiền vào" : "khoản chi"} ${vnd(money)}${cat ? ` · ${catName(data!.taxonomy, cat)}` : ""}${g.yesterday ? " · hôm qua" : g.date ? ` · ngày ${dateShort(g.date)}` : ""}. ${you.charAt(0).toUpperCase() + you.slice(1)} xem lại rồi lưu nha.`);
  };
  const valid = amount > 0 && !!category && date <= todayKey;
  // phong bì của danh mục đang chọn còn bao nhiêu hôm nay (chỉ khoản chi hôm nay, có kế hoạch)
  const pocketLeft = direction === "debit" && date === todayKey ? status?.pockets.find((p) => p.code === category)?.left ?? null : null;

  const save = async () => {
    if (!valid || !category) return;
    setSaving(true);
    const now = new Date();
    const keepTime = preset.date && preset.date.slice(0, 10) === date && preset.date.length > 10;
    const when = keepTime ? preset.date! : date === todayKey ? `${date}T${pad(now.getHours())}:${pad(now.getMinutes())}:00` : date;
    const entry: ManualEntry = {
      id: editing ? preset.id! : `m${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`,
      date: when, amount, direction, category, note: note.trim(),
      ...(direction === "debit" && cash ? { cash: true } : {}),
    };
    const ok = await saveEntry(entry);
    setSaving(false);
    closeQuickAdd();
    // Ghi một khoản của hôm nay cũng là đã nhìn tiền hôm nay: giữ chuỗi.
    if (!editing && date === todayKey) markActive();
    if (!ok) {
      toast({ text: `${Me} đã lưu khoản này trong máy, nhưng máy chủ chưa tính lại được. Lát nữa mở lại app là có nha.`, kind: "error" });
      return;
    }
    let text = `Đã ghi ${vnd(amount)} · ${catName(data.taxonomy, category)}.`;
    const flex = data.taxonomy.find((c) => c.code === category)?.group === "chi_tieu" && !plan?.fixed.some((f) => !f.recurring && f.category === category);
    if (!editing && status && direction === "debit" && date === todayKey && flex) {
      const left = status.remainingToday - amount;
      text += left >= 0 ? ` Hôm nay ${you} còn tiêu được ${vnd(left)}.` : ` Hôm nay đã vượt ${vnd(-left)} rồi nha.`;
    }
    toast({ text, mood: "thanh-cong" });
  };

  const remove = async () => {
    if (!preset.id) return;
    setSaving(true);
    await removeEntry(preset.id);
    setSaving(false);
    closeQuickAdd();
    toast({ text: "Đã xoá khoản ghi tay." });
  };

  return (
    <>
      {!editing && (
        <div className="field">
          <label htmlFor="qa-quick">Gõ nhanh <span className="muted">(hoặc dán tin nhắn ngân hàng)</span></label>
          <textarea id="qa-quick" rows={1} className="quick-line" value={quick} onChange={(e) => onQuick(e.target.value)} data-autofocus={!preset.amount || undefined}
            placeholder="VD: phở bò 45k · +2tr thưởng" autoComplete="off" spellCheck={false} />
          {heard && <span className="hint" aria-live="polite">{heard}</span>}
        </div>
      )}

      <div className="segmented full" role="group" aria-label="Loại khoản">
        <button aria-pressed={direction === "debit"} onClick={() => switchDir("debit")}>Khoản chi</button>
        <button aria-pressed={direction === "credit"} onClick={() => switchDir("credit")}>Tiền vào</button>
      </div>

      <MoneyInput big value={amount} onChange={setAmount} label="Số tiền" autoFocus={!editing && !!preset.amount}
        hint="Gõ tắt được: 50k = 50.000đ, 1tr5 = 1.500.000đ" />
      {pocketLeft !== null && (amount > Math.max(0, pocketLeft)
        ? <p className="pocket-left warn">Khoản này làm phong bì {catName(data.taxonomy, category!)} lố {vndShort(amount - Math.max(0, pocketLeft))} hôm nay. Vẫn lưu được, {me} chia lại các ngày sau cho.</p>
        : <p className="pocket-left">Phong bì {catName(data.taxonomy, category!)} còn {vndShort(pocketLeft)} hôm nay</p>)}
      <Keypad onKey={(k) => { setAmountRaw((v) => keypadPress(v, k)); setAmountLocked(true); }} />
      <AmountChips amounts={direction === "debit" ? [20_000, 30_000, 50_000, 100_000, 200_000, 500_000] : [100_000, 500_000, 1_000_000, 2_000_000, 5_000_000]}
        value={amount} onPick={setAmount} />

      {frequent.length > 0 && !editing && (
        <div className="field">
          <span className="label">Hay ghi</span>
          <div className="amount-chips">
            {frequent.map((e) => (
              <button key={e.id} type="button" className="tab" onClick={() => { setAmount(e.amount); setCategory(e.category); setNote(e.note); }}>
                <CategoryIcon code={e.category} />
                {e.note || catName(data.taxonomy, e.category)} · {vndShort(e.amount)}
              </button>
            ))}
          </div>
        </div>
      )}

      <CategoryPicker direction={direction} value={category} onChange={setCategory} />
      {direction === "credit" && plan && (
        <p className="hint-line" style={{ margin: 0 }}>
          {category === "luong"
            ? `Lương đã tính trong kế hoạch tháng nên ${Me.toLowerCase()} không cộng thêm vào tiền tiêu.`
            : `Khoản này cộng vào tiền ${you} tiêu được tháng này${date === todayKey ? ", dùng được ngay hôm nay" : ""}.`}
        </p>
      )}

      {direction === "debit" && (
        <label className="check-line">
          <input type="checkbox" checked={cash} onChange={(e) => setCash(e.target.checked)} />
          <span>Trả bằng tiền mặt <span className="muted">(trừ vào tiền mặt đã rút, không tính chi hai lần)</span></span>
        </label>
      )}

      <div className="field">
        <label htmlFor="qa-note">Ghi chú <span className="muted">(không bắt buộc)</span></label>
        <input id="qa-note" type="text" value={note} onChange={(e) => setNote(e.target.value)} maxLength={80}
          placeholder={direction === "debit" ? "VD: bún chả, đổ xăng" : "VD: thưởng, bán đồ cũ"} autoComplete="off" />
      </div>

      <div className="field">
        <span className="label" id="qa-date">Ngày</span>
        <div className="date-row" role="group" aria-labelledby="qa-date">
          <button type="button" className="tab" aria-pressed={date === todayKey} onClick={() => setDate(todayKey)}>Hôm nay</button>
          <button type="button" className="tab" aria-pressed={date === yesterday} onClick={() => setDate(yesterday)}>Hôm qua</button>
          <DatePicker value={date} max={todayKey} onChange={setDate} label="Chọn ngày khác">
            <CalendarDays size={16} aria-hidden="true" /> {date !== todayKey && date !== yesterday ? dateShort(date) : "Ngày khác"}
          </DatePicker>
        </div>
      </div>

      <div className="row-actions">
        {editing && (
          <button className="btn btn-danger" onClick={remove} disabled={saving}><Trash2 size={16} aria-hidden="true" /> Xoá</button>
        )}
        <button className="btn btn-primary" style={{ flex: 1 }} onClick={save} disabled={!valid || saving}>
          {saving && <span className="spinner" aria-hidden="true" />}
          {editing ? "Lưu thay đổi" : direction === "debit" ? "Lưu khoản chi" : "Lưu tiền vào"}
        </button>
      </div>
    </>
  );
}

export function QuickAddSheet() {
  const { quickAdd, closeQuickAdd, entries } = useStore();
  const editing = !!quickAdd?.id && entries.some((e) => e.id === quickAdd.id);
  return (
    <Sheet open={quickAdd !== null} onClose={closeQuickAdd} title={editing ? "Sửa khoản ghi tay" : "Ghi nhanh"}>
      {quickAdd && <QuickAddForm key={quickAdd.id ?? "new"} preset={quickAdd} />}
    </Sheet>
  );
}
