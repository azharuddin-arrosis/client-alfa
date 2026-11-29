---
name: Resto RBAC
description: >
  Pola RBAC aplikasi restoran multi-cabang: 9 role, permission granular,
  cakupan data per cabang (branch_id), approval threshold, dan pemisahan tugas.
  Muat saat mengerjakan autentikasi, otorisasi, policy, atau isolasi data.
---

# RBAC Restoran Multi-Cabang

Sumber: `docs/rbac/rbac.md` (matriks izin) + `docs/rbac/role.md` (detail peran).

## Tiga Lapis
`Role → Permission → Scope (branch)`.

## 9 Role
Owner (semua), Area Manager (area), Branch Manager (cabang), Kasir, Waiter, Kitchen, Gudang, Purchasing, Finance (read-only + approval, semua).

## Prinsip
- **Default deny**; least privilege.
- **Data-level scope**: query selalu ter-filter `branch_id` (global scope + policy). Jangan pernah query tanpa filter branch.
- **Approval threshold**: void/diskon kasir terbatas; selisih opname besar → manager; PO besar → area/owner.
- **Pemisahan tugas**: pembuat PO ≠ approver; pembuat opname ≠ approver selisih.
- **Audit**: tiap aksi tercatat (siapa, apa, kapan).

## Implementasi
- Sanctum (token SPA) + spatie/laravel-permission + Policy.
- Scope: `users.branch_id` + `user_scopes` (untuk owner/area multi-cabang).
- Offline: token + profil di-cache; validasi ulang saat reconnect.
