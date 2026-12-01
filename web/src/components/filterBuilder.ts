export type FilterValueType = 'text' | 'number' | 'date' | 'enum' | 'boolean'

export interface FilterColumn {
  key: string
  label: string
  type: FilterValueType
  options?: { value: string; label: string }[]
}

export type FilterOperator =
  | 'contains'
  | 'not_contains'
  | 'equals'
  | 'not_equals'
  | 'starts'
  | 'ends'
  | 'empty'
  | 'not_empty'
  | 'gt'
  | 'gte'
  | 'lt'
  | 'lte'
  | 'between'
  | 'before'
  | 'after'

export type FilterConnector = 'and' | 'or'

export interface FilterCondition {
  id: string
  key: string
  operator: FilterOperator
  value: string
  value2?: string
  /** Penghubung dengan kondisi sebelumnya (kondisi pertama diabaikan). */
  connector?: FilterConnector
}

export const OPERATORS: Record<FilterOperator, string> = {
  contains: 'Mengandung',
  not_contains: 'Tidak mengandung',
  equals: 'Sama dengan',
  not_equals: 'Tidak sama dengan',
  starts: 'Diawali',
  ends: 'Diakhiri',
  empty: 'Kosong',
  not_empty: 'Tidak kosong',
  gt: 'Lebih dari',
  gte: 'Lebih dari / sama',
  lt: 'Kurang dari',
  lte: 'Kurang dari / sama',
  between: 'Di antara',
  before: 'Sebelum',
  after: 'Sesudah',
}

export function operatorsFor(type: FilterValueType): FilterOperator[] {
  if (type === 'number') return ['equals', 'not_equals', 'gt', 'gte', 'lt', 'lte', 'between', 'empty', 'not_empty']
  if (type === 'date') return ['equals', 'before', 'after', 'between', 'empty', 'not_empty']
  if (type === 'enum' || type === 'boolean') return ['equals', 'not_equals', 'empty', 'not_empty']
  return ['contains', 'not_contains', 'equals', 'not_equals', 'starts', 'ends', 'empty', 'not_empty']
}

const numeric = (value: unknown) => {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

/** Evaluasi satu kondisi terhadap nilai kolom. */
export function matchesCondition(raw: unknown, operator: FilterOperator, value: string, value2?: string): boolean {
  const text = raw === null || raw === undefined ? '' : String(raw).toLowerCase()
  const needle = value.trim().toLowerCase()

  if (operator === 'empty') return text === ''
  if (operator === 'not_empty') return text !== ''

  if (['gt', 'gte', 'lt', 'lte', 'between'].includes(operator)) {
    const left = numeric(raw)
    const right = numeric(value)
    if (left === null || right === null) return false
    if (operator === 'gt') return left > right
    if (operator === 'gte') return left >= right
    if (operator === 'lt') return left < right
    if (operator === 'lte') return left <= right
    const second = numeric(value2)
    return second === null ? false : left >= Math.min(right, second) && left <= Math.max(right, second)
  }

  if (operator === 'before' || operator === 'after') {
    const left = new Date(String(raw)).getTime()
    const right = new Date(value).getTime()
    if (Number.isNaN(left) || Number.isNaN(right)) return false
    return operator === 'before' ? left < right : left > right
  }

  if (operator === 'between') return false

  if (operator === 'contains') return text.includes(needle)
  if (operator === 'not_contains') return !text.includes(needle)
  if (operator === 'starts') return text.startsWith(needle)
  if (operator === 'ends') return text.endsWith(needle)
  if (operator === 'equals') return text === needle
  if (operator === 'not_equals') return text !== needle
  return true
}

export function applyConditions<T>(rows: T[], conditions: FilterCondition[], columns: FilterColumn[]): T[] {
  if (conditions.length === 0) return rows
  const byKey = new Map(columns.map((column) => [column.key, column]))

  return rows.filter((row) => {
    let result: boolean | null = null

    for (const condition of conditions) {
      const column = byKey.get(condition.key)
      if (!column) continue
      const raw = (row as Record<string, unknown>)[condition.key]
      const match = matchesCondition(raw, condition.operator, condition.value, condition.value2)
      const connector = condition.connector ?? 'and'

      result = result === null ? match : connector === 'or' ? result || match : result && match
    }

    return result ?? true
  })
}
