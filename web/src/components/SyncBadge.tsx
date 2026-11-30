// Badge kecil: status online/offline, jumlah antrean, dan tombol sinkron manual.
import './sync-badge.css'

interface SyncBadgeProps {
  online: boolean
  pending: number
  /** Sedang mengirim antrean (menonaktifkan tombol). */
  syncing?: boolean
  onTrigger?: () => void
}

export function SyncBadge({ online, pending, syncing = false, onTrigger }: SyncBadgeProps) {
  return (
    <span className="sync-badge" role="status" aria-live="polite">
      <span className="sync-badge__state">
        <span className={`sync-badge__dot${online ? '' : ' is-offline'}`} aria-hidden="true" />
        {online ? 'Online' : 'Offline'}
      </span>
      <span>
        {pending > 0 ? `${pending} antrean` : 'Tersinkron'}
      </span>
      {onTrigger && (
        <button
          type="button"
          className="sync-badge__button"
          onClick={onTrigger}
          disabled={!online || syncing}
          aria-label="Sinkronkan antrean sekarang"
        >
          {syncing ? 'Menyinkron…' : 'Sinkronkan'}
        </button>
      )}
    </span>
  )
}
