<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Klasifikasi hubungan kerja & komponen payroll pada data SDM.
        Schema::table('crews', function (Blueprint $table) {
            $table->string('employment_type', 10)->default('PKWT')->after('status');
            $table->decimal('allowances', 15, 2)->default(0)->after('base_salary');
            $table->string('ptkp_status', 10)->default('TK/0')->after('employment_type');
            $table->unsignedTinyInteger('dependents')->default(0)->after('ptkp_status');
        });

        Schema::table('office_employees', function (Blueprint $table) {
            $table->string('employment_type', 10)->default('PKWTT')->after('status');
            $table->string('ptkp_status', 10)->default('TK/0')->after('employment_type');
            $table->unsignedTinyInteger('dependents')->default(0)->after('ptkp_status');
        });

        // Detail komponen payroll mengikuti alur Galangan SB.
        Schema::table('payroll_entries', function (Blueprint $table) {
            $table->string('type', 20)->default('Gaji')->after('period_id');
            $table->json('allowances_json')->nullable()->after('tunjangan');
            $table->decimal('overtime_hours', 8, 2)->default(0)->after('allowances_json');
            $table->decimal('overtime_pay', 15, 2)->default(0)->after('overtime_hours');
            $table->unsignedSmallInteger('hadir_days')->default(0)->after('overtime_pay');
            $table->unsignedSmallInteger('unpaid_days')->default(0)->after('hadir_days');
            $table->decimal('unpaid_pot', 15, 2)->default(0)->after('unpaid_days');
            $table->decimal('kasbon_pot', 15, 2)->default(0)->after('unpaid_pot');
            $table->decimal('deductions_manual', 15, 2)->default(0)->after('kasbon_pot');
            $table->decimal('bpjs_kes_kar', 15, 2)->default(0)->after('bpjs');
            $table->decimal('bpjs_kes_per', 15, 2)->default(0)->after('bpjs_kes_kar');
            $table->decimal('bpjs_tk_kar', 15, 2)->default(0)->after('bpjs_kes_per');
            $table->decimal('bpjs_tk_per', 15, 2)->default(0)->after('bpjs_tk_kar');
            $table->decimal('bruto', 15, 2)->default(0)->after('bpjs_tk_per');
            $table->boolean('pph_gross_up')->default(true)->after('pph21');
            $table->date('slip_received_at')->nullable()->after('paid_at');
        });

        Schema::create('attendances', function (Blueprint $table) {
            $table->id();
            $table->string('employee_type', 12); // abk|karyawan
            $table->unsignedBigInteger('employee_id');
            $table->date('date');
            $table->string('shift', 12)->default('Pagi');
            $table->string('status', 12)->default('Hadir'); // Hadir|Izin|Sakit|Cuti|Alpa
            $table->string('check_in', 5)->nullable();
            $table->string('check_out', 5)->nullable();
            $table->decimal('overtime', 5, 2)->default(0);
            $table->string('ot_status', 14)->nullable(); // Menunggu|Disetujui|Ditolak
            $table->string('source', 40)->default('manual');
            $table->text('notes')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->unique(['employee_type', 'employee_id', 'date', 'shift'], 'attendance_unique_row');
            $table->index(['date', 'employee_type']);
        });

        Schema::create('employee_advances', function (Blueprint $table) {
            $table->id();
            $table->string('employee_type', 12);
            $table->unsignedBigInteger('employee_id');
            $table->date('date');
            $table->decimal('amount', 15, 2);
            $table->decimal('installment', 15, 2)->default(0);
            $table->decimal('remaining', 15, 2)->default(0);
            $table->string('notes')->nullable();
            $table->timestamps();
            $table->index(['employee_type', 'employee_id']);
        });

        // BBM POS: produk & transaksi penjualan/pembelian bahan bakar.
        Schema::create('bbm_products', function (Blueprint $table) {
            $table->id();
            $table->string('code', 30)->unique();
            $table->string('name');
            $table->string('unit', 12)->default('Liter');
            $table->decimal('price_per_liter', 15, 2)->default(0);
            $table->decimal('cost_per_liter', 15, 2)->default(0);
            $table->decimal('stock_liters', 15, 2)->default(0);
            $table->decimal('min_stock', 15, 2)->default(0);
            $table->boolean('is_active')->default(true);
            $table->timestamps();
        });

        Schema::create('bbm_transactions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('bbm_product_id')->constrained('bbm_products')->cascadeOnDelete();
            $table->string('type', 12); // purchase|sale
            $table->date('date');
            $table->decimal('qty_liters', 15, 2);
            $table->decimal('price_per_liter', 15, 2);
            $table->decimal('total', 15, 2);
            $table->string('party_name')->nullable();
            $table->string('payment_method', 30)->nullable();
            $table->text('notes')->nullable();
            $table->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->index(['date', 'type']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('bbm_transactions');
        Schema::dropIfExists('bbm_products');
        Schema::dropIfExists('employee_advances');
        Schema::dropIfExists('attendances');
        Schema::table('payroll_entries', function (Blueprint $table) {
            $table->dropColumn([
                'type', 'allowances_json', 'overtime_hours', 'overtime_pay', 'hadir_days',
                'unpaid_days', 'unpaid_pot', 'kasbon_pot', 'deductions_manual',
                'bpjs_kes_kar', 'bpjs_kes_per', 'bpjs_tk_kar', 'bpjs_tk_per', 'bruto',
                'pph_gross_up', 'slip_received_at',
            ]);
        });
        Schema::table('office_employees', function (Blueprint $table) {
            $table->dropColumn(['employment_type', 'ptkp_status', 'dependents']);
        });
        Schema::table('crews', function (Blueprint $table) {
            $table->dropColumn(['employment_type', 'allowances', 'ptkp_status', 'dependents']);
        });
    }
};
