# PRD — Stock Opname & Adjustment (Inventory)

| Field | Nilai |
|---|---|
| Kode PRD | PRD-07 |
| Domain | Inventory |
| Status | Draft |
| Versi | 1.0 |
| Tanggal | 2026-11-29 |
| Terkait | `docs/inventory/inventory.md`, `docs/rbac/rbac.md`, `docs/01-arsitektur.md` |

---

## 1. Ringkasan & Tujuan

PRD ini mendefinisikan proses **stock opname** (penghitungan fisik berkala) dan **adjustment** atas selisih antara stok sistem dan stok fisik.

**Tujuan utama:**

1. Mendeteksi selisih (shrinkage) antara stok tercatat dan stok fisik secara berkala.
2. Menyesuaikan stok sistem melalui mutasi `opname_adjust` yang teraudit.
3. Mengendalikan selisih besar melalui **approval threshold** (manager/finance).

## 2. Latar Belakang

Stok fisik sering berbeda dari stok sistem akibat kehilangan, pembulatan, pemakaian tak tercatat, atau kesalahan input. Tanpa opname berkala, selisih menumpuk dan nilai stok menjadi tidak akurat. Opname membutuhkan kontrol: selisih kecil dapat langsung disesuaikan, tetapi selisih besar harus ditinjau agar tidak menutupi kecurangan atau kesalahan sistemik.

## 3. User Story Utama

| # | Sebagai | Saya ingin | Sehingga |
|---|---|---|---|
| US-1 | Gudang | membuat sesi opname untuk gudang tertentu | penghitungan fisik terstruktur |
| US-2 | Gudang | menginput hasil hitung fisik per item | sistem menghitung selisih otomatis |
| US-3 | Sistem | otomatis menyesuaikan selisih di bawah ambang | opname rutin tidak tersendat |
| US-4 | Branch Manager | menyetujui selisih di atas ambang | selisih besar terkendali |
| US-5 | Gudang/Manager | melihat riwayat opname & shrinkage | tren kehilangan terpantau |

## 4. Acceptance Criteria

- [ ] **AC-1** — Gudang dapat membuat sesi opname yang terikat pada satu gudang dan rentang item tertentu.
- [ ] **AC-2** — Sistem menghitung selisih = kuantitas fisik diinput − kuantitas sistem per item.
- [ ] **AC-3** — Selisih di bawah ambang yang dikonfigurasi di-adjust otomatis menghasilkan mutasi `opname_adjust`.
- [ ] **AC-4** — Selisih di atas ambang **tidak** di-adjust otomatis; menunggu approval manager/finance.
- [ ] **AC-5** — Setiap adjustment menghasilkan mutasi stok bertipe `opname_adjust` (delta ±) yang tercatat dengan user, waktu, referensi opname, dan `client_uuid`.
- [ ] **AC-6** — Pembuat opname tidak dapat menyetujui selisih opname-nya sendiri (pemisahan tugas, sesuai konfigurasi).
- [ ] **AC-7** — Opname dapat dilakukan offline; hasil tersimpan di outbox dan disinkronkan idempoten saat online.
- [ ] **AC-8** — Riwayat opname lengkap tersedia: sesi, item, stok sistem, stok fisik, selisih, status approval.
- [ ] **AC-9** — Seluruh proses opname & adjustment tercatat di audit trail.

## 5. Kebutuhan Fungsional

### 5.1 Pembuatan Sesi Opname
1. Pilih gudang + cakupan item (semua/kategori/item tertentu).
2. Buat sesi opname dengan status draft.

### 5.2 Input Hasil Hitung
1. Input kuantitas fisik per item.
2. Sistem menampilkan stok sistem dan menghitung selisih.

### 5.3 Adjustment
1. Selisih ≤ ambang → auto-adjust (mutasi `opname_adjust`).
2. Selisih > ambang → status "menunggu approval" → manager/finance menyetujui/menolak.
3. Opsi pembekuan (freeze) stok gudang selama opname berlangsung (konfigurasi).

### 5.4 Pelaporan
1. Laporan opname: selisih total, shrinkage, rincian item.

## 6. Kebutuhan Non-Fungsional

- **Audit:** setiap adjustment terekam lengkap (siapa, kapan, delta, referensi).
- **Offline-first:** opname offline + sync idempoten.
- **Konsistensi:** mutasi delta (bukan overwrite) agar dapat direkonsiliasi.
- **Keamanan:** pemisahan tugas pembuat vs approver.

## 7. Dependensi / Integrasi

- **Inventory (stok & mutasi):** mutasi `opname_adjust`.
- **RBAC (`prd-rbac.md`):** izin `stock.opname`, `stock.adjust`, approval selisih.
- **Pelaporan (`report.inventory`):** laporan shrinkage.

## 8. Prioritas (MoSCoW)

| Kebutuhan | Prioritas |
|---|---|
| Sesi opname per gudang | **Must** |
| Input hasil hitung + hitung selisih | **Must** |
| Auto-adjust selisih ≤ ambang | **Must** |
| Approval selisih > ambang | **Must** |
| Mutasi `opname_adjust` + audit | **Must** |
| Opname offline + sync idempoten | **Must** |
| Pemisahan tugas pembuat vs approver | **Should** |
| Freeze stok selama opname | **Should** |
| Laporan shrinkage | **Should** |
| Opname terjadwal otomatis | **Could** |
