// Service worker sederhana untuk app shell POS.
// - App shell (/ dan /index.html) di-precache saat install.
// - GET same-origin: cache-first (aset build) + simpan hasil fetch.
// - /api/*: network-first (data selalu segar; offline ditangani outbox di app).
const CACHE = 'resto-v2'
const SHELL = ['/', '/index.html']

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(SHELL))
      .catch(() => undefined)
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET') return

  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return

  // API: network-first, jangan cache respons (outbox yang menjamin offline).
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/sanctum/')) {
    event.respondWith(fetch(request).catch(() => new Response(null, { status: 503, statusText: 'Offline' })))
    return
  }

  // Navigasi: network-first supaya update build langsung terpakai; cache hanya fallback offline.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone()
            caches.open(CACHE).then((cache) => cache.put('/index.html', copy)).catch(() => undefined)
          }
          return response
        })
        .catch(() => caches.match('/index.html').then((shell) => shell ?? Response.error())),
    )
    return
  }

  // Aset: cache-first, lalu perbarui cache di latar belakang.
  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached

      return fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone()
            caches.open(CACHE).then((cache) => cache.put(request, copy)).catch(() => undefined)
          }
          return response
        })
        .catch(() => {
          // Navigasi offline: sajikan app shell agar SPA tetap boot.
          if (request.mode === 'navigate') {
            return caches.match('/index.html').then((shell) => shell ?? Response.error())
          }
          return Response.error()
        })
    }),
  )
})
