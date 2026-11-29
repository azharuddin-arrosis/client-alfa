---
name: Resto POS
description: >
  Domain Point of Sale restoran multi-cabang: order flow 4 layanan (dine-in, QR,
  delivery, drive-thru), status order, split payment, pajak PPN/PB1, loyalty/promo,
  shift & tutup kasir, void/diskon. Muat saat mengerjakan fitur, PRD, atau kode POS.
---

# Point of Sale Restoran

Detail domain: `docs/pos/*`. PRD: `docs/prd/prd-pos-*.md`.

## Layanan & Alur
- **Dine-in**: meja, waiter, pindah meja, split bill, merge.
- **Takeaway/QR**: self-order, nomor antrean.
- **Delivery**: agregator / internal, status kirim.
- **Drive-thru**: antrean cepat, window.

## Status Order
`DRAFT → SENT_TO_KITCHEN → IN_PROGRESS → READY → SERVED/DELIVERED → PAID → CLOSED`, `VOID`.
- Stok dipotong saat **`PAID`** (auto-deduction via resep).
- **Void** hanya order shift berjalan + alasan + audit; batas kasir, sisanya manager.

## Pembayaran & Pajak
- Split payment multi-metode (cash/QRIS/EDC/e-wallet); kembalian tunai; tokenisasi kartu (jangan simpan PAN).
- Pajak: **subtotal → diskon → pajak (PPN 11% + PB1 10%) → total**; pembulatan konsisten.

## Loyalty & Promo
- Member/poin/redeem, voucher, promo (diskon % / nominal / bundling); diskon level item vs level order.

## Shift
- Order terikat shift aktif; tutup shift: total per metode, setoran tunai, selisih, void, diskon, jumlah order; approval selisih.

## Offline
- Semua write ke IndexedDB + outbox; optimistic stok; sync idempoten saat online.
