<?php

namespace App\Http\Controllers;

use App\Enums\ApprovalStatus;
use App\Enums\ChecklistCompletion;
use App\Enums\ExternalApprovalStatus;
use App\Enums\VoyageStatus;
use App\Models\CrewAssignment;
use App\Models\Customer;
use App\Models\Document;
use App\Models\Vessel;
use App\Models\VesselRelationship;
use App\Models\Voyage;
use App\Models\VoyageCargo;
use App\Services\AuditService;
use App\Services\DocumentCompletenessService;
use App\Services\VoyageWorkflowService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;
use InvalidArgumentException;
use Inertia\Inertia;
use Inertia\Response;

class VoyageController extends Controller
{
    public function __construct(private VoyageWorkflowService $workflow) {}

    public function index(Request $request): Response
    {
        $this->authorize('viewAny', Voyage::class);

        $group = $request->string('group')->toString() ?: 'semua';
        $user = $request->user();
        $isKaptenOnly = (bool) $user?->isKaptenOnly();

        $baseQuery = fn () => Voyage::query()->when($isKaptenOnly, fn ($q) => $q->visibleToKapten($user));
        $query = $baseQuery()->with(['vessel', 'kapten'])->orderByDesc('planned_departure');

        match ($group) {
            'aktif' => $query->whereIn('voyage_status', VoyageWorkflowService::ACTIVE_STATUSES),
            'pending_review' => $query->whereIn('voyage_status', VoyageWorkflowService::DOCUMENT_STATUSES),
            'completed' => $query->where('voyage_status', VoyageStatus::Completed->value),
            'cancelled' => $query->where('voyage_status', VoyageStatus::Cancelled->value),
            default => null,
        };

        if ($status = $request->string('status')->toString()) {
            $query->where('voyage_status', $status);
        }
        if ($vesselId = $request->integer('vessel_id')) {
            $query->where('vessel_id', $vesselId);
        }
        if ($search = $request->string('search')->toString()) {
            $query->where(fn ($q) => $q
                ->where('voyage_code', 'like', "%{$search}%")
                ->orWhere('origin', 'like', "%{$search}%")
                ->orWhere('destination', 'like', "%{$search}%"));
        }

        $vesselsQuery = Vessel::orderBy('vessel_name');
        if ($isKaptenOnly) {
            // Kapal yang boleh dipilih kapten: kapal penugasan awak aktif + kapal utama
            // perjalanan yang secara eksplisit ditugaskan kepadanya (kapten_id).
            $vesselIds = CrewAssignment::query()
                ->whereIn('crew_id', $user->kaptenCrewIds())
                ->where('status', 'aktif')
                ->pluck('vessel_id')
                ->merge($baseQuery()->pluck('vessel_id'))
                ->map(fn ($id) => (int) $id)
                ->unique()
                ->values()
                ->all();
            $vesselsQuery->whereIn('id', $vesselIds === [] ? [-1] : $vesselIds);
        }

        return Inertia::render('Voyages/Index', [
            'voyages' => $query->limit(100)->get()->map(fn ($v) => $this->mapVoyage($v)),
            'group' => $group,
            'filters' => $request->only(['status', 'vessel_id', 'search']),
            'vessels' => $vesselsQuery->get(['id', 'vessel_name', 'vessel_type', 'vessel_type_custom']),
            'statusCounts' => [
                'aktif' => $baseQuery()->whereIn('voyage_status', VoyageWorkflowService::ACTIVE_STATUSES)->count(),
                'pending_review' => $baseQuery()->whereIn('voyage_status', VoyageWorkflowService::DOCUMENT_STATUSES)->count(),
                'completed' => $baseQuery()->where('voyage_status', VoyageStatus::Completed->value)->count(),
                'cancelled' => $baseQuery()->where('voyage_status', VoyageStatus::Cancelled->value)->count(),
            ],
            'statusOptions' => $this->workflow->statusOptions(),
            'canCreate' => $user?->can('create', Voyage::class),
            'isKapten' => $isKaptenOnly,
            'isKaptenOnly' => $isKaptenOnly,
        ]);
    }

    public function create(): Response
    {
        $this->authorize('create', Voyage::class);

        return Inertia::render('Voyages/Create', [
            'vessels' => $this->vesselsForVoyageForm(),
            'customers' => Customer::orderBy('name')->get(['id', 'name']),
            'kaptenList' => $this->kaptenList(),
        ]);
    }

    /**
     * Daftar akun ber-role kapten untuk penugasan kapten pada formulir perjalanan.
     *
     * @return \Illuminate\Support\Collection<int, array{id:int,name:string}>
     */
    private function kaptenList()
    {
        return \App\Models\User::whereHas('roles', fn ($q) => $q->where('slug', 'kapten'))
            ->orderBy('name')
            ->get(['id', 'name'])
            ->map(fn ($u) => ['id' => $u->id, 'name' => $u->name])
            ->values();
    }

    /**
     * @return \Illuminate\Support\Collection<int, array<string, mixed>>
     */
    private function vesselsForVoyageForm(?int $ignoreVoyageId = null)
    {
        $vessels = Vessel::orderBy('vessel_name')
            ->get(['id', 'vessel_name', 'vessel_type', 'vessel_type_custom', 'navigation_type']);
        $conflicts = $this->workflow->activeVoyageConflicts($vessels->pluck('id')->all(), $ignoreVoyageId);

        return $vessels->map(function (Vessel $vessel) use ($conflicts) {
            $conflict = $conflicts->first(fn (Voyage $voyage) => (int) $voyage->vessel_id === (int) $vessel->id
                || $voyage->relationships->contains(fn ($relationship) => (int) $relationship->tugboat_id === (int) $vessel->id
                    || (int) $relationship->barge_id === (int) $vessel->id));

            return [
                ...$vessel->only(['id', 'vessel_name', 'vessel_type', 'vessel_type_custom', 'navigation_type']),
                'active_voyage' => $conflict ? [
                    'id' => $conflict->id,
                    'voyage_code' => $conflict->voyage_code,
                    'voyage_status' => $conflict->voyage_status,
                    'status_label' => VoyageWorkflowService::statusLabel($conflict->voyage_status),
                    'origin' => $conflict->origin,
                    'destination' => $conflict->destination,
                ] : null,
            ];
        });
    }

    /**
     * @param  array<int, int|string|null>  $vesselIds
     */
    private function assertVesselsAvailableForVoyage(array $vesselIds, ?int $ignoreVoyageId = null): void
    {
        $ids = array_values(array_unique(array_filter(array_map('intval', $vesselIds))));
        $conflicts = $this->workflow->activeVoyageConflicts($ids, $ignoreVoyageId);
        if ($conflicts->isEmpty()) {
            return;
        }

        $vesselNames = Vessel::whereIn('id', $ids)->pluck('vessel_name', 'id');
        $lines = [];
        foreach ($conflicts as $conflict) {
            $relatedIds = collect([$conflict->vessel_id])
                ->merge($conflict->relationships->flatMap(fn ($relationship) => [$relationship->tugboat_id, $relationship->barge_id]))
                ->filter()
                ->unique();
            $names = collect($ids)
                ->filter(fn ($id) => $relatedIds->contains($id))
                ->map(fn ($id) => $vesselNames[$id] ?? 'Kapal')
                ->unique()
                ->implode(', ');
            $lines[] = "{$names} masih digunakan dalam voyage {$conflict->voyage_code} (status: "
                .VoyageWorkflowService::statusLabel($conflict->voyage_status).').';
        }

        throw ValidationException::withMessages([
            'vessel_id' => implode(' ', $lines).' Selesaikan atau batalkan voyage tersebut terlebih dahulu sebelum assign kapal ke voyage baru.',
        ]);
    }

