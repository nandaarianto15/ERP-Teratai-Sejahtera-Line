<?php

namespace App\Http\Controllers;

use App\Models\Crew;
use App\Models\EmployeeAdvance;
use App\Models\OfficeEmployee;
use App\Models\PayrollEntry;
use App\Models\PayrollPeriod;
use App\Models\Setting;
use App\Services\AuditService;
use App\Services\PayrollService;
use Barryvdh\DomPDF\Facade\Pdf;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

class PayrollController extends Controller
{
    public function __construct(private PayrollService $payroll) {}

    public function index(Request $request): Response
    {
        Gate::authorize('hr.payroll');

        $month = $request->string('month')->toString();
        if (! preg_match('/^\d{4}-\d{2}$/', $month)) {
            $month = now()->format('Y-m');
        }

        $period = PayrollPeriod::firstOrCreate(['year_month' => $month], ['status' => 'draft']);
        $entries = PayrollEntry::where('period_id', $period->id)
            ->orderByRaw("CASE WHEN type = 'Gaji' THEN 0 WHEN type = 'THR' THEN 1 ELSE 2 END")
            ->orderBy('person_type')->orderBy('person_name')
            ->get();

        $people = $this->payroll->activePeople();
        $peopleMap = $people->keyBy(fn ($p) => $p['type'].':'.$p['id']);

        $mapped = $entries->map(fn (PayrollEntry $e) => $this->mapEntry($e, $peopleMap));
        $gaji = $mapped->where('type', 'Gaji');
        $other = $mapped->whereIn('type', ['THR', 'Bonus']);
        $counts = fn ($rows) => [
            'Draft' => $rows->filter(fn ($r) => in_array($r['status'], ['Draft', 'draft'], true))->count(),
            'Dihitung' => $rows->where('status', 'Dihitung')->count(),
            'Disetujui' => $rows->where('status', 'Disetujui')->count(),
            'Dibayar' => $rows->filter(fn ($r) => in_array($r['status'], ['Dibayar', 'posted'], true))->count(),
        ];

        $advances = EmployeeAdvance::orderByDesc('date')->orderByDesc('id')->get();
        $names = $this->peopleNameMap();

        return Inertia::render('Payroll/Index', [
            'month' => $month,
            'period' => [
                'id' => $period->id,
                'year_month' => $period->year_month,
                'status' => $period->status,
                'posted_at' => $period->posted_at?->toDateTimeString(),
            ],
            'periods' => PayrollPeriod::withCount('entries')->orderByDesc('year_month')->limit(18)->get()
                ->map(fn ($p) => [
                    'id' => $p->id,
                    'year_month' => $p->year_month,
                    'status' => $p->status,
                    'entries_count' => $p->entries_count,
                ]),
            'entries' => $mapped->values(),
            'stats' => [
                'gaji' => [
                    'counts' => $counts($gaji),
                    'bruto' => (float) $gaji->sum('bruto'),
                    'net' => (float) $gaji->sum('total'),
                    'pph21' => (float) $gaji->sum('pph21'),
                    'bpjs' => (float) $gaji->sum(fn ($r) => $r['bpjs_kes_kar'] + $r['bpjs_tk_kar']),
                    'bpjs_perusahaan' => (float) $gaji->sum(fn ($r) => $r['bpjs_kes_per'] + $r['bpjs_tk_per']),
                    'slips' => $gaji->count(),
                ],
                'other' => [
                    'counts' => $counts($other),
                    'thr' => (float) $other->where('type', 'THR')->sum('total'),
                    'bonus' => (float) $other->where('type', 'Bonus')->sum('total'),
                    'pph21' => (float) $other->sum('pph21'),
                    'slips' => $other->count(),
                ],
                // Kompatibilitas bentuk lama
                'draft' => $mapped->filter(fn ($r) => in_array($r['status'], ['Draft', 'draft'], true))->count(),
                'dihitung' => $mapped->where('status', 'Dihitung')->count(),
                'disetujui' => $mapped->where('status', 'Disetujui')->count(),
                'dibayar' => $mapped->filter(fn ($r) => in_array($r['status'], ['Dibayar', 'posted'], true))->count(),
                'bruto' => (float) $gaji->sum('bruto'),
                'net' => (float) $gaji->sum('total'),
                'pph21' => (float) $gaji->sum('pph21'),
                'bpjs' => (float) $gaji->sum(fn ($r) => $r['bpjs_kes_kar'] + $r['bpjs_tk_kar']),
            ],
            'people' => $people,
            'advances' => $advances->map(fn (EmployeeAdvance $a) => [
                'id' => $a->id,
                'employee_type' => $a->employee_type,
                'employee_id' => $a->employee_id,
                'employee_name' => $names[$a->employee_type.':'.$a->employee_id] ?? '-',
                'date' => $a->date?->toDateString(),
                'amount' => (float) $a->amount,
                'installment' => (float) $a->installment,
                'remaining' => (float) $a->remaining,
                'history' => $a->history ?? [],
                'notes' => $a->notes,
            ]),
            'config' => $this->payroll->config(),
            'configKeys' => PayrollService::SETTING_MAP,
            'cashAccounts' => \App\Models\CashAccount::orderBy('name')->get(['id', 'name', 'type']),
            'canManage' => Gate::allows('hr.payroll'),
            'canApprove' => Gate::allows('hr.payroll'),
            'canPay' => Gate::allows('finance.manage'),
        ]);
    }

