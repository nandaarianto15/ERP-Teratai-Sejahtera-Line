<?php

use Illuminate\Database\Migrations\Migration;

return new class extends Migration
{
    public function up(): void
    {
        // Backfill data dokumen yang sudah tersimpan agar seluruh sumber modul
        // tercatat, tidak ganda, dan tetap dapat diakses di Document Center.
        try {
            app(\App\Services\DocumentSyncService::class)->syncAll();
        } catch (\Throwable $e) {
            report($e);
        }
    }

    public function down(): void
    {
        // Sinkronisasi data bersifat idempoten dan tidak membatalkan data yang sudah ada.
    }
};
