# Information Architecture — Menu & Grouping (Fase 3)

Sumber: `docs/proposal.md`, `docs/prd/prd-pos.md`, `docs/prd/prd-inventory.md`, `docs/prd/prd-phase3.md`.
Legenda status: ✅ tersedia · 🟡 sebagian / data mock · ⬜ belum dibuat.

## 1. Struktur menu (usulan: 8 grup, berbasis fungsi operasional)

### A. Operasional Harian
| Menu | Route | Status | Role utama |
|---|---|---|---|
| Dashboard | `/admin` | 🟡 (KPI masih mock) | owner, area, branch |
| POS (kasir) | `/pos` | ✅ | kasir, waiter |
| Transaksi | `/admin/orders` | ✅ | owner, area, branch, finance |
| KDS (dapur & bar) | `/kds` | ✅ | kitchen, branch, owner |
| Siap diantar | `/service` | ✅ | waiter, kasir, branch |
| Denah meja | `/admin/floor-plan` | ✅ (belum ada "bill realtime" & durasi detail) | kasir, waiter, branch |

### B. Pesanan Pelanggan (omnichannel)
| Menu | Route | Status | Catatan |
|---|---|---|---|
| QR self-order | `/admin/channels/qr` | ⬜ | API publik sudah ada (`/public/menu`, `/public/orders`) |
| Online order (delivery/pickup) | `/admin/channels/online` | ⬜ | API publik sudah ada, butuh halaman + link per cabang |
| Reservasi | `/admin/reservations` | ⬜ (API ✅) | slot + deposit 20% |
| Waiting list | `/admin/waiting-list` | ⬜ (API ✅) | notif WA |

### C. Katalog & Harga
| Menu | Route | Status |
|---|---|---|
| Menu & foto | `/admin/menu` | ✅ |
| Varian & add-on | `/admin/menu/:id/variants` | ⬜ (API ✅) |
| Promo & voucher | `/admin/promos` | ⬜ (API ✅ sebagian: voucher & promo per item) |
| Kategori menu | `/admin/menu/categories` | 🟡 (masih di dalam halaman menu) |
| Meja & area | `/admin/tables` | ⬜ (API ✅) |

### D. Inventory & Biaya
| Menu | Route | Status |
|---|---|---|
| Bahan baku | `/admin/inventory` | ✅ |
| Stok gudang | `/admin/inventory/stock` | ✅ |
| Mutasi stok | `/admin/inventory/mutations` | ✅ |
| Resep / BOM & HPP | `/admin/inventory/recipes` | ⬜ |
| Opname & variance | `/admin/inventory/opname` | ⬜ |
| Purchase & supplier | `/admin/inventory/purchase` | ⬜ |
| Transfer antar cabang | `/admin/inventory/transfers` | ⬜ |
| Waste & staff meal | `/admin/inventory/waste` | 🟡 (waste ada di halaman stok) |

### E. Pelanggan & Loyalty
| Menu | Route | Status |
|---|---|---|
| Pelanggan | `/admin/customers` | ⬜ (API ✅) |
| Poin & riwayat | `/admin/customers/loyalty` | ⬜ (API ✅) |

### F. Tim & Performa
| Menu | Route | Status |
|---|---|---|
| Pengguna & role | `/admin/users` | ✅ |
| Absensi | `/admin/attendance` | ⬜ (API ✅) |
| Performa waiter | `/admin/performance/waiter` | ⬜ (data `served_by` sudah ada) |
| Service level outlet | `/admin/performance/service` | ⬜ (data `order_events` sudah ada) |
| Jam sibuk | `/admin/performance/peak-hours` | ⬜ (data transaksi ada) |

### G. Laporan
| Menu | Route | Status |
|---|---|---|
| Penjualan | `/admin/reports/sales` | ⬜ |
| Produk terlaris | `/admin/reports/top-products` | ⬜ |
| Shift & kas (Z-report) | `/admin/reports/shifts` | 🟡 (data shift ✅, halaman ⬜) |
| Inventory | `/admin/reports/inventory` | ⬜ |
| Multi-outlet | `/admin/reports/outlets` | ⬜ |
| Ringkasan (dashboard grup) | `/admin` | 🟡 |

