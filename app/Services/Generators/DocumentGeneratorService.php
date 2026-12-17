<?php

namespace App\Services\Generators;

use App\Models\AgencyAppointment;
use App\Models\Document;
use App\Models\DocumentTemplate;
use App\Models\DocumentVersion;
use App\Models\Invoice;
use App\Models\PurchaseOrder;
use App\Models\Voyage;
use Barryvdh\DomPDF\Facade\Pdf;
use Illuminate\Support\Facades\Storage;

/**
 * Generator output dokumen (PDF) - struktur mengikuti dokumen asli klien.
 * Setiap generate otomatis diarsipkan (documents source_type=terbitan).
 */
class DocumentGeneratorService
{
    /** Kop surat standar PT Teratai Sejahtera Line. */
    public function letterhead(): array
    {
        $company = \App\Models\Company::first();
        $npwp = $company?->npwp;
        if (! $npwp || str_contains($npwp, '00.000')) {
            $npwp = '01.234.567.8-721.000';
        }

        $bank = \App\Models\CashAccount::where('type', 'bank')
            ->where('account_number', 'not like', '%DEMO%')
            ->where('account_number', 'not like', '%0022-001%')
            ->first();

        $bankString = ($bank && $bank->account_number)
            ? ($bank->name.' - a/c '.$bank->account_number)
            : 'Bank BRI Cab. Samarinda 1 - a/c 0082 01000 409 309';

        return [
            'name' => 'PT TERATAI SEJAHTERA LINE',
            'address' => ($company?->address) ?: 'Jl. Mulawarman No. 23, Samarinda, Kalimantan Timur',
            'phone' => ($company?->phone) ?: '(0541) 731034',
            'email' => ($company?->email) ?: 'admin@tertaisejahteraline.co.id',
            'npwp' => $npwp,
            'bank' => $bankString,
            'account_holder' => $bank?->account_holder ?? 'PT Teratai Sejahtera Line',
            'director' => 'H. Syarif',
            'director_title' => 'Direktur',
        ];
    }

    /**
     * Arsipkan file hasil generate sebagai dokumen terbitan.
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
        return app(\App\Services\DocumentArchiveService::class)->archiveGeneratedPdf(
            $templateCode,
            $documentName,
            $binaryPath,
            $voyage,
            $ownerVesselId,
            $extra,
            $ownerCrewId,
        );
    }

    public function storePdf($pdf, string $filename): string
    {
        $path = 'documents/'.$filename;
        Storage::disk('local')->put($path, $pdf->output());

        return $path;
    }

    // ============ GENERATOR PER JENIS ============

    /** SPAL - 2 halaman: kontrak GENCON + Ketentuan Umum. */
    public function generateSpal(Voyage $voyage): array
    {
        $pdf = Pdf::loadView('pdf.spal', [
            'voyage' => $voyage,
            'lh' => $this->letterhead(),
            'cargo' => $voyage->cargo->first(),
            'relationship' => $voyage->relationships()->with(['tugboat', 'barge'])->first(),
            'customer' => $voyage->customer,
        ])->setPaper('a4');

        $filename = 'SPAL-'.preg_replace('/[^A-Za-z0-9]/', '', $voyage->spal_number ?? $voyage->voyage_code).'-'.now()->format('Ymd').'.pdf';
        $path = $this->storePdf($pdf, $filename);

        return $this->archiveGeneratedPdf(
            'SPAL',
            'SPAL '.($voyage->spal_number ?? $voyage->voyage_code),
            $path,
            $voyage,
            $voyage->vessel_id,
            ['document_number' => $voyage->spal_number, 'category_id' => \App\Models\DocumentCategory::where('group_code', 'E')->value('id')],
        );
    }

    /** Surat Penunjukan Keagenan. */
    public function generateAgency(AgencyAppointment $agency): array
    {
        $voyage = $agency->voyage()->with('vessel')->first();
        $pdf = Pdf::loadView('pdf.agency', [
            'agency' => $agency,
            'voyage' => $voyage,
            'lh' => $this->letterhead(),
        ])->setPaper('a4');

        $filename = 'KEAGENAN-'.preg_replace('/[^A-Za-z0-9]/', '', $agency->letter_no ?? 'X').'.pdf';
        $path = $this->storePdf($pdf, $filename);

        $result = $this->archiveGeneratedPdf(
            'KEAGENAN',
            'Penunjukan Keagenan ('.$agency->port_type.') - '.($voyage?->voyage_code ?? ''),
            $path,
            $voyage,
            $voyage?->vessel_id,
            ['document_number' => $agency->letter_no, 'category_id' => \App\Models\DocumentCategory::where('group_code', 'E')->value('id')],
        );

        $agency->update(['file_path' => $path]);

        return $result;
    }

