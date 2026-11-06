import { Download, KeyRound, ShieldAlert, Upload } from "lucide-react";
import { useState } from "react";
import { BACKUP_AT, backupFileName, BackupError, collectBackup, decryptBackup, encryptBackup, restoreBackup, type BackupPayload } from "../backup";
import { dateFull } from "../format";
import { useStore } from "../store";

const MIN_PW = 8;

/** Điện thoại mở bảng chia sẻ (Zalo, Drive…); máy tính tải file về cho dễ tìm. */
export async function shareOrDownload(file: File, title: string) {
  if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [file] })) {
    await navigator.share({ files: [file], title }).catch(() => undefined);
    return;
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url; a.download = file.name; a.click();
  URL.revokeObjectURL(url);
}

/** Ngày sao lưu gần nhất trên máy này (null = chưa từng). */
export function lastBackupAt(): string | null {
  try { return localStorage.getItem(BACKUP_AT); } catch { return null; }
}

/** Tạo file sao lưu có mật khẩu; điện thoại mở bảng chia sẻ (Zalo, Drive…), máy tính tải về. */
export function BackupCreate() {
  const { toast, you, me } = useStore();
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [withFiles, setWithFiles] = useState(false);
  const [busy, setBusy] = useState(false);
  const [last, setLast] = useState(lastBackupAt);
  const short = pw.length > 0 && pw.length < MIN_PW;
  const mismatch = pw2.length > 0 && pw !== pw2;
  const ok = pw.length >= MIN_PW && pw === pw2;

  const make = async () => {
    setBusy(true);
    try {
      const text = await encryptBackup(await collectBackup(withFiles), pw);
      const file = new File([text], backupFileName(), { type: "text/plain" });
      await shareOrDownload(file, "Sao lưu HeyMai");
      const now = new Date().toISOString();
      localStorage.setItem(BACKUP_AT, now);
      setLast(now); setPw(""); setPw2("");
      toast({ text: `Xong! Cất file ở chỗ an toàn (Zalo “Cloud của tôi”, Drive…) và nhớ mật khẩu nha ${you}.`, mood: "thanh-cong" });
    } catch {
      toast({ text: `${me.charAt(0).toUpperCase() + me.slice(1)} chưa tạo được file sao lưu, ${you} thử lại nha.`, kind: "error" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="stack backup">
      <p className="text-2" style={{ margin: 0 }}>
        Dữ liệu chỉ nằm trong trình duyệt này. Hỏng máy, đổi máy hay xoá dữ liệu duyệt web là mất.
        Sao lưu ra một file có mật khẩu, gửi vào Zalo hoặc Drive của {you}; máy mới chỉ cần mở file đó là có lại hết.
        {last ? <> Lần gần nhất: <b>{dateFull(last)}</b>.</> : <> {you.charAt(0).toUpperCase() + you.slice(1)} chưa sao lưu lần nào.</>}
      </p>
      <div className="field">
        <label htmlFor="bk-pw">Mật khẩu cho file</label>
        <input id="bk-pw" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} aria-invalid={short} />
        <span className="hint">{short ? `Ít nhất ${MIN_PW} ký tự nha.` : `Ít nhất ${MIN_PW} ký tự. Không dùng lại mật khẩu ngân hàng.`}</span>
      </div>
      <div className="field">
        <label htmlFor="bk-pw2">Nhập lại mật khẩu</label>
        <input id="bk-pw2" type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} aria-invalid={mismatch} />
        {mismatch && <span className="hint" style={{ color: "var(--danger)" }}>Hai lần nhập chưa khớp.</span>}
      </div>
      <label className="check-line">
        <input type="checkbox" checked={withFiles} onChange={(e) => setWithFiles(e.target.checked)} />
        <span>Kèm cả file sao kê <span className="muted">(file nặng hơn; không kèm thì máy mới vẫn thấy đủ số, chỉ cần tải sao kê lại khi muốn phân tích lại)</span></span>
      </label>
      <p className="callout warning"><ShieldAlert size={18} aria-hidden="true" /><span>Quên mật khẩu là không ai mở được file này, kể cả {me}.</span></p>
      <button className="btn btn-primary" disabled={!ok || busy} onClick={make}>
        {busy ? <span className="spinner" aria-hidden="true" /> : <Download size={18} aria-hidden="true" />}
        {busy ? "Đang mã hoá…" : "Tạo file sao lưu"}
      </button>
    </div>
  );
}

/** Mở file sao lưu: chọn file, nhập mật khẩu, xác nhận thay dữ liệu trên máy, rồi tải lại app. */
export function BackupRestore() {
  const { you } = useStore();
  const [file, setFile] = useState<File | null>(null);
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState<BackupPayload | null>(null);

  const open = async () => {
    if (!file) return;
    setBusy(true); setError(null);
    try {
      setReady(await decryptBackup(await file.text(), pw));
    } catch (e) {
      setError(e instanceof BackupError ? e.message : "Không đọc được file này.");
    } finally {
      setBusy(false);
    }
  };
  const apply = async () => {
    if (!ready) return;
    setBusy(true);
    try {
      await restoreBackup(ready);
      window.location.hash = "";
      window.location.reload();
    } catch (e) {
      setError(e instanceof BackupError ? e.message : "Chưa khôi phục được, dữ liệu cũ vẫn giữ nguyên.");
      setBusy(false);
    }
  };

  if (ready) {
    return (
      <div className="stack backup">
        {/* chữ bọc trong span: .callout là flex, để trần thì mỗi mẩu chữ thành một cột */}
        <p className="callout warning"><ShieldAlert size={18} aria-hidden="true" />
          <span>Bản sao lưu ngày <b>{dateFull(ready.createdAt)}</b> sẽ <b>thay toàn bộ</b> dữ liệu HeyMai đang có trên máy này. {you.charAt(0).toUpperCase() + you.slice(1)} chắc chưa?</span>
        </p>
        {error && <p className="callout danger" role="alert">{error}</p>}
        <div className="row-actions">
          <button className="btn btn-secondary" style={{ flex: 1 }} disabled={busy} onClick={() => setReady(null)}>Thôi</button>
          <button className="btn btn-primary" style={{ flex: 1 }} disabled={busy} onClick={apply}>
            {busy && <span className="spinner" aria-hidden="true" />} Khôi phục
          </button>
        </div>
      </div>
    );
  }
  return (
    <div className="stack backup">
      <div className="field">
        <label htmlFor="rs-file">File sao lưu</label>
        <input id="rs-file" type="file" accept=".txt,.heymai,text/plain" onChange={(e) => { setFile(e.target.files?.[0] ?? null); setError(null); }} />
      </div>
      <div className="field">
        <label htmlFor="rs-pw">Mật khẩu của file</label>
        <input id="rs-pw" type="password" autoComplete="current-password" value={pw} onChange={(e) => { setPw(e.target.value); setError(null); }}
          onKeyDown={(e) => { if (e.key === "Enter" && file && pw) void open(); }} />
      </div>
      {error && <p className="callout danger" role="alert">{error}</p>}
      <button className="btn btn-primary" disabled={!file || !pw || busy} onClick={open}>
        {busy ? <span className="spinner" aria-hidden="true" /> : <KeyRound size={18} aria-hidden="true" />}
        {busy ? "Đang mở…" : "Mở file"}
      </button>
      <p className="muted" style={{ margin: 0, fontSize: "var(--fs-meta)" }}><Upload size={14} aria-hidden="true" /> File chỉ được mở ngay trên máy này, không gửi đi đâu.</p>
    </div>
  );
}
