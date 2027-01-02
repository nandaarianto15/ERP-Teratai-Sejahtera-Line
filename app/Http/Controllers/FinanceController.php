<?php

namespace App\Http\Controllers;

use App\Enums\BillStatus;
use App\Enums\InvoiceStatus;
use App\Models\Account;
use App\Models\Asset;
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
use App\Models\JournalLine;
use App\Models\Payment;
use App\Models\PaymentSchedule;
use App\Models\PeriodClosure;
use App\Models\PayrollEntry;
use App\Models\PayrollPeriod;
use App\Models\Supplier;
use App\Models\WithholdingTax;
use App\Services\AuditService;
use App\Services\JournalService;
use App\Services\PayrollService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;

class FinanceController extends Controller
{
    /**
     * Pilihan potongan PPh invoice: kode => tarif fraksi (0.02 = 2%).
     * Kode disimpan di invoices.pph_type; tipe WithholdingTax diturunkan dari kode
     * (pph4_* => pph4(2), lainnya => pph23).
     */
    private const PPH_RATES = [
        'none' => 0.0,
        'pph23_2' => 0.02,
        'pph23_12' => 0.012,
        'pph23_05' => 0.005,
        'pph4_2_25' => 0.025,
        'pph4_2_10' => 0.10,
    ];

    public function __construct(private JournalService $journal) {}

    public function index(Request $request): Response
    {
        Gate::authorize('menu.finance');

        $tab = $request->string('tab')->toString() ?: 'invoice';
        $user = auth()->user();
        $canManage = $user?->can('finance.manage') ?? false;

        $props = match ($tab) {
            'akun' => $this->akunProps(),
            'aset' => $this->asetProps(),
            'piutang' => $this->piutangProps(),
            'hutang' => $this->hutangProps(),
            'jadwal' => $this->jadwalProps(),
            'kas' => $this->kasProps(),
            'jurnal' => $this->jurnalProps(),
            'bb' => $this->bbProps($request->string('account')->toString() ?: '1002'),
            'lr' => $this->lrProps($request->string('from')->toString() ?: now()->startOfMonth()->toDateString(), $request->string('to')->toString() ?: now()->toDateString()),
            'neraca' => $this->neracaProps($request->string('asof')->toString() ?: now()->toDateString()),
            'pl' => $this->plProps(),
            'pajak' => $this->pajakProps($request->string('period')->toString() ?: now()->format('Y-m')),
            'po' => $this->poProps(),
            'payroll' => $this->payrollProps($request),
            'rab' => $this->rabProps($request),
            'tutup_buku' => $this->closingProps(),
            default => $this->invoiceProps(),
        };

        return Inertia::render('Finance/Index', [
            'tab' => $tab,
            'canManage' => $canManage,
            'customers' => Customer::orderBy('name')->get(['id', 'name']),
            'suppliers' => Supplier::orderBy('name')->get(['id', 'name', 'category']),
            'voyagesList' => \App\Models\Voyage::orderByDesc('id')->limit(60)
                ->get(['id', 'voyage_code', 'origin', 'destination']),
            'cashAccounts' => CashAccount::get(['id', 'name', 'type', 'balance'])->map(fn ($c) => [
                'id' => $c->id,
                'name' => $c->name,
                'type' => $c->type,
                'balance' => ($user?->can('finance.view-balances') ?? false) ? $c->balance : null,
            ]),
            'serviceCatalog' => \App\Models\ServiceCatalog::get(['id', 'name', 'kind', 'default_price']),
            'accounts' => Account::orderBy('code')->get(['id', 'code', 'name', 'type', 'normal_balance']),
            'assets' => Asset::orderBy('name')->get(['id', 'name', 'category', 'acquisition_cost', 'acquisition_date', 'useful_life_months', 'accumulated_depreciation', 'salvage_value', 'status']),
            'receivables' => (float) Invoice::whereIn('status', ['unpaid', 'partial'])
                ->selectRaw('COALESCE(SUM(total - paid_amount), 0) as s')->value('s'),
            'payables' => (float) Bill::whereIn('status', ['unpaid', 'partial'])
                ->selectRaw('COALESCE(SUM(total - paid_amount), 0) as s')->value('s'),
            'receivableCount' => Invoice::whereIn('status', ['unpaid', 'partial'])->count(),
            'payableCount' => Bill::whereIn('status', ['unpaid', 'partial'])->count(),
            'monthRevenue' => (float) Invoice::whereMonth('issue_date', now()->month)
                ->whereYear('issue_date', now()->year)->sum('total'),
            'monthCost' => (float) Bill::whereMonth('issue_date', now()->month)
                ->whereYear('issue_date', now()->year)->sum('total'),
            ...$props,
        ]);
    }

    private function akunProps(): array
    {
        return [
            'accounts' => Account::orderBy('code')->get(),
        ];
    }

    private function asetProps(): array
    {
        return [
            'assets' => Asset::orderBy('name')->get()->map(fn ($a) => [
                'id' => $a->id,
                'name' => $a->name,
                'category' => $a->category,
                'acquisition_cost' => $a->acquisition_cost,
                'acquisition_date' => $a->acquisition_date,
                'useful_life_months' => $a->useful_life_months,
                'salvage_value' => $a->salvage_value,
                'accumulated_depreciation' => $a->accumulated_depreciation,
                'status' => $a->status,
            ]),
        ];
    }

    private function invoiceProps(): array
    {
        $vesselId = request()->query('vessel_id');
        $query = Invoice::with(['customer', 'vessel', 'voyage.vessel', 'items'])
            ->when($vesselId, function ($q) use ($vesselId) {
                $q->where(function ($sub) use ($vesselId) {
                    $sub->where('vessel_id', $vesselId)
                        ->orWhereHas('voyage', fn ($v) => $v->where('vessel_id', $vesselId));
                });
            })
            ->orderByDesc('id');

        $invoices = $query->limit(80)->get();
        $vesselsList = \App\Models\Vessel::orderBy('vessel_name')->get(['id', 'vessel_name', 'vessel_type']);

        $vesselSummary = null;
        if ($vesselId) {
            $vesselObj = \App\Models\Vessel::find($vesselId);
            $totalInvoiced = (float) Invoice::where(function ($sub) use ($vesselId) {
                $sub->where('vessel_id', $vesselId)
                    ->orWhereHas('voyage', fn ($v) => $v->where('vessel_id', $vesselId));
            })->sum('total');
            $totalPaid = (float) Invoice::where(function ($sub) use ($vesselId) {
                $sub->where('vessel_id', $vesselId)
                    ->orWhereHas('voyage', fn ($v) => $v->where('vessel_id', $vesselId));
            })->sum('paid_amount');

            $vesselSummary = [
                'vessel_id' => $vesselId,
                'vessel_name' => $vesselObj?->vessel_name,
                'total_invoiced' => $totalInvoiced,
                'total_paid' => $totalPaid,
                'sisa_piutang' => $totalInvoiced - $totalPaid,
            ];
        }

        // Invoice Agent (Tagihan Agen Pelabuhan dari Keagenan Voyage)
        $agencyInvoices = \App\Models\AgencyAppointment::with(['voyage.vessel'])
            ->latest()
            ->limit(30)
            ->get()
            ->map(fn ($a) => [
                'id' => $a->id,
                'letter_no' => $a->letter_no,
                'letter_date' => $a->letter_date?->toDateString(),
                'port_type' => $a->port_type,
                'port_name' => $a->port_name,
                'agent_name' => $a->agent_name,
                'voyage_code' => $a->voyage?->voyage_code,
                'vessel_name' => $a->voyage?->vessel?->vessel_name,
            ]);

        return [
            'selectedVesselId' => $vesselId,
            'vesselsList' => $vesselsList,
            'vesselSummary' => $vesselSummary,
            'agencyInvoices' => $agencyInvoices,
            'invoices' => $invoices->map(fn ($i) => [
                'id' => $i->id,
                'number' => $i->number,
                'customer_id' => $i->customer_id,
                'voyage_id' => $i->voyage_id,
                'vessel_id' => $i->vessel_id ?? $i->voyage?->vessel_id,
                'vessel_name' => $i->vessel?->vessel_name ?? $i->voyage?->vessel?->vessel_name,
                'invoice_kind' => $i->invoice_kind ?? 'umum',
                'receivable_category' => Invoice::resolveReceivableCategory(
                    $i->receivable_category,
                    $i->customer_id ? (int) $i->customer_id : null,
                    $i->voyage_id ? (int) $i->voyage_id : null,
                ),
                'notes' => $i->notes,
                'customer_name' => $i->customer?->name,
                'issue_date' => $i->issue_date,
                'last_payment_id' => $i->payments()->latest('id')->value('id'),
                'due_date' => $i->due_date,
                'status' => $i->status,
                'subtotal' => $i->subtotal,
                'jasa_total' => $i->jasa_total,
                'material_total' => $i->material_total,
                'dpp' => $i->dpp,
                'ppn_rate' => $i->ppn_rate,
                'ppn_amount' => $i->ppn_amount,
                'pph_type' => $i->pph_type,
                'pph_rate' => $i->pph_rate,
                'pph23_amount' => $i->pph23_amount,
                'dp_applied' => $i->dp_applied,
                'retention_pct' => $i->retention_pct,
                'retention_amount' => $i->retention_amount,
                'nsfp' => $i->nsfp,
                'tax_invoice_no' => $i->tax_invoice_no,
                'fp_number' => $i->fp_number,
                'tax_invoice_date' => $i->tax_invoice_date?->toDateString(),
                'paid_at' => $i->paid_at?->toDateString(),
                'paid_method' => $i->paid_method,
                'paid_ref' => $i->paid_ref,
                'total' => $i->total,
                'paid_amount' => $i->paid_amount,
                'items' => $i->items->map(fn ($it) => [
                    'id' => $it->id,
                    'description' => $it->description,
                    'qty' => (float) $it->qty,
                    'price' => (float) $it->price,
                    'kind' => $it->kind ?? 'jasa',
                ])->values()->all(),
            ]),
        ];
    }

    private function piutangProps(): array
    {
        $invoices = Invoice::with(['customer', 'vessel', 'voyage.vessel'])->whereIn('status', ['unpaid', 'partial'])->orderBy('due_date')->get();

        $emptyAging = ['jatuh_tempo' => 0.0, 'lebih_30' => 0.0, 'lebih_60' => 0.0, 'lebih_90' => 0.0];
        $aging = $emptyAging;
        $receivableByCategory = [
            Invoice::RECEIVABLE_KEAGENAN => [
                'key' => Invoice::RECEIVABLE_KEAGENAN,
                'label' => 'Piutang Keagenan',
                'total' => 0.0,
                'count' => 0,
                'overdue_count' => 0,
                'overdue_total' => 0.0,
                'aging' => $emptyAging,
            ],
            Invoice::RECEIVABLE_SUPPLIER => [
                'key' => Invoice::RECEIVABLE_SUPPLIER,
                'label' => 'Piutang Supplier',
                'total' => 0.0,
                'count' => 0,
                'overdue_count' => 0,
                'overdue_total' => 0.0,
                'aging' => $emptyAging,
            ],
        ];

        $categoryOf = fn ($inv): string => Invoice::resolveReceivableCategory(
            $inv->receivable_category,
            $inv->customer_id ? (int) $inv->customer_id : null,
            $inv->voyage_id ? (int) $inv->voyage_id : null,
        );

        foreach ($invoices as $inv) {
            $sisa = (float) $inv->total - (float) $inv->paid_amount;
            $days = $inv->due_date ? now()->diffInDays($inv->due_date, false) : 0;
            // days negatif = lewat tempo
            $key = match (true) {
                $days >= 0 => 'jatuh_tempo',
                $days >= -30 => 'lebih_30',
                $days >= -60 => 'lebih_60',
                default => 'lebih_90',
            };
            $aging[$key] += $sisa;

            $category = $categoryOf($inv);
            $receivableByCategory[$category]['total'] += $sisa;
            $receivableByCategory[$category]['count']++;
            $receivableByCategory[$category]['aging'][$key] += $sisa;
            if ($days < 0) {
                $receivableByCategory[$category]['overdue_count']++;
                $receivableByCategory[$category]['overdue_total'] += $sisa;
            }
        }

        foreach ($receivableByCategory as $category => $summary) {
            $receivableByCategory[$category]['total'] = round($summary['total'], 2);
            $receivableByCategory[$category]['overdue_total'] = round($summary['overdue_total'], 2);
            foreach ($summary['aging'] as $bucket => $amount) {
                $receivableByCategory[$category]['aging'][$bucket] = round($amount, 2);
            }
        }

        return [
            'openInvoices' => $invoices->map(function ($i) use ($categoryOf) {
                $days = $i->due_date ? now()->diffInDays($i->due_date, false) : 0;

                return [
                    'id' => $i->id,
                    'number' => $i->number,
                    'customer_id' => $i->customer_id,
                    'voyage_id' => $i->voyage_id,
                    'vessel_name' => $i->vessel?->vessel_name ?? $i->voyage?->vessel?->vessel_name,
                    'receivable_category' => $categoryOf($i),
                    'notes' => $i->notes,
                    'customer_name' => $i->customer?->name,
                    'due_date' => $i->due_date,
                    'total' => $i->total,
                    'paid_amount' => $i->paid_amount,
                    'sisa' => (float) $i->total - (float) $i->paid_amount,
                    'hari_lewat' => $i->due_date ? max(0, now()->diffInDays($i->due_date, false) * -1) : 0,
                    'is_overdue' => $days < 0,
                ];
            }),
            'aging' => $aging,
            'receivableByCategory' => $receivableByCategory,
        ];
    }

