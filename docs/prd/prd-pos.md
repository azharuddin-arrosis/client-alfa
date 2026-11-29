# PRD POS — Sistem Kasir (Point of Sale) Restoran Multi-Cabang

**Status:** Draft v2 (struktur 6 poin)
**Cakupan:** Single-tenant, 20+ cabang, offline-first.

PRD ini membagi kebutuhan POS menjadi **6 poin**. Setiap poin memuat kebutuhan fungsional (FR), aturan bisnis (BR), dan acceptance criteria (AC).

---

## Poin 1 — Overview & Objectives (Target Performa + Perangkat)

### 1.1 Problem Statement & Objectives

| Objective | Target |
|---|---|
| Kecepatan checkout kasir | **< 15 detik** per transaksi (scan/pilih item → bayar → struk) |
| Akurasi order ke dapur | Minimalkan kesalahan input pesanan (struktur menu + modifier wajib) |
| Sinkronisasi penjualan → inventory | **Real-time** (stok resep terpotong saat transaksi `paid`) |

**FR:**
- FR-1.1 Ukur & tampilkan metrik kecepatan checkout (durasi antar-step) untuk evaluasi target < 15 detik.
- FR-1.2 Alur kasir optimasi sentuhan: item terpilih sekali ketuk, tombol bayar nominal cepat, tanpa langkah berlebihan.

**AC:**
- [ ] Transaksi standar (1–3 item, tunai) selesai < 15 detik di perangkat target.

### 1.2 Platform & Device Support

| Perangkat | Catatan |
|---|---|
| Tablet Android / iPad | Utama untuk POS kasir |
| Desktop Web | Dashboard & POS cadangan |
| Handheld POS | Order taking (waiter) |
| Self-Ordering Kiosk | Takeaway / self-order |

**Periferal yang didukung:**
- Thermal printer: USB / Bluetooth / LAN.
- Cash drawer (laci kasir).
- Barcode scanner.
- EDC (kartu).

**FR:**
- FR-1.2 Dukungan multi-printer per cabang (struk, dapur, bar).
- FR-1.3 Deteksi status printer (online/offline/kertas habis) → re-print/notifikasi.

---

## Poin 2 — User Roles, Shift & Cash Management

### 2.1 RBAC & PIN Override

| Role | Aksi dasar |
|---|---|
| **Cashier / Waiter** | Input pesanan, terima pembayaran, cetak struk |
| **Store Manager / Supervisor** | Otorisasi via **PIN/kartu** untuk aksi sensitif |

**FR:**
- FR-2.1 Aksi sensitif wajib otorisasi PIN/kartu manager: **Void item/transaksi**, **diskon manual**, **refund**, **open cash drawer tanpa transaksi**.
- FR-2.2 PIN override dicatat ke audit (siapa, kapan, aksi apa).

**AC:**
- [ ] Kasir void transaksi → diminta PIN manager; tanpa PIN ditolak.
- [ ] Open cash drawer tanpa transaksi → wajib PIN manager + tercatat audit.

### 2.2 Shift Management (Buka/Tutup Kasir)

**FR:**
- FR-2.3 **Opening Cash / Float**: input modal awal laci saat buka shift.
- FR-2.4 **Cash In / Cash Out (Petty Cash)**: pencatatan kas masuk/keluar operasional di tengah shift (mis. beli es batu darurat).
- FR-2.5 **Blind Close / Z-Report**: kasir menghitung fisik uang tunai **dulu**, baru sistem menampilkan `expected cash` — selisih (over/short) tercatat objektif.

**AC:**
- [ ] Tutup shift (blind close): kasir input fisik tunai → sistem tampil expected → selisih terhitung.
- [ ] Petty cash tercatat & masuk rekap shift.

---

## Poin 3 — Manajemen Katalog Menu & Harga (POS Side)

### 3.1 Order Types

- **Dine-in**, **Take-away**, **Delivery**, **Online Food Aggregator** (GoFood/GrabFood/ShopeeFood).
- Harga & pajak bisa berbeda per order type (mis. pajak delivery/agregator berbeda).

### 3.2 Modifiers, Variants & Combo/Bundling

| Tipe | Contoh | Wajib? |
|---|---|---|
| **Required Modifiers** | tingkat kematangan daging, pilihan saus | Ya — wajib dipilih |
| **Optional Add-ons** | extra shot, less ice, extra cheese | Tidak (berbayar/gratis) |
| **Variants** | ukuran (reguler/large), pilihan daging | Sesuai konfigurasi |
| **Custom Notes** | catatan bebas per item untuk dapur | Tidak |
| **Combo / Bundling** | paket hemat (menu + minuman) | — |

**FR:**
- FR-3.1 Required modifier wajib dipilih sebelum item bisa dikirim ke dapur.
- FR-3.2 Add-on berbayar ikut memotong stok (resep modifier), yang gratis/tanpa stok tidak.
- FR-3.3 Combo punya resep gabungan (BOM) yang memotong stok semua komponen.

### 3.3 Out-of-Stock / 86-ing Sync

**FR:**
- FR-3.4 Tandai menu **sold out (86)** secara manual (tombol cepat) atau otomatis (stok bahan kosong).
- FR-3.5 Sold-out tersinkron antar device kasir (menu tak bisa dijual) & ke menu QR pelanggan.

**AC:**
- [ ] Menu ditandai sold out → langsung hilang/disable di semua device & QR.

---

## Poin 4 — Alur Pemesanan & Table Management (Khusus Resto)

### 4.1 Floor Plan & Table Status

