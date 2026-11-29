# Dashboard Area Manager — Perbandingan Cabang Area & Target

> **Role:** Area / Regional Manager
> **Cakupan data:** Cabang dalam area yang dipegang
> **Dokumen terkait:** [`../rbac/role.md`](../rbac/role.md) · [`../rbac/rbac.md`](../rbac/rbac.md) · [`../pos/pos.md`](../pos/pos.md) · [`../inventory/inventory.md`](../inventory/inventory.md)

## 1. Tujuan

Dashboard Area Manager memfokuskan pandangan pada **performa dan operasional cabang-cabang dalam satu area**. Tujuannya:

- Membandingkan **kinerja antar cabang** di area yang dipegang.
- Memantau **pencapaian target vs realisasi** per cabang.
- Mengawasi **ketersediaan stok area** dan **PO yang menunggu persetujuan/terkirim**.
- Mendeteksi cabang yang tertinggal agar bisa ditindaklanjuti cepat.

## 2. Siapa yang Melihat

| Aspek | Keterangan |
|---|---|
| Role | `Area Manager` |
| Scope | Cabang dalam area yang dipegang (via `user_scopes`) |
| Sifat akses | Baca laporan penjualan & inventori; manage menu/promo; approve PO & transfer dalam area |
| Batasan | Tidak bisa akses cabang luar area; tidak `branch.manage`/`tax.manage`; tidak approve rekonsiliasi keuangan |

## 3. Widget / KPI Utama

- **Pendapatan Area (hari ini & MTD)** — agregat seluruh cabang dalam area.
- **Target vs Realisasi** — persentase pencapaian target per cabang dan area.
- **Jumlah Cabang Aktif** — cabang dalam area yang sedang beroperasi.
- **Cabang Terbaik / Terburuk Area** — peringkat internal.
- **Nilai Stok Area** — total nilai stok seluruh gudang dalam area.
- **Pending PO** — jumlah PO menunggu approval atau belum diterima (GRN) dalam area.

## 4. Tabel & Chart

- **Bar chart perbandingan antar cabang** — pendapatan dan laba tiap cabang area.
- **Gauge/bar target vs realisasi** — progres pencapaian target tiap cabang.
- **Chart tren penjualan area** — garis waktu agregat area.
- **Tabel stok area per cabang** — nilai stok dan jumlah item stok rendah.
- **Tabel pending PO** — PO per cabang dengan status (draft/menunggu approval/dikirim/sebagian diterima).
- **Tabel performa cabang** — AOV, transaksi, void, dan diskon per cabang.

## 5. Layout Wireframe

```
┌──────────────────────────────────────────────────────────────────────┐
│  Header: Periode ▾   ·   Cabang ▾ (dalam area)   ·   [Export]        │
├──────────────────────────────────────────────────────────────────────┤
│  [Pendapatan Area]  [Target vs Realisasi]  [Cabang Aktif]  [Nilai Stok]│
├───────────────────────────────┬──────────────────────────────────────┤
│  Perbandingan Cabang (Bar)    │  Target vs Realisasi per Cabang      │
├───────────────────────────────┴──────────────────────────────────────┤
│  Tren Penjualan Area  │  Stok Area per Cabang  │  Pending PO          │
└──────────────────────────────────────────────────────────────────────┘
```

## 6. Aksi yang Dapat Dilakukan

- **Approve PO** dalam area (sesuai batas nilai; di atas batas diteruskan ke Owner).
- **Approve transfer antar cabang** dalam area (`stock.transfer`).
- **Manage menu & promo** untuk cabang-cabang di areanya.
- **Drill-down** ke dashboard per cabang (Branch Manager) untuk analisis operasional.
- **Set/monitor target** cabang dalam area (koordinasi dengan Owner).
- **Export** laporan area untuk pelaporan ke Owner.

## 7. Filter

| Filter | Keterangan |
|---|---|
| Periode | Hari ini, kemarin, 7 hari, 30 hari, bulan berjalan, kustom |
| Cabang | Multi-select cabang dalam area |
| Metrik | Pendapatan, laba, transaksi, nilai stok |
| Status PO | Semua / draft / menunggu approval / dikirim / diterima |

## 8. Sumber Data

- **Penjualan & target:** tabel order + payment (POS), target per cabang.
- **Perbandingan antar cabang:** agregasi penjualan difilter `branch_id` dalam area.
- **Stok area:** `stock_mutations` + nilai stok per gudang dalam area.
- **Pending PO:** tabel purchase order + status penerimaan (GRN).

## 9. Referensi Role Terkait

- **Owner** — pandangan grup menyeluruh ([`owner.md`](owner.md)).
- **Branch Manager** — detail operasional per cabang ([`branch-manager.md`](branch-manager.md)).
- **Purchasing** — pembuatan PO dan performa supplier ([`purchasing.md`](purchasing.md)).
- **Gudang** — penerimaan barang (GRN) yang menyelesaikan PO ([`gudang.md`](gudang.md)).
