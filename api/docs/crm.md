# CRM — Customers, Loyalty, Settings, OTP

Modul: `app/Modules/Crm/`. Route file: `routes/crm.php` (**belum didaftarkan** di
`bootstrap/app.php` pada gelombang ini).

## Skema

### `customers`
| kolom | tipe | catatan |
|---|---|---|
| id | bigint | PK |
| name | string(120) | |
| phone | string(30) | **unique** |
| email | string(150) | nullable |
| birth_date | date | nullable |
| notes | text | nullable |
| loyalty_points | unsigned bigint | cache saldo, default 0 |
| is_active | boolean | default true |

### `loyalty_ledger`
| kolom | tipe | catatan |
|---|---|---|
| id | bigint | PK |
| customer_id | FK customers | cascade |
| order_id | FK orders | nullable, nullOnDelete |
| type | string(20) | `earn\|redeem\|adjust\|expire` |
| points | signed int | +earn, −redeem |
| balance_after | unsigned bigint | saldo setelah mutasi |
| note | string(200) | nullable |
| user_id | FK users | nullable |
| created_at | timestamp | hanya created_at |

Ledger bersifat append-only (event sourcing ringan); saldo `customers.loyalty_points`
selalu diturunkan dari mutasi terakhir di dalam transaksi + row lock.

### `settings`
| kolom | tipe | catatan |
|---|---|---|
| id | bigint | PK |
| key | string(100) | notasi titik, mis. `loyalty.earn_per_rupiah` |
| value | json | skalar atau array |
| group | string(50) | prefix key |
| description | string(200) | nullable |
| branch_id | FK branches | **null = global**, terisi = override cabang |
| updated_by | FK users | nullable |
| timestamps | | |

Unique `(key, branch_id)`. Keunikan global (`branch_id` null) dijaga di service
(`updateOrCreate`).

### `otp_codes`
| kolom | tipe | catatan |
|---|---|---|
| id | bigint | PK |
| user_id | FK users | nullable |
| phone | string(30) | nullable |
| code_hash | string | bcrypt |
| purpose | string(20) | `refund\|discount\|reservation` |
| order_id | FK orders | nullable |
| expires_at | timestamp | +5 menit |
| consumed_at | timestamp | nullable (sekali pakai) |
| attempts | unsigned tinyint | default 0, maks 5 |

## Config keys (default `config/resto.php`)

| key | default | arti |
|---|---|---|
| `loyalty.earn_per_rupiah` | `1` | poin per Rp 1 belanja |
| `loyalty.redeem_per_point` | `1` | nilai Rp per poin saat tukar |
| `loyalty.min_redeem` | `100` | minimal poin untuk tukar |
| `loyalty.expiry_days` | `365` | masa berlaku poin |
| `discount.otp_threshold` | `50000` | ambang diskon wajib OTP |
| `reservation.deposit_pct` | `20` | deposit minimal reservasi (%) |
| `reservation.slot_minutes` | `90` | durasi slot |
| `attendance.methods` | `['pin','qr','gps']` | metode absensi |
| `otp.provider` | `log` | provider OTP (`log` = tulis ke log) |

Urutan resolusi `SettingService::get(key, default, branchId)`:
override cabang → global DB → `config('resto.*')` → `$default`.
Cache 60 detik per `(key, branchId)`; `set()` menghapus cache terkait.

## Endpoint

Semua di bawah `auth:sanctum`.

| Method | Path | Permission | Body / Query |
|---|---|---|---|
| GET | `/api/customers` | `customer.manage` | `?q=` nama/HP, `?is_active=`, `?per_page=` |
| POST | `/api/customers` | `customer.manage` | `{name, phone, email?, birth_date?, notes?}` |
| GET | `/api/customers/{id}` | `customer.manage` | — (kembalikan `loyalty_ledger`, `total_spend`, `visits`) |
| PATCH | `/api/customers/{id}` | `customer.manage` | field customer (phone unique) |
| POST | `/api/loyalty/earn` | `loyalty.manage` | `{customer_id, order_id}` |
| POST | `/api/loyalty/redeem` | `loyalty.manage` | `{customer_id, order_id, points}` |
| GET | `/api/settings` | `settings.manage` | `?branch_id=` |
| PUT | `/api/settings` | `settings.manage` | map flat `{ "loyalty.earn_per_rupiah": 2 }`, `?branch_id=` |
| POST | `/api/otp/request` | `otp.request` | `{purpose, phone?, order_id?}` |
| POST | `/api/otp/verify` | `otp.request` | `{purpose, code, order_id?}` |

### Contoh

Earn poin (dipanggil saat order paid):
```json
POST /api/loyalty/earn
{ "customer_id": 1, "order_id": 42 }
→ { "points": 42500, "balance_after": 42500, "ledger": { ... } }
```
Poin = `floor(grand_total × loyalty.earn_per_rupiah)`. Idempoten per `(customer, order)`.

Redeem:
```json
POST /api/loyalty/redeem
{ "customer_id": 1, "order_id": 42, "points": 1000 }
→ { "points": 1000, "discount": 1000, "balance_after": 4000, "ledger": { ... } }
```
Gagal 422 bila saldo kurang atau di bawah `loyalty.min_redeem`.

Settings:
```json
PUT /api/settings
{ "loyalty.earn_per_rupiah": 3 }
→ { "loyalty": { "earn_per_rupiah": 3, ... }, ... }
```
Override per cabang: `PUT /api/settings?branch_id=2` dengan body yang sama.

OTP:
```json
POST /api/otp/request { "purpose": "discount", "phone": "0812...", "order_id": 42 }
→ { "expires_at": "...", "provider": "log", "debug_code": "123456" }  // debug_code hanya local/testing

POST /api/otp/verify { "purpose": "discount", "code": "123456", "order_id": 42 }
→ { "verified": true }
```
`debug_code` **tidak** dikembalikan di production. Provider `log` menulis kode ke
`storage/logs/laravel.log`. Maks 5 percobaan, expiry 5 menit, sekali pakai.

## Permission

Ditambahkan di `RolePermissionSeeder`:
`customer.manage`, `settings.manage`, `otp.request` (`loyalty.manage` sudah ada).

| Role | customer | loyalty | settings | otp |
|---|---|---|---|---|
| owner | ✓ | ✓ | ✓ | ✓ |
| area_manager | ✓ | ✓ | ✓ | ✓ |
| branch_manager | ✓ | ✓ | ✓ | ✓ |
| kasir | ✓ | ✓ | ✓ | ✓ |
| waiter | ✓ | ✓ | — | ✓ |
| finance | — | ✓ | ✓ | — |

## Seeder

- `SettingsSeeder` — menulis default `config/resto.php` ke tabel `settings` (global).
- `CustomerSeeder` — 5 customer demo + riwayat saldo awal.
Keduanya terdaftar di `DatabaseSeeder`.

## Mengaktifkan route

Tambahkan pada `then:` di `bootstrap/app.php`:

```php
Route::middleware('api')
    ->prefix('api')
    ->group(base_path('routes/crm.php'));
```

## Test

```bash
php artisan test --filter=CrmTest
```

Mencakup CRUD customer, cari by phone, earn (1 poin/Rp 1) + idempotensi, redeem
sukses/gagal saldo/gagal min, settings get/set + branch override, OTP
request/verify/expiry/lock, serta permission kasir.
