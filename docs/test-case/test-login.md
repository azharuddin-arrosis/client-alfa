# Test Case — Login & Autentikasi

Dokumen ini memuat test case untuk modul autentikasi (login online, login offline via token cache, penanganan kegagalan, logout, dan rate limit).

Referensi: [`../auth/login.md`](../auth/login.md)

---

## 1. Login Online

| ID | Judul | Prekondisi | Langkah | Data Uji | Hasil yang Diharapkan | Prioritas | Tipe |
|---|---|---|---|---|---|---|---|
| TC-LOGIN-001 | Login online berhasil dengan kredensial valid | Akun aktif tersedia; koneksi internet stabil; perangkat belum punya token cache | 1. Buka aplikasi<br>2. Masukkan email & password<br>3. Klik **Login** | `email=kasir.cbd@resto.id`, `password=Kasir#123` | Token Sanctum diterbitkan; respons memuat `token`, `user`, `roles`, `permissions`, `branch_id`, `shift` aktif (bila ada); token & profil disimpan ke IndexedDB; diarahkan ke dashboard sesuai role | High | functional |
| TC-LOGIN-002 | Respons login memuat scope cabang (branch_id) | Akun kasir cabang Jakarta-Pusat | 1. Login sebagai kasir cabang tertentu<br>2. Periksa payload respons | Kasir cabang `branch_id=B01` | Payload berisi `branch_id=B01`; aplikasi menyimpan scope ini untuk filter data offline | High | functional |
| TC-LOGIN-003 | Login berhasil menampilkan izin sesuai role | Akun waiter aktif | 1. Login sebagai waiter<br>2. Cek daftar izin yang diterima | Waiter cabang B01 | Daftar `permissions` hanya berisi izin waiter (mis. `order.create`, `order.read`), tanpa `payment.process` | High | functional |

## 2. Login Offline (Token Cache)

| ID | Judul | Prekondisi | Langkah | Data Uji | Hasil yang Diharapkan | Prioritas | Tipe |
|---|---|---|---|---|---|---|---|
| TC-LOGIN-004 | Login offline berhasil dengan token cache valid | Pengguna pernah login; token valid tersimpan di IndexedDB; koneksi dimatikan | 1. Matikan koneksi internet<br>2. Buka aplikasi<br>3. Pilih **Lanjut (offline)** | Token cache masih valid (belum expired) | Aplikasi masuk **mode offline**; indikator offline tampil di status bar; pengguna bisa bertransaksi | High | functional |
| TC-LOGIN-005 | Login offline ditolak tanpa token cache | Belum pernah login / cache dibersihkan; koneksi mati | 1. Matikan koneksi<br>2. Buka aplikasi | Tidak ada token di IndexedDB | Aplikasi menampilkan pesan "Tidak dapat login tanpa koneksi"; form login tidak bisa digunakan; tidak ada mode offline | High | negative |
| TC-LOGIN-006 | Validasi ulang token saat koneksi kembali (reconnect) | Masuk mode offline; lalu koneksi kembali | 1. Login offline<br>2. Nyalakan koneksi<br>3. Amati proses validasi | Token masih valid di server | Token divalidasi ulang ke server; profil/izin di-refresh; indikator offline hilang | High | functional |
| TC-LOGIN-007 | Token dicabut saat offline → logout paksa saat reconnect | Token di server dicabut (mis. staff resign) saat perangkat offline | 1. Login offline<br>2. Server mencabut token<br>3. Nyalakan koneksi | Token sudah di-revoke | Aplikasi melakukan **logout paksa**; pengguna kembali ke form login; outbox tersisa disinkronkan lebih dulu bila memungkinkan | High | edge |

## 3. Kegagalan Login