    /** PO. */
    public function generatePo(PurchaseOrder $po): array
    {
        $po->load(['supplier', 'vessel', 'items']);
        $pdf = Pdf::loadView('pdf.po', [
            'po' => $po,
            'lh' => $this->letterhead(),
        ])->setPaper('a4');

        $filename = 'PO-'.preg_replace('/[^A-Za-z0-9]/', '', $po->po_number).'.pdf';
        $path = $this->storePdf($pdf, $filename);

        return $this->archiveGeneratedPdf(
            'PO',
            'Purchase Order '.$po->po_number,
            $path,
            null,
            $po->vessel_id,
            ['document_number' => $po->po_number, 'category_id' => \App\Models\DocumentCategory::where('group_code', 'A')->value('id')],
        );
    }

    /** Invoice charter (DP / pelunasan) - format persis INV 197/211. */
    public function generateCharterInvoice(Invoice $invoice, string $kind): array
    {
        $invoice->load(['customer', 'items']);
        $voyage = $invoice->voyage()->with(['vessel', 'customer'])->first();
        $pdf = Pdf::loadView('pdf.charter-invoice', [
            'invoice' => $invoice,
            'voyage' => $voyage,
            'kind' => $kind, // dp|pelunasan|dp100
            'lh' => $this->letterhead(),
            'dsr' => $voyage?->dsr_mt,
        ])->setPaper('a4');

        $filename = 'INV-CHTR-'.preg_replace('/[^A-Za-z0-9]/', '', $invoice->number).'.pdf';
        $path = $this->storePdf($pdf, $filename);

        $invoice->update(['invoice_kind' => $kind]);

        $archived = $this->archiveGeneratedPdf(
            'INV_CHARTER',
            'Invoice Charter '.($kind === 'pelunasan' ? 'Pelunasan' : 'DP').' - '.$invoice->number,
            $path,
            $voyage,
            $voyage?->vessel_id,
            ['document_number' => $invoice->number, 'category_id' => \App\Models\DocumentCategory::where('group_code', 'E')->value('id')],
        );

        // Relasi: invoice terbit dari SPAL bila ada
        $spalDoc = Document::where('document_number', $voyage?->spal_number ?? '---')->first();
        if ($spalDoc) {
            \App\Models\DocumentRelation::firstOrCreate(
                ['from_document_id' => $archived['document']->id, 'to_document_id' => $spalDoc->id, 'relation_type' => 'terbit_dari'],
            );
        }

        return $archived;
    }

    /** Invoice keuangan (berkop) - dari modul Keuangan, otomatis terarsip di Document Center. */
    public function generateFinanceInvoice(Invoice $invoice): array
    {
        $invoice->load(['customer', 'items', 'voyage']);
        $pdf = Pdf::loadView('pdf.finance-invoice', [
            'invoice' => $invoice,
            'lh' => $this->letterhead(),
        ])->setPaper('a4');

        $filename = 'INVOICE-'.preg_replace('/[^A-Za-z0-9]/', '', $invoice->number).'.pdf';
        $path = $this->storePdf($pdf, $filename);

        $ownerVesselId = $invoice->vessel_id ?: $invoice->voyage?->vessel_id;

        $archived = $this->archiveGeneratedPdf(
            'INV_FINANCE',
            'Invoice '.$invoice->number,
            $path,
            $invoice->voyage,
            $ownerVesselId,
            [
                'document_number' => $invoice->number,
                'category_id' => \App\Models\DocumentCategory::where('group_code', 'A')->value('id')
                    ?? \App\Models\DocumentCategory::where('group_code', 'E')->value('id'),
                'notes' => 'Invoice keuangan '.$invoice->number.' ('.$invoice->customer?->name.')',
            ],
        );

        app(\App\Services\DocumentArchiveService::class)->link($archived['document'], 'invoice', $invoice->id);

        return $archived;
    }

