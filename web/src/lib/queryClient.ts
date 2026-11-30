import { QueryClient } from '@tanstack/react-query'

/**
 * Cache data server global (TanStack Query).
 * - staleTime 30 detik: pindah halaman tidak langsung fetch ulang.
 * - retry 1x: jangan memperlambat UI saat backend mati.
 * - refetchOnWindowFocus off: POS/admin sering berpindah tab.
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 5 * 60_000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
    mutations: {
      retry: 0,
    },
  },
})

/** Key standar supaya invalidasi konsisten antar halaman. */
export const qk = {
  dashboard: ['dashboard'] as const,
  orders: ['orders'] as const,
  branches: ['branches'] as const,
  menu: ['menu'] as const,
}
