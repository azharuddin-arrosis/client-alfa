# PRD Inventory — Sistem Inventory Restoran Multi-Cabang

**Status:** Draft v2 (struktur 6 poin)
**Cakupan:** Single-tenant, 20+ cabang, offline-first.

PRD ini membagi kebutuhan inventory menjadi **6 poin**. Setiap poin memuat kebutuhan fungsional (FR), aturan bisnis (BR), dan acceptance criteria (AC).

---

## Poin 1 — Master Data & Struktur Bahan Baku (F&B Specific)

### 1.1 Kategori Item
Sistem wajib membedakan kategori item, bukan sekadar "barang":

| Kategori | Contoh | Sifat |
|---|---|---|
| **Raw Material** (bahan mentah) | beras, ayam utuh, bumbu, minyak | Dibeli, disimpan, dipakai di resep/produksi |
| **Semi-Finished / Prep Item** (setengah jadi) | saus racikan, adonan, kaldu | Hasil produksi internal (dari sub-recipe), jadi stok baru |
| **Finished Goods** (menu jadi) | Ayam Bakar, Nasi Goreng | Dijual di POS; punya resep |
| **Packaging / Consumables** | gelas cup, sedotan, kotak take-away | Dipakai per penjualan, tidak masuk resep menu (atau masuk sebagai bahan) |

**FR:**
- FR-1.1 Master item punya field `category` (enum: raw, semi_finished, finished, packaging) + `is_stockable` + `is_sellable`.
- FR-1.2 Satu item bisa punya beberapa atribut per kategori (mis. prep item punya `recipe_id` asal, finished goods punya `menu` link).
- FR-1.3 Perubahan kategori item tervalidasi (tidak bisa mengubah finished goods jadi raw material bila sudah ada resep/histori).

**BR:** kategori menentukan perilaku: hanya finished goods yang dijual di POS; raw material tidak tampil di menu kasir.

**AC:**
- [ ] Admin bisa membuat item di tiap 4 kategori.
- [ ] Item raw material tidak muncul sebagai menu di POS.
- [ ] Item prep tampil di stok gudang sebagai item tersimpan.

### 1.2 Multi-Unit of Measure (UoM) & Konversi Bertingkat
Konversi antara satuan beli → satuan simpan → satuan resep.

Contoh: beli 1 Jerigen (5 L) → simpan per Botol (1.000 ml) → pakai di resep per ml / gram.

**FR:**
- FR-1.3 Setiap item punya daftar UoM bertingkat dengan faktor konversi antar satuan.
- FR-1.4 Konversi bisa multi-level dan non-integer (mis. 1 jerigen = 5 botol = 5.000 ml).
- FR-1.5 Pembelian memakai satuan beli, stok dicatat di satuan simpan, resep memakai satuan resep. Sistem konversi otomatis.
- FR-1.6 Riwayat perubahan konversi dicatat (jangan ubah faktor konversi yang sudah dipakai historis tanpa audit).

**AC:**
- [ ] Konversi 1 jerigen (5 L) → 5.000 ml → dipakai 250 ml per porsi terhitung benar.
- [ ] Perubahan faktor konversi tercatat di audit log.
- [ ] Konversi pecahan (0,25 kg = 250 g) dihitung presisi (pakai decimal, bukan float).

### 1.3 Yield Percentage (Susut Bahan)
Penyusutan berat saat bahan diolah.

Contoh: beli 1 kg ayam utuh → setelah dibersihkan tulang/kulit tersisa 750 g daging siap masak → yield 75%.

**FR:**
- FR-1.7 Raw material punya `yield_percentage` (0–100%) yang menandai bagian usable setelah olah.
- FR-1.8 Resep menghitung kebutuhan beli = kebutuhan resep ÷ yield (mis. butuh 750 g daging → beli 1.000 g ayam utuh).
- FR-1.9 Yield bisa berbeda per supplier/kondisi; nilai default + override per penerimaan.

**BR:** HPP memperhitungkan yield agar food cost akurat (biaya bahan mentah dibebankan ke bagian usable).

**AC:**
- [ ] Item ayam yield 75%: resep pakai 750 g → sistem hitung pemakaian stok 1.000 g.
- [ ] HPP per porsi naik sesuai yield (tidak memakai berat kotor).