    /** Surat umum (kop + tujuan + perihal + body). */
    public function generateGenericLetter(array $data): array
    {
        $numbered = app(\App\Services\NumberingService::class)->next('SURAT_UMUM');

        $pdf = Pdf::loadView('pdf.generic-letter', [
            'lh' => $this->letterhead(),
            'number' => $numbered['number'],
            'date' => $data['date'] ?? now()->toDateString(),
            'to' => $data['to'],
            'subject' => $data['subject'],
            'body' => $data['body'],
            'signer' => $data['signer'] ?? $this->letterhead()['director'],
            'signerTitle' => $data['signer_title'] ?? $this->letterhead()['director_title'],
        ])->setPaper('a4');

        $path = $this->storePdf($pdf, 'SURAT-'.preg_replace('/[^A-Za-z0-9]/', '', $numbered['number']).'.pdf');

        return $this->archiveGeneratedPdf(
            'SURAT_UMUM',
            'Surat: '.$data['subject'],
            $path,
            null,
            null,
            ['document_number' => $numbered['number'], 'category_id' => \App\Models\DocumentCategory::where('group_code', 'G')->value('id'), 'notes' => $data['body']],
        );
    }

    // ============ CREWING (materi CREWING) ============

    /** Crew List per kapal - format materi (GRT, bendera, pemilik, buku pelaut, PKL, ANT, sign on). */
    public function generateCrewList(\App\Models\Vessel $vessel): array
    {
        $rows = \App\Models\CrewAssignment::with('crew')
            ->where('vessel_id', $vessel->id)
            ->where('status', 'aktif')
            ->get()
            ->map(function ($a) {
                $crew = $a->crew;
                $book = $crew?->certificates()
                    ->where('cert_type', 'buku_pelaut')
                    ->orderByDesc('expiry_date')
                    ->first();

                return [
                    'name' => $crew?->name ?? '-',
                    'rank' => $a->role,
                    'buku_no' => $book?->number ?? $crew?->buku_no ?? null,
                    'buku_exp' => $book?->expiry_date?->format('d/m/Y') ?? null,
                    'no_pkl' => $crew?->no_pkl,
                    'ant' => $crew?->sccw,
                    'seafarer_code' => $crew?->seafarer_code,
                    'sign_on' => $a->start_date ? \Carbon\Carbon::parse($a->start_date)->format('d/m/Y') : null,
                ];
            })
            ->values()
            ->all();

        $pdf = Pdf::loadView('pdf.crew-list', [
            'vessel' => $vessel,
            'rows' => $rows,
            'lh' => $this->letterhead(),
        ])->setPaper('a4');

        $path = $this->storePdf($pdf, 'CREW-LIST-'.preg_replace('/[^A-Za-z0-9]/', '', $vessel->vessel_name).'-'.now()->format('Ymd').'.pdf');

        return $this->archiveGeneratedPdf(
            'CREW_LIST',
            'Crew List - '.$vessel->vessel_name,
            $path,
            null,
            $vessel->id,
            ['category_id' => \App\Models\DocumentCategory::where('group_code', 'D')->value('id'),
                'notes' => 'Cetak roster awak kapal ('.count($rows).' orang).'],
        );
    }

