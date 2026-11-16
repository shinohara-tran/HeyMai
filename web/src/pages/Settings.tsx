import { Check, Download, FileSpreadsheet, RotateCcw, Trash2, Upload } from "lucide-react";
import { useState } from "react";
import { CategoryIcon } from "../categories";
import { AccentPicker, PronounPicker, ThemePicker } from "../components/Appearance";
import { BackupCreate, BackupRestore, shareOrDownload } from "../components/Backup";
import { collectUsage } from "../usage";
import { ReminderSetup } from "../components/Reminder";
import { resetTour } from "../components/Tour";
import { catName, isPartyRule, partyRuleText } from "../components/Tx";
import { Sheet } from "../components/ui";
import { SOURCE_NAME, vnd, WALLETS } from "../format";
import { useStore } from "../store";

export function SettingsPage() {
  const {
    settings, updateSettings, rules, removeRule, clearRules, data, setUploadOpen, toast, reanalyze, you, You, me, Me,
    entries, plan, navigate, decisions, clearDecisions, customCategories, resetAll, exitSample, setView, profileId,
  } = useStore();
  const [confirm, setConfirm] = useState<null | "rules" | "all">(null);
  const [restoring, setRestoring] = useState(false);
  const ruleList = Object.entries(rules).sort(([a], [b]) => a.localeCompare(b));
  const sample = settings.mode === "sample";
  const decided = decisions.confirm.length + decisions.reject.length;

  // Xuất đúng định dạng user_rules.csv mà bản dòng lệnh đọc được.
  const exportRules = () => {
    const csv = ["tu_khoa,danh_muc", ...ruleList.map(([k, v]) => `"${k.replace(/"/g, '""')}",${v}`)].join("\n");
    const url = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "user_rules.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const toggleWallet = (code: string) =>
    updateSettings({ wallets: settings.wallets.includes(code) ? settings.wallets.filter((w) => w !== code) : [...settings.wallets, code] });

  const redoOnboarding = () => {
    updateSettings({ onboarded: false });
    navigate("lam-quen", { path: settings.mode === "plan" ? "plan" : "statement" });
  };

  return (
    <div className="page narrow">
      <div className="page-head"><h1>Cài đặt</h1></div>

      <section className="card pad-lg" aria-labelledby="look-h">
        <h2 id="look-h" className="card-title">Giao diện</h2>
        <div className="settings-row">
          <div><div className="t" id="mode-l">Chế độ</div><div className="d">“Theo máy” tự đổi sáng tối theo điện thoại, máy tính của {you}.</div></div>
          <ThemePicker labelledBy="mode-l" />
        </div>
        <div className="settings-row">
          <div><div className="t" id="accent-l">Màu chủ đạo</div><div className="d">Đổi màu là cả app đổi theo.</div></div>
          <AccentPicker labelledBy="accent-l" />
        </div>
        <div className="settings-row">
          <div><div className="t">Hướng dẫn</div><div className="d">Mai chỉ lại từng chỗ trên màn hình như lần đầu mở app.</div></div>
          <button className="btn btn-secondary btn-sm" onClick={() => { resetTour(); navigate("tong-quan"); }}>Xem lại hướng dẫn</button>
        </div>
      </section>

      <section className="card pad-lg" id="nhac" aria-labelledby="remind-h">
        <h2 id="remind-h" className="card-title">Nhắc chốt sổ mỗi tối</h2>
        <ReminderSetup />
      </section>

      <section className="card pad-lg" aria-labelledby="me-h">
        <h2 id="me-h" className="card-title">{Me} gọi {you} là gì?</h2>
        <div className="settings-row">
          <div className="t" id="pron-l">Xưng hô</div>
          <PronounPicker labelledBy="pron-l" />
        </div>
        <div className="settings-row" style={{ display: "block" }}>
          <div className="field">
            <label htmlFor="nick">Tên gọi</label>
            <input id="nick" type="text" placeholder="VD: An" value={settings.nickname} maxLength={30}
              onChange={(e) => updateSettings({ nickname: e.target.value })} autoComplete="given-name" />
          </div>
        </div>
      </section>

      <section className="card pad-lg" aria-labelledby="wallet-h">
        <h2 id="wallet-h" className="card-title">Ví và sao kê</h2>
        <div className="settings-row" style={{ display: "block" }}>
          <div className="t" id="wallets-l" style={{ marginBottom: 8 }}>Ví {you} đang dùng</div>
          <div className="preset-chips" role="group" aria-labelledby="wallets-l">
            {WALLETS.map((w) => (
              <button key={w.code} className="tab" aria-pressed={settings.wallets.includes(w.code)} onClick={() => toggleWallet(w.code)}>
                {settings.wallets.includes(w.code) && <Check size={14} aria-hidden="true" />} {w.name}
              </button>
            ))}
          </div>
          <div className="d" style={{ marginTop: 6 }}>{Me} dựa vào đây để nhắc khi thiếu file của một ví.</div>
        </div>
        <div className="settings-row" style={{ display: "block" }}>
          <div className="field">
            <label htmlFor="owner2">Tên chủ tài khoản như in trên sao kê</label>
            <input id="owner2" type="text" placeholder="VD: NGUYEN MINH AN, NGUYEN AN" value={settings.ownerNames}
              onChange={(e) => updateSettings({ ownerNames: e.target.value })}
              onBlur={() => { if (data && !sample && settings.ownerNames.trim() !== data.meta.owner_names.join(", ")) void reanalyze(); }}
              autoComplete="off" />
            <span className="hint">Để {me} nhận ra tiền {you} chuyển cho chính mình. Nhiều cách viết thì cách nhau bằng dấu phẩy.</span>
          </div>
        </div>
        <div className="settings-row">
          <div style={{ minWidth: 0 }}>
            <div className="t">{sample ? "Đang xem dữ liệu mẫu" : data?.meta.files.length ? `${data.meta.files.length} file sao kê đã lưu` : "Chưa có file sao kê nào"}</div>
            {!sample && data?.meta.files.length ? (
              <ul className="plain-list">
                {data.meta.files.map((f) => (
                  <li key={f.name}><FileSpreadsheet size={14} aria-hidden="true" /> {f.name} · {SOURCE_NAME[f.source]} · {f.transactions} giao dịch</li>
                ))}
              </ul>
            ) : <div className="d">{sample ? "Sao kê mô phỏng 3 tài khoản trong 12 tháng." : `Tải sao kê để ${me} xem tiền đi đâu và gợi ý kế hoạch sát thực tế.`}</div>}
          </div>
          {sample
            ? <button className="btn btn-primary btn-sm" onClick={exitSample}>Dùng dữ liệu của {you}</button>
            : <button className="btn btn-primary btn-sm" onClick={() => setUploadOpen(true)}><Upload size={16} aria-hidden="true" /> Tải sao kê</button>}
        </div>
        {decided > 0 && (
          <div className="settings-row">
            <div><div className="t">Cặp chuyển ví {you} đã trả lời</div><div className="d">{decisions.confirm.length} cặp “Đúng”, {decisions.reject.length} cặp “Không phải”.</div></div>
            <button className="btn btn-ghost btn-sm" onClick={async () => { await clearDecisions(); toast({ text: `${Me} sẽ tự ghép lại từ đầu.` }); }}>Đặt lại</button>
          </div>
        )}
      </section>

      <section className="card pad-lg" aria-labelledby="mine-h">
        <h2 id="mine-h" className="card-title">Kế hoạch và khoản ghi tay</h2>
        <div className="settings-row">
          <div><div className="t">Kế hoạch tháng</div><div className="d">{plan ? `Thu nhập ${vnd(plan.income)} · để dành ${vnd(plan.savings)}` : "Chưa có kế hoạch."}</div></div>
          <button className="btn btn-secondary btn-sm" onClick={() => navigate("ke-hoach")}>{plan ? "Xem" : "Lập kế hoạch"}</button>
        </div>
        <div className="settings-row">
          <div><div className="t">Khoản ghi tay</div><div className="d">{entries.length} khoản{customCategories.length ? ` · ${customCategories.length} mục riêng: ${customCategories.map((c) => c.name).join(", ")}` : ""}</div></div>
          <button className="btn btn-secondary btn-sm" onClick={() => { setView("MANUAL"); navigate("giao-dich"); }}>Xem</button>
        </div>
      </section>

      <section className="card pad-lg" aria-labelledby="rules-h">
        <div className="section-head" style={{ marginTop: 0 }}>
          <h2 id="rules-h">Quy tắc {you} đã dạy ({ruleList.length})</h2>
          {ruleList.length > 0 && (
            <div style={{ display: "flex", gap: 4 }}>
              <button className="btn btn-ghost btn-sm" onClick={exportRules}><Download size={16} aria-hidden="true" /> Tải về</button>
              <button className="btn btn-ghost btn-sm" onClick={() => setConfirm("rules")}>Xoá hết</button>
            </div>
          )}
        </div>
        {ruleList.length === 0 ? (
          <p className="text-2" style={{ fontSize: "var(--fs-body)", margin: 0 }}>Chưa có quy tắc nào. Vào “Dạy Mai” để dạy {me} các cửa hàng {me} chưa biết nha.</p>
        ) : (
          <div className="list">
            {ruleList.map(([k, v]) => (
              <div key={k} className="row">
                <CategoryIcon code={v} />
                <span className="main-col">
                  <span className="title">{isPartyRule(k) ? partyRuleText(k) : `“${k}”`}</span>
                  <span className="sub">→ {data ? catName(data.taxonomy, v) : v}</span>
                </span>
                <button className="icon-btn" aria-label={`Xoá quy tắc ${k}`}
                  onClick={async () => { await removeRule(k); toast({ text: `Đã xoá quy tắc “${k}”.` }); }}>
                  <Trash2 size={18} />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="card pad-lg" id="sao-luu" aria-labelledby="backup-h">
        <h2 id="backup-h" className="card-title">Sao lưu và chuyển máy</h2>
        {sample ? <p className="text-2" style={{ margin: 0 }}>Đang xem dữ liệu mẫu nên chưa có gì để sao lưu.</p> : <BackupCreate />}
        <div className="settings-row">
          <div><div className="t">Có file sao lưu rồi?</div><div className="d">Mở trên máy mới để có lại kế hoạch, khoản ghi tay, quy tắc dạy {me}…</div></div>
          <button className="btn btn-secondary btn-sm" onClick={() => setRestoring(true)}>Khôi phục từ file</button>
        </div>
        <Sheet open={restoring} onClose={() => setRestoring(false)} title="Khôi phục từ file sao lưu"><BackupRestore /></Sheet>
      </section>

      <section className="card pad-lg" aria-labelledby="usage-h">
        <h2 id="usage-h" className="card-title">Giúp HeyMai tốt hơn</h2>
        <p className="text-2" style={{ margin: 0 }}>
          Đang dùng thử? Gửi cho nhóm làm HeyMai một file số liệu dùng: chỉ có <b>ngày mở app, ngày chốt sổ, số khoản ghi tay mỗi ngày</b>.
          Không có số tiền, ghi chú, danh mục, tên hay ngân hàng. File không tự gửi đi, {you} xem trước rồi tự gửi.
        </p>
        <details className="usage-peek">
          <summary>Xem trước nội dung file</summary>
          <pre>{JSON.stringify(collectUsage(), null, 1)}</pre>
        </details>
        <div className="settings-row">
          <div className="d">Tên file: heymai-dung-thu.json</div>
          <button className="btn btn-secondary btn-sm" onClick={() => shareOrDownload(
            new File([JSON.stringify(collectUsage(), null, 1)], "heymai-dung-thu.json", { type: "text/plain" }), "Số liệu dùng thử HeyMai")}>
            <Download size={16} aria-hidden="true" /> Xuất số liệu dùng thử
          </button>
        </div>
      </section>

      <section className="card pad-lg" aria-labelledby="data-h">
        <h2 id="data-h" className="card-title">Dữ liệu và quyền riêng tư</h2>
        <p className="text-2" style={{ fontSize: "var(--fs-body)", margin: "0 0 4px" }}>
          HeyMai không cần tài khoản. Hồ sơ, kế hoạch, khoản ghi tay, quy tắc và file sao kê đều lưu <b>ngay trong trình duyệt này</b>.
          Mỗi hồ sơ trên máy có sổ riêng, không lẫn vào nhau, nhưng không có mật khẩu: ai mở được máy này là xem được.
          {import.meta.env.VITE_DEMO === "1" ? "Mỗi lần phân tích, file được đọc ngay trong trình duyệt, không gửi đi đâu." : "Mỗi lần phân tích, file được gửi lên máy chủ để đọc rồi bỏ, máy chủ không giữ lại gì."}
          Vì vậy mở bằng máy khác hoặc trình duyệt khác sẽ không thấy dữ liệu, và xoá dữ liệu duyệt web là mất.
        </p>
        {!sample && <div className="settings-row">
          <div><div className="t">Làm lại phần làm quen</div><div className="d">Chọn lại xưng hô, giao diện, ví. Dữ liệu vẫn giữ nguyên.</div></div>
          <button className="btn btn-secondary btn-sm" onClick={redoOnboarding}><RotateCcw size={16} aria-hidden="true" /> Làm lại</button>
        </div>}
        <div className="settings-row">
          <div><div className="t">{profileId === "main" ? "Xoá toàn bộ dữ liệu của hồ sơ này" : "Xoá hồ sơ này"}</div><div className="d">{profileId === "main" ? "Xoá sổ của hồ sơ chính khỏi trình duyệt và quay về màn hình chào. Hồ sơ khác giữ nguyên." : "Xoá sổ và bỏ hồ sơ khỏi máy, quay về hồ sơ chính."}</div></div>
          <button className="btn btn-danger btn-sm" onClick={() => setConfirm("all")}><Trash2 size={16} aria-hidden="true" /> Xoá hết</button>
        </div>
      </section>

      <Sheet open={confirm === "rules"} onClose={() => setConfirm(null)} title="Xoá hết quy tắc?">
        <p style={{ margin: 0 }}>{You} sắp xoá {ruleList.length} quy tắc đã dạy. Các khoản đó sẽ quay về “chưa rõ” và {me} phải hỏi lại từ đầu. Không hoàn tác được đâu nha.</p>
        <div className="row-actions">
          <button className="btn btn-secondary" onClick={() => setConfirm(null)}>Thôi, giữ lại</button>
          <button className="btn btn-danger" style={{ marginLeft: "auto" }} onClick={async () => { setConfirm(null); await clearRules(); toast({ text: "Đã xoá hết quy tắc." }); }}>Xoá hết</button>
        </div>
      </Sheet>
      <Sheet open={confirm === "all"} onClose={() => setConfirm(null)} title="Xoá toàn bộ dữ liệu?">
        <p style={{ margin: 0 }}>
          {Me} sẽ xoá khỏi trình duyệt này: file sao kê, kế hoạch, {entries.length} khoản ghi tay, {ruleList.length} quy tắc, mục riêng và cài đặt.
          Không hoàn tác được đâu {you} ơi.
        </p>
        <div className="row-actions">
          <button className="btn btn-secondary" onClick={() => setConfirm(null)}>Thôi, giữ lại</button>
          <button className="btn btn-danger" style={{ marginLeft: "auto" }} onClick={() => void resetAll(profileId !== "main")}>Xoá toàn bộ</button>
        </div>
      </Sheet>
    </div>
  );
}
