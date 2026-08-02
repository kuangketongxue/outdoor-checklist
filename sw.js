const CACHE_NAME = 'checklist-v2.3.1';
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

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);

  // API 请求：网络优先，失败时用缓存
  if (url.pathname.startsWith('/api/')) {
    e.respondWith(
      fetch(e.request)
        .then(r => {
          const clone = r.clone();
          caches.open(CACHE_NAME).then(c => c.put(e.request, clone));
          return r;
        })
        .catch(() => caches.match(e.request))
    );
    return;
  }

  // HTML 文档（/ 和 /index.html）：网络优先，确保发版后首次访问拿到新版
  if (url.pathname === '/' || url.pathname === '/index.html') {
    e.respondWith(
      fetch(e.request)
        .then(r => {
          const clone = r.clone();
          caches.open(CACHE_NAME).then(c => c.put(e.request, clone));
          return r;
        })
        .catch(() => caches.match(e.request))
    );
    return;
  }

  // 其他静态资源：缓存优先，失败时网络
  e.respondWith(
    caches.match(e.request).then(cached => cached || fetch(e.request))
  );
});
