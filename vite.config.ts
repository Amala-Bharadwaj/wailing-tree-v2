import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { createHash } from 'node:crypto'

function publicFiles(dir: string): string[] {
  return readdirSync(dir).filter(name => !name.startsWith('.')).flatMap(name => {
    const path = join(dir, name)
    return statSync(path).isDirectory() ? publicFiles(path) : [relative('public', path).split('\\').join('/')]
  })
}

function serviceWorker(): Plugin {
  return {
    name: 'service-worker',
    apply: 'build',
    generateBundle(_options, bundle) {
      const pages = ['index.html', 'deck.html']
      const files = ['./', ...pages, ...Object.keys(bundle).filter(f => !pages.includes(f)), ...publicFiles('public')]
      const version = createHash('sha256').update(files.join('\n')).digest('hex').slice(0, 12)
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: `const CACHE = 'wailing-tree-${version}'
const FILES = ${JSON.stringify(files)}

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
  const lookup = caches.match(event.request, { ignoreSearch: true })
    .then(hit => hit || (event.request.mode === 'navigate' ? caches.match('./', { ignoreSearch: true }) : undefined))
  event.respondWith(lookup.then(hit => hit || fetch(event.request)))
})
`,
      })
    },
  }
}

export default defineConfig({
  base: './',
  build: {
    rollupOptions: {
      input: { main: 'index.html', deck: 'deck.html' },
    },
  },
  plugins: [react(), tailwindcss(), serviceWorker()],
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'src/**/*.property.test.ts'],
  },
})
