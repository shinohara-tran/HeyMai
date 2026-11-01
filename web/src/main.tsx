import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
/* Chữ: Be Vietnam Pro cho mọi chữ giao diện, Barlow Condensed cho số tiền lớn và tiêu đề ngắn.
   Tự chứa trong app (không gọi Google Fonts), nạp cả phần chữ Latin lẫn phần dấu tiếng Việt. */
import "@fontsource/be-vietnam-pro/vietnamese-400.css";
import "@fontsource/be-vietnam-pro/latin-400.css";
import "@fontsource/be-vietnam-pro/vietnamese-500.css";
import "@fontsource/be-vietnam-pro/latin-500.css";
import "@fontsource/be-vietnam-pro/vietnamese-600.css";
import "@fontsource/be-vietnam-pro/latin-600.css";
import "@fontsource/be-vietnam-pro/vietnamese-700.css";
import "@fontsource/be-vietnam-pro/latin-700.css";
import "@fontsource/be-vietnam-pro/vietnamese-800.css";
import "@fontsource/be-vietnam-pro/latin-800.css";
import "@fontsource/barlow-condensed/vietnamese-600.css";
import "@fontsource/barlow-condensed/latin-600.css";
import "@fontsource/barlow-condensed/vietnamese-700.css";
import "@fontsource/barlow-condensed/latin-700.css";
import "@fontsource/barlow-condensed/vietnamese-800.css";
import "@fontsource/barlow-condensed/latin-800.css";
import "./styles.css";
import App from "./App";

// Bản build: cài service worker để mở được app khi mất mạng và "thêm vào màn hình chính" như app thật.
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => { navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => undefined); });
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
