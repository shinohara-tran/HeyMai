/* Chuyển động chạy bằng JS. CSS tự tắt khi máy bật "giảm chuyển động"; ở đây phải tự kiểm tra. */
import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";

export const reducedMotion = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Đổi trang có chuyển cảnh (View Transitions, mọi trình duyệt chính từ 10/2025). Không hỗ trợ / giảm chuyển động: đổi ngay. */
export function withTransition(update: () => void) {
  const doc = document as Document & { startViewTransition?: (cb: () => void) => { ready: Promise<void> } };
  if (!doc.startViewTransition || reducedMotion()) { update(); return; }
  // chuyển trang dồn dập hoặc tab đang ẩn thì trình duyệt bỏ qua hiệu ứng: trang vẫn đổi, chỉ cần nuốt lỗi "Transition was skipped"
  doc.startViewTransition(() => flushSync(update)).ready.catch(() => undefined);
}

/** Số chạy từ giá trị cũ tới giá trị mới (~600ms, chậm dần). Lần đầu hiện thì đứng yên, chỉ chạy khi số đổi. */
export function useCountUp(value: number, ms = 600): number {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const start = from.current;
    from.current = value;
    if (start === value || reducedMotion()) { setShown(value); return; }
    let raf = 0;
    const t0 = performance.now();
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / ms);
      const eased = 1 - Math.pow(1 - k, 3);
      setShown(k < 1 ? Math.round((start + (value - start) * eased) / 1000) * 1000 : value);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, ms]);
  return shown;
}

/** Mưa cánh mai (mốc chuỗi): một canvas, ~1,6 giây rồi tự gỡ. Chỉ dùng cho mốc thói quen, không bao giờ cho việc tiêu tiền. */
// Cánh hoa, lá rơi Alice vẽ; ảnh chưa tải xong thì vẽ hình bầu dục màu như cũ.
let petalImgs: HTMLImageElement[] | null = null;
const loadPetals = () => (petalImgs ??= ["canh-roi-1", "canh-roi-2", "la-roi"].map((n) => {
  const i = new Image(); i.src = `${import.meta.env.BASE_URL}decor/${n}.webp`; return i;
}));

export function petalRain(count = 36) {
  if (reducedMotion() || typeof document === "undefined") return;
  const c = document.createElement("canvas");
  c.className = "petal-rain";
  c.setAttribute("aria-hidden", "true");
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const W = window.innerWidth, H = window.innerHeight;
  c.width = W * dpr; c.height = H * dpr;
  document.body.appendChild(c);
  const g = c.getContext("2d");
  if (!g) { c.remove(); return; }
  g.scale(dpr, dpr);
  const colors = ["#FFD13F", "#FFC52E", "#FF9DBC", "#FFE27A"];
  const imgs = loadPetals();
  const ps = Array.from({ length: count }, () => ({
    x: Math.random() * W, y: -20 - Math.random() * H * 0.4, r: 5 + Math.random() * 5,
    vy: 2.2 + Math.random() * 2.4, vx: -0.8 + Math.random() * 1.6, a: Math.random() * Math.PI, va: -0.08 + Math.random() * 0.16,
    sway: Math.random() * Math.PI * 2, c: colors[Math.floor(Math.random() * colors.length)],
    img: imgs[Math.floor(Math.random() * imgs.length)],
  }));
  const t0 = performance.now(), LIFE = 1600;
  const frame = (t: number) => {
    const k = (t - t0) / LIFE;
    g.clearRect(0, 0, W, H);
    g.globalAlpha = k > 0.75 ? Math.max(0, (1 - k) / 0.25) : 1;
    for (const p of ps) {
      p.y += p.vy; p.x += p.vx + Math.sin(p.sway + t / 300) * 0.6; p.a += p.va;
      g.save(); g.translate(p.x, p.y); g.rotate(p.a); g.fillStyle = p.c;
      if (p.img.complete && p.img.naturalWidth) { const w = p.r * 3; g.drawImage(p.img, -w / 2, -w / 2, w, (w * p.img.naturalHeight) / p.img.naturalWidth); }
      else { g.beginPath(); g.ellipse(0, 0, p.r * 0.75, p.r, 0, 0, Math.PI * 2); g.fill(); }
      g.restore();
    }
    if (k < 1) requestAnimationFrame(frame); else c.remove();
  };
  requestAnimationFrame(frame);
}
