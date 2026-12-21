# AGENTS.md — Teratai Sejahtera Line ERP

## Apa ini

ERP pelayaran **PT Teratai Sejahtera Line** (Samarinda) — pengembangan independen dari project sumber Bunga Teratai.
Stack: **Laravel 13 + Inertia (React 19 + TypeScript) + MySQL/MariaDB + Tailwind + Ant Design + Recharts + Leaflet**. Bahasa UI Indonesia, timezone Asia/Makassar (WITA).

## Perintah

```powershell
php artisan serve              # http://127.0.0.1:8000
npm run dev                    # Vite dev (terminal kedua)
npm run build                  # tsc && vite build (wajib sebelum selesai)
php artisan test               # test suite (MySQL test DB teratai_sejahtera_lines_test)
php artisan migrate --seed       # DatabaseSeeder -> TerataiDataSeeder (semua seeder modular, idempoten)
php artisan db:seed --class=AccountSeeder --force   # hanya role, izin, 7 akun (tanpa data bisnis)
php artisan tsl:sync-accounts    # sinkronkan 7 role & akun awal (idempoten, aman untuk data lama)
```

## Aturan penting

- **7 role**: `direktur`, `administrator`, `hr`, `inventory`, `kepala_operasional`, `finance`, `developer`. Tidak ada role `super_admin` / `hr_inventory` / `operasional`.
- **7 akun awal** (6 perusahaan + 1 Developer):
  - `direktur@tsl.com` (Direktur, nama tampilan "Direktur"), `administrator@tsl.com`, `hr@tsl.com`, `inventory@tsl.com`, `operasional@tsl.com` (Kepala Operasional), `finance@tsl.com` — password awal default `terataisejahteraline26`.
  - Developer: `tsldev@tsl.com` / `tsldev123` (panel `/developer`, hanya aktif bila `DEV_MODE=true`).
- **Password default**: seluruh akun perusahaan memakai `terataisejahteraline26`; akun Developer `tsldev123`. Password selalu di-hash. **Tidak ada fitur paksa ganti sandi saat login pertama** (`must_change_password=false`; route `/ganti-password` dan middleware `EnsurePasswordChanged` sudah dihapus). Pengguna tetap dapat mengganti sandi sendiri via Profil. Tidak ada pendaftaran publik (`/register` 404).
- **Akses Administrator = Direktur** (seluruh modul bisnis & tindakan, termasuk persetujuan dokumen/voyage dan Pengaturan), tanpa izin batch Developer.
- **Fitur Pengaturan Direktur & Administrator sama**: melihat daftar akun/role serta **mengajukan** penambahan/perubahan (nama/email/role/status)/penghapusan akun (`account_change_requests`, tipe `create|update|delete` + payload) dan perubahan hak akses role (`role_change_requests`) kepada Developer. Keduanya tidak dapat menerapkan langsung atau memutuskan pengajuan.
- **Hanya Developer yang dapat mengelola akun & role langsung di Pengaturan** (`storeUser`, `updateUser`, `deleteUser`, `updateRolePermissions` menerapkan langsung bila aktor Developer aktif) dan menyetujui/menolak pengajuan melalui `/developer?tab=persetujuan` atau tombol review di Pengaturan. Akun baru dari pengajuan/dibuat Developer memakai password default ter-hash.
- Profil pengguna hanya untuk ganti password; ubah nama/email/hapus akun ditolak di backend.
- **Batch export/download HANYA Developer**: `documents.batch_download`, `reports.batch_export`; endpoint `/dokumen/export/zip`, `/laporan/export/batch`, `/analytics/export/batch`. Ditolak `403` untuk role lain (frontend + backend). Dicatat di `batch_export_logs` dan `dev_activity_logs`.
- **Tidak ada pratinjau PDF** di seluruh aplikasi. Hanya gambar JPG/PNG (`/dokumen/{id}/gambar`) yang boleh inline. Dokumen PDF diunduh (attachment).
- **Upload dokumen**: hanya PDF maks 5 MB (`5120 KB`) dan JPG/PNG maks 2 MB (`2048 KB`), validasi ekstensi + MIME + magic bytes di backend dan ekstensi/ukuran di frontend.
- **Modul BBM terpisah dari Inventory**: route `/bbm` (`BbmController`, `Pages/Bbm/Index.tsx`), izin `menu.bbm`, `bbm.view`, `bbm.manage`. Tab BBM sudah dihapus dari `/inventory`; Inventory tidak lagi mengirim prop `bbm`. Default: Direktur/Administrator penuh, role `inventory` dapat `menu.bbm` + `bbm.view` + `bbm.manage`, `kepala_operasional` dapat `menu.bbm` + `bbm.view`.
- **Seeder modular saling terkait**: `AccountSeeder` (7 role, katalog izin + default, 7 akun) lalu `TerataiDataSeeder` memanggil `CompanyMasterSeeder` → `FleetSeeder` → `HrSeeder` → `InventorySeeder` → `BbmSeeder` → `DocumentSeeder` → `VoyageSeeder` → `OperationalSeeder` → `FinanceSeeder` → `GovernanceSeeder`. Semua idempoten; `DatabaseSeeder` memanggil `TerataiDataSeeder`. `AccountSeeder` tetap tidak membuat data bisnis.
- **Approval satu tingkat oleh Direktur/Administrator** untuk dokumen (verify/revisi/tolak) dan voyage internal. Approvals tidak lagi memuat pengajuan akun.
- **Dashboard berbeda per role** (`DashboardController` → `Pages/Dashboard.tsx` + `Pages/Dashboard/*Dashboard.tsx`), payload hanya berisi data yang boleh diakses role tersebut. Dashboard **Direktur & Administrator fokus keuangan terlebih dahulu** (KPI kas/piutang/hutang/pendapatan/biaya/laba, grafik, rekening, aging, daftar piutang/hutang), lalu operasional/persetujuan/tata kelola; role lain mendapat dashboard eksekutif sesuai bidangnya.
- **Universal Search** (`/search?q=`) mengembalikan grup data sesuai izin `menu.*` + view; topbar notifikasi maksimal 5 terbaru + "Lihat Semua"; **footer sidebar menampilkan blok Notifikasi** (Belum Dibaca, Reminder Dokumen, Workflow & Operasional, Lihat semua notifikasi).
- **Laporan & Analytics dibatasi per role** melalui `ModuleAccessService` (tab, label export, dan payload data yang tidak diizinkan tidak dikirim).
- RBAC: katalog `app/Services/PermissionCatalog.php`; `Gate::before` → developer aktif bypass, izin batch selalu ditolak untuk non-developer, selain itu `checkPermission`. Route modul memakai middleware `can:menu.*`.
- PDF/Excel generator tetap memakai `DocumentGeneratorService` + blade `resources/views/pdf/`; kop membaca `Company`.
- Jurnal ganda hanya lewat `JournalService`.
- Audit: `AuditService::log()` (developer/impersonasi masuk `dev_activity_logs`).

