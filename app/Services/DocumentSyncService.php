<?php

namespace App\Services;

use App\Models\AgencyAppointment;
use App\Models\CrewMovement;
use App\Models\Document;
use App\Models\DocumentLink;
use App\Models\DocumentRelation;
use App\Models\DocumentVersion;
use App\Models\Invoice;
use App\Models\PurchaseOrder;
use App\Models\SijilRequest;
use Illuminate\Support\Facades\Storage;

/**
 * Sinkronisasi Document Center:
 * - merapikan versi & path berkas dokumen lama,
 * - menggabungkan dokumen terbit ganda (nomor + template sama),
 * - menautkan dokumen ke sumber modul (PO, keagenan, invoice, crewing, sijil),
 * - mengadopsi berkas di storage/app/documents yang belum tercatat di dokumen.
 */
class DocumentSyncService
{
    public function __construct(private DocumentArchiveService $archive) {}

    /**
     * @return array<string, int>
     */
    public function syncAll(): array
    {
        $stats = [
            'versions_created' => 0,
            'paths_linked' => 0,
            'duplicates_merged' => 0,
            'documents_created' => 0,
            'links_fixed' => 0,
            'files_adopted' => 0,
        ];

        $this->normalizeVersions($stats);
        $this->mergeDuplicates($stats);
        $this->syncPurchaseOrders($stats);
        $this->syncAgencies($stats);
        $this->syncCrewingLinks($stats);
        $this->adoptOrphanFiles($stats);

        return $stats;
    }

    /** Pastikan dokumen dengan berkas punya DocumentVersion & penunjuk versi terkini yang benar. */
    private function normalizeVersions(array &$stats): void
    {
        $disk = Storage::disk('local');

        Document::with('versions')->orderBy('id')->chunkById(100, function ($documents) use ($disk, &$stats) {
            foreach ($documents as $doc) {
                $versions = $doc->versions;
                $files = $doc->file_path ? [$doc->file_path] : [];

                // file_path kosong tetapi ada versi dengan berkas → tautkan kembali.
                if (! $doc->file_path && $versions->isNotEmpty()) {
                    $version = $versions->first(fn ($v) => $v->file_path && $disk->exists($v->file_path))
                        ?? $versions->first();
                    if ($version) {
                        $doc->update(['file_path' => $version->file_path, 'current_version_id' => $version->id]);
                        $stats['paths_linked']++;
                    }
                } elseif ($doc->file_path && ! $doc->current_version_id) {
                    $version = $versions->firstWhere('file_path', $doc->file_path) ?? $versions->first();
                    if ($version) {
                        $doc->update(['current_version_id' => $version->id]);
                        $stats['paths_linked']++;
                    }
                } elseif ($doc->current_version_id && $versions->isNotEmpty() && ! $versions->contains('id', $doc->current_version_id)) {
                    $version = $versions->first(fn ($v) => $v->file_path === $doc->file_path) ?? $versions->first();
                    if ($version) {
                        $doc->update(['current_version_id' => $version->id, 'file_path' => $doc->file_path ?: $version->file_path]);
                        $stats['paths_linked']++;
                    }
                }

                // Dokumen lama punya file_path nyata tetapi belum punya versi → buat versi 1.
                if ($doc->file_path && $versions->isEmpty() && $disk->exists($doc->file_path)) {
                    $mime = $disk->mimeType($doc->file_path) ?: 'application/octet-stream';
                    $version = DocumentVersion::create([
                        'document_id' => $doc->id,
                        'version_number' => 1,
                        'file_path' => $doc->file_path,
                        'file_mime' => $mime,
                        'file_size' => (int) $disk->size($doc->file_path),
                        'uploaded_at' => $doc->updated_at ?? now(),
                        'uploaded_by' => $doc->uploaded_by,
                        'revision_notes' => 'Sinkronisasi berkas lama',
                    ]);
                    $doc->update(['current_version_id' => $version->id]);
                    $stats['versions_created']++;
                }
            }
        });
    }

