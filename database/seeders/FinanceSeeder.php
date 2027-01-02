<?php

namespace Database\Seeders;

use App\Models\Account;
use App\Models\Asset;
use App\Models\AssetDepreciation;
use App\Models\Bill;
use App\Models\BillPayment;
use App\Models\Budget;
use App\Models\BudgetLine;
use App\Models\CashAccount;
use App\Models\CashTransaction;
use App\Models\Customer;
use App\Models\Invoice;
use App\Models\InvoiceItem;
use App\Models\JournalEntry;
use App\Models\Payment;
use App\Models\PaymentSchedule;
use App\Models\PayrollPeriod;
use App\Models\PeriodClosure;
use App\Models\PurchaseOrder;
use App\Models\ServiceCatalog;
use App\Models\Supplier;
use App\Models\Voyage;
use App\Models\WithholdingTax;
use App\Services\JournalService;
use App\Services\PayrollService;
use Database\Seeders\Concerns\SeedsTerataiData;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Auth;

class FinanceSeeder extends Seeder
{
    use SeedsTerataiData;

    public function run(): void
    {
        $finance = $this->user('finance');
        Auth::login($finance);

        $this->seedFinanceHistory($finance->id);
        $this->seedPayrollHistory($finance->id);
        $this->seedAssetDepreciations($finance->id);
        $this->seedTaxPayments($finance->id);

        Auth::logout();
    }

