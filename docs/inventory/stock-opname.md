# Stock Opname & Adjustment

## 1. Tujuan

Menyelaraskan catatan stok sistem dengan kondisi fisik di gudang melalui penghitungan berkala (stock opname), membandingkan selisih sistem vs fisik, dan menghasilkan penyesuaian (adjustment) yang terkontrol — otomatis untuk selisih kecil, dan wajib approval untuk selisih di atas ambang. Opname harus tetap dapat dijalankan saat offline.

## 2. Aktor

| Aktor | Peran |
|---|---|
| Gudang (Inventory) | Menghitung fisik, menginput hasil opname, mengajukan adjustment |
| Branch Manager | Menyetujui selisih di atas ambang |
| Owner / Area Manager | Menyetujui selisih bernilai besar |
| Finance | Approval selisih besar + pengawasan shrinkage |
| Sistem | Membandingkan sistem vs fisik, membuat mutasi `opname_adjust` |

Izin `stock.opname` dipegang Owner, Area Manager, Branch Manager, dan Gudang; Finance read-only (lihat matriks RBAC). **Pemisahan tugas**: pembuat opname tidak boleh menyetujui selisihnya sendiri.

## 3. Siklus Stock Opname

```mermaid
flowchart TD
    A["Jadwalkan opname (per gudang)"] --> B["Bekukan transaksi (opsional)"]
    B --> C["Hitung fisik per item"]
    C --> D["Input hasil opname"]
    D --> E["Sistem bandingkan: sistem vs fisik"]
    E --> F{"Selisih ≤ ambang?"}
    F -- ya --> G["Auto-adjust (mutasi opname_adjust)"]
    F -- tidak --> H["Ajukan approval"]
    H --> I{"Approval Manager/Finance?"}
    I -- disetujui --> G
    I -- ditolak --> J["Hitung ulang / tutup tanpa adjust"]
```

## 4. Rincian Proses

### 4.1 Perencanaan & Jadwal

- Opname dijadwalkan per gudang (mis. opname harian untuk bahan mahal, mingguan untuk semua, atau saat tutup shift).
- Opname dapat bersifat **penuh** (seluruh item) atau **parsial/sampling** (kategori atau item terpilih).
- Status siklus: `draft → in_progress → counted → reviewed → approved/auto → closed`.

### 4.2 Penghitungan Fisik

- Petugas Gudang menghitung fisik per item di gudang yang bersangkutan.
- Selama opname, sistem dapat **membekukan transaksi** pada gudang tersebut (opsional) agar angka stabil; transaksi POS tetap berjalan dan dicatat terpisah.

### 4.3 Input & Perbandingan

- Hasil fisik diinput per item (kuantitas + satuan).
- Sistem membaca **stok sistem** saat itu, lalu menghitung:
  ```
  selisih = fisik − sistem
  nilai_selisih = |selisih| × moving_average item
  ```

### 4.4 Threshold & Adjustment

- **Di bawah ambang**: sistem langsung membuat mutasi `opname_adjust` (auto-adjust).
- **Di atas ambang**: adjustment ditahan status `pending_approval`; wajib disetujui Manager (dan Finance untuk nilai besar) sebelum mutasi `opname_adjust` dibuat.
- Ambang diukur per item (kuantitas) dan/atau nilai (rupiah), dikonfigurasi per cabang.

### 4.5 Audit Trail

- Setiap opname mencatat: petugas, waktu, gudang, item, qty sistem, qty fisik, selisih, dan status.
- Mutasi `opname_adjust` mencatat `ref_id` opname, `user_id`, dan `client_uuid` untuk sync idempoten.

### 4.6 Par-Level Opname (Harian / Mingguan)

- Opname cepat harian/mingguan khusus bahan krusial & mahal (fast-moving: daging, kopi, susu).
- Konfigurasi daftar item opname + frekuensi (harian/mingguan) per gudang.
- Input cepat: hanya item dalam daftar; hitung fisik → bandingkan → selisih langsung tampil.

