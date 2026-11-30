import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { NavLink } from 'react-router-dom'
import { branches } from '../../../lib/mock'
import { useCan } from '../../../lib/useCan'
import { rangeFromPreset } from '../../../lib/reports'
import type { RangePreset, ReportQuery } from '../../../lib/reports'
import { Select } from '../../../components/Select'

const PRESETS: { value: RangePreset; label: string }[] = [
  { value: 'today', label: 'Hari ini' },
  { value: '7d', label: '7 hari' },
  { value: '30d', label: '30 hari' },
  { value: 'custom', label: 'Custom' },
]

interface ReportFiltersProps {
  value: ReportQuery
  onChange: (next: ReportQuery) => void
  showBranch?: boolean
  children?: ReactNode
}

/** Filter periode + cabang untuk semua halaman laporan. */
export function ReportFilters({ value, onChange, showBranch = true, children }: ReportFiltersProps) {
  const pickPreset = (preset: RangePreset) => {
    if (preset === 'custom') {
      onChange({ ...value, preset })
      return
    }
    onChange({ ...value, preset, ...rangeFromPreset(preset) })
  }

  return (
    <div className="rp-filters">
      <div className="rp-seg" role="group" aria-label="Periode laporan">
        {PRESETS.map((preset) => (
          <button
            key={preset.value}
            type="button"
            className={value.preset === preset.value ? 'is-active' : ''}
            onClick={() => pickPreset(preset.value)}
            aria-pressed={value.preset === preset.value}
          >
            {preset.label}
          </button>
        ))}
      </div>

      <label className="rp-date">
        <span className="sr-only">Dari tanggal</span>
        <input
          type="date"
          value={value.date_from ?? ''}
          onChange={(event) => onChange({ ...value, preset: 'custom', date_from: event.target.value })}
        />
      </label>
      <span className="rp-date-sep">s/d</span>
      <label className="rp-date">
        <span className="sr-only">Sampai tanggal</span>
        <input
          type="date"
          value={value.date_to ?? ''}
          onChange={(event) => onChange({ ...value, preset: 'custom', date_to: event.target.value })}
        />
      </label>

      {showBranch && (
        <label className="rp-select">
          <span className="sr-only">Cabang</span>
          <Select
            value={value.branch_id ? String(value.branch_id) : ''}
            onChange={(event) =>
              onChange({
                ...value,
                branch_id: event.target.value ? Number(event.target.value) : undefined,
              })
            }
          >
            <option value="">Semua cabang</option>
            {branches.map((branch) => (
              <option key={branch.id} value={branch.id}>
                {branch.name}
              </option>
            ))}
          </Select>
        </label>
      )}

      {children}
    </div>
  )
}

/** Muat data async dengan status loading/error. `deps` menentukan refetch. */
export function useReportData<T>(load: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    setLoading(true)
    setError(null)

    load()
      .then((result) => {
        if (alive) setData(result)
      })
      .catch((cause: unknown) => {
        if (alive) setError(cause instanceof Error ? cause.message : 'Gagal memuat data.')
      })
      .finally(() => {
        if (alive) setLoading(false)
      })

    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)

  return { data, loading, error }
}

const TABS: { to: string; label: string; end?: boolean; permission?: string }[] = [
  { to: '/admin/reports', label: 'Penjualan', end: true, permission: 'report.sales' },
  { to: '/admin/reports/products', label: 'Produk terlaris', permission: 'report.sales' },
  { to: '/admin/reports/peak-hours', label: 'Jam sibuk', permission: 'report.sales' },
  { to: '/admin/reports/service', label: 'Service level', permission: 'report.sales' },
  { to: '/admin/reports/shifts', label: 'Shift & kas', permission: 'report.sales' },
  { to: '/admin/reports/outlets', label: 'Multi-outlet', permission: 'report.sales' },
]

/** Sub-navigasi antar halaman laporan. */
export function ReportTabs() {
  const can = useCan()
  const tabs = TABS.filter((tab) => can(tab.permission))

  if (tabs.length <= 1) return null

  return (
    <nav className="rp-tabs" aria-label="Jenis laporan">
      {tabs.map((tab) => (
        <NavLink
          key={tab.to}
          to={tab.to}
          end={tab.end}
          className={({ isActive }) => (isActive ? 'is-active' : '')}
        >
          {tab.label}
        </NavLink>
      ))}
    </nav>
  )
}

export interface ChartDatum {
  label: string
  value: number
  title?: string
}

interface ColumnChartProps {
  data: ChartDatum[]
  /** Format nilai untuk tooltip. */
  format?: (value: number) => string
  highlight?: number
  /** Tinggi area batang dalam piksel. */
  height?: number
}

/** Grafik batang CSS sederhana (tanpa library chart). */
export function ColumnChart({ data, format, highlight, height = 150 }: ColumnChartProps) {
  const max = Math.max(1, ...data.map((item) => item.value))

  return (
    <div className="rp-chart" style={{ height }}>
      {data.map((item, index) => {
        const pct = (item.value / max) * 100
        const tip = item.title ?? `${item.label}: ${format ? format(item.value) : item.value}`

        return (
          <div className="rp-col" key={`${item.label}-${index}`} title={tip}>
            <div className="rp-col-track">
              <span
                className={highlight === index ? 'is-peak' : ''}
                style={{ height: `${item.value > 0 ? Math.max(3, pct) : 0}%` }}
              />
            </div>
            <small>{item.label}</small>
          </div>
        )
      })}
    </div>
  )
}

/** Detik → teks ringkas (mis. 95 → "1m 35dtk"). */
export function duration(seconds: number): string {
  const total = Math.max(0, Math.round(seconds))
  if (total < 60) return `${total} dtk`
  const minutes = Math.floor(total / 60)
  const rest = total % 60
  return rest ? `${minutes}m ${rest}dtk` : `${minutes}m`
}

export const shortDate = (date: string): string =>
  date.length >= 10 ? `${date.slice(8, 10)}/${date.slice(5, 7)}` : date
