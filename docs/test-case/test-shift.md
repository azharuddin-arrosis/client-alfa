# Test Case — Shift & Tutup Kasir

Dokumen ini memuat test case untuk siklus shift: buka shift, transaksi dalam shift, tutup shift, selisih setoran, serta pencatatan void & diskon.

Referensi: [`../pos/pos.md`](../pos/pos.md)

Konsep: order selalu terikat **shift aktif** di cabang. Tutup shift menghitung total per metode, setoran tunai, selisih, void, dan diskon.

---

## 1. Buka Shift

| ID | Judul | Prekondisi | Langkah | Data Uji | Hasil yang Diharapkan | Prioritas | Tipe |
|---|---|---|---|---|---|---|---|
| TC-SHIFT-001 | Buka shift baru | Kasir login; belum ada shift aktif | 1. Klik **Buka Shift**<br>2. Input saldo awal kas (opening cash) | Saldo awal Rp 200.000 | Shift aktif dibuat; tercatat kasir, cabang, waktu buka, saldo awal | High | functional |
| TC-SHIFT-002 | Tidak bisa buka shift kedua saat shift aktif | Sudah ada shift aktif di cabang | 1. Coba buka shift lagi | Shift aktif milik kasir lain | Sistem menolak; hanya satu shift aktif per cabang | High | negative |
| TC-SHIFT-003 | Buka shift wajib saldo awal | Kasir login | 1. Buka shift tanpa input saldo awal | Saldo awal kosong | Sistem meminta saldo awal (atau default 0 sesuai konfigurasi) | Medium | negative |
| TC-SHIFT-004 | Login saat shift masih terbuka → tawarkan lanjut/buka baru | Ada shift aktif milik kasir | 1. Login kembali | Shift aktif | Sistem menawarkan **lanjut shift** atau **buka shift baru** | Medium | functional |

## 2. Transaksi dalam Shift

| ID | Judul | Prekondisi | Langkah | Data Uji | Hasil yang Diharapkan | Prioritas | Tipe |
|---|---|---|---|---|---|---|---|
| TC-SHIFT-005 | Order otomatis terikat shift aktif | Shift aktif | 1. Buat & bayar order | Order `ORD-2001` | Order tercatat dengan `shift_id` aktif; semua order masuk ke shift berjalan | High | functional |
| TC-SHIFT-006 | Transaksi lintas metode terakumulasi | Shift aktif | 1. Beberapa transaksi tunai + QRIS | 3 tunai, 2 QRIS | Ringkasan shift menampilkan total per metode secara benar | High | functional |
| TC-SHIFT-007 | Shift terputus offline tetap mencatat | Shift aktif, koneksi mati | 1. Transaksi offline | 2 order offline | Order tetap tercatat ke shift lokal; sync saat online | High | functional |

## 3. Tutup Shift

| ID | Judul | Prekondisi | Langkah | Data Uji | Hasil yang Diharapkan | Prioritas | Tipe |
|---|---|---|---|---|---|---|---|
| TC-SHIFT-008 | Tutup shift normal | Shift aktif; semua order selesai | 1. Klik **Tutup Shift**<br>2. Input setoran tunai fisik<br>3. Konfirmasi | Setoran tunai sesuai | Shift tertutup; laporan shift dihasilkan; tidak bisa transaksi lagi pada shift tsb | High | functional |
| TC-SHIFT-009 | Tutup shift dengan order belum selesai → peringatan | Ada order `DRAFT`/belum bayar | 1. Coba tutup shift | Order belum `CLOSED` | Sistem memperingatkan order belum selesai; user pilih selesaikan/batal dulu | High | edge |
| TC-SHIFT-010 | Tutup shift menghitung total per metode | Shift aktif | 1. Tutup shift<br>2. Periksa ringkasan | Transaksi tunai + QRIS + EDC | Ringkasan menampilkan total per metode akurat | High | functional |
| TC-SHIFT-011 | Tutup shift mencatat void & diskon | Ada void & diskon di shift | 1. Tutup shift<br>2. Lihat laporan shift | 2 void, diskon Rp 100.000 | Laporan shift mencantumkan jumlah void, total diskon, dan rinciannya | High | functional |
| TC-SHIFT-012 | Tutup shift saat offline | Shift aktif; koneksi mati | 1. Tutup shift offline | Transaksi tersimpan lokal | Tutup shift tercatat lokal & disinkronkan saat online tanpa dobel | High | functional |

## 4. Selisih Setoran

| ID | Judul | Prekondisi | Langkah | Data Uji | Hasil yang Diharapkan | Prioritas | Tipe |
|---|---|---|---|---|---|---|---|
| TC-SHIFT-013 | Setoran pas (selisih 0) | Shift aktif | 1. Input setoran sesuai total tunai | Setoran = total tunai | Selisih Rp 0; tutup shift normal | High | functional |
| TC-SHIFT-014 | Setoran kurang (selisih minus) | Shift aktif | 1. Input setoran < total tunai | Total tunai Rp 1.000.000, setoran Rp 980.000 | Sistem menghitung selisih −Rp 20.000; ditandai untuk review | High | functional |
| TC-SHIFT-015 | Setoran lebih (selisih plus) | Shift aktif | 1. Input setoran > total tunai | Total tunai Rp 1.000.000, setoran Rp 1.050.000 | Selisih +Rp 50.000 tercatat; ditandai untuk review | High | functional |
| TC-SHIFT-016 | Selisih besar wajib catatan/approval | Ambang selisih kasir | 1. Setoran selisih besar | Selisih > ambang | Wajib catatan penyebab; di atas ambang butuh approval manager/finance | High | functional |
| TC-SHIFT-017 | Setoran negatif / tidak valid ditolak | Shift aktif | 1. Input setoran negatif | Setoran = -100.000 | Sistem menolak input tidak valid | Medium | negative |
