<?php

namespace App\Services;

use App\Models\Bill;
use App\Models\Document;
use App\Models\FuelLog;
use App\Models\Invoice;
use App\Models\PaymentSchedule;
use App\Models\Service;
use App\Models\Vessel;
use App\Models\Voyage;
use Carbon\Carbon;

/**
 * Sumber data tunggal untuk halaman Laporan dan seluruh export (PDF/Excel/ZIP).
 * Filter kapal & periode diterapkan identik agar data layar dan hasil export selalu sama.
 */
class ReportService
{
    /** @return array{rows: array<int, array<string, mixed>>, summary: array<string, mixed>} */
    public function forTab(string $tab, int $vesselId, string $from, string $to): array
    {
        return match ($tab) {
            'dokumen' => $this->dokumen($vesselId),
            'perjalanan' => $this->perjalanan($vesselId, $from, $to),
            'operasional' => $this->operasional($vesselId, $from, $to),
            default => $this->armada(),
        };
    }

    public function armada(): array
    {
        $completeness = app(DocumentCompletenessService::class);

        return [
            'rows' => Vessel::orderBy('vessel_name')->get()->map(function ($v) use ($completeness) {
                $calc = $completeness->forVessel($v);

                return [
                    'id' => $v->id,
                    'vessel_name' => $v->vessel_name,
                    'vessel_type' => $v->vessel_type,
                    'navigation_type' => $v->navigation_type,
                    'operational_status' => $v->operational_status,
                    'base_location' => $v->base_location,
                    'year_built' => $v->year_built,
                    'kelengkapan' => $calc['percent'],
                    'kurang' => count($calc['missing']),
                    'voyages' => $v->voyages()->count(),
                ];
            })->values()->all(),
            'summary' => [
                'total' => Vessel::count(),
                'aktif' => Vessel::where('operational_status', 'aktif')->count(),
            ],
        ];
    }

    public function dokumen(int $vesselId): array
    {
        $q = Document::with('category')->where('is_archived', false)->orderBy('document_name');
        if ($vesselId) {
            $q->where('owner_type', 'vessel')->where('owner_id', $vesselId);
        }

        return [
            'rows' => $q->limit(300)->get()->map(fn ($d) => [
                'id' => $d->id,
                'document_name' => $d->document_name,
                'group_code' => $d->category?->group_code,
                'owner_type' => $d->owner_type,
                'owner_name' => $d->ownerName(),
                'verification_status' => $d->verification_status,
                'has_expiry' => $d->has_expiry,
                'expiry_date' => $d->expiry_date?->toDateString(),
                'days_left' => $d->has_expiry && $d->expiry_date
                    ? (int) now()->startOfDay()->diffInDays($d->expiry_date, false)
                    : null,
            ])->values()->all(),
            'summary' => [
                'total' => Document::where('is_archived', false)->count(),
                'verified' => Document::where('verification_status', 'verified')->count(),
                'expiring' => Document::where('has_expiry', true)
                    ->whereBetween('expiry_date', [now()->toDateString(), now()->addDays(30)->toDateString()])
                    ->count(),
                'expired' => Document::where('has_expiry', true)
                    ->whereDate('expiry_date', '<', now()->toDateString())
                    ->count(),
            ],
        ];
    }

    public function perjalanan(int $vesselId, string $from, string $to): array
    {
        $q = Voyage::with('vessel')
            ->whereBetween('planned_departure', [$from, $to.' 23:59:59'])
            ->orderByDesc('planned_departure');
        if ($vesselId) {
            $q->where('vessel_id', $vesselId);
        }

        $voyages = $q->limit(300)->get();

        return [
            'rows' => $voyages->map(fn ($v) => [
                'id' => $v->id,
                'voyage_code' => $v->voyage_code,
                'vessel_name' => $v->vessel?->vessel_name,
                'origin' => $v->origin,
                'destination' => $v->destination,
                'voyage_status' => $v->voyage_status,
                'planned_departure' => $v->planned_departure?->toDateString(),
                'actual_arrival' => $v->actual_arrival?->toDateString(),
                'biaya' => (float) $v->bills()->sum('total'),
            ])->values()->all(),
            'summary' => [
                'total' => $voyages->count(),
                'selesai' => $voyages->where('voyage_status', 'completed')->count(),
                'tertunda' => $voyages->where('voyage_status', 'delayed')->count(),
                'dibatalkan' => $voyages->where('voyage_status', 'cancelled')->count(),
            ],
        ];
    }

