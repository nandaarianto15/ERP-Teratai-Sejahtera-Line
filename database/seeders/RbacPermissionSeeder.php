<?php

namespace Database\Seeders;

use App\Models\Permission;
use App\Models\Role;
use App\Services\PermissionCatalog;
use Illuminate\Database\Seeder;

/**
 * Katalog permission + grant default per role perusahaan.
 * Idempoten: updateOrCreate per kode; grant disinkron ulang.
 * Hak batch (reports.batch_export, documents.batch_download) HANYA developer.
 */
class RbacPermissionSeeder extends Seeder
{
    public function run(): void
    {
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

        $defaults = PermissionCatalog::defaults();
        foreach (Role::where('slug', '!=', 'developer')->get() as $role) {
            $codes = $defaults[$role->slug] ?? [];
            // Pengaman ganda: role perusahaan tidak pernah menerima izin khusus developer.
            $codes = array_values(array_diff($codes, PermissionCatalog::DEVELOPER_ONLY));
            $role->syncPermissionCodes($codes);
        }

        PermissionCatalog::flushInitCache();
    }
}
