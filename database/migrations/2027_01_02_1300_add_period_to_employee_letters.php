<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasColumn('employee_letters', 'period')) {
            Schema::table('employee_letters', function (Blueprint $table) {
                $table->string('period', 7)->nullable()->after('tanggal'); // YYYY-MM (khusus Slip Gaji)
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasColumn('employee_letters', 'period')) {
            Schema::table('employee_letters', function (Blueprint $table) {
                $table->dropColumn('period');
            });
        }
    }
};
