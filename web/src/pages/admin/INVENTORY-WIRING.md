# Wiring modul Inventory

Tempel potongan berikut ke file yang disebut. Tidak ada perubahan otomatis dari subagent ini.

## 1. `src/App.tsx`

Tambahkan import (dekati import halaman admin lain):

```tsx
import { InventoryItemFormPage } from './pages/admin/InventoryItemFormPage'
import { InventoryPage } from './pages/admin/InventoryPage'
import { StockMutationsPage } from './pages/admin/StockMutationsPage'
import { StockPage } from './pages/admin/StockPage'
```

Tambahkan route di dalam `<Route path="/admin" element={<AdminLayout />}>`, setelah route `menu`:

```tsx
<Route path="inventory" element={<InventoryPage />} />
<Route path="inventory/new" element={<InventoryItemFormPage />} />
<Route path="inventory/stock" element={<StockPage />} />
<Route path="inventory/mutations" element={<StockMutationsPage />} />
<Route path="inventory/:id" element={<InventoryItemFormPage />} />
```

> Urutan penting: `inventory/new`, `inventory/stock`, dan `inventory/mutations`
> harus di atas `inventory/:id` supaya tidak tertangkap sebagai id.

## 2. `src/pages/admin/AdminLayout.tsx`

Ganti item nav Inventory yang masih `soon`:

```tsx
{ label: 'Inventory', icon: 'inventory', soon: true },
```

menjadi:

```tsx
{ label: 'Inventory', icon: 'inventory', to: '/admin/inventory' },
```

Opsional — tambahkan judul topbar di `pageTitles`:

```tsx
'/admin/inventory': 'Inventory',
'/admin/inventory/stock': 'Stok gudang',
'/admin/inventory/mutations': 'Riwayat mutasi',
```

`pageTitle` fallback juga bisa diperluas:

```tsx
const pageTitle =
  pageTitles[location.pathname] ??
  (location.pathname.startsWith('/admin/menu/')
    ? 'Menu & harga'
    : location.pathname.startsWith('/admin/inventory/')
      ? 'Inventory'
      : 'Dashboard')
```

## Akses

Semua route di atas berada di cabang `RequireAuth roles={ADMIN_ROLES}`, sama seperti
modul lain. RBAC granular per aksi (approval adjust/waste di atas ambang) tetap
tanggung jawab backend; UI tidak menampilkan tombol yang tidak diizinkan hanya
jika API mengirim 403 — belum ada permission map di frontend.

## Catatan kontrak

- `inventoryApi.items.get(id)` memanggil `GET /inventory/items/{id}`. Kontrak yang
  dibagikan hanya menyebut list, jadi pastikan route `show` resource tersedia
  (Laravel `apiResource` sudah menyediakannya).
- `stock/adjust` dikirim sebagai **qty akhir absolut** (hasil hitung fisik), bukan
  delta. Bila backend memakai delta, ubah `StockPage.tsx` pada `runAction`
  (`qty: value` → `qty: value - action.row.qty`).
