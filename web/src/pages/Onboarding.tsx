import { ArrowLeft, Check, CircleHelp, Plus, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { CategoryIcon, UNKNOWN } from "../categories";
import { AccentPicker, PronounPicker, ThemePicker } from "../components/Appearance";
import { PlanWizard } from "../components/PlanWizard";
import { resetTour } from "../components/Tour";
import { Analyzing, FilePicker } from "../components/Upload";
import { catName } from "../components/Tx";
import { MaiSays, Mascot, StepDots } from "../components/ui";
import { dateFull, monthName, vnd, WALLETS } from "../format";
import { emptyPlan, suggestPlan } from "../planMath";
import { KEYS, readJson, writeJson } from "../persist";
import { usePending, useStore } from "../store";
import { normalize } from "../text";
import { Landing } from "./Landing";

type Path = "statement" | "plan";
type Step = "chao" | "giao-dien" | "vi" | "tai-file" | "ket-qua" | "ke-hoach" | "xong";
const FLOW: Record<Path, Step[]> = {
  statement: ["chao", "giao-dien", "vi", "tai-file", "ket-qua", "ke-hoach", "xong"],
  plan: ["chao", "giao-dien", "ke-hoach", "xong"],
};

export type OnboardingProgress = { path: Path; step: number };
/** Mở lại app khi đang làm quen dở: về đúng bước cũ. Bước tạo dữ liệu (đọc sao kê / bật chế độ kế hoạch) chưa xong
 *  thì làm lại từ bước đó; lối sao kê quay về "Kết quả" vì bước lập kế hoạch cần gợi ý tính từ kết quả. */
export function resumeStep(path: Path, saved: OnboardingProgress | null, mode: string | null, hasPlan = false): number {
  const steps = FLOW[path];
  // chưa có dấu bước (người dùng từ bản cũ) nhưng đã có dữ liệu của lối này: về bước xa nhất mở lại được
  const step = saved?.path === path ? saved.step : mode === path ? steps.length : 0;
  const max = mode !== path ? steps.indexOf(path === "plan" ? "giao-dien" : "tai-file")
    : path === "statement" ? steps.indexOf("ket-qua") : hasPlan ? steps.length - 1 : steps.indexOf("ke-hoach");
  return Math.max(0, Math.min(step, max));
}

/** "Nguyễn Minh An" → ["NGUYEN MINH AN", "NGUYEN AN", "MINH AN NGUYEN"]: các cách sao kê hay in tên */
export function ownerSuggestions(full: string): string[] {
  const parts = normalize(full).split(" ").filter(Boolean);
  if (parts.length === 0) return [];
  const out = new Set<string>([parts.join(" ")]);
  if (parts.length >= 3) out.add(`${parts[0]} ${parts[parts.length - 1]}`);
  if (parts.length >= 2) out.add([...parts.slice(1), parts[0]].join(" "));
  return [...out];
}

const WALLET_NOTE: Record<string, string> = {
  real: "Đọc được file thật",
  sample: "Mới đọc được file mẫu",
  no: "Chưa đọc được, khoản qua đây ghi tay",
};

export function Onboarding() {
  const { routeParams, settings, updateSettings, navigate, data, plan, startPlanMode, startStatement, setPlan, status, toast, you, You, files, error, me, Me } = useStore();
  const pathParam = routeParams.path === "statement" || routeParams.path === "plan" ? routeParams.path : null;
  const [saved] = useState(() => readJson<OnboardingProgress | null>(KEYS.onboarding, null));
  const path: Path | null = pathParam ?? saved?.path ?? (settings.mode === "statement" || settings.mode === "plan" ? settings.mode : null);
  const [i, setI] = useState(() => (path ? resumeStep(path, saved, settings.mode, !!plan) : 0));
  useEffect(() => { if (path) writeJson(KEYS.onboarding, { path, step: i }); }, [path, i]);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [full, setFull] = useState("");
  const [planStart, setPlanStart] = useState(() => emptyPlan());
  const pending = usePending();
  const result = useResult();

  const owners = settings.ownerNames.split(",").map((s) => s.trim()).filter(Boolean);
  const suggestions = useMemo(() => ownerSuggestions(full).filter((s) => !owners.includes(s)), [full, owners]);

  if (!path) return <Landing />;
  const steps = FLOW[path];
  const step = steps[i];
  const go = (s: Step) => setI(steps.indexOf(s));
  const back = () => { if (i > 0) return setI(i - 1); writeJson(KEYS.onboarding, null); navigate("chao"); };

  const finish = (to: "tong-quan" | "day-em" = "tong-quan") => {
    updateSettings({ onboarded: true });
    writeJson(KEYS.onboarding, null);
    void navigator.storage?.persist?.().catch(() => {});   // xin trình duyệt đừng tự dọn dữ liệu khi máy đầy / lâu không mở
    resetTour();   // dấu "đã xem" có thể còn từ lúc xem dữ liệu mẫu: người dùng thật xem lại từ đầu
    navigate(to);
    toast({ text: `Chào mừng ${you} đến với HeyMai! Có gì cứ bấm nút + để ghi nhanh nha.`, mood: "an-mung" });
  };

  const setOwners = (list: string[]) => updateSettings({ ownerNames: [...new Set(list)].join(", ") });
  const toggleWallet = (code: string) =>
    updateSettings({ wallets: settings.wallets.includes(code) ? settings.wallets.filter((w) => w !== code) : [...settings.wallets, code] });

  const nextFromLook = async () => {
    if (path === "plan") {
      setBusy(true);
      const ok = await startPlanMode();
      setBusy(false);
      if (!ok) { toast({ text: `${Me} chưa kết nối được máy chủ, ${you} thử lại nha.`, kind: "error" }); return; }
    }
    setI(i + 1);
  };

  const analyze = async (picked: File[]) => {
    setBusy(true);
    setFailed(false);
    const ok = await startStatement(picked);
    setBusy(false);
    if (ok) go("ket-qua");
    else setFailed(true);
  };

  const toPlan = () => {
    setPlanStart(data ? suggestPlan(data.months, data.taxonomy) ?? emptyPlan() : emptyPlan());
    go("ke-hoach");
  };

  return (
    <div className="onboard">
      <header className="onboard-top">
        <button className="icon-btn" onClick={back} aria-label="Quay lại" disabled={busy}><ArrowLeft size={20} /></button>
        <StepDots total={steps.length} current={i} label="Các bước làm quen" />
        <span className="muted num" style={{ fontSize: "var(--fs-meta)", fontWeight: 600 }}>{i + 1}/{steps.length}</span>
      </header>

      <main className="onboard-body" id="main">
        {step === "chao" && (
          <div className="card pad-lg stack">
            <MaiSays mood="chao-don" size={120}>
              Chào {you}! {Me} là <b>Mai</b>, trợ lý chi tiêu của {you} nè ✿ Cho {me} làm quen chút nha. {Me} nên gọi {you} là gì?
            </MaiSays>
            <div className="field">
              <span className="label" id="ob-pron">Xưng hô</span>
              <PronounPicker labelledBy="ob-pron" />
            </div>
            <div className="field">
              <label htmlFor="ob-name">Tên gọi</label>
              <input id="ob-name" type="text" placeholder="VD: An" value={settings.nickname} maxLength={30}
                onChange={(e) => updateSettings({ nickname: e.target.value })} autoComplete="given-name" />
              <span className="hint">{Me} sẽ gọi là “{You}{settings.nickname.trim() ? ` ${settings.nickname.trim()}` : ""}” và xưng {me}.</span>
            </div>
            <div className="row-actions"><button className="btn btn-primary" style={{ marginLeft: "auto", minWidth: 140 }} onClick={() => setI(1)}>Tiếp</button></div>
          </div>
        )}

        {step === "giao-dien" && (
          <div className="card pad-lg stack">
            <MaiSays mood="huong-dan" size={110}>{You} thích giao diện thế nào? Chọn thử đi, cả app đổi theo liền nè.</MaiSays>
            <div className="field"><span className="label" id="ob-theme">Sáng hay tối</span><ThemePicker labelledBy="ob-theme" /></div>
            <div className="field"><span className="label" id="ob-accent">Màu chủ đạo</span><AccentPicker labelledBy="ob-accent" /></div>
            <div className="row-actions">
              <button className="btn btn-primary" style={{ marginLeft: "auto", minWidth: 140 }} onClick={nextFromLook} disabled={busy}>
                {busy && <span className="spinner" aria-hidden="true" />} Tiếp
              </button>
            </div>
          </div>
        )}

        {step === "vi" && (
          <div className="card pad-lg stack">
            <MaiSays mood="tim-thay" size={110}>
              {You} đang dùng những ví nào? Biết đủ ví thì {me} nhắc được khi thiếu file, để tiền {you} tự chuyển qua lại không bị tính nhầm là chi tiêu.
            </MaiSays>
            <div className="wallet-grid" role="group" aria-label="Ví đang dùng">
              {WALLETS.map((w) => {
                const on = settings.wallets.includes(w.code);
                return (
                  <button key={w.code} className="wallet" aria-pressed={on} onClick={() => toggleWallet(w.code)}>
                    <span className="box" aria-hidden="true">{on && <Check size={14} strokeWidth={3} />}</span>
                    <span className="wallet-text">
                      <span className="t">{w.name}</span>
                      <span className={`d ${w.supported}`}>{WALLET_NOTE[w.supported]}</span>
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="field">
              <label htmlFor="ob-full">Họ tên đầy đủ của {you}</label>
              <div className="inline-add">
                <input id="ob-full" type="text" value={full} onChange={(e) => setFull(e.target.value)} placeholder="VD: Nguyễn Minh An" autoComplete="name"
                  onKeyDown={(e) => { if (e.key === "Enter" && suggestions[0]) { setOwners([...owners, suggestions[0]]); } }} />
              </div>
              <span className="hint">Sao kê in tên chủ tài khoản không dấu, viết hoa. {Me} dùng tên này để nhận ra tiền {you} chuyển cho chính mình.</span>
              {suggestions.length > 0 && (
                <div className="preset-chips" aria-label="Gợi ý cách sao kê in tên">
                  {suggestions.map((s) => (
                    <button key={s} className="tab" onClick={() => setOwners([...owners, s])}><Plus size={14} aria-hidden="true" /> {s}</button>
                  ))}
                </div>
              )}
              {owners.length > 0 && (
                <div className="owner-chips" aria-label="Tên Mai sẽ dùng">
                  {owners.map((o) => (
                    <span key={o} className="chip accent big">
                      {o}
                      <button onClick={() => setOwners(owners.filter((x) => x !== o))} aria-label={`Bỏ ${o}`}><X size={14} /></button>
                    </span>
                  ))}
                </div>
              )}
            </div>
            <div className="row-actions">
              <button className="btn btn-primary" style={{ marginLeft: "auto", minWidth: 140 }} disabled={settings.wallets.length === 0} onClick={() => setI(i + 1)}>Tiếp</button>
            </div>
          </div>
        )}

        {step === "tai-file" && (
          <div className="card pad-lg stack">
            {busy ? <Analyzing /> : (
              <>
                <MaiSays mood="huong-dan" size={110}>
                  {You} tải sao kê <b>3 đến 12 tháng</b> gần nhất của các ví nha. {Me} đọc thử từng file ngay để báo file nào của ngân hàng nào.
                </MaiSays>
                {failed && <div className="callout danger" role="alert">Hic, {me} chưa đọc được: {error ?? "có lỗi khi đọc file."}</div>}
                <FilePicker initial={files} wallets={settings.wallets} submitLabel={(n) => (n ? `Phân tích ${n} file` : "Phân tích")} onSubmit={analyze} />
                <details className="help">
                  <summary><CircleHelp size={16} aria-hidden="true" /> Lấy file sao kê ở đâu?</summary>
                  <ul>
                    <li>Mở app ngân hàng, vào phần tài khoản, tìm mục <b>Sao kê</b> hoặc <b>Lịch sử giao dịch</b>.</li>
                    <li>Chọn khoảng thời gian 3 đến 12 tháng, chọn xuất file <b>Excel</b>, gửi về email rồi tải về máy.</li>
                    <li>File chỉ được gửi lên để đọc rồi bỏ; bản lưu lại nằm trong trình duyệt của {you}.</li>
                  </ul>
                </details>
              </>
            )}
          </div>
        )}

        {step === "ket-qua" && result && (
          <div className="card pad-lg stack">
            <MaiSays mood="tim-thay" size={120}>
              Xong rồi nè! {Me} đọc được <b>{result.count} giao dịch</b> từ {dateFull(result.from)} đến {dateFull(result.to)}.
            </MaiSays>
            <div className="result-tiles">
              <div className="tile"><span className="k">Chi tiêu {monthName(result.month.month)}</span><b className="num">{vnd(result.month.spending)}</b></div>
              <div className="tile"><span className="k">Tiền vào {monthName(result.month.month)}</span><b className="num">{vnd(result.month.income)}</b></div>
              <div className="tile"><span className="k">Tự chuyển giữa các ví</span><b className="num">{result.transfers} lần</b><span className="s">không tính là chi tiêu</span></div>
              <div className="tile"><span className="k">{Me} chưa rõ</span><b className="num">{pending.teach} nhóm</b><span className="s">{You} dạy {me} sau</span></div>
            </div>
            {result.top.length > 0 && (
              <div>
                <div style={{ fontWeight: 700, marginBottom: 4 }}>Tiền đi đâu nhiều nhất {monthName(result.month.month)}</div>
                {result.top.map(([code, v]) => (
                  <div key={code} className="cat-row">
                    <CategoryIcon code={code} />
                    <span className="name">{catName(data!.taxonomy, code)}</span>
                    <span className="val num">{vnd(v)}</span>
                    <span className="bar"><span style={{ width: `${(v / result.top[0][1]) * 100}%` }} /></span>
                    <span />
                  </div>
                ))}
              </div>
            )}
            <MaiSays mood="dat-muc-tieu" size={72}>
              Giờ {me} gợi ý kế hoạch tháng từ chính chi tiêu thật này nha? {You} chỉ cần chỉnh lại thôi.
            </MaiSays>
            <div className="row-actions wrap">
              <button className="btn btn-ghost" onClick={() => finish(pending.teach > 0 ? "day-em" : "tong-quan")}>
                {pending.teach > 0 ? "Để sau, dạy Mai trước" : "Để sau"}
              </button>
              <button className="btn btn-primary" style={{ marginLeft: "auto" }} onClick={toPlan}>Lập kế hoạch từ số liệu này</button>
            </div>
          </div>
        )}

        {step === "ke-hoach" && (
          data ? (
            <PlanWizard key={planStart.createdFrom} initial={planStart} onCancel={back} doneLabel="Chốt kế hoạch" showDots={false}
              onDone={(p) => { setPlan(p); go("xong"); }} />
          ) : <div className="card"><div className="empty"><span className="spinner" aria-hidden="true" /></div></div>
        )}

        {step === "xong" && (
          <div className="card pad-lg stack done-card">
            <Mascot mood="an-mung" size={180} className="bob" />
            <h1 className="display" style={{ margin: 0, fontSize: "var(--fs-display)", textAlign: "center" }}>Xong rồi {you} ơi!</h1>
            {status && (
              <p className="text-2" style={{ textAlign: "center", margin: 0 }}>
                Hôm nay {you} tiêu tối đa <b className="num">{vnd(status.allowanceToday)}</b> là vẫn đúng kế hoạch.
              </p>
            )}
            <ol className="loop-list">
              <li><b>Mỗi lần mở app</b>, {me} báo hôm nay {you} còn tiêu được bao nhiêu. Tiêu ít hôm nay thì mai được nhiều hơn chút.</li>
              <li><b>Tiêu gì thì bấm +</b> ghi lại, một hai chạm là xong. Có sao kê mới thì tải lên, {me} tự khớp để không đếm hai lần.</li>
              <li><b>Buổi tối</b> {me} hỏi thăm. Lỡ vượt thì {me} đưa ba cách chỉnh, không trách đâu.</li>
            </ol>
            <button className="btn btn-primary btn-block" onClick={() => finish()}>Vào trang chính</button>
          </div>
        )}
      </main>
    </div>
  );
}

/** Tóm tắt kết quả đọc sao kê đầu tiên */
function useResult() {
  const { data } = useStore();
  return useMemo(() => {
    if (!data || data.months.length === 0) return null;
    const stmt = data.transactions.filter((t) => t.source !== "MANUAL");
    if (stmt.length === 0) return null;
    const full = data.months.filter((m) => !m.partial);
    const month = full[full.length - 1] ?? data.months[data.months.length - 1];
    const top = Object.entries(month.by_category).filter(([c]) => !UNKNOWN.has(c)).slice(0, 3);
    return {
      count: stmt.length,
      from: stmt[0].time,
      to: stmt[stmt.length - 1].time,
      month,
      top,
      transfers: data.transfers.length,
    };
  }, [data]);
}
