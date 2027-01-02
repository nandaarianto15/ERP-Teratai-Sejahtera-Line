<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('voyages')) {
            Schema::table('voyages', function (Blueprint $table) {
                if (! Schema::hasColumn('voyages', 'vessel_filling_duration_minutes')) {
                    $table->unsignedInteger('vessel_filling_duration_minutes')->nullable()->after('standby_duration_minutes');
                }
                if (! Schema::hasColumn('voyages', 'vessel_filling_started_at')) {
                    $table->timestamp('vessel_filling_started_at')->nullable()->after('vessel_filling_duration_minutes');
                }
            });
        }

        if (! Schema::hasTable('voyage_statuses')) {
            return;
        }

        $now = now();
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
            DB::table('voyage_statuses')->updateOrInsert(
                ['code' => $status['code']],
                [
                    'label' => $status['label'],
                    'sort_order' => $status['sort_order'],
                    'is_system' => true,
                    'is_active' => true,
                    'created_at' => $now,
                    'updated_at' => $now,
                ]
            );
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('voyage_statuses')) {
            DB::table('voyage_statuses')->whereIn('code', ['to_unloading_point', 'anchored'])->delete();
            $now = now();
            DB::table('voyage_statuses')->where('code', 'standby_bbm')->update([
                'label' => 'Standby di Area BBM',
                'updated_at' => $now,
            ]);
            DB::table('voyage_statuses')->where('code', 'completed')->update([
                'sort_order' => 12,
                'updated_at' => $now,
            ]);
        }

        if (Schema::hasTable('voyages')) {
            Schema::table('voyages', function (Blueprint $table) {
                $columns = array_values(array_filter(
                    ['vessel_filling_duration_minutes', 'vessel_filling_started_at'],
                    fn (string $column) => Schema::hasColumn('voyages', $column),
                ));
                if ($columns !== []) {
                    $table->dropColumn($columns);
                }
            });
        }
    }
};
