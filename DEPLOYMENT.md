# Panduan Deployment Server — Teratai Sejahtera Line ERP

Panduan ini untuk server produksi **Ubuntu 22.04/24.04 + Nginx + PHP-FPM 8.3 + MySQL/MariaDB + Node.js (build asset)**.

Asumsi lokasi project di server: `/srv/www/production/TerataiSejahteraLines` (sesuaikan bila berbeda).

> **Penting:** Tersedia dua jalur seeder:
> - **`AccountSeeder`** — role, katalog izin + hak akses default (termasuk izin modul BBM `menu.bbm`, `bbm.view`, `bbm.manage`), dan 7 akun awal. Jalankan ini jika ingin database produksi bersih tanpa data bisnis.
> - **`TerataiDataSeeder`** — seluruh seeder modular yang saling terkait (perusahaan, armada, SDM, inventory, BBM, dokumen, voyage, operasional, keuangan, audit). Idempoten, aman dijalankan ulang. `DatabaseSeeder`/`php artisan db:seed` menjalankan jalur ini.

---

## 1. Kebutuhan server

- Ubuntu 22.04/24.04, akses `sudo`
- Nginx
- PHP 8.3 FPM + ekstensi: `bcmath`, `ctype`, `curl`, `dom`, `fileinfo`, `gd`, `mbstring`, `openssl`, `pdo_mysql`, `tokenizer`, `xml`, `zip`, `intl`
- Composer 2
- MySQL 8 / MariaDB 10.6+
- Node.js 20/22 + npm (hanya untuk build asset; bisa juga build di lokal lalu upload `public/build`)
- Git

Contoh instalasi paket (Ubuntu 24.04, sesuaikan versi bila perlu):

```bash
sudo apt update
sudo apt install -y nginx mysql-server git unzip curl \
  php8.3-fpm php8.3-cli php8.3-mysql php8.3-mbstring php8.3-xml php8.3-curl \
  php8.3-zip php8.3-gd php8.3-bcmath php8.3-intl php8.3-fileinfo
# Composer
curl -sS https://getcomposer.org/installer | php
sudo mv composer.phar /usr/local/bin/composer
# Node.js 20 LTS (contoh via NodeSource)
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs
```

---

## 2. Ambil kode project

```bash
sudo mkdir -p /srv/www/production
sudo chown -R $USER:www-data /srv/www/production
cd /srv/www/production
git clone <URL_REPOSITORY> TerataiSejahteraLines
cd TerataiSejahteraLines
```

Jika upload via arsip/rsync, **jangan sertakan** `.env`, `node_modules`, `vendor`, `public/hot`, `storage/logs/*`, `storage/framework/cache/*`, `storage/framework/views/*`, `storage/framework/testing/*`, `.phpunit.result.cache`.

---

## 3. Install dependency PHP & build frontend

```bash
cd /srv/www/production/TerataiSejahteraLines

composer install --no-dev --optimize-autoloader

npm ci
npm run build
# Pastikan tidak ada file public/hot (itu hanya untuk development)
rm -f public/hot
```

Opsional jika server tidak ingin install Node: jalankan `npm ci && npm run build` di komputer lokal, lalu upload folder `public/build` ke server (jangan upload `public/hot`).

---

## 4. Siapkan database MySQL

```bash
sudo mysql
```

```sql
CREATE DATABASE teratai_sejahtera_lines CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'tsl_user'@'localhost' IDENTIFIED BY 'GANTI_PASSWORD_DB_YANG_KUAT';
GRANT ALL PRIVILEGES ON teratai_sejahtera_lines.* TO 'tsl_user'@'localhost';
FLUSH PRIVILEGES;
EXIT;
```

---

## 5. Konfigurasi `.env` produksi

```bash
cp .env.production.example .env
nano .env
```

Wajib disesuaikan minimal:

```dotenv
APP_ENV=production
APP_DEBUG=false
APP_URL=https://erp.domainanda.com
APP_KEY=

DB_HOST=127.0.0.1
DB_PORT=3306
DB_DATABASE=teratai_sejahtera_lines
DB_USERNAME=tsl_user
DB_PASSWORD=GANTI_PASSWORD_DB_YANG_KUAT

DEV_MODE=true                 # false jika panel Developer tidak dipakai
DEV_EMAIL=tsldev@tsl.com
SESSION_SECURE_COOKIE=true    # aktifkan setelah HTTPS aktif
BROADCAST_CONNECTION=log      # ganti ke reverb bila realtime diaktifkan
QUEUE_CONNECTION=database
CACHE_STORE=database
```

