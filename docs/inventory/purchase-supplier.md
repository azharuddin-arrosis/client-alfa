# Purchase & Supplier

## 1. Tujuan

Mengelola supplier dan harga beli, serta menjalankan alur pembelian (Purchase Order) dari draft hingga penerimaan barang (GRN) — dengan persetujuan berbasis nilai, dukungan penerimaan parsial dan retur, serta integrasi ke mutasi `grn_in` dan perhitungan nilai stok moving average.

## 2. Aktor

| Aktor | Peran |
|---|---|
| Purchasing | Membuat PO, mengelola supplier & harga beli |
| Gudang (Inventory) | Menerima barang (GRN), membuat PO cabang (bila dikonfigurasi) |
| Branch Manager | Membuat PO cabang, approve PO (batas nilai) |
| Area Manager | Approve PO dalam areanya |
| Owner | Approve PO bernilai besar |
| Finance | Read-only + pemantauan nilai pembelian |
| Sistem | Membuat mutasi `grn_in`, memperbarui moving average |

Izin: `po.create` (Owner, Area, BranchMgr, Gudang, Purchasing); `po.approve` (Owner, Area, BranchMgr); `grn.create` (Owner, Area, BranchMgr, Gudang, Purchasing); `supplier.manage` (Owner, Area, Purchasing). **Pemisahan tugas**: pembuat PO tidak boleh approve PO sendiri; pembuat PO tidak boleh menerima barang (opsional konfigurasi).

## 3. Siklus Purchase Order

```mermaid
flowchart LR
    A["Draft PO"] --> B["Diajukan approval"] --> C{"Approve (batas nilai)?"}
    C -- disetujui --> D["Dikirim ke supplier"]
    D --> E["Diterima / GRN (grn_in)"]
    E --> F["Selesai"]
    C -- ditolak --> G["Revisi / batal"]
    E -. parsial .-> E
    E -. retur .-> H["Retur (return_in)"]
```

## 4. Rincian Proses

### 4.1 Kelola Supplier & Harga Beli

- `supplier.manage` hanya dipegang Purchasing (dan Owner/Area) — menambah, mengubah, menonaktifkan supplier.
- **Harga beli** hanya bisa dilihat/diubah oleh Purchasing dan Manager (pemisahan dengan Gudang yang hanya melihat kuantitas).
- Setiap bahan dapat memiliki harga beli per supplier (multi-supplier) untuk perbandingan.

### 4.2 Pembuatan PO (Draft)

- Purchasing (atau Branch Manager untuk kebutuhan cabang) membuat PO: pilih supplier, daftar item + kuantitas + harga satuan.
- Sistem menghitung **nilai total PO**.

### 4.3 Persetujuan PO (Berdasarkan Nilai)

| Nilai PO | Approver |
|---|---|
| ≤ batas Branch Manager | Branch Manager |
| ≤ batas Area Manager | Area Manager |
| > batas Area Manager | Owner |

- **Pembuat PO tidak boleh menyetujui PO-nya sendiri.**
- PO disetujui → status `approved`; ditolak → `rejected` (revisi/batal).

### 4.4 Pengiriman & Penerimaan (GRN)

- PO yang disetujui dikirim ke supplier; supplier mengirim barang.
- Petugas Gudang/Purchasing melakukan **GRN** (`grn.create`): konfirmasi kuantitas aktual diterima.
- Setiap item yang diterima menciptakan mutasi `grn_in` (delta positif) di gudang penerima.
- **Penerimaan parsial** diizinkan: GRN sebagian, PO tetap `partially_received` sampai lengkap.

### 4.5 Dampak ke Nilai Stok (Moving Average)

- Harga beli aktual dari GRN memperbarui **moving average** bahan:
  ```
  avg_baru = ( (stok_lama × avg_lama) + (qty_terima × harga_beli) ) / (stok_lama + qty_terima)
  ```
- Perubahan nilai stok otomatis; memengaruhi HPP produk (lihat [`bom-recipe.md`](bom-recipe.md)).

### 4.6 Retur

