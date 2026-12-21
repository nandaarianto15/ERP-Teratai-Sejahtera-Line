# Teratai Sejahtera Line ERP

ERP pelayaran untuk **PT Teratai Sejahtera Line**, dikembangkan secara independen dari project sumber Bunga Teratai.

## Stack

- Laravel 13 + Inertia (React 19 + TypeScript) + MySQL/MariaDB
- Tailwind CSS + Ant Design + Recharts + Leaflet
- PDF: `barryvdh/laravel-dompdf`, Excel: `maatwebsite/excel`
- Build: Vite 7

## Menjalankan lokal

```powershell
composer install
copy .env.example .env
php artisan key:generate
# Buat database MySQL `teratai_sejahtera_lines` lalu sesuaikan kredensial di .env
php artisan migrate --seed
php artisan serve          # http://127.0.0.1:8000
npm install
npm run dev                # terminal kedua (Vite)
```

Build produksi: `npm run build`. Test: `php artisan test` (database test default: `teratai_sejahtera_lines_test` di MySQL lokal, lihat `phpunit.xml`).

## Deployment server

Panduan lengkap step-by-step tersedia di **[DEPLOYMENT.md](DEPLOYMENT.md)**.
File pendukung:
- `.env.production.example`
- `deploy/nginx.conf.example`
- `deploy/supervisor-queue.conf.example`
- `deploy/reverb.pm2.json` (opsional realtime)

## Seeder

Seeder modular yang saling berkaitan (semua idempoten, aman dijalankan ulang):

| Seeder | Isi |
|---|---|
| `AccountSeeder` | 7 role, katalog izin + hak akses default, 7 akun awal |
| `CompanyMasterSeeder` | Profil perusahaan, pengaturan, 18 kategori & requirement dokumen, COA, kas/bank, katalog jasa, template dokumen, customer & supplier |
| `FleetSeeder` | 2 kapal (TB Syukur 01 & BG Syukur 03) + aset tetap |
| `HrSeeder` | 13 awak + sertifikat/penempatan, 8 karyawan kantor, training, cuti, absensi, kasbon, hours of rest, sijil |
| `InventorySeeder` | 18 item katalog, saldo stok kantor/kapal, batch kedaluwarsa |
| `BbmSeeder` | Produk BBM (Solar/MDO) + transaksi POS penjualan/pembelian, stok konsisten |
| `DocumentSeeder` | Dokumen perusahaan & kapal + approval dokumen terverifikasi |
| `VoyageSeeder` | 15 voyage (13 status), relasi tugboat-tongkang, muatan, checklist, dokumen voyage, approval, safety check |
| `OperationalSeeder` | Posisi kapal, kondisi, servis, fuel log + analisis BBM, pemakaian sparepart, mutasi stok, PO |
| `FinanceSeeder` | Jurnal, invoice + pembayaran, bill + pembayaran, RAB, tutup buku, payroll, penyusutan aset, pajak |
| `GovernanceSeeder` | Riwayat login, log batch export, audit trail |
| `TerataiDataSeeder` | Orkestrator yang memanggil seluruh seeder di atas sesuai urutan dependensi |

Perintah:
- `php artisan migrate --seed` / `php artisan db:seed --force` → menjalankan seluruh seeder (`DatabaseSeeder` → `TerataiDataSeeder`).
- `php artisan db:seed --class=AccountSeeder --force` → hanya role, izin, dan akun awal (tanpa data bisnis).
- `php artisan db:seed --class=TerataiDataSeeder --force` → data lengkap yang saling terkait.
- Sinkronisasi akun/role pada database yang sudah ada: `php artisan tsl:sync-accounts --keep-passwords`.

Seeder tidak menulis file kredensial plaintext ke disk.

## Role & akun awal (tepat 7 akun)

| Role | Email | Password awal |
|---|---|---|
| Direktur | `direktur@tsl.com` | `terataisejahteraline26` |
| Administrator | `administrator@tsl.com` | `terataisejahteraline26` |
| HR | `hr@tsl.com` | `terataisejahteraline26` |
| Inventory | `inventory@tsl.com` | `terataisejahteraline26` |
| Kepala Operasional | `operasional@tsl.com` | `terataisejahteraline26` |
| Finance | `finance@tsl.com` | `terataisejahteraline26` |
| Developer (terpisah) | `tsldev@tsl.com` | `tsldev123` |