    /** Gabungkan dokumen terbit ganda dengan nomor + template sama (dokumen terlama jadi kanonik). */
    private function mergeDuplicates(array &$stats): void
    {
        $groups = Document::where('source_type', 'terbitan')
            ->whereNotNull('document_number')
            ->where('document_number', '!=', '')
            ->selectRaw('document_number, template_id, count(*) as total')
            ->groupBy('document_number', 'template_id')
            ->having('total', '>', 1)
            ->get();

        foreach ($groups as $group) {
            $query = Document::with(['versions'])
                ->where('source_type', 'terbitan')
                ->where('document_number', $group->document_number);
            $group->template_id === null
                ? $query->whereNull('template_id')
                : $query->where('template_id', $group->template_id);

            $docs = $query->orderBy('id')->get();
            if ($docs->count() < 2) {
                continue;
            }

            // Pilih kanonik: yang punya berkas nyata & versi terbanyak, lalu id terkecil.
            $disk = Storage::disk('local');
            $canonical = $docs->sortByDesc(fn ($d) => ($d->file_path && $disk->exists($d->file_path) ? 1000 : 0) + $d->versions->count() * 10 - $d->id * 0.0001)->first();
            $duplicates = $docs->reject(fn ($d) => $d->id === $canonical->id);

            foreach ($duplicates as $dup) {
                if ($dup->voided_at && ! $canonical->voided_at) {
                    // Jangan gabungkan dokumen void ke dokumen aktif.
                    continue;
                }

                foreach ($dup->versions as $version) {
                    $already = DocumentVersion::where('document_id', $canonical->id)
                        ->where('file_path', $version->file_path)
                        ->exists();
                    if ($already) {
                        continue;
                    }
                    $next = (int) DocumentVersion::where('document_id', $canonical->id)->max('version_number') + 1;
                    DocumentVersion::create([
                        'document_id' => $canonical->id,
                        'version_number' => $next,
                        'file_path' => $version->file_path,
                        'file_mime' => $version->file_mime,
                        'file_size' => $version->file_size,
                        'uploaded_at' => $version->uploaded_at,
                        'uploaded_by' => $version->uploaded_by,
                        'revision_notes' => $version->revision_notes,
                    ]);
                }

                if ((! $canonical->file_path || ! $disk->exists($canonical->file_path)) && $dup->file_path && $disk->exists($dup->file_path)) {
                    $canonical->update(['file_path' => $dup->file_path]);
                }

                if (! $canonical->notes && $dup->notes) {
                    $canonical->update(['notes' => $dup->notes]);
                }

                if (! $canonical->archive_number && $dup->archive_number) {
                    $canonical->update(['archive_number' => $dup->archive_number]);
                }

                $canonical->voyages()->syncWithoutDetaching($dup->voyages()->pluck('voyages.id')->all());

                foreach (DocumentLink::where('document_id', $dup->id)->get() as $link) {
                    DocumentLink::firstOrCreate([
                        'document_id' => $canonical->id,
                        'linkable_type' => $link->linkable_type,
                        'linkable_id' => $link->linkable_id,
                    ]);
                }

                foreach (DocumentRelation::where('from_document_id', $dup->id)->get() as $rel) {
                    if ($rel->to_document_id !== $canonical->id) {
                        DocumentRelation::firstOrCreate([
                            'from_document_id' => $canonical->id,
                            'to_document_id' => $rel->to_document_id,
                            'relation_type' => $rel->relation_type,
                        ], ['notes' => $rel->notes]);
                    }
                }
                foreach (DocumentRelation::where('to_document_id', $dup->id)->get() as $rel) {
                    if ($rel->from_document_id !== $canonical->id) {
                        DocumentRelation::firstOrCreate([
                            'from_document_id' => $rel->from_document_id,
                            'to_document_id' => $canonical->id,
                            'relation_type' => $rel->relation_type,
                        ], ['notes' => $rel->notes]);
                    }
                }
                DocumentRelation::where('from_document_id', $dup->id)->orWhere('to_document_id', $dup->id)->delete();

                SijilRequest::where('document_id', $dup->id)->update(['document_id' => $canonical->id]);
                CrewMovement::where('document_id', $dup->id)->update(['document_id' => $canonical->id]);
                PurchaseOrder::where('receipt_document_id', $dup->id)->update(['receipt_document_id' => $canonical->id]);

                $dup->update(['is_archived' => true]);
                $dup->delete();
                $stats['duplicates_merged']++;
            }

            // Segarkan penunjuk versi kanonik setelah penggabungan.
            $canonical->refresh();
            if ($canonical->file_path && $canonical->versions()->exists()) {
                $latest = $canonical->versions()->where('file_path', $canonical->file_path)->first()
                    ?? $canonical->versions()->first();
                if ($latest && $canonical->current_version_id !== $latest->id) {
                    $canonical->update(['current_version_id' => $latest->id]);
                    $stats['links_fixed']++;
                }
            }
        }
    }

