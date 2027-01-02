<?php

namespace App\Services;

use App\Models\Approval;
use App\Models\Asset;
use App\Models\Attendance;
use App\Models\BbmProduct;
use App\Models\BbmTransaction;
use App\Models\Bill;
use App\Models\Budget;
use App\Models\CashAccount;
use App\Models\CashTransaction;
use App\Models\Crew;
use App\Models\CrewCertificate;
use App\Models\Document;
use App\Models\EmployeeAdvance;
use App\Models\FuelLog;
use App\Models\Invoice;
use App\Models\JournalLine;
use App\Models\LeaveRequest;
use App\Models\OfficeEmployee;
use App\Models\PayrollEntry;
use App\Models\Service;
use App\Models\Vessel;
use App\Models\Voyage;
use Carbon\Carbon;
use Illuminate\Support\Collection;

/**
 * Mesin analitik terpadu Teratai Sejahtera Line.
 * Semua angka dihitung langsung dari database (tanpa data dummy) dan
 * dipakai bersama oleh halaman Analytics serta export PDF/Excel.
 */
class AnalyticsService
{
    private const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Ags', 'Sep', 'Okt', 'Nov', 'Des'];

    /** Label status voyage harus sama dengan VOYAGE_STATUS_LABELS di Voyage Management. */
    private const VOYAGE_STATUS_LABELS = [
        'planned' => 'Direncanakan',
        'standby_bbm' => 'Standby di Area Pengisian BBM',
        'filling_bbm' => 'Proses Pengisian BBM',
        'to_vessel_point' => 'Selesai Pengisian BBM / Menuju Titik Vessel',
        'filling_vessel' => 'Pengisian Vessel',
        'document_bbm' => 'Perlengkapan Dokumen BBM',
        'document_voyage' => 'Perlengkapan Dokumen Perjalanan',
        'ready_for_departure' => 'Siap Berangkat',
        'departed' => 'Berangkat',
        'in_transit' => 'Dalam Pelayaran',
        'arrived' => 'Tiba',
        'to_unloading_point' => 'Menuju Titik Bongkar/Muat',
        'anchored' => 'Titik Berlabuh',
        'completed' => 'Selesai',
        'delayed' => 'Tertunda',
        'cancelled' => 'Dibatalkan',
    ];

    private const INVOICE_STATUS_LABELS = [
        'draft' => 'Draft',
        'unpaid' => 'Belum Dibayar',
        'partial' => 'Dibayar Sebagian',
        'paid' => 'Lunas',
    ];

    private const BILL_STATUS_LABELS = [
        'unpaid' => 'Belum Dibayar',
        'partial' => 'Dibayar Sebagian',
        'paid' => 'Lunas',
    ];

    private const BILL_CATEGORY_LABELS = [
        'sparepart' => 'Sparepart',
        'drydock' => 'Drydock',
        'bbm' => 'BBM',
        'assist' => 'Jasa Assist',
        'jasa_bengkel' => 'Jasa Bengkel',
        'sewa' => 'Sewa',
        'gaji' => 'Gaji',
    ];

    private const INVENTORY_CATEGORY_LABELS = [
        'sparepart' => 'Sparepart',
        'habis_pakai' => 'Habis Pakai',
        'konsumsi' => 'Konsumsi',
        'ppe' => 'PPE',
    ];

    private const APPROVAL_STATUS_LABELS = [
        'approved' => 'Disetujui',
        'revision_required' => 'Perlu Revisi',
        'rejected' => 'Ditolak',
    ];

    private const VERIFICATION_STATUS_LABELS = [
        'missing' => 'Belum Ada',
        'draft' => 'Draft',
        'uploaded' => 'Terunggah',
        'under_review' => 'Dalam Tinjauan',
        'revision_required' => 'Perlu Revisi',
        'verified' => 'Terverifikasi',
        'rejected' => 'Ditolak',
        'archived' => 'Diarsipkan',
    ];

    /** Label status voyage publik agar view PDF/Excel dapat memakai label yang sama. */
    public static function voyageLabel(string $status): string
    {
        return self::VOYAGE_STATUS_LABELS[$status] ?? ucfirst(str_replace('_', ' ', $status));
    }

    private function voyageStatusLabel(string $status): string
    {
        return self::voyageLabel($status);
    }

    private function invoiceStatusLabel(string $status): string
    {
        return self::INVOICE_STATUS_LABELS[$status] ?? ucfirst(str_replace('_', ' ', $status));
    }

    private function billStatusLabel(string $status): string
    {
        return self::BILL_STATUS_LABELS[$status] ?? ucfirst(str_replace('_', ' ', $status));
    }

    /** Label kategori yang jelas; nilai kosong atau slug umum tidak ditampilkan sebagai label generik. */
    private function categoryLabel(?string $value, string $fallback = 'Tanpa Kategori', array $map = []): string
    {
        $raw = trim((string) $value);
        $key = strtolower($raw);
        if ($raw === '' || $key === 'lainnya') {
            return $fallback;
        }
        if (isset($map[$key])) {
            return $map[$key];
        }

        return ucfirst(str_replace('_', ' ', $raw));
    }

    /** @return array<string, mixed> */
    public function build(string $from, string $to, int $vesselId = 0): array
    {
        $from = Carbon::parse($from)->toDateString();
        $to = Carbon::parse($to)->toDateString();
        if ($from > $to) {
            [$from, $to] = [$to, $from];
        }
        $startMonth = Carbon::parse($from)->startOfMonth();
        $endMonth = Carbon::parse($to)->startOfMonth();
        if ($startMonth->diffInMonths($endMonth) > 23) {
            $startMonth = $endMonth->copy()->subMonths(23);
            $from = $startMonth->toDateString();
        }
        $months = $this->monthBuckets($startMonth, $endMonth);
        $monthKeys = array_column($months, 'key');

        $vessel = $vesselId ? Vessel::find($vesselId) : null;
        $canViewBalances = auth()->user()?->can('finance.view-balances') ?? true;

        $finance = $this->finance($from, $to, $monthKeys, $months, $vesselId, $canViewBalances, $monthKeys[0] ?? Carbon::parse($from)->format('Y-m'));
        $operations = $this->operations($from, $to, $months, $vesselId);
        $hr = $this->hrPayroll($from, $to, $monthKeys, $months);
        $inventory = $this->inventoryBbm($from, $to, $months);
        $documents = $this->documents($vesselId);
        $overview = $this->overview($finance, $operations, $hr, $inventory, $documents);
        $insights = $this->insights($finance, $operations, $hr, $inventory, $documents, $overview);

        return [
            'meta' => [
                'from' => $from,
                'to' => $to,
                'period_label' => Carbon::parse($from)->format('d/m/Y').' s/d '.Carbon::parse($to)->format('d/m/Y'),
                'months_count' => count($months),
                'months' => $months,
                'vessel_id' => $vesselId ?: null,
                'vessel_name' => $vessel?->vessel_name ?? 'Semua Kapal',
                'generated_at' => now()->format('d/m/Y H:i').' WITA',
                'generated_by' => auth()->user()?->name ?? 'Sistem',
                'can_view_balances' => $canViewBalances,
            ],
            'overview' => $overview,
            'insights' => $insights,
            'finance' => $finance,
            'operations' => $operations,
            'hr' => $hr,
            'inventory' => $inventory,
            'documents' => $documents,
        ];
    }

    /** @return array<int, array{key: string, label: string}> */
    private function monthBuckets(Carbon $start, Carbon $end): array
    {
        $out = [];
        $cursor = $start->copy();
        while ($cursor->lte($end)) {
            $out[] = [
                'key' => $cursor->format('Y-m'),
                'label' => self::MONTHS[((int) $cursor->format('n')) - 1].' '.$cursor->format('Y'),
                'short' => self::MONTHS[((int) $cursor->format('n')) - 1],
            ];
            $cursor->addMonth();
        }

        return $out;
    }

    private function monthLabel(string $ym): string
    {
        $c = Carbon::parse($ym.'-01');

        return self::MONTHS[((int) $c->format('n')) - 1].' '.$c->format('Y');
    }