    private function hutangProps(): array
    {
        $bills = Bill::with(['supplier', 'voyage.vessel'])->whereIn('status', ['unpaid', 'partial'])->orderBy('due_date')->get();

        $aging = ['jatuh_tempo' => 0, 'lebih_30' => 0, 'lebih_60' => 0, 'lebih_90' => 0];
        foreach ($bills as $bill) {
            $sisa = (float) $bill->total - (float) $bill->paid_amount;
            $days = $bill->due_date ? now()->diffInDays($bill->due_date, false) : 0;
            $key = match (true) {
                $days >= 0 => 'jatuh_tempo',
                $days >= -30 => 'lebih_30',
                $days >= -60 => 'lebih_60',
                default => 'lebih_90',
            };
            $aging[$key] += $sisa;
        }

        return [
            'openBills' => $bills->map(fn ($b) => [
                'id' => $b->id,
                'number' => $b->number,
                'supplier_id' => $b->supplier_id,
                'voyage_id' => $b->voyage_id,
                'vessel_name' => $b->voyage?->vessel?->vessel_name,
                'issue_date' => $b->issue_date,
                'pph_type' => $b->pph_type,
                'notes' => $b->notes,
                'supplier_name' => $b->supplier?->name,
                'category' => $b->category,
                'last_payment_id' => $b->payments()->latest('id')->value('id'),
                'last_cheque' => $b->payments()->latest('id')->value('cheque_number'),
                'due_date' => $b->due_date,
                'total' => $b->total,
                'paid_amount' => $b->paid_amount,
                'sisa' => (float) $b->total - (float) $b->paid_amount,
                'voyage_code' => $b->voyage_id ? \App\Models\Voyage::find($b->voyage_id)?->voyage_code : null,
            ]),
            'aging' => $aging,
            'assistTotal' => (float) Bill::where('category', 'assist')->sum('total'),
        ];
    }

    private function jadwalProps(): array
    {
        return [
            'schedules' => PaymentSchedule::orderBy('due_date')->limit(80)->get()->map(fn ($s) => [
                'id' => $s->id,
                'ref_type' => $s->ref_type,
                'description' => $s->description,
                'due_date' => $s->due_date,
                'amount' => $s->amount,
                'status' => $s->due_date->isPast() && $s->status !== 'lunas' ? 'telat' : $s->status,
            ]),
        ];
    }

    private function kasProps(): array
    {
        $user = auth()->user();
        $canViewBalances = $user?->can('finance.view-balances') ?? false;

        $accounts = CashAccount::with('account')->get();
        $totalSaldo = $canViewBalances ? (float) $accounts->sum('balance') : null;
        $kasBalance = $canViewBalances ? (float) $accounts->where('type', 'kas')->sum('balance') : null;
        $bankBalance = $canViewBalances ? (float) $accounts->where('type', 'bank')->sum('balance') : null;

        return [
            'canViewBalances' => $canViewBalances,
            'totalSaldo' => $totalSaldo,
            'kasBalance' => $kasBalance,
            'bankBalance' => $bankBalance,
            'cashAccounts' => $accounts->map(fn ($c) => [
                'id' => $c->id,
                'name' => $c->name,
                'type' => $c->type,
                'account_number' => $c->account_number,
                'balance' => $canViewBalances ? $c->balance : null,
            ]),
            'cashTransactions' => CashTransaction::orderByDesc('date')->orderByDesc('id')->limit(60)->get()
                ->map(fn ($t) => [
                    'id' => $t->id,
                    'cash_account_id' => $t->cash_account_id,
                    'account_name' => $t->cashAccount?->name,
                    'direction' => $t->direction,
                    'amount' => $t->amount,
                    'gross_amount' => $t->gross_amount,
                    'fee_amount' => $t->fee_amount,
                    'date' => $t->date,
                    'category' => $t->category,
                    'reference' => $t->reference,
                    'notes' => $t->notes,
                ]),
        ];
    }

    private function jurnalProps(): array
    {
        return [
            'entries' => JournalEntry::with(['lines.account', 'user'])->orderByDesc('entry_date')->orderByDesc('id')->limit(50)->get()
                ->map(fn ($e) => [
                    'id' => $e->id,
                    'entry_date' => $e->entry_date,
                    'memo' => $e->memo,
                    'source_type' => $e->source_type,
                    'posted_by' => $e->user?->name,
                    'total' => (float) $e->lines()->sum('debit'),
                    'lines' => $e->lines->map(fn ($l) => [
                        'account_code' => $l->account?->code,
                        'account_name' => $l->account?->name,
                        'debit' => $l->debit,
                        'credit' => $l->credit,
                    ]),
                ]),
        ];
    }

    private function bbProps(string $accountCode): array
    {
        $account = Account::where('code', $accountCode)->first() ?? Account::first();
        $lines = JournalLine::where('account_id', $account->id)
            ->with('entry')
            ->orderByDesc('id')->limit(100)->get()
            ->map(fn ($l) => [
                'id' => $l->id,
                'entry_date' => $l->entry?->entry_date,
                'memo' => $l->entry?->memo,
                'debit' => $l->debit,
                'credit' => $l->credit,
            ]);

        return [
            'bbAccount' => ['id' => $account->id, 'code' => $account->code, 'name' => $account->name],
            'bbAccounts' => Account::orderBy('code')->get(['id', 'code', 'name', 'type']),
            'bbLines' => $lines,
            'bbBalance' => $this->journal->accountBalance($account->id),
        ];
    }

    private function lrProps(string $from, string $to): array
    {
        $sumType = function (string $type, string $from, string $to) {
            $total = 0.0;
            foreach (Account::where('type', $type)->get() as $acc) {
                $lines = JournalLine::where('account_id', $acc->id)
                    ->whereHas('entry', fn ($e) => $e->whereBetween('entry_date', [$from, $to]));
                $d = (clone $lines)->sum('debit');
                $c = (clone $lines)->sum('credit');
                $val = $acc->normal_balance === 'credit' ? $c - $d : $d - $c;
                $total += $val;
            }

            return $total;
        };

        return [
            'lrPeriod' => ['from' => $from, 'to' => $to],
            'pendapatan' => $sumType('revenue', $from, $to),
            'beban' => $sumType('expense', $from, $to),
        ];
    }

    private function neracaProps(string $asof): array
    {
        $rows = [];
        foreach (['asset', 'liability', 'equity'] as $type) {
            foreach (Account::where('type', $type)->orderBy('code')->get() as $acc) {
                $bal = $this->journal->accountBalance($acc->id, $asof);
                if (abs($bal) > 0.01) {
                    $rows[] = ['code' => $acc->code, 'name' => $acc->name, 'type' => $type, 'balance' => $bal];
                }
            }
        }

        // Laba berjalan tahun berjalan = revenue âˆ’ expense s/d asof
        $lr = $this->lrProps(now()->startOfYear()->toDateString(), $asof);
        $laba = $lr['pendapatan'] - $lr['beban'];

        return [
            'neracaAsof' => $asof,
            'neracaRows' => $rows,
            'labaBerjalan' => $laba,
        ];
    }

    private function plProps(): array
    {
        $revenues = [];
        $expenses = [];
        foreach (Account::where('type', 'revenue')->orderBy('code')->get() as $acc) {
            $bal = $this->journal->accountBalance($acc->id);
            if (abs($bal) > 0.01) {
                $revenues[] = ['code' => $acc->code, 'name' => $acc->name, 'amount' => $bal];
            }
        }
        foreach (Account::where('type', 'expense')->orderBy('code')->get() as $acc) {
            $bal = $this->journal->accountBalance($acc->id);
            if (abs($bal) > 0.01) {
                $expenses[] = ['code' => $acc->code, 'name' => $acc->name, 'amount' => $bal];
            }
        }

        $voyages = \App\Models\Voyage::orderByDesc('id')->limit(40)->get()->map(function ($v) {
            $income = (float) $v->invoices()->sum('total');
            $cost = (float) $v->bills()->sum('total') + (float) $v->fuelLogs()->sum('cost');

            return [
                'id' => $v->id,
                'voyage_code' => $v->voyage_code,
                'vessel_name' => $v->vessel?->vessel_name,
                'route' => $v->origin.' â†’ '.$v->destination,
                'income' => $income,
                'cost' => $cost,
                'profit' => $income - $cost,
                'margin' => $income > 0 ? round((($income - $cost) / $income) * 100, 1) : null,
            ];
        });

        return ['revenues' => $revenues, 'expenses' => $expenses, 'projectPL' => $voyages];
    }

    private function pajakProps(string $period): array
    {
        $ppnKeluaran = (float) Invoice::whereMonth('issue_date', substr($period, 5, 2))
            ->whereYear('issue_date', substr($period, 0, 4))->sum('ppn_amount');
        $ppnMasukan = (float) Bill::whereMonth('issue_date', substr($period, 5, 2))
            ->whereYear('issue_date', substr($period, 0, 4))->sum('ppn_amount');
        $pph23 = (float) Invoice::whereMonth('issue_date', substr($period, 5, 2))
            ->whereYear('issue_date', substr($period, 0, 4))->sum('pph23_amount');

        return [
            'pajakPeriod' => $period,
            'ppnKeluaran' => $ppnKeluaran,
            'ppnMasukan' => $ppnMasukan,
            'ppnNet' => $ppnKeluaran - $ppnMasukan,
            'pph23Kutip' => $pph23,
            'withholdings' => WithholdingTax::orderByDesc('date')->limit(50)->get()->map(fn ($w) => [
                'id' => $w->id,
                'type' => $w->type,
                'date' => $w->date,
                'base_amount' => $w->base_amount,
                'rate' => $w->rate,
                'tax_amount' => $w->tax_amount,
                'counterparty' => $w->counterparty,
                'status' => $w->status,
            ]),
        ];
    }

    private function payrollProps(Request $request): array
    {
        $monthInput = $request->string('month')->toString();
        $month = preg_match('/^\d{4}-\d{2}$/', $monthInput) ? $monthInput : now()->format('Y-m');
        $period = PayrollPeriod::where('year_month', $month)->first();
        $peopleMap = app(PayrollService::class)->activePeople()->keyBy(fn ($p) => $p['type'].':'.$p['id']);

        $entries = $period
            ? PayrollEntry::where('period_id', $period->id)
                ->whereIn('status', ['Disetujui', 'Dibayar', 'posted'])
                ->orderByRaw("CASE WHEN status = 'Disetujui' THEN 0 ELSE 1 END")
                ->orderBy('person_name')->get()
                ->map(function (PayrollEntry $e) use ($peopleMap) {
                    $person = $peopleMap->get($e->person_type.':'.($e->person_type === 'abk' ? $e->crew_id : $e->employee_id));
                    $status = $e->status === 'posted' ? 'Dibayar' : $e->status;

                    return [
                        'id' => $e->id,
                        'type' => $e->type ?? 'Gaji',
                        'person_name' => $e->person_name,
                        'person_type' => $e->person_type,
                        'category' => $e->person_type === 'abk' ? 'ABK / Awak Kapal' : 'Karyawan Kantor',
                        'employment_type' => $person['employment_type'] ?? ($e->person_type === 'abk' ? 'PKWT' : 'PKWTT'),
                        'wage_type' => $e->wage_type ?? 'Bulanan',
                        'gaji_pokok' => (float) $e->gaji_pokok,
                        'tunjangan' => (float) $e->tunjangan,
                        'overtime_pay' => (float) ($e->overtime_pay ?? $e->borongan_insentif),
                        'kasbon_pot' => (float) $e->kasbon_pot,
                        'deductions_manual' => (float) $e->deductions_manual,
                        'unpaid_pot' => (float) $e->unpaid_pot,
                        'potongan_lain' => (float) $e->potongan_lain,
                        'bpjs' => (float) $e->bpjs,
                        'bpjs_kes_kar' => (float) $e->bpjs_kes_kar,
                        'bpjs_kes_per' => (float) $e->bpjs_kes_per,
                        'bpjs_tk_kar' => (float) $e->bpjs_tk_kar,
                        'bpjs_tk_per' => (float) $e->bpjs_tk_per,
                        'pph21' => (float) $e->pph21,
                        'bruto' => (float) $e->bruto,
                        'total' => (float) $e->total,
                        'net' => (float) $e->total,
                        'status' => $status,
                        'raw_status' => $e->status,
                        'paid_at' => $e->paid_at?->toDateString(),
                        'paid_method' => $e->paid_method,
                        'paid_ref' => $e->paid_ref,
                        'journal_entry_id' => $e->journal_entry_id,
                    ];
                })->values()
            : collect();

        $readyToPay = $entries->where('raw_status', 'Disetujui');
        $paid = $entries->whereIn('raw_status', ['Dibayar', 'posted']);

        return [
            'payrollMonth' => $month,
            'payrollPeriod' => $period ? [
                'id' => $period->id,
                'year_month' => $period->year_month,
                'status' => $period->status,
                'posted_at' => $period->posted_at?->toDateTimeString(),
            ] : null,
            'payrollEntries' => $entries,
            'payrollSummary' => [
                'ready_amount' => (float) $readyToPay->sum('total'),
                'ready_count' => $readyToPay->count(),
                'paid_amount' => (float) $paid->sum('total'),
                'paid_count' => $paid->count(),
                'pph21' => (float) $entries->sum('pph21'),
                'bpjs_company' => (float) $entries->sum(fn ($e) => $e['bpjs_kes_per'] + $e['bpjs_tk_per']),
            ],
            'payrollPeriods' => PayrollPeriod::withCount('entries')->orderByDesc('year_month')->limit(24)->get()
                ->map(fn ($p) => [
                    'id' => $p->id,
                    'year_month' => $p->year_month,
                    'status' => $p->status,
                    'entries_count' => $p->entries_count,
                    'total' => (float) $p->entries()->sum('total'),
                    'bruto' => (float) $p->entries()->sum('bruto'),
                    'pph21' => (float) $p->entries()->sum('pph21'),
                    'bpjs' => (float) $p->entries()->sum('bpjs'),
                    'posted_at' => $p->posted_at?->toDateTimeString(),
                ]),
        ];
    }

