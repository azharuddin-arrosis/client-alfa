# PRD — Waste / Spoilage (Inventory)

| Field | Nilai |
|---|---|
| Kode PRD | PRD-09 |
| Domain | Inventory |
| Status | Draft |
| Versi | 1.0 |
| Tanggal | 2026-11-29 |
| Terkait | `docs/inventory/inventory.md`, `docs/rbac/rbac.md`, `docs/01-arsitektur.md` |

---

## 1. Ringkasan & Tujuan

PRD ini mendefinisikan pencatatan **waste/spoilage** (bahan rusak, kedaluwarsa, atau tidak layak pakai) sehingga pengurangan stok tercatat jelas dan teraudit.

**Tujuan utama:**

1. Mencatat pengurangan stok akibat bahan rusak/kedaluwarsa melalui mutasi `waste_out`.
2. Mewajibkan alasan dan (opsional) bukti foto untuk akuntabilitas.
3. Mengendalikan waste bernilai besar melalui approval manager.

## 2. Latar Belakang

Bahan makanan rentan rusak dan kedaluwarsa. Tanpa pencatatan waste yang disiplin, stok sistem dan stok fisik akan terus menyimpang dan biaya yang hilang tidak terlihat. Waste yang dicatat dengan alasan membantu manajemen mengenali pola kerusakan (misal bahan tertentu sering kedaluwarsa) untuk perbaikan pembelian dan penyimpanan.

## 3. User Story Utama

| # | Sebagai | Saya ingin | Sehingga |
|---|---|---|---|
| US-1 | Gudang | mencatat waste bahan dengan alasan (rusak/kedaluwarsa) | pengurangan stok terdokumentasi |
| US-2 | Gudang | melampirkan foto (opsional) sebagai bukti | akuntabilitas meningkat |
| US-3 | Branch Manager | menyetujui waste bernilai besar | waste signifikan terkendali |
| US-4 | Gudang/Manager | melihat laporan waste per periode | pola kerusakan terpantau |

## 4. Acceptance Criteria

- [ ] **AC-1** — Pencatatan waste wajib menyertakan alasan (rusak/kedaluwarsa/lainnya); tanpa alasan tidak dapat disimpan.
- [ ] **AC-2** — Waste menghasilkan mutasi stok `waste_out` (delta −) pada gudang yang dipilih.
- [ ] **AC-3** — Kuantitas waste tidak melebihi stok tersedia (validasi stok tidak negatif).
- [ ] **AC-4** — Foto bukti dapat dilampirkan (opsional) dan tersimpan bersama record waste.
- [ ] **AC-5** — Waste bernilai di atas ambang memerlukan approval manager.
- [ ] **AC-6** — Waste offline tersimpan di outbox dan disinkronkan idempoten saat online.
- [ ] **AC-7** — Setiap waste tercatat di audit trail (user, waktu, item, qty, alasan, referensi).
- [ ] **AC-8** — Laporan waste tersedia (total nilai waste, rincian item & alasan).

## 5. Kebutuhan Fungsional

### 5.1 Pencatatan Waste
1. Pilih gudang + item + qty + alasan (rusak/kedaluwarsa/lainnya).
2. Lampirkan foto (opsional).
3. Validasi qty ≤ stok tersedia.

### 5.2 Approval
1. Waste bernilai di atas ambang → approval manager.

### 5.3 Pelaporan
1. Laporan waste per periode (nilai, item, alasan).

## 6. Kebutuhan Non-Fungsional

- **Audit:** setiap waste tercatat lengkap.
- **Offline-first:** pencatatan waste offline + sync idempoten.
- **Konsistensi:** mutasi delta `waste_out`, stok tidak negatif.

## 7. Dependensi / Integrasi

- **Inventory (stok & mutasi):** mutasi `waste_out`.
- **RBAC (`prd-rbac.md`):** izin `stock.waste`, approval nilai besar.
- **Pelaporan (`report.inventory`):** laporan waste.

## 8. Prioritas (MoSCoW)

| Kebutuhan | Prioritas |
|---|---|
| Pencatatan waste + alasan wajib | **Must** |
| Mutasi `waste_out` + validasi stok | **Must** |
| Waste offline + sync idempoten | **Must** |
| Lampiran foto (opsional) | **Should** |
| Approval waste bernilai besar | **Should** |
| Laporan waste per periode | **Should** |
| Kategori alasan waste kustom | **Could** |
