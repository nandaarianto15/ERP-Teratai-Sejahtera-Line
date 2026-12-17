<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        $add = function (string $table, callable $callback) {
            if (! Schema::hasTable($table)) {
                return;
            }
            Schema::table($table, function (Blueprint $blueprint) use ($callback) {
                $callback($blueprint);
            });
        };

        $add('payroll_entries', function (Blueprint $table) {
            if (! Schema::hasColumn('payroll_entries', 'wage_type')) {
                $table->string('wage_type', 12)->default('Bulanan');
            }
            if (! Schema::hasColumn('payroll_entries', 'thr_base')) {
                $table->decimal('thr_base', 15, 2)->nullable();
            }
            if (! Schema::hasColumn('payroll_entries', 'masa_bulan')) {
                $table->unsignedSmallInteger('masa_bulan')->nullable();
            }
            if (! Schema::hasColumn('payroll_entries', 'bonus_note')) {
                $table->string('bonus_note', 255)->nullable();
            }
            if (! Schema::hasColumn('payroll_entries', 'paid_method')) {
                $table->string('paid_method', 20)->nullable();
            }
            if (! Schema::hasColumn('payroll_entries', 'paid_ref')) {
                $table->string('paid_ref', 120)->nullable();
            }
            if (! Schema::hasColumn('payroll_entries', 'paid_by')) {
                $table->unsignedBigInteger('paid_by')->nullable();
            }
            if (! Schema::hasColumn('payroll_entries', 'journal_entry_id')) {
                $table->unsignedBigInteger('journal_entry_id')->nullable();
            }
        });

        $add('employee_advances', function (Blueprint $table) {
            if (! Schema::hasColumn('employee_advances', 'history')) {
                $table->json('history')->nullable();
            }
        });

        $add('crews', function (Blueprint $table) {
            if (! Schema::hasColumn('crews', 'contract_end')) {
                $table->date('contract_end')->nullable();
            }
            if (! Schema::hasColumn('crews', 'last_contract_no')) {
                $table->string('last_contract_no', 80)->nullable();
            }
            if (! Schema::hasColumn('crews', 'last_contract_start')) {
                $table->date('last_contract_start')->nullable();
            }
            if (! Schema::hasColumn('crews', 'wage_type')) {
                $table->string('wage_type', 12)->default('Bulanan');
            }
            if (! Schema::hasColumn('crews', 'marital')) {
                $table->string('marital', 10)->nullable();
            }
            if (! Schema::hasColumn('crews', 'education')) {
                $table->string('education', 30)->nullable();
            }
            if (! Schema::hasColumn('crews', 'work_start')) {
                $table->string('work_start', 5)->nullable();
            }
            if (! Schema::hasColumn('crews', 'work_end')) {
                $table->string('work_end', 5)->nullable();
            }
        });

        $add('office_employees', function (Blueprint $table) {
            if (! Schema::hasColumn('office_employees', 'birth_date')) {
                $table->date('birth_date')->nullable();
            }
            if (! Schema::hasColumn('office_employees', 'gender')) {
                $table->string('gender', 2)->nullable();
            }
            if (! Schema::hasColumn('office_employees', 'marital')) {
                $table->string('marital', 10)->nullable();
            }
            if (! Schema::hasColumn('office_employees', 'education')) {
                $table->string('education', 30)->nullable();
            }
            if (! Schema::hasColumn('office_employees', 'contract_end')) {
                $table->date('contract_end')->nullable();
            }
            if (! Schema::hasColumn('office_employees', 'last_contract_no')) {
                $table->string('last_contract_no', 80)->nullable();
            }
            if (! Schema::hasColumn('office_employees', 'last_contract_start')) {
                $table->date('last_contract_start')->nullable();
            }
            if (! Schema::hasColumn('office_employees', 'partner_contract_no')) {
                $table->string('partner_contract_no', 80)->nullable();
            }
            if (! Schema::hasColumn('office_employees', 'partner_name')) {
                $table->string('partner_name', 120)->nullable();
            }
            if (! Schema::hasColumn('office_employees', 'work_start')) {
                $table->string('work_start', 5)->nullable();
            }
            if (! Schema::hasColumn('office_employees', 'work_end')) {
                $table->string('work_end', 5)->nullable();
            }
            if (! Schema::hasColumn('office_employees', 'wage_type')) {
                $table->string('wage_type', 12)->default('Bulanan');
            }
            if (! Schema::hasColumn('office_employees', 'phone')) {
                $table->string('phone', 30)->nullable();
            }
            if (! Schema::hasColumn('office_employees', 'address')) {
                $table->string('address', 255)->nullable();
            }
            if (! Schema::hasColumn('office_employees', 'bank_account')) {
                $table->string('bank_account', 60)->nullable();
            }
        });

        $add('invoices', function (Blueprint $table) {
            if (! Schema::hasColumn('invoices', 'jasa_total')) {
                $table->decimal('jasa_total', 15, 2)->default(0);
            }
            if (! Schema::hasColumn('invoices', 'material_total')) {
                $table->decimal('material_total', 15, 2)->default(0);
            }
            if (! Schema::hasColumn('invoices', 'dpp')) {
                $table->decimal('dpp', 15, 2)->default(0);
            }
            if (! Schema::hasColumn('invoices', 'pph_rate')) {
                $table->decimal('pph_rate', 6, 3)->default(2);
            }
            if (! Schema::hasColumn('invoices', 'dp_applied')) {
                $table->decimal('dp_applied', 15, 2)->default(0);
            }
            if (! Schema::hasColumn('invoices', 'retention_pct')) {
                $table->decimal('retention_pct', 5, 2)->default(0);
            }
            if (! Schema::hasColumn('invoices', 'retention_amount')) {
                $table->decimal('retention_amount', 15, 2)->default(0);
            }
            if (! Schema::hasColumn('invoices', 'nsfp')) {
                $table->string('nsfp', 60)->nullable();
            }
            if (! Schema::hasColumn('invoices', 'tax_invoice_no')) {
                $table->string('tax_invoice_no', 60)->nullable();
            }
            if (! Schema::hasColumn('invoices', 'tax_invoice_date')) {
                $table->date('tax_invoice_date')->nullable();
            }
            if (! Schema::hasColumn('invoices', 'paid_at')) {
                $table->date('paid_at')->nullable();
            }
            if (! Schema::hasColumn('invoices', 'paid_method')) {
                $table->string('paid_method', 30)->nullable();
            }
            if (! Schema::hasColumn('invoices', 'paid_ref')) {
                $table->string('paid_ref', 120)->nullable();
            }
        });

        $add('invoice_items', function (Blueprint $table) {
            if (! Schema::hasColumn('invoice_items', 'kind')) {
                $table->string('kind', 12)->default('jasa'); // jasa|material
            }
        });

        if (! Schema::hasTable('leave_requests')) {
            Schema::create('leave_requests', function (Blueprint $table) {
                $table->id();
                $table->string('employee_type', 12); // abk|karyawan
                $table->unsignedBigInteger('employee_id');
                $table->string('type', 20); // Tahunan|Sakit|Izin|Melahirkan|Cuti Besar|Unpaid
                $table->date('from_date');
                $table->date('to_date');
                $table->unsignedSmallInteger('days')->default(0);
                $table->string('status', 24)->default('Diajukan'); // Diajukan|Disetujui Atasan|Disetujui|Ditolak
                $table->text('note')->nullable();
                $table->string('file_url', 255)->nullable();
                $table->string('supervisor_approved_by', 120)->nullable();
                $table->date('supervisor_approved_at')->nullable();
                $table->string('approved_by', 120)->nullable();
                $table->date('approved_at')->nullable();
                $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
                $table->timestamps();
                $table->index(['employee_type', 'employee_id']);
                $table->index(['from_date', 'to_date']);
            });
        }

        if (! Schema::hasTable('trainings')) {
            Schema::create('trainings', function (Blueprint $table) {
                $table->id();
                $table->string('title');
                $table->date('date');
                $table->string('provider')->nullable();
                $table->json('participants')->nullable();
                $table->string('status', 20)->default('Terjadwal');
                $table->text('notes')->nullable();
                $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
                $table->timestamps();
            });
        }

        if (! Schema::hasTable('employee_letters')) {
            Schema::create('employee_letters', function (Blueprint $table) {
                $table->id();
                $table->string('employee_type', 12);
                $table->unsignedBigInteger('employee_id');
                $table->string('jenis', 60);
                $table->string('doc_no', 80)->nullable();
                $table->string('contract_no', 80)->nullable();
                $table->date('contract_start')->nullable();
                $table->date('contract_end')->nullable();
                $table->date('tanggal');
                $table->text('isi')->nullable();
                $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
                $table->timestamps();
                $table->index(['employee_type', 'employee_id']);
            });
        }

        if (! Schema::hasTable('budgets')) {
            Schema::create('budgets', function (Blueprint $table) {
                $table->id();
                $table->string('name');
                $table->string('period', 7); // YYYY-MM
                $table->text('notes')->nullable();
                $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
                $table->timestamps();
            });
        }

        if (! Schema::hasTable('budget_lines')) {
            Schema::create('budget_lines', function (Blueprint $table) {
                $table->id();
                $table->foreignId('budget_id')->constrained('budgets')->cascadeOnDelete();
                $table->foreignId('account_id')->constrained('accounts')->restrictOnDelete();
                $table->string('description')->nullable();
                $table->decimal('amount', 15, 2)->default(0);
                $table->timestamps();
            });
        }

        if (! Schema::hasTable('period_closures')) {
            Schema::create('period_closures', function (Blueprint $table) {
                $table->id();
                $table->string('period', 7); // YYYY-MM
                $table->string('type', 12)->default('month'); // month|year
                $table->string('status', 12)->default('closed'); // closed|reopened
                $table->json('snapshot')->nullable();
                $table->timestamp('closed_at')->nullable();
                $table->unsignedBigInteger('closed_by')->nullable();
                $table->timestamp('reopened_at')->nullable();
                $table->unsignedBigInteger('reopened_by')->nullable();
                $table->timestamps();
                $table->index(['period', 'status']);
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('period_closures');
        Schema::dropIfExists('budget_lines');
        Schema::dropIfExists('budgets');
        Schema::dropIfExists('employee_letters');
        Schema::dropIfExists('trainings');
        Schema::dropIfExists('leave_requests');
    }
};
