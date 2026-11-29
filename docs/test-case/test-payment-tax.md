# Test Case — Pembayaran, Pajak & Loyalty

Dokumen ini memuat test case untuk pembayaran multi-metode/split, kembalian tunai, perhitungan PPN + PB1 (urutan & pembulatan), loyalty (poin/redeem/voucher/promo), dan rekonsiliasi.

Referensi: [`../pos/pos.md`](../pos/pos.md), [`../proposal.md`](../proposal.md)

Konfigurasi pajak acuan: **PPN 11%** + **PB1 (Pajak Restoran) 10%** (konfigurasi per daerah).

---

## 1. Pembayaran Multi-Metode / Split

| ID | Judul | Prekondisi | Langkah | Data Uji | Hasil yang Diharapkan | Prioritas | Tipe |
|---|---|---|---|---|---|---|---|
| TC-PAY-001 | Bayar satu metode penuh (QRIS) | Order siap bayar | 1. Pilih metode QRIS<br>2. Proses | Tagihan Rp 150.000 | Pembayaran sukses; order jadi `PAID`; metode & nominal tercatat | High | functional |
| TC-PAY-002 | Split payment 2 metode | Order siap bayar | 1. Bayar Rp 100.000 tunai + Rp 50.000 QRIS | Total Rp 150.000 | Kedua metode tercatat; total metode = total tagihan | High | functional |
| TC-PAY-003 | Split payment > 2 metode | Order siap bayar | 1. Tunai Rp 50.000 + EDC Rp 50.000 + e-wallet Rp 50.000 | Total Rp 150.000 | Tiga metode tercatat; jumlah metode = tagihan | Medium | functional |
| TC-PAY-004 | Total split ≠ tagihan ditolak | Order total Rp 150.000 | 1. Coba bayar Rp 100.000 + Rp 40.000 | Total metode Rp 140.000 | Sistem menolak; total metode harus sama dengan tagihan | High | negative |
| TC-PAY-005 | Split payment saat offline | Koneksi mati | 1. Bayar split 2 metode offline | Tunai + QRIS | Pembayaran tersimpan lokal (outbox); disinkronkan saat online, tidak dobel | High | functional |

## 2. Kembalian Tunai

| ID | Judul | Prekondisi | Langkah | Data Uji | Hasil yang Diharapkan | Prioritas | Tipe |
|---|---|---|---|---|---|---|---|
| TC-PAY-006 | Kembalian tunai otomatis | Bayar tunai melebihi tagihan | 1. Tagihan Rp 87.500<br>2. Terima tunai Rp 100.000 | Tunai Rp 100.000 | Sistem menghitung kembalian Rp 12.500; tercatat uang masuk & kembalian | High | functional |
| TC-PAY-007 | Uang tunai kurang → ditolak | Bayar tunai | 1. Terima tunai Rp 50.000 utk tagihan Rp 87.500 | Tunai < tagihan | Sistem menolak; belum bisa tutup transaksi | High | negative |
| TC-PAY-008 | Uang pas (kembalian 0) | Bayar tunai pas | 1. Tunai Rp 87.500 utk tagihan Rp 87.500 | Uang pas | Kembalian Rp 0; transaksi sukses | Low | edge |

## 3. Perhitungan PPN + PB1 (Urutan & Pembulatan)

Aturan yang diuji: pajak dihitung dari **subtotal setelah diskon**, PPN dan PB1 dipisah pada struk, dan pembulatan dilakukan konsisten.

| ID | Judul | Prekondisi | Langkah | Data Uji | Hasil yang Diharapkan | Prioritas | Tipe |
|---|---|---|---|---|---|---|---|
| TC-PAY-009 | Pajak dihitung setelah diskon | Order + diskon | 1. Subtotal Rp 200.000, diskon 10%<br>2. Hitung pajak | Subtotal Rp 200.000; diskon 10% | Dasar pajak = Rp 180.000 (bukan 200.000); PPN 11% & PB1 10% dari Rp 180.000 | High | functional |
| TC-PAY-010 | PPN & PB1 dipisah di struk | Order dibayar | 1. Lihat struk | Item kena pajak | Struk menampilkan PPN dan PB1 sebagai baris terpisah sesuai regulasi | High | functional |
| TC-PAY-011 | Perhitungan PPN 11% benar | Order Rp 100.000 (tanpa diskon) | 1. Bayar & cek struk | Subtotal Rp 100.000 | PPN = Rp 11.000; PB1 = Rp 10.000; total = Rp 121.000 | High | functional |
| TC-PAY-012 | Pembulatan pecahan konsisten | Subtotal menghasilkan pecahan | 1. Subtotal Rp 99.999 | Subtotal Rp 99.999 | Pembulatan diterapkan konsisten (strategi ditentukan); selisih pembulatan ≤ 1 rupiah per baris dan tercatat | High | edge |
| TC-PAY-013 | PB1 nilai berbeda per daerah | Konfigurasi PB1 cabang = 10% (mis. DKI) | 1. Transaksi di cabang PB1 10% | Cabang dengan PB1 10% | PB1 dihitung 10%; cabang dengan konfigurasi lain memakai nilainya sendiri | Medium | functional |
| TC-PAY-014 | Pajak tidak retroaktif ke order lama | Ubah tarif pajak | 1. Ubah tarif PPN<br>2. Buka order lama | Order lama sebelum ubah tarif | Pajak order lama tetap tarif saat dibuat | Medium | edge |

