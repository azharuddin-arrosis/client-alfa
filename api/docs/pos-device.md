# POS Device & Shift (PIN)

Model 3 lapis: **perangkat → kasir (PIN) → shift**.

## 0. Mode perangkat & surface auth

| Surface | Entry | Auth | Ability token |
|---|---|---|---|
| Admin | `/login` | email + password | `admin` |
| POS kasir | `/pos/open` | perangkat mode `pos` + NIP + PIN + float | `pos` |
| Waiter | `/pos/open` (device `waiter`) → `/waiter` | NIP + PIN, tanpa float | `waiter` |
| KDS | `/kds/open` | perangkat mode `kds` + NIP + PIN | `kds` |

Kode aktivasi demo: `AKTIF-CBG01` (pos), `AKTIF-WTR01` (waiter), `AKTIF-KDS01` (kds).

### Sesi KDS + presensi

```
POST /api/pos/kds/session/open   (header X-Pos-Device) { employee_code, pin }  → token ability kds
POST /api/pos/kds/session/end    (Bearer token kds)                            → presensi keluar + cabut token
```

- Saat sesi dibuka, sistem otomatis mencatat **presensi masuk** (`attendances`, method `pin`, device nama layar).
- "Selesai tugas" mencatat **presensi keluar** dan mencabut token sesi.
- Daftar kru untuk perangkat KDS hanya role `kitchen` (+ manager/owner).
Token memakai ability; middleware menolak lintas surface.

## 1. Aktivasi perangkat (sekali)

```bash
POST /api/pos/devices/activate
{ "code": "AKTIF-CBG01", "name": "Tablet Kasir 1" }   # name opsional
```

Respons: `token` perangkat + info cabang. Token disimpan di IndexedDB klien
(`pos-device`), dikirim sebagai header `X-Pos-Device` untuk endpoint shift.

- Perangkat **terikat 1 cabang**; kasir hanya bisa buka shift bila ditugaskan di cabang itu
  (`user_branches`) atau global role (`owner`, `area_manager`).
- Admin dapat menonaktifkan perangkat (`pos_devices.is_active`).

## 2. Daftar kasir perangkat

```bash
GET /api/pos/shift-users      # header X-Pos-Device
```

Mengembalikan kasir aktif yang punya PIN + akses cabang: `name`, `employee_code`, `roles`.

## 3. Buka shift (NIP/nama + PIN)

```bash
POST /api/pos/shifts/open     # header X-Pos-Device
{ "employee_code": "KSR-001", "pin": "1234", "opening_float": 300000 }
```

Respons: `token` sesi kasir (Sanctum, dipakai semua endpoint transaksi) + data shift
(`service_rate`, `tax_rate`, `rounding_to`, `branch_name`).

Aturan:
- PIN salah → 422 `pin`.
- Kasir tidak ditugaskan di cabang perangkat → 422 `employee_code`.
- Kasir masih punya shift terbuka → 422.

## 4. Serah terima shift (kasir sakit/pulang)

```bash
POST /api/pos/shifts/{shift}/handover   # header X-Pos-Device
{ "counted_cash": 300000, "employee_code": "WTR-002", "pin": "2222", "opening_float": 100000 }
```

Menutup shift lama **blind close** (expected & selisih) lalu membuka shift baru untuk kasir
pengganti, plus token sesi baru. `shifts.handover_from_shift_id` menyimpan jejak.

## 5. Alur aplikasi

```
/pos/open  → aktivasi perangkat (kode) → pilih kasir → PIN + modal awal
           → sesi kasir disimpan → /pos (POS normal)
/pos       → "Tutup shift" (blind close) → "Serah terima shift" → /pos/open lagi
```

Email+password tetap dipakai untuk back-office (`/login`), bukan untuk kasir.

## Demo

| Item | Nilai |
|---|---|
| Kode aktivasi | `AKTIF-CBG01` (Tablet Kasir 1, CBG-01) |
| Kasir | `KSR-001` Andi Pratama — PIN `1234` |
| Kasir Bandung | `KSR-002` Sinta Maharani — PIN `2345` |
| Waiter | `WTR-001` Bagas (1111), `WTR-002` Nadia (2222), `WTR-003` Fajar (3333) |
| Manager | `MGR-001` Rina Kartika — PIN `9999` |
| Owner | `OWN-001` Arif Nugroho — PIN `0000` |

## Tabel

`pos_devices`, `user_branches`, `users.employee_code`, `shifts.device_id`,
`shifts.handover_from_shift_id`.


## 6. Kelola perangkat (admin)

```
GET    /api/pos-devices
POST   /api/pos-devices                 { name, mode, branch_id } → kode aktivasi baru
PATCH  /api/pos-devices/{id}           { name?, mode?, branch_id?, is_active? }
POST   /api/pos-devices/{id}/regenerate → kode baru + token lama gugur
POST   /api/pos-devices/{id}/revoke     → cabut token (harus aktivasi ulang)
DELETE /api/pos-devices/{id}
```

Halaman admin: **Pengaturan → Perangkat POS** (`/admin/devices`).

## 7. Penugasan cabang (multi-cabang)

```
GET /api/users/{user}/branches
PUT /api/users/{user}/branches   { branch_ids: [1,2], default_branch_id: 1 }
```

Halaman admin: **Pengguna → tombol "Atur cabang"**.

## 8. Proteksi PIN

Endpoint sesi (`/pos/shifts/open`, `/pos/shifts/{id}/handover`,
`/pos/waiter/session/open`, `/pos/kds/session/open`) dibatasi `throttle:10,1`
(10 percobaan per menit per IP+perangkat). PIN salah berulang → 429.
