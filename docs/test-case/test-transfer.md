# Test Case — Transfer Antar Gudang/Cabang

Dokumen ini memuat test case untuk transfer stok: alur draft → kirim → terima, selisih saat penerimaan, dan mutasi keluar/masuk.

Referensi: [`../inventory/inventory.md`](../inventory/inventory.md)

Aturan bisnis: transfer harus melewati status **draft → dikirim → diterima (GRN)** sebelum stok berpindah.

---

## 1. Alur Transfer (Draft → Kirim → Terima)

| ID | Judul | Prekondisi | Langkah | Data Uji | Hasil yang Diharapkan | Prioritas | Tipe |
|---|---|---|---|---|---|---|---|
| TC-TRF-001 | Buat transfer draft | Gudang login; stok cukup | 1. Pilih gudang asal & tujuan<br>2. Tambah item + qty<br>3. Simpan draft | Transfer `Beras` 5 kg (B01 → B02) | Transfer tersimpan status `draft`; stok belum berpindah | High | functional |
| TC-TRF-002 | Draft tidak mengubah stok | Transfer draft | 1. Cek stok asal & tujuan | Draft `Beras` 5 kg | Stok asal & tujuan tetap (belum ada mutasi) | High | functional |
| TC-TRF-003 | Kirim transfer (draft → dikirim) | Transfer draft | 1. Konfirmasi kirim | Transfer `Beras` 5 kg | Status jadi `dikirim`; mutasi `transfer_out` (−5 kg) tercatat di gudang asal | High | functional |
| TC-TRF-004 | Stok asal berkurang saat kirim | Transfer dikirim | 1. Cek stok asal | Stok asal awal 20 kg | Stok asal = 15 kg (berkurang 5 kg) | High | functional |
| TC-TRF-005 | Terima transfer (dikirim → diterima) | Transfer dikirim | 1. Gudang tujuan terima (GRN)<br>2. Konfirmasi qty | Terima `Beras` 5 kg | Status jadi `diterima`; mutasi `transfer_in` (+5 kg) di gudang tujuan | High | functional |
| TC-TRF-006 | Stok tujuan bertambah saat terima | Transfer diterima | 1. Cek stok tujuan | Stok tujuan awal 3 kg | Stok tujuan = 8 kg | High | functional |
| TC-TRF-007 | Urutan status wajib (tidak loncat) | Transfer draft | 1. Coba langsung tandai diterima | Draft belum dikirim | Sistem menolak; harus dikirim dulu sebelum diterima | High | negative |
| TC-TRF-008 | Kirim melebihi stok ditolak | Stok asal 2 kg | 1. Kirim transfer 5 kg | Transfer > stok | Sistem menolak pengiriman | High | negative |

## 2. Selisih saat Penerimaan

| ID | Judul | Prekondisi | Langkah | Data Uji | Hasil yang Diharapkan | Prioritas | Tipe |
|---|---|---|---|---|---|---|---|
| TC-TRF-009 | Terima sesuai jumlah (tanpa selisih) | Transfer dikirim 5 kg | 1. Terima 5 kg | Sesuai | Stok tujuan +5 kg; tidak ada selisih | High | functional |
| TC-TRF-010 | Terima kurang dari dikirim (selisih kurang) | Transfer dikirim 5 kg | 1. Terima 4 kg | Selisih −1 kg | Selisih dicatat; stok tujuan +4 kg; selisih ditandai untuk tindak lanjut | High | functional |
| TC-TRF-011 | Terima lebih dari dikirim (selisih lebih) | Transfer dikirim 5 kg | 1. Terima 6 kg | Selisih +1 kg | Selisih dicatat; stok tujuan +6 kg (atau dibatasi sesuai konfigurasi) | Medium | edge |
| TC-TRF-012 | Selisih penerimaan butuh approval | Ambang selisih transfer | 1. Terima dengan selisih besar | Selisih > ambang | Selisih wajib approval sebelum mutasi final | Medium | functional |
| TC-TRF-013 | Selisih nol tetap menutup transfer normal | Terima sesuai | 1. Konfirmasi terima | qty sama | Transfer selesai tanpa selisih; audit tercatat | High | functional |

## 3. Mutasi In/Out & Laporan

| ID | Judul | Prekondisi | Langkah | Data Uji | Hasil yang Diharapkan | Prioritas | Tipe |
|---|---|---|---|---|---|---|---|
| TC-TRF-014 | Mutasi transfer_out & transfer_in berpasangan | Transfer selesai | 1. Lihat riwayat mutasi kedua gudang | Transfer 5 kg | `transfer_out` (−5) di asal & `transfer_in` (+5) di tujuan; keduanya mereferensikan transfer yang sama | High | functional |
| TC-TRF-015 | Transfer antar cabang boleh langsung (konfigurasi) | Konfigurasi transfer antar cabang aktif | 1. Transfer B01 → B03 langsung | Antar cabang | Transfer diproses langsung (atau wajib via gudang pusat sesuai konfigurasi) | Medium | functional |
| TC-TRF-016 | Transfer via gudang pusat (hub) | Konfigurasi wajib via pusat | 1. Transfer cabang → pusat → cabang | Melalui gudang pusat | Alur melewati gudang pusat sesuai konfigurasi | Low | functional |
| TC-TRF-017 | RBAC transfer: hanya gudang/manager/area | Kasir login | 1. Kasir coba `stock.transfer` | Kasir | Server balas `403`; kasir tidak boleh transfer | High | negative |
| TC-TRF-018 | Area manager transfer antar cabang areanya | Area manager login | 1. Transfer antar cabang dalam area | Cabang dalam area | Transfer diizinkan; lintas area ditolak | Medium | functional |
| TC-TRF-019 | Transfer offline disinkronkan idempoten | Koneksi mati | 1. Transfer offline<br>2. Sync | Transfer lokal | Mutasi disinkronkan sekali, tidak dobel (client_uuid) | High | functional |
| TC-TRF-020 | Riwayat transfer lengkap | Beberapa transfer | 1. Buka riwayat transfer | 1 bulan | Riwayat menampilkan status, qty, selisih, user, waktu per transfer | Medium | functional |
