<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('item_requests', function (Blueprint $table) {
            $table->id();
            $table->string('request_no')->unique();
            $table->foreignId('requester_id')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('vessel_id')->nullable()->constrained('vessels')->nullOnDelete();
            $table->date('needed_date')->nullable();
            $table->string('priority')->default('normal'); // normal|mendesak
            $table->text('purpose')->nullable();
            $table->text('notes')->nullable();
            $table->string('status')->default('diajukan'); // diajukan|disetujui_atasan|disetujui|ditolak|diproses|selesai
            $table->text('rejection_reason')->nullable();
            $table->foreignId('atasan_approved_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('atasan_approved_at')->nullable();
            $table->foreignId('final_approved_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('final_approved_at')->nullable();
            $table->foreignId('fulfilled_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('fulfilled_at')->nullable();
            $table->text('fulfillment_notes')->nullable();
            $table->timestamps();

            $table->index(['status', 'requester_id']);
        });

        Schema::create('item_request_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('item_request_id')->constrained('item_requests')->cascadeOnDelete();
            $table->foreignId('inventory_item_id')->nullable()->constrained('inventory_items')->nullOnDelete();
            $table->string('item_name');
            $table->text('specification')->nullable();
            $table->decimal('qty', 12, 2);
            $table->string('unit');
            $table->string('notes')->nullable();
            // Hasil tindak lanjut pemenuhan oleh Inventory.
            $table->foreignId('fulfilled_inventory_item_id')->nullable()->constrained('inventory_items')->nullOnDelete();
            $table->string('fulfilled_location')->nullable(); // keluar|kapal:{vessel_id}
            $table->string('fulfillment_status')->default('pending'); // pending|terpenuhi|non_stok
            $table->string('fulfillment_note')->nullable();
            $table->timestamp('fulfilled_at')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('item_request_items');
        Schema::dropIfExists('item_requests');
    }
};