## 4. Loyalty (Poin / Redeem / Voucher / Promo)

| ID | Judul | Prekondisi | Langkah | Data Uji | Hasil yang Diharapkan | Prioritas | Tipe |
|---|---|---|---|---|---|---|---|
| TC-PAY-015 | Poin bertambah per transaksi | Member login; aturan poin aktif | 1. Selesaikan transaksi member | Transaksi Rp 100.000; 1 poin / Rp 10.000 | Poin member bertambah 10 poin; riwayat poin tercatat | High | functional |
| TC-PAY-016 | Redeem poin sebagai potongan | Member punya poin cukup | 1. Pilih redeem poin<br>2. Selesaikan | 100 poin = potongan Rp 10.000 | Poin berkurang sesuai; tagihan terpotong; tidak dobel redeem | High | functional |
| TC-PAY-017 | Redeem poin melebihi saldo ditolak | Poin tidak cukup | 1. Coba redeem 100 poin, saldo 50 | Saldo poin 50 | Sistem menolak; poin tidak negatif | High | negative |
| TC-PAY-018 | Voucher valid (kode unik, syarat minimal) | Voucher aktif | 1. Input kode voucher<br>2. Penuhi syarat minimal | Voucher `MKN10` min Rp 100.000 | Voucher berlaku sekali; potongan diterapkan | High | functional |
| TC-PAY-019 | Voucher tidak memenuhi syarat minimal ditolak | Voucher min Rp 100.000 | 1. Tagihan Rp 80.000, pakai voucher | Tagihan < minimal | Voucher ditolak; pesan syarat belum terpenuhi | High | negative |
| TC-PAY-020 | Voucher dipakai ulang ditolak | Voucher sudah terpakai | 1. Pakai kode yang sama lagi | Kode `MKN10` sudah dipakai | Sistem menolak; voucher hanya sekali pakai | High | negative |
| TC-PAY-021 | Promo diskon persen | Promo aktif | 1. Terapkan promo diskon 20% | Subtotal Rp 150.000 | Potongan Rp 30.000 diterapkan; pajak dihitung setelah promo | High | functional |
| TC-PAY-022 | Promo bundling | Promo bundle aktif | 1. Beli item bundling | Combo A (2 item jadi 1 harga) | Harga bundle diterapkan; item bundle tidak dobel | Medium | functional |
| TC-PAY-023 | Poin lintas cabang (opsi konfigurasi) | Konfigurasi poin lintas cabang aktif | 1. Transaksi di cabang B lalu redeem di cabang C | Member sama | Poin terakumulasi/terpakai lintas cabang sesuai konfigurasi | Low | functional |

## 5. Rekonsiliasi

| ID | Judul | Prekondisi | Langkah | Data Uji | Hasil yang Diharapkan | Prioritas | Tipe |
|---|---|---|---|---|---|---|---|
| TC-PAY-024 | Rekonsiliasi per metode saat tutup shift | Shift aktif, transaksi beragam metode | 1. Tutup shift<br>2. Bandingkan total per metode | Tunai + QRIS + EDC | Total per metode sesuai jumlah transaksi; selisih terdeteksi | High | functional |
| TC-PAY-025 | Rekonsiliasi settlement gateway (harian) | Transaksi QRIS/EDC | 1. Jalankan job settlement | Transaksi QRIS/EDC hari ini | Data settlement gateway dicocokkan dengan transaksi internal; mismatch ditandai | Medium | functional |
| TC-PAY-026 | Selisih rekonsiliasi ditandai & butuh approval | Ada selisih | 1. Deteksi selisih<br>2. Finance review | Selisih kasir | Selisih ditandai; approval `reconcile.approve` oleh Finance dibutuhkan | High | functional |
