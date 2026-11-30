import { deviceRequest } from './posDevice'

export interface KdsSession {
  token: string
  user: {
    id: number
    name: string
    employee_code: string | null
    branch_id: number
    branch: string | null
    roles: string[]
    permissions: string[]
  }
}

/** Sesi layar dapur: PIN tanpa float, token ability `kds`. */
export function kdsLogin(deviceToken: string, payload: { employee_code: string; pin: string }) {
  return deviceRequest<KdsSession>('/pos/kds/session/open', deviceToken, payload)
}
