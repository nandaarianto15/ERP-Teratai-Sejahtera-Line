<?php

namespace App\Http\Controllers;

use App\Services\BatchExportLogger;
use App\Services\ModuleAccessService;
use App\Services\ReportExportService;
use Illuminate\Http\Request;

class ReportExportController extends Controller
{
    public function __construct(private ReportExportService $exports) {}

    /** Unduh satu label laporan sebagai PDF bertemplate (individual). */
    public function pdf(Request $request, string $label)
    {
        $this->authorize('reports.view');

        abort_unless(ReportExportService::isValidLabel($label), 404);
        abort_unless(in_array($label, ModuleAccessService::reportLabels($request->user()), true), 403, 'Label laporan ini tidak tersedia untuk role Anda.');

        $request->validate([
            'vessel_id' => ['nullable', 'integer'],
            'from' => ['nullable', 'date'],
            'to' => ['nullable', 'date'],
            'period' => ['nullable', 'date_format:Y-m'],
        ]);

        $filters = $this->exports->filters($request->only(['vessel_id', 'from', 'to', 'period']));
        $result = $this->exports->pdf($label, $filters);

        return response($result['content'], 200, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => 'attachment; filename="'.$result['filename'].'"',
        ]);
    }

    /**
     * Batch export beberapa/semua label ke satu ZIP - KHUSUS DEVELOPER.
     * Setiap aktivitas batch dicatat ke riwayat batch export & audit trail.
     */
    public function batch(Request $request)
    {
        abort_unless($request->user()?->canBatch() && $request->user()->can('reports.batch_export'), 403, 'Batch export hanya diizinkan untuk Developer.');

        $request->validate([
            'labels' => ['required', 'array', 'min:1'],
            'labels.*' => ['string', 'in:'.implode(',', array_keys(ReportExportService::LABELS))],
            'vessel_id' => ['nullable', 'integer'],
            'from' => ['nullable', 'date'],
            'to' => ['nullable', 'date'],
            'period' => ['nullable', 'date_format:Y-m'],
        ]);

        $filters = $this->exports->filters($request->only(['vessel_id', 'from', 'to', 'period']));
        $labels = array_values((array) $request->input('labels', []));
        $result = $this->exports->batch($labels, $filters);

        BatchExportLogger::log($request, 'reports', 'zip', [
            'labels' => $labels,
            'vessel_id' => $filters['vessel_id'] ?? null,
            'from' => $filters['from'] ?? null,
            'to' => $filters['to'] ?? null,
            'period' => $filters['period'] ?? null,
        ], count($labels), $result['filename']);

        return response()
            ->download($result['path'], $result['filename'], ['Content-Type' => 'application/zip'])
            ->deleteFileAfterSend(true);
    }
}