    public function store(Request $request)
    {
        $this->authorize('create', Voyage::class);

        $this->normalizeCurrencyInputs($request, ['freight_rate', 'demurrage_per_day']);

        $data = $request->validate([
            'vessel_id' => ['required', 'exists:vessels,id'],
            'activity_type' => ['required', 'string', 'max:60'],
            'tugboat_id' => ['nullable', 'exists:vessels,id'],
            'barge_id' => ['nullable', 'exists:vessels,id'],
            'route_type' => ['required', 'in:laut,sungai,kombinasi'],
            'origin' => ['required', 'string', 'max:120'],
            'destination' => ['required', 'string', 'max:120'],
            'planned_departure' => ['required', 'date'],
            'estimated_arrival' => ['nullable', 'date'],
            'customer_id' => ['nullable', 'exists:customers,id'],
            'contract_no' => ['nullable', 'string', 'max:80'],
            'person_in_charge' => ['required', 'string', 'max:120'],
            'kapten_id' => ['nullable', 'exists:users,id'],
            'notes' => ['nullable', 'string', 'max:2000'],
            'commodity_type' => ['nullable', 'string', 'max:60'],
            'commodity_is_custom' => ['nullable', 'boolean'],
            'weight_ton' => ['nullable', 'numeric', 'min:0'],
            'capacity' => ['nullable', 'integer', 'min:0'],
            'tickets_sold' => ['nullable', 'integer', 'min:0'],
            // Charter SPAL (B3)
            'spal_number' => ['nullable', 'string', 'max:80'],
            'spal_date' => ['nullable', 'date'],
            'payment_terms' => ['nullable', 'in:dp_50_50,dp_100,custom'],
            'payment_terms_note' => ['required_if:payment_terms,custom', 'nullable', 'string', 'max:240'],
            'freight_rate' => ['nullable', 'numeric', 'min:0'],
            'freight_unit' => ['nullable', 'in:MT,lumpsum'],
            'laytime_days' => ['nullable', 'integer', 'min:1'],
            'demurrage_per_day' => ['nullable', 'numeric', 'min:0'],
            'jetty_loading' => ['nullable', 'string', 'max:160'],
            'jetty_discharge' => ['nullable', 'string', 'max:160'],
            'shipper' => ['nullable', 'string', 'max:160'],
            'consignee' => ['nullable', 'string', 'max:160'],
        ]);
        $data = $this->normalizeCustomCommodity($data);
        $this->assertVesselsAvailableForVoyage([
            $data['vessel_id'],
            $data['tugboat_id'] ?? null,
            $data['barge_id'] ?? null,
        ]);

        $voyage = DB::transaction(function () use ($data) {
            $vessel = Vessel::findOrFail($data['vessel_id']);
            $isPassenger = $vessel->vessel_type === 'kapal_penumpang';
            $relationshipIds = $this->resolveVesselRelationshipIds($data, $vessel);
            $externalStatus = $isPassenger
                ? ExternalApprovalStatus::TidakDiperlukan->value
                : ExternalApprovalStatus::Menunggu->value;

            // Nomor SPAL otomatis utk charter (bila tidak diisi manual)
            $spalNumber = $data['spal_number'] ?? null;
            if (! $isPassenger && ! $spalNumber) {
                $penyewaCode = ($data['customer_id'] ?? null)
                    ? strtoupper(substr((string) Customer::find($data['customer_id'])?->name, 0, 3))
                    : 'STD';
                $kapalCode = strtoupper(substr(preg_replace('/[^A-Za-z0-9]/', '', $vessel->vessel_name), -2));
                $numbered = app(\App\Services\NumberingService::class)->next('SPAL', [
                    '{kode_penyewa}' => $penyewaCode,
                    '{kode_kapal}' => $kapalCode,
                ]);
                $spalNumber = $numbered['number'];
            }

            $voyage = Voyage::create([
                'voyage_code' => $this->nextCode(),
                'vessel_id' => $data['vessel_id'],
                'route_type' => $data['route_type'],
                'origin' => $data['origin'],
                'destination' => $data['destination'],
                'planned_departure' => $data['planned_departure'],
                'estimated_arrival' => $data['estimated_arrival'] ?? null,
                'voyage_status' => VoyageStatus::Planned->value,
                'standby_duration_minutes' => null,
                'activity_type' => $data['activity_type'],
                'person_in_charge' => $data['person_in_charge'],
                'kapten_id' => $data['kapten_id'] ?? null,
                'customer_id' => $data['customer_id'] ?? null,
                'contract_no' => $data['contract_no'] ?? null,
                'external_approval_status' => $externalStatus,
                'notes' => $data['notes'] ?? null,
                'capacity' => $data['capacity'] ?? null,
                'tickets_sold' => $data['tickets_sold'] ?? null,
                // Charter fields
                'spal_number' => $spalNumber,
                'spal_date' => $data['spal_date'] ?? ($isPassenger ? null : now()->toDateString()),
                'payment_terms' => $data['payment_terms'] ?? ($isPassenger ? null : 'dp_50_50'),
                'payment_terms_note' => $data['payment_terms_note'] ?? null,
                'freight_rate' => $data['freight_rate'] ?? null,
                'freight_unit' => $data['freight_unit'] ?? 'MT',
                'laytime_days' => $data['laytime_days'] ?? null,
                'demurrage_per_day' => $data['demurrage_per_day'] ?? null,
                'jetty_loading' => $data['jetty_loading'] ?? null,
                'jetty_discharge' => $data['jetty_discharge'] ?? null,
                'shipper' => $data['shipper'] ?? null,
                'consignee' => $data['consignee'] ?? null,
                'charter_stage' => $isPassenger ? null : 'si',
            ]);

            if (! $isPassenger && $relationshipIds['tugboat_id'] && $relationshipIds['barge_id']) {
                VesselRelationship::create([
                    'voyage_id' => $voyage->id,
                    ...$relationshipIds,
                ]);
            }

            if (! $isPassenger && ($data['commodity_type'] ?? null)) {
                VoyageCargo::create([
                    'voyage_id' => $voyage->id,
                    'commodity_type' => $data['commodity_type'],
                    'weight_ton' => $data['weight_ton'] ?? null,
                    'origin' => $data['origin'],
                    'destination' => $data['destination'],
                ]);
            }

            $this->workflow->recordEvent($voyage, \App\Enums\VoyageEventType::Created, 'Perjalanan dibuat oleh '.$data['person_in_charge']);
            $this->workflow->buildChecklist($voyage);

            return $voyage;
        });

        AuditService::log('created', 'voyage', $voyage->id, null, $data, "Perjalanan baru: {$voyage->voyage_code}");

        return redirect()->route('voyages.show', $voyage)->with('success', "Perjalanan {$voyage->voyage_code} dibuat dengan checklist otomatis.");
    }