## Struktur utama

- `app/Http/Controllers/` — Dashboard, Search, Document, Fleet, Voyage, Operations, Approvals, Finance, Inventory, Bbm, Hr, Payroll, Attendance, Analytics, Reports, AuditTrail, Settings, Developer.
- `app/Services/` — PermissionCatalog, AccountProvisioningService, ModuleAccessService, DocumentFileService, DocumentArchiveService, DocumentCompletenessService, NumberingService, VoyageWorkflowService, CrewComplianceService, JournalService, PayrollService, ReminderService, BatchExportLogger.
- `app/Http/Middleware/` — HandleInertiaRequests, EnsureActiveAccount, EnsureDeveloper.
- `database/seeders/` — `AccountSeeder`, `TerataiDataSeeder`, `CompanyMasterSeeder`, `FleetSeeder`, `HrSeeder`, `InventorySeeder`, `BbmSeeder`, `DocumentSeeder`, `VoyageSeeder`, `OperationalSeeder`, `FinanceSeeder`, `GovernanceSeeder`, `DatabaseSeeder`, helper `Concerns/SeedsTerataiData.php`.
- Deployment server: `DEPLOYMENT.md`, `.env.production.example`, `deploy/nginx.conf.example`, `deploy/supervisor-queue.conf.example`, `deploy/reverb.pm2.json`.
- Test utama: `tests/Feature/TerataiSejahteraLinesTest.php`.

## Jebakan

- **JANGAN pasang `AddLinkHeadersForPreloadedAssets`** di grup middleware `web` (header `Link` > buffer nginx → 502).
- `Relation::morphMap` wajib (`voyage`, `document`).
- `AuditService::log()` return union `AuditLog|DevActivityLog`.
- PowerShell `Set-Content -Encoding UTF8` di PS5 menulis BOM → fatal PHP; gunakan `[System.IO.File]::WriteAllText(..., UTF8Encoding($false))`.
- Test memakai MySQL test DB dari `phpunit.xml`; pastikan `teratai_sejahtera_lines_test` ada.
- `Role::permissionCodes()` di-cache 10 menit; `AccountSeeder` memanggil `syncPermissionCodes` (otomatis `Cache::forget` per role).
- Service worker PWA didaftarkan di `/sw.js` (route `ServiceWorkerController` menyajikan `public/build/sw.js` dengan header `Service-Worker-Allowed: /`).
- Seeder tidak menulis file kredensial plaintext ke disk; kredensial awal hanya didokumentasikan di README/DEPLOYMENT.md.
- Route `/` dan `/sw.js` memakai controller (bukan closure) agar `php artisan route:cache` / `optimize` berhasil.