    private function rabProps(Request $request): array
    {
        $periodInput = $request->string('period')->toString();
        $period = preg_match('/^\d{4}-\d{2}$/', $periodInput) ? $periodInput : now()->format('Y-m');
        $start = \Carbon\Carbon::parse($period.'-01')->startOfMonth()->toDateString();
        $end = \Carbon\Carbon::parse($period.'-01')->endOfMonth()->toDateString();

        $budgets = Budget::with(['lines.account'])->where('period', $period)->orderBy('name')->get();
        $accountIds = $budgets->flatMap(fn ($b) => $b->lines->pluck('account_id'))->unique()->values();

        $realByAccount = $accountIds->isEmpty()
            ? collect()
            : JournalLine::whereIn('account_id', $accountIds)
                ->whereHas('entry', fn ($e) => $e->whereDate('entry_date', '>=', $start)->whereDate('entry_date', '<=', $end))
                ->selectRaw('account_id, SUM(debit) as total')
                ->groupBy('account_id')->pluck('total', 'account_id');

        return [
            'rabPeriod' => $period,
            'rabAccounts' => Account::where('type', 'expense')->orderBy('code')->get(['id', 'code', 'name']),
            'rabBudgets' => $budgets->map(function (Budget $b) use ($realByAccount) {
                $lines = $b->lines->map(function (BudgetLine $l) use ($realByAccount) {
                    $real = (float) ($realByAccount[$l->account_id] ?? 0);

                    return [
                        'id' => $l->id,
                        'account_id' => $l->account_id,
                        'account_code' => $l->account?->code,
                        'account_name' => $l->account?->name,
                        'description' => $l->description,
                        'amount' => (float) $l->amount,
                        'real' => $real,
                        'remain' => (float) $l->amount - $real,
                    ];
                })->values();

                $total = (float) $lines->sum('amount');
                // Hindari double count akun yang sama di beberapa baris.
                $real = (float) $lines->unique('account_id')->sum('real');

                return [
                    'id' => $b->id,
                    'name' => $b->name,
                    'period' => $b->period,
                    'notes' => $b->notes,
                    'total' => $total,
                    'real' => $real,
                    'remain' => $total - $real,
                    'lines' => $lines,
                ];
            }),
        ];
    }

    private function closingProps(): array
    {
        return [
            'periodClosures' => PeriodClosure::orderByDesc('period')->orderByDesc('id')->limit(24)->get()->map(fn (PeriodClosure $c) => [
                'id' => $c->id,
                'period' => $c->period,
                'type' => $c->type,
                'status' => $c->status,
                'closed_at' => $c->closed_at?->toDateTimeString(),
                'closed_by' => $c->closed_by ? \App\Models\User::find($c->closed_by)?->name : null,
                'reopened_at' => $c->reopened_at?->toDateTimeString(),
                'snapshot' => $c->snapshot,
            ]),
            'closedPeriods' => PeriodClosure::where('status', 'closed')->get(['period', 'type']),
        ];
    }

    // ======================= ACTIONS =======================

    public function storeBudget(Request $request)
    {
        Gate::authorize('finance.manage');
        $data = $request->validate([
            'name' => ['required', 'string', 'max:160'],
            'period' => ['required', 'date_format:Y-m'],
            'notes' => ['nullable', 'string', 'max:500'],
            'lines' => ['required', 'array', 'min:1'],
            'lines.*.account_id' => ['required', 'exists:accounts,id'],
            'lines.*.description' => ['nullable', 'string', 'max:160'],
            'lines.*.amount' => ['required', 'numeric', 'min:1'],
        ]);

        $accountIds = collect($data['lines'])->pluck('account_id')->map(fn ($id) => (int) $id);
        if ($accountIds->duplicates()->isNotEmpty()) {
            return back()->with('error', 'Akun yang sama tidak boleh dianggarkan dua kali dalam satu RAB.');
        }
        $already = BudgetLine::whereHas('budget', fn ($q) => $q->where('period', $data['period']))
            ->whereIn('account_id', $accountIds)->with('account')->first();
        if ($already) {
            return back()->with('error', 'Akun '.($already->account?->code ?? '').' sudah dianggarkan untuk periode '.$data['period'].'.');
        }

        $budget = DB::transaction(function () use ($data) {
            $budget = Budget::create([
                'name' => $data['name'],
                'period' => $data['period'],
                'notes' => $data['notes'] ?? null,
                'created_by' => auth()->id(),
            ]);
            foreach ($data['lines'] as $line) {
                BudgetLine::create([
                    'budget_id' => $budget->id,
                    'account_id' => $line['account_id'],
                    'description' => $line['description'] ?? null,
                    'amount' => $line['amount'],
                ]);
            }

            return $budget;
        });
        AuditService::log('created', 'budget', $budget->id, null, $data, "RAB {$budget->name} periode {$budget->period} ditambahkan");

        return back()->with('success', "RAB {$budget->name} ({$budget->period}) tersimpan.");
    }

    public function updateBudget(Request $request, Budget $budget)
    {
        Gate::authorize('finance.manage');
        $data = $request->validate([
            'name' => ['required', 'string', 'max:160'],
            'period' => ['required', 'date_format:Y-m'],
            'notes' => ['nullable', 'string', 'max:500'],
            'lines' => ['required', 'array', 'min:1'],
            'lines.*.account_id' => ['required', 'exists:accounts,id'],
            'lines.*.description' => ['nullable', 'string', 'max:160'],
            'lines.*.amount' => ['required', 'numeric', 'min:1'],
        ]);
        $accountIds = collect($data['lines'])->pluck('account_id')->map(fn ($id) => (int) $id);
        if ($accountIds->duplicates()->isNotEmpty()) {
            return back()->with('error', 'Akun yang sama tidak boleh dianggarkan dua kali dalam satu RAB.');
        }
        $already = BudgetLine::whereHas('budget', fn ($q) => $q->where('period', $data['period'])->where('id', '!=', $budget->id))
            ->whereIn('account_id', $accountIds)->with('account')->first();
        if ($already) {
            return back()->with('error', 'Akun '.($already->account?->code ?? '').' sudah dianggarkan untuk periode '.$data['period'].'.');
        }

        $before = $budget->load('lines')->toArray();
        DB::transaction(function () use ($budget, $data) {
            $budget->update([
                'name' => $data['name'],
                'period' => $data['period'],
                'notes' => $data['notes'] ?? null,
            ]);
            $budget->lines()->delete();
            foreach ($data['lines'] as $line) {
                BudgetLine::create([
                    'budget_id' => $budget->id,
                    'account_id' => $line['account_id'],
                    'description' => $line['description'] ?? null,
                    'amount' => $line['amount'],
                ]);
            }
        });
        AuditService::log('updated', 'budget', $budget->id, $before, $data, "RAB {$budget->name} diperbarui");

        return back()->with('success', "RAB {$budget->name} diperbarui.");
    }

    public function deleteBudget(Budget $budget)
    {
        Gate::authorize('finance.manage');
        $before = $budget->load('lines')->toArray();
        $budget->delete();
        AuditService::log('deleted', 'budget', $budget->id, $before, null, "RAB {$budget->name} dihapus");

        return back()->with('success', "RAB {$budget->name} dihapus.");
    }

    public function closePeriod(Request $request)
    {
        Gate::authorize('finance.manage');
        $data = $request->validate([
            'period' => ['required', 'date_format:Y-m'],
            'type' => ['nullable', 'in:month,year'],
        ]);
        $type = $data['type'] ?? 'month';
        $period = $data['period'];
        $year = substr($period, 0, 4);

        $locked = PeriodClosure::where('status', 'closed')->get()->contains(function ($c) use ($period, $year, $type) {
            if ($c->type === 'year') {
                return str_starts_with($c->period, $year);
            }

            return $type === 'year' ? str_starts_with($c->period, $year) : $c->period === $period;
        });
        if ($locked) {
            return back()->with('error', 'Periode '.($type === 'year' ? $year : $period).' sudah ditutup.');
        }

        if ($type === 'year') {
            $start = "{$year}-01-01";
            $end = "{$year}-12-31";
            $closurePeriod = "{$year}-12";
        } else {
            $start = \Carbon\Carbon::parse($period.'-01')->startOfMonth()->toDateString();
            $end = \Carbon\Carbon::parse($period.'-01')->endOfMonth()->toDateString();
            $closurePeriod = $period;
        }

        $lr = $this->lrProps($start, $end);
        $cashAccounts = CashAccount::with('account')->get();
        $journalEntries = JournalEntry::whereDate('entry_date', '>=', $start)->whereDate('entry_date', '<=', $end)->get();
        $journalDebit = (float) JournalLine::whereIn('entry_id', $journalEntries->pluck('id'))->sum('debit');

        $snapshot = [
            'start' => $start,
            'end' => $end,
            'labaRugi' => [
                'pendapatan' => (float) $lr['pendapatan'],
                'beban' => (float) $lr['beban'],
                'labaPeriode' => (float) ($lr['pendapatan'] - $lr['beban']),
            ],
            'kasBank' => [
                'total' => (float) $cashAccounts->sum('balance'),
                'accounts' => $cashAccounts->map(fn ($c) => [
                    'name' => $c->name,
                    'type' => $c->type,
                    'account_code' => $c->account?->code,
                    'balance' => (float) $c->balance,
                ])->values()->all(),
            ],
            'piutang' => (float) Invoice::whereIn('status', ['unpaid', 'partial'])->selectRaw('COALESCE(SUM(total - paid_amount),0) as s')->value('s'),
            'hutang' => (float) Bill::whereIn('status', ['unpaid', 'partial'])->selectRaw('COALESCE(SUM(total - paid_amount),0) as s')->value('s'),
            'jurnal' => [
                'count' => $journalEntries->count(),
                'debit' => $journalDebit,
            ],
            'neraca' => (function () use ($end) {
                $totals = ['asset' => 0.0, 'liability' => 0.0, 'equity' => 0.0];
                foreach (['asset', 'liability', 'equity'] as $type) {
                    foreach (Account::where('type', $type)->get() as $acc) {
                        $totals[$type] += $this->journal->accountBalance($acc->id, $end);
                    }
                }

                return $totals;
            })(),
        ];

        $closure = PeriodClosure::create([
            'period' => $closurePeriod,
            'type' => $type,
            'status' => 'closed',
            'snapshot' => $snapshot,
            'closed_at' => now(),
            'closed_by' => auth()->id(),
        ]);
        AuditService::log('closed', 'period_closure', $closure->id, null, ['period' => $period, 'type' => $type], "Tutup buku {$type} {$period}");

        return back()->with('success', ($type === 'year' ? "Tahun {$year}" : "Periode {$period}").' ditutup. Jurnal pada periode terkunci.');
    }

    public function reopenPeriod(PeriodClosure $closure)
    {
        Gate::authorize('finance.manage');
        if ($closure->status !== 'closed') {
            return back()->with('error', 'Periode sudah dibuka kembali.');
        }
        $closure->update([
            'status' => 'reopened',
            'reopened_at' => now(),
            'reopened_by' => auth()->id(),
        ]);
        AuditService::log('reopened', 'period_closure', $closure->id, ['status' => 'closed'], ['status' => 'reopened'], "Buka kunci periode {$closure->period}");

        return back()->with('success', "Kunci periode {$closure->period} dibuka kembali.");
    }

    public function exportEfaktur(Request $request)
    {
        Gate::authorize('menu.finance');
        $period = $request->string('period')->toString() ?: now()->format('Y-m');
        if (! preg_match('/^\d{4}-\d{2}$/', $period)) {
            $period = now()->format('Y-m');
        }
        $invoices = Invoice::with('customer')->whereMonth('issue_date', substr($period, 5, 2))
            ->whereYear('issue_date', substr($period, 0, 4))->orderBy('issue_date')->get();
        $filename = "e-Faktur_{$period}.csv";

        return response()->streamDownload(function () use ($invoices) {
            $out = fopen('php://output', 'w');
            fwrite($out, "\xEF\xBB\xBF");
            fputcsv($out, ['NSFP', 'No. Faktur', 'Tanggal', 'Client', 'DPP', 'PPN', 'Status']);
            foreach ($invoices as $inv) {
                $dpp = round((float) $inv->subtotal * 11 / 12);
                fputcsv($out, [
                    $inv->nsfp ?? '',
                    $inv->tax_invoice_no ?? '',
                    $inv->issue_date?->toDateString(),
                    $inv->customer?->name,
                    $dpp,
                    (float) $inv->ppn_amount,
                    $inv->status,
                ]);
            }
            fclose($out);
        }, $filename, ['Content-Type' => 'text/csv; charset=UTF-8']);
    }

    /**
     * Perhitungan invoice mengikuti Galangan SB (sb.js):
     * DPP = total x 11/12, PPN = DPP x tarif (12% => efektif 11% total),
     * PPh atas jasa saja, retensi % dari total, DP yang sudah dipakai mengurangi grand total.
     *
     * @return array<string, float>
     */
    private function invoiceMath(array $items, bool $pph23, ?float $pphRate, float $dpApplied = 0, float $retentionPct = 0, float $ppnRate = 12): array
    {
        $jasaTotal = 0.0;
        $materialTotal = 0.0;
        foreach ($items as $item) {
            $amount = (float) $item['qty'] * (float) $item['price'];
            if (($item['kind'] ?? 'jasa') === 'material') {
                $materialTotal += $amount;
            } else {
                $jasaTotal += $amount;
            }
        }
        $subtotal = $jasaTotal + $materialTotal;
        $dpp = round($subtotal * 11 / 12, 2);
        $ppn = round($dpp * $ppnRate / 100, 2);
        $rate = $pphRate !== null ? $pphRate : ($pph23 ? 0.02 : 0.0);
        $pph = round($jasaTotal * $rate, 2);
        $retentionAmount = round($subtotal * $retentionPct / 100, 2);
        $dpApplied = max(0, $dpApplied);
        $grandTotal = $subtotal + $ppn - $pph - $dpApplied - $retentionAmount;

        return [
            'jasa_total' => $jasaTotal,
            'material_total' => $materialTotal,
            'subtotal' => $subtotal,
            'dpp' => $dpp,
            'ppn_rate' => $ppnRate,
            'ppn_amount' => $ppn,
            'pph_rate' => $rate,
            'pph_rate_percent' => round($rate * 100, 3),
            'pph23_amount' => $pph,
            'retention_amount' => $retentionAmount,
            'dp_applied' => $dpApplied,
            'total' => $grandTotal,
        ];
    }

    /**
     * Terjemahkan input PPh form menjadi (bool $pph23, ?float $pphRate fraksi).
     * - pph_type "none" => tarif 0 (tanpa potongan).
     * - pph_rate eksplisit (termasuk 0) dipakai lebih dulu.
     * - pph_type tanpa pph_rate => preset tarif sesuai jenis.
     * - payload lama tanpa pph_type => perilaku lama (pph23 true = 2%).
     *
     * @return array{0: bool, 1: ?float}
     */
    private function resolvePphInput(array $data): array
    {
        $type = $data['pph_type'] ?? null;

        if ($type === 'none') {
            return [false, 0.0];
        }

        $pph23 = (bool) ($data['pph23'] ?? false);

        if (array_key_exists('pph_rate', $data) && $data['pph_rate'] !== null) {
            return [$pph23, (float) $data['pph_rate']];
        }

        if ($type !== null && isset(self::PPH_RATES[$type])) {
            $rate = (float) self::PPH_RATES[$type];

            return [$rate > 0, $rate];
        }

        return [$pph23, null];
    }

