# Inventory — End-to-End

## 1. Tujuan

Mengelola stok bahan baku & produk secara akurat lintas gudang dan cabang: dari pembelian (hulu) sampai pemakaian (hilir, via POS), dengan kontrol opname, transfer, dan waste.

## 2. Aktor

| Aktor | Peran di inventory |
|---|---|
| Inventory / Gudang | Operator utama: terima barang, opname, waste, transfer, adjust |
| Branch Manager | Approve selisih opname besar, approve PO (batas nilai) |
| Purchasing | Buat PO, kelola supplier & harga beli |
| Owner / Area | Approve PO besar, lihat laporan stok |
| Finance | Read-only + approval selisih besar |
| Sistem (POS) | Konsumen stok otomatis via resep saat penjualan |

Detail peran: [`role.md`](role.md).

## 3. Siklus Hidup Stok (End-to-End)

```mermaid
flowchart LR
    A["Purchase Order (PO)"] -->
    B["Penerimaan Barang (GRN)"] -->
    C["Stok Masuk Gudang"] -->
    D["Transfer antar gudang / cabang"] -->
    E["Pemakaian: POS (resep) / waste / produksi"] -->
    F["Stock Opname (hitung fisik)"] -->
    G["Adjustment selisih"] -->
    C

    H["Supplier"] --> A
```

## 4. Konsep Inti

### 4.1 Gudang
- Setiap cabang punya ≥1 gudang (mis. *dry store*, *cold store*).
- Gudang pusat sebagai hub distribusi.
- Stok selalu tercatat **per gudang**, bukan per cabang agregat.

### 4.2 Bahan Baku vs Produk
- **Bahan baku** (ingredient): barang yang dibeli & disimpan (contoh: ayam, beras, minyak).
- **Produk jadi** (menu item): barang yang dijual (contoh: Ayam Bakar).
- Hubungan dijelaskan **resep (BOM)** — lihat [`bom-recipe.md`](bom-recipe.md).

### 4.3 Satuan (Unit of Measure)
- Setiap bahan punya satuan dasar (kg, liter, pcs) + konversi (mis. 1 karton = 24 pcs).
- Resep memakai satuan kecil; pembelian bisa satuan besar.

### 4.4 Nilai Stok
- Metode **rata-rata bergerak (moving average)** untuk costing (sederhana & wajar untuk resto).
- Harga beli terakhir dari GRN memengaruhi nilai rata-rata.

## 5. Alur Transaksi Stok

Setiap perubahan stok adalah **mutasi** (bukan overwrite), agar bisa diaudit & direkonsiliasi:

```
stock_mutations (id, item_id, warehouse_id, delta, type, ref_id, branch_id, user_id, client_uuid, branch_sequence, created_at)
```

| Tipe mutasi | Arah | Pemicu |
|---|---|---|
| `grn_in` | + | Penerimaan barang |
| `transfer_out` / `transfer_in` | − / + | Transfer antar gudang |
| `sale_out` | − | Penjualan POS (via resep) |
| `opname_adjust` | ± | Penyesuaian hasil opname |
| `waste_out` | − | Bahan rusak/kedaluwarsa |
| `return_in` | + | Retur / koreksi |

## 6. Interaksi dengan POS

1. Order dibayar → sistem mencari **resep** tiap item terjual.
2. Setiap bahan dalam resep memicu mutasi `sale_out` (delta negatif).
3. Stok real-time berkurang; bila di bawah ambang → alert **stok rendah**.
4. Saat offline, mutasi ditulis ke outbox & diterapkan lokal; disinkronkan saat online.

## 7. Sub-Proses

| Sub-proses | Dokumen |
|---|---|
| Resep (BOM) & costing | [`bom-recipe.md`](bom-recipe.md) |
| Transfer antar gudang/cabang | [`transfer.md`](transfer.md) |
| Stock opname & adjustment | [`stock-opname.md`](stock-opname.md) |
| Waste / spoilage | [`waste.md`](waste.md) |
| Purchase & supplier | [`purchase-supplier.md`](purchase-supplier.md) |

## 8. Aturan Bisnis Penting

1. **Negative stock diizinkan untuk penjualan POS** (default) — kasir tidak boleh terblokir saat ramai; stok negatif di-flag untuk rekonsiliasi. Mode strict (blokir) opsional per cabang. Lihat `docs/prd/prd-inventory.md` Poin 6.
2. **Selisih opname** di atas ambang wajib approval manager; di bawah ambang auto-adjust.
3. **Transfer** harus melewati status draft → dikirim → diterima (GRN) sebelum stok berpindah.
4. **Waste** wajib alasan (rusak/kedaluwarsa/lainnya) + foto (opsional).
5. **Harga beli** hanya Purchasing/Manager yang bisa lihat/edit.
6. **Audit trail** penuh: setiap mutasi mencatat user, waktu, referensi, dan `client_uuid` (untuk sync idempoten).

## 9. Laporan & Dashboard

- Stok real-time per gudang, stok rendah, nilai stok.
- Riwayat mutasi per item.
- Laporan opname (selisih & shrinkage), waste, pembelian.
- Dashboard: [`../dashboard/gudang.md`](../dashboard/gudang.md).

## 10. Test Case Terkait

Lihat [`../test-case/test-inventory.md`](../test-case/test-inventory.md).
