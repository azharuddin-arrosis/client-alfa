# PRD — Otorisasi (RBAC)

| Field | Nilai |
|---|---|
| Kode PRD | PRD-02 |
| Domain | Auth / RBAC |
| Status | Draft |
| Versi | 1.0 |
| Tanggal | 2026-11-29 |
| Terkait | `docs/rbac/rbac.md`, `docs/rbac/role.md`, `docs/01-arsitektur.md` |

---

## 1. Ringkasan & Tujuan

PRD ini mendefinisikan sistem otorisasi berbasis peran (RBAC) dengan tiga lapis kontrol: **Role → Permission → Scope (cakupan cabang)**, ditambah mekanisme **approval threshold** untuk aksi-aksi yang sensitif terhadap uang dan stok.

**Tujuan utama:**

1. Menerapkan prinsip **default deny** dan **least privilege**: setiap aksi ditolak kecuali diizinkan eksplisit, dan setiap peran hanya memegang izin minimum untuk tugasnya.
2. Menjamin **isolasi data per cabang** melalui cakupan `branch_id` sehingga tidak terjadi akses silang antar cabang.
3. Mendukung **approval threshold** untuk void/diskon, selisih opname, dan persetujuan PO berdasarkan nilai.
4. Menegakkan **pemisahan tugas (segregation of duties)** untuk mencegah penyalahgunaan.

## 2. Latar Belakang

Dengan 9 peran yang tersebar di 20+ cabang, risiko penyalahgunaan dan kebocoran data sangat tinggi bila otorisasi tidak ketat. Akses data harus dibedakan tidak hanya per peran, tetapi juga per cabang: seorang Branch Manager hanya boleh melihat data cabangnya, sementara Owner melihat semua cabang. Beberapa aksi berisiko (void transaksi, diskon besar, selisih stok, PO bernilai besar) memerlukan batas nilai dan persetujuan berjenjang agar tetap terkendali tanpa memperlambat operasional harian.

## 3. User Story Utama

| # | Sebagai | Saya ingin | Sehingga |
|---|---|---|---|
| US-1 | Owner | menetapkan peran dan cakupan cabang pada setiap pengguna | setiap staf hanya mengakses yang menjadi kewenangannya |
| US-2 | Branch Manager | menyetujui void/diskon yang melebihi batas kasir | transaksi berisiko terkendali |
| US-3 | Finance | menyetujui rekonsiliasi dan selisih besar (read-only untuk transaksi) | pemisahan tugas terjaga |
| US-4 | Purchasing | membuat PO tetapi **tidak** menyetujui PO sendiri | tidak ada konflik kepentingan |
| US-5 | Sistem | menolak akses lintas cabang dengan 403 + audit | percobaan akses ilegal terlacak |
| US-6 | Owner | melihat seluruh cabang, sedangkan Area Manager hanya cabang di areanya | hierarki scope berjalan |

## 4. Acceptance Criteria

- [ ] **AC-1** — Setiap aksi yang tidak memiliki izin eksplisit dikembalikan sebagai **403 Forbidden** (default deny).
- [ ] **AC-2** — Query data otomatis ter-filter `branch_id` sesuai cakupan pengguna; pengguna tidak dapat membaca/mengubah data cabang lain.
- [ ] **AC-3** — Matriks izin pada `docs/rbac/rbac.md` terimplementasi penuh (izin per peran), termasuk `✓`, `R` (read-only), `—` (tanpa akses), dan `✓ (batas)`.
- [ ] **AC-4** — Void/diskon oleh kasir hanya berlaku untuk order di **shift berjalan** dan nilainya ≤ ambang yang dikonfigurasi; melebihi ambang wajib approval manager.
- [ ] **AC-5** — Selisih stock opname di bawah ambang otomatis di-adjust; di atas ambang memerlukan approval manager/finance.
- [ ] **AC-6** — Persetujuan PO di atas nilai tertentu memerlukan approval area/owner (bukan pembuat PO).
- [ ] **AC-7** — Pemisahan tugas berlaku: pembuat PO tidak bisa menerima barang (GRN) pada PO yang sama, dan pembuat opname tidak bisa menyetujui selisih opname-nya sendiri (sesuai konfigurasi).
- [ ] **AC-8** — Percobaan akses lintas cabang tanpa izin dicatat dalam audit trail (403 tercatat).
- [ ] **AC-9** — Ketika pengguna dipindah cabang, token lama mencerminkan scope baru pada re-login berikutnya.
- [ ] **AC-10** — Pengguna dengan multi-role mendapat gabungan izin dengan cakupan = union dari cakupannya.
- [ ] **AC-11** — Perubahan izin/role yang dinonaktifkan berlaku seketika saat token di-refresh.
- [ ] **AC-12** — Setiap keputusan approval (void, diskon, opname, PO) tercatat dengan siapa, kapan, nilai, dan alasannya.

