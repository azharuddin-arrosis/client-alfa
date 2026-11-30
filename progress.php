<?php
$updated = '30 November 2026';
$shots = [
    'dashboard' => ['Dashboard', 'KPI real dari API, penjualan per cabang, alert operasional.'],
    'pos-katalog' => ['POS — katalog', 'Grid produk dengan gambar, kategori, promo; keranjang tetap.'],
    'pos-tambah-menu' => ['POS — tambah item', 'Gambar kiri + zoom, varian/add-on kanan, tombol Tambah di kanan.'],
    'pos-checkout' => ['POS — checkout', 'Daftar pesanan di kiri, pembayaran & total di kanan.'],
    'sidebar-submenu' => ['Navigasi sidebar', 'Submenu Inventory & Purchasing, collapsible, SPA tanpa reload shell.'],
    'datatable' => ['DataTable', 'Search + clear, filter modal, pilih kolom, export CSV/Excel, aksi ikon.'],
    'inventory' => ['Inventory', 'Bahan baku, stok, mutasi, resep/HPP, opname, waste, laporan.'],
    'laporan' => ['Laporan', 'Penjualan, produk terlaris, jam sibuk, service level, shift, multi-outlet.'],
    'keamanan' => ['Keamanan', 'Sesi aktif, cabut token, audit log login/error 7 hari.'],
    'denah-meja' => ['Denah meja', 'Status meja, durasi, dan bill realtime per meja.'],
    'reservasi' => ['Reservasi', 'Slot, deposit (catat/refund), kehadiran tamu, handover shift.'],
];

