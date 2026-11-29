# 02 — Tech Stack

## 1. Ringkasan

| Lapisan | Teknologi | Versi acuan |
|---|---|---|
| Backend | Laravel | 11.x (PHP 8.3) |
| Database | PostgreSQL | 16 |
| Frontend POS & Dashboard | React + Vite + TypeScript | React 18 |
| PWA / Offline | Service Worker + IndexedDB (Dexie.js) | — |
| Realtime | Laravel Reverb (WebSocket) / SSE | — |
| Auth | Sanctum + spatie/laravel-permission | — |
| Cache & Queue | Redis + Laravel Horizon | Redis 7 |
| Pembayaran | Gateway abstrak (QRIS/EDC/e-wallet) | — |
| Observability | Telescope (dev) + Sentry (prod) | — |

## 2. Backend — Laravel (PHP)

**Kenapa Laravel:**
- Ekosistem paling matang untuk CRUD bisnis + auth + queue + job.
- `spatie/laravel-permission` menangani RBAC teruji.
- Queue/Horizon kuat untuk outbox sync dan job reporting.
- Satu bahasa cepat develop, hiring PHP developer mudah di Indonesia.

**Paket kunci:**
- `laravel/sanctum` — token API SPA.
- `spatie/laravel-permission` — role/permission.
- `laravel/horizon` — monitor queue.
- `laravel/reverb` — WebSocket untuk KDS.
- `laravel/telescope` — debug (dev only).
- `sentry/sentry-laravel` — error tracking.

**Struktur:** modular monolith (`app/Modules/*`), bukan package terpisah.

## 3. Database — PostgreSQL

**Kenapa PostgreSQL (bukan MySQL):**
- JSONB untuk payload fleksibel (outbox, konfigurasi promo).
- `PARTITION BY` untuk tabel transaksi besar (per cabang/bulan) saat skala tumbuh.
- Constraint & transactional integrity kuat untuk stok/uang.
- Read-replica untuk reporting tanpa ganggu operasional.

**Isolasi data:** kolom `branch_id` + policy di level aplikasi (scope global), plus index komposit `(branch_id, ...)`.

## 4. Frontend — React SPA (PWA)

**Kenapa React + Vite + TypeScript:**
- SPA responsif untuk POS & dashboard.
- Vite build cepat, PWA plugin siap.
- TypeScript mengurangi bug di flow uang/stok.

**PWA / Offline:**
- `vite-plugin-pwa` (Workbox) untuk service worker & caching aset.
- **Dexie.js** untuk IndexedDB (simpler API, query).
- Sync engine kustom (outbox) — library khusus tidak perlu.

**State & data:**
- TanStack Query (React Query) untuk server state + cache.
- Zustand untuk state lokal ringan (cart, shift).

**UI:** design system sendiri (lihat `design.md`) — hindari template default; gunakan komponen dasar buatan + Tailwind.

## 5. Realtime (KDS)

- **Laravel Reverb** (WebSocket) untuk push order ke kitchen display.
- **SSE** sebagai fallback yang lebih simpel bila kebutuhan hanya satu arah (server → KDS).
- Order tetap tercatat lokal di KDS untuk toleransi offline.

## 6. Pembayaran

- **Abstraksi `PaymentGateway`** (interface) dengan adapter per provider: QRIS, EDC, e-wallet.
- Tidak menyimpan PAN kartu — tokenisasi via gateway.
- Rekonsiliasi settlement per hari (job).

## 7. Observability & Testing

- **Backend**: PHPUnit + Pest, test RBAC & sync idempotensi.
- **Frontend**: Vitest + React Testing Library + Playwright (E2E POS).
- **Monitoring**: Sentry + Laravel Telescope (dev).
- **Log**: terstruktur (JSON), termasuk trace `client_uuid` untuk audit sync.

## 8. Alur Deployment (saran)

- Backend: VPS atau managed cloud (Laravel Forge / platform as a service).
- Frontend: static hosting CDN (PWA).
- CI/CD: GitHub Actions (lint, test, build, deploy).
- Env per environment: local, staging, production.

## 9. Yang Sengaja Dihindari (YAGNI)

- **Microservices** — belum perlu di skala 20 cabang.
- **GraphQL** — REST cukup.
- **Multi-DB per cabang** — kompleksitas sync tidak sebanding.
- **Kubernetes** — satu deploy monolith cukup; naikkan ke orchestration hanya bila beban membuktikan perlu.
