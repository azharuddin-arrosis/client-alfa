import type { AuthSession, Branch, Product, Role, User, UserRow } from './types'

export const DEMO_PASSWORD = 'password'

// Akun demo = akun hasil seeder backend (database/seeders/DemoDataSeeder.php).
const demoUsers: Record<string, User> = {
  'owner@resto.test': {
    id: 1,
    name: 'Owner Demo',
    email: 'owner@resto.test',
    branch_id: null,
    branch: null,
    roles: ['owner'],
    permissions: ['*'],
  },
  'manager.jakarta@resto.test': {
    id: 2,
    name: 'Branch Manager Jakarta',
    email: 'manager.jakarta@resto.test',
    branch_id: 1,
    branch: { id: 1, code: 'CBG-01', name: 'Resto Jakarta Pusat', area: 'Jakarta' },
    roles: ['branch_manager'],
    permissions: ['branch.read', 'report.read', 'order.read', 'user.manage', 'inventory.read'],
  },
  'kasir@resto.test': {
    id: 3,
    name: 'Kasir Jakarta',
    email: 'kasir@resto.test',
    branch_id: 1,
    branch: { id: 1, code: 'CBG-01', name: 'Resto Jakarta Pusat', area: 'Jakarta' },
    roles: ['kasir'],
    permissions: ['order.create', 'order.read', 'payment.process', 'shift.open', 'shift.close'],
  },
}

export function mockLogin(email: string, password: string): AuthSession {
  const user = demoUsers[email.trim().toLowerCase()]
  if (!user || password !== DEMO_PASSWORD) {
    throw new Error('Akun demo tidak cocok. Gunakan salah satu akun demo di bawah.')
  }
  return { token: `mock-${user.id}-${Date.now()}`, user }
}

export const demoAccounts = [
  { label: 'Owner', email: 'owner@resto.test', password: DEMO_PASSWORD },
  { label: 'Branch Manager', email: 'manager.jakarta@resto.test', password: DEMO_PASSWORD },
  { label: 'Kasir', email: 'kasir@resto.test', password: DEMO_PASSWORD },
]

export const branches: Branch[] = [
  {
    id: 1,
    name: 'Cabang Sudirman',
    city: 'Jakarta',
    area: 'Jabodetabek',
    manager: 'Rina Kartika',
    phone: '021-5210-441',
    salesToday: 86_450_000,
    salesMTD: 1_842_300_000,
    targetMTD: 2_100_000_000,
    transactions: 412,
    growth: 12.4,
    status: 'buka',
  },
  {
    id: 2,
    name: 'Cabang Dago',
    city: 'Bandung',
    area: 'Jawa Barat',
    manager: 'Bagas Prasetyo',
    phone: '022-2503-118',
    salesToday: 54_200_000,
    salesMTD: 1_215_750_000,
    targetMTD: 1_400_000_000,
    transactions: 287,
    growth: 6.8,
    status: 'buka',
  },
  {
    id: 3,
    name: 'Cabang Gubeng',
    city: 'Surabaya',
    area: 'Jawa Timur',
    manager: 'Sinta Maharani',
    phone: '031-5028-774',
    salesToday: 61_780_000,
    salesMTD: 1_402_900_000,
    targetMTD: 1_500_000_000,
    transactions: 318,
    growth: 9.1,
    status: 'buka',
  },
  {
    id: 4,
    name: 'Cabang Malioboro',
    city: 'Yogyakarta',
    area: 'Jawa Tengah & DIY',
    manager: 'Yoga Saputra',
    phone: '0274-586-220',
    salesToday: 47_350_000,
    salesMTD: 1_088_400_000,
    targetMTD: 1_200_000_000,
    transactions: 264,
    growth: -2.3,
    status: 'buka',
  },
  {
    id: 5,
    name: 'Cabang Pandanaran',
    city: 'Semarang',
    area: 'Jawa Tengah & DIY',
    manager: 'Dewi Anggraini',
    phone: '024-8441-903',
    salesToday: 38_900_000,
    salesMTD: 964_150_000,
    targetMTD: 1_100_000_000,
    transactions: 221,
    growth: 4.5,
    status: 'tutup',
  },
  {
    id: 6,
    name: 'Cabang Seminyak',
    city: 'Denpasar',
    area: 'Bali & Nusra',
    manager: 'Arya Wibawa',
    phone: '0361-731-882',
    salesToday: 72_640_000,
    salesMTD: 1_598_250_000,
    targetMTD: 1_650_000_000,
    transactions: 356,
    growth: 15.2,
    status: 'buka',
  },
]

