<?php

namespace App\Services;

use App\Models\Document;
use Illuminate\Support\Facades\Storage;

/**
 * Metadata berkas dokumen (nama, mime, ukuran, ekstensi, ketersediaan).
 * Tidak ada lagi pembacaan isi / pratinjau PDF maupun Office di server:
 * dokumen hanya dapat diunduh untuk diperiksa pengguna.
 */
class DocumentFileService
{
    /**
     * @return array{file_name: ?string, file_mime: ?string, file_size: ?int, file_extension: ?string, file_exists: bool, file_kind: string, is_image: bool}
     */
    public function metadata(Document $document, ?int $versionId = null): array
    {
        $disk = Storage::disk('local');
        $version = $versionId
            ? ($document->versions->firstWhere('id', $versionId) ?? $document->versions()->find($versionId))
            : ($document->versions->firstWhere('id', $document->current_version_id) ?? $document->versions->first());

        $path = $version?->file_path ?: $document->file_path;
        $exists = $path && $disk->exists($path);
        $ext = $path ? strtolower(pathinfo($path, PATHINFO_EXTENSION)) : null;

        $mime = $version?->file_mime;
        if (! $mime && $exists) {
            $mime = $disk->mimeType($path) ?: null;
        }
        if (! $mime) {
            $mime = match ($ext) {
                'pdf' => 'application/pdf',
                'jpg', 'jpeg' => 'image/jpeg',
                'png' => 'image/png',
                default => null,
            };
        }

        $size = $version?->file_size;
        if ($size === null && $exists) {
            $size = (int) $disk->size($path);
        }

        $fileExt = $ext ?: ($document->source_type === 'terbitan' ? 'pdf' : null);
        $fileKind = match ($fileExt) {
            'pdf' => 'pdf',
            'jpg', 'jpeg', 'png' => 'image',
            default => 'none',
        };

        return [
            'file_name' => $path ? basename($path) : null,
            'file_mime' => $mime,
            'file_size' => $size !== null ? (int) $size : null,
            'file_extension' => $fileExt,
            'file_exists' => (bool) $exists,
            'file_kind' => $fileKind,
            'is_image' => $fileKind === 'image',
        ];
    }
}
