<?php

namespace Database\Seeders;

use App\Services\ReminderService;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Auth;

/**
 * Seeder data lengkap Teratai Sejahtera Line yang saling terkait.
 *
 * Urutan eksekusi mengikuti dependensi relasi:
 * akun/role -> master perusahaan & keuangan -> armada -> SDM/awak ->
 * inventory -> BBM -> dokumen -> voyage -> operasional -> keuangan -> audit.
 * Idempoten: aman dijalankan ulang tanpa menggandakan data.
 */
class TerataiDataSeeder extends Seeder
{
    public function run(): void
    {
        $this->call([
            AccountSeeder::class,
            CompanyMasterSeeder::class,
            FleetSeeder::class,
            HrSeeder::class,
            InventorySeeder::class,
            BbmSeeder::class,
            DocumentSeeder::class,
            VoyageSeeder::class,
            OperationalSeeder::class,
            FinanceSeeder::class,
            GovernanceSeeder::class,
        ]);

        Auth::logout();
        app(ReminderService::class)->sync();
    }
}