export const groupSummary = {
  revenueToday: branches.reduce((sum, branch) => sum + branch.salesToday, 0),
  revenueMTD: branches.reduce((sum, branch) => sum + branch.salesMTD, 0),
  targetMTD: branches.reduce((sum, branch) => sum + branch.targetMTD, 0),
  transactions: branches.reduce((sum, branch) => sum + branch.transactions, 0),
  grossProfitMTD: 3_098_700_000,
  grossMargin: 38.2,
  revenueGrowth: 8.7,
  transactionGrowth: 5.2,
  aovGrowth: 3.1,
}

export const alerts = [
  {
    id: 'po',
    title: 'Persetujuan PO',
    detail: '3 dokumen menunggu persetujuan',
    amount: 42_850_000,
    tone: 'warn' as const,
  },
  {
    id: 'opname',
    title: 'Selisih opname',
    detail: '2 gudang dengan selisih di atas batas',
    amount: 1_240_000,
    tone: 'danger' as const,
  },
  {
    id: 'stock',
    title: 'Stok kritis',
    detail: '7 item di bawah stok minimum',
    amount: 0,
    tone: 'neutral' as const,
  },
]

export const users: UserRow[] = [
  { id: 1, name: 'Arif Nugroho', email: 'arif@resto.id', role: 'owner', branch: 'Semua cabang', status: 'aktif', lastActive: 'Hari ini, 09.12' },
  { id: 2, name: 'Maya Sari', email: 'maya@resto.id', role: 'area_manager', branch: 'Jabodetabek', status: 'aktif', lastActive: 'Hari ini, 08.45' },
  { id: 3, name: 'Rina Kartika', email: 'rina@resto.id', role: 'branch_manager', branch: 'Cabang Sudirman', status: 'aktif', lastActive: 'Hari ini, 08.02' },
  { id: 4, name: 'Andi Pratama', email: 'andi@resto.id', role: 'kasir', branch: 'Cabang Sudirman', status: 'aktif', lastActive: 'Hari ini, 08.00' },
  { id: 5, name: 'Sinta Maharani', email: 'sinta@resto.id', role: 'branch_manager', branch: 'Cabang Gubeng', status: 'aktif', lastActive: 'Hari ini, 07.58' },
  { id: 6, name: 'Bagas Prasetyo', email: 'bagas@resto.id', role: 'branch_manager', branch: 'Cabang Dago', status: 'aktif', lastActive: 'Kemarin, 21.30' },
  { id: 7, name: 'Yoga Saputra', email: 'yoga@resto.id', role: 'branch_manager', branch: 'Cabang Malioboro', status: 'aktif', lastActive: 'Kemarin, 20.15' },
  { id: 8, name: 'Dewi Lestari', email: 'dewi@resto.id', role: 'finance', branch: 'Kantor Pusat', status: 'aktif', lastActive: 'Hari ini, 07.40' },
  { id: 9, name: 'Arya Wibawa', email: 'arya@resto.id', role: 'branch_manager', branch: 'Cabang Seminyak', status: 'aktif', lastActive: 'Hari ini, 08.20' },
  { id: 10, name: 'Rizky Hidayat', email: 'rizky@resto.id', role: 'purchasing', branch: 'Kantor Pusat', status: 'aktif', lastActive: 'Kemarin, 17.05' },
  { id: 11, name: 'Nurul Aini', email: 'nurul@resto.id', role: 'gudang', branch: 'Cabang Sudirman', status: 'aktif', lastActive: 'Hari ini, 06.55' },
  { id: 12, name: 'Fajar Ramadhan', email: 'fajar@resto.id', role: 'waiter', branch: 'Cabang Sudirman', status: 'nonaktif', lastActive: '12 Nov 2026' },
  { id: 13, name: 'Bayu Setiawan', email: 'bayu@resto.id', role: 'kitchen', branch: 'Cabang Gubeng', status: 'aktif', lastActive: 'Hari ini, 08.10' },
]

