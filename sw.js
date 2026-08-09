const CACHE_NAME = 'checklist-v2.4.2';
const ASSETS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/assets/gym.jpg',
  '/assets/library.jpg',
  '/favicon.png',
  '/icon-192.png',
  '/study-location-data.json'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE_NAME).then(c => c.addAll(ASSETS)));
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))
    )
  );
  self.clients.claim();
});

// 网络优先：API 请求用（失败回退缓存）
function networkFirst(req) {
  return fetch(req)
    .then(r => {
      caches.open(CACHE_NAME).then(c => c.put(req, r.clone())).catch(() => {});
      return r;
    })
    .catch(() => caches.match(req));
}

// 先给缓存秒开，后台再验证（HTML 用，保证发版后自动更新）
function staleWhileRevalidate(req) {
  return caches.match(req).then(cached => {
    const net = fetch(req)
      .then(r => {
        caches.open(CACHE_NAME).then(c => c.put(req, r.clone())).catch(() => {});
        return r;
      })
      .catch(() => null);
    return cached || net;
  });
}

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);

  // API 请求：网络优先，失败时用缓存
  if (url.pathname.startsWith('/api/')) {
    e.respondWith(networkFirst(e.request));
    return;
  }

  // HTML 文档（/ 和 /index.html）：stale-while-revalidate，秒开 + 后台更新
  if (url.pathname === '/' || url.pathname === '/index.html') {
    e.respondWith(staleWhileRevalidate(e.request));
    return;
  }

  // 其他静态资源：缓存优先，失败时网络
  e.respondWith(
    caches.match(e.request).then(cached => cached || fetch(e.request))
  );
});
