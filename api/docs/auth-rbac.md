# Auth & RBAC — API

Cakupan: login token (Sanctum), peran & permission (spatie), cakupan cabang (`branch_id`), dan PIN override untuk aksi sensitif.

- Base URL dev: `http://127.0.0.1:8010/api`
- Header wajib: `Accept: application/json`
- Autentikasi: `Authorization: Bearer <token>`

## Akun demo (hasil seeder)

| Peran | Email | Password | PIN |
|---|---|---|---|
| Owner | `owner@resto.test` | `password` | — |
| Branch Manager | `manager.jakarta@resto.test` | `password` | — |
| Kasir | `kasir@resto.test` | `password` | `1234` |

## Endpoint

### POST /auth/login

```bash
curl -X POST http://127.0.0.1:8010/api/auth/login \
  -H 'Accept: application/json' -H 'Content-Type: application/json' \
  -d '{"email":"owner@resto.test","password":"password"}'
```

```json
{
  "token": "1|0bMgCrrWkl3dimqh...",
  "user": {
    "id": 1,
    "name": "Owner Demo",
    "email": "owner@resto.test",
    "branch_id": null,
    "branch": null,
    "roles": ["owner"],
    "permissions": ["auth.login", "user.manage", "..."],
    "is_active": true,
    "last_login_at": "2026-11-30T01:19:52+00:00"
  }
}
```

- `422` — email/password salah (validasi `email`).
- `403` — akun nonaktif.
- Rate limit `5 percobaan / 15 menit` per IP.

### GET /auth/me

Mengembalikan user aktif beserta role & permission (dibungkus `data`).

```json
{ "data": { "id": 1, "name": "Owner Demo", "branch_id": 1, "branch": { "id": 1, "code": "CBG-01", "name": "Resto Jakarta Pusat" }, "roles": ["owner"], "permissions": ["..."] } }
```

### POST /auth/logout

Menghapus token yang sedang dipakai. Respons `204`.

### POST /auth/pin/verify

Untuk aksi sensitif (void, diskon manual, refund, buka laci). Throttle `10/menit`.

```json
// request
{ "pin": "1234" }
// 200
{ "ok": true, "user": { "id": 3, "name": "Kasir Jakarta", "roles": ["kasir"] } }
// 422
{ "message": "PIN salah.", "errors": { "pin": ["PIN salah."] } }
```

### GET /branches

Hanya `owner` dan `area_manager` (policy `BranchPolicy`). Selain itu `403`.

```json
{ "data": [ { "id": 1, "code": "CBG-01", "name": "Resto Jakarta Pusat", "area": "Jakarta", "timezone": "Asia/Jakarta", "is_active": true } ] }
```

### GET /users · POST /users · PATCH /users/{id}

Butuh permission `user.manage`. Query opsional: `?branch_id=1&role=kasir`.

Body `POST /users`:

```json
{
  "name": "Rani Kusuma",
  "email": "rani@resto.test",
  "password": "rahasia123",
  "role": "kasir",
  "branch_id": 1,
  "pin": "1234",
  "is_active": true
}
```

## 9 peran & permission

Seeder: `database/seeders/RolePermissionSeeder.php` (matriks dari `docs/rbac/rbac.md`).

`owner`, `area_manager`, `branch_manager`, `kasir`, `waiter`, `kitchen`, `gudang`, `purchasing`, `finance`.

Contoh permission: `order.create`, `order.void`, `order.discount`, `payment.process`, `shift.open`, `shift.close`, `stock.adjust`, `stock.opname`, `po.create`, `po.approve`, `report.sales`, `report.finance`, `user.manage`, `branch.manage`, `tax.manage`.

## Cakupan cabang

`App\Modules\Branch\Support\BranchScope` menentukan cabang yang boleh disentuh:

| Peran | Cakupan |
|---|---|
| `owner` | semua cabang (`null` = tanpa filter) |
| `area_manager` | cabang dengan `area` sama dengan cabang user |
| lainnya | `branch_id` milik user saja |

Trait `BranchScoped` memasang global scope Eloquent sehingga query otomatis terfilter `branch_id`. Model `Branch` memakai kolom `id` sebagai kolom scope.

## Struktur kode

```
app/Modules/Auth/{Controllers,Requests,Resources,Services,Policies}
app/Modules/Branch/{Controllers,Models,Resources,Policies,Support}
database/seeders/{RolePermissionSeeder,DemoDataSeeder}.php
tests/Feature/AuthRbacTest.php   (11 test)
```

## Test

```bash
cd api && php artisan test --filter=AuthRbacTest
```
