import { useId, useState } from "react";
import { formatMoneyInput, parseMoney } from "../format";

const MAX = 10_000_000_000;

/** "50k" → 50.000 · "1tr5" → 1.500.000 · "1,5tr" → 1.500.000 · chữ số thường giữ nguyên */
export function parseMoneyLoose(raw: string): number {
  const s = raw.trim().toLowerCase().replace(/\s+/g, "");
  const tr = s.match(/^(\d+)(?:[.,](\d+))?(tr|triệu|m)(\d*)$/);
  if (tr) {
    const whole = Number(tr[1]);
    const frac = tr[2] ?? tr[4] ?? "";
    return Math.round((whole + (frac ? Number(`0.${frac}`) : 0)) * 1_000_000);
  }
  const k = s.match(/^(\d+)(?:[.,](\d+))?k$/);
  if (k) return Math.round((Number(k[1]) + (k[2] ? Number(`0.${k[2]}`) : 0)) * 1_000);
  return parseMoney(s);
}

/** Ô nhập tiền: tự thêm dấu chấm ngăn cách, hiểu "50k", "1tr5". */
export function MoneyInput({ value, onChange, label, hint, big = false, autoFocus = false, id, placeholder = "0" }: {
  value: number; onChange: (n: number) => void; label?: string; hint?: string; big?: boolean;
  autoFocus?: boolean; id?: string; placeholder?: string;
}) {
  const auto = useId();
  const inputId = id ?? auto;
  // Đang gõ dở "1t", "50k" thì giữ nguyên chữ người dùng gõ; còn lại hiện số có dấu chấm.
  const [text, setText] = useState<string | null>(null);
  return (
    <div className={`field money-field${big ? " big" : ""}`}>
      {label && <label htmlFor={inputId}>{label}</label>}
      <div className="money-input">
        <input
          id={inputId}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          placeholder={placeholder}
          value={text ?? formatMoneyInput(value)}
          autoFocus={autoFocus}
          data-autofocus={autoFocus || undefined}
          onChange={(e) => {
            const raw = e.target.value;
            const hasUnit = /[a-zà-ỹ]/i.test(raw);
            setText(/[a-zà-ỹ]$/i.test(raw.trim()) ? raw : null);
            onChange(Math.min(MAX, hasUnit ? parseMoneyLoose(raw) : parseMoney(raw)));
          }}
          onFocus={(e) => e.currentTarget.select()}
          onBlur={() => setText(null)}
        />
        <span aria-hidden="true">đ</span>
      </div>
      {hint && <span className="hint">{hint}</span>}
    </div>
  );
}

/** Các nút số tiền hay dùng */
export function AmountChips({ amounts, onPick, value }: { amounts: number[]; onPick: (n: number) => void; value?: number }) {
  return (
    <div className="amount-chips" role="group" aria-label="Số tiền nhanh">
      {amounts.map((a) => (
        <button key={a} type="button" className="tab" aria-pressed={value === a} onClick={() => onPick(a)}>
          {a >= 1_000_000 ? `${a / 1_000_000}tr` : `${a / 1000}k`}
        </button>
      ))}
    </div>
  );
}
