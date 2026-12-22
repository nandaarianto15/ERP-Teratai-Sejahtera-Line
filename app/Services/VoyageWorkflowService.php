<?php

namespace App\Services;

use App\Enums\ApprovalStatus;
use App\Enums\ChecklistApplicability;
use App\Enums\ChecklistCompletion;
use App\Enums\NotificationType;
use App\Enums\VoyageEventType;
use App\Enums\VoyageStatus;
use App\Models\Approval;
use App\Models\Notification;
use App\Models\Role;
use App\Models\VesselPosition;
use App\Models\Voyage;
use App\Models\VoyageChecklist;
use App\Models\VoyageEvent;
use App\Models\VoyageStatusOption;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Str;
use InvalidArgumentException;

/**
 * Alur status perjalanan operasional + status kustom + checklist dinamis.
 *
 * Alur utama:
 * Direncanakan -> Standby di Area BBM -> Proses Pengisian BBM ->
 * Selesai Pengisian BBM / Menuju Titik Vessel -> Pengisian Vessel ->
 * Perlengkapan Dokumen BBM -> Perlengkapan Dokumen Perjalanan ->
 * Siap Berangkat -> Berangkat -> Dalam Pelayaran -> Tiba -> Selesai.
 *
 * Dari Siap Berangkat dapat kembali ke Proses Pengisian BBM atau langsung Berangkat.
 * Status selain daftar sistem dapat dibuat pengguna (custom) dan tersimpan sebagai opsi dropdown.
 */
class VoyageWorkflowService
{
    public const ACTIVE_STATUSES = [
        'planned', 'standby_bbm', 'filling_bbm', 'to_vessel_point', 'filling_vessel',
        'document_bbm', 'document_voyage', 'ready_for_departure', 'departed', 'in_transit', 'arrived', 'delayed',
    ];

    public const DOCUMENT_STATUSES = ['document_bbm', 'document_voyage'];

    public const WORKFLOW_ORDER = [
        'planned' => 1,
        'standby_bbm' => 2,
        'filling_bbm' => 3,
        'to_vessel_point' => 4,
        'filling_vessel' => 5,
        'document_bbm' => 6,
        'document_voyage' => 7,
        'ready_for_departure' => 8,
        'departed' => 9,
        'in_transit' => 10,
        'arrived' => 11,
        'completed' => 12,
        'delayed' => 98,
        'cancelled' => 99,
    ];

    public const STATUS_LABELS = [
        'planned' => 'Direncanakan',
        'standby_bbm' => 'Standby di Area BBM',
        'filling_bbm' => 'Proses Pengisian BBM',
        'to_vessel_point' => 'Selesai Pengisian BBM / Menuju Titik Vessel',
        'filling_vessel' => 'Pengisian Vessel',
        'document_bbm' => 'Perlengkapan Dokumen BBM',
        'document_voyage' => 'Perlengkapan Dokumen Perjalanan',
        'ready_for_departure' => 'Siap Berangkat',
        'departed' => 'Berangkat',
        'in_transit' => 'Dalam Pelayaran',
        'arrived' => 'Tiba',
        'completed' => 'Selesai',
        'delayed' => 'Tertunda',
        'cancelled' => 'Dibatalkan',
    ];

    /** Transisi status sistem yang diizinkan. Status custom selalu tersedia sebagai opsi tambahan. */
    public const TRANSITIONS = [
        'planned' => ['standby_bbm', 'delayed', 'cancelled'],
        'standby_bbm' => ['filling_bbm', 'planned', 'cancelled'],
        'filling_bbm' => ['to_vessel_point', 'standby_bbm', 'cancelled'],
        'to_vessel_point' => ['filling_vessel', 'filling_bbm', 'cancelled'],
        'filling_vessel' => ['document_bbm', 'to_vessel_point', 'cancelled'],
        'document_bbm' => ['document_voyage', 'filling_vessel', 'cancelled'],
        'document_voyage' => ['ready_for_departure', 'document_bbm', 'cancelled'],
        'ready_for_departure' => ['standby_bbm', 'filling_bbm', 'departed', 'delayed', 'cancelled'],
        'departed' => ['in_transit', 'ready_for_departure', 'delayed', 'cancelled'],
        'in_transit' => ['arrived', 'departed', 'delayed'],
        'arrived' => ['completed', 'in_transit', 'delayed'],
        'completed' => ['arrived'],
        'delayed' => ['planned', 'standby_bbm', 'ready_for_departure', 'departed', 'in_transit', 'arrived', 'cancelled'],
        'cancelled' => ['planned'],
    ];