    /** @return array<string, mixed> */
    private function finance(string $from, string $to, array $monthKeys, array $months, int $vesselId, bool $canViewBalances, string $firstMonth): array
    {
        $invoicesQuery = Invoice::with('customer')->whereDate('issue_date', '>=', $from)->whereDate('issue_date', '<=', $to)
            ->when($vesselId, fn ($q) => $q->where(fn ($x) => $x->where('vessel_id', $vesselId)
                ->orWhereHas('voyage', fn ($v) => $v->where('vessel_id', $vesselId))));
        $invoices = $invoicesQuery->get();

        $billsQuery = Bill::with(['supplier', 'voyage'])->whereDate('issue_date', '>=', $from)->whereDate('issue_date', '<=', $to)
            ->when($vesselId, fn ($q) => $q->whereHas('voyage', fn ($v) => $v->where('vessel_id', $vesselId)));
        $bills = $billsQuery->get();

        $cashTx = CashTransaction::whereDate('date', '>=', $from)->whereDate('date', '<=', $to)->get();

        $monthly = collect($months)->map(function ($m) use ($invoices, $bills, $cashTx) {
            $key = $m['key'];
            $inv = $invoices->filter(fn ($i) => $i->issue_date && $i->issue_date->format('Y-m') === $key);
            $bil = $bills->filter(fn ($b) => $b->issue_date && $b->issue_date->format('Y-m') === $key);
            $tx = $cashTx->filter(fn ($t) => $t->date && Carbon::parse($t->date)->format('Y-m') === $key);
            $revenue = (float) $inv->sum('total');
            $cost = (float) $bil->sum('total');
            $profit = $revenue - $cost;
            $in = (float) $tx->where('direction', 'in')->sum('amount');
            $out = (float) $tx->where('direction', 'out')->sum('amount');

            return [
                'key' => $key,
                'label' => $m['label'],
                'revenue' => round($revenue, 2),
                'cost' => round($cost, 2),
                'profit' => round($profit, 2),
                'margin' => $revenue > 0 ? round($profit / $revenue * 100, 1) : null,
                'cash_in' => round($in, 2),
                'cash_out' => round($out, 2),
                'net_cash' => round($in - $out, 2),
                'invoice_count' => $inv->count(),
                'bill_count' => $bil->count(),
            ];
        })->values()->all();

        $invoiceStatus = $invoices->groupBy('status')->map(fn ($rows, $status) => [
            'status' => $status,
            'label' => $this->invoiceStatusLabel((string) $status),
            'count' => $rows->count(),
            'total' => round((float) $rows->sum('total'), 2),
        ])->sortByDesc('count')->values()->all();

        $billStatus = $bills->groupBy('status')->map(fn ($rows, $status) => [
            'status' => $status,
            'label' => $this->billStatusLabel((string) $status),
            'count' => $rows->count(),
            'total' => round((float) $rows->sum('total'), 2),
        ])->sortByDesc('count')->values()->all();

        $agingBuckets = function (string $model, int $vesselFilter) {
            $columns = $model === Invoice::class
                ? ['total', 'paid_amount', 'due_date', 'vessel_id', 'voyage_id']
                : ['total', 'paid_amount', 'due_date', 'voyage_id'];
            $rows = $model::whereIn('status', ['unpaid', 'partial'])->get($columns);
            $buckets = ['current' => 0.0, 'd1_30' => 0.0, 'd31_60' => 0.0, 'd60_plus' => 0.0];
            $overdue = 0;
            $today = now()->startOfDay()->timestamp;
            foreach ($rows as $row) {
                if ($vesselFilter) {
                    $match = false;
                    if ($model === Invoice::class) {
                        $match = (int) $row->vessel_id === $vesselFilter || ($row->voyage_id && Voyage::whereKey($row->voyage_id)->where('vessel_id', $vesselFilter)->exists());
                    } else {
                        $match = $row->voyage_id && Voyage::whereKey($row->voyage_id)->where('vessel_id', $vesselFilter)->exists();
                    }
                    if (! $match) {
                        continue;
                    }
                }
                $remaining = (float) $row->total - (float) $row->paid_amount;
                if ($remaining <= 0) {
                    continue;
                }
                $days = $row->due_date ? (int) floor(($row->due_date->startOfDay()->timestamp - $today) / 86400) : 0;
                if ($days > 0) {
                    $buckets['current'] += $remaining;
                } elseif ($days >= -30) {
                    $buckets['d1_30'] += $remaining;
                    $overdue++;
                } elseif ($days >= -60) {
                    $buckets['d31_60'] += $remaining;
                    $overdue++;
                } else {
                    $buckets['d60_plus'] += $remaining;
                    $overdue++;
                }
            }

            return [
                'current' => round($buckets['current'], 2),
                'd1_30' => round($buckets['d1_30'], 2),
                'd31_60' => round($buckets['d31_60'], 2),
                'd60_plus' => round($buckets['d60_plus'], 2),
                'overdue_count' => $overdue,
                'total' => round(array_sum($buckets), 2),
            ];
        };
        $agingAr = $agingBuckets(Invoice::class, $vesselId);
        $agingAp = $agingBuckets(Bill::class, $vesselId);

        $topCustomers = $invoices->groupBy('customer_id')->map(function ($rows) {
            $first = $rows->first();

            return [
                'name' => $first?->customer?->name ?? 'Tanpa Customer',
                'count' => $rows->count(),
                'total' => round((float) $rows->sum('total'), 2),
                'paid' => round((float) $rows->sum('paid_amount'), 2),
                'outstanding' => round((float) $rows->sum(fn ($i) => max(0, (float) $i->total - (float) $i->paid_amount)), 2),
            ];
        })->sortByDesc('total')->take(8)->values()->all();

        $billCategories = $bills->groupBy(fn ($b) => $this->categoryLabel($b->category, 'Tanpa Kategori', self::BILL_CATEGORY_LABELS))->map(fn ($rows, $category) => [
            'category' => $category,
            'label' => $category,
            'count' => $rows->count(),
            'total' => round((float) $rows->sum('total'), 2),
        ])->sortByDesc('total')->values()->all();

        $topSuppliers = $bills->groupBy('supplier_id')->map(function ($rows) {
            $first = $rows->first();

            return [
                'name' => $first?->supplier?->name ?? 'Tanpa Supplier',
                'count' => $rows->count(),
                'total' => round((float) $rows->sum('total'), 2),
                'paid' => round((float) $rows->sum('paid_amount'), 2),
                'outstanding' => round((float) $rows->sum(fn ($b) => max(0, (float) $b->total - (float) $b->paid_amount)), 2),
            ];
        })->sortByDesc('total')->take(8)->values()->all();

        $payrollInPeriod = PayrollEntry::whereHas('period', fn ($q) => $q->whereIn('year_month', $monthKeys))->get();
        $pph21 = (float) $payrollInPeriod->sum('pph21');
        $tax = [
            'ppn_keluaran' => round((float) $invoices->sum('ppn_amount'), 2),
            'ppn_masukan' => round((float) $bills->sum('ppn_amount'), 2),
            'pph23' => round((float) $bills->sum('pph_withheld'), 2),
            'pph21' => round($pph21, 2),
            'ppn_net' => round((float) $invoices->sum('ppn_amount') - (float) $bills->sum('ppn_amount'), 2),
        ];

        $cashAccounts = CashAccount::orderBy('name')->get()->map(fn ($a) => [
            'name' => $a->name,
            'type' => $a->type,
            'balance' => $canViewBalances ? round((float) $a->balance, 2) : null,
        ])->values()->all();
        $cashBalance = $canViewBalances ? round((float) CashAccount::sum('balance'), 2) : null;
        $cashIn = (float) $cashTx->where('direction', 'in')->sum('amount');
        $cashOut = (float) $cashTx->where('direction', 'out')->sum('amount');

        $assets = Asset::all();
        $assetSummary = [
            'count' => $assets->count(),
            'cost' => round((float) $assets->sum('acquisition_cost'), 2),
            'accumulated' => round((float) $assets->sum('accumulated_depreciation'), 2),
            'book_value' => round((float) $assets->sum(fn ($a) => (float) $a->acquisition_cost - (float) $a->accumulated_depreciation), 2),
            'by_category' => $assets->groupBy(fn ($a) => $this->categoryLabel($a->category, 'Tanpa Kategori'))->map(fn ($rows, $cat) => [
                'category' => $cat,
                'label' => $cat,
                'count' => $rows->count(),
                'cost' => round((float) $rows->sum('acquisition_cost'), 2),
                'book_value' => round((float) $rows->sum(fn ($a) => (float) $a->acquisition_cost - (float) $a->accumulated_depreciation), 2),
            ])->sortByDesc('book_value')->values()->all(),
        ];

        $budgets = Budget::with('lines')->whereIn('period', $monthKeys)->orderBy('period')->limit(12)->get();
        $budgetRows = $budgets->map(function (Budget $b) {
            $budgetTotal = (float) $b->lines->sum('amount');
            $real = 0.0;
            $start = Carbon::parse($b->period.'-01')->startOfMonth()->toDateString();
            $end = Carbon::parse($b->period.'-01')->endOfMonth()->toDateString();
            foreach ($b->lines->pluck('account_id')->unique() as $accountId) {
                $real += (float) JournalLine::where('account_id', $accountId)
                    ->whereHas('entry', fn ($q) => $q->whereDate('entry_date', '>=', $start)->whereDate('entry_date', '<=', $end))
                    ->sum('debit');
            }

            return [
                'name' => $b->name,
                'period' => $b->period,
                'budget' => round($budgetTotal, 2),
                'real' => round($real, 2),
                'remaining' => round($budgetTotal - $real, 2),
                'usage_pct' => $budgetTotal > 0 ? round($real / $budgetTotal * 100, 1) : null,
            ];
        })->values()->all();

        $totalRevenue = round((float) $invoices->sum('total'), 2);
        $totalCost = round((float) $bills->sum('total'), 2);
        $profit = round($totalRevenue - $totalCost, 2);
        $receivables = round((float) Invoice::whereIn('status', ['unpaid', 'partial'])->get()
            ->sum(fn ($i) => max(0, (float) $i->total - (float) $i->paid_amount)), 2);
        $payables = round((float) Bill::whereIn('status', ['unpaid', 'partial'])->get()
            ->sum(fn ($b) => max(0, (float) $b->total - (float) $b->paid_amount)), 2);
        if ($vesselId) {
            $receivables = $agingAr['total'];
            $payables = $agingAp['total'];
        }

        return [
            'summary' => [
                'revenue' => $totalRevenue,
                'cost' => $totalCost,
                'profit' => $profit,
                'margin' => $totalRevenue > 0 ? round($profit / $totalRevenue * 100, 1) : null,
                'receivables' => $receivables,
                'payables' => $payables,
                'cash_balance' => $cashBalance,
                'cash_in' => round($cashIn, 2),
                'cash_out' => round($cashOut, 2),
                'net_cash' => round($cashIn - $cashOut, 2),
                'invoice_count' => $invoices->count(),
                'bill_count' => $bills->count(),
                'invoice_paid' => round((float) $invoices->where('status', 'paid')->sum('total'), 2),
                'bill_paid' => round((float) $bills->where('status', 'paid')->sum('total'), 2),
            ],
            'monthly' => $monthly,
            'invoice_status' => $invoiceStatus,
            'bill_status' => $billStatus,
            'aging_ar' => $agingAr,
            'aging_ap' => $agingAp,
            'top_customers' => $topCustomers,
            'top_suppliers' => $topSuppliers,
            'bill_categories' => $billCategories,
            'tax' => $tax,
            'cash_accounts' => $cashAccounts,
            'assets' => $assetSummary,
            'budgets' => $budgetRows,
            'budget_total' => [
                'budget' => round(array_sum(array_column($budgetRows, 'budget')), 2),
                'real' => round(array_sum(array_column($budgetRows, 'real')), 2),
                'remaining' => round(array_sum(array_column($budgetRows, 'remaining')), 2),
            ],
        ];
    }

