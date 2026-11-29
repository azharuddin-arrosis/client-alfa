# PRD — Login & Autentikasi

| Field | Nilai |
|---|---|
| Kode PRD | PRD-01 |
| Domain | Auth |
| Status | Draft |
| Versi | 1.0 |
| Tanggal | 2026-11-29 |
| Terkait | `docs/auth/login.md`, `docs/01-arsitektur.md`, `docs/rbac/rbac.md` |

---

## 1. Ringkasan & Tujuan

PRD ini mendefinisikan kebutuhan fungsional dan non-fungsional untuk autentikasi terpusat pada seluruh perangkat aplikasi — POS, Kitchen Display (KDS), dashboard manajemen, dan web QR pelanggan.

**Tujuan utama:**

1. Menyediakan proses **login online** yang aman bagi seluruh peran (Owner, Area Manager, Branch Manager, Kasir, Waiter, Kitchen, Gudang, Purchasing, Finance).
2. Menjamin operasional tidak berhenti dengan **login offline** (lanjut sesi menggunakan token yang di-cache) ketika koneksi internet putus.
3. Menyediakan mekanisme **logout** yang bersih, termasuk sinkronisasi outbox yang tersisa sebelum sesi berakhir.
4. Menerapkan standar **keamanan** dasar: hash kata sandi, rate-limit anti brute-force, penyimpanan token yang aman, dan pencabutan token jarak jauh.

## 2. Latar Belakang

Aplikasi melayani 20+ cabang dengan model *offline-first*. Kasir di lapangan harus tetap dapat masuk dan bekerja meski koneksi terputus. Tanpa dukungan login offline, seluruh transaksi terhenti saat internet mati. Di sisi lain, karena sistem menyimpan data keuangan dan stok yang sensitif, autentikasi harus ketat: token tidak boleh bocor, percobaan login berulang harus dibatasi, dan akses harus dapat dicabut seketika dari pusat (misalnya saat pegawai berhenti).

Autentikasi menjadi fondasi seluruh modul lain (RBAC, POS, Inventory) karena token yang diterbitkan membawa profil, peran, izin, dan cakupan cabang (`branch_id`).

## 3. User Story Utama

| # | Sebagai | Saya ingin | Sehingga |
|---|---|---|---|
| US-1 | Kasir | login dengan email & kata sandi saat internet tersedia | saya bisa memulai shift dan bertransaksi |
| US-2 | Kasir | masuk kembali secara offline menggunakan sesi yang sudah di-cache | saya tetap melayani pelanggan saat internet putus |
| US-3 | Waiter/Kitchen | masuk dari perangkat KDS/dashboard dengan role masing-masing | saya diarahkan ke antarmuka yang sesuai peran |
| US-4 | Owner/Admin | mencabut akses (revoke) akun pegawai yang berhenti | akses terputus seketika di semua perangkat |
| US-5 | Staf | logout dengan aman | data lokal sensitif dibersihkan dan outbox disinkronkan |
| US-6 | Admin | menonaktifkan akun | akun nonaktif tidak bisa login lagi |
| US-7 | Finance/Owner (opsional) | mengaktifkan MFA | akses peran sensitif lebih terlindungi |

## 4. Acceptance Criteria

- [ ] **AC-1** — Login online berhasil dengan email + kata sandi yang valid dan mengembalikan `token`, profil `user`, `roles`, `permissions`, `branch_id`, dan `shift` aktif dalam satu respons `POST /api/login`.
- [ ] **AC-2** — Kata sandi disimpan dan diverifikasi menggunakan `bcrypt`; kata sandi tidak pernah disimpan/dikirim dalam bentuk *plain text*.
- [ ] **AC-3** — Login dengan kredensial salah mengembalikan pesan generik "Email atau kata sandi salah" (tidak membocorkan komponen mana yang salah).
- [ ] **AC-4** — Setelah 5 percobaan login gagal berturut-turut dari IP/akun yang sama, akun dikunci sementara minimal 15 menit (rate-limit) dan kejadian dicatat di log.
- [ ] **AC-5** — Token disimpan di **IndexedDB** (bukan `localStorage`); token dikirim via header `Authorization: Bearer`.
- [ ] **AC-6** — Ketika koneksi mati dan ada token valid di cache, pengguna dapat masuk ke **mode offline**; indikator offline tampil di status bar.
- [ ] **AC-7** — Saat koneksi pulih, token divalidasi ulang ke server; bila token kedaluwarsa/dicabut, pengguna dipaksa logout.
- [ ] **AC-8** — Login akun yang dinonaktifkan mengembalikan pesan "Akun dinonaktifkan, hubungi admin" dan tidak menerbitkan token.
- [ ] **AC-9** — Logout menghapus token cache, membersihkan data lokal sensitif, dan mengirim outbox tersisa ke server (bila online) sebelum sesi ditutup.
- [ ] **AC-10** — Setiap peristiwa login (berhasil/gagal) dan logout tercatat di audit trail (waktu, perangkat, alamat IP, `branch_id`).
- [ ] **AC-11** — Pencabutan token dari pusat membuat sesi aktif di semua perangkat pengguna tersebut tidak valid pada validasi/refresh berikutnya.
- [ ] **AC-12** — Jika pengguna login sementara shift masih terbuka di cabang tersebut, sistem menawarkan "lanjutkan shift" atau "buka shift baru".

