import { BrowserRouter, Navigate, Outlet, Route, Routes } from 'react-router-dom'
import type { ReactNode } from 'react'
import { AuthProvider } from './lib/auth'
import { useAuth } from './lib/authContext'
import { ADMIN_ROLES, FLOOR_ROLES, KDS_ROLES, POS_ROLES, WAITER_ROLES, homeFor } from './lib/roles'
import type { Role } from './lib/types'
import type { AuthSurface } from './lib/tokenStore'
import { LoginPage } from './pages/LoginPage'
import { Icon } from './components/Icon'
import { AdminLayout } from './pages/admin/AdminLayout'
import { BranchesPage } from './pages/admin/BranchesPage'
import { DashboardPage } from './pages/admin/DashboardPage'
import { MenuFormPage } from './pages/admin/MenuFormPage'
import { MenuPage } from './pages/admin/MenuPage'
import { MenuCategoriesPage } from './pages/admin/menu/MenuCategoriesPage'
import { MenuVariantsPage } from './pages/admin/menu/MenuVariantsPage'
import { InventoryItemFormPage } from './pages/admin/InventoryItemFormPage'
import { InventoryPage } from './pages/admin/InventoryPage'
import { OrdersPage } from './pages/admin/OrdersPage'
import { StockMutationsPage } from './pages/admin/StockMutationsPage'
import { StockPage } from './pages/admin/StockPage'
import { CashierSchedulePage } from './pages/admin/schedule/CashierSchedulePage'
import { SecurityPage } from './pages/admin/SecurityPage'
import { SyncPage } from './pages/admin/SyncPage'
import { FloorPlanPage } from './pages/pos/FloorPlanPage'
import { KdsOpenPage } from './pages/pos/KdsOpenPage'
import { KdsPage } from './pages/pos/KdsPage'
import { ServicePage } from './pages/pos/ServicePage'
import { UsersPage } from './pages/admin/UsersPage'
import { PosOpenPage } from './pages/pos/PosOpenPage'
import { PosDevicesPage } from './pages/admin/PosDevicesPage'
import { ChannelsPage } from './pages/admin/channels/ChannelsPage'
import { AttendancePage } from './pages/admin/crm/AttendancePage'
import { CustomersPage } from './pages/admin/crm/CustomersPage'
import { ReservationsPage } from './pages/admin/crm/ReservationsPage'
import { WaitingListPage } from './pages/admin/crm/WaitingListPage'
import { MenuTrashPage } from './pages/admin/catalog/MenuTrashPage'
import { PromosPage } from './pages/admin/catalog/PromosPage'
import { TablesPage } from './pages/admin/catalog/TablesPage'
import { VariantsPage } from './pages/admin/catalog/VariantsPage'
import { SettingsPage } from './pages/admin/settings/SettingsPage'
import { RecipeFormPage } from './pages/admin/inventory/recipes/RecipeFormPage'
import { RecipeListPage } from './pages/admin/inventory/recipes/RecipeListPage'
import { OpnameDetailPage } from './pages/admin/inventory/opname/OpnameDetailPage'
import { OpnameListPage } from './pages/admin/inventory/opname/OpnameListPage'
import { StaffMealPage } from './pages/admin/inventory/opname/StaffMealPage'
import { InventoryReportsPage } from './pages/admin/inventory/reports/InventoryReportsPage'
import { PurchaseDetailPage } from './pages/admin/inventory/purchase/PurchaseDetailPage'
import { PurchaseListPage } from './pages/admin/inventory/purchase/PurchaseListPage'
import { ReceiptsPage } from './pages/admin/inventory/purchase/ReceiptsPage'
import { SuppliersPage } from './pages/admin/inventory/purchase/SuppliersPage'
import { TransferPage } from './pages/admin/inventory/transfer/TransferPage'
import { MatrixPage } from './pages/admin/rbac/MatrixPage'
import { RolesPage } from './pages/admin/rbac/RolesPage'
import { UsersRolesPage } from './pages/admin/rbac/UsersRolesPage'
import { MonitoringPage } from './pages/admin/monitoring/MonitoringPage'
import { OutletsReportPage } from './pages/admin/reports/OutletsReportPage'
import { PeakHoursReportPage } from './pages/admin/reports/PeakHoursReportPage'
import { ProductsReportPage } from './pages/admin/reports/ProductsReportPage'
import { SalesReportPage } from './pages/admin/reports/SalesReportPage'
import { ServiceLevelReportPage } from './pages/admin/reports/ServiceLevelReportPage'
import { ShiftsReportPage } from './pages/admin/reports/ShiftsReportPage'
import { OrderPage } from './pages/public/OrderPage'
import { OrderStatusPage } from './pages/public/OrderStatusPage'
import { PosPage } from './pages/pos/PosPage'
import { WaiterOpenPage } from './pages/waiter/WaiterOpenPage'
import { WaiterPage } from './pages/waiter/WaiterPage'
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

