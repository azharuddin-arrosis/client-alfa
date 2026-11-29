# Dashboard Branch Manager — Operasional Harian Cabang

> **Role:** Store / Branch Manager
> **Cakupan data:** Satu cabang
> **Dokumen terkait:** [`../rbac/role.md`](../rbac/role.md) · [`../rbac/rbac.md`](../rbac/rbac.md) · [`../pos/pos.md`](../pos/pos.md) · [`../inventory/inventory.md`](../inventory/inventory.md)

## 1. Tujuan

Dashboard Branch Manager mengelola **operasional harian satu cabang** secara menyeluruh. Tujuannya:

- Memantau **penjualan harian** dan **shift yang sedang berjalan**.
- Mengawasi **stok cabang** dan menindaklanjuti **stok rendah** sebelum kehabisan.
- Menilai **kinerja staff** (kasir/waiter) per shift.
- Mengontrol **void dan diskon** untuk menekan kebocoran pendapatan.

## 2. Siapa yang Melihat

| Aspek | Keterangan |
|---|---|
| Role | `Branch Manager` |
| Scope | Satu cabang (branch_id cabang tempat bekerja) |
| Sifat akses | Manage menu (cabang), void/diskon dengan batas lebih tinggi, stock adjust/opname/waste/transfer, PO (batas nilai), laporan penjualan & inventori |
| Batasan | Satu cabang saja; approve PO dibatasi nilai; tidak kelola supplier/pajak/branch |

## 3. Widget / KPI Utama

- **Penjualan Hari Ini** — omzet cabang hari ini vs kemarin (DoD).
- **Shift Berjalan** — status shift aktif (terbuka/tertutup), kasir bertugas, waktu mulai.
- **Jumlah Transaksi Hari Ini** — order `CLOSED` dalam cabang.
- **Item Stok Rendah** — jumlah bahan baku di bawah ambang (butuh reorder).
- **Nilai Void Hari Ini** — total nilai order yang dibatalkan beserta alasannya.
- **Nilai Diskon Hari Ini** — total diskon yang diberikan (promo + manual).
- **Kinerja Staff Terbaik** — kasir/waiter dengan nilai penjualan tertinggi.

## 4. Tabel & Chart

- **Chart penjualan per jam** — distribusi omzet sepanjang hari (identifikasi jam sibuk).
- **Tabel stok cabang & stok rendah** — item, stok saat ini, ambang, gudang.
- **Tabel kinerja staff** — nama, shift, jumlah transaksi, nilai penjualan, void, diskon.
- **Tabel void & diskon** — daftar transaksi void/diskon dengan alasan dan user.
- **Tabel ringkasan shift** — per shift: total per metode, setoran, selisih.
- **Chart top produk cabang** — menu terlaris di cabang.

## 5. Layout Wireframe

```
┌──────────────────────────────────────────────────────────────────────┐
│  Header: Periode ▾ (default hari ini)  ·  Shift ▾  ·  [Export]       │
├──────────────────────────────────────────────────────────────────────┤
│  [Penjualan]  [Transaksi]  [Void]  [Diskon]  [Stok Rendah]  [Shift]  │
├───────────────────────────────┬──────────────────────────────────────┤
│  Penjualan per Jam (bar)      │  Stok Rendah (list, butuh reorder)   │
├───────────────────────────────┴──────────────────────────────────────┤
│  Kinerja Staff (table)  │  Void & Diskon (table)  │  Top Produk      │
└──────────────────────────────────────────────────────────────────────┘
```

## 6. Aksi yang Dapat Dilakukan

- **Approve void/diskon** yang melebihi batas kasir.
- **Approve selisih opname besar** dan **adjustment stok** (`stock.adjust`).
- **Approve PO** cabang (sesuai batas nilai; di atas batas diteruskan ke Area/Owner).
- **Buat transfer antar gudang** dalam cabang atau ke cabang lain (koordinasi area).
- **Manage menu & promo** untuk cabang.
- **Tutup/awasi shift** dan **rekap setoran kas** per shift.
- **Export** laporan penjualan & inventori cabang.

## 7. Filter

| Filter | Keterangan |
|---|---|
| Periode | Hari ini, kemarin, 7 hari, 30 hari, bulan berjalan, kustom |
| Shift | Semua shift / shift aktif / shift spesifik |
| Staff | Semua / kasir spesifik / waiter spesifik |
| Gudang | Semua gudang cabang / dry store / cold store |
| Kategori stok | Semua / stok rendah / habis |

## 8. Sumber Data

- **Penjualan & shift:** tabel order + payment + shift (domain POS), ter-filter `branch_id`.
- **Kinerja staff:** order + order_item dijoin ke `user_id` (kasir/waiter).
- **Void & diskon:** log void dan diskon dengan alasan + user.
- **Stok cabang:** `stock_mutations` + nilai stok per gudang cabang.

## 9. Referensi Role Terkait

- **Kasir** — operasional POS dan shift ([`kasir.md`](kasir.md)).
- **Waiter** — pesanan meja dan status bill ([`waiter.md`](waiter.md)).
- **Kitchen** — antrean produksi dapur ([`kitchen.md`](kitchen.md)).
- **Gudang** — detail stok, opname, waste ([`gudang.md`](gudang.md)).
- **Area Manager** — perbandingan antar cabang dalam area ([`area-manager.md`](area-manager.md)).