    /**
     * Cari voyage aktif (belum selesai/dibatalkan) yang memakai salah satu kapal.
     * Kapal dianggap terpakai bila menjadi vessel utama, tugboat, atau barge.
     *
     * @param  array<int, int|string|null>  $vesselIds
     * @return \Illuminate\Support\Collection<int, Voyage>
     */
    public function activeVoyageConflicts(array $vesselIds, ?int $ignoreVoyageId = null)
    {
        $ids = array_values(array_unique(array_filter(array_map('intval', $vesselIds))));
        if ($ids === []) {
            return collect();
        }

        return Voyage::with(['vessel', 'relationships'])
            ->whereNotIn('voyage_status', ['completed', 'cancelled'])
            ->when($ignoreVoyageId, fn ($query) => $query->where('id', '!=', $ignoreVoyageId))
            ->where(function ($query) use ($ids) {
                $query->whereIn('vessel_id', $ids)
                    ->orWhereHas('relationships', function ($relationshipQuery) use ($ids) {
                        $relationshipQuery->whereIn('tugboat_id', $ids)
                            ->orWhereIn('barge_id', $ids);
                    });
            })
            ->orderByDesc('planned_departure')
            ->orderByDesc('id')
            ->get();
    }

    public static function isBackwardTransition(string $from, string $to): bool
    {
        if ($from === 'ready_for_departure' && in_array($to, ['standby_bbm', 'filling_bbm'], true)) {
            return false; // cabang sah: kembali mengisi BBM sebelum berangkat
        }
        $orderFrom = self::WORKFLOW_ORDER[$from] ?? 0;
        $orderTo = self::WORKFLOW_ORDER[$to] ?? 0;

        if ($orderFrom > 0 && $orderTo > 0) {
            return $orderTo < $orderFrom;
        }

        return false;
    }

    public static function isSystemStatus(string $status): bool
    {
        return array_key_exists($status, self::STATUS_LABELS);
    }

    public static function statusLabel(string $status): string
    {
        try {
            $label = VoyageStatusOption::where('code', $status)->value('label');
            if ($label) {
                return (string) $label;
            }
        } catch (\Throwable) {
            // tabel belum dibuat (mis. saat migrasi awal)
        }

        return self::STATUS_LABELS[$status] ?? ucfirst(str_replace('_', ' ', $status));
    }

    /** @return list<array{code:string,label:string,is_system:bool,sort_order:int}> */
    public function statusOptions(): array
    {
        try {
            $rows = VoyageStatusOption::where('is_active', true)
                ->orderBy('sort_order')->orderBy('id')->get();
            if ($rows->isNotEmpty()) {
                return $rows->map(fn (VoyageStatusOption $row) => [
                    'code' => $row->code,
                    'label' => $row->label,
                    'is_system' => (bool) $row->is_system,
                    'sort_order' => (int) $row->sort_order,
                ])->values()->all();
            }
        } catch (\Throwable) {
            // fallback di bawah
        }

        return collect(self::STATUS_LABELS)
            ->map(fn ($label, $code) => [
                'code' => $code,
                'label' => $label,
                'is_system' => true,
                'sort_order' => self::WORKFLOW_ORDER[$code] ?? 50,
            ])->values()->all();
    }