    private function seedFinanceHistory(int $financeId): void
    {
        $journal = app(JournalService::class);
        $tug = $this->tug();
        $bank = CashAccount::where('name', 'Bank BRI Operasional')->firstOrFail();

        if (! JournalEntry::where('memo', 'like', 'Modal disetor awal%')->exists()) {
            $journal->post(
                [
                    ['account' => '1002', 'debit' => 1250000000],
                    ['account' => '1001', 'debit' => 75000000],
                    ['account' => '1003', 'debit' => 1000000000],
                    ['account' => '3000', 'credit' => 2325000000],
                ],
                'Modal disetor awal PT Teratai Sejahtera Line',
                'manual',
                null,
                now()->subMonths(6)->toDateString(),
            );
        }

        $completedVoyages = Voyage::where('voyage_status', 'completed')->orderBy('id')->get();
        $services = ServiceCatalog::where('kind', 'pendapatan')->get();

        if (Invoice::count() === 0) {
            for ($i = 0; $i < 14; $i++) {
                $monthOffset = $i % 4;
                $issue = now()->subMonths($monthOffset)->subDays(($i * 2) % 20 + 1);
                if ($issue->gt(now())) {
                    $issue = now()->subDays($i + 1);
                }
                $customer = Customer::orderBy('id')->get()->get($i % max(Customer::count(), 1));
                $service = $services->get($i % max($services->count(), 1));
                $qty = 1;
                $price = (float) $service->default_price + (($i % 4) * 2500000);
                $voyage = $completedVoyages->get($i % max($completedVoyages->count(), 1));

                $subtotal = $qty * $price;
                $ppn = round($subtotal * 0.11);
                $pph23 = $i % 2 === 0 ? round($subtotal * 0.02) : 0;
                $total = $subtotal + $ppn - $pph23;

                $invoice = Invoice::create([
                    'number' => sprintf('INV-%d-%04d', $issue->year, $i + 1),
                    'customer_id' => $customer->id,
                    'voyage_id' => $voyage?->id,
                    'vessel_id' => $voyage?->vessel_id ?? $tug->id,
                    'issue_date' => $issue->toDateString(),
                    'due_date' => $issue->copy()->addDays(14)->toDateString(),
                    'status' => 'unpaid',
                    'subtotal' => $subtotal,
                    'ppn_rate' => 11,
                    'ppn_amount' => $ppn,
                    'pph23_amount' => $pph23,
                    'pph_rate' => $pph23 > 0 ? 2 : 0,
                    'total' => $total,
                    'paid_amount' => 0,
                    'created_by' => $financeId,
                    'receivable_category' => Invoice::resolveReceivableCategory(null, (int) $customer->id, $voyage?->id ? (int) $voyage->id : null),
                    'notes' => 'jasa '.$service->name.($voyage ? ' untuk '.$voyage->voyage_code : ''),
                    'dpp' => $subtotal,
                    'jasa_total' => $subtotal,
                ]);
                InvoiceItem::create([
                    'invoice_id' => $invoice->id,
                    'service_catalog_id' => $service->id,
                    'description' => $service->name,
                    'qty' => $qty,
                    'price' => $price,
                    'amount' => $subtotal,
                    'kind' => 'jasa',
                ]);

                $journal->post(
                    [
                        ['account' => '1100', 'debit' => $total],
                        ...($pph23 > 0 ? [['account' => '2101', 'debit' => $pph23]] : []),
                        ['account' => match ($service->name) {
                            'Sewa Tongkang' => '4100',
                            'Jasa Bongkar Muat' => '4300',
                            default => '4000',
                        }, 'credit' => $subtotal],
                        ...($ppn > 0 ? [['account' => '2101', 'credit' => $ppn]] : []),
                    ],
                    "Invoice {$invoice->number}",
                    'invoice',
                    $invoice->id,
                    $issue->toDateString(),
                );

                if ($pph23 > 0) {
                    WithholdingTax::create([
                        'type' => 'pph23',
                        'period' => $issue->format('Y-m'),
                        'date' => $issue->toDateString(),
                        'base_amount' => $subtotal,
                        'rate' => 2,
                        'tax_amount' => $pph23,
                        'counterparty' => $customer->name,
                        'ref_type' => 'invoice',
                        'ref_id' => $invoice->id,
                        'status' => $monthOffset >= 2 ? 'setor' : 'tercatat',
                        'paid_at' => $monthOffset >= 2 ? $issue->copy()->addDays(20)->toDateString() : null,
                    ]);
                }

                if ($i % 5 === 0 || $i % 5 === 2 || $i % 5 === 4) {
                    $payDate = $issue->copy()->addDays(min(20, 3 + ($i % 7)));
                    if ($payDate->gt(now())) {
                        $payDate = now()->subDays(1);
                    }
                    $amount = $i % 5 === 4 ? round($total / 2) : $total;

                    $payment = Payment::create([
                        'invoice_id' => $invoice->id,
                        'date' => $payDate->toDateString(),
                        'amount' => $amount,
                        'method' => $i % 2 === 0 ? 'transfer' : 'giro',
                        'cash_account_id' => $bank->id,
                        'reference' => 'PAY-'.str_pad((string) ($i + 1), 4, '0', STR_PAD_LEFT),
                    ]);
                    $invoice->update([
                        'paid_amount' => $amount,
                        'status' => $amount >= $total - 1 ? 'paid' : 'partial',
                        'paid_at' => $amount >= $total - 1 ? $payDate->toDateString() : null,
                        'paid_method' => 'transfer',
                    ]);
                    $bank->increment('balance', $amount);
                    $entry = $journal->post(
                        [
                            ['account' => '1002', 'debit' => $amount],
                            ['account' => '1100', 'credit' => $amount],
                        ],
                        "Pembayaran invoice {$invoice->number}",
                        'payment',
                        $invoice->id,
                        $payDate->toDateString(),
                    );
                    $payment->update(['journal_entry_id' => $entry->id]);
                    CashTransaction::create([
                        'cash_account_id' => $bank->id,
                        'direction' => 'in',
                        'amount' => $amount,
                        'date' => $payDate->toDateString(),
                        'category' => 'pendapatan',
                        'reference' => $invoice->number,
                        'journal_entry_id' => $entry->id,
                        'created_by' => $financeId,
                    ]);
                }
            }
        }

        // Lengkapi kategori piutang untuk invoice lama yang belum diklasifikasikan.
        Invoice::whereNull('receivable_category')->orderBy('id')->each(function (Invoice $invoice) {
            $invoice->update([
                'receivable_category' => Invoice::resolveReceivableCategory(
                    null,
                    $invoice->customer_id ? (int) $invoice->customer_id : null,
                    $invoice->voyage_id ? (int) $invoice->voyage_id : null,
                ),
            ]);
        });

        if (Bill::count() === 0) {
            $suppliers = Supplier::orderBy('id')->get();
            $billSpecs = [
                ['bbm', 'PT Borneo Fuel Energy', 45000000, 'Pengadaan BBM solar marine'],
                ['sparepart', 'PT Sumber Part Nusantara', 12500000, 'Pengadaan sparepart mesin TB Syukur 01'],
                ['drydock', 'Galangan Kapal Teluk Bajo', 56000000, 'Drydock & perawatan lambung BG Syukur 03'],
                ['assist', 'Koperasi Kartika Pemanduan', 7500000, 'Jasa assist & pemanduan Jetty Muara Berau'],
                ['sewa', 'PT Dermaga Makmur Sejahtera', 25000000, 'Sewa pangkalan & dermaga 3 bulan'],
                ['keagenan', 'PT Pelabuhan Nusantara Jasa', 9500000, 'Jasa keagenan & pelayanan pelabuhan'],
                ['sparepart', 'PT Sumber Part Nusantara', 6800000, 'Filter, seal kit & oli hidraulik'],
                ['lainnya', 'PT Pelabuhan Nusantara Jasa', 4200000, 'Retribusi & kebersihan pelabuhan'],
            ];
            $po1 = PurchaseOrder::where('receipt_number', 'GRN-TSL-001')->first();

            foreach ($billSpecs as $i => [$category, $supplierName, $amount, $desc]) {
                $supplier = $suppliers->firstWhere('name', $supplierName) ?? $suppliers->first();
                $issue = now()->subMonths($i % 4)->subDays(5 + $i * 2);
                if ($issue->gt(now())) {
                    $issue = now()->subDays($i + 2);
                }
                $ppn = round($amount * 0.11);
                $total = $amount + $ppn;
                $voyage = $category === 'assist' ? $completedVoyages->first() : null;

                $bill = Bill::create([
                    'number' => sprintf('BILL-%d-%04d', $issue->year, $i + 1),
                    'supplier_id' => $supplier->id,
                    'voyage_id' => $voyage?->id,
                    'po_id' => ($i === 1 && $po1) ? $po1->id : null,
                    'category' => $category,
                    'issue_date' => $issue->toDateString(),
                    'due_date' => $issue->copy()->addDays(21)->toDateString(),
                    'status' => 'unpaid',
                    'subtotal' => $amount,
                    'ppn_amount' => $ppn,
                    'pph_withheld' => 0,
                    'total' => $total,
                    'paid_amount' => 0,
                    'notes' => $desc,
                ]);

                $expenseCode = match ($category) {
                    'bbm' => '5000',
                    'sparepart', 'drydock' => '5100',
                    'assist' => '5300',
                    'sewa' => '5400',
                    default => '5900',
                };
                $journal->post(
                    [
                        ['account' => $expenseCode, 'debit' => $amount],
                        ['account' => '1200', 'debit' => $ppn],
                        ['account' => '2100', 'credit' => $total],
                    ],
                    "Bill {$bill->number} - {$desc}",
                    'bill',
                    $bill->id,
                    $issue->toDateString(),
                );

                PaymentSchedule::create([
                    'ref_type' => 'bill',
                    'ref_id' => $bill->id,
                    'due_date' => $issue->copy()->addDays(21)->toDateString(),
                    'amount' => $total,
                    'description' => "Bayar bill {$bill->number} - {$desc}",
                    'status' => 'menunggu',
                ]);

                if (in_array($i, [0, 1, 3, 5], true)) {
                    $payDate = $issue->copy()->addDays(12);
                    if ($payDate->gt(now())) {
                        $payDate = now()->subDays(1);
                    }
                    $payment = BillPayment::create([
                        'bill_id' => $bill->id,
                        'date' => $payDate->toDateString(),
                        'amount' => $total,
                        'method' => 'transfer',
                        'cash_account_id' => $bank->id,
                        'notes' => 'Pembayaran bill '.$bill->number.' (REF BPY-'.str_pad((string) ($i + 1), 4, '0', STR_PAD_LEFT).')',
                    ]);
                    $bill->update(['paid_amount' => $total, 'status' => 'paid']);
                    $bank->decrement('balance', $total);
                    $entry = $journal->post(
                        [
                            ['account' => '2100', 'debit' => $total],
                            ['account' => '1002', 'credit' => $total],
                        ],
                        "Pembayaran bill {$bill->number}",
                        'bill_payment',
                        $bill->id,
                        $payDate->toDateString(),
                    );
                    $payment->update(['journal_entry_id' => $entry->id]);
                    CashTransaction::create([
                        'cash_account_id' => $bank->id,
                        'direction' => 'out',
                        'amount' => $total,
                        'date' => $payDate->toDateString(),
                        'category' => $category,
                        'reference' => $bill->number,
                        'journal_entry_id' => $entry->id,
                        'created_by' => $financeId,
                    ]);
                    PaymentSchedule::where('ref_type', 'bill')->where('ref_id', $bill->id)
                        ->update(['status' => 'lunas', 'paid_at' => $payDate->toDateString()]);
                }
            }
        }

        $period = now()->format('Y-m');
        if (! Budget::where('period', $period)->exists()) {
            $budget = Budget::create([
                'name' => 'RAB Operasional '.$period,
                'period' => $period,
                'notes' => 'Anggaran operasional bulanan TB Syukur 01 & BG Syukur 03.',
                'created_by' => $financeId,
            ]);
            foreach ([['5000', 'BBM solar marine', 85000000], ['5100', 'Servis & pemeliharaan', 45000000], ['5200', 'Gaji & upah', 120000000], ['5400', 'Sewa dermaga & pangkalan', 25000000]] as [$code, $desc, $budgetAmount]) {
                BudgetLine::create([
                    'budget_id' => $budget->id,
                    'account_id' => Account::where('code', $code)->value('id'),
                    'description' => $desc,
                    'amount' => $budgetAmount,
                ]);
            }
        }

        $closedPeriod = now()->subMonths(4)->format('Y-m');
        PeriodClosure::firstOrCreate(['period' => $closedPeriod, 'type' => 'month'], [
            'status' => 'closed',
            'snapshot' => ['note' => 'Tutup buku periode '.$closedPeriod],
            'closed_at' => now()->subMonths(4)->endOfMonth(),
            'closed_by' => $financeId,
        ]);
    }