    /** Pastikan setiap PO punya dokumen terbit di Document Center dan berkasnya tertaut. */
    private function syncPurchaseOrders(array &$stats): void
    {
        $disk = Storage::disk('local');

        PurchaseOrder::orderBy('id')->chunkById(100, function ($orders) use ($disk, &$stats) {
            foreach ($orders as $po) {
                $name = 'Purchase Order '.$po->po_number;
                $doc = $this->archive->findExistingIssued('PO', $po->po_number, $name);

                if (! $doc) {
                    $doc = $this->archive->createIssuedPlaceholder('PO', $name, [
                        'document_number' => $po->po_number,
                        'category_id' => \App\Models\DocumentCategory::where('group_code', 'A')->value('id'),
                        'owner_id' => $po->vessel_id,
                        'period' => substr($po->order_date?->toDateString() ?? now()->toDateString(), 0, 7),
                        'issue_date' => $po->order_date?->toDateString() ?? now()->toDateString(),
                        'uploaded_by' => $po->created_by,
                    ]);
                    $stats['documents_created']++;
                }

                $this->archive->link($doc, 'po', $po->id);

                $file = 'documents/PO-'.preg_replace('/[^A-Za-z0-9]/', '', $po->po_number).'.pdf';
                if ((! $doc->file_path || ! $disk->exists($doc->file_path)) && $disk->exists($file)) {
                    $this->archive->attachFile($doc, $file, 'application/pdf', null, 'Sinkronisasi berkas PO');
                    $stats['files_adopted']++;
                }

                if ($po->receipt_number && ! $po->receipt_document_id) {
                    $receipt = Document::where('source_type', 'terbitan')
                        ->where('document_number', $po->receipt_number)
                        ->where('document_name', 'like', 'Tanda Terima Barang%')
                        ->first();
                    if ($receipt) {
                        $po->update(['receipt_document_id' => $receipt->id]);
                        $stats['links_fixed']++;
                    }
                }
            }
        });
    }

    /** Tautkan berkas PDF keagenan lama ke dokumen terbit yang sesuai. */
    private function syncAgencies(array &$stats): void
    {
        $disk = Storage::disk('local');

        AgencyAppointment::with('voyage')->orderBy('id')->chunkById(100, function ($agencies) use ($disk, &$stats) {
            foreach ($agencies as $agency) {
                $voyage = $agency->voyage;
                $name = 'Penunjukan Keagenan ('.$agency->port_type.') - '.($voyage?->voyage_code ?? '');
                $doc = $this->archive->findExistingIssued('KEAGENAN', $agency->letter_no, $name);

                if (! $doc) {
                    $doc = $this->archive->createIssuedPlaceholder('KEAGENAN', $name, [
                        'document_number' => $agency->letter_no,
                        'category_id' => \App\Models\DocumentCategory::where('group_code', 'E')->value('id'),
                        'owner_id' => $voyage?->vessel_id,
                        'period' => now()->format('Y-m'),
                        'issue_date' => $agency->letter_date?->toDateString() ?? now()->toDateString(),
                    ]);
                    $stats['documents_created']++;
                }

                if ($voyage) {
                    $doc->voyages()->syncWithoutDetaching([$voyage->id]);
                }

                $file = $agency->file_path;
                if ((! $doc->file_path || ! $disk->exists($doc->file_path)) && $file && $disk->exists($file)) {
                    $this->archive->attachFile($doc, $file, 'application/pdf', null, 'Sinkronisasi berkas keagenan');
                    $stats['files_adopted']++;
                } elseif ($doc->file_path && $disk->exists($doc->file_path) && ! $agency->file_path) {
                    $agency->update(['file_path' => $doc->file_path]);
                    $stats['links_fixed']++;
                }
            }
        });
    }