    /** @return list<string> kode status yang dapat dipilih dari status saat ini */
    public function nextStatusCodes(Voyage $voyage): array
    {
        $current = $voyage->voyage_status;
        $base = self::TRANSITIONS[$current] ?? array_values(array_diff(array_keys(self::STATUS_LABELS), [$current]));
        $custom = [];
        try {
            $custom = VoyageStatusOption::where('is_active', true)
                ->where('is_system', false)
                ->where('code', '!=', $current)
                ->orderBy('sort_order')->orderBy('id')->pluck('code')->all();
        } catch (\Throwable) {
            // abaikan
        }

        return array_values(array_unique([...$base, ...$custom]));
    }

    /**
     * Target status yang guidance-nya perlu dikirim ke UI. Termasuk status saat ini
     * ketika sedang dalam pelayaran agar modal bisa menampilkan checklist reporting.
     *
     * @return list<string>
     */
    public function guidanceTargets(Voyage $voyage): array
    {
        $targets = $this->nextStatusCodes($voyage);
        if (in_array($voyage->voyage_status, ['departed', 'in_transit', 'arrived'], true)) {
            $targets[] = $voyage->voyage_status;
        }

        return array_values(array_unique($targets));
    }

    /**
     * Checklist persiapan sebelum berpindah ke status tujuan.
     * Item dengan `dynamic` dievaluasi di frontend berdasarkan isian form.
     *
     * @return list<array{key:string,label:string,ready:bool,dynamic:?string}>
     */
    public function preparationChecklist(Voyage $voyage, string $to): array
    {
        $from = $voyage->voyage_status;
        $items = [];
        $hasDynamicNote = false;

        $add = static function (string $key, string $label, bool $ready = false, ?string $dynamic = null) use (&$items, &$hasDynamicNote): void {
            if (collect($items)->contains('key', $key)) {
                return;
            }
            if ($dynamic === 'note') {
                $hasDynamicNote = true;
            }
            $items[] = [
                'key' => $key,
                'label' => $label,
                'ready' => $ready,
                'dynamic' => $dynamic,
            ];
        };

        $routeReady = filled($voyage->origin) && filled($voyage->destination);
        $scheduleReady = $voyage->planned_departure !== null;
        $vessel = $voyage->vessel;
        $vesselLocationReady = $vessel !== null && $vessel->last_lat !== null && $vessel->last_lng !== null;

        $checklists = $voyage->relationLoaded('checklists')
            ? $voyage->checklists
            : $voyage->checklists()->get();
        $required = $checklists->where('applicability', ChecklistApplicability::Wajib->value);
        $requiredDone = $required->where('completion_status', ChecklistCompletion::Terpenuhi->value)->count();
        $documentsReady = $required->isEmpty() || $requiredDone >= $required->count();

        $isReporting = $from === $to;
        $isCustomTarget = ! self::isSystemStatus($to);

        if ($isCustomTarget) {
            $add('custom_status', 'Ketik status baru', false, 'custom_status');
        }

        if ($to === 'standby_bbm') {
            $add('standby_duration', 'Durasi standby diisi (minimal 1 menit)', false, 'standby_duration');
            $add('standby_location', 'Titik koordinat standby ditandai di peta', false, 'coordinates');
        } elseif ($isReporting) {
            $add('report_note', 'Laporan perjalanan diisi (atau titik lokasi diperbarui)', false, 'note');
            $add('location', 'Titik lokasi kapal diperbarui di peta', false, 'coordinates');
        } elseif ($to === 'departed') {
            $add('departure_note', 'Laporan keberangkatan diisi', false, 'note');
            $add('location', 'Titik lokasi kapal diperbarui di peta', false, 'coordinates');
        } elseif ($to === 'in_transit') {
            $add('transit_note', 'Laporan perjalanan diisi', false, 'note');
            $add('location', 'Titik lokasi kapal diperbarui di peta', false, 'coordinates');
        } elseif ($to === 'arrived') {
            $add('arrival_note', 'Laporan kedatangan diisi', false, 'note');
            $add('location', 'Titik lokasi kapal diperbarui di peta', false, 'coordinates');
        } elseif ($to === 'delayed') {
            $add('delay_note', 'Alasan penundaan diisi pada catatan', false, 'note');
        } elseif ($to === 'cancelled') {
            $add('cancel_note', 'Alasan pembatalan diisi pada catatan', false, 'note');
        } elseif ($to === 'completed') {
            $add('completion_note', 'Catatan penyelesaian perjalanan diisi', false, 'note');
        }

        if (in_array($to, ['document_bbm', 'document_voyage', 'ready_for_departure'], true)) {
            $label = $required->isEmpty()
                ? 'Checklist dokumen wajib tersedia'
                : 'Seluruh dokumen wajib terpenuhi ('.$requiredDone.'/'.$required->count().')';
            $add('documents', $label, $documentsReady);
        }

        if ($to === 'completed') {
            $add('documents', 'Dokumen perjalanan lengkap', $documentsReady);
        }

        if (
            ! $isReporting
            && in_array($to, ['planned', 'ready_for_departure', 'departed', 'in_transit', 'arrived', 'delayed', 'completed'], true)
        ) {
            $add('route', 'Rute asal dan tujuan sudah ditetapkan', $routeReady);
            $add('schedule', 'Jadwal keberangkatan tersedia', $scheduleReady);
        }

        if (in_array($to, ['ready_for_departure', 'completed'], true)) {
            $add('vessel_location', 'Titik lokasi terakhir kapal tersedia', $vesselLocationReady);
        }

        if (self::isBackwardTransition($from, $to) && $from !== $to && ! $hasDynamicNote) {
            $add('reason', 'Alasan perubahan status diisi pada catatan', false, 'note');
        }

        if ($items === []) {
            $add('vessel', 'Kapal sudah ditetapkan', $voyage->vessel_id !== null);
            $add('route', 'Rute asal dan tujuan sudah ditetapkan', $routeReady);
            $add('schedule', 'Jadwal keberangkatan tersedia', $scheduleReady);
        }

        return array_values($items);
    }