### 1.4 Shelf Life & Expiry Tracking (FEFO)
**FR:**
- FR-1.10 Bahan punya `shelf_life_days` + tanggal kedaluwarsa per batch/lot penerimaan.
- FR-1.11 Sistem melacak stok per batch dengan `expiry_date`.
- FR-1.12 Pemakaian otomatis memprioritaskan batch dengan kedaluwarsa terdekat (FEFO — First Expired, First Out).
- FR-1.13 Alert bahan mendekati kedaluwarsa (mis. H-3) dan kedaluwarsa.

**AC:**
- [ ] Stok dengan 2 batch (expiry berbeda) dipakai dari yang paling cepat kedaluwarsa.
- [ ] Alert tampil untuk batch H-3 kedaluwarsa.
- [ ] Batch kedaluwarsa tidak bisa dijual/dipakai, otomatis disarankan jadi waste.

---

## Poin 2 — Bill of Materials (BOM) / Recipe Management

### 2.1 Resep Menu Utama
Komposisi takaran tiap bahan per 1 porsi menu.

**FR:**
- FR-2.1 Resep = daftar bahan + takaran (qty + UoM resep) per 1 porsi.
- FR-2.2 Resep punya versi (versioning) agar perubahan tidak retroaktif ke penjualan lama.
- FR-2.3 Resep mendukung bahan raw material dan semi-finished (nested).
- FR-2.4 Status resep: draft → aktif → nonaktif.

**AC:**
- [ ] Perubahan resep tersimpan sebagai versi baru; histori penjualan memakai versi saat transaksi.
- [ ] Resep memakai bahan nested (resep → sub-resep) dihitung sampai raw material.

### 2.2 Sub-Recipe (Produksi Internal / Central Kitchen)
Resep untuk membuat bahan setengah jadi yang menghasilkan stok baru.

Contoh: 1 panci Saus Bolognese = X kg tomat + Y g daging giling → menghasilkan Z liter saus (stok baru).

**FR:**
- FR-2.5 Sub-recipe punya `output_item` (prep item) + `output_qty` (hasil) + daftar bahan input.
- FR-2.6 Menjalankan produksi (prep log) memotong stok input & menambah stok output.
- FR-2.7 Sub-recipe bisa bertingkat (produk setengah jadi dipakai di sub-recipe lain).
- FR-2.8 Harga pokok prep item = total biaya input ÷ output_qty.

**AC:**
- [ ] Produksi 1 batch saus memotong bahan input sesuai resep dan menambah stok saus sesuai output.
- [ ] HPP saus terhitung dari total biaya input.

### 2.3 Modifier & Add-ons Recipe
Pengurangan stok untuk tambahan pesanan (extra cheese, less sugar, ganti susu oat milk).

**FR:**
- FR-2.9 Modifier/add-on punya resep sendiri (bahan + takaran) bila memengaruhi stok.
- FR-2.10 Modifier tanpa stok (mis. "less ice", "tanpa es") tidak memotong stok.
- FR-2.11 Saat order dengan modifier, stok bahan modifier ikut terpotong otomatis.

**AC:**
- [ ] "Extra cheese" memotong stok keju sesuai takaran modifier.
- [ ] "Less sugar" memotong stok gula sesuai takaran (atau nol bila didefinisikan nol).

### 2.4 HPP / Food Cost Calculation
**FR:**
- FR-2.12 HPP per porsi dihitung otomatis dari biaya bahan per resep.
- FR-2.13 Harga bahan memakai **Moving Average** (default) atau **Last Purchase Price** (opsi konfigurasi per cabang).
- FR-2.14 HPP = Σ (takaran × harga bahan per satuan terkecil), memperhitungkan yield & nested sub-recipe.
- FR-2.15 Food cost % = HPP ÷ harga jual, ditampilkan per menu.

**AC:**
- [ ] Perubahan harga beli bahan otomatis memperbarui HPP semua menu yang memakai bahan tsb.
- [ ] Food cost % per menu tampil dan ter-update.

---

## Poin 3 — Alur Operasional Dapur & Gudang

### 3.1 POS Integration (Auto-Deduction)
**FR:**
- FR-3.1 Saat transaksi **paid**, sistem otomatis memotong stok bahan sesuai resep (raw material & nested).
- FR-3.2 Pemotongan memakai mutasi `sale_out` (delta negatif) per bahan.
- FR-3.3 Pemotongan terjadi sekali per transaksi (idempoten) — hindari potong ganda saat retry/sync.

**BR:** stok dipotong saat `paid`, bukan saat order dibuat (agar draft/cancel tidak memengaruhi stok).

**AC:**
- [ ] Order 2 porsi Ayam Bakar dibayar → stok ayam & bahan lain terpotong sesuai 2× resep.
- [ ] Order dibatalkan sebelum bayar → stok tidak terpotong.

