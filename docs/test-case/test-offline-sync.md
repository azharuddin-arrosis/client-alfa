# Test Case — Offline-First & Sinkronisasi

Dokumen ini memuat test case untuk perilaku offline dan sinkronisasi: transaksi offline, sinkronisasi idempoten, konflik last-write-wins, re-sync aman, dan refresh data master.

Referensi: [`../01-arsitektur.md`](../01-arsitektur.md), [`../00-analisis.md`](../00-analisis.md)

Konsep: outbox pattern (IndexedDB), idempotensi via `client_uuid` (unique constraint), konflik diselesaikan last-write-wins via `branch_sequence` + `updated_at`, operasi stok memakai mutasi (+delta) agar bisa direkonsiliasi.

---

## 1. Transaksi Offline

| ID | Judul | Prekondisi | Langkah | Data Uji | Hasil yang Diharapkan | Prioritas | Tipe |
|---|---|---|---|---|---|---|---|
| TC-SYNC-001 | Buat order & bayar saat offline | Koneksi mati; token cache valid | 1. Buat order<br>2. Bayar<br>3. Amati penyimpanan lokal | Order offline `ORD-9001` | Order & pembayaran tersimpan di IndexedDB + outbox; POS tetap berjalan penuh | High | functional |
| TC-SYNC-002 | Stok terpotong lokal (optimistic) saat offline | Koneksi mati; stok cukup | 1. Bayar order offline | Order memakai resep | Stok lokal berkurang seketika; mutasi lokal tercatat di outbox | High | functional |
| TC-SYNC-003 | Tiap write menghasilkan record outbox | Koneksi mati | 1. Lakukan beberapa transaksi | 3 transaksi offline | 3 record outbox tersimpan dengan `client_uuid` unik & `branch_sequence` berurutan | High | functional |
| TC-SYNC-004 | Transaksi offline multi perangkat cabang | 2 perangkat offline | 1. Tiap perangkat transaksi | Perangkat A & B | Setiap perangkat menulis ke outbox-nya; `branch_sequence` per cabang dijaga | Medium | functional |

## 2. Sinkronisasi Idempoten (Tidak Dobel)

| ID | Judul | Prekondisi | Langkah | Data Uji | Hasil yang Diharapkan | Prioritas | Tipe |
|---|---|---|---|---|---|---|---|
| TC-SYNC-005 | Sync normal: item outbox dikirim & dihapus | Ada item outbox; online | 1. Koneksi kembali<br>2. Amati sync | 1 order offline | Item dikirim; server balas ack; item dihapus dari outbox; order muncul di server sekali | High | functional |
| TC-SYNC-006 | Server menolak duplikat `client_uuid` | Item sudah pernah diterapkan | 1. Kirim ulang item dengan `client_uuid` sama | `client_uuid` duplikat | Server mendeteksi duplikat (unique constraint) & mengembalikan ack tanpa menerapkan ulang; tidak ada dobel | High | functional |
| TC-SYNC-007 | Re-sync (kirim ulang batch) tidak dobel | Outbox belum terhapus | 1. Kirim ulang batch yang sama | Batch yang sama | Hanya item baru yang diterapkan; item lama dianggap duplikat; total stok/order tidak dobel | High | edge |
| TC-SYNC-008 | Stok tidak dobel setelah re-sync | Mutasi stok disinkron ulang | 1. Re-sync mutasi `sale_out` | Mutasi `sale_out` −1 kg | Stok akhir tetap benar (mutasi tidak diterapkan dua kali) | High | edge |
| TC-SYNC-009 | Ack per item (partial success) | Batch berisi 1 item gagal | 1. Kirim batch, 1 item gagal | 1 gagal, sisanya sukses | Item sukses dihapus; item gagal dipertahankan di outbox untuk retry | High | functional |

## 3. Konflik Last-Write-Wins