    /** Kode pph_type efektif yang disimpan di invoice (none bila tarif 0). */
    private function resolvePphType(?string $pphType, float $rate): string
    {
        if ($rate <= 0 || $pphType === 'none') {
            return 'none';
        }

        if ($pphType !== null && isset(self::PPH_RATES[$pphType])) {
            return $pphType;
        }

        foreach (self::PPH_RATES as $code => $preset) {
            if ($code !== 'none' && abs($preset - $rate) < 0.0001) {
                return $code;
            }
        }

        // Tarif custom lama (mis. 1,5%) tetap dianggap PPh 23.
        return 'pph23_2';
    }

    /** Tipe WithholdingTax untuk invoice; kode lama/null tetap PPh 23 seperti sebelumnya. */
    private function withholdingType(?string $pphType): string
    {
        return ($pphType !== null && str_starts_with($pphType, 'pph4')) ? 'pph4(2)' : 'pph23';
    }

    /** Tambah customer cepat dari modal invoice (izin finance.manage). */
    public function storeCustomerQuick(Request $request)
    {
        Gate::authorize('finance.manage');

        $data = $request->validate([
            'name' => ['required', 'string', 'max:150'],
            'phone' => ['nullable', 'string', 'max:40'],
            'address' => ['nullable', 'string', 'max:255'],
            'notes' => ['nullable', 'string', 'max:500'],
        ]);

        $name = trim($data['name']);
        if ($name === '') {
            return response()->json([
                'message' => 'Nama customer wajib diisi.',
                'errors' => ['name' => ['Nama customer wajib diisi.']],
            ], 422);
        }

        // Tabel customers tidak punya unique constraint; samakan nama (case-insensitive)
        // agar tidak membuat duplikat dan langsung pilih yang sudah ada.
        $existing = Customer::whereRaw('LOWER(name) = ?', [mb_strtolower($name)])->orderBy('id')->first();
        if ($existing) {
            return response()->json(['id' => $existing->id, 'name' => $existing->name, 'existing' => true]);
        }

        $customer = Customer::create([
            'name' => $name,
            'phone' => $data['phone'] ?? null,
            'address' => $data['address'] ?? null,
            'notes' => $data['notes'] ?? null,
        ]);

        AuditService::log('created', 'customer', $customer->id, null, $customer->only(['name', 'phone', 'address', 'notes']), "Customer {$customer->name} ditambahkan dari form invoice");

        return response()->json(['id' => $customer->id, 'name' => $customer->name], 201);
    }

    public function storeInvoice(Request $request)
    {
        Gate::authorize('finance.manage');

        $data = $request->validate([
            'customer_id' => ['required', 'exists:customers,id'],
            'voyage_id' => ['nullable', 'exists:voyages,id'],
            'vessel_id' => ['nullable', 'exists:vessels,id'],
            'issue_date' => ['required', 'date'],
            'due_date' => ['nullable', 'date'],
            'pph23' => ['required', 'boolean'],
            'pph_type' => ['nullable', 'string', 'in:'.implode(',', array_keys(self::PPH_RATES))],
            'pph_rate' => ['nullable', 'numeric', 'min:0', 'max:0.2'], // 0.012 utk charter
            'invoice_kind' => ['nullable', 'in:umum,dp,pelunasan,dp100'],
            'receivable_category' => ['nullable', 'in:keagenan,supplier'],
            'fp_number' => ['nullable', 'string', 'max:60'],
            'nsfp' => ['nullable', 'string', 'max:60'],
            'tax_invoice_no' => ['nullable', 'string', 'max:60'],
            'tax_invoice_date' => ['nullable', 'date'],
            'ppn_rate' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'dp_applied' => ['nullable', 'numeric', 'min:0'],
            'retention_pct' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'notes' => ['nullable', 'string', 'max:1000'],
            'items' => ['required', 'array', 'min:1'],
            'items.*.description' => ['required', 'string', 'max:200'],
            'items.*.qty' => ['required', 'numeric', 'min:0.01'],
            'items.*.price' => ['required', 'numeric', 'min:0'],
            'items.*.kind' => ['nullable', 'in:jasa,material'],
        ]);

        $invoice = DB::transaction(function () use ($data) {
            [$pph23, $pphRateInput] = $this->resolvePphInput($data);

            $math = $this->invoiceMath(
                $data['items'],
                $pph23,
                $pphRateInput,
                (float) ($data['dp_applied'] ?? 0),
                (float) ($data['retention_pct'] ?? 0),
                (float) ($data['ppn_rate'] ?? 12),
            );

            $pphType = $this->resolvePphType($data['pph_type'] ?? null, (float) $math['pph_rate']);
            // Satu nomor Faktur Pajak untuk tax_invoice_no & fp_number (dibaca modul voyage).
            $taxInvoiceNo = $data['tax_invoice_no'] ?? $data['fp_number'] ?? null;

            $vesselId = $data['vessel_id'] ?? null;
            if (! $vesselId && ! empty($data['voyage_id'])) {
                $vesselId = \App\Models\Voyage::find($data['voyage_id'])?->vessel_id;
            }

            $invoice = Invoice::create([
                'number' => $this->nextNumber('INV'),
                'customer_id' => $data['customer_id'],
                'voyage_id' => $data['voyage_id'] ?? null,
                'vessel_id' => $vesselId,
                'issue_date' => $data['issue_date'],
                'due_date' => $data['due_date'] ?? null,
                'status' => InvoiceStatus::Unpaid->value,
                'subtotal' => $math['subtotal'],
                'jasa_total' => $math['jasa_total'],
                'material_total' => $math['material_total'],
                'dpp' => $math['dpp'],
                'ppn_rate' => $math['ppn_rate'],
                'ppn_amount' => $math['ppn_amount'],
                'pph_type' => $pphType,
                'pph_rate' => $math['pph_rate_percent'],
                'pph23_amount' => $math['pph23_amount'],
                'dp_applied' => $math['dp_applied'],
                'retention_pct' => (float) ($data['retention_pct'] ?? 0),
                'retention_amount' => $math['retention_amount'],
                'nsfp' => $data['nsfp'] ?? null,
                'tax_invoice_no' => $taxInvoiceNo,
                'tax_invoice_date' => $data['tax_invoice_date'] ?? null,
                'invoice_kind' => $data['invoice_kind'] ?? 'umum',
                'receivable_category' => Invoice::resolveReceivableCategory(
                    $data['receivable_category'] ?? null,
                    (int) $data['customer_id'],
                    ! empty($data['voyage_id']) ? (int) $data['voyage_id'] : null,
                ),
                'fp_number' => $taxInvoiceNo,
                'total' => $math['total'],
                'notes' => $data['notes'] ?? null,
                'created_by' => auth()->id(),
            ]);

            foreach ($data['items'] as $item) {
                InvoiceItem::create([
                    'invoice_id' => $invoice->id,
                    'description' => $item['description'],
                    'qty' => $item['qty'],
                    'price' => $item['price'],
                    'kind' => $item['kind'] ?? 'jasa',
                    'amount' => $item['qty'] * $item['price'],
                ]);
            }

            // Jurnal: piutang = netto; pendapatan = subtotal; PPN = hutang pajak; PPh 23 ditahan customer.
            $grossAr = $math['total'] + $math['dp_applied'] + $math['retention_amount'];
            $this->journal->post(
                [
                    ['account' => '1100', 'debit' => $grossAr],
                    ...( $math['pph23_amount'] > 0 ? [['account' => '2101', 'debit' => $math['pph23_amount']]] : [] ),
                    ['account' => '4300', 'credit' => $math['subtotal']],
                    ...( $math['ppn_amount'] > 0 ? [['account' => '2101', 'credit' => $math['ppn_amount']]] : [] ),
                ],
                "Invoice {$invoice->number}",
                'invoice',
                $invoice->id,
                $data['issue_date'],
            );

            if ($math['pph23_amount'] > 0) {
                WithholdingTax::create([
                    'type' => $this->withholdingType($pphType),
                    'period' => substr($data['issue_date'], 0, 7),
                    'date' => $data['issue_date'],
                    'base_amount' => $math['jasa_total'],
                    'rate' => $math['pph_rate_percent'],
                    'tax_amount' => $math['pph23_amount'],
                    'counterparty' => Customer::find($data['customer_id'])?->name,
                    'ref_type' => 'invoice',
                    'ref_id' => $invoice->id,
                    'status' => 'tercatat',
                ]);
            }

            return $invoice;
        });

        AuditService::log('created', 'invoice', $invoice->id, null, $data, "Invoice baru {$invoice->number}");

        return back()->with('success', "Invoice {$invoice->number} dibuat (total ".number_format($invoice->total, 0, ',', '.').").");
    }

    public function payInvoice(Request $request, Invoice $invoice)
    {
        Gate::authorize('finance.manage');

        $data = $request->validate([
            'amount' => ['required', 'numeric', 'min:1'],
            'bank_fee' => ['nullable', 'numeric', 'min:0'],
            'cash_account_id' => ['required', 'exists:cash_accounts,id'],
            'date' => ['required', 'date'],
            'method' => ['nullable', 'in:transfer,cash,giro'],
            'reference' => ['nullable', 'string', 'max:80'],
            'cheque_number' => ['nullable', 'string', 'max:60'],
        ]);

        $sisa = (float) $invoice->total - (float) $invoice->paid_amount;
        if ($data['amount'] > $sisa + 0.01) {
            return back()->with('error', 'Jumlah pembayaran melebihi sisa tagihan.');
        }

        $gross = (float) $data['amount'];
        $fee = (float) ($data['bank_fee'] ?? 0);
        $net = max(0, $gross - $fee);

        DB::transaction(function () use ($data, $invoice, $gross, $fee, $net) {
            Payment::create([
                'invoice_id' => $invoice->id,
                'date' => $data['date'],
                'amount' => $gross,
                'bank_fee' => $fee,
                'net_amount' => $net,
                'method' => $data['method'] ?? 'transfer',
                'reference' => $data['reference'] ?? null,
                'cash_account_id' => $data['cash_account_id'],
            ]);

            $paid = (float) $invoice->paid_amount + $gross;
            $isPaid = $paid >= (float) $invoice->total - 0.01;
            $invoice->update([
                'paid_amount' => $paid,
                'status' => $isPaid ? InvoiceStatus::Paid->value : InvoiceStatus::Partial->value,
                ...($isPaid ? [
                    'paid_at' => $data['date'],
                    'paid_method' => $data['method'] ?? 'transfer',
                    'paid_ref' => $data['reference'] ?? $data['cheque_number'] ?? null,
                ] : []),
            ]);

            \App\Models\BbmTransaction::where('invoice_id', $invoice->id)->update([
                'payment_status' => $isPaid ? 'lunas' : 'sebagian_dibayar',
                'paid_at' => $isPaid ? $data['date'] : null,
            ]);

            $cash = CashAccount::findOrFail($data['cash_account_id']);
            $cash->increment('balance', $net);

            CashTransaction::create([
                'cash_account_id' => $cash->id,
                'direction' => 'in',
                'amount' => $net,
                'gross_amount' => $gross,
                'fee_amount' => $fee,
                'date' => $data['date'],
                'category' => 'pendapatan',
                'reference' => $invoice->number,
                'notes' => $fee > 0
                    ? "Bruto: Rp ".number_format($gross, 0, ',', '.')." | Potongan bank: Rp ".number_format($fee, 0, ',', '.')." | Bersih masuk: Rp ".number_format($net, 0, ',', '.')
                    : null,
                'created_by' => auth()->id(),
            ]);

            $lines = [
                ['account' => $this->cashCode($cash), 'debit' => $net],
            ];
            if ($fee > 0) {
                $lines[] = ['account' => '5900', 'debit' => $fee];
            }
            $lines[] = ['account' => '1100', 'credit' => $gross];

            $entry = $this->journal->post(
                $lines,
                "Pembayaran invoice {$invoice->number}".($fee > 0 ? " (Potongan bank Rp ".number_format($fee, 0, ',', '.').")" : ''),
                'payment',
                $invoice->id,
                $data['date'],
            );
            CashTransaction::where('cash_account_id', $cash->id)
                ->where('reference', $invoice->number)
                ->whereNull('journal_entry_id')
                ->update(['journal_entry_id' => $entry->id]);
            Payment::where('invoice_id', $invoice->id)
                ->where('journal_entry_id', null)
                ->orderByDesc('id')->limit(1)
                ->update(['journal_entry_id' => $entry->id]);
        });

        return back()->with('success', 'Pembayaran tersimpan & jurnal dibuat.');
    }