    /** Buat (atau gunakan ulang) status kustom dan kembalikan kodenya. */
    public function findOrCreateCustomStatus(string $label): string
    {
        $label = trim(preg_replace('/\s+/', ' ', $label));
        if ($label === '') {
            throw new InvalidArgumentException('Nama status kustom wajib diisi.');
        }

        $existing = VoyageStatusOption::whereRaw('LOWER(label) = ?', [mb_strtolower($label)])->first();
        if ($existing) {
            if (! $existing->is_active) {
                $existing->update(['is_active' => true]);
            }

            return $existing->code;
        }

        $base = Str::slug($label, '_') ?: 'custom_status';
        $base = substr($base, 0, 60);
        $code = $base;
        $i = 2;
        while (VoyageStatusOption::where('code', $code)->exists() || self::isSystemStatus($code)) {
            $code = $base.'_'.$i++;
        }

        VoyageStatusOption::create([
            'code' => $code,
            'label' => $label,
            'sort_order' => 50,
            'is_system' => false,
            'is_active' => true,
        ]);

        return $code;
    }

    public function __construct(
        private DocumentCompletenessService $completeness,
        private ReminderService $reminders,
    ) {}

    public function buildChecklist(Voyage $voyage): void
    {
        $voyage->checklists()->delete();

        foreach ($this->completeness->applicableVoyageRequirements($voyage) as $req) {
            VoyageChecklist::create([
                'voyage_id' => $voyage->id,
                'requirement_id' => $req->id,
                'applicability' => $req->is_conditional
                    ? ChecklistApplicability::Kondisional->value
                    : ChecklistApplicability::Wajib->value,
                'completion_status' => ChecklistCompletion::Belum->value,
            ]);
        }

        $this->recordEvent($voyage, VoyageEventType::StatusChanged, 'Checklist dibuat otomatis berdasarkan jenis kapal, rute, dan muatan.');
    }

