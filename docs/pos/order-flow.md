# Order Flow — Alur Pesanan per Layanan

## 1. Tujuan

Mendokumentasikan alur lengkap pemesanan untuk empat model layanan POS — **Dine-in**, **Takeaway / Self-Order QR**, **Delivery / Online Order**, dan **Drive-thru / QSR** — termasuk transisi status order, aktor yang memicu setiap transisi, perbedaan perilaku antar layanan, serta penanganan kondisi offline. Dokumen ini menjadi acuan implementasi dan pengujian end-to-end.

## 2. Aktor

| Aktor | Peran dalam alur order |
|---|---|
| **Kasir** | Membuat order takeaway/drive-thru/delivery, memproses pembayaran, menutup order. |
| **Waiter** | Membuat order dine-in per meja, mengirim ke dapur, mencetak/membagi bill, memindah meja. |
| **Kitchen (Chef)** | Menerima order di KDS, menandai mulai proses (`IN_PROGRESS`) dan selesai (`READY`). |
| **Pelanggan** | Untuk QR/self-order: memindai QR, memilih item, membayar sendiri, mengambil pesanan. |
| **Branch Manager** | Menyetujui void/diskonto yang melebihi batas kasir. |
| **Kurir / Agregator** | Untuk delivery: menerima order, mengambil pesanan, mengantar, mengonfirmasi pengiriman. |

## 3. Status Order & Transisi

Status order bersifat linier dengan percabangan `VOID`. Urutan dasar:

```
DRAFT → SENT_TO_KITCHEN → IN_PROGRESS → READY → SERVED/DELIVERED → PAID → CLOSED
        ↘ VOID (batal, butuh izin)
```

```mermaid
stateDiagram-v2
    [*] --> DRAFT : order dibuat (kasir/waiter/pelanggan)
    DRAFT --> SENT_TO_KITCHEN : kirim ke dapur (otomatis)
    DRAFT --> VOID : batal, shift berjalan + alasan
    SENT_TO_KITCHEN --> IN_PROGRESS : kitchen mulai proses
    IN_PROGRESS --> READY : kitchen selesai
    READY --> SERVED : waiter serahkan (dine-in)
    READY --> DELIVERED : kasir/kurir serahkan (delivery/takeaway/drive-thru)
    SERVED --> PAID : kasir proses pembayaran
    DELIVERED --> PAID : kasir proses pembayaran
    PAID --> CLOSED : otomatis (stok terpotong + penjualan tercatat)
    SENT_TO_KITCHEN --> VOID : batal (izin manager)
    IN_PROGRESS --> VOID : batal (izin manager)
```

| Status | Makna | Siapa yang memicu |
|---|---|---|
| `DRAFT` | Order belum final, masih bisa diubah item/qty. | Kasir / Waiter / Pelanggan (QR) |
| `SENT_TO_KITCHEN` | Order terkirim ke KDS; dapur belum mulai. | Otomatis saat aksi "kirim dapur". |
| `IN_PROGRESS` | Dapur mulai memproses. | Kitchen |
| `READY` | Pesanan siap saji / siap diserahkan. | Kitchen |
| `SERVED` | Sudah disajikan ke meja (dine-in). | Waiter / Kasir |
| `DELIVERED` | Sudah diserahkan ke pelanggan/kurir (delivery/takeaway/drive-thru). | Kasir / Kurir |
| `PAID` | Pembayaran selesai (satu atau lebih metode). | Kasir (atau otomatis untuk QR prepaid) |
| `CLOSED` | Order final; stok resep terpotong, penjualan tercatat. | Otomatis |
| `VOID` | Order dibatalkan; wajib alasan + audit. | Kasir (shift berjalan) / Manager |

**Catatan waktu pembayaran per layanan** — urutan `SERVED/DELIVERED → PAID` adalah pola umum dine-in. Beberapa layanan membayar lebih awal:

- **QR / Self-order**: pelanggan membayar di muka (prepaid). Alur efektifnya `DRAFT → PAID → SENT_TO_KITCHEN`, namun status tetap dicatat pada mesin yang sama; `PAID` terjadi sebelum dapur menerima order.
- **Delivery (agregator)**: pembayaran sudah dilakukan pelanggan ke GoFood/GrabFood. Order masuk sebagai `PAID` (settlement harian), status operasional fokus pada `SENT_TO_KITCHEN → IN_PROGRESS → READY → DELIVERED`.
- **Drive-thru**: pembayaran terjadi di window (sebelum atau bersamaan penyerahan), sehingga `DELIVERED` dan `PAID` sering bersamaan.