### 4.7 Variance Report (Theoretical vs Actual Usage)

Fitur inti untuk mendeteksi kebocoran (shrinkage) atau porsi tidak standar (over-portioning):

| Metrik | Rumus |
|---|---|
| **Theoretical Usage** | penjualan POS × resep (pemakaian seharusnya) |
| **Actual Usage** | stok awal + pembelian − stok akhir (hasil fisik) |
| **Variance** | actual − theoretical (selisih pemakaian) |

- Variance **positif** = pemakaian aktual lebih besar dari teoritis → indikasi shrinkage/over-portioning/pencurian.
- Ditampilkan per bahan per periode (harian/mingguan/bulanan) per gudang, dalam **qty** dan **rupiah** (cost).
- **Staff meal**, waste, produksi, dan transfer ikut diperhitungkan agar tidak salah baca sebagai variance penjualan.
- Drill-down ke transaksi terkait (penjualan, waste, produksi, transfer, opname); ambang toleransi untuk flag/alert.

## 5. Diagram Penyesuaian & Persetujuan

```mermaid
sequenceDiagram
    participant G as Gudang
    participant S as Sistem
    participant M as Branch Manager
    participant F as Finance

    G->>S: input hasil fisik
    S->>S: hitung selisih & nilai
    alt selisih ≤ ambang
        S->>S: mutasi opname_adjust (auto)
    else selisih > ambang
        S->>M: ajukan approval
        M->>F: (nilai besar) approval kedua
        F-->>S: disetujui
        S->>S: mutasi opname_adjust
    end
    S-->>G: laporan selisih + status
```

## 6. Handling Offline

1. Opname tetap dapat dijalankan offline: hasil fisik disimpan ke **IndexedDB + outbox**.
2. Stok sistem lokal (cache) dipakai sebagai pembanding; selisih dihitung lokal.
3. Saat online, hasil opname disinkronkan dengan `client_uuid` idempoten; konflik diselesaikan **last-write-wins + `branch_sequence`**.
4. Approval selisih besar memerlukan koneksi (atau antrean approval saat kembali online).

## 7. Aturan Bisnis

1. **Adjustment tidak boleh membuat stok negatif** — opname menyesuaikan ke angka fisik; stok negatif hanya boleh timbul dari penjualan POS (lihat `docs/prd/prd-inventory.md` Poin 6).
2. **Selisih di atas ambang wajib approval**; di bawah ambang auto-adjust.
3. **Pemisahan tugas**: pembuat opname tidak boleh menyetujui selisihnya.
4. Semua selisih dicatat sebagai mutasi `opname_adjust` (bukan overwrite) agar dapat diaudit.
5. Setiap opname menghasilkan laporan selisih & shrinkage untuk Manager/Finance.

## 8. Edge Case

| Kasus | Perilaku |
|---|---|
| Transaksi POS berjalan saat opname | Opsional freeze; transaksi tetap dicatat dan diperhitungkan saat rekonsiliasi |
| Hasil fisik melebihi stok sistem (surplus) | Selisih positif dicatat `opname_adjust` (+); tetap wajib approval bila di atas ambang |
| Dua opname berjalan bersamaan di gudang sama | Ditolak — satu gudang hanya satu opname aktif dalam satu waktu |
| Approval ditolak | Opname kembali ke `counted`; petugas hitung ulang atau tutup tanpa adjust |
| Opname offline lalu sync bentrok | last-write-wins + `branch_sequence` menentukan nilai final |
| Item bergerak antar gudang saat opname | Transfer yang menyentuh gudang beku ditahan sampai opname selesai |

## 9. Test Case Terkait

Lihat [`../test-case/test-opname.md`](../test-case/test-opname.md) untuk validasi perhitungan selisih, threshold approval, auto-adjust, audit trail, dan opname offline.