    /**
     * Register Hours of Rest 1 bulan (MLC 2006) utk 1 awak - cetak PSC.
     * Laporan periodik: TANPA nomor terbit & tanpa arsip (selalu bisa dicetak ulang).
     */
    public function generateHorRegister(\App\Models\Crew $crew, string $month): array
    {
        $start = \Carbon\Carbon::parse($month.'-01');
        $end = $start->copy()->endOfMonth();
        $weekday = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

        $logs = \App\Models\HoursOfRestLog::where('crew_id', $crew->id)
            ->whereBetween('log_date', [$start->toDateString(), $end->toDateString()])
            ->orderBy('log_date')
            ->get()
            ->keyBy(fn ($l) => $l->log_date->toDateString());

        $rows = [];
        for ($day = $start->copy(); $day->lte($end); $day->addDay()) {
            $log = $logs->get($day->toDateString());
            $rows[] = [
                'date' => $day->format('d/m/Y'),
                'weekday' => $weekday[(int) $day->format('w')],
                'entries' => $log
                    ? collect($log->rest_entries ?? [])->map(fn ($e) => ($e['start'] ?? '?').'-'.($e['end'] ?? '?'))->implode(', ')
                    : null,
                'rest_h' => $log ? round($log->total_rest_minutes / 60, 1) : null,
                'work_h' => $log ? round($log->total_work_minutes / 60, 1) : null,
                'ok' => $log?->is_compliant,
                'violations' => $log?->violations ?? [],
                'note' => $log?->notes,
            ];
        }

        // Kepatuhan mingguan 77 jam (blok 7 hari dalam bulan)
        $weekly = [];
        foreach (array_chunk($rows, 7) as $i => $chunk) {
            $logged = array_values(array_filter($chunk, fn ($r) => $r['rest_h'] !== null));
            $sum = array_sum(array_column($logged, 'rest_h'));
            $weekly[] = [
                'label' => 'Minggu '.($i + 1),
                'range' => $chunk[0]['date'].' - '.$chunk[count($chunk) - 1]['date'],
                'rest_h' => round($sum, 1),
                'complete' => count($logged) === count($chunk),
                'ok' => count($logged) === count($chunk) && $sum >= 77,
            ];
        }

        $vessel = $crew->assignments()->where('status', 'aktif')->first()?->vessel;

        $pdf = Pdf::loadView('pdf.hor-register', [
            'crew' => $crew,
            'vessel' => $vessel,
            'month' => $month,
            'monthLabel' => $start->format('F Y'),
            'rows' => $rows,
            'weekly' => $weekly,
            'lh' => $this->letterhead(),
        ])->setPaper('a4');

        $path = $this->storePdf($pdf, 'HOR-'.preg_replace('/[^A-Za-z0-9]/', '', $crew->name).'-'.$month.'.pdf');

        return ['path' => $path, 'rows' => $rows, 'weekly' => $weekly];
    }

    /** Surat Pemberhentian Awak Kapal (MUTASI OFF) - materi CREWING/MUT OFF. */
    public function generateCrewMutasiOff(\App\Models\CrewMovement $movement): array
    {
        $movement->load(['crew', 'vessel', 'replacementCrew']);
        $reason = \App\Enums\CrewOffReason::fromLabel($movement->reason);

        $pdf = Pdf::loadView('pdf.crew-mutasi-off', [
            'movement' => $movement,
            'crew' => $movement->crew,
            'vessel' => $movement->vessel,
            'reasonLabel' => $movement->reason ?: $reason->label(),
            'place' => 'Samarinda',
            'signerTitle' => 'Manajemen',
            'lh' => $this->letterhead(),
        ])->setPaper('a4');

        $path = $this->storePdf($pdf, 'MUTASI-OFF-'.preg_replace('/[^A-Za-z0-9]/', '', $movement->no_surat ?? 'X').'.pdf');

        $archived = $this->archiveGeneratedPdf(
            'OFF_CREW',
            'Surat Pemberhentian AWAK KAPAL (MUTASI OFF) '.($movement->no_surat ?? ''),
            $path,
            null,
            null,
            ['document_number' => $movement->no_surat,
                'category_id' => \App\Models\DocumentCategory::where('group_code', 'D')->value('id')],
            $movement->crew_id,
        );

        $movement->update(['document_id' => $archived['document']->id]);

        return $archived;
    }

    /** Surat Permohonan Sijil ON/OFF ke Kesyahbandaran Kelas I Samarinda - materi S. PERMOHONAN ON. */
    public function generateSijilRequest(\App\Models\SijilRequest $sijil): array
    {
        if (! $sijil->no_surat) {
            $numbered = app(\App\Services\NumberingService::class)->next('SIJIL_ON');
            $sijil->no_surat = $numbered['number'];
        }
        $sijil->save();

        $vessel = $sijil->vessel;
        $crewList = $sijil->crews()->map(fn ($c) => [
            'name' => $c->name,
            'rank' => $this->rankLabel($c->rank),
        ])->values()->all();

        $vesselTypeLabel = match ($vessel->vessel_type) {
            'tugboat' => 'Tugboat',
            'tongkang' => 'Tongkang',
            'kapal_penumpang' => 'Kapal Penumpang',
            default => ucfirst(str_replace('_', ' ', $vessel->vessel_type)),
        };

        $pdf = Pdf::loadView('pdf.sijil-request', [
            'sijil' => $sijil,
            'vessel' => $vessel,
            'crewList' => $crewList,
            'vesselTypeLabel' => $vesselTypeLabel,
            'place' => 'Samarinda',
            'lh' => $this->letterhead(),
        ])->setPaper('a4');

        $path = $this->storePdf($pdf, 'SIJIL-'.strtoupper($sijil->kind).'-'.preg_replace('/[^A-Za-z0-9]/', '', $sijil->no_surat).'.pdf');

        $archived = $this->archiveGeneratedPdf(
            'SIJIL_ON',
            'Surat Permohonan Sijil '.strtoupper($sijil->kind).' - '.($vessel->vessel_name ?? ''),
            $path,
            null,
            null,
            ['document_number' => $sijil->no_surat,
                'category_id' => \App\Models\DocumentCategory::where('group_code', 'E')->value('id')],
        );
        $sijil->update(['document_id' => $archived['document']->id, 'status' => 'terbit']);

        return $archived;
    }

