import { Monitor, Moon, MoonStar, Sun } from "lucide-react";
import { useState } from "react";
import { PRONOUNS, useStore, type Accent, type ThemeMode } from "../store";

export const ACCENTS: { key: Accent; label: string; color: string }[] = [
  { key: "tim", label: "Tím Mai", color: "#6D4BE5" },
  { key: "hong", label: "Hồng", color: "#C93A72" },
  { key: "xanh", label: "Xanh biển", color: "#2C68D4" },
  { key: "la", label: "Xanh lá", color: "#11806A" },
  { key: "cam", label: "Cam", color: "#BC5216" },
  { key: "do", label: "Đỏ", color: "#C42E2E" },
  { key: "ngoc", label: "Ngọc", color: "#0B7474" },
  { key: "nau", label: "Nâu cà phê", color: "#8A5634" },
];

const THEMES: { key: ThemeMode; label: string; icon: typeof Sun }[] = [
  { key: "light", label: "Sáng", icon: Sun },
  { key: "dark", label: "Tối", icon: Moon },
  { key: "amoled", label: "Đen tuyền", icon: MoonStar },
  { key: "system", label: "Theo máy", icon: Monitor },
];

export function ThemePicker({ labelledBy }: { labelledBy: string }) {
  const { settings, updateSettings } = useStore();
  return (
    <div className="segmented" role="group" aria-labelledby={labelledBy}>
      {THEMES.map(({ key, label, icon: Icon }) => (
        <button key={key} aria-pressed={settings.theme === key} onClick={() => updateSettings({ theme: key })}>
          <Icon size={16} aria-hidden="true" /> {label}
        </button>
      ))}
    </div>
  );
}

export function AccentPicker({ labelledBy }: { labelledBy: string }) {
  const { settings, updateSettings } = useStore();
  return (
    <div className="swatches" role="group" aria-labelledby={labelledBy}>
      {ACCENTS.map((a) => (
        <button key={a.key} className="swatch" aria-pressed={settings.accent === a.key} onClick={() => updateSettings({ accent: a.key })}>
          <i style={{ background: a.color }} aria-hidden="true" />
          {a.label}
        </button>
      ))}
    </div>
  );
}

const cap = (w: string) => w.charAt(0).toUpperCase() + w.slice(1);

/** Cặp xưng hô: chạm một cặp có sẵn, hoặc "Tự đặt" để gõ cả hai từ (VD: "sếp" – "em", "mẹ" – "con"). */
export function PronounPicker({ labelledBy }: { labelledBy: string }) {
  const { settings, updateSettings } = useStore();
  const isPreset = !settings.me?.trim() && PRONOUNS.some((p) => p.you === settings.pronoun);
  const [custom, setCustom] = useState(!isPreset);
  return (
    <div className="pron">
      <div className="pron-grid" role="group" aria-labelledby={labelledBy}>
        {PRONOUNS.map((p) => (
          <button key={p.you} type="button" className="tab" aria-pressed={!custom && isPreset && settings.pronoun === p.you}
            onClick={() => { setCustom(false); updateSettings({ pronoun: p.you, me: "" }); }}>
            {cap(p.you)} <span className="pron-me">– {p.me}</span>
          </button>
        ))}
        <button type="button" className="tab" aria-pressed={custom} onClick={() => setCustom(true)}>Tự đặt…</button>
      </div>
      {custom && (
        <div className="pron-custom">
          <div className="field">
            <label htmlFor="pron-you">Mai gọi là</label>
            <input id="pron-you" type="text" value={settings.pronoun} maxLength={12} placeholder="VD: mẹ"
              onChange={(e) => updateSettings({ pronoun: e.target.value })} />
          </div>
          <div className="field">
            <label htmlFor="pron-me">Mai xưng là</label>
            <input id="pron-me" type="text" value={settings.me ?? ""} maxLength={12} placeholder="VD: con"
              onChange={(e) => updateSettings({ me: e.target.value })} />
          </div>
        </div>
      )}
    </div>
  );
}
