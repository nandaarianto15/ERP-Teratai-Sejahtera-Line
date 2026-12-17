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
php artisan migrate:fresh --seed
```

## Aturan penting

- **6 akun awal**: `direktur@tsl.com` (Direktur), `administrator@tsl.com`, `operasional@tsl.com`, `finance@tsl.com`, `hrinventory@tsl.com`, dan `devtsl@alenkosa.com` (Developer, password awal `alenkosa123`). Password awal 5 akun perusahaan adalah `password` (panel Akun awal di halaman login hanya menampilkan 5 akun ini; akun Developer tidak ditampilkan).
- Tidak ada fitur paksa ganti kata sandi saat login pertama. Login langsung ke dasbor; pengguna dapat mengganti kata sandi sendiri via menu Profil. Middleware `EnsureActiveAccount` hanya menolak akun nonaktif.
- Tidak ada role `super_admin`. Role: `direktur`, `administrator`, `operasional`, `finance`, `hr_inventory`, `developer`.
- **Batch export/download HANYA Developer**: `documents.batch_download`, `reports.batch_export`; endpoint `/dokumen/export/zip`, `/laporan/export/batch`, `/analytics/export/batch`. Ditolak `403` untuk role lain (frontend + backend). Dicatat di `batch_export_logs` dan `dev_activity_logs`.
- **Tidak ada pratinjau PDF** di seluruh aplikasi (tidak ada route `/dokumen/{id}/preview`, tidak ada iframe/modal PDF). Hanya gambar JPG/PNG (`/dokumen/{id}/gambar`) yang boleh inline. Dokumen PDF diunduh (attachment).
- **Upload dokumen**: hanya PDF maks 5 MB (`5120 KB`) dan JPG/PNG maks 2 MB (`2048 KB`), validasi ekstensi + MIME + magic bytes di backend dan ekstensi/ukuran di frontend (halaman Create & versi baru di Show).
- **Tepat 18 kategori dokumen** (A1–G2) di seeder; jangan menambah tanpa memperbarui test.
- **Tepat 2 kapal** di seeder: `TB Syukur 01` (tugboat) + `BG Syukur 03` (tongkang). Semua data turunan mengikuti keduanya.
- **Akun governance**: perubahan email/role/status oleh Administrator berupa `account_change_requests` (pending) dan hanya berlaku setelah disetujui Direktur (`/persetujuan/perubahan-akun/{id}/approve|reject`). Nama boleh langsung; password via Profil.
- **Approval satu tingkat oleh Direktur** untuk dokumen (verify/revisi/tolak) dan voyage internal.
- RBAC: katalog `app/Services/PermissionCatalog.php`; `Gate::before` → developer aktif bypass, izin batch selalu ditolak untuk non-developer, selain itu `checkPermission`. Route modul memakai middleware `can:menu.*`.
- PDF/Excel generator tetap memakai `DocumentGeneratorService` + blade `resources/views/pdf/`; kop membaca `Company`.
- Jurnal ganda hanya lewat `JournalService`.
- Audit: `AuditService::log()` (developer/impersonasi masuk `dev_activity_logs`).

## Struktur utama

- `app/Http/Controllers/` — Dashboard, Document, Fleet, Voyage, Operations, Approvals, Finance, Inventory, Hr, Payroll, Attendance, Analytics, Reports, AuditTrail, Settings, Developer.
- `app/Services/` — DocumentFileService (metadata berkas), DocumentArchiveService, DocumentCompletenessService, NumberingService, VoyageWorkflowService, CrewComplianceService, JournalService, PayrollService, ReminderService, PermissionCatalog, BatchExportLogger.
- `app/Http/Middleware/` — HandleInertiaRequests, EnsureActiveAccount, EnsureDeveloper.
- `database/seeders/TerataiDataSeeder.php` + `RbacPermissionSeeder.php`.
- Test utama: `tests/Feature/TerataiSejahteraLinesTest.php`.

## Jebakan

- **JANGAN pasang `AddLinkHeadersForPreloadedAssets`** di grup middleware `web`. Di build produksi middleware itu menulis header `Link` berisi puluhan asset (halaman dashboard ±4,4 KB, 47 entri) sehingga total header > `fastcgi_buffer_size` nginx (4 KB) dan nginx membalas **502 Bad Gateway** untuk semua halaman terautentikasi. Preload sudah ditangani tag `<link rel="modulepreload">` dari `@vite`.
- `Relation::morphMap` wajib (`voyage`, `document`).
- `AuditService::log()` return union `AuditLog|DevActivityLog`.
- PowerShell `Set-Content -Encoding UTF8` menulis BOM → fatal PHP; gunakan `[System.IO.File]::WriteAllText(..., UTF8Encoding($false))`.
- Test memakai MySQL test DB dari `phpunit.xml`; pastikan `teratai_sejahtera_lines_test` ada.
- `Role::permissionCodes()` di-cache 10 menit; `RbacPermissionSeeder` melakukan `Cache::forget` per role.
- Seeder menulis ringkasan kredensial lokal ke `.credentials.local.json` (gitignored); password awal akun perusahaan selalu `password`, Developer `alenkosa123`.
