<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // 1. Kolom bukti foto pada checklist perjalanan (kamera langsung / unggah gambar).
        if (Schema::hasTable('voyage_checklists')) {
            Schema::table('voyage_checklists', function (Blueprint $table) {
                if (! Schema::hasColumn('voyage_checklists', 'evidence_path')) {
                    $table->string('evidence_path')->nullable()->after('evidence_document_id');
                }
                if (! Schema::hasColumn('voyage_checklists', 'evidence_source')) {
                    $table->string('evidence_source', 20)->nullable()->after('evidence_path');
                }
                if (! Schema::hasColumn('voyage_checklists', 'evidence_lat')) {
                    $table->decimal('evidence_lat', 10, 7)->nullable()->after('evidence_source');
                }
                if (! Schema::hasColumn('voyage_checklists', 'evidence_lng')) {
                    $table->decimal('evidence_lng', 10, 7)->nullable()->after('evidence_lat');
                }
                if (! Schema::hasColumn('voyage_checklists', 'evidence_captured_at')) {
                    $table->timestamp('evidence_captured_at')->nullable()->after('evidence_lng');
                }
                if (! Schema::hasColumn('voyage_checklists', 'evidence_original_name')) {
                    $table->string('evidence_original_name')->nullable()->after('evidence_captured_at');
                }
            });
        }

        if (! Schema::hasTable('document_requirements')) {
            return;
        }

        $now = now();

        // 2. Penyesuaian nama persyaratan checklist.
        $renames = [
            'E_SPB' => 'Permohonan SPB/SPOG',
            'E_KONTRAK' => 'SPAL (Surat Perjanjian Angkatan Laut)',
            'E_SURAT_MUAT' => 'DSR (Draft Survey Report)',
        ];
        foreach ($renames as $code => $name) {
            DB::table('document_requirements')->where('code', $code)->update([
                'name' => $name,
                'updated_at' => $now,
            ]);
        }

        // 3. Gabungkan "Bukti Bongkar Muat" dan "Laporan Penutupan Perjalanan"
        //    menjadi satu item "Bukti Bongkar Muat & Laporan Penutupan" (bukti foto).
        $bongkar = DB::table('document_requirements')->where('code', 'F_BUKTI_BONGKAR')->first();
        $penutupan = DB::table('document_requirements')->where('code', 'F_PENUTUPAN')->first();

        $mergedId = $bongkar?->id;
        if (! $mergedId) {
            $mergedId = DB::table('document_requirements')->insertGetId([
                'code' => 'F_BUKTI_BONGKAR',
                'name' => 'Bukti Bongkar Muat & Laporan Penutupan',
                'group_code' => 'F',
                'applies_to' => 'voyage',
                'applicability' => null,
                'regulatory_reference' => null,
                'is_conditional' => false,
                'sort' => 52,
                'created_at' => $now,
                'updated_at' => $now,
            ]);
        }

        DB::table('document_requirements')->where('id', $mergedId)->update([
            'name' => 'Bukti Bongkar Muat & Laporan Penutupan',
            'group_code' => 'F',
            'applies_to' => 'voyage',
            'applicability' => null,
            'is_conditional' => false,
            'sort' => 52,
            'updated_at' => $now,
        ]);

        if ($penutupan && (int) $penutupan->id !== (int) $mergedId && Schema::hasTable('voyage_checklists')) {
            $oldRows = DB::table('voyage_checklists')->where('requirement_id', $penutupan->id)->get();
            foreach ($oldRows as $row) {
                $existing = DB::table('voyage_checklists')
                    ->where('voyage_id', $row->voyage_id)
                    ->where('requirement_id', $mergedId)
                    ->first();

                if ($existing) {
                    // Item gabungan sudah ada: pertahankan status terpenuhi bila item lama sudah terpenuhi.
                    if ($row->completion_status === 'terpenuhi' && $existing->completion_status !== 'terpenuhi') {
                        DB::table('voyage_checklists')->where('id', $existing->id)->update([
                            'completion_status' => 'terpenuhi',
                            'updated_at' => $now,
                        ]);
                    }
                    DB::table('voyage_checklists')->where('id', $row->id)->delete();
                } else {
                    DB::table('voyage_checklists')->where('id', $row->id)->update([
                        'requirement_id' => $mergedId,
                        'applicability' => 'wajib',
                        'updated_at' => $now,
                    ]);
                }
            }

            DB::table('document_requirements')->where('id', $penutupan->id)->delete();
        }

        // 4. Item checklist baru "Surat Assist" (kondisional untuk kapal tunda/tongkang).
        DB::table('document_requirements')->updateOrInsert(
            ['code' => 'E_SURAT_ASSIST'],
            [
                'name' => 'Surat Assist',
                'group_code' => 'E',
                'applies_to' => 'voyage',
                'applicability' => json_encode(['vessel_types' => ['tugboat', 'tongkang']]),
                'regulatory_reference' => null,
                'is_conditional' => true,
                'sort' => 49,
                'created_at' => $now,
                'updated_at' => $now,
            ]
        );

        // 5. Lengkapi checklist voyage aktif (non penumpang) yang belum memiliki Surat Assist.
        if (Schema::hasTable('voyage_checklists') && Schema::hasTable('voyages') && Schema::hasTable('vessels')) {
            $assist = DB::table('document_requirements')->where('code', 'E_SURAT_ASSIST')->first();
            if ($assist) {
                $activeVoyages = DB::table('voyages')
                    ->join('vessels', 'vessels.id', '=', 'voyages.vessel_id')
                    ->whereNull('voyages.deleted_at')
                    ->whereNotIn('voyages.voyage_status', ['completed', 'cancelled'])
                    ->whereIn('vessels.vessel_type', ['tugboat', 'tongkang'])
                    ->select('voyages.id')
                    ->get();

                foreach ($activeVoyages as $voyageRow) {
                    $exists = DB::table('voyage_checklists')
                        ->where('voyage_id', $voyageRow->id)
                        ->where('requirement_id', $assist->id)
                        ->exists();
                    if (! $exists) {
                        DB::table('voyage_checklists')->insert([
                            'voyage_id' => $voyageRow->id,
                            'requirement_id' => $assist->id,
                            'applicability' => 'kondisional',
                            'completion_status' => 'belum',
                            'created_at' => $now,
                            'updated_at' => $now,
                        ]);
                    }
                }
            }
        }
    }

    public function down(): void
    {
        $now = now();

        if (Schema::hasTable('document_requirements')) {
            if (Schema::hasTable('voyage_checklists')) {
                $assist = DB::table('document_requirements')->where('code', 'E_SURAT_ASSIST')->first();
                if ($assist) {
                    DB::table('voyage_checklists')->where('requirement_id', $assist->id)->delete();
                }
            }
            DB::table('document_requirements')->where('code', 'E_SURAT_ASSIST')->delete();

            // Pulihkan item lama F_PENUTUPAN.
            DB::table('document_requirements')->updateOrInsert(
                ['code' => 'F_PENUTUPAN'],
                [
                    'name' => 'Laporan Penutupan Perjalanan',
                    'group_code' => 'F',
                    'applies_to' => 'voyage',
                    'applicability' => null,
                    'regulatory_reference' => null,
                    'is_conditional' => false,
                    'sort' => 54,
                    'created_at' => $now,
                    'updated_at' => $now,
                ]
            );

            DB::table('document_requirements')->where('code', 'F_BUKTI_BONGKAR')->update([
                'name' => 'Bukti Bongkar Muat',
                'applicability' => json_encode(['vessel_types' => ['tongkang', 'tugboat']]),
                'updated_at' => $now,
            ]);

            $legacyNames = [
                'E_SPB' => 'Permohonan SPB',
                'E_KONTRAK' => 'Kontrak Pengangkutan',
                'E_SURAT_MUAT' => 'Surat Muat',
            ];
            foreach ($legacyNames as $code => $name) {
                DB::table('document_requirements')->where('code', $code)->update([
                    'name' => $name,
                    'updated_at' => $now,
                ]);
            }
        }

        if (Schema::hasTable('voyage_checklists')) {
            Schema::table('voyage_checklists', function (Blueprint $table) {
                $columns = array_values(array_filter(
                    ['evidence_path', 'evidence_source', 'evidence_lat', 'evidence_lng', 'evidence_captured_at', 'evidence_original_name'],
                    fn (string $column) => Schema::hasColumn('voyage_checklists', $column),
                ));
                if ($columns !== []) {
                    $table->dropColumn($columns);
                }
            });
        }
    }
};