| ID | Judul | Prekondisi | Langkah | Data Uji | Hasil yang Diharapkan | Prioritas | Tipe |
|---|---|---|---|---|---|---|---|
| TC-LOGIN-008 | Password salah → error generik | Akun aktif | 1. Input email benar, password salah<br>2. Klik Login | `email=owner@resto.id`, `password=Salah#000` | Muncul error generik **"Email atau password salah"**; tidak mengungkapkan mana yang salah; tidak ada token yang tersimpan | High | negative |
| TC-LOGIN-009 | Email tidak terdaftar → error generik sama | — | 1. Input email acak<br>2. Klik Login | `email=ghost@resto.id` | Pesan error identik dengan password salah (tidak membocorkan keberadaan akun) | Medium | negative |
| TC-LOGIN-010 | Akun nonaktif → pesan khusus | Akun `user.active=false` | 1. Input kredensial akun nonaktif<br>2. Klik Login | Akun kasir yang dinonaktifkan admin | Muncul pesan **"Akun dinonaktifkan, hubungi admin"**; login ditolak; tidak ada token diterbitkan | High | negative |
| TC-LOGIN-011 | Field wajib kosong | — | 1. Kosongkan email & password<br>2. Klik Login | `email=""`, `password=""` | Validasi sisi klien & server menolak; pesan field wajib tampil | Low | negative |

## 4. Token & Sesi

| ID | Judul | Prekondisi | Langkah | Data Uji | Hasil yang Diharapkan | Prioritas | Tipe |
|---|---|---|---|---|---|---|---|
| TC-LOGIN-012 | Token expired saat online → paksa re-login | Token sudah kedaluwarsa; perangkat online | 1. Buka aplikasi dengan token expired<br>2. Akses endpoint | Token expired | Server balas `401`; aplikasi mengarahkan ke form login; cache token dihapus | High | functional |
| TC-LOGIN-013 | Token expired saat offline → tetap izinkan kerja | Token expired tetapi perangkat offline | 1. Buka aplikasi offline dengan token expired | Token expired (belum ada koneksi) | Aplikasi tetap mengizinkan bekerja offline; re-login dipaksa saat online | High | edge |
| TC-LOGIN-014 | Ganti password dari pusat → token lama dicabut | Pengguna aktif di 2 perangkat | 1. Admin ganti password dari pusat<br>2. Perangkat lain mencoba akses | Token lama | Token lama dicabut server; semua sesi lain logout paksa dan diminta re-login | High | functional |

## 5. Logout

| ID | Judul | Prekondisi | Langkah | Data Uji | Hasil yang Diharapkan | Prioritas | Tipe |
|---|---|---|---|---|---|---|---|
| TC-LOGIN-015 | Logout normal | Pengguna login; ada outbox tersisa | 1. Klik **Logout**<br>2. Amati proses | 3 item outbox belum sync | Outbox tersisa disinkronkan lebih dulu (bila online); token cache & data lokal sensitif dihapus; token di-revoke di server; kembali ke form login | High | functional |
| TC-LOGIN-016 | Logout saat offline | Pengguna login; koneksi mati | 1. Klik Logout (offline) | Outbox belum sync | Token cache dihapus; outbox dipertahankan agar bisa sync saat online berikutnya; tidak ada error | Medium | edge |
| TC-LOGIN-017 | Logout paksa dari server (kehilangan perangkat) | Perangkat hilang | 1. Admin revoke token dari pusat | Token aktif | Perangkat tersebut kehilangan akses pada request berikutnya; sesi dicabut seketika | High | functional |

## 6. Rate Limit & Keamanan

| ID | Judul | Prekondisi | Langkah | Data Uji | Hasil yang Diharapkan | Prioritas | Tipe |
|---|---|---|---|---|---|---|---|
| TC-LOGIN-018 | Rate limit login (anti brute force) | Endpoint login aktif | 1. Coba login salah 5× berturut-turut<br>2. Coba login ke-6 | 5 percobaan gagal dalam < 60 detik | Pada percobaan ke-6 server balas `429 Too Many Requests`; pengguna diminta menunggu; throttle aktif | High | negative |
| TC-LOGIN-019 | Reset throttle setelah jeda | Sempat kena throttle | 1. Tunggu durasi throttle habis<br>2. Coba login lagi | Interval throttle sudah lewat | Login bisa dicoba kembali normal | Medium | functional |
| TC-LOGIN-020 | Audit log login | Pengguna login | 1. Login<br>2. Periksa log audit | Perangkat & waktu login | Tercatat waktu, perangkat, dan IP login di audit trail | Medium | functional |
