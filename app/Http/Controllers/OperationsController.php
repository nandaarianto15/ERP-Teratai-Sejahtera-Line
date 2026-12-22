<?php

namespace App\Http\Controllers;

use App\Models\Crew;
use App\Models\FuelLog;
use App\Models\InventoryBalance;
use App\Models\InventoryMovement;
use App\Models\Service;
use App\Models\ServiceItem;
use App\Models\Vessel;
use App\Models\VesselCondition;
use App\Models\VesselPosition;
use App\Models\Voyage;
use App\Models\VoyageEvent;
use App\Services\AuditService;
use App\Services\FuelAnalysisService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class OperationsController extends Controller
{
    public function index(Request $request): Response
    {
        $tab = $request->string('tab')->toString() ?: 'posisi';
        if (!in_array($tab, ['posisi', 'checklist', 'logs', 'laporan'], true)) {
            $tab = 'posisi';
        }
        $user = auth()->user();
        $canManage = $user?->can('operations.manage') ?? false;

        $props = match ($tab) {
            'kondisi' => $this->kondisiProps(),
            'servis' => $this->servisProps(),
            'bbm' => $this->bbmProps(),
            'checklist' => $this->checklistProps(),
            'logs' => $this->logsProps(),
            'laporan' => $this->laporanProps(),
            default => $this->posisiProps(),
        };

        return Inertia::render('Operations/Index', [
            'tab' => $tab,
            'canManage' => $canManage,
            ...$props,
        ]);
    }

    /**
     * Data utk tab "Laporan Kapal" - form pelaporan onboard yang dikirim
     * lewat mesin sinkronisasi (/api/sync/push), jalan online ATAU offline.
     * Otoritas tiap domain ditegakkan server-side (SyncService).
     */
    private function laporanProps(): array
    {
        $activeStatuses = [
            'planned', 'document_preparation', 'internal_review', 'awaiting_external_approval',
            'ready_for_departure', 'departed', 'in_transit', 'delayed',
        ];

        return [
            'reportVoyages' => Voyage::whereIn('voyage_status', $activeStatuses)
                ->orderByDesc('planned_departure')->orderByDesc('id')->limit(50)
                ->get(['id', 'voyage_code', 'vessel_id', 'voyage_status', 'origin', 'destination', 'dsr_mt', 'dsr_date', 'updated_at'])
                ->map(fn ($v) => [
                    'id' => $v->id,
                    'voyage_code' => $v->voyage_code,
                    'vessel_id' => $v->vessel_id,
                    'voyage_status' => $v->voyage_status,
                    'origin' => $v->origin,
                    'destination' => $v->destination,
                    'dsr_mt' => $v->dsr_mt,
                    'dsr_date' => $v->dsr_date?->toDateString(),
                    'updated_at' => $v->updated_at?->toIso8601String(),
                ]),
            'reportVessels' => Vessel::orderBy('vessel_name')->get(['id', 'vessel_name']),
            'reportCrews' => Crew::where('status', 'aktif')->orderBy('name')->get(['id', 'name', 'rank']),
        ];
    }

    private function posisiProps(): array
    {
        $activeStatuses = [
            'planned', 'document_preparation', 'internal_review', 'awaiting_external_approval',
            'ready_for_departure', 'departed', 'in_transit', 'delayed',
        ];
        $vessels = Vessel::orderBy('vessel_name')->get([
            'id', 'vessel_name', 'vessel_type', 'vessel_type_custom', 'mmsi', 'imo', 'fuel_baseline_lph',
            'last_lat', 'last_lng', 'last_position_at', 'operational_status', 'base_location',
        ]);
        $vesselIds = $vessels->modelKeys();
        $conditionsByVessel = VesselCondition::whereIn('vessel_id', $vesselIds)
            ->where('id', function ($query) {
                $query->select('latest.id')
                    ->from('vessel_conditions as latest')
                    ->whereColumn('latest.vessel_id', 'vessel_conditions.vessel_id')
                    ->orderByDesc('latest.checked_at')
                    ->orderByDesc('latest.id')
                    ->limit(1);
            })->get()->keyBy('vessel_id');
        $fuelByVessel = FuelLog::whereIn('vessel_id', $vesselIds)
                ->where('id', function ($query) {
                $query->select('latest.id')
                    ->from('fuel_logs as latest')
                    ->whereColumn('latest.vessel_id', 'fuel_logs.vessel_id')
                    ->orderByDesc('latest.trip_date')
                    ->orderByDesc('latest.id')
                    ->limit(1);
            })->get()->keyBy('vessel_id');
        // Perjalanan terkini per kapal: utamakan voyage yang masih aktif, lalu
        // fallback ke voyage terakhir (mis. selesai/dibatalkan) bila tidak ada yang aktif.
        $activePlaceholders = implode(',', array_fill(0, count($activeStatuses), '?'));
        $relevantVoyages = Voyage::with('relationships')
            ->where(function ($query) use ($vesselIds) {
                $query->whereIn('vessel_id', $vesselIds)
                    ->orWhereHas('relationships', function ($relationshipQuery) use ($vesselIds) {
                        $relationshipQuery->whereIn('tugboat_id', $vesselIds)
                            ->orWhereIn('barge_id', $vesselIds);
                    });
            })
            ->orderByRaw("CASE WHEN voyage_status IN ({$activePlaceholders}) THEN 0 ELSE 1 END", $activeStatuses)
            ->orderByDesc('planned_departure')->orderByDesc('id')->get();
        $voyagesByVessel = collect();
        foreach ($relevantVoyages as $voyage) {
            $relatedVesselIds = collect([$voyage->vessel_id])
                ->merge($voyage->relationships->flatMap(fn ($relationship) => [
                    $relationship->tugboat_id,
                    $relationship->barge_id,
                ]))
                ->filter()
                ->unique();
            foreach ($relatedVesselIds as $relatedVesselId) {
                if (in_array($relatedVesselId, $vesselIds) && !$voyagesByVessel->has($relatedVesselId)) {
                    $voyagesByVessel->put($relatedVesselId, $voyage);
                }
            }
        }

        $workflow = app(\App\Services\VoyageWorkflowService::class);
        $vessels = $vessels->map(fn ($vessel) => [
            'id' => $vessel->id,
            'vessel_name' => $vessel->vessel_name,
            'vessel_type' => $vessel->vessel_type,
            'vessel_type_custom' => $vessel->vessel_type_custom,
            'mmsi' => $vessel->mmsi,
            'imo' => $vessel->imo,
            'fuel_baseline_lph' => $vessel->fuel_baseline_lph,
            'last_lat' => $vessel->last_lat,
            'last_lng' => $vessel->last_lng,
            'last_position_at' => $vessel->last_position_at,
            'operational_status' => $vessel->operational_status,
            'base_location' => $vessel->base_location,
            'condition' => $conditionsByVessel->get($vessel->id)?->only(['score', 'checked_at', 'checklist']),
            'fuel' => $fuelByVessel->get($vessel->id)?->only([
                'id', 'trip_date', 'route', 'liters', 'cost', 'duration_hours',
                'analysis_status', 'analysis_diff_pct',
            ]),
            'voyage' => ($voy = $voyagesByVessel->get($vessel->id)) ? [
                ...$voy->only([
                    'id', 'voyage_code', 'voyage_status', 'origin', 'destination',
                    'planned_departure', 'estimated_arrival', 'actual_departure', 'actual_arrival', 'updated_at',
                ]),
                'status_label' => \App\Services\VoyageWorkflowService::statusLabel($voy->voyage_status),
                'standby_duration_minutes' => $voy->standby_duration_minutes,
                'allowed_transitions' => $workflow->nextStatusCodes($voy),
                'transition_guidance' => collect($workflow->guidanceTargets($voy))->mapWithKeys(fn ($target) => [
                    $target => [
                        'label' => \App\Services\VoyageWorkflowService::statusLabel($target),
                        'blockers' => $workflow->blockersFor($voy, $target),
                        'is_backward' => \App\Services\VoyageWorkflowService::isBackwardTransition($voy->voyage_status, $target),
                        'requires_standby' => $target === 'standby_bbm',
                        'allows_reporting' => in_array($target, ['departed', 'in_transit', 'arrived'], true)
                            || in_array($voy->voyage_status, ['departed', 'in_transit', 'arrived'], true),
                        'preparation_checklist' => $workflow->preparationChecklist($voy, $target),
                    ],
                ])->all(),
            ] : null,
        ]);

        return [
            'vessels' => $vessels,
            'recentPositions' => VesselPosition::with('vessel')
                ->orderByDesc('recorded_at')->limit(50)->get()
                ->map(fn ($p) => [
                    'id' => $p->id,
                    'vessel_name' => $p->vessel?->vessel_name,
                    'lat' => $p->lat,
                    'lng' => $p->lng,
                    'speed_knots' => $p->speed_knots,
                    'recorded_at' => $p->recorded_at,
                    'source' => $p->source,
                ]),
        ];
    }

    public function storePosition(Request $request)
    {
        Gate::authorize('operations.manage');

        $data = $request->validate([
            'vessel_id' => ['required', 'exists:vessels,id'],
            'lat' => ['required', 'numeric', 'between:-90,90'],
            'lng' => ['required', 'numeric', 'between:-180,180'],
        ]);

        $vessel = Vessel::findOrFail($data['vessel_id']);
        $recordedAt = now();
        $before = $vessel->only(['last_lat', 'last_lng', 'last_position_at']);

        DB::transaction(function () use ($vessel, $data, $recordedAt) {
            VesselPosition::create([
                'vessel_id' => $vessel->id,
                'lat' => $data['lat'],
                'lng' => $data['lng'],
                'recorded_at' => $recordedAt,
                'source' => 'manual',
            ]);
            $vessel->update([
                'last_lat' => $data['lat'],
                'last_lng' => $data['lng'],
                'last_position_at' => $recordedAt,
            ]);
        });

        AuditService::log(
            'position_updated',
            'vessel',
            $vessel->id,
            $before,
            ['last_lat' => $data['lat'], 'last_lng' => $data['lng'], 'last_position_at' => $recordedAt],
            "Posisi kapal diperbarui: {$vessel->vessel_name}",
        );

        return back()->with('success', 'Posisi kapal berhasil diperbarui.');
    }

    public function vesselHistory(Vessel $vessel)
    {
        $activeStatuses = [
            'planned', 'document_preparation', 'internal_review', 'awaiting_external_approval',
            'ready_for_departure', 'departed', 'in_transit', 'delayed',
        ];
        $activePlaceholders = implode(',', array_fill(0, count($activeStatuses), '?'));
        $vesselVoyages = Voyage::with('cargo')
            ->where(function ($query) use ($vessel) {
                $query->where('vessel_id', $vessel->id)
                    ->orWhereHas('relationships', function ($relationshipQuery) use ($vessel) {
                        $relationshipQuery->where('tugboat_id', $vessel->id)
                            ->orWhere('barge_id', $vessel->id);
                    });
            })
            ->orderByRaw("CASE WHEN voyage_status IN ({$activePlaceholders}) THEN 0 ELSE 1 END", $activeStatuses)
            ->orderByDesc('planned_departure')->orderByDesc('id')
            ->get();
        $latestVoyage = $vesselVoyages->first();
        $workflow = app(\App\Services\VoyageWorkflowService::class);
        $nextCodes = $latestVoyage ? $workflow->nextStatusCodes($latestVoyage) : [];
        $guidanceTargets = $latestVoyage ? $workflow->guidanceTargets($latestVoyage) : [];

        return response()->json([
            'conditions' => VesselCondition::with('user')
                ->where('vessel_id', $vessel->id)
                ->orderByDesc('checked_at')->orderByDesc('id')->get()
                ->map(fn ($condition) => [
                    'id' => $condition->id,
                    'vessel_id' => $condition->vessel_id,
                    'vessel_name' => $vessel->vessel_name,
                    'checked_at' => $condition->checked_at,
                    'score' => $condition->score,
                    'notes' => $condition->notes,
                    'checklist' => $condition->checklist,
                    'checked_by_name' => $condition->user?->name,
                ]),
            'services' => Service::with('serviceItems.item')
                ->where('vessel_id', $vessel->id)
                ->orderByDesc('start_date')->orderByDesc('id')->get()
                ->map(fn ($service) => [
                    'id' => $service->id,
                    'vessel_id' => $service->vessel_id,
                    'vessel_name' => $vessel->vessel_name,
                    'type' => $service->type,
                    'title' => $service->title,
                    'start_date' => $service->start_date,
                    'end_date' => $service->end_date,
                    'workshop' => $service->workshop,
                    'cost' => $service->cost,
                    'status' => $service->status,
                    'notes' => $service->notes,
                    'items' => $service->serviceItems->map(fn ($item) => [
                        'item_id' => $item->item_id,
                        'item_name' => $item->item?->name,
                        'qty' => $item->qty,
                    ]),
                ]),
            'logs' => FuelLog::with('voyage')
                ->where('vessel_id', $vessel->id)
                ->orderByDesc('trip_date')->orderByDesc('id')->get()
                ->map(fn ($fuel) => [
                    'id' => $fuel->id,
                    'vessel_id' => $fuel->vessel_id,
                    'vessel_name' => $vessel->vessel_name,
                    'trip_date' => $fuel->trip_date,
                    'route' => $fuel->route,
                    'cargo_type' => $fuel->cargo_type,
                    'duration_hours' => $fuel->duration_hours,
                    'distance_nm' => $fuel->distance_nm,
                    'liters' => $fuel->liters,
                    'cost' => $fuel->cost,
                    'lph' => $fuel->duration_hours > 0 ? round($fuel->liters / $fuel->duration_hours, 2) : 0,
                    'baseline_lph' => $fuel->baseline_lph_snapshot,
                    'analysis_status' => $fuel->analysis_status,
                    'analysis_diff_pct' => $fuel->analysis_diff_pct,
                    'explanation_note' => $fuel->explanation_note,
                    'weather_condition' => $fuel->weather_condition,
                    'speed_knots' => $fuel->speed_knots,
                    'delay_hours' => $fuel->delay_hours,
                    'voyage_id' => $fuel->voyage_id,
                    'voyage_code' => $fuel->voyage?->voyage_code,
                    'voyage_status' => $fuel->voyage?->voyage_status,
                    'voyage_status_label' => $fuel->voyage
                        ? \App\Services\VoyageWorkflowService::statusLabel($fuel->voyage->voyage_status)
                        : null,
                ]),
            'items' => \App\Models\InventoryItem::orderBy('name')->get(['id', 'sku', 'name', 'unit'])
                ->map(fn ($item) => [
                    'id' => $item->id,
                    'sku' => $item->sku,
                    'name' => $item->name,
                    'unit' => $item->unit,
                    'stok_kantor' => InventoryBalance::where('item_id', $item->id)
                        ->where('location_type', 'kantor')->sum('qty'),
                ]),
            'voyages' => $vesselVoyages->map(fn ($voyage) => [
                'id' => $voyage->id,
                'voyage_code' => $voyage->voyage_code,
                'vessel_id' => $voyage->vessel_id,
                'voyage_status' => $voyage->voyage_status,
                'status_label' => \App\Services\VoyageWorkflowService::statusLabel($voyage->voyage_status),
                'origin' => $voyage->origin,
                'destination' => $voyage->destination,
                'route' => trim(($voyage->origin ?? '').' -> '.($voyage->destination ?? ''), ' -'),
                'cargo_type' => $voyage->cargo->first()?->commodity_type,
                'planned_departure' => $voyage->planned_departure,
            ])->values(),
            'currentVoyage' => $latestVoyage ? [
                'id' => $latestVoyage->id,
                'voyage_code' => $latestVoyage->voyage_code,
                'voyage_status' => $latestVoyage->voyage_status,
                'status_label' => \App\Services\VoyageWorkflowService::statusLabel($latestVoyage->voyage_status),
                'standby_duration_minutes' => $latestVoyage->standby_duration_minutes,
                'origin' => $latestVoyage->origin,
                'destination' => $latestVoyage->destination,
                'cargo_type' => $latestVoyage->cargo->first()?->commodity_type,
                'activity_type' => $latestVoyage->activity_type,
                'planned_departure' => $latestVoyage->planned_departure,
                'estimated_arrival' => $latestVoyage->estimated_arrival,
                'actual_departure' => $latestVoyage->actual_departure,
                'actual_arrival' => $latestVoyage->actual_arrival,
                'updated_at' => $latestVoyage->updated_at,
                'fuel_summary' => [
                    'count' => FuelLog::where('voyage_id', $latestVoyage->id)->count(),
                    'liters' => (float) FuelLog::where('voyage_id', $latestVoyage->id)->sum('liters'),
                    'cost' => (float) FuelLog::where('voyage_id', $latestVoyage->id)->sum('cost'),
                    'anomaly_count' => FuelLog::where('voyage_id', $latestVoyage->id)
                        ->where('analysis_status', 'tidak_normal')->count(),
                ],
                'allowed_transitions' => $nextCodes,
                'transition_guidance' => collect($guidanceTargets)->mapWithKeys(fn ($target) => [
                    $target => [
                        'label' => \App\Services\VoyageWorkflowService::statusLabel($target),
                        'blockers' => $workflow->blockersFor($latestVoyage, $target),
                        'is_backward' => \App\Services\VoyageWorkflowService::isBackwardTransition($latestVoyage->voyage_status, $target),
                        'requires_standby' => $target === 'standby_bbm',
                        'allows_reporting' => in_array($target, ['departed', 'in_transit', 'arrived'], true)
                            || in_array($latestVoyage->voyage_status, ['departed', 'in_transit', 'arrived'], true),
                        'preparation_checklist' => $workflow->preparationChecklist($latestVoyage, $target),
                    ],
                ])->all(),
            ] : null,
            'statusOptions' => $workflow->statusOptions(),
            'voyageEvents' => $latestVoyage
                ? $latestVoyage->events()->with('user')->orderBy('occurred_at')->orderBy('id')->get()
                    ->map(fn ($event) => [
                        'id' => $event->id,
                        'event_type' => $event->event_type,
                        'occurred_at' => $event->occurred_at,
                        'user_name' => $event->user?->name ?? ($event->payload['user_name'] ?? null),
                        'source' => $event->source,
                        'description' => $event->description,
                        'payload' => $event->payload,
                        'from_status' => $event->payload['from'] ?? null,
                        'to_status' => $event->payload['to'] ?? null,
                        'from_label' => $event->payload['from_label'] ?? null,
                        'to_label' => $event->payload['to_label'] ?? null,
                        'reason' => $event->payload['reason'] ?? null,
                        'is_backward' => (bool) ($event->payload['is_backward'] ?? false),
                    ])->values()
                : [],
        ]);
    }

    private function kondisiProps(): array
    {
        return [
            'conditions' => VesselCondition::with(['vessel', 'user'])
                ->orderByDesc('checked_at')->limit(40)->get()
                ->map(fn ($c) => [
                    'id' => $c->id,
                    'vessel_id' => $c->vessel_id,
                    'vessel_name' => $c->vessel?->vessel_name,
                    'checked_at' => $c->checked_at,
                    'score' => $c->score,
                    'notes' => $c->notes,
                    'checklist' => $c->checklist,
                    'checked_by_name' => $c->user?->name,
                ]),
            'vessels' => Vessel::orderBy('vessel_name')->get(['id', 'vessel_name']),
        ];
    }

    private function servisProps(): array
    {
        return [
            'services' => Service::with(['vessel', 'serviceItems.item'])
                ->orderByDesc('start_date')->limit(50)->get()
                ->map(fn ($s) => [
                    'id' => $s->id,
                    'vessel_id' => $s->vessel_id,
                    'vessel_name' => $s->vessel?->vessel_name,
                    'type' => $s->type,
                    'title' => $s->title,
                    'start_date' => $s->start_date,
                    'end_date' => $s->end_date,
                    'workshop' => $s->workshop,
                    'cost' => $s->cost,
                    'status' => $s->status,
                    'items' => $s->serviceItems->map(fn ($i) => [
                        'item_id' => $i->item_id, 'item_name' => $i->item?->name, 'qty' => $i->qty,
                    ]),
                ]),
            'vessels' => Vessel::orderBy('vessel_name')->get(['id', 'vessel_name']),
            'items' => \App\Models\InventoryItem::orderBy('name')
                ->get(['id', 'sku', 'name', 'unit'])
                ->map(fn ($i) => [
                    'id' => $i->id, 'sku' => $i->sku, 'name' => $i->name, 'unit' => $i->unit,
                    'stok_kantor' => InventoryBalance::where('item_id', $i->id)
                        ->where('location_type', 'kantor')->sum('qty'),
                ]),
        ];
    }

    private function bbmProps(): array
    {
        $logs = \App\Models\FuelLog::with(['vessel', 'voyage'])
            ->orderByDesc('trip_date')->orderByDesc('id')->limit(100)->get()
            ->map(fn ($f) => [
                'id' => $f->id,
                'vessel_id' => $f->vessel_id,
                'vessel_name' => $f->vessel?->vessel_name,
                'trip_date' => $f->trip_date,
                'route' => $f->route,
                'cargo_type' => $f->cargo_type,
                'duration_hours' => $f->duration_hours,
                'distance_nm' => $f->distance_nm,
                'liters' => $f->liters,
                'cost' => $f->cost,
                'lph' => $f->duration_hours > 0 ? round($f->liters / $f->duration_hours, 2) : 0,
                'baseline_lph' => $f->baseline_lph_snapshot,
                'analysis_status' => $f->analysis_status,
                'analysis_diff_pct' => $f->analysis_diff_pct,
                'explanation_note' => $f->explanation_note,
                'weather_condition' => $f->weather_condition,
                'speed_knots' => $f->speed_knots,
                'delay_hours' => $f->delay_hours,
                'voyage_id' => $f->voyage_id,
                'voyage_code' => $f->voyage?->voyage_code,
            ]);

        $monthLogs = \App\Models\FuelLog::whereMonth('trip_date', now()->month)
            ->whereYear('trip_date', now()->year);

        return [
            'logs' => $logs,
            'vessels' => Vessel::whereNotNull('fuel_baseline_lph')
                ->orderBy('vessel_name')
                ->get(['id', 'vessel_name', 'fuel_baseline_lph', 'vessel_type']),
            'voyages' => Voyage::orderByDesc('id')->limit(40)->get(['id', 'voyage_code', 'vessel_id']),
            'kpis' => [
                'liter_bulan' => (float) (clone $monthLogs)->sum('liters'),
                'biaya_bulan' => (float) (clone $monthLogs)->sum('cost'),
                'anomali' => \App\Models\FuelLog::where('analysis_status', 'tidak_normal')->count(),
                'trip_bulan' => (clone $monthLogs)->count(),
            ],
        ];
    }

    private function checklistProps(): array
    {
        $voyages = Voyage::with(['vessel', 'checklists'])
            ->whereIn('voyage_status', ['document_preparation', 'internal_review', 'awaiting_external_approval', 'planned'])
            ->orderByDesc('planned_departure')->limit(30)->get()
            ->map(fn ($v) => [
                'id' => $v->id,
                'voyage_code' => $v->voyage_code,
                'vessel_name' => $v->vessel?->vessel_name,
                'voyage_status' => $v->voyage_status,
                'planned_departure' => $v->planned_departure,
                'wajib_total' => $v->checklists->where('applicability', 'wajib')->count(),
                'wajib_terpenuhi' => $v->checklists->where('applicability', 'wajib')
                    ->where('completion_status', 'terpenuhi')->count(),
                'kondisional' => $v->checklists->where('applicability', 'kondisional')->count(),
            ]);

        return ['checklistVoyages' => $voyages];
    }

    private function logsProps(): array
    {
        return [
            'voyageEvents' => VoyageEvent::with(['voyage.vessel', 'user'])
                ->whereIn('event_type', ['departed', 'arrived', 'cancelled', 'delayed', 'passenger_change', 'closed'])
                ->orderByDesc('occurred_at')->limit(60)->get()
                ->map(fn ($e) => [
                    'id' => $e->id,
                    'voyage_code' => $e->voyage?->voyage_code,
                    'vessel_name' => $e->voyage?->vessel?->vessel_name,
                    'event_type' => $e->event_type,
                    'description' => $e->description,
                    'occurred_at' => $e->occurred_at,
                    'user_name' => $e->user?->name,
                ]),
        ];
    }

    public function storeCondition(Request $request)
    {
        Gate::authorize('operations.manage');

        $data = $request->validate([
            'vessel_id' => ['required', 'exists:vessels,id'],
            'checked_at' => ['required', 'date'],
            'score' => ['required', 'integer', 'between:0,100'],
            'notes' => ['nullable', 'string', 'max:1000'],
            'mesin' => ['required', 'in:baik,cukup,perlu_perbaikan'],
            'navigasi' => ['required', 'in:baik,cukup,perlu_perbaikan'],
            'keselamatan' => ['required', 'in:baik,cukup,perlu_perbaikan'],
            'dek' => ['required', 'in:baik,cukup,perlu_perbaikan'],
            'kamar' => ['required', 'in:baik,cukup,perlu_perbaikan'],
        ]);

        VesselCondition::create([
            'vessel_id' => $data['vessel_id'],
            'checked_at' => $data['checked_at'],
            'score' => $data['score'],
            'notes' => $data['notes'] ?? null,
            'checklist' => [
                'mesin' => $data['mesin'],
                'navigasi' => $data['navigasi'],
                'keselamatan' => $data['keselamatan'],
                'dek' => $data['dek'],
                'kamar' => $data['kamar'],
            ],
            'checked_by' => auth()->id(),
        ]);

        AuditService::log('condition_checked', 'vessel', $data['vessel_id'], null, $data, 'Pemeriksaan kondisi kapal');

        return back()->with('success', 'Hasil pemeriksaan kondisi tersimpan.');
    }

    public function storeService(Request $request)
    {
        Gate::authorize('operations.manage');

        $this->normalizeCurrencyInput($request, 'cost');

        $data = $request->validate([
            'vessel_id' => ['required', 'exists:vessels,id'],
            'type' => ['required', 'in:rutin,urgent,drydock,pemeriksaan'],
            'title' => ['required', 'string', 'max:180'],
            'start_date' => ['required', 'date'],
            'end_date' => ['nullable', 'date'],
            'workshop' => ['nullable', 'string', 'max:120'],
            'cost' => ['nullable', 'numeric', 'min:0'],
            'status' => ['required', 'in:rencana,proses,selesai'],
            'notes' => ['nullable', 'string', 'max:1000'],
            'items' => ['nullable', 'array'],
            'items.*.item_id' => ['required', 'exists:inventory_items,id'],
            'items.*.qty' => ['required', 'numeric', 'min:0.01'],
        ]);

        $service = DB::transaction(function () use ($data) {
            $service = Service::create(collect($data)->except('items')->all());

            foreach ($data['items'] ?? [] as $item) {
                ServiceItem::create([
                    'service_id' => $service->id,
                    'item_id' => $item['item_id'],
                    'qty' => $item['qty'],
                ]);

                // Saat servis selesai → kurangi stok kantor & catat mutasi
                if ($data['status'] === 'selesai') {
                    $balance = InventoryBalance::where('item_id', $item['item_id'])
                        ->where('location_type', 'kantor')
                        ->lockForUpdate()
                        ->first();
                    if ($balance) {
                        $balance->decrement('qty', $item['qty']);
                    }
                    InventoryMovement::create([
                        'item_id' => $item['item_id'],
                        'type' => 'keluar',
                        'qty' => $item['qty'],
                        'from_location' => 'kantor',
                        'ref_type' => 'service',
                        'ref_id' => $service->id,
                        'movement_date' => now()->toDateString(),
                        'user_id' => auth()->id(),
                        'notes' => "Pemakaian untuk servis: {$service->title}",
                    ]);
                }
            }

            return $service;
        });

        AuditService::log('service_created', 'vessel', $data['vessel_id'], null, $data, "Servis baru: {$service->title}");

        return back()->with('success', 'Catatan servis tersimpan'.($data['status'] === 'selesai' ? ' & stok sparepart dipotong.' : '.'));
    }

    public function storeFuel(Request $request)
    {
        Gate::authorize('operations.manage');

        $this->normalizeCurrencyInput($request, 'cost');

        $data = $request->validate([
            'vessel_id' => ['required', 'exists:vessels,id'],
            'voyage_id' => ['nullable', 'exists:voyages,id'],
            'trip_date' => ['required', 'date'],
            'route' => ['nullable', 'string', 'max:180'],
            'cargo_type' => ['nullable', 'string', 'max:60'],
            'duration_hours' => ['required', 'numeric', 'min:0.1'],
            'distance_nm' => ['nullable', 'numeric', 'min:0'],
            'liters' => ['required', 'numeric', 'min:0.1'],
            'cost' => ['nullable', 'numeric', 'min:0'],
            'weather_condition' => ['nullable', 'string', 'max:120'],
            'speed_knots' => ['nullable', 'numeric', 'min:0'],
            'delay_hours' => ['nullable', 'numeric', 'min:0'],
            'explanation' => ['nullable', 'string', 'max:1000'],
        ]);

        $analysis = app(FuelAnalysisService::class);
        $vessel = Vessel::findOrFail($data['vessel_id']);
        $voyage = $this->resolveFuelVoyage(
            ! empty($data['voyage_id']) ? (int) $data['voyage_id'] : null,
            $vessel,
        );

        $preview = $analysis->analyze(
            (float) $data['liters'],
            (float) $data['duration_hours'],
            $vessel->fuel_baseline_lph,
        );

        if ($preview['status'] === 'tidak_normal' && empty($data['explanation'])) {
            throw ValidationException::withMessages([
                'explanation' => 'Konsumsi Tidak Normal ('.$preview['diff_pct'].'%) memerlukan catatan penjelasan.',
            ]);
        }

        $route = filled($data['route'] ?? null)
            ? $data['route']
            : ($voyage
                ? trim(($voyage->origin ?? '').' -> '.($voyage->destination ?? ''), ' -')
                : 'Monitoring '.$vessel->vessel_name);
        $cargoType = filled($data['cargo_type'] ?? null)
            ? $data['cargo_type']
            : $voyage?->cargo->first()?->commodity_type;

        $analysis->record(
            $vessel,
            $data['trip_date'],
            $route,
            $cargoType,
            (float) $data['duration_hours'],
            isset($data['distance_nm']) && $data['distance_nm'] !== null ? (float) $data['distance_nm'] : null,
            (float) $data['liters'],
            (float) ($data['cost'] ?? 0),
            $data['explanation'] ?? null,
            $voyage?->id,
            $data['weather_condition'] ?? null,
            ! empty($data['speed_knots']) ? (float) $data['speed_knots'] : null,
            ! empty($data['delay_hours']) ? (float) $data['delay_hours'] : null,
        );

        $data['voyage_id'] = $voyage?->id;
        $data['cargo_type'] = $cargoType;
        AuditService::log('fuel_logged', 'vessel', $vessel->id, null, $data, 'Log trip BBM'.($voyage ? " (voyage {$voyage->voyage_code})" : ''), null, null, null);

        return back()->with('success', 'Trip BBM tercatat'.($voyage ? " untuk voyage {$voyage->voyage_code}" : '').' - analisis: '.mb_strtoupper($preview['status']).' ('.$preview['diff_pct'].'%).');
    }

    // ===== CRUD tambahan (Fase A) =====

    public function updateCondition(Request $request, VesselCondition $condition)
    {
        Gate::authorize('operations.manage');

        $data = $request->validate([
            'vessel_id' => ['required', 'exists:vessels,id'],
            'checked_at' => ['required', 'date'],
            'score' => ['required', 'integer', 'between:0,100'],
            'notes' => ['nullable', 'string', 'max:1000'],
            'mesin' => ['required', 'in:baik,cukup,perlu_perbaikan'],
            'navigasi' => ['required', 'in:baik,cukup,perlu_perbaikan'],
            'keselamatan' => ['required', 'in:baik,cukup,perlu_perbaikan'],
            'dek' => ['required', 'in:baik,cukup,perlu_perbaikan'],
            'kamar' => ['required', 'in:baik,cukup,perlu_perbaikan'],
        ]);

        $before = $condition->only(['score', 'notes', 'checklist']);
        $condition->update([
            'vessel_id' => $data['vessel_id'],
            'checked_at' => $data['checked_at'],
            'score' => $data['score'],
            'notes' => $data['notes'] ?? null,
            'checklist' => [
                'mesin' => $data['mesin'],
                'navigasi' => $data['navigasi'],
                'keselamatan' => $data['keselamatan'],
                'dek' => $data['dek'],
                'kamar' => $data['kamar'],
            ],
        ]);

        AuditService::log('condition_updated', 'vessel', $condition->vessel_id, $before, $data, 'Pemeriksaan kondisi diperbarui');

        return back()->with('success', 'Pemeriksaan kondisi diperbarui.');
    }

    public function deleteCondition(VesselCondition $condition)
    {
        Gate::authorize('operations.manage');

        AuditService::log('condition_deleted', 'vessel', $condition->vessel_id, $condition->toArray(), null, 'Pemeriksaan kondisi dihapus');
        $condition->delete();

        return back()->with('success', 'Pemeriksaan kondisi dihapus.');
    }

    public function updateService(Request $request, Service $service)
    {
        Gate::authorize('operations.manage');

        $this->normalizeCurrencyInput($request, 'cost');

        $data = $request->validate([
            'vessel_id' => ['required', 'exists:vessels,id'],
            'type' => ['required', 'in:rutin,urgent,drydock,pemeriksaan'],
            'title' => ['required', 'string', 'max:180'],
            'start_date' => ['required', 'date'],
            'end_date' => ['nullable', 'date'],
            'workshop' => ['nullable', 'string', 'max:120'],
            'cost' => ['nullable', 'numeric', 'min:0'],
            'status' => ['required', 'in:rencana,proses,selesai'],
            'notes' => ['nullable', 'string', 'max:1000'],
            'items' => ['nullable', 'array'],
            'items.*.item_id' => ['required', 'exists:inventory_items,id'],
            'items.*.qty' => ['required', 'numeric', 'min:0.01'],
        ]);

        $wasSelesai = $service->status === 'selesai';
        $before = $service->only(['title', 'status', 'cost', 'type']);

        DB::transaction(function () use ($data, $service, $wasSelesai) {
            $becomesSelesai = $data['status'] === 'selesai';

            // Balikkan pemotongan stok lama bila sebelumnya sudah selesai
            if ($wasSelesai) {
                foreach ($service->serviceItems as $old) {
                    $this->restoreStock($old->item_id, $old->qty, 'Penyesuaian: servis dibatalkan/diedit', $service);
                }
            }
            $service->serviceItems()->delete();

            $service->update(collect($data)->except('items')->all());

            foreach ($data['items'] ?? [] as $item) {
                ServiceItem::create([
                    'service_id' => $service->id,
                    'item_id' => $item['item_id'],
                    'qty' => $item['qty'],
                ]);
                if ($becomesSelesai) {
                    $this->consumeStock($item['item_id'], $item['qty'], "Pemakaian servis: {$service->title}", $service);
                }
            }
        });

        AuditService::log('service_updated', 'vessel', $service->vessel_id, $before, $data, "Servis diperbarui: {$service->title}");

        return back()->with('success', 'Catatan servis diperbarui.');
    }

    public function deleteService(Service $service)
    {
        Gate::authorize('operations.manage');

        $before = $service->only(['title', 'status', 'cost', 'type']);
        $status = $service->status;

        DB::transaction(function () use ($service, $status) {
            if ($status === 'selesai') {
                foreach ($service->serviceItems as $old) {
                    $this->restoreStock($old->item_id, $old->qty, 'Penyesuaian: catatan servis dihapus', $service);
                }
            }
            $service->serviceItems()->delete();
            $service->delete();
        });

        AuditService::log('service_deleted', 'vessel', $service->vessel_id, $before, null, 'Catatan servis dihapus (stok dipulihkan bila ada)');

        return back()->with('success', 'Catatan servis dihapus.');
    }

    public function updateFuel(Request $request, FuelLog $fuel)
    {
        Gate::authorize('operations.manage');

        $this->normalizeCurrencyInput($request, 'cost');

        $data = $request->validate([
            'vessel_id' => ['required', 'exists:vessels,id'],
            'voyage_id' => ['nullable', 'exists:voyages,id'],
            'trip_date' => ['required', 'date'],
            'route' => ['nullable', 'string', 'max:180'],
            'cargo_type' => ['nullable', 'string', 'max:60'],
            'duration_hours' => ['required', 'numeric', 'min:0.1'],
            'distance_nm' => ['nullable', 'numeric', 'min:0'],
            'liters' => ['required', 'numeric', 'min:0.1'],
            'cost' => ['nullable', 'numeric', 'min:0'],
            'weather_condition' => ['nullable', 'string', 'max:120'],
            'speed_knots' => ['nullable', 'numeric', 'min:0'],
            'delay_hours' => ['nullable', 'numeric', 'min:0'],
            'explanation' => ['nullable', 'string', 'max:1000'],
        ]);

        $vessel = Vessel::findOrFail($data['vessel_id']);
        $voyageProvided = array_key_exists('voyage_id', $request->all());
        $requestedVoyageId = $voyageProvided
            ? ($request->filled('voyage_id') ? (int) $data['voyage_id'] : null)
            : ($fuel->voyage_id ? (int) $fuel->voyage_id : null);
        $voyage = $this->resolveFuelVoyage($requestedVoyageId, $vessel);
        $oldVoyageId = $fuel->voyage_id ? (int) $fuel->voyage_id : null;

        $fuelService = app(FuelAnalysisService::class);
        $analysis = $fuelService->analyze(
            (float) $data['liters'],
            (float) $data['duration_hours'],
            $vessel->fuel_baseline_lph,
        );

        if ($analysis['status'] === 'tidak_normal' && empty($data['explanation'])) {
            return back()->withInput()
                ->with('error', 'Konsumsi TIDAK NORMAL ('.$analysis['diff_pct'].'%) - catatan penjelasan wajib diisi.');
        }

        $route = filled($data['route'] ?? null)
            ? $data['route']
            : ($voyage
                ? trim(($voyage->origin ?? '').' -> '.($voyage->destination ?? ''), ' -')
                : $fuel->route);
        $cargoType = filled($data['cargo_type'] ?? null)
            ? $data['cargo_type']
            : $voyage?->cargo->first()?->commodity_type;

        $before = $fuel->only(['route', 'liters', 'duration_hours', 'cost', 'analysis_status', 'voyage_id']);
        $fuel->update([
            'vessel_id' => $vessel->id,
            'voyage_id' => $voyage?->id,
            'trip_date' => $data['trip_date'],
            'route' => $route,
            'cargo_type' => $cargoType,
            'duration_hours' => $data['duration_hours'],
            'distance_nm' => $data['distance_nm'] ?? null,
            'liters' => $data['liters'],
            'cost' => $data['cost'] ?? 0,
            'weather_condition' => $data['weather_condition'] ?? $fuel->weather_condition,
            'speed_knots' => ! empty($data['speed_knots']) ? (float) $data['speed_knots'] : $fuel->speed_knots,
            'delay_hours' => ! empty($data['delay_hours']) ? (float) $data['delay_hours'] : $fuel->delay_hours,
            'baseline_lph_snapshot' => $vessel->fuel_baseline_lph,
            'analysis_status' => $analysis['status'],
            'analysis_diff_pct' => $analysis['diff_pct'],
            'explanation_note' => $data['explanation'] ?? null,
        ]);

        $fuelService->logVoyageEvent(
            $voyage?->id,
            sprintf(
                'Monitoring BBM diperbarui: %s L, %s jam, %s L/jam (status: %s).',
                rtrim(rtrim(number_format((float) $data['liters'], 2, '.', ''), '0'), '.'),
                rtrim(rtrim(number_format((float) $data['duration_hours'], 2, '.', ''), '0'), '.'),
                number_format($analysis['lph'], 2, '.', ''),
                strtoupper($analysis['status']),
            ),
            [
                'fuel_log_id' => $fuel->id,
                'vessel_id' => $vessel->id,
                'liters' => (float) $data['liters'],
                'analysis_status' => $analysis['status'],
                'analysis_diff_pct' => $analysis['diff_pct'],
            ],
        );
        if ($oldVoyageId !== $voyage?->id) {
            $fuelService->logVoyageEvent(
                $oldVoyageId,
                $voyage
                    ? "Monitoring BBM dipindahkan ke voyage {$voyage->voyage_code}."
                    : 'Kaitan perjalanan Monitoring BBM dilepas.',
                ['fuel_log_id' => $fuel->id, 'new_voyage_id' => $voyage?->id],
            );
        }

        AuditService::log('fuel_updated', 'vessel', $vessel->id, $before, $data, 'Log BBM diperbarui (analisis dihitung ulang, voyage & baseline tersinkron)');

        return back()->with('success', 'Log BBM diperbarui - analisis: '.mb_strtoupper($analysis['status']).' ('.$analysis['diff_pct'].'%).');
    }

    public function deleteFuel(FuelLog $fuel)
    {
        Gate::authorize('operations.manage');

        $voyageId = $fuel->voyage_id ? (int) $fuel->voyage_id : null;
        $fuelId = $fuel->id;
        $description = sprintf(
            'Monitoring BBM dihapus: %s L, %s jam (%s).',
            rtrim(rtrim(number_format((float) $fuel->liters, 2, '.', ''), '0'), '.'),
            rtrim(rtrim(number_format((float) $fuel->duration_hours, 2, '.', ''), '0'), '.'),
            $fuel->route,
        );
        AuditService::log('fuel_deleted', 'vessel', $fuel->vessel_id, $fuel->toArray(), null, 'Log BBM dihapus');
        $fuel->delete();
        app(FuelAnalysisService::class)->logVoyageEvent($voyageId, $description, ['deleted_fuel_log_id' => $fuelId]);

        return back()->with('success', 'Log BBM dihapus.');
    }

    private function resolveFuelVoyage(?int $voyageId, Vessel $vessel): ?Voyage
    {
        if (! $voyageId) {
            return null;
        }
        $voyage = Voyage::with(['relationships', 'cargo'])->find($voyageId);
        if (! $voyage) {
            throw ValidationException::withMessages(['voyage_id' => 'Perjalanan tidak ditemukan.']);
        }
        $related = (int) $voyage->vessel_id === (int) $vessel->id
            || $voyage->relationships->contains(
                fn ($relationship) => (int) $relationship->tugboat_id === (int) $vessel->id
                    || (int) $relationship->barge_id === (int) $vessel->id,
            );
        if (! $related) {
            throw ValidationException::withMessages([
                'voyage_id' => 'Perjalanan yang dipilih tidak terkait dengan kapal ini.',
            ]);
        }

        return $voyage;
    }

    private function consumeStock(int $itemId, float $qty, string $note, Service $service): void
    {
        $balance = InventoryBalance::where('item_id', $itemId)
            ->where('location_type', 'kantor')
            ->lockForUpdate()
            ->first();
        if ($balance) {
            $balance->decrement('qty', $qty);
        }
        InventoryMovement::create([
            'item_id' => $itemId,
            'type' => 'keluar',
            'qty' => $qty,
            'from_location' => 'kantor',
            'ref_type' => 'service',
            'ref_id' => $service->id,
            'movement_date' => now()->toDateString(),
            'user_id' => auth()->id(),
            'notes' => $note,
        ]);
    }

    private function normalizeCurrencyInput(Request $request, string $field): void
    {
        if (! $request->filled($field) || ! is_string($request->input($field))) {
            return;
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

    private function restoreStock(int $itemId, float $qty, string $note, Service $service): void
    {
        $balance = InventoryBalance::where('item_id', $itemId)
            ->where('location_type', 'kantor')
            ->lockForUpdate()
            ->first();
        if ($balance) {
            $balance->increment('qty', $qty);
        } else {
            InventoryBalance::create(['item_id' => $itemId, 'location_type' => 'kantor', 'qty' => $qty]);
        }
        InventoryMovement::create([
            'item_id' => $itemId,
            'type' => 'penyesuaian',
            'qty' => $qty,
            'to_location' => 'kantor',
            'ref_type' => 'service',
            'ref_id' => $service->id,
            'movement_date' => now()->toDateString(),
            'user_id' => auth()->id(),
            'notes' => $note,
        ]);
    }
}
