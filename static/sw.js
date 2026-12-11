// Only change the version when the cache layout or its policy changes.
const VERSION = 'v12';
const PREFIX = 'whymoonbrid-';
const SHELL = PREFIX + VERSION + '-shell';
const PAGES = PREFIX + VERSION + '-pages';
const HASHED = PREFIX + VERSION + '-hashed';
const ASSETS = PREFIX + VERSION + '-assets';
const CURRENT = new Set([SHELL, PAGES, HASHED, ASSETS]);
const OFFLINE = '/offline/';
const PRECACHE = ['/', OFFLINE, '/manifest.json', '/favicon.ico',
  '/favicon-32x32.png', '/icon-192.png', '/icon-512.png', '/apple-touch-icon-180.png'];
const ASSET_RE = /\.(?:css|m?js|json|png|jpe?g|webp|avif|gif|svg|ico|woff2?)$/i;
const HASH_RE = /\.(?:[a-f0-9]{64}|[a-f0-9]{96}|[a-f0-9]{128})\.(?:css|m?js)$/i;

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(SHELL).then((cache) => cache.addAll(PRECACHE))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys
    .filter((key) => key.startsWith(PREFIX) && !CURRENT.has(key))
    .map((key) => caches.delete(key)))).then(() => self.clients.claim()));
});

async function store(cache, request, response, limit) {
  // Never store HTTP errors, redirects or partial responses.
  if (response.status !== 200 || response.redirected) return;
  try {
    await cache.put(request, response.clone());
    const keys = await cache.keys();
    await Promise.all(keys.slice(0, Math.max(0, keys.length - limit)).map((key) => cache.delete(key)));
  } catch (error) {
    // Storage pressure must not hide a working network response.
    console.warn('Site cache write failed', error);
  }
}

async function networkFirst(cacheName, request, limit, fallback) {
  try {
    const response = await fetch(request, { cache: 'no-cache' });
    if (response.status === 200 && !response.redirected) {
      try { await store(await caches.open(cacheName), request, response, limit); }
      catch (error) { console.warn('Site cache unavailable', error); }
    }
    return response;
  } catch (error) {
    const cache = await caches.open(cacheName);
    return (await cache.match(request)) || (await fallback()) || Response.error();
  }
}

async function cacheFirst(request) {
  let cache;
  try {
    cache = await caches.open(HASHED);
    const hit = await cache.match(request);
    if (hit) return hit;
  } catch (error) { console.warn('Site cache unavailable', error); }
  const response = await fetch(request);
  if (cache) await store(cache, request, response, 80);
  return response;
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || request.headers.has('range') || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/music/') || url.pathname.startsWith('/docs/')) return;

  const shellMatch = (key) => caches.open(SHELL).then((cache) => cache.match(key));
  if (request.mode === 'navigate') {
    event.respondWith(networkFirst(PAGES, request, 30, () =>
      shellMatch(url.pathname === '/' && !url.search ? '/' : OFFLINE)));
  } else if (HASH_RE.test(url.pathname)) {
    event.respondWith(cacheFirst(request));
  } else if (ASSET_RE.test(url.pathname)) {
    event.respondWith(networkFirst(ASSETS, request, 50, () => shellMatch(request)));
  }
});
