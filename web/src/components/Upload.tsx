import { CircleAlert, CircleCheck, Loader, Trash2, Upload as UploadIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { inspect } from "../api";
import { dateFull, WALLETS } from "../format";
import { useStore } from "../store";
import type { Analysis, FileCheck } from "../types";
import { Mascot, Sheet } from "./ui";

const MAX_FILES = 12;
const ACCEPT = ".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

interface Picked { file: File; check: FileCheck | null }

/** Chọn file sao kê: đọc thử từng file ngay khi chọn để báo file nào của ngân hàng nào,
 *  và nhắc khi thiếu file của một ví người dùng nói là có dùng. */
export function FilePicker({ initial = [], wallets, submitLabel, onSubmit, onBack }: {
  initial?: File[];
  wallets: string[];
  submitLabel: (n: number) => string;
  onSubmit: (files: File[]) => void;
  onBack?: () => void;
}) {
  const { toast, you, You, me, Me } = useStore();
  const [picked, setPicked] = useState<Picked[]>(() => initial.map((file) => ({ file, check: null })));
  const [over, setOver] = useState(false);
  const [checkError, setCheckError] = useState<string | null>(null);
  const [warned, setWarned] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const check = async (files: File[]) => {
    if (files.length === 0) return;
    setCheckError(null);
    try {
      const results = await inspect(files);
      setPicked((cur) => cur.map((p) => {
        const i = files.indexOf(p.file);
        return i >= 0 ? { ...p, check: results[i] ?? { name: p.file.name, ok: false, error: "Không đọc được file này." } } : p;
      }));
    } catch (e) {
      setCheckError(e instanceof Error ? e.message : "Không kiểm tra được file.");
    }
  };

  // File đã lưu từ lần trước: đọc thử lại một lần để hiện tên ngân hàng.
  useEffect(() => { void check(initial); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const add = (list: FileList | null) => {
    if (!list) return;
    const ok = [...list].filter((f) => /\.(csv|xlsx)$/i.test(f.name));
    if (ok.length < list.length) toast({ text: `${Me} đọc được file .csv và .xlsx thôi nha (file .xls cũ thì mở Excel lưu lại thành .xlsx).`, kind: "error" });
    const names = new Set(picked.map((p) => p.file.name));
    const fresh = ok.filter((f) => !names.has(f.name)).slice(0, Math.max(0, MAX_FILES - picked.length));
    if (fresh.length === 0) return;
    setPicked((cur) => [...cur, ...fresh.map((file) => ({ file, check: null }))]);
    setWarned(false);
    void check(fresh);
  };

  const good = picked.filter((p) => p.check?.ok);
  const checking = picked.some((p) => !p.check) && !checkError;
  const found = new Set<string>(good.map((p) => p.check!.source!));
  const missing = wallets.filter((w) => w !== "OTHER" && !found.has(w));
  const walletName = (code: string) => WALLETS.find((w) => w.code === code)?.name ?? code;

  const submit = () => {
    if (missing.length > 0 && !warned) { setWarned(true); return; }
    onSubmit(good.map((p) => p.file));
  };

  return (
    <div className="file-picker">
      <div
        className={`dropzone${over ? " over" : ""}`}
        onClick={() => input.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); add(e.dataTransfer.files); }}
      >
        <UploadIcon size={28} aria-hidden="true" style={{ color: "var(--accent-text)" }} />
        <span className="t">Kéo file sao kê vào đây</span>
        <span className="muted" style={{ fontSize: "var(--fs-meta)" }}>File Excel (.xlsx) hoặc .csv, tối đa {MAX_FILES} file</span>
        <button type="button" className="btn btn-secondary btn-sm" onClick={(e) => { e.stopPropagation(); input.current?.click(); }}>
          Chọn file
        </button>
        <input ref={input} type="file" accept={ACCEPT} multiple hidden onChange={(e) => { add(e.target.files); e.target.value = ""; }} />
      </div>

      {picked.length > 0 && (
        <ul className="file-list" aria-label="File đã chọn">
          {picked.map(({ file, check: c }) => (
            <li key={file.name} className={`file-item${c && !c.ok ? " bad" : ""}`}>
              {!c ? <Loader size={18} className="spin-icon" aria-label="Đang đọc thử" />
                : c.ok ? <CircleCheck size={18} className="ok-icon" aria-label="Đọc được" />
                  : <CircleAlert size={18} className="bad-icon" aria-label="Không đọc được" />}
              <span className="file-main">
                <span className="n">{file.name}</span>
                <span className="s">
                  {!c ? `${Me} đang đọc thử…`
                    : c.ok ? `${c.source_name} · ${c.transactions} giao dịch${c.from && c.to ? ` · ${dateFull(c.from)} → ${dateFull(c.to)}` : ""}`
                      : c.error}
                </span>
              </span>
              <button className="icon-btn" style={{ width: 36, height: 36 }} aria-label={`Bỏ ${file.name}`}
                onClick={() => { setPicked(picked.filter((p) => p.file !== file)); setWarned(false); }}>
                <Trash2 size={16} />
              </button>
            </li>
          ))}
        </ul>
      )}

      {checkError && (
        <div className="callout danger" role="alert">
          <CircleAlert size={18} aria-hidden="true" />
          <span>{Me} chưa đọc thử được file: {checkError} <button className="link-inline" onClick={() => void check(picked.filter((p) => !p.check).map((p) => p.file))}>Thử lại</button></span>
        </div>
      )}

      {missing.length > 0 && good.length > 0 && (
        <div className={`callout ${warned ? "danger" : "warning"}`} role={warned ? "alert" : undefined}>
          <CircleAlert size={18} aria-hidden="true" />
          <span>
            {You} nói có dùng <b>{missing.map(walletName).join(", ")}</b> mà {me} chưa thấy file. Tiền {you} chuyển sang ví đó {me} không ghép được, sẽ bị tính nhầm là chi tiêu.
            {warned && <> Bấm lần nữa nếu {you} vẫn muốn phân tích trước.</>}
          </span>
        </div>
      )}

      <div className="row-actions">
        {onBack && <button className="btn btn-ghost" onClick={onBack}>Quay lại</button>}
        <button className="btn btn-primary" style={{ marginLeft: "auto" }} disabled={good.length === 0 || checking} onClick={submit}>
          {checking ? "Đang đọc thử…" : missing.length > 0 && warned ? `Vẫn phân tích ${good.length} file` : submitLabel(good.length)}
        </button>
      </div>
    </div>
  );
}

const STEPS = ["Đọc từng dòng sao kê", "Ghép các lần tự chuyển giữa các ví", "Xếp từng khoản vào danh mục", "Cộng lại theo tháng"];

/** Màn hình chờ khi phân tích: Mai làm từng bước. */
export function Analyzing() {
  const { Me } = useStore();
  const [step, setStep] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setStep((s) => Math.min(s + 1, STEPS.length - 1)), 700);
    return () => window.clearInterval(id);
  }, []);
  return (
    <div className="empty analyzing" aria-live="polite">
      <Mascot mood="dang-phan-tich" size={168} className="bob busy" />
      <div className="t">{Me} đang đọc sao kê…</div>
      <ol className="analyze-steps">
        {STEPS.map((s, i) => (
          <li key={s} className={i < step ? "done" : i === step ? "on" : ""}>
            {i < step ? <CircleCheck size={16} aria-hidden="true" /> : <span className="dot" aria-hidden="true" />}
            {s}
          </li>
        ))}
      </ol>
    </div>
  );
}