    /** @param \Illuminate\Support\Collection<string, array<string, mixed>> $peopleMap */
    private function mapEntry(PayrollEntry $e, $peopleMap): array
    {
        $status = $e->status === 'draft' ? 'Draft' : (string) $e->status;
        $person = $peopleMap->get($e->person_type.':'.($e->person_type === 'abk' ? $e->crew_id : $e->employee_id));

        return [
            'id' => $e->id,
            'type' => $e->type ?? 'Gaji',
            'person_type' => $e->person_type,
            'person_name' => $e->person_name,
            'employment_type' => $person['employment_type'] ?? ($e->person_type === 'abk' ? 'PKWT' : 'PKWTT'),
            'wage_type' => $e->wage_type ?? 'Bulanan',
            'category' => $e->person_type === 'abk' ? 'ABK / Awak Kapal' : 'Karyawan Kantor',
            'gaji_pokok' => (float) $e->gaji_pokok,
            'tunjangan' => (float) $e->tunjangan,
            'allowances_json' => $e->allowances_json ?? [],
            'borongan_insentif' => (float) $e->borongan_insentif,
            'overtime_pay' => (float) ($e->overtime_pay ?? $e->borongan_insentif),
            'overtime_hours' => (float) ($e->overtime_hours ?? 0),
            'hadir_days' => (int) ($e->hadir_days ?? 0),
            'unpaid_days' => (int) ($e->unpaid_days ?? 0),
            'unpaid_pot' => (float) ($e->unpaid_pot ?? 0),
            'kasbon_pot' => (float) ($e->kasbon_pot ?? 0),
            'deductions_manual' => (float) ($e->deductions_manual ?? 0),
            'potongan_lain' => (float) ($e->potongan_lain ?? 0),
            'deductions' => (float) ($e->potongan_lain ?? 0),
            'bpjs' => (float) ($e->bpjs ?? 0),
            'bpjs_kes_kar' => (float) ($e->bpjs_kes_kar ?? 0),
            'bpjs_kes_per' => (float) ($e->bpjs_kes_per ?? 0),
            'bpjs_tk_kar' => (float) ($e->bpjs_tk_kar ?? 0),
            'bpjs_tk_per' => (float) ($e->bpjs_tk_per ?? 0),
            'pph21' => (float) ($e->pph21 ?? 0),
            'pph_gross_up' => (bool) ($e->pph_gross_up ?? true),
            'bruto' => (float) ($e->bruto ?? 0),
            'total' => (float) ($e->total ?? 0),
            'net' => (float) ($e->total ?? 0),
            'thr_base' => $e->thr_base !== null ? (float) $e->thr_base : null,
            'masa_bulan' => $e->masa_bulan !== null ? (int) $e->masa_bulan : null,
            'bonus_note' => $e->bonus_note,
            'status' => $status,
            'paid_at' => $e->paid_at?->toDateString(),
            'paid_method' => $e->paid_method,
            'paid_ref' => $e->paid_ref,
            'slip_received_at' => $e->slip_received_at?->toDateString(),
            'journal_entry_id' => $e->journal_entry_id,
        ];
    }