    public function storeBill(Request $request)
    {
        Gate::authorize('finance.manage');

        $data = $request->validate([
            'supplier_id' => ['required', 'exists:suppliers,id'],
            'voyage_id' => ['nullable', 'exists:voyages,id'],
            'category' => ['required', 'string', 'max:60'],
            'issue_date' => ['required', 'date'],
            'due_date' => ['nullable', 'date'],
            'pph_type' => ['nullable', 'in:pph23,pph4(2)'],
            'notes' => ['nullable', 'string', 'max:1000'],
            'items' => ['required', 'array', 'min:1'],
            'items.*.description' => ['required', 'string', 'max:200'],
            'items.*.amount' => ['required', 'numeric', 'min:0.01'],
        ]);

        $bill = DB::transaction(function () use ($data) {
            $subtotal = collect($data['items'])->sum(fn ($i) => $i['amount']);
            $ppn = round($subtotal * 0.11);
            $rate = ($data['pph_type'] ?? null) === 'pph4(2)' ? 2.5 : (($data['pph_type'] ?? null) === 'pph23' ? 2 : 0);
            $pph = round($subtotal * $rate / 100);
            $total = $subtotal + $ppn - $pph;

            $desc = collect($data['items'])->pluck('description')->implode(', ');

            $bill = Bill::create([
                'number' => $this->nextNumber('BILL'),
                'supplier_id' => $data['supplier_id'],
                'voyage_id' => $data['voyage_id'] ?? null,
                'category' => $data['category'],
                'issue_date' => $data['issue_date'],
                'due_date' => $data['due_date'] ?? null,
                'status' => BillStatus::Unpaid->value,
                'subtotal' => $subtotal,
                'ppn_amount' => $ppn,
                'pph_withheld' => $pph,
                'pph_type' => $data['pph_type'] ?? null,
                'total' => $total,
                'notes' => ($data['notes'] ?? null) ? $data['notes'].' â€” '.$desc : $desc,
            ]);

            // Beban: assist â†’ 5300, drydock/sparepart/bengkel â†’ 5100, bbm â†’ 5000, sewa â†’ 5400, lainnya â†’ 5900
            $expenseCode = match ($data['category']) {
                'assist' => '5300',
                'bbm' => '5000',
                'sewa' => '5400',
                'sparepart', 'drydock', 'jasa_bengkel', 'servis' => '5100',
                default => '5900',
            };

            $this->journal->post(
                [
                    ['account' => $expenseCode, 'debit' => $subtotal],
                    ...( $ppn > 0 ? [['account' => '1200', 'debit' => $ppn]] : [] ), // PPN masukan
                    ['account' => '2100', 'credit' => $total],                         // hutang usaha (netto)
                    ...( $pph > 0 ? [['account' => '2101', 'credit' => $pph]] : [] ), // PPh ditahan â†’ hutang pajak
                ],
                "Bill {$bill->number} â€” {$desc}",
                'bill',
                $bill->id,
                $data['issue_date'],
            );

            if ($pph > 0) {
                WithholdingTax::create([
                    'type' => $data['pph_type'] ?? 'pph23',
                    'period' => substr($data['issue_date'], 0, 7),
                    'date' => $data['issue_date'],
                    'base_amount' => $subtotal,
                    'rate' => $rate,
                    'tax_amount' => $pph,
                    'counterparty' => Supplier::find($data['supplier_id'])?->name,
                    'ref_type' => 'bill',
                    'ref_id' => $bill->id,
                    'status' => 'tercatat',
                ]);
            }

            PaymentSchedule::create([
                'ref_type' => 'bill',
                'ref_id' => $bill->id,
                'due_date' => $data['due_date'] ?? $data['issue_date'],
                'amount' => $total,
                'description' => "Bayar bill {$bill->number} â€” {$desc}",
                'status' => 'menunggu',
            ]);

            return $bill;
        });

        AuditService::log('created', 'bill', $bill->id, null, $data, "Bill baru {$bill->number} ({$data['category']})");

        return back()->with('success', "Bill {$bill->number} tersimpan & masuk Jadwal Bayar.");
    }

    public function payBill(Request $request, Bill $bill)
    {
        Gate::authorize('finance.manage');

        $data = $request->validate([
            'amount' => ['required', 'numeric', 'min:1'],
            'bank_fee' => ['nullable', 'numeric', 'min:0'],
            'cash_account_id' => ['required', 'exists:cash_accounts,id'],
            'date' => ['required', 'date'],
            'method' => ['nullable', 'in:transfer,cash,giro'],
            'cheque_number' => ['nullable', 'string', 'max:60'],
        ]);

        $sisa = (float) $bill->total - (float) $bill->paid_amount;
        if ($data['amount'] > $sisa + 0.01) {
            return back()->with('error', 'Jumlah pembayaran melebihi sisa tagihan.');
        }

        $gross = (float) $data['amount'];
        $fee = (float) ($data['bank_fee'] ?? 0);
        $net = $gross + $fee;

        DB::transaction(function () use ($data, $bill, $gross, $fee, $net) {
            BillPayment::create([
                'bill_id' => $bill->id,
                'date' => $data['date'],
                'amount' => $gross,
                'bank_fee' => $fee,
                'net_amount' => $net,
                'method' => $data['method'] ?? 'transfer',
                'cheque_number' => $data['cheque_number'] ?? null,
                'cash_account_id' => $data['cash_account_id'],
            ]);

            $paid = (float) $bill->paid_amount + $gross;
            $bill->update([
                'paid_amount' => $paid,
                'status' => $paid >= (float) $bill->total - 0.01
                    ? BillStatus::Paid->value
                    : BillStatus::Partial->value,
            ]);

            $cash = CashAccount::findOrFail($data['cash_account_id']);
            $cash->decrement('balance', $net);
            CashTransaction::create([
                'cash_account_id' => $cash->id,
                'direction' => 'out',
                'amount' => $net,
                'gross_amount' => $gross,
                'fee_amount' => $fee,
                'date' => $data['date'],
                'category' => $bill->category,
                'reference' => $bill->number,
                'notes' => $fee > 0
                    ? "Bruto hutang: Rp ".number_format($gross, 0, ',', '.')." | Biaya bank: Rp ".number_format($fee, 0, ',', '.')." | Total keluar: Rp ".number_format($net, 0, ',', '.')
                    : null,
                'created_by' => auth()->id(),
            ]);

            $lines = [
                ['account' => '2100', 'debit' => $gross],
            ];
            if ($fee > 0) {
                $lines[] = ['account' => '5900', 'debit' => $fee];
            }
            $lines[] = ['account' => $this->cashCode($cash), 'credit' => $net];

            $billEntry = $this->journal->post(
                $lines,
                "Pembayaran bill {$bill->number}".($fee > 0 ? " (Biaya bank Rp ".number_format($fee, 0, ',', '.').")" : ''),
                'bill_payment',
                $bill->id,
                $data['date'],
            );
            BillPayment::where('bill_id', $bill->id)
                ->where('journal_entry_id', null)
                ->orderByDesc('id')->limit(1)
                ->update(['journal_entry_id' => $billEntry->id]);
            CashTransaction::where('cash_account_id', $cash->id)
                ->where('reference', $bill->number)
                ->whereNull('journal_entry_id')
                ->update(['journal_entry_id' => $billEntry->id]);

            PaymentSchedule::where('ref_type', 'bill')
                ->where('ref_id', $bill->id)
                ->where('status', '!=', 'lunas')
                ->update([
                    'status' => $bill->fresh()->status === BillStatus::Paid->value ? 'lunas' : 'menunggu',
                    'paid_at' => $bill->fresh()->status === BillStatus::Paid->value ? $data['date'] : null,
                ]);
        });

        return back()->with('success', 'Pembayaran bill tersimpan & jurnal dibuat.');
    }

    public function storeCash(Request $request)
    {
        Gate::authorize('finance.manage');

        $data = $request->validate([
            'cash_account_id' => ['required', 'exists:cash_accounts,id'],
            'direction' => ['required', 'in:in,out'],
            'amount' => ['required', 'numeric', 'min:0.01'],
            'bank_fee' => ['nullable', 'numeric', 'min:0'],
            'date' => ['required', 'date'],
            'category' => ['nullable', 'string', 'max:60'],
            'notes' => ['nullable', 'string', 'max:500'],
        ]);

        $fee = (float) ($data['bank_fee'] ?? 0);
        $amount = (float) $data['amount'];
        $net = $data['direction'] === 'in' ? max(0, $amount - $fee) : ($amount + $fee);

        DB::transaction(function () use ($data, $amount, $fee, $net) {
            $cash = CashAccount::findOrFail($data['cash_account_id']);
            $delta = $data['direction'] === 'in' ? $net : -$net;
            $cash->increment('balance', $delta);

            $t = CashTransaction::create([
                'cash_account_id' => $cash->id,
                'direction' => $data['direction'],
                'amount' => $net,
                'gross_amount' => $amount,
                'fee_amount' => $fee,
                'date' => $data['date'],
                'category' => $data['category'] ?? 'lainnya',
                'notes' => $data['notes'] ?? null,
                'created_by' => auth()->id(),
            ]);

            $expenseCode = $data['category'] === 'bbm' ? '5000' : ($data['category'] === 'gaji' ? '5200' : '5900');
            $lines = [];
            if ($data['direction'] === 'in') {
                $lines[] = ['account' => $this->cashCode($cash), 'debit' => $net];
                if ($fee > 0) {
                    $lines[] = ['account' => '5900', 'debit' => $fee];
                }
                $lines[] = ['account' => '4300', 'credit' => $amount];
            } else {
                $lines[] = ['account' => $expenseCode, 'debit' => $amount];
                if ($fee > 0) {
                    $lines[] = ['account' => '5900', 'debit' => $fee];
                }
                $lines[] = ['account' => $this->cashCode($cash), 'credit' => $net];
            }

            $entry = $this->journal->post(
                $lines,
                'Kas/Bank - '.($data['category'] ?? 'lainnya').($fee > 0 ? " (Biaya bank Rp ".number_format($fee, 0, ',', '.').")" : ''),
                'cash',
                $t->id,
                $data['date'],
            );
            $t->update(['journal_entry_id' => $entry->id]);
        });

        return back()->with('success', 'Transaksi kas/bank tersimpan.');
    }

    public function storeJournal(Request $request)
    {
        Gate::authorize('finance.manage');

        $data = $request->validate([
            'entry_date' => ['required', 'date'],
            'memo' => ['required', 'string', 'max:200'],
            'lines' => ['required', 'array', 'min:2'],
            'lines.*.account' => ['required', 'exists:accounts,code'],
            'lines.*.debit' => ['nullable', 'numeric', 'min:0'],
            'lines.*.credit' => ['nullable', 'numeric', 'min:0'],
        ]);

        try {
            $entry = $this->journal->post($data['lines'], $data['memo'], 'manual', null, $data['entry_date']);
        } catch (\InvalidArgumentException $e) {
            return back()->with('error', $e->getMessage());
        }

        AuditService::log('created', 'journal_entry', $entry->id, null, $data, 'Jurnal manual');

        return back()->with('success', 'Jurnal manual tersimpan.');
    }

    public function generatePayroll(Request $request, PayrollPeriod $period)
    {
        Gate::authorize('finance.manage');
        if ($period->status === 'posted') {
            return back()->with('error', 'Periode payroll sudah diposting.');
        }
        $type = $request->input('type') === 'THR' ? 'THR' : 'Gaji';
        $count = app(PayrollService::class)->generate($period, $type);

        return back()->with('success', "{$count} slip payroll {$type} draft dibuat (termasuk perhitungan PPh 21).");
    }

    public function postPayroll(Request $request, PayrollPeriod $period)
    {
        Gate::authorize('finance.manage');

        if ($period->status === 'posted') {
            return back()->with('error', 'Periode sudah diposting.');
        }

        app(PayrollService::class)->post($period, '1003');

        return back()->with('success', "Payroll {$period->year_month} diposting â€” jurnal beban gaji & PPh 21 dibuat.");
    }

    public function runDepreciation(Request $request)
    {
        Gate::authorize('finance.manage');

        $period = now()->format('Y-m');
        $created = 0;

        foreach (Asset::where('status', 'aktif')->get() as $asset) {
            if (\App\Models\AssetDepreciation::where('asset_id', $asset->id)->where('period', $period)->exists()) {
                continue;
            }
            $monthly = ((float) $asset->acquisition_cost - (float) $asset->salvage_value) / max(1, $asset->useful_life_months);
            if ($monthly <= 0) {
                continue;
            }
            if ((float) $asset->accumulated_depreciation + $monthly > (float) $asset->acquisition_cost - (float) $asset->salvage_value) {
                continue;
            }

            $entry = $this->journal->post(
                [
                    ['account' => '5500', 'debit' => round($monthly, 2)],
                    ['account' => '1399', 'credit' => round($monthly, 2)],
                ],
                "Penyusutan {$asset->name} ({$period})",
                'depreciation',
                $asset->id,
                now()->toDateString(),
            );

            \App\Models\AssetDepreciation::create([
                'asset_id' => $asset->id,
                'period' => $period,
                'amount' => round($monthly, 2),
                'journal_entry_id' => $entry->id,
            ]);
            $asset->increment('accumulated_depreciation', round($monthly, 2));
            $created++;
        }

        return back()->with('success', "Jurnal penyusutan periode {$period} dibuat untuk {$created} aset.");
    }

    public function setorPajak(Request $request, WithholdingTax $tax)
    {
        Gate::authorize('finance.manage');

        if ($tax->status === 'setor') {
            return back()->with('error', 'Sudah pernah disetor.');
        }

        DB::transaction(function () use ($tax) {
            $cash = CashAccount::where('type', 'bank')->first();
            $cash->decrement('balance', $tax->tax_amount);
            CashTransaction::create([
                'cash_account_id' => $cash->id,
                'direction' => 'out',
                'amount' => $tax->tax_amount,
                'date' => now()->toDateString(),
                'category' => 'pajak',
                'reference' => strtoupper($tax->type),
                'created_by' => auth()->id(),
            ]);
            $this->journal->post(
                [
                    ['account' => '2101', 'debit' => (float) $tax->tax_amount],
                    ['account' => $this->cashCode($cash), 'credit' => (float) $tax->tax_amount],
                ],
                'Setor pajak '.strtoupper($tax->type).' periode '.($tax->period ?? '-'),
                'tax',
                $tax->id,
            );
            $tax->update(['status' => 'setor', 'paid_at' => now()->toDateString()]);
        });

        return back()->with('success', 'Setor pajak tercatat (kas & jurnal).');
    }

    private function cashCode(CashAccount $cash): string
    {
        return Account::find($cash->account_id)?->code ?? '1001';
    }

    private function nextNumber(string $prefix): string
    {
        $year = now()->year;
        $count = match ($prefix) {
            'INV' => Invoice::whereYear('created_at', $year)->count() + 1,
            default => Bill::whereYear('created_at', $year)->count() + 1,
        };

        return sprintf('%s-%d-%04d', $prefix, $year, $count);
    }

    // ===== Helper CRUD (Fase A) =====

    /** Hapus jurnal yang dihasilkan dari sebuah sumber. */
    private function deleteJournalFor(string $sourceType, int $sourceId): void
    {
        $entryIds = JournalEntry::where('source_type', $sourceType)
            ->where('source_id', $sourceId)
            ->pluck('id');
        if ($entryIds->isEmpty()) {
            return;
        }
        JournalLine::whereIn('entry_id', $entryIds)->delete();
        JournalEntry::whereIn('id', $entryIds)->delete();
    }

    /** Tulis ulang jurnal invoice (hanya bila belum ada pembayaran). */
    private function repostInvoiceJournal(Invoice $invoice): void
    {
        $this->deleteJournalFor('invoice', $invoice->id);
        $subtotal = (float) $invoice->subtotal;
        $ppn = (float) $invoice->ppn_amount;
        $pph23 = (float) $invoice->pph23_amount;
        $total = (float) $invoice->total;
        $grossAr = $total + (float) ($invoice->dp_applied ?? 0) + (float) ($invoice->retention_amount ?? 0);

        $this->journal->post(
            [
                ['account' => '1100', 'debit' => $grossAr],
                ...( $pph23 > 0 ? [['account' => '2101', 'debit' => $pph23]] : [] ),
                ['account' => '4300', 'credit' => $subtotal],
                ...( $ppn > 0 ? [['account' => '2101', 'credit' => $ppn]] : [] ),
            ],
            "Invoice {$invoice->number} (diedit)",
            'invoice',
            $invoice->id,
            $invoice->issue_date?->toDateString() ?? now()->toDateString(),
        );
    }

