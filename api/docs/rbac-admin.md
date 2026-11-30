# RBAC Admin API

Endpoint admin untuk mengelola role, permission, dan penugasan role ke pengguna.
Dibangun di atas `spatie/laravel-permission` (guard `web`).

File:

- `api/app/Modules/Auth/Controllers/RbacController.php`
- `api/routes/rbac.php` (belum terdaftar di `bootstrap/app.php`)

Semua endpoint mensyaratkan permission `user.manage`. Selain itu:

- Role bawaan (`owner`, `area_manager`, `branch_manager`, `kasir`, `waiter`,
  `kitchen`, `gudang`, `purchasing`, `finance`) hanya boleh diubah daftar
  permission-nya. Nama dan penghapusannya dikunci (422).
- Role custom bisa dibuat, diubah permission-nya, dan dihapus selama belum
  dipakai pengguna mana pun.
- Pengguna hanya boleh diberi role `owner` oleh owner.
- Owner tidak bisa mencabut role `owner` dari akunnya sendiri.

## Cara mendaftarkan route

Tambahkan di `then:` pada `bootstrap/app.php`:

```php
Route::middleware('api')
    ->prefix('api')
    ->group(base_path('routes/rbac.php'));
```

Route memakai middleware `auth:sanctum` dan `ability:admin` (sesi admin).

## Endpoint

| Method | Path | Body | Keterangan |
| ------ | ---- | ---- | ---------- |
| GET | `/api/rbac/roles` | – | Daftar role + `users_count` + nama permission |
| GET | `/api/rbac/permissions` | – | Permission dikelompokkan per prefix (`menu.*`, `order.*`, `stock.*`, …) |
| POST | `/api/rbac/roles` | `{ name, permissions[] }` | Buat role custom |
| PATCH | `/api/rbac/roles/{role}` | `{ permissions[] }` | Sync permission role (bawaan maupun custom) |
| DELETE | `/api/rbac/roles/{role}` | – | Hapus role custom yang belum dipakai |
| GET | `/api/rbac/users/{user}` | – | Role, permission langsung, dan permission efektif |
| PUT | `/api/rbac/users/{user}/roles` | `{ roles[] }` | Ganti seluruh role pengguna (minimal 1) |
| GET | `/api/rbac/matrix` | – | Matriks role × permission untuk tabel UI |

## Bentuk respons

```json
// GET /rbac/roles
{
  "data": [
    {
      "id": 1,
      "name": "owner",
      "is_default": true,
      "users_count": 2,
      "permissions": ["auth.login", "user.manage"]
    }
  ]
}
```

```json
// GET /rbac/permissions
{
  "data": [
    { "key": "menu", "label": "Menu", "permissions": ["menu.read", "menu.manage"] }
  ]
}
```

```json
// GET /rbac/matrix
{
  "data": {
    "permissions": [{ "key": "menu", "label": "Menu", "permissions": ["menu.read"] }],
    "roles": [{ "id": 1, "name": "owner", "is_default": true, "permissions": ["menu.read"] }]
  }
}
```

```json
// PUT /rbac/users/{user}/roles
{
  "data": {
    "user_id": 7,
    "roles": ["kasir"],
    "permissions": ["auth.login", "menu.read"]
  }
}
```

## Catatan

- Setiap perubahan permission/role memanggil `PermissionRegistrar::forgetCachedPermissions()`.
- Penghapusan role memakai 422 bila role bawaan atau masih dipakai pengguna.
- Halaman UI: `/admin/rbac/roles`, `/admin/rbac/users`, `/admin/rbac/matrix`
  (`web/src/pages/admin/rbac/`).
