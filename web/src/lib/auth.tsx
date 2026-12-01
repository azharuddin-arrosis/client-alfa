import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { api, ApiError } from './api'
import { AuthContext } from './authContext'
import type { AuthValue } from './authContext'
import { mockLogin } from './mock'
import { queryClient } from './queryClient'
import { clearAllSessions, clearSession, setActiveSurface, getSession, saveSession } from './tokenStore'
import type { AuthSurface } from './tokenStore'
import type { AuthSession, User } from './types'

const FORCE_MOCK = import.meta.env.VITE_USE_MOCK === 'true'

interface State {
  user: User | null
  token: string | null
  ready: boolean
  demo: boolean
}

const EMPTY: State = { user: null, token: null, ready: false, demo: false }

export function AuthProvider({
  children,
  surface = 'admin',
}: {
  children: ReactNode
  surface?: AuthSurface
}) {
  const [state, setState] = useState<State>(EMPTY)

  useEffect(() => {
    let cancelled = false

    getSession(surface).then(async (session) => {
      if (cancelled) return
      if (!session) {
        setState({ ...EMPTY, ready: true })
        return
      }
      if (session.token.startsWith('mock-')) {
        setState({ user: session.user, token: session.token, ready: true, demo: true })
        return
      }
      try {
        const user = await api.me(session.token)
        if (!cancelled) {
          setState({ user, token: session.token, ready: true, demo: false })
        }
      } catch (cause) {
        // Admin: strict — kegagalan validasi apa pun (401 / 5xx / jaringan) = logout.
        // POS/waiter/KDS: toleran offline — token hanya dibuang bila ditolak server (401/403);
        // gangguan jaringan/5xx tetap memakai sesi lokal agar kasir bisa lanjut.
        const status = cause instanceof ApiError ? cause.status : 0
        const offlineTolerant = surface !== 'admin' && (status === 0 || status >= 500)

        if (offlineTolerant) {
          if (!cancelled) {
            setState({ user: session.user, token: session.token, ready: true, demo: false })
          }
          return
        }

        await clearSession(surface)
        if (!cancelled) setState({ ...EMPTY, ready: true })
      }
    })

    return () => {
      cancelled = true
    }
  }, [surface])

  const login = useCallback(async (email: string, password: string): Promise<User> => {
    const apply = async (session: AuthSession, demo: boolean) => {
      await saveSession(session, surface)
      setState({ user: session.user, token: session.token, ready: true, demo })
      return session.user
    }

    if (FORCE_MOCK) {
      return apply(mockLogin(email, password), true)
    }

    try {
      return await apply(await api.login(email, password), false)
    } catch (error) {
      const reachable = error instanceof ApiError && error.status >= 400 && error.status < 500
      if (reachable) throw error
      // Backend belum tersedia: jatuh ke mode demo agar UI tetap bisa dievaluasi.
      return apply(mockLogin(email, password), true)
    }
  }, [surface])

  useEffect(() => {
    setActiveSurface(surface)
  }, [surface])

  const logout = useCallback(async () => {
    const token = state.token
    if (token && !token.startsWith('mock-')) {
      await api.logout(token).catch(() => undefined)
    }
    // Logout selalu membersihkan semua surface (admin/POS/waiter/KDS).
    // Logout dari surface mana pun membersihkan semua sesi surface.
    await clearAllSessions()
    // Jangan biarkan cache data user sebelumnya terbaca sesi berikutnya.
    queryClient.clear()
    setState({ ...EMPTY, ready: true })
  }, [state.token, surface])

  const value = useMemo<AuthValue>(
    () => ({
      user: state.user,
      token: state.token,
      ready: state.ready,
      demo: state.demo,
      login,
      logout,
    }),
    [state, login, logout],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
