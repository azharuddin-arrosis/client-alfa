---
name: Resto Offline Sync
description: >
  Pola offline-first & sinkronisasi untuk aplikasi restoran multi-cabang: PWA +
  IndexedDB (Dexie.js) + outbox pattern, sync idempoten (client_uuid), konflik
  last-write-wins + branch_sequence, mutasi stok berbasis delta. Muat saat
  mengerjakan sinkronisasi, offline, atau konsistensi data antar perangkat.
---

# Offline-First & Sync (Restoran Multi-Cabang)

Arsitektur lengkap: `docs/01-arsitektur.md`.

## Prinsip
1. **POS jalan penuh offline** di IndexedDB; tidak ada DB per cabang.
2. **Outbox pattern**: tiap write → record outbox lokal + terapkan lokal.
3. **Idempoten**: `client_uuid` unik per record (unique constraint di server), tolak duplikat.
4. **Konflik**: last-write-wins via `branch_sequence` + `updated_at`.
5. **Stok berbasis delta (mutasi)**, bukan overwrite absolut — agar bisa direkonsiliasi.

## Alur Sync
1. Sync engine baca antrean outbox (batch).
2. Kirim ke `POST /api/sync` (item ber-`client_uuid`).
3. Server upsert idempoten per item; balas ack per item + data master terbaru (menu/harga/promo).
4. Klien hapus item ter-ack, perbarui cache master.

## Model Outbox (IndexedDB)
`id`, `client_uuid`, `branch_id`, `entity`, `action`, `payload`, `branch_sequence`, `created_at`.

## Hal yang Wajib
- Idempotensi di jalur uang/stok (hindari potong ganda saat retry).
- Audit: tiap mutasi catat user, waktu, `client_uuid`.
- Indikator status offline + antrean sync selalu tampil (status bar operasional).
