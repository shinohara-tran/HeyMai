import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
/* Chữ: SN Pro cho chữ giao diện (đầu nét bo tròn, dễ đọc), Baloo 2 cho số tiền lớn và tiêu đề (tròn, mềm, hợp với Mai).
   Tự chứa trong app (không gọi Google Fonts); bản biến thiên một file mỗi bảng chữ, trình duyệt chỉ tải phần dấu tiếng Việt khi cần. */
import "@fontsource-variable/sn-pro/wght.css";
import "@fontsource-variable/baloo-2/wght.css";
import "./styles.css";
import App from "./App";
import { recordOpen } from "./usage";

recordOpen();   // số liệu dùng thử: ghi ngày mở app, chỉ trong máy (cả bản demo: người dùng thử vào bằng link demo)

// Bản build: cài service worker để mở được app khi mất mạng và "thêm vào màn hình chính" như app thật.
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => { navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => undefined); });
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
