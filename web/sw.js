// sw.js — Service Worker for offline support

const CACHE_NAME = 'ex280-trainer-v1';

const PRECACHE_URLS = [
  '/',
  '/index.html',
  '/quiz.html',
  '/command.html',
  '/stats.html',
  '/assets/app.js',
  '/assets/ui.js',
  '/assets/storage.js',
  '/assets/scoring.js',
  '/assets/questionEngine.js',
  '/assets/api.js',
  '/assets/pwa.js',
  '/data/questions.seed.json',
  '/manifest.webmanifest'
];

// CDN resources to cache on first use (best-effort)
const CDN_URLS = [
  'https://cdn.jsdelivr.net/npm/flowbite@2.5.2/dist/flowbite.min.css',
  'https://cdn.jsdelivr.net/npm/flowbite@2.5.2/dist/flowbite.min.js'
];

// Install: precache app shell
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(PRECACHE_URLS);
    }).then(() => self.skipWaiting())
  );
});

// Activate: clean old caches
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))
      );
    }).then(() => self.clients.claim())
  );
});

// Fetch: cache-first for app shell, network-first for API
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // Never cache API calls
  if (url.pathname.startsWith('/api/')) {
    return;
  }

  // CDN resources: cache on first use
  if (url.hostname.includes('cdn.jsdelivr.net') || url.hostname.includes('cdn.tailwindcss.com')) {
    event.respondWith(
      caches.match(event.request).then((cached) => {
        if (cached) return cached;
        return fetch(event.request).then((response) => {
          if (response.ok) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then(c => c.put(event.request, clone));
          }
          return response;
        }).catch(() => new Response('', { status: 503 }));
      })
    );
    return;
  }

  // App shell: cache-first
  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) return cached;
      return fetch(event.request).then((response) => {
        if (response.ok && event.request.method === 'GET') {
          const clone = response.clone();
          caches.open(CACHE_NAME).then(c => c.put(event.request, clone));
        }
        return response;
      }).catch(() => {
        // Fallback for navigation requests
        if (event.request.mode === 'navigate') {
          return caches.match('/index.html');
        }
        return new Response('Offline', { status: 503 });
      });
    })
  );
});