    /** @return array<string, mixed> */
    private function operations(string $from, string $to, array $months, int $vesselId): array
    {
        $vessels = Vessel::when($vesselId, fn ($q) => $q->whereKey($vesselId))->get();
        $vesselType = $vessels->groupBy(fn ($v) => $this->categoryLabel($v->vessel_type, 'Tidak Ditentukan'))->map(fn ($rows, $type) => [
            'type' => $type,
            'label' => $type,
            'count' => $rows->count(),
        ])->sortByDesc('count')->values()->all();
        $vesselStatus = $vessels->groupBy(fn ($v) => $this->categoryLabel($v->operational_status, 'Tidak Ditentukan'))->map(fn ($rows, $status) => [
            'status' => $status,
            'label' => $status,
            'count' => $rows->count(),
        ])->sortByDesc('count')->values()->all();

        $voyages = Voyage::with('vessel')->whereDate('planned_departure', '>=', $from)->whereDate('planned_departure', '<=', $to)
            ->when($vesselId, fn ($q) => $q->where('vessel_id', $vesselId))->get();
        $voyageStatus = $voyages->groupBy('voyage_status')->map(fn ($rows, $status) => [
            'status' => $status,
            'label' => $this->voyageStatusLabel((string) $status),
            'count' => $rows->count(),
        ])->sortByDesc('count')->values()->all();
        $voyageMonthly = collect($months)->map(function ($m) use ($voyages) {
            $rows = $voyages->filter(fn ($v) => $v->planned_departure && $v->planned_departure->format('Y-m') === $m['key']);
            $statusCounts = [];
            foreach (array_keys(self::VOYAGE_STATUS_LABELS) as $status) {
                $statusCounts[$status] = $rows->where('voyage_status', $status)->count();
            }

            return [
                'key' => $m['key'],
                'label' => $m['label'],
                'total' => $rows->count(),
                'completed' => $statusCounts['completed'],
                'delayed' => $statusCounts['delayed'],
                'cancelled' => $statusCounts['cancelled'],
                'status_counts' => $statusCounts,
            ];
        })->values()->all();

        $routes = $voyages->groupBy(fn ($v) => trim(($v->origin ?: '-').' - '.($v->destination ?: '-')))->map(fn ($rows, $route) => [
            'route' => $route,
            'count' => $rows->count(),
            'cost' => round((float) $rows->sum(fn ($v) => (float) $v->bills()->sum('total') + (float) $v->fuelLogs()->sum('cost')), 2),
            'revenue' => round((float) $rows->sum(fn ($v) => (float) $v->invoices()->sum('total')), 2),
        ])->sortByDesc('count')->take(8)->values()->all();

        $fuelLogs = FuelLog::with('vessel')->whereDate('trip_date', '>=', $from)->whereDate('trip_date', '<=', $to)
            ->when($vesselId, fn ($q) => $q->where('vessel_id', $vesselId))->get();
        $fuelMonthly = collect($months)->map(function ($m) use ($fuelLogs) {
            $rows = $fuelLogs->filter(fn ($f) => $f->trip_date && $f->trip_date->format('Y-m') === $m['key']);

            return [
                'key' => $m['key'],
                'label' => $m['label'],
                'liters' => round((float) $rows->sum('liters'), 2),
                'cost' => round((float) $rows->sum('cost'), 2),
                'trips' => $rows->count(),
                'anomalies' => $rows->where('analysis_status', 'tidak_normal')->count(),
            ];
        })->values()->all();
        $fuelByVessel = $fuelLogs->groupBy('vessel_id')->map(function ($rows) {
            $first = $rows->first();
            $hours = (float) $rows->sum('duration_hours');
            $liters = (float) $rows->sum('liters');

            return [
                'vessel' => $first?->vessel?->vessel_name ?? 'Tanpa Kapal',
                'trips' => $rows->count(),
                'liters' => round($liters, 2),
                'cost' => round((float) $rows->sum('cost'), 2),
                'avg_lph' => $hours > 0 ? round($liters / $hours, 2) : 0,
                'anomalies' => $rows->where('analysis_status', 'tidak_normal')->count(),
            ];
        })->sortByDesc('cost')->take(10)->values()->all();
        $fuelStatus = $fuelLogs->groupBy('analysis_status')->map(fn ($rows, $status) => [
            'status' => $status,
            'label' => $status === 'tidak_normal' ? 'Tidak Normal' : ($status === 'waspada' ? 'Waspada' : 'Normal'),
            'count' => $rows->count(),
            'cost' => round((float) $rows->sum('cost'), 2),
        ])->values()->all();

        $services = Service::with('vessel')->whereDate('start_date', '>=', $from)->whereDate('start_date', '<=', $to)
            ->when($vesselId, fn ($q) => $q->where('vessel_id', $vesselId))->get();
        $serviceMonthly = collect($months)->map(fn ($m) => [
            'key' => $m['key'],
            'label' => $m['label'],
            'count' => $services->filter(fn ($s) => $s->start_date && $s->start_date->format('Y-m') === $m['key'])->count(),
            'cost' => round((float) $services->filter(fn ($s) => $s->start_date && $s->start_date->format('Y-m') === $m['key'])->sum('cost'), 2),
        ])->values()->all();
        $serviceByType = $services->groupBy('type')->map(fn ($rows, $type) => [
            'type' => $type,
            'label' => $this->categoryLabel((string) $type, 'Tanpa Jenis', ['rutin' => 'Servis Rutin', 'urgent' => 'Servis Urgent', 'drydock' => 'Drydock', 'pemeriksaan' => 'Pemeriksaan']),
            'count' => $rows->count(),
            'cost' => round((float) $rows->sum('cost'), 2),
        ])->sortByDesc('cost')->values()->all();
        $serviceStatus = $services->groupBy('status')->map(fn ($rows, $status) => [
            'status' => $status,
            'label' => ucfirst((string) $status),
            'count' => $rows->count(),
            'cost' => round((float) $rows->sum('cost'), 2),
        ])->values()->all();

        $approvals = Approval::all();
        $approvalStatus = $approvals->groupBy('approval_status')->map(fn ($rows, $status) => [
            'status' => (string) $status,
            'label' => self::APPROVAL_STATUS_LABELS[(string) $status] ?? ucfirst(str_replace('_', ' ', (string) $status)),
            'count' => $rows->count(),
        ])->sortByDesc('count')->values()->all();
        $approvalScope = $approvals->groupBy('approval_scope')->map(fn ($rows, $scope) => [
            'scope' => (string) $scope,
            'label' => $scope === 'internal' ? 'Internal' : 'Eksternal',
            'count' => $rows->count(),
        ])->sortByDesc('count')->values()->all();
        $approvalType = $approvals->groupBy('approvable_type')->map(fn ($rows, $type) => [
            'type' => (string) $type,
            'label' => str_contains((string) $type, 'Voyage') ? 'Voyage' : (str_contains((string) $type, 'Document') ? 'Dokumen' : ucfirst(class_basename((string) $type))),
            'count' => $rows->count(),
        ])->sortByDesc('count')->values()->all();

        $completenessService = app(DocumentCompletenessService::class);
        $completeness = $vessels->map(function ($v) use ($completenessService) {
            $calc = $completenessService->forVessel($v);

            return [
                'vessel' => $v->vessel_name,
                'vessel_type' => $v->vessel_type,
                'percent' => (float) $calc['percent'],
                'missing' => count($calc['missing']),
            ];
        })->sortBy('percent')->values()->all();
        $avgCompleteness = $completeness ? round(collect($completeness)->avg('percent'), 1) : 0;
        $completenessBuckets = [
            ['label' => 'Siap (>= 90%)', 'count' => collect($completeness)->where('percent', '>=', 90)->count()],
            ['label' => 'Perlu Tindak Lanjut (70-89%)', 'count' => collect($completeness)->filter(fn ($x) => $x['percent'] >= 70 && $x['percent'] < 90)->count()],
            ['label' => 'Kritis (< 70%)', 'count' => collect($completeness)->where('percent', '<', 70)->count()],
        ];

        return [
            'summary' => [
                'vessels_total' => $vessels->count(),
                'vessels_active' => $vessels->where('operational_status', 'aktif')->count(),
                'voyages_total' => $voyages->count(),
                'voyages_completed' => $voyages->where('voyage_status', 'completed')->count(),
                'voyages_delayed' => $voyages->where('voyage_status', 'delayed')->count(),
                'voyages_cancelled' => $voyages->where('voyage_status', 'cancelled')->count(),
                'fuel_liters' => round((float) $fuelLogs->sum('liters'), 2),
                'fuel_cost' => round((float) $fuelLogs->sum('cost'), 2),
                'fuel_trips' => $fuelLogs->count(),
                'fuel_anomalies' => $fuelLogs->where('analysis_status', 'tidak_normal')->count(),
                'fuel_waspada' => $fuelLogs->where('analysis_status', 'waspada')->count(),
                'service_count' => $services->count(),
                'service_cost' => round((float) $services->sum('cost'), 2),
                'completeness_avg' => $avgCompleteness,
                'approvals_total' => $approvals->count(),
                'approvals_approved' => $approvals->where('approval_status', 'approved')->count(),
                'approvals_revision' => $approvals->where('approval_status', 'revision_required')->count(),
                'approvals_rejected' => $approvals->where('approval_status', 'rejected')->count(),
            ],
            'approval_status' => $approvalStatus,
            'approval_scope' => $approvalScope,
            'approval_type' => $approvalType,
            'vessel_type' => $vesselType,
            'vessel_status' => $vesselStatus,
            'voyage_status' => $voyageStatus,
            'voyage_monthly' => $voyageMonthly,
            'top_routes' => $routes,
            'fuel_monthly' => $fuelMonthly,
            'fuel_by_vessel' => $fuelByVessel,
            'fuel_status' => $fuelStatus,
            'service_monthly' => $serviceMonthly,
            'service_by_type' => $serviceByType,
            'service_status' => $serviceStatus,
            'completeness_buckets' => $completenessBuckets,
            'completeness_lowest' => array_slice($completeness, 0, 10),
        ];
    }

