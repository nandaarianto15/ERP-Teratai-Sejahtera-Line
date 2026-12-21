<?php

namespace Database\Seeders;

use App\Models\AuditLog;
use App\Models\BatchExportLog;
use App\Models\LoginHistory;
use App\Services\AuditService;
use Database\Seeders\Concerns\SeedsTerataiData;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Auth;

class GovernanceSeeder extends Seeder
{
    use SeedsTerataiData;

    public function run(): void
    {
        $this->seedAccountGovernance();
        $this->seedAuditTrail();
    }

    private function seedAccountGovernance(): void
    {
        foreach (['direktur', 'administrator', 'hr', 'inventory', 'kepala_operasional', 'finance', 'developer'] as $key) {
            $user = $this->user($key);
            LoginHistory::firstOrCreate(
                ['user_id' => $user->id, 'event' => 'login'],
                [
                    'email' => $user->email,
                    'ip_address' => '127.0.0.1',
                    'user_agent' => 'Seeder TSL',
                    'created_at' => now()->subDays(2),
                ]
            );
        }

        if (BatchExportLog::count() === 0) {
            BatchExportLog::create([
                'user_id' => $this->user('developer')->id,
                'type' => 'reports',
                'format' => 'zip',
                'params' => ['labels' => ['armada', 'rekap-nota']],
                'item_count' => 2,
                'file_name' => 'Laporan_TSL_'.now()->format('Ymd').'.zip',
                'ip_address' => '127.0.0.1',
                'created_at' => now()->subDay(),
            ]);
        }
    }

    private function seedAuditTrail(): void
    {
        if (AuditLog::count() > 0) {
            return;
        }
        $tug = $this->tug();
        $barge = $this->barge();

        Auth::login($this->user('direktur'));
        AuditService::log('created', 'company', 1, null, ['company_name' => self::COMPANY], 'Inisialisasi data awal Teratai Sejahtera Line');
        Auth::login($this->user('kepala_operasional'));
        AuditService::log('created', 'vessel', $tug->id, null, ['vessel_name' => $tug->vessel_name], 'Registrasi armada TB Syukur 01');
        AuditService::log('created', 'vessel', $barge->id, null, ['vessel_name' => $barge->vessel_name], 'Registrasi armada BG Syukur 03');
        Auth::login($this->user('finance'));
        AuditService::log('created', 'invoice', 1, null, ['note' => 'Data awal keuangan'], 'Inisialisasi transaksi keuangan');
        Auth::login($this->user('hr'));
        AuditService::log('created', 'crew', 1, null, ['note' => 'Data awal SDM'], 'Inisialisasi data awak & karyawan');
        Auth::logout();
    }
}