    public function show(Voyage $voyage): Response
    {
        $this->authorize('view', $voyage);

        $voyage->load([
            'vessel', 'cargo', 'customer', 'kapten', 'relationships.tugboat', 'relationships.barge',
            'checklists.requirement', 'events', 'invoices', 'bills', 'documents',
        ]);

        $this->workflow->refreshChecklistCompletion($voyage);
        $voyage->load('checklists.requirement');
        $voyage->load('documents');

        $user = auth()->user();
        $isKaptenOnly = (bool) $user?->isKaptenOnly();
        $canEdit = (bool) $user?->can('update', $voyage);
        $canReport = (bool) $user?->can('report', $voyage);
        $canManageChecklist = (bool) $user?->can('manageChecklist', $voyage);
        $voyageVesselIds = collect([$voyage->vessel_id])
            ->merge($voyage->relationships->flatMap(fn ($r) => [$r->tugboat_id, $r->barge_id]))
            ->filter()
            ->map(fn ($id) => (int) $id)
            ->unique()
            ->values()
            ->all();
        $linkedDocCodes = $voyage->documents->pluck('requirement_code')->filter()->unique()->values()->all();

        $completeness = app(DocumentCompletenessService::class)->forVoyage($voyage);

        return Inertia::render('Voyages/Show', [
            'voyage' => [
                'id' => $voyage->id,
                'voyage_code' => $voyage->voyage_code,
                'vessel_id' => $voyage->vessel_id,
                'vessel_name' => $voyage->vessel?->vessel_name,
                'vessel_type' => $voyage->vessel?->vessel_type,
                'route_type' => $voyage->route_type,
                'origin' => $voyage->origin,
                'destination' => $voyage->destination,
                'planned_departure' => $voyage->planned_departure?->toDateTimeString(),
                'estimated_arrival' => $voyage->estimated_arrival?->toDateTimeString(),
                'actual_departure' => $voyage->actual_departure?->toDateTimeString(),
                'actual_arrival' => $voyage->actual_arrival?->toDateTimeString(),
                'voyage_status' => $voyage->voyage_status,
                'status_label' => VoyageWorkflowService::statusLabel($voyage->voyage_status),
                'standby_duration_minutes' => $voyage->standby_duration_minutes,
                'vessel_filling_duration_minutes' => $voyage->vessel_filling_duration_minutes,
                'vessel_filling_started_at' => $voyage->vessel_filling_started_at?->toDateTimeString(),
                'checklist_summary' => $this->workflow->checklistSummary($voyage),
                'vessel_last_lat' => $voyage->vessel?->last_lat,
                'vessel_last_lng' => $voyage->vessel?->last_lng,
                'vessel_last_position_at' => $voyage->vessel?->last_position_at?->toDateTimeString(),
                'vessel_fuel_baseline_lph' => $voyage->vessel?->fuel_baseline_lph,
                'spal_number' => $voyage->spal_number,
                'spal_date' => $voyage->spal_date?->toDateString(),
                'payment_terms' => $voyage->payment_terms ?? '',
                'payment_terms_note' => $voyage->payment_terms_note ?? '',
                'freight_rate' => (string) ($voyage->freight_rate ?? ''),
                'freight_unit' => $voyage->freight_unit ?? 'MT',
                'laytime_days' => (string) ($voyage->laytime_days ?? ''),
                'demurrage_per_day' => (string) ($voyage->demurrage_per_day ?? ''),
                'jetty_loading' => $voyage->jetty_loading ?? '',
                'jetty_discharge' => $voyage->jetty_discharge ?? '',
                'shipper' => $voyage->shipper ?? '',
                'consignee' => $voyage->consignee ?? '',
                'activity_type' => $voyage->activity_type,
                'person_in_charge' => $voyage->person_in_charge,
                'kapten_id' => $voyage->kapten_id,
                'kapten_name' => $voyage->kapten?->name,
                'is_kapten_assigned' => (bool) $user?->isKaptenOnly() && $voyage->isAssignedToKapten($user),
                'customer_name' => $voyage->customer?->name,
                'contract_no' => $voyage->contract_no,
                'external_approval_status' => $voyage->external_approval_status,
                'has_external_evidence' => (bool) $voyage->external_approval_evidence,
                'notes' => $voyage->notes,
                'capacity' => $voyage->capacity,
                'tickets_sold' => $voyage->tickets_sold,
                'boarded' => $voyage->boarded,
                'landed' => $voyage->landed,
                'cancelled' => $voyage->cancelled,
                'spal_number' => $voyage->spal_number,
                'spal_date' => $voyage->spal_date?->toDateString(),
                'payment_terms' => $voyage->payment_terms,
                'payment_terms_note' => $voyage->payment_terms_note,
                'freight_rate' => $voyage->freight_rate,
                'freight_unit' => $voyage->freight_unit,
                'laytime_days' => $voyage->laytime_days,
                'demurrage_per_day' => $voyage->demurrage_per_day,
                'jetty_loading' => $voyage->jetty_loading,
                'jetty_discharge' => $voyage->jetty_discharge,
                'shipper' => $voyage->shipper,
                'consignee' => $voyage->consignee,
                'dsr_mt' => $voyage->dsr_mt,
                'dsr_date' => $voyage->dsr_date?->toDateString(),
                'charter_stage' => $voyage->charter_stage,
                'allowed_transitions' => $this->workflow->nextStatusCodes($voyage),
                'transition_guidance' => collect($this->workflow->guidanceTargets($voyage))
                    ->mapWithKeys(fn ($target) => [
                        $target => [
                            'label' => VoyageWorkflowService::statusLabel($target),
                            'blockers' => $this->workflow->blockersFor($voyage, $target),
                            'is_backward' => VoyageWorkflowService::isBackwardTransition($voyage->voyage_status, $target),
                            'requires_standby' => $target === 'standby_bbm',
                            'requires_location' => $target === 'standby_bbm',
                            'requires_vessel_filling' => $target === 'filling_vessel',
                            'requires_checklist' => in_array($target, ['ready_for_departure', 'completed'], true),
                            'allows_reporting' => in_array($target, VoyageWorkflowService::REPORTING_STATUSES, true)
                                || in_array($voyage->voyage_status, VoyageWorkflowService::REPORTING_STATUSES, true),
                            'preparation_checklist' => $this->workflow->preparationChecklist($voyage, $target),
                        ],
                    ])->all(),
                'status_options' => $this->workflow->statusOptions(),
            ],
            'fuelLogs' => $voyage->fuelLogs()->with('creator')->orderByDesc('trip_date')->orderByDesc('id')->get()->map(fn ($fl) => [
                'id' => $fl->id,
                'trip_date' => $fl->trip_date?->toDateString(),
                'route' => $fl->route,
                'cargo_type' => $fl->cargo_type,
                'liters' => $fl->liters,
                'cost' => $fl->cost,
                'duration_hours' => $fl->duration_hours,
                'distance_nm' => $fl->distance_nm,
                'lph' => $fl->duration_hours > 0 ? round($fl->liters / $fl->duration_hours, 2) : 0,
                'baseline_lph' => $fl->baseline_lph_snapshot,
                'weather_condition' => $fl->weather_condition,
                'speed_knots' => $fl->speed_knots,
                'delay_hours' => $fl->delay_hours,
                'analysis_status' => $fl->analysis_status,
                'analysis_diff_pct' => $fl->analysis_diff_pct,
                'explanation_note' => $fl->explanation_note,
                'created_at' => $fl->created_at?->toDateTimeString(),
                'created_by_name' => $fl->creator?->name,
            ]),
            'demurrage' => $this->calculateDemurrageFacts($voyage),
            'agency' => $voyage->agencyAppointments()->orderByDesc('id')->get()->map(fn ($ag) => [
                'id' => $ag->id,
                'letter_no' => $ag->letter_no,
                'letter_date' => $ag->letter_date?->toDateString(),
                'port_type' => $ag->port_type,
                'port_name' => $ag->port_name,
                'agent_name' => $ag->agent_name,
                'agent_address' => $ag->agent_address,
                'captain_name' => $ag->captain_name,
                'captain_phone' => $ag->captain_phone,
                'grt' => $ag->grt,
            ]),
            'relationships' => $voyage->relationships->map(fn ($r) => [
                'tugboat_name' => $r->tugboat?->vessel_name,
                'barge_name' => $r->barge?->vessel_name,
            ]),
            'cargo' => $voyage->cargo,
            'checklists' => $voyage->checklists->map(function ($c) use ($voyage, $linkedDocCodes) {
                $requiresEvidence = $this->workflow->requiresEvidence($c->requirement?->code);
                $evidenceExt = filled($c->evidence_path)
                    ? strtolower((string) pathinfo($c->evidence_path, PATHINFO_EXTENSION))
                    : null;
                $evidenceIsPdf = $evidenceExt === 'pdf';

                return [
                    'id' => $c->id,
                    'code' => $c->requirement?->code,
                    'name' => $c->requirement?->name,
                    'group_code' => $c->requirement?->group_code,
                    'applicability' => $c->applicability,
                    'completion_status' => $c->completion_status,
                    'notes' => $c->notes,
                    'requires_evidence' => $requiresEvidence,
                    'has_evidence' => filled($c->evidence_path),
                    'evidence_url' => filled($c->evidence_path)
                        ? route('voyages.checklist.evidence.show', ['voyage' => $voyage->id, 'item' => $c->id])
                        : null,
                    'evidence_type' => filled($c->evidence_path) ? ($evidenceIsPdf ? 'pdf' : 'image') : null,
                    'evidence_is_pdf' => $evidenceIsPdf,
                    'evidence_original_name' => $c->evidence_original_name,
                    'evidence_source' => $c->evidence_source,
                    'evidence_lat' => $c->evidence_lat,
                    'evidence_lng' => $c->evidence_lng,
                    'evidence_captured_at' => $c->evidence_captured_at?->toDateTimeString(),
                    'has_linked_document' => $c->requirement?->code
                        ? in_array($c->requirement->code, $linkedDocCodes, true)
                        : false,
                ];
            }),
            'crew' => CrewAssignment::with(['crew', 'vessel'])
                ->where('status', 'aktif')
                ->whereIn('vessel_id', $voyageVesselIds === [] ? [-1] : $voyageVesselIds)
                ->orderBy('vessel_id')
                ->orderBy('id')
                ->get()
                ->filter(fn ($assignment) => $assignment->crew !== null)
                ->map(fn ($assignment) => [
                    'id' => $assignment->id,
                    'crew_id' => $assignment->crew_id,
                    'name' => $assignment->crew?->name,
                    'role' => $assignment->role,
                    'rank' => $assignment->crew?->rank,
                    'vessel_id' => $assignment->vessel_id,
                    'vessel_name' => $assignment->vessel?->vessel_name,
                    'start_date' => $assignment->start_date?->toDateString(),
                ])
                ->values(),
            'completeness' => $completeness,
                        'linkableDocuments' => \App\Models\Document::where('is_archived', false)
                ->where('verification_status', '!=', 'rejected')
                ->where(function ($q) use ($voyage) {
                    $q->where(function ($qq) use ($voyage) {
                        $qq->where('owner_type', 'vessel')->where('owner_id', $voyage->vessel_id);
                    })->orWhere('owner_type', 'company');
                })
                ->whereDoesntHave('voyages', fn ($vq) => $vq->where('voyages.id', $voyage->id))
                ->orderByDesc('created_at')->orderByDesc('id')->limit(100)
                ->get()
                ->map(fn ($d) => [
                    'id' => $d->id,
                    'document_name' => $d->document_name,
                    'requirement_code' => $d->requirement_code,
                    'owner_name' => $d->ownerName(),
                    'group_code' => $d->category?->group_code,
                ]),
            'documents' => $voyage->documents()->with(['category', 'versions'])->orderByDesc('documents.created_at')->orderByDesc('documents.id')->get()->map(function ($d) {
                $meta = app(\App\Services\DocumentFileService::class)->metadata($d);

                return [
                    'id' => $d->id,
                    'document_name' => $d->document_name,
                    'document_number' => $d->document_number,
                    'requirement_code' => $d->requirement_code,
                    'verification_status' => $d->verification_status,
                    'group_code' => $d->category?->group_code,
                    'category_name' => $d->category?->name,
                    'owner_name' => $d->ownerName(),
                    'source_type' => $d->source_type,
                    'issue_date' => $d->issue_date?->toDateString(),
                    ...$meta,
                ];
            }),
            'events' => $voyage->events->map(fn ($e) => [
                'id' => $e->id,
                'event_type' => $e->event_type,
                'occurred_at' => $e->occurred_at,
                'user_name' => $e->user?->name ?? ($e->payload['user_name'] ?? null),
                'source' => $e->source,
                'description' => $e->description,
                'payload' => $e->payload,
                'from_status' => $e->payload['from'] ?? null,
                'to_status' => $e->payload['to'] ?? null,
                'from_label' => $e->payload['from_label'] ?? null,
                'to_label' => $e->payload['to_label'] ?? null,
                'reason' => $e->payload['reason'] ?? null,
                'is_backward' => (bool) ($e->payload['is_backward'] ?? false),
            ]),
            'approvals' => $voyage->approvals()->with('approver')->orderByDesc('decision_timestamp')->get()->map(fn ($a) => [
                'id' => $a->id,
                'scope' => $a->approval_scope,
                'status' => $a->approval_status,
                'approver_name' => $a->approver?->name,
                'comments' => $a->comments,
                'decision_timestamp' => $a->decision_timestamp,
            ]),
            'expenses' => [
                'bills' => $voyage->bills->map(fn ($b) => [
                    'id' => $b->id, 'number' => $b->number, 'category' => $b->category,
                    'total' => $b->total, 'status' => $b->status, 'issue_date' => $b->issue_date,
                ]),
                'total' => (float) $voyage->bills()->sum('total'),
            ],
            'charterInvoices' => $voyage->invoices()->orderBy('id')->get()->map(fn ($i) => [
                'id' => $i->id,
                'number' => $i->number,
                'invoice_kind' => $i->invoice_kind,
                'status' => $i->status,
                'total' => $i->total,
                'paid_amount' => $i->paid_amount,
                'fp_number' => $i->fp_number,
            ]),
            'actions' => [
                // can_update: aksi progres/checklist (termasuk kapten pada perjalanan yang ditugaskan).
                // can_edit: edit data penuh perjalanan (tidak pernah untuk kapten murni).
                'can_update' => $canEdit || ($isKaptenOnly && ($canReport || $canManageChecklist)),
                'can_edit' => $canEdit && ! $isKaptenOnly,
                'is_kapten_only' => $isKaptenOnly,
                'can_report' => $canReport,
                'can_manage_checklist' => $canManageChecklist,
                'can_transition' => $user && ($canReport || $user->can('approve', $voyage)),
                'can_approve' => $user?->can('approve', $voyage)
                    && in_array($voyage->voyage_status, VoyageWorkflowService::DOCUMENT_STATUSES, true)
                    && ! $voyage->approvals()
                        ->where('approval_scope', 'internal')
                        ->where('approval_status', ApprovalStatus::Approved->value)
                        ->exists(),
                'can_confirm_external' => $canEdit
                    && ! $isKaptenOnly
                    && $voyage->voyage_status === 'document_voyage'
                    && $voyage->external_approval_status !== 'terkonfirmasi',
            ],
        ]);
    }