    public function refreshChecklistCompletion(Voyage $voyage): void
    {
        $linkedDocCodes = $voyage->documents()->pluck('requirement_code')->filter()->unique();

        foreach ($voyage->checklists()->with('requirement')->get() as $item) {
            if ($item->completion_status === ChecklistCompletion::TidakBerlaku->value) {
                continue;
            }
            $code = $item->requirement?->code;
            if ($code && $linkedDocCodes->contains($code)) {
                $item->update(['completion_status' => ChecklistCompletion::Terpenuhi->value]);
            }
        }
    }

    /** @return array<int, string> */
    public function blockersFor(Voyage $voyage, string $to, ?string $reason = null): array
    {
        $from = $voyage->voyage_status;
        if ($from === $to) {
            return [];
        }

        if (! in_array($to, $this->nextStatusCodes($voyage), true)) {
            return ['Transisi status tidak valid: '.self::statusLabel($from).' ke '.self::statusLabel($to).'.'];
        }
        if (! self::isSystemStatus($to)) {
            try {
                if (! VoyageStatusOption::where('code', $to)->where('is_active', true)->exists()) {
                    return ['Status tujuan tidak ditemukan.'];
                }
            } catch (\Throwable) {
                return ['Status tujuan tidak ditemukan.'];
            }
        }

        $blockers = [];
        if (self::isBackwardTransition($from, $to) && trim((string) ($reason ?? '')) === '') {
            $blockers[] = 'Alasan perubahan wajib diisi jika status dimundurkan.';
        }

        return $blockers;
    }

    public function transition(Voyage $voyage, string $to, ?string $note = null, ?string $reason = null, array $extra = []): void
    {
        $from = $voyage->voyage_status;
        if ($from === $to) {
            return;
        }

        if (! in_array($to, $this->nextStatusCodes($voyage), true)) {
            throw new InvalidArgumentException('Transisi status tidak valid: '.self::statusLabel($from).' ke '.self::statusLabel($to).'.');
        }

        $targetExists = self::isSystemStatus($to)
            || VoyageStatusOption::where('code', $to)->where('is_active', true)->exists();
        if (! $targetExists) {
            throw new InvalidArgumentException('Status tujuan tidak ditemukan: '.$to.'.');
        }

        $isBackward = self::isBackwardTransition($from, $to);
        $cleanReason = trim((string) ($note ?? $reason ?? ''));
        if ($isBackward && $cleanReason === '') {
            throw new InvalidArgumentException('Alasan perubahan wajib diisi jika status dimundurkan.');
        }

        $lat = isset($extra['lat']) && $extra['lat'] !== '' && $extra['lat'] !== null ? (float) $extra['lat'] : null;
        $lng = isset($extra['lng']) && $extra['lng'] !== '' && $extra['lng'] !== null ? (float) $extra['lng'] : null;
        if ($lat !== null && ($lat < -90 || $lat > 90)) {
            throw new InvalidArgumentException('Latitude harus antara -90 sampai 90.');
        }
        if ($lng !== null && ($lng < -180 || $lng > 180)) {
            throw new InvalidArgumentException('Longitude harus antara -180 sampai 180.');
        }
        $duration = isset($extra['standby_duration_minutes']) && $extra['standby_duration_minutes'] !== '' && $extra['standby_duration_minutes'] !== null
            ? (int) $extra['standby_duration_minutes']
            : null;
        $reportNote = trim((string) ($extra['report_note'] ?? ''));

        if ($to === 'standby_bbm') {
            if ($duration === null || $duration < 1) {
                throw new InvalidArgumentException('Durasi standby wajib diisi (minimal 1 menit).');
            }
            if ($lat === null || $lng === null) {
                throw new InvalidArgumentException('Titik lokasi (latitude & longitude) wajib diisi saat standby di area BBM.');
            }
        }

        $updates = ['voyage_status' => $to];
        $now = now();
        if ($to === 'standby_bbm' && $duration !== null) {
            $updates['standby_duration_minutes'] = $duration;
        }
        if ($to === 'departed') {
            $updates['actual_departure'] = $voyage->actual_departure ?? $now;
        }
        if ($to === 'arrived') {
            $updates['actual_arrival'] = $voyage->actual_arrival ?? $now;
        }

        $voyage->update($updates);

        if ($lat !== null && $lng !== null) {
            $this->updateVesselLocation($voyage, $lat, $lng);
        }

        $eventType = match (true) {
            $to === 'arrived' => VoyageEventType::Arrived,
            $to === 'departed' => VoyageEventType::Departed,
            $to === 'completed' => VoyageEventType::Closed,
            $to === 'cancelled' => VoyageEventType::Cancelled,
            $to === 'delayed' => VoyageEventType::Delayed,
            default => VoyageEventType::StatusChanged,
        };

        $fromLabel = self::statusLabel($from);
        $toLabel = self::statusLabel($to);
        $actionDesc = $isBackward ? 'Status dimundurkan' : 'Perubahan status';
        $description = "{$actionDesc}: {$fromLabel} ke {$toLabel}";
        if ($cleanReason !== '') {
            $description .= " (Alasan: {$cleanReason})";
        }
        if ($to === 'standby_bbm' && $duration !== null) {
            $description .= " | Durasi standby: {$duration} menit";
        }
        if ($lat !== null && $lng !== null) {
            $description .= ' | Titik lokasi: '.number_format($lat, 6, '.', '').', '.number_format($lng, 6, '.', '');
        }
        if ($reportNote !== '') {
            $description .= ' | Laporan: '.$reportNote;
        }

        $this->recordEvent($voyage, $eventType, $description, [
            'from' => $from,
            'to' => $to,
            'from_label' => $fromLabel,
            'to_label' => $toLabel,
            'is_backward' => $isBackward,
            'reason' => $cleanReason !== '' ? $cleanReason : null,
            'standby_duration_minutes' => $duration,
            'lat' => $lat,
            'lng' => $lng,
            'report_note' => $reportNote !== '' ? $reportNote : null,
            'user_name' => auth()->user()?->name ?? 'Sistem',
        ]);
    }

