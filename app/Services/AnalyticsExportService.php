<?php

namespace App\Services;

use App\Exports\AnalyticsExport;
use App\Services\Generators\DocumentGeneratorService;
use Barryvdh\DomPDF\Facade\Pdf;
use Maatwebsite\Excel\Excel as ExcelWriter;
use Maatwebsite\Excel\Facades\Excel;

/**
 * Export modul Analytics dengan format dokumen tersendiri:
 * PDF laporan manajemen formal (per label, lengkap satu PDF, atau batch ZIP)
 * dan Excel workbook multi-sheet. Keduanya tidak meniru tampilan halaman web.
 */
class AnalyticsExportService
{
    public const FULL_LABEL = 'lengkap';

    /** Label section PDF yang dapat diunduh terpisah atau dibatch ke ZIP. */
    public const LABELS = [
        'ringkasan' => [
            'label' => 'Ringkasan Eksekutif & Temuan',
            'filename' => 'Ringkasan',
            'description' => 'Temuan dan rekomendasi otomatis serta informasi grafik tren keuangan, operasional, SDM, inventory, BBM POS, dan dokumen.',
            'sections' => ['ringkasan'],
        ],
        'keuangan' => [
            'label' => 'Analisis Keuangan',
            'filename' => 'Keuangan',
            'description' => 'Tren pendapatan, biaya, laba, arus kas, piutang, hutang, pajak, aset, dan anggaran.',
            'sections' => ['keuangan'],
        ],
        'operasional' => [
            'label' => 'Analisis Operasional, Armada, Voyage & BBM',
            'filename' => 'Operasional',
            'description' => 'Status armada, voyage, rute, konsumsi dan biaya BBM, servis, kelengkapan dokumen, serta approval.',
            'sections' => ['operasional'],
        ],
        'sdm' => [
            'label' => 'Analisis SDM, Payroll & Absensi',
            'filename' => 'SDM_Payroll',
            'description' => 'Komposisi tenaga kerja, payroll, kasbon, absensi, cuti, kontrak, dan sertifikasi.',
            'sections' => ['sdm'],
        ],
        'inventory' => [
            'label' => 'Analisis Inventory & BBM POS',
            'filename' => 'Inventory_BBM',
            'description' => 'Nilai dan pergerakan stok, stok menipis, produk BBM POS, penjualan, pembelian, dan margin.',
            'sections' => ['inventory'],
        ],
        'dokumen' => [
            'label' => 'Analisis Dokumen',
            'filename' => 'Dokumen',
            'description' => 'Status verifikasi, masa berlaku, endorsement, proyeksi kedaluwarsa, dan kategori dokumen.',
            'sections' => ['dokumen'],
        ],
    ];

    public function __construct(private DocumentGeneratorService $letterhead) {}

    /** @return array<int, array<string, mixed>> */
    public static function catalog(): array
    {
        $items = [];
        foreach (self::LABELS as $key => $meta) {
            $items[] = [
                'key' => $key,
                'label' => $meta['label'],
                'filename' => $meta['filename'],
                'description' => $meta['description'],
            ];
        }

        return $items;
    }

    public static function isValidLabel(string $label): bool
    {
        return $label === self::FULL_LABEL || array_key_exists($label, self::LABELS);
    }

    public static function isValidBatchLabel(string $label): bool
    {
        return array_key_exists($label, self::LABELS);
    }

    /** @return array<int, string> */
    public static function sectionsFor(string $label): array
    {
        if ($label === self::FULL_LABEL) {
            return array_keys(self::LABELS);
        }

        return self::LABELS[$label]['sections'] ?? [];
    }

