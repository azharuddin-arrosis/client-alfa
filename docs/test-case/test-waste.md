# Test Case — Waste / Spoilage

Dokumen ini memuat test case untuk pencatatan waste: alasan wajib, approval, dan dampak terhadap nilai stok.

Referensi: [`../inventory/inventory.md`](../inventory/inventory.md)

Aturan bisnis: waste wajib alasan (rusak/kedaluwarsa/lainnya) + foto (opsional). Mutasi `waste_out` dengan delta negatif.

---

## 1. Pencatatan Waste

| ID | Judul | Prekondisi | Langkah | Data Uji | Hasil yang Diharapkan | Prioritas | Tipe |
|---|---|---|---|---|---|---|---|
| TC-WASTE-001 | Catat waste dengan alasan | Gudang login; stok cukup | 1. Pilih item<br>2. Input qty + alasan<br>3. Simpan | Buang `Sayur` 3 kg, alasan "rusak" | Waste tercatat; stok berkurang; mutasi `waste_out` (−3 kg) | High | functional |
| TC-WASTE-002 | Pilih alasan kedaluwarsa | Item mendekati expired | 1. Catat waste alasan "kedaluwarsa" | Buang `Susu` 2 L | Waste tercatat dengan kategori kedaluwarsa | High | functional |
| TC-WASTE-003 | Alasan wajib (tanpa alasan ditolak) | Gudang login | 1. Catat waste tanpa alasan | Alasan kosong | Sistem menolak; pesan "alasan wajib diisi" | High | negative |
| TC-WASTE-004 | Foto lampiran opsional | Gudang login | 1. Catat waste tanpa foto | Tanpa foto | Waste tetap tersimpan (foto opsional) | Low | functional |
| TC-WASTE-005 | Waste melebihi stok ditolak | Stok 2 kg | 1. Catat waste 5 kg | Waste > stok | Sistem menolak; stok tidak boleh negatif | High | negative |
| TC-WASTE-006 | Qty waste nol/negatif ditolak | Gudang login | 1. Input qty 0 | qty = 0 | Sistem menolak input tidak valid | Medium | negative |
| TC-WASTE-007 | RBAC: hanya gudang/manager boleh catat waste | Kasir login | 1. Kasir coba `stock.waste` | Kasir | Server balas `403` | High | negative |

## 2. Approval

| ID | Judul | Prekondisi | Langkah | Data Uji | Hasil yang Diharapkan | Prioritas | Tipe |
|---|---|---|---|---|---|---|---|
| TC-WASTE-008 | Waste nilai kecil auto-disetujui | Ambang waste | 1. Catat waste nilai kecil | Nilai ≤ ambang | Waste langsung berlaku; mutasi `waste_out` tercatat | High | functional |
| TC-WASTE-009 | Waste nilai besar butuh approval | Ambang waste = Rp 300.000 | 1. Catat waste Rp 1.000.000 | Nilai > ambang | Waste masuk status menunggu approval; stok belum berkurang | High | functional |
| TC-WASTE-010 | Manager approve waste besar | Waste menunggu | 1. Branch Manager approve | Waste menunggu | Approval diterima; stok berkurang; mutasi tercatat | High | functional |
| TC-WASTE-011 | Tolak waste besar → tidak ada mutasi | Waste menunggu | 1. Manager tolak | Waste menunggu | Waste ditandai ditolak; tidak ada pengurangan stok | Medium | functional |

## 3. Dampak Nilai Stok

| ID | Judul | Prekondisi | Langkah | Data Uji | Hasil yang Diharapkan | Prioritas | Tipe |
|---|---|---|---|---|---|---|---|
| TC-WASTE-012 | Nilai waste = qty × harga (moving average) | Item punya harga | 1. Catat waste | Buang 3 kg × Rp 40.000 | Nilai waste = Rp 120.000; tercatat di laporan | High | functional |
| TC-WASTE-013 | Nilai stok berkurang setelah waste | Waste disetujui | 1. Cek nilai stok | Waste 3 kg | Nilai stok berkurang sebesar nilai waste | High | functional |
| TC-WASTE-014 | Waste mengurangi stok fisik & nilai | Waste besar | 1. Cek stok & nilai setelah approve | Waste disetujui | Stok fisik dan nilai stok keduanya turun konsisten | High | functional |
| TC-WASTE-015 | Laporan waste per kategori | Beberapa waste | 1. Buka laporan waste | 1 bulan | Laporan mengelompokkan waste per alasan (rusak/kedaluwarsa/lainnya) + total nilai | Medium | functional |
| TC-WASTE-016 | Waste offline disinkronkan idempoten | Koneksi mati | 1. Catat waste offline<br>2. Sync | Waste lokal | Mutasi disinkronkan sekali, tidak dobel (client_uuid) | High | functional |
