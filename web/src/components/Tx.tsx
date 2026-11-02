import { Check } from "lucide-react";
import { useMemo, useState } from "react";
import { CategoryIcon, UNKNOWN } from "../categories";
import { dateFull, dateShort, signedVnd, SOURCE_NAME, timeOf, vnd } from "../format";
import { useStore } from "../store";
import { normalize } from "../text";
import type { Category, Transaction } from "../types";
import { afterSheetClose, MascotImg, Sheet, SourceBadge } from "./ui";

export const catName = (taxonomy: Category[], code: string) => taxonomy.find((c) => c.code === code)?.name ?? code;

/** Tiêu đề hiển thị: cặp tự chuyển thì nói rõ chuyển đi đâu, thay vì mô tả dài của ngân hàng. */
export function txTitle(t: Transaction, partner?: string) {
  if (t.category === "tu_chuyen" && partner) {
    const other = SOURCE_NAME[partner] ?? partner;
    return t.direction === "debit" ? `Chuyển sang ${other}` : `Nhận từ ${other}`;
  }
  return t.merchant;
}

/** Quy tắc theo người nhận / người chuyển: từ khoá bắt đầu bằng @ */
export const isPartyRule = (k: string) => k.startsWith("@");
export const partyOf = (k: string) => k.replace(/^@[+-]?/, "");
/** "@-TEN": chỉ tiền ra · "@+TEN": chỉ tiền vào · "@TEN": cả hai */
export const partyRuleText = (k: string) =>
  k.startsWith("@-") ? `Chuyển cho ${partyOf(k)}` : k.startsWith("@+") ? `Nhận từ ${partyOf(k)}` : `Người nhận / chuyển: ${partyOf(k)}`;
export const partyLabel = (direction: "debit" | "credit") => (direction === "debit" ? "Người nhận" : "Người chuyển");

/** Từ khoá gợi ý khi sửa danh mục một giao dịch bất kỳ */
export function defaultKeyword(t: Transaction) {
  if (t.keyword) return t.keyword;
  if (t.counterparty) return `@${t.direction === "debit" ? "-" : "+"}${normalize(t.counterparty)}`;
  return t.category_match ?? normalize(t.merchant);
}

export function usePartners() {
  const { data } = useStore();
  return useMemo(() => {
    const m = new Map<string, string>();
    for (const p of data?.transfers ?? []) {
      m.set(p.debit_id, p.to);
      m.set(p.credit_id, p.from);
    }
    return m;
  }, [data]);
}

export function TxRow({ t, onOpen, showDate = false }: { t: Transaction; onOpen: (t: Transaction) => void; showDate?: boolean }) {
  const { data } = useStore();
  const partners = usePartners();
  if (!data) return null;
  const internal = t.category === "tu_chuyen";
  return (
    <button className="row" onClick={() => onOpen(t)}>
      <CategoryIcon code={t.category} />
      <span className="main-col">
        <span className="title">{txTitle(t, partners.get(t.id))}</span>
        <span className="sub">
          <span>{catName(data.taxonomy, t.category)}</span>
          <span aria-hidden="true">·</span>
          <span>{SOURCE_NAME[t.source]}</span>
          {(showDate || t.has_time) && <span aria-hidden="true">·</span>}
          {showDate ? <span>{dateShort(t.time)}</span> : t.has_time && <span>{timeOf(t.time)}</span>}
        </span>
      </span>
      <span className={`amount num ${internal ? "internal" : t.direction === "credit" ? "in" : ""}`}>
        {signedVnd(t.amount, t.direction)}
      </span>
    </button>
  );
}

/* ------------------------------------------------------------------ chọn danh mục */

export function choicesFor(taxonomy: Category[], direction: "debit" | "credit") {
  return taxonomy.filter((c) =>
    !UNKNOWN.has(c.code) &&
    (direction === "debit"
      ? c.group === "chi_tieu" || c.group === "tich_luy" || c.group === "luan_chuyen"
      : c.group === "tien_vao" || c.group === "tich_luy" || c.group === "luan_chuyen"));
}

export function CategoryGrid({ direction, value, onChange }: {
  direction: "debit" | "credit"; value: string | null; onChange: (code: string) => void;
}) {
  const { data } = useStore();
  if (!data) return null;
  return (
    <div className="cat-grid" role="group" aria-label="Chọn danh mục">
      {choicesFor(data.taxonomy, direction).map((c) => (
        <button key={c.code} className="cat-choice" aria-pressed={value === c.code} onClick={() => onChange(c.code)}>
          <span className="check" aria-hidden="true"><Check size={14} strokeWidth={3} /></span>
          <CategoryIcon code={c.code} />
          {c.name}
        </button>
      ))}
    </div>
  );
}

