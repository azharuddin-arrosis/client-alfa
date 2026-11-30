import { useEffect, useState } from 'react'

export interface SelectFilterField {
  kind: 'select'
  key: string
  label: string
  options: { value: string; label: string }[]
  placeholder?: string
}

export interface ToggleFilterField {
  kind: 'toggle'
  key: string
  label: string
  description?: string
}

export interface RangeFilterField {
  kind: 'range'
  label: string
  keyMin: string
  keyMax: string
  placeholderMin?: string
  placeholderMax?: string
}

export type FilterField = SelectFilterField | ToggleFilterField | RangeFilterField

export type FilterValues = Record<string, string>

/** Filter dihitung aktif bila nilainya tidak kosong ('' = tidak aktif). */
export function countActiveFilters(fields: FilterField[], values: FilterValues): number {
  return fields.reduce((total, field) => {
    if (field.kind === 'range') {
      return total + (values[field.keyMin] ? 1 : 0) + (values[field.keyMax] ? 1 : 0)
    }

    return total + (values[field.key] ? 1 : 0)
  }, 0)
}

export function emptyFilterValues(fields: FilterField[]): FilterValues {
  return fields.reduce<FilterValues>((values, field) => {
    if (field.kind === 'range') {
      values[field.keyMin] = ''
      values[field.keyMax] = ''
    } else {
      values[field.key] = ''
    }

    return values
  }, {})
}

/**
 * Debounce nilai input supaya pencarian langsung jalan tanpa menembak API tiap ketukan.
 */
export function useDebounced<T>(value: T, delay = 350): T {
  const [debounced, setDebounced] = useState(value)

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay)
    return () => clearTimeout(timer)
  }, [value, delay])

  return debounced
}
