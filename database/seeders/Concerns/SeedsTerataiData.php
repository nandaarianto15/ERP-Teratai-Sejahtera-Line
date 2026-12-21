<?php

namespace Database\Seeders\Concerns;

use App\Models\Document;
use App\Models\DocumentVersion;
use App\Models\User;
use App\Models\Vessel;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

/**
 * Helper bersama untuk seeder data Teratai Sejahtera Line.
 * Semua seeder domain mengambil akun & kapal dari database sehingga relasi
 * antar seeder selalu konsisten (tidak ada ID/objek yang di-hardcode).
 */
trait SeedsTerataiData
{
    protected const COMPANY = 'PT Teratai Sejahtera Line';

    /** @var array<string, string> alias key => email */
    private array $seedUserEmails = [
        'direktur' => 'direktur@tsl.com',
        'administrator' => 'administrator@tsl.com',
        'hr' => 'hr@tsl.com',
        'inventory' => 'inventory@tsl.com',
        'operasional' => 'operasional@tsl.com',
        'kepala_operasional' => 'operasional@tsl.com',
        'finance' => 'finance@tsl.com',
        'developer' => 'tsldev@tsl.com',
    ];

    protected function user(string $key): User
    {
        $email = $this->seedUserEmails[$key] ?? $key;

        return User::where('email', $email)->firstOrFail();
    }

    protected function tug(): Vessel
    {
        return Vessel::where('vessel_name', 'TB Syukur 01')->firstOrFail();
    }

    protected function barge(): Vessel
    {
        return Vessel::where('vessel_name', 'BG Syukur 03')->firstOrFail();
    }

    protected function createSeededDocument(
        array $attrs,
        User $uploader,
        string $note = 'Unggahan awal',
        ?string $pdfTitle = null,
        ?string $content = null,
    ): Document {
        $uuid = (string) Str::uuid();
        $path = "documents/seed/{$uuid}.pdf";
        $bytes = $content ?? $this->seedPdf($pdfTitle ?? $attrs['document_name'], self::COMPANY.' - DEMO DATA');

        Storage::disk('local')->put($path, $bytes);

        $doc = Document::create([
            ...$attrs,
            'source_type' => $attrs['source_type'] ?? 'unggahan',
            'period' => substr((string) ($attrs['issue_date'] ?? now()->toDateString()), 0, 7),
            'file_path' => $path,
            'is_archived' => false,
            'has_endorsement' => $attrs['has_endorsement'] ?? false,
        ]);

        $version = DocumentVersion::create([
            'document_id' => $doc->id,
            'version_number' => 1,
            'file_path' => $path,
            'file_mime' => 'application/pdf',
            'file_size' => strlen($bytes),
            'uploaded_at' => now(),
            'uploaded_by' => $uploader->id,
            'revision_notes' => $note,
        ]);
        $doc->update(['current_version_id' => $version->id]);

        return $doc->fresh();
    }

    protected function seedPdf(string $title, string $subtitle = 'Dokumen contoh'): string
    {
        $esc = fn (string $s) => str_replace(['\\', '(', ')'], ['\\\\', '\\(', '\\)'], preg_replace('/[^\x20-\x7E]/', '', $s));
        $lines = [
            'BT',
            '/F1 15 Tf',
            '50 800 Td',
            '('.$esc($title).') Tj',
            '/F1 10 Tf',
            '0 -24 Td',
            '('.$esc($subtitle).') Tj',
            '0 -16 Td',
            '('.$esc('Teratai Sejahtera Line - ERP | '.now()->format('Y-m-d')).') Tj',
            'ET',
        ];
        $stream = implode("\n", $lines);

        $objs = [
            '<< /Type /Catalog /Pages 2 0 R >>',
            '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
            '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
            '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
            "<< /Length ".strlen($stream)." >>\nstream\n".$stream."\nendstream",
        ];

        $pdf = "%PDF-1.4\n";
        $offsets = [];
        foreach ($objs as $i => $obj) {
            $offsets[$i + 1] = strlen($pdf);
            $pdf .= ($i + 1)." 0 obj\n".$obj."\nendobj\n";
        }
        $xref = strlen($pdf);
        $pdf .= 'xref'."\n0 ".(count($objs) + 1)."\n0000000000 65535 f \n";
        foreach ($offsets as $off) {
            $pdf .= sprintf("%010d 00000 n \n", $off);
        }
        $pdf .= 'trailer'."\n<< /Size ".(count($objs) + 1)." /Root 1 0 R >>\nstartxref\n".$xref."\n%%EOF";

        return $pdf;
    }
}
