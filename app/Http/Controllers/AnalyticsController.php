<?php

namespace App\Http\Controllers;

use App\Models\Vessel;
use App\Services\AnalyticsExportService;
use App\Services\AnalyticsService;
use App\Services\BatchExportLogger;
use App\Services\ModuleAccessService;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class AnalyticsController extends Controller
{
    /** @return array{from: string, to: string, vessel_id: int} */
    private function filters(Request $request): array
    {
        $validated = $request->validate([
            'vessel_id' => ['nullable', 'integer'],
            'from' => ['nullable', 'date'],
            'to' => ['nullable', 'date'],
        ]);

        $from = ! empty($validated['from']) ? Carbon::parse($validated['from'])->toDateString() : now()->startOfYear()->toDateString();
        $to = ! empty($validated['to']) ? Carbon::parse($validated['to'])->toDateString() : now()->toDateString();

        return [
            'vessel_id' => (int) ($validated['vessel_id'] ?? 0),
            'from' => $from,
            'to' => $to,
        ];
    }

    public function index(Request $request, AnalyticsService $analytics): Response
    {
        abort_unless($request->user()?->can('menu.analytics'), 403);
        $user = $request->user();
        $allowedTabs = ModuleAccessService::analyticsTabs($user);
        if (count($allowedTabs) === 0) {
            abort(403, 'Anda tidak memiliki akses ke analitik.');
        }
        $canFull = ModuleAccessService::canFullAnalytics($user);

        $filters = $this->filters($request);
        $data = ModuleAccessService::filterAnalyticsData(
            $analytics->build($filters['from'], $filters['to'], $filters['vessel_id']),
            $allowedTabs
        );
        $filters['from'] = $data['meta']['from'] ?? $filters['from'];
        $filters['to'] = $data['meta']['to'] ?? $filters['to'];

        $query = array_filter([
            'vessel_id' => $filters['vessel_id'] ?: null,
            'from' => $filters['from'],
            'to' => $filters['to'],
        ]);

        $catalog = array_values(array_filter(
            AnalyticsExportService::catalog(),
            fn ($item) => in_array($item['key'], $allowedTabs, true),
        ));

        $labelUrls = [];
        foreach ($catalog as $item) {
            $labelUrls[$item['key']] = route('analytics.export.pdf', ['label' => $item['key']] + $query);
        }

        return Inertia::render('Analytics/Index', [
            'analytics' => $data,
            'filters' => $filters,
            'allowedTabs' => $allowedTabs,
            'canFullExport' => $canFull,
            'vessels' => Vessel::orderBy('vessel_name')->get(['id', 'vessel_name', 'vessel_type']),
            'exportLabels' => $catalog,
            'canBatch' => (bool) $user->canBatch(),
            'exportUrls' => [
                'pdf' => route('analytics.export.pdf', ['label' => AnalyticsExportService::FULL_LABEL] + $query),
                'xlsx' => route('analytics.export.xlsx', $query),
                'batch' => route('analytics.export.batch'),
                'labels' => $labelUrls,
            ],
        ]);
    }

    public function exportPdf(Request $request, AnalyticsService $analytics, AnalyticsExportService $exports, ?string $label = null)
    {
        abort_unless($request->user()?->can('menu.analytics'), 403);
        $user = $request->user();
        $allowedTabs = ModuleAccessService::analyticsTabs($user);
        abort_if(count($allowedTabs) === 0, 403, 'Anda tidak memiliki akses ke analitik.');

        $label = $label ?: AnalyticsExportService::FULL_LABEL;
        abort_unless(AnalyticsExportService::isValidLabel($label), 404);
        $isFull = $label === AnalyticsExportService::FULL_LABEL;
        if ($isFull) {
            abort_unless($user->canBatch(), 403, 'Export PDF lengkap hanya tersedia untuk Developer.');
        } else {
            abort_unless(in_array($label, $allowedTabs, true), 403, 'Bagian analitik ini tidak tersedia untuk role Anda.');
        }

        $filters = $this->filters($request);
        $data = ModuleAccessService::filterAnalyticsData(
            $analytics->build($filters['from'], $filters['to'], $filters['vessel_id']),
            $allowedTabs
        );
        $result = $exports->pdf($label, $data, $isFull ? $allowedTabs : null);

        return response($result['content'], 200, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => 'attachment; filename="'.$result['filename'].'"',
        ]);
    }

    public function exportXlsx(Request $request, AnalyticsService $analytics, AnalyticsExportService $exports)
    {
        abort_unless($request->user()?->can('menu.analytics'), 403);
        abort_unless(ModuleAccessService::canFullAnalytics($request->user()), 403, 'Export Excel lengkap hanya tersedia untuk peran dengan akses seluruh analitik.');

        $filters = $this->filters($request);
        $data = $analytics->build($filters['from'], $filters['to'], $filters['vessel_id']);
        $result = $exports->xlsx($data);

        return response($result['content'], 200, [
            'Content-Type' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            'Content-Disposition' => 'attachment; filename="'.$result['filename'].'"',
        ]);
    }

    /** Batch beberapa label analitik ke satu ZIP - KHUSUS DEVELOPER. */
    public function exportBatch(Request $request, AnalyticsService $analytics, AnalyticsExportService $exports)
    {
        abort_unless($request->user()?->canBatch() && $request->user()->can('reports.batch_export'), 403, 'Batch export hanya diizinkan untuk Developer.');

        $request->validate([
            'labels' => ['required', 'array', 'min:1'],
            'labels.*' => ['string', 'in:'.implode(',', array_keys(AnalyticsExportService::LABELS))],
        ]);

        $filters = $this->filters($request);
        $data = $analytics->build($filters['from'], $filters['to'], $filters['vessel_id']);
        $labels = array_values((array) $request->input('labels', []));
        $result = $exports->batch($labels, $data);

        BatchExportLogger::log($request, 'analytics', 'zip', [
            'labels' => $labels,
            'vessel_id' => $filters['vessel_id'] ?: null,
            'from' => $filters['from'],
            'to' => $filters['to'],
        ], count($labels), $result['filename']);

        return response()
            ->download($result['path'], $result['filename'], ['Content-Type' => 'application/zip'])
            ->deleteFileAfterSend(true);
    }
}
