<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Normalisasi kolom document_requirements.applicability yang sebelumnya
 * tersimpan ter-encode ganda (string JSON di dalam JSON) sehingga filter
 * kondisional (jenis kapal / navigasi / muatan) kembali bekerja.
 *
 * Idempoten & tanpa kehilangan data: hanya baris yang hasil decode-nya masih
 * berupa string JSON valid yang di-decode ulang satu tingkat.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('document_requirements')) {
            return;
        }

        foreach (DB::table('document_requirements')->whereNotNull('applicability')->get(['id', 'applicability']) as $row) {
            $decoded = json_decode((string) $row->applicability, true);
            // String JSON ganda: hasil decode masih berupa string JSON.
            if (is_string($decoded)) {
                $inner = json_decode($decoded, true);
                if (is_array($inner)) {
                    DB::table('document_requirements')->where('id', $row->id)->update([
                        'applicability' => json_encode($inner),
                    ]);
                }
            }
        }
    }

    public function down(): void
    {
        // tidak perlu dikembalikan
    }
};