    /** @return array<string, mixed> */
    private function hrPayroll(string $from, string $to, array $monthKeys, array $months): array
    {
        $crews = Crew::all();
        $employees = OfficeEmployee::all();
        $activeCrews = $crews->where('status', 'aktif');
        $activeEmployees = $employees->where('status', 'aktif');

        $byCategory = [
            ['name' => 'ABK / Awak Kapal', 'value' => $crews->count(), 'active' => $activeCrews->count()],
            ['name' => 'Karyawan Kantor', 'value' => $employees->count(), 'active' => $activeEmployees->count()],
        ];
        $employment = collect([
            ['name' => 'PKWT', 'value' => $crews->where('employment_type', 'PKWT')->count() + $employees->where('employment_type', 'PKWT')->count()],
            ['name' => 'PKWTT', 'value' => $crews->where('employment_type', 'PKWTT')->count() + $employees->where('employment_type', 'PKWTT')->count()],
        ])->all();
        $wageTypes = collect([
            ['name' => 'Bulanan', 'value' => $crews->where('wage_type', 'Bulanan')->count() + $employees->where('wage_type', 'Bulanan')->count()],
            ['name' => 'Harian', 'value' => $crews->where('wage_type', 'Harian')->count() + $employees->where('wage_type', 'Harian')->count()],
        ])->all();
        $rankDist = $crews->groupBy(function ($c) {
            $rank = \App\Enums\CrewRank::tryFrom((string) $c->rank);

            return $rank && $rank !== \App\Enums\CrewRank::Lainnya
                ? $rank->label()
                : $this->categoryLabel($c->rank, 'Jabatan Non-Reguler');
        })->map(fn ($rows, $name) => ['name' => $name, 'value' => $rows->count()])
            ->sortByDesc('value')->take(10)->values()->all();
        $deptDist = $employees->groupBy(fn ($e) => $this->categoryLabel($e->department, 'Tanpa Departemen'))
            ->map(fn ($rows, $name) => ['name' => $name, 'value' => $rows->count()])
            ->sortByDesc('value')->take(10)->values()->all();
        $gender = collect([
            ['name' => 'Laki-laki', 'value' => $crews->where('gender', 'L')->count() + $employees->where('gender', 'L')->count()],
            ['name' => 'Perempuan', 'value' => $crews->where('gender', 'P')->count() + $employees->where('gender', 'P')->count()],
            ['name' => 'Belum diisi', 'value' => $crews->whereNotIn('gender', ['L', 'P'])->count() + $employees->whereNotIn('gender', ['L', 'P'])->count()],
        ])->all();

        $contractBuckets = ['expired' => 0, 'd30' => 0, 'd60' => 0, 'd90' => 0];
        $contractsUpcoming = [];
        $today = now()->startOfDay();
        foreach ([['list' => $crews, 'category' => 'ABK / Awak Kapal'], ['list' => $employees, 'category' => 'Karyawan Kantor']] as $group) {
            foreach ($group['list'] as $person) {
                if (($person->status ?? '') !== 'aktif' || ! $person->contract_end) {
                    continue;
                }
                $days = (int) $today->diffInDays($person->contract_end, false);
                if ($days < 0) {
                    $contractBuckets['expired']++;
                } elseif ($days <= 30) {
                    $contractBuckets['d30']++;
                } elseif ($days <= 60) {
                    $contractBuckets['d60']++;
                } elseif ($days <= 90) {
                    $contractBuckets['d90']++;
                }
                if ($days <= 90) {
                    $contractsUpcoming[] = [
                        'name' => $person->name,
                        'category' => $group['category'],
                        'employment_type' => $person->employment_type ?? '-',
                        'contract_end' => $person->contract_end->toDateString(),
                        'days_left' => $days,
                    ];
                }
            }
        }
        usort($contractsUpcoming, fn ($a, $b) => $a['days_left'] <=> $b['days_left']);

        $certsExpired = CrewCertificate::where('has_expiry', true)->whereDate('expiry_date', '<', now()->toDateString())->count();
        $certsExpiring = CrewCertificate::where('has_expiry', true)->whereDate('expiry_date', '>=', now()->toDateString())
            ->whereDate('expiry_date', '<=', now()->addDays(60)->toDateString())->count();

        $payrollEntries = PayrollEntry::with('period')->whereHas('period', fn ($q) => $q->whereIn('year_month', $monthKeys))->get();
        $payrollMonthly = collect($months)->map(function ($m) use ($payrollEntries) {
            $rows = $payrollEntries->filter(fn ($e) => $e->period && $e->period->year_month === $m['key']);
            $gross = (float) $rows->sum(fn ($e) => (float) $e->bruto > 0 ? (float) $e->bruto : (float) $e->gaji_pokok + (float) $e->tunjangan + (float) $e->overtime_pay);
            $net = (float) $rows->sum('total');

            return [
                'key' => $m['key'],
                'label' => $m['label'],
                'slips' => $rows->count(),
                'gross' => round($gross, 2),
                'net' => round($net, 2),
                'pph21' => round((float) $rows->sum('pph21'), 2),
                'bpjs_employee' => round((float) $rows->sum('bpjs'), 2),
                'bpjs_company' => round((float) $rows->sum('bpjs_kes_per') + (float) $rows->sum('bpjs_tk_per'), 2),
                'avg_net' => $rows->count() > 0 ? round($net / $rows->count(), 2) : 0,
            ];
        })->values()->all();
        $payrollByCategory = $payrollEntries->groupBy(fn ($e) => $e->person_type === 'abk' ? 'ABK / Awak Kapal' : 'Karyawan Kantor')
            ->map(fn ($rows, $cat) => [
                'category' => $cat,
                'slips' => $rows->count(),
                'gross' => round((float) $rows->sum(fn ($e) => (float) $e->bruto > 0 ? (float) $e->bruto : (float) $e->gaji_pokok + (float) $e->tunjangan + (float) $e->overtime_pay), 2),
                'net' => round((float) $rows->sum('total'), 2),
                'pph21' => round((float) $rows->sum('pph21'), 2),
            ])->values()->all();
        $payrollByType = $payrollEntries->groupBy(fn ($e) => $e->type ?? 'Gaji')->map(fn ($rows, $type) => [
            'type' => $type,
            'slips' => $rows->count(),
            'net' => round((float) $rows->sum('total'), 2),
        ])->values()->all();

        $advances = EmployeeAdvance::all();
        $kasbon = [
            'count' => $advances->count(),
            'active_count' => $advances->where('remaining', '>', 0)->count(),
            'total_amount' => round((float) $advances->sum('amount'), 2),
            'remaining' => round((float) $advances->sum('remaining'), 2),
            'paid' => round((float) $advances->sum(fn ($a) => (float) $a->amount - (float) $a->remaining), 2),
        ];

        $attendance = Attendance::whereDate('date', '>=', $from)->whereDate('date', '<=', $to)->get();
        $shiftStart = ['Pagi' => '08:00', 'Siang' => '14:00', 'Malam' => '20:00'];
        $attendanceMonthly = collect($months)->map(function ($m) use ($attendance, $shiftStart) {
            $rows = $attendance->filter(fn ($a) => $a->date && $a->date->format('Y-m') === $m['key']);
            $hadir = $rows->where('status', 'Hadir')->count();
            $total = $rows->count();
            $late = $rows->filter(fn ($a) => $a->status === 'Hadir' && $a->check_in && substr((string) $a->check_in, 0, 5) > ($shiftStart[$a->shift] ?? '08:00'))->count();

            return [
                'key' => $m['key'],
                'label' => $m['label'],
                'hadir' => $hadir,
                'izin' => $rows->where('status', 'Izin')->count(),
                'sakit' => $rows->where('status', 'Sakit')->count(),
                'cuti' => $rows->where('status', 'Cuti')->count(),
                'alpa' => $rows->where('status', 'Alpa')->count(),
                'total' => $total,
                'rate' => $total > 0 ? round($hadir / $total * 100, 1) : 0,
                'late' => $late,
                'overtime' => round((float) $rows->sum('overtime'), 2),
            ];
        })->values()->all();
        $attendanceStatus = collect(['Hadir', 'Izin', 'Sakit', 'Cuti', 'Alpa'])->map(fn ($status) => [
            'status' => $status,
            'count' => $attendance->where('status', $status)->count(),
        ])->all();
        $attendanceSummary = [
            'records' => $attendance->count(),
            'hadir' => $attendance->where('status', 'Hadir')->count(),
            'rate' => $attendance->count() > 0 ? round($attendance->where('status', 'Hadir')->count() / $attendance->count() * 100, 1) : 0,
            'late' => $attendance->filter(fn ($a) => $a->status === 'Hadir' && $a->check_in && substr((string) $a->check_in, 0, 5) > ($shiftStart[$a->shift] ?? '08:00'))->count(),
            'overtime_hours' => round((float) $attendance->sum('overtime'), 2),
            'overtime_approved' => round((float) $attendance->where('ot_status', 'Disetujui')->sum('overtime'), 2),
        ];

        $leaves = LeaveRequest::whereDate('from_date', '>=', $from)->whereDate('from_date', '<=', $to)->get();
        $leaveByType = $leaves->groupBy('type')->map(fn ($rows, $type) => [
            'type' => $type,
            'count' => $rows->count(),
            'days' => (int) $rows->sum('days'),
        ])->values()->all();
        $leaveByStatus = $leaves->groupBy('status')->map(fn ($rows, $status) => [
            'status' => $status,
            'count' => $rows->count(),
            'days' => (int) $rows->sum('days'),
        ])->values()->all();

        return [
            'summary' => [
                'workforce_total' => $crews->count() + $employees->count(),
                'workforce_active' => $activeCrews->count() + $activeEmployees->count(),
                'abk_total' => $crews->count(),
                'abk_active' => $activeCrews->count(),
                'office_total' => $employees->count(),
                'office_active' => $activeEmployees->count(),
                'pkwt' => $employment[0]['value'],
                'pkwtt' => $employment[1]['value'],
                'payroll_gross' => round(array_sum(array_column($payrollMonthly, 'gross')), 2),
                'payroll_net' => round(array_sum(array_column($payrollMonthly, 'net')), 2),
                'payroll_pph21' => round(array_sum(array_column($payrollMonthly, 'pph21')), 2),
                'payroll_bpjs_company' => round(array_sum(array_column($payrollMonthly, 'bpjs_company')), 2),
                'attendance_rate' => $attendanceSummary['rate'],
                'kasbon_remaining' => $kasbon['remaining'],
                'contract_expiring_90' => $contractBuckets['d30'] + $contractBuckets['d60'] + $contractBuckets['d90'],
                'contract_expired' => $contractBuckets['expired'],
                'certs_expiring_60' => $certsExpiring,
                'certs_expired' => $certsExpired,
            ],
            'by_category' => $byCategory,
            'employment_type' => $employment,
            'wage_type' => $wageTypes,
            'rank_distribution' => $rankDist,
            'department_distribution' => $deptDist,
            'gender' => $gender,
            'contract_buckets' => $contractBuckets,
            'contracts_upcoming' => array_slice($contractsUpcoming, 0, 10),
            'certifications' => ['expired' => $certsExpired, 'expiring_60' => $certsExpiring],
            'payroll_monthly' => $payrollMonthly,
            'payroll_by_category' => $payrollByCategory,
            'payroll_by_type' => $payrollByType,
            'kasbon' => $kasbon,
            'attendance' => $attendanceSummary,
            'attendance_monthly' => $attendanceMonthly,
            'attendance_status' => $attendanceStatus,
            'leave_by_type' => $leaveByType,
            'leave_by_status' => $leaveByStatus,
        ];
    }

