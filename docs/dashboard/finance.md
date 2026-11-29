# Dashboard Finance — P&L, Rekonsiliasi, Pajak & Arus Kas

> **Role:** Finance / Accounting
> **Cakupan data:** Semua cabang (read-only + approval)
> **Dokumen terkait:** [`../rbac/role.md`](../rbac/role.md) · [`../rbac/rbac.md`](../rbac/rbac.md) · [`../pos/pos.md`](../pos/pos.md) · [`../inventory/inventory.md`](../inventory/inventory.md)

## 1. Tujuan

Dashboard Finance menyajikan **laporan keuangan** lintas cabang untuk akuntansi, rekonsiliasi, dan kepatuhan pajak. Tujuannya:

- Menampilkan **laba/rugi (P&L)** grup dan per cabang.
- Menyediakan **rekonsiliasi pembayaran** (setoran kas vs penjualan vs metode non-tunai).
- Mengelola **pajak (PPN/PB1)** yang terutang dan tercatat.
- Memantau **arus kas** (kas masuk dari penjualan, kas keluar untuk pembelian).

## 2. Siapa yang Melihat

| Aspek | Keterangan |
|---|---|
| Role | `Finance` |
| Scope | Semua cabang (read-only + approval) |
| Sifat akses | `report.finance`, `report.sales`, `report.inventory` (read), `reconcile.approve`, `tax.manage` |
| Batasan | Tidak buat/edit transaksi, tidak adjust stok, tidak kelola menu/promo |

## 3. Widget / KPI Utama

- **Pendapatan (Grup)** — total omzet seluruh cabang dalam periode.
- **Laba Kotor / Laba Bersih** — dari P&L.
- **Beban Pokok (COGS)** — total harga pokok penjualan.
- **Pajak Terutang** — PPN dan PB1 yang harus disetor.
- **Kas Belum Direkonsiliasi** — jumlah shift/setoran yang belum direkonsiliasi.
- **Saldo Kas** — estimasi kas masuk vs kas keluar.

## 4. Tabel & Chart

- **Laporan P&L** — pendapatan, COGS, beban operasional, pajak, laba bersih (grup & per cabang).
- **Chart tren laba/rugi** — per bulan/kuartal.
- **Tabel rekonsiliasi pembayaran** — per shift/cabang: setoran tunai, QRIS/EDC/e-wallet, selisih, status.
- **Tabel pajak** — PPN (keluaran) dan PB1 per cabang, per periode.
- **Chart arus kas** — kas masuk (penjualan) vs kas keluar (pembelian PO/GRN).
- **Tabel selisih/approval tertunda** — adjustment opname atau selisih besar menunggu approval finance.

## 5. Layout Wireframe

```
┌──────────────────────────────────────────────────────────────────────┐
│  Header: Periode ▾  ·  Cabang ▾  ·  [Export P&L]  ·  [Approval]      │
├──────────────────────────────────────────────────────────────────────┤
│  [Pendapatan]  [Laba Kotor]  [Laba Bersih]  [Pajak]  [Saldo Kas]     │
├───────────────────────────────┬──────────────────────────────────────┤
│  P&L (table)                  │  Rekonsiliasi Pembayaran (table)     │
├───────────────────────────────┴──────────────────────────────────────┤
│  Tren Laba/Rugi  │  Pajak (PPN/PB1)  │  Arus Kas                     │
└──────────────────────────────────────────────────────────────────────┘
```

## 6. Aksi yang Dapat Dilakukan

- **Approve rekonsiliasi** pembayaran (`reconcile.approve`).
- **Approve selisih opname/penyesuaian besar** yang melebihi ambang.
- **Kelola pajak** (`tax.manage`) — konfigurasi tarif PPN/PB1, rekap setoran.
- **Export P&L, pajak, dan arus kas** (CSV/PDF) untuk pelaporan eksternal.
- **Drill-down** ke detail penjualan/inventori (read-only) per cabang.

## 7. Filter

| Filter | Keterangan |
|---|---|
| Periode | Hari ini, 7 hari, 30 hari, bulan berjalan, kuartal, tahun, kustom |
| Cabang | Semua / spesifik / per area |
| Jenis pajak | PPN / PB1 / gabungan |
| Status rekonsiliasi | Belum / sebagian / selesai |
| Arus kas | Kas masuk / kas keluar |

## 8. Sumber Data

- **P&L:** data order + payment (pendapatan), resep/mutasi `sale_out` (COGS), beban & pajak.
- **Rekonsiliasi:** data shift + payment per metode + setoran kas.
- **Pajak:** perhitungan PPN/PB1 dari order (pos.md: pajak dihitung dari subtotal setelah diskon).
- **Arus kas:** kas masuk (penjualan tunai) vs kas keluar (PO/GRN).

## 9. Referensi Role Terkait

- **Owner** — pandangan keuangan strategis grup ([`owner.md`](owner.md)).
- **Kasir** — sumber setoran kas yang direkonsiliasi ([`kasir.md`](kasir.md)).
- **Gudang** — selisih opname yang butuh approval finance ([`gudang.md`](gudang.md)).
- **Purchasing** — kas keluar dari pembelian ([`purchasing.md`](purchasing.md)).
- **Branch Manager** — data penjualan & operasional per cabang ([`branch-manager.md`](branch-manager.md)).