- Barang diterima tidak sesuai/rusak → retur ke supplier, dicatat sebagai mutasi `return_in` (koreksi/kembali) atau pengurangan saat GRN.
- Retur bernilai besar mengikuti approval berjenjang seperti PO.

### 4.7 Par Level & Reorder Point

- Tiap item punya `par_level` (stok target) dan `reorder_point` (batas minimum) per gudang.
- Stok ≤ reorder point → sistem menghasilkan **suggested order** (qty menaikkan stok ke par level).
- Perhitungan memperhitungkan lead time supplier + pola penjualan (agar tidak kehabisan di jam sibuk/peak hours).

### 4.8 Direct Store Delivery (DSD)

- Supplier mengirim langsung ke cabang tanpa lewat gudang pusat (bahan segar: sayur, ikan).
- DSD = penerimaan langsung ke cabang → mutasi `grn_in` di cabang tersebut.
- **Wajib unggah foto bukti timbangan/nota**; catat supplier, item, qty, harga, PIC penerima.
- Dapat diinput offline lalu sync (outbox + `client_uuid`).

## 5. Diagram Persetujuan & Penerimaan

```mermaid
sequenceDiagram
    participant P as Purchasing
    participant BM as Branch Manager
    participant AM as Area Manager / Owner
    participant G as Gudang
    participant S as Sistem

    P->>S: buat PO (draft)
    P->>BM: ajukan approval (nilai ≤ batas BM)
    BM-->>S: disetujui
    Note over AM: nilai > batas BM → naik ke Area/Owner
    AM-->>S: disetujui (nilai besar)
    S->>G: kirim ke supplier, barang datang
    G->>S: GRN — konfirmasi qty & harga aktual
    S->>S: mutasi grn_in + update moving average
    S-->>P: status PO selesai / partially_received
```

## 6. Handling Offline

1. PO dibuat offline di **IndexedDB + outbox**.
2. GRN dapat dilakukan offline; mutasi `grn_in` diterapkan lokal (optimistic) dan memperbarui moving average lokal.
3. Saat online, disinkronkan dengan `client_uuid` idempoten; konflik diselesaikan **last-write-wins + `branch_sequence`**.
4. Approval PO besar diantrekan sampai approver online.

## 7. Aturan Bisnis

1. **Harga beli** hanya Purchasing/Manager yang bisa lihat/edit.
2. **Pemisahan tugas**: pembuat PO ≠ approver PO; pembuat PO ≠ penerima barang (opsional).
3. **Persetujuan PO berdasarkan nilai** dengan batas per role (BranchMgr → Area → Owner).
4. **Penerimaan parsial** diizinkan; PO ditutup saat semua item diterima.
5. Mutasi `grn_in` memperbarui **moving average**; perubahan tidak retroaktif ke transaksi lama.
6. **Stok tidak boleh negatif** — GRN hanya menambah stok, tidak mengurangi.
7. Supplier nonaktif tidak bisa dipilih untuk PO baru.

## 8. Edge Case

| Kasus | Perilaku |
|---|---|
| PO dibuat tanpa supplier aktif | Ditolak — supplier harus aktif |
| Pembuat PO mencoba approve sendiri | Ditolak (pemisahan tugas) + audit |
| Nilai PO melebihi batas approver | Naik ke approver level berikutnya |
| Penerimaan lebih dari yang dipesan | Ditolak atau dicatat selisih dengan approval |
| Penerimaan kurang dari yang dipesan | GRN parsial; PO `partially_received` |
| Barang diterima rusak | Retur (`return_in`) atau pengurangan GRN |
| Harga beli berubah saat GRN vs PO | Pakai harga aktual GRN; selisih dicatat |
| PO offline lalu sync bentrok | last-write-wins + `branch_sequence` |

## 9. Test Case Terkait

Lihat [`../test-case/test-purchase.md`](../test-case/test-purchase.md) untuk validasi supplier, harga beli, alur PO, approval berbasis nilai, penerimaan parsial, retur, dan integrasi moving average.
