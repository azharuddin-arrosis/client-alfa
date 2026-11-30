import { useEffect, useState } from 'react'
import { SearchSelect } from './SearchSelect'
import { emptyFilterValues } from './filters'
import type { FilterField, FilterValues } from './filters'

interface FilterModalProps {
  title?: string
  fields: FilterField[]
  values: FilterValues
  onApply: (values: FilterValues) => void
  onClose: () => void
}

/**
 * Modal filter generik: schema-driven, bisa dipakai semua halaman list.
 */
export function FilterModal({ title = 'Filter', fields, values, onApply, onClose }: FilterModalProps) {
  const [draft, setDraft] = useState<FilterValues>(values)

  useEffect(() => {
    document.body.style.overflow = 'hidden'
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKeyDown)

    return () => {
      document.body.style.overflow = ''
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [onClose])

  const set = (key: string, value: string) => setDraft((current) => ({ ...current, [key]: value }))

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div className="modal filter-modal" role="dialog" aria-modal="true" aria-label={title}>
        <header className="modal-head">
          <div>
            <h2>{title}</h2>
            <p>Kombinasikan beberapa filter, lalu terapkan.</p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Tutup filter">
            ✕
          </button>
        </header>

        <div className="modal-body">
          <div className="filter-grid">
            {fields.map((field) => {
              if (field.kind === 'select') {
                return (
                  <SearchSelect
                    key={field.key}
                    label={field.label}
                    value={draft[field.key] ?? ''}
                    onChange={(value) => set(field.key, value)}
                    options={[{ value: '', label: field.placeholder ?? 'Semua' }, ...field.options]}
                    placeholder={field.placeholder ?? 'Semua'}
                    emptyText="Data filter belum bisa disajikan. Coba muat ulang halaman."
                  />
                )
              }

              if (field.kind === 'toggle') {
                return (
                  <label key={field.key} className="check filter-check">
                    <input
                      type="checkbox"
                      checked={draft[field.key] === '1'}
                      onChange={(event) => set(field.key, event.target.checked ? '1' : '')}
                    />
                    <span>
                      {field.label}
                      {field.description && <small>{field.description}</small>}
                    </span>
                  </label>
                )
              }

              return (
                <div key={field.label} className="filter-range">
                  <span className="combobox-label">{field.label}</span>
                  <div className="filter-range-inputs">
                    <input
                      inputMode="numeric"
                      placeholder={field.placeholderMin ?? 'Min'}
                      value={draft[field.keyMin] ?? ''}
                      onChange={(event) =>
                        set(field.keyMin, event.target.value.replace(/\D/g, ''))
                      }
                    />
                    <span>—</span>
                    <input
                      inputMode="numeric"
                      placeholder={field.placeholderMax ?? 'Maks'}
                      value={draft[field.keyMax] ?? ''}
                      onChange={(event) =>
                        set(field.keyMax, event.target.value.replace(/\D/g, ''))
                      }
                    />
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        <div className="modal-foot">
          <button
            type="button"
            className="btn-ghost"
            onClick={() => setDraft(emptyFilterValues(fields))}
          >
            Reset
          </button>
          <div style={{ display: 'flex', gap: 10 }}>
            <button type="button" className="btn-ghost" onClick={onClose}>
              Batal
            </button>
            <button type="button" className="btn-primary" onClick={() => onApply(draft)}>
              Terapkan filter
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
