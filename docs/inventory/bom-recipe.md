# Resep (BOM) & Recipe Costing

## 1. Tujuan

Mendefinisikan hubungan antara bahan baku dan produk jadi melalui resep (Bill of Materials), mengelola satuan dan konversi, menghitung HPP (harga pokok penjualan) per produk dari harga bahan, mengelola versi resep, dan memastikan pemotongan stok otomatis saat penjualan di POS berjalan akurat.

## 2. Aktor

| Aktor | Peran |
|---|---|
| Branch Manager | Membuat/mengubah resep, approve perubahan resep |
| Gudang (Inventory) | `recipe.read` — melihat resep untuk memahami konsumsi bahan |
| Purchasing | Menyediakan harga beli bahan (input ke costing) |
| Owner / Area Manager | Menyetujui perubahan resep besar |
| Finance | `recipe.manage` read-only — memantau HPP |
| Sistem (POS) | Konsumen resep: memotong stok bahan saat penjualan |

Izin `recipe.manage` dipegang oleh Owner, Area Manager, Branch Manager, dan Gudang (lihat matriks RBAC). Finance read-only.

## 3. Struktur Resep (BOM)

Sebuah resep menghubungkan **satu produk jadi** dengan **satu atau lebih bahan baku**, masing-masing dengan takaran dan satuan:

```
recipes (id, product_id, version, is_active, approved_by, created_at)
recipe_items (id, recipe_id, ingredient_id, quantity, unit_id, wastage_pct)
```

| Komponen | Keterangan |
|---|---|
| `product_id` | Produk jadi (menu item) yang dihasilkan, mis. "Ayam Bakar" |
| `ingredient_id` | Bahan baku, mis. "ayam fillet", "beras", "minyak goreng" |
| `quantity` | Takaran bahan per satu porsi produk |
| `unit_id` | Satuan takaran (gram, ml, pcs) |
| `wastage_pct` | Persentase susut/trim (mis. kulit/lemak terbuang saat prep) |

### 3.1 Satuan & Konversi

- Setiap bahan punya **satuan dasar** (kg, liter, pcs) dan tabel konversi (mis. `1 karton = 24 pcs`, `1 kg = 1000 gram`).
- Resep ditulis dalam **satuan kecil** (gram/ml) agar presisi; pembelian dapat dilakukan dalam **satuan besar** (karton, karung).
- Sistem mengonversi takaran resep ke satuan dasar saat memotong stok, sehingga mutasi `sale_out` selalu dalam satuan dasar gudang.

```mermaid
flowchart LR
    S[Satuan beli: karton 24 pcs] --> K[Konversi] --> D[Satuan dasar: pcs]
    R[Resep: 200 gram ayam] --> K2[Konversi ke kg] --> M[Mutasi sale_out: -0.2 kg]
```

### 3.2 Kategori Item
Resep & stok membedakan kategori item (lihat `docs/prd/prd-inventory.md` Poin 1):
- **Raw Material** — bahan mentah (beras, ayam utuh, bumbu).
- **Semi-Finished / Prep Item** — hasil produksi internal (saus, adonan, kaldu) — punya sub-resep.
- **Finished Goods** — menu jadi yang dijual di POS.
- **Packaging / Consumables** — gelas cup, sedotan, kotak take-away.

### 3.3 Multi-UoM Bertingkat & Yield Percentage
- **Multi-UoM bertingkat**: satuan beli → satuan simpan → satuan resep (mis. beli jerigen 5 L → simpan botol 1.000 ml → resep pakai ml/gram). Konversi otomatis, presisi decimal (bukan float).
- **Yield (susut bahan)**: bahan mentah menyusut setelah diolah (mis. 1 kg ayam utuh → 750 g daging siap masak = yield 75%). `wastage_pct` di atas adalah kebalikannya (sisa terbuang 25%).
  ```
  kebutuhan_beli = kebutuhan_resep ÷ yield
  ```
  HPP memperhitungkan yield agar food cost akurat (biaya dibebankan ke bagian usable, bukan berat kotor).

### 3.4 Modifier & Add-on
- Modifier/add-on (extra cheese, less sugar, ganti susu ke oat milk) punya resep sendiri bila memengaruhi stok; modifier tanpa stok (less ice, tanpa es) tidak memotong stok.

### 3.5 Shelf Life & FEFO
- Bahan punya `shelf_life_days` + `expiry_date` per batch/lot.
- Pemakaian memprioritaskan batch kedaluwarsa terdekat (**FEFO** — First Expired, First Out); alert H-3 & kedaluwarsa.

## 4. Recipe Costing (HPP)

HPP per produk dihitung dari jumlah biaya seluruh bahan dalam resep, mengikuti nilai **moving average** bahan saat ini:

