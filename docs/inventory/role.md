# Peran di Inventory — Pemisahan Tugas & Izin

## 1. Tujuan

Dokumen ini menjabarkan peran-peran yang terlibat dalam modul inventory, izin spesifik yang mereka pegang, batasan yang melekat, dan aturan pemisahan tugas (segregation of duties) untuk mencegah penyalahgunaan. Dokumen ini melengkapi matriks RBAC umum di [`../rbac/rbac.md`](../rbac/rbac.md) dengan fokus khusus pada alur stok: pembelian, penerimaan, transfer, opname, waste, dan penyesuaian.

## 2. Prinsip Umum

1. **Least privilege** — setiap peran hanya memegang izin minimum untuk tugasnya.
2. **Data-level scope** — izin saja tidak cukup; akses baris stok dibatasi `branch_id` sesuai cakupan peran (lihat [`../rbac/rbac.md`](../rbac/rbac.md)).
3. **Pemisahan tugas** — tidak ada satu orang yang bisa menyelesaikan seluruh rantai transaksi sendirian. Pemisahan yang wajib dan yang bersifat opsional dijelaskan pada §5.
4. **Audit penuh** — setiap mutasi stok mencatat `user_id`, waktu, referensi, dan `client_uuid` sehingga selalu dapat ditelusuri siapa melakukan apa.

## 3. Ringkasan Peran & Izin Inventory

| Peran | Izin inventory inti | Sifat |
|---|---|---|
| **Owner / Super Admin** | Semua (`stock.read`, `stock.adjust`, `stock.transfer`, `stock.opname`, `stock.waste`, `po.create`, `po.approve`, `grn.create`, `supplier.manage`) | Kendali penuh, lintas cabang |
| **Area Manager** | `stock.read`, `stock.adjust`, `stock.transfer`, `stock.opname`, `stock.waste`, `po.create`, `po.approve` (areanya), `grn.create`, `supplier.manage` | Lintas cabang dalam satu area |
| **Branch Manager** | `stock.read`, `stock.adjust`, `stock.opname`, `stock.waste`, `stock.transfer`, `po.create`, `po.approve` (batas nilai), `grn.create` | Satu cabang |
| **Gudang (Inventory)** | `stock.read`, `stock.adjust`, `stock.opname`, `stock.waste`, `stock.transfer`, `grn.create`, `recipe.read` | Operator harian, satu cabang/gudang |
| **Purchasing** | `po.create`, `grn.create`, `supplier.manage`, `report.inventory` (pembelian) | Lintas cabang (terpusat) |
| **Finance** | `report.inventory` (R), `reconcile.approve`, approval selisih besar | Read-only + approval |
| **Sistem (POS)** | Konsumen stok otomatis via resep (`sale_out`) | Non-manusia, otomatis |

Peran **Kasir**, **Waiter**, dan **Kitchen** tidak memiliki izin inventory sama sekali (`—` pada seluruh permission `stock.*`), sesuai matriks RBAC. Kitchen hanya membaca antrean order, tanpa akses stok.

## 4. Penjabaran Per Peran

### 4.1 Gudang (Inventory Operator)

- **Tanggung jawab**: penerimaan barang (GRN), stock opname, pencatatan waste, transfer antar gudang, dan penyesuaian stok rutin.
- **Scope**: cabang/gudang tempat dia bertugas (`branch_id`).
- **Izin**: `stock.read`, `stock.adjust`, `stock.opname`, `stock.waste`, `stock.transfer`, `grn.create`, `recipe.read` (melihat resep untuk memahami konsumsi bahan), `report.inventory`.
- **Batasan**:
  - Tidak bisa memproses POS atau pembayaran.
  - Tidak bisa membuat/menyetujui PO (kecuali konfigurasi cabang mengizinkan gudang membuat PO; lihat `po.create` di matriks yang mencentang Gudang).
  - **Selisih opname di atas ambang wajib approval** Manager/Finance — Gudang tidak boleh menutup selisih besar sendirian.
  - Tidak bisa melihat harga beli kecuali kebijakan cabang mengizinkan (harga beli umumnya dibatasi ke Purchasing/Manager).

### 4.2 Branch Manager

- **Tanggung jawab**: mengawasi operasional stok satu cabang dan menyetujui penyesuaian/PO dalam batas nilai.
- **Scope**: satu cabang.
- **Izin**: `stock.adjust`, `stock.opname`, `stock.waste`, `stock.transfer`, `po.create`, `po.approve` (batas nilai), `grn.create`, `report.sales` & `report.inventory` (cabang).
- **Batasan**:
  - Approve PO dibatasi nilai (di atas batas naik ke Area/Owner).
  - Tidak bisa mengelola supplier, pajak, atau cabang.
  - Tidak bisa approve selisih opname yang dia buat sendiri (pemisahan tugas).

### 4.3 Purchasing

