import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'

interface SheetProps {
  open: boolean
  onClose: () => void
  title: string
  eyebrow?: string
  children: ReactNode
  footer?: ReactNode
}

/** Bottom sheet sederhana: focus trap ringan, Esc menutup, scroll body dikunci. */
export function Sheet({ open, onClose, title, eyebrow, children, footer }: SheetProps) {
  const panelRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return

    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const timer = window.setTimeout(() => {
      panelRef.current?.querySelector<HTMLElement>('[data-autofocus]')?.focus()
    }, 60)

    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)

    return () => {
      window.clearTimeout(timer)
      document.body.style.overflow = previous
      document.removeEventListener('keydown', onKey)
    }
  }, [open, onClose])

  if (!open) return null

  return (
    <div className="po-sheet" role="presentation" onClick={onClose}>
      <div
        ref={panelRef}
        className="po-sheet-panel"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="po-sheet-grip" aria-hidden="true" />
        <header className="po-sheet-head">
          <div>
            {eyebrow && <p className="po-eyebrow">{eyebrow}</p>}
            <h2>{title}</h2>
          </div>
          <button type="button" className="po-icon-btn" onClick={onClose} aria-label="Tutup">
            ✕
          </button>
        </header>
        <div className="po-sheet-body">{children}</div>
        {footer && <footer className="po-sheet-foot">{footer}</footer>}
      </div>
    </div>
  )
}
