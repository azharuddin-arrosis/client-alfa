# Design — Design System & Arah UI

> Arah visual untuk aplikasi. Tujuan: POS yang jelas & cepat di kondisi sibuk (dapur/kasir), dashboard yang tenang untuk analisis.

## 1. Dua Mode Visual

Aplikasi punya dua "dunia" dengan kebutuhan visual berbeda, tapi satu sistem desain:

1. **Mode Operasional (POS & KDS)** — kontras tinggi, target sentuh besar, angka jelas, dipakai orang berdiri di lingkungan sibuk/berminyak/terang.
2. **Mode Manajemen (Dashboard & Admin)** — densitas data tinggi, tenang, untuk analisis.

## 2. Palet Warna

```css
/* Mode Operasional (POS/KDS) — gelap, kontras tinggi */
--pos-bg: #0E141B;          /* latar gelap kehijauan */
--pos-surface: #1A2430;     /* kartu/panel */
--pos-ink: #F2F6F9;         /* teks utama */
--pos-muted: #8A97A5;       /* teks sekunder */
--pos-accent: #35C57C;      /* aksi sukses / bayar — hijau terang */
--pos-warn: #FFB020;        /* pending / perlu perhatian */
--pos-danger: #FF5C5C;      /* batal / void */

/* Mode Manajemen — terang, tenang */
--mgmt-bg: #F7F8FA;
--mgmt-surface: #FFFFFF;
--mgmt-ink: #1B2430;
--mgmt-muted: #6B7684;
--mgmt-accent: #0E7C66;     /* hijau laut dalam — identitas brand */
--mgmt-accent-2: #C8A24B;   /* aksen emas, sentuhan "resto" */
--mgmt-line: #E6EAEF;
```

**Aksen emas** (`#C8A24B`) dipakai hemat — hanya untuk penanda status penting (mis. selisih opname, persetujuan) — memberi identitas "resto" tanpa jadi template cream/terracotta.

## 3. Tipografi

- **Display / angka POS**: `Space Grotesk` — karakter angka tegas, mudah dibaca dari jauh.
- **Badan (dashboard)**: `Inter` — netral, padat data.
- **Utilitas / label kecil**: `Inter` (ukuran kecil, caps, tracking lebar) untuk label tabel & eyebrow.

Skala: angka transaksi (harga, kembalian, total) selalu besar + tabular (`font-variant-numeric: tabular-nums`) agar kolom lurus.

## 4. Tata Letak

- **POS**: grid tombol produk besar (target sentuh ≥ 48px), cart di sisi kanan tetap, status shift selalu tampak. Alur bayar satu layar.
- **KDS**: kartu order besar, kode urut jelas, timer aging (warna berubah: hijau→kuning→merah), tombol "selesai" besar.
- **Dashboard**: sidebar navigasi, header dengan konteks cabang + periode, kartu KPI, tabel padat, filter periode.

## 5. Signature Element

**"Status bar operasional"** — strip tipis di atas setiap layar POS/KDS yang menampilkan: status koneksi (online/offline), jumlah antrean sync, shift aktif, dan nama cabang + kasir. Satu elemen yang merangkum keandalan offline-first produk ini, dan selalu terlihat.

## 6. Prinsip Interaksi

- Tombol aksi memakai kata kerja persis: "Simpan", "Bayar", "Void", bukan "Submit".
- Aksi yang sama bernama sama di semua layar; toast memakai nama yang sama ("Tersimpan", "Terbayar").
- Error menjelaskan penyebab + cara memperbaiki, tanpa minta maaf.
- Keadaan kosong jadi ajakan bertindak ("Belum ada pesanan — mulai pesanan baru").
- Semua aksi uang & stok meminta konfirmasi eksplisit.
- Fokus keyboard terlihat, gerakan dihormati `prefers-reduced-motion`.

## 7. Responsif & Perangkat

- POS: tablet (landscape) & desktop.
- KDS: layar dapur (landscape besar).
- Dashboard: desktop & tablet.
- Sentuh (touch) jadi prioritas utama di mode operasional.
