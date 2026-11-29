# Shift — Shift & Tutup Kasir

## 1. Tujuan

Mendokumentasikan siklus hidup shift kasir: pembukaan shift dengan saldo awal, pencatatan transaksi selama shift, penutupan shift dengan perhitungan total per metode pembayaran, setoran tunai, selisih (kurang/lebih), void, diskon, dan jumlah order, serta approval selisih, laporan shift, penanganan offline, dan re-open shift. Dokumen ini menjadi acuan implementasi dan pengujian.

## 2. Aktor

| Aktor | Peran |
|---|---|
| **Kasir** | Membuka shift, bertransaksi, menghitung setoran, menutup shift, mencatat selisih. |
| **Branch Manager** | Menyetujui selisih di atas ambang, memvalidasi laporan shift, re-open shift. |
| **Finance / Accounting** | Rekonsiliasi lintas shift/cabang, approval selisih besar, laporan keuangan. |
| **Owner / Area Manager** | Memantau laporan shift lintas cabang (read). |

## 3. Siklus Hidup Shift

```mermaid
stateDiagram-v2
    [*] --> OPEN : kasir buka shift (saldo awal)
    OPEN --> ACTIVE : transaksi berjalan
    ACTIVE --> CLOSING : kasir mulai tutup shift
    CLOSING --> CLOSED : hitung total & setor, catat selisih
    CLOSED --> REOPENED : manager re-open (koreksi)
    REOPENED --> ACTIVE : transaksi lanjut
    CLOSED --> [*]
```

## 4. Buka Shift (Saldo Awal)

```mermaid
sequenceDiagram
    participant K as Kasir
    participant S as Sistem
    participant DB as PostgreSQL / Lokal

    K->>S: buka shift
    S->>S: validasi tidak ada shift aktif (kasir/cabang)
    S->>S: buat shift + nomor urut harian
    K->>S: input saldo awal (uang tunai di laci)
    S->>DB: simpan shift (branch_id, kasir, saldo awal, waktu buka)
    DB-->>S: shift OPEN
    S-->>K: status shift aktif tampil di POS
```

- **Saldo awal**: pecahan uang tunai yang tersedia di laci saat buka (untuk kembalian); disimpan sebagai `opening_balance`.
- **Satu shift aktif per kasir/perangkat**: sistem menolak membuka shift baru bila masih ada shift `OPEN` yang belum ditutup pada perangkat/kasir yang sama.
- **Identitas shift**: `branch_id`, `user_id` (kasir), `opened_at`, nomor urut harian per cabang.

## 5. Transaksi Selama Shift

- Setiap **order wajib terikat shift aktif** di cabang; order tanpa shift aktif ditolak.
- Semua pembayaran (`payment`), void, dan diskon selama shift dicatat dengan `shift_id`.
- Sistem mengakumulasi secara real-time: total per metode, jumlah order, total diskon, jumlah void — tersedia di ringkasan shift.

```mermaid
flowchart LR
    O[Order] -->|"terikat shift_id"| S[Shift aktif]
    S --> P[Payment per metode]
    S --> V[Void + alasan]
    S --> D[Diskon]
    S --> N[Jumlah order]
```

## 6. Tutup Shift

### 6.1 Alur

```mermaid
sequenceDiagram
    participant K as Kasir
    participant S as Sistem
    participant M as Manager

    K->>S: mulai tutup shift
    S->>S: kunci transaksi baru (CLOSING)
    S->>S: hitung total per metode (tunai/QRIS/EDC/e-wallet)
    S->>S: hitung jumlah order, void, diskon
    S->>S: hitung ekspektasi tunai (saldo awal + tunai - kembalian + void tunai)
    K->>S: input setoran tunai aktual
    S->>S: hitung selisih = aktual - ekspektasi
    S-->>K: ringkasan + selisih (lebih/kurang)
    alt selisih dalam batas
        K->>S: konfirmasi tutup
        S->>S: status CLOSED
    else selisih melebihi ambang
        K->>S: kirim approval
        S->>M: notifikasi approval selisih
        M->>S: approve / koreksi
        S->>S: status CLOSED
    end
```

### 6.2 Komponen Perhitungan

| Komponen | Keterangan |
|---|---|
| **Total per metode** | Penjumlahan `payment` per metode dalam shift (tunai, QRIS, EDC, e-wallet). |
| **Setoran tunai** | Jumlah tunai aktual yang diserahkan kasir. |
| **Ekspektasi tunai** | `saldo_awal + total_tunai − kembalian − void_tunai` (disesuaikan kebijakan). |
| **Selisih** | `setoran_tunai − ekspektasi_tunai`; positif = lebih, negatif = kurang. |
| **Void** | Jumlah & nilai order yang di-void dalam shift (hanya shift berjalan). |
| **Diskon** | Total nilai diskon (item + order) dalam shift. |
| **Jumlah order** | Banyaknya order yang mencapai `PAID`/`CLOSED` dalam shift. |

## 7. Selisih & Approval

