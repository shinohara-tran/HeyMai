import { ArrowRight, CircleCheck, CircleAlert, ThumbsDown, ThumbsUp, UserCheck } from "lucide-react";
import { useMemo, useState } from "react";
import { Avatar, Empty, MaiSays, MonthPicker, PageHero, SourceBadge } from "../components/ui";
import { dateFull, dateShort, dayHeading, dayKey, monthName, SOURCE_NAME, timeOf, vnd } from "../format";
import { useStore } from "../store";
import type { Transfer } from "../types";

const keyOf = (p: Transfer) => `${p.debit_id}>${p.credit_id}`;

/** Cặp em chưa chắc: hỏi người dùng Đúng / Không phải */
function ReviewCard({ p }: { p: Transfer }) {
  const { decideTransfer, toast, you, You, loading, me } = useStore();
  const [busy, setBusy] = useState(false);
  const decide = async (choice: "confirm" | "reject") => {
    setBusy(true);
    await decideTransfer(keyOf(p), choice);
    setBusy(false);
    toast({
      text: choice === "confirm"
        ? `Ok, ${me} ghi nhận đây là ${you} tự chuyển, không tính vào chi tiêu.`
        : `Ok, ${me} tách ra thành hai giao dịch thường rồi nha.`,
      mood: "thanh-cong",
    });
  };
  return (
    <article className="card pair review" aria-label={`Cặp chưa chắc: ${SOURCE_NAME[p.from]} sang ${SOURCE_NAME[p.to]}, ${vnd(p.sent)}`}>
      <div className="pair-route">
        <SourceBadge source={p.from} />
        <ArrowRight size={16} aria-label="sang" />
        <SourceBadge source={p.to} />
        <span className="muted" style={{ fontSize: "var(--fs-meta)", marginLeft: "auto" }}>{dateFull(p.debit_time)}</span>
      </div>
      <div className="pair-amounts">
        <span className="sent num">{vnd(p.sent)}</span>
        <span className="text-2 num" style={{ fontSize: "var(--fs-meta)" }}>{p.fee > 0 ? `nhận ${vnd(p.received)} · phí ${vnd(p.fee)}` : "nhận đủ"}</span>
      </div>
      {(p.debit_description || p.credit_description) && (
        <dl className="kv small">
          {p.debit_description && <><dt>Bên chuyển ghi</dt><dd>{p.debit_description}</dd></>}
          {p.credit_description && <><dt>Bên nhận ghi</dt><dd>{p.credit_description}</dd></>}
        </dl>
      )}
      <div className="evidence" aria-label="Lý do ghép">{p.evidence.map((e) => <span key={e} className="chip">{e}</span>)}</div>
      <div className="text-2" style={{ fontSize: "var(--fs-body)", fontWeight: 600 }}>{You} tự chuyển tiền giữa hai ví này đúng không?</div>
      <div className="row-actions">
        <button className="btn btn-secondary btn-tight" style={{ flex: 1 }} disabled={busy || loading} onClick={() => decide("reject")}>
          <ThumbsDown size={16} aria-hidden="true" /> Không phải
        </button>
        <button className="btn btn-primary btn-tight" style={{ flex: 1 }} disabled={busy || loading} onClick={() => decide("confirm")}>
          <ThumbsUp size={16} aria-hidden="true" /> Đúng
        </button>
      </div>
    </article>
  );
}

