# PRD — Pembayaran, Pajak, Loyalty & Promo (POS)

| Field | Nilai |
|---|---|
| Kode PRD | PRD-04 |
| Domain | POS |
| Status | Draft |
| Versi | 1.0 |
| Tanggal | 2026-11-29 |
| Terkait | `docs/pos/pos.md`, `docs/rbac/rbac.md`, `docs/02-tech-stack.md` |

---

## 1. Ringkasan & Tujuan

PRD ini mendefinisikan proses pembayaran multi-metode, perhitungan pajak (PPN & PB1), serta mekanisme loyalty (member/poin/voucher) dan promo/diskon pada transaksi POS.

**Tujuan utama:**

1. Mendukung pembayaran multi-metode dalam satu order (split payment): tunai, QRIS, EDC (kartu), dan e-wallet.
2. Menghitung pajak PPN 11% dan PB1 (Pajak Restoran, 10%, konfigurasi per daerah) secara akurat dan tercetak terpisah pada struk.
3. Menyediakan loyalty (poin lintas cabang) dan promo (diskon %, potongan tetap, bundling) yang terkendali.
4. Menjamin keamanan pembayaran tanpa menyimpan data kartu (PAN).

## 2. Latar Belakang

Restoran modern menerima beragam metode pembayaran dan wajib mematuhi regulasi pajak (PPN + pajak restoran daerah). Loyalty dan promo mendorong retensi pelanggan, namun harus dikontrol agar tidak merugikan (batas diskon, syarat minimal). Struk wajib mencantumkan rincian pajak secara terpisah untuk kepatuhan fiskal. Karena sistem offline-first, pembayaran harus bisa direkam offline dan disinkronkan tanpa dobel.

## 3. User Story Utama

| # | Sebagai | Saya ingin | Sehingga |
|---|---|---|---|
| US-1 | Kasir | menerima pembayaran tunai dengan kembalian otomatis | proses kasir cepat dan akurat |
| US-2 | Kasir | melakukan split payment (tunai + QRIS) dalam satu tagihan | pelanggan fleksibel membayar |
| US-3 | Kasir | memproses QRIS/EDC/e-wallet via gateway | pembayaran non-tunai terekam |
| US-4 | Pelanggan | menjadi member dan mengumpulkan poin per transaksi | poin dapat diredeem di kemudian hari |
| US-5 | Kasir | menerapkan voucher/promo pada order | pelanggan mendapat potongan yang sah |
| US-6 | Manager | menetapkan promo dan batas diskon | promo terkendali dan tidak merugikan |
| US-7 | Finance | melihat rincian pajak (PPN/PB1) pada laporan | kewajiban pajak terpenuhi |

## 4. Acceptance Criteria

- [ ] **AC-1** — Satu order dapat dibayar dengan lebih dari satu metode (split payment); total seluruh metode harus **sama dengan** tagihan final.
- [ ] **AC-2** — Pembayaran tunai menghitung kembalian otomatis dan menolak bila nominal diterima kurang dari tagihan.
- [ ] **AC-3** — PPN dihitung 11% dan PB1 dihitung sesuai tarif terkonfigurasi per daerah (default 10%), keduanya dihitung dari subtotal setelah diskon.
- [ ] **AC-4** — Struk mencetak PPN dan PB1 secara terpisah, sesuai regulasi.
- [ ] **AC-5** — Poin member bertambah per transaksi yang selesai dibayar; redeem poin mengurangi tagihan sesuai konversi yang dikonfigurasi.
- [ ] **AC-6** — Poin berlaku lintas cabang bila konfigurasi loyalty lintas cabang aktif.
- [ ] **AC-7** — Voucher hanya dapat dipakai bila memenuhi syarat (kode unik valid, belum terpakai, nilai minimal terpenuhi, masa berlaku belum lewat).
- [ ] **AC-8** — Diskon kasir dibatasi nilai maksimum; di atas batas wajib approval manager.
- [ ] **AC-9** — Sistem tidak menyimpan PAN kartu; data kartu ditokenisasi via gateway.
- [ ] **AC-10** — Pembayaran offline tersimpan di outbox dan disinkronkan idempoten (tidak dobel) saat online.
- [ ] **AC-11** — Rincian pembayaran per metode tersedia untuk rekonsiliasi saat tutup shift.
- [ ] **AC-12** — Setiap pembayaran dan penerapan promo/voucher tercatat di audit trail.

## 5. Kebutuhan Fungsional

### 5.1 Metode Pembayaran
1. Tunai (kembalian otomatis).
2. QRIS, EDC (kartu debit/kredit), e-wallet (OVO/GoPay/Dana/ShopeePay).
3. Split payment dalam satu order.
4. Abstraksi `PaymentGateway` dengan adapter per provider.

### 5.2 Pajak
1. PPN 11% + PB1 (tarif per daerah, default 10%).
2. Dasar pengenaan = subtotal setelah diskon.
3. Pencetakan terpisah pada struk; laporan pajak untuk Finance.

### 5.3 Loyalty
1. **Member:** profil member, poin per transaksi, redeem poin.
2. **Voucher:** kode unik, syarat nilai minimal, masa berlaku, status terpakai.
3. Poin lintas cabang (opsi konfigurasi).

### 5.4 Promo & Diskon
1. Jenis promo: diskon %, potongan tetap, bundling (paket).
2. Level item dan level order.
3. Batas diskon per peran (kasir ≤ ambang, manager lebih tinggi).

## 6. Kebutuhan Non-Fungsional

- **Keamanan:** tidak menyimpan PAN (tokenisasi gateway); batas diskon per peran; audit promo/voucher.
- **Offline-first:** pembayaran direkam offline + outbox idempoten.
- **Kepatuhan:** struk mencantumkan pajak terpisah sesuai regulasi.
- **Audit:** seluruh pembayaran, diskon, dan penggunaan voucher tercatat.
- **Kinerja:** pemrosesan pembayaran ≤ 2 detik (termasuk gateway) pada kondisi normal.

## 7. Dependensi / Integrasi

- **Order (`prd-pos-order.md`):** pembayaran menandai order `PAID`.
- **Shift (`prd-pos-shift.md`):** rekonsiliasi per metode saat tutup shift.
- **RBAC (`prd-rbac.md`):** izin `payment.process`, `order.discount`, `promo.manage`, `loyalty.manage`.
- **Gateway pembayaran eksternal:** QRIS/EDC/e-wallet.
- **Pelaporan (`report.finance`):** laporan pajak dan penjualan.

## 8. Prioritas (MoSCoW)

| Kebutuhan | Prioritas |
|---|---|
| Pembayaran tunai + kembalian otomatis | **Must** |
| Split payment multi-metode | **Must** |
| Perhitungan PPN + PB1 & struk terpisah | **Must** |
| Pembayaran offline + outbox idempoten | **Must** |
| QRIS/EDC/e-wallet via gateway | **Must** |
| Batas diskon kasir + approval manager | **Must** |
| Loyalty member + poin + redeem | **Should** |
| Voucher (kode unik + syarat) | **Should** |
| Promo bundling | **Should** |
| Poin lintas cabang | **Should** |
| Integrasi settlement otomatis per gateway | **Could** |