    /** Surat Kadet ON (Prala) / OFF (selesai PK) - materi Format crew ON OFF kadet. */
    public function generateKadetLetter(\App\Models\CrewMovement $movement, string $kind): array
    {
        $movement->load(['crew', 'vessel']);
        $template = $kind === 'on' ? 'KADET_ON' : 'KADET_OFF';
        if (! $movement->no_surat) {
            $numbered = app(\App\Services\NumberingService::class)->next($template);
            $movement->no_surat = $numbered['number'];
            $movement->save();
        }

        $pdf = Pdf::loadView($kind === 'on' ? 'pdf.kadet-on' : 'pdf.kadet-off', [
            'movement' => $movement,
            'crew' => $movement->crew,
            'vessel' => $movement->vessel,
            'place' => 'Samarinda',
            'lh' => $this->letterhead(),
        ])->setPaper('a4');

        $path = $this->storePdf($pdf, 'KADET-'.strtoupper($kind).'-'.preg_replace('/[^A-Za-z0-9]/', '', $movement->no_surat).'.pdf');

        $archived = $this->archiveGeneratedPdf(
            $kind === 'on' ? 'KADET_ON' : 'KADET_OFF',
            ($kind === 'on' ? 'Surat Pengangkatan Taruna (Prala) ' : 'Mutasi OFF Kadet (Selesai PK) ').($movement->no_surat ?? ''),
            $path,
            null,
            null,
            ['document_number' => $movement->no_surat,
                'category_id' => \App\Models\DocumentCategory::where('group_code', 'D')->value('id')],
            $movement->crew_id,
        );

        $movement->update(['document_id' => $archived['document']->id]);

        return $archived;
    }

    /** Surat Kuasa PKL (Direktur H. Syarif) - materi S. KUASA PKL. */
    public function generateKuasaPkl(array $data): array
    {
        $vesselName = $data['vessel_name'] ?? '';
        $kodeKapal = 'TB.00';
        if (preg_match('/^(TB|BG|KM)\s+(?:Syukur\s+)?(\w+)/i', $vesselName, $m)) {
            $kodeKapal = strtoupper($m[1]).'.'.strtoupper($m[2]);
        }
        $numbered = app(\App\Services\NumberingService::class)->next('KUASA_PKL', ['{kode_kapal}' => $kodeKapal]);

        $pdf = Pdf::loadView('pdf.kuasa-pkl', [
            'number' => $numbered['number'],
            'date' => $data['date'] ?? now()->toDateString(),
            'place' => 'Samarinda',
            'attorney' => $data['attorney'] ?? 'H. Ariyanto',
            'attorneyTitle' => $data['attorney_title'] ?? 'Kepala Operasional',
            'crewName' => $data['crew_name'] ?? '-',
            'vesselName' => $vesselName ?: '-',
            'lh' => $this->letterhead(),
        ])->setPaper('a4');

        $path = $this->storePdf($pdf, 'KUASA-PKL-'.preg_replace('/[^A-Za-z0-9]/', '', $numbered['number']).'.pdf');

        return $this->archiveGeneratedPdf(
            'KUASA_PKL',
            'Surat Kuasa PKL '.$numbered['number'],
            $path,
            null,
            $data['vessel_id'] ?? null,
            ['document_number' => $numbered['number'],
                'category_id' => \App\Models\DocumentCategory::where('group_code', 'D')->value('id')],
        );
    }

    private function rankLabel(string $rank): string
    {
        foreach (\App\Enums\CrewRank::cases() as $r) {
            if ($r->value === $rank) {
                return $r->label();
            }
        }
        return $rank;
    }
}
