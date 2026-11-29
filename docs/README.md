# Dokumentasi — Aplikasi Restoran Multi-Cabang (Inventory & POS)

Repositori dokumentasi analisis, desain, PRD, dan test case untuk aplikasi manajemen restoran multi-cabang.

## Navigasi

### Proposal & Fondasi
| Dokumen | Isi |
|---|---|
| [`proposal.md`](proposal.md) | Proposal pengajuan (klien/stakeholder) |
| [`00-analisis.md`](00-analisis.md) | Analisis bisnis & domain |
| [`01-arsitektur.md`](01-arsitektur.md) | Arsitektur sistem, offline-first, sinkronisasi |
| [`02-tech-stack.md`](02-tech-stack.md) | Teknologi + alasan |
| [`design.md`](design.md) | Design system / arah UI |

### Autentikasi & RBAC
| Dokumen | Isi |
|---|---|
| [`auth/login.md`](auth/login.md) | Flow login & autentikasi end-to-end |
| [`rbac/rbac.md`](rbac/rbac.md) | RBAC end-to-end + matriks izin |
| [`rbac/role.md`](rbac/role.md) | Detail 9 peran + cakupan data |

### Inventory
| Dokumen | Isi |
|---|---|
| [`inventory/inventory.md`](inventory/inventory.md) | End-to-end inventory |
| [`inventory/role.md`](inventory/role.md) | Peran di inventory |
| [`inventory/stock-opname.md`](inventory/stock-opname.md) | Flow stock opname |
| [`inventory/transfer.md`](inventory/transfer.md) | Transfer antar gudang/cabang |
| [`inventory/bom-recipe.md`](inventory/bom-recipe.md) | BOM / resep / costing |
| [`inventory/waste.md`](inventory/waste.md) | Waste / spoilage |
| [`inventory/purchase-supplier.md`](inventory/purchase-supplier.md) | PO + supplier |

### Point of Sale
| Dokumen | Isi |
|---|---|
| [`pos/pos.md`](pos/pos.md) | End-to-end POS |
| [`pos/order-flow.md`](pos/order-flow.md) | Order flow (dine-in/QR/delivery/drive-thru) |
| [`pos/payment-tax.md`](pos/payment-tax.md) | Pembayaran, pajak, loyalty |
| [`pos/shift.md`](pos/shift.md) | Shift & tutup kasir |

### Dashboard per Peran
Lihat folder [`dashboard/`](dashboard/) — satu dokumen per peran (owner, area, branch, kasir, waiter, kitchen, gudang, purchasing, finance).

### PRD & Test Case
| Folder | Isi |
|---|---|
| [`prd/`](prd/) | Product Requirement Document per flow |
| [`test-case/`](test-case/) | Test case per flow |

## Ringkasan Keputusan Kunci

- **Model:** single-tenant, satu grup restoran, 20+ cabang.
- **Layanan POS:** dine-in, QR/takeaway, delivery, drive-thru.
- **Offline-first:** PWA + IndexedDB + sync queue (outbox pattern).
- **Arsitektur:** Laravel modular monolith + PostgreSQL terpusat (`branch_id` scoped).
- **Frontend:** React SPA (PWA) untuk POS & dashboard.
- **RBAC:** role + permission + cakupan cabang (data-level).
- **Inventory:** BOM/resep, multi-gudang + transfer, opname + waste, purchase + supplier.