```
HPP produk = Σ ( quantity bahan × harga_moving_average bahan × (1 + wastage_pct) )
```

Contoh (Ayam Bakar):

| Bahan | Takaran | Harga/unit | Biaya |
|---|---|---|---|
| Ayam fillet | 250 g | Rp 40.000/kg | Rp 10.000 |
| Bumbu | 30 g | Rp 30.000/kg | Rp 900 |
| Minyak | 10 ml | Rp 15.000/liter | Rp 150 |
| **HPP total** | | | **Rp 11.050** |

### 4.1 Dampak Perubahan Harga Bahan

- Harga beli terakhir dari GRN memperbarui **moving average** bahan.
- HPP produk dihitung **on-the-fly** (tidak disimpan statis) agar selalu mengikuti harga bahan terbaru, atau di-snapshot per periode untuk laporan laba.
- Perubahan harga bahan **tidak retroaktif** ke transaksi penjualan lama; penjualan lama menyimpan HPP snapshot pada saat terjual.

## 5. Versi Resep

- Setiap perubahan resep membuat **versi baru** (tidak meng-overwrite versi lama) agar historis costing dan pemakaian bahan dapat ditelusuri.
- Versi resep punya status: `draft → active`; hanya versi `active` yang dipakai POS.
- Perubahan resep besar (mis. ganti bahan utama) memerlukan approval Manager/Area/Owner.

```mermaid
flowchart LR
    A[Resep v1 aktif] --> B[Edit: versi v2 draft] --> C{Approval}
    C -- disetujui --> D[v2 aktif, v1 nonaktif]
    C -- ditolak --> A
```

## 6. Integrasi ke POS (Pemotongan Stok)

1. Order dibayar → sistem mencari **resep aktif** tiap item terjual.
2. Setiap bahan dalam resep memicu mutasi `sale_out` (delta negatif) dalam satuan dasar, dikali kuantitas item terjual.
3. Stok real-time berkurang; bila di bawah ambang → alert stok rendah.
4. Saat offline, mutasi ditulis ke outbox & diterapkan lokal; disinkronkan saat online dengan `client_uuid` idempoten.

```mermaid
sequenceDiagram
    participant POS as POS (Kasir)
    participant E as Resep/BOM Engine
    participant S as Stok (mutasi)
    participant B as Bahan Gudang

    POS->>E: order PAID, item "Ayam Bakar" x2
    E->>E: ambil resep aktif + konversi satuan
    E->>S: mutasi sale_out (ayam -0.5 kg, bumbu -60 g, minyak -20 ml)
    S->>B: kurangi stok per gudang
    B-->>POS: stok terbaru + alert bila rendah
```

## 7. Aturan Bisnis

1. **Negative stock diizinkan untuk penjualan POS** (default): transaksi tetap jalan walau stok bahan 0/negatif, di-flag untuk rekonsiliasi. Mode strict (blokir) opsional per cabang.
2. Resep hanya boleh memakai **bahan baku**, bukan produk jadi (kecuali bahan setengah jadi — lihat §8).
3. Satuan resep wajib terkonversi ke satuan dasar gudang; konversi yang tak terdefinisi menolak penyimpanan resep.
4. HPP mengikuti moving average; perubahan harga bahan tidak retroaktif.
5. Hanya versi resep aktif yang dipakai POS; perubahan wajib versi baru.
6. `wastage_pct` ikut dihitung dalam HPP agar susut prep tidak membebani margin tersembunyi.

## 8. Edge Case

| Kasus | Perilaku |
|---|---|
| Resep setengah jadi / komposit (mis. "saus dasar" dipakai banyak menu) | Bahan setengah jadi diperlakukan sebagai **item produksi** (`production`): dibuat lewat mutasi produksi dari bahan baku, lalu dikonsumsi resep lain |
| Bahan kekurangan saat penjualan (stok 0/negatif) | POS tetap izinkan transaksi; stok jadi negatif & di-flag untuk rekonsiliasi (mode blokir opsional) |
| Satuan resep tanpa konversi | Penyimpanan resep ditolak; user diminta melengkapi konversi |
| Perubahan harga bahan saat order offline | Pemotongan pakai harga/moving average cache lokal; disinkronkan saat online |
| Resep dihapus saat masih dipakai POS | Soft-delete / nonaktifkan versi; versi aktif terakhir tetap dipakai sampai pengganti disetujui |
| Item setengah jadi ikut dijual langsung | Diperlakukan sebagai produk jadi dengan resepnya sendiri |

## 9. Test Case Terkait

Lihat [`../test-case/test-bom.md`](../test-case/test-bom.md) untuk validasi struktur resep, konversi satuan, costing, versi, dan pemotongan stok.
