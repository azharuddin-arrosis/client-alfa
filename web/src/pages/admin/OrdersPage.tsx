import { useMemo, useState } from 'react'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { ColumnDef, SortingState } from '@tanstack/react-table'
import { DataTable } from '../../components/DataTable'
import { Icon } from '../../components/Icon'
import { Drawer } from '../../components/Drawer'
import { useDebounced } from '../../components/filters'
import type { FilterField, FilterValues } from '../../components/filters'
import { api } from '../../lib/api'
import { rupiah } from '../../lib/format'
import { qk } from '../../lib/queryClient'
import type { AdminOrder, ApiBranch, PageMeta } from '../../lib/menu'

const PER_PAGE = 10

const TYPE_LABEL: Record<string, string> = {
  dine_in: 'Dine-in',
  takeaway: 'Takeaway',
  delivery: 'Delivery',
  drive_thru: 'Drive-thru',
}

const METHOD_LABEL: Record<string, string> = {
  tunai: 'Tunai',
  qris: 'QRIS',
  edc: 'EDC',
  ewallet: 'E-wallet',
}

const STATUS_LABEL: Record<string, string> = {
  open: 'Belum bayar',
  paid: 'Lunas',
  void: 'Void',
}

const dateFromPeriod = (period: string): string | undefined => {
  const now = new Date()
  if (period === 'today') return now.toISOString().slice(0, 10)
  if (period === '7d') {
    const date = new Date(now)
    date.setDate(date.getDate() - 6)
    return date.toISOString().slice(0, 10)
  }
  if (period === '30d') {
    const date = new Date(now)
    date.setDate(date.getDate() - 29)
    return date.toISOString().slice(0, 10)
  }

  return undefined
}