    public function updateStatus(Request $request, Voyage $voyage)
    {
        $user = $request->user();
        abort_unless(
            $user && ($user->can('report', $voyage) || $user->can('approve', $voyage)),
            403,
        );

        $data = $request->validate([
            'to' => ['required', 'string', 'max:80'],
            'custom_status' => ['nullable', 'string', 'max:80'],
            'note' => ['nullable', 'string', 'max:1000'],
            'standby_duration_minutes' => ['nullable', 'integer', 'min:1', 'max:10080'],
            'vessel_filling_duration_minutes' => ['nullable', 'integer', 'min:1', 'max:10080'],
            'lat' => ['nullable', 'numeric', 'between:-90,90'],
            'lng' => ['nullable', 'numeric', 'between:-180,180'],
        ], [
            'vessel_filling_duration_minutes.min' => 'Durasi pengisian vessel minimal 1 menit.',
            'vessel_filling_duration_minutes.integer' => 'Durasi pengisian vessel harus berupa angka bulat (menit).',
        ]);

        $from = $voyage->voyage_status;
        $note = trim((string) ($data['note'] ?? ''));
        $isBackward = false;
        try {
            if ($data['to'] === '__custom__') {
                $customLabel = trim((string) ($data['custom_status'] ?? ''));
                if ($customLabel === '') {
                    throw ValidationException::withMessages(['custom_status' => 'Nama status kustom wajib diisi.']);
                }
                $to = $this->workflow->findOrCreateCustomStatus($customLabel);
            } else {
                $to = $data['to'];
            }

            $extra = [
                'standby_duration_minutes' => $data['standby_duration_minutes'] ?? null,
                'vessel_filling_duration_minutes' => $data['vessel_filling_duration_minutes'] ?? null,
                'lat' => $data['lat'] ?? null,
                'lng' => $data['lng'] ?? null,
                'report_note' => $note,
            ];

            if ($to === 'standby_bbm') {
                $missing = [];
                if (empty($data['standby_duration_minutes'])) {
                    $missing['standby_duration_minutes'] = 'Durasi standby wajib diisi (menit).';
                }
                if (! isset($data['lat']) || $data['lat'] === '' || ! isset($data['lng']) || $data['lng'] === '') {
                    $missing['lat'] = 'Titik lokasi (latitude & longitude) wajib diisi saat standby di area pengisian BBM.';
                }
                if ($missing) {
                    throw ValidationException::withMessages($missing);
                }
            }

            if ($to === $from) {
                $lat = isset($data['lat']) && $data['lat'] !== '' && $data['lat'] !== null ? (float) $data['lat'] : null;
                $lng = isset($data['lng']) && $data['lng'] !== '' && $data['lng'] !== null ? (float) $data['lng'] : null;
                $this->workflow->reportProgress($voyage, $note, $lat, $lng);
                AuditService::log('voyage_reported', 'voyage', $voyage->id, null, ['note' => $note, 'lat' => $lat, 'lng' => $lng], "Reporting perjalanan {$voyage->voyage_code}");

                return back()->with('success', 'Laporan & titik lokasi perjalanan diperbarui.');
            }

            if ($to === 'filling_vessel' && empty($data['vessel_filling_duration_minutes'])) {
                throw ValidationException::withMessages([
                    'vessel_filling_duration_minutes' => 'Durasi pengisian vessel wajib diisi (minimal 1 menit).',
                ]);
            }

            $isBackward = VoyageWorkflowService::isBackwardTransition($from, $to);
            if ($isBackward && $note === '') {
                $message = 'Alasan perubahan wajib diisi jika status dimundurkan.';

                return back()->withErrors(['to' => $message])->with('error', $message);
            }

            $this->workflow->transition($voyage, $to, $note, null, $extra);
        } catch (ValidationException $e) {
            throw $e;
        } catch (InvalidArgumentException $e) {
            return back()->withErrors(['to' => $e->getMessage()])->with('error', $e->getMessage());
        }

        $label = VoyageWorkflowService::statusLabel($to);
        $action = $isBackward ? 'dimundurkan ke' : 'diperbarui ke';
        AuditService::log('status_changed', 'voyage', $voyage->id, ['from' => $from], ['to' => $to], "Status perjalanan {$voyage->voyage_code} {$action} {$label}");

        return back()->with('success', "Status perjalanan {$action}: {$label}");
    }

    // public function updateProgressStage(Request $request, Voyage $voyage)
    // {
    //     $this->authorize('update', $voyage);

    //     $data = $request->validate([
    //         'progress_stage' => ['required', 'string', 'max:50'],
    //     ]);

    //     $voyage->update(['progress_stage' => $data['progress_stage']]);

    //     return back()->with('success', 'Status progres berhasil diperbarui.');
    // }

    public function approve(Request $request, Voyage $voyage)
    {
        $this->authorize('approve', $voyage);

        $request->validate([
            'decision' => ['required', 'in:approved,revision_required,rejected'],
            'comments' => ['required', 'string', 'max:1000'],
        ]);

        $this->workflow->approveInternal(
            $voyage,
            $request->string('decision')->toString(),
            $request->string('comments')->toString(),
        );

        if ($request->string('decision')->toString() === 'approved') {
            // keputusan internal dicatat; operator melanjutkan status operasional secara manual.
        }

        return back()->with('success', 'Keputusan persetujuan internal tersimpan.');
    }

    public function confirmExternal(Request $request, Voyage $voyage)
    {
        $this->authorize('update', $voyage);

        $request->validate([
            'evidence' => ['required', 'file', 'mimes:pdf,jpg,jpeg,png', 'max:10240'],
            'source_note' => ['required', 'string', 'max:500'],
        ]);

        try {
            $this->workflow->confirmExternalApproval(
                $voyage,
                $request->file('evidence'),
                $request->string('source_note')->toString(),
            );
        } catch (InvalidArgumentException $e) {
            return back()->with('error', $e->getMessage());
        }

        return back()->with('success', 'Persetujuan eksternal tercatat dengan lampiran bukti.');
    }

    public function updateChecklistItem(Request $request, Voyage $voyage, int $itemId)
    {
        $this->authorize('manageChecklist', $voyage);

        $data = $request->validate([
            'completion_status' => ['required', 'in:terpenuhi,belum,tidak_berlaku'],
            'notes' => ['nullable', 'string', 'max:500'],
            'document_id' => ['nullable', 'exists:documents,id'],
        ]);

        $item = $voyage->checklists()->with('requirement')->findOrFail($itemId);

        if (! empty($data['document_id'])) {
            $doc = Document::find($data['document_id']);
            if ($doc && ! $voyage->documents()->where('documents.id', $doc->id)->exists()) {
                $voyage->documents()->attach($doc->id);
            }
        }

        // Semua item: status Terpenuhi wajib memiliki bukti (foto/PDF yang diunggah
        // atau dokumen dengan kode persyaratan yang sama yang sudah tertaut).
        if ($data['completion_status'] === ChecklistCompletion::Terpenuhi->value) {
            $hasLinkedDocument = $voyage->documents()
                ->where('documents.requirement_code', $item->requirement?->code)
                ->exists();
            if (! $item->hasEvidence() && ! $hasLinkedDocument) {
                $message = 'Unggah bukti checklist (foto JPG/PNG, foto kamera langsung, atau dokumen PDF maks 5 MB) terlebih dahulu sebelum menandai item ini Terpenuhi.';

                throw ValidationException::withMessages(['completion_status' => $message]);
            }
        }

        $item->update([
            'completion_status' => $data['completion_status'],
            'notes' => $data['notes'] ?? $item->notes,
        ]);

        AuditService::log('checklist_updated', 'voyage', $voyage->id, null, $data, 'Checklist diperbarui', null, 'voyage', $voyage->id);

        return back()->with('success', 'Item checklist diperbarui.');
    }

