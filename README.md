# Client Alfa — Aplikasi Restoran Multi-Cabang

Sistem **Inventory + POS** untuk grup restoran 20+ cabang, offline-first.
Dokumen analisis, PRD, RBAC, dan proposal ada di `docs/`. Viewer proposal client: `index.php`.

## Struktur

```
.
├── api/                 # Laravel 12 (PHP 8.4) — REST API, modular monolith
├── web/                 # React 18 + Vite + TypeScript (PWA POS & Dashboard)
├── docs/                # analisis, arsitektur, PRD, RBAC, test case
├── docker-compose.yml   # postgres 16, redis 7, mailpit
└── index.php            # viewer proposal untuk client
```

## Prasyarat

- PHP 8.4 + Composer 2.x
- Node 20+ + pnpm
- Docker Desktop

## Quickstart

```bash
# 1. Infrastruktur (postgres, redis, mailpit)
docker compose up -d

# 2. Backend
cd api
cp .env.example .env      # sudah terisi default dev
composer install
php artisan key:generate
php artisan migrate
php artisan serve --port=8000

# 3. Frontend
cd web
pnpm install
pnpm dev                  # http://localhost:5173
```

## Port & kredensial dev

| Service | URL / Port | Kredensial |
|---|---|---|
| API | http://localhost:8000 | — |
| Health check | http://localhost:8000/up | — |
| Web (Vite) | http://localhost:5173 | — |
| PostgreSQL | `127.0.0.1:5433` | `resto` / `secret` / db `resto` |
| Redis | `127.0.0.1:6379` | — |
| Mailpit (SMTP) | `127.0.0.1:1025` | — |
| Mailpit (UI) | http://localhost:8025 | — |

> PostgreSQL dipetakan ke **5433** agar tidak bentrok dengan Postgres lokal di 5432.

## Stack

| Lapisan | Teknologi |
|---|---|
| Backend | Laravel 12 (PHP 8.4), modular monolith `app/Modules/*` |
| Database | PostgreSQL 16 (`branch_id` scoped, JSONB) |
| Frontend | React 18 + Vite + TypeScript |
| Offline | Service Worker + IndexedDB (Dexie.js) + outbox |
| Auth | Sanctum + spatie/laravel-permission (9 role) |
| Realtime | Laravel Reverb (KDS) |
| Queue/Cache | Redis 7 + Horizon (`predis` client) |
| Test | Pest (API), Vitest + Playwright (web) |

## Akun demo

| Peran | Email | Password | Halaman |
|---|---|---|---|
| Owner | `owner@resto.test` | `password` | `/admin` |
| Branch Manager | `manager.jakarta@resto.test` | `password` | `/admin` |
| Kasir | `kasir@resto.test` | `password` (PIN `1234`) | `/pos` |
| Kasir Bandung | `kasir.bandung@resto.test` | `password` (PIN `2345`) | `/pos` |
| Waiter | `waiter@resto.test` | `password` | `/pos` |

PIN manager untuk aksi sensitif (void, potongan langsung): **owner `0000`**, **branch manager `9999`**.

POS memakai **perangkat + PIN**, bukan email/password: kode aktivasi demo `AKTIF-CBG01`,
kasir `KSR-001` / PIN `1234`. Detail: [`api/docs/pos-device.md`](api/docs/pos-device.md).

Detail endpoint: [`api/docs/auth-rbac.md`](api/docs/auth-rbac.md) · [`api/docs/master-data.md`](api/docs/master-data.md) · [`api/docs/pos-transaction.md`](api/docs/pos-transaction.md).

## Halaman web