    /** Sinkronkan record PPh invoice mengikuti invoice (buat/hapus). */
    private function syncInvoiceWithholding(Invoice $invoice): void
    {
        WithholdingTax::where('ref_type', 'invoice')->where('ref_id', $invoice->id)->delete();
        if ((float) $invoice->pph23_amount > 0) {
            WithholdingTax::create([
                'type' => $this->withholdingType($invoice->pph_type ?? null),
                'period' => $invoice->issue_date?->format('Y-m') ?? now()->format('Y-m'),
                'date' => $invoice->issue_date?->toDateString() ?? now()->toDateString(),
                'base_amount' => (float) ($invoice->jasa_total ?: $invoice->subtotal),
                'rate' => (float) ($invoice->pph_rate ?: 2),
                'tax_amount' => $invoice->pph23_amount,
                'counterparty' => $invoice->customer?->name,
                'ref_type' => 'invoice',
                'ref_id' => $invoice->id,
                'status' => 'tercatat',
            ]);
        }
    }

    /** Hapus jurnal + kas terkait sebuah pembayaran (reversal by deletion + audit). */
    private function reversePaymentJournal(?int $cashTransactionId, float $amount): void
    {
        if ($cashTransactionId) {
            $txn = CashTransaction::find($cashTransactionId);
            if ($txn) {
                $cash = CashAccount::find($txn->cash_account_id);
                if ($cash) {
                    $cash->decrement('balance', $txn->amount); // balikkan pemasukan
                }
                $this->deleteJournalFor('payment', (int) $txn->journal_entry_id ? 0 : 0); // no-op safety
                if ($txn->journal_entry_id) {
                    JournalLine::whereIn('entry_id', [$txn->journal_entry_id])->delete();
                    JournalEntry::where('id', $txn->journal_entry_id)->delete();
                }
                $txn->delete();
            }
        }
    }

    // ===== Edit / Hapus (Fase A - aturan Aman) =====

    public function updateInvoice(Request $request, Invoice $invoice)
    {
        Gate::authorize('finance.manage');

        if ((float) $invoice->paid_amount > 0) {
            return back()->with('error', 'Invoice yang sudah menerima pembayaran tidak dapat diedit - hapus pembayarannya dulu atau buat invoice koreksi.');
        }

        $data = $request->validate([
            'customer_id' => ['required', 'exists:customers,id'],
            'voyage_id' => ['nullable', 'exists:voyages,id'],
            'vessel_id' => ['nullable', 'exists:vessels,id'],
            'issue_date' => ['required', 'date'],
            'due_date' => ['nullable', 'date'],
            'pph23' => ['required', 'boolean'],
            'pph_type' => ['nullable', 'string', 'in:'.implode(',', array_keys(self::PPH_RATES))],
            'pph_rate' => ['nullable', 'numeric', 'min:0', 'max:0.2'],
            'ppn_rate' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'dp_applied' => ['nullable', 'numeric', 'min:0'],
            'retention_pct' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'nsfp' => ['nullable', 'string', 'max:60'],
            'tax_invoice_no' => ['nullable', 'string', 'max:60'],
            'tax_invoice_date' => ['nullable', 'date'],
            'fp_number' => ['nullable', 'string', 'max:60'],
            'invoice_kind' => ['nullable', 'in:umum,dp,pelunasan,dp100'],
            'receivable_category' => ['nullable', 'in:keagenan,supplier'],
            'notes' => ['nullable', 'string', 'max:1000'],
            'items' => ['required', 'array', 'min:1'],
            'items.*.description' => ['required', 'string', 'max:200'],
            'items.*.qty' => ['required', 'numeric', 'min:0.01'],
            'items.*.price' => ['required', 'numeric', 'min:0'],
            'items.*.kind' => ['nullable', 'in:jasa,material'],
        ]);

        $before = $invoice->only(['customer_id', 'subtotal', 'total', 'pph23_amount', 'receivable_category']);

        DB::transaction(function () use ($invoice, $data) {
            [$pph23, $pphRateInput] = $this->resolvePphInput($data);

            $math = $this->invoiceMath(
                $data['items'],
                $pph23,
                $pphRateInput,
                (float) ($data['dp_applied'] ?? $invoice->dp_applied ?? 0),
                (float) ($data['retention_pct'] ?? $invoice->retention_pct ?? 0),
                (float) ($data['ppn_rate'] ?? $invoice->ppn_rate ?? 12),
            );

            $pphType = $this->resolvePphType($data['pph_type'] ?? null, (float) $math['pph_rate']);
            $taxInvoiceNo = $data['tax_invoice_no'] ?? $data['fp_number'] ?? null;

            $vesselId = $data['vessel_id'] ?? $invoice->vessel_id;
            if (! empty($data['voyage_id']) && empty($data['vessel_id'])) {
                $vesselId = \App\Models\Voyage::find($data['voyage_id'])?->vessel_id ?? $vesselId;
            }

            $invoice->update([
                'customer_id' => $data['customer_id'],
                'voyage_id' => $data['voyage_id'] ?? null,
                'vessel_id' => $vesselId,
                'issue_date' => $data['issue_date'],
                'due_date' => $data['due_date'] ?? null,
                'subtotal' => $math['subtotal'],
                'jasa_total' => $math['jasa_total'],
                'material_total' => $math['material_total'],
                'dpp' => $math['dpp'],
                'ppn_rate' => $math['ppn_rate'],
                'ppn_amount' => $math['ppn_amount'],
                'pph_type' => $pphType,
                'pph_rate' => $math['pph_rate_percent'],
                'pph23_amount' => $math['pph23_amount'],
                'dp_applied' => $math['dp_applied'],
                'retention_pct' => (float) ($data['retention_pct'] ?? $invoice->retention_pct ?? 0),
                'retention_amount' => $math['retention_amount'],
                'nsfp' => $data['nsfp'] ?? null,
                'tax_invoice_no' => $taxInvoiceNo,
                'tax_invoice_date' => $data['tax_invoice_date'] ?? null,
                'fp_number' => $taxInvoiceNo,
                'invoice_kind' => $data['invoice_kind'] ?? $invoice->invoice_kind ?? 'umum',
                'receivable_category' => Invoice::resolveReceivableCategory(
                    $data['receivable_category'] ?? null,
                    (int) $data['customer_id'],
                    ! empty($data['voyage_id']) ? (int) $data['voyage_id'] : null,
                ),
                'total' => $math['total'],
                'notes' => $data['notes'] ?? null,
            ]);

            $invoice->items()->delete();
            foreach ($data['items'] as $item) {
                InvoiceItem::create([
                    'invoice_id' => $invoice->id,
                    'description' => $item['description'],
                    'qty' => $item['qty'],
                    'price' => $item['price'],
                    'kind' => $item['kind'] ?? 'jasa',
                    'amount' => $item['qty'] * $item['price'],
                ]);
            }

            $this->repostInvoiceJournal($invoice);
            $this->syncInvoiceWithholding($invoice);
        });

        AuditService::log('updated', 'invoice', $invoice->id, $before, $data, "Invoice diedit: {$invoice->number} (jurnal ditulis ulang)");

        return back()->with('success', "Invoice {$invoice->number} diperbarui & jurnal ditulis ulang.");
    }

    public function deleteInvoice(Invoice $invoice)
    {
        Gate::authorize('finance.manage');

        if ((float) $invoice->paid_amount > 0) {
            return back()->with('error', 'Invoice yang sudah dibayar tidak dapat dihapus.');
        }

        $before = $invoice->toArray();

        DB::transaction(function () use ($invoice) {
            $this->deleteJournalFor('invoice', $invoice->id);
            $this->syncInvoiceWithholding($invoice->fresh() ?? $invoice); // masih punya pph? -> setelah delete kita hapus manual:
            WithholdingTax::where('ref_type', 'invoice')->where('ref_id', $invoice->id)->delete();
            \App\Models\BbmTransaction::where('invoice_id', $invoice->id)->update([
                'invoice_id' => null,
                'payment_status' => 'belum_ditagihkan',
                'paid_at' => null,
            ]);
            $invoice->items()->delete();
            $invoice->delete();
        });

        AuditService::log('deleted', 'invoice', $invoice->id, $before, null, "Invoice dihapus (soft): {$invoice->number}");

        return back()->with('success', "Invoice {$invoice->number} dihapus (jurnal dibatalkan).");
    }

    public function deletePayment(Payment $payment)
    {
        Gate::authorize('finance.manage');

        $invoice = Invoice::findOrFail($payment->invoice_id);
        $before = $payment->toArray();

        DB::transaction(function () use ($payment, $invoice) {
            $this->reversePayment($payment);

            $invoice->decrement('paid_amount', $payment->amount);
            $paid = (float) $invoice->fresh()->paid_amount;
            $newStatus = $paid <= 0.01 ? 'unpaid' : ($paid >= (float) $invoice->total - 0.01 ? 'paid' : 'partial');
            $invoice->update(['status' => $newStatus]);
            \App\Models\BbmTransaction::where('invoice_id', $invoice->id)->update([
                'payment_status' => $newStatus === 'paid' ? 'lunas' : ($newStatus === 'partial' ? 'sebagian_dibayar' : 'menunggu_pembayaran'),
                'paid_at' => $newStatus === 'paid' ? $invoice->paid_at?->toDateString() : null,
            ]);

            $payment->delete();
        });

        AuditService::log('payment_reversed', 'invoice', $invoice->id, $before, null, "Pembayaran {$invoice->number} dibatalkan (jurnal & kas dibalikkan)");

        return back()->with('success', "Pembayaran {$invoice->number} dibatalkan - kas & jurnal dibalikkan.");
    }

    public function updateBill(Request $request, Bill $bill)
    {
        Gate::authorize('finance.manage');

        if ((float) $bill->paid_amount > 0) {
            return back()->with('error', 'Bill yang sudah dibayar tidak dapat diedit.');
        }

        $data = $request->validate([
            'supplier_id' => ['required', 'exists:suppliers,id'],
            'voyage_id' => ['nullable', 'exists:voyages,id'],
            'category' => ['required', 'string', 'max:60'],
            'issue_date' => ['required', 'date'],
            'due_date' => ['nullable', 'date'],
            'pph_type' => ['nullable', 'in:pph23,pph4(2)'],
            'notes' => ['nullable', 'string', 'max:1000'],
            'items' => ['required', 'array', 'min:1'],
            'items.*.description' => ['required', 'string', 'max:200'],
            'items.*.amount' => ['required', 'numeric', 'min:0.01'],
        ]);

        $before = $bill->only(['supplier_id', 'category', 'subtotal', 'total']);

        DB::transaction(function () use ($bill, $data) {
            $subtotal = collect($data['items'])->sum(fn ($i) => $i['amount']);
            $ppn = round($subtotal * 0.11);
            $rate = ($data['pph_type'] ?? null) === 'pph4(2)' ? 2.5 : (($data['pph_type'] ?? null) === 'pph23' ? 2 : 0);
            $pph = round($subtotal * $rate / 100);
            $total = $subtotal + $ppn - $pph;
            $desc = collect($data['items'])->pluck('description')->implode(', ');
            $expenseCode = match ($data['category']) {
                'assist' => '5300', 'bbm' => '5000', 'sewa' => '5400',
                'sparepart', 'drydock', 'jasa_bengkel', 'servis' => '5100',
                default => '5900',
            };

            $bill->update([
                'supplier_id' => $data['supplier_id'],
                'voyage_id' => $data['voyage_id'] ?? null,
                'category' => $data['category'],
                'issue_date' => $data['issue_date'],
                'due_date' => $data['due_date'] ?? null,
                'subtotal' => $subtotal,
                'ppn_amount' => $ppn,
                'pph_withheld' => $pph,
                'pph_type' => $data['pph_type'] ?? null,
                'total' => $total,
                'notes' => ($data['notes'] ?? null) ? $data['notes'].' - '.$desc : $desc,
            ]);

            $this->deleteJournalFor('bill', $bill->id);
            $this->journal->post(
                [
                    ['account' => $expenseCode, 'debit' => $subtotal],
                    ...( $ppn > 0 ? [['account' => '1200', 'debit' => $ppn]] : [] ),
                    ['account' => '2100', 'credit' => $total],
                    ...( $pph > 0 ? [['account' => '2101', 'credit' => $pph]] : [] ),
                ],
                "Bill {$bill->number} (diedit)",
                'bill',
                $bill->id,
                $data['issue_date'],
            );

            WithholdingTax::where('ref_type', 'bill')->where('ref_id', $bill->id)->delete();
            if ($pph > 0) {
                WithholdingTax::create([
                    'type' => $data['pph_type'] ?? 'pph23',
                    'period' => substr($data['issue_date'], 0, 7),
                    'date' => $data['issue_date'],
                    'base_amount' => $subtotal,
                    'rate' => $rate,
                    'tax_amount' => $pph,
                    'counterparty' => $bill->supplier?->name,
                    'ref_type' => 'bill',
                    'ref_id' => $bill->id,
                    'status' => 'tercatat',
                ]);
            }

            PaymentSchedule::where('ref_type', 'bill')->where('ref_id', $bill->id)
                ->update(['due_date' => $data['due_date'] ?? $data['issue_date'], 'amount' => $total]);
        });

        AuditService::log('updated', 'bill', $bill->id, $before, $data, "Bill diedit: {$bill->number} (jurnal ditulis ulang)");

        return back()->with('success', "Bill {$bill->number} diperbarui & jurnal ditulis ulang.");
    }

