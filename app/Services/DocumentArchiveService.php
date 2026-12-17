<?php

namespace App\Services;

use App\Models\Document;
use App\Models\DocumentCategory;
use App\Models\DocumentLink;
use App\Models\DocumentTemplate;
use App\Models\DocumentVersion;
use App\Models\Voyage;
use Illuminate\Support\Facades\Storage;

/**
 * Satu pintu pengarsipan dokumen ke Document Center.
 *
 * Semua modul (generator PDF, keuangan, voyage, unggahan) memakai service ini agar:
 * - dokumen terbit tidak tercatat ganda (nomor + template yang sama dipakai ulang),
 * - setiap berkas punya DocumentVersion yang konsisten,
 * - nomor arsip memakai urutan terbesar yang pernah dipakai (tidak bentrok setelah hapus).
 */
class DocumentArchiveService
{
    public function nextArchiveNumber(string $templateCode): string
    {
        $kode = $this->archiveCode($templateCode);
        $year = now()->year;
        $prefix = "ARS/{$kode}/{$year}/";

        $last = Document::withTrashed()
            ->where('archive_number', 'like', $prefix.'%')
            ->pluck('archive_number')
            ->map(fn ($number) => (int) substr((string) $number, strlen($prefix)))
            ->max() ?? 0;

        return sprintf('ARS/%s/%d/%03d', $kode, $year, $last + 1);
    }

    public function archiveCode(string $templateCode): string
    {
        return strtoupper(str_replace(['-', ' '], '', substr($templateCode, 0, 6)));
    }

    /**
     * Cari dokumen terbit yang sudah ada untuk template + nomor yang sama.
     * Dokumen yang sudah di-void tidak dipakai ulang.
     */
    public function findExistingIssued(string $templateCode, ?string $documentNumber, string $documentName): ?Document
    {
        if (! $documentNumber) {
            return null;
        }

        $template = DocumentTemplate::where('code', $templateCode)->first();

        $query = Document::where('source_type', 'terbitan')
            ->whereNull('voided_at')
            ->where('document_number', $documentNumber);

        if ($template) {
            $query->where('template_id', $template->id);
        } else {
            $query->whereNull('template_id')->where('document_name', $documentName);
        }

        return $query
            ->orderByRaw("CASE WHEN file_path IS NULL OR file_path = '' THEN 1 ELSE 0 END")
            ->orderBy('id')
            ->first();
    }

    /**
     * Buat dokumen terbit (placeholder metadata) bila belum ada.
     * Dipakai saat modul membuat PO / keagenan sebelum PDF dicetak.
     */
    public function createIssuedPlaceholder(string $templateCode, string $documentName, array $attributes = []): Document
    {
        $documentNumber = $attributes['document_number'] ?? null;
        $existing = $this->findExistingIssued($templateCode, $documentNumber, $documentName);

        if ($existing) {
            $updates = [];
            if (! $existing->file_path && ! empty($attributes['file_path'])) {
                $updates['file_path'] = $attributes['file_path'];
            }
            if (! $existing->category_id && ! empty($attributes['category_id'])) {
                $updates['category_id'] = $attributes['category_id'];
            }
            if ($updates) {
                $existing->update($updates);
            }

            return $existing->fresh();
        }

        $template = DocumentTemplate::where('code', $templateCode)->first();
        $categoryId = $attributes['category_id']
            ?? DocumentCategory::where('group_code', 'E')->value('id')
            ?? DocumentCategory::query()->value('id');

        return Document::create([
            'document_name' => $documentName,
            'category_id' => $categoryId,
            'document_number' => $documentNumber,
            'owner_type' => $attributes['owner_type'] ?? (($attributes['owner_id'] ?? null) ? 'vessel' : 'company'),
            'owner_id' => $attributes['owner_id'] ?? null,
            'source_type' => 'terbitan',
            'template_id' => $template?->id,
            'archive_number' => $attributes['archive_number'] ?? $this->nextArchiveNumber($templateCode),
            'period' => $attributes['period'] ?? now()->format('Y-m'),
            'issue_date' => $attributes['issue_date'] ?? now()->toDateString(),
            'has_expiry' => false,
            'verification_status' => $attributes['verification_status'] ?? 'verified',
            'uploaded_by' => $attributes['uploaded_by'] ?? auth()->id(),
            'responsible_person' => $attributes['responsible_person'] ?? auth()->user()?->name,
            'archive_location' => $attributes['archive_location'] ?? 'Terbitan sistem (otomatis)',
            'notes' => $attributes['notes'] ?? null,
        ]);
    }