    private function seedPayrollHistory(int $financeId): void
    {
        $payroll = app(PayrollService::class);
        $bankPayroll = CashAccount::where('name', 'Bank Mandiri Payroll')->firstOrFail();

        foreach ([2, 1] as $offset) {
            $periodDate = now()->subMonths($offset);
            $period = PayrollPeriod::firstOrCreate(['year_month' => $periodDate->format('Y-m')], ['status' => 'draft']);
            if ($period->entries()->exists()) {
                continue;
            }
            $payroll->generate($period);
            $netto = (float) $period->entries()->sum('total');

            $payroll->post($period, '1003');
            $period->update(['posted_at' => $periodDate->copy()->addDays(25), 'posted_by' => $financeId]);
            $period->entries()->update(['paid_at' => $periodDate->copy()->addDays(25)->toDateString()]);
            WithholdingTax::where('ref_type', 'payroll')->where('ref_id', $period->id)->update([
                'date' => $periodDate->copy()->addDays(25)->toDateString(),
                'status' => $offset > 1 ? 'setor' : 'tercatat',
                'paid_at' => $offset > 1 ? $periodDate->copy()->addDays(28)->toDateString() : null,
            ]);
            $bankPayroll->decrement('balance', $netto);
        }
    }

    private function seedAssetDepreciations(int $financeId): void
    {
        $journal = app(JournalService::class);

        foreach (Asset::where('status', 'aktif')->get() as $asset) {
            if (AssetDepreciation::where('asset_id', $asset->id)->exists()) {
                continue;
            }
            $asset->update(['accumulated_depreciation' => 0]);
            $monthly = round(((float) $asset->acquisition_cost - (float) $asset->salvage_value) / max(1, $asset->useful_life_months), 2);

            foreach ([3, 2, 1] as $offset) {
                // Awal bulan dulu agar subMonths tidak meluap (mis. 31 Des - 3 bulan -> 1 Okt).
                $periodDate = now()->startOfMonth()->subMonths($offset);
                $period = $periodDate->format('Y-m');
                $entry = $journal->post(
                    [
                        ['account' => '5500', 'debit' => $monthly],
                        ['account' => '1399', 'credit' => $monthly],
                    ],
                    "Penyusutan {$asset->name} ({$period})",
                    'depreciation',
                    $asset->id,
                    $periodDate->copy()->startOfMonth()->addDays(27)->toDateString(),
                );
                AssetDepreciation::create([
                    'asset_id' => $asset->id,
                    'period' => $period,
                    'amount' => $monthly,
                    'journal_entry_id' => $entry->id,
                ]);
            }
            $asset->increment('accumulated_depreciation', $monthly * 3);
        }
    }

