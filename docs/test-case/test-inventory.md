# Test Case — Inventory: Mutasi Stok & Pemotongan Otomatis

Dokumen ini memuat test case untuk seluruh tipe mutasi stok, pencegahan stok negatif, dan pemotongan stok otomatis via resep saat penjualan.

Referensi: [`../inventory/inventory.md`](../inventory/inventory.md)

Model mutasi: setiap perubahan stok adalah **mutasi** (`stock_mutations`) dengan `delta`, `type`, `ref_id`, `branch_id`, `user_id`, `client_uuid`, `branch_sequence` — bukan overwrite.

Tipe mutasi: `grn_in`, `transfer_out`, `transfer_in`, `sale_out`, `opname_adjust`, `waste_out`, `return_in`.

---

## 1. Mutasi Stok (Semua Tipe)

| ID | Judul | Prekondisi | Langkah | Data Uji | Hasil yang Diharapkan | Prioritas | Tipe |
|---|---|---|---|---|---|---|---|
| TC-INV-001 | Mutasi `grn_in` (+ penerimaan) | Gudang login; ada PO diterima | 1. Buat GRN atas PO<br>2. Cek stok | Terima `Ayam` 10 kg | Stok bertambah; mutasi `grn_in` tercatat dengan `ref_id` GRN, user, waktu | High | functional |
| TC-INV-002 | Mutasi `transfer_out` (− kirim) | Gudang kirim transfer | 1. Kirim transfer ke cabang lain | Transfer `Beras` 5 kg | Stok asal berkurang; mutasi `transfer_out` tercatat | High | functional |
| TC-INV-003 | Mutasi `transfer_in` (+ terima) | Gudang terima transfer | 1. Terima (GRN) transfer | Terima `Beras` 5 kg | Stok tujuan bertambah; mutasi `transfer_in` tercatat | High | functional |
| TC-INV-004 | Mutasi `sale_out` (− penjualan) | Order dibayar | 1. Bayar order dengan resep | Order memakai `Ayam` 0.5 kg | Stok bahan resep berkurang; mutasi `sale_out` per bahan tercatat | High | functional |
| TC-INV-005 | Mutasi `opname_adjust` (± penyesuaian) | Opname disetujui | 1. Apply adjustment selisih | Selisih −2 kg / +2 kg | Stok disesuaikan; mutasi `opname_adjust` dengan `delta` ± tercatat | High | functional |
| TC-INV-006 | Mutasi `waste_out` (− rusak) | Waste disetujui | 1. Catat waste | Buang `Sayur` 3 kg | Stok berkurang; mutasi `waste_out` tercatat | High | functional |
| TC-INV-007 | Mutasi `return_in` (+ retur) | Ada retur | 1. Proses retur barang | Retur `Ayam` 2 kg | Stok bertambah; mutasi `return_in` tercatat | Medium | functional |
| TC-INV-008 | Mutasi bersifat append-only (tidak overwrite) | Ada riwayat stok | 1. Lakukan 3 mutasi<br>2. Lihat riwayat | 3 mutasi berbeda | Riwayat menampilkan 3 mutasi terpisah; nilai stok = jumlah delta, bukan overwrite | High | functional |
| TC-INV-009 | Mutasi offline memakai `client_uuid` | Koneksi mati | 1. Mutasi offline<br>2. Sync | Mutasi lokal | Mutasi tersimpan lokal dengan `client_uuid`; sync idempoten tanpa dobel | High | functional |

## 2. Stok Negatif (Dicegah)

| ID | Judul | Prekondisi | Langkah | Data Uji | Hasil yang Diharapkan | Prioritas | Tipe |
|---|---|---|---|---|---|---|---|
| TC-INV-010 | Penjualan melebihi stok ditolak (default) | Stok `Ayam` 1 kg; resep butuh 2 kg | 1. Bayar order butuh 2 kg ayam | Stok tidak cukup | Sistem menolak pemotongan; order tidak bisa diselesaikan tanpa stok (atau tandai stok kurang) | High | negative |
| TC-INV-011 | Waste melebihi stok ditolak | Stok 3 kg; waste 5 kg | 1. Catat waste 5 kg | Waste > stok | Sistem menolak; stok tidak boleh negatif | High | negative |
| TC-INV-012 | Transfer keluar melebihi stok ditolak | Stok 2 kg; transfer 5 kg | 1. Kirim transfer 5 kg | Transfer > stok | Sistem menolak pengiriman | High | negative |
| TC-INV-013 | Backorder diizinkan (konfigurasi aktif) | Konfigurasi backorder aktif di cabang | 1. Bayar order melebihi stok | Backorder aktif | Pemotongan diizinkan dan tercatat; stok bisa negatif (terkontrol) | Low | edge |
| TC-INV-014 | Stok tepat habis (0) diizinkan | Stok pas dengan kebutuhan | 1. Potong persis habis | Stok = kebutuhan | Stok jadi 0; mutasi tercatat normal | Medium | edge |

## 3. Pemotongan Otomatis via Resep saat Penjualan

| ID | Judul | Prekondisi | Langkah | Data Uji | Hasil yang Diharapkan | Prioritas | Tipe |
|---|---|---|---|---|---|---|---|
| TC-INV-015 | Penjualan memotong semua bahan resep | Resep `Ayam Bakar`: ayam 0.5 kg + bumbu 0.1 kg | 1. Bayar `Ayam Bakar` ×2 | 2 porsi | Stok ayam −1 kg dan bumbu −0.2 kg; mutasi `sale_out` per bahan | High | functional |
| TC-INV-016 | Pemotongan proporsional qty order | Resep per 1 porsi | 1. Bayar qty 3 | qty = 3 | Bahan terpotong = resep × 3 | High | functional |
| TC-INV-017 | Stok rendah → alert | Stok turun di bawah ambang | 1. Jual hingga di bawah ambang | Ambang ayam 2 kg | Alert stok rendah muncul; dashboard gudang menampilkan item rendah | High | functional |
| TC-INV-018 | Pemotongan offline diterapkan lokal (optimistic) | Koneksi mati | 1. Bayar order offline | Order offline | Stok lokal langsung terpotong; disinkronkan via mutasi saat online | High | functional |
| TC-INV-019 | Pemotongan gagal tidak membatalkan order | Resep salah/tidak lengkap | 1. Bayar order dengan resep kosong | Resep item kosong | Sistem menandai item tanpa resep; order tetap bisa diselesaikan dengan catatan | Medium | edge |
| TC-INV-020 | Nilai stok mengikuti moving average | Ada beberapa GRN harga beda | 1. GRN harga A lalu harga B<br>2. Cek nilai stok | Harga beli berubah | Nilai stok = rata-rata bergerak; perubahan harga beli terakhir memengaruhi nilai | High | functional |
