import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import type { ColumnDef } from '@tanstack/react-table'
import { DataTable } from '../../../../components/DataTable'
import { ExportButton } from '../../../../components/ExportButton'
import { useAuth } from '../../../../lib/authContext'
import { number, rupiah } from '../../../../lib/format'
import { MUTATION_TYPES } from '../../../../lib/inventory'
import { inventoryReportApi } from '../../../../lib/opname'
import type {
  LowStockRow,
  MutationSummaryRow,
  ValuationRow,
  VarianceReportRow,
} from '../../../../lib/opname'
import '../opname/opname.css'
import { InventoryTabs } from '../../../../components/InventoryTabs'
import { Select } from '../../../../components/Select'

type Tab = 'valuation' | 'low' | 'mutations' | 'variance'

const TABS: { value: Tab; label: string }[] = [
  { value: 'valuation', label: 'Valuasi stok' },
  { value: 'low', label: 'Stok kritis' },
  { value: 'mutations', label: 'Rekap mutasi' },
  { value: 'variance', label: 'Variance opname' },
]

const typeLabel = (value: string) =>
  MUTATION_TYPES.find((type) => type.value === value)?.label ?? value

const fmtQty = (value: number) => number(Number(value.toFixed(3)))

const isoDate = (date: Date) => date.toISOString().slice(0, 10)

const TODAY = new Date()
const DEFAULT_FROM = isoDate(new Date(TODAY.getFullYear(), TODAY.getMonth(), 1))
const DEFAULT_TO = isoDate(TODAY)

const formatDate = (value: string | null) =>
  value ? new Date(value).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }) : '—'