    /** Reporting perjalanan / update titik lokasi tanpa mengubah status. */
    public function reportProgress(Voyage $voyage, ?string $note, ?float $lat, ?float $lng): void
    {
        $note = trim((string) $note);
        if ($note === '' && ($lat === null || $lng === null)) {
            throw new InvalidArgumentException('Isi laporan atau titik lokasi (latitude/longitude) untuk memperbarui progres perjalanan.');
        }
        if ($lat !== null && ($lat < -90 || $lat > 90)) {
            throw new InvalidArgumentException('Latitude harus antara -90 sampai 90.');
        }
        if ($lng !== null && ($lng < -180 || $lng > 180)) {
            throw new InvalidArgumentException('Longitude harus antara -180 sampai 180.');
        }

        if ($lat !== null && $lng !== null) {
            $this->updateVesselLocation($voyage, $lat, $lng);
        }

        $status = $voyage->voyage_status;
        $label = self::statusLabel($status);
        $description = 'Reporting perjalanan ('.$label.')';
        if ($note !== '') {
            $description .= ': '.$note;
        }
        if ($lat !== null && $lng !== null) {
            $description .= ' | Titik lokasi: '.number_format($lat, 6, '.', '').', '.number_format($lng, 6, '.', '');
        }

        $this->recordEvent($voyage, VoyageEventType::StatusChanged, $description, [
            'from' => $status,
            'to' => $status,
            'from_label' => $label,
            'to_label' => $label,
            'is_backward' => false,
            'reason' => null,
            'report_note' => $note !== '' ? $note : null,
            'lat' => $lat,
            'lng' => $lng,
            'user_name' => auth()->user()?->name ?? 'Sistem',
        ]);
    }

