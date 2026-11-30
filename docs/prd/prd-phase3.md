# PRD Fase 3 — FOH, Engagement, Performance, Reporting

**Status:** Final scope (keputusan bisnis sudah dikunci)
**Cakupan:** 6 pilar (FOH, BOH, Customer Engagement, Security, Service & Team, Sales & Profit)

## 0. Keputusan bisnis (dari owner)

| # | Topik | Keputusan |
|---|---|---|
| 1 | Split bill | **Fleksibel**: per item, per orang (seat), dan custom nominal |
| 2 | Split payment | Multi-metode per tagihan **dan** bisa dipisah per tamu |
| 3 | Varian menu | Harga beda per varian; varian **custom** bisa dibuat per menu |
| 4 | Loyalty | **1 poin per Rp 1** (configurable: earn rate, redeem rate, min tukar, expiry) |
| 5 | Identitas pelanggan | Cukup **nama + nomor HP** (tanpa login/OTP untuk order) |
| 6 | Reservasi | Per **slot waktu** + pax + **deposit minimal 20%** (configurable) |
| 7 | Notifikasi WA | **Approved** (waiting list + reservasi) |
| 8 | OTP | Untuk **refund** dan **diskon besar** (di atas ambang config) |
| 9 | Absensi | **Fleksibel**: PIN, QR badge, GPS (per cabang bisa pilih metode) |
| 10 | Laporan | **Semua** metrik (sales, AOV, top produk, jam sibuk, service level, performa waiter) sedetail mungkin |

## 1. Skema inti (Gelombang A)

### Pelanggan & loyalty
- `customers`: id, name, phone (unique), email?, birth_date?, notes?, loyalty_points (cached), is_active, timestamps.
- `loyalty_ledger`: id, customer_id, order_id?, type (`earn|redeem|adjust|expire`), points (signed), balance_after, note, user_id, created_at.
- `settings`: key (unique), value (json), group, description, branch_id (nullable = global), updated_by.

Config kunci: `loyalty.earn_per_rupiah` (default 1), `loyalty.redeem_per_point` (default 1), `loyalty.min_redeem`, `loyalty.expiry_days`, `discount.otp_threshold`, `reservation.deposit_pct` (20), `reservation.slot_minutes` (90), `attendance.methods` (json per cabang), `otp.provider`.

- `otp_codes`: id, user_id?, phone, code_hash, purpose (`refund|discount|reservation`), order_id?, expires_at, consumed_at, attempts.

### Varian menu
- `menu_variant_groups`: id, menu_item_id, name (mis. "Ukuran"), required, min_select, max_select, sort_order, is_active.
- `menu_variant_options`: id, group_id, name (mis. "Large"), price_delta (integer rupiah, boleh negatif), is_default, sort_order, is_active.

### Order v2
- `orders` +: `channel` (`pos|waiter|qr|online`), `customer_id?`, `table_session_id?`, `parent_order_id?` (merge), `split_from_order_id?`, `source_token?`, `deposit_amount` (untuk reservasi).
- `order_items` +: `variant_summary` (json label+nama), `variants_total` (integer), `parent_item_id?` (split per item), `seat_no` (unsigned tinyint, nullable).
- `order_splits`: id, order_id, label, type (`item|seat|custom`), amount, paid_total, status (`open|paid`).
- `payments` +: `split_id?`, `guest_label?`.
- `table_sessions`: id, branch_id, table_id, opened_by, pax, status (`open|closed`), opened_at, closed_at.
- `order_events`: id, order_id, type (`created|sent_to_kitchen|cooking|ready|served|paid|void|split|merge`), payload json, user_id, created_at.

### Reservasi & waiting list
- `reservations`: id, branch_id, customer_name, phone, pax, slot_start, slot_end, status (`pending|confirmed|seated|no_show|cancelled`), deposit_required, deposit_paid, order_id?, notes, created_by.
- `waiting_list`: id, branch_id, name, phone, pax, status (`waiting|notified|seated|cancelled`), joined_at, notified_at, note.

