# Proposal Pengembangan Aplikasi Restoran Multi-Cabang
### Sistem Inventory & Point of Sale (POS) Terintegrasi

**Dokumen:** Proposal Pengajuan (Project Proposal)
**Status:** Draft untuk persetujuan
**Versi:** 1.2

---

## 1. Ringkasan Eksekutif

Kami mengajukan pembangunan sebuah **aplikasi manajemen restoran terintegrasi** untuk mendukung operasional grup restoran dengan **lebih dari 20 cabang**. Aplikasi ini menyatukan dua pilar operasional utama dalam satu platform:

1. **Point of Sale (POS)** — sistem kasir yang melayani seluruh model layanan: dine-in (full service), takeaway / self-order QR, delivery / online order, dan drive-thru (QSR).
2. **Inventory Management** — pengelolaan stok bahan baku multi-gudang, resep (BOM), transfer antar cabang, stock opname, waste/spoilage, serta purchase dan manajemen supplier.

Nilai utama dari sistem ini adalah **operasional yang tidak pernah berhenti**: setiap kasir di cabang tetap dapat bertransaksi meskipun koneksi internet terputus (*offline-first*), dan seluruh data tersinkronisasi otomatis ke pusat saat koneksi kembali.

---

## 2. Latar Belakang & Masalah

Seiring pertumbuhan jumlah cabang, operasional yang sebelumnya dikelola manual atau dengan sistem terpisah-pisah menimbulkan sejumlah masalah:

| Masalah | Dampak |
|---|---|
| Data penjualan & stok tersebar per cabang, tidak terpusat | Sulit memantau performa & stok secara real-time lintas cabang |
| Kasir bergantung penuh pada koneksi internet | Transaksi terhenti saat internet putus, antrean menumpuk |
| Stok antar cabang tidak saling terlihat | Kelebihan stok di satu cabang, kekurangan di cabang lain |
| Tidak ada standardisasi resep | Costing tidak akurat, margin tidak terkontrol |
| Stock opname manual & rentan selisih | Kehilangan (shrinkage) tidak terdeteksi cepat |
| Akses data tidak terbedakan per peran | Kebocoran data, risiko penyalahgunaan |
| Proses purchase tidak terdokumentasi | Harga beli tidak terkontrol, supplier tidak terseleksi |

---

## 3. Tujuan & Sasaran

1. **Sentralisasi data** seluruh cabang ke satu sistem terpusat dengan pemisahan akses per cabang dan per peran.
2. **Operasional berkelanjutan** — POS tetap berfungsi penuh tanpa internet.
3. **Akurasi costing** melalui standardisasi resep (BOM) dan pemantauan stok real-time.
4. **Kontrol penuh** atas pembelian, transfer antar cabang, opname, dan waste.
5. **Pelaporan & dashboard** yang disesuaikan untuk setiap level: owner, area, cabang, hingga operasional harian.
6. **Skalabilitas** untuk menampung pertumbuhan cabang di masa depan.

---

## 4. Diagram Alur Proses Bisnis

Berikut alur proses bisnis secara lengkap: **satu alur besar**, rincian **Inventory (6 proses)**, dan **POS (6 proses)**.

> **Keterangan status**
> - **Garis penuh** = **Fase 1** — sudah tersedia di sistem (dapat didemokan).
> - **Garis putus-putus** = **Fase 2** — termasuk lingkup yang disepakati, dikerjakan setelah Fase 1 disetujui.

### 4.1 Flow Besar (End-to-End)