### 3.2 Void / Cancel Setelah Dimasak
**FR:**
- FR-3.4 Void/cancel setelah `paid` (makanan terlanjur dimasak): stok **tetap terpotong** dan dicatat sebagai **waste**, bukan dikembalikan ke stok.
- FR-3.5 Void tercatat dengan alasan + terkait ke mutasi waste (`waste_out`) agar food cost & shrinkage akurat.
- FR-3.6 Void wajib approval (kasir terbatas, lihat RBAC).

**AC:**
- [ ] Order paid lalu di-void → stok tidak balik; tercatat waste dengan alasan void.
- [ ] Laporan variance tidak menganggap void sebagai stok kembali.

### 3.3 Internal Production / Prep Log
**FR:**
- FR-3.7 Staf dapur mencatat hasil produksi prep item: memotong stok bahan mentah, menambah stok semi-finished.
- FR-3.8 Prep log memuat: sub-recipe, qty output, bahan yang dipakai, PIC, waktu.
- FR-3.9 Prep log menghasilkan mutasi `production_out` (input) + `production_in` (output).

**AC:**
- [ ] Prep 1 batch kaldu → bahan input terpotong, stok kaldu bertambah.
- [ ] Prep log bisa diinput offline lalu sync.

### 3.4 Waste & Spoilage Management
**FR:**
- FR-3.10 Form pencatatan waste dengan **reason code wajib**: `basi/kedaluwarsa`, `gosong/gagal masak`, `jatuh/tumpah`, `complimentary/tester`, `void`, `lainnya`.
- FR-3.11 Setiap waste memotong stok (`waste_out`) + wajib alasan + PIC + waktu.
- FR-3.12 Waste di atas ambang nilai wajib approval manager.
- FR-3.13 Foto bukti (opsional).

**AC:**
- [ ] Waste tanpa reason code ditolak.
- [ ] Waste besar (> ambang) butuh approval sebelum stok terpotong.

### 3.5 Store Requisition (Permintaan ke Gudang)
Alur permintaan bahan dari kitchen/bar ke gudang, atau outlet ke Central Kitchen.

**FR:**
- FR-3.14 Requisition: draft → diajukan → disetujui → dipenuhi (keluar gudang) → diterima (masuk outlet).
- FR-3.15 Requisition menghasilkan mutasi transfer (`transfer_out` dari gudang, `transfer_in` ke outlet).
- FR-3.16 Approval requisition oleh gudang/manager (sesuai RBAC).

**AC:**
- [ ] Permintaan kitchen disetujui → stok gudang berkurang, stok kitchen bertambah.
- [ ] Requisition ditolak → tidak ada perubahan stok.

---

## Poin 4 — Stock Opname & Variance Analysis

### 4.1 Daily / Weekly Par-Level Opname
**FR:**
- FR-4.1 Opname cepat harian/mingguan khusus bahan krusial & mahal (fast-moving: daging, kopi, susu).
- FR-4.2 Konfigurasi daftar item opname + frekuensi (harian/mingguan) per gudang.
- FR-4.3 Input hasil hitung fisik, sistem bandingkan dengan stok sistem.

**AC:**
- [ ] Daftar opname harian hanya memuat item fast-moving yang dikonfigurasi.
- [ ] Selisih sistem vs fisik langsung tampil saat input.

### 4.2 Theoretical vs Actual Usage (Variance Report)
Fitur inti untuk mendeteksi kebocoran (shrinkage) atau porsi tidak standar (over-portioning).

| Metrik | Rumus |
|---|---|
| **Theoretical Usage** | penjualan POS × resep (pemakaian seharusnya) |
| **Actual Usage** | stok awal + pembelian − stok akhir (hasil opname fisik) |
| **Variance** | actual − theoretical (selisih pemakaian) |

**FR:**
- FR-4.4 Sistem menghitung ketiganya per bahan per periode (harian/mingguan/bulanan) per gudang.
- FR-4.5 Variance positif = pemakaian aktual lebih besar dari teoritis (indikasi shrinkage/over-portioning/pencurian).
- FR-4.6 Variance ditampilkan dalam nilai (qty) dan nilai uang (cost).
- FR-4.7 Drill-down ke transaksi terkait (penjualan, waste, produksi, transfer, opname).
- FR-4.8 Ambang toleransi variance untuk flag/alert.

