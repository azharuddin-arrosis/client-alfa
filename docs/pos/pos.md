# POS — Point of Sale (End-to-End)

## 1. Tujuan

Mengelola penjualan dari pembuatan pesanan hingga pembayaran, melayani empat model layanan, berjalan penuh secara offline, dan otomatis memotong stok.

## 2. Model Layanan

| Layanan | Karakteristik | Aktor utama |
|---|---|---|
| **Dine-in / Full Service** | Meja, waiter, kirim dapur, bill per meja, split bill | Waiter, Kasir |
| **Takeaway / Self-Order QR** | Pelanggan scan QR, pesan & bayar sendiri | Pelanggan, Kasir |
| **Delivery / Online Order** | Agregator (GoFood/GrabFood) atau delivery internal | Kasir, Pelanggan |
| **Drive-thru / QSR** | Antrean cepat, display dapur, menu combo | Kasir, Kitchen |

## 3. Siklus Order (End-to-End)

```mermaid
flowchart LR
    A["Pilih layanan"] -->
    B["Buat order (item + konteks)"] -->
    C["Kirim ke dapur (KDS)"] -->
    D["Dapur proses"] -->
    E["Sajikan / serahkan"] -->
    F["Bill & pembayaran"] -->
    G["Cetak struk + tutup"] -->
    H["Potong stok (resep) + catat penjualan"]
```

## 4. Status Order

```
DRAFT → SENT_TO_KITCHEN → IN_PROGRESS → READY → SERVED/DELIVERED → PAID → CLOSED
        ↘ VOID (batal, butuh izin)
```

| Status | Makna | Siapa |
|---|---|---|
| `DRAFT` | Order belum final | Kasir/Waiter |
| `SENT_TO_KITCHEN` | Terkirim ke KDS | otomatis |
| `IN_PROGRESS` | Dapur mulai proses | Kitchen |
| `READY` | Siap saji/serah | Kitchen |
| `SERVED` / `DELIVERED` | Sudah diserahkan | Waiter/Kasir |
| `PAID` | Sudah bayar | Kasir |
| `CLOSED` | Selesai | otomatis |
| `VOID` | Dibatalkan (audit) | Kasir/Manager |

## 5. Komponen Order

- **Order** — header: layanan, meja/pelanggan, kasir, shift, cabang, waktu.
- **OrderItem** — item + qty + catatan + harga + diskon item.
- **Modifier** — tambahan/catatan per item (mis. level pedas, tanpa es).
- **Promo/Diskon** — level item / level order.
- **Pajak** — PPN + PB1 (dihitung dari subtotal setelah diskon).

## 6. Pembayaran

- Multi-metode dalam satu order (split payment): tunai, QRIS, EDC, e-wallet.
- Kembalian otomatis untuk tunai.
- Rekonsiliasi per metode saat tutup shift.
- Detail: [`payment-tax.md`](payment-tax.md).

## 7. Shift & Kasir

- Order selalu terikat **shift aktif** di cabang.
- Tutup shift menghitung: total per metode, setoran tunai, selisih, void, diskon.
- Detail: [`shift.md`](shift.md).

## 8. Loyalty & Promo

- Member: poin per transaksi, redeem poin.
- Voucher: kode unik, syarat nilai minimal.
- Promo: diskon %, potongan tetap, bundling.
- Poin berlaku lintas cabang (opsi konfigurasi).

## 9. Perilaku Offline

1. Semua order & pembayaran ditulis ke **IndexedDB + outbox** secara lokal.
2. KDS dalam satu cabang menerima order via jaringan lokal (LAN) atau cache; tetap sinkron saat online.
3. Stok dipotong lokal (optimistic) & disinkronkan via mutasi.
4. Saat online, sync engine mengirim antrean idempoten; data master (menu/harga/promo) diperbarui.

## 10. Sub-Proses & Dashboard

| Sub-proses | Dokumen |
|---|---|
| Order flow per layanan | [`order-flow.md`](order-flow.md) |
| Pembayaran, pajak, loyalty | [`payment-tax.md`](payment-tax.md) |
| Shift & tutup kasir | [`shift.md`](shift.md) |

Dashboard: [`../dashboard/kasir.md`](../dashboard/kasir.md), [`../dashboard/waiter.md`](../dashboard/waiter.md), [`../dashboard/kitchen.md`](../dashboard/kitchen.md).

## 11. Aturan Bisnis Penting

1. **Void** hanya order di shift berjalan; wajib alasan + audit; melebihi batas wajib manager.
2. **Diskon** kasir dibatasi nilai maksimum; di atas itu wajib approval manager.
3. **Harga** diambil dari master terakhir (offline pakai cache); perubahan harga tidak retroaktif ke order lama.
4. **Pembayaran split** total metode harus sama dengan tagihan.
5. **Struk** wajib mencetak pajak terpisah (PPN/PB1) sesuai regulasi.

## 12. Test Case Terkait

Lihat [`../test-case/test-pos.md`](../test-case/test-pos.md).
