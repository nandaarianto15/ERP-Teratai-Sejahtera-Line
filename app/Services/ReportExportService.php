<?php

namespace App\Services;

use App\Exports\MasterTrackerExport;
use App\Exports\MonthlyReportExport;
use App\Exports\OutstandingExport;
use App\Exports\RekapNotaExport;
use App\Models\Vessel;
use App\Services\Generators\DocumentGeneratorService;
use Barryvdh\DomPDF\Facade\Pdf;
use Carbon\Carbon;
use Maatwebsite\Excel\Excel as ExcelWriter;
use Maatwebsite\Excel\Facades\Excel;

/**
 * Export laporan: satu label = satu template dokumen khusus (PDF),
 * label register juga tersedia dalam format Excel resmi. Batch export
 * membungkus seluruh label terpilih ke satu berkas ZIP.
 */
class ReportExportService
{
    /** Katalog label export; urutan ini dipakai pada katalog & batch ZIP. */
    public const LABELS = [
        'armada' => [
            'label' => 'Laporan Armada',
            'filename' => 'Laporan_Armada',
            'group' => 'laporan',
            'description' => 'Status operasional dan kelengkapan dokumen seluruh kapal.',
            'excel' => null,
            'orientation' => 'landscape',
        ],
        'dokumen' => [
            'label' => 'Laporan Dokumen',
            'filename' => 'Laporan_Dokumen',
            'group' => 'laporan',
            'description' => 'Register dokumen aktif beserta verifikasi dan masa berlaku.',
            'excel' => null,
            'orientation' => 'portrait',
        ],
        'perjalanan' => [
            'label' => 'Laporan Perjalanan',
            'filename' => 'Laporan_Perjalanan',
            'group' => 'laporan',
            'description' => 'Daftar voyage pada periode terpilih beserta status dan biaya.',
            'excel' => null,
            'orientation' => 'portrait',
        ],
        'operasional' => [
            'label' => 'Laporan Operasional',
            'filename' => 'Laporan_Operasional',
            'group' => 'laporan',
            'description' => 'Konsumsi BBM, biaya operasional, dan analisis anomali.',
            'excel' => null,
            'orientation' => 'landscape',
        ],
        'master-tracker' => [
            'label' => 'Master Tracker TB & BG',
            'filename' => 'Master_Tracker_TB_BG',
            'group' => 'register',
            'description' => 'Tracker masa berlaku dan endorsement dokumen per kapal.',
            'excel' => 'master-tracker',
            'orientation' => 'landscape',
        ],
        'monthly' => [
            'label' => 'Monthly Document Report',
            'filename' => 'Monthly_Document_Report',
            'group' => 'register',
            'description' => 'Dokumen kedaluwarsa dan endorsement pada bulan terpilih.',
            'excel' => 'monthly',
            'orientation' => 'landscape',
        ],
        'rekap-nota' => [
            'label' => 'Rekap Nota',
            'filename' => 'Rekap_Nota',
            'group' => 'register',
            'description' => 'Rekap bill per toko pada rentang tanggal terpilih.',
            'excel' => 'rekap-nota',
            'orientation' => 'portrait',
        ],
        'outstanding' => [
            'label' => 'Outstanding',
            'filename' => 'Outstanding',
            'group' => 'register',
            'description' => 'Rencana pembayaran yang belum lunas.',
            'excel' => 'outstanding',
            'orientation' => 'portrait',
        ],
    ];

    public function __construct(
        private ReportService $reports,
        private DocumentGeneratorService $letterhead,
    ) {}

    /** @return array<int, array<string, mixed>> */
    public static function catalog(): array
    {
        $items = [];
        foreach (self::LABELS as $key => $meta) {
            $items[] = [
                'key' => $key,
                'label' => $meta['label'],
                'filename' => $meta['filename'],
                'group' => $meta['group'],
                'description' => $meta['description'],
                'has_excel' => $meta['excel'] !== null,
            ];
        }

        return $items;
    }

    public static function isValidLabel(string $label): bool
    {
        return array_key_exists($label, self::LABELS);
    }

    /**
     * Normalisasi filter export (sama dengan filter halaman Laporan).
     *
     * @param  array<string, mixed>  $input
     * @return array{vessel_id: int, from: string, to: string, period: string}
     */
    public function filters(array $input): array
    {
        $from = ! empty($input['from']) ? Carbon::parse($input['from'])->toDateString() : now()->startOfYear()->toDateString();
        $to = ! empty($input['to']) ? Carbon::parse($input['to'])->toDateString() : now()->toDateString();
        $period = ! empty($input['period']) ? (string) $input['period'] : Carbon::parse($from)->format('Y-m');

        return [
            'vessel_id' => (int) ($input['vessel_id'] ?? 0),
            'from' => $from,
            'to' => $to,
            'period' => $period,
        ];
    }

