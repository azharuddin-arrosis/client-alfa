import { useCallback } from 'react'
import { useAuth } from './authContext'

/**
 * Cek permission user saat ini.
 * `can()` tanpa argumen = selalu true (menu publik untuk admin).
 */
export function useCan(): (permission?: string) => boolean {
  const { user } = useAuth()
  return useCallback(
    (permission?: string) => !permission || (user?.permissions.includes(permission) ?? false),
    [user],
  )
}