- Password disimpan sebagai hash (bcrypt). Tidak ada kewajiban ganti kata sandi saat login pertama; pengguna dapat mengganti password sendiri kapan saja melalui menu **Profil Saya**. Login langsung masuk ke dashboard.
- Halaman login memiliki tombol tampilkan/sembunyikan kata sandi (ikon mata).
- Panel akun awal di halaman login sudah dihapus. Pendaftaran publik (`/register`) dinonaktifkan.
- Akun Developer terpisah: akses panel `/developer` (aktif bila `DEV_MODE=true`), satu-satunya role dengan batch export/download.
- Seeder tidak menulis file kredensial plaintext ke disk (aman untuk server produksi).

## RBAC & tata kelola akun

Role: **Direktur, Administrator, HR, Inventory, Kepala Operasional, Finance, Developer**.

- **Administrator memiliki akses seperti Direktur** (seluruh modul bisnis, persetujuan, dan Pengaturan), tanpa hak batch Developer.
- **Direktur & Administrator memiliki fitur Pengaturan yang sama**: melihat daftar akun & role serta **mengajukan** penambahan/perubahan/penghapusan akun dan perubahan hak akses role kepada Developer. Keduanya tidak dapat menerapkan langsung.
- **Developer** satu-satunya yang dapat mengelola akun & role secara langsung di **Pengaturan** sekaligus menyetujui/menolak pengajuan (di Pengaturan atau **Developer Console → Persetujuan**).
- Matriks izin kanonik: `app/Services/PermissionCatalog.php`; pembatasan diterapkan di backend (`Gate`, middleware `can:menu.*`, policy, `ModuleAccessService`) dan frontend (menu, tombol, dashboard per role).
- Dashboard berbeda untuk setiap role dengan data, statistik, aktivitas, dan shortcut sesuai kewenangannya. Dashboard **Direktur & Administrator menampilkan sisi keuangan terlebih dahulu** (kas/bank, piutang, hutang, pendapatan, biaya, laba, aging).
- Universal Search (`/search`) hanya mencari data dari modul yang boleh diakses role pengguna.
- Footer sidebar menampilkan blok **Notifikasi** (Belum Dibaca, Reminder Dokumen, Workflow & Operasional, Lihat semua notifikasi).
- Laporan & Analytics dibatasi tab/label/data sesuai izin role.

## Aturan bisnis utama

- **Document Center**: upload hanya **PDF maks 5 MB** atau **JPG/PNG maks 2 MB** (validasi frontend + backend + magic bytes). Tidak ada pratinjau PDF; pratinjau inline hanya gambar. Approval satu tingkat oleh Direktur/Administrator.
- **Batch export/download khusus Developer**: `/dokumen/export/zip`, `/laporan/export/batch`, `/analytics/export/batch`; role lain ditolak `403`.
- **Approval satu tingkat oleh Direktur/Administrator**: dokumen (submit → under_review → verify/revisi/tolak) dan voyage internal.
- **Voyage**: 13 status dengan validasi transisi & gate checklist/awak di server. Tombol pembaruan status di detail voyage berlabel **Perbarui Status Perjalanan**.
- **Urutan sidebar** mengikuti alur kerja: Dashboard → Persiapan & Kepatuhan (Fleet, Document Center) → SDM & Payroll → Operasional Pelayaran (Voyage, Operations, Inventory, BBM, Approvals) → Keuangan & Analitik → Administrasi Sistem.
- **BBM adalah modul tersendiri** (`/bbm`, izin `menu.bbm` + `bbm.view`/`bbm.manage`), dipisahkan dari tab Inventory. Role Inventory dapat mengelola BBM, Kepala Operasional hanya melihat, Direktur/Administrator akses penuh.

## Modul

1. Dashboard per role & Notifikasi (dropdown topbar maks. 5 terbaru + "Lihat Semua")
2. Document Center
3. Fleet Management
4. SDM & Karyawan, Absensi, Payroll
5. Voyage Management
6. Operations
7. Inventory
7a. BBM (modul tersendiri: POS penjualan/pembelian, produk & harga, laporan/export CSV)
8. Approvals (dokumen & voyage)
9. Keuangan
10. Analytics (lintas modul, dibatasi per role)
11. Laporan & Export (individual untuk role sesuai izin; batch hanya Developer)
12. Audit & Akun, Pengaturan, Developer Console (termasuk Persetujuan pengajuan akun/role)

## Keamanan

- RBAC katalog `app/Services/PermissionCatalog.php` + pivot `role_permission`; `Gate::before` menolak izin batch untuk semua role perusahaan.
- Route middleware `can:menu.*`; `EnsureActiveAccount` menolak akun nonaktif.
- File dokumen privat di `storage/app/private/documents`, diunduh melalui route terautentikasi.
- Audit trail (`audit_logs`); aktivitas Developer terpisah di `dev_activity_logs`.
