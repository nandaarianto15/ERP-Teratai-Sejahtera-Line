<?php

namespace Database\Seeders;

use App\Models\Asset;
use App\Models\Vessel;
use Database\Seeders\Concerns\SeedsTerataiData;
use Illuminate\Database\Seeder;

class FleetSeeder extends Seeder
{
    use SeedsTerataiData;

    public function run(): void
    {
        $this->seedFleet();
        $this->seedAssets();
    }

    private function seedFleet(): void
    {
        Vessel::updateOrCreate(
            ['vessel_name' => 'TB Syukur 01'],
            [
                'vessel_type' => 'tugboat',
                'navigation_type' => 'laut',
                'registration_number' => 'TSL-TB-0001',
                'imo' => null,
                'mmsi' => '525201001',
                'call_sign' => 'PKSA1',
                'year_built' => 2012,
                'length_m' => 24.50,
                'beam_m' => 7.20,
                'gt' => 198,
                'dwt' => 90,
                'capacity_value' => null,
                'capacity_unit' => null,
                'engine_spec' => '2 x Cummins KTA38',
                'fuel_spec' => 'Diesel',
                'fuel_baseline_lph' => 95,
                'owner' => self::COMPANY,
                'operator' => self::COMPANY,
                'base_location' => 'Sungai Kunjang, Samarinda',
                'operational_status' => 'aktif',
                'notes' => 'Tugboat operasional utama PT Teratai Sejahtera Line (DEMO DATA).',
                'last_lat' => -0.5020000,
                'last_lng' => 117.1530000,
                'last_position_at' => now()->subMinutes(12),
            ]
        );

        Vessel::updateOrCreate(
            ['vessel_name' => 'BG Syukur 03'],
            [
                'vessel_type' => 'tongkang',
                'navigation_type' => 'laut',
                'registration_number' => 'TSL-BG-0001',
                'imo' => null,
                'mmsi' => '525201002',
                'call_sign' => 'PKSB8',
                'year_built' => 2010,
                'length_m' => 60.00,
                'beam_m' => 14.00,
                'gt' => 3100,
                'dwt' => 4350,
                'capacity_value' => 4350,
                'capacity_unit' => 'ton',
                'engine_spec' => '- (ditowel)',
                'fuel_spec' => '-',
                'fuel_baseline_lph' => null,
                'owner' => self::COMPANY,
                'operator' => self::COMPANY,
                'base_location' => 'Sungai Kunjang, Samarinda',
                'operational_status' => 'aktif',
                'notes' => 'Tongkang muatan umum (GT 3100 per Master Tracker) - DEMO DATA.',
                'last_lat' => -0.4980000,
                'last_lng' => 117.1610000,
                'last_position_at' => now()->subMinutes(25),
            ]
        );
    }

    private function seedAssets(): void
    {
        $tug = $this->tug();
        $barge = $this->barge();
        $assets = [
            ['TB Syukur 01 (Tugboat)', 'kapal', 9500000000, 180, $tug->id],
            ['BG Syukur 03 (Tongkang)', 'tongkang', 6200000000, 240, $barge->id],
            ['Gudang & Kantor Sungai Kunjang', 'peralatan', 2500000000, 120, null],
            ['Kendaraan Operasional Double Cabin', 'kendaraan', 850000000, 60, null],
            ['Peralatan Bengkel & Las', 'peralatan', 1200000000, 84, null],
        ];

        foreach ($assets as [$name, $cat, $cost, $life, $vesselId]) {
            Asset::updateOrCreate(['name' => $name], [
                'category' => $cat,
                'acquisition_cost' => $cost,
                'acquisition_date' => now()->subMonths(24)->toDateString(),
                'useful_life_months' => $life,
                'salvage_value' => round($cost * 0.05),
                'accumulated_depreciation' => 0,
                'vessel_id' => $vesselId,
                'status' => 'aktif',
            ]);
        }
    }
}
