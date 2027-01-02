<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasColumn('invoices', 'pph_type')) {
            Schema::table('invoices', function (Blueprint $table) {
                $table->string('pph_type', 30)->nullable()->after('pph23_amount');
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasColumn('invoices', 'pph_type')) {
            Schema::table('invoices', function (Blueprint $table) {
                $table->dropColumn('pph_type');
            });
        }
    }
};
