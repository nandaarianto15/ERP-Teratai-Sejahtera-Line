<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Perbaiki istilah SPAL: "Surat Perjanjian Angkutan Laut" (bukan Angkatan Laut).
 */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('document_requirements')) {
            return;
        }

        DB::table('document_requirements')
            ->where('code', 'E_KONTRAK')
            ->orWhere('name', 'like', 'SPAL (Surat Perjanjian Angkatan Laut)%')
            ->update(['name' => 'SPAL (Surat Perjanjian Angkutan Laut)']);
    }

    public function down(): void
    {
        // Tidak dikembalikan: istilah yang benar adalah Angkutan Laut.
    }
};