export function OrdersPage() {
  const queryClient = useQueryClient()
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(PER_PAGE)
  const [sorting, setSorting] = useState<SortingState>([{ id: 'id', desc: true }])
  const [query, setQuery] = useState('')
  const [filters, setFilters] = useState<FilterValues>({})
  const [detail, setDetail] = useState<AdminOrder | null>(null)
  const [voidTarget, setVoidTarget] = useState<AdminOrder | null>(null)
  const [voidReason, setVoidReason] = useState('')
  const [voidPin, setVoidPin] = useState('')
  const [voidError, setVoidError] = useState<string | null>(null)

  const debouncedQuery = useDebounced(query, 350)
  const sortParam = sorting[0] ?? { id: 'id', desc: true }

  const ordersQuery = useQuery({
    queryKey: [
      ...qk.orders,
      page,
      pageSize,
      debouncedQuery,
      filters.status ?? '',
      filters.method ?? '',
      filters.type ?? '',
      filters.branch ?? '',
      filters.period ?? '',
      sortParam.id,
      sortParam.desc ? 'desc' : 'asc',
    ],
    queryFn: () =>
      api.pos.orders({
        page,
        perPage: pageSize,
        q: debouncedQuery.trim() || undefined,
        status: filters.status || undefined,
        method: filters.method || undefined,
        type: filters.type || undefined,
        branchId: filters.branch ? Number(filters.branch) : undefined,
        dateFrom: dateFromPeriod(filters.period),
        sort: sortParam.id,
        direction: sortParam.desc ? 'desc' : 'asc',
      }),
    placeholderData: keepPreviousData,
  })

  const branchesQuery = useQuery({
    queryKey: [...qk.branches],
    queryFn: () => api.branches.list(),
    staleTime: 5 * 60_000,
  })

  const orders = (ordersQuery.data?.data ?? []) as AdminOrder[]
  const meta = (ordersQuery.data?.meta ?? null) as PageMeta | null
  const branches = (branchesQuery.data?.data ?? []) as ApiBranch[]
  const loading = ordersQuery.isPending || ordersQuery.isFetching
  const error = ordersQuery.error instanceof Error ? ordersQuery.error.message : null

  const voidMutation = useMutation({
    mutationFn: (vars: { id: number; reason: string; pin: string }) =>
      api.pos.voidOrder(vars.id, vars.reason, vars.pin),
    onSuccess: () => {
      setVoidTarget(null)
      setVoidReason('')
      setVoidPin('')
      void queryClient.invalidateQueries({ queryKey: qk.orders })
      void queryClient.invalidateQueries({ queryKey: qk.dashboard })
    },
  })

  const voidBusy = voidMutation.isPending

  const filterFields = useMemo<FilterField[]>(
    () => [
      {
        kind: 'select',
        key: 'period',
        label: 'Periode',
        placeholder: 'Semua waktu',
        options: [
          { value: 'today', label: 'Hari ini' },
          { value: '7d', label: '7 hari terakhir' },
          { value: '30d', label: '30 hari terakhir' },
        ],
      },
      {
        kind: 'select',
        key: 'branch',
        label: 'Cabang',
        placeholder: 'Semua cabang',
        options: branches.map((branch) => ({
          value: String(branch.id),
          label: `${branch.code} · ${branch.name}`,
        })),
      },
      {
        kind: 'select',
        key: 'status',
        label: 'Status',
        placeholder: 'Semua status',
        options: [
          { value: 'paid', label: 'Lunas' },
          { value: 'open', label: 'Belum bayar' },
          { value: 'void', label: 'Void' },
        ],
      },
      {
        kind: 'select',
        key: 'method',
        label: 'Metode bayar',
        placeholder: 'Semua metode',
        options: Object.entries(METHOD_LABEL).map(([value, label]) => ({ value, label })),
      },
      {
        kind: 'select',
        key: 'type',
        label: 'Tipe pesanan',
        placeholder: 'Semua tipe',
        options: Object.entries(TYPE_LABEL).map(([value, label]) => ({ value, label })),
      },
    ],
    [branches],
  )

  const submitVoid = async () => {
    if (!voidTarget) return
    setVoidError(null)

    try {
      await voidMutation.mutateAsync({
        id: voidTarget.id,
        reason: voidReason.trim() || 'Void oleh admin',
        pin: voidPin,
      })
    } catch (cause) {
      setVoidError(cause instanceof Error ? cause.message : 'Gagal membatalkan transaksi.')
    }
  }

  const branchName = (id: number) =>
    branches.find((branch) => branch.id === id)?.code ?? `#${id}`

  const columns = useMemo<ColumnDef<AdminOrder, unknown>[]>(
    () => [
      {
        accessorKey: 'code',
        header: 'Kode',
        cell: ({ row }) => (
          <div className="branch-cell">
            <button type="button" className="strong dt-link link-button" onClick={() => setDetail(row.original)}>
              {row.original.code}
            </button>
            <small>
              {row.original.created_at
                ? new Date(row.original.created_at).toLocaleString('id-ID', {
                    day: '2-digit',
                    month: 'short',
                    hour: '2-digit',
                    minute: '2-digit',
                  })
                : '—'}
            </small>
          </div>
        ),
      },
      {
        id: 'branch',
        header: 'Cabang',
        enableSorting: false,
        cell: ({ row }) => <span className="chip chip-muted">{branchName(row.original.branch_id)}</span>,
      },
      {
        id: 'type',
        header: 'Tipe',
        enableSorting: false,
        cell: ({ row }) => (
          <div className="branch-cell">
            <span>{TYPE_LABEL[row.original.type] ?? row.original.type}</span>
            {row.original.table && <small>Meja {row.original.table}</small>}
          </div>
        ),
      },
      {
        id: 'cashier',
        header: 'Kasir',
        enableSorting: false,
        cell: ({ row }) => row.original.cashier ?? '—',
      },
      {
        id: 'method',
        header: 'Bayar',
        enableSorting: false,
        cell: ({ row }) =>
          row.original.methods.length > 0 ? (
            <div className="dt-branches">
              {row.original.methods.map((method) => (
                <span className="chip chip-muted" key={method}>
                  {METHOD_LABEL[method] ?? method}
                </span>
              ))}
            </div>
          ) : (
            <span style={{ color: 'var(--muted)' }}>—</span>
          ),
      },
      {
        id: 'discount',
        header: 'Diskon',
        enableSorting: false,
        cell: ({ row }) => {
          const total =
            row.original.discount_total +
            row.original.voucher_discount +
            row.original.manual_discount

          if (total <= 0) return <span style={{ color: 'var(--muted)' }}>—</span>

          return (
            <div className="dt-discount">
              <span className="pill ok">−{rupiah(total)}</span>
              {row.original.voucher_code && <small>Voucher {row.original.voucher_code}</small>}
              {row.original.manual_discount > 0 && <small>Potongan langsung</small>}
            </div>
          )
        },
      },
      {
        accessorKey: 'grand_total',
        header: 'Total',
        cell: ({ row }) => <div className="dt-price"><strong>{rupiah(row.original.grand_total)}</strong></div>,
      },
      {
        id: 'status',
        header: 'Status',
        enableSorting: false,
        cell: ({ row }) => (
          <span
            className={`pill ${
              row.original.status === 'paid' ? 'ok' : row.original.status === 'void' ? 'danger' : 'warn'
            }`}
          >
            {STATUS_LABEL[row.original.status] ?? row.original.status}
          </span>
        ),
      },
      {
        id: 'actions',
        header: '',
        enableSorting: false,
        cell: ({ row }) => (
          <div className="dt-icon-actions">
            <button
              type="button"
              className="icon-btn icon-btn-light"
              title="Lihat detail"
              aria-label={`Detail ${row.original.code}`}
              onClick={() => setDetail(row.original)}
            >
              <Icon name="receipt" size={16} />
            </button>
            {row.original.status !== 'void' && (
              <button
                type="button"
                className="icon-btn icon-btn-light is-danger"
                title="Void transaksi (butuh PIN manager)"
                aria-label={`Void ${row.original.code}`}
                onClick={() => {
                  setVoidTarget(row.original)
                  setVoidReason('')
                  setVoidPin('')
                  setVoidError(null)
                }}
              >
                <Icon name="close" size={16} />
              </button>
            )}
          </div>
        ),
      },
    ],
    [branches],
  )

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Transaksi</h1>
          <p>Semua pesanan dari POS: status, metode bayar, dan rincian item.</p>
        </div>
      </div>


      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

        <DataTable        query={query}
        onQueryChange={(value) => {
          setQuery(value)
          setPage(1)
        }}
        placeholder="Cari kode transaksi…"
        fields={filterFields}
        filters={filters}
        onApplyFilters={(values) => {
          setFilters(values)
          setPage(1)
        }}
          rowNumber
          columns={columns}
          data={orders}
          loading={loading}
          sorting={sorting}
          onSortingChange={(next) => {
            setSorting(next)
            setPage(1)
          }}
          pageSize={pageSize}
          onPageSizeChange={(size) => {
            setPageSize(size)
            setPage(1)
          }}
          page={
            meta
              ? {
                  current: meta.current_page,
                  last: meta.last_page,
                  total: meta.total,
                  perPage: meta.per_page,
                }
              : undefined
          }
          onPageChange={setPage}
          emptyText="Belum ada transaksi pada filter ini."
        />

      {voidTarget && (
        <Drawer
          title={`Void ${voidTarget.code}?`}
          subtitle="Transaksi tetap tersimpan untuk audit. Butuh PIN manager (branch manager / owner)."
          onClose={() => setVoidTarget(null)}
        >
          {voidError && (
            <p className="form-error" role="alert">
              {voidError}
            </p>
          )}

          <div className="field">
            <label htmlFor="void-reason">Alasan void</label>
            <input
              id="void-reason"
              value={voidReason}
              onChange={(event) => setVoidReason(event.target.value)}
              placeholder="Contoh: pelanggan batal"
            />
          </div>

          <div className="field">
            <label htmlFor="void-pin">PIN manager</label>
            <input
              id="void-pin"
              type="password"
              inputMode="numeric"
              value={voidPin}
              onChange={(event) => setVoidPin(event.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="4–6 angka"
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 14 }}>
            <button type="button" className="btn-ghost" onClick={() => setVoidTarget(null)}>
              Batal
            </button>
            <button
              type="button"
              className="btn-danger"
              disabled={voidBusy || voidPin.length < 4}
              onClick={submitVoid}
            >
              {voidBusy ? 'Memproses…' : 'Void transaksi'}
            </button>
          </div>
        </Drawer>
      )}

      {detail && (
        <Drawer
          title={`Transaksi ${detail.code}`}
          subtitle={`${TYPE_LABEL[detail.type] ?? detail.type}${
            detail.table ? ` · Meja ${detail.table}` : ''
          } · ${detail.cashier ?? 'Kasir'}`}
          onClose={() => setDetail(null)}
          size="lg"
        >
          <div className="order-detail receipt-sheet">
            <div className="order-lines">
              {detail.items.map((item) => (
                <div className="order-line" key={item.id}>
                  <span className="order-qty">{item.qty}×</span>
                  <span className="order-name">
                    {item.name}
                    {item.note && <small>{item.note}</small>}
                  </span>
                  <span className="order-amount">{rupiah(item.line_total)}</span>
                </div>
              ))}
            </div>

            <div className="order-totals">
              <div className="shift-row">
                <span>Subtotal</span>
                <strong>{rupiah(detail.subtotal)}</strong>
              </div>
              {detail.discount_total > 0 && (
                <div className="shift-row">
                  <span>Diskon promo</span>
                  <strong>−{rupiah(detail.discount_total)}</strong>
                </div>
              )}
              {detail.voucher_discount > 0 && (
                <div className="shift-row">
                  <span>Voucher {detail.voucher_code}</span>
                  <strong>−{rupiah(detail.voucher_discount)}</strong>
                </div>
              )}
              {detail.manual_discount > 0 && (
                <div className="shift-row">
                  <span>Potongan langsung{detail.manual_discount_reason ? ` · ${detail.manual_discount_reason}` : ''}</span>
                  <strong>−{rupiah(detail.manual_discount)}</strong>
                </div>
              )}
              <div className="shift-row">
                <span>Service</span>
                <strong>{rupiah(detail.service_total)}</strong>
              </div>
              <div className="shift-row">
                <span>Pajak</span>
                <strong>{rupiah(detail.tax_total)}</strong>
              </div>
              {detail.rounding_total !== 0 && (
                <div className="shift-row">
                  <span>Pembulatan</span>
                  <strong>
                    {detail.rounding_total > 0 ? '+' : '−'}
                    {rupiah(Math.abs(detail.rounding_total))}
                  </strong>
                </div>
              )}
              <div className="shift-row highlight">
                <span>Total</span>
                <strong>{rupiah(detail.grand_total)}</strong>
              </div>
              {detail.payments.map((payment) => (
                <div className="shift-row" key={payment.id}>
                  <span>Dibayar · {METHOD_LABEL[payment.method] ?? payment.method}</span>
                  <strong>{rupiah(payment.amount)}</strong>
                </div>
              ))}
              {detail.payments.some((payment) => payment.change_amount > 0) && (
                <div className="shift-row">
                  <span>Kembalian</span>
                  <strong>
                    {rupiah(
                      detail.payments.reduce((sum, payment) => sum + payment.change_amount, 0),
                    )}
                  </strong>
                </div>
              )}
            </div>

            <div className="no-print" style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 16 }}>
              <button type="button" className="btn-ghost" onClick={() => setDetail(null)}>
                Tutup
              </button>
              <button type="button" className="btn-primary" onClick={() => window.print()}>
                Cetak nota
              </button>
            </div>
          </div>
        </Drawer>
      )}
    </>
  )
}
