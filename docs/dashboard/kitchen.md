# Dashboard Kitchen — KDS (Kitchen Display System)

> **Role:** Kitchen / Chef
> **Cakupan data:** Satu cabang
> **Dokumen terkait:** [`../rbac/role.md`](../rbac/role.md) · [`../rbac/rbac.md`](../rbac/rbac.md) · [`../pos/pos.md`](../pos/pos.md)

## 1. Tujuan

Dashboard Kitchen adalah **Kitchen Display System (KDS)** untuk mengelola antrean produksi dapur. Tujuannya:

- Menampilkan **antrean order** yang terkirim dari POS/waiter secara real-time.
- Menampilkan **timer aging** untuk memantau waktu tunggu tiap pesanan.
- Memungkinkan dapur **menandai status produksi** (mulai, siap, selesai).
- Mencegah pesanan terlewat dan menjaga kecepatan layanan.

## 2. Siapa yang Melihat

| Aspek | Keterangan |
|---|---|
| Role | `Kitchen` |
| Scope | Satu cabang |
| Sifat akses | `order.read` (item dapur saja) |
| Batasan | Tidak buat/edit order, tidak bayar, tidak void, tidak akses stok/laporan keuangan |

## 3. Widget / KPI Utama

- **Antrean Aktif** — jumlah order berstatus `SENT_TO_KITCHEN`/`IN_PROGRESS`.
- **Rata-rata Waktu Tunggu (aging)** — rata-rata lama order belum `READY`.
- **Order Terlambat** — jumlah order melebihi ambang SLA (mis. > 15 menit).
- **Selesai Hari Ini** — jumlah item/order yang ditandai `READY`.
- **Timer per Order** — tampilan aging tiap tiket order.

## 4. Tabel & Chart

- **Grid tiket order (KDS)** — kartu per order: nomor meja/layanan, item, qty, catatan/modifier, timer.
- **Kolom status** — SENT_TO_KITCHEN → IN_PROGRESS → READY (bisa dikonfigurasi per stasiun).
- **Chart beban dapur per jam** — jumlah order masuk per jam.
- **Ringkasan selesai** — item selesai per stasiun dapur.

## 5. Layout Wireframe

```
┌──────────────────────────────────────────────────────────────────────┐
│  Stasiun: Hot ▾  ·  All ▾                     SLA: 15 menit          │
├──────────────────────────────────────────────────────────────────────┤
│  [Antrean 12]  [Rata² 8m]  [Terlambat 2]                             │
├──────────────────────────────────────────────────────────────────────┤
│  ┌──────────────┐ ┌──────────────┐ ┌──────────────┐                  │
│  │ #M5 · 05:12  │ │ #T42 · 03:47 │ │ #D9 · 01:10  │   (timer aging)  │
│  │ Ayam Bakar x2│ │ Nasi Goreng  │ │ Soto Ayam    │                  │
│  │ Sate x4      │ │  x1          │ │  x2          │                  │
│  │ [Mulai][Siap]│ │ [Mulai][Siap]│ │ [Mulai][Siap]│                  │
│  └──────────────┘ └──────────────┘ └──────────────┘                  │
└──────────────────────────────────────────────────────────────────────┘
```

## 6. Aksi yang Dapat Dilakukan

- **Tandai `IN_PROGRESS`** saat mulai memasak (menghentikan timer `SENT_TO_KITCHEN`).
- **Tandai `READY`** saat pesanan siap saji/serah.
- **Lihat detail & modifier** tiap item (level pedas, tanpa es, dst.).
- **Filter per stasiun** (hot/cold/bar) sesuai kebutuhan.

## 7. Filter

| Filter | Keterangan |
|---|---|
| Stasiun | Semua / hot / cold / bar |
| Layanan | Dine-in / takeaway / delivery / drive-thru |
| Status | Semua / SENT_TO_KITCHEN / IN_PROGRESS / READY |
| Urutan | FIFO (default) / terlama dulu |

## 8. Sumber Data

- **Antrean order:** tabel order + order_item dengan status `SENT_TO_KITCHEN` ke atas, ter-filter `branch_id` & stasiun.
- **Timer aging:** `created_at` order vs waktu sekarang (dihitung lokal, tetap akurat saat offline).
- **Progress:** pembaruan status oleh Kitchen via KDS.

## 9. Referensi Role Terkait

- **Waiter** — pembuat pesanan meja yang tampil di KDS ([`waiter.md`](waiter.md)).
- **Kasir** — order takeaway/delivery/drive-thru yang tampil di KDS ([`kasir.md`](kasir.md)).
- **Branch Manager** — memantau kecepatan produksi dapur ([`branch-manager.md`](branch-manager.md)).
