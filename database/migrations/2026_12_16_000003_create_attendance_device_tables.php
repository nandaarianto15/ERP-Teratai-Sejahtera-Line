<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('attendances')) {
            Schema::table('attendances', function (Blueprint $table) {
                if (! Schema::hasColumn('attendances', 'taps')) {
                    $table->json('taps')->nullable();
                }
                if (! Schema::hasColumn('attendances', 'scan_count')) {
                    $table->unsignedSmallInteger('scan_count')->default(0);
                }
            });
        }

        if (! Schema::hasTable('attendance_devices')) {
            Schema::create('attendance_devices', function (Blueprint $table) {
                $table->id();
                $table->string('device_id', 64)->unique();
                $table->string('protocol', 12)->default('api'); // fk|adms|api
                $table->string('api_key', 80)->nullable();
                $table->timestamp('last_seen')->nullable();
                $table->string('last_ip', 45)->nullable();
                $table->json('info')->nullable();
                $table->json('stats')->nullable();
                $table->json('settings')->nullable();
                $table->timestamp('last_status_at')->nullable();
                $table->boolean('is_active')->default(true);
                $table->timestamps();
            });
        }

        if (! Schema::hasTable('attendance_device_users')) {
            Schema::create('attendance_device_users', function (Blueprint $table) {
                $table->id();
                $table->string('device_id', 64);
                $table->string('user_id', 64);
                $table->string('user_name')->nullable();
                $table->timestamp('last_seen')->nullable();
                $table->string('employee_type', 12)->nullable(); // abk|karyawan
                $table->unsignedBigInteger('employee_id')->nullable();
                $table->timestamps();
                $table->unique(['device_id', 'user_id']);
                $table->index(['employee_type', 'employee_id']);
            });
        }

        if (! Schema::hasTable('attendance_device_logs')) {
            Schema::create('attendance_device_logs', function (Blueprint $table) {
                $table->id();
                $table->string('device_id', 64);
                $table->string('user_id', 64)->nullable();
                $table->string('user_name')->nullable();
                $table->timestamp('scan_at');
                $table->string('kind', 12)->default('extra'); // in|out|extra
                $table->string('status', 16)->default('accepted'); // accepted|reprocessed|pending|invalid
                $table->string('employee_type', 12)->nullable();
                $table->unsignedBigInteger('employee_id')->nullable();
                $table->string('source', 20)->default('device'); // device|csv
                $table->unsignedSmallInteger('day_scans')->default(0);
                $table->unsignedSmallInteger('lines')->default(1);
                $table->json('raw')->nullable();
                $table->timestamps();
                $table->index(['device_id', 'scan_at']);
                $table->index(['status', 'scan_at']);
            });
        }

        if (! Schema::hasTable('attendance_device_commands')) {
            Schema::create('attendance_device_commands', function (Blueprint $table) {
                $table->id();
                $table->string('device_id', 64);
                $table->string('code', 60);
                $table->json('params')->nullable();
                $table->string('status', 12)->default('queued'); // queued|sent|done|failed
                $table->text('result')->nullable();
                $table->unsignedBigInteger('created_by')->nullable();
                $table->timestamps();
                $table->index(['device_id', 'status']);
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('attendance_device_commands');
        Schema::dropIfExists('attendance_device_logs');
        Schema::dropIfExists('attendance_device_users');
        Schema::dropIfExists('attendance_devices');
        if (Schema::hasTable('attendances')) {
            Schema::table('attendances', function (Blueprint $table) {
                if (Schema::hasColumn('attendances', 'taps')) {
                    $table->dropColumn('taps');
                }
                if (Schema::hasColumn('attendances', 'scan_count')) {
                    $table->dropColumn('scan_count');
                }
            });
        }
    }
};