    public function generate(Request $request)
    {
        Gate::authorize('hr.payroll');
        $data = $request->validate([
            'month' => ['required', 'date_format:Y-m'],
            'type' => ['nullable', 'in:Gaji,THR'],
        ]);
        $type = $data['type'] ?? 'Gaji';
        $period = PayrollPeriod::firstOrCreate(['year_month' => $data['month']], ['status' => 'draft']);
        if ($period->status === 'posted') {
            return back()->with('error', 'Periode payroll sudah diposting.');
        }
        $count = $this->payroll->generate($period, $type);
        AuditService::log('generated', 'payroll_period', $period->id, null, ['month' => $data['month'], 'type' => $type, 'count' => $count], "Generate payroll {$data['month']} {$type} ({$count} slip)");

        return back()->with('success', $count > 0
            ? "{$count} slip payroll {$type} {$period->year_month} berhasil dihitung."
            : "Tidak ada slip baru - semua pekerja aktif sudah memiliki slip {$type} pada periode ini.");
    }

    public function storeBonus(Request $request)
    {
        Gate::authorize('hr.payroll');
        $data = $request->validate([
            'month' => ['required', 'date_format:Y-m'],
            'employee_type' => ['required', 'in:abk,karyawan'],
            'employee_id' => ['required', 'integer'],
            'amount' => ['required', 'numeric', 'min:1'],
            'note' => ['nullable', 'string', 'max:255'],
        ]);
        $person = $this->payroll->findPerson($data['employee_type'], (int) $data['employee_id']);
        if (! $person) {
            return back()->with('error', 'Pekerja aktif tidak ditemukan.');
        }
        $period = PayrollPeriod::firstOrCreate(['year_month' => $data['month']], ['status' => 'draft']);
        if ($period->status === 'posted') {
            return back()->with('error', 'Periode payroll sudah diposting.');
        }
        $entry = $this->payroll->createBonus($period, $person, (float) $data['amount'], (string) ($data['note'] ?? ''));
        AuditService::log('created', 'payroll_entry', $entry->id, null, $entry->toArray(), "Bonus {$person['name']} Rp ".number_format((float) $data['amount'], 0, ',', '.'));

        return back()->with('success', "Bonus {$person['name']} Rp ".number_format((float) $data['amount'], 0, ',', '.').' tersimpan sebagai Draft.');
    }