    /** Tautkan dokumen crewing & sijil ke record sumbernya, rapikan pemilik dokumen. */
    private function syncCrewingLinks(array &$stats): void
    {
        $movements = CrewMovement::whereNotNull('no_surat')->orderBy('id')->get();
        foreach ($movements as $movement) {
            $pattern = match ($movement->type) {
                'sign_off' => 'Surat Pemberhentian%',
                'kadet_on' => 'Surat Pengangkatan Taruna%',
                'kadet_off' => 'Mutasi OFF Kadet%',
                default => null,
            };
            if (! $pattern) {
                continue;
            }

            $doc = $movement->document_id
                ? Document::find($movement->document_id)
                : Document::where('source_type', 'terbitan')
                    ->where('document_number', $movement->no_surat)
                    ->where('document_name', 'like', $pattern)
                    ->first();

            if (! $doc) {
                continue;
            }

            $updates = [];
            if (! $movement->document_id) {
                $updates['document_id'] = $doc->id;
                $stats['links_fixed']++;
            }
            if ($updates) {
                $movement->update($updates);
            }

            if ($doc->owner_type !== 'crew' || (int) $doc->owner_id !== (int) $movement->crew_id) {
                $doc->update(['owner_type' => 'crew', 'owner_id' => $movement->crew_id]);
                $stats['links_fixed']++;
            }
        }

        foreach (SijilRequest::whereNotNull('no_surat')->orderBy('id')->get() as $sijil) {
            if ($sijil->document_id && Document::whereKey($sijil->document_id)->exists()) {
                continue;
            }
            $doc = Document::where('source_type', 'terbitan')
                ->where('document_number', $sijil->no_surat)
                ->where('document_name', 'like', 'Surat Permohonan Sijil%')
                ->first();
            if ($doc) {
                $sijil->update(['document_id' => $doc->id]);
                $stats['links_fixed']++;
            }
        }
    }

