---
name: Resto Inventory
description: >
  Domain inventory restoran F&B multi-cabang: kategori item (raw/semi-finished/
  finished/packaging), multi-UoM & konversi, yield percentage, FEFO/expiry, BOM &
  sub-recipe, HPP, auto-deduction POS, waste reason code, store requisition,
  stock opname & variance, purchase & DSD, edge cases (negative stock, staff meal).
  Muat saat mengerjakan fitur, PRD, atau kode inventory.
---

# Inventory Restoran F&B (6 Poin)

Struktur canonical inventory: `docs/prd/prd-inventory.md`. Detail domain: `docs/inventory/*`.

## Kategori Item
`raw_material`, `semi_finished` (prep item), `finished_goods`, `packaging/consumables`.

## UoM, Yield, FEFO
- **Multi-UoM bertingkat**: beli (jerigen 5 L) → simpan (botol 1000 ml) → resep (ml/gram). Konversi otomatis, presisi decimal (bukan float).
- **Yield %**: susut olah (1 kg ayam → 750 g daging = 75%). Kebutuhan beli = kebutuhan resep ÷ yield.
- **FEFO**: stok per batch dengan `expiry_date`; pakai batch kedaluwarsa terdekat; alert H-3.

## BOM / Recipe
- **Resep menu utama** per 1 porsi; **sub-recipe** (produksi prep item → stok baru); **modifier/add-on** ikut potong stok.
- **HPP** = Σ(takaran × harga bahan), moving average (default) / last purchase price; food cost % = HPP ÷ harga jual.

## Operasional
- **Auto-deduction saat `paid`** (bukan saat order dibuat).
- **Void setelah masak**: stok tetap terpotong → `waste_out` (bukan balik stok).
- **Prep log**: `production_out` (input) + `production_in` (output).
- **Waste reason code wajib**: basi/kedaluwarsa, gosong/gagal, jatuh/tumpah, complimentary/tester, void, lainnya.
- **Store requisition**: draft → disetujui → dipenuhi → diterima (transfer).

## Opname & Variance
- Par-level opname harian/mingguan (bahan fast-moving mahal).
- **Variance report**: Theoretical (POS × resep) vs Actual (awal + beli − akhir) → Variance. Deteksi shrinkage/over-portioning.

## Purchase
- Par level & reorder point; **DSD** (supplier langsung ke cabang, wajib foto bukti).

## Edge Cases
- **Negative stock**: POS tidak blokir saat ramai; izinkan negative + flag untuk rekonsiliasi.
- **Staff meal**: mutasi `staff_meal_out`, dipisah dari food cost penjualan.

## Jenis Mutasi
`grn_in`, `transfer_out/in`, `sale_out`, `production_out/in`, `waste_out`, `opname_adjust`, `staff_meal_out`, `return_in`. Semua punya `client_uuid` (idempoten) + `branch_sequence`.
