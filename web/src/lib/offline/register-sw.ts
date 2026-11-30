// Registrasi service worker hanya di build production (dev tetap pakai HMR Vite).
const SW_URL = '/sw.js'

export async function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (!import.meta.env.PROD) return null
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return null

  try {
    return await navigator.serviceWorker.register(SW_URL, { scope: '/' })
  } catch {
    // Gagal registrasi bukan alasan memblokir aplikasi.
    return null
  }
}

/** Lepas semua service worker (debug / pasca-logout). */
export async function unregisterServiceWorker(): Promise<void> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return
  const registrations = await navigator.serviceWorker.getRegistrations()
  await Promise.all(registrations.map((registration) => registration.unregister()))
}