## 5. Kebutuhan Fungsional

### 5.1 Login Online
1. Pengguna memasukkan email dan kata sandi pada form login.
2. Klien mengirim `POST /api/login` (throttle aktif).
3. Server memverifikasi kredensial (bcrypt) dan status akun (`active`).
4. Bila valid, server menerbitkan token Sanctum dan mengembalikan paket sesi: `token`, `user`, `roles`, `permissions`, `branch_id`, `shift` aktif (jika ada).
5. Klien menyimpan paket sesi ke IndexedDB dan mengarahkan pengguna ke dashboard sesuai peran.

### 5.2 Login Offline (Lanjut Sesi)
1. Aplikasi mendeteksi tidak ada koneksi.
2. Bila ada token + profil di cache IndexedDB, izinkan masuk **mode offline**.
3. Indikator offline ditampilkan di status bar.
4. Saat koneksi pulih, sistem memanggil endpoint validasi token dan menyegarkan profil/izin; bila tidak valid → logout paksa.

### 5.3 Logout
1. Pengguna memicu logout.
2. Sistem menyinkronkan outbox tersisa (bila online).
3. Sistem menghapus token cache dan data lokal sensitif (opsional: hapus seluruh data offline).
4. Sistem memanggil endpoint revoke token (bila online).

### 5.4 Manajemen Sesi & Keamanan
1. Dukungan **revoke jarak jauh** (force logout) dari dashboard admin untuk akun tertentu.
2. Dukungan **password reset** dari pusat; saat kata sandi berubah, token lama dicabut.
3. Dukungan **MFA** opsional (fase lanjut) minimal untuk role Finance/Owner.
4. Log audit per peristiwa: login sukses, login gagal, logout, force logout, akun terkunci.

## 6. Kebutuhan Non-Fungsional

- **Offline-first:** login offline hanya memerlukan token cache lokal; tidak ada ketergantungan pada koneksi saat memulai sesi offline.
- **Keamanan:** bcrypt untuk kata sandi; token di IndexedDB; throttle/rate-limit pada endpoint login; pesan error generik agar tidak membantu serangan enumerasi akun.
- **Audit:** seluruh peristiwa autentikasi tercatat lengkap (siapa, kapan, dari perangkat mana, hasil).
- **Kinerja:** respons login online ≤ 2 detik pada kondisi normal; deteksi offline ≤ 1 detik.
- **Ketersediaan:** kegagalan server pusat tidak menghalangi pengguna yang sudah punya token cache untuk bekerja offline.
- **Portabilitas:** berjalan konsisten di perangkat POS (tablet/PC), KDS, dashboard web, dan web QR.

## 7. Dependensi / Integrasi

- **RBAC (`docs/rbac/rbac.md`):** respons login membawa `roles` + `permissions` + `branch_id` yang menjadi dasar otorisasi.
- **Shift (`prd-pos-shift.md`):** login mengembalikan shift aktif untuk lanjut/tutup shift.
- **Sync Engine (`docs/01-arsitektur.md`):** logout menyinkronkan outbox tersisa.
- **Profil Pengguna:** data pengguna, status aktif/nonaktif, dan pemetaan cabang.
- **Sistem Audit:** penulisan log autentikasi.

## 8. Prioritas (MoSCoW)

| Kebutuhan | Prioritas |
|---|---|
| Login online (email + kata sandi, bcrypt, Sanctum) | **Must** |
| Penyimpanan token di IndexedDB + header Bearer | **Must** |
| Login offline (lanjut sesi dari cache) | **Must** |
| Logout + sinkronisasi outbox tersisa | **Must** |
| Rate-limit anti brute-force + pesan error generik | **Must** |
| Revoke jarak jauh / nonaktifkan akun | **Must** |
| Audit trail login/logout | **Must** |
| Validasi ulang token saat reconnect | **Should** |
| Tawaran lanjut shift saat login | **Should** |
| MFA untuk Finance/Owner | **Could** |
| Hapus seluruh data offline saat logout | **Could** |
