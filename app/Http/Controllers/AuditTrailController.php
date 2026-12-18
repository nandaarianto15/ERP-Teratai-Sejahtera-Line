<?php

namespace App\Http\Controllers;

use App\Models\AccountChangeRequest;
use App\Models\Approval;
use App\Models\AuditLog;
use App\Models\BatchExportLog;
use App\Models\Document;
use App\Models\LoginHistory;
use App\Models\User;
use App\Models\Voyage;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class AuditTrailController extends Controller
{
    public function index(Request $request): Response
    {
        $this->authorize('menu.audit');

        $tab = $request->string('tab')->toString() ?: 'trail';
        if (! in_array($tab, ['trail', 'login', 'approvals', 'batch', 'accounts'], true)) {
            $tab = 'trail';
        }

        if ($tab !== 'trail') {
            return $this->tabIndex($request, $tab);
        }

        $query = AuditLog::with('user')->orderByDesc('timestamp')->orderByDesc('id');

        if ($userId = $request->integer('user_id')) {
            $query->where('user_id', $userId);
        }
        if ($action = $request->string('action')->toString()) {
            $query->where('action', $action);
        }
        if ($entity = $request->string('entity')->toString()) {
            $query->where('entity_type', $entity);
        }
        if ($from = $request->string('from')->toString()) {
            $query->whereDate('timestamp', '>=', $from);
        }
        if ($to = $request->string('to')->toString()) {
            $query->whereDate('timestamp', '<=', $to);
        }
        if ($search = $request->string('search')->toString()) {
            $query->where(fn ($q) => $q
                ->where('change_summary', 'like', "%{$search}%")
                ->orWhere('entity_type', 'like', "%{$search}%"));
        }

        return Inertia::render('AuditTrail/Index', [
            'tab' => $tab,
            'logs' => $query->paginate(30)->withQueryString()->through(fn ($a) => [
                'id' => $a->id,
                'user_name' => $a->user?->name ?? 'Sistem',
                'action' => $a->action,
                'entity_type' => $a->entity_type,
                'entity_id' => $a->entity_id,
                'change_summary' => $a->change_summary,
                'reason' => $a->reason,
                'before' => $a->before,
                'after' => $a->after,
                'ip_address' => $a->ip_address,
                'timestamp' => $a->timestamp,
            ]),
            'filters' => $request->only(['user_id', 'action', 'entity', 'from', 'to', 'search']),
            'users' => User::whereDoesntHave('roles', fn ($q) => $q->where('slug', 'developer'))
                ->orderBy('name')->get(['id', 'name']),
            'actions' => AuditLog::selectRaw('DISTINCT action')->orderBy('action')->pluck('action'),
            'entities' => AuditLog::selectRaw('DISTINCT entity_type')->orderBy('entity_type')->pluck('entity_type'),
            'loginHistories' => null,
            'approvalHistories' => null,
            'batchExports' => null,
            'accountChanges' => null,
            'counts' => [
                'trail' => AuditLog::count(),
                'login' => LoginHistory::count(),
                'approvals' => Approval::count(),
                'batch' => BatchExportLog::count(),
                'accounts' => AccountChangeRequest::count(),
            ],
        ]);
    }

    private function tabIndex(Request $request, string $tab): Response
    {
        $data = match ($tab) {
            'login' => [
                'loginHistories' => LoginHistory::with('user:id,name')
                    ->orderByDesc('created_at')->orderByDesc('id')
                    ->paginate(30)->withQueryString()->through(fn ($h) => [
                        'id' => $h->id,
                        'user_name' => $h->user?->name ?? '-',
                        'email' => $h->email,
                        'event' => $h->event,
                        'ip_address' => $h->ip_address,
                        'user_agent' => $h->user_agent,
                        'created_at' => $h->created_at?->toDateTimeString(),
                    ]),
            ],
            'approvals' => [
                'approvalHistories' => Approval::with('approver')
                    ->orderByDesc('decision_timestamp')->orderByDesc('id')
                    ->paginate(30)->withQueryString()->through(fn ($a) => [
                        'id' => $a->id,
                        'type' => $a->approvable_type,
                        'reference' => $a->approvable_type === 'voyage'
                            ? (Voyage::find($a->approvable_id)?->voyage_code ?? '#'.$a->approvable_id)
                            : (Document::find($a->approvable_id)?->document_name ?? '#'.$a->approvable_id),
                        'link' => $a->approvable_type === 'voyage' ? '/perjalanan/'.$a->approvable_id : '/dokumen/'.$a->approvable_id,
                        'scope' => $a->approval_scope,
                        'status' => $a->approval_status,
                        'approver' => $a->approver?->name,
                        'comments' => $a->comments,
                        'decision_timestamp' => $a->decision_timestamp?->toDateTimeString(),
                    ]),
            ],
            'batch' => [
                'batchExports' => BatchExportLog::with('user:id,name')
                    ->orderByDesc('created_at')->orderByDesc('id')
                    ->paginate(30)->withQueryString()->through(fn ($b) => [
                        'id' => $b->id,
                        'user_name' => $b->user?->name ?? 'Developer',
                        'type' => $b->type,
                        'format' => $b->format,
                        'params' => $b->params,
                        'item_count' => $b->item_count,
                        'file_name' => $b->file_name,
                        'ip_address' => $b->ip_address,
                        'created_at' => $b->created_at?->toDateTimeString(),
                    ]),
            ],
            'accounts' => [
                'accountChanges' => AccountChangeRequest::with(['user:id,name,email', 'requester:id,name', 'reviewer:id,name'])
                    ->latest()->paginate(30)->withQueryString()->through(fn ($r) => [
                        'id' => $r->id,
                        'user_name' => $r->user?->name ?? ($r->payload['name'] ?? '-'),
                        'user_email' => $r->user?->email ?? ($r->payload['email'] ?? '-'),
                        'type_label' => $r->typeLabel(),
                        'old_value' => $r->old_value,
                        'new_value' => $r->new_value,
                        'reason' => $r->reason,
                        'status' => $r->status,
                        'requested_by' => $r->requester?->name,
                        'reviewed_by' => $r->reviewer?->name,
                        'reviewed_at' => $r->reviewed_at?->toDateTimeString(),
                        'review_notes' => $r->review_notes,
                        'created_at' => $r->created_at?->toDateTimeString(),
                    ]),
            ],
        };

        return Inertia::render('AuditTrail/Index', [
            'tab' => $tab,
            'logs' => null,
            'filters' => [],
            'users' => [],
            'actions' => [],
            'entities' => [],
            'loginHistories' => null,
            'approvalHistories' => null,
            'batchExports' => null,
            'accountChanges' => null,
            'counts' => [
                'trail' => AuditLog::count(),
                'login' => LoginHistory::count(),
                'approvals' => Approval::count(),
                'batch' => BatchExportLog::count(),
                'accounts' => AccountChangeRequest::count(),
            ],
            ...$data,
        ]);
    }
}
