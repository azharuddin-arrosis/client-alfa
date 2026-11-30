export interface ApiCategory {
  id: number
  name: string
  sort_order: number
  is_active: boolean
  items_count?: number
}

export interface ApiMenuItem {
  id: number
  category_id: number
  category: string | null
  name: string
  description: string | null
  price: number
  promo_type: 'percent' | 'nominal' | null
  promo_value: number | null
  promo_label: string | null
  promo_start: string | null
  promo_end: string | null
  promo_price: number | null
  effective_price: number
  image: string | null
  images?: { id: number; url: string; is_primary: boolean }[]
  is_available: boolean
  is_bestseller: boolean
  branches?: { id: number; code: string; name: string; is_available: boolean }[]
  updated_at?: string
}

export interface PageMeta {
  current_page: number
  per_page: number
  last_page: number
  total: number
}

export interface ApiBranch {
  id: number
  code: string
  name: string
  area: string | null
  timezone: string
  is_active: boolean
}

export interface ApiUser {
  id: number
  name: string
  email: string
  branch_id: number | null
  branch: { id: number; name: string; code?: string } | null
  roles: string[]
  is_active: boolean
  last_login_at: string | null
}

export const IMAGE_OPTIONS = [
  '/products/nasi-goreng.jpg',
  '/products/nasi-ayam-bakar.jpg',
  '/products/nasi-rendang.jpg',
  '/products/nasi-uduk.jpg',
  '/products/mie-goreng.jpg',
  '/products/mie-bakso.jpg',
  '/products/kwetiau.jpg',
  '/products/ayam-geprek.jpg',
  '/products/ayam-penyet.jpg',
  '/products/ayam-bakar-madu.jpg',
  '/products/sate-ayam.jpg',
  '/products/sate-taichan.jpg',
  '/products/es-teh.jpg',
  '/products/es-jeruk.jpg',
  '/products/air-mineral.jpg',
  '/products/lemon-tea.jpg',
  '/products/kopi-susu.jpg',
  '/products/americano.jpg',
  '/products/cappuccino.jpg',
  '/products/pisang-goreng.jpg',
  '/products/es-campur.jpg',
  '/products/klepon.jpg',
]
