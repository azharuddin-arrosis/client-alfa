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
GET    /api/menu/items?category_id=1&q=nasi&available=1
POST   /api/menu/items
PATCH  /api/menu/items/{id}
PATCH  /api/menu/items/{id}/availability   { is_available: false }   → 86-ing
DELETE /api/menu/items/{id}
```

Body item:

```json
{
  "category_id": 1,
  "name": "Nasi Goreng Kampung",
  "price": 42000,
  "image": "/products/nasi-goreng.jpg",
  "description": null,
  "is_available": true,
  "is_bestseller": true
}
```

- `price` = integer rupiah (tanpa desimal).
- `image` = path aset (foto demo ada di `web/public/products/`).
- Nama item unik per kategori.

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