    /**
     * Simpan bukti item checklist:
     * - gambar JPG/PNG (kamera langsung dengan cap waktu/GPS/kode voyage, atau unggahan galeri)
     * - dokumen PDF (unggahan, maks 5 MB; disajikan sebagai unduhan, tanpa pratinjau di aplikasi)
     * Item otomatis ditandai Terpenuhi setelah bukti tersimpan.
     */
    public function uploadChecklistEvidence(Request $request, Voyage $voyage, int $itemId)
    {
        $this->authorize('manageChecklist', $voyage);

        $data = $request->validate([
            'evidence' => ['required', 'file', 'max:5120'],
            'source' => ['nullable', 'in:camera,upload'],
            'lat' => ['nullable', 'numeric', 'between:-90,90'],
            'lng' => ['nullable', 'numeric', 'between:-180,180'],
            'captured_at' => ['nullable', 'date'],
        ], [
            'evidence.required' => 'Bukti checklist wajib dipilih atau diambil terlebih dahulu.',
            'evidence.max' => 'Ukuran bukti checklist maksimal 5 MB.',
            'evidence.file' => 'Berkas bukti checklist tidak valid.',
            'source.in' => 'Sumber bukti harus kamera langsung atau unggahan.',
        ]);

        $item = $voyage->checklists()->with('requirement')->findOrFail($itemId);

        $file = $request->file('evidence');
        $source = $data['source'] ?? 'upload';

        $ext = strtolower((string) $file->getClientOriginalExtension());
        if (! in_array($ext, ['jpg', 'jpeg', 'png', 'pdf'], true)) {
            throw ValidationException::withMessages([
                'evidence' => 'Format bukti checklist harus JPG, PNG, atau PDF.',
            ]);
        }
        $isPdf = $ext === 'pdf';

        $mime = (string) $file->getMimeType();
        $mimeOk = match ($ext) {
            'jpg', 'jpeg' => in_array($mime, ['image/jpeg', 'image/jpg'], true),
            'png' => $mime === 'image/png',
            'pdf' => $mime === 'application/pdf',
            default => false,
        };

        // Verifikasi magic bytes agar isi berkas sesuai ekstensi (JPG/PNG/PDF).
        $handle = @fopen($file->getRealPath(), 'rb');
        $head = $handle ? (string) fread($handle, 8) : '';
        if ($handle) {
            fclose($handle);
        }
        $magicOk = match ($ext) {
            'png' => str_starts_with($head, "\x89PNG\r\n\x1a\n"),
            'jpg', 'jpeg' => str_starts_with($head, "\xFF\xD8\xFF"),
            'pdf' => str_starts_with($head, '%PDF-'),
            default => false,
        };
        if (! $mimeOk || ! $magicOk) {
            throw ValidationException::withMessages([
                'evidence' => 'Isi berkas tidak sesuai dengan format JPG/PNG/PDF yang valid.',
            ]);
        }
        if ($file->getSize() > 5 * 1024 * 1024) {
            throw ValidationException::withMessages([
                'evidence' => 'Ukuran bukti checklist maksimal 5 MB.',
            ]);
        }

        $oldPath = $item->evidence_path;
        $path = $file->store('voyages/checklist-evidence/'.$voyage->id, 'local');
        $capturedAt = ! empty($data['captured_at']) ? \Carbon\Carbon::parse($data['captured_at']) : now();
        $lat = ! $isPdf && isset($data['lat']) && $data['lat'] !== null && $data['lat'] !== '' ? (float) $data['lat'] : null;
        $lng = ! $isPdf && isset($data['lng']) && $data['lng'] !== null && $data['lng'] !== '' ? (float) $data['lng'] : null;
        if ($isPdf) {
            // Dokumen PDF selalu dianggap unggahan dokumen (bukan foto kamera).
            $source = 'upload';
        }

        $item->update([
            'evidence_path' => $path,
            'evidence_source' => $source,
            'evidence_lat' => $lat,
            'evidence_lng' => $lng,
            'evidence_captured_at' => $capturedAt,
            'evidence_original_name' => $file->getClientOriginalName(),
            'completion_status' => ChecklistCompletion::Terpenuhi->value,
        ]);

        if ($oldPath && $oldPath !== $path) {
            try {
                Storage::disk('local')->delete($oldPath);
            } catch (\Throwable) {
                // abaikan kegagalan hapus berkas lama
            }
        }

        $sourceLabel = $isPdf ? 'unggahan dokumen PDF' : ($source === 'camera' ? 'kamera langsung' : 'unggahan galeri');
        $coords = $lat !== null && $lng !== null
            ? number_format($lat, 6, '.', '').', '.number_format($lng, 6, '.', '')
            : '-';
        $description = 'Bukti '.($item->requirement?->name ?? 'checklist').' diunggah ('.$sourceLabel.')'.($isPdf ? '' : ' | Titik: '.$coords);

        $this->workflow->recordEvent($voyage, \App\Enums\VoyageEventType::Uploaded, $description, [
            'checklist_item_id' => $item->id,
            'requirement_code' => $item->requirement?->code,
            'evidence_source' => $source,
            'evidence_type' => $isPdf ? 'pdf' : 'image',
            'lat' => $lat,
            'lng' => $lng,
            'captured_at' => $capturedAt->toDateTimeString(),
            'user_name' => auth()->user()?->name ?? 'Sistem',
        ]);

        AuditService::log(
            'checklist_evidence_uploaded',
            'voyage',
            $voyage->id,
            null,
            [
                'checklist_item_id' => $item->id,
                'source' => $source,
                'evidence_type' => $isPdf ? 'pdf' : 'image',
                'lat' => $lat,
                'lng' => $lng,
                'captured_at' => $capturedAt->toDateTimeString(),
            ],
            'Bukti checklist diunggah: '.($item->requirement?->name ?? 'checklist'),
        );

        return back()->with('success', 'Bukti checklist tersimpan dan item ditandai Terpenuhi.');
    }

    /**
     * Sajikan bukti checklist:
     * - gambar JPG/PNG: inline (pratinjau)
     * - PDF: attachment/unduhan saja (tanpa pratinjau di aplikasi)
     */
    public function checklistEvidence(Request $request, Voyage $voyage, int $itemId)
    {
        $this->authorize('view', $voyage);

        $item = $voyage->checklists()->findOrFail($itemId);
        $path = $item->evidence_path;
        if (! $path || ! Storage::disk('local')->exists($path)) {
            abort(404, 'Bukti checklist belum diunggah atau berkas tidak ditemukan.');
        }

        $disk = Storage::disk('local');
        $ext = strtolower(pathinfo($path, PATHINFO_EXTENSION));

        if ($ext === 'pdf') {
            $actualMime = $disk->mimeType($path);
            abort_unless($actualMime === 'application/pdf', 404);
            $name = $item->evidence_original_name
                ?: 'bukti-'.$voyage->voyage_code.'-'.$item->id.'.pdf';
            $name = trim((string) preg_replace('/[^A-Za-z0-9._-]+/', '-', $name), '-.') ?: 'bukti.pdf';
            if (! str_ends_with(strtolower($name), '.pdf')) {
                $name .= '.pdf';
            }

            return $disk->download($path, $name, [
                'Content-Type' => 'application/pdf',
                'Content-Disposition' => 'attachment; filename="'.$name.'"',
                'X-Content-Type-Options' => 'nosniff',
                'Cache-Control' => 'private, max-age=0, no-store',
            ]);
        }

        abort_unless(in_array($ext, ['jpg', 'jpeg', 'png'], true), 404);

        $actualMime = $disk->mimeType($path);
        abort_unless(in_array($actualMime, ['image/jpeg', 'image/png'], true), 404);
        $mime = $actualMime === 'image/png' ? 'image/png' : 'image/jpeg';

        $name = 'bukti-'.$voyage->voyage_code.'-'.$item->id.'.'.$ext;

        return $disk->response($path, $name, [
            'Content-Type' => $mime,
            'Content-Disposition' => 'inline; filename="'.$name.'"',
            'X-Content-Type-Options' => 'nosniff',
            'Cache-Control' => 'private, max-age=0, no-store',
        ]);
    }

    public function linkDocument(Request $request, Voyage $voyage)
    {
        $this->authorize('update', $voyage);

        $request->validate(['document_id' => ['required', 'exists:documents,id']]);

        $voyage->documents()->syncWithoutDetaching([$request->integer('document_id')]);

        $this->workflow->refreshChecklistCompletion($voyage);
        $this->workflow->recordEvent($voyage, \App\Enums\VoyageEventType::Uploaded, 'Dokumen ditautkan ke perjalanan (tanpa upload ulang).');

        return back()->with('success', 'Dokumen ditautkan & checklist diperbarui.');
    }

    public function addPassengerLog(Request $request, Voyage $voyage)
    {
        $this->authorize('update', $voyage);

        $data = $request->validate([
            'type' => ['required', 'in:keberangkatan,kedatangan,batal,perubahan_jumlah'],
            'count' => ['nullable', 'integer', 'min:0'],
            'note' => ['nullable', 'string', 'max:500'],
        ]);

        $updates = [];
        if ($data['type'] === 'batal') {
            $updates['cancelled'] = ($voyage->cancelled ?? 0) + (int) ($data['count'] ?? 0);
        } elseif ($data['type'] === 'keberangkatan') {
            $updates['boarded'] = (int) ($data['count'] ?? 0);
        } elseif ($data['type'] === 'kedatangan') {
            $updates['landed'] = (int) ($data['count'] ?? 0);
        }
        if ($updates) {
            $voyage->update($updates);
        }

        $this->workflow->recordEvent(
            $voyage,
            \App\Enums\VoyageEventType::PassengerChange,
            'Log penumpang - '.ucfirst($data['type'])
                .(($data['count'] ?? null) !== null ? ": {$data['count']}" : '')
                .(($data['note'] ?? null) ? " - {$data['note']}" : ''),
        );

        return back()->with('success', 'Log penumpang tercatat.');
    }

    private function nextCode(): string
    {
        $year = now()->year;
        $seq = Voyage::whereYear('created_at', $year)->count() + 1;

        return sprintf('VYG-%d-%04d', $year, $seq);
    }

    private function normalizeCurrencyInputs(Request $request, array $fields): void
    {
        foreach ($fields as $field) {
            if (! $request->filled($field) || ! is_string($request->input($field))) {
                continue;
            }

            $value = str_replace(' ', '', trim($request->input($field)));
            if (str_contains($value, ',')) {
                $value = str_replace('.', '', $value);
                $value = str_replace(',', '.', $value);
            } elseif (preg_match('/^\d{1,3}(?:\.\d{3})+$/', $value)) {
                $value = str_replace('.', '', $value);
            }

            $request->merge([$field => $value]);
        }
    }

    private function mapVoyage(Voyage $v): array
    {
        return [
            'id' => $v->id,
            'voyage_code' => $v->voyage_code,
            'vessel_name' => $v->vessel?->vessel_name,
            'vessel_type' => $v->vessel?->vessel_type,
            'origin' => $v->origin,
            'destination' => $v->destination,
            'voyage_status' => $v->voyage_status,
            'status_label' => VoyageWorkflowService::statusLabel($v->voyage_status),
            'standby_duration_minutes' => $v->standby_duration_minutes,
            'activity_type' => $v->activity_type,
            'planned_departure' => $v->planned_departure?->toDateTimeString(),
            'actual_arrival' => $v->actual_arrival?->toDateTimeString(),
            'external_approval_status' => $v->external_approval_status,
            'person_in_charge' => $v->person_in_charge,
            'kapten_id' => $v->kapten_id,
            'kapten_name' => $v->kapten?->name,
        ];
    }

    // ===== Edit / Hapus (Fase A) =====

    public function edit(Voyage $voyage)
    {
        $this->authorize('update', $voyage);
        abort_if((bool) auth()->user()?->isKaptenOnly(), 403, 'Kapten hanya dapat memperbarui progres & checklist perjalanan.');

        return Inertia::render('Voyages/Edit', [
            'voyage' => [
                'id' => $voyage->id,
                'voyage_code' => $voyage->voyage_code,
                'vessel_id' => (string) $voyage->vessel_id,
                'activity_type' => $voyage->activity_type,
                'tugboat_id' => (string) ($voyage->relationships()->first()?->tugboat_id ?? ''),
                'barge_id' => (string) ($voyage->relationships()->first()?->barge_id ?? ''),
                'route_type' => $voyage->route_type,
                'origin' => $voyage->origin,
                'destination' => $voyage->destination,
                'planned_departure' => $voyage->planned_departure?->format('Y-m-d\TH:i'),
                'estimated_arrival' => $voyage->estimated_arrival?->format('Y-m-d\TH:i'),
                'customer_id' => (string) ($voyage->customer_id ?? ''),
                'contract_no' => $voyage->contract_no,
                'person_in_charge' => $voyage->person_in_charge,
                'kapten_id' => (string) ($voyage->kapten_id ?? ''),
                'notes' => $voyage->notes,
                'commodity_type' => $voyage->cargo()->first()?->commodity_type ?? '',
                'weight_ton' => (string) ($voyage->cargo()->first()?->weight_ton ?? ''),
                'capacity' => (string) ($voyage->capacity ?? ''),
                'tickets_sold' => (string) ($voyage->tickets_sold ?? ''),
                'voyage_status' => $voyage->voyage_status,
            ],
            'vessels' => $this->vesselsForVoyageForm($voyage->id),
            'customers' => Customer::orderBy('name')->get(['id', 'name']),
            'kaptenList' => $this->kaptenList(),
            'isEdit' => true,
        ]);
    }

