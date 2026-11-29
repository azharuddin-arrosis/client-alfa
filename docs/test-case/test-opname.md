# Test Case — Stock Opname & Adjustment

Dokumen ini memuat test case untuk stock opname: pelaksanaan opname, penghitungan fisik, perhitungan selisih, ambang approval, dan adjustment.

Referensi: [`../inventory/inventory.md`](../inventory/inventory.md)

Aturan bisnis: selisih opname di atas ambang wajib approval manager/finance; di bawah ambang auto-adjust. Pembuat opname tidak boleh approve selisihnya (pemisahan tugas).

---

## 1. Pelaksanaan Opname

| ID | Judul | Prekondisi | Langkah | Data Uji | Hasil yang Diharapkan | Prioritas | Tipe |
|---|---|---|---|---|---|---|---|
| TC-OPN-001 | Buat sesi opname per gudang | Gudang login | 1. Pilih gudang<br>2. Mulai opname | Gudang `dry store` B01 | Sesi opname dibuat; daftar item per gudang tampil | High | functional |
| TC-OPN-002 | Opname memuat seluruh item stok | Ada beberapa item | 1. Buka sesi opname | 20 item | Daftar item lengkap sesuai stok gudang tsb | High | functional |
| TC-OPN-003 | Input hitung fisik per item | Sesi opname aktif | 1. Input jumlah fisik per item | Item `Ayam` fisik 8.5 kg | Jumlah fisik tersimpan; tidak mengubah stok sistem dulu | High | functional |
| TC-OPN-004 | Opname masih draft belum mengubah stok | Sesi opname | 1. Simpan draft | Fisik diinput | Stok sistem belum berubah sampai opname diproses | High | functional |
| TC-OPN-005 | Input fisik negatif ditolak | Sesi opname | 1. Input fisik negatif | fisik = -1 | Sistem menolak input tidak valid | Medium | negative |

## 2. Perhitungan Selisih

| ID | Judul | Prekondisi | Langkah | Data Uji | Hasil yang Diharapkan | Prioritas | Tipe |
|---|---|---|---|---|---|---|---|
| TC-OPN-006 | Selisih = sistem − fisik (kurang) | Stok sistem 10 kg | 1. Input fisik 8 kg | Fisik 8 kg, sistem 10 kg | Selisih −2 kg (shrinkage); nilai selisih dihitung memakai harga (moving average) | High | functional |
| TC-OPN-007 | Selisih = sistem − fisik (lebih) | Stok sistem 10 kg | 1. Input fisik 12 kg | Fisik 12 kg, sistem 10 kg | Selisih +2 kg (surplus) | High | functional |
| TC-OPN-008 | Selisih nol | Fisik = sistem | 1. Input fisik sama | Fisik = sistem | Selisih 0; tidak ada adjustment | Medium | functional |
| TC-OPN-009 | Nilai selisih = qty × harga | Selisih ada | 1. Proses opname | Selisih 2 kg × Rp 40.000 | Nilai selisih = Rp 80.000; dipakai untuk cek ambang | High | functional |
| TC-OPN-010 | Selisih dirinci per item | Beberapa item selisih | 1. Lihat laporan opname | 5 item selisih | Laporan menampilkan selisih per item (qty + nilai) | High | functional |

## 3. Ambang Approval (Threshold)

| ID | Judul | Prekondisi | Langkah | Data Uji | Hasil yang Diharapkan | Prioritas | Tipe |
|---|---|---|---|---|---|---|---|
| TC-OPN-011 | Selisih di atas ambang → butuh approval | Ambang = Rp 500.000 | 1. Proses opname selisih Rp 1.000.000 | Nilai selisih > ambang | Selisih masuk status **menunggu approval**; stok belum di-adjust | High | functional |
| TC-OPN-012 | Selisih di bawah ambang → auto-adjust | Ambang = Rp 500.000 | 1. Proses opname selisih Rp 100.000 | Nilai ≤ ambang | Adjustment diterapkan otomatis; mutasi `opname_adjust` tercatat | High | functional |
| TC-OPN-013 | Approval selisih besar oleh manager | Selisih menunggu approval | 1. Branch Manager approve | Opname menunggu | Approval diterima; adjustment diterapkan; audit tercatat | High | functional |
| TC-OPN-014 | Approval oleh finance (opsi) | Selisih besar | 1. Finance approve selisih | Opname menunggu | Finance bisa approve (sesuai konfigurasi approval) | Medium | functional |
| TC-OPN-015 | Tolak approval → adjustment batal | Selisih menunggu | 1. Manager tolak | Opname menunggu | Opname ditandai ditolak; tidak ada adjustment; alasan penolakan tercatat | Medium | functional |

## 4. Adjustment & Pemisahan Tugas

| ID | Judul | Prekondisi | Langkah | Data Uji | Hasil yang Diharapkan | Prioritas | Tipe |
|---|---|---|---|---|---|---|---|
| TC-OPN-016 | Adjustment menghasilkan mutasi `opname_adjust` | Opname disetujui | 1. Lihat riwayat mutasi | Selisih −2 kg | Mutasi `opname_adjust` dengan delta −2 kg; ref_id = opname | High | functional |
| TC-OPN-017 | Stok akhir sesuai fisik setelah adjustment | Opname diproses | 1. Cek stok setelah adjust | Fisik 8 kg | Stok sistem = fisik (8 kg) | High | functional |
| TC-OPN-018 | Pembuat opname tidak bisa approve selisihnya | Gudang buat opname | 1. Gudang coba approve selisih sendiri | Opname buatan sendiri | Server balas `403`; harus manager/finance | High | negative |
| TC-OPN-019 | Opname offline disinkronkan idempoten | Koneksi mati | 1. Lakukan opname offline<br>2. Sync | Opname lokal | Opname & adjustment sync sekali; tidak dobel (client_uuid) | High | functional |
| TC-OPN-020 | Laporan opname (shrinkage) | Beberapa opname | 1. Buka laporan opname | Data 1 bulan | Laporan menampilkan selisih & shrinkage per item/periode | Medium | functional |