## 4. Alur Umum (lintas layanan)

```mermaid
flowchart LR
    A["Pilih layanan"] --> B["Buat order (item + konteks)"]
    B --> C["Kirim ke dapur (KDS)"]
    C --> D["Dapur proses"]
    D --> E["Sajikan / serahkan"]
    E --> F["Bill & pembayaran"]
    F --> G["Cetak struk + tutup"]
    G --> H["Potong stok (resep) + catat penjualan"]
```

## 5. Dine-in / Full Service

Layanan meja dengan pelayanan pramusaji. Karakteristik kunci: **meja sebagai unit bill**, **split bill**, dan **pindah/merge meja**.

### 5.1 Alur

```mermaid
sequenceDiagram
    participant W as Waiter
    participant S as Sistem POS
    participant K as Kitchen (KDS)
    participant C as Kasir

    W->>S: buka meja (open table) + buat order
    S->>S: status DRAFT
    W->>S: kirim ke dapur
    S->>K: order tampil di KDS
    S->>S: status SENT_TO_KITCHEN
    K->>S: mulai proses
    S->>S: status IN_PROGRESS
    K->>S: selesai masak
    S->>S: status READY
    W->>S: serahkan ke meja
    S->>S: status SERVED
    W->>S: minta bill (bisa split)
    S->>C: bill siap dibayar
    C->>S: proses pembayaran
    S->>S: status PAID → CLOSED
```

### 5.2 Rincian Fitur

- **Open table**: waiter membuka meja kosong, menautkan order ke `table_id`; meja ditandai "terisi".
- **Tambah item**: waiter dapat menambah item ke meja yang sama selama status belum `PAID`; tiap kirim ke dapur menghasilkan "course" (gelombang) terpisah tanpa mengubah status meja.
- **Pindah meja**: memindahkan seluruh order (item + riwayat) dari meja A ke meja B; meja lama kembali kosong, audit mencatat perpindahan.
- **Merge meja**: menggabungkan dua order aktif (mis. dua meja disatukan fisik) menjadi satu bill; item digabung, riwayat pembayaran disatukan.
- **Split bill**: membagi satu bill menjadi beberapa tagihan terpisah — **per item** (item tertentu dipindah ke bill baru) atau **per jumlah** (pembagian merata/persen). Masing-masing bill dapat dibayar dengan metode berbeda oleh tamu berbeda.

### 5.3 Siapa memicu status

`DRAFT` oleh waiter/kasir; `SENT_TO_KITCHEN` otomatis; `IN_PROGRESS`/`READY` oleh kitchen; `SERVED` oleh waiter; `PAID` oleh kasir; `CLOSED` otomatis.

## 6. Takeaway / Self-Order QR

Pelanggan memindai QR di meja/area takeaway, memesan, membayar sendiri, lalu mengambil di counter.

### 6.1 Alur

```mermaid
sequenceDiagram
    participant P as Pelanggan (QR)
    participant S as Sistem (Web QR)
    participant K as Kitchen (KDS)
    participant C as Kasir (Counter)

    P->>S: scan QR (link meja/cabang)
    P->>S: pilih item + bayar (prepaid)
    S->>S: status DRAFT → PAID
    S->>S: buat nomor antrean
    S->>K: order masuk KDS (SENT_TO_KITCHEN)
    K->>S: mulai proses (IN_PROGRESS)
    K->>S: selesai (READY)
    C->>S: panggil nomor antrean
    C->>S: serahkan (DELIVERED → CLOSED)
```

### 6.2 Rincian Fitur

- **Scan QR**: setiap meja/titik takeaway punya QR unik berisi `branch_id` + `table_id`/`point_id` + sesi.
- **Self-order**: pelanggan memilih item dan modifier sendiri tanpa perantara; menu diambil dari cache master.
- **Nomor antrean**: sistem menerbitkan nomor urut unik per cabang/hari; tampil di layar antrean counter dan struk.
- **Ambil counter**: kasir memanggil nomor, menandai `READY → DELIVERED` saat diserahkan.
- **Prepaid**: pembayaran dilakukan sebelum dapur memproses; order tidak dapat diubah setelah bayar.

### 6.3 Siapa memicu status

