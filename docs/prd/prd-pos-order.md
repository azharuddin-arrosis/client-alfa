# PRD — Pembuatan & Alur Order POS (Semua Layanan)

| Field | Nilai |
|---|---|
| Kode PRD | PRD-03 |
| Domain | POS |
| Status | Draft |
| Versi | 1.0 |
| Tanggal | 2026-11-29 |
| Terkait | `docs/pos/pos.md`, `docs/01-arsitektur.md`, `docs/rbac/rbac.md` |

---

## 1. Ringkasan & Tujuan

PRD ini mendefinisikan pembuatan pesanan dan alur status order untuk seluruh model layanan: **Dine-in (full service)**, **Takeaway / Self-Order QR**, **Delivery / online order**, dan **Drive-thru / QSR**.

**Tujuan utama:**

1. Memungkinkan pembuatan order untuk keempat model layanan dengan konteks yang tepat (meja, pelanggan, agregator, antrean).
2. Mendefinisikan mesin status order yang jelas dari `DRAFT` hingga `CLOSED`/`VOID`.
3. Menghubungkan order ke KDS (kitchen display) secara realtime.
4. Memastikan order tetap dapat dibuat dan diproses penuh secara **offline**.

## 2. Latar Belakang

Setiap model layanan memiliki kebutuhan alur berbeda: dine-in bergantung pada meja dan waiter, QR memungkinkan pelanggan memesan sendiri, delivery bergantung pada agregator, dan drive-thru menuntut kecepatan tinggi. Meski demikian, semuanya harus bermuara pada satu mesin status order yang seragam agar pembayaran, pemotongan stok, dan pelaporan berjalan konsisten. KDS menjadi simpul penting yang menghubungkan dapur dengan pesanan yang masuk.

## 3. User Story Utama

| # | Sebagai | Saya ingin | Sehingga |
|---|---|---|---|
| US-1 | Waiter | membuat order dine-in untuk sebuah meja dan mengirimnya ke dapur | dapur langsung menerima pesanan |
| US-2 | Pelanggan | memindai QR meja dan memesan sendiri | pesanan tercatat tanpa antrean kasir |
| US-3 | Kasir | membuat order takeaway/drive-thru dengan cepat | antrean cepat tertangani |
| US-4 | Kasir | menerima order delivery dari agregator/internal | pesanan delivery masuk ke alur dapur |
| US-5 | Kitchen | melihat antrean dan menandai order selesai (READY) | waiter/kasir tahu kapan menyajikan |
| US-6 | Kasir/Manager | membatalkan (void) order dengan alasan | pembatalan terkontrol dan teraudit |
| US-7 | Waiter | membagi (split) bill per meja | tagihan dapat dipisah per tamu |

## 4. Acceptance Criteria

- [ ] **AC-1** — Kasir/Waiter dapat membuat order untuk keempat layanan dan memilih konteks yang sesuai (meja untuk dine-in, pelanggan untuk QR/takeaway, agregator untuk delivery, antrean untuk drive-thru).
- [ ] **AC-2** — Order yang dibuat offline tersimpan di IndexedDB + outbox dan tetap dapat diproses hingga selesai tanpa koneksi internet.
- [ ] **AC-3** — Setiap order memiliki status valid sesuai mesin status `DRAFT → SENT_TO_KITCHEN → IN_PROGRESS → READY → SERVED/DELIVERED → PAID → CLOSED`, dengan cabang `VOID` yang mensyaratkan izin dan alasan.
- [ ] **AC-4** — Saat order berpindah ke `SENT_TO_KITCHEN`, order muncul di KDS dalam waktu ≤ 1 detik (realtime online).
- [ ] **AC-5** — Transisi status oleh aktor tidak sah ditolak (misal Kitchen tidak dapat melakukan void; Waiter tidak dapat menandai `PAID`).
- [ ] **AC-6** — Void hanya dapat dilakukan pada order di **shift berjalan**; wajib alasan; void oleh kasir di atas batas nilai ditolak tanpa approval manager.
- [ ] **AC-7** — Harga item diambil dari master terakhir (cache offline); perubahan harga tidak memengaruhi order yang sudah dibuat (tidak retroaktif).
- [ ] **AC-8** — Item order dapat memiliki **modifier** (catatan/tambahan, mis. level pedas) yang ikut terkirim ke dapur.
- [ ] **AC-9** — Split bill membagi order meja menjadi beberapa tagihan tanpa mengubah total awal.
- [ ] **AC-10** — Pemotongan stok bahan baku (via resep) terjadi saat order dibayar (`PAID`), bukan saat order dibuat.
- [ ] **AC-11** — Setiap perubahan status/order tercatat di audit trail (siapa, kapan, perubahan apa).