- **Selisih kurang/lebih** dicatat dengan alasan (mis. "salah kembalian", "uang sobek").
- **Ambang selisih**: selisih di bawah ambang konfigurasi dapat dikonfirmasi kasir langsung; di atas ambang wajib **approval manager**.
- **Selisih besar** (di atas ambang manager) wajib approval **Finance** (`reconcile.approve`).
- Selisih tidak boleh dihapus; hanya dapat dikoreksi lewat approval + audit.

```mermaid
flowchart TB
    S[Selisih] --> A{Di bawah ambang?}
    A -- Ya --> K[Kasir konfirmasi]
    A -- Tidak --> M{Di bawah ambang manager?}
    M -- Ya --> BM[Approval Branch Manager]
    M -- Tidak --> F[Approval Finance]
    K --> C[Shift CLOSED + audit]
    BM --> C
    F --> C
```

## 8. Laporan Shift

Laporan shift berisi:

- Rincian buka/tutup: kasir, cabang, waktu, saldo awal, saldo akhir.
- Total penjualan dan rincian **per metode pembayaran**.
- Jumlah order, nilai void (dengan daftar alasan), total diskon.
- Selisih tunai (lebih/kurang) + status approval.
- Dapat dicetak/disimpan sebagai arsip audit.

Laporan dapat dilihat oleh kasir (shift-nya sendiri), Branch Manager (cabang), Area Manager (area), dan Finance/Owner (semua, read).

## 9. Penanganan Offline

Shift tetap berjalan penuh saat offline:

1. **Buka shift offline**: shift dibuat dan disimpan di IndexedDB + outbox dengan `client_uuid`; tetap valid tanpa internet.
2. **Transaksi offline**: order + pembayaran ditulis lokal dan terikat `shift_id` lokal; akumulasi total per metode dihitung lokal.
3. **Tutup shift offline**: perhitungan total, setoran, dan selisih dilakukan lokal; shift ditandai `CLOSED` secara lokal.
4. **Sync saat online**: shift + seluruh transaksinya dikirim via outbox secara idempoten; server menerapkan per `client_uuid`, lalu ack. Data master (jika ada perubahan) diperbarui.
5. **Konflik**: nilai shift diselesaikan last-write-wins via `branch_sequence` + timestamp.

## 10. Re-Open Shift

- **Re-open** hanya oleh Branch Manager (atau Finance) dan hanya untuk shift yang sudah `CLOSED` dalam periode yang diizinkan.
- Digunakan untuk koreksi: menambah order/void/pembayaran yang terlewat, atau memperbaiki setoran/selisih.
- Re-open dicatat dalam audit (siapa, kapan, alasan); shift kembali ke `ACTIVE` lalu ditutup ulang.
- Re-open tidak mengubah transaksi yang sudah tersinkron; hanya menambah koreksi dengan jejak audit.

## 11. Aturan Bisnis

1. **Order selalu terikat shift aktif**; transaksi tanpa shift aktif ditolak.
2. **Void hanya order shift berjalan**; wajib alasan + audit.
3. **Diskon kasir dibatasi nilai maksimum**; di atas batas wajib approval manager.
4. **Total split payment = tagihan**; rekonsiliasi per metode di tutup shift.
5. **Selisih** di atas ambang wajib approval (manager/finance); tidak boleh dihapus diam-diam.
6. **Satu shift aktif** per kasir/perangkat dalam satu waktu.
7. **Re-open** hanya manager/finance + periode terbatas + audit.

## 12. Edge Case

| Kasus | Perilaku |
|---|---|
| Tutup shift saat masih ada order `DRAFT`/`SENT_TO_KITCHEN` | Order terbuka ditahan atau dipindah ke shift berikutnya; kasir diminta selesaikan/void dulu. |
| QRIS `PENDING` saat tutup shift | Tidak dihitung pendapatan; dipindah ke shift berikutnya atau di-void dengan alasan. |
| Shift berjalan melewati tengah malam | Tetap satu shift sampai ditutup; tanggal tutup dicatat sesuai waktu tutup. |
| Kasir lupa tutup shift lalu login perangkat lain | Shift lama masih `OPEN`; sistem meminta tutup shift lama sebelum buka baru (atau re-open aturan khusus). |
| Selisih tunai besar tanpa alasan jelas | Wajib approval finance; masuk daftar audit untuk investigasi. |
| Re-open shift yang sudah tersinkron | Hanya koreksi tambahan + audit; data lama tidak di-overwrite tanpa jejak. |
| Perangkat mati saat tutup shift | Data tersimpan lokal; saat hidup, selesaikan tutup dan sync idempoten. |

## 13. Test Case Terkait

- [`../test-case/test-shift.md`](../test-case/test-shift.md) — buka/tutup shift, perhitungan per metode, selisih, re-open, offline.
- [`../test-case/test-payment-tax.md`](../test-case/test-payment-tax.md) — rekonsiliasi per metode saat tutup shift.
- [`../test-case/test-pos.md`](../test-case/test-pos.md) — keterikatan order dengan shift.
