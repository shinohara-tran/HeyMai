import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Khi phát triển: giao diện chạy ở :5173, gọi API của FastAPI ở :8000.
// `vite build --mode demo`: bản demo tĩnh, đường dẫn tương đối để chạy được ở thư mục con (GitHub Pages /<repo>/).
export default defineConfig(({ mode }) => ({
  base: mode === "demo" ? "./" : "/",
  build: mode === "demo" ? { outDir: "dist-demo" } : {},
  plugins: [react()],
  // bản demo đọc mã Python ở ../src (Pyodide): cho máy chủ phát triển đọc thư mục cha
  server: { proxy: { "/api": "http://127.0.0.1:8000" }, fs: { allow: [".."] } },
}));
