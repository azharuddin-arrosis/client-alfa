# Offline-First (PWA + IndexedDB + Outbox)

Dokumen ini menjelaskan fondasi offline-first untuk aplikasi POS: penyimpanan lokal,
antrean tulis (outbox), sinkronisasi, service worker, dan cara menyambungkannya ke halaman POS.

## 1. Arsitektur

```
UI (POS) ──write──▶ outbox (IndexedDB `resto-offline`/`outbox`)
                        │
                        │ flushOutbox(send) — berurutan, 15 detik / event `online`
                        ▼
                 POST /api/orders, POST /api/orders/{id}/payments
                        │ ack
                        ▼
                 entri dihapus dari outbox  ──▶ cache master (menu/harga/promo) diperbarui
```

Prinsip:

1. **Tulis lokal dulu.** Setiap mutasi (order, pembayaran, dsb.) ditulis ke IndexedDB
   sebelum menyentuh jaringan. UI langsung optimistis.
2. **Satu sumber idempotensi.** Setiap entri punya `client_uuid` (`crypto.randomUUID()`)
   yang dikirim ke server. Server melakukan upsert berdasarkan `client_uuid`, jadi
   pengiriman ulang tidak pernah menggandakan transaksi.
3. **Urutan terjaga.** `flushOutbox` mengirim sesuai `created_at`; bila satu entri gagal,
   proses berhenti agar pembayaran tidak mendahului order-nya.
4. **Cache master terpisah.** Data menu/harga/promo disimpan di store `catalog` dengan
   `putCache(key, value)`; UI boleh membaca `getCache` saat offline.

### Object store (db `resto-offline`, versi 1)

| Store     | keyPath       | Isi                                             |
| --------- | ------------- | ----------------------------------------------- |
| `outbox`  | `client_uuid` | Antrean mutasi yang belum di-ack server         |
| `catalog` | `key`         | Cache data master (`{ key, value }`)            |
| `queues`  | `key`         | Meta antrean lain (mis. antrean cetak/KDS)      |

### Modul & API publik

| File                            | Ekspor                                                                                                 |
| ------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `src/lib/offline/db.ts`         | `openOfflineDb`, `putOutbox`, `listOutbox`, `deleteOutbox`, `countOutbox`, `putCache`, `getCache`       |
| `src/lib/offline/outbox.ts`     | tipe `OutboxEntry`, `OutboxType`, `FlushResult`, `enqueue`, `flushOutbox`, `pendingCount`, `clearFailed` |
| `src/lib/offline/sync.ts`       | `createSyncEngine({ send, onStatus, intervalMs })` → `{ start, stop, trigger, getStatus }`, tipe `SyncStatus` |
| `src/lib/offline/register-sw.ts`| `registerServiceWorker`, `unregisterServiceWorker`                                                      |
| `src/hooks/useConnectionStatus.ts` | `useConnectionStatus()` → `{ online, pending, refresh }`                                            |
| `src/components/SyncBadge.tsx`  | `<SyncBadge online pending syncing onTrigger />`                                                        |
| `src/pages/admin/SyncPage.tsx`  | Halaman diagnostik antrean (perlu didaftarkan di router admin)                                          |

## 2. Idempotensi `client_uuid`

- `enqueue()` membuat UUID v4 dan menyimpannya bersama payload.
- Saat flush, `client_uuid` **wajib** ikut di body request. Server memakai unique
  constraint / `firstOrCreate` pada `client_uuid`.
- Bila respons hilang di tengah jalan (timeout setelah server menyimpan), entri tetap di
  outbox dan akan dikirim ulang. Server mengenali `client_uuid` yang sama dan mengembalikan
  data yang sudah ada — aman.
- Untuk pembayaran, `client_uuid` pembayaran berbeda dari order; keduanya dirangkai lewat
  `order_id` yang diperoleh dari ack order.

## 3. Strategi konflik

- **Skalar (stok, harga, status meja):** *last-write-wins* berdasarkan
  `branch_sequence` + `updated_at`. Klien menyertakan `branch_sequence` terakhir yang
  diketahuinya; server menolak/menimpa sesuai urutan tertinggi.
- **Entitas baru (order, payment, shift):** tidak ada konflik karena id unik
  (`client_uuid`) — bersifat *append-only*.
- **Stok:** mutasi dikirim sebagai **delta** (bukan nilai absolut) agar penjumlahan dua
  perangkat tetap benar; rekonsiliasi dilakukan server, dan hasil akhirnya di-cache ulang
  ke `catalog`.
- Perangkat yang kalah cepat akan menerima data master terbaru pada respons sync, lalu
  cache lokal diperbarui — UI membaca ulang dari TanStack Query.

## 4. Service worker

- `public/sw.js` (cache `resto-v1`):
  - precache app shell `/` dan `/index.html` pada `install`;
  - `GET` same-origin → cache-first (aset build) + update cache di latar belakang;
  - `/api/*` dan `/sanctum/*` → network-first, tidak di-cache (offline ditangani outbox);
  - navigasi offline → fallback ke `/index.html` agar SPA tetap boot;
  - `activate` menghapus cache versi lama.
- Registrasi hanya di production via `registerServiceWorker()` (`import.meta.env.PROD`).
  Dev server tetap memakai HMR Vite tanpa SW agar tidak ada cache "hantu".

## 5. Menyambungkan ke POS (contoh, belum diimplementasikan)

PosPage saat ini memanggil `api.pos.createOrder` langsung. Pola yang disarankan:

```tsx
// src/pages/pos/PosPage.tsx — contoh integrasi (JANGAN ubah manual tanpa koordinasi)
import { enqueue, flushOutbox } from '../../lib/offline/outbox'
import type { OutboxEntry } from '../../lib/offline/outbox'
import { api } from '../../lib/api'

// Pengirim entri: dipakai sync engine & tombol manual.
async function sendEntry(entry: OutboxEntry) {
  if (entry.type === 'order') {
    await api.pos.createOrder({ ...(entry.payload as object), client_uuid: entry.client_uuid })
    return
  }
  const payload = entry.payload as { order_id?: number }
  if (typeof payload.order_id !== 'number') throw new Error('order_id belum tersedia')
  await api.pos.payOrder(payload.order_id, { ...payload, client_uuid: entry.client_uuid })
}

// Saat membuat order dari POS:
async function submitOrder(body: CreateOrderBody) {
  if (navigator.onLine) {
    try {
      return await api.pos.createOrder(body)
    } catch {
      // Jaringan putus di tengah request: jatuh ke jalur offline, aman karena client_uuid.
    }
  }
  const entry = await enqueue('order', body)
  // Order lokal tetap tampil di layar; status "Menunggu sinkron".
  return { offline: true, client_uuid: entry.client_uuid }
}

// Sekali di root POS: jalankan sync engine + badge.
useEffect(() => {
  const engine = createSyncEngine({ send: sendEntry, onStatus: setSyncStatus })
  engine.start()
  return () => engine.stop()
}, [])
```

Catatan integrasi:

- Body order **harus** menyertakan `client_uuid` yang sama dengan entri outbox; server
  memakai kunci ini untuk idempotensi.
- Pembayaran offline sebaiknya ditahan sampai order mendapat `order_id` dari server; simpan
  `client_uuid` order di payload pembayaran untuk korelasi.
- Tampilkan `SyncBadge` di status bar POS (mode operasional) dengan `useConnectionStatus()`.
- Daftarkan `SyncPage` di router admin (mis. `/admin/sync`) pada menu diagnostik — file
  router tidak diubah di pekerjaan ini.
