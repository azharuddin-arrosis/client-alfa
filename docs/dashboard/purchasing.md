# Dashboard Purchasing — PO Aktif, Pengiriman, Supplier & Harga Beli

> **Role:** Purchasing
> **Cakupan data:** Semua cabang (terpusat) atau per cabang (konfigurasi)
> **Dokumen terkait:** [`../rbac/role.md`](../rbac/role.md) · [`../rbac/rbac.md`](../rbac/rbac.md) · [`../inventory/inventory.md`](../inventory/inventory.md)

## 1. Tujuan

Dashboard Purchasing mengelola **proses pembelian (hulu)** dari pembuatan PO hingga barang diterima. Tujuannya:

- Memantau **PO aktif** dan **status pengiriman** dari supplier.
- Menilai **performa supplier** (ketepatan waktu, akurasi, harga).
- Mengelola **harga beli** dan membandingkan antar supplier.
- Menindaklanjuti **permintaan reorder** dari gudang (stok rendah).

## 2. Siapa yang Melihat

| Aspek | Keterangan |
|---|---|
| Role | `Purchasing` |
| Scope | Semua cabang (pembelian terpusat) atau per cabang |
| Sifat akses | `po.create`, `grn.create`, `supplier.manage`, `report.inventory` (pembelian) |
| Batasan | Tidak approve PO sendiri (pemisahan tugas); tidak adjust stok/opname; tidak akses keuangan |

## 3. Widget / KPI Utama

- **PO Aktif** — jumlah PO yang belum selesai (draft, menunggu approval, dikirim).
- **PO Menunggu Approval** — PO yang butuh persetujuan (area/owner).
- **Nilai Pembelian Bulan Ini** — total nilai PO bulan berjalan.
- **Pengiriman Terlambat** — jumlah PO yang melewati estimasi tanggal terima.
- **Permintaan Reorder** — jumlah item stok rendah yang menunggu dibuatkan PO.
- **Rating Supplier** — skor rata-rata performa supplier.

## 4. Tabel & Chart

- **Tabel PO aktif** — nomor PO, supplier, cabang/gudang, nilai, status, estimasi kirim.
- **Tabel status pengiriman** — draft → terkirim → sebagian diterima → diterima (GRN).
- **Tabel performa supplier** — ketepatan waktu, akurasi qty, harga, rating.
- **Tabel harga beli** — item, harga beli terakhir, rata-rata bergerak, supplier, tren harga.
- **Chart tren harga beli** — pergerakan harga per item/kategori.
- **Tabel reorder** — item stok rendah dari gudang (link ke pembuatan PO).

## 5. Layout Wireframe

```
┌──────────────────────────────────────────────────────────────────────┐
│  Header: Cabang ▾  ·  Supplier ▾  ·  [Buat PO]  ·  [Terima Barang]  │
├──────────────────────────────────────────────────────────────────────┤
│  [PO Aktif]  [Menunggu Approval]  [Nilai Beli]  [Terlambat]  [Rating]│
├───────────────────────────────┬──────────────────────────────────────┤
│  PO Aktif (table)             │  Status Pengiriman (timeline)        │
├───────────────────────────────┴──────────────────────────────────────┤
│  Performa Supplier  │  Harga Beli  │  Permintaan Reorder             │
└──────────────────────────────────────────────────────────────────────┘
```

## 6. Aksi yang Dapat Dilakukan

- **Buat PO** (draft) dan **ajukan approval** (ke area/owner sesuai nilai).
- **Terima barang (GRN)** dari PO — mencatat mutasi `grin_in` ke gudang.
- **Kelola supplier** — tambah/edit data, kontrak, dan harga.
- **Bandingkan & perbarui harga beli** per item/supplier.
- **Konversi permintaan reorder** gudang menjadi PO.
- **Export laporan pembelian** (nilai, volume, per supplier).

## 7. Filter

| Filter | Keterangan |
|---|---|
| Cabang / Gudang | Semua / spesifik (sesuai konfigurasi scope) |
| Supplier | Semua / supplier spesifik |
| Status PO | Draft / menunggu approval / dikirim / sebagian diterima / diterima / selesai |
| Periode | Hari ini, 7 hari, 30 hari, bulan berjalan, kustom |
| Kategori item | Bahan baku per kategori |

## 8. Sumber Data

- **PO & pengiriman:** tabel purchase order + status penerimaan (GRN).
- **Performa supplier:** data PO + GRN (ketepatan tanggal, akurasi qty).
- **Harga beli:** riwayat harga beli dari GRN (rata-rata bergerak).
- **Reorder:** item stok rendah dari dashboard gudang.

## 9. Referensi Role Terkait

- **Gudang** — penerimaan barang (GRN) dan permintaan reorder ([`gudang.md`](gudang.md)).
- **Branch Manager** — PO cabang dengan batas nilai approval ([`branch-manager.md`](branch-manager.md)).
- **Area Manager / Owner** — approval PO besar ([`area-manager.md`](area-manager.md), [`owner.md`](owner.md)).
- **Finance** — read-only laporan pembelian untuk costing ([`finance.md`](finance.md)).
