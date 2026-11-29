# Dashboard Kasir — POS, Shift Berjalan & Setoran Kas

> **Role:** Kasir (Cashier)
> **Cakupan data:** Satu cabang, shift berjalan
> **Dokumen terkait:** [`../rbac/role.md`](../rbac/role.md) · [`../rbac/rbac.md`](../rbac/rbac.md) · [`../pos/pos.md`](../pos/pos.md)

## 1. Tujuan

Dashboard Kasir adalah antarmuka utama untuk **memproses transaksi** dan memantau **shift yang sedang berjalan**. Tujuannya:

- Menyediakan **tampilan POS** yang cepat untuk membuat order dan memproses pembayaran.
- Menampilkan **ringkasan shift berjalan** secara live (total penjualan, per metode pembayaran).
- Menghitung **setoran kas** dan **selisih** saat tutup shift.
- Memberi visibilitas transaksi pribadi (void/diskon dalam batas) selama shift.

## 2. Siapa yang Melihat

| Aspek | Keterangan |
|---|---|
| Role | `Kasir` |
| Scope | Satu cabang, shift berjalan (hanya transaksi shift sendiri) |
| Sifat akses | `order.create/read`, `payment.process`, `shift.open/close`, diskon & void dengan batas kecil |
| Batasan | Void hanya order shift sendiri; diskon ≤ batas; tidak adjust stok/lihat harga beli/laporan keuangan |

## 3. Widget / KPI Utama

- **Shift Berjalan** — status shift, kasir, waktu mulai, dan jumlah order.
- **Total Penjualan Shift** — akumulasi nilai order `PAID`/`CLOSED` selama shift.
- **Total per Metode Pembayaran** — tunai, QRIS, EDC, e-wallet (split payment dihitung terpisah).
- **Setoran Kas (Tunai)** — total tunai yang harus disetor.
- **Jumlah Transaksi** — hitungan order dalam shift.
- **Void & Diskon Shift** — nilai void dan diskon yang dilakukan selama shift.
- **Selisih Kas** — selisih antara setoran aktual vs ekspektasi saat tutup shift.

## 4. Tabel & Chart

- **Tampilan POS (utama)** — grid menu/kategori, keranjang order, tombol pembayaran.
- **Tabel transaksi shift** — daftar order, nilai, metode, status.
- **Ringkasan per metode** — breakdown nominal per metode pembayaran.
- **Chart komposisi metode pembayaran** — donat perbandingan metode.
- **Daftar void/diskon** — transaksi void/diskon dengan alasan (dalam batas shift).

## 5. Layout Wireframe

```
┌──────────────────────────────────────────────────────────────────────┐
│  Shift #12 · Kasir: Andi · 08:00–16:00      [Tutup Shift]            │
├───────────────────────────────┬──────────────────────────────────────┤
│  POS: Menu Grid + Keranjang   │  Ringkasan Shift                     │
│  (kategori, item, qty)        │  Total          Rp 8.500.000         │
│                               │  Tunai          Rp 3.000.000         │
│                               │  QRIS           Rp 2.500.000         │
│                               │  EDC            Rp 2.000.000         │
│                               │  e-wallet       Rp 1.000.000         │
│  [Bayar] [Split] [Diskon]     │  Void           Rp 150.000           │
│                               │  Diskon         Rp 200.000           │
├───────────────────────────────┴──────────────────────────────────────┤
│  Transaksi Shift (list)                                              │
└──────────────────────────────────────────────────────────────────────┘
```

## 6. Aksi yang Dapat Dilakukan

- **Buat order** (dine-in, takeaway, delivery, drive-thru) dan **proses pembayaran**.
- **Split payment** multi-metode; hitung kembalian otomatis untuk tunai.
- **Void order** (hanya shift sendiri, dengan alasan) dan **beri diskon** dalam batas.
- **Buka/tutup shift** dan **hitung setoran kas** + selisih.
- **Cetak struk** (memuat pajak PPN/PB1 terpisah).
- **Rekonsiliasi per metode** saat tutup shift.

## 7. Filter

| Filter | Keterangan |
|---|---|
| Shift | Shift berjalan (default); riwayat shift sebelumnya (terbatas) |
| Metode | Semua / tunai / QRIS / EDC / e-wallet |
| Status order | Semua / PAID / VOID |
| Layanan | Dine-in / takeaway / delivery / drive-thru |

## 8. Sumber Data

- **Order & pembayaran:** tabel order + order_item + payment (domain POS), ter-filter `shift_id` & `user_id` sendiri.
- **Shift:** tabel shift (status, kasir, waktu).
- **Stok:** terpotong otomatis via resep saat pembayaran (mutasi `sale_out`).

## 9. Referensi Role Terkait

- **Branch Manager** — mengawasi shift, void, diskon ([`branch-manager.md`](branch-manager.md)).
- **Waiter** — membuat pesanan meja yang kemudian dibayar kasir ([`waiter.md`](waiter.md)).
- **Kitchen** — menerima order dari POS ke KDS ([`kitchen.md`](kitchen.md)).
- **Finance** — rekonsiliasi pembayaran dan setoran lintas shift ([`finance.md`](finance.md)).
