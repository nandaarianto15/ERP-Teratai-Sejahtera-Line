<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('bbm_transactions', function (Blueprint $table) {
            if (! Schema::hasColumn('bbm_transactions', 'payment_status')) {
                $table->string('payment_status', 30)->default('belum_ditagihkan')->after('payment_method')->index();
            }
            if (! Schema::hasColumn('bbm_transactions', 'invoice_id')) {
                $table->unsignedBigInteger('invoice_id')->nullable()->after('payment_status')->index();
            }
            if (! Schema::hasColumn('bbm_transactions', 'paid_at')) {
                $table->date('paid_at')->nullable()->after('invoice_id');
            }
        });

        // Pembelian stok dianggap selesai/lunas; penjualan masuk antrean penagihan.
        DB::table('bbm_transactions')->where('type', 'purchase')->update(['payment_status' => 'lunas']);
        DB::table('bbm_transactions')->where('type', 'sale')->whereNull('payment_status')->update(['payment_status' => 'belum_ditagihkan']);
    }

    public function down(): void
    {
        Schema::table('bbm_transactions', function (Blueprint $table) {
            foreach (['paid_at', 'invoice_id', 'payment_status'] as $column) {
                if (Schema::hasColumn('bbm_transactions', $column)) {
                    $table->dropColumn($column);
                }
            }
        });
    }
};
