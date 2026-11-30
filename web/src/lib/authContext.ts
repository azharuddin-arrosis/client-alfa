import { createContext, useContext } from 'react'
import type { User } from './types'

export interface AuthValue {
  user: User | null
  token: string | null
  ready: boolean
  demo: boolean
  login: (email: string, password: string) => Promise<User>
  logout: () => Promise<void>
}

export const AuthContext = createContext<AuthValue | null>(null)

export function useAuth(): AuthValue {
  const value = useContext(AuthContext)
  if (!value) throw new Error('useAuth harus dipakai di dalam AuthProvider.')
  return value
}
