<?php

namespace Database\Seeders;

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
        $kaptenId = \App\Models\User::whereHas('roles', fn ($q) => $q->where('slug', 'kapten'))->orderBy('id')->value('id');
        $tug = $this->tug();
        $barge = $this->barge();
        Auth::login($ops);

        $customers = Customer::orderBy('id')->pluck('id')->all();
        $cat = fn (string $group) => DocumentCategory::where('group_code', $group)->value('id');

        // Satu kapal hanya boleh memiliki satu voyage aktif (belum selesai).
        // Riwayat selesai/dibatalkan boleh banyak; voyage aktif diletakkan terakhir
        // agar posisi terakhir kapal mengikuti voyage aktif tersebut.
        $specs = [
            ['completed', 'Bontang', 'batu_bara', 1500, -18],
            ['completed', 'Taboneo', 'curah_lain', 800, -36],
            ['completed', 'Balikpapan', 'batu_bara', 1650, -52],
            ['completed', 'Sangatta', 'batu_bara', 1600, -68],
            ['completed', 'Marunda', 'semen', 1200, -84],
            ['completed', 'Tanjung Redeb', 'sawit', 900, -100],
            ['completed', 'Bontang', 'batu_bara', 1500, -116],
            ['completed', 'Balikpapan', 'semen', 1100, -132],
            ['completed', 'Taboneo', 'batu_bara', 1400, -148],
            ['completed', 'Sangatta', 'batu_bara', 1550, -164],
            ['completed', 'Marunda', 'sawit', 1000, -180],
            ['completed', 'Tanjung Harapan', 'batu_bara', 1300, -196],
            ['completed', 'Penajam', 'semen', 700, -212],
            ['cancelled', 'Balikpapan', 'semen', 750, -8],
            ['in_transit', 'Bontang', 'batu_bara', 1500, -2],
        ];

        $flow = ['planned', 'standby_bbm', 'filling_bbm', 'to_vessel_point', 'filling_vessel', 'document_bbm', 'document_voyage', 'ready_for_departure', 'departed', 'in_transit', 'arrived', 'to_unloading_point', 'anchored', 'completed'];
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
                'voyage_status' => 'planned',
                'activity_type' => 'towing',
                'person_in_charge' => 'Andi Pratama (Operasional)',
                'kapten_id' => $kaptenId,
                'customer_id' => $customerId,
                'contract_no' => 'KTR-TSL-'.str_pad((string) ($i + 1), 3, '0', STR_PAD_LEFT),
                'external_approval_status' => 'tidak_diperlukan',
                'notes' => 'Perjalanan towing TB Syukur 01 - BG Syukur 03 ('.$cargo.', '.$ton.' ton).',
                'spal_number' => in_array($target, ['planned', 'cancelled'], true) ? null : sprintf('%03d/TSL/FC/TB01/%s/%d', $i + 1, $roman, $year),
                'spal_date' => in_array($target, ['planned', 'cancelled'], true) ? null : $departAt->copy()->subDays(4)->toDateString(),
                'payment_terms' => 'dp_50_50',
                'payment_terms_note' => 'DP dibayar setelah SPAL ditandatangani; pelunasan setelah DSR final.',
                'freight_rate' => 185000,
                'freight_unit' => 'MT',
                'laytime_days' => 5,
                'demurrage_per_day' => 3500000,
                'jetty_loading' => 'Jetty Muara Berau',
                'jetty_discharge' => 'Jetty '.$dest,
                'shipper' => self::COMPANY,
                'consignee' => Customer::find($customerId ?? 0)?->name,
                'dsr_mt' => in_array($target, ['arrived', 'completed'], true) ? $ton : null,
                'dsr_date' => in_array($target, ['arrived', 'completed'], true) ? $departAt->copy()->addDays(2)->toDateString() : null,
                'charter_stage' => match ($target) {
                    'completed' => 'closing',
                    'in_transit' => 'keagenan_bongkar',
                    'cancelled' => 'si',
                    default => 'spal',
                },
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

            $fullDocs = in_array($target, ['document_bbm', 'document_voyage', 'ready_for_departure', 'departed', 'in_transit', 'arrived', 'completed'], true);
            $applicable = app(DocumentCompletenessService::class)->applicableVoyageRequirements($voyage->fresh());

            if ($fullDocs) {
                foreach ($applicable as $req) {
                    if (in_array($req->code, ['E_MANIFEST_PENUMPANG', 'E_REKAP_TIKET'], true)) {
                        continue;
                    }
                    $doc = $this->createSeededDocument([
                        'document_name' => $req->name.' - '.$voyage->voyage_code,
                        'category_id' => $cat($req->group_code),
                        'document_number' => $voyage->voyage_code.'-'.str_replace(['E_', 'F_'], '', $req->code),
                        'owner_type' => 'vessel',
                        'owner_id' => $tug->id,
                        'requirement_code' => $req->code,
                        'issue_date' => $departAt->copy()->subDays(2)->toDateString(),
                        'has_expiry' => false,
                        'verification_status' => 'verified',
                        'uploaded_by' => $ops->id,
                        'responsible_person' => 'Kepala Operasional',
                        'archive_number' => $archive->nextArchiveNumber($req->code),
                    ], $ops, 'Dokumen perjalanan '.$voyage->voyage_code, $req->name.' - '.$voyage->voyage_code);

                    $voyage->documents()->syncWithoutDetaching([$doc->id]);
                }
            }
            $workflow->refreshChecklistCompletion($voyage);
            if ($fullDocs) {
                // Termasuk item kondisional yang berlaku (mis. Surat Assist) dan bukti bongkar muat,
                // agar blocker transisi Siap Berangkat / Selesai terpenuhi pada data contoh.
                $voyage->checklists()->update(['completion_status' => 'terpenuhi']);
            }

            // Jalankan transisi sesuai target status baru.
            if ($target === 'delayed') {
                $workflow->transition($voyage, 'planned', 'Perjalanan direncanakan.');
                $workflow->transition($voyage, 'delayed', 'Cuaca buruk & gelombang tinggi di muara Mahakam.');
            } elseif ($target === 'cancelled') {
                $workflow->transition($voyage, 'cancelled', 'Permintaan pembatalan dari pelanggan - jadwal bentrok.');
            } elseif (in_array($target, $flow, true)) {
                $targetIdx = array_search($target, $flow, true);
                for ($s = 1; $s <= $targetIdx; $s++) {
                    $step = $flow[$s];
                    $extra = [];
                    if ($step === 'standby_bbm') {
                        $extra = ['standby_duration_minutes' => 45, 'lat' => -0.502, 'lng' => 117.153];
                    }
                    if ($step === 'filling_vessel') {
                        $extra = ['vessel_filling_duration_minutes' => 30];
                    }
                    if (in_array($step, ['departed', 'in_transit'], true)) {
                        $extra = ['lat' => -0.510 + ($i * 0.001), 'lng' => 117.160 + ($i * 0.001)];
                    }
                    $workflow->transition($voyage->fresh(), $step, null, null, $extra);
                }
            }

            if (in_array($target, ['arrived', 'completed'], true)) {
                $voyage->fresh()->update([
                    'actual_departure' => $departAt,
                    'actual_arrival' => $departAt->copy()->addDays(2),
                ]);
            } elseif ($target === 'in_transit') {
                $voyage->fresh()->update([
                    'actual_departure' => $departAt,
                    'actual_arrival' => null,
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
                    'notes' => 'Pemeriksaan keselamatan sebelum berangkat.',
                ]);
            }
        }

        $pendingVoyage = Voyage::where('voyage_status', 'document_voyage')->first();
        if ($pendingVoyage) {
            Notification::firstOrCreate(
                [
                    'recipient_id' => $direktur->id,
                    'notification_type' => 'approval_pending',
                    'reference_type' => 'voyage',
                    'reference_id' => $pendingVoyage->id,
                ],
                [
                    'title' => 'Perjalanan menunggu pemeriksaan dokumen',
                    'message' => "Perjalanan {$pendingVoyage->voyage_code} ({$pendingVoyage->origin} - {$pendingVoyage->destination}) menunggu pemeriksaan dokumen & persetujuan.",
                    'read_status' => false,
                    'created_at' => now(),
                ]
            );
        }

        Auth::logout();
    }
}
