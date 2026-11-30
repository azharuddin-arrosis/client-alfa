const API = import.meta.env.VITE_API_BASE ?? '/api'
const MAX_PER_MINUTE = 5

let sent = 0
let windowStart = Date.now()

function canSend(): boolean {
  const now = Date.now()
  if (now - windowStart > 60_000) {
    windowStart = now
    sent = 0
  }
  if (sent >= MAX_PER_MINUTE) return false
  sent += 1
  return true
}

interface ClientError {
  message: string
  stack?: string
  url?: string
  level?: 'error' | 'warning'
}

/** Kirim error klien ke /api/monitoring/client-errors (tanpa mengganggu UI). */
export async function reportClientError(error: ClientError): Promise<void> {
  if (!canSend()) return

  try {
    await fetch(`${API}/monitoring/client-errors`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      keepalive: true,
      body: JSON.stringify({
        message: error.message.slice(0, 500),
        stack: error.stack?.slice(0, 4000),
        url: error.url ?? window.location.href,
        user_agent: navigator.userAgent,
        level: error.level ?? 'error',
      }),
    })
  } catch {
    // Monitoring tidak boleh bikin aplikasi ikut gagal.
  }
}

export function installGlobalErrorHandlers(): void {
  window.addEventListener('error', (event) => {
    void reportClientError({
      message: event.message || 'Unhandled error',
      stack: event.error instanceof Error ? event.error.stack : undefined,
      url: event.filename,
    })
  })

  window.addEventListener('unhandledrejection', (event) => {
    const reason = event.reason
    void reportClientError({
      message: reason instanceof Error ? reason.message : String(reason ?? 'Unhandled rejection'),
      stack: reason instanceof Error ? reason.stack : undefined,
    })
  })
}