    public function operasional(int $vesselId, string $from, string $to): array
    {
        $bbm = FuelLog::with('vessel')
            ->whereBetween('trip_date', [$from, $to])
            ->when($vesselId, fn ($q) => $q->where('vessel_id', $vesselId))
            ->orderByDesc('trip_date')->limit(200)->get();

        return [
            'rows' => $bbm->map(fn ($f) => [
                'id' => $f->id,
                'vessel_name' => $f->vessel?->vessel_name,
                'trip_date' => $f->trip_date,
                'route' => $f->route,
                'duration_hours' => $f->duration_hours,
                'liters' => $f->liters,
                'cost' => $f->cost,
                'lph' => $f->duration_hours > 0 ? round($f->liters / $f->duration_hours, 2) : 0,
                'analysis_status' => $f->analysis_status,
                'analysis_diff_pct' => $f->analysis_diff_pct,
            ])->values()->all(),
            'summary' => [
                'trips' => $bbm->count(),
                'liter' => (float) $bbm->sum('liters'),
                'biaya' => (float) $bbm->sum('cost'),
                'anomali' => $bbm->where('analysis_status', 'tidak_normal')->count(),
                'servis_biaya' => (float) Service::whereBetween('start_date', [$from, $to])
                    ->when($vesselId, fn ($q) => $q->where('vessel_id', $vesselId))
                    ->sum('cost'),
                'pendapatan' => (float) Invoice::whereBetween('issue_date', [$from, $to])->sum('total'),
            ],
        ];
    }

    /**
     * Master Tracker TB & BG: baris dokumen per kapal (kolom masa berlaku & endorsement).
     *
     * @return array<int, array<string, mixed>>
     */
    public function masterTracker(?int $vesselId = null): array
    {
        $vessels = Vessel::when($vesselId, fn ($q) => $q->whereKey($vesselId))
            ->orderBy('vessel_name')
            ->with('documents')
            ->get();

        $rows = [];
        foreach ($vessels as $vessel) {
            foreach ($vessel->documents as $doc) {
                $daysLeft = null;
                $validity = 'Tanpa masa berlaku';
                if ($doc->has_expiry && $doc->expiry_date) {
                    $daysLeft = (int) now()->startOfDay()->diffInDays($doc->expiry_date, false);
                    $validity = $daysLeft < 0 ? 'Kedaluwarsa' : ($daysLeft <= 30 ? 'Mendekati' : 'Normal');
                } elseif (! $doc->has_expiry) {
                    $validity = 'Permanen';
                }

                $endNext = $doc->endorsement_next_date;
                $endDays = $endNext ? (int) now()->startOfDay()->diffInDays($endNext, false) : null;
                $endStatus = '-';
                if ($endNext) {
                    $endStatus = $endDays < 0 ? 'Endorsement jatuh tempo' : ($endDays <= 30 ? 'Endorsement mendekati' : 'Endorsement aman');
                }

                $rows[] = [
                    'vessel_name' => $vessel->vessel_name,
                    'vessel_type' => $vessel->vessel_type === 'tugboat' ? 'TugBoat' : ($vessel->vessel_type === 'tongkang' ? 'Barge' : ucfirst((string) $vessel->vessel_type)),
                    'gt' => $vessel->gt,
                    'requirement_code' => $doc->requirement_code,
                    'document_name' => $doc->document_name,
                    'expiry_date' => $doc->expiry_date?->format('d/m/Y') ?? ($doc->has_expiry ? '-' : 'Permanen'),
                    'days_left' => $daysLeft,
                    'validity' => $validity,
                    'verified' => $doc->verification_status === 'verified' ? 'Ya' : 'Belum',
                    'endorsement_last' => $doc->endorsement_last_date?->format('d/m/Y') ?? ($doc->has_endorsement ? '-' : '-'),
                    'endorsement_next' => $endNext?->format('d/m/Y') ?? '-',
                    'endorsement_days' => $endDays,
                    'endorsement_status' => $endStatus,
                ];
            }
        }

        return $rows;
    }