export function InventoryReportsPage() {
  const { user } = useAuth()
  const allowed = user?.permissions.includes('report.inventory') ?? false

  const [tab, setTab] = useState<Tab>('valuation')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [valuation, setValuation] = useState<ValuationRow[]>([])
  const [valuationMeta, setValuationMeta] = useState({ total_value: 0, total_items: 0 })
  const [lowStock, setLowStock] = useState<LowStockRow[]>([])
  const [mutations, setMutations] = useState<MutationSummaryRow[]>([])
  const [mutationsMeta, setMutationsMeta] = useState({ qty_abs: 0, value: 0 })
  const [varianceRows, setVarianceRows] = useState<VarianceReportRow[]>([])
  const [varianceMeta, setVarianceMeta] = useState({ total: 0, variance_value: 0 })

  const [dateFrom, setDateFrom] = useState(DEFAULT_FROM)
  const [dateTo, setDateTo] = useState(DEFAULT_TO)
  const [type, setType] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      if (tab === 'valuation') {
        const response = await inventoryReportApi.valuation()
        setValuation(response.data)
        setValuationMeta(response.meta)
      } else if (tab === 'low') {
        const response = await inventoryReportApi.lowStock()
        setLowStock(response.data)
      } else if (tab === 'mutations') {
        const response = await inventoryReportApi.mutations({ dateFrom, dateTo, type: type || undefined })
        setMutations(response.data)
        setMutationsMeta(response.meta)
      } else {
        const response = await inventoryReportApi.variance({ dateFrom, dateTo })
        setVarianceRows(response.data)
        setVarianceMeta(response.meta)
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal memuat laporan inventory.')
    } finally {
      setLoading(false)
    }
  }, [tab, dateFrom, dateTo, type])

  useEffect(() => {
    if (allowed) void load()
  }, [allowed, load])

  const valuationColumns = useMemo<ColumnDef<ValuationRow, unknown>[]>(
    () => [
      {
        id: 'item',
        header: 'Bahan',
        enableSorting: false,
        cell: ({ row }) => (
          <div className="inv-cell">
            <span className="strong">{row.original.name ?? '—'}</span>
            <small>{row.original.code}</small>
          </div>
        ),
      },
      {
        id: 'warehouse',
        header: 'Gudang',
        enableSorting: false,
        cell: ({ row }) => <span>{row.original.warehouse ?? '—'}</span>,
      },
      {
        id: 'qty',
        header: 'Qty',
        enableSorting: false,
        cell: ({ row }) => (
          <span className="inv-num">
            {fmtQty(row.original.qty)} {row.original.base_uom}
          </span>
        ),
      },
      {
        id: 'cost',
        header: 'Harga rata-rata',
        enableSorting: false,
        cell: ({ row }) => <span className="inv-num">{rupiah(row.original.average_cost)}</span>,
      },
      {
        id: 'value',
        header: 'Nilai',
        enableSorting: false,
        cell: ({ row }) => <span className="inv-num strong">{rupiah(row.original.value)}</span>,
      },
    ],
    [],
  )

  const lowColumns = useMemo<ColumnDef<LowStockRow, unknown>[]>(
    () => [
      {
        id: 'item',
        header: 'Bahan',
        enableSorting: false,
        cell: ({ row }) => (
          <div className="inv-cell">
            <span className="strong">{row.original.name ?? '—'}</span>
            <small>{row.original.code}</small>
          </div>
        ),
      },
      {
        id: 'warehouse',
        header: 'Gudang',
        enableSorting: false,
        cell: ({ row }) => <span>{row.original.warehouse ?? '—'}</span>,
      },
      {
        id: 'qty',
        header: 'Stok',
        enableSorting: false,
        cell: ({ row }) => (
          <div className="inv-stock-qty is-low">
            <strong>
              {fmtQty(row.original.qty)} {row.original.base_uom}
            </strong>
            <small>
              min {fmtQty(row.original.min_stock)} {row.original.base_uom}
            </small>
          </div>
        ),
      },
      {
        id: 'deficit',
        header: 'Kurang',
        enableSorting: false,
        cell: ({ row }) => (
          <span className="opn-var is-neg">
            −{fmtQty(row.original.deficit)} {row.original.base_uom}
          </span>
        ),
      },
    ],
    [],
  )

  const mutationColumns = useMemo<ColumnDef<MutationSummaryRow, unknown>[]>(
    () => [
      {
        id: 'type',
        header: 'Tipe mutasi',
        enableSorting: false,
        cell: ({ row }) => <span className="strong">{typeLabel(row.original.type)}</span>,
      },
      {
        id: 'count',
        header: 'Transaksi',
        enableSorting: false,
        cell: ({ row }) => <span className="inv-num">{number(row.original.count)}</span>,
      },
      {
        id: 'qty_net',
        header: 'Qty net',
        enableSorting: false,
        cell: ({ row }) => {
          const value = row.original.qty_net
          return (
            <span className={`opn-var ${value > 0 ? 'is-pos' : value < 0 ? 'is-neg' : 'is-zero'}`}>
              {value > 0 ? '+' : value < 0 ? '−' : ''}
              {fmtQty(Math.abs(value))}
            </span>
          )
        },
      },
      {
        id: 'qty_abs',
        header: 'Qty absolut',
        enableSorting: false,
        cell: ({ row }) => <span className="inv-num">{fmtQty(row.original.qty_abs)}</span>,
      },
      {
        id: 'value',
        header: 'Nilai',
        enableSorting: false,
        cell: ({ row }) => <span className="inv-num strong">{rupiah(row.original.value)}</span>,
      },
    ],
    [],
  )

  const varianceColumns = useMemo<ColumnDef<VarianceReportRow, unknown>[]>(
    () => [
      {
        accessorKey: 'code',
        header: 'Kode opname',
        cell: ({ row }) => (
          <Link to={`/admin/inventory/opname/${row.original.id}`} className="strong dt-link opn-code">
            {row.original.code}
          </Link>
        ),
      },
      {
        id: 'warehouse',
        header: 'Gudang',
        enableSorting: false,
        cell: ({ row }) => <span>{row.original.warehouse ?? '—'}</span>,
      },
      {
        id: 'items',
        header: 'Item',
        enableSorting: false,
        cell: ({ row }) => <span className="inv-num">{number(row.original.items_count)}</span>,
      },
      {
        id: 'qty',
        header: 'Selisih qty',
        enableSorting: false,
        cell: ({ row }) => {
          const value = row.original.variance_qty
          return (
            <span className={`opn-var ${value > 0 ? 'is-pos' : value < 0 ? 'is-neg' : 'is-zero'}`}>
              {value > 0 ? '+' : value < 0 ? '−' : ''}
              {fmtQty(Math.abs(value))}
            </span>
          )
        },
      },
      {
        id: 'value',
        header: 'Selisih rupiah',
        enableSorting: false,
        cell: ({ row }) => {
          const value = row.original.variance_value
          return (
            <span className={`opn-var ${value > 0 ? 'is-pos' : value < 0 ? 'is-neg' : 'is-zero'}`}>
              {value > 0 ? '+' : value < 0 ? '−' : ''}
              {rupiah(Math.abs(value))}
            </span>
          )
        },
      },
      {
        id: 'approved_at',
        header: 'Disetujui',
        enableSorting: false,
        cell: ({ row }) => <span className="inv-nowrap">{formatDate(row.original.approved_at)}</span>,
      },
    ],
    [],
  )

  if (!allowed) {
    return (
      <>
        <div className="page-head">
          <div>
            <h1>Laporan inventory</h1>
            <p>Anda tidak punya izin melihat laporan inventory (perlu <code>report.inventory</code>).</p>
          </div>
        </div>

        <InventoryTabs />
      </>
    )
  }

  const showPeriod = tab === 'mutations' || tab === 'variance'

  return (
    <>
      <div className="page-head">
        <div>
          <Link to="/admin/inventory" className="back-link">
            ← Kembali ke bahan baku
          </Link>
          <h1>Laporan inventory</h1>
          <p>Valuasi stok, stok kritis, rekap mutasi, dan variance opname.</p>
        </div>
        <div className="dt-head-actions">
          {tab === 'valuation' && (
            <ExportButton
              filename="valuasi-stok"
              rows={valuation}
              columns={[
                { header: 'Gudang', value: (row) => row.warehouse ?? '' },
                { header: 'Kode', value: (row) => row.code },
                { header: 'Item', value: (row) => row.name },
                { header: 'Qty', value: (row) => row.qty },
                { header: 'Nilai', value: (row) => row.value },
              ]}
            />
          )}
          {tab === 'low' && (
            <ExportButton
              filename="stok-kritis"
              rows={lowStock}
              columns={[
                { header: 'Kode', value: (row) => row.code },
                { header: 'Item', value: (row) => row.name },
                { header: 'Stok', value: (row) => row.qty },
                { header: 'Minimum', value: (row) => row.min_stock },
              ]}
            />
          )}
          {tab === 'variance' && (
            <ExportButton
              filename="variance-opname"
              rows={varianceRows}
              columns={[
                { header: 'Kode', value: (row) => row.code },
                { header: 'Gudang', value: (row) => row.warehouse ?? '' },
                { header: 'Item', value: (row) => row.items_count },
                { header: 'Selisih qty', value: (row) => row.variance_qty },
                { header: 'Nilai selisih', value: (row) => row.variance_value },
              ]}
            />
          )}
          <Link to="/admin/inventory/opname" className="btn-ghost">
            Stock opname
          </Link>
        </div>
      </div>

      <InventoryTabs />

      <div className="opn-tabs-bar">
        <div className="seg seg-light" role="group" aria-label="Jenis laporan">
          {TABS.map((item) => (
            <button
              key={item.value}
              type="button"
              className={tab === item.value ? 'is-active' : ''}
              onClick={() => setTab(item.value)}
            >
              {item.label}
            </button>
          ))}
        </div>

        {showPeriod && (
          <div className="opn-period">
            <label>
              Dari
              <input type="date" value={dateFrom} onChange={(event) => setDateFrom(event.target.value)} />
            </label>
            <label>
              Sampai
              <input type="date" value={dateTo} onChange={(event) => setDateTo(event.target.value)} />
            </label>
            {tab === 'mutations' && (
              <label>
                Tipe
                <Select value={type} onChange={(event) => setType(event.target.value)}>
                  <option value="">Semua tipe</option>
                  {MUTATION_TYPES.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </Select>
              </label>
            )}
          </div>
        )}
      </div>

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

      {tab === 'valuation' && (
        <div className="opn-kpi-grid">
          <div className="opn-kpi">
            <span>Total nilai stok</span>
            <strong>{rupiah(valuationMeta.total_value)}</strong>
            <small>qty × harga rata-rata</small>
          </div>
          <div className="opn-kpi">
            <span>Baris stok</span>
            <strong>{number(valuationMeta.total_items)}</strong>
            <small>gabungan item × gudang</small>
          </div>
        </div>
      )}

      {tab === 'low' && (
        <div className="opn-kpi-grid">
          <div className="opn-kpi is-danger">
            <span>Item di bawah minimum</span>
            <strong>{number(lowStock.length)}</strong>
            <small>perlu restock segera</small>
          </div>
        </div>
      )}

      {tab === 'mutations' && (
        <div className="opn-kpi-grid">
          <div className="opn-kpi">
            <span>Total nilai mutasi</span>
            <strong>{rupiah(mutationsMeta.value)}</strong>
            <small>qty absolut × unit cost</small>
          </div>
          <div className="opn-kpi">
            <span>Total qty absolut</span>
            <strong>{fmtQty(mutationsMeta.qty_abs)}</strong>
            <small>masuk + keluar</small>
          </div>
        </div>
      )}

      {tab === 'variance' && (
        <div className="opn-kpi-grid">
          <div className={`opn-kpi ${varianceMeta.variance_value < 0 ? 'is-danger' : 'is-ok'}`}>
            <span>Total selisih rupiah</span>
            <strong>
              {varianceMeta.variance_value > 0 ? '+' : varianceMeta.variance_value < 0 ? '−' : ''}
              {rupiah(Math.abs(varianceMeta.variance_value))}
            </strong>
            <small>opname disetujui pada periode</small>
          </div>
          <div className="opn-kpi">
            <span>Opname disetujui</span>
            <strong>{number(varianceMeta.total)}</strong>
            <small>dokumen</small>
          </div>
        </div>
      )}

      <section className="card">
        {tab === 'valuation' && (
          <DataTable rowNumber columns={valuationColumns} data={valuation} loading={loading} emptyText="Belum ada stok." />
        )}
        {tab === 'low' && (
          <DataTable rowNumber columns={lowColumns} data={lowStock} loading={loading} emptyText="Semua stok di atas minimum." />
        )}
        {tab === 'mutations' && (
          <DataTable rowNumber columns={mutationColumns} data={mutations} loading={loading} emptyText="Tidak ada mutasi pada periode ini." />
        )}
        {tab === 'variance' && (
          <DataTable rowNumber columns={varianceColumns} data={varianceRows} loading={loading} emptyText="Belum ada opname disetujui pada periode ini." />
        )}
      </section>
    </>
  )
}
