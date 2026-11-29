---
name: Resto Domain
description: >
  Pengetahuan domain aplikasi restoran multi-cabang (single-tenant, 20+ cabang,
  offline-first): POS 4 layanan, inventory F&B (BOM, yield, FEFO, variance), RBAC
  9 role. Muat skill ini saat bekerja pada analisis, desain, PRD, atau kode untuk
  proyek resto ini agar konsisten dengan keputusan domain yang sudah ditetapkan.
---

# Domain Restoran Multi-Cabang

Konteks proyek yang sudah disepakati. Patuhi sebelum membuat keputusan.

## Fakta Domain Kunci

- **Single-tenant**, satu grup restoran, **20+ cabang**.
- **POS 4 layanan**: dine-in (meja, split bill), takeaway/QR, delivery (GoFood/GrabFood), drive-thru/QSR.
- **Status order**: `DRAFT → SENT_TO_KITCHEN → IN_PROGRESS → READY → SERVED/DELIVERED → PAID → CLOSED`, plus `VOID`.
- **Pembayaran**: cash, QRIS, EDC, e-wallet; split payment; PPN 11% + PB1 10% (urutan: subtotal → diskon → pajak → total).
- **Inventory 6 poin** (lihat `docs/prd/prd-inventory.md`): master data & UoM/yield/FEFO, BOM/sub-recipe/HPP, operasional dapur-gudang, opname & variance, purchase & DSD, edge cases (negative stock, staff meal).
- **RBAC 9 role**: Owner, Area Manager, Branch Manager, Kasir, Waiter, Kitchen, Gudang, Purchasing, Finance.

## Sumber Kebenaran (baca sesuai konteks)
- Analisis: `docs/00-analisis.md`
- Arsitektur & sync: `docs/01-arsitektur.md`
- RBAC: `docs/rbac/rbac.md` + `docs/rbac/role.md`
- POS: `docs/pos/*`
- Inventory: `docs/inventory/*` + `docs/prd/prd-inventory.md`
- Dashboard per role: `docs/dashboard/*`

## Aturan
1. Jangan menambah fitur yang tidak ada di dokumen tanpa konfirmasi.
2. Konsisten pakai istilah yang sama (mis. `grn_in`, `sale_out`, `branch_id`, `client_uuid`).
3. Bila ada ambiguitas domain, cek `docs/00-analisis.md` bagian "Pertanyaan Terbuka".