    public function update(Request $request, Voyage $voyage)
    {
        $this->authorize('update', $voyage);
        abort_if((bool) $request->user()?->isKaptenOnly(), 403, 'Kapten hanya dapat memperbarui progres & checklist perjalanan.');

        if (in_array($voyage->voyage_status, ['departed', 'in_transit', 'arrived', 'voyage_closure', 'completed', 'cancelled'], true)) {
            return back()->with('error', 'Perjalanan yang sudah berlayar/selesai tidak dapat diedit - gunakan catatan perjalanan.');
        }

        $this->normalizeCurrencyInputs($request, ['freight_rate', 'demurrage_per_day']);

        $data = $request->validate([
            'vessel_id' => ['required', 'exists:vessels,id'],
            'activity_type' => ['required', 'string', 'max:60'],
            'tugboat_id' => ['nullable', 'exists:vessels,id'],
            'barge_id' => ['nullable', 'exists:vessels,id'],
            'route_type' => ['required', 'in:laut,sungai,kombinasi'],
            'origin' => ['required', 'string', 'max:120'],
            'destination' => ['required', 'string', 'max:120'],
            'planned_departure' => ['required', 'date'],
            'estimated_arrival' => ['nullable', 'date'],
            'customer_id' => ['nullable', 'exists:customers,id'],
            'contract_no' => ['nullable', 'string', 'max:80'],
            'person_in_charge' => ['required', 'string', 'max:120'],
            'kapten_id' => ['nullable', 'exists:users,id'],
            'notes' => ['nullable', 'string', 'max:2000'],
            'commodity_type' => ['nullable', 'string', 'max:60'],
            'commodity_is_custom' => ['nullable', 'boolean'],
            'weight_ton' => ['nullable', 'numeric', 'min:0'],
            'capacity' => ['nullable', 'integer', 'min:0'],
            'tickets_sold' => ['nullable', 'integer', 'min:0'],
            // Charter SPAL (B3)
            'spal_number' => ['nullable', 'string', 'max:80'],
            'spal_date' => ['nullable', 'date'],
            'payment_terms' => ['nullable', 'in:dp_50_50,dp_100,custom'],
            'payment_terms_note' => ['required_if:payment_terms,custom', 'nullable', 'string', 'max:240'],
            'freight_rate' => ['nullable', 'numeric', 'min:0'],
            'freight_unit' => ['nullable', 'in:MT,lumpsum'],
            'laytime_days' => ['nullable', 'integer', 'min:1'],
            'demurrage_per_day' => ['nullable', 'numeric', 'min:0'],
            'jetty_loading' => ['nullable', 'string', 'max:160'],
            'jetty_discharge' => ['nullable', 'string', 'max:160'],
            'shipper' => ['nullable', 'string', 'max:160'],
            'consignee' => ['nullable', 'string', 'max:160'],
        ]);
        $data = $this->normalizeCustomCommodity($data);
        $this->assertVesselsAvailableForVoyage([
            $data['vessel_id'],
            $data['tugboat_id'] ?? null,
            $data['barge_id'] ?? null,
        ], $voyage->id);

        $before = $voyage->only(['vessel_id', 'origin', 'destination', 'planned_departure', 'person_in_charge', 'contract_no', 'kapten_id']);

        DB::transaction(function () use ($voyage, $data) {
            $vessel = Vessel::findOrFail($data['vessel_id']);
            $isPassenger = $vessel->vessel_type === 'kapal_penumpang';
            $relationshipIds = $this->resolveVesselRelationshipIds($data, $vessel);

            $voyage->update([
                'vessel_id' => $data['vessel_id'],
                'route_type' => $data['route_type'],
                'origin' => $data['origin'],
                'destination' => $data['destination'],
                'planned_departure' => $data['planned_departure'],
                'estimated_arrival' => $data['estimated_arrival'] ?? null,
                'activity_type' => $data['activity_type'],
                'person_in_charge' => $data['person_in_charge'],
                'kapten_id' => $data['kapten_id'] ?? null,
                'customer_id' => $data['customer_id'] ?? null,
                'contract_no' => $data['contract_no'] ?? null,
                'notes' => $data['notes'] ?? null,
                'capacity' => $data['capacity'] ?? null,
                'tickets_sold' => $data['tickets_sold'] ?? null,
                'spal_number' => $data['spal_number'] ?? null,
                'spal_date' => $data['spal_date'] ?? null,
                'payment_terms' => $data['payment_terms'] ?? null,
                'payment_terms_note' => $data['payment_terms_note'] ?? null,
                'freight_rate' => $data['freight_rate'] ?? null,
                'freight_unit' => $data['freight_unit'] ?? null,
                'laytime_days' => $data['laytime_days'] ?? null,
                'demurrage_per_day' => $data['demurrage_per_day'] ?? null,
                'jetty_loading' => $data['jetty_loading'] ?? null,
                'jetty_discharge' => $data['jetty_discharge'] ?? null,
                'shipper' => $data['shipper'] ?? null,
                'consignee' => $data['consignee'] ?? null,
            ]);

            // Relasi tug ↔ tongkang
            $voyage->relationships()->delete();
            if (! $isPassenger && $relationshipIds['tugboat_id'] && $relationshipIds['barge_id']) {
                \App\Models\VesselRelationship::create([
                    'voyage_id' => $voyage->id,
                    ...$relationshipIds,
                ]);
            }

            // Muatan
            $voyage->cargo()->delete();
            if (! $isPassenger && ($data['commodity_type'] ?? null)) {
                \App\Models\VoyageCargo::create([
                    'voyage_id' => $voyage->id,
                    'commodity_type' => $data['commodity_type'],
                    'weight_ton' => $data['weight_ton'] ?? null,
                    'origin' => $data['origin'],
                    'destination' => $data['destination'],
                ]);
            }
        });

        AuditService::log('updated', 'voyage', $voyage->id, $before, $data, "Perjalanan diedit: {$voyage->voyage_code}");

        return redirect()->route('voyages.show', $voyage)->with('success', 'Perjalanan diperbarui.');
    }

    private function resolveVesselRelationshipIds(array $data, Vessel $vessel): array
    {
        $isPassenger = $vessel->vessel_type === 'kapal_penumpang';
        $validActivity = $isPassenger
            ? $data['activity_type'] === 'penumpang'
            : in_array($data['activity_type'], ['towing', 'sewa_tongkang', 'bongkar_muat'], true);

        if (! $validActivity) {
            throw ValidationException::withMessages([
                'activity_type' => 'Jenis kegiatan tidak sesuai dengan jenis kapal yang dipilih.',
            ]);
        }

        if ($isPassenger) {
            return ['tugboat_id' => null, 'barge_id' => null];
        }

        $tugboatId = $vessel->vessel_type === 'tugboat'
            ? $vessel->id
            : ($data['tugboat_id'] ?? null);
        $bargeId = $vessel->vessel_type === 'tongkang'
            ? $vessel->id
            : ($data['barge_id'] ?? null);

        if ($tugboatId && Vessel::whereKey($tugboatId)->where('vessel_type', '!=', 'tugboat')->exists()) {
            throw ValidationException::withMessages([
                'tugboat_id' => 'Kapal penarik harus berjenis Tugboat.',
            ]);
        }
        if ($bargeId && Vessel::whereKey($bargeId)->where('vessel_type', '!=', 'tongkang')->exists()) {
            throw ValidationException::withMessages([
                'barge_id' => 'Kapal yang ditowel harus berjenis Tongkang.',
            ]);
        }

        return ['tugboat_id' => $tugboatId, 'barge_id' => $bargeId];
    }

    private function normalizeCustomCommodity(array $data): array
    {
        if (($data['commodity_is_custom'] ?? false) && blank($data['commodity_type'])) {
            throw ValidationException::withMessages([
                'commodity_type' => 'Jenis muatan lainnya wajib diisi.',
            ]);
        }

        unset($data['commodity_is_custom']);

        return $data;
    }

    // ===== Charter SPAL - Keagenan & Detail (B3) =====

    public function storeAgency(Request $request, Voyage $voyage)
    {
        $this->authorize('update', $voyage);

        $data = $request->validate([
            'port_type' => ['required', 'in:muat,bongkar,lainnya'],
            'port_name' => ['nullable', 'string', 'max:160'],
            'agent_name' => ['required', 'string', 'max:160'],
            'agent_address' => ['nullable', 'string', 'max:240'],
            'captain_name' => ['nullable', 'string', 'max:120'],
            'captain_phone' => ['nullable', 'string', 'max:40'],
            'letter_date' => ['nullable', 'date'],
        ]);

        $agency = $voyage->agencyAppointments()->create([
            ...$data,
            'grt' => $voyage->vessel?->gt,
            'created_by' => auth()->id(),
        ]);

        // Nomor surat: {seq}/{kode_penyewa}/AG/{roman}/{tahun} dari NumberingService
        $penyewa = $voyage->customer
            ? strtoupper(substr($voyage->customer->name, 0, 3))
            : 'BT';
        $numbered = app(\App\Services\NumberingService::class)->next('KEAGENAN', [
            '{kode_penyewa}' => $penyewa,
        ]);
        $agency->update(['letter_no' => $numbered['number']]);

        // Dokumen terbitan = arsip terpadu (tanpa duplikasi)
        $archive = app(\App\Services\DocumentArchiveService::class);
        $doc = $archive->createIssuedPlaceholder('KEAGENAN', "Penunjukan Keagenan ({$data['port_type']}) - {$voyage->voyage_code}", [
            'category_id' => \App\Models\DocumentCategory::where('group_code', 'E')->value('id'),
            'document_number' => $numbered['number'],
            'owner_id' => $voyage->vessel_id,
            'period' => now()->format('Y-m'),
            'issue_date' => now()->toDateString(),
            'uploaded_by' => auth()->id(),
        ]);
        $doc->voyages()->syncWithoutDetaching([$voyage->id]);
        $archive->link($doc, 'agency_appointment', $agency->id);

        AuditService::log('agency_created', 'voyage', $voyage->id, null, $data, "Surat keagenan {$data['port_type']} diterbitkan: {$numbered['number']}");

        return back()->with('success', "Surat keagenan {$data['port_type']} diterbitkan - nomor {$numbered['number']}.");
    }