export function Transfers() {
  const { data, current, view, you, You, decideTransfer, toast, loading, settings, navigate, me, Me } = useStore();
  const [source, setSource] = useState("all");
  const review = useMemo(() => (data?.transfers ?? []).filter((p) => !p.confirmed && (p.status === "review" || p.ambiguous)), [data]);

  const pairs = useMemo(() => {
    if (!data || !current) return [];
    return data.transfers.filter((p) => p.debit_time.startsWith(current.month) && (view === "all" || p.from === view || p.to === view)).reverse();
  }, [data, current, view]);

  if (!data) return null;
  if (!current) {
    return (
      <div className="page">
        <div className="page-head"><h1>Chuyển giữa các ví</h1></div>
        <div className="card"><Empty mood="tam-biet" title="Chưa có sao kê nào">Khi {you} tải sao kê của nhiều ví, {me} tự ghép các lần {you} chuyển tiền qua lại để không tính nhầm là chi tiêu.</Empty></div>
      </div>
    );
  }
  const sources = [...new Set(pairs.flatMap((p) => [p.from, p.to]))].sort();
  // cặp đang chờ xem đã hiện ở trên, không lặp lại trong danh sách tháng
  const pendingKeys = new Set(review.map(keyOf));
  const settled = pairs.filter((p) => !pendingKeys.has(keyOf(p)));
  const shown = source === "all" ? settled : settled.filter((p) => p.from === source || p.to === source);
  const total = pairs.reduce((a, p) => a + p.sent, 0);
  const fees = pairs.reduce((a, p) => a + p.fee, 0);

  return (
    <div className="page narrow">
      <PageHero title="Chuyển giữa các ví" tone="mint" stat={`${pairs.length} cặp`} statLabel="tự chuyển, không tính là chi tiêu"
        mood={review.length ? "nhac-nho" : "thanh-cong"} aside={<MonthPicker />}>
        {review.length > 0 && `Còn ${review.length} cặp ${me} chưa chắc. ${You} xem giúp nha, chạm một cái là xong.`}
      </PageHero>

      {review.length > 0 && (
        <section aria-labelledby="review-h" className="stack">
          <div className="section-head" style={{ marginTop: 0 }}>
            <h2 id="review-h">Chờ {you} xem ({review.length})</h2>
            {review.length > 2 && (
              <button className="btn btn-secondary btn-sm" disabled={loading} onClick={async () => {
                await decideTransfer(review.map(keyOf), "confirm");
                toast({ text: `Ok, ${me} ghi nhận cả ${review.length} cặp là ${you} tự chuyển.`, mood: "thanh-cong" });
              }}>Đúng hết {review.length} cặp</button>
            )}
          </div>
          {!settings.ownerNames.trim() && settings.mode !== "sample" && (
            <p className="callout warning">
              {You} chưa nhập tên chủ tài khoản nên {me} khó chắc hơn. Nhập tên như in trên sao kê là {me} tự ghép được nhiều cặp hơn.{" "}
              <button className="link-inline" onClick={() => navigate("cai-dat")}>Nhập tên</button>
            </p>
          )}
          <MaiSays mood="tim-thay" size={72}>
            Mấy cặp này {me} chưa chắc là {you} tự chuyển hay chuyển cho người khác. {You} trả lời giúp {me}, {me} nhớ luôn cho lần sau nha.
          </MaiSays>
          <div className="grid-2">{review.map((p) => <ReviewCard key={keyOf(p)} p={p} />)}</div>
        </section>
      )}

      <div className="card">
        <div className="mascot-row" style={{ alignItems: "center" }}>
          <Avatar />
          <div>
            <div style={{ fontWeight: 700 }}>
              {pairs.length > 0 ? `${monthName(current.month).replace(/^t/, "T")} ${you} tự chuyển ${pairs.length} lần · ${vnd(total)}` : `${monthName(current.month).replace(/^t/, "T")} chưa có lần tự chuyển nào`}
            </div>
            <div className="text-2" style={{ fontSize: "var(--fs-body)" }}>
              Tiền vẫn là của {you} nên {me} không tính vào chi tiêu. {Me} ghi lý do ghép từng cặp để {you} kiểm tra.
              {fees > 0 && <> Phí chuyển cả tháng: <b className="num">{vnd(fees)}</b>.</>}
            </div>
          </div>
        </div>
      </div>

      {sources.length > 1 && (
        <div className="tabs" role="group" aria-label="Lọc theo ví">
          <button className="tab" aria-pressed={source === "all"} onClick={() => setSource("all")}>Tất cả</button>
          {sources.map((s) => (
            <button key={s} className="tab" aria-pressed={source === s} onClick={() => setSource(s)}>{SOURCE_NAME[s]}</button>
          ))}
        </div>
      )}

      {shown.length === 0 ? (
        <div className="card"><Empty mood="tam-biet" title="Không có cặp nào">
          {pairs.length > settled.length ? `Các cặp tháng này đang chờ ${you} xem ở trên.` : `Tháng này ${you} không chuyển tiền qua lại giữa các ví.`}
        </Empty></div>
      ) : (
        <div className="grid-2">
          {shown.map((p) => (
            <article key={p.id} className="card pair" aria-label={`${SOURCE_NAME[p.from]} sang ${SOURCE_NAME[p.to]}, ${vnd(p.sent)}, ${dayHeading(dayKey(p.debit_time))}`}>
              <div className="pair-route">
                <SourceBadge source={p.from} />
                <ArrowRight size={16} aria-label="sang" />
                <SourceBadge source={p.to} />
              </div>
              <div className="pair-amounts">
                <span className="sent num">{vnd(p.sent)}</span>
                <span className="text-2 num" style={{ fontSize: "var(--fs-meta)" }}>
                  {p.fee > 0 ? `nhận ${vnd(p.received)} · phí ${vnd(p.fee)}` : "nhận đủ · không phí"}
                </span>
              </div>
              <div className="evidence" aria-label="Lý do ghép">
                {p.evidence.map((e) => <span key={e} className="chip">{e}</span>)}
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                {p.confirmed ? (
                  <span className="chip success"><UserCheck size={14} aria-hidden="true" /> {You} đã xác nhận</span>
                ) : p.status === "auto" && !p.ambiguous ? (
                  <span className="chip success"><CircleCheck size={14} aria-hidden="true" /> Đã khớp</span>
                ) : (
                  <span className="chip warning"><CircleAlert size={14} aria-hidden="true" /> {You} xem lại giúp {me}</span>
                )}
                <span className="muted" style={{ fontSize: "var(--fs-meta)" }}>
                  {dateShort(p.debit_time)} · {p.debit_has_time ? `chuyển ${timeOf(p.debit_time)}` : "bên chuyển không ghi giờ"}
                  {" · "}
                  {p.credit_has_time ? `nhận ${timeOf(p.credit_time)}` : "bên nhận không ghi giờ"}
                </span>
              </div>
            </article>
          ))}
        </div>
      )}

      <details className="card">
        <summary style={{ fontWeight: 700, cursor: "pointer", minHeight: 28 }}>{Me} ghép cặp thế nào?</summary>
        <ul className="text-2" style={{ fontSize: "var(--fs-body)", paddingLeft: 20, marginBottom: 0 }}>
          <li>Một khoản tiền ra ở ví này và một khoản tiền vào ở ví khác, cùng ngày hoặc cách một ngày.</li>
          <li>Số tiền khớp, hoặc bên nhận ít hơn tối đa 11.000đ (phí chuyển).</li>
          <li>Có giờ ở cả hai bên thì phải cách nhau dưới 60 phút.</li>
          <li>Nội dung nhắc tới ví bên kia hoặc tên chủ tài khoản thì càng chắc.</li>
          <li>Khi nhiều cặp tranh nhau, {me} chọn cách ghép tổng thể hợp lý nhất. Hoà điểm thì {me} đánh dấu để {you} xem lại.</li>
        </ul>
      </details>
    </div>
  );
}
