export function Spinner({ size = 18 }: { size?: number }) {
  return (
    <span
      className="spinner"
      style={{ width: size, height: size }}
      role="presentation"
      aria-hidden="true"
    />
  )
}

interface LoadingOverlayProps {
  show: boolean
  label?: string
  /** Overlay di dalam area tertentu (bukan fullscreen). */
  inline?: boolean
}

/**
 * Layar loading penuh dengan blur, dipakai saat simpan/unggah yang butuh waktu.
 */
export function LoadingOverlay({ show, label = 'Memproses…', inline = false }: LoadingOverlayProps) {
  if (!show) return null

  return (
    <div className={inline ? 'loading-overlay is-inline' : 'loading-overlay'} role="status" aria-live="polite">
      <div className="loading-card">
        <Spinner size={26} />
        <div>
          <strong>{label}</strong>
          <small>Mohon tunggu, jangan tutup halaman ini.</small>
        </div>
      </div>
    </div>
  )
}
