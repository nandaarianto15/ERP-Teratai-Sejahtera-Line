<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // 1) Role baru: pisahkan HR & Inventory, ganti Operasional -> Kepala Operasional.
        $now = now();
        $roles = [
            'direktur' => 'Direktur',
            'administrator' => 'Administrator',
            'hr' => 'HR',
            'inventory' => 'Inventory',
            'kepala_operasional' => 'Kepala Operasional',
            'finance' => 'Finance',
            'developer' => 'Developer',
        ];

        // Rename slug lama secara aman (jika role tujuan belum ada).
        $legacy = ['operasional' => 'kepala_operasional', 'hr_inventory' => 'hr'];
        foreach ($legacy as $old => $new) {
            $oldRow = DB::table('roles')->where('slug', $old)->first();
            $newRow = DB::table('roles')->where('slug', $new)->first();
            if ($oldRow && ! $newRow) {
                DB::table('roles')->where('id', $oldRow->id)->update(['slug' => $new, 'name' => $roles[$new], 'updated_at' => $now]);
            } elseif ($oldRow && $newRow) {
                // Gabungkan user lama ke role baru lalu hapus role lama yang kosong.
                $userIds = DB::table('role_user')->where('role_id', $oldRow->id)->pluck('user_id');
                foreach ($userIds as $uid) {
                    DB::table('role_user')->insertOrIgnore(['user_id' => $uid, 'role_id' => $newRow->id]);
                }
                DB::table('role_user')->where('role_id', $oldRow->id)->delete();
                DB::table('role_permission')->where('role_id', $oldRow->id)->delete();
                DB::table('roles')->where('id', $oldRow->id)->delete();
            }
        }

        foreach ($roles as $slug => $name) {
            $exists = DB::table('roles')->where('slug', $slug)->first();
            if ($exists) {
                DB::table('roles')->where('id', $exists->id)->update(['name' => $name, 'updated_at' => $now]);
            } else {
                DB::table('roles')->insert([
                    'slug' => $slug,
                    'name' => $name,
                    'created_at' => $now,
                    'updated_at' => $now,
                ]);
            }
        }

        // 2) Pengajuan perubahan akun: dukung create/update/delete + payload.
        Schema::table('account_change_requests', function (Blueprint $table) {
            if (! Schema::hasColumn('account_change_requests', 'payload')) {
                $table->json('payload')->nullable()->after('new_value');
            }
        });

        try {
            DB::statement('ALTER TABLE account_change_requests MODIFY user_id BIGINT UNSIGNED NULL');
        } catch (\Throwable) {
            // Beberapa driver (mis. SQLite) tidak mendukung MODIFY; abaikan bila sudah nullable.
        }

        // 3) Pengajuan perubahan hak akses role (approval hanya oleh Developer).
        if (! Schema::hasTable('role_change_requests')) {
            Schema::create('role_change_requests', function (Blueprint $table) {
                $table->id();
                $table->foreignId('role_id')->constrained()->cascadeOnDelete();
                $table->foreignId('requested_by')->nullable()->constrained('users')->nullOnDelete();
                $table->json('permissions')->nullable();
                $table->text('reason');
                $table->string('status', 20)->default('pending'); // pending | approved | rejected
                $table->foreignId('reviewed_by')->nullable()->constrained('users')->nullOnDelete();
                $table->timestamp('reviewed_at')->nullable();
                $table->text('review_notes')->nullable();
                $table->timestamps();
                $table->index(['status', 'role_id']);
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('role_change_requests');

        Schema::table('account_change_requests', function (Blueprint $table) {
            if (Schema::hasColumn('account_change_requests', 'payload')) {
                $table->dropColumn('payload');
            }
        });
    }
};
