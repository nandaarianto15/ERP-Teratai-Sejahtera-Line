<?php

namespace Database\Seeders;

use App\Models\Approval;
use App\Models\Document;
use App\Models\DocumentCategory;
use App\Services\DocumentArchiveService;
use App\Services\DocumentCompletenessService;
use Database\Seeders\Concerns\SeedsTerataiData;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Auth;

class DocumentSeeder extends Seeder
{
    use SeedsTerataiData;

    public function run(): void
    {
        $this->seedDocuments();
        $this->seedDocumentApprovals();
    }

    private function seedDocuments(): void
    {
        $uploader = $this->user('kepala_operasional');
        Auth::login($uploader);

        $archive = app(DocumentArchiveService::class);
        $cat = fn (string $code) => DocumentCategory::where('code', $code)->value('id');
        $tug = $this->tug();
        $barge = $this->barge();

        $companyDocs = [
            ['A_NIB', 'NIB - Nomor Induk Berusaha', 'NIB-TSL-DEMO-0001', 'A2', null, 'verified'],
            ['A_NPWP', 'NPWP Badan PT Teratai Sejahtera Line', '00.000.000.0-000.000', 'A1', null, 'verified'],
            ['A_AKTA', 'Akta Pendirian & Perubahan Perseroan', 'AKTA-TSL-2018-DEMO', 'A1', null, 'verified'],
            ['A_SK_MENKUMHAM', 'SK Kemenkumham Pendirian Perseroan', 'AHU-TSL-001123.AH.01.01', 'A1', null, 'verified'],
            ['A_SIUP', 'SIUP / OSS KBLI 52221', 'NIB-KBLI-52221-TSL', 'A2', now()->addMonths(8)->toDateString(), 'verified'],
            ['A_IZIN_OPERATOR', 'Izin Operator Kapal (SIUPAL Perusahaan)', 'SIUPAL-TSL-2024', 'A3', now()->addMonths(10)->toDateString(), 'verified'],
        ];

        foreach ($companyDocs as [$reqCode, $name, $number, $catCode, $expiry, $status]) {
            $exists = Document::where('requirement_code', $reqCode)
                ->where('owner_type', 'company')
                ->whereNull('owner_id')
                ->exists();
            if ($exists) {
                continue;
            }
            $this->createSeededDocument([
                'document_name' => $name,
                'category_id' => $cat($catCode),
                'document_number' => $number,
                'owner_type' => 'company',
                'owner_id' => null,
                'requirement_code' => $reqCode,
                'issue_date' => now()->subYears(2)->toDateString(),
                'has_expiry' => $expiry !== null,
                'expiry_date' => $expiry,
                'verification_status' => $status,
                'uploaded_by' => $uploader->id,
                'responsible_person' => 'Staf Dokumen',
                'archive_location' => 'Lemari Arsip A - Kantor Pusat',
                'archive_number' => $archive->nextArchiveNumber($reqCode),
            ], $uploader, 'Unggahan awal');
        }

        $requirementMeta = [
            'B_STKB' => ['STKB - Surat Tanda Kebangsaan Kapal', 'B1', now()->addYears(3)],
            'B_SURAT_UKUR' => ['Surat Ukur Kapal', 'B2', null],
            'B_AKTA_KEPEMILIKAN' => ['Akta Kepemilikan Kapal', 'B1', null],
            'B_CEK_FISIK' => ['Surat Keterangan Cek Fisik', 'B2', now()->addMonths(11)],
            'B_SHIP_PARTICULARS' => ['Ship Particulars', 'B1', null],
            'B_CALLSIGN' => ['Keterangan Call Sign & MMSI', 'B1', null],
            'C_SKL' => ['Sertifikat Kelayakan Layar (SKL)', 'C1', now()->addMonths(9)],
            'C_SART' => ['Sertifikat Keselamatan Pencarian & Penyelamatan', 'C2', now()->addYears(2)],
            'C_FIRE' => ['Sertifikat Alat Pemadam Kebakaran', 'C2', now()->addMonths(14)],
            'C_RADIO' => ['Sertifikat Radio / GMDSS', 'C2', now()->addMonths(6)],
            'C_PEMERIKSAAN_TAHUNAN' => ['Surat Keterangan Pemeriksaan Tahunan', 'C3', now()->addMonths(4)],
            'C_DRYDOCK' => ['Laporan Drydock / Docking', 'C3', now()->addMonths(7)],
            'D_CREW_LIST' => ['Crew List', 'D1', null],
            'D_SKK' => ['Sertifikat Kompetensi (SKK) Awak', 'D2', now()->addYears(4)],
            'D_MEDICAL' => ['Surat Kesehatan Pelaut (Medical Fitness)', 'D3', now()->addMonths(10)],
            'D_BST' => ['Basic Safety Training (BST)', 'D2', now()->addYears(5)],
        ];

        foreach ([$tug, $barge] as $vessel) {
            $requirements = app(DocumentCompletenessService::class)
                ->applicableVesselRequirements($vessel)
                ->pluck('code')->all();

            foreach ($requirements as $code) {
                if (! isset($requirementMeta[$code])) {
                    continue;
                }
                $exists = Document::where('requirement_code', $code)
                    ->where('owner_type', 'vessel')
                    ->where('owner_id', $vessel->id)
                    ->exists();
                if ($exists) {
                    continue;
                }

                [$name, $catCode, $expiry] = $requirementMeta[$code];
                $status = 'verified';
                $hasEndorsement = false;
                $endorseLast = null;
                $endorseNext = null;

                if (in_array($code, ['B_SHIP_PARTICULARS', 'D_CREW_LIST'], true)) {
                    $expiry = null;
                }
                if ($vessel->id === $tug->id && $code === 'C_RADIO') {
                    $expiry = now()->addDays(18)->toDateString();
                }
                if ($vessel->id === $barge->id && $code === 'C_PEMERIKSAAN_TAHUNAN') {
                    $expiry = now()->addDays(24)->toDateString();
                }
                if ($vessel->id === $barge->id && $code === 'C_FIRE') {
                    $expiry = now()->subDays(20)->toDateString();
                    $status = 'uploaded';
                }
                if ($vessel->id === $tug->id && $code === 'B_CEK_FISIK') {
                    $status = 'under_review';
                }
                if ($vessel->id === $tug->id && $code === 'B_STKB') {
                    $hasEndorsement = true;
                    $endorseLast = now()->subMonths(11)->toDateString();
                    $endorseNext = now()->addDays(40)->toDateString();
                }

                $this->createSeededDocument([
                    'document_name' => $name.' - '.$vessel->vessel_name,
                    'category_id' => $cat($catCode),
                    'document_number' => strtoupper($vessel->vessel_type === 'tugboat' ? 'TB01' : 'BG03').'-'.$code,
                    'owner_type' => 'vessel',
                    'owner_id' => $vessel->id,
                    'requirement_code' => $code,
                    'issue_date' => now()->subMonths(10)->toDateString(),
                    'has_expiry' => $expiry !== null,
                    'expiry_date' => $expiry instanceof \DateTimeInterface ? $expiry->format('Y-m-d') : $expiry,
                    'verification_status' => $status,
                    'uploaded_by' => $uploader->id,
                    'responsible_person' => 'Staf Dokumen',
                    'archive_location' => 'Lemari Arsip B - Folder '.$vessel->vessel_name,
                    'archive_number' => $archive->nextArchiveNumber($code),
                    'has_endorsement' => $hasEndorsement,
                    'endorsement_last_date' => $endorseLast,
                    'endorsement_next_date' => $endorseNext,
                    'notes' => $status === 'under_review' ? 'Menunggu pemeriksaan & persetujuan Direktur.' : null,
                ], $uploader, 'Unggahan awal');
            }
        }
    }

    private function seedDocumentApprovals(): void
    {
        $direktur = $this->user('direktur');

        $docs = Document::where('verification_status', 'verified')->where('owner_type', 'vessel')
            ->orderBy('id')->limit(20)->get();
        foreach ($docs as $doc) {
            if (Approval::where('approvable_type', 'document')->where('approvable_id', $doc->id)->exists()) {
                continue;
            }
            Approval::create([
                'approvable_type' => 'document',
                'approvable_id' => $doc->id,
                'approver_id' => $direktur->id,
                'approval_scope' => 'internal',
                'approval_status' => 'approved',
                'comments' => 'Berkas lengkap & masa berlaku sesuai (DEMO DATA).',
                'decision_timestamp' => $doc->updated_at ?? now()->subDays(3),
            ]);
        }
    }
}
