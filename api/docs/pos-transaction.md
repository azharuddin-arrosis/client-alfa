# POS Transaksi — Shift, Order, Pembayaran

Semua endpoint butuh `Authorization: Bearer <token>`.

## Alur

```
buka shift → katalog → buat order → bayar → struk → tutup shift (blind close)
```

Permission: `shift.open`, `shift.close`, `order.create`, `payment.process`, `order.void`.

## Shift

```
GET  /api/shifts/current            → shift terbuka milik user (null bila belum)
POST /api/shifts                    { branch_id, opening_float }
POST /api/shifts/{id}/cash-movements { type: in|out, amount, reason }
POST /api/shifts/{id}/close         { counted_cash, notes? }
GET  /api/shifts/{id}               → ringkasan & Z-report data
```

### Buka shift

```json
{ "branch_id": 1, "opening_float": 500000 }
```

Satu user hanya boleh punya satu shift `open` (422 bila mencoba membuka lagi).
Respons menyertakan `service_rate`, `tax_rate`, `tax_label`, `branch_name`.

### Kas masuk/keluar (petty cash)

```json
{ "type": "out", "amount": 20000, "reason": "beli es batu" }
```

### Tutup shift — blind close

```json
{ "counted_cash": 650000 }
```

Server yang menghitung:

```
expected = opening_float + penjualan tunai + cash_in − cash_out
difference = counted_cash − expected
```

Respons: `expected_cash`, `counted_cash`, `difference`, `summary`
(`paid_count`, `gross_sales`, `by_method`, `cash_in`, `cash_out`).

## Katalog POS

```
GET /api/pos/catalog?branch_id=1
```

Hanya menu yang **tersedia dan terhubung ke cabang** tersebut. Harga promo sudah dihitung:
`price` (normal), `price_final` (setelah promo), `promo_label`.

## Order

```
GET  /api/orders?status=paid&method=tunai&type=dine_in&branch_id=1&shift_id=2&q=INV&date_from=2026-11-01&page=1&per_page=15&sort=id&direction=desc
POST /api/orders              { branch_id, shift_id?, type, items[] , table_id?, ... }
GET  /api/orders/{id}
POST /api/orders/{id}/payments { method, amount, tendered?, reference? }
POST /api/orders/{id}/void     { reason }
```

Diskon opsional saat membuat order:

```json
{
  "voucher_code": "HEMAT10",
  "manual_discount": 2000,
  "manual_discount_reason": "kompensasi"
}
```

- **Voucher**: divalidasi server (aktif, periode, min belanja, kuota). Persen/nominal,
  maksimum potongan didukung.
- **Potongan langsung**: nominal bebas, di-cap agar total tidak negatif.
  **Wajib `approval_pin` milik manager** (owner / area_manager / branch_manager).
- ```
grand_total = subtotal + service + tax − voucher_discount − manual_discount + rounding
```

**Pembulatan**: kolom `branches.rounding_to` (default 100). Total dibulatkan ke
kelipatan terdekat, selisihnya disimpan di `rounding_total` (bisa negatif).
Set `rounding_to = 0` untuk menonaktifkan.

Cek voucher sebelum checkout:

```
POST /api/vouchers/check   { code, subtotal }
→ { data: { code, label, discount } }
```

Voucher demo: `HEMAT10` (10%, min 50rb, maks 15rb), `NGOPI5K` (Rp 5.000, min 25rb).

`type`: `dine_in` | `takeaway` | `delivery` | `drive_thru`.
`items[]`: `{ menu_item_id, qty, note? }`.

**Total dihitung server** (angka klien diabaikan):

```
subtotal        = Σ(harga efektif × qty)
service_total   = round(subtotal × service_rate%)
tax_total       = round((subtotal + service_total) × tax_rate%)
grand_total     = subtotal + service_total + tax_total
```

Menu yang `is_available = false` ditolak (422). Kode order: `INV-YYYYMMDD-0001` per cabang.

### Bayar

```json
{ "method": "tunai", "amount": 94248, "tendered": 200000 }
```

- `amount` < sisa tagihan → 422.
- Tunai: `tendered` < `amount` → 422.
- Bila total pembayaran ≥ `grand_total` → status `paid`, `paid_at` diisi.
- `change_amount = tendered − amount` dikembalikan di respons.

### Void

```json
{ "reason": "pelanggan batal", "approval_pin": "9999" }
```

Void wajib PIN manager; `approved_by` dicatat di order.

Status jadi `void`, order tetap tersimpan untuk audit (belum memotong stok — menunggu modul inventory).

`GET /api/orders` mengembalikan `data` + `meta` (pagination) dan tiap order memuat
`cashier`, `methods`, `created_at` — dipakai halaman **Transaksi** di admin dan
daftar transaksi shift di POS.

## Tabel

`shifts`, `cash_movements`, `orders`, `order_items`, `payments`
(+ kolom `service_rate`, `tax_rate`, `tax_label`, `tax_included` di `branches`).

## Data diskon di order

`discount_total` (promo item), `voucher_code`, `voucher_discount`, `manual_discount`,
`manual_discount_reason` — semuanya ikut di respons list & detail order
(dipakai kolom **Diskon** di halaman Transaksi).

## Test

```bash
cd api && php artisan test --filter=PosTransactionTest   # 8 test
```
