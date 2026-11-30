import { useEffect, useState } from 'react'
import QR from 'qrcode'

interface QrCodeProps {
  value: string
  size?: number
  className?: string
  alt?: string
}

/** QR code lokal (tanpa layanan eksternal) — dipakai untuk link pesanan per meja. */
export function QrCode({ value, size = 132, className, alt = 'QR code' }: QrCodeProps) {
  const [src, setSrc] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false

    QR.toDataURL(value, { width: size * 2, margin: 1, color: { dark: '#1b2430', light: '#ffffff' } })
      .then((url) => {
        if (!cancelled) setSrc(url)
      })
      .catch(() => {
        if (!cancelled) setSrc(null)
      })

    return () => {
      cancelled = true
    }
  }, [value, size])

  if (!src) {
    return <div className={className} style={{ width: size, height: size, background: '#f1f3f6', borderRadius: 8 }} />
  }

  return (
    <img
      className={className}
      src={src}
      width={size}
      height={size}
      alt={`${alt}: ${value}`}
      style={{ borderRadius: 8, background: '#fff' }}
    />
  )
}
