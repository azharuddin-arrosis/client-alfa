# Role — Detail 9 Peran

Setiap peran dijabarkan: tanggung jawab, scope data, izin kunci, batasan, dan dashboard yang dipakai.

---

## 1. Owner / Super Admin

- **Tanggung jawab**: kendali penuh atas seluruh sistem & organisasi.
- **Scope**: semua cabang & area.
- **Izin kunci**: semua permission (lihat matriks RBAC).
- **Batasan**: tidak ada (single point of authority).
- **Dashboard**: [`dashboard/owner.md`](../dashboard/owner.md) — KPI grup, perbandingan antar cabang, laba, tren.

## 2. Area / Regional Manager

- **Tanggung jawab**: mengawasi performa & operasional cabang dalam areanya.
- **Scope**: cabang dalam area yang dipegang.
- **Izin kunci**: `menu.manage`, `promo.manage`, `report.sales`, `report.inventory`, `stock.transfer` (antar cabang areanya), approve PO dalam areanya.
- **Batasan**: tidak bisa akses cabang di luar area; tidak bisa `branch.manage`/`tax.manage`; tidak bisa approve rekonsiliasi keuangan.
- **Dashboard**: [`dashboard/area-manager.md`](../dashboard/area-manager.md) — perbandingan antar cabang area, target, stok area.

## 3. Store / Branch Manager

- **Tanggung jawab**: mengelola operasional harian satu cabang.
- **Scope**: satu cabang.
- **Izin kunci**: `menu.manage` (cabang), `order.void` tanpa batas ketat, `order.discount` (batas lebih tinggi), `stock.adjust`, `stock.opname`, `stock.waste`, `stock.transfer`, `po.create` + `po.approve` (batas nilai), `grn.create`, `report.sales` & `report.inventory` (cabang).
- **Batasan**: scope satu cabang; approve PO dibatasi nilai; tidak bisa kelola supplier/pajak/branch.
- **Dashboard**: [`dashboard/branch-manager.md`](../dashboard/branch-manager.md) — penjualan harian, shift, stok cabang, kinerja staff.

## 4. Kasir (Cashier)

- **Tanggung jawab**: memproses transaksi, pembayaran, setor tunai, tutup shift.
- **Scope**: satu cabang, shift berjalan.
- **Izin kunci**: `order.create`, `order.read`, `payment.process`, `shift.open`/`shift.close`, `order.discount` (batas kecil), `order.void` (batas shift berjalan).
- **Batasan**: void hanya order shift sendiri; diskon ≤ batas; tidak bisa adjust stok/lihat harga beli/laporan keuangan.
- **Dashboard**: [`dashboard/kasir.md`](../dashboard/kasir.md) — POS, ringkasan shift, setoran kas.

## 5. Waiter / Pramusaji

- **Tanggung jawab**: membuat pesanan meja, mengirim ke dapur, mencetak/membagi bill.
- **Scope**: satu cabang.
- **Izin kunci**: `order.create` (dine-in), `order.read`, `order.discount` (hanya promo yang sudah disetujui).
- **Batasan**: tidak bisa proses pembayaran, tidak bisa void, tidak bisa akses stok/laporan.
- **Dashboard**: [`dashboard/waiter.md`](../dashboard/waiter.md) — tampilan meja, pesanan aktif, status bill.

## 6. Kitchen / Chef

- **Tanggung jawab**: melihat antrean pesanan (KDS), menandai selesai.
- **Scope**: satu cabang.
- **Izin kunci**: `order.read` (item dapur).
- **Batasan**: tidak bisa buat/edit order, bayar, void, akses stok/laporan keuangan.
- **Dashboard**: [`dashboard/kitchen.md`](../dashboard/kitchen.md) — KDS: antrean order, timer, status selesai.

## 7. Inventory / Gudang

- **Tanggung jawab**: kelola stok, opname, waste, transfer, penerimaan barang.
- **Scope**: cabang/gudang tempat bekerja.
- **Izin kunci**: `stock.read`, `stock.adjust`, `stock.opname`, `stock.waste`, `stock.transfer`, `grn.create`, `recipe.read` (lihat resep), `report.inventory`.
- **Batasan**: tidak bisa proses POS/pembayaran; selisih opname besar wajib approval manager.
- **Dashboard**: [`dashboard/gudang.md`](../dashboard/gudang.md) — stok real-time, stok rendah, opname, transfer, waste.

## 8. Purchasing

- **Tanggung jawab**: buat PO, kelola supplier & harga beli.
- **Scope**: semua cabang (terpusat) atau per cabang (konfigurasi).
- **Izin kunci**: `po.create`, `grn.create`, `supplier.manage`, `report.inventory` (pembelian).
- **Batasan**: tidak bisa approve PO sendiri (pemisahan tugas); tidak bisa adjust stok/opname; tidak bisa akses keuangan.
- **Dashboard**: [`dashboard/purchasing.md`](../dashboard/purchasing.md) — PO aktif, status pengiriman, performa supplier.

## 9. Finance / Accounting

- **Tanggung jawab**: laporan keuangan, rekonsiliasi, pajak.
- **Scope**: semua cabang (read-only + approval).
- **Izin kunci**: `report.finance`, `report.sales`, `report.inventory` (read), `reconcile.approve`, `tax.manage`.
- **Batasan**: tidak bisa buat/edit transaksi, tidak bisa adjust stok, tidak bisa kelola menu/promo.
- **Dashboard**: [`dashboard/finance.md`](../dashboard/finance.md) — laporan P&L, rekonsiliasi pembayaran, pajak, arus kas.

---

## Ringkasan Cakupan

```mermaid
flowchart LR
    O[Owner] --> A[Area Manager]
    A --> B[Branch Manager]
    B --> K[Kasir]
    B --> W[Waiter]
    B --> KC[Kitchen]
    B --> G[Gudang]
    O --> P[Purchasing]
    O --> F[Finance]
```

- Garis = hierarki pelaporan/approval, bukan selalu hierarki akses penuh.
- **Purchasing** & **Finance** lintas cabang (terpusat) di bawah Owner.
