/* HeyMai: giữ vỏ app để mở được khi mất mạng (số liệu lần trước nằm trong IndexedDB của trình duyệt).
   Không bao giờ lưu /api/*: sao kê và kết quả phân tích không đi qua bộ nhớ đệm này. */
const CACHE = "heymai-v2";
const BASE = new URL(self.registration.scope).pathname;   // "/" khi chạy bằng máy chủ, "/<repo>/" trên GitHub Pages

self.addEventListener("install", (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll([BASE, BASE + "manifest.json", BASE + "favicon.svg"])));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

const keep = (req, res) => {
  if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
  return res;
};

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== self.location.origin || url.pathname.startsWith(BASE + "api/")) return;
  if (e.request.mode === "navigate") {
    // Trang: lấy mạng trước để luôn có bản mới, mất mạng thì dùng bản đã lưu.
    e.respondWith(fetch(e.request).then((r) => keep(BASE, r)).catch(() => caches.match(BASE)));
    return;
  }
  if (url.pathname.startsWith(BASE + "assets/")) {
    // File đã build có mã băm trong tên: không bao giờ đổi, lấy bản đã lưu trước.
    e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request).then((r) => keep(e.request, r))));
    return;
  }
  e.respondWith(fetch(e.request).then((r) => keep(e.request, r)).catch(() => caches.match(e.request)));
});
