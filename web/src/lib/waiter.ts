import { deviceRequest } from './posDevice'

export interface WaiterSession {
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

/** Sesi pramusaji: PIN tanpa float / tanpa shift kas. */
export function waiterLogin(
  deviceToken: string,
  payload: { employee_code: string; pin: string },
) {
  return deviceRequest<WaiterSession>('/pos/waiter/session/open', deviceToken, payload)
}
