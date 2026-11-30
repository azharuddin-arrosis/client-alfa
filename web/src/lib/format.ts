const idr = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
})

const plain = new Intl.NumberFormat('id-ID')

export const rupiah = (value: number) => idr.format(value)
export const number = (value: number) => plain.format(value)

export const growth = (value: number) =>
  `${value > 0 ? '+' : ''}${value.toFixed(1).replace('.', ',')}%`

export const clock = (date: Date = new Date()) =>
  date.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })

export const longDate = (date: Date = new Date()) =>
  date.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })
