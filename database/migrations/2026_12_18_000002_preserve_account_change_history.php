<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Riwayat pengajuan akun harus tetap ada meskipun akun target dihapus.
        try {
            Schema::table('account_change_requests', function (Blueprint $table) {
                $table->dropForeign(['user_id']);
            });
        } catch (\Throwable) {
            // FK mungkin sudah tidak ada.
        }

        try {
            Schema::table('account_change_requests', function (Blueprint $table) {
                $table->foreign('user_id')->references('id')->on('users')->nullOnDelete();
            });
        } catch (\Throwable) {
            // Biarkan bila driver tidak mendukung perubahan FK.
        }
    }

    public function down(): void
    {
        try {
            Schema::table('account_change_requests', function (Blueprint $table) {
                $table->dropForeign(['user_id']);
            });
            Schema::table('account_change_requests', function (Blueprint $table) {
                $table->foreign('user_id')->references('id')->on('users')->cascadeOnDelete();
            });
        } catch (\Throwable) {
        }
    }
};