| ID | Judul | Prekondisi | Langkah | Data Uji | Hasil yang Diharapkan | Prioritas | Tipe |
|---|---|---|---|---|---|---|---|
| TC-SYNC-010 | Konflik skalar (harga/konfigurasi) diselesaikan LWW | 2 perangkat ubah data sama offline | 1. Perangkat A & B ubah harga berbeda<br>2. Keduanya sync | Harga A vs harga B | Nilai dengan `branch_sequence`/`updated_at` terbaru yang menang | High | functional |
| TC-SYNC-011 | Operasi stok pakai mutasi (bukan overwrite) | 2 perangkat konsumsi stok offline | 1. A & B konsumsi stok<br>2. Sync | Mutasi +delta berbeda | Stok dihitung dari penjumlahan mutasi, bukan overwrite absolut; jumlah benar | High | functional |
| TC-SYNC-012 | Stok hasil sync dapat direkonsiliasi | Beberapa mutasi tersinkron | 1. Rekonsiliasi stok | Mutasi dari beberapa device | Jumlah stok = Σ delta mutasi; konsisten dengan laporan | High | functional |
| TC-SYNC-013 | Konflik berurutan (branch_sequence) | 2 perangkat offline | 1. Perangkat dengan sequence lebih baru sync belakangan | Sequence berbeda | Data sequence lebih baru menimpa; urutan cabang terjaga | Medium | functional |

## 4. Re-Sync Aman

| ID | Judul | Prekondisi | Langkah | Data Uji | Hasil yang Diharapkan | Prioritas | Tipe |
|---|---|---|---|---|---|---|---|
| TC-SYNC-014 | Retry setelah gagal network | Sync sempat gagal | 1. Putus saat sync<br>2. Retry | Item belum ter-ack | Item dikirim ulang; diterapkan sekali; tidak duplikat | High | functional |
| TC-SYNC-015 | Outbox bertahan setelah aplikasi ditutup | Aplikasi ditutup offline | 1. Tutup aplikasi<br>2. Buka lagi online | Item tersisa | Outbox persisten di IndexedDB; sync dilanjutkan saat online | High | functional |
| TC-SYNC-016 | Sync setelah server down sementara | Server sempat down | 1. Retry sync saat server up | Item antrean | Sync berhasil; urutan antrean terjaga | Medium | functional |
| TC-SYNC-017 | Sync tetap aman meski diulang manual | Pengguna paksa sync ulang | 1. Trigger sync manual berulang | Item sama | Tidak ada efek samping/dobel; hasil konsisten | Medium | edge |

## 5. Data Master Refresh

| ID | Judul | Prekondisi | Langkah | Data Uji | Hasil yang Diharapkan | Prioritas | Tipe |
|---|---|---|---|---|---|---|---|
| TC-SYNC-018 | Refresh data master (menu/harga/promo) saat online | Koneksi kembali | 1. Sync selesai<br>2. Cek cache master | Data master terbaru | Cache menu, harga, promo diperbarui ke versi terbaru | High | functional |
| TC-SYNC-019 | Data master ter-cache untuk offline | Sudah pernah sync | 1. Matikan koneksi<br>2. Buka POS | Cache master | Menu/harga/promo tetap tersedia offline dari cache | High | functional |
| TC-SYNC-020 | Perubahan harga tidak retroaktif ke order offline lama | Order offline pakai harga lama | 1. Sync harga baru<br>2. Cek order lama | Order lama | Order offline lama tetap memakai harga saat dibuat; harga baru hanya untuk order berikutnya | High | edge |
| TC-SYNC-021 | Data master diterima bersama ack sync | Sync berjalan | 1. Amati respons sync | Ada update master | Respons sync menyertakan data master terbaru; klien perbarui cache | Medium | functional |
| TC-SYNC-022 | Token divalidasi ulang saat reconnect | Masuk offline lalu online | 1. Reconnect | Token masih valid | Token divalidasi; bila dicabut → logout paksa | High | functional |