- **Tanggung jawab**: membuat PO, mengelola supplier dan harga beli.
- **Scope**: semua cabang (terpusat) atau per cabang sesuai konfigurasi.
- **Izin**: `po.create`, `grn.create`, `supplier.manage`, `report.inventory` (pembelian).
- **Batasan**:
  - **Tidak bisa approve PO sendiri** — pemisahan tugas wajib.
  - Tidak bisa adjust stok atau melakukan opname.
  - Tidak bisa mengakses laporan keuangan.

### 4.4 Owner / Super Admin & Area Manager

- **Tanggung jawab**: persetujuan tingkat tinggi dan pengawasan lintas cabang.
- **Owner** berwenang penuh atas semua cabang; **Area Manager** berwenang dalam areanya.
- **Peran approval**: menyetujui PO bernilai besar (di atas batas Branch Manager) dan selisih opname/penyesuaian besar.
- **Batasan Area Manager**: tidak bisa akses cabang di luar area; tidak bisa `branch.manage`/`tax.manage`; tidak bisa approve rekonsiliasi keuangan.

### 4.5 Finance / Accounting

- **Tanggung jawab**: laporan keuangan, rekonsiliasi, pajak.
- **Scope**: semua cabang (read-only + approval).
- **Izin inventory**: `report.inventory` (baca), `reconcile.approve`, dan berperan sebagai **approver kedua** untuk selisih opname/penyesuaian nilai besar.
- **Batasan**: tidak bisa membuat/mengubah transaksi stok; tidak bisa adjust stok; tidak bisa kelola menu/promo.

### 4.6 Sistem / POS

- **Tanggung jawab**: memotong stok otomatis saat penjualan melalui resep (BOM).
- **Mekanisme**: setiap item terjual memicu mutasi `sale_out` (delta negatif) untuk setiap bahan dalam resepnya.
- **Sifat**: bukan pengguna manusia; dijalankan oleh sistem secara otomatis, namun tetap mencatat `user_id` sistem dan `ref_id` order untuk audit.

## 5. Pemisahan Tugas (Segregation of Duties)

Aturan pemisahan tugas mencegah satu aktor mengendalikan seluruh siklus transaksi:

| Aturan | Sifat | Keterangan |
|---|---|---|
| Pembuat PO ≠ penerima barang (GRN) | Opsional (konfigurasi) | Bila diaktifkan, user yang membuat PO tidak bisa melakukan GRN atas PO yang sama |
| Pembuat opname ≠ approver selisihnya | **Wajib** | Gudang yang menghitung tidak boleh menyetujui selisih hasil hitungannya sendiri |
| Pembuat PO ≠ approver PO | **Wajib** | Purchasing membuat, Manager/Area/Owner menyetujui |
| Penerima barang ≠ pencatat nilai/harga | Wajib (praktis) | GRN mencatat kuantitas; harga beli final dikelola Purchasing/Manager |
| Pencatat waste ≠ approver waste besar | Wajib | Waste di atas ambang butuh approval Manager |

## 6. Diagram Alur Otorisasi Inventory

```mermaid
flowchart TD
    U[User + role + permission] --> G{Permission aksi?}
    G -- ditolak --> R403[403 Forbidden]
    G -- diizinkan --> S{Scope branch_id?}
    S -- di luar cakupan --> R403
    S -- sesuai --> SOD{Cek pemisahan tugas}
    SOD -- konflik --> D[Blokir + catat audit]
    SOD -- lolos --> D2[Jalankan operasi stok]
    D2 --> A[Audit trail: user, waktu, client_uuid]
```

## 7. Aturan Bisnis

1. Semua izin inventory mengikuti **default deny** — aksi ditolak kecuali diizinkan eksplisit.
2. Akses data stok selalu difilter `branch_id` sesuai cakupan role.
3. Setiap mutasi stok wajib mencatat identitas pengguna untuk audit.
4. Selisih/penyesuaian nilai besar membutuhkan lapis approval berjenjang: Gudang → Manager → Area/Owner/Finance.
5. Pemisahan tugas wajib diberlakukan pada opname dan approval PO.

## 8. Edge Case

| Kasus | Perilaku |
|---|---|
| User dengan role ganda (mis. Gudang + Manager) | Permission gabungan; pemisahan tugas tetap dicek per aksi, bukan per role |
| User pindah cabang | `branch_id`/scope diperbarui; token lama scope berubah saat re-login |
| Percobaan akses lintas cabang tanpa izin | 403 + audit (percobaan dicatat) |
| Purchasing mencoba approve PO buatannya | Ditolak (pemisahan tugas) + audit |
| Role dinonaktifkan | Izin hilang seketika saat token refresh |

## 9. Test Case Terkait

Lihat [`../test-case/test-inventory.md`](../test-case/test-inventory.md) untuk validasi izin dan pemisahan tugas per peran.
