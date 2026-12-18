<?php

namespace App\Http\Controllers;

use App\Models\Vessel;
use App\Services\ModuleAccessService;
use App\Services\ReportExportService;
use App\Services\ReportService;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class ReportsController extends Controller
{
    public function index(Request $request, ReportService $reports): Response
    {
        abort_unless($request->user()?->can('reports.view'), 403);

        $user = $request->user();
        $allowedTabs = ModuleAccessService::reportTabs($user);
        if (count($allowedTabs) === 0) {
            abort(403, 'Anda tidak memiliki akses ke laporan.');
        }

        $tab = $request->string('tab')->toString() ?: $allowedTabs[0];
        if (! in_array($tab, $allowedTabs, true)) {
            $tab = $allowedTabs[0];
        }
        $vesselId = $request->integer('vessel_id');
        $from = $request->string('from')->toString() ?: now()->startOfYear()->toDateString();
        $to = $request->string('to')->toString() ?: now()->toDateString();

        $data = $tab === 'ekspor'
            ? ['rows' => [], 'summary' => []]
            : $reports->forTab($tab, $vesselId, $from, $to);

        $allowedLabels = ModuleAccessService::reportLabels($user);
        $exportLabels = array_values(array_filter(
            ReportExportService::catalog(),
            fn ($item) => in_array($item['key'], $allowedLabels, true),
        ));

        return Inertia::render('Reports/Index', [
            'tab' => $tab,
            'allowedTabs' => $allowedTabs,
            'filters' => ['vessel_id' => $vesselId, 'from' => $from, 'to' => $to],
            'vessels' => in_array('armada', $allowedTabs, true) || in_array('perjalanan', $allowedTabs, true) || in_array('operasional', $allowedTabs, true)
                ? Vessel::orderBy('vessel_name')->get(['id', 'vessel_name', 'vessel_type'])
                : [],
            'exportLabels' => $exportLabels,
            'canBatch' => (bool) $user->canBatch(),
            ...$data,
        ]);
    }
}