```mermaid
flowchart TB
    subgraph Pelanggan["Pelanggan"]
        P1["Pesan: meja / QR / delivery / drive-thru"]
    end

    subgraph POS["POS — Kasir"]
        A0["Buka shift: modal awal (float)"]
        A1["Buat order + pilih layanan"]
        A2["Kirim ke dapur (KDS)"]
        A3["Sajikan / serahkan"]
        A4["Bayar: tunai / QRIS / EDC / e-wallet"]
        A4b["Voucher & potongan langsung"]
        A5["Cetak struk + masuk shift"]
        A6["Tutup shift: blind close + Z-report"]
    end

    subgraph INV["Inventory — Gudang"]
        B1["Resep (BOM) potong stok otomatis"]
        B2["Mutasi stok"]
        B3["Opname & variance"]
        B4["Purchase / DSD"]
        B5["Transfer / waste / staff meal"]
    end

    subgraph BO["Back Office"]
        C1["Sync Engine"]
        C2["Dashboard & laporan"]
        C3["Admin: transaksi, menu, pengguna, cabang"]
    end

    P1 --> A0 --> A1 --> A2 --> A3 --> A4
    A4 --> A4b --> A5 --> A6
    A4 -->|"paid"| B1 --> B2
    B4 --> B2
    B2 --> B3
    B2 --> B5
    A5 --> C1 --> C2
    B2 --> C1
    A5 --> C3

    classDef f2 stroke-dasharray: 5 4,stroke:#9aa4b1,color:#6b7169;
    class B1,B2,B3,B4,B5,C1 f2;
```

### 4.2 Alur Inventory (6 Proses) — Fase 2

#### (1) Master Data Bahan Baku
```mermaid
flowchart LR
    A["Item baru"] --> B{"Kategori"}
    B -->|"Raw Material"| C["Bahan mentah"]
    B -->|"Semi-Finished"| D["Prep item"]
    B -->|"Finished Goods"| E["Menu jadi"]
    B -->|"Packaging"| F["Kemasan"]
    C --> G["UoM + yield + expiry"]
    D --> G
    G --> H["Siap dipakai (FEFO)"]
```

> Master data bahan (item, kategori, multi-UoM, yield, shelf life, HPP rata-rata) dan
> stok per gudang sudah berjalan. Pemakaian FEFO per batch masuk Fase 2.

#### (2) Resep (BOM) & Costing
```mermaid
flowchart LR
    A["Resep menu (per porsi)"] --> B["Bahan + takaran"]
    B --> C["HPP = Σ(takaran × harga)"]
    C --> D["Food cost %"]
    E["Sub-recipe (prep item)"] --> F["Produksi → stok baru"]
    G["Modifier / add-on berbayar"] --> B
    classDef f2 stroke-dasharray: 5 4,stroke:#9aa4b1,color:#6b7169;
    class A,B,C,D,E,F,G f2;
```

#### (3) Operasional Dapur & Gudang
```mermaid
flowchart LR
    A["Order paid"] --> B["Auto-deduction (resep)"]
    A --> C{"Void?"}
    C -->|"sebelum masak"| D["Stok kembali"]
    C -->|"setelah masak"| E["Waste"]
    B --> F["Prep log (produksi)"]
    B --> G["Requisition ke gudang"]
    classDef f2 stroke-dasharray: 5 4,stroke:#9aa4b1,color:#6b7169;
    class A,B,C,D,E,F,G f2;
```

#### (4) Stock Opname & Variance
```mermaid
flowchart LR
    A["Hitung fisik"] --> B["Bandingkan vs sistem"]
    B --> C{"Selisih ≤ ambang?"}
    C -->|"ya"| D["Auto-adjust"]
    C -->|"tidak"| E["Approval manager"]
    E --> D
    D --> F["Variance: teoritis vs aktual"]
    classDef f2 stroke-dasharray: 5 4,stroke:#9aa4b1,color:#6b7169;
    class A,B,C,D,E,F f2;
```

#### (5) Purchasing & DSD
```mermaid
flowchart LR
    A["Par level / reorder point"] --> B["Buat PO"]
    B --> C["Approval (nilai)"]
    C --> D["Terima (GRN)"]
    D --> E["grn_in + moving average"]
    F["DSD: supplier → cabang"] --> G["Terima + foto bukti"]
    G --> E
    classDef f2 stroke-dasharray: 5 4,stroke:#9aa4b1,color:#6b7169;
    class A,B,C,D,E,F,G f2;
```

#### (6) Edge Cases (Negative Stock & Staff Meal)
```mermaid
flowchart LR
    A["Stok 0 saat jual"] --> B["POS tetap jalan (negative stock)"]
    B --> C["Flag untuk rekonsiliasi"]
    D["Makan karyawan"] --> E["staff_meal_out"]
    E --> F["Beban operasional (bukan food cost)"]
    classDef f2 stroke-dasharray: 5 4,stroke:#9aa4b1,color:#6b7169;
    class A,B,C,D,E,F f2;
```