| Route | Isi |
|---|---|
| `/login` | Login 2 panel + akun demo |
| `/admin` | Dashboard grup: KPI, penjualan per cabang, perlu perhatian |
| `/admin/menu` | Menu & harga: kartu (ribbon promo/terlaris, badge diskon, harga coret) atau tabel (TanStack), paging 12/halaman, toggle 86 |
| `/admin/menu/new`, `/admin/menu/:id` | Detail menu: form + promo (searchable select) + upload multi-foto (pilih gambar utama) + pratinjau kartu POS |
| `/admin/branches` | Daftar cabang dari API + tambah/ubah |
| `/admin/orders` | Transaksi POS: filter periode/cabang/status/metode/tipe, detail, void (PIN) |
| `/kds/open` | Gate layar dapur: aktivasi perangkat mode kds → pilih kru → PIN (presensi masuk otomatis) |
| `/kds` | Kitchen Display System: antrean dapur/bar, timer, queued→cooking→ready, "Selesai tugas" (presensi keluar) |
| `/service` | Papan pramusaji: item siap diantar, timer tunggu, bunyi notifikasi, tandai "sudah diantar" + riwayat "diantar oleh" |
| `/admin/floor-plan` | Denah meja: status kosong/terisi/bill/dirty, occupy/release/clean |
| `/admin/inventory` | Bahan baku: kategori, multi-UoM, yield, shelf life, HPP rata-rata |
| `/admin/inventory/stock` | Stok per gudang + badge kritis, sesuaikan & waste |
| `/admin/inventory/mutations` | Riwayat mutasi stok (append-only) |
| `/admin/sync` | Diagnostik antrean offline (outbox) |
| `/admin/devices` | Perangkat POS/Waiter/KDS: kode aktivasi, regenerate, cabut token, nonaktifkan |
| `/admin/channels` | Link QR per meja + link online order |
| `/admin/reports` dkk | Laporan penjualan, produk terlaris, jam sibuk, service level, shift & kas, multi-outlet |
| `/admin/monitoring` | Monitoring event API & error klien (level, source, pencarian, purge) |
| `/admin/customers`, `/admin/reservations`, `/admin/waiting-list`, `/admin/attendance` | CRM, reservasi, waiting list, absensi |
| `/admin/promos`, `/admin/tables`, `/admin/settings`, `/admin/menu/trash` | Voucher/promo, meja, pengaturan, recycle bin |
| `/order`, `/order/status` | Pemesanan pelanggan tanpa login (QR self-order / online), status pesanan |
| `/admin/users` | Pengguna dari API, tabel bernomor + filter modal + tambah pengguna |
| `/pos/open` | Gate POS: aktivasi perangkat → pilih kasir (NIP) → PIN → modal awal shift |
| `/pos` | POS kasir: shift, katalog API, modal item + add-on, voucher & potongan langsung, pembayaran, struk, daftar transaksi shift, blind close, serah terima |
| `/waiter/open` | Gate handheld pramusaji: aktivasi perangkat mode waiter → pilih nama → PIN (tanpa float) |
| `/waiter` | App pramusaji: pilih meja, pesan menu (+varian), kirim dapur, pesanan saya, minta bill, siap antar |

## Struktur menu admin

Sidebar dikelompokkan per fungsi (collapsible, badge **Soon** untuk halaman yang belum ada):

| Grup | Isi |
|---|---|
| Operasional Harian | Dashboard, POS, Transaksi, KDS, Siap Diantar, Denah Meja |
| Pesanan Pelanggan | QR self-order, Online order, Reservasi, Waiting list |
| Katalog & Harga | Menu & foto, Varian & add-on, Promo & voucher, Kategori, Meja |
| Inventory & Biaya | Bahan baku, Stok, Mutasi, Resep/BOM, Opname, Purchase, Transfer, Waste |
| Pelanggan & Loyalty | Pelanggan, Poin & riwayat |
| Tim & Performa | Pengguna, Absensi, Performa waiter, Service level, Jam sibuk |
| Laporan | Penjualan, Produk terlaris, Shift & kas, Inventory, Multi-outlet |
| Pengaturan | Cabang & pajak, Harga/service/rounding, Keamanan, Printer, Sinkronisasi, Recycle bin |

Detail pemetaan fitur PRD → menu: [`docs/ia-menu.md`](docs/ia-menu.md).

## Komponen list reusable

Semua halaman list memakai komponen yang sama (`web/src/components/`):

| Komponen | Fungsi |
|---|---|
| `DataTable` | Tabel TanStack: sorting, kolom nomor, pagination server-side |
| `ListToolbar` | Search langsung (debounced) + ikon panah untuk buka modal filter |
| `FilterModal` | Modal filter schema-driven: select, toggle, range |
| `filters.ts` | Tipe filter, `emptyFilterValues`, `countActiveFilters`, `useDebounced` |
| `SearchSelect` | Combobox bisa diketik (Downshift) |
| `ConfirmModal` | Konfirmasi aksi berisiko (hapus/terbitkan/tarik) |
| `LoadingOverlay` + `Spinner` | Layar loading saat simpan/unggah, dengan blur |

Contoh implementasi: `pages/admin/MenuPage.tsx` (server-side) dan `pages/admin/UsersPage.tsx` (client-side).

## Roadmap pengerjaan

1. ✅ Fondasi — monorepo, docker-compose, health check
2. ✅ Auth + RBAC (users, branches, 9 role, PIN) + UI login/admin/POS
3. ✅ Master data admin: menu + kategori + harga + foto, meja, cabang, pengguna (API nyata)
4. ✅ POS transaksi: shift buka/tutup (float, petty cash, blind close), order, payment, struk — tersimpan di DB
5. 🟡 Inventory: item + multi-UoM + gudang + stock ledger ✅ · BOM/opname/PO/transfer ⏳
6. 🟡 Offline: outbox transaksi + service worker ✅ · sinkronisasi master & konflik ⏳
7. ⏳ Dashboard & laporan
8. ⏳ QA/UAT & deploy
