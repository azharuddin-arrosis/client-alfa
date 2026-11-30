import { useEffect, useRef, useState } from 'react'
import { useIsFetching } from '@tanstack/react-query'

/**
 * Menahan splash dari index.html sampai React terpasang DAN query awal selesai.
 * - Minimal 400 ms (diatur script splash) agar tidak berkedip.
 * - Jika > 8 detik masih memuat, tampilkan opsi "Muat ulang".
 */
export function BootSplashGate() {
  const fetching = useIsFetching()
  const slowShown = useRef(false)
  const [mountedEnough, setMountedEnough] = useState(false)

  // Beri waktu query awal terdaftar sebelum memutuskan splash boleh hilang.
  useEffect(() => {
    const timer = setTimeout(() => setMountedEnough(true), 600)
    return () => clearTimeout(timer)
  }, [])

  useEffect(() => {
    const timer = setTimeout(() => {
      if (slowShown.current) return
      slowShown.current = true
      window.__bootSplashSlow?.()
    }, 8000)

    return () => clearTimeout(timer)
  }, [])

  useEffect(() => {
    if (!mountedEnough || fetching > 0) return
    // Tunggu satu frame supaya paint pertama React sudah terjadi.
    const frame = requestAnimationFrame(() => window.__hideBootSplash?.())
    return () => cancelAnimationFrame(frame)
  }, [fetching, mountedEnough])

  return null
}