    /** @return array<string, mixed> */
    private function inventoryBbm(string $from, string $to, array $months): array
    {
        $items = \App\Models\InventoryItem::with(['balances'])->get();
        $balances = \App\Models\InventoryBalance::all();
        $qtyByItem = $balances->groupBy('item_id')->map(fn ($rows) => (float) $rows->sum('qty'));
        $itemRows = $items->map(function ($item) use ($qtyByItem) {
            $qty = (float) ($qtyByItem[$item->id] ?? 0);

            return [
                'id' => $item->id,
                'sku' => $item->sku,
                'name' => $item->name,
                'category' => $this->categoryLabel($item->category, 'Tanpa Kategori', self::INVENTORY_CATEGORY_LABELS),
                'unit' => $item->unit,
                'qty' => round($qty, 2),
                'unit_price' => round((float) $item->unit_price, 2),
                'value' => round($qty * (float) $item->unit_price, 2),
                'min_stock' => round((float) $item->min_stock, 2),
                'low' => (float) $item->min_stock > 0 && $qty <= (float) $item->min_stock,
                'out' => $qty <= 0,
            ];
        });
        $categories = $itemRows->groupBy('category')->map(fn ($rows, $category) => [
            'category' => $category,
            'label' => $category,
            'items' => $rows->count(),
            'qty' => round((float) $rows->sum('qty'), 2),
            'value' => round((float) $rows->sum('value'), 2),
        ])->sortByDesc('value')->values()->all();
        $lowStock = $itemRows->filter(fn ($i) => $i['low'] || $i['out'])->sortBy(fn ($i) => $i['qty'] - $i['min_stock'])->take(12)->values()->all();
        $vesselNames = Vessel::pluck('vessel_name', 'id');
        $locations = $balances->groupBy(fn ($b) => $b->location_type === 'kantor' ? 'Gudang Kantor' : ($vesselNames[$b->vessel_id] ?? 'Kapal #'.$b->vessel_id))
            ->map(function ($rows, $name) use ($items) {
                $itemMap = $items->keyBy('id');

                return [
                    'name' => $name,
                    'qty' => round((float) $rows->sum('qty'), 2),
                    'value' => round((float) $rows->sum(fn ($b) => (float) $b->qty * (float) ($itemMap[$b->item_id]->unit_price ?? 0)), 2),
                    'items' => $rows->pluck('item_id')->unique()->count(),
                ];
            })->sortByDesc('value')->values()->all();

        $movements = \App\Models\InventoryMovement::whereDate('movement_date', '>=', $from)->whereDate('movement_date', '<=', $to)->get();
        $movementTypes = ['masuk', 'keluar', 'transfer', 'penyesuaian'];
        $movementMonthly = collect($months)->map(function ($m) use ($movements, $movementTypes) {
            $rows = $movements->filter(fn ($mv) => $mv->movement_date && Carbon::parse($mv->movement_date)->format('Y-m') === $m['key']);
            $entry = ['key' => $m['key'], 'label' => $m['label']];
            foreach ($movementTypes as $type) {
                $entry[$type] = $rows->where('type', $type)->count();
            }
            $entry['total'] = $rows->count();

            return $entry;
        })->values()->all();
        $movementByType = collect($movementTypes)->map(fn ($type) => [
            'type' => $type,
            'label' => ucfirst($type),
            'count' => $movements->where('type', $type)->count(),
            'qty' => round((float) $movements->where('type', $type)->sum('qty'), 2),
        ])->all();

        $bbmProducts = BbmProduct::orderBy('name')->get();
        $bbmTx = BbmTransaction::whereDate('date', '>=', $from)->whereDate('date', '<=', $to)->get();
        $bbmMonthly = collect($months)->map(function ($m) use ($bbmTx) {
            $rows = $bbmTx->filter(fn ($t) => $t->date && $t->date->format('Y-m') === $m['key']);
            $sales = $rows->where('type', 'sale');
            $purchase = $rows->where('type', 'purchase');
            $salesAmt = (float) $sales->sum('total');
            $purchaseAmt = (float) $purchase->sum('total');

            return [
                'key' => $m['key'],
                'label' => $m['label'],
                'sales_liters' => round((float) $sales->sum('qty_liters'), 2),
                'sales_amount' => round($salesAmt, 2),
                'purchase_liters' => round((float) $purchase->sum('qty_liters'), 2),
                'purchase_amount' => round($purchaseAmt, 2),
                'margin' => round($salesAmt - $purchaseAmt, 2),
            ];
        })->values()->all();
        $bbmByProduct = $bbmProducts->map(function ($p) use ($bbmTx) {
            $sales = $bbmTx->where('bbm_product_id', $p->id)->where('type', 'sale');
            $purchase = $bbmTx->where('bbm_product_id', $p->id)->where('type', 'purchase');

            return [
                'id' => $p->id,
                'name' => $p->name,
                'code' => $p->code,
                'stock_liters' => round((float) $p->stock_liters, 2),
                'min_stock' => round((float) $p->min_stock, 2),
                'price_per_liter' => round((float) $p->price_per_liter, 2),
                'cost_per_liter' => round((float) $p->cost_per_liter, 2),
                'sales_liters' => round((float) $sales->sum('qty_liters'), 2),
                'sales_amount' => round((float) $sales->sum('total'), 2),
                'purchase_liters' => round((float) $purchase->sum('qty_liters'), 2),
                'purchase_amount' => round((float) $purchase->sum('total'), 2),
                'low' => (float) $p->min_stock > 0 && (float) $p->stock_liters <= (float) $p->min_stock,
            ];
        })->values()->all();
        $bbmSales = $bbmTx->where('type', 'sale');
        $bbmPurchase = $bbmTx->where('type', 'purchase');

        return [
            'summary' => [
                'items' => $items->count(),
                'stock_qty' => round((float) $itemRows->sum('qty'), 2),
                'stock_value' => round((float) $itemRows->sum('value'), 2),
                'low_stock' => $itemRows->filter(fn ($i) => $i['low'])->count(),
                'out_of_stock' => $itemRows->filter(fn ($i) => $i['out'])->count(),
                'movements' => $movements->count(),
                'bbm_products' => $bbmProducts->count(),
                'bbm_stock_liters' => round((float) $bbmProducts->sum('stock_liters'), 2),
                'bbm_stock_value' => round((float) $bbmProducts->sum(fn ($p) => (float) $p->stock_liters * (float) $p->cost_per_liter), 2),
                'bbm_low_stock' => $bbmProducts->filter(fn ($p) => (float) $p->min_stock > 0 && (float) $p->stock_liters <= (float) $p->min_stock)->count(),
                'bbm_sales_liters' => round((float) $bbmSales->sum('qty_liters'), 2),
                'bbm_sales_amount' => round((float) $bbmSales->sum('total'), 2),
                'bbm_purchase_liters' => round((float) $bbmPurchase->sum('qty_liters'), 2),
                'bbm_purchase_amount' => round((float) $bbmPurchase->sum('total'), 2),
                'bbm_margin' => round((float) $bbmSales->sum('total') - (float) $bbmPurchase->sum('total'), 2),
            ],
            'categories' => $categories,
            'locations' => $locations,
            'low_stock_list' => $lowStock,
            'movement_monthly' => $movementMonthly,
            'movement_by_type' => $movementByType,
            'bbm_monthly' => $bbmMonthly,
            'bbm_products' => $bbmByProduct,
        ];
    }

