# Payment & Tax — Pembayaran, Pajak, dan Loyalty

## 1. Tujuan

Mendokumentasikan alur pembayaran (termasuk split payment multi-metode dan kembalian tunai), integrasi gateway pembayaran dengan tokenisasi, perhitungan pajak PPN dan PB1 secara akurat beserta urutannya, pembulatan, mekanisme loyalty (poin, redeem, voucher, promo, bundling), serta rekonsiliasi settlement harian. Dokumen ini menjadi acuan implementasi dan pengujian.

## 2. Aktor

| Aktor | Peran |
|---|---|
| **Kasir** | Memilih metode pembayaran, memproses split payment, mengelola kembalian, menerima setoran. |
| **Branch Manager** | Menyetujui diskon melebihi batas kasir, mengelola promo/member cabang. |
| **Finance / Accounting** | Rekonsiliasi settlement, kelola pajak, laporan keuangan. |
| **Pelanggan / Member** | Membayar, menukar poin, memakai voucher, mendapat poin. |
| **Gateway** (QRIS/EDC/e-wallet) | Memproses pembayaran non-tunai, menerbitkan token, settlement. |

## 3. Alur Pembayaran End-to-End

```mermaid
flowchart TB
    A["Order siap bayar (SERVED/DELIVERED)"] --> B["Hitung tagihan: subtotal → diskon → pajak → total"]
    B --> C["Pilih metode (tunai/QRIS/EDC/e-wallet)"]
    C --> D{"Split payment?"}
    D -- Ya --> E["Alokasikan nilai per metode"]
    D -- Tidak --> F["Bayar satu metode"]
    E --> G["Proses tiap metode via gateway / kas"]
    F --> G
    G --> H["Total metode = tagihan? (validasi)"]
    H -- Tidak --> I["Tolak / sesuaikan"]
    H -- Ya --> J["Tunai → hitung kembalian"]
    J --> K["Catat payment + loyalty (poin)"]
    K --> L["Cetak struk (pajak terpisah)"]
    L --> M["Order CLOSED + settlement per metode"]
```

## 4. Split Payment (Multi-Metode)

Satu order dapat dibayar dengan lebih dari satu metode sekaligus.

### 4.1 Aturan Dasar

- **Total alokasi metode harus sama persis dengan tagihan** — tidak boleh kurang (sisa tagihan) atau lebih.
- Tiap metode dicatat sebagai baris `payment` terpisah, terikat pada satu `order_id` dan `shift_id`.
- Metode yang didukung: **Tunai**, **QRIS**, **EDC (kartu debit/kredit)**, **e-wallet** (OVO, GoPay, Dana, ShopeePay).

### 4.2 Contoh Split

Tagihan Rp 150.000 dibayar:
- Tunai Rp 50.000
- QRIS Rp 60.000
- EDC Rp 40.000

```mermaid
flowchart LR
    P[Tagihan 150.000] --> T[Tunai 50.000]
    P --> Q[QRIS 60.000]
    P --> E[EDC 40.000]
    T --> V{50k+60k+40k = 150k?}
    Q --> V
    E --> V
    V -- Ya --> OK[Valid, bayar selesai]
```

### 4.3 Kembalian Tunai

- Kembalian dihitung hanya pada komponen **tunai**: `kembalian = uang_tunai_diterima − porsi_tunai`.
- Bila split, kembalian tidak pernah negatif ke metode lain; tiap metode berdiri sendiri.
- Kasir menginput uang diterima; sistem menghitung kembalian otomatis dan menampilkan pecahan saran (opsional).

## 5. Integrasi Gateway Pembayaran

### 5.1 Abstraksi

Semua metode non-tunai melewati interface tunggal `PaymentGateway` dengan adapter per provider:

```mermaid
flowchart TB
    POS["POS / Kasir"] --> GW["PaymentGateway (interface)"]
    GW --> QRIS["Adapter QRIS"]
    GW --> EDC["Adapter EDC"]
    GW --> W["Adapter e-wallet (OVO/GoPay/Dana/ShopeePay)"]
    QRIS --> G1["Provider QRIS"]
    EDC --> G2["Bank / Acquirer EDC"]
    W --> G3["Provider e-wallet"]
```

### 5.2 Tokenisasi (Tanpa Simpan PAN)