/** Lời nhắn sau khi đọc xong sao kê */
export function afterUploadText(result: Analysis, you: string, me: string) {
  const Me = me.charAt(0).toUpperCase() + me.slice(1);
  const n = result.meta.files.length;
  const matched = result.meta.manual_matches.length;
  return `${Me} đọc xong ${n} file rồi nè!${matched ? ` Có ${matched} khoản ${you} ghi tay trùng với sao kê, ${me} gộp lại để không đếm hai lần.` : ""}`;
}

/** Hộp tải sao kê (sau khi đã làm quen): giữ các file cũ, thêm file mới rồi phân tích lại tất cả. */
export function UploadSheet() {
  const { uploadOpen, setUploadOpen, startStatement, settings, files, toast, you, error, me } = useStore();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const close = () => { if (!busy) { setUploadOpen(false); setFailed(false); } };

  const submit = async (next: File[]) => {
    setBusy(true);
    setFailed(false);
    const result = await startStatement(next);
    setBusy(false);
    if (result) {
      toast({ text: afterUploadText(result, you, me), mood: "thanh-cong" });
      setUploadOpen(false);
    } else {
      setFailed(true);
    }
  };

  return (
    <Sheet open={uploadOpen} onClose={close} title="Tải sao kê">
      {busy ? <Analyzing /> : failed ? (
        <div className="empty" role="alert">
          <Mascot mood="buon" size={150} />
          <div className="t">Hic, {me} chưa đọc được</div>
          <div className="d">{error}</div>
          <button className="btn btn-secondary" onClick={() => setFailed(false)}>Chọn lại file</button>
        </div>
      ) : (
        <>
          <p className="text-2" style={{ margin: 0, fontSize: "var(--fs-body)" }}>
            Thêm sao kê mới (ví dụ tháng vừa rồi) là {me} tự gộp với file cũ, bỏ dòng trùng, rồi khớp với các khoản {you} đã ghi tay.
            Nhớ tải <b>đủ mọi ví</b> {you} dùng nha.
          </p>
          <FilePicker
            initial={settings.mode === "statement" ? files : []}
            wallets={settings.wallets}
            submitLabel={(n) => (n ? `Phân tích ${n} file` : "Phân tích")}
            onSubmit={submit}
          />
          <p className="muted" style={{ margin: 0, fontSize: "var(--fs-meta)" }}>
            Hiện {me} đọc được file Excel tải từ app <b>MB Bank, BIDV, Techcombank, Vietcombank, MoMo</b>.{" "}
            {import.meta.env.VITE_DEMO === "1" ? <>File được đọc ngay trên máy {you}, không gửi đi đâu (lần đầu cần tải bộ đọc khoảng 30MB nên hơi lâu).</> : <>File được gửi lên máy chủ để đọc rồi bỏ ngay, chỉ lưu lại trong trình duyệt của {you}.</>}
          </p>
        </>
      )}
    </Sheet>
  );
}
