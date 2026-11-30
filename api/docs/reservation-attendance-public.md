# Reservasi, Waiting List, Absensi, & Public Ordering (Fase 3)

Modul baru: `app/Modules/Reservation`, `app/Modules/Attendance`, `app/Modules/PublicOrder`.
Route file: `routes/reservation.php`, `routes/attendance.php`, `routes/public.php` — **sengaja belum didaftarkan** di `bootstrap/app.php`.

> Migrasi **belum dijalankan** di server dev (aturan kerja: tidak `php artisan migrate`).
> Test memakai `RefreshDatabase`, jadi skema diuji penuh di SQLite in-memory.

## 1. Migrasi

| File | Tabel |
|---|---|
| `2026_11_30_122000_create_reservations_table.php` | `reservations` |
| `2026_11_30_122010_create_waiting_list_table.php` | `waiting_list` |
| `2026_11_30_122020_create_attendances_table.php` | `attendances` |
| `2026_11_30_122030_create_attendance_qr_tokens_table.php` | `attendance_qr_tokens` |
| `2026_11_30_122040_add_geo_coordinates_to_branches_table.php` | `branches.lat`, `branches.lng` (nullable, guarded) |
| `2026_11_30_122050_add_customer_phone_to_orders_table.php` | `orders.customer_phone` (nullable, guarded) |

Kolom tambahan memakai `Schema::hasColumn()` supaya aman bila kolom sudah dibuat modul lain.

### Skema ringkas

**reservations**: `id, branch_id, customer_name, phone, pax, slot_start, slot_end, status (pending|confirmed|seated|no_show|cancelled), deposit_required, deposit_paid, order_id?, notes?, created_by?, timestamps`
— unique `(branch_id, slot_start, phone)`, index `(branch_id, slot_start, status)`.

**waiting_list**: `id, branch_id, name, phone, pax, status (waiting|notified|seated|cancelled), joined_at, notified_at?, note?, timestamps`.

**attendances**: `id, branch_id, user_id, type (in|out), method (pin|qr|gps), at, lat?, lng?, accuracy?, device?, source_ref?, created_at`
(decimal `lat/lng` 10,7; `accuracy` 8,2).

**attendance_qr_tokens**: `id, branch_id, token (unique), expires_at, created_by?, timestamps`.

## 2. Endpoint

### Reservasi & waiting list (`api/routes/reservation.php`, `auth:sanctum`)
| Method | URI | Keterangan |
|---|---|---|
| GET | `/api/reservations?date=&branch_id=&status=` | daftar reservasi (scoped cabang) |
| POST | `/api/reservations` | `{branch_id, customer_name, phone, pax, slot_start, estimated_amount?, notes?}` → hitung `slot_end` & deposit |
| POST | `/api/reservations/{id}/confirm` | `{deposit_paid}` → `confirmed` (harus ≥ `deposit_required`) |
| POST | `/api/reservations/{id}/seat` | → `seated` |
| POST | `/api/reservations/{id}/cancel` | → `cancelled` |
| GET | `/api/waiting-list?branch_id=&status=` | daftar waiting list |
| POST | `/api/waiting-list` | `{branch_id, name, phone, pax, note?}` |
| POST | `/api/waiting-list/{id}/notify` | kirim WA (driver `log`) → status `notified` + `notified_at` |
| POST | `/api/waiting-list/{id}/seat` / `/cancel` | ubah status |

Permission: `reservation.manage`.

### Absensi (`api/routes/attendance.php`, `auth:sanctum`)
| Method | URI | Keterangan |
|---|---|---|
| POST | `/api/attendance/clock` | `{method: pin\|qr\|gps, pin?, qr_token?, lat?, lng?, accuracy?, device?, type?}` |
| GET | `/api/attendance?branch_id=&date=` | rekap absensi harian (default: cabang & tanggal user) |
| POST | `/api/attendance/qr-token` | buat token QR 5 menit → `{token, branch_id, expires_at}` |

Permission: `attendance.clock` untuk clock; `attendance.manage` untuk list & QR token.

Perilaku:
- Metode diizinkan diambil dari setting `attendance.methods` (default `['pin','qr','gps']`), fallback config.
- PIN dicek ke `users.pin_hash` (`User::verifyPin`).
- QR dicek token + cabang + `expires_at` (TTL 5 menit, `attendance.qr_ttl_minutes`).
- GPS menyimpan `lat/lng/accuracy`. Bila cabang punya `lat/lng`, jarak (haversine) > `attendance.gps_radius_m` (default 150) ditolak. Bila cabang belum punya koordinat → diterima & dicatat.
- `type` otomatis: belum ada absensi hari ini → `in`, terakhir `in` → `out`. Bisa dipaksa lewat field `type`.