    public function deleteAgency(Voyage $voyage, \App\Models\AgencyAppointment $agency)
    {
        $this->authorize('update', $voyage);
        abort_unless($agency->voyage_id === $voyage->id, 404);

        AuditService::log('agency_deleted', 'voyage', $voyage->id, $agency->toArray(), null, 'Surat keagenan dihapus');
        $agency->delete();

        return back()->with('success', 'Surat keagenan dihapus.');
    }

    /** Update detail charter (DSR & tahap) - DSR wajib sebelum pelunasan. */
    public function updateCharter(Request $request, Voyage $voyage)
    {
        $this->authorize('update', $voyage);

        $data = $request->validate([
            'dsr_mt' => ['nullable', 'numeric', 'min:0'],
            'dsr_date' => ['nullable', 'date'],
            'charter_stage' => ['required', 'in:si,spal,dp,keagenan_muat,dsr,pelunasan,keagenan_bongkar,closing'],
        ]);

        if ($data['charter_stage'] === 'pelunasan' && empty($data['dsr_mt']) && ! $voyage->dsr_mt) {
            return back()->with('error', 'Tahap pelunasan membutuhkan DSR (total muatan MT dari nakhoda) - isi DSR terlebih dahulu.');
        }

        $before = $voyage->only(['dsr_mt', 'dsr_date', 'charter_stage']);
        $voyage->update($data);

        $this->workflow->recordEvent($voyage, \App\Enums\VoyageEventType::StatusChanged, 'Tahap charter diperbarui: '.$data['charter_stage']);

        AuditService::log('charter_updated', 'voyage', $voyage->id, $before, $data, 'Detail charter SPAL diperbarui');

        return back()->with('success', 'Detail charter diperbarui (tahap: '.$data['charter_stage'].').');
    }

    /** Tahapan charter (satu-satunya stage machine - materi SPAL EXC). */
    private const CHARTER_STAGES = ['si', 'spal', 'dp', 'keagenan_muat', 'dsr', 'pelunasan', 'keagenan_bongkar', 'closing'];

    /**
     * Terbitkan Invoice Charter DP / Pelunasan langsung dari halaman voyage
     * (Journey K): auto-fill dari SPAL + DSR, PPN 11%, PPh 1.2%, nomor pola
     * materi {seq}/BT-SLM/S.23/X/26, input No FP + upload file FP, arsip PDF.
     */
    public function issueCharterInvoice(Request $request, Voyage $voyage)
    {
        $this->authorize('update', $voyage);

        $data = $request->validate([
            'kind' => ['required', 'in:dp,pelunasan,dp100'],
            'fp_number' => ['nullable', 'string', 'max:60'],
            'issue_date' => ['nullable', 'date'],
            'due_date' => ['nullable', 'date'],
            'fp_file' => ['nullable', 'file', 'mimes:pdf,jpg,jpeg,png', 'max:10240'],
        ]);

        if (! $voyage->spal_number) {
            return back()->with('error', 'Terbitkan SPAL terlebih dahulu sebelum invoice charter.');
        }
        if ($voyage->payment_terms === 'custom' && ! $voyage->payment_terms_note) {
            return back()->with('error', 'Terms custom belum diisi pada detail charter.');
        }

        $rate = (float) $voyage->freight_rate;
        $isLumpsum = $voyage->freight_unit === 'lumpsum';
        $cargo = $voyage->cargo()->first();
        $baseFreight = $isLumpsum ? $rate : $rate * (float) ($cargo->weight_ton ?? 0);

        $dpPaid = (float) \App\Models\Invoice::where('voyage_id', $voyage->id)
            ->whereIn('invoice_kind', ['dp', 'dp100'])
            ->sum('subtotal');

        if ($data['kind'] === 'pelunasan') {
            if (! $voyage->dsr_mt) {
                return back()->with('error', 'Pelunasan membutuhkan DSR (total muatan MT dari nakhoda) - isi DSR pada detail charter terlebih dahulu.');
            }
            $freight = $isLumpsum ? $rate : $rate * (float) $voyage->dsr_mt;
            $subtotal = round($freight - $dpPaid);
        } elseif ($data['kind'] === 'dp100') {
            $subtotal = round($baseFreight - $dpPaid);
        } else {
            $terms = $voyage->payment_terms === 'dp_100' ? 1.0 : 0.5;
            $subtotal = round($baseFreight * $terms) - round($dpPaid);
            $subtotal = max($subtotal, 0);
        }

        if ($subtotal <= 0) {
            return back()->with('error', 'Tidak ada sisa tagihan untuk tahap ini (semua freight sudah ditagih).');
        }

        $ppn = round($subtotal * 0.11);
        $pphRate = 0.012;
        $pph = round($subtotal * $pphRate);
        $total = $subtotal + $ppn - $pph;
        $issueDate = ! empty($data['issue_date']) ? \Carbon\Carbon::parse($data['issue_date']) : now();

        $numbered = app(\App\Services\NumberingService::class)->next('INV_CHARTER', [
            '{kode_penyewa}' => $this->customerCode($voyage->customer?->name),
            '{kode_kapal}' => $this->shipCode($voyage->vessel?->vessel_name),
        ]);

        $invoice = \App\Models\Invoice::create([
            'number' => $numbered['number'],
            'customer_id' => $voyage->customer_id,
            'voyage_id' => $voyage->id,
            'vessel_id' => $voyage->vessel_id,
            'issue_date' => $issueDate->toDateString(),
            'due_date' => ! empty($data['due_date']) ? $data['due_date'] : $issueDate->copy()->addDays(14)->toDateString(),
            'status' => 'unpaid',
            'subtotal' => $subtotal,
            'ppn_rate' => 11,
            'ppn_amount' => $ppn,
            'pph_rate' => $pphRate,
            'pph23_amount' => $pph,
            'invoice_kind' => $data['kind'],
            'fp_number' => $data['fp_number'] ?? null,
            'total' => $total,
            'created_by' => auth()->id(),
            'notes' => $data['kind'] === 'pelunasan'
                ? 'Pelunasan freight charter (DSR '.number_format((float) $voyage->dsr_mt, 2, ',', '.').' MT) - terbit dari voyage.'
                : 'DP freight charter - terbit dari voyage (terms '.($voyage->payment_terms ?? '-').').',
        ]);

        $desc = $data['kind'] === 'pelunasan'
            ? 'Pelunasan Freight Charter Contract - DSR '.number_format((float) $voyage->dsr_mt, 2, ',', '.').' MT x Rp. '.number_format($rate, 0, ',', '.').' (sisa setelah DP)'
            : (($data['kind'] === 'dp100' ? 'Pembayaran Penuh' : 'Down Payment').' Freight Charter Contract - '
                .number_format((float) ($cargo->weight_ton ?? 0), 0, ',', '.').' MT x Rp. '.number_format($rate, 0, ',', '.')
                .' ('.$voyage->origin.' → '.$voyage->destination.')');

        \App\Models\InvoiceItem::create([
            'invoice_id' => $invoice->id,
            'description' => $desc,
            'qty' => 1,
            'price' => $subtotal,
            'amount' => $subtotal,
        ]);

        app(\App\Services\JournalService::class)->post(
            [
                ['account' => '1100', 'debit' => $total],
                ['account' => '2101', 'debit' => $pph],
                ['account' => '4300', 'credit' => $subtotal],
                ['account' => '2101', 'credit' => $ppn],
            ],
            "Invoice charter {$numbered['number']} ({$voyage->voyage_code})",
            'invoice', $invoice->id, $issueDate->toDateString(),
        );

        \App\Models\WithholdingTax::create([
            'type' => 'pph23', 'period' => $issueDate->format('Y-m'), 'date' => $issueDate->toDateString(),
            'base_amount' => $subtotal, 'rate' => 1.2, 'tax_amount' => $pph,
            'counterparty' => $voyage->customer?->name ?? 'Charterer', 'ref_type' => 'invoice', 'ref_id' => $invoice->id,
            'status' => 'tercatat', 'paid_at' => null,
        ]);

        // FP file (materi: input No FP + upload file FP, tanpa generate)
        $fpNote = '';
        if ($request->hasFile('fp_file')) {
            $file = $request->file('fp_file');
            $path = $file->store('documents', 'local');
            $archive = app(\App\Services\DocumentArchiveService::class);
            $fpNumber = $data['fp_number'] ?? null;
            $fpName = 'Faktur Pajak '.($fpNumber ?? $invoice->number);

            // Hindari dokumen ganda: pakai ulang FP yang sudah tertaut ke invoice ini.
            $fpDoc = \App\Models\Document::where('source_type', 'unggahan')
                ->where('document_name', $fpName)
                ->whereHas('links', fn ($q) => $q->where('linkable_type', 'invoice')->where('linkable_id', $invoice->id))
                ->first();

            if (! $fpDoc && $fpNumber) {
                $fpDoc = \App\Models\Document::where('source_type', 'unggahan')
                    ->where('document_number', $fpNumber)
                    ->where('owner_type', 'vessel')
                    ->where('owner_id', $voyage->vessel_id)
                    ->where('document_name', 'like', 'Faktur Pajak%')
                    ->first();
            }

            if (! $fpDoc) {
                $fpDoc = \App\Models\Document::create([
                    'document_name' => $fpName,
                    'category_id' => \App\Models\DocumentCategory::where('group_code', 'E')->value('id'),
                    'document_number' => $fpNumber,
                    'owner_type' => 'vessel',
                    'owner_id' => $voyage->vessel_id,
                    'source_type' => 'unggahan',
                    'archive_number' => $archive->nextArchiveNumber('FP'),
                    'period' => $issueDate->format('Y-m'),
                    'issue_date' => $issueDate->toDateString(),
                    'has_expiry' => false,
                    'verification_status' => 'verified',
                    'uploaded_by' => auth()->id(),
                    'responsible_person' => auth()->user()?->name,
                    'archive_location' => 'FP lampiran invoice charter',
                    'notes' => 'Faktur Pajak invoice '.$invoice->number,
                ]);
            } else {
                $fpDoc->update([
                    'owner_type' => 'vessel',
                    'owner_id' => $voyage->vessel_id,
                    'period' => $issueDate->format('Y-m'),
                    'issue_date' => $issueDate->toDateString(),
                    'archive_number' => $fpDoc->archive_number ?: $archive->nextArchiveNumber('FP'),
                ]);
            }

            $archive->attachFile(
                $fpDoc,
                $path,
                $file->getMimeType() ?: $file->getClientMimeType(),
                $file->getSize(),
                'Upload FP dari halaman voyage',
            );
            $fpDoc->voyages()->syncWithoutDetaching([$voyage->id]);
            $archive->link($fpDoc, 'invoice', $invoice->id);
            $fpNote = ' File FP terlampir.';
        }

        // Tahap charter maju (tidak pernah mundur otomatis)
        $newStage = $data['kind'] === 'pelunasan' ? 'pelunasan' : 'dp';
        $cur = array_search($voyage->charter_stage, self::CHARTER_STAGES, true);
        $new = array_search($newStage, self::CHARTER_STAGES, true);
        if ($cur !== false && $new !== false && $new > $cur) {
            $voyage->update(['charter_stage' => $newStage]);
        }

        // Cetak & arsip PDF otomatis (Journey K)
        app(\App\Services\Generators\DocumentGeneratorService::class)->generateCharterInvoice($invoice->fresh(), $data['kind']);

        $this->workflow->recordEvent($voyage, \App\Enums\VoyageEventType::StatusChanged,
            'Invoice charter terbit: '.$invoice->number.' - Rp '.number_format($total, 0, ',', '.')
            .' ('.($data['kind'] === 'pelunasan' ? 'Pelunasan' : 'DP').')');

        \App\Services\AuditService::log('invoice_issued', 'invoice', $invoice->id, null, $data,
            "Invoice charter {$invoice->number} terbit dari voyage {$voyage->voyage_code}");

        return back()->with('success',
            "Invoice charter {$invoice->number} terbit - Rp ".number_format($total, 0, ',', '.')
            .' & PDF terarsip.'.($data['fp_number'] ? " FP: {$data['fp_number']}." : '').$fpNote);
    }