    private function seedTaxPayments(int $financeId): void
    {
        $journal = app(JournalService::class);
        $bank = CashAccount::where('name', 'Bank BRI Operasional')->firstOrFail();

        foreach (WithholdingTax::where('status', 'setor')->whereNotNull('paid_at')->get() as $tax) {
            $existing = CashTransaction::where('reference', strtoupper($tax->type).' '.($tax->period ?? ''))->where('category', 'pajak')->first();
            if ($existing) {
                continue;
            }
            $bank->decrement('balance', $tax->tax_amount);
            $entry = $journal->post(
                [
                    ['account' => '2101', 'debit' => $tax->tax_amount],
                    ['account' => '1002', 'credit' => $tax->tax_amount],
                ],
                'Setor pajak '.strtoupper($tax->type).' periode '.($tax->period ?? '-'),
                'tax',
                $tax->id,
                $tax->paid_at,
            );
            CashTransaction::create([
                'cash_account_id' => $bank->id,
                'direction' => 'out',
                'amount' => $tax->tax_amount,
                'date' => $tax->paid_at,
                'category' => 'pajak',
                'reference' => strtoupper($tax->type).' '.($tax->period ?? ''),
                'journal_entry_id' => $entry->id,
                'created_by' => $financeId,
            ]);
        }
    }
}
