<?php

namespace Database\Seeders;

use App\Models\Permission;
use App\Models\Role;
use App\Services\AccountProvisioningService;
use App\Services\PermissionCatalog;
use Illuminate\Database\Seeder;

/**
 * Satu-satunya seeder aplikasi: role, katalog izin, hak akses default role,
 * dan akun awal (7 akun perusahaan + 1 Developer).
 *
 * Tidak ada data demo. Database produksi mulai bersih; master data diisi
 * melalui halaman aplikasi setelah login.
 *
 * Catatan produksi: seeder ini hanya mengisi password default untuk akun yang
 * BELUM ada; password akun yang sudah ada tidak diubah otomatis (gunakan
 * `php artisan tsl:sync-accounts` bila memang ingin reset password).
 */
class AccountSeeder extends Seeder
{
    public function run(): void
    {
        // 1) Role + akun awal (akun baru memakai password default ter-hash).
        AccountProvisioningService::sync(resetPasswords: false);

        // 2) Katalog izin kanonik.
        $sort = 0;
        foreach (PermissionCatalog::all() as $perm) {
            Permission::updateOrCreate(
                ['code' => $perm['code']],
                [
                    'label' => $perm['label'],
                    'module' => $perm['module'],
                    'action' => $perm['action'],
                    'description' => $perm['description'],
                    'sort' => $sort++,
                ]
            );
        }

        // 3) Hak akses default tiap role perusahaan (Developer bypass, tanpa pivot).
        $defaults = PermissionCatalog::defaults();
        foreach (Role::where('slug', '!=', 'developer')->get() as $role) {
            $codes = $defaults[$role->slug] ?? [];
            // Kapten / Awak Kapal: boleh membuka menu Perjalanan (daftar & detail hanya
            // voyage yang ditugaskan; buat/edit/hapus tetap ditolak oleh VoyagePolicy).
            if ($role->slug === 'kapten') {
                $codes = [...$codes, 'menu.voyages', 'voyages.view'];
            }
            // Pengaman ganda: role perusahaan tidak pernah menerima izin khusus Developer.
            $codes = array_values(array_unique(array_diff($codes, PermissionCatalog::DEVELOPER_ONLY)));
            $role->syncPermissionCodes($codes);
        }

        PermissionCatalog::flushInitCache();
    }
}
