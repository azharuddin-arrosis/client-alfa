import { useEffect, useState } from 'react'
import { Select } from './Select'
import { OPERATORS, operatorsFor } from './filterBuilder'
import type { FilterColumn, FilterCondition, FilterOperator } from './filterBuilder'

interface FilterBuilderModalProps {
  columns: FilterColumn[]
  value: FilterCondition[]
  max?: number
  note?: string
  onApply: (conditions: FilterCondition[]) => void
  onClose: () => void
}

const newId = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random()}`

/**
 * Builder filter dinamis: baris kondisi (kolom + operator + nilai),
 * kolom diambil dari header tabel yang punya meta.filter.
 */
export function FilterBuilderModal({
  columns,
  value,
  max = 5,
  note,
  onApply,
  onClose,
}: FilterBuilderModalProps) {
  const [rows, setRows] = useState<FilterCondition[]>(
    value.length > 0
      ? value
      : [
          {
            id: newId(),
            key: columns[0]?.key ?? '',
            operator: operatorsFor(columns[0]?.type ?? 'text')[0],
            value: '',
            connector: 'and',
          },
        ],
  )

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

  const columnOf = (key: string) => columns.find((column) => column.key === key)

  const update = (id: string, patch: Partial<FilterCondition>) =>
    setRows((current) => current.map((row) => (row.id === id ? { ...row, ...patch } : row)))

  const addRow = () =>
    setRows((current) => {
      if (current.length >= max) return current
      const column = columns[0]
      if (!column) return current
      return [
        ...current,
        {
          id: newId(),
          key: column.key,
          operator: operatorsFor(column.type)[0],
          value: '',
          connector: 'and',
        },
      ]
    })

  const removeRow = (id: string) => setRows((current) => current.filter((row) => row.id !== id))

  const reset = () => {
    const column = columns[0]
    setRows([
      {
        id: newId(),
        key: column?.key ?? '',
        operator: operatorsFor(column?.type ?? 'text')[0],
        value: '',
        connector: 'and',
      },
    ])
  }

  const needsValue = (operator: FilterOperator) => operator !== 'empty' && operator !== 'not_empty'

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div className="modal filter-modal filter-builder" role="dialog" aria-modal="true" aria-label="Filter data">
        <header className="modal-head">
          <div>
            <h2>Filter data</h2>
            <p>
              Susun kondisi dari kolom tabel. Semua kondisi digabung (AND).
              {note ? ` ${note}` : ''}
            </p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Tutup filter">
            ✕
          </button>
        </header>

        <div className="modal-body">
          <div className="fb-head">
            <span />
            <span>Kolom</span>
            <span>Operator</span>
            <span>Nilai</span>
            <span />
          </div>

          {rows.length === 0 && <p className="fb-empty">Belum ada kondisi. Tambahkan untuk mulai memfilter.</p>}

          {rows.map((row) => {
            const column = columnOf(row.key)
            const type = column?.type ?? 'text'
            const operators = operatorsFor(type)

            return (
              <div className="fb-row" key={row.id}>
                {rows.indexOf(row) === 0 ? (
                  <span className="fb-connector is-first">Jika</span>
                ) : (
                  <Select
                    value={row.connector ?? 'and'}
                    onChange={(event) =>
                      update(row.id, { connector: event.target.value as 'and' | 'or' })
                    }
                    aria-label="Penghubung kondisi"
                  >
                    <option value="and">DAN</option>
                    <option value="or">ATAU</option>
                  </Select>
                )}

                <Select
                  value={row.key}
                  onChange={(event) => {
                    const next = columnOf(event.target.value)
                    update(row.id, {
                      key: event.target.value,
                      operator: operatorsFor(next?.type ?? 'text')[0],
                      value: '',
                      value2: '',
                    })
                  }}
                >
                  {columns.map((option) => (
                    <option key={option.key} value={option.key}>
                      {option.label}
                    </option>
                  ))}
                </Select>

                <Select
                  value={row.operator}
                  onChange={(event) => update(row.id, { operator: event.target.value as FilterOperator })}
                >
                  {operators.map((operator) => (
                    <option key={operator} value={operator}>
                      {OPERATORS[operator]}
                    </option>
                  ))}
                </Select>

                {needsValue(row.operator) ? (
                  type === 'enum' || type === 'boolean' ? (
                    <Select
                      value={row.value}
                      onChange={(event) => update(row.id, { value: event.target.value })}
                    >
                      <option value="">Pilih nilai…</option>
                      {type === 'boolean'
                        ? [
                            { value: 'true', label: 'Ya' },
                            { value: 'false', label: 'Tidak' },
                          ].map((option) => (
                            <option key={option.value} value={option.value}>
                              {option.label}
                            </option>
                          ))
                        : (column?.options ?? []).map((option) => (
                            <option key={option.value} value={option.value}>
                              {option.label}
                            </option>
                          ))}
                    </Select>
                  ) : (
                    <div className="fb-value">
                      <input
                        type={type === 'number' ? 'number' : type === 'date' ? 'date' : 'text'}
                        value={row.value}
                        onChange={(event) => update(row.id, { value: event.target.value })}
                        placeholder={type === 'number' ? '0' : 'Ketik nilai…'}
                      />
                      {row.operator === 'between' && (
                        <input
                          type={type === 'number' ? 'number' : 'date'}
                          value={row.value2 ?? ''}
                          onChange={(event) => update(row.id, { value2: event.target.value })}
                          placeholder="sampai"
                        />
                      )}
                    </div>
                  )
                ) : (
                  <span className="fb-no-value">—</span>
                )}

                {(rows.indexOf(row) > 0 ||
                  row.operator === 'empty' ||
                  row.operator === 'not_empty' ||
                  row.value.trim() !== '') && (
                  <button
                    type="button"
                    className="icon-btn icon-btn-light is-danger"
                    onClick={() =>
                      rows.indexOf(row) === 0
                        ? update(row.id, { value: '', value2: '' })
                        : removeRow(row.id)
                    }
                    aria-label={rows.indexOf(row) === 0 ? 'Bersihkan nilai' : 'Hapus kondisi'}
                    title={rows.indexOf(row) === 0 ? 'Bersihkan nilai' : 'Hapus kondisi'}
                  >
                    ✕
                  </button>
                )}
              </div>
            )
          })}

          <button type="button" className="fb-add" onClick={addRow} disabled={rows.length >= max}>
            + Tambah kondisi{rows.length >= max ? ` (maks ${max})` : ''}
          </button>
        </div>

        <div className="modal-foot">
          <button type="button" className="btn-ghost" onClick={reset} style={{ marginRight: 'auto' }}>
            Reset
          </button>
          <button type="button" className="btn-ghost" onClick={onClose}>
            Batal
          </button>
          <button
            type="button"
            className="btn-primary"
            onClick={() =>
              onApply(rows.filter((row) => row.key && (row.operator === 'empty' || row.operator === 'not_empty' || row.value)))
            }
          >
            Terapkan
          </button>
        </div>
      </div>
    </div>
  )
}