    public function deleteBill(Bill $bill)
    {
        Gate::authorize('finance.manage');

        if ((float) $bill->paid_amount > 0) {
            return back()->with('error', 'Bill yang sudah dibayar tidak dapat dihapus.');
        }

        $before = $bill->toArray();

        DB::transaction(function () use ($bill) {
            $this->deleteJournalFor('bill', $bill->id);
            WithholdingTax::where('ref_type', 'bill')->where('ref_id', $bill->id)->delete();
            PaymentSchedule::where('ref_type', 'bill')->where('ref_id', $bill->id)->delete();
            $bill->delete();
        });

        AuditService::log('deleted', 'bill', $bill->id, $before, null, "Bill dihapus (soft): {$bill->number}");

        return back()->with('success', "Bill {$bill->number} dihapus (jurnal & jadwal bayar dibatalkan).");
    }

    public function deleteBillPayment(BillPayment $payment)
    {
        Gate::authorize('finance.manage');

        $bill = Bill::findOrFail($payment->bill_id);
        $before = $payment->toArray();

        DB::transaction(function () use ($payment, $bill) {
            $this->reverseBillPayment($payment, $bill);

            $bill->decrement('paid_amount', $payment->amount);
            $paid = (float) $bill->fresh()->paid_amount;
            $bill->update([
                'status' => $paid <= 0.01 ? 'unpaid' : ($paid >= (float) $bill->total - 0.01 ? 'paid' : 'partial'),
            ]);

            PaymentSchedule::where('ref_type', 'bill')->where('ref_id', $bill->id)
                ->where('status', 'lunas')
                ->update(['status' => 'menunggu', 'paid_at' => null]);

            $payment->delete();
        });

        AuditService::log('payment_reversed', 'bill', $bill->id, $before, null, "Pembayaran bill {$bill->number} dibatalkan (reversal)");

        return back()->with('success', "Pembayaran {$bill->number} dibatalkan - kas & jurnal dibalikkan.");
    }

    public function updateCash(Request $request, CashTransaction $cash)
    {
        Gate::authorize('finance.manage');

        $entry = $cash->journal_entry_id ? JournalEntry::find($cash->journal_entry_id) : null;
        if (! $entry || $entry->source_type !== 'cash') {
            return back()->with('error', 'Hanya transaksi kas manual yang dapat diedit. Transaksi dari invoice/bill mengikuti dokumennya.');
        }

        $data = $request->validate([
            'cash_account_id' => ['required', 'exists:cash_accounts,id'],
            'direction' => ['required', 'in:in,out'],
            'amount' => ['required', 'numeric', 'min:0.01'],
            'date' => ['required', 'date'],
            'category' => ['nullable', 'string', 'max:60'],
            'notes' => ['nullable', 'string', 'max:500'],
        ]);

        $before = $cash->only(['direction', 'amount', 'date', 'category']);

        DB::transaction(function () use ($cash, $data, $entry) {
            // Balikkan saldo lama
            $oldSigned = $cash->direction === 'in' ? (float) $cash->amount : -(float) $cash->amount;
            CashAccount::whereKey($cash->cash_account_id)->decrement('balance', $oldSigned);

            // Tulis ulang jurnal lama (hapus) + update transaksi
            JournalLine::where('entry_id', $entry->id)->delete();
            $entry->delete();

            $cash->update([
                'cash_account_id' => $data['cash_account_id'],
                'direction' => $data['direction'],
                'amount' => $data['amount'],
                'date' => $data['date'],
                'category' => $data['category'] ?? 'lainnya',
                'notes' => $data['notes'] ?? null,
            ]);

            // Saldo baru + jurnal baru
            $newSigned = $data['direction'] === 'in' ? (float) $data['amount'] : -(float) $data['amount'];
            CashAccount::whereKey($data['cash_account_id'])->increment('balance', $newSigned);

            $account = CashAccount::findOrFail($data['cash_account_id']);
            $expenseCode = $data['category'] === 'bbm' ? '5000' : ($data['category'] === 'gaji' ? '5200' : '5900');
            $newEntry = $this->journal->post(
                $data['direction'] === 'in'
                    ? [
                        ['account' => $this->cashCode($account), 'debit' => (float) $data['amount']],
                        ['account' => '4300', 'credit' => (float) $data['amount']],
                    ]
                    : [
                        ['account' => $expenseCode, 'debit' => (float) $data['amount']],
                        ['account' => $this->cashCode($account), 'credit' => (float) $data['amount']],
                    ],
                'Kas/Bank (diedit) - '.($data['category'] ?? 'lainnya'),
                'cash',
                $cash->id,
                $data['date'],
            );
            $cash->update(['journal_entry_id' => $newEntry->id]);
        });

        AuditService::log('cash_updated', 'cash_transaction', $cash->id, $before, $data, 'Transaksi kas manual diedit (saldo & jurnal disesuaikan)');

        return back()->with('success', 'Transaksi kas diperbarui - saldo & jurnal disesuaikan.');
    }

    public function deleteCash(CashTransaction $cash)
    {
        Gate::authorize('finance.manage');

        $entry = $cash->journal_entry_id ? JournalEntry::find($cash->journal_entry_id) : null;
        if (! $entry || $entry->source_type !== 'cash') {
            return back()->with('error', 'Hanya transaksi kas manual yang dapat dihapus. Transaksi dari invoice/bill mengikuti dokumennya.');
        }

        $before = $cash->toArray();

        DB::transaction(function () use ($cash, $entry) {
            $signed = $cash->direction === 'in' ? (float) $cash->amount : -(float) $cash->amount;
            CashAccount::whereKey($cash->cash_account_id)->decrement('balance', $signed);

            JournalLine::where('entry_id', $entry->id)->delete();
            $entry->delete();
            $cash->delete();
        });

        AuditService::log('cash_deleted', 'cash_transaction', $cash->id, $before, null, 'Transaksi kas manual dihapus (saldo & jurnal dibatalkan)');

        return back()->with('success', 'Transaksi kas dihapus - saldo & jurnal dibatalkan.');
    }

    public function updateJournal(Request $request, JournalEntry $entry)
    {
        Gate::authorize('finance.manage');

        if ($entry->source_type !== 'manual') {
            return back()->with('error', 'Jurnal otomatis sistem tidak dapat diedit langsung - ubah dokumen sumbernya (invoice/bill/payroll).');
        }
        if (PeriodClosure::isLocked($entry->entry_date?->toDateString())) {
            return back()->with('error', 'Periode jurnal sudah ditutup (tutup buku).');
        }

        $data = $request->validate([
            'entry_date' => ['required', 'date'],
            'memo' => ['required', 'string', 'max:200'],
            'lines' => ['required', 'array', 'min:2'],
            'lines.*.account' => ['required', 'exists:accounts,code'],
            'lines.*.debit' => ['nullable', 'numeric', 'min:0'],
            'lines.*.credit' => ['nullable', 'numeric', 'min:0'],
        ]);

        $before = [
            'entry_date' => $entry->entry_date,
            'memo' => $entry->memo,
            'lines' => $entry->lines()->with('account')->get()->toArray(),
        ];

        try {
            DB::transaction(function () use ($entry, $data) {
                JournalLine::where('entry_id', $entry->id)->delete();
                $entry->delete();

                $this->journal->post($data['lines'], $data['memo'], 'manual', null, $data['entry_date']);
            });
        } catch (\InvalidArgumentException $e) {
            return back()->with('error', $e->getMessage());
        }

        AuditService::log('journal_rewritten', 'journal_entry', $entry->id, $before, $data, 'Jurnal manual ditulis ulang');

        return back()->with('success', 'Jurnal manual ditulis ulang.');
    }

    public function deleteJournal(JournalEntry $entry)
    {
        Gate::authorize('finance.manage');

        if ($entry->source_type !== 'manual') {
            return back()->with('error', 'Hanya jurnal manual yang dapat dihapus - jurnal otomatis mengikuti dokumen sumbernya.');
        }
        if (PeriodClosure::isLocked($entry->entry_date?->toDateString())) {
            return back()->with('error', 'Periode jurnal sudah ditutup (tutup buku).');
        }

        $before = [
            'memo' => $entry->memo,
            'entry_date' => $entry->entry_date,
            'lines' => $entry->lines()->with('account')->get()->toArray(),
        ];

        DB::transaction(function () use ($entry) {
            JournalLine::where('entry_id', $entry->id)->delete();
            $entry->delete();
        });

        AuditService::log('journal_deleted', 'journal_entry', $entry->id, $before, null, 'Jurnal manual dihapus');

        return back()->with('success', 'Jurnal manual dihapus.');
    }

    public function storeAsset(Request $request)
    {
        Gate::authorize('finance.manage');

        $data = $request->validate([
            'name' => ['required', 'string', 'max:160'],
            'category' => ['required', 'in:kapal,tongkang,peralatan,kendaraan,bangunan,lainnya'],
            'acquisition_cost' => ['required', 'numeric', 'min:0'],
            'acquisition_date' => ['required', 'date'],
            'useful_life_months' => ['required', 'integer', 'min:1'],
            'salvage_value' => ['nullable', 'numeric', 'min:0'],
            'vessel_id' => ['nullable', 'exists:vessels,id'],
        ]);

        Asset::create([...$data, 'salvage_value' => $data['salvage_value'] ?? 0, 'status' => 'aktif']);

        AuditService::log('created', 'asset', 0, null, $data, 'Aset tetap baru');

        return back()->with('success', "Aset \"{$data['name']}\" ditambahkan.");
    }

    public function updateAsset(Request $request, Asset $asset)
    {
        Gate::authorize('finance.manage');

        $data = $request->validate([
            'name' => ['required', 'string', 'max:160'],
            'category' => ['required', 'in:kapal,tongkang,peralatan,kendaraan,bangunan,lainnya'],
            'acquisition_cost' => ['required', 'numeric', 'min:0'],
            'acquisition_date' => ['required', 'date'],
            'useful_life_months' => ['required', 'integer', 'min:1'],
            'salvage_value' => ['nullable', 'numeric', 'min:0'],
            'status' => ['required', 'in:aktif,disposal'],
        ]);

        $before = $asset->only(['name', 'category', 'acquisition_cost', 'useful_life_months', 'status']);
        $asset->update([...$data, 'salvage_value' => $data['salvage_value'] ?? 0]);

        AuditService::log('updated', 'asset', $asset->id, $before, $data, "Aset diperbarui: {$asset->name}");

        return back()->with('success', "Aset {$asset->name} diperbarui.");
    }

    public function deleteAsset(Asset $asset)
    {
        Gate::authorize('finance.manage');

        $hasDepreciation = \App\Models\AssetDepreciation::where('asset_id', $asset->id)->exists();
        if ($hasDepreciation) {
            return back()->with('error', 'Aset sudah memiliki jurnal penyusutan - tidak dapat dihapus. Ubah status menjadi "disposal".');
        }

        AuditService::log('deleted', 'asset', $asset->id, $asset->toArray(), null, "Aset dihapus: {$asset->name}");
        $asset->delete();

        return back()->with('success', 'Aset dihapus.');
    }

    public function storeSchedule(Request $request)
    {
        Gate::authorize('finance.manage');

        $data = $request->validate([
            'due_date' => ['required', 'date'],
            'amount' => ['required', 'numeric', 'min:0.01'],
            'description' => ['required', 'string', 'max:240'],
        ]);

        PaymentSchedule::create([...$data, 'ref_type' => 'manual', 'status' => 'menunggu']);

        return back()->with('success', 'Entri jadwal bayar ditambahkan.');
    }

    public function updateSchedule(Request $request, PaymentSchedule $schedule)
    {
        Gate::authorize('finance.manage');

        $data = $request->validate([
            'due_date' => ['required', 'date'],
            'amount' => ['required', 'numeric', 'min:0.01'],
            'description' => ['required', 'string', 'max:240'],
            'status' => ['required', 'in:menunggu,lunas,telat'],
        ]);

        $schedule->update([...$data, 'paid_at' => $data['status'] === 'lunas' ? ($schedule->paid_at ?? now()->toDateString()) : null]);

        return back()->with('success', 'Jadwal bayar diperbarui.');
    }

    public function deleteSchedule(Request $request, PaymentSchedule $schedule)
    {
        Gate::authorize('finance.manage');

        if ($schedule->ref_type === 'bill' && $schedule->status === 'lunas') {
            return back()->with('error', 'Jadwal dari bill yang lunas tidak dihapus - berhubungan dengan riwayat pembayaran.');
        }

        AuditService::log('deleted', 'payment_schedule', $schedule->id, $schedule->toArray(), null, 'Jadwal bayar dihapus');
        $schedule->delete();

        return back()->with('success', 'Jadwal bayar dihapus.');
    }

    public function storeAccount(Request $request)
    {
        abort_unless(auth()->user()?->isSuperAdmin(), 403);

        $data = $request->validate([
            'code' => ['required', 'string', 'max:20', 'unique:accounts,code'],
            'name' => ['required', 'string', 'max:120'],
            'type' => ['required', 'in:asset,liability,equity,revenue,expense'],
            'is_cash' => ['nullable', 'boolean'],
        ]);

        Account::create([
            'code' => $data['code'],
            'name' => $data['name'],
            'type' => $data['type'],
            'normal_balance' => in_array($data['type'], ['liability', 'equity', 'revenue'], true) ? 'credit' : 'debit',
            'is_cash' => $data['is_cash'] ?? false,
        ]);

        return back()->with('success', "Akun {$data['code']} ditambahkan.");
    }

    public function updateAccount(Request $request, Account $account)
    {
        abort_unless(auth()->user()?->isSuperAdmin(), 403);

        $data = $request->validate([
            'code' => ['required', 'string', 'max:20', 'unique:accounts,code,'.$account->id],
            'name' => ['required', 'string', 'max:120'],
            'type' => ['required', 'in:asset,liability,equity,revenue,expense'],
        ]);

        $before = $account->only(['code', 'name', 'type']);
        $account->update($data);

        return back()->with('success', "Akun {$account->code} diperbarui.");
    }

    public function deleteAccount(Account $account)
    {
        abort_unless(auth()->user()?->isSuperAdmin(), 403);

        $used = JournalLine::where('account_id', $account->id)->exists();
        if ($used) {
            return back()->with('error', 'Akun sudah dipakai dalam jurnal - tidak dapat dihapus.');
        }

        $isCash = CashAccount::where('account_id', $account->id)->exists();
        if ($isCash) {
            return back()->with('error', 'Akun terkait kas/bank aktif - tidak dapat dihapus.');
        }

        AuditService::log('deleted', 'account', $account->id, $account->toArray(), null, "Akun COA dihapus: {$account->code}");
        $account->delete();

        return back()->with('success', 'Akun COA dihapus.');
    }

