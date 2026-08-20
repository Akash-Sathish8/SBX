// Snapback SBX service worker — deliberately minimal (installability + static
// caching, nothing clever). Cache-first ONLY for immutable/static things:
// hashed build assets, brand images, Google Fonts. Navigations and ALL /api/*
// stay network-only — pages are SSR'd per-request, /api carries auth cookies
// and 2-minute live scores, and /api/basemap streams HTTP-range tile requests
// that naive SW caching corrupts. No offline page in v1.
//
// CACHE_VERSION is bumped by hand when a deploy must invalidate cached statics
// (hashed /assets/* self-invalidate; this mostly covers /img/*).
const CACHE_VERSION = 'v1';
const CACHE_NAME = `sbx-static-${CACHE_VERSION}`;

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches
      .keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

const FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];

function cacheable(url, request) {
  if (request.method !== 'GET') return false;
  if (url.origin === self.location.origin) {
    if (url.pathname.startsWith('/api/')) return false; // auth, live scores, basemap range requests
    if (url.pathname.startsWith('/assets/')) return true; // hashed immutables
    if (url.pathname.startsWith('/img/')) return true; // logos, hero + stadium photos
    if (/^\/(icon-|apple-touch-icon|favicon|manifest)/.test(url.pathname)) return true;
    return false; // navigations, /data/*, everything else: network only
  }
  return FONT_HOSTS.includes(url.hostname);
}

self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (!cacheable(url, event.request)) return; // untouched — straight to network
  event.respondWith(
    caches.open(CACHE_NAME).then(async cache => {
      const hit = await cache.match(event.request);
      if (hit) return hit;
      const res = await fetch(event.request);
      // opaque = no-cors font/CDN responses; fine to cache
      if (res.ok || res.type === 'opaque') cache.put(event.request, res.clone());
      return res;
    })
  );
});
