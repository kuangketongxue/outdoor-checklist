const CACHE_NAME = 'checklist-v2.11.0';
const ASSETS = [
  '/',
  '/manifest.json',
  '/assets/gym-270.jpg',
  '/assets/library-270.jpg',
  '/favicon.png',
  '/icon-192.png',
  '/icon-512.png',
  '/icon-maskable-512.png'
];

self.addEventListener('install', e => {
  // v2.8.1 修：addAll 是原子的，任一 URL 非 2xx 就整体 reject，
  // 之前这个 rejected promise 直接冒到 waitUntil ⇒ SW 安装失败、离线缓存永不建立，
  // 而 register(...).catch(function(){}) 又把异常吞了，用户看不到任何提示。
  // 现在捕获并打日志，SW 仍能装上（下次打开再补缓存），故障至少可被定位。
  e.waitUntil(
    caches.open(CACHE_NAME)
      .then(c => c.addAll(ASSETS))
      .catch(err => console.error('[sw] precache failed', err))
  );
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

// 网络优先：API 请求用（失败回退缓存，再失败返回 503 而非 null/undefined 导致 respondWith 报错）
// 只缓存 GET：POST 响应按 POST 请求为键写进 Cache 是无效条目，还会越积越多（v2.7.0）
function networkFirst(req) {
  if (req.method !== 'GET') return fetch(req);
  return fetch(req)
    .then(r => {
      if (r.ok) {
        const snap = r.clone(); // 同步先 clone，避免响应体被消费后 clone 抛错被静默吞
        caches.open(CACHE_NAME).then(c => c.put(req, snap)).catch(() => {});
      }
      return r;
    })
    .catch(() => caches.match(req).then(c => c || new Response('', { status: 503 })));
}

// 先给缓存秒开，后台再验证（HTML 用，保证发版后自动更新）
function staleWhileRevalidate(req) {
  return caches.match(req).then(cached => {
    const net = fetch(req)
      .then(r => {
        if (r.ok) {
          const snap = r.clone(); // 同步先 clone，避免响应体被消费后 clone 抛错被静默吞
          caches.open(CACHE_NAME).then(c => c.put(req, snap)).catch(() => {});
        }
        return r;
      })
      .catch(() => new Response('', { status: 503 }));
    return cached || net;
  });
}

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);

  if (url.pathname.startsWith('/api/')) {
    e.respondWith(networkFirst(e.request));
    return;
  }

  if (url.pathname === '/' || url.pathname === '/index.html') {
    e.respondWith(staleWhileRevalidate(e.request));
    return;
  }

  e.respondWith(
    // 离线且未缓存时给 503，避免 respondWith 收到被拒绝的 Promise（v2.7.0）
    caches.match(e.request).then(cached => cached || fetch(e.request).catch(() => new Response('', { status: 503 })))
  );
});
