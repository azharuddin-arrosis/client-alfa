export type Role =
  | 'owner'
  | 'area_manager'
  | 'branch_manager'
  | 'kasir'
  | 'waiter'
  | 'kitchen'
  | 'gudang'
  | 'purchasing'
  | 'finance'

export interface BranchLite {
  id: number
  code?: string
  name: string
  area?: string
}

export interface User {
  id: number
  name: string
  email: string
  branch_id: number | null
  branch: BranchLite | string | null
  roles: Role[]
  permissions: string[]
}

export interface AuthSession {
  token: string
  user: User
}

export interface Branch {
  id: number
  name: string
  city: string
  area: string
  manager: string
  phone: string
  salesToday: number
  salesMTD: number
  targetMTD: number
  transactions: number
  growth: number
  status: 'buka' | 'tutup'
}

export interface UserRow {
  id: number
  name: string
  email: string
  role: Role
  branch: string
  status: 'aktif' | 'nonaktif'
  lastActive: string
}

export interface Product {
  id: number
  name: string
  category: string
  price: number
  image: string
  bestseller?: boolean
  available: boolean
}

export interface CartLine {
  productId: number
  name: string
  price: number
  qty: number
  note: string
}