/** Ô "ghi nhớ cho những lần sau".
 *  Bật: mọi khoản có từ khoá (hoặc cùng người nhận, nếu từ khoá bắt đầu bằng @). Tắt: chỉ đúng mô tả này. */
export function RuleBox({ keyword, setKeyword, general, setGeneral, description, direction }: {
  keyword: string; setKeyword: (k: string) => void; general: boolean; setGeneral: (v: boolean) => void;
  description: string; direction: "debit" | "credit";
}) {
  const { You, me, Me } = useStore();
  const party = isPartyRule(keyword);
  const who = direction === "debit" ? "chuyển cho" : "nhận từ";
  return (
    <div className="rule-box">
      <div className="rule-head">
        <div>
          <div className="t" id="rule-t">Ghi nhớ cho những lần sau</div>
          <div className="d">
            {!general ? <>Chỉ những khoản ghi đúng “{description}”.</>
              : party ? <>Mọi khoản {who} <b>{partyOf(keyword)}</b> {me} sẽ tự xếp như vậy.</>
                : <>Mọi khoản có chữ <b>“{keyword || "…"}”</b> {me} sẽ tự xếp như vậy.</>}
          </div>
        </div>
        <label className="switch">
          <input type="checkbox" role="switch" checked={general} onChange={(e) => setGeneral(e.target.checked)} aria-labelledby="rule-t" />
          <span />
        </label>
      </div>
      {general && !party && (
        <div className="field">
          <label htmlFor="kw">Từ khoá</label>
          <input id="kw" type="text" value={keyword} onChange={(e) => setKeyword(e.target.value.toUpperCase())} autoComplete="off" spellCheck={false} />
          <span className="hint">Ngắn hơn thì bắt được nhiều cửa hàng hơn, nhưng dễ bắt nhầm. {You} sửa được.</span>
        </div>
      )}
      {general && party && (
        <div className="hint" style={{ fontSize: "var(--fs-meta)", color: "var(--text-3)" }}>
          {Me} nhận ra theo cột {partyLabel(direction).toLowerCase()} trên sao kê, không theo nội dung chuyển khoản.
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ chi tiết giao dịch */

const SOURCE_REASON: Record<Transaction["category_source"], (m: string | null, you: string, me: string) => string> = {
  user_rule: (m, you) => m && isPartyRule(m)
    ? `Theo quy tắc ${you} đã dạy: người nhận / chuyển là “${partyOf(m)}”.`
    : `Theo quy tắc ${you} đã dạy: có chữ “${m}”.`,
  owner: (_m, you, me) => `Người bên kia đứng đúng tên chủ tài khoản, nên ${me} hiểu là ${you} tự chuyển sang tài khoản khác của mình, không tính là chi tiêu hay thu nhập.`,
  merchant: (m, _you, me) => `Khớp tên cửa hàng ${me} đã biết: “${m}”.`,
  keyword: (m) => `Mô tả có từ khoá “${m}”.`,
  type: (m) => `Theo loại giao dịch: “${m}”.`,
  transfer: (_m, you) => `Là một nửa của một cặp tự chuyển giữa các ví của ${you}, nên không tính là chi tiêu.`,
  unknown: (_m, _you, me) => `Chưa khớp quy tắc nào, ${me} chưa dám đoán.`,
  manual: (_m, you) => `Khoản ${you} tự ghi tay.`,
  manual_match: (m, you, me) => `Trùng với khoản ${you} đã ghi tay${m ? ` “${m}”` : ""} (cùng số tiền, gần ngày), nên ${me} lấy danh mục ${you} chọn và không đếm hai lần.`,
};

export function TxDetail({ t, onClose }: { t: Transaction | null; onClose: () => void }) {
  const { data, teach, toast, you, navigate, entries, openQuickAdd, me, Me } = useStore();
  const partners = usePartners();
  const [editing, setEditing] = useState(false);
  const [cat, setCat] = useState<string | null>(null);
  const [general, setGeneral] = useState(true);
  const [keyword, setKeyword] = useState("");
  const [saving, setSaving] = useState(false);

  const close = () => { setEditing(false); setCat(null); onClose(); };
  if (!data) return null;

  const startEdit = (tx: Transaction) => {
    setEditing(true);
    setCat(UNKNOWN.has(tx.category) ? null : tx.category);
    setKeyword(defaultKeyword(tx));
    setGeneral(true);
  };

  const save = async (tx: Transaction) => {
    if (!cat) return;
    const kw = general ? keyword.trim() : tx.description.toUpperCase();
    if (!kw) return;
    setSaving(true);
    const ok = await teach({ [kw]: cat });
    setSaving(false);
    if (ok) {
      const what = isPartyRule(kw) ? partyOf(kw) : `“${kw}”`;
      // Em đoán sai mà được sửa thì ngượng, còn khoản em chưa biết thì cảm ơn.
      toast({ text: `Xong rồi! ${Me} đã nhớ ${what} là ${catName(data.taxonomy, cat)}.`, mood: tx.category_source === "unknown" ? "cam-on" : "ngai-ngung" });
      close();
    } else {
      toast({ text: `${Me} chưa lưu được, ${you} thử lại nha.`, kind: "error" });
    }
  };

  return (
    <Sheet open={!!t} onClose={close} title={editing ? "Sửa danh mục" : "Chi tiết giao dịch"}>
      {t && !editing && (
        <>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <CategoryIcon code={t.category} size="lg" />
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 700, fontSize: "var(--fs-body)" }}>{txTitle(t, partners.get(t.id))}</div>
              <div className={`display num amount ${t.category === "tu_chuyen" ? "internal" : t.direction === "credit" ? "in" : ""}`} style={{ fontSize: "var(--fs-display)" }}>
                {signedVnd(t.amount, t.direction)}
              </div>
            </div>
          </div>
          <dl className="kv">
            <dt>Danh mục</dt><dd>{catName(data.taxonomy, t.category)}</dd>
            <dt>Ví</dt><dd><SourceBadge source={t.source} /></dd>
            {t.counterparty && (<><dt>{partyLabel(t.direction)}</dt>
              <dd>{t.counterparty}{t.counterparty_bank ? ` · ${t.counterparty_bank}` : ""}</dd></>)}
            <dt>Thời gian</dt><dd>{dateFull(t.time)}{t.has_time ? ` · ${timeOf(t.time)}` : t.source === "MANUAL" ? "" : " · sao kê không ghi giờ"}</dd>
            <dt>{t.source === "MANUAL" ? "Ghi chú" : "Nội dung gốc"}</dt><dd style={{ fontWeight: 500 }}>{t.description}</dd>
            {t.source !== "MANUAL" && <><dt>Mã giao dịch</dt><dd className="num" style={{ fontWeight: 500 }}>{t.id}</dd></>}
          </dl>
          <div className="mascot-row">
            <MascotImg name="avatar" alt="" className="avatar sm" />
            <div className="bubble tail-left" style={{ fontSize: "var(--fs-body)" }}>
              <b>Vì sao {me} xếp vậy?</b><br />{SOURCE_REASON[t.category_source](t.category_match, you, me)}
            </div>
          </div>
          {t.source === "MANUAL" ? (
            <button className="btn btn-primary" onClick={() => {
              const e = entries.find((x) => `MANUAL:${x.id}` === t.id);
              close();
              if (e) afterSheetClose(() => openQuickAdd(e));
            }}>Sửa khoản ghi tay</button>
          ) : t.category === "tu_chuyen" && t.transfer_id ? (
            <button className="btn btn-secondary" onClick={() => { close(); afterSheetClose(() => navigate("chuyen-vi")); }}>Xem cặp tự chuyển</button>
          ) : (
            <button className="btn btn-primary" onClick={() => startEdit(t)}>
              {UNKNOWN.has(t.category) ? "Chọn danh mục" : "Sửa danh mục"}
            </button>
          )}
        </>
      )}
      {t && editing && (
        <>
          <div className="row" style={{ paddingTop: 0 }}>
            <CategoryIcon code={cat ?? t.category} />
            <span className="main-col"><span className="title">{t.merchant}</span><span className="sub">{dateFull(t.time)} · {vnd(t.amount)}</span></span>
          </div>
          <CategoryGrid direction={t.direction} value={cat} onChange={setCat} />
          <RuleBox keyword={keyword} setKeyword={setKeyword} general={general} setGeneral={setGeneral} description={t.description} direction={t.direction} />
          <div style={{ display: "flex", gap: 8 }}>
            <button className="btn btn-ghost" onClick={() => setEditing(false)} disabled={saving}>Quay lại</button>
            <button className="btn btn-primary" style={{ flex: 1 }} onClick={() => save(t)} disabled={!cat || saving || (general && !keyword.trim())}>
              {saving ? <span className="spinner" aria-hidden="true" /> : null}
              {saving ? "Đang lưu…" : `Lưu, ${me} nhớ rồi`}
            </button>
          </div>
        </>
      )}
    </Sheet>
  );
}
