# Plan — Pisah Auth: Admin · POS · Waiter

**Status:** Fase 1 selesai (auth surface terpisah). Test ditunda; fokus flow dulu.

## Keputusan

| # | Topik | Keputusan |
|---|---|---|
| 1 | Pembayaran waiter | **Semua ke kasir/POS** — waiter tidak menerima pembayaran |
| 2 | Shift waiter | **Tanpa shift/float**; cukup presensi "mulai tugas" (PIN) |
| 3 | Mode perangkat | **1 perangkat = 1 mode** (`pos` \| `waiter` \| `kds`) |
| 4 | Login admin | **Email + password** saja (sesi panjang) |

## Tiga surface

| Surface | Entry | Auth | Sesi (IndexedDB key) | Ability token | Role |
|---|---|---|---|---|---|
| Admin | `/login` | email + password | `session-admin` | `admin` | owner, area_manager, branch_manager, finance, purchasing, gudang |
| POS Kasir | `/pos/open` | perangkat + NIP + PIN + float | `session-pos` | `pos` | kasir, branch_manager, area_manager, owner |
| Waiter | `/waiter/open` | perangkat + NIP + PIN (tanpa float) | `session-waiter` | `waiter` | waiter |
| KDS (device) | `/kds/open` | perangkat + PIN | `session-kds` | `kds` | kitchen, + manager |

Aturan:
- **Token ber-ability**: middleware `abilities:admin|pos|waiter|kds`. Token POS tidak bisa akses `/admin`, token admin tidak bisa transaksi POS.
- **Sesi terpisah**: logout di satu surface tidak mengeluarkan surface lain.
- **Silang guard**: user dengan role yang sama tapi token beda surface tetap ditolak di surface lain.

## Perubahan per lapisan

### Database
- `pos_devices.mode` (`pos`|`waiter`|`kds`), default `pos`; kode aktivasi per mode.
- `staff_presence` (user_id, device_id, mode, started_at, ended_at) — presensi ringan waiter/kitchen
  (opsional: pakai `attendances` yang sudah ada, method `pin`).
- `shifts` tetap hanya untuk mode `pos` (kasir).
- `personal_access_tokens.abilities` diisi per surface saat login.

### Backend
- `POST /api/pos/devices/activate` → ikut mode perangkat.
- `POST /api/pos/shifts/open` → ability `pos`, mode device harus `pos`.
- `POST /api/waiter/session/open` → ability `waiter`, mode device `waiter`, tanpa float; catat presensi.
- `POST /api/kds/session/open` → ability `kds`, mode device `kds`.
- Route group dipisah: `routes/admin.php` (ability admin), `routes/pos.php`, `routes/waiter.php`, `routes/kds.php`.
- Login admin (`/auth/login`) menerbitkan token ability `admin` saja.

### Frontend
- `tokenStore` menerima `surface` → kunci berbeda.
- `AuthProvider` menerima `surface` prop; dipasang per app root (`AdminApp`, `PosApp`, `WaiterApp`, `KdsApp`).
- Redirect per role: admin→`/admin`, kasir→`/pos`, waiter→`/waiter`, kitchen→`/kds`.
- Guard route menolak bila ability/surface tidak cocok.

## App Waiter (isi)

- `/waiter/open`: PIN pad besar, tampil cabang + meja perangkat.
- `/waiter`: 
  - daftar meja (status saja, read-only),
  - pilih menu + varian/add-on + catatan,
  - kirim ke dapur (order `open`, `channel=waiter`),
  - "Pesanan saya" + tombol minta bill ke kasir,
  - papan **Siap diantar** (tandai served),
  - **tanpa** bayar, shift, float, laporan.
- Presensi: tombol "Mulai tugas"/"Selesai tugas" (PIN), dicatat ke `attendances`.

## Fase kerja

1. **Fase 1 — Fondasi auth surface** (semua surface tetap pakai UI yang ada)
   - `pos_devices.mode`, ability token, middleware, `tokenStore` per surface, guard silang, redirect.
   - `/pos` dan `/admin` sudah terpisah sesi.
2. **Fase 2 — App Waiter** (`/waiter/open`, `/waiter`), tanpa pembayaran & shift.
3. **Fase 3 — KDS device mode** + presensi kitchen.
4. **Fase 4 — Admin perangkat**: halaman kelola device (mode, cabang, revoke, kode aktivasi), penugasan `user_branches` via UI, rate-limit PIN.

## Acceptance (flow, bukan test otomatis)

- Admin login → hanya bisa buka `/admin`; membuka `/pos` diarahkan ke `/pos/open`.
- Kasir buka POS via NIP+PIN → bisa transaksi; tidak bisa buka `/admin`.
- Waiter buka `/waiter` → bisa buat pesanan & tandai served; tidak ada tombol bayar/shift.
- Perangkat mode waiter menolak buka shift kas (dan sebaliknya).
- Logout admin tidak mematikan sesi POS pada tab lain.