- **PAN (nomor kartu) tidak pernah disimpan** di basis data aplikasi.
- Data kartu dikirim ke gateway, gateway mengembalikan **token**; aplikasi hanya menyimpan token + status otorisasi.
- Pada EDC fisik, kartu dibaca di mesin EDC; aplikasi menerima hasil otorisasi (approved/declined) beserta referensi, bukan nomor kartu.
- QRIS: aplikasi menerima QR statis/dinamis dari acquirer dan hasil pembayaran (success/pending/expired).

### 5.3 Status Pembayaran

| Status | Makna |
|---|---|
| `PENDING` | Menunggu otorisasi/scan (QRIS belum dibayar). |
| `SUCCESS` | Pembayaran berhasil. |
| `FAILED` / `DECLINED` | Gagal/ditolak; dapat diulang atau ganti metode. |
| `REFUNDED` | Dikembalikan (via void/credit note). |

QRIS yang berstatus `PENDING` dapat dikonfirmasi (cek status) atau dibatalkan; order belum dianggap `PAID` sampai `SUCCESS`.

## 6. Perhitungan Pajak (PPN + PB1)

### 6.1 Urutan Perhitungan (Wajib)

```
Subtotal → Diskon (item + order) → Dasar Pengenaan Pajak → PPN 11% + PB1 → Total → Pembulatan
```

1. **Subtotal**: jumlah (harga × qty) seluruh item + modifier.
2. **Diskon**: kurangi diskon level item terlebih dahulu, lalu diskon level order. Hasilnya adalah **Dasar Pengenaan Pajak (DPP)**.
3. **Pajak**:
   - **PPN 11%** dari DPP.
   - **PB1 (Pajak Restoran) 10%** dari DPP, dengan tarif per daerah yang dikonfigurasi.
4. **Total** = DPP + PPN + PB1.
5. **Pembulatan** diterapkan terakhir.

```mermaid
flowchart LR
    S[Subtotal] --> D1[Diskon level item]
    D1 --> D2[Diskon level order]
    D2 --> DPP[Dasar Pengenaan Pajak DPP]
    DPP --> PPN[PPN 11%]
    DPP --> PB1[PB1 10% per daerah]
    PPN --> T[DPP + PPN + PB1]
    PB1 --> T
    T --> R[Pembulatan] --> FIN[Total dibayar]
```

### 6.2 Contoh Numerik

| Komponen | Nilai |
|---|---|
| Subtotal | Rp 100.000 |
| Diskon item | −Rp 10.000 |
| Diskon order (10%) | −Rp 9.000 |
| **DPP** | **Rp 81.000** |
| PPN 11% | Rp 8.910 |
| PB1 10% | Rp 8.100 |
| **Total** | **Rp 98.010** |

### 6.3 Aturan Pajak

- **Diskon sebelum pajak**: diskon selalu mengurangi DPP; pajak dihitung setelah diskon.
- **Pajak terpisah di struk**: struk wajib mencetak PPN dan PB1 sebagai baris terpisah sesuai regulasi.
- **PB1 per daerah**: tarif PB1 berbeda per daerah (konfigurasi `tax.manage` oleh Finance); PPN tarif nasional 11%.
- **Tax exemption / non-taxable**: item tertentu dapat ditandai tidak kena pajak (mis. kebutuhan khusus) — maka tidak masuk DPP pajak terkait.

### 6.4 Pembulatan

- Pembulatan diterapkan pada **total akhir** (bukan per baris) untuk menghindari selisih akumulasi.
- Mode pembulatan dapat dikonfigurasi: ke atas, ke bawah, atau ke kelipatan terdekat (mis. Rp 100).
- Selisih pembulatan dicatat sebagai baris `rounding` agar rekonsiliasi kas tetap presisi.

## 7. Loyalty, Promo, dan Diskon

### 7.1 Poin Member

- Poin diberikan per transaksi berdasarkan nilai belanja (mis. Rp 1.000 = 1 poin), dikonfigurasi.
- Poin berlaku lintas cabang (opsi konfigurasi).
- **Redeem poin** menukar poin menjadi potongan nilai di order; nilai redeem menjadi baris diskon order.

### 7.2 Voucher

- Kode unik sekali pakai; memiliki syarat nilai minimal, periode berlaku, dan cakupan cabang.
- Validasi saat pembayaran: kode valid, belum terpakai, memenuhi syarat minimal.

### 7.3 Promo & Bundling

