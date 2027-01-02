<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('leave_qr_tokens')) {
            Schema::create('leave_qr_tokens', function (Blueprint $table) {
                $table->id();
                $table->string('token', 80)->unique();
                $table->foreignId('created_by')->nullable()->index();
                $table->timestamp('expires_at')->index();
                $table->timestamp('revoked_at')->nullable();
                $table->timestamps();
            });
        }

        if (Schema::hasTable('leave_requests') && ! Schema::hasColumn('leave_requests', 'qr_token_id')) {
            Schema::table('leave_requests', function (Blueprint $table) {
                $table->unsignedBigInteger('qr_token_id')->nullable()->index();
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('leave_requests') && Schema::hasColumn('leave_requests', 'qr_token_id')) {
            Schema::table('leave_requests', function (Blueprint $table) {
                $table->dropColumn('qr_token_id');
            });
        }

        Schema::dropIfExists('leave_qr_tokens');
    }
};