## 5. Kebutuhan Fungsional

### 5.1 Konteks per Layanan
1. **Dine-in:** pemilihan meja, pemetaan waiter, kirim ke dapur, bill per meja, split bill.
2. **Takeaway / QR:** pelanggan scan QR → memesan sendiri → ambil di counter.
3. **Delivery:** integrasi agregator (GoFood/GrabFood) atau delivery internal; data pelanggan/alamat pengiriman.
4. **Drive-thru / QSR:** antrean cepat, menu combo, display dapur.

### 5.2 Komponen Order
1. **Order header:** layanan, meja/pelanggan, kasir, shift, cabang, waktu.
2. **OrderItem:** item + qty + catatan + harga + diskon item.
3. **Modifier:** tambahan/catatan per item.
4. **Promo/diskon** level item atau level order (detail di `prd-pos-payment.md`).
5. **Pajak:** PPN + PB1 dihitung dari subtotal setelah diskon (detail di `prd-pos-payment.md`).

### 5.3 Mesin Status
1. Transisi status sesuai diagram `docs/pos/pos.md`.
2. Aturan siapa boleh transisi ke status mana (lihat RBAC `order.read`, `order.void`).
3. `VOID` selalu disertai alasan dan audit.

### 5.4 KDS
1. Order terkirim ke KDS via WebSocket (Laravel Reverb) / SSE.
2. Toleransi offline KDS: antrean lokal + re-fetch saat online.

### 5.5 Perilaku Offline
1. Semua order ditulis ke IndexedDB + outbox secara lokal.
2. KDS dalam satu cabang menerima order via jaringan lokal (LAN) atau cache.
3. Saat online, sync engine mengirim antrean secara idempoten (via `client_uuid`).

## 6. Kebutuhan Non-Fungsional

- **Offline-first:** pembuatan dan pemrosesan order penuh tanpa internet.
- **Realtime:** pengiriman order ke KDS ≤ 1 detik saat online.
- **Kinerja:** respons UI pembuatan order < 200 ms; daftar order aktif responsif.
- **Audit:** seluruh perubahan status dan void tercatat.
- **Idempotensi:** tiap order punya `client_uuid` agar re-sync tidak menggandakan.
- **Konsistensi:** pemotongan stok berbasis mutasi (delta), bukan overwrite absolut.

## 7. Dependensi / Integrasi

- **Pembayaran (`prd-pos-payment.md`):** status `PAID` berasal dari proses pembayaran.
- **Shift (`prd-pos-shift.md`):** order terikat shift aktif.
- **Inventory (`prd-inventory-bom.md`):** pemotongan stok via resep saat order dibayar.
- **RBAC (`prd-rbac.md`):** izin `order.create`, `order.read`, `order.void`.
- **Realtime (Laravel Reverb/SSE):** push order ke KDS.

## 8. Prioritas (MoSCoW)

| Kebutuhan | Prioritas |
|---|---|
| Pembuatan order 4 layanan | **Must** |
| Mesin status order (DRAFT → CLOSED/VOID) | **Must** |
| Kirim ke KDS realtime | **Must** |
| Void dengan alasan + izin | **Must** |
| Order offline (IndexedDB + outbox) | **Must** |
| Modifier per item | **Must** |
| Split bill | **Should** |
| Integrasi agregator delivery (GoFood/GrabFood) | **Should** |
| Menu combo drive-thru | **Should** |
| Antrean lokal KDS offline | **Should** |
| Delivery internal dengan alamat pengiriman | **Could** |
