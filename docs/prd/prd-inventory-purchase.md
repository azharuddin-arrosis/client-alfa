# PRD — Purchase Order & Supplier (Inventory)

| Field | Nilai |
|---|---|
| Kode PRD | PRD-10 |
| Domain | Inventory / Purchase |
| Status | Draft |
| Versi | 1.0 |
| Tanggal | 2026-11-29 |
| Terkait | `docs/inventory/inventory.md`, `docs/rbac/rbac.md`, `docs/01-arsitektur.md` |

---

## 1. Ringkasan & Tujuan

PRD ini mendefinisikan proses **purchase order (PO)**, **penerimaan barang (GRN)**, dan **manajemen supplier** sebagai hulu dari siklus stok.

**Tujuan utama:**

1. Memungkinkan pembuatan PO ke supplier secara terpusat atau per cabang (sesuai wewenang).
2. Menerapkan alur persetujuan PO berjenjang berdasarkan nilai.
3. Mencatat penerimaan barang (GRN) yang menambah stok dan memperbarui harga beli rata-rata bergerak.
4. Mengelola data supplier dan harga beli secara terkendali.

## 2. Latar Belakang

Pembelian yang tidak terdokumentasi membuat harga beli tidak terkontrol dan supplier tidak terseleksi. Alur PO → approval → GRN memastikan setiap barang yang masuk gudang memiliki jejak yang jelas, harga beli yang terekam (memperbarui costing), dan pemisahan tugas antara yang memesan dan yang menerima.

## 3. User Story Utama

| # | Sebagai | Saya ingin | Sehingga |
|---|---|---|---|
| US-1 | Purchasing | membuat PO ke supplier | kebutuhan pembelian terdokumentasi |
| US-2 | Purchasing | mengelola data supplier & harga beli | supplier & harga terkendali |
| US-3 | Branch Manager | menyetujui PO dalam batas nilainya | PO rutin cepat disetujui |
| US-4 | Area/Owner | menyetujui PO di atas nilai tertentu | pengadaan besar terkendali |
| US-5 | Gudang | menerima barang (GRN) sesuai PO | stok masuk dan harga beli terupdate |
| US-6 | Purchasing/Manager | memantau status PO & pengiriman | keterlambatan terdeteksi |

## 4. Acceptance Criteria

- [ ] **AC-1** — PO memiliki alur status: `draft → submitted → approved → (partial/fully) received → closed`, dengan cabang `rejected`.
- [ ] **AC-2** — PO di atas ambang nilai memerlukan approval area/owner; pembuat PO tidak dapat menyetujui PO-nya sendiri.
- [ ] **AC-3** — Penerimaan barang (GRN) menambah stok gudang melalui mutasi `grn_in` dan memperbarui harga beli rata-rata bergerak bahan.
- [ ] **AC-4** — GRN dapat dilakukan sebagian (partial receive); sisa PO tetap terlacak hingga diterima penuh atau ditutup.
- [ ] **AC-5** — Harga beli hanya dapat dilihat/diubah oleh Purchasing/Manager (izin `supplier.manage` / akses harga beli).
- [ ] **AC-6** — Data supplier tervalidasi (nama, kontak, NPWP/alamat minimal) dan dapat dinonaktifkan tanpa menghapus riwayat.
- [ ] **AC-7** — Pemisahan tugas: pembuat PO tidak dapat melakukan GRN pada PO yang sama (sesuai konfigurasi).
- [ ] **AC-8** — PO dan GRN offline tersimpan di outbox dan disinkronkan idempoten saat online (stok tidak dobel).
- [ ] **AC-9** — Seluruh proses PO (pembuatan, approval, penerimaan) tercatat di audit trail.

## 5. Kebutuhan Fungsional

### 5.1 Supplier
1. CRUD supplier: nama, kontak, alamat, NPWP.
2. Harga beli per bahan per supplier.
3. Nonaktifkan supplier (riwayat tetap terjaga).

### 5.2 Purchase Order
1. Buat PO (item, qty, harga, supplier, gudang tujuan).
2. Alur approval berjenjang berdasarkan nilai.
3. Status PO dapat dipantau.

### 5.3 Penerimaan Barang (GRN)
1. GRN terhadap PO (penuh/sebagian).
2. Mutasi `grn_in` + update harga beli rata-rata bergerak.
3. Selisih qty antara PO dan diterima dicatat.

### 5.4 Pelaporan
1. Laporan pembelian, performa supplier, status pengiriman.

## 6. Kebutuhan Non-Fungsional

- **Audit:** seluruh PO/GRN tercatat (siapa, kapan, nilai, referensi).
- **Keamanan:** harga beli terbatas; pemisahan tugas PO vs GRN.
- **Offline-first:** PO/GRN offline + sync idempoten.
- **Konsistensi:** GRN atomik (stok + harga beli + nilai rata-rata).

## 7. Dependensi / Integrasi

- **Inventory (stok & mutasi):** mutasi `grn_in`.
- **BOM/Costing (`prd-inventory-bom.md`):** harga beli memperbarui moving average.
- **RBAC (`prd-rbac.md`):** izin `po.create`, `po.approve`, `grn.create`, `supplier.manage`.
- **Pelaporan (`report.inventory`):** laporan pembelian.

## 8. Prioritas (MoSCoW)

| Kebutuhan | Prioritas |
|---|---|
| Manajemen supplier | **Must** |
| Pembuatan PO + alur status | **Must** |
| Approval PO berjenjang | **Must** |
| GRN + mutasi `grn_in` + update harga beli | **Must** |
| PO/GRN offline + sync idempoten | **Must** |
| Pembatasan akses harga beli | **Must** |
| Partial receive | **Should** |
| Pemisahan tugas PO vs GRN | **Should** |
| Laporan performa supplier | **Should** |
| Integrasi notifikasi ke supplier (email) | **Could** |
