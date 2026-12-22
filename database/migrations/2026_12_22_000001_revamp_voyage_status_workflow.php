<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('voyage_statuses')) {
            Schema::create('voyage_statuses', function (Blueprint $table) {
                $table->id();
                $table->string('code', 80)->unique();
                $table->string('label', 120);
                $table->unsignedSmallInteger('sort_order')->default(50);
                $table->boolean('is_system')->default(false);
                $table->boolean('is_active')->default(true);
                $table->timestamps();
            });
        }

        Schema::table('voyages', function (Blueprint $table) {
            if (! Schema::hasColumn('voyages', 'standby_duration_minutes')) {
                $table->unsignedInteger('standby_duration_minutes')->nullable()->after('voyage_status');
            }
        });

        $now = now();
        $statuses = [
            ['code' => 'planned', 'label' => 'Direncanakan', 'sort_order' => 1],
            ['code' => 'standby_bbm', 'label' => 'Standby di Area BBM', 'sort_order' => 2],
            ['code' => 'filling_bbm', 'label' => 'Proses Pengisian BBM', 'sort_order' => 3],
            ['code' => 'to_vessel_point', 'label' => 'Selesai Pengisian BBM / Menuju Titik Vessel', 'sort_order' => 4],
            ['code' => 'filling_vessel', 'label' => 'Pengisian Vessel', 'sort_order' => 5],
            ['code' => 'document_bbm', 'label' => 'Perlengkapan Dokumen BBM', 'sort_order' => 6],
            ['code' => 'document_voyage', 'label' => 'Perlengkapan Dokumen Perjalanan', 'sort_order' => 7],
            ['code' => 'ready_for_departure', 'label' => 'Siap Berangkat', 'sort_order' => 8],
            ['code' => 'departed', 'label' => 'Berangkat', 'sort_order' => 9],
            ['code' => 'in_transit', 'label' => 'Dalam Pelayaran', 'sort_order' => 10],
            ['code' => 'arrived', 'label' => 'Tiba', 'sort_order' => 11],
            ['code' => 'completed', 'label' => 'Selesai', 'sort_order' => 12],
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

        // Peta status lama -> alur status baru (data historis tetap aman).
        $legacyMap = [
            'draft' => 'planned',
            'document_preparation' => 'document_bbm',
            'internal_review' => 'document_voyage',
            'awaiting_external_approval' => 'document_voyage',
            'voyage_closure' => 'arrived',
        ];
        foreach ($legacyMap as $old => $new) {
            DB::table('voyages')->where('voyage_status', $old)->update(['voyage_status' => $new]);
        }
    }

    public function down(): void
    {
        Schema::table('voyages', function (Blueprint $table) {
            if (Schema::hasColumn('voyages', 'standby_duration_minutes')) {
                $table->dropColumn('standby_duration_minutes');
            }
        });
        Schema::dropIfExists('voyage_statuses');
    }
};
