import { CalendarPlus, Download } from "lucide-react";
import { dateShort } from "../format";
import { useStore } from "../store";
import { googleCalendarUrl, reminderIcs } from "../streak";
import { Select } from "./Pickers";

const TIMES = Array.from({ length: 12 }, (_, i) => {
  const m = 18 * 60 + i * 30;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
});

/** App chưa lên mạng (chạy trên máy tính của người dùng): điện thoại không mở được đường dẫn trong lời nhắc. */
const isLocal = () => /^(localhost|127\.|192\.168\.|10\.|\[::1\])/.test(window.location.hostname);

/** Nhắc chốt sổ mỗi tối qua lịch điện thoại: không cần máy chủ, dữ liệu vẫn chỉ nằm trong trình duyệt. */
export function ReminderSetup({ onDone }: { onDone?: () => void }) {
  const { settings, updateSettings, todayKey, you, You, me, Me } = useStore();
  const time = settings.reminderTime || "21:00";
  const event = { time, url: `${window.location.origin}/#/tong-quan`, startDay: todayKey };
  const tz = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone; } catch { return undefined; } })();

  const done = () => { updateSettings({ reminderAt: todayKey }); onDone?.(); };
  const download = () => {
    const url = URL.createObjectURL(new Blob([reminderIcs(event)], { type: "text/calendar;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "heymai-nhac-chot-so.ics";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    done();
  };

  return (
    <div className="reminder">
      <p className="text-2" style={{ margin: 0, fontSize: "var(--fs-body)" }}>
        {Me} thêm một lời nhắc lặp lại mỗi ngày vào lịch điện thoại của {you}. Tới giờ, điện thoại báo “Chốt sổ với Mai 🌼”,
        {" "}{you} mở app, xem con số rồi bấm “Đủ rồi” là giữ được chuỗi.
      </p>
      <div className="field">
        <label htmlFor="rem-time">Giờ nhắc</label>
        <Select id="rem-time" label="Giờ nhắc" cols={4} value={time} onChange={(v) => updateSettings({ reminderTime: v })}
          options={TIMES.map((t) => ({ value: t, label: t }))} />
      </div>
      <div className="row-actions wrap">
        <button className="btn btn-primary btn-sm" onClick={download}>
          <Download size={16} aria-hidden="true" /> Thêm vào lịch (iPhone, Outlook…)
        </button>
        <a className="btn btn-secondary btn-sm" href={googleCalendarUrl(event, tz)} target="_blank" rel="noopener noreferrer" onClick={done}>
          <CalendarPlus size={16} aria-hidden="true" /> Mở Google Calendar
        </a>
      </div>
      {settings.reminderAt && (
        <p className="muted" style={{ margin: 0, fontSize: "var(--fs-meta)" }}>
          Đã thêm nhắc ngày {dateShort(settings.reminderAt)}. Muốn đổi giờ thì {you} xoá sự kiện cũ trong lịch rồi thêm lại nha.
        </p>
      )}
      {isLocal() && (
        <p className="callout warning" style={{ fontSize: "var(--fs-meta)" }}>
          App đang chạy trên máy tính này, nên bấm vào lời nhắc trên điện thoại chưa mở được app. Nhắc thì vẫn đúng giờ.
          {" "}{You} mở app trên máy tính để chốt sổ; khi đưa app lên mạng {me} đổi đường dẫn sau.
        </p>
      )}
    </div>
  );
}
