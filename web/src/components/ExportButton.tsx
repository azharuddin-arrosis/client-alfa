import { downloadCsv, csvFilename } from '../lib/csv'
import type { CsvColumn } from '../lib/csv'
import { Icon } from './Icon'

interface ExportButtonProps<T> {
  /** Judul/nama file, mis. "laporan-penjualan". */
  filename: string
  columns: CsvColumn<T>[]
  rows: T[]
  label?: string
  disabled?: boolean
}

/** Tombol ekspor CSV; dipakai semua halaman laporan & dashboard. */
export function ExportButton<T>({
  filename,
  columns,
  rows,
  label = 'Ekspor CSV',
  disabled,
}: ExportButtonProps<T>) {
  return (
    <button
      type="button"
      className="btn-ghost btn-sm"
      disabled={disabled || rows.length === 0}
      onClick={() => downloadCsv(csvFilename(filename), columns, rows)}
      title={rows.length === 0 ? 'Belum ada data untuk diekspor' : label}
    >
      <Icon name="receipt" size={14} /> {label}
    </button>
  )
}
