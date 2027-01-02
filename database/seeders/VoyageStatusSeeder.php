<?php

namespace Database\Seeders;

use App\Models\VoyageStatusOption;
use Illuminate\Database\Seeder;

class VoyageStatusSeeder extends Seeder
{
    public function run(): void
    {
        $statuses = [
            ['code' => 'planned', 'label' => 'Direncanakan', 'sort_order' => 1],
            ['code' => 'standby_bbm', 'label' => 'Standby di Area Pengisian BBM', 'sort_order' => 2],
            ['code' => 'filling_bbm', 'label' => 'Proses Pengisian BBM', 'sort_order' => 3],
            ['code' => 'to_vessel_point', 'label' => 'Selesai Pengisian BBM / Menuju Titik Vessel', 'sort_order' => 4],
            ['code' => 'filling_vessel', 'label' => 'Pengisian Vessel', 'sort_order' => 5],
            ['code' => 'document_bbm', 'label' => 'Perlengkapan Dokumen BBM', 'sort_order' => 6],
            ['code' => 'document_voyage', 'label' => 'Perlengkapan Dokumen Perjalanan', 'sort_order' => 7],
            ['code' => 'ready_for_departure', 'label' => 'Siap Berangkat', 'sort_order' => 8],
            ['code' => 'departed', 'label' => 'Berangkat', 'sort_order' => 9],
            ['code' => 'in_transit', 'label' => 'Dalam Pelayaran', 'sort_order' => 10],
            ['code' => 'arrived', 'label' => 'Tiba', 'sort_order' => 11],
            ['code' => 'to_unloading_point', 'label' => 'Menuju Titik Bongkar/Muat', 'sort_order' => 12],
            ['code' => 'anchored', 'label' => 'Titik Berlabuh', 'sort_order' => 13],
            ['code' => 'completed', 'label' => 'Selesai', 'sort_order' => 14],
            ['code' => 'delayed', 'label' => 'Tertunda', 'sort_order' => 98],
            ['code' => 'cancelled', 'label' => 'Dibatalkan', 'sort_order' => 99],
        ];

        foreach ($statuses as $status) {
            VoyageStatusOption::updateOrCreate(
                ['code' => $status['code']],
                [
                    'label' => $status['label'],
                    'sort_order' => $status['sort_order'],
                    'is_system' => true,
                    'is_active' => true,
                ]
            );
        }
    }
}