**AC:**
- [ ] Laporan variance per bahan menampilkan theoretical, actual, variance (qty + rupiah).
- [ ] Variance di atas ambang di-flag untuk investigasi.
- [ ] Staff meal, waste, dan produksi diperhitungkan benar sehingga tidak salah baca sebagai variance penjualan.

---

## Poin 5 — Purchasing & Supplier Management

### 5.1 Par Level & Reorder Point
**FR:**
- FR-5.1 Tiap item punya `par_level` (stok target) dan `reorder_point` (batas minimum) per gudang.
- FR-5.2 Saat stok ≤ reorder point, sistem menghasilkan saran pembelian (suggested order).
- FR-5.3 Perhitungan memperhitungkan lead time supplier + pola penjualan (agar tidak kehabisan di jam sibuk).

**AC:**
- [ ] Stok turun di bawah reorder point → muncul saran PO.
- [ ] Saran PO mencakup qty yang menaikkan stok ke par level.

### 5.2 Direct Store Delivery (DSD)
Alur penerimaan bahan segar (sayur, ikan) langsung dari supplier ke cabang tanpa lewat gudang pusat.

**FR:**
- FR-5.4 DSD = penerimaan barang langsung ke cabang, menghasilkan `grn_in` di cabang tsb.
- FR-5.5 Wajib unggah **foto bukti timbangan/nota** saat penerimaan.
- FR-5.6 DSD mencatat supplier, item, qty, harga, dan PIC penerima.
- FR-5.7 DSD tetap bisa diinput offline lalu sync.

**AC:**
- [ ] Penerimaan DSD tanpa foto bukti ditolak/flag.
- [ ] Stok cabang bertambah langsung saat DSD, tanpa lewat gudang pusat.

---

## Poin 6 — Edge Cases Khusus Resto

### 6.1 Negative Stock Handling
Kebijakan saat penjualan terjadi sementara stok sistem tercatat 0 (mis. staf lupa input penerimaan barang).

**FR:**
- FR-6.1 POS **tidak boleh terblokir** saat jam ramai — transaksi tetap jalan walau stok bahan 0/negatif.
- FR-6.2 Sistem mencatat **negative stock** dan menandainya untuk rekonsiliasi.
- FR-6.3 Daftar item negative stock ditampilkan untuk ditindaklanjuti (input penerimaan/opname).
- FR-6.4 Opsi konfigurasi: blokir (strict) vs izinkan negative (default izinkan untuk resto).

**AC:**
- [ ] Penjualan menu saat stok bahan 0 tetap berhasil; stok jadi negatif & ter-flag.
- [ ] Laporan rekonsiliasi menampilkan item negative stock.
- [ ] (Opsi) cabang tertentu bisa aktifkan mode blokir.

### 6.2 Staff Meal (Makan Karyawan)
**FR:**
- FR-6.5 Ada mekanisme pencatatan pemakaian bahan untuk jatah makan karyawan (mutasi `staff_meal_out`).
- FR-6.6 Staff meal **tidak** masuk laporan food cost penjualan — dipisah sebagai beban operasional.
- FR-6.7 Staff meal bisa memakai resep menu (potong bahan) atau input manual per bahan.
- FR-6.8 Kuota/approval staff meal (opsional per cabang).

**AC:**
- [ ] Staff meal memotong stok dengan tipe mutasi terpisah.
- [ ] Food cost penjualan tidak terpengaruh staff meal.
- [ ] Laporan staff meal terpisah untuk kontrol biaya.

---

## Ringkasan Jenis Mutasi Stok (hasil Poin 1–6)

| Tipe | Arah | Sumber |
|---|---|---|
| `grn_in` | + | Penerimaan (PO & DSD) |
| `transfer_out` / `transfer_in` | − / + | Transfer & requisition |
| `sale_out` | − | Penjualan paid (auto-deduction) |
| `production_out` / `production_in` | − / + | Prep log (sub-recipe) |
| `waste_out` | − | Waste/spoilage & void (setelah masak) |
| `opname_adjust` | ± | Penyesuaian opname |
| `staff_meal_out` | − | Makan karyawan |
| `return_in` | + | Retur/koreksi |

Setiap mutasi wajib: item, gudang, batch (jika FEFO), delta, tipe, referensi, user, `client_uuid` (idempoten), `branch_sequence`, waktu.

---

## Referensi

- Domain docs: `docs/inventory/*` (bom-recipe, stock-opname, transfer, waste, purchase-supplier, role).
- Arsitektur & sync: `docs/01-arsitektur.md`.
- RBAC & approval: `docs/rbac/rbac.md`.
- Test case: `docs/test-case/test-inventory.md`.
