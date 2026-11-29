# PRD — Transfer Antar Gudang / Cabang (Inventory)

| Field | Nilai |
|---|---|
| Kode PRD | PRD-08 |
| Domain | Inventory |
| Status | Draft |
| Versi | 1.0 |
| Tanggal | 2026-11-29 |
| Terkait | `docs/inventory/inventory.md`, `docs/rbac/rbac.md`, `docs/01-arsitektur.md` |

---

## 1. Ringkasan & Tujuan

PRD ini mendefinisikan proses **transfer stok** antar gudang/cabang, dari pembuatan dokumen transfer hingga penerimaan (GRN) oleh gudang tujuan.

**Tujuan utama:**

1. Memindahkan stok antar gudang (pusat → cabang, cabang → cabang sesuai kebijakan) secara terkendali.
2. Menjamin stok hanya berpindah setelah dokumen diterima (status `diterima`), bukan saat dibuat.
3. Mencatat perpindahan sebagai pasangan mutasi `transfer_out` (sumber) dan `transfer_in` (tujuan) yang teraudit.

## 2. Latar Belakang

Gudang pusat berperan sebagai hub distribusi ke cabang, dan adakalanya cabang saling meminjamkan stok. Perpindahan stok harus melewati status berjenjang (draft → dikirim → diterima) agar tidak ada stok yang "hilang" di tengah jalan. Pasangan mutasi keluar/masuk memastikan nilai stok tetap seimbang di kedua sisi dan dapat direkonsiliasi.

## 3. User Story Utama

| # | Sebagai | Saya ingin | Sehingga |
|---|---|---|---|
| US-1 | Gudang | membuat dokumen transfer dari gudang asal ke tujuan | permintaan perpindahan terdokumentasi |
| US-2 | Gudang | menandai transfer sebagai "dikirim" | barang keluar tercatat dari gudang asal |
| US-3 | Gudang tujuan | menerima barang dan mencatat GRN | stok masuk ke gudang tujuan |
| US-4 | Branch Manager | menyetujui transfer bernilai besar | perpindahan antar cabang terkendali |
| US-5 | Gudang/Manager | melihat status transfer | posisi barang dalam perjalanan terpantau |

## 4. Acceptance Criteria

- [ ] **AC-1** — Transfer memiliki status berjenjang: `draft → sent (dikirim) → received (diterima)`.
- [ ] **AC-2** — Stok **tidak** berpindah saat draft/dikirim; stok berpindah hanya setelah diterima (GRN).
- [ ] **AC-3** — Saat diterima, sistem menghasilkan mutasi `transfer_out` (delta −) di gudang asal dan `transfer_in` (delta +) di gudang tujuan.
- [ ] **AC-4** — Kuantitas diterima dapat berbeda dari dikirim (shortage/kelebihan) dan selisihnya tercatat.
- [ ] **AC-5** — Transfer bernilai di atas ambang memerlukan approval (area/owner sesuai nilai).
- [ ] **AC-6** — Transfer tidak dapat dibuat antar gudang yang sama; tujuan harus berbeda.
- [ ] **AC-7** — Transfer offline tersimpan di outbox dan disinkronkan idempoten saat online (mutasi tidak dobel).
- [ ] **AC-8** — Stok sumber dicek agar tidak negatif; konfigurasi backorder dapat menimpanya.
- [ ] **AC-9** — Seluruh proses transfer tercatat di audit trail (pembuat, pengirim, penerima, waktu, qty).

## 5. Kebutuhan Fungsional

### 5.1 Pembuatan Transfer
1. Pilih gudang asal + gudang tujuan + item + qty.
2. Validasi tujuan ≠ asal; validasi stok sumber cukup.

### 5.2 Pengiriman
1. Ubah status draft → sent.
2. Stok masih di gudang asal (belum berpindah).

### 5.3 Penerimaan (GRN)
1. Gudang tujuan mencatat qty diterima.
2. Sistem memicu `transfer_out` + `transfer_in` dan mengubah status → received.
3. Selisih qty dicatat (shortage/kelebihan).

### 5.4 Approval
1. Ambang nilai transfer → approval area/owner.

## 6. Kebutuhan Non-Fungsional

- **Konsistensi:** stok berpindah atomik (out + in) dan seimbang.
- **Offline-first:** transfer & penerimaan offline + sync idempoten.
- **Audit:** seluruh perpindahan tercatat.
- **Keamanan:** validasi stok tidak negatif.

## 7. Dependensi / Integrasi

- **Inventory (stok & mutasi):** mutasi `transfer_out`/`transfer_in`.
- **RBAC (`prd-rbac.md`):** izin `stock.transfer`, approval nilai besar.
- **Purchase (`prd-inventory-purchase.md`):** pola GRN yang serupa.

## 8. Prioritas (MoSCoW)

| Kebutuhan | Prioritas |
|---|---|
| Pembuatan transfer (asal → tujuan) | **Must** |
| Status draft → sent → received | **Must** |
| GRN penerimaan + mutasi out/in | **Must** |
| Validasi stok tidak negatif | **Must** |
| Transfer offline + sync idempoten | **Must** |
| Approval transfer bernilai besar | **Should** |
| Pencatatan selisih qty (shortage/kelebihan) | **Should** |
| Transfer cabang → cabang langsung (konfigurasi) | **Could** |