/** Sesi per surface — admin, POS kasir, waiter, KDS punya token masing-masing. */
function Surface({ surface, children }: { surface: AuthSurface; children: ReactNode }) {
  return <AuthProvider surface={surface}>{children}</AuthProvider>
}

function RequireAuth({ roles, loginPath = '/login' }: { roles?: Role[]; loginPath?: string }) {
  const { user, ready } = useAuth()

  if (!ready) return <Booting />
  if (!user) return <Navigate to={loginPath} replace />
  if (roles && !user.roles.some((role) => roles.includes(role))) {
    return <Navigate to={homeFor(user)} replace />
  }

  return <Outlet />
}

function Landing() {
  const { user, ready } = useAuth()

  if (!ready) return <Booting />
  // Root adalah pintu admin. Sesi POS/waiter/KDS tidak boleh mengalihkan ke /pos;
  // surface itu punya gate sendiri (/pos/open).
  if (user && user.roles.some((role) => ADMIN_ROLES.includes(role))) {
    return <Navigate to={homeFor(user)} replace />
  }

  return <Navigate to="/login" replace />
}

function NotFound() {
  const { user } = useAuth()

  return (
    <div className="notfound-wrap">
      <div className="notfound-card">
        <span className="notfound-icon">
          <Icon name="kitchen" size={26} />
        </span>
        <p className="eyebrow">404</p>
        <h1>Halaman tidak ditemukan</h1>
        <p>
          Tautan yang Anda buka mungkin sudah dipindahkan, atau menu ini belum tersedia untuk
          role Anda. Data belum bisa disajikan pada alamat ini.
        </p>
        <div className="notfound-actions">
          <a className="btn-primary" href={user ? homeFor(user) : '/login'}>
            Kembali ke ruang kerja
          </a>
          {user && (
            <a className="btn-ghost" href="/admin">
              Buka dashboard
            </a>
          )}
        </div>
      </div>
    </div>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        {/* ---------- Admin (email + password) ---------- */}
        <Route
          path="/"
          element={
            <Surface surface="admin">
              <Landing />
            </Surface>
          }
        />
        <Route
          path="/login"
          element={
            <Surface surface="admin">
              <LoginPage />
            </Surface>
          }
        />

        <Route
          element={
            <Surface surface="admin">
              <RequireAuth roles={ADMIN_ROLES} />
            </Surface>
          }
        >
          <Route path="/admin" element={<AdminLayout />}>
            <Route index element={<DashboardPage />} />
            <Route path="users" element={<UsersPage />} />
            <Route path="menu" element={<MenuPage />} />
            <Route path="menu/categories" element={<MenuCategoriesPage />} />
            <Route path="menu/variants" element={<MenuVariantsPage />} />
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
            <Route path="devices" element={<PosDevicesPage />} />
            <Route path="channels" element={<ChannelsPage />} />
            <Route path="reports" element={<SalesReportPage />} />
            <Route path="reports/products" element={<ProductsReportPage />} />
            <Route path="reports/peak-hours" element={<PeakHoursReportPage />} />
            <Route path="reports/service" element={<ServiceLevelReportPage />} />
            <Route path="reports/shifts" element={<ShiftsReportPage />} />
            <Route path="reports/outlets" element={<OutletsReportPage />} />
            <Route path="monitoring" element={<MonitoringPage />} />
            <Route path="*" element={<NotFound />} />
            <Route path="security" element={<SecurityPage />} />
            <Route path="customers" element={<CustomersPage />} />
            <Route path="reservations" element={<ReservationsPage />} />
            <Route path="waiting-list" element={<WaitingListPage />} />
            <Route path="attendance" element={<AttendancePage />} />
            <Route path="schedule" element={<CashierSchedulePage />} />
            <Route path="menu/:id/variants" element={<VariantsPage />} />
            <Route path="tables" element={<TablesPage />} />
            <Route path="promos" element={<PromosPage />} />
            <Route path="settings" element={<SettingsPage />} />
            <Route path="menu/trash" element={<MenuTrashPage />} />
            <Route path="inventory/recipes" element={<RecipeListPage />} />
            <Route path="inventory/recipes/:menuItemId" element={<RecipeFormPage />} />
            <Route path="inventory/opname" element={<OpnameListPage />} />
            <Route path="inventory/opname/:id" element={<OpnameDetailPage />} />
            <Route path="inventory/staff-meal" element={<StaffMealPage />} />
            <Route path="inventory/reports" element={<InventoryReportsPage />} />
            <Route path="inventory/suppliers" element={<SuppliersPage />} />
            <Route path="inventory/purchase" element={<PurchaseListPage />} />
            <Route path="inventory/purchase/receipts" element={<ReceiptsPage />} />
            <Route path="inventory/purchase/:id" element={<PurchaseDetailPage />} />
            <Route path="inventory/transfer" element={<TransferPage />} />
            <Route path="rbac/roles" element={<RolesPage />} />
            <Route path="rbac/users" element={<UsersRolesPage />} />
            <Route path="rbac/matrix" element={<MatrixPage />} />
          </Route>
        </Route>

        {/* ---------- KDS (layar dapur, sesi sendiri) ---------- */}
        <Route
          path="/kds/open"
          element={
            <Surface surface="kds">
              <KdsOpenPage />
            </Surface>
          }
        />

        <Route
          element={
            <Surface surface="kds">
              <RequireAuth roles={KDS_ROLES} loginPath="/kds/open" />
            </Surface>
          }
        >
          <Route path="/kds" element={<KdsPage />} />
        </Route>

        <Route
          element={
            <Surface surface="admin">
              <RequireAuth roles={FLOOR_ROLES} />
            </Surface>
          }
        >
          <Route path="/service" element={<ServicePage />} />
          <Route path="/admin/floor-plan" element={<FloorPlanPage />} />
        </Route>

        {/* ---------- POS kasir (perangkat + PIN) ---------- */}
        <Route
          path="/pos/open"
          element={
            <Surface surface="pos">
              <PosOpenPage />
            </Surface>
          }
        />

        <Route
          element={
            <Surface surface="pos">
              <RequireAuth roles={POS_ROLES} loginPath="/pos/open" />
            </Surface>
          }
        >
          <Route path="/pos" element={<PosPage />} />
        </Route>

        {/* ---------- Waiter (handheld pramusaji, tanpa shift) ---------- */}
        <Route
          path="/waiter/open"
          element={
            <Surface surface="waiter">
              <WaiterOpenPage />
            </Surface>
          }
        />

        <Route
          element={
            <Surface surface="waiter">
              <RequireAuth roles={WAITER_ROLES} loginPath="/waiter/open" />
            </Surface>
          }
        >
          <Route path="/waiter" element={<WaiterPage />} />
        </Route>

        {/* ---------- Pemesanan pelanggan (publik) ---------- */}
        <Route path="/order" element={<OrderPage />} />
        <Route path="/order/status" element={<OrderStatusPage />} />

        <Route
          path="*"
          element={
            <Surface surface="admin">
              <NotFound />
            </Surface>
          }
        />
      </Routes>
    </BrowserRouter>
  )
}
