/* Mai hỏi nhanh: người nhận / người chuyển lặp lại nhiều lần mà Mai chưa biết là gì.
   Đo trên sao kê thật (quyết định 14): luật từ khoá chỉ đúng ~10–15% vì phần lớn là chuyển khoản vào tài khoản cá nhân
   của người bán; dạy theo người nhận đưa lên ~45%. Nên hỏi người lặp lại nhiều nhất trước, ngay ở Hôm nay, một chạm là xong. */
import { useMemo, useState, type CSSProperties } from "react";
import { CategoryIcon } from "../categories";
import { vndShort } from "../format";
import { useStore } from "../store";
import type { Transaction } from "../types";
import { incomeToAsk } from "../planMath";
import { catName } from "./Tx";
import { Mascot } from "./ui";

export interface PartyAsk { keyword: string; name: string; direction: Transaction["direction"]; count: number; total: number }

/** Người nhận / chuyển (từ khoá "@-TEN" / "@+TEN") còn chờ dạy, gặp ít nhất 2 lần; nhiều lần nhất lên trước. */
export function repeatParties(transactions: Transaction[]): PartyAsk[] {
  const m = new Map<string, PartyAsk>();
  for (const t of transactions) {
    if (!t.teach || !t.keyword?.startsWith("@")) continue;
    const a = m.get(t.keyword) ?? { keyword: t.keyword, name: t.merchant, direction: t.direction, count: 0, total: 0 };
    a.count++;
    a.total += t.amount;
    m.set(t.keyword, a);
  }
  return [...m.values()].filter((a) => a.count >= 2).sort((a, b) => b.count - a.count || b.total - a.total);
}

// Chuyển khoản cho cá nhân thường là trả quán ăn, đồ dùng, xe ôm (nạp ví MoMo / ZaloPay thì là tự chuyển); tiền vào thường là người nhà, bạn trả lại, khách mua hàng.
const CHOICES = {
  debit: ["an_uong", "mua_sam", "nhu_yeu_pham", "di_chuyen", "hoa_don", "nha_o", "chuyen_nguoi_khac", "tu_chuyen"],
  credit: ["nhan_tu_nguoi_khac", "thu_nhap_phu", "luong", "hoan_tien", "tu_chuyen"],
};

export function AskParty({ style }: { style?: CSSProperties }) {
  const { data, teach, toast, you, You, me, Me, navigate, plan, status, todayKey, setIncomeAsk } = useStore();
  const [later, setLater] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const ask = useMemo(() => repeatParties(data?.transactions ?? []).find((a) => !later.includes(a.keyword)), [data, later]);
  if (!data || !ask) return null;

  const pick = async (code: string) => {
    setBusy(true);
    const ok = await teach({ [ask.keyword]: code });
    setBusy(false);
    toast(ok
      ? { text: `Xong! ${Me} xếp ${ask.count} khoản của ${ask.name} vào ${catName(data.taxonomy, code)}, lần sau ${me} tự nhớ.`, mood: "cam-on" }
      : { text: `${Me} chưa lưu được, ${you} thử lại nha.`, kind: "error" });
    const extra = ok && plan ? incomeToAsk(data.transactions.filter((t) => t.keyword === ask.keyword), code, status, todayKey) : 0;
    if (extra > 0) setIncomeAsk({ amount: extra, from: ask.name });
  };

  return (
    <section className="card ask-party" aria-labelledby="ask-h" style={style}>
      <div className="ask-head">
        <Mascot mood="suy-nghi" size={60} />
        <p id="ask-h">
          {You} {ask.direction === "debit" ? "chuyển cho" : "nhận từ"} <b>{ask.name}</b> {ask.count} lần ({vndShort(ask.total)}).
          {ask.direction === "debit" ? " Thường là trả tiền gì vậy?" : " Tiền này thường là gì vậy?"}
        </p>
      </div>
      <div className="ask-choices" role="group" aria-label={`Chọn danh mục cho ${ask.name}`}>
        {CHOICES[ask.direction].map((c) => (
          <button key={c} type="button" className="tab" disabled={busy} onClick={() => void pick(c)}>
            <CategoryIcon code={c} /> {catName(data.taxonomy, c)}
          </button>
        ))}
      </div>
      <div className="row-actions">
        <button className="link-btn small" onClick={() => navigate("day-em")}>Mục khác…</button>
        <button className="link-btn small" style={{ marginLeft: "auto" }} onClick={() => setLater([...later, ask.keyword])}>Để sau</button>
      </div>
    </section>
  );
}
