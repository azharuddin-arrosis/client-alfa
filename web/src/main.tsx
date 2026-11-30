import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClientProvider } from '@tanstack/react-query'
import { Suspense, lazy } from 'react'
import './index.css'
import App from './App.tsx'
import { ErrorBoundary } from './components/ErrorBoundary.tsx'
import { installGlobalErrorHandlers } from './lib/errorTracking.ts'
import { installFormValidation } from './lib/formValidation.ts'
import { queryClient } from './lib/queryClient.ts'
import { unregisterServiceWorker } from './lib/offline/register-sw.ts'

// Devtools hanya di dev dan dimuat lazy supaya tidak masuk bundle produksi.
const ReactQueryDevtools = import.meta.env.DEV
  ? lazy(() =>
      import('@tanstack/react-query-devtools').then((mod) => ({ default: mod.ReactQueryDevtools })),
    )
  : null

installGlobalErrorHandlers()
installFormValidation()

// Dev: SW produksi yang pernah terdaftar di origin yang sama bisa menyajikan
// bundle lama (penyebab reload-loop & UI tidak bisa diklik). Bersihkan sekali.
if (!import.meta.env.PROD) {
  void unregisterServiceWorker()
  if (typeof caches !== 'undefined') {
    void caches.keys().then((keys) => Promise.all(keys.map((key) => caches.delete(key))))
  }
}

declare global {
  interface Window {
    __hideBootSplash?: () => void
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <App />
        {ReactQueryDevtools && (
          <Suspense fallback={null}>
            <ReactQueryDevtools initialIsOpen={false} buttonPosition="bottom-left" />
          </Suspense>
        )}
      </QueryClientProvider>
    </ErrorBoundary>
  </StrictMode>,
)

// Splash index.html disembunyikan setelah React benar-benar terpasang.
requestAnimationFrame(() => window.__hideBootSplash?.())