    public function updateEntry(Request $request, PayrollEntry $entry)
    {
        Gate::authorize('hr.payroll');
        if (! in_array($entry->status, ['draft', 'Draft', 'Dihitung'], true)) {
            return back()->with('error', 'Hanya slip berstatus Draft atau Dihitung yang dapat diubah.');
        }

        $data = $request->validate([
            'gaji_pokok' => ['nullable', 'numeric', 'min:0'],
            'tunjangan' => ['nullable', 'numeric', 'min:0'],
            'allowances_json' => ['nullable', 'array'],
            'allowances_json.*.label' => ['nullable', 'string', 'max:80'],
            'allowances_json.*.amount' => ['nullable', 'numeric', 'min:0'],
            'borongan_insentif' => ['nullable', 'numeric', 'min:0'],
            'overtime_pay' => ['nullable', 'numeric', 'min:0'],
            'deductions_manual' => ['nullable', 'numeric', 'min:0'],
            'potongan_lain' => ['nullable', 'numeric', 'min:0'],
            'unpaid_pot' => ['nullable', 'numeric', 'min:0'],
            'bonus_note' => ['nullable', 'string', 'max:255'],
            'total' => ['nullable', 'numeric', 'min:0'],
            'nominal' => ['nullable', 'numeric', 'min:0'],
        ]);

        $before = $entry->toArray();
        $overrides = [];
        if ($entry->isGaji()) {
            if (array_key_exists('gaji_pokok', $data) && $data['gaji_pokok'] !== null) {
                $overrides['gaji_pokok'] = (float) $data['gaji_pokok'];
            }
            if (array_key_exists('allowances_json', $data)) {
                $overrides['allowances_json'] = $data['allowances_json'] ?? [];
            } elseif (array_key_exists('tunjangan', $data)) {
                $overrides['allowances_json'] = (float) $data['tunjangan'] > 0
                    ? [['label' => 'Tunjangan', 'amount' => (float) $data['tunjangan']]]
                    : [];
            }
            $ot = $data['borongan_insentif'] ?? $data['overtime_pay'] ?? null;
            if ($ot !== null) {
                $overrides['borongan_insentif'] = (float) $ot;
            }
            $manual = $data['deductions_manual'] ?? $data['potongan_lain'] ?? null;
            if ($manual !== null) {
                $overrides['deductions_manual'] = (float) $manual;
            }
            if (array_key_exists('unpaid_pot', $data) && $data['unpaid_pot'] !== null) {
                $overrides['unpaid_pot'] = (float) $data['unpaid_pot'];
            }
        } else {
            if (array_key_exists('bonus_note', $data)) {
                $overrides['bonus_note'] = $data['bonus_note'];
            }
            if ($entry->type === 'Bonus') {
                $nominal = $data['total'] ?? $data['nominal'] ?? null;
                if ($nominal !== null) {
                    $overrides['total'] = (float) $nominal;
                }
            }
        }

        try {
            $updated = $this->payroll->recalculate($entry, $overrides);
        } catch (\InvalidArgumentException $e) {
            return back()->with('error', $e->getMessage());
        }
        AuditService::log('updated', 'payroll_entry', $entry->id, $before, $updated->toArray(), "Slip payroll diperbarui: {$entry->person_name}");

        return back()->with('success', 'Slip payroll diperbarui dan dihitung ulang.');
    }

    public function transitionEntry(Request $request, PayrollEntry $entry)
    {
        $data = $request->validate(['to' => ['required', 'in:Draft,Dihitung,Disetujui,Dibayar,draft']]);
        $to = $data['to'] === 'draft' ? 'Draft' : $data['to'];
        if ($to === 'Dibayar') {
            Gate::authorize('finance.manage');
        } else {
            Gate::authorize('hr.payroll');
        }

        $before = $entry->only(['status', 'paid_at']);
        try {
            $updated = $this->payroll->transitionEntry($entry, $to);
        } catch (\InvalidArgumentException $e) {
            return back()->with('error', $e->getMessage());
        }
        if ($to === 'Dibayar' && ! $updated->slip_received_at) {
            // Tanda terima slip diisi manual di modal slip (bukan otomatis).
        }
        AuditService::log('updated', 'payroll_entry', $entry->id, $before, ['status' => $updated->status], "Status slip {$entry->person_name}: {$updated->status}");

        return back()->with('success', "Status slip {$entry->person_name} menjadi {$updated->status}.");
    }

    public function bulkTransition(Request $request)
    {
        $data = $request->validate([
            'ids' => ['required', 'array', 'min:1'],
            'ids.*' => ['exists:payroll_entries,id'],
            'to' => ['required', 'in:Draft,Dihitung,Disetujui,Dibayar'],
        ]);
        if ($data['to'] === 'Dibayar') {
            Gate::authorize('finance.manage');
        } else {
            Gate::authorize('hr.payroll');
        }

        $count = 0;
        $failed = [];
        foreach (PayrollEntry::whereIn('id', $data['ids'])->get() as $entry) {
            $before = $entry->status;
            try {
                $updated = $this->payroll->transitionEntry($entry, $data['to']);
                if ($updated->status !== $before) {
                    $count++;
                }
            } catch (\InvalidArgumentException $e) {
                $failed[] = $entry->person_name;
            }
        }
        AuditService::log('updated', 'payroll_period', (int) reset($data['ids']), null, $data, "Transisi massal payroll ke {$data['to']} ({$count} slip)");

        return back()->with($count > 0 ? 'success' : 'error', $count > 0
            ? "{$count} slip diproses ke status {$data['to']}."
            : 'Tidak ada slip yang dapat diproses ke status '.$data['to'].'.');
    }

