<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('invoices', function (Blueprint $table) {
            if (! Schema::hasColumn('invoices', 'receivable_category')) {
                $table->string('receivable_category', 20)->nullable()->after('invoice_kind')->index();
            }
        });

        // Backfill data lama:
        // - keagenan: invoice yang voyage-nya beraktivitas keagenan/agency, atau
        //   customer dengan catatan sektor pelayaran/keagenan (klien agen pelabuhan).
        // - supplier: sisanya (invoice non-keagenan).
        $voyageTypes = DB::table('voyages')->pluck('activity_type', 'id');
        $customerNotes = DB::table('customers')->pluck('notes', 'id');

        DB::table('invoices')
            ->select(['id', 'customer_id', 'voyage_id'])
            ->whereNull('receivable_category')
            ->orderBy('id')
            ->chunkById(200, function ($rows) use ($voyageTypes, $customerNotes) {
                foreach ($rows as $row) {
                    $activity = strtolower((string) ($voyageTypes[$row->voyage_id] ?? ''));
                    $notes = strtolower((string) ($customerNotes[$row->customer_id] ?? ''));
                    $isKeagenan = in_array($activity, ['keagenan', 'agency'], true)
                        || str_contains($notes, 'pelayaran')
                        || str_contains($notes, 'keagenan');

                    DB::table('invoices')->where('id', $row->id)->update([
                        'receivable_category' => $isKeagenan ? 'keagenan' : 'supplier',
                    ]);
                }
            }, 'id');
    }

    public function down(): void
    {
        if (Schema::hasColumn('invoices', 'receivable_category')) {
            Schema::table('invoices', function (Blueprint $table) {
                $table->dropIndex(['receivable_category']);
                $table->dropColumn('receivable_category');
            });
        }
    }
};