### Absensi
- `attendances`: id, branch_id, user_id, type (`in|out`), method (`pin|qr|gps`), at, lat?, lng?, accuracy?, device?, source_ref?, created_at.
- `attendance_qr_tokens`: id, branch_id, token (unique), expires_at, created_by.

## 2. Kontrak API (ringkas)

### CRM (`api/routes/crm.php`)
```
GET/POST/PATCH /customers           (cari by ?q= nama/hp)
GET  /customers/{id}                → + loyalty_ledger, total_spend, visits
POST /loyalty/earn                  { customer_id, order_id }   (dipanggil saat paid)
POST /loyalty/redeem                { customer_id, order_id, points } → diskon
GET/PUT /settings                   { key: value }
POST /otp/request                   { purpose, phone?, order_id? }
POST /otp/verify                    { purpose, code, order_id? }
```

### Order v2 (`api/routes/order-v2.php`)
```
POST /orders/{id}/split             { type: item|seat|custom, items?: [{item_id,qty}], seats?: [...], custom?: [{label, amount}] }
POST /orders/{id}/merge             { order_ids: [] }        → gabung ke satu bill
GET  /orders/{id}/splits
POST /orders/{id}/payments          (sudah ada; + split_id?, guest_label?)
GET  /orders/{id}/events
POST /table-sessions                { branch_id, table_id, pax }
POST /table-sessions/{id}/close
```

### Public (tanpa auth) (`api/routes/public.php`)
```
GET  /public/menu?branch_id=&table=
POST /public/orders                 { branch_id, table_code?, channel: qr|online, name, phone, type, items[] }
GET  /public/orders/{token}         → status pesanan
```

### Reservasi & waiting list (`api/routes/reservation.php`)
```
GET  /reservations?date=&branch_id=
POST /reservations                  { branch_id, name, phone, pax, slot_start } → hitung deposit 20%
POST /reservations/{id}/confirm     { deposit_paid }
GET  /waiting-list?branch_id=
POST /waiting-list                  { branch_id, name, phone, pax }
POST /waiting-list/{id}/notify      → kirim WA
```

### Absensi (`api/routes/attendance.php`)
```
POST /attendance/clock              { method: pin|qr|gps, pin?, qr_token?, lat?, lng? }
GET  /attendance?branch_id=&date=
POST /attendance/qr-token           → buat token QR untuk cabang
```

## 3. Acceptance criteria (inti)

- Split bill per item/seat/custom menghasilkan sub-tagihan yang **totalnya sama** dengan bill asal, dan pembayaran per split mengurangi sisa tagihan order.
- Merge bill menyatukan item beberapa order ke satu bill; order asal ditandai `merged`.
- Split payment: total semua metode = grand total; bisa lintas tamu (`guest_label`).
- Varian: harga akhir = harga item + Σ `price_delta`; varian wajib harus dipilih; tersimpan di `order_items.variant_summary` supaya struk & dapur menampilkan varian.
- Loyalty: earn 1 poin/Rp 1 (default), redeem mengurangi total; ledger mencatat saldo.
- QR/online: buat order tanpa login dengan nama+HP; muncul di KDS & Transaksi dengan `channel` benar.
- Reservasi: deposit = 20% (config), status berubah otomatis dari pending → confirmed setelah deposit.
- Waiting list: notify → status `notified` + timestamp + WA terkirim (provider bisa dummy di dev).
- Absensi: 3 metode; GPS menyimpan lat/lng/accuracy; PIN memakai `users.pin_hash`; QR memakai token kedaluwarsa.
- OTP: refund & diskon besar wajib OTP; percobaan dibatasi; kode kedaluwarsa 5 menit.
- Laporan: penjualan harian/periode, AOV, top produk, jam sibuk, service level (waktu order→ready), performa waiter, multi-outlet.

## 4. Bukan cakupan gelombang ini
- Gateway pembayaran online real (QRIS dinamis/Midtrans) — struktur disiapkan, integrasi menyusul.
- Integrasi printer thermal & EDC hardware.
- Mesin loyalty berbasis CRM eksternal.
