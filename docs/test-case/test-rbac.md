# Test Case — RBAC & Isolasi Data

Dokumen ini memuat test case untuk kontrol akses berbasis peran (RBAC), isolasi data antar cabang (`branch_id`), ambang approval, dan pemisahan tugas.

Referensi: [`../rbac/rbac.md`](../rbac/rbac.md), [`../rbac/role.md`](../rbac/role.md)

Prinsip yang diuji: **default deny**, **least privilege**, **data-level scope**, dan **audit**.

---

## 1. Akses per Role per Permission (Positif & Negatif)

Setiap kasus menguji bahwa role tertentu **diberi** akses (positif) atau **ditolak `403`** (negatif) atas satu permission.

| ID | Judul | Prekondisi | Langkah | Data Uji | Hasil yang Diharapkan | Prioritas | Tipe |
|---|---|---|---|---|---|---|---|
| TC-RBAC-001 | Kasir boleh `order.create` (positif) | Kasir login, shift terbuka | 1. Login kasir<br>2. Buat order baru | Kasir cabang B01 | Order berhasil dibuat; audit mencatat pembuat | High | functional |
| TC-RBAC-002 | Kitchen ditolak `order.create` (negatif) | Kitchen login | 1. Login kitchen<br>2. Coba akses endpoint buat order | Kitchen cabang B01 | Server balas **`403 Forbidden`**; tidak ada order dibuat; percobaan tercatat di audit | High | negative |
| TC-RBAC-003 | Waiter ditolak `payment.process` (negatif) | Waiter login | 1. Login waiter<br>2. Coba proses pembayaran | Waiter cabang B01 | Server balas `403`; pembayaran tidak diproses | High | negative |
| TC-RBAC-004 | Waiter boleh `order.create` dine-in (positif) | Waiter login | 1. Buat order dine-in | Waiter cabang B01 | Order dine-in berhasil dibuat | High | functional |
| TC-RBAC-005 | Gudang ditolak `order.create` & `payment.process` (negatif) | Gudang login | 1. Coba akses endpoint POS | Gudang cabang B01 | Server balas `403` untuk kedua aksi | High | negative |
| TC-RBAC-006 | Gudang boleh `stock.adjust` & `stock.opname` (positif) | Gudang login | 1. Akses modul stok<br>2. Buat opname / adjust | Gudang cabang B01 | Operasi stok berhasil | High | functional |
| TC-RBAC-007 | Finance read-only transaksi (negatif tulis) | Finance login | 1. Coba buat/edit order atau adjust stok | Finance (scope semua cabang) | Server balas `403` untuk semua aksi tulis transaksi/stok | High | negative |
| TC-RBAC-008 | Finance boleh `report.finance` & `tax.manage` (positif) | Finance login | 1. Akses laporan keuangan<br>2. Edit konfigurasi pajak | Finance | Kedua aksi berhasil | High | functional |
| TC-RBAC-009 | Purchasing boleh `po.create` & `supplier.manage` (positif) | Purchasing login | 1. Buat PO<br>2. Kelola supplier | Purchasing | Kedua aksi berhasil | High | functional |
| TC-RBAC-010 | Purchasing ditolak approve PO sendiri (pemisahan tugas) | Purchasing login, ada PO buatan sendiri | 1. Buat PO<br>2. Coba approve PO yang sama | PO `PO-001` dibuat purchasing | Server balas `403` untuk `po.approve` atas PO buatan sendiri | High | negative |
| TC-RBAC-011 | Branch Manager tidak boleh `branch.manage`/`tax.manage` (negatif) | Branch Manager login | 1. Coba kelola cabang / pajak | Branch Manager cabang B01 | Server balas `403` untuk keduanya | Medium | negative |
| TC-RBAC-012 | Owner boleh semua permission (positif) | Owner login | 1. Akses endpoint `branch.manage` | Owner | Akses penuh berhasil | High | functional |

## 2. Isolasi Data antar Cabang (branch_id)

| ID | Judul | Prekondisi | Langkah | Data Uji | Hasil yang Diharapkan | Prioritas | Tipe |
|---|---|---|---|---|---|---|---|
| TC-RBAC-013 | Kasir cabang A tidak melihat order cabang B | Ada order di cabang B02; kasir scope B01 | 1. Login kasir B01<br>2. Buka daftar order | Kasir `branch_id=B01`; order milik B02 | Daftar order hanya menampilkan `branch_id=B01`; order B02 tidak muncul | High | functional |
| TC-RBAC-014 | Akses langsung order cabang lain → 403 | Kasir B01 tahu `id` order B02 | 1. Request `GET /orders/{id_order_B02}` | Kasir B01; order milik B02 | Server balas `403`; percobaan akses silang tercatat di audit | High | negative |
| TC-RBAC-015 | Branch Manager hanya scope satu cabang | Branch Manager B01 | 1. Coba akses laporan cabang B02 | Branch Manager `branch_id=B01` | Laporan B02 ditolak; hanya data B01 yang tampil | High | functional |
| TC-RBAC-016 | Area Manager melihat hanya cabang di areanya | Ada area A (B01,B02) dan area B (B03) | 1. Login area manager area A<br>2. Buka laporan | Area Manager area A | Data B01 & B02 tampil; data B03 (area B) tidak tampil/`403` | High | functional |
| TC-RBAC-017 | Owner melihat semua cabang | Owner login | 1. Buka laporan penjualan | Owner | Data seluruh cabang tampil tanpa filter cabang | High | functional |
| TC-RBAC-018 | Finance (scope semua) read semua cabang | Finance login | 1. Buka laporan keuangan lintas cabang | Finance | Data semua cabang tampil (read-only) | Medium | functional |
| TC-RBAC-019 | User pindah cabang → scope berubah setelah re-login | User scope B01 dipindah ke B03 | 1. Admin update `branch_id`/scope<br>2. User re-login | User dipindah ke B03 | Setelah re-login, user hanya melihat data B03; data B01 tak lagi dapat diakses | Medium | functional |
| TC-RBAC-020 | Role ganda → permission gabungan & scope union | User punya 2 role (kasir B01 + gudang B01) | 1. Login<br>2. Cek permission | User multi-role | Permission gabungan kedua role; scope = union cakupan | Low | edge |