    /**
     * Laporan bulanan masa berlaku & endorsement untuk periode YYYY-MM.
     *
     * @return array<int, array<string, mixed>>
     */
    public function monthly(string $period, ?int $vesselId = null): array
    {
        $start = Carbon::parse($period.'-01');
        $end = $start->copy()->endOfMonth();

        $base = Document::query()
            ->where('is_archived', false)
            ->when($vesselId, fn ($q) => $q->where('owner_type', 'vessel')->where('owner_id', $vesselId));

        $expiryDocs = (clone $base)->where('has_expiry', true)->whereNotNull('expiry_date')
            ->whereBetween('expiry_date', [$start->toDateString(), $end->toDateString()])->get();
        $endorsementDocs = (clone $base)->where('has_endorsement', true)->whereNotNull('endorsement_next_date')
            ->whereBetween('endorsement_next_date', [$start->toDateString(), $end->toDateString()])->get();

        $rows = [];
        foreach ($expiryDocs as $doc) {
            $days = (int) now()->startOfDay()->diffInDays($doc->expiry_date, false);
            $rows[] = [
                'owner_name' => $doc->ownerName() ?: '-',
                'document_name' => ($doc->requirement_code ? $doc->requirement_code.' | ' : '').$doc->document_name,
                'kind' => 'Kedaluwarsa',
                'due_date' => $doc->expiry_date?->format('d/m/Y'),
                'days_left' => $days,
                'status' => $days < 0 ? 'Jatuh tempo' : ($days <= 14 ? 'Mendekati' : 'Terjadwal'),
                'note' => $days < 0 ? 'Kedaluwarsa '.abs($days).' hari lalu' : 'Sisa '.$days.' hari',
            ];
        }
        foreach ($endorsementDocs as $doc) {
            $days = (int) now()->startOfDay()->diffInDays($doc->endorsement_next_date, false);
            $rows[] = [
                'owner_name' => $doc->ownerName() ?: '-',
                'document_name' => ($doc->requirement_code ? $doc->requirement_code.' | ' : '').$doc->document_name,
                'kind' => 'Endorsement',
                'due_date' => $doc->endorsement_next_date?->format('d/m/Y'),
                'days_left' => $days,
                'status' => $days < 0 ? 'Jatuh tempo' : ($days <= 14 ? 'Mendekati' : 'Terjadwal'),
                'note' => $days < 0 ? 'Endorsement lewat '.abs($days).' hari' : 'Endorsement sisa '.$days.' hari',
            ];
        }

        usort($rows, fn ($a, $b) => [$a['owner_name'], $a['due_date']] <=> [$b['owner_name'], $b['due_date']]);

        return $rows;
    }

    /**
     * Rekap Nota (bill per toko pada rentang tanggal).
     *
     * @return array<int, array<string, mixed>>
     */
    public function rekapNota(string $from, string $to, ?int $vesselId = null): array
    {
        return Bill::with(['supplier', 'purchaseOrder', 'voyage'])
            ->whereBetween('issue_date', [$from, $to])
            ->when($vesselId, fn ($q) => $q->whereHas('voyage', fn ($v) => $v->where('vessel_id', $vesselId)))
            ->orderBy('supplier_id')
            ->orderBy('issue_date')
            ->get()
            ->map(fn ($bill) => [
                'id' => $bill->id,
                'supplier' => $bill->supplier?->name ?? '-',
                'ref' => $bill->purchaseOrder?->po_number ?? ($bill->voyage_id ? 'VYG' : '-'),
                'issue_date' => $bill->issue_date?->format('d/m/Y'),
                'total' => (float) $bill->total,
                'due_date' => $bill->due_date?->format('d/m/Y') ?? '-',
                'status' => $bill->status === 'paid' ? 'LUNAS' : 'BELUM',
            ])->values()->all();
    }

    /**
     * Outstanding: rencana pembayaran yang belum lunas.
     *
     * @return array<int, array<string, mixed>>
     */
    public function outstanding(?int $vesselId = null): array
    {
        return PaymentSchedule::where('status', '!=', 'lunas')
            ->orderBy('due_date')
            ->get()
            ->map(function ($schedule) {
                $bill = $schedule->ref_type === 'bill' && $schedule->ref_id ? Bill::with(['supplier', 'payments'])->find($schedule->ref_id) : null;
                $cheque = $bill?->payments->sortByDesc('id')->first()?->cheque_number;

                return [
                    'id' => $schedule->id,
                    'description' => $schedule->description,
                    'supplier' => $bill?->supplier?->name ?? '-',
                    'cheque' => $cheque ?? '-',
                    'amount' => (float) $schedule->amount,
                    'due_date' => $schedule->due_date?->format('d/m/Y'),
                    'status' => $schedule->status,
                ];
            })
            ->when($vesselId, fn ($rows) => $rows)
            ->values()->all();
    }
}