    private function updateVesselLocation(Voyage $voyage, float $lat, float $lng): void
    {
        $vessel = $voyage->vessel;
        if (! $vessel) {
            return;
        }

        $recordedAt = now();
        VesselPosition::create([
            'vessel_id' => $vessel->id,
            'lat' => $lat,
            'lng' => $lng,
            'recorded_at' => $recordedAt,
            'source' => 'manual',
        ]);
        $vessel->update([
            'last_lat' => $lat,
            'last_lng' => $lng,
            'last_position_at' => $recordedAt,
        ]);
    }

    public function approveInternal(Voyage $voyage, string $status, ?string $comment, ?string $reason = null): Approval
    {
        $approval = Approval::create([
            'approvable_type' => 'voyage',
            'approvable_id' => $voyage->id,
            'approver_id' => auth()->id(),
            'approval_scope' => 'internal',
            'approval_status' => $status,
            'comments' => $comment,
            'decision_timestamp' => now(),
        ]);

        AuditService::log(
            $status === ApprovalStatus::Approved->value ? 'internal_approved' : $status,
            'voyage',
            $voyage->id,
            null,
            ['approval' => $status],
            'Persetujuan internal perjalanan '.$voyage->voyage_code,
            $reason ?? $comment,
            'voyage',
            $voyage->id,
        );

        $this->recordEvent(
            $voyage,
            $status === ApprovalStatus::Approved->value ? VoyageEventType::InternalApproved : VoyageEventType::Revision,
            'Persetujuan internal: '.$status.($comment ? " - {$comment}" : ''),
        );

        if ($status !== ApprovalStatus::Approved->value) {
            $this->notifyRoles(['kepala_operasional', 'administrator', 'direktur'], NotificationType::VoyageIncomplete, 'Perjalanan perlu tindakan', "Perjalanan {$voyage->voyage_code}: {$comment}", 'voyage', $voyage->id);
        }

        return $approval;
    }

    public function confirmExternalApproval(Voyage $voyage, ?UploadedFile $evidence, string $sourceNote): void
    {
        if (! $evidence) {
            throw new InvalidArgumentException('Konfirmasi persetujuan eksternal wajib melampirkan bukti (berkas/sumber sah).');
        }

        $path = $evidence->store('documents/external-approvals', 'local');

        $voyage->update([
            'external_approval_status' => 'terkonfirmasi',
            'external_approval_evidence' => $path,
        ]);

        Approval::create([
            'approvable_type' => 'voyage',
            'approvable_id' => $voyage->id,
            'approver_id' => auth()->id(),
            'approval_scope' => 'external',
            'approval_status' => ApprovalStatus::Approved->value,
            'comments' => $sourceNote,
            'decision_timestamp' => now(),
            'evidence_file' => $path,
        ]);

        AuditService::log('external_approved', 'voyage', $voyage->id, null, ['evidence' => basename($path)], 'Persetujuan eksternal dicatat dengan bukti', $sourceNote, 'voyage', $voyage->id);

        $this->recordEvent($voyage, VoyageEventType::ExternalApproved, 'Persetujuan eksternal dicatat: '.$sourceNote);
    }

    public function recordEvent(Voyage $voyage, VoyageEventType $type, string $description, ?array $payload = null): VoyageEvent
    {
        return VoyageEvent::create([
            'voyage_id' => $voyage->id,
            'event_type' => $type->value,
            'occurred_at' => now(),
            'user_id' => auth()->id(),
            'source' => auth()->check() ? 'user' : 'system',
            'description' => $description,
            'payload' => $payload,
        ]);
    }

    private function notifyRoles(array $roleSlugs, NotificationType $type, string $title, string $message, string $refType, int $refId): void
    {
        $users = Role::whereIn('slug', $roleSlugs)->with('users')->get()->flatMap->users->unique('id');
        foreach ($users as $user) {
            Notification::create([
                'recipient_id' => $user->id,
                'notification_type' => $type->value,
                'title' => $title,
                'message' => $message,
                'reference_type' => $refType,
                'reference_id' => $refId,
                'read_status' => false,
                'created_at' => now(),
            ]);
        }
    }
}