Generate application key:

```bash
php artisan key:generate --force
```

> Simpan `APP_KEY` di tempat aman. Jangan pernah commit `.env`.

---

## 6. Izin folder

```bash
sudo chown -R www-data:www-data /srv/www/production/TerataiSejahteraLines
sudo chmod -R 775 storage bootstrap/cache
```

Pastikan folder berikut ada dan dapat ditulis `www-data`:

```bash
cd /srv/www/production/TerataiSejahteraLines
mkdir -p storage/app/private/documents storage/framework/cache/data storage/framework/sessions storage/framework/views storage/framework/testing storage/logs bootstrap/cache
sudo chown -R www-data:www-data storage bootstrap/cache
sudo chmod -R 775 storage bootstrap/cache
```

- `storage/` (termasuk `storage/framework/views`, `cache`, `sessions`)
- `bootstrap/cache/`

---

## 7. Migrasi database & seeder

```bash
php artisan migrate --force

# Pilih salah satu:
php artisan db:seed --class=AccountSeeder --force    # HANYA role, izin (termasuk izin BBM), 7 akun awal
php artisan db:seed --class=TerataiDataSeeder --force # data lengkap lintas modul yang saling terkait (idempoten)
# atau php artisan db:seed --force (sama dengan TerataiDataSeeder)
```

`AccountSeeder` membuat:
- 7 role: Direktur, Administrator, HR, Inventory, Kepala Operasional, Finance, Developer
- Katalog izin + hak akses default tiap role (termasuk modul BBM tersendiri: `menu.bbm`, `bbm.view`, `bbm.manage`)
- 7 akun awal (6 akun perusahaan + 1 akun Developer terpisah)

`TerataiDataSeeder` memanggil berurutan:
`AccountSeeder` → `CompanyMasterSeeder` → `FleetSeeder` → `HrSeeder` → `InventorySeeder` → `BbmSeeder` → `DocumentSeeder` → `VoyageSeeder` → `OperationalSeeder` → `FinanceSeeder` → `GovernanceSeeder`.
Relasi antar tabel selalu memakai data yang sudah dibuat seeder sebelumnya; tidak ada foreign key yang menggantung. Jalankan ulang aman (idempoten).

Jika database sudah pernah berisi akun dan hanya ingin menyinkronkan role/akun tanpa menghapus data:

```bash
php artisan tsl:sync-accounts --keep-passwords
```

> Jangan menjalankan `migrate:fresh` di produksi karena menghapus seluruh data.

Seeder tidak pernah menulis file kredensial plaintext ke disk (tidak ada `.credentials.local.json`), baik di lokal maupun produksi.

---

## 8. Optimasi cache Laravel

```bash
php artisan optimize
```

Perintah ini menjalankan cache config, event, route, dan view. Semua route sudah memakai controller (tidak ada closure), sehingga `route:cache` aman.

Jika mengubah `.env` atau rute, jalankan ulang:

```bash
php artisan optimize:clear
php artisan optimize
```

---

## 9. Konfigurasi Nginx

```bash
sudo cp deploy/nginx.conf.example /etc/nginx/sites-available/tsl-erp
sudo nano /etc/nginx/sites-available/tsl-erp
```

Sesuaikan:
- `server_name erp.domainanda.com;`
- `root /srv/www/production/TerataiSejahteraLines/public;`
- `fastcgi_pass unix:/run/php/php8.3-fpm.sock;` (cek `ls /run/php/`)

Aktifkan:

```bash
sudo ln -s /etc/nginx/sites-available/tsl-erp /etc/nginx/sites-enabled/tsl-erp
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t
sudo systemctl reload nginx
sudo systemctl enable --now php8.3-fpm
```

### HTTPS (disarankan)

```bash
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx -d erp.domainanda.com
```

Setelah HTTPS aktif, pastikan `.env` berisi `APP_URL=https://erp.domainanda.com` dan `SESSION_SECURE_COOKIE=true`, lalu:

```bash
php artisan config:cache
```

---

## 10. Queue worker, scheduler, dan realtime (opsional)

