import { useState } from 'react'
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