    public function updatePayrollEntry(Request $request, \App\Models\PayrollEntry $entry)
    {
        Gate::authorize('finance.manage');

        $period = $entry->period;
        if ($period->status !== 'draft') {
            return back()->with('error', 'Entri payroll hanya dapat diedit selagi periode masih DRAFT.');
        }

        $data = $request->validate([
            'gaji_pokok' => ['required', 'numeric', 'min:0'],
            'tunjangan' => ['nullable', 'numeric', 'min:0'],
            'borongan_insentif' => ['nullable', 'numeric', 'min:0'],
            'potongan_lain' => ['nullable', 'numeric', 'min:0'],
            'bpjs' => ['nullable', 'numeric', 'min:0'],
        ]);

        $before = $entry->only(['gaji_pokok', 'tunjangan', 'borongan_insentif', 'potongan_lain', 'bpjs', 'pph21', 'total']);

        $service = app(PayrollService::class);
        $entry = $service->recalculate($entry, [
            'gaji_pokok' => (float) $data['gaji_pokok'],
            'allowances_json' => (float) ($data['tunjangan'] ?? 0) > 0
                ? [['label' => 'Tunjangan', 'amount' => (float) $data['tunjangan']]]
                : [],
            'borongan_insentif' => (float) ($data['borongan_insentif'] ?? 0),
            'deductions_manual' => (float) ($data['potongan_lain'] ?? 0),
        ]);

        AuditService::log('updated', 'payroll_entry', $entry->id, $before, $data, "Entri payroll diperbarui: {$entry->person_name} (PPh21 dihitung ulang)");

        return back()->with('success', "Entri {$entry->person_name} diperbarui - PPh 21 dihitung ulang: ".number_format((float) $entry->pph21, 0, ',', '.'));
    }

    public function deletePayrollEntry(\App\Models\PayrollEntry $entry)
    {
        Gate::authorize('finance.manage');

        if ($entry->period->status !== 'draft') {
            return back()->with('error', 'Entri payroll hanya dapat dihapus selagi periode masih DRAFT.');
        }

        AuditService::log('deleted', 'payroll_entry', $entry->id, $entry->toArray(), null, "Entri payroll dihapus: {$entry->person_name}");
        $entry->delete();

        return back()->with('success', 'Entri payroll dihapus.');
    }

    // ===== B4: Purchase Order =====

    public function storePo(Request $request)
    {
        Gate::authorize('finance.manage');

        $data = $request->validate([
            'order_date' => ['required', 'date'],
            'supplier_id' => ['required', 'exists:suppliers,id'],
            'vessel_id' => ['nullable', 'exists:vessels,id'],
            'dept' => ['required', 'in:ENGINE,DECK,HRD,OPERATION'],
            'notes' => ['nullable', 'string', 'max:500'],
            'items' => ['required', 'array', 'min:1'],
            'items.*.item_name' => ['required', 'string', 'max:200'],
            'items.*.item_code' => ['nullable', 'string', 'max:80'],
            'items.*.qty' => ['required', 'numeric', 'min:0.01'],
            'items.*.unit' => ['nullable', 'string', 'max:30'],
            'items.*.price' => ['required', 'numeric', 'min:0'],
            'items.*.is_consumable' => ['nullable', 'boolean'],
            'items.*.inventory_item_id' => ['nullable', 'integer'],
        ]);

        $numbered = app(\App\Services\NumberingService::class)->next('PO');

        $po = DB::transaction(function () use ($data, $numbered) {
            $subtotal = collect($data['items'])->sum(fn ($i) => $i['qty'] * $i['price']);

            $po = \App\Models\PurchaseOrder::create([
                'po_number' => $numbered['number'],
                'order_date' => $data['order_date'],
                'supplier_id' => $data['supplier_id'],
                'vessel_id' => $data['vessel_id'] ?? null,
                'dept' => $data['dept'],
                'status' => 'diterima',
                'subtotal' => $subtotal,
                'notes' => $data['notes'] ?? null,
                'created_by' => auth()->id(),
            ]);

            foreach ($data['items'] as $item) {
                \App\Models\PoItem::create([
                    'po_id' => $po->id,
                    'item_name' => $item['item_name'],
                    'item_code' => $item['item_code'] ?? null,
                    'qty' => $item['qty'],
                    'unit' => $item['unit'] ?? null,
                    'price' => $item['price'],
                    'amount' => $item['qty'] * $item['price'],
                    'is_consumable' => ! empty($item['is_consumable']),
                    'inventory_item_id' => $item['inventory_item_id'] ?? null,
                ]);
            }

            return $po;
        });

        // Dokumen PO masuk arsip terpadu (milik kapal jika unit terisi, tanpa duplikasi)
        $archive = app(\App\Services\DocumentArchiveService::class);
        $doc = $archive->createIssuedPlaceholder('PO', "Purchase Order {$po->po_number}", [
            'category_id' => \App\Models\DocumentCategory::where('group_code', 'A')->value('id'),
            'document_number' => $po->po_number,
            'owner_id' => $po->vessel_id,
            'period' => substr($po->order_date?->toDateString() ?? now()->toDateString(), 0, 7),
            'issue_date' => $po->order_date?->toDateString() ?? now()->toDateString(),
            'uploaded_by' => auth()->id(),
        ]);
        $archive->link($doc, 'po', $po->id);

        AuditService::log('created', 'purchase_order', $po->id, null, $data, "PO baru {$po->po_number}");

        return back()->with('success', "PO {$po->po_number} dibuat & diarsipkan.");
    }

    public function receivePo(Request $request, \App\Models\PurchaseOrder $po)
    {
        Gate::authorize('operations.manage');

        if ($po->status !== 'diterima' && $po->status !== 'dipesan') {
            return back()->with('error', 'PO sudah diproses sebelumnya.');
        }

        $receiptNumber = $request->string('receipt_number')->toString() ?: 'TT-'.preg_replace('/[^A-Za-z0-9]/', '', $po->po_number);
        $receiptDate = $request->string('receipt_date')->toString() ?: now()->toDateString();
        $receivedBy = $request->string('received_by')->toString() ?: (auth()->user()?->name ?? 'Petugas Logistik');
        $receiptNotes = $request->string('receipt_notes')->toString() ?: "Tanda terima barang pesanan PO {$po->po_number}";

        DB::transaction(function () use ($po, $receiptNumber, $receiptDate, $receivedBy, $receiptNotes) {
            foreach ($po->items as $item) {
                if ($item->is_consumable) {
                    // Barang habis pakai: langsung dicatat keluar tanpa wajib melalui stok/inventory
                    if ($item->inventory_item_id) {
                        InventoryMovement::create([
                            'item_id' => $item->inventory_item_id,
                            'type' => 'keluar',
                            'qty' => $item->qty,
                            'from_location' => 'kantor',
                            'to_location' => $po->vessel ? $po->vessel->vessel_name : 'langsung_pakai',
                            'ref_type' => 'po',
                            'ref_id' => $po->id,
                            'movement_date' => $receiptDate,
                            'user_id' => auth()->id(),
                            'notes' => "Barang habis pakai langsung terpakai pada ".($po->vessel ? $po->vessel->vessel_name : 'operasional')." (PO {$po->po_number})",
                        ]);
                    }
                } else {
                    // Barang masuk inventory kantor
                    if ($item->inventory_item_id) {
                        $bal = InventoryBalance::where('item_id', $item->inventory_item_id)
                            ->where('location_type', 'kantor')->first();
                        if ($bal) {
                            $bal->increment('qty', $item->qty);
                        } else {
                            InventoryBalance::create([
                                'item_id' => $item->inventory_item_id,
                                'location_type' => 'kantor',
                                'qty' => $item->qty,
                            ]);
                        }
                        InventoryMovement::create([
                            'item_id' => $item->inventory_item_id,
                            'type' => 'masuk',
                            'qty' => $item->qty,
                            'to_location' => 'kantor',
                            'ref_type' => 'po',
                            'ref_id' => $po->id,
                            'movement_date' => $receiptDate,
                            'user_id' => auth()->id(),
                            'notes' => "Penerimaan PO {$po->po_number} (Tanda Terima: {$receiptNumber})",
                        ]);
                    }
                }
            }

            // Arsipkan dokumen bukti tanda terima terpadu (tanpa duplikasi bila diproses ulang)
            $archive = app(\App\Services\DocumentArchiveService::class);
            $receiptName = "Tanda Terima Barang - PO {$po->po_number}";
            $doc = \App\Models\Document::where('source_type', 'terbitan')
                ->where('document_number', $receiptNumber)
                ->where('document_name', $receiptName)
                ->first();

            if (! $doc) {
                $doc = \App\Models\Document::create([
                    'document_name' => $receiptName,
                    'category_id' => \App\Models\DocumentCategory::where('code', 'F2')->value('id') ?? \App\Models\DocumentCategory::where('group_code', 'F')->value('id') ?? 1,
                    'document_number' => $receiptNumber,
                    'owner_type' => $po->vessel_id ? 'vessel' : 'company',
                    'owner_id' => $po->vessel_id,
                    'source_type' => 'terbitan',
                    'archive_number' => $archive->nextArchiveNumber('TERIMA'),
                    'period' => substr($receiptDate, 0, 7),
                    'issue_date' => $receiptDate,
                    'has_expiry' => false,
                    'verification_status' => 'verified',
                    'uploaded_by' => auth()->id(),
                    'responsible_person' => $receivedBy,
                    'notes' => $receiptNotes,
                ]);
            }

            $archive->link($doc, 'po', $po->id);

            $po->update([
                'status' => 'diambil',
                'receipt_number' => $receiptNumber,
                'receipt_date' => $receiptDate,
                'received_by' => $receivedBy,
                'receipt_notes' => $receiptNotes,
                'receipt_document_id' => $doc->id,
            ]);
        });

        AuditService::log('po_received', 'purchase_order', $po->id, null, [
            'receipt_number' => $receiptNumber,
            'received_by' => $receivedBy,
        ], "Tanda terima {$receiptNumber} dibuat untuk PO {$po->po_number}");

        return back()->with('success', "Barang diterima & Tanda Terima {$receiptNumber} terarsip.");
    }

    public function makeBillFromPo(Request $request, \App\Models\PurchaseOrder $po)
    {
        Gate::authorize('finance.manage');

        if ($po->bills()->exists()) {
            return back()->with('error', 'PO ini sudah memiliki bill.');
        }

        $data = $request->validate([
            'due_date' => ['nullable', 'date'],
        ]);

        $desc = $po->items->map(fn ($i) => $i->item_name.' × '.$i->qty)->implode(', ');
        $subtotal = (float) $po->subtotal;
        $ppn = round($subtotal * 0.11);
        $total = $subtotal + $ppn;

        $bill = Bill::create([
            'number' => sprintf('BILL-%d-%04d', now()->year, Bill::whereYear('created_at', now()->year)->count() + 1),
            'supplier_id' => $po->supplier_id,
            'voyage_id' => null,
            'category' => 'sparepart',
            'issue_date' => now()->toDateString(),
            'due_date' => $data['due_date'] ?? now()->addDays(21)->toDateString(),
            'status' => 'unpaid',
            'subtotal' => $subtotal,
            'ppn_amount' => $ppn,
            'total' => $total,
            'po_id' => $po->id,
            'notes' => "Bill dari PO {$po->po_number} - {$desc}",
        ]);

        $this->journal->post(
            [
                ['account' => '5100', 'debit' => $subtotal],
                ['account' => '1200', 'debit' => $ppn],
                ['account' => '2100', 'credit' => $total],
            ],
            "Bill {$bill->number} dari PO {$po->po_number}",
            'bill',
            $bill->id,
            now()->toDateString(),
        );

        PaymentSchedule::create([
            'ref_type' => 'bill',
            'ref_id' => $bill->id,
            'due_date' => $bill->due_date,
            'amount' => $total,
            'description' => "Bayar bill {$bill->number} (PO {$po->po_number})",
            'status' => 'menunggu',
        ]);

        $po->update(['status' => 'di_bill']);

        AuditService::log('po_billed', 'purchase_order', $po->id, null, ['bill_id' => $bill->id], "Bill {$bill->number} dibuat dari PO {$po->po_number}");

        return back()->with('success', "Bill {$bill->number} dibuat dari PO {$po->po_number}.");
    }

    public function deletePo(\App\Models\PurchaseOrder $po)
    {
        Gate::authorize('finance.manage');

        if ($po->bills()->exists()) {
            return back()->with('error', 'PO memiliki bill - hapus billnya dulu.');
        }

        AuditService::log('deleted', 'purchase_order', $po->id, $po->only(['po_number', 'status', 'subtotal']), null, "PO dihapus: {$po->po_number}");
        $po->items()->delete();
        $po->delete();

        return back()->with('success', 'PO dihapus.');
    }

    private function poProps(): array
    {
        return [
            'pos' => \App\Models\PurchaseOrder::with(['supplier', 'vessel', 'items', 'bills'])
                ->orderByDesc('order_date')->orderByDesc('id')->limit(80)->get()
                ->map(fn ($po) => [
                    'id' => $po->id,
                    'po_number' => $po->po_number,
                    'order_date' => $po->order_date?->toDateString(),
                    'supplier_name' => $po->supplier?->name,
                    'supplier_id' => $po->supplier_id,
                    'vessel_name' => $po->vessel?->vessel_name,
                    'vessel_id' => $po->vessel_id,
                    'dept' => $po->dept,
                    'status' => $po->status,
                    'receipt_number' => $po->receipt_number,
                    'receipt_date' => $po->receipt_date?->toDateString(),
                    'received_by' => $po->received_by,
                    'receipt_notes' => $po->receipt_notes,
                    'receipt_document_id' => $po->receipt_document_id,
                    'subtotal' => $po->subtotal,
                    'notes' => $po->notes,
                    'items' => $po->items->map(fn ($i) => [
                        'id' => $i->id,
                        'item_name' => $i->item_name,
                        'item_code' => $i->item_code,
                        'qty' => $i->qty,
                        'unit' => $i->unit,
                        'price' => $i->price,
                        'amount' => $i->amount,
                        'is_consumable' => (bool) $i->is_consumable,
                        'inventory_item_id' => $i->inventory_item_id,
                    ]),
                    'bill_numbers' => $po->bills->pluck('number'),
                ]),
            'vesselsPo' => \App\Models\Vessel::orderBy('vessel_name')->get(['id', 'vessel_name']),
        ];
    }
}