### Public ordering (`api/routes/public.php`, tanpa auth)
| Method | URI | Keterangan |
|---|---|---|
| GET | `/api/public/menu?branch_id=&table=` | menu cabang, hanya item tersedia + varian aktif |
| POST | `/api/public/orders` | `{branch_id, table_code?, channel: qr\|online, name, phone, type?, items:[{menu_item_id, qty, note?, variant_option_ids?}]}` |
| GET | `/api/public/orders/{token}` | status pesanan via `orders.source_token` |

Detail:
- Harga & total dihitung server. Memakai `App\Modules\Pos\Services\PricingService` (guarded `class_exists`) bila tidak ada varian; varian dihitung manual (`price_delta`) dengan formula service/tax/rounding yang sama.
- `user_id` order diisi user `owner` cabang; fallback user pertama cabang (FK wajib). Tidak ada user → 422.
- `channel` (`qr|online`) dan `source_token` (32 char acak) disimpan di `orders`; HP di `orders.customer_phone`.
- Event `order_events` tipe `created` mencatat `payload.created_by_system = true` (bila tabel tersedia).

## 3. Notifikasi WA

`App\Modules\Reservation\Services\WhatsAppNotifier`:
- Driver default `log` → `Log::info('whatsapp.message', [...])` (masuk `storage/logs/laravel.log`).
- Provider lain belum memanggil API eksternal; ditandai `skipped` + `Log::warning`.
- Config (`config/resto.php`):

```php
'wa' => [
    'provider' => env('RESTO_WA_PROVIDER', 'log'),
    'token'    => env('RESTO_WA_TOKEN'),
    'endpoint' => env('RESTO_WA_ENDPOINT'),
    'sender'   => env('RESTO_WA_SENDER'),
],
```

## 4. Config keys (`config/resto.php`)

| Key | Default | Dipakai |
|---|---|---|
| `reservation.deposit_pct` | `20` | deposit = pct × estimasi |
| `reservation.slot_minutes` | `90` | `slot_end = slot_start + menit` |
| `reservation.slot_capacity` | `40` | total pax per slot (overlap) per cabang |
| `reservation.avg_spend_per_pax` | `100000` | basis estimasi bila `estimated_amount` kosong |
| `attendance.methods` | `['pin','qr','gps']` | metode yang diizinkan |
| `attendance.gps_radius_m` | `150` | radius absensi GPS |
| `attendance.qr_ttl_minutes` | `5` | masa berlaku token QR |
| `wa.*` | lihat atas | notifier |

Semua nilai bisa dioverride lewat tabel `settings` (global/cabang) via `SettingService`; service memakai `class_exists` guard sehingga modul tetap jalan tanpa CRM.

## 5. Registrasi route (belum dilakukan)

Tambahkan di `bootstrap/app.php` pada `then:`:

```php
then: function () {
    Route::middleware('api')
        ->prefix('api')
        ->group(base_path('routes/pos-advanced.php'));

    Route::middleware('api')->prefix('api')->group(base_path('routes/crm.php'));
    Route::middleware('api')->prefix('api')->group(base_path('routes/reservation.php'));
    Route::middleware('api')->prefix('api')->group(base_path('routes/attendance.php'));
    Route::middleware('api')->prefix('api')->group(base_path('routes/public.php'));
},
```

## 6. Permission (RolePermissionSeeder)

Permission baru: `reservation.manage`, `attendance.manage`, `attendance.clock`.
- owner / area_manager / branch_manager: ketiganya.
- kasir / waiter: `attendance.clock`.
- finance: `reservation.manage` (manage, sesuai permintaan).

Jalankan `php artisan db:seed --class=RolePermissionSeeder` setelah migrasi.

## 7. Test

```bash
php artisan test tests/Feature/ReservationAttendanceTest.php tests/Feature/PublicOrderTest.php
```

Cakupan: deposit 20%, slot capacity, confirm, waiting-list notify (log), PIN valid/invalid, QR valid/kedaluwarsa, GPS simpan koordinat + tolak jarak jauh, menu publik hanya item tersedia, order publik `channel=qr` + token dapat dilihat, item habis ditolak.

## 8. Catatan migrasi

- Belum ada `php artisan migrate` dijalankan di dev; jalankan saat integrasi: `php artisan migrate`.
- `branches.lat/lng` diperlukan untuk uji radius GPS; selama kosong, absensi GPS diterima.
- Migrasi `orders.customer_phone` bersifat additif + guarded; tidak mengubah kolom order lain.
