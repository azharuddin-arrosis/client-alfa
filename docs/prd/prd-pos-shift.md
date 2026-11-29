# PRD — Shift & Tutup Kasir

| Field | Nilai |
|---|---|
| Kode PRD | PRD-05 |
| Domain | POS |
| Status | Draft |
| Versi | 1.0 |
| Tanggal | 2026-11-29 |
| Terkait | `docs/pos/pos.md`, `docs/rbac/rbac.md`, `docs/01-arsitektur.md` |

---

## 1. Ringkasan & Tujuan

PRD ini mendefinisikan pengelolaan **shift kasir**: pembukaan shift, keterikatan seluruh transaksi pada shift, dan proses **tutup shift** yang menghitung rekap penjualan, setoran tunai, dan selisih (variance).

**Tujuan utama:**

1. Mengikat setiap order dan pembayaran pada shift aktif di cabang tertentu.
2. Menghitung rekap akurat saat tutup shift: total per metode pembayaran, setoran tunai, void, dan diskon.
3. Mendeteksi selisih (variance) antara kas teoretis dan kas fisik setoran.
4. Memastikan tutup shift tetap dapat dilakukan secara offline dan disinkronkan idempoten.

## 2. Latar Belakang

Kasir bertanggung jawab atas uang yang masuk selama shift-nya. Tanpa pembatasan shift yang jelas, sulit melacak siapa bertanggung jawab atas selisih kas, kapan void/diskon terjadi, dan berapa setoran yang harus diserahkan. Tutup shift menjadi titik kontrol harian yang penting untuk mencegah kebocoran dan mempercepat rekonsiliasi dengan keuangan.

## 3. User Story Utama

| # | Sebagai | Saya ingin | Sehingga |
|---|---|---|---|
| US-1 | Kasir | membuka shift (dengan saldo awal opsional) | transaksi saya terikat pada shift ini |
| US-2 | Kasir | melihat ringkasan shift berjalan (total, per metode, void, diskon) | saya memantau posisi kas secara real-time |
| US-3 | Kasir | menutup shift dan menginput setoran tunai fisik | sistem menghitung selisih otomatis |
| US-4 | Branch Manager | melihat rekap shift semua kasir | saya memantau kinerja dan selisih kasir |
| US-5 | Branch Manager | menyetujui/mencatat selisih di atas ambang | selisih tak wajar tereskalasi |
| US-6 | Finance | melihat rekap shift untuk rekonsiliasi | pencatatan keuangan akurat |

## 4. Acceptance Criteria

- [ ] **AC-1** — Setiap order dan pembayaran otomatis terikat pada **shift aktif** di cabang; transaksi tidak dapat dibuat tanpa shift aktif.
- [ ] **AC-2** — Pembukaan shift mencatat kasir, cabang, waktu buka, dan saldo awal (jika ada).
- [ ] **AC-3** — Tutup shift menghitung: total penjualan, total per metode pembayaran, setoran tunai, total void, dan total diskon.
- [ ] **AC-4** — Sistem menghitung **selisih** = kas teoretis (tunai terjual) − setoran tunai fisik yang diinput.
- [ ] **AC-5** — Selisih di bawah ambang tercatat otomatis; selisih di atas ambang memerlukan catatan/approval manager.
- [ ] **AC-6** — Tutup shift diblokir bila masih ada order dalam status belum selesai (`DRAFT`/`SENT_TO_KITCHEN`/`IN_PROGRESS`/`READY`) kecuali kebijakan konfigurasi mengizinkan carry-over.
- [ ] **AC-7** — Setelah shift ditutup, kasir tidak dapat lagi membuat order/pembayaran pada shift tersebut.
- [ ] **AC-8** — Tutup shift offline tersimpan di outbox dan disinkronkan idempoten saat online (tidak dobel).
- [ ] **AC-9** — Rekap shift dapat dicetak/diekspor sebagai laporan penutupan kasir.
- [ ] **AC-10** — Seluruh pembukaan/penutupan shift dan penyesuaian selisih tercatat di audit trail.

## 5. Kebutuhan Fungsional

### 5.1 Buka Shift
1. Kasir membuka shift di cabangnya (opsional saldo awal tunai).
2. Sistem membuat record shift aktif dan mengaitkan kasir + cabang.

### 5.2 Shift Berjalan
1. Ringkasan real-time: total penjualan, rincian per metode, void, diskon.
2. Order/pembayaran baru otomatis masuk ke shift aktif.

### 5.3 Tutup Shift
1. Kasir menginput setoran tunai fisik.
2. Sistem menghitung rekap dan selisih.
3. Validasi: tidak ada order menggantung (sesuai kebijakan).
4. Konfirmasi penutupan → shift ditutup.

### 5.4 Rekonsiliasi
1. Selisih di bawah ambang: auto-record.
2. Selisih di atas ambang: catatan + approval manager.
3. Laporan rekap shift untuk manager/finance.

## 6. Kebutuhan Non-Fungsional

- **Offline-first:** buka/tutup shift dan rekap berfungsi tanpa internet; sync idempoten.
- **Audit:** seluruh peristiwa shift tercatat (siapa, kapan, nilai).
- **Kinerja:** perhitungan rekap shift ≤ 3 detik untuk shift dengan ratusan transaksi.
- **Konsistensi:** penutupan shift bersifat atomik (tidak setengah tercatat).

## 7. Dependensi / Integrasi

- **Order (`prd-pos-order.md`):** status order memengaruhi kelayakan tutup shift.
- **Pembayaran (`prd-pos-payment.md`):** rincian per metode untuk rekap.
- **RBAC (`prd-rbac.md`):** izin `shift.open`/`shift.close`.
- **Pelaporan (`report.sales`):** rekap shift masuk ke laporan penjualan.

## 8. Prioritas (MoSCoW)

| Kebutuhan | Prioritas |
|---|---|
| Buka shift + keterikatan transaksi | **Must** |
| Tutup shift + rekap per metode | **Must** |
| Perhitungan selisih + setoran tunai | **Must** |
| Validasi order menggantung saat tutup | **Must** |
| Tutup shift offline + sync idempoten | **Must** |
| Approval selisih di atas ambang | **Should** |
| Cetak/ekspor rekap shift | **Should** |
| Saldo awal shift | **Should** |
| Carry-over order antar shift (konfigurasi) | **Could** |
