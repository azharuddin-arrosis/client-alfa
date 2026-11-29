# Transfer Antar Gudang / Cabang

## 1. Tujuan

Memindahkan stok antar gudang — baik pusat ke cabang maupun antar cabang — secara terkontrol dengan siklus status yang jelas, mencatat pergerakan sebagai mutasi `transfer_out` dan `transfer_in`, serta menangani selisih saat penerimaan dan kondisi offline.

## 2. Aktor

| Aktor | Peran |
|---|---|
| Gudang (Inventory) | Membuat transfer, menyiapkan & mengirim barang, menerima barang (GRN) |
| Branch Manager | Menyetujui transfer besar/antar cabang |
| Owner / Area Manager | Menyetujui transfer lintas area bernilai besar |
| Finance | Read-only (`stock.transfer` = R) |
| Sistem | Membuat mutasi `transfer_out` / `transfer_in` |

Izin `stock.transfer` dipegang Owner, Area Manager, Branch Manager, dan Gudang; Finance read-only.

## 3. Siklus Transfer

```mermaid
flowchart LR
    A["Draft"] --> B["Dikirim (transfer_out)"] --> C["Dalam perjalanan"] --> D["Diterima / GRN (transfer_in)"]
    D --> E["Selesai"]
    B -. selisih .-> F["Catat selisih & approval"]
    A --> X["Batal"]
```

Status: `draft → sent → in_transit → received → closed` (atau `cancelled`).

| Status | Makna | Siapa |
|---|---|---|
| `draft` | Transfer dibuat, belum kirim | Gudang |
| `sent` | Barang keluar dari gudang asal (`transfer_out`) | Gudang |
| `in_transit` | Dalam perjalanan | otomatis |
| `received` | Diterima di gudang tujuan (`transfer_in`, GRN) | Gudang tujuan |
| `closed` | Selesai & rekonsiliasi | otomatis |
| `cancelled` | Dibatalkan (sebelum kirim) | Gudang/Manager |

## 4. Rincian Proses

### 4.1 Pembuatan (Draft)

- Petugas Gudang membuat transfer: pilih gudang asal, gudang tujuan, daftar item + kuantitas.
- Sistem memvalidasi stok cukup di gudang asal (stok tidak boleh negatif).
- Transfer besar atau lintas area memerlukan approval Manager/Area sebelum bisa dikirim.

### 4.2 Pengiriman (`transfer_out`)

- Saat status berubah ke `sent`, sistem membuat mutasi `transfer_out` (delta negatif) di gudang asal untuk tiap item.
- Stok gudang asal berkurang; stok gudang tujuan **belum** bertambah sampai diterima.

### 4.3 Penerimaan (`transfer_in` / GRN)

- Petugas gudang tujuan menerima barang dan mengonfirmasi kuantitas aktual.
- Sistem membuat mutasi `transfer_in` (delta positif) di gudang tujuan.
- **Selisih** (barang kurang/rusak) dicatat terpisah; di atas ambang wajib approval Manager.

### 4.4 Rekonsiliasi

- Setelah `transfer_in`, sistem membandingkan `transfer_out` vs `transfer_in`.
- Selisih menciptakan penyesuaian (`opname_adjust`/koreksi) bila melebihi ambang, atau dicatat sebagai shrinkage dalam laporan.

## 5. Jenis Transfer

| Jenis | Arah | Aturan |
|---|---|---|
| **Pusat → Cabang** | Gudang pusat → gudang cabang | Alur distribusi utama; umumnya dipicu PO/internal requisition |
| **Cabang → Cabang** | Antar gudang cabang | Perlu approval Manager/Area; bisa antar area dengan approval Area/Owner |
| **Cabang → Pusat** (retur) | Gudang cabang → pusat | Untuk retur stok berlebih; mengikuti alur transfer biasa |

```mermaid
flowchart TD
    P[Gudang Pusat] -->|distribusi| C1[Gudang Cabang A]
    P --> C2[Gudang Cabang B]
    C1 -->|transfer antar cabang| C2
    C1 -->|retur| P
```

## 6. Handling Offline

1. Transfer dibuat offline: disimpan di **IndexedDB + outbox** lokal.
2. `transfer_out` diterapkan lokal (optimistic) di gudang asal saat kirim.
3. `transfer_in` di gudang tujuan dapat dilakukan offline; keduanya disinkronkan saat online dengan `client_uuid` idempoten.
4. Konflik (mis. dua transfer menyentuh stok sama) diselesaikan **last-write-wins + `branch_sequence`**.

## 7. Aturan Bisnis

1. **Stok tidak boleh negatif** — `transfer_out` ditolak bila stok asal kurang.
2. Transfer harus melewati `draft → sent → received` sebelum stok dianggap berpindah penuh.
3. **Selisih saat terima** di atas ambang wajib approval Manager; di bawah ambang dicatat sebagai shrinkage.
4. Transfer **antar cabang** (terutama lintas area) memerlukan approval berjenjang.
5. Semua pergerakan dicatat sebagai mutasi `transfer_out`/`transfer_in` (bukan overwrite) untuk audit.
6. `transfer_in` harus merujuk `ref_id` transfer asal agar rekonsiliasi akurat.

## 8. Edge Case

| Kasus | Perilaku |
|---|---|
| Stok gudang asal kurang saat kirim | Pengiriman ditolak; draft tetap bisa diedit |
| Barang diterima kurang dari yang dikirim | Selisih dicatat; > ambang → approval; sisanya shrinkage |
| Barang diterima lebih (surplus tak terduga) | Dicatat sebagai penyesuaian (+), butuh approval bila di atas ambang |
| Transfer dibatalkan setelah `sent` | Tidak bisa dibatalkan langsung; perlu transfer balik atau koreksi |
| Transfer offline lalu sync bentrok dengan penjualan | last-write-wins + `branch_sequence`; stok tak boleh negatif tetap dijaga |
| Transfer antar area tanpa approval | Ditolak + audit (percobaan dicatat) |
| Penerimaan sebagian (parsial) | `transfer_in` parsial diizinkan; transfer tetap `in_transit` sampai sisanya diterima/ditutup |

## 9. Test Case Terkait

Lihat [`../test-case/test-transfer.md`](../test-case/test-transfer.md) untuk validasi siklus status, mutasi transfer_out/in, selisih penerimaan, approval antar cabang, dan transfer offline.