### 4.3 Alur POS (6 Proses)

#### (1) Perangkat & Target
```mermaid
flowchart LR
    A["Tablet / Desktop / Handheld / Kiosk"] --> B["POS (browser, PWA-ready)"]
    B --> C["Printer / cash drawer / scanner / EDC"]
    B --> D["Target: checkout < 15 detik"]
    classDef f2 stroke-dasharray: 5 4,stroke:#9aa4b1,color:#6b7169;
    class C f2;
```

> Cetak struk ke printer kasir standar (lewat dialog print browser) sudah berjalan; integrasi printer thermal & EDC otomatis masuk Fase 2.

#### (2) Peran, Shift & Kas
```mermaid
flowchart TB
    A["Kasir / Waiter: order, bayar, struk"] --> B{"Aksi sensitif?"}
    B -->|"void / diskon / refund / buka laci"| C["PIN / kartu manager"]
    D["Buka shift (float)"] --> E["Transaksi + petty cash masuk/keluar"]
    E --> F["Blind close: fisik → expected → selisih"]
    F --> G["Z-report: penjualan per metode"]
```

#### (3) Katalog Menu
```mermaid
flowchart TB
    A["Pilih tipe layanan: dine-in / takeaway / delivery / drive-thru"] --> B["Pilih menu (kategori + cari)"]
    B --> C["Custom: jumlah, catatan dapur"]
    C --> D["Add-on: nasi / minum / dessert"]
    D --> E["Harga promo per item otomatis"]
    E --> F["Modifier berbayar / combo"]
    F --> G["86-ing: menu habis per cabang"]
    classDef f2 stroke-dasharray: 5 4,stroke:#9aa4b1,color:#6b7169;
    class F f2;
```

#### (4) Pemesanan & Meja
```mermaid
flowchart TB
    A["Floor plan: status meja"] --> B{"Operasi meja"}
    B -->|"move"| C["Pindah meja"]
    B -->|"merge"| D["Gabung meja"]
    B -->|"split"| E["Pisah bill"]
    F["Open bill / pay first"] --> G["Kirim ke dapur"]
    G --> H["Routing printer dapur / bar"]
    H --> I["KDS: queue → cooking → ready"]
    classDef f2 stroke-dasharray: 5 4,stroke:#9aa4b1,color:#6b7169;
    class A,B,C,D,E,F,G,H,I f2;
```

#### (5) Harga, Promo, Pajak & Pembayaran
```mermaid
flowchart TB
    A["Subtotal (harga promo + add-on)"] --> B["+ Service charge"]
    B --> C["+ Pajak (PB1/PPN)"]
    C --> C2["− Voucher & potongan langsung"]
    C2 --> D2["Total tagihan"]
    D2 --> E["+ Rounding"]
    E --> F["Grand total"]
    F --> G["Tunai / non-tunai"]
    G --> H["Split payment"]
    I["Void / refund"] --> J{"Kapan?"}
    J -->|"sebelum masak"| K["Batal, stok kembali"]
    J -->|"setelah masak"| L["Waste"]
    J -->|"settled"| M["Refund non-tunai"]
    classDef f2 stroke-dasharray: 5 4,stroke:#9aa4b1,color:#6b7169;
    class H,L,M f2;
```

#### (6) Offline-First & Edge Cases
```mermaid
flowchart LR
    A["Internet mati"] --> B["POS tetap: order, struk lokal, tunai"]
    B --> C["Local queue (IndexedDB)"]
    C --> D["Sync saat online"]
    E["Konflik 2 device"] --> F["Last-write-wins"]
    G["Printer gagal"] --> H["Re-print / notifikasi"]
    I["paid / void"] --> J["Webhook: potong stok + jurnal"]
    classDef f2 stroke-dasharray: 5 4,stroke:#9aa4b1,color:#6b7169;
    class E,F,G,H,I,J f2;
```

### 4.4 Multi-Cabang & Sinkronisasi Offline — Fase 2