    public function payEntry(Request $request, PayrollEntry $entry)
    {
        Gate::authorize('finance.manage');
        $data = $request->validate([
            'date' => ['required', 'date'],
            'method' => ['nullable', 'in:Transfer,Tunai,Giro'],
            'ref' => ['required', 'string', 'max:120'],
            'cash_account_id' => ['nullable', 'exists:cash_accounts,id'],
        ]);

        $before = $entry->only(['status', 'total']);
        try {
            $updated = $this->payroll->payEntry($entry, [
                'date' => $data['date'],
                'method' => $data['method'] ?? 'Transfer',
                'ref' => $data['ref'],
                'cash_account_id' => $data['cash_account_id'] ?? null,
            ], auth()->id());
        } catch (\InvalidArgumentException $e) {
            return back()->with('error', $e->getMessage());
        }
        AuditService::log('paid', 'payroll_entry', $entry->id, $before, [
            'status' => $updated->status,
            'paid_at' => $updated->paid_at?->toDateString(),
            'paid_method' => $updated->paid_method,
            'paid_ref' => $updated->paid_ref,
            'kasbon_pot' => $updated->kasbon_pot,
            'total' => $updated->total,
        ], "Bayar slip {$updated->type} {$updated->person_name} via {$updated->paid_method} {$updated->paid_ref}");

        return back()->with('success', "Slip {$entry->person_name} dibayar via {$data['method']} ({$data['ref']}).");
    }

    public function postPeriod(Request $request, PayrollPeriod $period)
    {
        Gate::authorize('finance.manage');
        if ($period->status === 'posted') {
            return back()->with('error', 'Periode payroll sudah diposting.');
        }
        if ($period->entries()->count() === 0) {
            return back()->with('error', 'Belum ada slip payroll pada periode ini.');
        }

        try {
            $this->payroll->post($period, '1003');
        } catch (\InvalidArgumentException $e) {
            return back()->with('error', $e->getMessage());
        }
        AuditService::log('posted', 'payroll_period', $period->id, ['status' => 'draft'], ['status' => 'posted'], "Posting payroll {$period->year_month} ke jurnal & kas");

        return back()->with('success', "Payroll {$period->year_month} diposting ke jurnal dan kas.");
    }

    public function deleteEntry(PayrollEntry $entry)
    {
        Gate::authorize('hr.payroll');
        if (! in_array($entry->status, ['draft', 'Draft', 'Dihitung'], true)) {
            return back()->with('error', 'Hanya slip Draft atau Dihitung yang dapat dihapus.');
        }
        $restored = (float) $entry->kasbon_pot > 0 ? $this->payroll->restoreAdvances($entry) : 0.0;
        AuditService::log('deleted', 'payroll_entry', $entry->id, $entry->toArray(), null, "Slip payroll dihapus: {$entry->person_name}");
        $entry->delete();

        return back()->with('success', 'Slip payroll dihapus.'.($restored > 0 ? ' Sisa kasbon dikembalikan Rp '.number_format($restored, 0, ',', '.').'.' : ''));
    }

    public function storeAdvance(Request $request)
    {
        Gate::authorize('hr.payroll');
        $data = $request->validate([
            'employee_type' => ['required', 'in:abk,karyawan'],
            'employee_id' => ['required', 'integer'],
            'date' => ['required', 'date'],
            'amount' => ['required', 'numeric', 'min:1'],
            'installment' => ['required', 'numeric', 'min:1', 'lte:amount'],
            'notes' => ['nullable', 'string', 'max:255'],
        ]);
        $exists = $data['employee_type'] === 'abk'
            ? Crew::whereKey($data['employee_id'])->exists()
            : OfficeEmployee::whereKey($data['employee_id'])->exists();
        abort_unless($exists, 422, 'Pekerja tidak ditemukan.');

        $advance = EmployeeAdvance::create([...$data, 'remaining' => $data['amount'], 'history' => []]);
        AuditService::log('created', 'employee_advance', $advance->id, null, $data, 'Kasbon karyawan dicatat');

        return back()->with('success', 'Kasbon berhasil dicatat.');
    }

