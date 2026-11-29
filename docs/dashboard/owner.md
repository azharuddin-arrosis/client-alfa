# Dashboard Owner — KPI Grup & Perbandingan Antar Cabang

> **Role:** Owner / Super Admin
> **Cakupan data:** Semua cabang & semua area (single point of authority)
> **Dokumen terkait:** [`../rbac/role.md`](../rbac/role.md) · [`../rbac/rbac.md`](../rbac/rbac.md) · [`../pos/pos.md`](../pos/pos.md) · [`../inventory/inventory.md`](../inventory/inventory.md)

## 1. Tujuan

Dashboard Owner adalah pusat komando tingkat korporat untuk memantau **kesehatan bisnis seluruh grup** secara real-time. Tujuannya:

- Menyajikan **KPI grup** agregat (pendapatan, laba kotor, laba bersih, jumlah transaksi) dalam satu pandangan.
- Memungkinkan **perbandingan performa antar cabang dan antar area** untuk menemukan cabang berkinerja terbaik dan terlemah.
- Memberikan visibilitas **nilai aset stok** keseluruhan dan **posisi keuangan** ringkas (laba/rugi).
- Menjadi titik awal untuk **drill-down** ke dashboard role lain (area, cabang, purchasing, finance).

## 2. Siapa yang Melihat

| Aspek | Keterangan |
|---|---|
| Role | `Owner` / Super Admin |
| Scope | Semua cabang & area (`user_scopes` = seluruh branch_id) |
| Sifat akses | Baca & tulis penuh (semua permission `✓`) |
| Tidak melihat | Tidak ada batasan — ini satu-satunya peran tanpa pembatasan data |

## 3. Widget / KPI Utama

- **Pendapatan Hari Ini (Grup)** — total omzet semua cabang hari ini, dibandingkan hari yang sama pekan lalu (WoW).
- **Pendapatan Bulan Berjalan (MTD)** — omzet kumulatif bulan ini vs target grup.
- **Laba Kotor (Gross Profit)** — pendapatan dikurangi COGS (berbasis resep/BOM).
- **Laba Bersih (Net Profit)** — laba kotor dikurangi beban operasional, pajak, dan beban lain.
- **Total Transaksi** — jumlah order `CLOSED` seluruh grup dalam periode terpilih.
- **Nilai Stok Keseluruhan** — total nilai stok semua gudang (metode rata-rata bergerak).
- **Average Order Value (AOV)** — rata-rata nilai transaksi per order.
- **Cabang Terbaik / Terburuk** — pemeringkatan singkat berdasar pendapatan atau laba.

## 4. Tabel & Chart

- **Chart tren pendapatan** — garis waktu (harian/mingguan/bulanan) untuk pendapatan vs target vs laba.
- **Bar chart perbandingan antar cabang** — pendapatan dan laba tiap cabang dalam satu periode.
- **Heatmap area** — intensitas performa per area (area mana yang menyumbang paling besar).
- **Tabel Top Produk** — menu terlaris berdasarkan nilai penjualan dan kuantitas (rank global lintas cabang).
- **Tabel nilai stok per cabang/gudang** — total nilai stok, bahan baku vs produk jadi.
- **Tabel laba/rugi ringkas** — ikhtisar P&L grup per periode (link ke dashboard Finance untuk detail).
- **Tabel peringkat cabang** — pendapatan, laba, AOV, jumlah transaksi, dan pertumbuhan per cabang.

## 5. Layout Wireframe

```
┌──────────────────────────────────────────────────────────────────────┐
│  Header: Periode ▾   ·   Area ▾   ·   Cabang ▾   ·   [Export]        │
├──────────────────────────────────────────────────────────────────────┤
│  [Pendapatan MTD]  [Laba Bersih]  [Transaksi]  [Nilai Stok]  [AOV]   │
├───────────────────────────────┬──────────────────────────────────────┤
│  Tren Pendapatan vs Target    │  Top 5 Cabang (Bar)                  │
│  (line chart)                 │  Top 5 Produk (list)                 │
├───────────────────────────────┴──────────────────────────────────────┤
│  Heatmap Area   │  Laba/Rugi Ringkas   │  Nilai Stok per Cabang      │
└──────────────────────────────────────────────────────────────────────┘
```

## 6. Aksi yang Dapat Dilakukan

- **Drill-down** ke dashboard Area Manager, Branch Manager, Purchasing, atau Finance untuk analisis lebih dalam.
- **Export** laporan (CSV/PDF) untuk rapat manajemen atau auditor.
- **Set target** penjualan per cabang/area (acuan untuk dashboard Area Manager).
- **Kelola pengguna & role** (melalui `user.manage`) serta konfigurasi cabang (`branch.manage`).
- **Approve PO besar** dan **approve rekonsiliasi/selisih opname besar** yang melampaui batas area.
- **Lihat audit log** untuk setiap aksi sensitif (void besar, diskon besar, adjustment besar).

## 7. Filter

| Filter | Keterangan |
|---|---|
| Periode | Hari ini, kemarin, 7 hari, 30 hari, bulan berjalan, kustom rentang tanggal |
| Area | Semua area / area spesifik |
| Cabang | Semua cabang / cabang spesifik (multi-select) |
| Metrik | Pendapatan, laba, transaksi, nilai stok |
| Layanan | Dine-in, takeaway, delivery, drive-thru |

## 8. Sumber Data

- **Penjualan & transaksi:** tabel order + order_item + payment (domain POS), teragregasi per `branch_id`.
- **COGS/laba:** resep (BOM) + mutasi `sale_out` dari domain Inventory.
- **Nilai stok:** `stock_mutations` + harga beli rata-rata bergerak per item per gudang.
- **Laba/rugi:** data laporan keuangan domain Finance (lihat dashboard Finance).
- **Target:** konfigurasi target per cabang/area.

## 9. Referensi Role Terkait

- **Area Manager** — melihat sub-set perbandingan cabang di areanya ([`area-manager.md`](area-manager.md)).
- **Finance** — detail P&L, pajak, dan arus kas ([`finance.md`](finance.md)).
- **Purchasing** — status PO dan performa supplier yang memengaruhi nilai stok ([`purchasing.md`](purchasing.md)).
- **Branch Manager** — operasional harian tiap cabang ([`branch-manager.md`](branch-manager.md)).