    /** Adopsi berkas yatim di storage/app/documents menjadi dokumen terbit yang tertaut ke modulnya. */
    private function adoptOrphanFiles(array &$stats): void
    {
        $disk = Storage::disk('local');
        if (! $disk->exists('documents')) {
            return;
        }

        $known = array_unique(array_merge(
            Document::withTrashed()->whereNotNull('file_path')->pluck('file_path')->all(),
            DocumentVersion::pluck('file_path')->all(),
        ));

        $invoices = Invoice::with('voyage')->orderBy('id')->get();

        foreach ($disk->files('documents') as $file) {
            if (in_array($file, $known, true)) {
                continue;
            }
            $base = basename($file);
            $ext = strtolower(pathinfo($base, PATHINFO_EXTENSION));
            if (! in_array($ext, ['pdf', 'jpg', 'jpeg', 'png'], true)) {
                continue;
            }

            $name = pathinfo($base, PATHINFO_FILENAME);
            $matched = false;

            if (preg_match('/^INVOICE-(.+)$/i', $name, $m)) {
                $invoice = $invoices->first(fn ($inv) => $this->normalize($inv->number) === $this->normalize($m[1]));
                if ($invoice) {
                    $isCharter = $invoice->voyage_id !== null && in_array($invoice->invoice_kind, ['dp', 'pelunasan', 'dp100'], true);
                    $templateCode = $isCharter ? 'INV_CHARTER' : 'INV_FINANCE';
                    $docName = ($isCharter ? 'Invoice Charter ' : 'Invoice ').$invoice->number;
                    $attrs = [
                        'document_number' => $invoice->number,
                        'category_id' => \App\Models\DocumentCategory::where('group_code', $isCharter ? 'E' : 'A')->value('id')
                            ?? \App\Models\DocumentCategory::where('group_code', 'E')->value('id'),
                        'owner_id' => $invoice->vessel_id ?: $invoice->voyage?->vessel_id,
                        'period' => substr($invoice->issue_date?->toDateString() ?? $invoice->created_at?->toDateString() ?? now()->toDateString(), 0, 7),
                        'issue_date' => $invoice->issue_date?->toDateString() ?? now()->toDateString(),
                        'uploaded_by' => $invoice->created_by,
                    ];
                    $doc = $this->archive->findExistingIssued($templateCode, $invoice->number, $docName)
                        ?? $this->archive->createIssuedPlaceholder($templateCode, $docName, $attrs);
                    $this->archive->attachFile($doc, $file, null, null, 'Sinkronisasi berkas invoice lama');
                    $this->archive->link($doc, 'invoice', $invoice->id);
                    if ($invoice->voyage) {
                        $doc->voyages()->syncWithoutDetaching([$invoice->voyage->id]);
                    }
                    $matched = true;
                }
            } elseif (preg_match('/^INV-CHTR-(.+)$/i', $name, $m)) {
                $invoice = $invoices->first(fn ($inv) => $this->normalize($inv->number) === $this->normalize($m[1]));
                if ($invoice) {
                    $docName = 'Invoice Charter '.$invoice->number;
                    $attrs = [
                        'document_number' => $invoice->number,
                        'category_id' => \App\Models\DocumentCategory::where('group_code', 'E')->value('id'),
                        'owner_id' => $invoice->voyage?->vessel_id,
                        'period' => substr($invoice->issue_date?->toDateString() ?? now()->toDateString(), 0, 7),
                        'issue_date' => $invoice->issue_date?->toDateString() ?? now()->toDateString(),
                        'uploaded_by' => $invoice->created_by,
                    ];
                    $doc = $this->archive->findExistingIssued('INV_CHARTER', $invoice->number, $docName)
                        ?? $this->archive->createIssuedPlaceholder('INV_CHARTER', $docName, $attrs);
                    $this->archive->attachFile($doc, $file, null, null, 'Sinkronisasi berkas invoice charter lama');
                    if ($invoice->voyage) {
                        $doc->voyages()->syncWithoutDetaching([$invoice->voyage->id]);
                    }
                    $matched = true;
                }
            } elseif (preg_match('/^PO-(.+)$/i', $name, $m)) {
                $po = PurchaseOrder::all()
                    ->first(fn ($p) => $this->normalize($p->po_number) === $this->normalize($m[1]));
                if ($po) {
                    $doc = $this->archive->findExistingIssued('PO', $po->po_number, 'Purchase Order '.$po->po_number)
                        ?? $this->archive->createIssuedPlaceholder('PO', 'Purchase Order '.$po->po_number, [
                            'document_number' => $po->po_number,
                            'category_id' => \App\Models\DocumentCategory::where('group_code', 'A')->value('id'),
                            'owner_id' => $po->vessel_id,
                            'issue_date' => $po->order_date?->toDateString() ?? now()->toDateString(),
                        ]);
                    $this->archive->attachFile($doc, $file, null, null, 'Sinkronisasi berkas PO lama');
                    $this->archive->link($doc, 'po', $po->id);
                    $matched = true;
                }
            } elseif (preg_match('/^KEAGENAN-(.+)$/i', $name, $m)) {
                $agency = AgencyAppointment::with('voyage')->get()
                    ->first(fn ($a) => $this->normalize($a->letter_no) === $this->normalize($m[1]));
                if ($agency) {
                    $doc = $this->archive->findExistingIssued('KEAGENAN', $agency->letter_no, 'Penunjukan Keagenan')
                        ?? $this->archive->createIssuedPlaceholder('KEAGENAN', 'Penunjukan Keagenan ('.$agency->port_type.') - '.($agency->voyage?->voyage_code ?? ''), [
                            'document_number' => $agency->letter_no,
                            'category_id' => \App\Models\DocumentCategory::where('group_code', 'E')->value('id'),
                            'owner_id' => $agency->voyage?->vessel_id,
                        ]);
                    $this->archive->attachFile($doc, $file, null, null, 'Sinkronisasi berkas keagenan lama');
                    $agency->update(['file_path' => $file]);
                    if ($agency->voyage) {
                        $doc->voyages()->syncWithoutDetaching([$agency->voyage->id]);
                    }
                    $matched = true;
                }
            }

            if ($matched) {
                $known[] = $file;
                $stats['files_adopted']++;
            }
        }
    }

    private function normalize(?string $value): string
    {
        return strtoupper(preg_replace('/[^A-Za-z0-9]/', '', (string) $value));
    }
}