## 5. Kebutuhan Fungsional

### 5.1 Model Data
1. Entitas `users`, `roles`, `permissions`, `role_user`, `permission_role`, `user_scopes`, `branches`, `areas` sebagaimana `docs/rbac/rbac.md`.
2. `users.branch_id` = cabang utama staf operasional; `user_scopes` = daftar cabang yang boleh diakses (untuk owner/area/manager lintas cabang).
3. Role dan permission memakai slug stabil (contoh: `order.create`, `stock.adjust`).

### 5.2 Alur Otorisasi
1. **Auth Middleware:** validasi token, muat user + role + permission.
2. **Gate (Permission):** cek izin aksi (contoh `payment.process`).
3. **Scope:** query difilter `branch_id` sesuai cakupan (global scope + policy).
4. **Domain:** operasi dijalankan; audit dicatat.

### 5.3 Approval Threshold
1. **Konfigurasi ambang per cabang/peran:** ambang diskon kasir, ambang void, ambang selisih opname, ambang nilai PO.
2. **Alur persetujuan berjenjang:** kasir → branch manager → area manager → owner (sesuai nilai).
3. **Pencatatan persetujuan:** siapa menyetujui, nilai, alasan, timestamp.

### 5.4 Manajemen Peran
1. Admin (Owner) dapat membuat/menonaktifkan peran, mengubah pemetaan izin, dan menetapkan cakupan pengguna.
2. Dukungan **multi-role** per pengguna dengan cakupan gabungan.

## 6. Kebutuhan Non-Fungsional

- **Keamanan:** default deny, least privilege, pemisahan tugas; percobaan akses ilegal di-audit.
- **Audit:** seluruh aksi sensitif (ubah stok, uang, approval) tercatat lengkap.
- **Kinerja:** cache permission per pengguna untuk menghindari query berulang; pengecekan otorisasi ≤ 50 ms pada kondisi normal.
- **Konsistensi offline:** izin yang di-cache klien dipakai untuk membatasi aksi lokal saat offline; disegarkan saat online.
- **Skalabilitas:** index komposit `(branch_id, ...)` untuk query ter-scope.

## 7. Dependensi / Integrasi

- **Autentikasi (`prd-login.md`):** token membawa roles/permissions/scope.
- **POS Order & Payment (`prd-pos-order.md`, `prd-pos-payment.md`):** void/diskon memakai ambang dan approval.
- **Inventory (`prd-inventory-opname.md`, `prd-inventory-purchase.md`):** approval selisih opname dan PO.
- **Sistem Audit:** pencatatan keputusan approval dan percobaan akses.
- **spatie/laravel-permission** sebagai implementasi role/permission.

## 8. Prioritas (MoSCoW)

| Kebutuhan | Prioritas |
|---|---|
| Role + permission + scope (default deny) | **Must** |
| Filter data `branch_id` otomatis | **Must** |
| Matriks izin 9 peran sesuai `docs/rbac/rbac.md` | **Must** |
| Approval threshold void/diskon | **Must** |
| Approval threshold selisih opname | **Must** |
| Approval threshold PO (berjenjang) | **Must** |
| Audit percobaan akses ilegal (403) | **Must** |
| Pemisahan tugas (PO vs GRN, opname vs approve) | **Should** |
| Multi-role dengan cakupan gabungan | **Should** |
| Antarmuka admin untuk kelola peran/izin | **Should** |
| Cache izin untuk kinerja | **Could** |
