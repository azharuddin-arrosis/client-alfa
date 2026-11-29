# RBAC — Role-Based Access Control (End-to-End)

## 1. Konsep Dasar

Sistem otorisasi memakai tiga lapis:

```
Role ──▶ Permission ──▶ Scope (cakupan data / branch)
```

1. **Role** — kumpulan izin yang melekat pada pengguna (contoh: Kasir, Branch Manager).
2. **Permission** — aksi spesifik (contoh: `order.create`, `stock.adjust`).
3. **Scope** — cakupan data yang boleh diakses (semua cabang / area / satu cabang / gudang tertentu).

Contoh: seorang Kasir punya permission `payment.process` tapi scope-nya hanya `branch_id` tempat dia bekerja.

## 2. Prinsip

- **Default deny**: semua aksi ditolak kecuali diizinkan eksplisit.
- **Least privilege**: tiap role hanya punya izin minimum untuk tugasnya.
- **Data-level scope**: izin saja tidak cukup; akses baris data dibatasi `branch_id`.
- **Audit**: setiap aksi terekam (siapa, apa, kapan, dari mana).

## 3. Model Data

```
users (id, name, email, password, branch_id?, active)
roles (id, name, slug)
permissions (id, name, slug)
role_user (role_id, user_id, scope)
permission_role (permission_id, role_id)
user_scopes (user_id, branch_id)  -- untuk owner/area multi-cabang
branches (id, area_id, name)
areas (id, name)
```

- `branch_id` di `users`: cabang utama user (untuk staf operasional).
- `user_scopes`: daftar cabang yang boleh diakses (untuk owner/area/manager lintas cabang).

## 4. Hirarki & Scope

| Role | Scope data |
|---|---|
| Owner / Super Admin | Semua cabang |
| Area / Regional Manager | Cabang dalam area yang dipegang |
| Store / Branch Manager | Satu cabang |
| Kasir, Waiter, Kitchen, Gudang | Satu cabang (tempat bekerja) |
| Purchasing | Semua (pembelian terpusat) atau per cabang (konfigurasi) |
| Finance / Accounting | Semua cabang (read-only + approval) |

## 5. Matriks Permission

Legenda: `✓` izin penuh, `R` read-only, `—` tidak ada.

| Permission | Owner | Area | Branch Mgr | Kasir | Waiter | Kitchen | Gudang | Purch | Finance |
|---|---|---|---|---|---|---|---|---|---|
| **Autentikasi & profil** | | | | | | | | | |
| `auth.login` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `user.manage` | ✓ | R | R (cabang) | — | — | — | — | — | R |
| **Menu & produk** | | | | | | | | | |
| `menu.read` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | R |
| `menu.manage` | ✓ | ✓ | ✓ | — | — | — | — | — | — |
| `recipe.manage` (BOM) | ✓ | ✓ | ✓ | — | — | — | ✓ | — | R |
| **POS** | | | | | | | | | |
| `order.create` | ✓ | ✓ | ✓ | ✓ | ✓ | — | — | — | — |
| `order.read` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | — | — | R |
| `order.void` | ✓ | ✓ | ✓ | ✓ (batas) | — | — | — | — | R |
| `order.discount` | ✓ | ✓ | ✓ | ✓ (batas) | — | — | — | — | R |
| `payment.process` | ✓ | ✓ | ✓ | ✓ | — | — | — | — | R |
| `shift.open` / `shift.close` | ✓ | ✓ | ✓ | ✓ | — | — | — | — | R |
| **Inventory** | | | | | | | | | |
| `stock.read` | ✓ | ✓ | ✓ | — | — | — | ✓ | — | R |
| `stock.adjust` | ✓ | ✓ | ✓ | — | — | — | ✓ | — | — |
| `stock.transfer` | ✓ | ✓ | ✓ | — | — | — | ✓ | — | R |
| `stock.opname` | ✓ | ✓ | ✓ | — | — | — | ✓ | — | R |
| `stock.waste` | ✓ | ✓ | ✓ | — | — | — | ✓ | — | R |
| **Purchase** | | | | | | | | | |
| `po.create` | ✓ | ✓ | ✓ | — | — | — | ✓ | ✓ | R |
| `po.approve` | ✓ | ✓ | ✓ | — | — | — | — | — | R |
| `grn.create` (terima barang) | ✓ | ✓ | ✓ | — | — | — | ✓ | ✓ | R |
| `supplier.manage` | ✓ | ✓ | — | — | — | — | — | ✓ | R |
| **Finance & laporan** | | | | | | | | | |
| `report.sales` | ✓ | ✓ | ✓ | — | — | — | — | — | ✓ |
| `report.inventory` | ✓ | ✓ | ✓ | — | — | — | ✓ | — | ✓ |
| `report.finance` | ✓ | — | — | — | — | — | — | — | ✓ |
| `reconcile.approve` | ✓ | — | — | — | — | — | — | — | ✓ |
| **Konfigurasi** | | | | | | | | | |
| `tax.manage` | ✓ | — | — | — | — | — | — | — | ✓ |
| `branch.manage` | ✓ | — | — | — | — | — | — | — | — |
| `promo.manage` | ✓ | ✓ | ✓ | — | — | — | — | — | R |
| `loyalty.manage` | ✓ | ✓ | ✓ | — | — | — | — | — | R |

*Catatan: `✓ (batas)` berarti ada batas nilai (mis. diskon maksimum, void dalam shift berjalan saja). Rincian batas di `role.md`.*

## 6. Alur Otorisasi (request → response)

```mermaid
sequenceDiagram
    participant C as Klien
    participant M as Auth Middleware
    participant G as Gate (Permission)
    participant S as Scope (branch_id)
    participant D as Domain

    C->>M: request + token
    M->>M: validasi token, load user + role + permission
    alt token invalid
        M-->>C: 401 Unauthorized
    end
    M->>G: cek permission aksi
    alt permission ditolak
        G-->>C: 403 Forbidden
    end
    G->>S: filter data by branch_id (scope)
    S->>D: jalankan query ter-scope
    D-->>C: hasil
```

1. **Middleware Auth**: validasi token, muat user + role + permission.
2. **Gate**: cek permission aksi (contoh `stock.adjust`).
3. **Scope**: query otomatis difilter `branch_id` sesuai cakupan user (global scope + policy).
4. **Domain**: operasi dijalankan; audit dicatat.

## 7. Aturan Khusus

1. **Void / diskon** oleh kasir dibatasi: hanya order di shift berjalan, nilai diskon ≤ batas yang dikonfigurasi; melebihi itu wajib approval manager.
2. **Stock adjustment besar** (selisih opname di atas ambang) wajib approval manager/finance.
3. **Persetujuan PO** melebihi nilai tertentu wajib approval area/owner.
4. **Perubahan data master** (menu, harga, resep) hanya manager ke atas.
5. **Finance** read-only untuk transaksi, tapi bisa approve rekonsiliasi & kelola pajak.
6. **Pemisahan tugas**: pembuat PO tidak boleh sekaligus menerima barang (opsi konfigurasi), pembuat opname tidak boleh approve selisihnya.

## 8. Edge Case

| Kasus | Perilaku |
|---|---|
| User pindah cabang | Admin update `branch_id`/scope; token lama scope ikut berubah saat re-login |
| Akses lintas cabang tanpa izin | 403 + audit (percobaan akses dicatat) |
| Role ganda (multi-role) | Permissions gabungan; scope = union cakupan |
| Role dihapus/dinonaktifkan | User kehilangan izin seketika saat token refresh |

## 9. Test Case Terkait

Lihat [`test-case/test-rbac.md`](../test-case/test-rbac.md).