    public function deleteAdvance(EmployeeAdvance $advance)
    {
        Gate::authorize('hr.payroll');
        if ((float) $advance->remaining < (float) $advance->amount && ! empty($advance->history)) {
            AuditService::log('deleted', 'employee_advance', $advance->id, $advance->toArray(), null, 'Kasbon dengan riwayat cicilan dihapus');
        } else {
            AuditService::log('deleted', 'employee_advance', $advance->id, $advance->toArray(), null, 'Kasbon dihapus');
        }
        $advance->delete();

        return back()->with('success', 'Kasbon dihapus.');
    }

    public function markSlipReceived(Request $request, PayrollEntry $entry)
    {
        Gate::authorize('hr.payroll');
        $data = $request->validate([
            'received' => ['required', 'boolean'],
            'date' => ['nullable', 'required_if:received,true', 'date'],
        ]);
        $entry->update(['slip_received_at' => $data['received'] ? $data['date'] : null]);
        AuditService::log('updated', 'payroll_entry', $entry->id, ['slip_received_at' => null], ['slip_received_at' => $entry->slip_received_at?->toDateString()], "Tanda terima slip {$entry->person_name}");

        return back()->with('success', $data['received']
            ? "Tanda terima slip {$entry->person_name} dicatat."
            : "Tanda terima slip {$entry->person_name} dibatalkan.");
    }

    public function updateSettings(Request $request)
    {
        Gate::authorize('hr.payroll');
        $data = $request->validate([
            'config' => ['required', 'array'],
            ...collect(array_keys(\App\Services\PayrollService::SETTING_MAP))
                ->mapWithKeys(fn ($k) => [$k => ['nullable', 'numeric', 'min:0']])->all(),
            'config.*' => ['nullable', 'numeric', 'min:0'],
        ]);
        $input = $data['config'] ?? [];
        // Terima key internal maupun key Setting.
        foreach (\App\Services\PayrollService::SETTING_MAP as $settingKey => $internal) {
            if (array_key_exists($internal, $data)) {
                $input[$internal] = $data[$internal];
            } elseif (array_key_exists($settingKey, $data)) {
                $input[$internal] = $data[$settingKey];
            }
        }
        $before = $this->payroll->config();
        $after = $this->payroll->saveConfig($input);
        AuditService::log('updated', 'payroll_settings', 0, $before, $after, 'Pengaturan perhitungan payroll diperbarui');

        return back()->with('success', 'Pengaturan perhitungan payroll disimpan.');
    }

