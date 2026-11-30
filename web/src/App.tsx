import { BrowserRouter, Navigate, Outlet, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './lib/auth'
import { useAuth } from './lib/authContext'
import { ADMIN_ROLES, FLOOR_ROLES, KDS_ROLES, POS_ROLES, homeFor } from './lib/roles'
import type { Role } from './lib/types'
import { LoginPage } from './pages/LoginPage'
import { AdminLayout } from './pages/admin/AdminLayout'
import { BranchesPage } from './pages/admin/BranchesPage'
import { DashboardPage } from './pages/admin/DashboardPage'
import { MenuFormPage } from './pages/admin/MenuFormPage'
import { MenuPage } from './pages/admin/MenuPage'
import { InventoryItemFormPage } from './pages/admin/InventoryItemFormPage'
import { InventoryPage } from './pages/admin/InventoryPage'
import { OrdersPage } from './pages/admin/OrdersPage'
import { StockMutationsPage } from './pages/admin/StockMutationsPage'
import { StockPage } from './pages/admin/StockPage'
import { SyncPage } from './pages/admin/SyncPage'
import { FloorPlanPage } from './pages/pos/FloorPlanPage'
import { KdsPage } from './pages/pos/KdsPage'
import { ServicePage } from './pages/pos/ServicePage'
import { UsersPage } from './pages/admin/UsersPage'
import { PosOpenPage } from './pages/pos/PosOpenPage'
import { PosPage } from './pages/pos/PosPage'
import './styles/app.css'

function Booting() {
  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'grid',
        placeItems: 'center',
        color: 'var(--muted)',
        fontSize: 13,
      }}
    >
      Memuat ruang kerja…
    </div>
  )
}

function RequireAuth({ roles }: { roles?: Role[] }) {
  const { user, ready } = useAuth()

  if (!ready) return <Booting />
  if (!user) return <Navigate to="/login" replace />
  if (roles && !user.roles.some((role) => roles.includes(role))) {
    return <Navigate to={homeFor(user)} replace />
  }

  return <Outlet />
}

function Landing() {
  const { user, ready } = useAuth()

  if (!ready) return <Booting />
  return <Navigate to={user ? homeFor(user) : '/login'} replace />
}

function NotFound() {
  const { user } = useAuth()

  return (
    <div style={{ padding: 48, textAlign: 'center' }}>
      <h1 style={{ fontFamily: 'var(--font-display)' }}>Halaman tidak ditemukan</h1>
      <p style={{ color: 'var(--muted)', margin: '8px 0 20px' }}>
        Tautan yang dibuka mungkin sudah dipindahkan.
      </p>
      <a className="btn-ghost" href={user ? homeFor(user) : '/login'}>
        Kembali ke ruang kerja
      </a>
    </div>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/pos/open" element={<PosOpenPage />} />

          <Route element={<RequireAuth roles={ADMIN_ROLES} />}>
            <Route path="/admin" element={<AdminLayout />}>
              <Route index element={<DashboardPage />} />
              <Route path="users" element={<UsersPage />} />
              <Route path="menu" element={<MenuPage />} />
              <Route path="menu/new" element={<MenuFormPage />} />
              <Route path="menu/:id" element={<MenuFormPage />} />
              <Route path="branches" element={<BranchesPage />} />
              <Route path="orders" element={<OrdersPage />} />
              <Route path="inventory" element={<InventoryPage />} />
              <Route path="inventory/new" element={<InventoryItemFormPage />} />
              <Route path="inventory/stock" element={<StockPage />} />
              <Route path="inventory/mutations" element={<StockMutationsPage />} />
              <Route path="inventory/:id" element={<InventoryItemFormPage />} />
              <Route path="sync" element={<SyncPage />} />
            </Route>
          </Route>

          <Route element={<RequireAuth roles={POS_ROLES} />}>
            <Route path="/pos" element={<PosPage />} />
          </Route>

          <Route element={<RequireAuth roles={KDS_ROLES} />}>
            <Route path="/kds" element={<KdsPage />} />
          </Route>

          <Route element={<RequireAuth roles={FLOOR_ROLES} />}>
            <Route path="/service" element={<ServicePage />} />
          </Route>

          <Route element={<RequireAuth roles={FLOOR_ROLES} />}>
            <Route path="/admin/floor-plan" element={<FloorPlanPage />} />
          </Route>

          <Route path="*" element={<NotFound />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  )
}
