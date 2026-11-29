# Dashboard Waiter — Peta Meja, Pesanan Aktif & Status Bill

> **Role:** Waiter / Pramusaji
> **Cakupan data:** Satu cabang
> **Dokumen terkait:** [`../rbac/role.md`](../rbac/role.md) · [`../rbac/rbac.md`](../rbac/rbac.md) · [`../pos/pos.md`](../pos/pos.md)

## 1. Tujuan

Dashboard Waiter dirancang untuk **mengelola layanan dine-in** secara efisien. Tujuannya:

- Menampilkan **peta meja (floor plan)** dengan status real-time tiap meja.
- Menampilkan **pesanan aktif per meja** dan progress dapur.
- Memantau **status bill** (belum dibayar, terpisah/split, sudah dibayar).
- Memudahkan pembuatan order meja dan pengiriman ke dapur.

## 2. Siapa yang Melihat

| Aspek | Keterangan |
|---|---|
| Role | `Waiter` |
| Scope | Satu cabang |
| Sifat akses | `order.create` (dine-in), `order.read`, `order.discount` (hanya promo yang disetujui) |
| Batasan | Tidak proses pembayaran, tidak void, tidak akses stok/laporan |

## 3. Widget / KPI Utama

- **Jumlah Meja Aktif** — meja yang sedang terisi order.
- **Jumlah Pesanan Aktif** — order dine-in yang belum `CLOSED`.
- **Meja Menunggu Bill** — meja yang pesanannya sudah `SERVED` tapi belum bayar.
- **Pesanan Siap Saji** — order dengan status `READY` dari dapur.
- **Total Order Hari Ini (pribadi)** — akumulasi nilai order yang dibuat waiter.

## 4. Tabel & Chart

- **Peta meja (floor plan)** — grid meja dengan warna status (kosong/terisi/menunggu bayar).
- **Tabel pesanan aktif per meja** — meja, item, status order, waktu.
- **Tabel status bill** — meja, total bill, status (open/split/paid), metode split.
- **Chart komposisi status meja** — ringkasan jumlah meja per status.

## 5. Layout Wireframe

```
┌──────────────────────────────────────────────────────────────────────┐
│  Lantai 1 ▾  ·  Zona ▾                        [Pesanan Baru]         │
├──────────────────────────────────────────────────────────────────────┤
│  ┌──────┐ ┌──────┐ ┌──────┐ ┌──────┐                                │
│  │ M1 ● │ │ M2   │ │ M3 ● │ │ M4 ● │    ● = terisi                  │
│  └──────┘ └──────┘ └──────┘ └──────┘    ◌ = kosong                  │
│  ┌──────┐ ┌──────┐ ┌──────┐ ┌──────┐    $ = menunggu bayar          │
│  │ M5 $ │ │ M6   │ │ M7 ● │ │ M8   │                                │
│  └──────┘ └──────┘ └──────┘ └──────┘                                │
├──────────────────────────────────────────────────────────────────────┤
│  Detail Meja M5: Pesanan Aktif + Status Bill (split)                 │
└──────────────────────────────────────────────────────────────────────┘
```

## 6. Aksi yang Dapat Dilakukan

- **Buat pesanan meja** (dine-in) dan **kirim ke dapur** (KDS).
- **Tambah item/modifier** ke pesanan aktif.
- **Terapkan diskon/promo** yang sudah disetujui.
- **Cetak/membagi bill (split bill)** per tamu atau per item.
- **Tandai order `SERVED`** setelah diserahkan.
- **Lihat status produksi dapur** untuk menginformasikan tamu.

## 7. Filter

| Filter | Keterangan |
|---|---|
| Lantai / Zona | Lokasi fisik meja dalam cabang |
| Status meja | Semua / kosong / terisi / menunggu bayar |
| Status order | Semua / SENT_TO_KITCHEN / IN_PROGRESS / READY / SERVED |
| Periode | Hari ini (default) untuk rekap pribadi |

## 8. Sumber Data

- **Peta meja & pesanan:** tabel table/floor + order + order_item (domain POS), ter-filter `branch_id` & layanan dine-in.
- **Status bill:** data pembayaran (order `PAID`/`CLOSED`) untuk indikator menunggu bayar.
- **Progress dapur:** status order yang di-update oleh Kitchen via KDS.

## 9. Referensi Role Terkait

- **Kasir** — memproses pembayaran bill yang dibuat waiter ([`kasir.md`](kasir.md)).
- **Kitchen** — menerima dan memproses pesanan dari meja ([`kitchen.md`](kitchen.md)).
- **Branch Manager** — mengawasi aktivitas meja dan kinerja waiter ([`branch-manager.md`](branch-manager.md)).
