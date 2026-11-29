# Waste / Spoilage

## 1. Tujuan

Mencatat pengurangan stok akibat barang rusak, kedaluwarsa, atau sebab lain secara terkontrol — wajib alasan, foto opsional, dengan ambang approval untuk nilai besar — dan memperhitungkan dampaknya terhadap nilai stok serta menyediakan laporan waste untuk pengawasan shrinkage.

## 2. Aktor

| Aktor | Peran |
|---|---|
| Gudang (Inventory) | Mencatat waste, menyiapkan dokumentasi |
| Branch Manager | Menyetujui waste bernilai besar |
| Owner / Area Manager | Menyetujui waste bernilai sangat besar |
| Finance | Read-only (`stock.waste` = R), memantau shrinkage |
| Sistem | Membuat mutasi `waste_out` |

Izin `stock.waste` dipegang Owner, Area Manager, Branch Manager, dan Gudang; Finance read-only.

## 3. Siklus Waste

```mermaid
flowchart LR
    A["Catat waste (jenis + alasan + foto)"] --> B{"Nilai ≤ ambang?"}
    B -- ya --> C["Auto-commit: mutasi waste_out"]
    B -- tidak --> D["Ajukan approval"]
    D --> E{"Approval Manager/Area?"}
    E -- disetujui --> C
    E -- ditolak --> F["Hapus / koreksi catatan"]
```

## 4. Rincian Proses

### 4.1 Jenis Waste (Reason Code Wajib)

| Reason Code | Deskripsi |
|---|---|
| `basi/kedaluwarsa` | Bahan basi atau melewati tanggal kedaluwarsa |
| `gosong/gagal_masak` | Kesalahan produksi dapur (gosong, gagal masak) |
| `jatuh/tumpah` | Terjatuh / tumpah |
| `complimentary/tester` | Diberikan gratis / sampel tester |
| `void` | Pembatalan order setelah makanan dimasak |
| `lainnya` | Sebab lain (wajib keterangan) |

**Void setelah masak**: order `paid` lalu di-void → stok **tidak kembali**, dicatat sebagai waste (`void`) agar food cost & shrinkage akurat (lihat `docs/pos/pos.md` §3.2).

### 4.2 Pencatatan

- Petugas Gudang mencatat waste per item: kuantitas, jenis, dan **alasan wajib** (teks).
- **Foto opsional** dapat dilampirkan sebagai bukti (dokumentasi).
- Sistem menghitung nilai waste = kuantitas × moving average item.

### 4.3 Approval Threshold

- **Di bawah ambang**: langsung dicatat sebagai mutasi `waste_out` (auto-commit).
- **Di atas ambang**: status `pending_approval`; wajib disetujui Manager (nilai besar → Area/Owner) sebelum mutasi `waste_out` dibuat.

### 4.4 Dampak ke Nilai Stok

- Mutasi `waste_out` (delta negatif) mengurangi kuantitas stok.
- Nilai stok menurun sebesar nilai waste pada saat pencatatan (berbasis moving average).
- Waste dicatat terpisah dari `sale_out` agar shrinkage teridentifikasi jelas dalam laporan.

### 4.5 Staff Meal (Makan Karyawan)

- Pemakaian bahan untuk jatah makan karyawan dicatat sebagai mutasi **`staff_meal_out`** (bukan waste, bukan penjualan).
- Dipisah dari laporan food cost penjualan — masuk beban operasional.
- Bisa memakai resep menu (potong bahan otomatis) atau input manual per bahan; kuota/approval opsional.

## 5. Diagram Pencatatan & Persetujuan

```mermaid
sequenceDiagram
    participant G as Gudang
    participant S as Sistem
    participant M as Manager

    G->>S: catat waste (jenis, alasan, foto opsional)
    S->>S: hitung nilai = qty × moving average
    alt nilai ≤ ambang
        S->>S: mutasi waste_out (auto)
    else nilai > ambang
        S->>M: ajukan approval
        M-->>S: disetujui / ditolak
        S->>S: mutasi waste_out (jika disetujui)
    end
    S-->>G: laporan waste
```

## 6. Handling Offline

1. Waste dapat dicatat offline; disimpan di **IndexedDB + outbox**.
2. Mutasi `waste_out` diterapkan lokal (optimistic) saat pencatatan.
3. Saat online, disinkronkan dengan `client_uuid` idempoten; konflik diselesaikan **last-write-wins + `branch_sequence`**.
4. Waste bernilai besar yang butuh approval diantrekan sampai ada koneksi/approver online.

## 7. Aturan Bisnis

1. **Alasan wajib** untuk setiap catatan waste (jenis + keterangan).
2. **Foto opsional** sebagai bukti; disarankan untuk waste bernilai besar.
3. **`waste_out` menolak bila melebihi stok tersedia** (waste bukan penjualan, tetap cegah negatif); stok negatif hanya boleh timbul dari penjualan POS.
4. Waste di atas ambang wajib approval Manager/Area.
5. Setiap waste dicatat sebagai mutasi `waste_out` (bukan overwrite) untuk audit.
6. Laporan waste per gudang/periode tersedia untuk Manager & Finance.

## 8. Edge Case

| Kasus | Perilaku |
|---|---|
| Waste melebihi stok tersedia | Ditolak — waste tidak boleh membuat stok negatif |
| Waste tanpa alasan | Ditolak — alasan wajib |
| Waste bernilai besar tanpa approval | Ditahan `pending_approval`; tidak mengurangi stok sampai disetujui |
| Approval ditolak | Catatan dibatalkan/dikoreksi; stok tidak berubah |
| Waste offline lalu sync bentrok | last-write-wins + `branch_sequence` |
| Kedaluwarsa massal (banyak item) | Bisa dicatat batch; approval berdasarkan total nilai batch |

## 9. Test Case Terkait

Lihat [`../test-case/test-waste.md`](../test-case/test-waste.md) untuk validasi jenis/alasan, approval threshold, dampak nilai stok, dan waste offline.