```mermaid
flowchart TB
    subgraph Cabang["Tiap Cabang"]
        POS["POS & perangkat<br/>(bekerja offline di IndexedDB)"]
    end

    subgraph Pusat["Server Pusat"]
        SYNC["Sync Engine"]
        DB[("Database Terpusat<br/>per cabang (branch_id)")]
    end

    POS -->|"online: kirim antrean transaksi"| SYNC
    SYNC --> DB
    DB -->|"kirim data master terbaru<br/>(menu, harga, promo)"| POS

    classDef f2 stroke-dasharray: 5 4,stroke:#9aa4b1,color:#6b7169;
    class POS,SYNC f2;
```

**Penjelasan:** cabang tetap beroperasi penuh tanpa internet; saat koneksi kembali, seluruh transaksi disinkronkan otomatis dan idempoten (tidak dobel) ke pusat.

## 5. Ruang Lingkup (Scope)

Setelah memahami alur bisnis, berikut fitur aplikasi yang dibangun.

### 5.1 Point of Sale (POS)
- **Dine-in / Full Service** — manajemen meja, waiter ordering, kirim ke dapur (KDS), bill per meja, split bill.
- **Takeaway / Self-Order QR** — pelanggan scan QR, pesan sendiri, bayar, ambil di counter.
- **Delivery / Online Order** — integrasi agregator (GoFood/GrabFood) atau delivery internal.
- **Drive-thru / QSR** — antrian cepat, display dapur, menu combo.
- **Pembayaran** — tunai, QRIS, kartu (EDC), e-wallet (OVO/GoPay/Dana/ShopeePay).
- **Pajak** — PPN 11% + Pajak Restoran PB1 (10%, konfigurasi per daerah).
- **Loyalty & Promo** — membership, poin, voucher, diskon, paket bundling.
- **Manajemen shift** — buka/tutup shift, setor tunai, rekonsiliasi kasir.

### 5.2 Inventory Management
- **Bahan baku & resep (BOM)** — konversi bahan ke produk jadi, recipe costing.
- **Multi-gudang** — gudang pusat + gudang per cabang, transfer antar cabang (GRN).
- **Stock opname** — opname berkala, adjustment, approval selisih.
- **Waste / Spoilage** — pencatatan bahan rusak/kedaluwarsa.
- **Purchase & Supplier** — PO, penerimaan barang, manajemen supplier, harga beli.

### 5.3 Multi-Cabang & Offline-First
- Satu basis data terpusat dengan isolasi data per cabang.
- POS bekerja penuh saat offline; sinkronisasi otomatis saat online.

### 5.4 Autentikasi & Otorisasi (RBAC)
- Autentikasi terpusat, otorisasi berbasis peran + cakupan cabang.
- 9 peran terdefinisi (lihat bagian 6).

---

## 6. Pengguna & Peran (RBAC)

| # | Peran | Deskripsi singkat | Cakupan data |
|---|---|---|---|
| 1 | Owner / Super Admin | Pemilik grup, kontrol penuh | Semua cabang |
| 2 | Area / Regional Manager | Kelola beberapa cabang dalam satu area | Cabang di areanya |
| 3 | Store / Branch Manager | Kelola satu cabang | Cabangnya saja |
| 4 | Kasir (Cashier) | Transaksi POS, tutup shift, setor tunai | Cabangnya, shift-nya |
| 5 | Waiter / Pramusaji | Buat pesanan meja, kirim dapur, bill | Cabangnya |
| 6 | Kitchen / Chef | Lihat antrean order (KDS), tandai selesai | Cabangnya |
| 7 | Inventory / Gudang | Kelola stok, opname, waste, transfer, PO | Cabang/gudangnya |
| 8 | Purchasing | Buat PO, kelola supplier, harga beli | Sesuai wewenang |
| 9 | Finance / Accounting | Laporan keuangan, rekonsiliasi, pajak | Semua (read-only + approval) |

Setiap peran memiliki izin akses dan cakupan data yang dibatasi — memastikan data hanya terlihat oleh pihak yang berwenang.

---

## 7. Arsitektur Sistem (Ringkas)