export const roleLabels: Record<Role, string> = {
  owner: 'Owner',
  area_manager: 'Area Manager',
  branch_manager: 'Branch Manager',
  kasir: 'Kasir',
  waiter: 'Waiter',
  kitchen: 'Kitchen',
  gudang: 'Gudang',
  purchasing: 'Purchasing',
  finance: 'Finance',
}

export const products: Product[] = [
  { id: 1, image: '/products/nasi-goreng.jpg', name: 'Nasi Goreng Kampung', category: 'Nasi', price: 42_000, bestseller: true, available: true },
  { id: 2, image: '/products/nasi-ayam-bakar.jpg', name: 'Nasi Ayam Bakar', category: 'Nasi', price: 48_000, available: true },
  { id: 3, image: '/products/nasi-rendang.jpg', name: 'Nasi Rendang Sapi', category: 'Nasi', price: 55_000, bestseller: true, available: true },
  { id: 4, image: '/products/nasi-uduk.jpg', name: 'Nasi Uduk Komplit', category: 'Nasi', price: 45_000, available: true },
  { id: 5, image: '/products/mie-goreng.jpg', name: 'Mie Goreng Jawa', category: 'Mie', price: 38_000, available: true },
  { id: 6, image: '/products/mie-bakso.jpg', name: 'Mie Kuah Bakso', category: 'Mie', price: 40_000, available: true },
  { id: 7, image: '/products/kwetiau.jpg', name: 'Kwetiau Siram', category: 'Mie', price: 45_000, available: false },
  { id: 8, image: '/products/ayam-geprek.jpg', name: 'Ayam Geprek Sambal Ijo', category: 'Ayam', price: 35_000, bestseller: true, available: true },
  { id: 9, image: '/products/ayam-penyet.jpg', name: 'Ayam Penyet', category: 'Ayam', price: 38_000, available: true },
  { id: 10, image: '/products/ayam-bakar-madu.jpg', name: 'Ayam Bakar Madu', category: 'Ayam', price: 45_000, available: true },
  { id: 11, image: '/products/sate-ayam.jpg', name: 'Sate Ayam Madura', category: 'Sate', price: 42_000, available: true },
  { id: 12, image: '/products/sate-taichan.jpg', name: 'Sate Taichan', category: 'Sate', price: 38_000, available: true },
  { id: 13, image: '/products/es-teh.jpg', name: 'Es Teh Manis', category: 'Minuman', price: 10_000, available: true },
  { id: 14, image: '/products/es-jeruk.jpg', name: 'Es Jeruk', category: 'Minuman', price: 14_000, available: true },
  { id: 15, image: '/products/air-mineral.jpg', name: 'Air Mineral', category: 'Minuman', price: 8_000, available: true },
  { id: 16, image: '/products/lemon-tea.jpg', name: 'Lemon Tea', category: 'Minuman', price: 18_000, available: true },
  { id: 17, image: '/products/kopi-susu.jpg', name: 'Kopi Susu Gula Aren', category: 'Kopi', price: 26_000, bestseller: true, available: true },
  { id: 18, image: '/products/americano.jpg', name: 'Americano', category: 'Kopi', price: 22_000, available: true },
  { id: 19, image: '/products/cappuccino.jpg', name: 'Cappuccino', category: 'Kopi', price: 28_000, available: true },
  { id: 20, image: '/products/pisang-goreng.jpg', name: 'Pisang Goreng Keju', category: 'Dessert', price: 24_000, available: true },
  { id: 21, image: '/products/es-campur.jpg', name: 'Es Campur', category: 'Dessert', price: 25_000, available: true },
  { id: 22, image: '/products/klepon.jpg', name: 'Klepon', category: 'Dessert', price: 18_000, available: true },
  { id: 23, image: '/products/nasi-ayam-bakar.jpg', name: 'Paket Hemat Nasi + Ayam + Teh', category: 'Paket', price: 55_000, available: true },
  { id: 24, image: '/products/nasi-rendang.jpg', name: 'Paket Keluarga', category: 'Paket', price: 185_000, available: true },
]

export const productCategories = [
  'Semua',
  ...Array.from(new Set(products.map((product) => product.category))),
]

export const posShift = {
  id: 12,
  openingFloat: 500_000,
  cashier: 'Andi Pratama',
  branch: 'Cabang Sudirman',
  start: '08.00',
  end: '16.00',
  syncQueue: 3,
}

export const tables = Array.from({ length: 12 }, (_, index) => `A-${String(index + 1).padStart(2, '0')}`)