    /** @return array<string, mixed> */
    private function documents(int $vesselId): array
    {
        $docs = Document::with('category')->where('is_archived', false)
            ->when($vesselId, fn ($q) => $q->where('owner_type', 'vessel')->where('owner_id', $vesselId))
            ->get();
        $today = now()->startOfDay();
        $verification = $docs->groupBy('verification_status')->map(fn ($rows, $status) => [
            'status' => $status,
            'label' => self::VERIFICATION_STATUS_LABELS[(string) $status] ?? ucfirst(str_replace('_', ' ', (string) $status)),
            'count' => $rows->count(),
        ])->sortByDesc('count')->values()->all();

        $expiry = ['expired' => 0, 'd30' => 0, 'd60' => 0, 'd90' => 0, 'd180' => 0, 'gt180' => 0, 'no_expiry' => 0];
        $endorsement = ['expired' => 0, 'd30' => 0, 'd60' => 0, 'safe' => 0];
        $upcoming = [];
        $owners = Vessel::pluck('vessel_name', 'id');
        foreach ($docs as $doc) {
            if ($doc->has_expiry && $doc->expiry_date) {
                $days = (int) $today->diffInDays($doc->expiry_date, false);
                if ($days < 0) {
                    $expiry['expired']++;
                } elseif ($days <= 30) {
                    $expiry['d30']++;
                } elseif ($days <= 60) {
                    $expiry['d60']++;
                } elseif ($days <= 90) {
                    $expiry['d90']++;
                } elseif ($days <= 180) {
                    $expiry['d180']++;
                } else {
                    $expiry['gt180']++;
                }
                if ($days <= 90) {
                    $upcoming[] = [
                        'owner' => $doc->owner_type === 'vessel' ? ($owners[$doc->owner_id] ?? 'Kapal #'.$doc->owner_id) : 'Perusahaan',
                        'document' => $doc->document_name,
                        'expiry_date' => $doc->expiry_date->toDateString(),
                        'days_left' => $days,
                        'status' => $doc->verification_status,
                    ];
                }
            } else {
                $expiry['no_expiry']++;
            }
            if ($doc->has_endorsement && $doc->endorsement_next_date) {
                $days = (int) $today->diffInDays($doc->endorsement_next_date, false);
                if ($days < 0) {
                    $endorsement['expired']++;
                } elseif ($days <= 30) {
                    $endorsement['d30']++;
                } elseif ($days <= 60) {
                    $endorsement['d60']++;
                } else {
                    $endorsement['safe']++;
                }
            }
        }
        usort($upcoming, fn ($a, $b) => $a['days_left'] <=> $b['days_left']);

        $groups = $docs->groupBy(fn ($d) => $d->category?->group_code ?: 'Tanpa Grup')->map(fn ($rows, $group) => [
            'group' => $group,
            'label' => $group,
            'count' => $rows->count(),
        ])->sortByDesc('count')->values()->all();
        $categories = $docs->groupBy(fn ($d) => $d->category?->name ?: 'Tanpa Kategori')->map(fn ($rows, $name) => [
            'name' => $name,
            'count' => $rows->count(),
        ])->sortByDesc('count')->take(10)->values()->all();

        $upcomingMonthly = collect(range(0, 5))->map(function ($i) use ($docs) {
            $cursor = now()->startOfMonth()->addMonths($i);
            $start = $cursor->copy()->startOfMonth()->toDateString();
            $end = $cursor->copy()->endOfMonth()->toDateString();
            $count = $docs->filter(fn ($d) => $d->has_expiry && $d->expiry_date && $d->expiry_date->toDateString() >= $start && $d->expiry_date->toDateString() <= $end)->count();

            return ['label' => self::MONTHS[((int) $cursor->format('n')) - 1].' '.$cursor->format('Y'), 'count' => $count];
        })->values()->all();

        return [
            'summary' => [
                'total' => $docs->count(),
                'verified' => $docs->where('verification_status', 'verified')->count(),
                'pending' => $docs->whereIn('verification_status', ['uploaded', 'under_review', 'revision_required', 'draft', 'missing'])->count(),
                'rejected' => $docs->where('verification_status', 'rejected')->count(),
                'verified_pct' => $docs->count() > 0 ? round($docs->where('verification_status', 'verified')->count() / $docs->count() * 100, 1) : 0,
                'expired' => $expiry['expired'],
                'expiring_30' => $expiry['d30'],
                'expiring_90' => $expiry['d30'] + $expiry['d60'] + $expiry['d90'],
                'endorsement_due' => $endorsement['expired'] + $endorsement['d30'] + $endorsement['d60'],
            ],
            'verification' => $verification,
            'expiry_buckets' => $expiry,
            'endorsement' => $endorsement,
            'upcoming' => array_slice($upcoming, 0, 12),
            'groups' => $groups,
            'categories' => $categories,
            'expiry_monthly' => $upcomingMonthly,
        ];
    }

