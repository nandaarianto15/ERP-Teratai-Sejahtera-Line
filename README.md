# Teratai Sejahtera Line ERP

ERP pelayaran untuk **PT Teratai Sejahtera Line** dengan dua kapal operasional (1 Tugboat + 1 Tongkang), dikembangkan secara independen dari project sumber Bunga Teratai.

## Stack

- Laravel 13 + Inertia (React 19 + TypeScript) + MySQL/MariaDB
- Tailwind CSS + Ant Design + Recharts + Leaflet
- PDF: `barryvdh/laravel-dompdf`, Excel: `maatwebsite/excel`
- Build: Vite 7

## Menjalankan aplikasi

```powershell
composer install
copy .env.example .env
php artisan key:generate
# Buat database MySQL `teratai_sejahtera_lines` lalu sesuaikan kredensial di .env
php artisan migrate:fresh --seed
php artisan serve          # http://127.0.0.1:8000
npm install
npm run dev                # terminal kedua (Vite)
```

Build produksi: `npm run build`. Test: `php artisan test` (database test default: `teratai_sejahtera_lines_test` di MySQL lokal, lihat `phpunit.xml`).

## Akun awal (tepat 6 akun)

| Role | Email | Password awal |
|---|---|---|
| Direktur | `direktur@tsl.co.id` | sementara (lihat file kredensial lokal) |
| Administrator | `administrator@tsl.co.id` | sementara (lihat file kredensial lokal) |
| Operasional | `operasional@tsl.co.id` | sementara (lihat file kredensial lokal) |
| Finance | `finance@tsl.co.id` | sementara (lihat file kredensial lokal) |
| HR / Inventory | `hrinventory@tsl.co.id` | sementara (lihat file kredensial lokal) |
| Developer | `devtsl@alenkosa.com` | `alenkosa123` (wajib diganti saat login pertama) |

- Password disimpan sebagai hash dan **semua akun wajib mengganti password saat login pertama** (`/ganti-password`).
- Password sementara 5 akun perusahaan dibuat acak kuat oleh seeder dan disimpan di `.credentials.local.json` (di-`.gitignore`, **jangan di-commit**). Seed ulang mempertahankan password yang sama.
- Akun Developer terpisah: akses panel `/developer`, satu-satunya role dengan batch export/download. Aktif bila `DEV_MODE=true`.

## Aturan bisnis utama

- **Armada awal**: tepat 2 kapal — `TB Syukur 01` (Tugboat) dan `BG Syukur 03` (Tongkang). Seluruh data turunan mengikuti kedua kapal ini.
- **Document Center**: tepat **18 kategori** dokumen. Upload hanya **PDF maks 5 MB** atau **JPG/PNG maks 2 MB** (validasi frontend + backend, termasuk pemeriksaan magic bytes). **Tidak ada pratinjau PDF** di seluruh aplikasi; dokumen diunduh untuk diperiksa. Pratinjau inline hanya untuk gambar JPG/PNG. Approval satu tingkat oleh Direktur.
- **Batch export/download khusus Developer**:
  - Endpoint: `GET /dokumen/export/zip`, `GET /laporan/export/batch`, `GET /analytics/export/batch`.
  - Role perusahaan (termasuk Direktur) ditolak `403` di backend dan tidak melihat tombol/checkbox batch di frontend.
  - Setiap aktivitas batch dicatat di `batch_export_logs` + jejak audit Developer, dan tampil di menu **Audit & Akun → Riwayat Batch Export**.
- **Approval satu tingkat oleh Direktur**: dokumen (submit → under_review → verify/revisi/tolak), voyage internal, dan pengajuan perubahan akun.
- **Perubahan akun administratif** (email, role, status aktif/nonaktif) diajukan Administrator melalui **Pengaturan → Users & Roles** dengan alasan, lalu disetujui/ditolak Direktur (di menu Approvals atau kartu Pengajuan Perubahan Akun). Nama boleh diubah langsung; password diubah sendiri lewat Profil.
- **Voyage**: 13 status dengan validasi transisi & gate checklist/awak di server.

## Modul

1. Dashboard & Notifikasi (data aktual dari database, menyesuaikan permission)
2. Document Center (18 kategori, versi, masa berlaku, endorsement, approval, arsip otomatis)
3. Fleet Management (7 tab: Overview, Dokumen, Riwayat Perjalanan, Awak, Pemeliharaan, Kondisi & BBM, Riwayat Aktivitas)
4. Voyage Management (13 status, SPAL, rute, checklist, manifest, berkas, biaya, riwayat, laporan)
5. Operations (peta posisi + sumber & waktu pembaruan, kondisi, servis, checklist, log, BBM manual per perjalanan)
6. Approvals (antrean, deep link, keputusan, riwayat, identitas pemberi keputusan)
7. Keuangan (invoice, piutang, hutang, kas/bank, jurnal, buku besar, laba rugi, neraca, project P&L, pajak, payroll, penyusutan aset, PO, RAB, tutup buku)
8. Inventory (gudang kantor, stok kapal, batch, mutasi, barang masuk/keluar, riwayat, BBM POS)
9. POS BBM (otorisasi keluar, meter, jumlah, harga, riwayat, pengurangan stok otomatis satu kali, relasi kapal/voyage)
10. SDM & Karyawan (ABK & karyawan kantor, PKWTT/PKWT, training, absensi, sertifikat, penempatan, riwayat, payroll, dokumen/surat)
11. Laporan & Analitik (laporan per periode, operasional, voyage, BBM, inventory, keuangan, SDM, cetak & export individual; batch hanya Developer)
12. Audit & Akun (jejak audit, riwayat login, persetujuan, batch export, perubahan akun, manajemen pengguna & RBAC)

## Keamanan

- RBAC katalog `app/Services/PermissionCatalog.php` + pivot `role_permission`; `Gate::before` menolak izin batch untuk semua role perusahaan.
- Route middleware `can:menu.*` pada seluruh modul; `EnsurePasswordChanged` memaksa ganti password pertama dan menolak akun nonaktif.
- File dokumen privat di `storage/app/private/documents` (di luar public), diunduh melalui route terautentikasi.
- Audit trail (`audit_logs`); aktivitas Developer terpisah di `dev_activity_logs`.
