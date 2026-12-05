const CACHE = 'wailing-tree-89469b52c448'
const FILES = ["./","index.html","assets/young-serif-latin-400-normal-DIMmNPI9.woff2","assets/young-serif-latin-400-normal-D1tz0Z9s.woff","assets/index-DUuvsNhx.css","assets/index-DMcaJsrx.js","assets/DrillChart-CNuax8Wd.js","demo-rosters/scout-troop.json","favicon.svg","icon-192.png","icon-512.png","manifest.webmanifest"]

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(FILES)).then(() => self.skipWaiting()))
})

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(key => key !== CACHE).map(key => caches.delete(key))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET' || new URL(event.request.url).origin !== location.origin) return
  const lookup = event.request.mode === 'navigate' ? caches.match('./', { ignoreSearch: true }) : caches.match(event.request, { ignoreSearch: true })
  event.respondWith(lookup.then(hit => hit || fetch(event.request)))
})
