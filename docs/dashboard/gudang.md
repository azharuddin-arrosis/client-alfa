# Dashboard Gudang — Stok Real-Time, Opname, Transfer & Waste

> **Role:** Inventory / Gudang
> **Cakupan data:** Cabang/gudang tempat bekerja
> **Dokumen terkait:** [`../rbac/role.md`](../rbac/role.md) · [`../rbac/rbac.md`](../rbac/rbac.md) · [`../inventory/inventory.md`](../inventory/inventory.md)

## 1. Tujuan

Dashboard Gudang adalah pusat kendali **pengelolaan stok fisik** di gudang/cabang. Tujuannya:

- Menampilkan **stok real-time per gudang** (bahan baku dan produk jadi).
- Memberi peringatan **stok rendah** sebelum kehabisan.
- Mengelola **opname terjadwal**, **transfer antar gudang**, dan **waste/spoilage**.
- Mendukung **penerimaan barang (GRN)** dari pembelian.

## 2. Siapa yang Melihat

| Aspek | Keterangan |
|---|---|
| Role | `Inventory / Gudang` |
| Scope | Cabang/gudang tempat bekerja |
| Sifat akses | `stock.read/adjust/opname/waste/transfer`, `grn.create`, `recipe.read`, `report.inventory` |
| Batasan | Tidak proses POS/pembayaran; selisih opname besar wajib approval manager |

## 3. Widget / KPI Utama

- **Total Item Stok** — jumlah SKU aktif di gudang.
- **Nilai Stok Gudang** — nilai total stok (rata-rata bergerak).
- **Item Stok Rendah** — item di bawah ambang reorder.
- **Item Kedaluwarsa / Hampir Kedaluwarsa** — item dengan tanggal kedaluwarsa dekat.
- **Opname Terjadwal** — daftar opname yang harus dilakukan hari ini/minggu ini.
- **Pending GRN** — penerimaan barang menunggu diproses.
- **Waste Bulan Ini** — nilai bahan terbuang.

## 4. Tabel & Chart

- **Tabel stok real-time per gudang** — item, satuan, stok, ambang, nilai, gudang.
- **Tabel stok rendah** — item yang butuh reorder (link ke Purchasing untuk PO).
- **Tabel opname** — jadwal, status (draft/selesai/approve), selisih.
- **Tabel transfer** — transfer draft/dikirim/diterima antar gudang.
- **Tabel waste** — item, alasan (rusak/kedaluwarsa/lainnya), nilai, foto.
- **Chart nilai stok per kategori** — bahan baku vs produk jadi per gudang.
- **Tabel mutasi terbaru** — riwayat `stock_mutations` per item.

## 5. Layout Wireframe

```
┌──────────────────────────────────────────────────────────────────────┐
│  Header: Gudang ▾  ·  Kategori ▾  ·  [Pindai/GRN]  ·  [Opname]       │
├──────────────────────────────────────────────────────────────────────┤
│  [Total Item]  [Nilai Stok]  [Stok Rendah]  [Kedaluwarsa]  [Waste]   │
├───────────────────────────────┬──────────────────────────────────────┤
│  Stok Real-Time (table)       │  Stok Rendah (list, reorder)         │
├───────────────────────────────┴──────────────────────────────────────┤
│  Opname Terjadwal  │  Transfer  │  Waste  │  Mutasi Terbaru          │
└──────────────────────────────────────────────────────────────────────┘
```

## 6. Aksi yang Dapat Dilakukan

- **Terima barang (GRN)** dari PO — mencatat mutasi `grn_in`.
- **Stock opname** — hitung fisik, input hasil, kirim selisih untuk approval.
- **Stock adjustment** — koreksi stok (selisih besar butuh approval manager).
- **Buat transfer** antar gudang/cabang (draft → kirim → terima).
- **Catat waste** — buang bahan rusak/kedaluwarsa dengan alasan + foto.
- **Lihat resep (BOM)** untuk memahami kebutuhan bahan.
- **Ajukan reorder** ke Purchasing (untuk item stok rendah).

## 7. Filter

| Filter | Keterangan |
|---|---|
| Gudang | Semua gudang cabang / dry store / cold store |
| Kategori | Bahan baku / produk jadi / kategori spesifik |
| Status stok | Semua / stok rendah / habis / kedaluwarsa |
| Jenis mutasi | grn_in / transfer / sale_out / opname_adjust / waste_out / return_in |
| Periode | Hari ini, 7 hari, 30 hari, kustom (untuk mutasi & waste) |

## 8. Sumber Data

- **Stok real-time:** `stock_mutations` (delta per item per gudang) diagregasi menjadi saldo terkini.
- **Nilai stok:** harga beli rata-rata bergerak per item.
- **Opname/transfer/waste:** tabel stock opname, transfer, waste domain Inventory.
- **GRN:** tabel penerimaan barang yang terhubung ke PO.
- **Kedaluwarsa:** tanggal kedaluwarsa per batch item (jika batch/lot diaktifkan).

## 9. Referensi Role Terkait

- **Branch Manager** — approval selisih opname & adjustment besar ([`branch-manager.md`](branch-manager.md)).
- **Purchasing** — pembuatan PO untuk item stok rendah ([`purchasing.md`](purchasing.md)).
- **Finance** — read-only stok & approval selisih besar ([`finance.md`](finance.md)).
- **Owner/Area** — laporan nilai stok & shrinkage ([`owner.md`](owner.md), [`area-manager.md`](area-manager.md)).
