/** Ekspor tabel ke CSV (UTF-8 + BOM agar Excel membaca karakter Indonesia). */
export interface CsvColumn<T> {
  header: string
  value: (row: T) => string | number | null | undefined
}

const escape = (value: string | number | null | undefined): string => {
  const text = value === null || value === undefined ? '' : String(value)
  return /[",\n;]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

export function toCsv<T>(columns: CsvColumn<T>[], rows: T[]): string {
  const head = columns.map((column) => escape(column.header)).join(';')
  const body = rows.map((row) => columns.map((column) => escape(column.value(row))).join(';'))
  return [head, ...body].join('\r\n')
}

export function downloadCsv<T>(filename: string, columns: CsvColumn<T>[], rows: T[]): void {
  const csv = toCsv(columns, rows)
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename.endsWith('.csv') ? filename : `${filename}.csv`
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

/** Nama file ekspor aman: `laporan-penjualan-2026-11-30.csv`. */
export function csvFilename(prefix: string): string {
  return `${prefix}-${new Date().toISOString().slice(0, 10)}.csv`
}

/**
 * Export "Excel" tanpa dependency: HTML table dengan mime Excel.
 * Excel/Google Sheets membukanya sebagai spreadsheet (format .xls).
 */
export function downloadExcel<T>(
  filename: string,
  columns: CsvColumn<T>[],
  rows: T[],
): void {
  const escapeHtml = (value: string | number | null | undefined): string =>
    String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')

  const head = columns.map((column) => `<th>${escapeHtml(column.header)}</th>`).join('')
  const body = rows
    .map(
      (row) =>
        `<tr>${columns.map((column) => `<td>${escapeHtml(column.value(row))}</td>`).join('')}</tr>`,
    )
    .join('')

  const html = `<!doctype html><html><head><meta charset="utf-8" /></head><body>
<table border="1"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>
</body></html>`

  const blob = new Blob(['\uFEFF' + html], { type: 'application/vnd.ms-excel;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  const name = filename.replace(/\.(csv|xls|xlsx)$/i, '')
  link.href = url
  link.download = `${name}.xls`
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}
