import { useEffect } from 'react'
import { Icon } from './Icon'

interface SuccessModalProps {
  title: string
  description?: string
  confirmLabel?: string
  secondaryLabel?: string
  onConfirm: () => void
  onSecondary?: () => void
  onClose?: () => void
}

/**
 * Popup sukses setelah aksi tersimpan.
 * Bedanya dengan Toast: butuh konfirmasi user sebelum pindah halaman,
 * jadi tidak ada redirect mendadak saat request selesai.
 */
export function SuccessModal({
  title,
  description,
  confirmLabel = 'Selesai',
  secondaryLabel,
  onConfirm,
  onSecondary,
  onClose,
}: SuccessModalProps) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') (onClose ?? onConfirm)()
    }
    document.addEventListener('keydown', onKeyDown)
    document.body.style.overflow = 'hidden'

    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = ''
    }
  }, [onClose, onConfirm])

  return (
    <div className="modal-backdrop" role="presentation">
      <div className="modal success-modal" role="dialog" aria-modal="true" aria-label={title}>
        <div className="success-modal-body">
          <span className="success-modal-icon">
            <Icon name="check" size={24} />
          </span>
          <h2>{title}</h2>
          {description && <p>{description}</p>}
        </div>

        <div className="modal-foot">
          {secondaryLabel && onSecondary && (
            <button type="button" className="btn-ghost" onClick={onSecondary} style={{ marginRight: 'auto' }}>
              {secondaryLabel}
            </button>
          )}
          <button type="button" className="btn-primary" onClick={onConfirm} autoFocus>
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}