$modules = [
    ['Fondasi & Auth', 'Auth email+password (admin), PIN perangkat POS/waiter/KDS, sesi terpisah per surface, RBAC 9 role + scope cabang', 100],
    ['POS & Kasir', 'Shift + blind close + Z-report, katalog, order, split/merge bill, split payment, void PIN, voucher, struk thermal 58mm', 100],
    ['KDS & Pelayanan', 'Kitchen display, papan siap diantar, served_by + riwayat, denah meja + bill realtime', 95],
    ['Inventory', 'Multi-UoM, yield, FEFO/shelf life, BOM per menu & varian, HPP per cabang, opname+variance, waste, staff meal', 100],
    ['Purchasing', 'Supplier, PO + approval, GRN, DSD, transfer antar cabang', 100],
    ['CRM & Reservasi', 'Pelanggan, loyalty ledger, OTP, reservasi + deposit, waiting list + WA log, absensi PIN/QR/GPS', 95],
    ['Laporan', 'Penjualan, produk, jam sibuk, service level, shift, multi-outlet, laporan inventory, export CSV/Excel', 100],
    ['Keamanan & Monitoring', 'Sesi/token, cabut akses, audit log, client error capture, system events', 90],
    ['UI & Navigasi', 'DataTable global, drawer form, validasi inline, SPA + loader, submenu sidebar, splash Saji', 90],
    ['Data demo', 'Seeder 100+ baris per tabel, 2 cabang, 8 akun demo, PIN seragam 1111', 100],
    ['Otomasi test', 'Baru 115 test API (auth/RBAC, POS, inventory, CRM, reservasi, deposit, WA)', 45],
    ['Integrasi eksternal', 'WA gateway driver log/fonnte/http (token belum diisi), payment gateway deposit belum', 50],
];
?>
<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Progress — SAJI Resto</title>
<style>
  :root {
    --ink: #1a1f1c; --muted: #6b7169; --line: #e4e2d9; --bg: #fbfbf8;
    --panel: #fff; --accent: #8a6a1d; --soft: #f4f2ea;
    --mono: ui-monospace, "SF Mono", Menlo, Consolas, monospace;
  }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
    color: var(--ink); background: var(--bg); line-height: 1.7; font-size: 15px;
  }
  header {
    position: sticky; top: 0; z-index: 20; display: flex; align-items: center;
    justify-content: space-between; gap: 12px; padding: 12px 24px;
    background: rgba(251,251,248,.92); backdrop-filter: blur(10px);
    border-bottom: 1px solid var(--line);
  }
  .brand { font-weight: 700; font-size: 15px; }
  .brand small { display: block; font-size: 10px; color: var(--muted); letter-spacing: 1.4px; text-transform: uppercase; }
  nav a { font-size: 13px; color: var(--muted); text-decoration: none; margin-left: 16px; }
  nav a:hover, nav a.is-active { color: var(--ink); }
  nav a.is-active { font-weight: 600; }
  main { max-width: 1120px; margin: 0 auto; padding: 32px 22px 80px; }
  h1 { font-size: 28px; letter-spacing: -.4px; }
  h2 { font-size: 18px; margin: 34px 0 12px; }
  p.lead { color: var(--muted); margin-top: 6px; }
  .stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 12px; margin-top: 22px; }
  .stat { background: var(--panel); border: 1px solid var(--line); border-radius: 12px; padding: 14px 16px; }
  .stat span { font-size: 11px; letter-spacing: .08em; text-transform: uppercase; color: var(--muted); }
  .stat strong { display: block; font-size: 22px; font-variant-numeric: tabular-nums; margin-top: 2px; }
  .stat small { color: var(--muted); font-size: 12px; }
  .module { background: var(--panel); border: 1px solid var(--line); border-radius: 12px; padding: 14px 16px; margin-bottom: 10px; }
  .module-head { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; }
  .module-head strong { font-size: 14px; }
  .module-head em { font-style: normal; font-family: var(--mono); font-size: 12px; color: var(--accent); }
  .module p { color: var(--muted); font-size: 12.8px; margin-top: 4px; }
  .bar { height: 6px; border-radius: 999px; background: #eef0ea; margin-top: 10px; overflow: hidden; }
  .bar span { display: block; height: 100%; border-radius: 999px; background: linear-gradient(90deg, #c8a24b, #a8852f); }
  .gallery { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 16px; }
  figure { background: var(--panel); border: 1px solid var(--line); border-radius: 12px; overflow: hidden; }
  figure img { display: block; width: 100%; height: 190px; object-fit: cover; object-position: top; border-bottom: 1px solid var(--line); }
  figcaption { padding: 10px 12px 12px; }
  figcaption strong { font-size: 13px; }
  figcaption p { color: var(--muted); font-size: 12px; margin-top: 2px; }
  .cols { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
  .card { background: var(--panel); border: 1px solid var(--line); border-radius: 12px; padding: 16px 18px; }
  .card h3 { font-size: 13px; text-transform: uppercase; letter-spacing: .08em; color: var(--muted); margin-bottom: 8px; }
  ul { padding-left: 18px; }
  li { font-size: 13.2px; margin: 4px 0; }
  li::marker { color: var(--accent); }
  footer { border-top: 1px solid var(--line); padding: 24px; text-align: center; color: var(--muted); font-size: 12.5px; }
  @media (max-width: 720px) { .cols { grid-template-columns: 1fr; } h1 { font-size: 22px; } }
</style>
</head>
<body>

<header>
  <div class="brand">SAJI<small>Resto Multi-Cabang</small></div>
  <nav>
    <a href="index.php">Proposal</a>
    <a href="progress.php" class="is-active">Progress</a>
  </nav>
</header>

<main>
  <h1>Progress Pengembangan</h1>
  <p class="lead">Diperbarui <?= $updated ?> · Aplikasi operasional restoran multi-cabang (POS, inventory, CRM, laporan).</p>

  <div class="stats">
    <div class="stat"><span>Modul</span><strong>12</strong><small>8 inti selesai</small></div>
    <div class="stat"><span>Halaman</span><strong>40+</strong><small>admin, POS, KDS, waiter, publik</small></div>
    <div class="stat"><span>Test API</span><strong>115</strong><small>513 assertion (pass)</small></div>
    <div class="stat"><span>Data demo</span><strong>100+</strong><small>baris per tabel utama</small></div>
  </div>

  <h2>Status per modul</h2>
  <?php foreach ($modules as [$name, $desc, $pct]): ?>
    <div class="module">
      <div class="module-head">
        <strong><?= htmlspecialchars($name) ?></strong>
        <em><?= (int) $pct ?>%</em>
      </div>
      <p><?= htmlspecialchars($desc) ?></p>
      <div class="bar"><span style="width: <?= (int) $pct ?>%"></span></div>
    </div>
  <?php endforeach; ?>

  <h2>Tangkapan layar</h2>
  <div class="gallery">
    <?php foreach ($shots as $file => [$title, $desc]): ?>
      <figure>
        <img src="assets/progress/<?= $file ?>.png" alt="<?= htmlspecialchars($title) ?>" loading="lazy" />
        <figcaption>
          <strong><?= htmlspecialchars($title) ?></strong>
          <p><?= htmlspecialchars($desc) ?></p>
        </figcaption>
      </figure>
    <?php endforeach; ?>
  </div>

  <h2>Catatan &amp; sisa pekerjaan</h2>
  <div class="cols">
    <div class="card">
      <h3>Sudah beres</h3>
      <ul>
        <li>Auth terpisah per surface + PIN seragam <strong>1111</strong> untuk demo</li>
        <li>POS lengkap: shift, split bill, split payment, void, voucher, struk thermal 58 mm</li>
        <li>Inventory full: multi-UoM, yield, FEFO, BOM/HPP per cabang, opname, PO/GRN/transfer</li>
        <li>CRM: pelanggan, loyalty, reservasi + deposit, waiting list, absensi QR/GPS/PIN</li>
        <li>Laporan 7 jenis + export CSV/Excel, monotoring & audit keamanan</li>
        <li>DataTable global: search, filter modal, pilih kolom, export, skeleton loading, sort asc/desc</li>
        <li>Navigasi SPA + submenu sidebar + splash "Saji" saat reload penuh</li>
        <li>Seeder data demo besar (order 120, pelanggan 100, supplier 100, dst)</li>
      </ul>
    </div>
    <div class="card">
      <h3>Berikutnya</h3>
      <ul>
        <li>Unit/feature test menyeluruh (UI flow belum diotomasi)</li>
        <li>Offline untuk waiter/KDS (saat ini transaksi POS saja)</li>
        <li>Payment gateway untuk deposit reservasi (sekarang catat manual)</li>
        <li>Provider WhatsApp asli (driver fonnte/http sudah siap, token belum diisi)</li>
        <li>Page-size (10/25/50) disambungkan ke semua tabel server-side</li>
        <li>Export Excel native (.xlsx) — saat ini .xls kompatibel</li>
        <li>Beberapa halaman masih full reload (laporan/RBAC) → target SPA penuh</li>
      </ul>
    </div>
  </div>
</main>

<footer>© 2026 Twin Brother Studio — halaman progress internal.</footer>
</body>
</html>
