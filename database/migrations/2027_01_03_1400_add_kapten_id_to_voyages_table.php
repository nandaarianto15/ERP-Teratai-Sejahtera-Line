<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Penugasan kapten langsung pada perjalanan (kolom opsional). Bila kosong,
        // visibilitas kapten tetap memakai aturan penugasan awak aktif pada kapal.
        if (Schema::hasTable('voyages') && ! Schema::hasColumn('voyages', 'kapten_id')) {
            Schema::table('voyages', function (Blueprint $table) {
                $table->foreignId('kapten_id')
                    ->nullable()
                    ->after('person_in_charge')
                    ->constrained('users')
                    ->nullOnDelete();
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('voyages') && Schema::hasColumn('voyages', 'kapten_id')) {
            Schema::table('voyages', function (Blueprint $table) {
                $table->dropConstrainedForeignId('kapten_id');
            });
        }
    }
};
