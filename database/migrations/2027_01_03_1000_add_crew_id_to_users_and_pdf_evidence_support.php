<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Tautan akun pengguna (khususnya role kapten) ke data awak kapal (crews).
        if (Schema::hasTable('users') && Schema::hasTable('crews')) {
            Schema::table('users', function (Blueprint $table) {
                if (! Schema::hasColumn('users', 'crew_id')) {
                    $table->foreignId('crew_id')->nullable()->after('id')->constrained('crews')->nullOnDelete();
                }
            });
        }

        // Bukti checklist kini menerima PDF selain gambar; tipe bukti diturunkan dari
        // ekstensi berkas pada evidence_path sehingga tidak memerlukan kolom tambahan.
    }

    public function down(): void
    {
        if (Schema::hasTable('users') && Schema::hasColumn('users', 'crew_id')) {
            Schema::table('users', function (Blueprint $table) {
                $table->dropConstrainedForeignId('crew_id');
            });
        }
    }
};