`DRAFT` oleh pelanggan; `PAID` otomatis saat pembayaran berhasil; `SENT_TO_KITCHEN` otomatis setelah bayar; `IN_PROGRESS`/`READY` oleh kitchen; `DELIVERED` oleh kasir; `CLOSED` otomatis.

## 7. Delivery / Online Order

Order datang dari agregator (GoFood/GrabFood) atau delivery internal restoran.

### 7.1 Alur

```mermaid
sequenceDiagram
    participant A as Agregator / Kurir
    participant S as Sistem POS
    participant K as Kitchen (KDS)
    participant C as Kasir

    A->>S: order masuk (agregator) / kasir input order internal
    S->>S: buat order + estimasi siap
    S->>K: kirim ke dapur (SENT_TO_KITCHEN)
    K->>S: mulai (IN_PROGRESS) → selesai (READY)
    C->>S: siapkan kemasan, panggil kurir
    A->>S: kurir ambil / jemput
    C->>S: serahkan ke kurir (DELIVERED)
    A->>S: konfirmasi terkirim (pelanggan)
    S->>S: CLOSED + catat settlement agregator
```

### 7.2 Rincian Fitur

- **Terima order agregator**: order masuk via integrasi agregator (webhook) atau fallback manual bila agregator down; order tercatat dengan `channel = gofood | grabfood | internal`.
- **Status kirim**: melacak `READY` (siap dijemput), `PICKED_UP` (diambil kurir), `DELIVERED` (terkirim). Untuk delivery internal, status kurir (dipetakan ke `DELIVERED`) dikelola kasir.
- **Kurir**: nomor kurir + estimasi pengambilan ditampilkan di KDS/counter; penyerahan dicatat oleh kasir.
- **Prepaid / COD**: order agregator umumnya prepaid (settlement harian); delivery internal dapat COD, sehingga `PAID` terjadi saat kurir kembali atau saat kasir input bayar.

### 7.3 Siapa memicu status

`DRAFT` oleh sistem/kasir; `SENT_TO_KITCHEN` otomatis; `IN_PROGRESS`/`READY` oleh kitchen; `DELIVERED` oleh kasir (serah ke kurir); `PAID` otomatis (prepaid) atau kasir (COD); `CLOSED` otomatis.

## 8. Drive-thru / QSR

Antrean cepat, menu terbatas (combo), fokus kecepatan dan akurasi window.

### 8.1 Alur

```mermaid
sequenceDiagram
    participant K as Kasir (Window / Order point)
    participant S as Sistem POS
    participant KIT as Kitchen (KDS)

    K->>S: buat order cepat (menu combo)
    S->>KIT: kirim ke dapur (SENT_TO_KITCHEN)
    KIT->>S: mulai (IN_PROGRESS) → selesai (READY)
    K->>S: bayar di window (tunai/QRIS)
    S->>S: PAID
    K->>S: serahkan di window (DELIVERED)
    S->>S: CLOSED
```

### 8.2 Rincian Fitur

- **Antrean**: tiap order diberi nomor antrean/window (mis. "W1", "W2"); tampil di KDS + layar window.
- **Order cepat**: menu combo/paket dengan satu sentuhan; item terbatas untuk mempercepat input.
- **Window**: titik pembayaran dan penyerahan sama; kasir memproses bayar dan serah dalam satu interaksi.
- **Prepaid di window**: pembayaran terjadi di window sebelum/saat penyerahan; `DELIVERED` dan `PAID` hampir bersamaan.

### 8.3 Siapa memicu status

`DRAFT` oleh kasir; `SENT_TO_KITCHEN` otomatis; `IN_PROGRESS`/`READY` oleh kitchen; `PAID` oleh kasir; `DELIVERED` oleh kasir; `CLOSED` otomatis.

## 9. Perbandingan Alur per Layanan

| Aspek | Dine-in | Takeaway/QR | Delivery | Drive-thru |
|---|---|---|---|---|
| Unit bill | Meja (`table_id`) | Order + nomor antrean | Order + kurir | Order + window |
| Pembuat order | Waiter | Pelanggan (self) | Agregator/Kasir | Kasir |
| Waktu bayar | Setelah `SERVED` | Prepaid (di awal) | Prepaid / COD | Di window |
| Split bill | Ya (item/jumlah) | Tidak | Tidak | Tidak |
| Pindah/merge meja | Ya | Tidak | Tidak | Tidak |
| Serahan status | `SERVED` | `DELIVERED` | `DELIVERED` | `DELIVERED` |
| Penanda antrean | Meja | Nomor antrean | Kurir/estimasi | Window |