    /** @return array<string, mixed> */
    private function overview(array $finance, array $operations, array $hr, array $inventory, array $documents): array
    {
        $finMonthly = $finance['monthly'];
        $last = $finMonthly[count($finMonthly) - 1] ?? null;
        $prev = $finMonthly[count($finMonthly) - 2] ?? null;
        $delta = function ($lastVal, $prevVal) {
            $a = (float) ($lastVal ?? 0);
            $b = (float) ($prevVal ?? 0);
            if (! $prevVal || abs($b) < 0.0001) {
                return null;
            }

            return round(($a - $b) / abs($b) * 100, 1);
        };

        $hrMonthly = $hr['payroll_monthly'];
        $hrLast = $hrMonthly[count($hrMonthly) - 1] ?? null;
        $hrPrev = $hrMonthly[count($hrMonthly) - 2] ?? null;
        $opMonthly = $operations['fuel_monthly'];
        $opLast = $opMonthly[count($opMonthly) - 1] ?? null;
        $opPrev = $opMonthly[count($opMonthly) - 2] ?? null;
        $voyMonthly = $operations['voyage_monthly'];
        $voyLast = $voyMonthly[count($voyMonthly) - 1] ?? null;
        $voyPrev = $voyMonthly[count($voyMonthly) - 2] ?? null;

        return [
            'revenue' => $finance['summary']['revenue'],
            'cost' => $finance['summary']['cost'],
            'profit' => $finance['summary']['profit'],
            'margin' => $finance['summary']['margin'],
            'receivables' => $finance['summary']['receivables'],
            'payables' => $finance['summary']['payables'],
            'cash_balance' => $finance['summary']['cash_balance'],
            'cash_burn' => $finance['summary']['net_cash'],
            'revenue_delta' => $last && $prev ? $delta($last['revenue'], $prev['revenue']) : null,
            'cost_delta' => $last && $prev ? $delta($last['cost'], $prev['cost']) : null,
            'profit_delta' => $last && $prev ? $delta($last['profit'], $prev['profit']) : null,
            'vessels_total' => $operations['summary']['vessels_total'],
            'vessels_active' => $operations['summary']['vessels_active'],
            'voyages_total' => $operations['summary']['voyages_total'],
            'voyages_delta' => $voyLast && $voyPrev ? $delta($voyLast['total'], $voyPrev['total']) : null,
            'fuel_liters' => $operations['summary']['fuel_liters'],
            'fuel_cost' => $operations['summary']['fuel_cost'],
            'fuel_cost_delta' => $opLast && $opPrev ? $delta($opLast['cost'], $opPrev['cost']) : null,
            'fuel_anomalies' => $operations['summary']['fuel_anomalies'],
            'workforce_total' => $hr['summary']['workforce_total'],
            'workforce_active' => $hr['summary']['workforce_active'],
            'payroll_net' => $hr['summary']['payroll_net'],
            'payroll_delta' => $hrLast && $hrPrev ? $delta($hrLast['net'], $hrPrev['net']) : null,
            'attendance_rate' => $hr['summary']['attendance_rate'],
            'kasbon_remaining' => $hr['summary']['kasbon_remaining'],
            'inventory_value' => $inventory['summary']['stock_value'],
            'inventory_low_stock' => $inventory['summary']['low_stock'],
            'bbm_stock_liters' => $inventory['summary']['bbm_stock_liters'],
            'bbm_margin' => $inventory['summary']['bbm_margin'],
            'documents_total' => $documents['summary']['total'],
            'documents_verified_pct' => $documents['summary']['verified_pct'],
            'documents_expired' => $documents['summary']['expired'],
            'documents_expiring_30' => $documents['summary']['expiring_30'],
            'completeness_avg' => $operations['summary']['completeness_avg'],
            'approvals_total' => $operations['summary']['approvals_total'],
            'approvals_revision' => $operations['summary']['approvals_revision'],
            'approvals_rejected' => $operations['summary']['approvals_rejected'],
        ];
    }

