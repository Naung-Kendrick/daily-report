/* ============================================================================
   Ta'ang Land Immigration Daily Reporting System — Manual Service Worker
   - Strictly Network-Only for Supabase, Auth, REST, API & non-GET requests
   - Cache-First for /fonts/*, /icons/*, /_next/static/*
   - Network-First with Cache Fallback for safe App Shell navigations
   ============================================================================ */

const CACHE_VERSION = 'tls-dr-v2';
const STATIC_CACHE = `${CACHE_VERSION}-static`;
const SHELL_CACHE = `${CACHE_VERSION}-shell`;

const PRECACHE_URLS = [
  '/offline',
  '/fonts/Pyidaungsu.ttf',
  '/fonts/Pyidaungsu-Bold.ttf',
  '/fonts/IDTL_logo.png',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(SHELL_CACHE);
      // Catch per-URL errors so a single redirect or missing file never aborts install
      await Promise.allSettled(
        PRECACHE_URLS.map(async (url) => {
          try {
            const res = await fetch(url, { cache: 'reload' });
            if (res && res.ok) {
              await cache.put(url, res);
            }
          } catch {
            // Ignore individual precache failure
          }
        })
      );
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => !key.startsWith(CACHE_VERSION))
          .map((key) => caches.delete(key))
      );
      await self.clients.claim();
    })()
  );
});

self.addEventListener('message', (event) => {
  const data = event.data;
  if (!data || typeof data !== 'object') return;

  if (data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }

  if (data.type === 'CLEAR_RUNTIME_CACHE') {
    event.waitUntil(caches.delete(SHELL_CACHE));
  }
});

function isNetworkOnlyRequest(request, url) {
  if (request.method !== 'GET') return true;
  if (url.hostname.endsWith('.supabase.co')) return true;
  if (url.pathname.startsWith('/auth/')) return true;
  if (url.pathname.startsWith('/rest/')) return true;
  if (url.pathname.startsWith('/api/')) return true;
  return false;
}

function isStaticAsset(url) {
  return (
    url.origin === self.location.origin &&
    (url.pathname.startsWith('/fonts/') ||
      url.pathname.startsWith('/icons/') ||
      url.pathname.startsWith('/_next/static/'))
  );
}

function isSafeShellRoute(url) {
  return (
    url.origin === self.location.origin &&
    (url.pathname === '/township/entry' ||
      url.pathname === '/entry' ||
      url.pathname === '/offline')
  );
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);

  // 1. Strictly Network-Only for Supabase, Auth, API, and non-GET requests
  if (isNetworkOnlyRequest(request, url)) {
    return;
  }

  // 2. Cache-First for fonts, icons, and immutable Next.js static chunks
  if (isStaticAsset(url)) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(STATIC_CACHE);
        const cached = await cache.match(request);
        if (cached) return cached;
        const response = await fetch(request);
        if (response && response.ok) {
          cache.put(request, response.clone());
        }
        return response;
      })()
    );
    return;
  }

  // 3. Network-First with Cache Fallback for navigation requests
  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        const cache = await caches.open(SHELL_CACHE);
        try {
          const networkResponse = await fetch(request);
          if (networkResponse && networkResponse.ok && isSafeShellRoute(url)) {
            cache.put(request, networkResponse.clone());
          }
          return networkResponse;
        } catch {
          if (isSafeShellRoute(url)) {
            const cachedShell = await cache.match(request);
            if (cachedShell) return cachedShell;
          }
          const offlineFallback = await cache.match('/offline');
          if (offlineFallback) return offlineFallback;
          return new Response(
            '<!doctype html><html lang="my"><meta charset="utf-8"><body style="font-family:sans-serif;padding:24px;text-align:center;"><h2>အင်တာနက် ပြတ်တောက်နေပါသည်</h2><p>လိုင်းပြန်ရမှ ထပ်မံကြိုးစားပါ။</p></body></html>',
            { headers: { 'Content-Type': 'text/html; charset=utf-8' } }
          );
        }
      })()
    );
  }
});
