const CACHE_VERSION = 'pare-v3'
const ASSET_CACHE = `${CACHE_VERSION}-assets`
const PAGE_CACHE = `${CACHE_VERSION}-pages`

const PRECACHE_URLS = [
  '/manifest.webmanifest',
  '/icons/icon.svg',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/apple-touch-icon.png',
]

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(ASSET_CACHE)
      .then((cache) => cache.addAll(PRECACHE_URLS).catch(() => undefined))
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k !== ASSET_CACHE && k !== PAGE_CACHE)
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting()
  }
})

function isStaticAsset(pathname) {
  return (
    pathname.startsWith('/assets/') ||
    pathname.startsWith('/icons/') ||
    pathname === '/api/icon' ||
    pathname === '/manifest.webmanifest' ||
    /\.(?:js|css|woff2?|png|svg|ico|webp)$/i.test(pathname)
  )
}

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return

  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return

  // Never intercept API, auth, or TanStack server-function calls in the SW
  // (except /api/icon so cached website favicons work offline in the PWA).
  if (
    (url.pathname.startsWith('/api/') && url.pathname !== '/api/icon') ||
    url.pathname.startsWith('/_serverFn')
  ) {
    return
  }

  // 1. Static assets & self-hosted fonts: Cache-first, populate on miss
  if (isStaticAsset(url.pathname)) {
    event.respondWith(
      caches.open(ASSET_CACHE).then(async (cache) => {
        const cached = await cache.match(request)
        if (cached) return cached
        const response = await fetch(request)
        if (response.ok) {
          cache.put(request, response.clone())
        }
        return response
      }),
    )
    return
  }

  // 2. HTML navigations: Network-first with offline app-shell cache fallback
  if (request.mode === 'navigate' || request.headers.get('accept')?.includes('text/html')) {
    event.respondWith(
      fetch(request)
        .then(async (response) => {
          if (response.ok) {
            const cache = await caches.open(PAGE_CACHE)
            cache.put(request, response.clone())
            // Keep root shell warm so any offline client navigation can hydrate
            if (url.pathname === '/') {
              cache.put('/', response.clone())
            }
          }
          return response
        })
        .catch(async () => {
          const cache = await caches.open(PAGE_CACHE)
          const exact = await cache.match(request)
          if (exact) return exact
          const shell = await cache.match('/')
          if (shell) return shell
          return new Response(
            '<!doctype html><html><body style="font-family:system-ui;padding:2rem;background:#f8f7f4;color:#161614"><h2>Pare is offline</h2><p>Open Pare once while connected so your ledger and app shell are cached for offline use.</p></body></html>',
            { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } },
          )
        }),
    )
  }
})
