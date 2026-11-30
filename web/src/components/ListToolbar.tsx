import { useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { FilterModal } from './FilterModal'
import { Icon } from './Icon'
import { countActiveFilters } from './filters'
import type { FilterField, FilterValues } from './filters'

interface ListToolbarProps {
  /** Nilai pencarian (ketik = langsung cari, sudah di-debounce pemanggil). */
  query: string
  onQueryChange: (value: string) => void
  placeholder?: string
  /** Schema filter untuk modal (klik ikon panah di kotak search). */
  fields?: FilterField[]
  filters?: FilterValues
  onApplyFilters?: (values: FilterValues) => void
  /** Kontrol tambahan di kanan (mis. tombol tambah). */
  children?: ReactNode
}

export function ListToolbar({
  query,
  onQueryChange,
  placeholder = 'Cari…',
  fields = [],
  filters = {},
  onApplyFilters,
  children,
}: ListToolbarProps) {
  const [open, setOpen] = useState(false)
  const active = countActiveFilters(fields, filters)

  const chips = useMemo(() => {
    const list: { key: string; label: string; value: string }[] = []

    for (const field of fields) {
      if (field.kind === 'range') {
        const min = filters[field.keyMin]
        const max = filters[field.keyMax]
        if (min || max) {
          list.push({
            key: field.keyMin,
            label: field.label,
            value: `${min || '…'} – ${max || '…'}`,
          })
        }
        continue
      }

      const value = filters[field.key]
      if (!value) continue

      if (field.kind === 'toggle') {
        list.push({ key: field.key, label: field.label, value: '' })
      } else {
        const option = field.options.find((item) => item.value === value)
        list.push({ key: field.key, label: field.label, value: option?.label ?? value })
      }
    }

    return list
  }, [fields, filters])

  const clearFilter = (key: string) => {
    if (!onApplyFilters) return

    const field = fields.find(
      (item) => (item.kind === 'range' ? item.keyMin === key : item.key === key),
    )
    const next = { ...filters }
    next[key] = ''
    if (field?.kind === 'range' && key === field.keyMin) next[field.keyMin] = ''

    onApplyFilters(next)
  }

  const resetAll = () => {
    if (!onApplyFilters) return
    const next: FilterValues = {}
    for (const field of fields) {
      if (field.kind === 'range') {
        next[field.keyMin] = ''
        next[field.keyMax] = ''
      } else {
        next[field.key] = ''
      }
    }
    onApplyFilters(next)
  }

  return (
    <>
      <div className="toolbar list-toolbar">
        <div className="list-search">
          <Icon name="search" size={17} />
          <input
            placeholder={placeholder}
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
            aria-label={placeholder}
          />
          {query && (
            <button
              type="button"
              className="list-search-clear"
              onClick={() => onQueryChange('')}
              aria-label="Bersihkan pencarian"
            >
              ✕
            </button>
          )}

          {fields.length > 0 && (
            <>
              <span className="list-search-sep" />
              <button
                type="button"
                className={`list-search-filter ${active > 0 ? 'is-active' : ''}`}
                onClick={() => setOpen(true)}
                aria-label="Buka filter"
                aria-haspopup="dialog"
              >
                <Icon name="chevron" size={16} />
                {active > 0 && <span className="filter-count">{active}</span>}
              </button>
            </>
          )}
        </div>

        {children}
      </div>

      {chips.length > 0 && (
        <div className="active-filters">
          <span className="active-filters-label">Filter aktif</span>
          {chips.map((chip) => (
            <span key={chip.key} className="filter-chip">
              <span>
                {chip.label}
                {chip.value ? `: ${chip.value}` : ''}
              </span>
              <button
                type="button"
                onClick={() => clearFilter(chip.key)}
                aria-label={`Hapus filter ${chip.label}`}
              >
                ✕
              </button>
            </span>
          ))}
          <button type="button" className="reset-filters" onClick={resetAll}>
            Reset filter
          </button>
        </div>
      )}

      {open && onApplyFilters && (
        <FilterModal
          title="Filter"
          fields={fields}
          values={filters}
          onClose={() => setOpen(false)}
          onApply={(values) => {
            onApplyFilters(values)
            setOpen(false)
          }}
        />
      )}
    </>
  )
}