    /** Kode penyewa utk nomor invoice: 'PT Sinar Laut Maritim' -> 'BT-SLM'. */
    private function customerCode(?string $name): string
    {
        $words = preg_split('/\s+/', trim((string) $name));
        $words = array_filter($words, fn ($w) => ! in_array(strtoupper($w), ['PT', 'CV', 'KS', 'TBK', 'PERUM', 'PERPUS', 'UD', 'FIRMA', 'DAN'], true)
            && strlen($w) >= 2);
        $initials = strtoupper(preg_replace('/[^A-Za-z]/', '', implode('', array_map(fn ($w) => substr($w, 0, 1), array_slice($words, 0, 3)))));

        return 'BT-'.($initials !== '' ? $initials : 'GEN');
    }

    /** Kode kapal utk nomor invoice: 'TB Syukur 23' -> 'S.23', 'KM Prince Soya' -> 'S.ya'. */
    private function shipCode(?string $vesselName): string
    {
        if (preg_match('/Syukur\s+(\w+)/i', (string) $vesselName, $m)) {
            return 'S.'.$m[1];
        }
        if (stripos((string) $vesselName, 'Prince Soya') !== false) {
            return 'S.ya';
        }
        $parts = preg_split('/\s+/', trim((string) $vesselName));
        $tail = end($parts) ?: 'KPL';

        return 'S.'.$tail;
    }

    public function updateProgressStage(Request $request, Voyage $voyage)
    {
        $this->authorize('update', $voyage);

        $data = $request->validate([
            'progress_stage' => ['required', 'in:penerimaan_si,ke_spal,spog,sandar_loading,waiting_desk,bunker'],
            'notes' => ['nullable', 'string', 'max:1000'],
        ]);

        $stageLabels = [
            'penerimaan_si' => 'Penerimaan SI',
            'ke_spal' => 'Ke SPAL',
            'spog' => 'SPOG',
            'sandar_loading' => 'Sandar Loading',
            'waiting_desk' => 'Waiting (Desk)',
            'bunker' => 'Bunker',
        ];

        $label = $stageLabels[$data['progress_stage']] ?? $data['progress_stage'];
        $desc = 'Progress tahapan kapal: '.$label.(! empty($data['notes']) ? ' - '.$data['notes'] : '');

        // Disatukan ke charter_stage (satu stage machine) - progress dicatat sebagai event.
        $this->workflow->recordEvent($voyage, \App\Enums\VoyageEventType::StatusChanged, $desc);
        AuditService::log('progress_stage_event', 'voyage', $voyage->id, null, $data, $desc);

        return back()->with('success', "Progress kapal dicatat: {$label}");
    }

    public function storeFuelLog(Request $request, Voyage $voyage)
    {
        $this->authorize('update', $voyage);

        $data = $request->validate([
            'trip_date' => ['required', 'date'],
            'route' => ['nullable', 'string', 'max:180'],
            'cargo_type' => ['nullable', 'string', 'max:60'],
            'duration_hours' => ['required', 'numeric', 'min:0.1'],
            'distance_nm' => ['nullable', 'numeric', 'min:0'],
            'liters' => ['required', 'numeric', 'min:0.1'],
            'cost' => ['nullable', 'numeric', 'min:0'],
            'weather_condition' => ['nullable', 'string', 'max:60'],
            'speed_knots' => ['nullable', 'numeric', 'min:0'],
            'delay_hours' => ['nullable', 'numeric', 'min:0'],
            'explanation_note' => ['nullable', 'string', 'max:1000'],
        ]);

        $vessel = $voyage->vessel;
        if (! $vessel) {
            return back()->with('error', 'Kapal tidak ditemukan untuk perjalanan ini.');
        }
        $voyage->loadMissing('cargo');

        $fuelService = app(\App\Services\FuelAnalysisService::class);
        $preview = $fuelService->analyze(
            (float) $data['liters'],
            (float) $data['duration_hours'],
            $vessel->fuel_baseline_lph,
        );
        if ($preview['status'] === 'tidak_normal' && empty($data['explanation_note'])) {
            throw ValidationException::withMessages([
                'explanation_note' => 'Konsumsi Tidak Normal ('.$preview['diff_pct'].'%) memerlukan catatan penjelasan.',
            ]);
        }

        $log = $fuelService->record(
            vessel: $vessel,
            tripDate: $data['trip_date'],
            route: filled($data['route'] ?? null)
                ? $data['route']
                : trim(($voyage->origin ?? '').' -> '.($voyage->destination ?? ''), ' -'),
            cargoType: filled($data['cargo_type'] ?? null)
                ? $data['cargo_type']
                : $voyage->cargo->first()?->commodity_type,
            durationHours: (float) $data['duration_hours'],
            distanceNm: ! empty($data['distance_nm']) ? (float) $data['distance_nm'] : null,
            liters: (float) $data['liters'],
            cost: ! empty($data['cost']) ? (float) $data['cost'] : 0,
            explanation: $data['explanation_note'] ?? null,
            voyageId: $voyage->id,
            weatherCondition: $data['weather_condition'] ?? null,
            speedKnots: ! empty($data['speed_knots']) ? (float) $data['speed_knots'] : null,
            delayHours: ! empty($data['delay_hours']) ? (float) $data['delay_hours'] : null,
        );

        AuditService::log('fuel_log_created', 'voyage', $voyage->id, null, $data, "Catatan BBM perjalanan ditambahkan: {$log->liters} L");

        return back()->with('success', "Data BBM perjalanan tersimpan ({$log->liters} L - status: {$log->analysis_status}).");
    }

    private function calculateDemurrageFacts(Voyage $voyage): array
    {
        $laytimeDays = (float) ($voyage->laytime_days ?? 0);
        $demurrageRate = (float) ($voyage->demurrage_per_day ?? 0);

        $loadingEvent = $voyage->events()->where('description', 'like', '%Sandar Loading%')->oldest('occurred_at')->first();
        $startTime = $loadingEvent?->occurred_at ?? $voyage->actual_departure ?? $voyage->planned_departure;
        $endTime = $voyage->actual_arrival ?? now();

        $elapsedHours = $startTime ? max(0, $startTime->diffInHours($endTime)) : 0;
        $elapsedDays = round($elapsedHours / 24, 1);

        $demurrageDays = ($laytimeDays > 0 && $elapsedDays > $laytimeDays)
            ? round($elapsedDays - $laytimeDays, 1)
            : 0;

        $demurrageAmount = $demurrageDays * $demurrageRate;

        return [
            'laytime_days' => $laytimeDays,
            'demurrage_rate' => $demurrageRate,
            'elapsed_days' => $elapsedDays,
            'demurrage_days' => $demurrageDays,
            'demurrage_amount' => $demurrageAmount,
            'status' => $laytimeDays <= 0
                ? 'Tidak diatur di kontrak SPAL'
                : ($demurrageDays > 0 ? "Melebihi laytime ({$demurrageDays} hari)" : 'Dalam batas laytime'),
        ];
    }
}