    /**
     * Generate PDF satu label laporan dengan template dokumen khusus.
     *
     * @param  array{vessel_id: int, from: string, to: string, period: string}  $filters
     * @return array{content: string, filename: string}
     */
    public function pdf(string $label, array $filters): array
    {
        abort_unless(self::isValidLabel($label), 404);

        $this->ensureMemoryLimit(256);

        $meta = self::LABELS[$label];
        $vessel = $filters['vessel_id'] ? Vessel::find($filters['vessel_id']) : null;
        $periodLabel = $label === 'monthly'
            ? 'Bulan '.Carbon::parse($filters['period'].'-01')->format('m/Y')
            : Carbon::parse($filters['from'])->format('d/m/Y').' s/d '.Carbon::parse($filters['to'])->format('d/m/Y');

        $reportMeta = [
            'label' => $label,
            'title' => $meta['label'],
            'code' => 'TSL/RPT/'.strtoupper(str_replace('-', '_', $label)).'/'.now()->format('Y/m'),
            'period' => $periodLabel,
            'filter' => $vessel ? 'Kapal: '.$vessel->vessel_name : 'Semua kapal',
            'generatedAt' => now()->format('d/m/Y H:i'),
            'generatedBy' => auth()->user()?->name ?? 'Sistem',
            'source' => 'Teratai Sejahtera Line - data langsung dari basis data',
        ];

        $viewData = [
            'meta' => $reportMeta,
            'lh' => $this->letterhead->letterhead(),
            'filters' => $filters,
        ];

        switch ($label) {
            case 'armada':
                $data = $this->reports->armada();
                $viewData += ['rows' => $data['rows'], 'summary' => $data['summary']];
                break;
            case 'dokumen':
                $data = $this->reports->dokumen($filters['vessel_id']);
                $viewData += ['rows' => $data['rows'], 'summary' => $data['summary']];
                break;
            case 'perjalanan':
                $data = $this->reports->perjalanan($filters['vessel_id'], $filters['from'], $filters['to']);
                $viewData += ['rows' => $data['rows'], 'summary' => $data['summary']];
                break;
            case 'operasional':
                $data = $this->reports->operasional($filters['vessel_id'], $filters['from'], $filters['to']);
                $viewData += ['rows' => $data['rows'], 'summary' => $data['summary']];
                break;
            case 'master-tracker':
                $rows = $this->reports->masterTracker($filters['vessel_id']);
                $viewData += ['rows' => $rows, 'summary' => [
                    'kapal' => count(array_unique(array_column($rows, 'vessel_name'))),
                    'dokumen' => count($rows),
                    'kedaluwarsa' => count(array_filter($rows, fn ($r) => $r['validity'] === 'Kedaluwarsa')),
                    'mendekati' => count(array_filter($rows, fn ($r) => $r['validity'] === 'Mendekati')),
                ]];
                break;
            case 'monthly':
                $rows = $this->reports->monthly($filters['period'], $filters['vessel_id']);
                $viewData += ['rows' => $rows, 'summary' => [
                    'total' => count($rows),
                    'kedaluwarsa' => count(array_filter($rows, fn ($r) => $r['kind'] === 'Kedaluwarsa')),
                    'endorsement' => count(array_filter($rows, fn ($r) => $r['kind'] === 'Endorsement')),
                    'jatuh_tempo' => count(array_filter($rows, fn ($r) => $r['status'] === 'Jatuh tempo')),
                ]];
                break;
            case 'rekap-nota':
                $rows = $this->reports->rekapNota($filters['from'], $filters['to'], $filters['vessel_id']);
                $viewData += ['rows' => $rows, 'summary' => [
                    'nota' => count($rows),
                    'total' => array_sum(array_column($rows, 'total')),
                    'lunas' => count(array_filter($rows, fn ($r) => $r['status'] === 'LUNAS')),
                    'belum' => count(array_filter($rows, fn ($r) => $r['status'] !== 'LUNAS')),
                ]];
                break;
            case 'outstanding':
                $rows = $this->reports->outstanding();
                $viewData += ['rows' => $rows, 'summary' => [
                    'rencana' => count($rows),
                    'total' => array_sum(array_column($rows, 'amount')),
                ]];
                break;
        }

        $pdf = Pdf::loadView('pdf.reports.'.$label, $viewData)->setPaper('a4', $meta['orientation']);
        $dompdf = $pdf->getDomPDF();
        $dompdf->render();

        // Nomor halaman & identitas cetak di footer setiap halaman.
        $canvas = $dompdf->getCanvas();
        $width = $canvas->get_width();
        $height = $canvas->get_height();
        $gray = [0.35, 0.38, 0.43];
        $canvas->page_text(32, $height - 25, 'Halaman {PAGE_NUM} dari {PAGE_COUNT}', 'DejaVu Sans', 8, $gray);
        $canvas->page_text($width - 235, $height - 25, 'Dicetak '.$reportMeta['generatedAt'].' WITA', 'DejaVu Sans', 8, $gray);

        return [
            'content' => $dompdf->output(),
            'filename' => $this->pdfFilename($label, $filters),
        ];
    }

