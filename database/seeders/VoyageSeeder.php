<?php

namespace Database\Seeders;

use App\Models\Approval;
use App\Models\Customer;
use App\Models\DocumentCategory;
use App\Models\Notification;
use App\Models\VesselRelationship;
use App\Models\Voyage;
use App\Models\VoyageCargo;
use App\Models\VoyageSafetyCheck;
use App\Services\DocumentArchiveService;
use App\Services\DocumentCompletenessService;
use App\Services\VoyageWorkflowService;
use Database\Seeders\Concerns\SeedsTerataiData;
use Illuminate\Database\Seeder;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Auth;

class VoyageSeeder extends Seeder
{
    use SeedsTerataiData;

    public function run(): void
    {
        $workflow = app(VoyageWorkflowService::class);
        $archive = app(DocumentArchiveService::class);
        $ops = $this->user('kepala_operasional');
        $direktur = $this->user('direktur');
        $tug = $this->tug();
        $barge = $this->barge();
        Auth::login($ops);

        $customers = Customer::orderBy('id')->pluck('id')->all();
        $cat = fn (string $group) => DocumentCategory::where('group_code', $group)->value('id');

        $specs = [
            ['draft', 'Bontang', 'batu_bara', 1500, 7],
            ['planned', 'Balikpapan', 'batu_bara', 1800, 6],
            ['document_preparation', 'Sangatta', 'batu_bara', 1600, 5],
            ['internal_review', 'Bontang', 'batu_bara', 1500, 4],
            ['awaiting_external_approval', 'Tanjung Redeb', 'sawit', 900, 3],
            ['ready_for_departure', 'Taboneo', 'batu_bara', 1400, 2],
            ['departed', 'Marunda', 'semen', 1200, -1],
            ['in_transit', 'Bontang', 'batu_bara', 1500, -2],
            ['arrived', 'Balikpapan', 'batu_bara', 1700, -3],
            ['voyage_closure', 'Sangatta', 'batu_bara', 1100, -5],
            ['completed', 'Bontang', 'batu_bara', 1500, -18],
            ['completed', 'Taboneo', 'curah_lain', 800, -36],
            ['completed', 'Balikpapan', 'batu_bara', 1650, -52],
            ['delayed', 'Tanjung Harapan', 'batu_bara', 1300, -1],
            ['cancelled', 'Penajam', 'semen', 700, -8],
        ];

        $year = now()->year;
        $roman = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'][(int) now()->format('n') - 1];

        foreach ($specs as $i => [$target, $dest, $cargo, $ton, $offset]) {
            $code = sprintf('VYG-%d-%04d', $year, $i + 1);
            if (Voyage::where('voyage_code', $code)->exists()) {
                continue;
            }

            $departAt = now()->addDays($offset)->startOfHour();
            $customerId = $customers[$i % max(count($customers), 1)] ?? null;
            $voyage = Voyage::create([
                'voyage_code' => $code,
                'vessel_id' => $tug->id,
                'route_type' => 'kombinasi',
                'origin' => 'Samarinda',
                'destination' => $dest,
                'planned_departure' => $departAt,
                'estimated_arrival' => $departAt->copy()->addDays(2),
                'voyage_status' => 'draft',
                'activity_type' => 'towing',
                'person_in_charge' => 'Andi Pratama (Operasional)',
                'customer_id' => $customerId,
                'contract_no' => 'KTR-TSL-'.str_pad((string) ($i + 1), 3, '0', STR_PAD_LEFT),
                'external_approval_status' => $target === 'draft' ? 'tidak_diperlukan' : 'menunggu',
                'notes' => 'DEMO DATA perjalanan towing TB Syukur 01 - BG Syukur 03.',
                'spal_number' => $target === 'draft' ? null : sprintf('%03d/TSL/FC/TB01/%s/%d', $i + 1, $roman, $year),
                'spal_date' => $target === 'draft' ? null : $departAt->copy()->subDays(4)->toDateString(),
                'payment_terms' => 'DP 50% - Pelunasan 50%',
                'payment_terms_note' => 'DP dibayar setelah SPAL ditandatangani; pelunasan setelah DSR final.',
                'freight_rate' => 185000,
                'freight_unit' => 'ton',
                'laytime_days' => 5,
                'demurrage_per_day' => 3500000,
                'jetty_loading' => 'Jetty Muara Berau',
                'jetty_discharge' => 'Jetty '.$dest,
                'shipper' => self::COMPANY,
                'consignee' => Customer::find($customerId ?? 0)?->name,
                'dsr_mt' => in_array($target, ['arrived', 'voyage_closure', 'completed'], true) ? $ton : null,
                'dsr_date' => in_array($target, ['arrived', 'voyage_closure', 'completed'], true) ? $departAt->copy()->addDays(2)->toDateString() : null,
                'charter_stage' => $target === 'completed' ? 'closing' : ($target === 'draft' ? 'penerimaan_si' : 'berjalan'),
            ]);

            VesselRelationship::create([
                'voyage_id' => $voyage->id,
                'tugboat_id' => $tug->id,
                'barge_id' => $barge->id,
            ]);
            VoyageCargo::create([
                'voyage_id' => $voyage->id,
                'commodity_type' => $cargo,
                'weight_ton' => $ton,
                'origin' => 'Samarinda',
                'destination' => $dest,
            ]);

            $workflow->buildChecklist($voyage);

            $fullDocs = in_array($target, ['awaiting_external_approval', 'ready_for_departure', 'departed', 'in_transit', 'arrived', 'voyage_closure', 'completed'], true);
            $applicable = app(DocumentCompletenessService::class)->applicableVoyageRequirements($voyage->fresh());

            foreach ($applicable as $req) {
                if (in_array($req->code, ['E_MANIFEST_PENUMPANG', 'E_REKAP_TIKET'], true)) {
                    continue;
                }
                $group = $req->group_code;
                $isWajib = ! $req->is_conditional;
                $take = $fullDocs || ($isWajib && in_array($target, ['internal_review', 'document_preparation'], true) && $group === 'E' && in_array($req->code, ['E_SPB'], true));
                if (! $take) {
                    continue;
                }
                $doc = $this->createSeededDocument([
                    'document_name' => $req->name.' - '.$voyage->voyage_code,
                    'category_id' => $cat($group),
                    'document_number' => $voyage->voyage_code.'-'.str_replace(['E_', 'F_'], '', $req->code),
                    'owner_type' => 'vessel',
                    'owner_id' => $tug->id,
                    'requirement_code' => $req->code,
                    'issue_date' => $departAt->copy()->subDays(2)->toDateString(),
                    'has_expiry' => false,
                    'verification_status' => $fullDocs ? 'verified' : 'uploaded',
                    'uploaded_by' => $ops->id,
                    'responsible_person' => 'Kepala Operasional',
                    'archive_number' => $archive->nextArchiveNumber($req->code),
                ], $ops, 'Dokumen perjalanan '.$voyage->voyage_code, $req->name.' - '.$voyage->voyage_code);

                $voyage->documents()->syncWithoutDetaching([$doc->id]);
            }
            $workflow->refreshChecklistCompletion($voyage);

            if ($fullDocs) {
                $voyage->checklists()->where('applicability', 'wajib')->update(['completion_status' => 'terpenuhi']);
            }

            $forward = ['draft', 'planned', 'document_preparation', 'internal_review', 'awaiting_external_approval', 'ready_for_departure', 'departed', 'in_transit', 'arrived', 'voyage_closure', 'completed'];
            $postExternal = ['ready_for_departure', 'departed', 'in_transit', 'arrived', 'voyage_closure', 'completed'];

            if (in_array($target, ['awaiting_external_approval', 'ready_for_departure', 'departed', 'in_transit', 'arrived', 'voyage_closure', 'completed'], true)) {
                foreach (array_slice($forward, 0, 5) as $s) {
                    if ($s === 'internal_review') {
                        $workflow->transition($voyage, $s);
                        Approval::create([
                            'approvable_type' => 'voyage',
                            'approvable_id' => $voyage->id,
                            'approver_id' => $direktur->id,
                            'approval_scope' => 'internal',
                            'approval_status' => 'approved',
                            'comments' => 'Berkas & checklist lengkap - disetujui (DEMO DATA)',
                            'decision_timestamp' => $departAt->copy()->subDay(),
                        ]);
                        continue;
                    }
                    $workflow->transition($voyage, $s);
                }

                if (in_array($target, $postExternal, true)) {
                    $evidence = UploadedFile::fake()->create('persetujuan-eksternal-'.($i + 1).'.pdf', 48, 'application/pdf');
                    $workflow->confirmExternalApproval($voyage, $evidence, 'Surat Persetujuan KSOP Samarinda No. '.($i + 100).'/KSOP/'.now()->year);
                    $startIdx = array_search('ready_for_departure', $forward, true);
                    $endIdx = array_search($target, $forward, true);
                    foreach (array_slice($forward, $startIdx, $endIdx - $startIdx + 1) as $s) {
                        $workflow->transition($voyage, $s);
                    }
                }
            } elseif ($target === 'delayed') {
                $workflow->transition($voyage, 'planned');
                $workflow->transition($voyage->fresh(), 'delayed', 'Cuaca buruk & gelombang tinggi di muara Mahakam.');
            } elseif ($target === 'cancelled') {
                $workflow->transition($voyage->fresh(), 'cancelled', 'Permintaan pembatalan dari pelanggan - jadwal bentrok.');
            } else {
                $steps = array_slice($forward, 0, array_search($target, $forward, true) + 1);
                foreach ($steps as $s) {
                    $workflow->transition($voyage, $s);
                }
            }

            if (in_array($target, ['arrived', 'voyage_closure', 'completed'], true)) {
                $voyage->fresh()->update([
                    'actual_departure' => $departAt,
                    'actual_arrival' => $departAt->copy()->addDays(2),
                ]);
            }

            if ($fullDocs && ! $voyage->safetyChecks()->exists()) {
                VoyageSafetyCheck::create([
                    'voyage_id' => $voyage->id,
                    'checked_at' => $departAt->copy()->subHours(6),
                    'checklist' => [
                        'dokumen' => 'lengkap',
                        'navigasi' => 'baik',
                        'keselamatan' => 'lengkap',
                        'muatan' => 'sesuai manifest',
                    ],
                    'capacity' => $ton,
                    'passenger_count' => 0,
                    'status' => 'lulus',
                    'checked_by' => $ops->id,
                    'notes' => 'Pemeriksaan keselamatan sebelum berangkat (DEMO DATA).',
                ]);
            }
        }

        $pendingVoyage = Voyage::where('voyage_status', 'internal_review')->first();
        if ($pendingVoyage) {
            Notification::firstOrCreate(
                [
                    'recipient_id' => $direktur->id,
                    'notification_type' => 'approval_pending',
                    'reference_type' => 'voyage',
                    'reference_id' => $pendingVoyage->id,
                ],
                [
                    'title' => 'Perjalanan menunggu persetujuan internal',
                    'message' => "Perjalanan {$pendingVoyage->voyage_code} ({$pendingVoyage->origin} - {$pendingVoyage->destination}) menunggu pemeriksaan & persetujuan Direktur.",
                    'read_status' => false,
                    'created_at' => now(),
                ]
            );
        }

        Auth::logout();
    }
}