    public function export(Request $request): StreamedResponse
    {
        Gate::authorize('hr.payroll');
        $month = $request->string('month')->toString() ?: now()->format('Y-m');
        $period = PayrollPeriod::where('year_month', $month)->first();
        $jenis = $request->string('jenis')->toString() ?: 'rekap';
        $entries = $period
            ? PayrollEntry::where('period_id', $period->id)->orderBy('type')->orderBy('person_name')->get()
            : collect();
        $people = $this->payroll->activePeople()->keyBy(fn ($p) => $p['type'].':'.$p['id']);

        $filename = match ($jenis) {
            'pph' => "Laporan_PPh21_Payroll_{$month}.csv",
            'bpjs' => "Beban_BPJS_Perusahaan_{$month}.csv",
            'thr-bonus' => "THR_Bonus_{$month}.csv",
            default => "Rekap_Payroll_{$month}.csv",
        };

        return response()->streamDownload(function () use ($entries, $people, $jenis) {
            $out = fopen('php://output', 'w');
            fwrite($out, "\xEF\xBB\xBF");

            if ($jenis === 'pph') {
                fputcsv($out, ['ID', 'Karyawan', 'Tipe', 'Penghasilan Bruto', 'PPh 21 (ditanggung perusahaan)', 'Status']);
                $total = 0.0;
                foreach ($entries as $e) {
                    $gross = $e->isGaji()
                        ? (float) $e->bruto
                        : (float) $e->total + ($e->pph_gross_up ? 0 : (float) $e->pph21);
                    $total += (float) $e->pph21;
                    fputcsv($out, [$e->id, $e->person_name, $e->type ?? 'Gaji', $gross, (float) $e->pph21, $e->status]);
                }
                fputcsv($out, ['', 'Total', '', '', $total, '']);
            } elseif ($jenis === 'bpjs') {
                fputcsv($out, ['ID', 'Karyawan', 'Upah Dasar', 'BPJS Kes Perusahaan', 'BPJS TK Perusahaan', 'Total Beban Perusahaan', 'BPJS Kes Karyawan', 'BPJS TK Karyawan', 'Total Iuran Disetor']);
                $totals = array_fill(0, 7, 0.0);
                foreach ($entries->where('type', 'Gaji') as $e) {
                    $kesPer = (float) $e->bpjs_kes_per;
                    $tkPer = (float) $e->bpjs_tk_per;
                    $kesKar = (float) $e->bpjs_kes_kar;
                    $tkKar = (float) $e->bpjs_tk_kar;
                    $row = [(float) $e->gaji_pokok, $kesPer, $tkPer, $kesPer + $tkPer, $kesKar, $tkKar, $kesPer + $tkPer + $kesKar + $tkKar];
                    foreach ($row as $i => $v) {
                        $totals[$i] += $v;
                    }
                    fputcsv($out, [$e->id, $e->person_name, ...$row]);
                }
                fputcsv($out, ['', 'Total', ...$totals]);
            } elseif ($jenis === 'thr-bonus') {
                fputcsv($out, ['ID', 'Karyawan', 'Periode', 'Tipe', 'Nominal', 'PPh 21', 'Keterangan', 'Status']);
                foreach ($entries->whereIn('type', ['THR', 'Bonus']) as $e) {
                    $note = $e->type === 'THR'
                        ? 'Basis '.number_format((float) $e->thr_base, 0, ',', '.').' × '.($e->masa_bulan ?? 0).'/12'
                        : ($e->bonus_note ?? '');
                    fputcsv($out, [$e->id, $e->person_name, $month, $e->type, (float) $e->total, (float) $e->pph21, $note, $e->status]);
                }
            } else {
                fputcsv($out, ['ID', 'Karyawan', 'Tipe', 'Kategori', 'Status Kerja', 'Gaji Pokok', 'Tunjangan', 'Lembur', 'Kasbon', 'Potongan Manual', 'PPh21', 'BPJS Kes (Kar)', 'BPJS TK (Kar)', 'BPJS Kes (Per)', 'BPJS TK (Per)', 'Net', 'Status']);
                foreach ($entries as $e) {
                    $person = $people->get($e->person_type.':'.($e->person_type === 'abk' ? $e->crew_id : $e->employee_id));
                    fputcsv($out, [
                        $e->id, $e->person_name, $e->type ?? 'Gaji',
                        $e->person_type === 'abk' ? 'ABK / Awak Kapal' : 'Karyawan Kantor',
                        $person['employment_type'] ?? '-',
                        (float) $e->gaji_pokok, (float) $e->tunjangan, (float) $e->overtime_pay,
                        (float) $e->kasbon_pot, (float) $e->deductions_manual, (float) $e->pph21,
                        (float) $e->bpjs_kes_kar, (float) $e->bpjs_tk_kar,
                        (float) $e->bpjs_kes_per, (float) $e->bpjs_tk_per,
                        (float) $e->total, $e->status,
                    ]);
                }
            }
            fclose($out);
        }, $filename, ['Content-Type' => 'text/csv; charset=UTF-8']);
    }

    public function slip(Request $request, PayrollEntry $entry)
    {
        Gate::authorize('hr.payroll');
        $entry->loadMissing('period');
        $person = $entry->employee();
        $company = \App\Models\Company::first();
        $config = $this->payroll->config();

        $pdf = Pdf::loadView('pdf.payroll-slip', [
            'entry' => $entry,
            'person' => $person,
            'company' => $company,
            'config' => $config,
        ])->setPaper('a5', 'portrait');

        return $pdf->stream("slip-{$entry->id}.pdf");
    }

    /** @return array<string, string> */
    private function peopleNameMap(): array
    {
        $map = [];
        foreach (Crew::withTrashed()->get(['id', 'name']) as $c) {
            $map['abk:'.$c->id] = $c->name;
        }
        foreach (OfficeEmployee::withTrashed()->get(['id', 'name']) as $e) {
            $map['karyawan:'.$e->id] = $e->name;
        }

        return $map;
    }
}