    /**
     * Generate Excel resmi untuk label register (null untuk label laporan biasa).
     *
     * @param  array{vessel_id: int, from: string, to: string, period: string}  $filters
     * @return array{content: string, filename: string}|null
     */
    public function xlsx(string $label, array $filters): ?array
    {
        $meta = self::LABELS[$label] ?? null;
        if (! $meta || ! $meta['excel']) {
            return null;
        }

        $date = now()->format('Y-m-d');

        return match ($label) {
            'master-tracker' => [
                'content' => Excel::raw(new MasterTrackerExport, ExcelWriter::XLSX),
                'filename' => 'Master_Tracker_TB_BG_'.$date.'.xlsx',
            ],
            'monthly' => [
                'content' => Excel::raw(new MonthlyReportExport($filters['period']), ExcelWriter::XLSX),
                'filename' => 'Monthly_Document_Report_'.$filters['period'].'.xlsx',
            ],
            'rekap-nota' => [
                'content' => Excel::raw(new RekapNotaExport($filters['from'], $filters['to']), ExcelWriter::XLSX),
                'filename' => 'Rekap_Nota_'.$date.'.xlsx',
            ],
            'outstanding' => [
                'content' => Excel::raw(new OutstandingExport, ExcelWriter::XLSX),
                'filename' => 'Outstanding_'.$date.'.xlsx',
            ],
            default => null,
        };
    }

    /**
     * Batch export beberapa/semua label ke satu ZIP.
     *
     * @param  array<int, string>  $labels
     * @param  array{vessel_id: int, from: string, to: string, period: string}  $filters
     * @return array{path: string, filename: string, files: int, labels: array<int, string>}
     */
    public function batch(array $labels, array $filters): array
    {
        $selected = array_values(array_filter(array_keys(self::LABELS), fn ($key) => in_array($key, $labels, true)));
        abort_if($selected === [], 422, 'Pilih minimal satu label laporan.');

        $tmpPath = tempnam(sys_get_temp_dir(), 'bt_report_');
        $zip = new \ZipArchive;
        if ($zip->open($tmpPath, \ZipArchive::CREATE | \ZipArchive::OVERWRITE) !== true) {
            throw new \RuntimeException('Tidak dapat membuat arsip ZIP.');
        }

        $files = 0;
        $included = [];
        foreach ($selected as $label) {
            $pdf = $this->pdf($label, $filters);
            $zip->addFromString($pdf['filename'], $pdf['content']);
            $files++;
            $included[] = self::LABELS[$label]['label'].' -> '.$pdf['filename'];

            $xlsx = $this->xlsx($label, $filters);
            if ($xlsx) {
                $zip->addFromString($xlsx['filename'], $xlsx['content']);
                $files++;
                $included[] = self::LABELS[$label]['label'].' (Excel) -> '.$xlsx['filename'];
            }
        }

        $vessel = $filters['vessel_id'] ? Vessel::find($filters['vessel_id']) : null;
        $info = [
            'EXPORT LAPORAN - PT TERATAI SEJAHTERA LINE',
            'Dibuat: '.now()->format('d/m/Y H:i').' WITA',
            'Oleh: '.(auth()->user()?->name ?? 'Sistem'),
            'Filter kapal: '.($vessel ? $vessel->vessel_name : 'Semua kapal'),
            'Periode: '.Carbon::parse($filters['from'])->format('d/m/Y').' s/d '.Carbon::parse($filters['to'])->format('d/m/Y'),
            'Periode bulanan: '.$filters['period'],
            '',
            'Daftar berkas:',
            ...array_map(fn ($line) => '- '.$line, $included),
        ];
        $zip->addFromString('Daftar_Laporan.txt', implode("\r\n", $info));
        $zip->close();

        return [
            'path' => $tmpPath,
            'filename' => 'Laporan_Teratai_Sejahtera_Line_'.now()->format('Y-m-d').'.zip',
            'files' => $files,
            'labels' => $selected,
        ];
    }

    /**
     * Dompdf membutuhkan memori lebih saat merender tabel panjang (ratusan baris).
     * Naikkan batas memori minimal agar export tidak gagal pada konfigurasi 128M.
     */
    private function ensureMemoryLimit(int $megabytes): void
    {
        $raw = trim((string) ini_get('memory_limit'));
        if ($raw === '' || $raw === '-1') {
            return;
        }

        $unit = strtolower(substr($raw, -1));
        $value = (int) $raw;
        $bytes = match ($unit) {
            'g' => $value * 1024 * 1024 * 1024,
            'm' => $value * 1024 * 1024,
            'k' => $value * 1024,
            default => $value,
        };

        if ($bytes > 0 && $bytes < $megabytes * 1024 * 1024) {
            @ini_set('memory_limit', $megabytes.'M');
        }
    }

    /** @param array{vessel_id: int, from: string, to: string, period: string} $filters */
    public function pdfFilename(string $label, array $filters): string
    {
        $meta = self::LABELS[$label];

        if ($label === 'monthly') {
            return $meta['filename'].'_'.$filters['period'].'.pdf';
        }

        return $meta['filename'].'_'.now()->format('Y-m-d').'.pdf';
    }
}
