<?php

namespace App\Services;

use App\Models\Crew;
use App\Models\Document;
use App\Models\DocumentCategory;
use App\Models\Vessel;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Storage;

/**
 * Export batch dokumen ke ZIP dengan struktur folder yang mengikuti kategori terpilih:
 * - label   : folder per kategori (label) → subfolder pemilik
 * - kelompok: folder per kelompok (A-G) → subfolder kategori
 * - pemilik : folder per jenis pemilik → nama pemilik → kategori
 * - vessel  : folder per kapal → kategori
 * Setiap ZIP juga memuat Daftar_Dokumen.csv (manifest) termasuk dokumen tanpa berkas.
 */
class DocumentExportService
{
    public const GROUP_LABELS = [
        'A' => 'Perusahaan',
        'B' => 'Identitas Vessel',
        'C' => 'Sertifikat',
        'D' => 'Awak',
        'E' => 'Perjalanan',
        'F' => 'Operasional',
        'G' => 'Laporan',
    ];

    public const OWNER_LABELS = [
        'company' => 'Perusahaan',
        'vessel' => 'Kapal',
        'crew' => 'ABK',
    ];

    /**
     * @param  array<int, string>  $values
     * @return array{path: string, filename: string, files: int, skipped: int}
     */
    public function buildZip(string $basis, array $values): array
    {
        $values = array_values(array_unique(array_filter(array_map('strval', $values), fn ($v) => $v !== '')));

        $disk = Storage::disk('local');
        $vesselNames = Vessel::pluck('vessel_name', 'id');
        $crewNames = Crew::pluck('name', 'id');

        $tmpPath = tempnam(sys_get_temp_dir(), 'bt_docs_');
        $zip = new \ZipArchive;
        if ($zip->open($tmpPath, \ZipArchive::CREATE | \ZipArchive::OVERWRITE) !== true) {
            throw new \RuntimeException('Tidak dapat membuat arsip ZIP.');
        }

        $manifest = [];
        $used = [];
        $added = 0;
        $skipped = 0;

        $addDocument = function (Document $doc, string $folder) use ($zip, $disk, $vesselNames, $crewNames, &$manifest, &$used, &$added, &$skipped) {
            $folder = trim($folder, '/');
            $cat = $doc->category;
            $group = $cat?->group_code;
            $ownerName = $this->ownerName($doc, $vesselNames, $crewNames);
            $vesselName = $doc->owner_type === 'vessel' ? $ownerName : '';

            $filePath = $this->resolveFile($doc);
            if (! $filePath) {
                $skipped++;
                $manifest[] = [
                    'folder' => $folder,
                    'name' => $doc->document_name,
                    'number' => $doc->document_number ?? '-',
                    'archive' => $doc->archive_number ?? '-',
                    'owner' => $ownerName,
                    'owner_type' => self::OWNER_LABELS[$doc->owner_type] ?? $doc->owner_type,
                    'vessel' => $vesselName ?: '-',
                    'category' => $cat ? ($cat->code.' - '.$cat->name) : '-',
                    'group' => $group ? ($group.' - '.(self::GROUP_LABELS[$group] ?? $group)) : '-',
                    'date' => ($doc->issue_date ?? $doc->created_at)?->format('Y-m-d') ?? '-',
                    'file' => '-',
                    'status' => 'Berkas tidak tersedia',
                ];

                return;
            }

            $ext = strtolower(pathinfo($filePath, PATHINFO_EXTENSION) ?: 'bin');
            $documentNumber = $doc->document_number ? str_replace(['/', '\\'], '-', $doc->document_number) : '-';
            $archive = $doc->archive_number ? str_replace(['/', '\\'], '-', $doc->archive_number) : 'DOC-'.$doc->id;
            $date = ($doc->issue_date ?? $doc->created_at)?->format('Y-m-d') ?? '';
            $base = sprintf('%s_%s_%s', $archive, $documentNumber, $doc->document_name);
            if ($date !== '') {
                $base .= '_'.$date;
            }
            $base = $this->safeName($base, 130) ?: 'Dokumen_'.$doc->id;

            $relative = $folder.'/'.$base.'.'.$ext;
            if (isset($used[strtolower($relative)])) {
                $n = 2;
                do {
                    $relative = $folder.'/'.$base.'_'.$n.'.'.$ext;
                    $n++;
                } while (isset($used[strtolower($relative)]));
            }

            $zip->addFile($disk->path($filePath), $relative);
            $used[strtolower($relative)] = true;
            $added++;

            $manifest[] = [
                'folder' => $folder,
                'name' => $doc->document_name,
                'number' => $doc->document_number ?? '-',
                'archive' => $doc->archive_number ?? '-',
                'owner' => $ownerName,
                'owner_type' => self::OWNER_LABELS[$doc->owner_type] ?? $doc->owner_type,
                'vessel' => $vesselName ?: '-',
                'category' => $cat ? ($cat->code.' - '.$cat->name) : '-',
                'group' => $group ? ($group.' - '.(self::GROUP_LABELS[$group] ?? $group)) : '-',
                'date' => $date ?: '-',
                'file' => $relative,
                'status' => 'Disertakan',
            ];
        };

        $baseQuery = fn () => Document::with(['category', 'versions'])
            ->where('is_archived', false)
            ->whereNull('voided_at')
            ->orderBy('id');

        if ($basis === 'label') {
            $categories = DocumentCategory::whereIn('code', $values)->orderBy('sort')->get();
            foreach ($categories as $index => $category) {
                $root = sprintf('%02d_%s_%s', $index + 1, $category->code, $this->safeName($category->name));
                $docs = $baseQuery()->where('category_id', $category->id)->get();
                foreach ($docs as $doc) {
                    $ownerFolder = (self::OWNER_LABELS[$doc->owner_type] ?? 'Lainnya').'_'.$this->safeName($this->ownerName($doc, $vesselNames, $crewNames));
                    $addDocument($doc, $root.'/'.$ownerFolder);
                }
            }
        } elseif ($basis === 'kelompok') {
            $codes = array_values(array_filter(array_keys(self::GROUP_LABELS), fn ($code) => in_array($code, $values, true)));
            foreach ($codes as $index => $code) {
                $root = sprintf('%02d_Kelompok_%s_%s', $index + 1, $code, $this->safeName(self::GROUP_LABELS[$code]));
                $docs = $baseQuery()->whereHas('category', fn ($q) => $q->where('group_code', $code))->get();
                foreach ($docs as $doc) {
                    $cat = $doc->category;
                    $catFolder = $cat ? $this->safeName($cat->code.'_'.$cat->name) : 'Tanpa_Kategori';
                    $addDocument($doc, $root.'/'.$catFolder);
                }
            }
        } elseif ($basis === 'pemilik') {
            $types = array_values(array_filter(array_keys(self::OWNER_LABELS), fn ($type) => in_array($type, $values, true)));
            foreach ($types as $index => $type) {
                $root = sprintf('%02d_Pemilik_%s', $index + 1, $this->safeName(self::OWNER_LABELS[$type]));
                $docs = $baseQuery()->where('owner_type', $type)->get();
                foreach ($docs as $doc) {
                    $cat = $doc->category;
                    $catFolder = $cat ? $this->safeName($cat->code.'_'.$cat->name) : 'Tanpa_Kategori';
                    $ownerFolder = $this->safeName($this->ownerName($doc, $vesselNames, $crewNames)) ?: 'Tanpa_Nama';
                    $addDocument($doc, $root.'/'.$ownerFolder.'/'.$catFolder);
                }
            }
        } elseif ($basis === 'vessel') {
            $vessels = Vessel::whereIn('id', array_map('intval', $values))->orderBy('vessel_name')->get();
            foreach ($vessels as $index => $vessel) {
                $root = sprintf('%02d_%s', $index + 1, $this->safeName($vessel->vessel_name));
                $docs = $baseQuery()->where('owner_type', 'vessel')->where('owner_id', $vessel->id)->get();
                foreach ($docs as $doc) {
                    $cat = $doc->category;
                    $catFolder = $cat ? $this->safeName($cat->code.'_'.$cat->name) : 'Tanpa_Kategori';
                    $addDocument($doc, $root.'/'.$catFolder);
                }
            }
        }

        // Manifest CSV di root ZIP.
        $fh = fopen('php://temp', 'r+');
        fwrite($fh, "\xEF\xBB\xBF");
        fputcsv($fh, ['Folder', 'Nama Dokumen', 'Nomor Dokumen', 'Nomor Arsip', 'Pemilik', 'Jenis Pemilik', 'Vessel', 'Kategori', 'Kelompok', 'Tanggal', 'Nama File di ZIP', 'Status']);
        foreach ($manifest as $row) {
            fputcsv($fh, array_values($row));
        }
        rewind($fh);
        $zip->addFromString('Daftar_Dokumen.csv', stream_get_contents($fh));
        fclose($fh);

        $zip->close();

        $basisLabel = match ($basis) {
            'label' => 'Label',
            'kelompok' => 'Kelompok',
            'pemilik' => 'Pemilik',
            'vessel' => 'Vessel',
            default => 'Dokumen',
        };

        return [
            'path' => $tmpPath,
            'filename' => sprintf('Export_Dokumen_%s_%s.zip', $basisLabel, now()->format('Y-m-d')),
            'files' => $added,
            'skipped' => $skipped,
        ];
    }

    private function resolveFile(Document $doc): ?string
    {
        $disk = Storage::disk('local');
        if ($doc->file_path && $disk->exists($doc->file_path)) {
            return $doc->file_path;
        }

        foreach ($doc->versions as $version) {
            if ($version->file_path && $disk->exists($version->file_path)) {
                return $version->file_path;
            }
        }

        return null;
    }

    private function ownerName(Document $doc, Collection $vesselNames, Collection $crewNames): string
    {
        return match ($doc->owner_type) {
            'vessel' => (string) ($vesselNames[$doc->owner_id] ?? 'Kapal Tanpa Nama'),
            'crew' => (string) ($crewNames[$doc->owner_id] ?? 'ABK Tanpa Nama'),
            default => 'PT Teratai Sejahtera Line',
        };
    }

    private function safeName(?string $value, int $limit = 80): string
    {
        $value = preg_replace('/[^A-Za-z0-9._-]+/', '_', (string) $value);
        $value = preg_replace('/_+/', '_', (string) $value);
        $value = trim((string) $value, '._-');

        return substr($value, 0, $limit);
    }
}