### H. Pengaturan
| Menu | Route | Status |
|---|---|---|
| Cabang & pajak | `/admin/branches` | ✅ (+ pajak/service masih di DB) |
| Pajak, service, rounding | `/admin/settings/pricing` | ⬜ (API settings ✅) |
| Keamanan (PIN/OTP) | `/admin/settings/security` | ⬜ (API OTP ✅) |
| Printer & perangkat | `/admin/settings/devices` | ⬜ |
| Sinkronisasi offline | `/admin/sync` | ✅ |
| Recycle bin | `/admin/menu/trash` | ⬜ (soft delete ✅, halaman ⬜) |

## 2. Mapping fitur PRD → menu

| Pilar / fitur PRD | Menu |
|---|---|
| Mobile ordering (waiter) | Operasional → POS + Denah meja |
| QR & self-service ordering | Pesanan Pelanggan → QR self-order |
| Online ordering | Pesanan Pelanggan → Online order |
| Pembayaran (split/merge/split payment) | Operasional → POS (di dalam checkout) + Transaksi |
| Order monitoring | Operasional → Transaksi |
| Time exceeded | Operasional → KDS (alert) + Tim & Performa → Service level |
| Produk, stok, bahan baku, HPP | Inventory & Biaya (Bahan baku, Stok, Resep/BOM) |
| Loyalty point | Pelanggan & Loyalty |
| Diskon / promo | Katalog & Harga → Promo & voucher |
| Reservasi | Pesanan Pelanggan → Reservasi |
| Waiting list | Pesanan Pelanggan → Waiting list |
| Multi-role akses | Tim & Performa → Pengguna & role |
| Multi-outlet | Laporan → Multi-outlet (+ Dashboard) |
| OTP & PIN | Pengaturan → Keamanan |
| Service level outlet | Tim & Performa → Service level |
| Performa waiter | Tim & Performa → Performa waiter |
| Jam sibuk outlet | Laporan → Jam sibuk |
| Absensi karyawan | Tim & Performa → Absensi |
| Varian menu | Katalog & Harga → Varian & add-on |
| Info realtime tagihan & durasi meja | Operasional → Denah meja |
| Top produk | Laporan → Produk terlaris |
| Laporan penjualan | Laporan → Penjualan |

## 3. Matriks akses menu (ringkas)

| Grup | owner | area | branch | kasir | waiter | kitchen | gudang | purchasing | finance |
|---|---|---|---|---|---|---|---|---|---|
| Operasional | ✓ | ✓ | ✓ | POS/Transaksi | POS/Service | KDS | – | – | Transaksi |
| Pesanan Pelanggan | ✓ | ✓ | ✓ | ✓ (lihat) | ✓ (waiting) | – | – | – | ✓ (lihat) |
| Katalog & Harga | ✓ | ✓ | ✓ | – | – | – | – | – | – |
| Inventory & Biaya | ✓ | ✓ | ✓ | – | – | – | ✓ | ✓ | ✓ (lihat) |
| Pelanggan & Loyalty | ✓ | ✓ | ✓ | ✓ | – | – | – | – | ✓ |
| Tim & Performa | ✓ | ✓ | ✓ | absensi | absensi | absensi | absensi | absensi | ✓ |
| Laporan | ✓ | ✓ | ✓ | – | – | – | stok | purchase | ✓ |
| Pengaturan | ✓ | sebagian | sebagian | – | – | – | – | – | pajak |

## 4. Catatan implementasi
- Sidebar sebaiknya **collapsible per grup** (8 grup terlalu panjang kalau semua terbuka).
- Urutkan grup sesuai alur harian: Operasional → Pesanan Pelanggan → Katalog → Inventory → Pelanggan → Tim → Laporan → Pengaturan.
- Item yang belum dibuat tetap tampil dengan badge **Soon** agar client tahu roadmap.
- Breadcrumb mengikuti grup, bukan URL.
