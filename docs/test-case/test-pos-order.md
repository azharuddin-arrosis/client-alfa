# Test Case — POS: Pembuatan Order & Transisi Status

Dokumen ini memuat test case untuk pembuatan order per model layanan, transisi status order, void (dengan & tanpa izin), dan split bill.

Referensi: [`../pos/pos.md`](../pos/pos.md)

Status order acuan: `DRAFT → SENT_TO_KITCHEN → IN_PROGRESS → READY → SERVED/DELIVERED → PAID → CLOSED`, dengan cabang `VOID`.

---

## 1. Buat Order per Layanan

| ID | Judul | Prekondisi | Langkah | Data Uji | Hasil yang Diharapkan | Prioritas | Tipe |
|---|---|---|---|---|---|---|---|
| TC-POS-001 | Buat order Dine-in (meja) | Waiter login; meja tersedia; shift aktif | 1. Pilih layanan **Dine-in**<br>2. Pilih meja & pelanggan<br>3. Tambah item + modifier<br>4. Kirim ke dapur | Meja `T05`; item `Ayam Bakar` ×2, `Es Teh` ×2; modifier "tanpa es" | Order dibuat dengan status `DRAFT` lalu `SENT_TO_KITCHEN`; meja ditandai terisi; order terikat shift & branch | High | functional |
| TC-POS-002 | Buat order Takeaway / Self-Order QR | Pelanggan scan QR meja/toko | 1. Pelanggan pilih item via web QR<br>2. Submit & bayar<br>3. Dapur terima | Item `Nasi Goreng` ×1 | Order tercatat bertipe takeaway; tanpa meja; status lanjut ke dapur setelah bayar | High | functional |
| TC-POS-003 | Buat order Delivery (agregator/internal) | Kasir login; integrasi agregator aktif | 1. Pilih layanan **Delivery**<br>2. Pilih kanal (GoFood/internal)<br>3. Input alamat & item<br>4. Bayar | Item `Paket Ayam` ×1; kanal GoFood | Order bertipe delivery; tercatat kanal & ongkos; status target `DELIVERED` | High | functional |
| TC-POS-004 | Buat order Drive-thru / QSR | Kasir login; display dapur aktif | 1. Pilih layanan **Drive-thru**<br>2. Pilih menu combo<br>3. Bayar di jendela | Combo `Combo 1` ×1 | Order bertipe drive-thru; nomor antrean diberikan; dikirim ke display dapur | High | functional |
| TC-POS-005 | Harga diambil dari master terakhir | Menu harga berubah | 1. Buat order item<br>2. Cek harga tertangkap | Item `Ayam Bakar` harga terbaru Rp 35.000 | Harga order = harga master terakhir (cache offline bila tak online) | High | functional |
| TC-POS-006 | Perubahan harga tidak retroaktif | Ada order lama belum dibayar | 1. Ubah harga master<br>2. Buka order lama | Order lama harga lama | Harga order lama tetap harga saat dibuat, tidak berubah | Medium | edge |

## 2. Transisi Status Order

| ID | Judul | Prekondisi | Langkah | Data Uji | Hasil yang Diharapkan | Prioritas | Tipe |
|---|---|---|---|---|---|---|---|
| TC-POS-007 | Transisi normal penuh (dine-in) | Order dikirim ke dapur | 1. Dapur tandai `IN_PROGRESS`<br>2. Dapur tandai `READY`<br>3. Waiter tandai `SERVED`<br>4. Kasir bayar → `PAID`<br>5. Sistem tutup → `CLOSED` | Order `ORD-1001` | Status berpindah urut tanpa loncat; tiap transisi tercatat (user + waktu) | High | functional |
| TC-POS-008 | Dapur tandai selesai (READY) | Order `IN_PROGRESS` | 1. Kitchen tandai selesai | Order `ORD-1001` | Status jadi `READY`; KDS memperbarui antrean | High | functional |
| TC-POS-009 | Transisi ilegal (mis. DRAFT → PAID) ditolak | Order masih `DRAFT` | 1. Coba paksa status `PAID` | Order `ORD-1002` draft | Server menolak transisi ilegal; status tetap `DRAFT` | High | negative |
| TC-POS-010 | Delivery: status `DELIVERED` | Order delivery | 1. Kurir tandai terkirim | Order delivery `ORD-1003` | Status jadi `DELIVERED`; siap dibayar/diselesaikan | Medium | functional |
| TC-POS-011 | KDS menerima order realtime | Dapur online | 1. Waiter kirim order | Order baru | Order muncul di KDS < 1 detik | Medium | functional |

## 3. Void (dengan & tanpa izin)

| ID | Judul | Prekondisi | Langkah | Data Uji | Hasil yang Diharapkan | Prioritas | Tipe |
|---|---|---|---|---|---|---|---|
| TC-POS-012 | Void dengan izin kasir (shift berjalan) | Kasir shift aktif; order belum bayar | 1. Pilih order<br>2. Pilih Void + alasan | Order `ORD-1004` shift berjalan | Order batal (status `VOID`); alasan wajib tersimpan; audit mencatat siapa & kapan | High | functional |
| TC-POS-013 | Void tanpa izin / melebihi wewenang ditolak | Waiter coba void | 1. Waiter coba void order | Order `ORD-1004` | Server balas `403`; order tidak batal | High | negative |
| TC-POS-014 | Void wajib alasan | Kasir coba void tanpa alasan | 1. Void tanpa mengisi alasan | Order `ORD-1005` | Sistem menolak; pesan "alasan wajib diisi" | High | negative |
| TC-POS-015 | Void order sudah dibayar → perlu izin manager | Order berstatus `PAID` | 1. Kasir coba void order sudah bayar | Order `ORD-1006` PAID | Butuh approval manager; tanpa izin ditolak | High | functional |
| TC-POS-016 | Void order shift sebelumnya ditolak | Kasir coba void order shift lain | 1. Void order shift lama | Order milik shift sebelumnya | Server menolak; void hanya order shift berjalan | Medium | negative |

## 4. Split Bill

| ID | Judul | Prekondisi | Langkah | Data Uji | Hasil yang Diharapkan | Prioritas | Tipe |
|---|---|---|---|---|---|---|---|
| TC-POS-017 | Split bill rata per orang | Dine-in meja 4 orang; order gabung | 1. Pilih **Split bill**<br>2. Bagi rata 4 tagihan | Order meja `T05` total Rp 400.000 | Terbentuk 4 tagihan @ Rp 100.000; item tidak dobel; status masing-masing tagihan independen | High | functional |
| TC-POS-018 | Split bill per item | Order beberapa item | 1. Pilih split<br>2. Alokasikan item per tamu | Item A ke tamu 1, item B+C ke tamu 2 | Tagihan sesuai alokasi item; total seluruh tagihan = total order semula | High | functional |
| TC-POS-019 | Split bill menjaga total tidak berubah | Order total T | 1. Split jadi N tagihan | Total awal = jumlah semua tagihan | Total seluruh tagihan sama dengan total order awal; tidak ada pembulatan liar | High | edge |
| TC-POS-020 | Bayar sebagian tagihan split | Tagihan split dibuat | 1. Bayar salah satu tagihan | Tagihan 1 dibayar | Hanya tagihan tsb jadi `PAID`; tagihan lain tetap terbuka | Medium | functional |
| TC-POS-021 | Pajak & diskon didistribusi saat split | Order ada diskon level order + pajak | 1. Split order berdiskon | Diskon order 10% + PPN/PB1 | Diskon & pajak terdistribusi proporsional ke tiap tagihan; total tetap konsisten | High | edge |
