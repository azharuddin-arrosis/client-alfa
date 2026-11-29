# Login — Flow Autentikasi

## 1. Tujuan

Autentikasi terpusat untuk semua perangkat (POS, KDS, dashboard, QR pelanggan), dengan dukungan **login offline** (token di-cache) agar kasir tetap bisa bekerja saat internet putus.

## 2. Aktor

| Aktor | Perangkat | Keterangan |
|---|---|---|
| Staff (kasir, waiter, kitchen, dll.) | POS/KDS/dashboard | Login perangkat kerja |
| Owner/Manager/Finance | Dashboard web | Akses laporan |
| Pelanggan | Web QR | Tanpa login / login member (opsional) |

## 3. Diagram Flow

```mermaid
flowchart TD
    A[Mulai: buka aplikasi] --> B{Ada token di cache?}
    B -- Tidak --> C[Tampilkan form login]
    B -- Ya --> D{Cek koneksi}
    C --> E[Input email + password]
    E --> F[POST /api/login]
    F --> G{Valid?}
    G -- Tidak --> H[Tampilkan error<br/>invalid credentials]
    H --> C
    G -- Ya --> I[Terima token + profil + izin]
    I --> J[Simpan token ke cache lokal]
    J --> K[Arahkan ke dashboard sesuai role]
    D -- Online --> L[Validasi token ke server<br/>refresh profil/izin]
    L --> M{Token valid?}
    M -- Ya --> K
    M -- Tidak --> C
    D -- Offline --> N[Gunakan token cache<br/>masuk mode offline]
    N --> O[Tampilkan indikator offline]
    O --> P[Validasi ulang saat reconnect]
```

## 4. Rincian Proses

### 4.1 Login Online
1. Klien kirim `email` + `password` ke `POST /api/login`.
2. Server verifikasi (bcrypt). Bila berhasil, terbitkan token Sanctum.
3. Respons memuat: `token`, `user` (profil), `roles`, `permissions`, `branch_id` (scope), `shift` aktif (jika ada).
4. Klien simpan ke **IndexedDB** (bukan localStorage — lebih aman untuk token).

### 4.2 Login Offline (lanjut sesi)
1. Aplikasi mendeteksi tidak ada koneksi.
2. Bila ada token di cache, izinkan masuk **mode offline**.
3. Indikator offline tampil di status bar.
4. Saat koneksi kembali, token divalidasi ulang ke server; bila kedaluwarsa/dicabut → logout paksa.

### 4.3 Logout
- Hapus token cache, bersihkan data lokal sensitif (opsional), sinkronkan outbox tersisa terlebih dahulu.
- Logout paksa dari server (revoke token) untuk kasus kehilangan perangkat.

## 5. Keamanan

- **Token** disimpan di IndexedDB, dikirim via header `Authorization: Bearer`.
- **Password** di-hash bcrypt, tidak pernah disimpan plain.
- **Rate limit** login (throttle) cegah brute force.
- **Session management**: token bisa dicabut dari pusat (mis. staff resign).
- **Audit**: log waktu & perangkat login.
- **MFA** (opsional, fase lanjut) untuk role Finance/Owner.

## 6. Aturan & Edge Case

| Kasus | Perilaku |
|---|---|
| Password salah | Error generik "Email atau password salah" (jangan bocorkan mana yang salah) |
| Akun nonaktif | "Akun dinonaktifkan, hubungi admin" |
| Token kedaluwarsa saat offline | Tetap izinkan kerja; paksa re-login saat online |
| Login saat shift masih terbuka | Tawarkan lanjut shift atau buka shift baru |
| Ganti password dari pusat | Token lama dicabut, paksa re-login |

## 7. Test Case Terkait

Lihat [`test-case/test-login.md`](../test-case/test-login.md).
