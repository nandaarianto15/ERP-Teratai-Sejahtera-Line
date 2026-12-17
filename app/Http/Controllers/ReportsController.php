<?php

namespace App\Http\Controllers;

use App\Models\Vessel;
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

        $tab = $request->string('tab')->toString() ?: 'armada';
        $vesselId = $request->integer('vessel_id');
        $from = $request->string('from')->toString() ?: now()->startOfYear()->toDateString();
        $to = $request->string('to')->toString() ?: now()->toDateString();

        $data = $reports->forTab($tab, $vesselId, $from, $to);

        return Inertia::render('Reports/Index', [
            'tab' => $tab,
            'filters' => ['vessel_id' => $vesselId, 'from' => $from, 'to' => $to],
            'vessels' => Vessel::orderBy('vessel_name')->get(['id', 'vessel_name', 'vessel_type']),
            'exportLabels' => ReportExportService::catalog(),
            'canBatch' => (bool) $request->user()?->canBatch(),
            ...$data,
        ]);
    }
}
