# Design — Design System & Arah UI

> Arah visual untuk aplikasi. Tujuan: POS yang jelas & cepat di kondisi sibuk (dapur/kasir), dashboard yang tenang untuk analisis.

## 1. Dua Mode Visual

Aplikasi punya dua "dunia" dengan kebutuhan visual berbeda, tapi satu sistem desain:

1. **Mode Operasional (POS & KDS)** — kontras tinggi, target sentuh besar, angka jelas, dipakai orang berdiri di lingkungan sibuk/berminyak/terang.
2. **Mode Manajemen (Dashboard & Admin)** — densitas data tinggi, tenang, untuk analisis.

## 2. Palet Warna

Prinsip: **netral + emas**. Tidak ada hijau/biru sebagai warna brand — aksen hanya emas hangat, status memakai warna fungsional (hijau sukses / kuning peringatan / merah bahaya) secara terbatas.

```css
/* Brand */
--gold: #C8A24B;            /* aksen utama: CTA, angka kunci, item aktif */
--gold-soft: #F3E9CF;
--gold-ink: #6B5216;

/* Mode Manajemen (terang, tenang) */
--bg: #F7F8FA;
--surface: #FFFFFF;
--ink: #1B2430;
--muted: #6B7684;
--line: #E6EAEF;

/* Mode Operasional (POS/KDS — gelap, kontras tinggi) */
--pos-bg: #14181D;
--pos-surface: #1D232B;
--pos-surface-2: #252D37;
--pos-ink: #F2F5F8;
--pos-muted: #94A0AE;
--pos-line: #2C3541;

/* Status (fungsional, dipakai hemat) */
--ok: #4F9D69;
--warn: #E8A33D;
--danger: #E5544B;
```

**Aksen emas** dipakai hemat: tombol bayar, angka total, item navigasi aktif, dan penanda status penting (mis. selisih opname, persetujuan PO). Sisanya netral agar data yang menonjol, bukan dekorasi.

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