    /**
     * Analisis otomatis & rekomendasi berdasarkan data lintas modul.
     *
     * @return array<int, array{category: string, tone: string, title: string, detail: string, metric: string}>
     */
    private function insights(array $finance, array $operations, array $hr, array $inventory, array $documents, array $overview): array
    {
        $insights = [];
        $rp = fn ($v) => 'Rp '.number_format((float) $v, 0, ',', '.');
        $num = fn ($v, $d = 0) => number_format((float) $v, $d, ',', '.');

        $profit = (float) $finance['summary']['profit'];
        $margin = $finance['summary']['margin'];
        $insights[] = [
            'category' => 'Keuangan',
            'tone' => $profit >= 0 ? 'success' : 'danger',
            'title' => $profit >= 0 ? 'Kinerja keuangan positif' : 'Beban melebihi pendapatan',
            'detail' => $profit >= 0
                ? 'Pendapatan '.$rp($finance['summary']['revenue']).' melampaui biaya '.$rp($finance['summary']['cost']).' dengan margin '.($margin ?? 0).'%.'
                : 'Biaya '.$rp($finance['summary']['cost']).' melebihi pendapatan '.$rp($finance['summary']['revenue']).'. Perlu evaluasi struktur biaya dan penagihan.',
            'metric' => ($margin ?? 0).'%',
        ];
        if (($finance['aging_ar']['d60_plus'] ?? 0) > 0) {
            $insights[] = [
                'category' => 'Piutang',
                'tone' => 'warning',
                'title' => 'Piutang lewat 60 hari perlu penagihan',
                'detail' => 'Nilai piutang jatuh tempo > 60 hari sebesar '.$rp($finance['aging_ar']['d60_plus']).' dari total piutang terbuka '.$rp($finance['aging_ar']['total']).'.',
                'metric' => $rp($finance['aging_ar']['d60_plus']),
            ];
        }
        if (($finance['aging_ap']['d60_plus'] ?? 0) > 0) {
            $insights[] = [
                'category' => 'Hutang',
                'tone' => 'warning',
                'title' => 'Hutang lewat 60 hari',
                'detail' => 'Terdapat hutang usaha jatuh tempo > 60 hari sebesar '.$rp($finance['aging_ap']['d60_plus']).' yang perlu dijadwalkan pembayarannya.',
                'metric' => $rp($finance['aging_ap']['d60_plus']),
            ];
        }
        if ($overview['revenue_delta'] !== null) {
            $up = $overview['revenue_delta'] >= 0;
            $insights[] = [
                'category' => 'Tren',
                'tone' => $up ? 'success' : 'warning',
                'title' => 'Pendapatan bulan terakhir '.($up ? 'naik' : 'turun'),
                'detail' => 'Pendapatan bulan terakhir berubah '.($up ? '+' : '').$overview['revenue_delta'].'% dibanding bulan sebelumnya.',
                'metric' => ($up ? '+' : '').$overview['revenue_delta'].'%',
            ];
        }
        if (($operations['summary']['fuel_anomalies'] ?? 0) > 0) {
            $insights[] = [
                'category' => 'Operasional',
                'tone' => 'danger',
                'title' => 'Anomali konsumsi BBM terdeteksi',
                'detail' => $operations['summary']['fuel_anomalies'].' trip tercatat tidak normal dari '.$operations['summary']['fuel_trips'].' trip dengan total biaya BBM '.$rp($operations['summary']['fuel_cost']).'.',
                'metric' => (string) $operations['summary']['fuel_anomalies'],
            ];
        }
        if (($operations['summary']['completeness_avg'] ?? 100) < 90) {
            $insights[] = [
                'category' => 'Armada & Dokumen',
                'tone' => 'warning',
                'title' => 'Rata-rata kelengkapan dokumen armada di bawah 90%',
                'detail' => 'Rata-rata kelengkapan '.$operations['summary']['completeness_avg'].'%. Kapal dengan kelengkapan terendah: '.($operations['completeness_lowest'][0]['vessel'] ?? '-').' ('.($operations['completeness_lowest'][0]['percent'] ?? 0).'%).',
                'metric' => $operations['summary']['completeness_avg'].'%',
            ];
        }
        if (($documents['summary']['expired'] ?? 0) > 0 || ($documents['summary']['expiring_30'] ?? 0) > 0) {
            $insights[] = [
                'category' => 'Dokumen',
                'tone' => ($documents['summary']['expired'] ?? 0) > 0 ? 'danger' : 'warning',
                'title' => 'Dokumen kedaluwarsa / segera kedaluwarsa',
                'detail' => $documents['summary']['expired'].' dokumen kedaluwarsa dan '.$documents['summary']['expiring_30'].' dokumen akan kedaluwarsa dalam 30 hari. Status terverifikasi '.$documents['summary']['verified_pct'].'%.',
                'metric' => (string) ($documents['summary']['expired'] + $documents['summary']['expiring_30']),
            ];
        }
        if (($hr['summary']['contract_expiring_90'] ?? 0) > 0 || ($hr['summary']['contract_expired'] ?? 0) > 0) {
            $insights[] = [
                'category' => 'SDM',
                'tone' => 'warning',
                'title' => 'Kontrak kerja perlu diperbarui',
                'detail' => $hr['summary']['contract_expiring_90'].' kontrak akan berakhir dalam 90 hari dan '.$hr['summary']['contract_expired'].' kontrak sudah melewati tanggal berakhir.',
                'metric' => (string) $hr['summary']['contract_expiring_90'],
            ];
        }
        if (($hr['attendance']['rate'] ?? 0) > 0) {
            $rate = (float) $hr['attendance']['rate'];
            $insights[] = [
                'category' => 'Absensi',
                'tone' => $rate >= 95 ? 'success' : ($rate >= 85 ? 'info' : 'warning'),
                'title' => 'Tingkat kehadiran periode ini '.$rate.'%',
                'detail' => $num($hr['attendance']['hadir']).' kehadiran dari '.$num($hr['attendance']['records']).' catatan, terlambat '.$num($hr['attendance']['late']).' kali, lembur '.$num($hr['attendance']['overtime_hours'], 1).' jam (disetujui '.$num($hr['attendance']['overtime_approved'], 1).' jam).',
                'metric' => $rate.'%',
            ];
        }
        if (($inventory['summary']['low_stock'] ?? 0) > 0 || ($inventory['summary']['bbm_low_stock'] ?? 0) > 0) {
            $insights[] = [
                'category' => 'Inventory',
                'tone' => 'warning',
                'title' => 'Stok menipis perlu pengadaan',
                'detail' => $inventory['summary']['low_stock'].' item inventory dan '.$inventory['summary']['bbm_low_stock'].' produk BBM berada pada atau di bawah stok minimum. Nilai stok inventory '.$rp($inventory['summary']['stock_value']).'.',
                'metric' => (string) ($inventory['summary']['low_stock'] + $inventory['summary']['bbm_low_stock']),
            ];
        }
        if (($inventory['summary']['bbm_products'] ?? 0) > 0) {
            $insights[] = [
                'category' => 'BBM POS',
                'tone' => $inventory['summary']['bbm_margin'] >= 0 ? 'success' : 'warning',
                'title' => 'Margin penjualan BBM',
                'detail' => 'Penjualan BBM '.$num($inventory['summary']['bbm_sales_liters'], 2).' L ('.$rp($inventory['summary']['bbm_sales_amount']).') dan pembelian '.$num($inventory['summary']['bbm_purchase_liters'], 2).' L ('.$rp($inventory['summary']['bbm_purchase_amount']).'). Stok saat ini '.$num($inventory['summary']['bbm_stock_liters'], 2).' L.',
                'metric' => $rp($inventory['summary']['bbm_margin']),
            ];
        }
        if (($hr['summary']['kasbon_remaining'] ?? 0) > 0) {
            $insights[] = [
                'category' => 'Payroll',
                'tone' => 'info',
                'title' => 'Sisa kasbon karyawan',
                'detail' => 'Total kasbon aktif yang belum terpotong sebesar '.$rp($hr['summary']['kasbon_remaining']).' dari '.$hr['kasbon']['active_count'].' karyawan.',
                'metric' => $rp($hr['summary']['kasbon_remaining']),
            ];
        }
        if (($hr['summary']['certs_expiring_60'] ?? 0) > 0 || ($hr['summary']['certs_expired'] ?? 0) > 0) {
            $insights[] = [
                'category' => 'Sertifikasi',
                'tone' => ($hr['summary']['certs_expired'] ?? 0) > 0 ? 'danger' : 'warning',
                'title' => 'Sertifikat awak perlu perhatian',
                'detail' => $hr['summary']['certs_expired'].' sertifikat kedaluwarsa dan '.$hr['summary']['certs_expiring_60'].' sertifikat akan kedaluwarsa dalam 60 hari.',
                'metric' => (string) (($hr['summary']['certs_expired'] ?? 0) + ($hr['summary']['certs_expiring_60'] ?? 0)),
            ];
        }

        return $insights;
    }
}