**FR:**
- FR-4.1 Denah meja visual (floor plan) dengan status: **Available**, **Occupied**, **Bill Printed**, **Dirty/Needs Cleaning**.
- FR-4.2 Tampilkan durasi duduk pelanggan & jumlah tamu (pax) per meja.

### 4.2 Operasi Meja

- **Move Table** (pindah meja), **Merge Table** (gabung meja), **Split Bill** (pisah tagihan — per item atau bagi rata per orang).

**AC:**
- [ ] Split bill per item & bagi rata menghasilkan sub-tagihan yang totalnya sama dengan tagihan awal.

### 4.3 Open Bill vs Pay First

- **Pay First**: bayar di awal (konter/kafe cepat saji, takeaway).
- **Open Bill (Open Tab)**: buka tab, bayar di akhir setelah makan (dine-in).

### 4.4 Kitchen Routing (KDS & Kitchen Printer)

**FR:**
- FR-4.3 Pemisahan otomatis cetakan pesanan per **stasiun kerja**: makanan → printer dapur panas, minuman → printer bar.
- FR-4.4 **Kitchen Display System (KDS)** dengan timer lama masak & status pesanan: **Queue → Cooking → Ready to Serve**.

**AC:**
- [ ] Order berisi makanan + minuman → terpecah otomatis ke printer/kategori yang tepat.
- [ ] KDS menampilkan timer & status tiap item.

---

## Poin 5 — Pricing, Promo, Pajak & Pembayaran

### 5.1 Calculation Engine (Urutan Perhitungan Baku)

```
Subtotal − Diskon + Service Charge + Pajak (PB1/PPN) + Pembulatan (Rounding) = Grand Total
```

**BR:** urutan ini baku agar tidak ada selisih pembulatan; service charge & rounding dikonfigurasi per cabang.

**AC:**
- [ ] Kalkulasi mengikuti urutan di atas, deterministik, tanpa selisih pembulatan.

### 5.2 Promo & Loyalty Engine

- Diskon nominal / persentase (per item atau per bill).
- **Buy X Get Y**.
- **Happy Hour** (harga otomatis berubah di jam tertentu).
- Integrasi poin member / CRM.

### 5.3 Multi-Payment & Split Payment

- **Tunai**: tombol rekomendasi nominal cepat + kalkulator kembalian.
- **Non-tunai**: QRIS (dinamis/statis), kartu debit/kredit (EDC), e-wallet, voucher.
- **Split Payment**: satu tagihan dibayar kombinasi metode (mis. sebagian voucher + sisanya QRIS).

**AC:**
- [ ] Split payment: total semua metode = tagihan; tidak ada selisih.

### 5.4 Void & Refund Rules

| Aksi | Perlakuan |
|---|---|
| **Void sebelum dimasak** | Stok tidak terpotong (order dibatalkan sebelum `paid`/dikirim dapur) |
| **Void setelah dimasak** | Stok tetap terpotong → dicatat sebagai **waste** di inventory |
| **Refund setelah settled** | Pengembalian dana, termasuk **refund non-tunai** (kembali ke e-wallet/kartu/QRIS) |

**AC:**
- [ ] Void sebelum masak → stok kembali; void setelah masak → stok terpotong & tercatat waste.
- [ ] Refund non-tunai mengembalikan dana ke metode asal & tercatat audit.

---

## Poin 6 — Offline-First Architecture & Edge Cases

### 6.1 Local Storage & Sync Queue

**FR:**
- FR-6.1 Saat internet mati, kasir tetap: catat pesanan, **cetak struk ke printer lokal (LAN)**, terima pembayaran tunai.
- FR-6.2 Data masuk antrean lokal (local queue) & otomatis tersinkron saat koneksi kembali.

### 6.2 Conflict Resolution

- Aturan jika dua perangkat kasir memodifikasi meja/pesanan sama secara bersamaan → **last-write-wins + branch_sequence** (atau konflik diminta resolusi manual untuk kasus kritis).

### 6.3 Print Failure Recovery

**FR:**
- FR-6.3 **Re-print otomatis** atau notifikasi jika kertas printer habis / koneksi printer terputus saat transaksi.
- FR-6.4 Struk tidak hilang: bisa re-print dari riwayat order.

### 6.4 Integrasi Akuntansi & Inventory

**FR:**
- FR-6.5 Tiap transaksi `paid`/`void` mengirim **payload webhook/API** untuk: memotong stok resep (modul inventory) + menjurnal pendapatan otomatis (akuntansi).
- FR-6.6 Payload idempoten (dedup) agar tidak dobel potong/jurnal saat retry.

---

## Ringkasan Konsep Kunci POS

- **Target**: checkout < 15 detik, order akurat, sync inventory real-time.
- **Perangkat**: Android/iPad/Desktop/Handheld/Kiosk + printer/cash drawer/scanner/EDC.
- **Aksi sensitif** (void/diskon/refund/open drawer) wajib **PIN override** manager.
- **Shift**: opening float, petty cash, **blind close** (fisik dulu → expected → selisih).
- **Menu**: order types, required modifier, add-on, variant, combo, custom note, **86-ing sync**.
- **Meja**: floor plan + status, move/merge/split bill, open bill vs pay first, kitchen routing (KDS/printer stasiun).
- **Kalkulasi**: Subtotal − Diskon + Service Charge + Pajak + Rounding.
- **Pembayaran**: tunai cepat, non-tunai, split; void/refund rules.
- **Offline**: sync queue, cetak LAN, re-print recovery, webhook inventory+akuntansi.

## Referensi

- Domain docs: `docs/pos/*` (pos, order-flow, payment-tax, shift).
- Arsitektur & sync: `docs/01-arsitektur.md`.
- RBAC & approval: `docs/rbac/rbac.md`.