## 10. Penanganan Offline

Seluruh layanan berjalan penuh tanpa internet. Prinsip umum:

1. **Tulis lokal dulu**: setiap order + perubahan status ditulis ke **IndexedDB** dan **outbox** dengan `client_uuid` unik.
2. **KDS lokal**: dalam satu cabang, KDS menerima order via jaringan lokal (LAN) atau cache lokal; status dapur tetap tersinkron antar perangkat di cabang yang sama.
3. **Stok optimistic**: pemotongan stok resep dilakukan lokal (optimistic), disinkronkan via mutasi +delta saat online.
4. **Sync idempoten**: saat online, sync engine mengirim antrean outbox ke `/api/sync`; server menerapkan idempoten berdasarkan `client_uuid` (menolak duplikat), lalu membalas ack + data master terbaru (menu/harga/promo).
5. **Konflik last-write-wins**: perubahan status/meja diselesaikan dengan `branch_sequence` + timestamp; penulisan terakhir menang.

Dampak per layanan saat offline:

- **Dine-in**: waiter tetap buka meja, pindah, split bill — semua ditulis lokal; nomor urut per cabang mencegah tabrakan.
- **QR**: pelanggan tetap dapat memesan selama web QR punya cache; pembayaran prepaid memerlukan koneksi ke gateway — bila gagal, order ditahan sebagai `DRAFT` menunggu retry, atau jatuh ke pembayaran di counter.
- **Delivery**: order agregator yang masuk saat offline ditampung via retry webhook (agregator) atau input manual kasir; estimasi siap dihitung dari data master lokal.
- **Drive-thru**: berjalan normal; pembayaran QRIS/tunai diproses lokal (tunai) atau ditahan retry (QRIS) saat offline.

## 11. Aturan Bisnis

1. **Void** hanya untuk order di shift berjalan; wajib alasan + audit; melebihi batas kasir wajib approval manager. Void setelah `SENT_TO_KITCHEN` memerlukan konfirmasi dapur (item mungkin sudah dimasak).
2. **Diskon kasir** dibatasi nilai maksimum; di atas batas wajib approval manager.
3. **Harga** diambil dari master terakhir (offline pakai cache); perubahan harga tidak retroaktif ke order lama.
4. **Split bill** hanya dine-in; total seluruh bill harus sama dengan tagihan semula; tidak boleh ada item yang "hilang" saat split.
5. **Pindah/merge meja** dicatat dalam audit; merge hanya untuk order aktif (belum `PAID`).
6. **QR prepaid** tidak dapat diubah setelah dibayar; refund harus via void + approval.
7. **Delivery agregator** order tidak dapat di-void sepihak tanpa pembatalan di agregator.

## 12. Edge Case

| Kasus | Perilaku |
|---|---|
| Split bill lalu salah satu bill di-void | Bill lain tetap valid; total tagihan meja dikurangi sejumlah bill yang di-void; audit mencatat. |
| Pindah meja saat order sudah `SENT_TO_KITCHEN` | Diizinkan; KDS diperbarui dengan meja baru (jika tampil meja). |
| Merge dua meja yang salah satunya sudah punya pembayaran parsial | Ditolak atau difinalisasi dulu bill yang sudah ada bayaran; merge hanya untuk bill bersih. |
| QR prepaid gagal bayar (gateway timeout) | Order ditahan `DRAFT`; pelanggan pilih retry atau bayar di counter; jangan kirim dapur sebelum bayar. |
| Order delivery masuk saat offline | Ditampung retry; bila lewat batas, kasir input manual dengan `channel` yang sama. |
| Kitchen tandai `READY` namun pelanggan belum ambil (takeaway) | Tetap `READY`; timer aging di KDS/counter menandai pesanan lama. |
| Void order yang sudah `PAID` | Tidak diizinkan via void biasa; wajib refund/credit note dengan approval manager. |

## 13. Test Case Terkait

- [`../test-case/test-pos.md`](../test-case/test-pos.md) — alur POS end-to-end.
- [`../test-case/test-order-flow.md`](../test-case/test-order-flow.md) — alur order per layanan, split/merge/pindah meja, transisi status.
- [`../test-case/test-shift.md`](../test-case/test-shift.md) — keterikatan order pada shift.