### Queue worker (Supervisor)

```bash
sudo apt install -y supervisor
sudo cp deploy/supervisor-queue.conf.example /etc/supervisor/conf.d/tsl-queue.conf
sudo nano /etc/supervisor/conf.d/tsl-queue.conf   # sesuaikan path/user
sudo supervisorctl reread
sudo supervisorctl update
sudo supervisorctl status
```

### Cron scheduler

```bash
sudo crontab -u www-data -e
```

Tambahkan:

```cron
* * * * * cd /srv/www/production/TerataiSejahteraLines && php artisan schedule:run >> /dev/null 2>&1
```

### Realtime Laravel Reverb (opsional)

Jika ingin sinkronisasi realtime antar-perangkat:
1. Isi `BROADCAST_CONNECTION=reverb` dan variabel `REVERB_*` di `.env`.
2. Jalankan Reverb via PM2 menggunakan `deploy/reverb.pm2.json` (sesuaikan `cwd`), atau buat service Supervisor sendiri.
3. Tambahkan blok reverse proxy `/app` di Nginx (contoh tersedia sebagai komentar di `deploy/nginx.conf.example`).

Jika tidak dipakai, biarkan `BROADCAST_CONNECTION=log`; aplikasi tetap berjalan normal dengan polling sinkronisasi.

---

## 11. Login pertama & pengisian master data

Buka `https://erp.domainanda.com`.

### Akun awal

**Akun perusahaan** (semua password: `terataisejahteraline26`):

| Role | Email |
|---|---|
| Direktur | `direktur@tsl.com` |
| Administrator | `administrator@tsl.com` |
| HR | `hr@tsl.com` |
| Inventory | `inventory@tsl.com` |
| Kepala Operasional | `operasional@tsl.com` |
| Finance | `finance@tsl.com` |

**Akun Developer (terpisah):**

| Role | Email | Password |
|---|---|---|
| Developer | `tsldev@tsl.com` | `tsldev123` |

> Segera ganti password default melalui menu **Profil Saya** setelah login, dan ganti password Developer dengan:
> `php artisan dev:account --email=tsldev@tsl.com --password='PASSWORD_BARU_YANG_KUAT' --rotate`

### Master data awal (karena tidak ada data demo)

Lakukan berurutan melalui aplikasi:
1. **Pengaturan → Profil Perusahaan**: isi identitas perusahaan, alamat, NPWP, dll.
2. **Pengaturan → Kategori Dokumen**: tambahkan kategori dokumen yang dibutuhkan.
3. **Pengaturan → Template & Nomor Surat**: sesuaikan template dan pola penomoran.
4. **Pengaturan → Master Data / Keuangan → Akun (COA)**: siapkan akun akuntansi, kas/bank, customer, supplier.
5. **Fleet Management**: tambahkan kapal.
6. **SDM & Karyawan**: tambahkan ABK/karyawan.
7. **Inventory**: tambahkan item katalog & stok.
8. **BBM** (menu tersendiri `/bbm`): tambahkan produk BBM, harga jual/beli, stok, lalu catat transaksi POS.
9. Baru lanjut ke Voyage, Document Center, Keuangan, dan modul lainnya.

---

## 12. Update / deploy versi baru

```bash
cd /srv/www/production/TerataiSejahteraLines
php artisan down --retry=60

git pull origin main

# Pastikan folder runtime ada (mencegah error "Please provide a valid cache path")
mkdir -p storage/app/private/documents storage/framework/cache/data storage/framework/sessions storage/framework/views storage/framework/testing storage/logs bootstrap/cache

composer install --no-dev --optimize-autoloader
npm ci && npm run build
rm -f public/hot

# Sinkronkan katalog izin & role (termasuk izin menu BBM), tanpa reset password akun lama
php artisan db:seed --class=AccountSeeder --force
php artisan migrate --force

php artisan optimize:clear
php artisan optimize

sudo chown -R www-data:www-data storage bootstrap/cache
sudo supervisorctl restart tsl-queue:*
# jika memakai Reverb: pm2 restart tsl-reverb

php artisan up
```

### 12.1 Dari `git pull` sampai seed ulang / menghapus data seed lama

> **Peringatan:** `migrate:fresh` **menghapus seluruh tabel/data**. Wajib backup database sebelum memilih opsi reset.