```mermaid
flowchart TB
    subgraph Cabang["Cabang (20+)"]
        POS["POS React SPA (PWA)<br/>IndexedDB + Sync Queue"]
        KDS["Kitchen Display"]
    end

    subgraph Pusat["Backend Terpusat"]
        API["Laravel API<br/>(Modular Monolith)"]
        DB[("PostgreSQL<br/>branch_id scoped")]
        QUEUE["Queue / Sync Engine"]
    end

    subgraph Konsumen
        QR["Pelanggan QR/Web"]
    end

    POS -->|"sync saat online (outbox)"| API
    KDS -->|"realtime (WebSocket/SSE)"| API
    QR --> API
    API --> DB
    API --> QUEUE
```

**Keputusan kunci:**
- **Satu database terpusat** (PostgreSQL) dengan kolom `branch_id` sebagai isolasi data antar cabang — tanpa database per cabang.
- **Modular monolith Laravel** (satu deployment) dengan modul: Auth, RBAC, Inventory, POS, Purchase, Finance, Reporting. Belum memerlukan microservices pada skala ini.
- **Offline-first** ditangani di sisi klien (IndexedDB) + *outbox pattern* untuk sinkronisasi idempoten.
- **Konflik sinkronisasi** diselesaikan dengan *last-write-wins* + nomor urut per cabang.

---

## 8. Teknologi

| Lapisan | Teknologi | Alasan |
|---|---|---|
| Backend API | Laravel 12 (PHP 8.4) | Ekosistem matang, auth/RBAC siap pakai, queue & job kuat |
| Database | PostgreSQL | Relasional, JSONB untuk fleksibilitas, partisi per cabang |
| Frontend (POS & Dashboard) | React 18 + Vite + TypeScript | SPA cepat, ekosistem komponen kaya, PWA |
| PWA / Offline | Service Worker + IndexedDB (Dexie.js) | Standar offline-first di browser |
| Realtime | WebSocket (Laravel Reverb) / SSE | Push order ke KDS tanpa polling |
| Auth | Laravel Sanctum + spatie/laravel-permission | Token SPA + RBAC teruji |
| Cache / Queue | Redis + Laravel Horizon | Antrean sync, cache reporting |
| Integrasi pembayaran | QRIS / EDC / e-wallet via gateway | Abstraksi `PaymentGateway` |
| Observability | Laravel Telescope, Sentry | Monitoring error & performa |

---

## 9. Fase & Timeline (Estimasi)

| Fase | Deliverable | Estimasi |
|---|---|---|
| 1. Analisis & Desain | Analisis domain, arsitektur, RBAC, diagram flow, design system | Selesai pada tahap ini |
| 2. Fondasi | Auth + RBAC, struktur multi-cabang, sinkronisasi dasar | — |
| 3. Inventory | BOM, multi-gudang, transfer, opname, waste, purchase | — |
| 4. POS | Order flow semua layanan, pembayaran, pajak, shift | — |
| 5. Offline & Sync | PWA offline-first, outbox sync, konflik | — |
| 6. Dashboard & Laporan | Dashboard per peran, laporan keuangan | — |
| 7. QA & UAT | Validasi akurasi & UAT | — |
| 8. Go-live | Deployment, pelatihan, hypercare | — |

*Estimasi durasi tiap fase akan diisi setelah scope fungsional disepakati final.*

---

## 10. Deliverables

1. **Dokumentasi analisis & desain** — analisis bisnis, arsitektur, RBAC, diagram alur proses bisnis, desain antarmuka, dan teknologi.
2. **Spesifikasi fungsional per proses bisnis** — rincian fitur untuk tiap alur (POS & inventory).
3. **Aplikasi** — backend API + frontend POS/dashboard (PWA).
4. **Pelatihan & dokumentasi operasional**.

---

## 11. Persetujuan

Dokumen ini menjadi acuan awal pengembangan. Persetujuan terhadap alur bisnis (bagian 4), scope (bagian 5), peran (bagian 6), arsitektur (bagian 7), dan teknologi (bagian 8) diperlukan sebelum masuk ke fase implementasi.

- [ ] Alur proses bisnis disetujui
- [ ] Scope disetujui
- [ ] Peran (RBAC) disetujui
- [ ] Arsitektur & teknologi disetujui
- [ ] Timeline disepakati
