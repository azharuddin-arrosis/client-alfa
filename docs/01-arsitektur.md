# 01 — Arsitektur Sistem

## 1. Prinsip Desain

1. **Sederhana dulu, skalabel kemudian.** Modular monolith, bukan microservices (20 cabang belum butuh).
2. **Operasional tak boleh berhenti.** Offline-first di klien, bukan DB per cabang.
3. **Isolasi data per cabang** lewat `branch_id`, bukan database terpisah.
4. **Idempotensi** sebagai fondasi sinkronisasi (aman re-sync).

## 2. Gambaran Arsitektur

```mermaid
flowchart TB
    subgraph Client["Cabang (20+)"]
        POS["POS React SPA (PWA)<br/>Service Worker + IndexedDB"]
        KDS["Kitchen Display (SPA)"]
        SCAN["Pelanggan QR (Web)"]
    end

    subgraph Server["Backend Terpusat"]
        WEB["Laravel API<br/>(Modular Monolith)"]
        AUTH["Auth & RBAC"]
        INV["Inventory"]
        POSSVC["POS"]
        PURCH["Purchase"]
        FIN["Finance"]
        REP["Reporting"]
        SYNC["Sync Engine (Outbox)"]
        QUEUE[("Redis + Queue")]
    end

    DB[("PostgreSQL<br/>branch_id scoped")]

    POS -->|"offline: IndexedDB<br/>online: sync outbox"| WEB
    KDS -->|"WebSocket / SSE"| WEB
    SCAN -->|"HTTPS"| WEB
    WEB --> AUTH & INV & POSSVC & PURCH & FIN & REP & SYNC
    SYNC --> DB
    WEB --> DB
    WEB --> QUEUE
```

## 3. Keputusan Arsitektur Utama

### 3.1 Satu Database Terpusat
- PostgreSQL tunggal. Setiap baris bisnis memuat `branch_id`.
- **Middleware scope** menyuntik `branch_id` ke semua query berdasarkan token user — cegah akses silang.
- Alasan: sederhana, satu sumber kebenaran, laporan agregat mudah, backup terpusat.
- Bukan DB per cabang: menghindari kompleksitas sinkronisasi multi-master.

### 3.2 Modular Monolith Laravel
Satu aplikasi Laravel, modul terpisah per domain:
```
app/Modules/
├── Auth/
├── Rbac/
├── Inventory/
├── Pos/
├── Purchase/
├── Finance/
└── Reporting/
```
- Modul dibatasi dependency-nya (POS → Inventory untuk stok; tidak sebaliknya).
- Mudah dipecah jadi service terpisah di kemudian hari bila perlu.

### 3.3 Offline-First (PWA + IndexedDB + Sync Queue)

```mermaid
sequenceDiagram
    participant POS as POS (IndexedDB)
    participant SW as Sync Engine
    participant API as Laravel API
    participant DB as PostgreSQL

    POS->>POS: tulis transaksi ke IndexedDB + outbox
    Note over POS: tetap jalan tanpa internet
    loop saat online
        SW->>API: kirim item outbox (batch)
        API->>DB: apply idempoten (UUID client)
        API-->>SW: ack
        SW->>POS: hapus item outbox
    end
```

- **Outbox pattern**: tiap write menyimpan record ke `outbox` lokal (IndexedDB) sebelum/bersamaan ditulis lokal.
- **Idempotensi**: tiap record punya `client_uuid`. Server menolak duplikat (unique constraint).
- **Konflik**: `last-write-wins` berdasarkan `branch_sequence` + timestamp.
- **Read**: master data (menu, harga, produk) di-cache lokal, refresh saat online.

### 3.4 Autentikasi & RBAC
- **Sanctum** untuk token SPA; **spatie/laravel-permission** untuk role/permission.
- **Cakupan data (data-level)**: user punya `branch_id` (atau banyak untuk area/owner). Middleware memvalidasi akses.
- **Offline auth**: token + profil di-cache; validasi ulang saat reconnect.

### 3.5 Realtime (KDS)
- WebSocket (Laravel Reverb) atau SSE untuk push order ke kitchen display.
- Offline KDS: antrean lokal + re-fetch saat online.

## 4. Sinkronisasi — Detail

### 4.1 Model Data Outbox (lokal, IndexedDB)
| Field | Keterangan |
|---|---|
| `id` | auto-increment lokal |
| `client_uuid` | UUID dihasilkan klien |
| `branch_id` | cabang asal |
| `entity` | tipe (order, payment, stock_opname, ...) |
| `action` | create/update/delete |
| `payload` | JSON data |
| `branch_sequence` | nomor urut per cabang |
| `created_at` | timestamp lokal |

### 4.2 Proses Sync
1. Sync engine membaca antrean outbox.
2. Kirim batch ke endpoint `/api/sync` dengan `client_uuid` tiap item.
3. Server apply per item secara idempoten (upsert by `client_uuid`).
4. Server balas dengan ack per item + data master terbaru (menu, harga, promo).
5. Klien hapus item yang ter-ack, perbarui cache master.

### 4.3 Aturan Konflik
- Skalar (stok, harga): **last-write-wins** via `branch_sequence` + `updated_at`.
- Operasi stok: pakai **event sourcing ringan** (mutasi +delta) agar jumlah bisa di-rekonsiliasi, bukan overwrite absolut — penting untuk stok yang dikonsumsi offline di banyak device.

## 5. Keamanan

- **Data isolation**: setiap query melewati scope `branch_id` otomatis.
- **RBAC**: permission granular + cakupan data.
- **Audit trail**: log semua perubahan stok, uang, dan approval.
- **Rate limit** & **throttle** pada endpoint publik (QR, login).
- **Encryption** data sensitif (kartu → tokenize via gateway, tidak simpan PAN).

## 6. Deployment

- **Backend**: satu deployment (Laravel) di VPS/cloud + database terpusat.
- **Frontend POS**: PWA dihosting, diakses perangkat cabang (tablet/PC) via browser; service worker memberi offline.
- **Skala**: horizontal scale backend bila beban naik; database read-replica untuk reporting.
