# Test Case — Purchase & Supplier

Dokumen ini memuat test case untuk purchase order (PO): alur draft → approve → terima, approval berdasarkan nilai, retur, dan manajemen supplier.

Referensi: [`../inventory/inventory.md`](../inventory/inventory.md), [`../rbac/rbac.md`](../rbac/rbac.md)

Aturan bisnis: persetujuan PO melebihi nilai tertentu wajib approval area/owner. Pemisahan tugas: pembuat PO tidak boleh menerima barangnya (opsi konfigurasi).

---

## 1. Purchase Order (Draft → Approve → Terima)

| ID | Judul | Prekondisi | Langkah | Data Uji | Hasil yang Diharapkan | Prioritas | Tipe |
|---|---|---|---|---|---|---|---|
| TC-PO-001 | Buat PO draft | Purchasing/Manager login; supplier ada | 1. Pilih supplier<br>2. Tambah item + qty + harga<br>3. Simpan draft | PO `Ayam` 20 kg @ Rp 38.000 | PO tersimpan status `draft`; stok belum berubah | High | functional |
| TC-PO-002 | Draft PO tidak mengubah stok | PO draft | 1. Cek stok | Draft PO | Stok tetap; tidak ada mutasi `grn_in` | High | functional |
| TC-PO-003 | Approve PO | PO draft | 1. Approve PO | PO `PO-003` | PO status `approved`; siap terima barang | High | functional |
| TC-PO-004 | Terima barang (GRN) | PO approved | 1. Buat GRN atas PO<br>2. Konfirmasi qty | Terima `Ayam` 20 kg | GRN dibuat; stok bertambah; mutasi `grn_in` (+20 kg) | High | functional |
| TC-PO-005 | GRN sebelum PO approve ditolak | PO masih draft | 1. Coba buat GRN | PO draft | Sistem menolak; harus approve dulu | High | negative |
| TC-PO-006 | Terima sebagian (partial GRN) | PO approved | 1. Terima 10 dari 20 kg | Sebagian | Stok +10 kg; PO sisa 10 kg; status sebagian diterima | High | functional |
| TC-PO-007 | Terima melebihi qty PO ditolak | PO 20 kg | 1. Coba terima 25 kg | GRN > PO | Sistem menolak atau menandai kelebihan | High | negative |
| TC-PO-008 | Harga beli terekam dari GRN | GRN dibuat | 1. Cek harga beli item | Harga beli baru | Harga beli terakhir terekam; memengaruhi moving average | High | functional |

## 2. Approval berdasarkan Nilai

| ID | Judul | Prekondisi | Langkah | Data Uji | Hasil yang Diharapkan | Prioritas | Tipe |
|---|---|---|---|---|---|---|---|
| TC-PO-009 | PO di atas batas Branch Manager → butuh area/owner | Batas approve BM = Rp 10.000.000 | 1. BM buat PO Rp 25.000.000<br>2. Coba approve | Nilai PO > batas | BM tidak bisa approve; butuh approval area/owner | High | functional |
| TC-PO-010 | PO di bawah batas → BM boleh approve | Batas = Rp 10.000.000 | 1. BM approve PO Rp 5.000.000 | Nilai ≤ batas | Approval oleh BM berhasil | High | functional |
| TC-PO-011 | Owner approve PO besar | PO besar menunggu | 1. Owner approve | PO Rp 25.000.000 | Approval owner berhasil; status `approved` | High | functional |
| TC-PO-012 | Area manager approve PO dalam areanya | PO cabang di areanya | 1. Area approve | PO dalam area | Approval area berhasil; PO luar area ditolak | Medium | functional |
| TC-PO-013 | Tolak PO | PO menunggu approval | 1. Approver tolak + alasan | PO menunggu | PO ditandai ditolak; alasan tercatat; tidak bisa diterima | Medium | functional |

## 3. Retur

| ID | Judul | Prekondisi | Langkah | Data Uji | Hasil yang Diharapkan | Prioritas | Tipe |
|---|---|---|---|---|---|---|---|
| TC-PO-014 | Retur barang ke supplier | GRN sudah diterima | 1. Buat retur<br>2. Pilih item + qty + alasan | Retur `Ayam` 2 kg | Retur tercatat; stok berkurang; mutasi `return_in`/koreksi sesuai arah | High | functional |
| TC-PO-015 | Retur melebihi stok ditolak | Stok 2 kg | 1. Retur 5 kg | Retur > stok | Sistem menolak | High | negative |
| TC-PO-016 | Retur butuh alasan | Retur dibuat | 1. Retur tanpa alasan | Alasan kosong | Sistem menolak; alasan wajib | Medium | negative |
| TC-PO-017 | Retur mengurangi nilai hutang/PO | Retur dicatat | 1. Cek laporan PO | Retur 2 kg | Nilai retur mengurangi total PO; laporan mencerminkan retur | Medium | functional |

## 4. Supplier

| ID | Judul | Prekondisi | Langkah | Data Uji | Hasil yang Diharapkan | Prioritas | Tipe |
|---|---|---|---|---|---|---|---|
| TC-PO-018 | Buat supplier baru | Purchasing login | 1. Tambah supplier + data | Supplier `PT Sumber Pangan` | Supplier tersimpan; bisa dipakai untuk PO | High | functional |
| TC-PO-019 | Edit harga beli supplier | Purchasing login | 1. Ubah harga beli item supplier | Harga beli baru | Harga beli supplier ter-update | Medium | functional |
| TC-PO-020 | RBAC supplier: hanya purchasing/owner | Branch Manager login | 1. Coba `supplier.manage` | BM | Server balas `403` (BM tidak boleh kelola supplier) | High | negative |
| TC-PO-021 | Pembuat PO tidak boleh terima barangnya (SoD) | Konfigurasi SoD aktif | 1. Purchasing buat PO<br>2. Purchasing coba GRN | PO buatan sendiri | Server balas `403` untuk `grn.create` oleh pembuat PO | High | functional |
| TC-PO-022 | PO offline disinkronkan idempoten | Koneksi mati | 1. Buat PO/GRN offline<br>2. Sync | PO lokal | PO & mutasi disinkronkan sekali, tidak dobel (client_uuid) | High | functional |
| TC-PO-023 | Riwayat PO & performa supplier | Beberapa PO | 1. Buka laporan pembelian | 1 bulan | Laporan menampilkan status PO, nilai, dan performa supplier | Medium | functional |
