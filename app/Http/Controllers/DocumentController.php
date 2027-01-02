<?php

namespace App\Http\Controllers;

use App\Enums\NotificationType;
use App\Enums\VerificationStatus;
use App\Models\Approval;
use App\Models\Document;
use App\Models\DocumentCategory;
use App\Models\DocumentRequirement;
use App\Models\DocumentVersion;
use App\Models\Notification;
use App\Models\Role;
use App\Models\Vessel;
use App\Services\AuditService;
use App\Services\BatchExportLogger;
use App\Services\DocumentArchiveService;
use App\Services\DocumentExportService;
use App\Services\DocumentFileService;
use App\Services\ReminderService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class DocumentController extends Controller
{
    /** Format berkas yang diterima Document Center: PDF (maks 5 MB) & JPG/PNG (maks 2 MB). */
    public const ACCEPTED_EXTENSIONS = ['pdf', 'jpg', 'jpeg', 'png'];

    public const MAX_PDF_KB = 5120;

    public const MAX_IMAGE_KB = 2048;

    public function index(Request $request): Response
    {
        $this->authorize('viewAny', Document::class);

        $tab = $request->string('tab')->toString() ?: 'arsip';

        $query = Document::with(['category'])
            ->withMax('versions', 'uploaded_at')
            ->orderByDesc('versions_max_uploaded_at')
            ->orderByDesc('created_at')
            ->orderByDesc('id');

        // Sub-tab arsip terpadu: arsip(semua aktif) | terbitan | unggahan | expiring
        match ($tab) {
            'terbitan' => $query->where('source_type', 'terbitan')->whereNull('voided_at'),
            'unggahan' => $query->where('source_type', 'unggahan'),
            'expiring' => $query->where('is_archived', false),
            default => $query->whereNull('voided_at'),
        };

        if ($search = $request->string('search')->toString()) {
            $query->where(fn ($q) => $q
                ->where('document_name', 'like', "%{$search}%")
                ->orWhere('document_number', 'like', "%{$search}%"));
        }
        if ($group = $request->string('group')->toString()) {
            $query->whereHas('category', fn ($q) => $q->where('group_code', $group));
        }
        if ($ownerType = $request->string('owner_type')->toString()) {
            $query->where('owner_type', $ownerType);
        }
        if ($vesselId = $request->integer('vessel_id')) {
            $query->where('owner_type', 'vessel')->where('owner_id', $vesselId);
        }
        if ($status = $request->string('verification')->toString()) {
            $query->where('verification_status', $status);
        }
        if ($validity = $request->string('validity')->toString()) {
            match ($validity) {
                'expired' => $query->where('has_expiry', true)
                    ->whereNotNull('expiry_date')
                    ->whereDate('expiry_date', '<', now()->toDateString()),
                'expiring_14' => $query->where('has_expiry', true)
                    ->whereNotNull('expiry_date')
                    ->whereBetween('expiry_date', [
                        now()->toDateString(),
                        now()->addDays(14)->toDateString(),
                    ]),
                'expiring_soon' => $query->where('has_expiry', true)
                    ->whereNotNull('expiry_date')
                    ->whereBetween('expiry_date', [
                        now()->toDateString(),
                        now()->addDays(30)->toDateString(),
                    ]),
                'normal' => $query->where(function ($q) {
                    $q->where('has_expiry', false)
                        ->orWhereNull('expiry_date')
                        ->orWhereDate('expiry_date', '>', now()->addDays(30)->toDateString());
                }),
                'no_expiry' => $query->where(fn ($q) => $q
                    ->where('has_expiry', false)
                    ->orWhereNull('expiry_date')),
                default => null,
            };
        }

        $reminder = app(ReminderService::class);
        $vesselNames = \App\Models\Vessel::pluck('vessel_name', 'id');
        $crewNames = \App\Models\Crew::pluck('name', 'id');

        $documents = $query->paginate(15)->withQueryString()->through(function ($doc) use ($reminder, $vesselNames, $crewNames) {
            return $this->mapDocument($doc, $reminder, $vesselNames, $crewNames);
        });

        return Inertia::render('Documents/Index', [
            'documents' => $documents,
            'tab' => $tab,
            'filters' => $request->only(['tab', 'search', 'group', 'owner_type', 'vessel_id', 'verification', 'validity']),
            'categories' => DocumentCategory::orderBy('sort')->get(['code', 'name', 'group_code']),
            'vessels' => Vessel::orderBy('vessel_name')->get(['id', 'vessel_name', 'vessel_type']),
            'groupCounts' => DocumentCategory::selectRaw('group_code, count(*) as total')
                ->groupBy('group_code')
                ->pluck('total', 'group_code'),
            'validityCounts' => $this->validityCounts($reminder),
            'canCreate' => auth()->user()?->can('create', Document::class),
            'canVerify' => auth()->user()?->can('verify-documents'),
        ]);
    }

    public function create(Request $request): Response
    {
        $this->authorize('create', Document::class);

        return Inertia::render('Documents/Create', [
            'categories' => DocumentCategory::orderBy('sort')->get(['id', 'code', 'name', 'group_code']),
            'requirements' => DocumentRequirement::orderBy('sort')
                ->get(['code', 'name', 'group_code', 'applies_to', 'applicability', 'is_conditional']),
            'vessels' => Vessel::orderBy('vessel_name')->get(['id', 'vessel_name', 'vessel_type', 'navigation_type']),
            'voyagesList' => \App\Models\Voyage::with('vessel')->latest()->limit(80)->get(['id', 'voyage_code', 'vessel_id', 'voyage_status']),
        ]);
    }

    public function store(Request $request)
    {
        $this->authorize('create', Document::class);

        $data = $request->validate([
            'document_name' => ['required', 'string', 'max:180'],
            'category_id' => ['required', 'exists:document_categories,id'],
            'owner_type' => ['required', 'in:company,vessel'],
            'owner_id' => [
                Rule::requiredIf($request->owner_type === 'vessel'),
                'nullable',
                'integer',
                Rule::exists('vessels', 'id'),
            ],
            'requirement_code' => ['nullable', 'string', 'max:40'],
            'document_number' => ['nullable', 'string', 'max:80'],
            'issue_date' => ['nullable', 'date'],
            'has_expiry' => ['required', 'boolean'],
            'expiry_date' => ['nullable', 'date'],
            'responsible_person' => ['nullable', 'string', 'max:120'],
            'archive_location' => ['nullable', 'string', 'max:180'],
            'notes' => ['nullable', 'string', 'max:2000'],
            // Arsip terpadu (B1)
            'voyage_id' => ['nullable', 'exists:voyages,id'],
            'auto_archive_number' => ['nullable', 'boolean'],
            'has_endorsement' => ['nullable', 'boolean'],
            'endorsement_last_date' => ['nullable', 'date'],
            'endorsement_next_date' => ['nullable', 'date'],
        ]);

        $this->validateDocumentFile($request, 'file');

        if ($data['has_expiry'] && empty($data['expiry_date'])) {
            return back()->withErrors(['expiry_date' => 'Tanggal kedaluwarsa wajib diisi jika dokumen punya masa berlaku.']);
        }
        if (! $data['has_expiry']) {
            $data['expiry_date'] = null; // tanpa tanggal fiktif
        }
        if (($data['has_endorsement'] ?? false) && empty($data['endorsement_next_date'])) {
            return back()->withErrors(['endorsement_next_date' => 'Jadwal endorsement berikutnya wajib diisi untuk dokumen ber-endorsement.']);
        }

        // Inheritance: dari voyage → dokumen otomatis milik kapal voyage
        $ownerType = $data['owner_type'];
        $ownerId = $data['owner_id'] ?? null;
        if (! empty($data['voyage_id'])) {
            $voyage = \App\Models\Voyage::with('vessel')->find($data['voyage_id']);
            if ($voyage && $voyage->vessel_id) {
                $ownerType = 'vessel';
                $ownerId = $voyage->vessel_id;
            }
        }

        // Nomor arsip internal (unggahan scan), opsional, counter per kode requirement
        $archiveNumber = null;
        if ($request->boolean('auto_archive_number')) {
            $kode = strtoupper(preg_replace('/[^A-Za-z0-9]/', '', $data['requirement_code'] ?? ($data['owner_type'] === 'vessel' ? 'DOC' : 'UMM')));
            $archiveNumber = app(DocumentArchiveService::class)->nextArchiveNumber($kode ?: 'DOC');
        }

        $file = $request->file('file');
        $path = $file->store('documents', 'local');

        $document = Document::create([
            ...collect($data)->except(['voyage_id', 'auto_archive_number', 'owner_id', 'owner_type'])->all(),
            'owner_type' => $ownerType,
            'owner_id' => $ownerId,
            'source_type' => 'unggahan',
            'period' => substr(($data['issue_date'] ?? now()->toDateString()), 0, 7),
            'archive_number' => $archiveNumber,
            'has_endorsement' => $data['has_endorsement'] ?? false,
            'endorsement_last_date' => $data['endorsement_last_date'] ?? null,
            'endorsement_next_date' => $data['endorsement_next_date'] ?? null,
            'verification_status' => VerificationStatus::Uploaded->value,
            'uploaded_by' => auth()->id(),
            'file_path' => $path,
        ]);

        // Tautkan ke voyage bila dipilih
        if (! empty($data['voyage_id'])) {
            $document->voyages()->attach((int) $data['voyage_id']);
        }

        $version = DocumentVersion::create([
            'document_id' => $document->id,
            'version_number' => 1,
            'file_path' => $path,
            'file_mime' => $file->getMimeType(),
            'file_size' => $file->getSize(),
            'uploaded_at' => now(),
            'uploaded_by' => auth()->id(),
            'revision_notes' => 'Unggahan awal',
        ]);

        $document->update(['current_version_id' => $version->id]);

        AuditService::log('created', 'document', $document->id, null, collect($data)->except('file')->all(), "Dokumen baru: {$document->document_name}");
        app(ReminderService::class)->sync();

        return redirect()->route('documents.show', $document)
            ->with('success', 'Dokumen berhasil diunggah dan menunggu pemeriksaan.');
    }

    public function show(Document $document): Response
    {
        $this->authorize('view', $document);

        $document->load(['category', 'versions' => fn ($q) => $q->orderByDesc('uploaded_at')->orderByDesc('id'), 'voyages']);

        $user = auth()->user();
        $fileMeta = $this->fileMetadata($document);

        return Inertia::render('Documents/Show', [
            'document' => [
                'id' => $document->id,
                'document_name' => $document->document_name,
                'document_number' => $document->document_number,
                'requirement_code' => $document->requirement_code,
                'owner_type' => $document->owner_type,
                'owner_id' => $document->owner_id,
                'owner_name' => $document->ownerName(),
                'category' => $document->category,
                'issue_date' => $document->issue_date?->toDateString(),
                'has_expiry' => $document->has_expiry,
                'expiry_date' => $document->expiry_date?->toDateString(),
                'verification_status' => $document->verification_status,
                'responsible_person' => $document->responsible_person,
                'archive_location' => $document->archive_location,
                'notes' => $document->notes,
                'uploaded_by_name' => $document->uploader?->name,
                'created_at' => $document->created_at?->toDateTimeString(),
                'updated_at' => $document->updated_at?->toDateTimeString(),
                'current_version_id' => $document->current_version_id,
                'file_path' => $document->file_path,
                'file_name' => $fileMeta['file_name'],
                'file_mime' => $fileMeta['file_mime'],
                'file_size' => $fileMeta['file_size'],
                'file_extension' => $fileMeta['file_extension'],
                'file_exists' => $fileMeta['file_exists'],
                'file_kind' => $fileMeta['file_kind'],
                'is_image' => $fileMeta['is_image'],
                'validity' => app(ReminderService::class)
                    ->validity($document->expiry_date?->toDateString(), $document->has_expiry),
                'days_left' => app(ReminderService::class)
                    ->daysUntil($document->expiry_date?->toDateString()),
                // Arsip terpadu (B1/B2)
                'source_type' => $document->source_type,
                'archive_number' => $document->archive_number,
                'period' => $document->period,
                'voided_at' => $document->voided_at?->toDateTimeString(),
                'void_reason' => $document->void_reason,
                'has_endorsement' => (bool) $document->has_endorsement,
                'endorsement_last_date' => $document->endorsement_last_date?->toDateString(),
                'endorsement_next_date' => $document->endorsement_next_date?->toDateString(),
                'endorsement_days_left' => $document->has_endorsement && $document->endorsement_next_date
                    ? app(ReminderService::class)->daysUntil($document->endorsement_next_date->toDateString())
                    : null,
                'can_void' => $document->source_type === 'terbitan' && ! $document->voided_at,
            ],
            'relations' => $document->relationsFrom()->with('toDocument')->get()->map(fn ($r) => [
                'id' => $r->id,
                'direction' => 'dari',
                'relation_type' => $r->relation_type,
                'notes' => $r->notes,
                'related' => [
                    'id' => $r->toDocument?->id,
                    'document_name' => $r->toDocument?->document_name,
                    'document_number' => $r->toDocument?->document_number,
                ],
            ])->concat($document->relationsTo()->with('fromDocument')->get()->map(fn ($r) => [
                'id' => $r->id,
                'direction' => 'ke',
                'relation_type' => $r->relation_type,
                'notes' => $r->notes,
                'related' => [
                    'id' => $r->fromDocument?->id,
                    'document_name' => $r->fromDocument?->document_name,
                    'document_number' => $r->fromDocument?->document_number,
                ],
            ])),
            'versions' => $document->versions->map(fn ($v) => [
                'id' => $v->id,
                'version_number' => $v->version_number,
                'uploaded_at' => $v->uploaded_at,
                'uploaded_by' => $v->uploader?->name,
                'revision_notes' => $v->revision_notes,
                'file_mime' => $v->file_mime,
                'file_size' => $v->file_size,
                'is_current' => $v->id === $document->current_version_id,
            ]),
            'approvals' => Approval::where('approvable_type', 'document')
                ->where('approvable_id', $document->id)
                ->with('approver')
                ->orderByDesc('decision_timestamp')
                ->get()
                ->map(fn ($a) => [
                    'id' => $a->id,
                    'approval_status' => $a->approval_status,
                    'approval_scope' => $a->approval_scope,
                    'approver_name' => $a->approver?->name,
                    'comments' => $a->comments,
                    'decision_timestamp' => $a->decision_timestamp,
                ]),
            'voyages' => $document->voyages->map(fn ($v) => [
                'id' => $v->id,
                'voyage_code' => $v->voyage_code,
                'voyage_status' => $v->voyage_status,
            ]),
            'categories' => DocumentCategory::orderBy('sort')->get(['id', 'code', 'name', 'group_code']),
            'requirements' => DocumentRequirement::orderBy('sort')
                ->get(['code', 'name', 'group_code', 'applies_to', 'applicability', 'is_conditional']),
            'actions' => [
                'can_submit' => $user?->can('submit', $document)
                    && in_array($document->verification_status, [
                        VerificationStatus::Draft->value,
                        VerificationStatus::Uploaded->value,
                        VerificationStatus::RevisionRequired->value,
                    ], true),
                'can_verify' => $user?->can('verify', $document)
                    && $document->verification_status === VerificationStatus::UnderReview->value,
                'can_edit' => $user?->can('update', $document),
                'can_upload_version' => $user?->can('update', $document),
            ],
        ]);
    }

    public function update(Request $request, Document $document)
    {
        $this->authorize('update', $document);

        $data = $request->validate([
            'document_name' => ['required', 'string', 'max:180'],
            'category_id' => ['required', 'exists:document_categories,id'],
            'requirement_code' => ['nullable', 'string', 'max:40'],
            'document_number' => ['nullable', 'string', 'max:80'],
            'issue_date' => ['nullable', 'date'],
            'has_expiry' => ['required', 'boolean'],
            'expiry_date' => ['nullable', 'date'],
            'responsible_person' => ['nullable', 'string', 'max:120'],
            'archive_location' => ['nullable', 'string', 'max:180'],
            'notes' => ['nullable', 'string', 'max:2000'],
            'has_endorsement' => ['nullable', 'boolean'],
            'endorsement_last_date' => ['nullable', 'date'],
            'endorsement_next_date' => ['nullable', 'date'],
        ]);

        if ($data['has_expiry'] && empty($data['expiry_date'])) {
            return back()->withErrors(['expiry_date' => 'Tanggal kedaluwarsa wajib diisi jika dokumen punya masa berlaku.']);
        }
        if (! $data['has_expiry']) {
            $data['expiry_date'] = null;
        }
        $data['has_endorsement'] = $data['has_endorsement'] ?? false;
        if (! $data['has_endorsement']) {
            $data['endorsement_last_date'] = null;
            $data['endorsement_next_date'] = null;
        }

        $before = $document->only(array_keys($data));
        $document->update($data);

        AuditService::log('updated', 'document', $document->id, $before, $data, "Metadata dokumen diperbarui: {$document->document_name}");
        app(ReminderService::class)->sync();

        return back()->with('success', 'Metadata dokumen diperbarui.');
    }

    public function submit(Request $request, Document $document)
    {
        $this->authorize('submit', $document);

        $document->update(['verification_status' => VerificationStatus::UnderReview->value]);
        AuditService::log('submitted', 'document', $document->id, null, ['status' => 'under_review'], 'Diajukan untuk pemeriksaan', null, 'document', $document->id);

        $this->notifyRoles(['direktur'], NotificationType::ApprovalPending, 'Dokumen menunggu pemeriksaan', "\"{$document->document_name}\" diajukan untuk ditinjau.", 'document', $document->id);

        return back()->with('success', 'Dokumen diajukan untuk pemeriksaan supervisor.');
    }

    public function verify(Request $request, Document $document)
    {
        $this->authorize('verify', $document);

        if ($document->verification_status !== VerificationStatus::UnderReview->value) {
            return back()->with('error', 'Dokumen tidak dalam status menunggu pemeriksaan. Approval hanya satu tingkat.');
        }

        $request->validate(['comments' => ['nullable', 'string', 'max:1000']]);

        $before = ['status' => $document->verification_status];
        $document->update(['verification_status' => VerificationStatus::Verified->value]);

        Approval::create([
            'approvable_type' => 'document',
            'approvable_id' => $document->id,
            'approver_id' => auth()->id(),
            'approval_scope' => 'internal',
            'approval_status' => 'approved',
            'comments' => $request->string('comments')->toString() ?: null,
            'decision_timestamp' => now(),
        ]);

        AuditService::log('verified', 'document', $document->id, $before, ['status' => 'verified'], 'Dokumen disetujui (verifikasi internal)', $request->string('comments')->toString(), 'document', $document->id);

        return back()->with('success', 'Dokumen diverifikasi (persetujuan internal).');
    }

    public function requestRevision(Request $request, Document $document)
    {
        $this->authorize('verify', $document);

        if ($document->verification_status !== VerificationStatus::UnderReview->value) {
            return back()->with('error', 'Dokumen tidak dalam status menunggu pemeriksaan.');
        }

        $request->validate(['comments' => ['required', 'string', 'max:1000']]);

        $before = ['status' => $document->verification_status];
        $document->update(['verification_status' => VerificationStatus::RevisionRequired->value]);

        Approval::create([
            'approvable_type' => 'document',
            'approvable_id' => $document->id,
            'approver_id' => auth()->id(),
            'approval_scope' => 'internal',
            'approval_status' => 'revision_required',
            'comments' => $request->string('comments')->toString(),
            'decision_timestamp' => now(),
        ]);

        AuditService::log('revision_required', 'document', $document->id, $before, ['status' => 'revision_required'], 'Dikembalikan untuk revisi', $request->string('comments')->toString(), 'document', $document->id);

        $this->notifyRoles(['kepala_operasional', 'administrator', 'direktur'], NotificationType::DocRevision, 'Dokumen perlu revisi', "\"{$document->document_name}\": {$request->string('comments')}", 'document', $document->id);

        return back()->with('success', 'Dokumen dikembalikan untuk revisi.');
    }

    public function reject(Request $request, Document $document)
    {
        $this->authorize('verify', $document);

        if ($document->verification_status !== VerificationStatus::UnderReview->value) {
            return back()->with('error', 'Dokumen tidak dalam status menunggu pemeriksaan.');
        }

        $request->validate(['comments' => ['required', 'string', 'max:1000']]);

        $before = ['status' => $document->verification_status];
        $document->update(['verification_status' => VerificationStatus::Rejected->value]);

        Approval::create([
            'approvable_type' => 'document',
            'approvable_id' => $document->id,
            'approver_id' => auth()->id(),
            'approval_scope' => 'internal',
            'approval_status' => 'rejected',
            'comments' => $request->string('comments')->toString(),
            'decision_timestamp' => now(),
        ]);

        AuditService::log('rejected', 'document', $document->id, $before, ['status' => 'rejected'], 'Dokumen ditolak', $request->string('comments')->toString(), 'document', $document->id);

        return back()->with('success', 'Dokumen ditolak.');
    }

    public function storeVersion(Request $request, Document $document)
    {
        $this->authorize('update', $document);

        $request->validate([
            'revision_notes' => ['nullable', 'string', 'max:500'],
        ]);
        $this->validateDocumentFile($request, 'file');

        $file = $request->file('file');
        $path = $file->store('documents', 'local');

        $nextVersion = (int) $document->versions()->max('version_number') + 1;
        $version = DocumentVersion::create([
            'document_id' => $document->id,
            'version_number' => $nextVersion,
            'file_path' => $path,
            'file_mime' => $file->getMimeType(),
            'file_size' => $file->getSize(),
            'uploaded_at' => now(),
            'uploaded_by' => auth()->id(),
            'revision_notes' => $request->string('revision_notes')->toString() ?: "Revisi v{$nextVersion}",
        ]);

        $document->update([
            'current_version_id' => $version->id,
            'file_path' => $path,
            'verification_status' => VerificationStatus::Uploaded->value,
        ]);

        AuditService::log('new_version', 'document', $document->id, null, ['version' => $nextVersion], "Versi baru v{$nextVersion}", $request->string('revision_notes')->toString(), 'document', $document->id);

        return back()->with('success', "Versi baru v{$nextVersion} tersimpan. Status kembali: Terunggah.");
    }

    public function download(Request $request, Document $document, ?int $versionId = null)
    {
        $this->authorize('download', $document);

        $path = $this->resolveDocumentPath($document, $versionId);

        if (! $path) {
            return back()->with('error', 'Dokumen belum diunggah atau tidak ditemukan.');
        }

        $ext = pathinfo($path, PATHINFO_EXTENSION);
        $name = preg_replace('/[^A-Za-z0-9._-]+/', '_', $document->document_name).($ext ? ".{$ext}" : '');

        return Storage::disk('local')->download($path, $name);
    }

    /**
     * Pratinjau GAMBAR saja (JPG/PNG). PDF/Office TIDAK pernah ditampilkan inline;
     * dokumen PDF hanya dapat diunduh untuk diperiksa pengguna.
     */
    public function image(Request $request, Document $document, ?int $versionId = null)
    {
        $this->authorize('download', $document);

        $path = $this->resolveDocumentPath($document, $versionId);
        if (! $path) {
            abort(404, 'Dokumen belum diunggah atau berkas tidak ditemukan.');
        }

        $ext = strtolower(pathinfo($path, PATHINFO_EXTENSION));
        abort_unless(in_array($ext, ['jpg', 'jpeg', 'png'], true), 404);

        $mime = $ext === 'png' ? 'image/png' : 'image/jpeg';
        $actualMime = Storage::disk('local')->mimeType($path);
        abort_unless(in_array($actualMime, ['image/jpeg', 'image/png'], true), 404);

        $name = preg_replace('/[^A-Za-z0-9._-]+/', '_', $document->document_name).".{$ext}";

        return Storage::disk('local')->response($path, $name, [
            'Content-Type' => $mime,
            'Content-Disposition' => 'inline; filename="'.$name.'"',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    /**
     * Export batch dokumen terpilih ke satu berkas ZIP - KHUSUS DEVELOPER.
     * Role perusahaan (termasuk Direktur) ditolak di backend.
     */
    public function exportZip(Request $request)
    {
        abort_unless($request->user()?->canBatch() && $request->user()->can('documents.batch_download'), 403, 'Batch download hanya diizinkan untuk Developer.');

        $data = $request->validate([
            'basis' => ['required', 'in:label,kelompok,pemilik,vessel'],
            'values' => ['required', 'array', 'min:1'],
            'values.*' => ['string', 'max:120'],
        ]);

        $result = app(DocumentExportService::class)->buildZip($data['basis'], $data['values']);

        BatchExportLogger::log($request, 'documents', 'zip', $data, count($data['values']), $result['filename']);

        return response()
            ->download($result['path'], $result['filename'], [
                'Content-Type' => 'application/zip',
            ])
            ->deleteFileAfterSend(true);
    }

    /**
     * Validasi ketat berkas dokumen: hanya PDF (maks 5 MB) dan JPG/PNG (maks 2 MB).
     * Diterapkan pada unggahan baru maupun versi baru.
     */
    private function validateDocumentFile(Request $request, string $field = 'file'): string
    {
        $request->validate([
            $field => ['required', 'file', 'max:'.self::MAX_PDF_KB],
        ], [
            $field.'.required' => 'Berkas dokumen wajib dipilih.',
            $field.'.max' => 'Ukuran berkas PDF maksimal 5 MB.',
        ]);

        $file = $request->file($field);
        $ext = strtolower((string) $file->getClientOriginalExtension());
        if (! in_array($ext, self::ACCEPTED_EXTENSIONS, true)) {
            throw ValidationException::withMessages([
                $field => 'Format berkas tidak diizinkan. Gunakan PDF (maks 5 MB) atau JPG/PNG (maks 2 MB).',
            ]);
        }

        $mime = $file->getMimeType();
        $mimeOk = match ($ext) {
            'pdf' => $mime === 'application/pdf',
            'jpg', 'jpeg' => in_array($mime, ['image/jpeg', 'image/jpg'], true),
            'png' => $mime === 'image/png',
            default => false,
        };

        // Verifikasi tanda tangan magic bytes: isi berkas wajib sesuai ekstensinya.
        $handle = @fopen($file->getRealPath(), 'rb');
        $head = $handle ? (string) fread($handle, 8) : '';
        if ($handle) {
            fclose($handle);
        }
        $magicOk = match ($ext) {
            'pdf' => str_starts_with($head, '%PDF-'),
            'png' => str_starts_with($head, "\x89PNG\r\n\x1a\n"),
            'jpg', 'jpeg' => str_starts_with($head, "\xFF\xD8\xFF"),
            default => false,
        };
        if (! $mimeOk || ! $magicOk) {
            throw ValidationException::withMessages([
                $field => 'Isi berkas tidak sesuai dengan ekstensinya. Gunakan PDF, JPG, atau PNG yang valid.',
            ]);
        }

        $maxKb = $ext === 'pdf' ? self::MAX_PDF_KB : self::MAX_IMAGE_KB;
        if ($file->getSize() > $maxKb * 1024) {
            throw ValidationException::withMessages([
                $field => $ext === 'pdf'
                    ? 'Ukuran berkas PDF maksimal 5 MB.'
                    : 'Ukuran berkas gambar JPG/PNG maksimal 2 MB.',
            ]);
        }

        return $ext;
    }

    /**
     * Metadata berkas untuk informasi dokumen.
     *
     * @return array{file_name: ?string, file_mime: ?string, file_size: ?int, file_extension: ?string, file_exists: bool, file_kind: string, is_image: bool}
     */
    private function fileMetadata(Document $document, ?int $versionId = null): array
    {
        return app(DocumentFileService::class)->metadata($document, $versionId);
    }

    private function formatBytes(int $bytes): string
    {
        if ($bytes >= 1048576) {
            return number_format($bytes / 1048576, 2, ',', '.').' MB';
        }
        if ($bytes >= 1024) {
            return number_format($bytes / 1024, 1, ',', '.').' KB';
        }

        return $bytes.' B';
    }

    /**
     * Tentukan path berkas dokumen; regenerasi otomatis untuk dokumen terbitan.
     */
    private function resolveDocumentPath(Document $document, ?int $versionId = null): ?string
    {
        $path = $document->file_path;
        if ($versionId) {
            $version = $document->versions()->find($versionId);
            $path = $version?->file_path;
        }

        if ($path && Storage::disk('local')->exists($path)) {
            return $path;
        }

        if ($document->source_type === 'terbitan') {
            $generator = app(\App\Services\Generators\DocumentGeneratorService::class);
            $voyage = $document->voyages()->first();
            $templateCode = $document->template?->code;

            if ($voyage && ($templateCode === 'SPAL' || str_contains($document->document_name, 'SPAL'))) {
                $res = $generator->generateSpal($voyage);
                $path = $res['path'];
            } elseif ($voyage && ($templateCode === 'KEAGENAN' || str_contains($document->document_name, 'Keagenan'))) {
                $agency = $voyage->agencyAppointments()->first();
                if ($agency) {
                    $res = $generator->generateAgency($agency);
                    $path = $res['path'];
                }
            } elseif ($templateCode === 'PO' || str_contains($document->document_name, 'Purchase Order')) {
                $po = \App\Models\PurchaseOrder::where('po_number', $document->document_number)->first();
                if ($po) {
                    $res = $generator->generatePo($po);
                    $path = $res['path'];
                }
            } elseif ($templateCode === 'INV_CHARTER' || str_contains($document->document_name, 'Invoice Charter')) {
                $inv = \App\Models\Invoice::where('number', $document->document_number)->first();
                if ($inv) {
                    $res = $generator->generateCharterInvoice($inv, $inv->invoice_kind ?? 'dp');
                    $path = $res['path'];
                }
            } elseif ($templateCode === 'INV_FINANCE' || str_contains($document->document_name, 'Invoice')) {
                $inv = \App\Models\Invoice::where('number', $document->document_number)->first();
                if ($inv) {
                    $path = $generator->generateFinanceInvoice($inv)['path'];
                }
            }
        }

        if (! $path || ! Storage::disk('local')->exists($path)) {
            return null;
        }

        return $path;
    }

    private function mapDocument(
        Document $doc,
        ReminderService $reminder,
        $vesselNames = null,
        $crewNames = null,
    ): array {
        $ownerName = match ($doc->owner_type) {
            'vessel' => ($vesselNames[$doc->owner_id] ?? null)
                ?? \App\Models\Vessel::whereKey($doc->owner_id)->value('vessel_name'),
            'crew' => ($crewNames[$doc->owner_id] ?? null)
                ?? \App\Models\Crew::whereKey($doc->owner_id)->value('name'),
            default => 'PT Teratai Sejahtera Line',
        };

        return [
            'id' => $doc->id,
            'document_name' => $doc->document_name,
            'document_number' => $doc->document_number,
            'requirement_code' => $doc->requirement_code,
            'owner_type' => $doc->owner_type,
            'owner_id' => $doc->owner_id,
            'owner_name' => $ownerName,
            'source_type' => $doc->source_type,
            'archive_number' => $doc->archive_number,
            'is_voided' => $doc->voided_at !== null,
            'has_endorsement' => (bool) $doc->has_endorsement,
            'endorsement_next_date' => $doc->endorsement_next_date?->toDateString(),
            'group_code' => $doc->category?->group_code,
            'category_name' => $doc->category?->name,
            'has_expiry' => $doc->has_expiry,
            'expiry_date' => $doc->expiry_date?->toDateString(),
            'verification_status' => $doc->verification_status,
            'validity' => $reminder->validity($doc->expiry_date?->toDateString(), $doc->has_expiry),
            'days_left' => $reminder->daysUntil($doc->expiry_date?->toDateString()),
            'responsible_person' => $doc->responsible_person,
            'created_at' => $doc->created_at?->toDateTimeString(),
            'updated_at' => $doc->updated_at?->toDateTimeString(),
        ];
    }

    private function validityCounts(ReminderService $reminder): array
    {
        $docs = Document::where('is_archived', false)->get(['id', 'has_expiry', 'expiry_date']);
        $counts = ['normal' => 0, 'expiring_soon' => 0, 'expired' => 0, 'no_expiry' => 0];
        foreach ($docs as $doc) {
            $counts[$reminder->validity($doc->expiry_date?->toDateString(), $doc->has_expiry)]++;
        }

        return $counts;
    }

    private function notifyRoles(array $roleSlugs, NotificationType|string $type, string $title, string $message, string $refType, int $refId): void
    {
        $typeValue = $type instanceof NotificationType ? $type->value : $type;
        $users = Role::whereIn('slug', $roleSlugs)->with('users')->get()->flatMap->users->unique('id');
        foreach ($users as $user) {
            Notification::create([
                'recipient_id' => $user->id,
                'notification_type' => $typeValue,
                'title' => $title,
                'message' => $message,
                'reference_type' => $refType,
                'reference_id' => $refId,
                'read_status' => false,
                'created_at' => now(),
            ]);
        }
    }

    /** Arsip dokumen (soft delete) - file tetap tersimpan. */
    public function archive(Document $document)
    {
        $this->authorize('update', $document);

        $before = $document->only(['document_name', 'verification_status', 'is_archived']);
        $document->update(['is_archived' => true]);
        $document->delete();

        \App\Services\AuditService::log('archived', 'document', $document->id, $before, null, "Dokumen diarsipkan: {$document->document_name}");

        return back()->with('success', 'Dokumen diarsipkan (file tetap tersimpan, bisa dipulihkan lewat database).');
    }

    /** Void dokumen terbit - nomor tidak dipakai ulang, file tetap arsip. */
    public function void(Request $request, Document $document)
    {
        abort_unless(auth()->user()?->can('documents.void'), 403);

        $request->validate(['reason' => ['required', 'string', 'max:500']]);

        if ($document->source_type !== 'terbitan') {
            return back()->with('error', 'Hanya dokumen terbitan yang dapat di-void. Unggahan cukup diarsipkan.');
        }

        $document->update([
            'voided_at' => now(),
            'void_reason' => $request->string('reason')->toString(),
        ]);

        AuditService::log('voided', 'document', $document->id, null, ['reason' => $request->string('reason')], "Dokumen terbit dibatalkan (void): {$document->document_name}");

        return back()->with('success', 'Dokumen dibatalkan (void) - nomor tidak dipakai ulang, file tetap tersimpan.');
    }
}
