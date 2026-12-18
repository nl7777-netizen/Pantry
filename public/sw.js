/* Pantry PWA service worker — app-shell caching for offline use. */
/* v2: versioned cache + stale-while-revalidate assets + stale-chunk pruning,
   so same-URL files (icons, manifest) refresh across deploys and the cache
   can't grow forever with old hashed bundles. */
const CACHE = 'pantry-shell-v2'
const CORE = ['.', 'index.html', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png']

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches
      .open(CACHE)
      .then((c) => c.addAll(CORE))
      .then(() => self.skipWaiting())
  )
})

/** Delete cached /assets/ chunks the current shell no longer references. Best-effort. */
async function pruneStaleAssets() {
  try {
    const cache = await caches.open(CACHE)
    const shell = await cache.match('index.html')
    if (!shell) return
    const html = await shell.text()
    const current = new Set((html.match(/\/assets\/[^"'\s)]+/g) || []).map((u) => u.split('/').pop()))
    const keys = await cache.keys()
    await Promise.all(
      keys
        .filter((r) => /\/assets\//.test(r.url) && !current.has(r.url.split('/').pop()))
        .map((r) => cache.delete(r))
    )
  } catch {
    /* pruning is best-effort; never break the app for it */
  }
}

self.addEventListener('activate', (e) => {
  e.waitUntil(
    (async () => {
      const keys = await caches.keys()
      await Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
      await pruneStaleAssets()
      await self.clients.claim()
    })()
  )
})

self.addEventListener('fetch', (e) => {
  const req = e.request
  if (req.method !== 'GET' || !req.url.startsWith(self.location.origin)) return

  // Navigations: network-first, fall back to cached shell (offline support).
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone()
          e.waitUntil(
            caches.open(CACHE).then((c) => c.put('index.html', copy)).then(() => pruneStaleAssets())
          )
          return res
        })
        .catch(() => caches.match('index.html'))
    )
    return
  }

  // Assets: cache-first, but refresh in the background so same-URL files
  // (icons, manifest) pick up changes on the next visit.
  e.respondWith(
    caches.match(req).then((hit) => {
      const network = fetch(req).then((res) => {
        if (res.ok && res.type === 'basic') {
          const copy = res.clone()
          caches.open(CACHE).then((c) => c.put(req, copy))
        }
        return res
      })
      if (hit) {
        network.catch(() => {}) // offline: keep the cached copy, ignore the failed refresh
        return hit
      }
      return network
    })
  )
})