    /**
     * Lampirkan berkas ke dokumen sebagai versi terkini.
     * Berkas dengan path yang sama tidak dibuatkan versi ganda.
     */
    public function attachFile(
        Document $document,
        string $path,
        ?string $mime = null,
        ?int $size = null,
        string $notes = 'Diterbitkan oleh sistem',
    ): DocumentVersion {
        $disk = Storage::disk('local');
        $mime = $mime ?: ($disk->exists($path) ? ($disk->mimeType($path) ?: 'application/octet-stream') : 'application/octet-stream');
        $size = $size ?? ($disk->exists($path) ? (int) $disk->size($path) : 0);

        // Versi dengan path sama sudah ada → jadikan versi terkini, jangan duplikasi.
        $sameVersion = DocumentVersion::where('document_id', $document->id)
            ->where('file_path', $path)
            ->orderByDesc('version_number')
            ->first();

        if ($sameVersion) {
            $document->update([
                'file_path' => $path,
                'current_version_id' => $sameVersion->id,
            ]);

            return $sameVersion;
        }

        $nextVersion = (int) DocumentVersion::where('document_id', $document->id)->max('version_number') + 1;
        $version = DocumentVersion::create([
            'document_id' => $document->id,
            'version_number' => $nextVersion,
            'file_path' => $path,
            'file_mime' => $mime,
            'file_size' => $size,
            'uploaded_at' => now(),
            'uploaded_by' => auth()->id(),
            'revision_notes' => $notes,
        ]);

        $document->update([
            'file_path' => $path,
            'current_version_id' => $version->id,
        ]);

        return $version;
    }

    /**
     * Arsipkan PDF hasil generate. Dokumen terbit dengan nomor sama dipakai ulang
     * (versi bertambah) sehingga tidak ada duplikat di Document Center.
     *
     * @return array{document: Document, path: string}
     */
    public function archiveGeneratedPdf(
        string $templateCode,
        string $documentName,
        string $binaryPath,
        ?Voyage $voyage = null,
        ?int $ownerVesselId = null,
        array $extra = [],
        ?int $ownerCrewId = null,
    ): array {
        $template = DocumentTemplate::where('code', $templateCode)->first();
        $documentNumber = $extra['document_number'] ?? null;

        $document = $this->findExistingIssued($templateCode, $documentNumber, $documentName);

        if ($document) {
            $updates = [];
            if (! $document->category_id && ! empty($extra['category_id'])) {
                $updates['category_id'] = $extra['category_id'];
            }
            if ($ownerCrewId && $document->owner_type !== 'crew') {
                $updates['owner_type'] = 'crew';
                $updates['owner_id'] = $ownerCrewId;
            } elseif ($ownerVesselId && $document->owner_type === 'company') {
                $updates['owner_type'] = 'vessel';
                $updates['owner_id'] = $ownerVesselId;
            }
            if (! $document->template_id && $template) {
                $updates['template_id'] = $template->id;
            }
            if (! $document->archive_number) {
                $updates['archive_number'] = $this->nextArchiveNumber($templateCode);
            }
            if (! empty($extra['notes']) && ! $document->notes) {
                $updates['notes'] = $extra['notes'];
            }
            if ($updates) {
                $document->update($updates);
            }
        } else {
            $categoryId = $extra['category_id']
                ?? DocumentCategory::where('group_code', 'E')->value('id')
                ?? DocumentCategory::query()->value('id');

            $document = Document::create([
                'document_name' => $documentName,
                'category_id' => $categoryId,
                'document_number' => $documentNumber,
                'owner_type' => $ownerCrewId ? 'crew' : ($ownerVesselId ? 'vessel' : 'company'),
                'owner_id' => $ownerCrewId ?: $ownerVesselId,
                'source_type' => 'terbitan',
                'template_id' => $template?->id,
                'archive_number' => $this->nextArchiveNumber($templateCode),
                'period' => now()->format('Y-m'),
                'issue_date' => now()->toDateString(),
                'has_expiry' => false,
                'verification_status' => 'verified',
                'uploaded_by' => auth()->id(),
                'responsible_person' => auth()->user()?->name,
                'archive_location' => 'Terbitan sistem (otomatis)',
                'notes' => $extra['notes'] ?? null,
            ]);
        }

        $this->attachFile($document, $binaryPath, 'application/pdf', null, 'Diterbitkan oleh sistem');

        if ($voyage) {
            $document->voyages()->syncWithoutDetaching([$voyage->id]);
        }

        AuditService::log('document_issued', 'document', $document->id, null, [
            'template' => $templateCode,
            'number' => $document->document_number,
        ], "Dokumen terbit: {$documentName}");

        return ['document' => $document->fresh(), 'path' => $binaryPath];
    }

    /** Tautkan dokumen ke entitas lain (PO, invoice, dll) tanpa duplikasi. */
    public function link(Document $document, string $type, int $id): void
    {
        DocumentLink::firstOrCreate([
            'document_id' => $document->id,
            'linkable_type' => $type,
            'linkable_id' => $id,
        ]);
    }
}
