# Master Data — Menu, Meja, Cabang

Semua endpoint butuh `Authorization: Bearer <token>`.

## Permission

| Aksi | Permission |
|---|---|
| Lihat menu | `menu.read` |
| Ubah menu (item, kategori, meja) | `menu.manage` |
| Ubah cabang | `branch.manage` |

`kasir` punya `menu.read` saja; `owner`/`area_manager` punya keduanya.

## Kategori menu

```
GET    /api/menu/categories
POST   /api/menu/categories            { name, sort_order?, is_active? }
PATCH  /api/menu/categories/{id}
DELETE /api/menu/categories/{id}       → 422 jika masih punya item
```

`GET` mengembalikan `items_count` per kategori.

## Item menu

```
GET    /api/menu/items?category_id=1&q=nasi&available=1&page=1&per_page=12&sort=price&direction=desc
GET    /api/menu/items/{id}
POST   /api/menu/items
PATCH  /api/menu/items/{id}
PATCH  /api/menu/items/{id}/availability   { is_available: false }   → 86-ing
DELETE /api/menu/items/{id}                 → soft delete (masuk recycle bin)
PATCH  /api/menu/items/{id}/restore         → pulihkan dari recycle bin
```

**Soft delete / recycle bin**

- `DELETE` hanya mengisi `deleted_at`; item hilang dari list default.
- `GET /api/menu/items?trashed=only` → isi recycle bin.
- `GET /api/menu/items?trashed=with` → termasuk yang terhapus.
- `PATCH /api/menu/items/{id}/restore` → kembalikan ke daftar aktif.

Pagination mengembalikan `meta`:

```json
{ "data": [ ... ], "meta": { "current_page": 1, "per_page": 12, "last_page": 2, "total": 24 } }
```

`sort` yang didukung: `name`, `price`, `category_id`, `updated_at`; `direction`: `asc`/`desc`.

Filter tambahan:

| Query | Arti |
|---|---|
| `promo=yes` / `promo=no` | ada promo / tanpa promo |
| `bestseller=1` | hanya menu terlaris |
| `price_min`, `price_max` | rentang harga |
| `branch_id` | hanya menu yang **siap di cabang** itu |

Respons item memuat `branches: [{ id, code, name, is_available }]` (ketersediaan per cabang).

Body item:

```json
{
  "category_id": 1,
  "name": "Nasi Goreng Kampung",
  "price": 42000,
  "image": "/products/nasi-goreng.jpg",
  "description": null,
  "is_available": true,
  "is_bestseller": true,
  "promo_type": "percent",
  "promo_value": 20,
  "promo_label": "Promo Spesial",
  "promo_start": "2026-11-30",
  "promo_end": "2026-12-14"
}
```

**Promo** (otomatis memotong harga di POS):

| Field | Isi |
|---|---|
| `promo_type` | `percent` atau `nominal` (null = tanpa promo) |
| `promo_value` | persen (1–100) atau rupiah; wajib bila `promo_type` diisi |
| `promo_label` | teks label di card (mis. "Promo Spesial") |
| `promo_start` / `promo_end` | periode aktif (opsional) |

Respons item menambahkan `promo_price` (harga setelah promo, `null` bila promo
tidak aktif/kedaluwarsa) dan `effective_price` (harga yang dipakai transaksi).
Promo `nominal` wajib lebih kecil dari `price` (422 bila tidak).

- `price` = integer rupiah (tanpa desimal).
- `image` = path aset (foto demo ada di `web/public/products/`).
- Nama item unik per kategori.

## Foto menu (multi image)

```
POST   /api/menu/items/{id}/images        multipart: images[] (maks 8 file, 4 MB/file)
DELETE /api/menu/images/{id}
PATCH  /api/menu/images/{id}/primary      jadikan gambar utama
```

- File disimpan di `storage/app/public/menu-images` dan disajikan di `/storage/...`
  (jalankan `php artisan storage:link` sekali).
- Gambar pertama otomatis jadi **utama** bila item belum punya.
- Menghapus gambar utama otomatis mempromosikan gambar berikutnya.
- Kolom `menu_items.image` selalu disinkronkan ke gambar utama — ini yang dipakai POS.

Respons item menyertakan:

```json
"image": "/storage/menu-images/xxx.jpg",
"images": [
  { "id": 1, "url": "/storage/menu-images/xxx.jpg", "is_primary": true },
  { "id": 2, "url": "/storage/menu-images/yyy.jpg", "is_primary": false }
]
```

## Meja (per cabang)

```
GET    /api/branches/{branch}/tables
POST   /api/branches/{branch}/tables   { code, capacity?, area?, is_active? }
PATCH  /api/tables/{id}
DELETE /api/tables/{id}
```

`code` unik per cabang (`A-01`, `A-02`, …). Cakupan cabang mengikuti `BranchScope` —
user cabang lain mendapat 404 (data tidak terekspos).

## Cabang

```
GET    /api/branches
POST   /api/branches        { code, name, area?, timezone?, is_active? }
PATCH  /api/branches/{id}
```

## Seeder

`database/seeders/MenuSeeder.php` — 8 kategori, 24 item (foto `/products/*.jpg`),
12 meja untuk `CBG-01`.

```bash
cd api && php artisan migrate:fresh --seed
```

## Test

```bash
cd api && php artisan test --filter=MenuTest    # 8 test
```
