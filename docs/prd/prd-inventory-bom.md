# PRD — Resep / BOM & Costing (Inventory)

| Field | Nilai |
|---|---|
| Kode PRD | PRD-06 |
| Domain | Inventory |
| Status | Draft |
| Versi | 1.0 |
| Tanggal | 2026-11-29 |
| Terkait | `docs/inventory/inventory.md`, `docs/rbac/rbac.md`, `docs/pos/pos.md` |

---

## 1. Ringkasan & Tujuan

PRD ini mendefinisikan pengelolaan **resep (Bill of Materials / BOM)** yang menghubungkan bahan baku dengan produk jadi, termasuk perhitungan **costing** menggunakan metode rata-rata bergerak (moving average).

**Tujuan utama:**

1. Mendefinisikan komposisi bahan baku setiap produk jadi (menu item) secara terstruktur dan ber-versi.
2. Menghitung **biaya pokok (costing)** tiap produk berdasarkan harga beli rata-rata bergerak bahan bakunya.
3. Menjadi dasar pemotongan stok otomatis saat penjualan POS (mutasi `sale_out`).
4. Mengelola satuan (Unit of Measure) dan konversinya agar resep konsisten dengan pembelian.

## 2. Latar Belakang

Akurasi costing adalah inti profitabilitas restoran. Tanpa resep yang terstandar, biaya bahan per porsi tidak terkendali dan margin tidak dapat dipantau. Resep juga menjadi jembatan antara POS (produk yang dijual) dan Inventory (bahan baku yang dibeli): setiap penjualan memicu pengurangan stok bahan baku sesuai resep. Karena harga beli bahan berfluktuasi, costing memakai rata-rata bergerak agar mencerminkan nilai stok terkini secara wajar.

## 3. User Story Utama

| # | Sebagai | Saya ingin | Sehingga |
|---|---|---|---|
| US-1 | Gudang/Branch Manager | membuat resep produk jadi dari daftar bahan baku | komposisi & costing tercatat |
| US-2 | Gudang | mengubah resep (versi baru) | perubahan tidak merusak histori costing lama |
| US-3 | Branch Manager | melihat costing tiap produk | margin dapat dipantau |
| US-4 | Purchasing | melihat harga beli bahan dalam costing | harga beli terkendali |
| US-5 | Sistem (POS) | membaca resep saat order dibayar | stok bahan terpotong otomatis |

## 4. Acceptance Criteria

- [ ] **AC-1** — Setiap produk jadi dapat memiliki satu resep aktif yang terdiri atas satu atau lebih bahan baku dengan kuantitas dan satuan.
- [ ] **AC-2** — Setiap bahan baku memiliki satuan dasar (kg/liter/pcs) dan aturan konversi (mis. 1 karton = 24 pcs); resep memakai satuan kecil, pembelian boleh satuan besar.
- [ ] **AC-3** — Costing produk dihitung dari total (kuantitas bahan × harga beli rata-rata bergerak bahan) dan tersimpan pada versi resep saat itu.
- [ ] **AC-4** — Perubahan resep menciptakan **versi baru** dan tidak mengubah costing/histori resep lama.
- [ ] **AC-5** — Resep tidak dapat disimpan bila mengandung bahan yang belum terdefinisi atau kuantitas ≤ 0 (validasi).
- [ ] **AC-6** — Hanya peran dengan izin `recipe.manage` (Owner/Area/Branch Manager/Gudang) yang dapat membuat/mengubah resep; Finance read-only.
- [ ] **AC-7** — Saat order dibayar, sistem membaca resep aktif dan memicu mutasi `sale_out` untuk setiap bahan sesuai kuantitas terjual.
- [ ] **AC-8** — Harga beli bahan hanya dapat dilihat/diubah oleh Purchasing/Manager (izin terbatas).
- [ ] **AC-9** — Setiap perubahan resep tercatat di audit trail (siapa, kapan, versi, perubahan).

## 5. Kebutuhan Fungsional

### 5.1 Master Bahan Baku & Produk
1. **Bahan baku (ingredient):** barang dibeli & disimpan (ayam, beras, minyak), punya satuan + konversi.
2. **Produk jadi (menu item):** barang dijual (Ayam Bakar), terhubung resep.

### 5.2 Struktur Resep (BOM)
1. Resep = daftar bahan + kuantitas + satuan per 1 porsi produk.
2. Versi resep aktif + riwayat versi.
3. Validasi komposisi (bahan terdefinisi, qty > 0).

### 5.3 Costing
1. Costing = Σ (qty bahan × harga rata-rata bergerak bahan).
2. Metode **moving average** diperbarui dari harga beli GRN.
3. Penyimpanan costing per versi resep.

### 5.4 Interaksi POS
1. Order dibayar → baca resep aktif → mutasi `sale_out` per bahan.
2. Stok berkurang real-time; alert stok rendah bila di bawah ambang.

## 6. Kebutuhan Non-Fungsional

- **Akurasi:** costing konsisten dengan nilai stok (moving average).
- **Audit:** seluruh perubahan resep terversi dan tercatat.
- **Keamanan:** harga beli hanya untuk peran berwenang.
- **Offline:** resep di-cache klien agar pemotongan stok lokal tetap berjalan saat offline.
- **Kinerja:** pembacaan resep untuk pemotongan stok ≤ 100 ms per order.

## 7. Dependensi / Integrasi

- **Inventory (stok & mutasi):** bahan baku dan mutasi `sale_out`.
- **Purchase (`prd-inventory-purchase.md`):** harga beli dari GRN untuk moving average.
- **POS Order (`prd-pos-order.md`):** pemotongan stok saat order dibayar.
- **RBAC (`prd-rbac.md`):** izin `recipe.manage`, `recipe.read`.

## 8. Prioritas (MoSCoW)

| Kebutuhan | Prioritas |
|---|---|
| Master bahan baku & produk | **Must** |
| Struktur resep (BOM) + validasi | **Must** |
| Costing moving average | **Must** |
| Pemotongan stok via resep saat penjualan | **Must** |
| Satuan + konversi UoM | **Must** |
| Versi resep | **Should** |
| Cache resep untuk offline | **Should** |
| Alert stok rendah | **Should** |
| Laporan margin per produk | **Could** |
