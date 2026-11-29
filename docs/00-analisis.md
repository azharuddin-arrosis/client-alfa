# 00 — Analisis Bisnis & Domain

## 1. Ringkasan

Aplikasi manajemen restoran untuk satu grup dengan **20+ cabang**, menyatukan dua domain inti: **Point of Sale (POS)** dan **Inventory Management**, dengan kebutuhan kritis **offline-first**.

## 2. Model Bisnis

- **Single-tenant**: satu organisasi (satu owner), banyak cabang. Tidak ada isolasi antar brand.
- **Hierarki organisasi**:
  ```
  Owner (grup)
    └── Area / Regional
          └── Cabang (Store)
                ├── Gudang cabang (bisa >1, mis. dry store + cold store)
                └── Staff operasional
  ```
- **Gudang pusat** berperan sebagai hub distribusi ke cabang (transfer/GRN).

## 3. Domain Utama

### 3.1 Point of Sale (POS)
Mengelola penjualan dari pesanan hingga pembayaran, untuk semua model layanan:
- **Dine-in / Full service**: meja, waiter, kirim dapur, bill per meja, split bill.
- **Takeaway / Self-order QR**: pelanggan scan QR, pesan sendiri, ambil counter.
- **Delivery**: agregator (GoFood/GrabFood) atau delivery internal.
- **Drive-thru / QSR**: antrean cepat, display dapur, menu combo.

Sub-domain POS: order, meja, pembayaran (multi-metode), pajak, loyalty/promo, shift/kasir, KDS (kitchen display).

### 3.2 Inventory Management
Mengelola stok bahan baku dan produk dari hulu (purchase) ke hilir (konsumsi via POS):
- **Bahan baku & resep (BOM)**: resep mendefinisikan komposisi produk jadi.
- **Multi-gudang**: gudang pusat + gudang per cabang.
- **Transfer**: perpindahan stok antar gudang/cabang (GRN).
- **Stock opname**: penghitungan fisik berkala + adjustment.
- **Waste/spoilage**: bahan rusak/kedaluwarsa.
- **Purchase**: PO, penerimaan barang, supplier, harga beli.

### 3.3 Autentikasi & Otorisasi (RBAC)
Autentikasi terpusat + otorisasi berbasis peran dengan **cakupan data per cabang**.

### 3.4 Pelaporan & Dashboard
Pelaporan agregat lintas cabang + dashboard per peran.

## 4. Aktor / Pengguna

| Aktor | Peran | Cakupan |
|---|---|---|
| Owner | Super Admin | Semua cabang |
| Area Manager | Regional | Cabang di area |
| Branch Manager | Store | Satu cabang |
| Kasir | Cashier | Satu cabang, shift |
| Waiter | Pramusaji | Satu cabang |
| Kitchen | Chef | Satu cabang |
| Inventory staff | Gudang | Cabang/gudang |
| Purchasing | Pembelian | Sesuai wewenang |
| Finance | Akuntansi | Semua (read + approval) |

## 5. Kebutuhan Non-Fungsional Utama

| Aspek | Kebutuhan |
|---|---|
| Offline-first | POS transaksi penuh tanpa internet; sync saat online |
| Skala | 20+ cabang, ratusan transaksi/hari/cabang |
| Keamanan | Isolasi data per cabang, RBAC ketat, audit trail |
| Audit | Semua perubahan stok & uang tercatat (who/when/what) |
| Kinerja | KDS realtime (< 1 detik), laporan agregat responsif |
| Ketersediaan | Cabang tetap operasional walau pusat/offline |

## 6. Entitas Inti (Domain Model ringkas)

```
Organisasi
├── Area
├── Cabang (branch_id)
│   ├── Gudang
│   ├── User (staff, dengan role + scope)
│   ├── Meja
│   └── Shift
├── Menu
│   ├── Kategori
│   └── Produk (item jual)
├── Resep (BOM) → BahanBaku (ingredient)
├── Stok (per gudang, per bahan/produk)
├── Transfer (antar gudang)
├── StockOpname
├── Waste
├── Supplier
├── PurchaseOrder → PenerimaanBarang (GRN)
├── Order (POS) → OrderItem
├── Pembayaran → MetodePembayaran
├── Pajak (PPN, PB1)
└── Loyalty (Member, Poin, Voucher, Promo)
```

## 7. Pertanyaan Terbuka (untuk validasi klien)

1. Apakah ada **central kitchen** (produksi terpusat) selain gudang pusat?
2. Apakah **menu & harga** sama di semua cabang atau per cabang?
3. Apakah transfer antar cabang boleh langsung (cabang ke cabang) atau wajib lewat gudang pusat?
4. Apakah pembelian (PO) dilakukan terpusat atau tiap cabang bisa beli sendiri?
5. Apakah loyalty/membership berlaku lintas cabang (poin gabungan)?
6. Apakah ada kebutuhan **multi-shift** dan **split bill** spesifik?
