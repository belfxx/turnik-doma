// Service Worker v3: мгновенная синхронизация обновлений при наличии сети + 100% работа офлайн

const CACHE_NAME = 'turnik-doma-cache-v3';
const ASSETS = [
  './',
  './index.html',
  './styles.css',
  './data.js',
  './illustrations.js',
  './audio.js',
  './app.js',
  './manifest.webmanifest',
  './icon.svg',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png',
  './apple-touch-icon.png'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => cache.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  // Иконки: Cache-First (быстро и редко меняются)
  if (url.pathname.endsWith('.png') || url.pathname.endsWith('.svg')) {
    event.respondWith(
      caches.match(event.request).then(cached => {
        if (cached) return cached;
        return fetch(event.request).then(resp => {
          if (resp && resp.status === 200) {
            caches.open(CACHE_NAME).then(c => c.put(event.request, resp.clone()));
          }
          return resp;
        });
      })
    );
    return;
  }

  // Код и HTML: Network-First (мгновенно подтягивает обновления при наличии интернета, а без сети отдаёт из кэша)
  event.respondWith(
    fetch(event.request, { cache: 'no-cache' })
      .then(resp => {
        if (resp && resp.status === 200) {
          const clone = resp.clone();
          caches.open(CACHE_NAME).then(c => c.put(event.request, clone));
        }
        return resp;
      })
      .catch(() => caches.match(event.request).then(c => c || caches.match('./index.html')))
  );
});
