const CACHE = 'wailing-tree-3b1f76d18272'
const FILES = ["./","index.html","assets/big-shoulders-display-latin-900-normal-CW8trzgu.woff2","assets/big-shoulders-display-latin-700-normal-KM2fueoL.woff2","assets/public-sans-latin-600-normal-Fru-LXNs.woff2","assets/spline-sans-mono-latin-400-normal-mUpA6Mve.woff2","assets/spline-sans-mono-latin-500-normal-Cy_wwipl.woff2","assets/public-sans-latin-400-normal-8Rpg0ruU.woff2","assets/big-shoulders-display-latin-700-normal-CMi6UoP4.woff","assets/big-shoulders-display-latin-900-normal-DMT-1gsg.woff","assets/public-sans-latin-600-normal-BR59oU-I.woff","assets/spline-sans-mono-latin-400-normal-739QRW1l.woff","assets/public-sans-latin-400-normal-SBbinRkI.woff","assets/spline-sans-mono-latin-500-normal-DuiJ5LHB.woff","assets/index-Cb_E5v-r.css","assets/index-CZWkYfk1.js","assets/DrillChart-BnMCEKk6.js","assets/layout-fetched-DPWzvMzx.js","assets/drag-measure-tyg63pJK.js","assets/measure-CIHv3Uji.js","demo-rosters/scout-troop.json","favicon.svg","icon-192.png","icon-512.png","manifest.webmanifest"]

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
