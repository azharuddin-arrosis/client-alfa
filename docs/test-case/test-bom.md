# Test Case — BOM / Resep & Costing

Dokumen ini memuat test case untuk resep (BOM), perhitungan HPP (costing) dari harga bahan, dan pengaruh perubahan harga bahan terhadap HPP.

Referensi: [`../inventory/inventory.md`](../inventory/inventory.md), [`../rbac/rbac.md`](../rbac/rbac.md) (`recipe.manage`)

Konsep: resep mendefinisikan komposisi bahan baku → produk jadi. Costing memakai harga bahan (metode rata-rata bergerak) untuk menghitung HPP produk.

---

## 1. Resep (BOM)

| ID | Judul | Prekondisi | Langkah | Data Uji | Hasil yang Diharapkan | Prioritas | Tipe |
|---|---|---|---|---|---|---|---|
| TC-BOM-001 | Buat resep produk | Manager/Gudang login; bahan tersedia | 1. Buat resep `Ayam Bakar`<br>2. Tambah bahan + qty | Ayam 0.5 kg, Bumbu 0.1 kg, Minyak 0.05 L | Resep tersimpan; daftar bahan & qty benar | High | functional |
| TC-BOM-002 | Edit resep menambah bahan | Resep ada | 1. Tambah bahan baru ke resep | Tambah `Sambal` 0.02 kg | Resep ter-update; HPP dihitung ulang | High | functional |
| TC-BOM-003 | Hapus bahan dari resep | Resep ada | 1. Hapus satu bahan | Hapus `Minyak` | Resep ter-update; HPP berubah | Medium | functional |
| TC-BOM-004 | Satuan bahan dikonversi | Bahan dibeli satuan besar | 1. Resep memakai satuan kecil (kg/gr) | 1 karton = 24 pcs | Konversi satuan benar; qty resep pakai satuan kecil | High | functional |
| TC-BOM-005 | Resep tanpa bahan ditolak | Manager login | 1. Simpan resep kosong | Tanpa bahan | Sistem menolak; resep minimal 1 bahan | High | negative |
| TC-BOM-006 | Qty bahan negatif/nol ditolak | Manager login | 1. Input qty 0 atau negatif | qty = 0 | Sistem menolak input tidak valid | Medium | negative |
| TC-BOM-007 | Kasir tidak bisa kelola resep (RBAC) | Kasir login | 1. Coba akses `recipe.manage` | Kasir | Server balas `403`; hanya Manager/Gudang/Owner yang boleh | High | negative |
| TC-BOM-008 | Perubahan resep dicatat audit | Manager login | 1. Edit resep | Resep diubah | Audit mencatat siapa, apa, kapan perubahan resep | Medium | functional |

## 2. Costing (Harga Bahan → HPP)

| ID | Judul | Prekondisi | Langkah | Data Uji | Hasil yang Diharapkan | Prioritas | Tipe |
|---|---|---|---|---|---|---|---|
| TC-BOM-009 | Hitung HPP dari resep | Bahan punya harga beli | 1. Lihat HPP produk | Ayam Rp 40.000/kg ×0.5 = 20.000; Bumbu Rp 10.000/kg ×0.1 = 1.000 | HPP produk = Rp 21.000 | High | functional |
| TC-BOM-010 | HPP memakai moving average bahan | Bahan beberapa GRN harga beda | 1. Hitung HPP | Harga bahan = rata-rata bergerak | HPP memakai harga rata-rata bergerak, bukan harga terakhir saja | High | functional |
| TC-BOM-011 | HPP semua bahan dijumlahkan | Resep multi bahan | 1. Hitung HPP total | 3 bahan berbeda | HPP = Σ (qty bahan × harga/satuan) | High | functional |
| TC-BOM-012 | HPP memakai konversi satuan | Bahan satuan besar | 1. Hitung HPP dengan konversi | 1 karton 24 pcs, harga/karton | HPP per satuan kecil dihitung benar setelah konversi | Medium | functional |
| TC-BOM-013 | HPP ditampilkan ke manager (bukan kasir) | Manager login | 1. Lihat costing produk | Produk `Ayam Bakar` | Manager melihat HPP; kasir tidak bisa melihat harga beli/HPP (RBAC) | High | functional |

## 3. Perubahan Harga Bahan Mempengaruhi HPP

| ID | Judul | Prekondisi | Langkah | Data Uji | Hasil yang Diharapkan | Prioritas | Tipe |
|---|---|---|---|---|---|---|---|
| TC-BOM-014 | Kenaikan harga bahan → HPP naik | Harga ayam naik | 1. GRN ayam harga baru lebih tinggi<br>2. Hitung ulang HPP | Ayam naik ke Rp 50.000/kg | HPP produk naik sesuai komposisi baru | High | functional |
| TC-BOM-015 | Penurunan harga bahan → HPP turun | Harga bahan turun | 1. GRN harga baru lebih rendah<br>2. Hitung ulang HPP | Ayam turun ke Rp 35.000/kg | HPP produk turun | High | functional |
| TC-BOM-016 | Perubahan harga hanya bahan tertentu | Satu bahan berubah | 1. Ubah harga satu bahan<br>2. Cek HPP | Hanya `Bumbu` berubah | HPP berubah sebesar Δqty × Δharga bahan tsb saja | Medium | functional |
| TC-BOM-017 | HPP historis tidak berubah retroaktif | Ada HPP tercatat lama | 1. Ubah harga bahan<br>2. Cek HPP transaksi lama | HPP lama | HPP pada penjualan lama tetap; hanya perhitungan baru yang terpengaruh | High | edge |
| TC-BOM-018 | Margin = harga jual − HPP | Produk punya harga jual & HPP | 1. Cek margin | Harga jual Rp 40.000, HPP Rp 21.000 | Margin = Rp 19.000; persentase margin benar | Medium | functional |