- **Promo diskon %** atau **potongan tetap** pada item/kategori/order.
- **Bundling**: kombinasi item dijual sebagai paket dengan harga khusus (mis. "Combo Ayam + Minum Rp 25.000").

### 7.4 Diskon Level Item vs Level Order

```mermaid
flowchart TB
    O[Order] --> I1[Item A: diskon item 10%]
    O --> I2[Item B: tanpa diskon]
    I1 --> DPP[DPP setelah diskon item]
    I2 --> DPP
    DPP --> DO[Diskon level order: voucher/persen/poin]
    DO --> T[DPP final → pajak → total]
```

- **Diskon level item**: melekat pada baris item (mis. diskon 10% untuk item promosi). Mengurangi DPP sebelum diskon order.
- **Diskon level order**: berlaku ke seluruh tagihan (voucher, poin, diskon persen dari manager). Dihitung setelah diskon item.
- Urutan: diskon item → diskon order → pajak → total.

## 8. Rekonsiliasi Settlement Harian

```mermaid
flowchart TB
    S["Transaksi hari ini (per metode)"] --> A["Agregasi per metode"]
    A --> M["Bandingkan dengan laporan settlement gateway"]
    M --> T{"Selisih?"}
    T -- Tidak --> OK["Rekonsiliasi bersih, approve"]
    T -- Ya --> INV["Investigasi: pending/refund/void/gagal"]
    INV --> R["Finance approve / koreksi"]
    R --> OK
```

- **Per metode**: setiap metode (QRIS, EDC, e-wallet) direkonsiliasi terhadap laporan settlement dari gateway/akuisisi.
- **Tunai** direkonsiliasi terhadap setoran kas pada tutup shift.
- **Job settlement**: rekonsiliasi dijalankan per hari (job); status `PENDING`/`REFUNDED` diperiksa untuk menutup selisih.
- **Approval Finance**: selisih di atas ambang wajib approval Finance (`reconcile.approve`).

## 9. Aturan Bisnis

1. **Total split payment harus sama dengan tagihan** — tidak boleh kurang/lebih.
2. **Kembalian hanya pada porsi tunai**.
3. **PAN tidak disimpan**; hanya token + status otorisasi.
4. **Urutan pajak baku**: subtotal → diskon → pajak → total; pembulatan di akhir.
5. **Diskon kasir dibatasi nilai maksimum**; di atas batas wajib approval manager.
6. **Void/refund** order yang sudah `PAID` tidak memakai void biasa; wajib refund/credit note + approval.
7. **Voucher** sekali pakai; redeem poin mengurangi nilai tagihan sebelum pajak (sebagai diskon order).
8. **Struk wajib** mencetak PPN dan PB1 terpisah.

## 10. Edge Case

| Kasus | Perilaku |
|---|---|
| QRIS `PENDING` saat tutup shift | Tidak dihitung sebagai pendapatan; dipindah ke shift berikutnya atau di-void dengan alasan. |
| Split payment di mana salah satu metode gagal | Metode yang gagal dibatalkan; metode lain tetap; sisa tagihan dialihkan ke metode lain. |
| Uang tunai diterima < porsi tunai | Sistem menolak; kembalian tidak boleh negatif; kasir input ulang. |
| Pembulatan membuat total berbeda dari DPP+pajak | Selisih dicatat sebagai baris `rounding`; tidak memengaruhi DPP/pajak. |
| Redeem poin > nilai tagihan | Redeem dibatasi maksimal nilai tagihan; kelebihan poin tidak diuangkan. |
| Voucher kedaluwarsa / minimal tidak terpenuhi | Ditolak saat validasi; kasir dapat memilih diskon lain. |
| Refund pembayaran gateway | Memanggil adapter refund; status `REFUNDED`; settlement dikoreksi di rekonsiliasi. |
| Offline saat pembayaran QRIS | Ditahan `PENDING` retry; tunai tetap bisa diproses lokal. |

## 11. Test Case Terkait

- [`../test-case/test-payment-tax.md`](../test-case/test-payment-tax.md) — split payment, kembalian, pajak PPN+PB1, pembulatan, loyalty.
- [`../test-case/test-pos.md`](../test-case/test-pos.md) — pembayaran dalam alur POS end-to-end.
- [`../test-case/test-shift.md`](../test-case/test-shift.md) — rekonsiliasi per metode saat tutup shift.