    /**
     * Generate PDF satu label analitik atau seluruh analisis dalam satu PDF.
     *
     * @return array{content: string, filename: string}
     */
    public function pdf(string $label, array $analytics, ?array $allowedSections = null): array
    {
        abort_unless(self::isValidLabel($label), 404);

        @set_time_limit(0);
        $this->ensureMemoryLimit($label === self::FULL_LABEL ? 512 : 256);

        $meta = $analytics['meta'] ?? [];
        $isFull = $label === self::FULL_LABEL;
        $labelMeta = $isFull ? null : self::LABELS[$label];
        $sections = $isFull
            ? array_values(array_intersect(
                array_keys(self::LABELS),
                $allowedSections ?? array_keys(self::LABELS),
            ))
            : self::sectionsFor($label);
        $title = $isFull
            ? 'Laporan Analitik Terpadu - Semua Analisis'
            : 'Laporan Analitik - '.$labelMeta['label'];

        $reportMeta = [
            'title' => $title,
            'code' => 'TSL/ANL/'.strtoupper(str_replace('-', '_', $label)).'/'.now()->format('Y/m'),
            'period' => $meta['period_label'] ?? '-',
            'filter' => 'Kapal: '.($meta['vessel_name'] ?? 'Semua Kapal'),
            'generatedAt' => now()->format('d/m/Y H:i'),
            'generatedBy' => $meta['generated_by'] ?? (auth()->user()?->name ?? 'Sistem'),
            'source' => 'Teratai Sejahtera Line ERP - data langsung dari basis data',
        ];

        $pdf = Pdf::loadView('pdf.analytics.report', [
            'data' => $analytics,
            'meta' => $reportMeta,
            'lh' => $this->letterhead->letterhead(),
            'sections' => $sections,
            'label' => $label,
        ])->setPaper('a4', 'landscape');

        $dompdf = $pdf->getDomPDF();
        $dompdf->render();

        $canvas = $dompdf->getCanvas();
        $width = $canvas->get_width();
        $height = $canvas->get_height();
        $gray = [0.35, 0.38, 0.43];
        $canvas->page_text(32, $height - 25, 'Halaman {PAGE_NUM} dari {PAGE_COUNT}', 'DejaVu Sans', 8, $gray);
        $canvas->page_text($width - 240, $height - 25, 'Dicetak '.$reportMeta['generatedAt'].' WITA', 'DejaVu Sans', 8, $gray);

        $filename = $isFull
            ? 'Analytics_Teratai_Sejahtera_Line_'.now()->format('Y-m-d').'.pdf'
            : 'Analytics_'.$labelMeta['filename'].'_'.now()->format('Y-m-d').'.pdf';

        return [
            'content' => $dompdf->output(),
            'filename' => $filename,
        ];
    }

    /**
     * Batch beberapa label section menjadi satu arsip ZIP berisi PDF terpisah.
     *
     * @param  array<int, string>  $labels
     * @return array{path: string, filename: string, files: int, labels: array<int, string>}
     */
    public function batch(array $labels, array $analytics): array
    {
        $selected = array_values(array_filter(
            array_keys(self::LABELS),
            fn ($key) => in_array($key, $labels, true),
        ));
        abort_if($selected === [], 422, 'Pilih minimal satu label analitik.');

        $tmpPath = tempnam(sys_get_temp_dir(), 'bt_analytics_');
        $zip = new \ZipArchive;
        if ($zip->open($tmpPath, \ZipArchive::CREATE | \ZipArchive::OVERWRITE) !== true) {
            throw new \RuntimeException('Tidak dapat membuat arsip ZIP.');
        }

        $files = 0;
        $included = [];
        foreach ($selected as $label) {
            $pdf = $this->pdf($label, $analytics);
            $zip->addFromString($pdf['filename'], $pdf['content']);
            $files++;
            $included[] = self::LABELS[$label]['label'].' -> '.$pdf['filename'];
        }

        $meta = $analytics['meta'] ?? [];
        $info = [
            'EXPORT BATCH ANALYTICS - PT TERATAI SEJAHTERA LINE',
            'Dibuat: '.now()->format('d/m/Y H:i').' WITA',
            'Oleh: '.(auth()->user()?->name ?? 'Sistem'),
            'Filter kapal: '.($meta['vessel_name'] ?? 'Semua Kapal'),
            'Periode: '.($meta['period_label'] ?? '-'),
            '',
            'Daftar berkas:',
            ...array_map(fn ($line) => '- '.$line, $included),
        ];
        $zip->addFromString('Daftar_Analytics.txt', implode("\r\n", $info));
        $zip->close();

        return [
            'path' => $tmpPath,
            'filename' => 'Analytics_Teratai_Sejahtera_Line_'.now()->format('Y-m-d').'.zip',
            'files' => $files,
            'labels' => $selected,
        ];
    }

    /** @return array{content: string, filename: string} */
    public function xlsx(array $analytics): array
    {
        return [
            'content' => Excel::raw(new AnalyticsExport($analytics), ExcelWriter::XLSX),
            'filename' => 'Analytics_Teratai_Sejahtera_Line_'.now()->format('Y-m-d').'.xlsx',
        ];
    }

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
}