## 3. Ambang Approval (Threshold)

| ID | Judul | Prekondisi | Langkah | Data Uji | Hasil yang Diharapkan | Prioritas | Tipe |
|---|---|---|---|---|---|---|---|
| TC-RBAC-021 | Void oleh kasir dalam shift berjalan (di bawah batas) | Kasir shift aktif; batas void kasir belum terlampaui | 1. Kasir void order milik shift sendiri | Order di shift berjalan, belum dibayar | Void berhasil dengan alasan wajib + tercatat audit | High | functional |
| TC-RBAC-022 | Void order shift sebelumnya ditolak | Kasir coba void order shift lain | 1. Kasir void order shift lama | Order milik shift sebelumnya | Server menolak; void hanya boleh untuk order shift berjalan | High | negative |
| TC-RBAC-023 | Diskon kasir di atas batas → butuh approval manager | Batas diskon kasir = Rp 50.000 | 1. Kasir coba diskon Rp 80.000 | Diskon > batas | Server menolak / meminta approval manager; manager approve baru tersimpan | High | functional |
| TC-RBAC-024 | Diskon kasir di bawah batas → langsung berlaku | Batas diskon kasir = Rp 50.000 | 1. Kasir diskon Rp 30.000 | Diskon ≤ batas | Diskon langsung tersimpan tanpa approval | Medium | functional |
| TC-RBAC-025 | Selisih opname di atas ambang → wajib approval | Ambang selisih opname = Rp 500.000 | 1. Gudang input opname selisih Rp 1.000.000<br>2. Coba simpan | Selisih > ambang | Selisih masuk status menunggu approval; tidak langsung adjust | High | functional |
| TC-RBAC-026 | Selisih opname di bawah ambang → auto-adjust | Ambang = Rp 500.000 | 1. Input selisih Rp 100.000 | Selisih ≤ ambang | Adjustment otomatis tanpa approval | Medium | functional |
| TC-RBAC-027 | PO di atas nilai → approval area/owner | Batas approve Branch Manager = Rp 10.000.000 | 1. Branch Manager buat PO Rp 25.000.000<br>2. Coba approve | Nilai PO > batas | PO butuh approval area/owner; Branch Manager tidak bisa approve sendiri | High | functional |
| TC-RBAC-028 | PO di bawah nilai → Branch Manager boleh approve | Batas = Rp 10.000.000 | 1. Branch Manager approve PO Rp 5.000.000 | Nilai PO ≤ batas | PO dapat di-approve oleh Branch Manager | Medium | functional |

## 4. Pemisahan Tugas (Separation of Duties)

| ID | Judul | Prekondisi | Langkah | Data Uji | Hasil yang Diharapkan | Prioritas | Tipe |
|---|---|---|---|---|---|---|---|
| TC-RBAC-029 | Pembuat PO tidak boleh terima barang (konfigurasi aktif) | Fitur SoD PO↔GRN aktif | 1. Purchasing buat PO<br>2. Purchasing coba buat GRN atas PO yang sama | PO `PO-002` | Server balas `403` untuk `grn.create` oleh pembuat PO; penerimaan harus oleh user lain | High | functional |
| TC-RBAC-030 | Pembuat opname tidak boleh approve selisihnya | Gudang input opname | 1. Gudang buat opname<br>2. Gudang coba approve selisihnya | Opname `OP-001` | Server menolak approve oleh pembuat opname; harus manager/finance | High | negative |
| TC-RBAC-031 | Manager approve selisih opname orang lain (positif) | Ada opname menunggu approval | 1. Branch Manager approve selisih opname gudang | Opname `OP-001` menunggu | Approval berhasil oleh manager; adjustment diterapkan | High | functional |
| TC-RBAC-032 | Role dinonaktifkan → izin hilang saat token refresh | User role dihapus | 1. Admin nonaktifkan role<br>2. User akses ulang (token refresh) | Role dihapus | User kehilangan izin seketika saat token di-refresh; aksi ditolak `403` | Medium | functional |
