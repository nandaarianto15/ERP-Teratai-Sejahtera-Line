<?php

namespace App\Http\Controllers;

use App\Models\AccountChangeRequest;
use App\Models\Attendance;
use App\Models\AuditLog;
use App\Models\BatchExportLog;
use App\Models\BbmProduct;
use App\Models\BbmTransaction;
use App\Models\Bill;
use App\Models\CashAccount;
use App\Models\CashTransaction;
use App\Models\Crew;
use App\Models\CrewAssignment;
use App\Models\CrewCertificate;
use App\Models\DevActivityLog;
use App\Models\Document;
use App\Models\DocumentCategory;
use App\Models\DocumentTemplate;
use App\Models\FuelLog;
use App\Models\HoursOfRestLog;
use App\Models\InventoryBalance;
use App\Models\InventoryBatch;
use App\Models\InventoryItem;
use App\Models\InventoryMovement;
use App\Models\Invoice;
use App\Models\ItemRequest;
use App\Models\LeaveRequest;
use App\Models\LoginHistory;
use App\Models\Notification;
use App\Models\OfficeEmployee;
use App\Models\PayrollEntry;
use App\Models\PayrollPeriod;
use App\Models\Role;
use App\Models\RoleChangeRequest;
use App\Models\Service;
use App\Models\Training;
use App\Models\User;
use App\Models\Vessel;
use App\Models\VesselCondition;
use App\Models\VesselPosition;
use App\Models\Voyage;
use App\Models\VoyageChecklist;
use App\Services\Dev\SystemInfoService;
use App\Services\DocumentCompletenessService;
use App\Services\VoyageWorkflowService;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class DashboardController extends Controller
{
    public function __invoke(Request $request): Response
    {
        $user = $request->user();
        $role = $this->primaryRole($user);

        $payload = match ($role) {
            'direktur' => $this->direktur(),
            'administrator' => $this->administrator(),
            'hr' => $this->hr(),
            'inventory' => $this->inventory(),
            'kepala_operasional' => $this->kepalaOperasional(),
            'finance' => $this->finance(),
            'kapten' => $this->kapten(),
            'developer' => $this->developer(),
            default => [],
        };

        $payload['unread_notifications'] = Notification::where('recipient_id', $user->id)
            ->where('read_status', false)->count();

        return Inertia::render('Dashboard', [
            'role' => $role,
            'dashboard' => $payload,
            'generatedAt' => now()->toDateTimeString(),
        ]);
    }

    private function primaryRole($user): string
    {
        $roles = $user->roles->pluck('slug')->all();
        foreach (['developer', 'direktur', 'administrator', 'kepala_operasional', 'finance', 'hr', 'inventory', 'kapten'] as $candidate) {
            if (in_array($candidate, $roles, true)) {
                if ($candidate === 'developer' && ! $user->isActiveDeveloper()) {
                    continue;
                }

                return $candidate;
            }
        }

        return 'direktur';
    }

    private function daysLeft($date): ?int
    {
        if (! $date) {
            return null;
        }

        return (int) now()->startOfDay()->diffInDays($date->copy()->startOfDay(), false);
    }

    private function aging(string $model): array
    {
        $rows = $model::whereIn('status', ['unpaid', 'partial'])->get(['total', 'paid_amount', 'due_date']);
        $buckets = ['current' => 0.0, 'd1_30' => 0.0, 'd31_60' => 0.0, 'd60_plus' => 0.0];
        $overdue = 0;
        $today = now()->startOfDay()->timestamp;

        foreach ($rows as $row) {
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
            'buckets' => array_map(fn ($v) => round($v, 2), $buckets),
            'overdue' => $overdue,
            'total' => round(array_sum($buckets), 2),
            'count' => $rows->count(),
        ];
    }

    /** @return list<array<string, mixed>> */
    private function recentAudit(array $entityTypes, int $limit = 6): array
    {
        return AuditLog::with('user:id,name')
            ->when(count($entityTypes) > 0, fn ($q) => $q->whereIn('entity_type', $entityTypes))
            ->orderByDesc('timestamp')->orderByDesc('id')->limit($limit)->get()
            ->map(fn (AuditLog $a) => [
                'id' => $a->id,
                'user_name' => $a->user?->name ?? 'Sistem',
                'action' => $a->action,
                'entity_type' => $a->entity_type,
                'summary' => $a->change_summary,
                'timestamp' => $a->timestamp?->toDateTimeString(),
            ])->values()->all();
    }

    private function pendingApprovals(): array
    {
        $docs = Document::where('verification_status', 'under_review')
            ->where('is_archived', false)
            ->latest('updated_at')->limit(5)->get()
            ->map(fn (Document $d) => [
                'id' => $d->id,
                'name' => $d->document_name,
                'number' => $d->document_number,
                'owner' => $d->ownerName(),
                'updated_at' => $d->updated_at?->toDateTimeString(),
                'url' => '/dokumen/'.$d->id,
            ])->values()->all();

        $voyages = Voyage::with('vessel:id,vessel_name')
            ->whereIn('voyage_status', VoyageWorkflowService::DOCUMENT_STATUSES)
            ->whereDoesntHave('approvals', fn ($q) => $q->where('approval_scope', 'internal')->where('approval_status', 'approved'))
            ->latest('updated_at')->limit(5)->get()
            ->map(fn (Voyage $v) => [
                'id' => $v->id,
                'code' => $v->voyage_code,
                'route' => $v->origin.' → '.$v->destination,
                'vessel' => $v->vessel?->vessel_name,
                'updated_at' => $v->updated_at?->toDateTimeString(),
                'url' => '/perjalanan/'.$v->id,
            ])->values()->all();

        return ['documents' => $docs, 'voyages' => $voyages];
    }

    // =====================================================================
    // DIREKTUR — ringkasan eksekutif lintas modul + antrean persetujuan
    // =====================================================================
    private function direktur(): array
    {
        $completeness = app(DocumentCompletenessService::class);
        $activeStatuses = VoyageWorkflowService::ACTIVE_STATUSES;

        $vessels = Vessel::orderBy('vessel_name')->get();
        $vesselRows = $vessels->map(function (Vessel $v) use ($completeness) {
            $calc = $completeness->forVessel($v);

            return [
                'id' => $v->id,
                'name' => $v->vessel_name,
                'type' => $v->vessel_type,
                'status' => $v->operational_status,
                'base' => $v->base_location,
                'doc_percent' => $calc['percent'],
                'doc_missing' => count($calc['missing']),
            ];
        })->values()->all();

        $docsReview = Document::where('verification_status', 'under_review')->where('is_archived', false)->count();
        $docsExpiring = Document::where('has_expiry', true)->whereNotNull('expiry_date')->where('is_archived', false)
            ->whereDate('expiry_date', '>=', now()->toDateString())->whereDate('expiry_date', '<=', now()->addDays(30)->toDateString())->count();
        $docsExpired = Document::where('has_expiry', true)->whereNotNull('expiry_date')->where('is_archived', false)
            ->whereDate('expiry_date', '<', now()->toDateString())->count();

        $revenueMonth = (float) Invoice::whereMonth('issue_date', now()->month)->whereYear('issue_date', now()->year)->sum('total');
        $costMonth = (float) Bill::whereMonth('issue_date', now()->month)->whereYear('issue_date', now()->year)->sum('total');
        $revenueYtd = (float) Invoice::whereYear('issue_date', now()->year)->sum('total');
        $costYtd = (float) Bill::whereYear('issue_date', now()->year)->sum('total');
        $receivables = (float) Invoice::whereIn('status', ['unpaid', 'partial'])->selectRaw('COALESCE(SUM(total - paid_amount),0) as s')->value('s');
        $payables = (float) Bill::whereIn('status', ['unpaid', 'partial'])->selectRaw('COALESCE(SUM(total - paid_amount),0) as s')->value('s');
        $cashAccounts = CashAccount::orderBy('name')->get(['id', 'name', 'type', 'balance', 'account_number']);
        $cashTotal = (float) $cashAccounts->sum('balance');
        $kasTotal = (float) $cashAccounts->where('type', 'kas')->sum('balance');
        $bankTotal = (float) $cashAccounts->where('type', 'bank')->sum('balance');
        $arAging = $this->aging(Invoice::class);
        $apAging = $this->aging(Bill::class);
        $recentInvoices = Invoice::with('customer:id,name')->latest('issue_date')->latest('id')->limit(5)->get()
            ->map(fn ($i) => [
                'id' => $i->id, 'number' => $i->number, 'party' => $i->customer?->name ?? '-',
                'total' => (float) $i->total, 'issue_date' => $i->issue_date?->toDateString(), 'status' => $i->status,
            ])->values()->all();

        $topReceivables = Invoice::with('customer:id,name')->whereIn('status', ['unpaid', 'partial'])
            ->orderByRaw('(total - paid_amount) DESC')->limit(4)->get()
            ->map(fn (Invoice $i) => [
                'id' => $i->id, 'number' => $i->number, 'party' => $i->customer?->name ?? '-',
                'remaining' => (float) ($i->total - $i->paid_amount), 'due_date' => $i->due_date?->toDateString(),
                'days_left' => $this->daysLeft($i->due_date), 'status' => $i->status,
            ])->values()->all();

        $topPayables = Bill::with('supplier:id,name')->whereIn('status', ['unpaid', 'partial'])
            ->orderByRaw('(total - paid_amount) DESC')->limit(4)->get()
            ->map(fn (Bill $b) => [
                'id' => $b->id, 'number' => $b->number, 'party' => $b->supplier?->name ?? '-',
                'remaining' => (float) ($b->total - $b->paid_amount), 'due_date' => $b->due_date?->toDateString(),
                'days_left' => $this->daysLeft($b->due_date), 'status' => $b->status,
            ])->values()->all();

        $activeVoyages = Voyage::with('vessel:id,vessel_name')->whereIn('voyage_status', $activeStatuses)
            ->orderByDesc('planned_departure')->limit(6)->get()
            ->map(function (Voyage $v) {
                $total = VoyageChecklist::where('voyage_id', $v->id)->count();
                $done = VoyageChecklist::where('voyage_id', $v->id)->where('completion_status', 'terpenuhi')->count();

                return [
                    'id' => $v->id, 'code' => $v->voyage_code, 'vessel' => $v->vessel?->vessel_name,
                    'route' => $v->origin.' → '.$v->destination, 'status' => $v->voyage_status,
                    'planned_departure' => $v->planned_departure?->toDateString(),
                    'checklist_percent' => $total > 0 ? (int) round($done / $total * 100) : 0,
                ];
            })->values()->all();

        $certExpiring = CrewCertificate::whereNotNull('expiry_date')
            ->whereDate('expiry_date', '>=', now()->toDateString())->whereDate('expiry_date', '<=', now()->addDays(30)->toDateString())->count();
        $crewOnboard = CrewAssignment::where('status', 'aktif')->distinct('crew_id')->count('crew_id');
        $lowStockCount = $this->lowStockItems()->count();
        $bbmAnomalies = FuelLog::where('analysis_status', 'tidak_normal')->count();

        $series = [];
        for ($i = 5; $i >= 0; $i--) {
            $m = now()->subMonths($i);
            $rev = (float) Invoice::whereMonth('issue_date', $m->month)->whereYear('issue_date', $m->year)->sum('total');
            $cost = (float) Bill::whereMonth('issue_date', $m->month)->whereYear('issue_date', $m->year)->sum('total');
            $series[] = ['bulan' => $m->format('M Y'), 'pendapatan' => $rev, 'biaya' => $cost, 'laba' => $rev - $cost];
        }

        $approvals = $this->pendingApprovals();

        return [
            'stats' => [
                'vessels_total' => $vessels->count(),
                'vessels_active' => $vessels->where('operational_status', 'aktif')->count(),
                'voyages_active' => Voyage::whereIn('voyage_status', $activeStatuses)->count(),
                'voyages_selesai' => Voyage::where('voyage_status', 'completed')->count(),
                'docs_total' => Document::where('is_archived', false)->count(),
                'docs_review' => $docsReview,
                'docs_expiring' => $docsExpiring,
                'docs_expired' => $docsExpired,
                'crew_onboard' => $crewOnboard,
                'cert_expiring' => $certExpiring,
                'low_stock' => $lowStockCount,
                'bbm_anomalies' => $bbmAnomalies,
                'revenue_month' => $revenueMonth,
                'cost_month' => $costMonth,
                'profit_month' => $revenueMonth - $costMonth,
                'revenue_ytd' => $revenueYtd,
                'cost_ytd' => $costYtd,
                'profit_ytd' => $revenueYtd - $costYtd,
                'receivables' => $receivables,
                'payables' => $payables,
                'cash_total' => $cashTotal,
                'kas_total' => $kasTotal,
                'bank_total' => $bankTotal,
                'pending_approvals' => count($approvals['documents']) + count($approvals['voyages']),
                'invoices_unpaid' => Invoice::whereIn('status', ['unpaid', 'partial'])->count(),
                'bills_unpaid' => Bill::whereIn('status', ['unpaid', 'partial'])->count(),
                'overdue_invoices' => Invoice::whereIn('status', ['unpaid', 'partial'])->whereNotNull('due_date')->whereDate('due_date', '<', now()->toDateString())->count(),
                'overdue_bills' => Bill::whereIn('status', ['unpaid', 'partial'])->whereNotNull('due_date')->whereDate('due_date', '<', now()->toDateString())->count(),
            ],
            'cashAccounts' => $cashAccounts->map(fn ($c) => [
                'id' => $c->id, 'name' => $c->name, 'type' => $c->type,
                'balance' => (float) $c->balance, 'account_number' => $c->account_number,
            ])->values()->all(),
            'arAging' => $arAging,
            'apAging' => $apAging,
            'recentInvoices' => $recentInvoices,
            'approvals' => $approvals,
            'vessels' => $vesselRows,
            'activeVoyages' => $activeVoyages,
            'topReceivables' => $topReceivables,
            'topPayables' => $topPayables,
            'series' => $series,
            'recentActivities' => $this->recentAudit([], 8),
        ];
    }

    // =====================================================================
    // ADMINISTRATOR — pengguna, role, pengajuan ke Developer, audit
    // =====================================================================
    private function administrator(): array
    {
        // Administrator memiliki akses seperti Direktur: dashboard fokus keuangan
        // dilengkapi ringkasan tata kelola akun, role, audit, dan login.
        $base = $this->direktur();

        $companyUsers = User::whereDoesntHave('roles', fn ($q) => $q->where('slug', 'developer'))->get();
        $pendingAccounts = AccountChangeRequest::where('status', 'pending')->count();
        $pendingRoles = RoleChangeRequest::where('status', 'pending')->count();

        $pendingList = AccountChangeRequest::with(['user:id,name,email', 'requester:id,name'])
            ->where('status', 'pending')->latest()->limit(5)->get()
            ->map(fn ($r) => [
                'id' => 'acc-'.$r->id,
                'kind' => 'Akun',
                'type_label' => $r->typeLabel(),
                'subject' => $r->user?->name ?? ($r->payload['name'] ?? $r->new_value ?? '-'),
                'detail' => $r->new_value ?? $r->user?->email ?? '-',
                'requester' => $r->requester?->name,
                'created_at' => $r->created_at?->toDateTimeString(),
            ]);
        $pendingRoleList = RoleChangeRequest::with(['role:id,name', 'requester:id,name'])
            ->where('status', 'pending')->latest()->limit(5)->get()
            ->map(fn ($r) => [
                'id' => 'role-'.$r->id,
                'kind' => 'Role',
                'type_label' => 'Hak Akses Role',
                'subject' => $r->role?->name ?? '-',
                'detail' => count($r->permissions ?? []).' izin diusulkan',
                'requester' => $r->requester?->name,
                'created_at' => $r->created_at?->toDateTimeString(),
            ]);

        $roleCounts = Role::where('slug', '!=', 'developer')->withCount('users')->get()
            ->map(fn ($r) => ['role' => $r->name, 'count' => $r->users_count])->values()->all();

        $base['stats'] = array_merge($base['stats'], [
            'users_total' => $companyUsers->count(),
            'users_active' => $companyUsers->where('is_active', '!=', false)->count(),
            'users_inactive' => $companyUsers->where('is_active', false)->count(),
            'roles_total' => Role::where('slug', '!=', 'developer')->count(),
            'pending_account_requests' => $pendingAccounts,
            'pending_role_requests' => $pendingRoles,
            'templates_total' => DocumentTemplate::count(),
            'categories_total' => DocumentCategory::count(),
            'audit_logs_total' => AuditLog::count(),
            'logins_today' => LoginHistory::whereDate('created_at', now()->toDateString())->where('event', 'login')->count(),
        ]);

        $base['pendingRequests'] = $pendingList->concat($pendingRoleList)->sortByDesc('created_at')->take(8)->values()->all();
        $base['roleCounts'] = $roleCounts;
        $base['recentActivities'] = $this->recentAudit([], 8);
        $base['recentLogins'] = LoginHistory::with('user:id,name')->orderByDesc('created_at')->limit(6)->get()
            ->map(fn ($h) => [
                'id' => $h->id, 'user_name' => $h->user?->name ?? '-', 'email' => $h->email,
                'event' => $h->event, 'ip_address' => $h->ip_address, 'created_at' => $h->created_at?->toDateTimeString(),
            ])->values()->all();

        return $base;
    }

    // =====================================================================
    // HR — kepegawaian, absensi, payroll, sertifikat & cuti
    // =====================================================================
    private function hr(): array
    {
        $activeCrew = Crew::where('status', 'aktif')->count();
        $activeEmployees = OfficeEmployee::where('status', 'aktif')->count();
        $onboard = CrewAssignment::where('status', 'aktif')->distinct('crew_id')->count('crew_id');
        $certExpiring = CrewCertificate::whereNotNull('expiry_date')
            ->whereDate('expiry_date', '>=', now()->toDateString())->whereDate('expiry_date', '<=', now()->addDays(30)->toDateString())->count();
        $leavePending = LeaveRequest::whereIn('status', ['Diajukan', 'Disetujui Atasan'])->count();

        $attDate = Attendance::max('date');
        $attRows = $attDate ? Attendance::whereDate('date', $attDate)->get(['status']) : collect();
        $attendance = [
            'date' => $attDate,
            'total' => $attRows->count(),
            'hadir' => $attRows->where('status', 'Hadir')->count(),
            'izin' => $attRows->filter(fn ($r) => in_array($r->status, ['Izin', 'Sakit', 'Cuti'], true))->count(),
            'lainnya' => $attRows->filter(fn ($r) => ! in_array($r->status, ['Hadir', 'Izin', 'Sakit', 'Cuti'], true))->count(),
        ];

        $period = PayrollPeriod::orderByDesc('year_month')->first();
        $entries = $period ? PayrollEntry::where('period_id', $period->id)->get() : collect();
        $paidStatuses = ['Dibayar', 'posted', 'Posted', 'Paid'];
        $payroll = [
            'year_month' => $period?->year_month,
            'status' => $period?->status ?? 'belum ada',
            'entries' => $entries->count(),
            'total_net' => (float) $entries->sum('total'),
            'total_bruto' => (float) $entries->sum('bruto'),
            'paid' => $entries->filter(fn ($e) => in_array($e->status, $paidStatuses, true))->count(),
            'unpaid' => $entries->reject(fn ($e) => in_array($e->status, $paidStatuses, true))->count(),
        ];

        $crewNames = Crew::pluck('name', 'id');
        $empNames = OfficeEmployee::pluck('name', 'id');
        $leaves = LeaveRequest::orderByDesc('from_date')->limit(6)->get()->map(fn ($l) => [
            'id' => $l->id,
            'employee_name' => $l->employee_type === 'abk' ? ($crewNames[$l->employee_id] ?? 'ABK') : ($empNames[$l->employee_id] ?? 'Karyawan'),
            'employee_type' => $l->employee_type,
            'type' => $l->type,
            'from_date' => $l->from_date?->toDateString(),
            'to_date' => $l->to_date?->toDateString(),
            'days' => (int) $l->days,
            'status' => $l->status,
        ])->values()->all();

        $certs = CrewCertificate::with('crew:id,name')->whereNotNull('expiry_date')
            ->orderBy('expiry_date')->limit(6)->get()
            ->map(fn ($c) => [
                'id' => $c->id, 'crew_name' => $c->crew?->name ?? '-', 'cert_type' => $c->cert_type,
                'expiry_date' => $c->expiry_date?->toDateString(), 'days_left' => $this->daysLeft($c->expiry_date),
            ])->values()->all();

        $horLogs7 = HoursOfRestLog::whereDate('log_date', '>=', now()->subDays(7)->toDateString())->get(['is_compliant']);
        $horCompliance = $horLogs7->count() > 0 ? (int) round($horLogs7->where('is_compliant', true)->count() / $horLogs7->count() * 100) : null;

        return [
            'stats' => [
                'crew_active' => $activeCrew,
                'crew_onboard' => $onboard,
                'employees_active' => $activeEmployees,
                'total_people' => $activeCrew + $activeEmployees,
                'cert_expiring' => $certExpiring,
                'leave_pending' => $leavePending,
                'attendance_present' => $attendance['hadir'],
                'payroll_unpaid' => $payroll['unpaid'],
                'documents_review' => Document::where('verification_status', 'under_review')->count(),
                'trainings_total' => Training::count(),
                'hor_compliance' => $horCompliance,
                'hor_logs_7d' => $horLogs7->count(),
            ],
            'attendance' => $attendance,
            'payroll' => $payroll,
            'leaveRequests' => $leaves,
            'certificates' => $certs,
            'recentActivities' => $this->recentAudit(['crew', 'crew_certificate', 'office_employee', 'leave_request', 'training', 'payroll_entry', 'payroll_period', 'attendance', 'employee_letter'], 8),
        ];
    }

    // =====================================================================
    // INVENTORY — stok gudang/kapal, BBM POS, mutasi
    // =====================================================================
    private function inventory(): array
    {
        $items = InventoryItem::with('balances')->get();
        $stockValue = 0.0;
        $lowStock = [];
        $itemsTotalQty = 0.0;
        $locationQty = ['kantor' => 0.0, 'kapal' => 0.0];
        $locationValue = ['kantor' => 0.0, 'kapal' => 0.0];
        foreach ($items as $item) {
            $qty = (float) $item->balances->sum('qty');
            $itemsTotalQty += $qty;
            $stockValue += $qty * (float) $item->unit_price;
            foreach ($item->balances as $bal) {
                $loc = $bal->location_type === 'vessel' ? 'kapal' : 'kantor';
                $locationQty[$loc] += (float) $bal->qty;
                $locationValue[$loc] += (float) $bal->qty * (float) $item->unit_price;
            }
            if ($qty <= (float) $item->min_stock) {
                $lowStock[] = [
                    'id' => $item->id, 'name' => $item->name, 'sku' => $item->sku, 'unit' => $item->unit,
                    'qty' => $qty, 'min_stock' => (float) $item->min_stock,
                ];
            }
        }
        usort($lowStock, fn ($a, $b) => ($a['qty'] - $a['min_stock']) <=> ($b['qty'] - $b['min_stock']));

        $bbmProducts = BbmProduct::orderBy('name')->get();
        $bbmSalesMonth = (float) BbmTransaction::where('type', 'sale')
            ->whereDate('date', '>=', now()->startOfMonth()->toDateString())->sum('total');
        $bbmLitersMonth = (float) BbmTransaction::where('type', 'sale')
            ->whereDate('date', '>=', now()->startOfMonth()->toDateString())->sum('qty_liters');
        $bbmPurchaseMonth = (float) BbmTransaction::where('type', 'purchase')
            ->whereDate('date', '>=', now()->startOfMonth()->toDateString())->sum('total');
        $expiringBatches = InventoryBatch::whereNotNull('expires_at')
            ->whereDate('expires_at', '>=', now()->toDateString())->whereDate('expires_at', '<=', now()->addDays(60)->toDateString())->count();

        $movements = InventoryMovement::with(['item:id,name,unit', 'user:id,name'])
            ->orderByDesc('movement_date')->orderByDesc('id')->limit(6)->get()
            ->map(fn ($m) => [
                'id' => $m->id, 'item_name' => $m->item?->name ?? '-', 'unit' => $m->item?->unit,
                'type' => $m->type, 'qty' => (float) $m->qty, 'from_location' => $m->from_location,
                'to_location' => $m->to_location, 'movement_date' => $m->movement_date?->toDateString(),
                'user_name' => $m->user?->name,
            ])->values()->all();

        $transactions = BbmTransaction::with(['product:id,name', 'user:id,name'])
            ->orderByDesc('date')->orderByDesc('id')->limit(6)->get()
            ->map(fn ($t) => [
                'id' => $t->id, 'type' => $t->type, 'product_name' => $t->product?->name ?? '-',
                'date' => $t->date?->toDateString(), 'qty_liters' => (float) $t->qty_liters,
                'total' => (float) $t->total, 'party_name' => $t->party_name, 'user_name' => $t->user?->name,
            ])->values()->all();

        return [
            'stats' => [
                'items_total' => $items->count(),
                'items_qty' => $itemsTotalQty,
                'stock_value' => $stockValue,
                'low_stock' => count($lowStock),
                'bbm_products' => $bbmProducts->count(),
                'bbm_stock_liters' => (float) $bbmProducts->sum('stock_liters'),
                'bbm_stock_value' => (float) $bbmProducts->sum(fn ($p) => (float) $p->stock_liters * (float) $p->cost_per_liter),
                'bbm_low_stock' => $bbmProducts->filter(fn ($p) => (float) $p->stock_liters <= (float) $p->min_stock)->count(),
                'bbm_sales_month' => $bbmSalesMonth,
                'bbm_liters_month' => $bbmLitersMonth,
                'bbm_purchase_month' => $bbmPurchaseMonth,
                'movements_month' => InventoryMovement::whereDate('movement_date', '>=', now()->startOfMonth()->toDateString())->count(),
                'expiring_batches' => $expiringBatches,
            ],
            'lowStock' => array_slice($lowStock, 0, 6),
            'locations' => [
                ['key' => 'kantor', 'label' => 'Gudang Kantor', 'qty' => $locationQty['kantor'], 'value' => $locationValue['kantor']],
                ['key' => 'kapal', 'label' => 'Stok Kapal', 'qty' => $locationQty['kapal'], 'value' => $locationValue['kapal']],
            ],
            'bbmProducts' => $bbmProducts->map(fn (BbmProduct $p) => [
                'id' => $p->id, 'code' => $p->code, 'name' => $p->name,
                'stock_liters' => (float) $p->stock_liters, 'min_stock' => (float) $p->min_stock,
            ])->values()->all(),
            'movements' => $movements,
            'bbmTransactions' => $transactions,
            'recentActivities' => $this->recentAudit(['inventory_item', 'inventory_movement', 'inventory_batch', 'bbm_product', 'bbm_transaction', 'purchase_order'], 8),
        ];
    }

    /** @return \Illuminate\Support\Collection<int, array<string, mixed>> */
    private function lowStockItems()
    {
        return InventoryItem::with('balances')->get()->map(function ($item) {
            $qty = (float) $item->balances->sum('qty');

            return $qty <= (float) $item->min_stock ? ['id' => $item->id, 'qty' => $qty] : null;
        })->filter()->values();
    }

    // =====================================================================
    // KEPALA OPERASIONAL — armada, voyage, operasional, dokumen, BBM
    // =====================================================================
    private function kepalaOperasional(): array
    {
        $completeness = app(DocumentCompletenessService::class);
        $activeStatuses = VoyageWorkflowService::ACTIVE_STATUSES;

        $vessels = Vessel::orderBy('vessel_name')->get();
        $vesselRows = $vessels->map(function (Vessel $v) use ($completeness) {
            $pos = VesselPosition::where('vessel_id', $v->id)->orderByDesc('recorded_at')->first();
            $calc = $completeness->forVessel($v);

            return [
                'id' => $v->id, 'name' => $v->vessel_name, 'type' => $v->vessel_type,
                'status' => $v->operational_status, 'base' => $v->base_location,
                'doc_percent' => $calc['percent'], 'doc_missing' => count($calc['missing']),
                'last_position_at' => $v->last_position_at?->toDateTimeString(),
                'lat' => $pos?->lat ?? $v->last_lat, 'lng' => $pos?->lng ?? $v->last_lng,
                'source' => $pos?->source,
            ];
        })->values()->all();

        $activeVoyages = Voyage::with('vessel:id,vessel_name')->whereIn('voyage_status', $activeStatuses)
            ->orderByDesc('planned_departure')->limit(6)->get()
            ->map(function (Voyage $v) {
                $total = VoyageChecklist::where('voyage_id', $v->id)->count();
                $done = VoyageChecklist::where('voyage_id', $v->id)->where('completion_status', 'terpenuhi')->count();

                return [
                    'id' => $v->id, 'code' => $v->voyage_code, 'vessel' => $v->vessel?->vessel_name,
                    'route' => $v->origin.' → '.$v->destination, 'status' => $v->voyage_status,
                    'planned_departure' => $v->planned_departure?->toDateString(),
                    'checklist_percent' => $total > 0 ? (int) round($done / $total * 100) : 0,
                ];
            })->values()->all();

        $expiringDocs = Document::where('has_expiry', true)->whereNotNull('expiry_date')->where('is_archived', false)
            ->whereDate('expiry_date', '>=', now()->toDateString())->whereDate('expiry_date', '<=', now()->addDays(30)->toDateString())
            ->orderBy('expiry_date')->limit(6)->get()
            ->map(fn (Document $d) => [
                'id' => $d->id, 'name' => $d->document_name, 'owner' => $d->ownerName(),
                'expiry_date' => $d->expiry_date?->toDateString(), 'days_left' => $this->daysLeft($d->expiry_date),
            ])->values()->all();

        $fuelRows = FuelLog::whereDate('trip_date', '>=', now()->subDays(30)->toDateString())
            ->get(['liters', 'cost', 'duration_hours', 'analysis_status']);
        $liters = (float) $fuelRows->sum('liters');
        $hours = (float) $fuelRows->sum('duration_hours');
        $fuel = [
            'cost_30' => (float) $fuelRows->sum('cost'),
            'liters_30' => $liters,
            'trips_30' => $fuelRows->count(),
            'avg_lph' => $hours > 0 ? round($liters / $hours, 2) : 0.0,
            'anomalies' => FuelLog::where('analysis_status', 'tidak_normal')->count(),
        ];

        $approvals = $this->pendingApprovals();
        $fuelSeries = [];
        for ($i = 5; $i >= 0; $i--) {
            $m = now()->subMonths($i);
            $fuelSeries[] = [
                'bulan' => $m->format('M'),
                'liter' => (float) FuelLog::whereMonth('trip_date', $m->month)->whereYear('trip_date', $m->year)->sum('liters'),
                'biaya' => (float) FuelLog::whereMonth('trip_date', $m->month)->whereYear('trip_date', $m->year)->sum('cost'),
            ];
        }

        return [
            'stats' => [
                'vessels_total' => $vessels->count(),
                'vessels_active' => $vessels->where('operational_status', 'aktif')->count(),
                'vessels_repair' => $vessels->whereIn('operational_status', ['dalam_perbaikan', 'dock'])->count(),
                'voyages_active' => Voyage::whereIn('voyage_status', $activeStatuses)->count(),
                'voyages_delayed' => Voyage::where('voyage_status', 'delayed')->count(),
                'voyages_pending_approval' => Voyage::whereIn('voyage_status', VoyageWorkflowService::DOCUMENT_STATUSES)->count(),
                'docs_under_review' => Document::where('verification_status', 'under_review')->where('is_archived', false)->count(),
                'docs_expiring' => Document::where('has_expiry', true)->whereNotNull('expiry_date')->where('is_archived', false)
                    ->whereDate('expiry_date', '>=', now()->toDateString())->whereDate('expiry_date', '<=', now()->addDays(30)->toDateString())->count(),
                'fuel_anomalies' => $fuel['anomalies'],
                'services_open' => Service::whereIn('status', ['dijadwalkan', 'berlangsung', 'proses', 'pending'])->count(),
                'crew_onboard' => CrewAssignment::where('status', 'aktif')->distinct('crew_id')->count('crew_id'),
            ],
            'vessels' => $vesselRows,
            'activeVoyages' => $activeVoyages,
            'pendingApprovals' => $approvals,
            'expiringDocuments' => $expiringDocs,
            'fuel' => $fuel,
            'fuelSeries' => $fuelSeries,
            'recentActivities' => $this->recentAudit(['voyage', 'vessel', 'fuel_log', 'vessel_condition', 'service', 'document', 'crew_assignment'], 8),
        ];
    }

    // =====================================================================
    // FINANCE — kas, piutang, hutang, arus kas, aging, transaksi
    // =====================================================================
    private function finance(): array
    {
        $cashAccounts = CashAccount::orderBy('name')->get(['id', 'name', 'type', 'balance', 'account_number']);
        $cashTotal = (float) $cashAccounts->sum('balance');
        $kasTotal = (float) $cashAccounts->where('type', 'kas')->sum('balance');
        $bankTotal = (float) $cashAccounts->where('type', 'bank')->sum('balance');

        $receivables = (float) Invoice::whereIn('status', ['unpaid', 'partial'])->selectRaw('COALESCE(SUM(total - paid_amount),0) as s')->value('s');
        $payables = (float) Bill::whereIn('status', ['unpaid', 'partial'])->selectRaw('COALESCE(SUM(total - paid_amount),0) as s')->value('s');
        $overdueInvoices = Invoice::whereIn('status', ['unpaid', 'partial'])->whereNotNull('due_date')->whereDate('due_date', '<', now()->toDateString())->count();
        $overdueBills = Bill::whereIn('status', ['unpaid', 'partial'])->whereNotNull('due_date')->whereDate('due_date', '<', now()->toDateString())->count();

        $revenueMonth = (float) Invoice::whereMonth('issue_date', now()->month)->whereYear('issue_date', now()->year)->sum('total');
        $costMonth = (float) Bill::whereMonth('issue_date', now()->month)->whereYear('issue_date', now()->year)->sum('total');
        $revenueYtd = (float) Invoice::whereYear('issue_date', now()->year)->sum('total');
        $costYtd = (float) Bill::whereYear('issue_date', now()->year)->sum('total');

        $cashIn30 = (float) CashTransaction::whereDate('date', '>=', now()->subDays(30)->toDateString())->where('direction', 'in')->sum('amount');
        $cashOut30 = (float) CashTransaction::whereDate('date', '>=', now()->subDays(30)->toDateString())->where('direction', 'out')->sum('amount');

        $series = [];
        for ($i = 5; $i >= 0; $i--) {
            $m = now()->subMonths($i);
            $rev = (float) Invoice::whereMonth('issue_date', $m->month)->whereYear('issue_date', $m->year)->sum('total');
            $cost = (float) Bill::whereMonth('issue_date', $m->month)->whereYear('issue_date', $m->year)->sum('total');
            $series[] = ['bulan' => $m->format('M Y'), 'pendapatan' => $rev, 'biaya' => $cost, 'laba' => $rev - $cost];
        }

        $topReceivables = Invoice::with('customer:id,name')->whereIn('status', ['unpaid', 'partial'])
            ->orderByRaw('(total - paid_amount) DESC')->limit(5)->get()
            ->map(fn (Invoice $i) => [
                'id' => $i->id, 'number' => $i->number, 'party' => $i->customer?->name ?? '-',
                'remaining' => (float) ($i->total - $i->paid_amount), 'due_date' => $i->due_date?->toDateString(),
                'days_left' => $this->daysLeft($i->due_date), 'status' => $i->status,
            ])->values()->all();

        $topPayables = Bill::with('supplier:id,name')->whereIn('status', ['unpaid', 'partial'])
            ->orderByRaw('(total - paid_amount) DESC')->limit(5)->get()
            ->map(fn (Bill $b) => [
                'id' => $b->id, 'number' => $b->number, 'party' => $b->supplier?->name ?? '-',
                'remaining' => (float) ($b->total - $b->paid_amount), 'due_date' => $b->due_date?->toDateString(),
                'days_left' => $this->daysLeft($b->due_date), 'status' => $b->status,
            ])->values()->all();

        $recentInvoices = Invoice::with('customer:id,name')->latest('issue_date')->latest('id')->limit(5)->get()
            ->map(fn ($i) => [
                'id' => $i->id, 'number' => $i->number, 'party' => $i->customer?->name ?? '-',
                'total' => (float) $i->total, 'issue_date' => $i->issue_date?->toDateString(), 'status' => $i->status,
            ])->values()->all();

        return [
            'stats' => [
                'cash_total' => $cashTotal,
                'kas_total' => $kasTotal,
                'bank_total' => $bankTotal,
                'receivables' => $receivables,
                'payables' => $payables,
                'overdue_invoices' => $overdueInvoices,
                'overdue_bills' => $overdueBills,
                'invoices_unpaid' => Invoice::whereIn('status', ['unpaid', 'partial'])->count(),
                'bills_unpaid' => Bill::whereIn('status', ['unpaid', 'partial'])->count(),
                'revenue_month' => $revenueMonth,
                'cost_month' => $costMonth,
                'profit_month' => $revenueMonth - $costMonth,
                'revenue_ytd' => $revenueYtd,
                'cost_ytd' => $costYtd,
                'profit_ytd' => $revenueYtd - $costYtd,
                'cash_in_30' => $cashIn30,
                'cash_out_30' => $cashOut30,
                'net_cash_30' => $cashIn30 - $cashOut30,
            ],
            'cashAccounts' => $cashAccounts->map(fn ($c) => [
                'id' => $c->id, 'name' => $c->name, 'type' => $c->type,
                'balance' => (float) $c->balance, 'account_number' => $c->account_number,
            ])->values()->all(),
            'arAging' => $this->aging(Invoice::class),
            'apAging' => $this->aging(Bill::class),
            'series' => $series,
            'topReceivables' => $topReceivables,
            'topPayables' => $topPayables,
            'recentInvoices' => $recentInvoices,
            'recentActivities' => $this->recentAudit(['invoice', 'bill', 'payment', 'bill_payment', 'journal_entry', 'cash_transaction', 'cash_account', 'purchase_order'], 8),
        ];
    }

    // =====================================================================
    // KAPTEN / AWAK KAPAL — ringkasan permintaan barang milik sendiri
    // =====================================================================
    private function kapten(): array
    {
        $user = request()->user();
        $requests = ItemRequest::with(['vessel:id,vessel_name', 'items:id,item_request_id,item_name,qty,unit'])
            ->where('requester_id', $user?->id)
            ->orderByDesc('created_at')->orderByDesc('id');

        $all = (clone $requests)->get();
        $recent = $requests->limit(6)->get()->map(fn (ItemRequest $r) => [
            'id' => $r->id,
            'request_no' => $r->request_no,
            'vessel_name' => $r->vessel?->vessel_name,
            'needed_date' => $r->needed_date?->toDateString(),
            'priority' => $r->priority,
            'status' => ItemRequest::normalizeStatus($r->status),
            'status_label' => ItemRequest::statusLabel($r->status),
            'items_count' => $r->items->count(),
            'items_summary' => $r->items->take(2)->pluck('item_name')->implode(', ').($r->items->count() > 2 ? ' +'.($r->items->count() - 2).' lainnya' : ''),
            'created_at' => $r->created_at?->toDateTimeString(),
        ])->values()->all();

        $workflow = app(VoyageWorkflowService::class);

        // Perjalanan kapal yang ditugaskan ke kapten ini (via kapten_id atau
        // fallback ke penugasan awak pada kapal perjalanan).
        $voyageRows = $user
            ? Voyage::with(['vessel:id,vessel_name', 'checklists.requirement'])
                ->visibleToKapten($user)
                ->orderByRaw("CASE WHEN voyage_status IN ('completed','cancelled') THEN 1 ELSE 0 END")
                ->orderByDesc('planned_departure')
                ->orderByDesc('id')
                ->limit(12)
                ->get()
            : collect();

        $voyages = $voyageRows->map(function (Voyage $v) use ($workflow) {
            $summary = $workflow->checklistSummary($v);
            $done = (int) ($summary['applicable_done'] ?? 0);
            $total = (int) ($summary['applicable_total'] ?? 0);

            return [
                'id' => $v->id,
                'voyage_code' => $v->voyage_code,
                'vessel_name' => $v->vessel?->vessel_name,
                'origin' => $v->origin,
                'destination' => $v->destination,
                'voyage_status' => $v->voyage_status,
                'status_label' => VoyageWorkflowService::statusLabel($v->voyage_status),
                'planned_departure' => $v->planned_departure?->toDateTimeString(),
                'actual_departure' => $v->actual_departure?->toDateTimeString(),
                'checklist_done' => $done,
                'checklist_total' => $total,
                'checklist_percent' => $total > 0 ? (int) round(($done / $total) * 100) : 100,
                'checklist_ready' => (bool) ($summary['completion_ready'] ?? false),
                'is_active' => in_array($v->voyage_status, VoyageWorkflowService::ACTIVE_STATUSES, true),
            ];
        })->values()->all();

        $activeVoyages = array_values(array_map(fn ($v) => [
            ...$v,
            'checklist_summary' => [
                'applicable_done' => $v['checklist_done'],
                'applicable_total' => $v['checklist_total'],
            ],
        ], array_filter($voyages, fn ($v) => $v['is_active'])));

        return [
            'stats' => [
                'requests_total' => $all->count(),
                'requests_pending' => $all->whereIn('status', ItemRequest::statusGroup(ItemRequest::STATUS_DIAJUKAN))->count(),
                'requests_approved' => $all->whereIn('status', ItemRequest::statusGroup(ItemRequest::STATUS_DISETUJUI))->count(),
                'requests_completed' => $all->whereIn('status', ItemRequest::statusGroup(ItemRequest::STATUS_SELESAI))->count(),
                'requests_rejected' => $all->whereIn('status', ItemRequest::statusGroup(ItemRequest::STATUS_DITOLAK))->count(),
                'voyages_total' => count($voyages),
                'voyages_active' => count($activeVoyages),
            ],
            'requests' => $recent,
            'voyages' => $voyages,
            'activeVoyages' => $activeVoyages,
            'activeVoyage' => $activeVoyages[0] ?? ($voyages[0] ?? null),
            'recentActivities' => AuditLog::with('user:id,name')
                ->where('entity_type', 'item_request')
                ->whereIn('entity_id', $all->pluck('id')->all())
                ->orderByDesc('timestamp')->orderByDesc('id')->limit(8)->get()
                ->map(fn (AuditLog $a) => [
                    'id' => $a->id,
                    'user_name' => $a->user?->name ?? 'Sistem',
                    'action' => $a->action,
                    'entity_type' => $a->entity_type,
                    'summary' => $a->change_summary,
                    'timestamp' => $a->timestamp?->toDateTimeString(),
                ])->values()->all(),
        ];
    }

    // =====================================================================
    // DEVELOPER — sistem, pengajuan akun/role, aktivitas developer
    // =====================================================================
    private function developer(): array
    {
        $system = SystemInfoService::summary();
        $pendingAccounts = AccountChangeRequest::with(['user:id,name,email', 'requester:id,name'])
            ->where('status', 'pending')->latest()->limit(6)->get()
            ->map(fn ($r) => [
                'id' => 'acc-'.$r->id,
                'kind' => 'Akun',
                'type_label' => $r->typeLabel(),
                'subject' => $r->user?->name ?? ($r->payload['name'] ?? $r->new_value ?? '-'),
                'detail' => $r->new_value ?? $r->user?->email ?? '-',
                'requester' => $r->requester?->name,
                'created_at' => $r->created_at?->toDateTimeString(),
            ]);
        $pendingRoles = RoleChangeRequest::with(['role:id,name', 'requester:id,name'])
            ->where('status', 'pending')->latest()->limit(6)->get()
            ->map(fn ($r) => [
                'id' => 'role-'.$r->id,
                'kind' => 'Role',
                'type_label' => 'Hak Akses Role',
                'subject' => $r->role?->name ?? '-',
                'detail' => count($r->permissions ?? []).' izin diusulkan',
                'requester' => $r->requester?->name,
                'created_at' => $r->created_at?->toDateTimeString(),
            ]);

        return [
            'stats' => [
                'users_total' => User::count(),
                'users_active' => User::where('is_active', '!=', false)->count(),
                'roles_total' => Role::count(),
                'pending_account_requests' => AccountChangeRequest::where('status', 'pending')->count(),
                'pending_role_requests' => RoleChangeRequest::where('status', 'pending')->count(),
                'audit_logs_total' => AuditLog::count(),
                'dev_logs_total' => DevActivityLog::count(),
                'batch_exports_total' => BatchExportLog::count(),
                'logins_today' => LoginHistory::whereDate('created_at', now()->toDateString())->count(),
            ],
            'pendingRequests' => $pendingAccounts->concat($pendingRoles)->sortByDesc('created_at')->take(8)->values()->all(),
            'devLogs' => DevActivityLog::with('user:id,name')->orderByDesc('id')->limit(8)->get()
                ->map(fn ($l) => [
                    'id' => $l->id, 'actor' => $l->user?->name ?? 'Sistem', 'action' => $l->action,
                    'entity_type' => $l->entity_type, 'summary' => $l->summary, 'timestamp' => $l->timestamp?->toDateTimeString(),
                ])->values()->all(),
            'batchExports' => BatchExportLog::with('user:id,name')->orderByDesc('created_at')->limit(5)->get()
                ->map(fn ($b) => [
                    'id' => $b->id, 'user_name' => $b->user?->name ?? 'Developer', 'type' => $b->type,
                    'format' => $b->format, 'item_count' => $b->item_count, 'file_name' => $b->file_name,
                    'created_at' => $b->created_at?->toDateTimeString(),
                ])->values()->all(),
            'system' => [
                'app' => $system['app'] ?? null,
                'environment' => $system['environment'] ?? null,
                'debug' => $system['debug'] ?? null,
                'php' => $system['php'] ?? null,
                'laravel' => $system['laravel'] ?? null,
                'database' => $system['database'] ?? null,
                'cache' => $system['cache'] ?? null,
                'queue' => $system['queue'] ?? null,
                'dev_mode' => $system['dev_mode'] ?? false,
                'storage_free' => $system['storage_free'] ?? null,
                'storage_used' => $system['storage_used'] ?? null,
                'server_time' => $system['server_time'] ?? null,
            ],
            'recentActivities' => $this->recentAudit([], 8),
        ];
    }
}