**Langkah aman setelah `git pull`:**

```bash
cd /srv/www/production/TerataiSejahteraLines

# 1) Backup database terlebih dahulu
mysqldump -u tsl_user -p --single-transaction --routines teratai_sejahtera_lines > backup_$(date +%Y%m%d_%H%M%S).sql

# 2) Ambil kode terbaru
git pull origin main

# 3) Dependency & asset produksi
composer install --no-dev --optimize-autoloader
npm ci && npm run build
rm -f public/hot

# 4) Migrasi struktur database (aman, tidak menghapus data)
php artisan migrate --force

# 5) Bersihkan & optimasi cache
php artisan optimize:clear
php artisan optimize
```

**Opsi A — Database boleh dikosongkan total (belum ada data nyata) dan ingin data lengkap hasil seeder:**

```bash
php artisan migrate:fresh --seed --force
php artisan optimize:clear
php artisan optimize
```

Hasil: seluruh tabel dibuat ulang lalu seluruh seeder modular (`TerataiDataSeeder`) dijalankan sehingga data perusahaan, armada, SDM, inventory, BBM, dokumen, voyage, operasional, keuangan, dan audit saling terkait.

Jika ingin database bersih **tanpa data bisnis** (hanya akun & izin):

```bash
php artisan migrate:fresh --force
php artisan db:seed --class=AccountSeeder --force
php artisan optimize:clear
php artisan optimize
```

> Jika `migrate:fresh` dijalankan saat ada session lama, pengguna akan diminta login ulang. Pastikan queue worker di-restart.
>
> `php artisan db:seed --class=AccountSeeder --force` pada database yang sudah berisi akun tidak mereset password akun lama (hanya mengisi password untuk akun yang belum ada), tetapi menyinkronkan katalog izin & hak akses default role.

**Opsi B — Database produksi sudah berisi data nyata (jangan reset):**

```bash
# Wajib: tambahkan izin modul BBM (menu.bbm, bbm.view, bbm.manage) & sinkronkan default role
php artisan db:seed --class=AccountSeeder --force

# Opsional: isi data lengkap yang belum ada (idempoten, tidak menggandakan data yang sudah ada)
php artisan db:seed --class=TerataiDataSeeder --force

# Atau hanya sinkronkan akun tanpa mengubah password yang sudah ada
php artisan tsl:sync-accounts --keep-passwords
```

**Restart layanan & cek:**

```bash
sudo chown -R www-data:www-data storage bootstrap/cache
sudo supervisorctl restart tsl-queue:* || true
php artisan optimize:clear && php artisan optimize
```

---

## 13. Troubleshooting singkat

| Masalah | Pemeriksaan |
|---|---|
| 500 / blank | `tail -n 100 storage/logs/laravel.log`; pastikan `storage` & `bootstrap/cache` writable |
| 502 Bad Gateway | cek `sudo systemctl status php8.3-fpm`, socket `fastcgi_pass`, dan `nginx -t` |
| Asset tidak muncul | pastikan `public/build` ada, `public/hot` tidak ada, dan `npm run build` sukses |
| Login gagal / session | `SESSION_DRIVER=database`, jalankan migrasi tabel `sessions`, cek `APP_URL` & cookie secure |
| Perubahan `.env` tidak berlaku | `php artisan optimize:clear && php artisan optimize` |
| Queue tidak jalan | `sudo supervisorctl status`; cek `/var/log/tsl-queue.log` |
| Error izin file | `sudo chown -R www-data:www-data storage bootstrap/cache` |
| Route cache error | pastikan tidak menambah route closure baru; gunakan controller |

---

## 14. Checklist keamanan produksi

- [ ] `APP_ENV=production`, `APP_DEBUG=false`
- [ ] `APP_KEY` sudah di-generate dan dibackup
- [ ] HTTPS aktif, `SESSION_SECURE_COOKIE=true`
- [ ] Password database kuat dan tidak memakai `root`
- [ ] Password default semua akun sudah diganti melalui **Profil Saya**
- [ ] Password Developer sudah dirotasi
- [ ] `.env` tidak dapat diakses publik (Nginx memblokir dotfiles)
- [ ] Backup rutin database & `storage/app/private`
- [ ] `DEV_MODE=false` bila panel Developer tidak diperlukan
- [ ] Cron scheduler & queue worker berjalan
