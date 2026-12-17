<?php

namespace App\Services;

use App\Models\Attendance;
use App\Models\CashAccount;
use App\Models\CashTransaction;
use App\Models\Crew;
use App\Models\EmployeeAdvance;
use App\Models\LeaveRequest;
use App\Models\OfficeEmployee;
use App\Models\PayrollEntry;
use App\Models\PayrollPeriod;
use App\Models\Setting;
use App\Models\WithholdingTax;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use InvalidArgumentException;

/**
 * Payroll Teratai Sejahtera Line - mengikuti alur, komponen, dan rumus Galangan SB.
 *
 * - Tipe slip: Gaji, THR, Bonus.
 * - Gaji: pokok + tunjangan + upah lembur (absensi Hadir & lembur disetujui),
 *   potongan hari tidak dibayar (cuti Unpaid), BPJS Kesehatan (1% karyawan / 4% perusahaan)
 *   & BPJS TK (3% karyawan / 6.24% perusahaan), PPh 21 progresif disetahunkan
 *   (PTKP TK/0 54 jt, K/0 58,5 jt, tanggungan 4,5 jt maks 3) gross-up.
 * - Pekerja harian: PPh 21 harian 5% x (upah harian - 450.000) x hari hadir (gross-up).
 * - THR: (pokok + tunjangan) x masa kerja (bulan, maks 12) / 12, PPh gross-up.
 * - Bonus: nominal manual, PPh gross-up.
 * - Kasbon: dicicil saat pembayaran slip (FIFO per kasbon), riwayat per slip.
 * - Alur status: Draft -> Dihitung -> Disetujui -> Dibayar (pembayaran oleh Finance).
 */
class PayrollService
{
    public const DEFAULTS = [
        'pph21_t1_rate' => 5.0,
        'pph21_t1_max' => 60_000_000.0,
        'pph21_t2_rate' => 15.0,
        'pph21_t2_max' => 250_000_000.0,
        'pph21_t3_rate' => 25.0,
        'pph21_t3_max' => 500_000_000.0,
        'pph21_t4_rate' => 30.0,
        'ptkp_tk0' => 54_000_000.0,
        'ptkp_k0' => 58_500_000.0,
        'ptkp_tanggungan' => 4_500_000.0,
        'bpjs_kes_kar' => 1.0,
        'bpjs_kes_per' => 4.0,
        'bpjs_tk_kar' => 3.0,
        'bpjs_tk_per' => 6.24,
        'overtime_div' => 173.0,
    ];

    /** Mapping key Setting (gaya Galangan SB) => key internal. */
    public const SETTING_MAP = [
        'PPH21_T1_RATE' => 'pph21_t1_rate',
        'PPH21_T1_MAX' => 'pph21_t1_max',
        'PPH21_T2_RATE' => 'pph21_t2_rate',
        'PPH21_T2_MAX' => 'pph21_t2_max',
        'PPH21_T3_RATE' => 'pph21_t3_rate',
        'PPH21_T3_MAX' => 'pph21_t3_max',
        'PPH21_T4_RATE' => 'pph21_t4_rate',
        'PTKP_TK0' => 'ptkp_tk0',
        'PTKP_K0' => 'ptkp_k0',
        'PTKP_TANGGUNGAN' => 'ptkp_tanggungan',
        'BPJS_KES_KAR' => 'bpjs_kes_kar',
        'BPJS_KES_PER' => 'bpjs_kes_per',
        'BPJS_TK_KAR' => 'bpjs_tk_kar',
        'BPJS_TK_PER' => 'bpjs_tk_per',
        'OVERTIME_DIV' => 'overtime_div',
    ];

    public const SHIFT_START = ['Pagi' => '08:00', 'Siang' => '14:00', 'Malam' => '20:00'];

    public const STATUS_FLOW = [
        'Draft' => 'Dihitung',
        'Dihitung' => 'Disetujui',
        'Disetujui' => 'Dibayar',
    ];

    public const STATUS_LABELS = ['Draft', 'Dihitung', 'Disetujui', 'Dibayar'];

    /** @return array<string, float> */
    public function config(): array
    {
        $values = self::DEFAULTS;

        try {
            if (\Illuminate\Support\Facades\Schema::hasTable('settings')) {
                // Format lama (JSON payroll_config) tetap didukung.
                $legacy = Setting::where('key', 'payroll_config')->value('value');
                $legacyArr = is_string($legacy) ? (json_decode($legacy, true) ?: []) : [];
                if (is_array($legacyArr)) {
                    foreach ($legacyArr as $key => $value) {
                        if (array_key_exists($key, $values) && is_numeric($value)) {
                            $values[$key] = (float) $value;
                        }
                    }
                }

                $stored = Setting::whereIn('key', array_keys(self::SETTING_MAP))->pluck('value', 'key');
                foreach (self::SETTING_MAP as $settingKey => $internal) {
                    if ($stored->has($settingKey) && is_numeric($stored->get($settingKey))) {
                        $values[$internal] = (float) $stored->get($settingKey);
                    }
                }
            }
        } catch (\Throwable) {
            // Tabel settings belum ada (mis. test tanpa migrasi) - pakai default.
        }

        return $values;
    }

    /** Simpan konfigurasi perhitungan payroll ke tabel settings (key gaya Galangan SB). */
    public function saveConfig(array $input): array
    {
        $saved = [];
        foreach (self::SETTING_MAP as $settingKey => $internal) {
            if (! array_key_exists($internal, $input)) {
                continue;
            }
            $value = (float) $input[$internal];
            if ($value < 0) {
                throw new InvalidArgumentException("Nilai {$settingKey} tidak boleh negatif.");
            }
            Setting::updateOrCreate(
                ['key' => $settingKey],
                ['value' => (string) $value, 'group' => 'payroll'],
            );
            $saved[$internal] = $value;
        }

        return $this->config();
    }

    /** @return array<int, array{label: string, amount: float}> */
    public function normaliseAllowances(mixed $allowances): array
    {
        if (is_array($allowances)) {
            return collect($allowances)
                ->map(function ($item) {
                    if (is_array($item)) {
                        return [
                            'label' => trim((string) ($item['label'] ?? 'Tunjangan')) ?: 'Tunjangan',
                            'amount' => (float) ($item['amount'] ?? 0),
                        ];
                    }

                    return ['label' => 'Tunjangan', 'amount' => (float) $item];
                })
                ->filter(fn ($item) => $item['amount'] > 0 || trim($item['label']) !== '')
                ->values()
                ->all();
        }

        $amount = (float) $allowances;

        return $amount > 0 ? [['label' => 'Tunjangan', 'amount' => $amount]] : [];
    }

    public function allowanceTotal(mixed $allowances): float
    {
        return (float) array_sum(array_column($this->normaliseAllowances($allowances), 'amount'));
    }

    private function ptkpAnnual(string $status, int $dependents, ?array $cfg = null): float
    {
        $cfg ??= $this->config();
        $base = str_starts_with(strtoupper(trim($status)), 'K/')
            ? $cfg['ptkp_k0']
            : $cfg['ptkp_tk0'];

        return $base + min(3, max(0, $dependents)) * $cfg['ptkp_tanggungan'];
    }

    /** PPh 21 tahunan progresif UU HPP dari penghasilan bruto tahunan. */
    public function annualTax(float $annualGross, string $ptkpStatus = 'TK/0', int $dependents = 0, ?array $cfg = null): float
    {
        $cfg ??= $this->config();
        $taxable = max(0, $annualGross - $this->ptkpAnnual($ptkpStatus, $dependents, $cfg));
        if ($taxable <= 0) {
            return 0.0;
        }

        $brackets = [
            [$cfg['pph21_t1_max'], $cfg['pph21_t1_rate']],
            [$cfg['pph21_t2_max'], $cfg['pph21_t2_rate']],
            [$cfg['pph21_t3_max'], $cfg['pph21_t3_rate']],
            [INF, $cfg['pph21_t4_rate']],
        ];

        $remaining = $taxable;
        $previous = 0.0;
        $tax = 0.0;
        foreach ($brackets as [$limit, $rate]) {
            if ($remaining <= 0) {
                break;
            }
            $slice = min($remaining, $limit - $previous);
            if ($slice > 0) {
                $tax += ($rate / 100) * $slice;
            }
            $remaining -= $slice;
            $previous = $limit;
        }

        return $tax;
    }

    /** PPh 21 bulanan (disetahunkan, tanpa pengurang biaya jabatan) - sama dengan Galangan SB. */
    public function pph21Monthly(float $monthlyGross, string $ptkpStatus = 'TK/0', int $dependents = 0, ?array $cfg = null): float
    {
        $cfg ??= $this->config();

        return (float) round($this->annualTax(max(0, $monthlyGross) * 12, $ptkpStatus, $dependents, $cfg) / 12);
    }

    /** Iterasi gross-up: PPh = f(gross + PPh). */
    private function iterateGrossUp(callable $fn): float
    {
        $value = 0.0;
        for ($i = 0; $i < 50; $i++) {
            $next = (float) $fn($value);
            if (abs($next - $value) < 1) {
                return $next;
            }
            $value = $next;
        }

        return (float) round($value);
    }

    /** PPh 21 gross-up bulanan. */
    public function pph21GrossUp(float $gross, string $ptkpStatus = 'TK/0', int $dependents = 0, ?array $cfg = null): float
    {
        $cfg ??= $this->config();

        return $this->iterateGrossUp(
            fn (float $t) => $this->pph21Monthly($gross + $t, $ptkpStatus, $dependents, $cfg)
        );
    }

    /** PPh 21 harian (tipe Harian): 5% x kelebihan upah harian di atas Rp 450.000 x hari hadir. */
    public function dailyTax(float $dailyGross, float $hadirDays): float
    {
        $days = max(0, $hadirDays);

        return $days <= 0 ? 0.0 : (float) round(0.05 * max(0, $dailyGross - 450_000) * $days);
    }

    public function pph21DailyGrossUp(float $basic, float $hadirDays): float
    {
        if ($hadirDays <= 0 || $basic <= 0) {
            return 0.0;
        }

        return $this->iterateGrossUp(
            fn (float $t) => $this->dailyTax($basic + ($t / $hadirDays), $hadirDays)
        );
    }

    /**
     * PPh 21 atas penghasilan tidak teratur (THR / Bonus), gross-up.
     * Mengikuti Xe di Galangan SB: selisih PPh tahunan setelah ditambah penghasilan,
     * atau 5% flat untuk pekerja Harian.
     */
    public function irregularTax(float $baseMonthlyGross, float $amount, string $ptkpStatus = 'TK/0', int $dependents = 0, string $wageType = 'Bulanan', ?array $cfg = null): float
    {
        $cfg ??= $this->config();
        $amount = max(0, $amount);
        if ($amount <= 0) {
            return 0.0;
        }
        if (strcasecmp($wageType, 'Harian') === 0) {
            return $this->iterateGrossUp(fn (float $t) => round(0.05 * ($amount + $t)));
        }

        return $this->iterateGrossUp(function (float $t) use ($baseMonthlyGross, $amount, $ptkpStatus, $dependents, $cfg) {
            $baseAnnual = $baseMonthlyGross * 12;
            $with = $baseAnnual + $amount + $t;

            return max(0, round(
                $this->annualTax($with, $ptkpStatus, $dependents, $cfg)
                - $this->annualTax($baseAnnual, $ptkpStatus, $dependents, $cfg)
            ));
        });
    }

    /** Upah lembur: 1,5x (2 jam pertama), 2x (jam ke-3 s/d 4), 3x (jam ke-5 dst), upah sejam = pokok/173. */
    public function overtimePay(float $basic, iterable $attendanceRows, ?float $divisor = null): float
    {
        $divisor = $divisor ?: ($this->config()['overtime_div'] ?? 173.0);
        if ($basic <= 0 || $divisor <= 0) {
            return 0.0;
        }
        $hourly = $basic / $divisor;
        $total = 0.0;
        foreach ($attendanceRows as $row) {
            $hours = (float) (is_array($row) ? ($row['overtime'] ?? 0) : $row->overtime);
            if ($hours <= 0) {
                continue;
            }
            if (is_object($row) && $row->ot_status && $row->ot_status !== 'Disetujui') {
                continue;
            }
            $total += $hourly * (
                min($hours, 2) * 1.5
                + min(max($hours - 2, 0), 2) * 2
                + max($hours - 4, 0) * 3
            );
        }

        return (float) round($total);
    }

    /** Alias kompatibilitas. */
    public function pph21(float $brutoBulanan, float $bpjsBulanan = 0): float
    {
        return $this->pph21Monthly($brutoBulanan);
    }

    /**
     * Hitung komponen satu slip Gaji.
     *
     * @return array<string, mixed>
     */
    public function calculate(
        string $employeeType,
        string $name,
        float $basic,
        mixed $allowances,
        float $overtimePay,
        float $manualDeduction = 0,
        float $kasbonPot = 0,
        float $unpaidPot = 0,
        string $ptkpStatus = 'TK/0',
        int $dependents = 0,
        string $wageType = 'Bulanan',
        int $hadirDays = 0,
    ): array {
        $cfg = $this->config();
        $allowanceItems = $this->normaliseAllowances($allowances);
        $allowanceTotal = (float) array_sum(array_column($allowanceItems, 'amount'));
        $gross = $basic + $allowanceTotal + $overtimePay;

        $pph = strcasecmp($wageType, 'Harian') === 0
            ? $this->pph21DailyGrossUp($basic, $hadirDays)
            : $this->pph21GrossUp(max(0, $gross), $ptkpStatus, $dependents, $cfg);

        $bpjsKesKar = round($basic * ($cfg['bpjs_kes_kar'] / 100));
        $bpjsKesPer = round($basic * ($cfg['bpjs_kes_per'] / 100));
        $bpjsTkKar = round($basic * ($cfg['bpjs_tk_kar'] / 100));
        $bpjsTkPer = round($basic * ($cfg['bpjs_tk_per'] / 100));
        $deductions = $manualDeduction + $kasbonPot + $unpaidPot;
        $bpjsEmployee = $bpjsKesKar + $bpjsTkKar;
        $net = $gross - $deductions - $bpjsEmployee;

        return [
            'allowances_json' => $allowanceItems,
            'allowance_total' => $allowanceTotal,
            'bruto' => $gross,
            'pph21' => $pph,
            'deductions_manual' => $manualDeduction,
            'kasbon_pot' => $kasbonPot,
            'unpaid_pot' => $unpaidPot,
            'deductions' => $deductions,
            'bpjs_kes_kar' => $bpjsKesKar,
            'bpjs_kes_per' => $bpjsKesPer,
            'bpjs_tk_kar' => $bpjsTkKar,
            'bpjs_tk_per' => $bpjsTkPer,
            'bpjs_employee' => $bpjsEmployee,
            'bpjs_perusahaan' => $bpjsKesPer + $bpjsTkPer,
            'net' => $net,
        ];
    }

    public function monthsBetween(?string $join, string $period): int
    {
        if (! $join || ! preg_match('/^(\d{4})-(\d{2})/', $join, $j)) {
            return 12;
        }
        if (! preg_match('/^(\d{4})-(\d{2})/', $period, $p)) {
            return 0;
        }
        $months = ((int) $p[1] * 12 + (int) $p[2]) - ((int) $j[1] * 12 + (int) $j[2]) + 1;

        return max(0, $months);
    }

    /** @return Collection<int, array<string, mixed>> */
    public function activePeople(): Collection
    {
        $crew = Crew::where('status', 'aktif')->orderBy('name')->get()->map(fn (Crew $c) => [
            'type' => 'abk',
            'id' => $c->id,
            'name' => $c->name,
            'category' => 'ABK / Awak Kapal',
            'role' => $c->rank,
            'employment_type' => $c->employment_type ?? 'PKWT',
            'wage_type' => $c->wage_type ?? 'Bulanan',
            'basic' => (float) $c->base_salary,
            'allowances' => (float) ($c->allowances ?? 0),
            'ptkp_status' => $c->ptkp_status ?? 'TK/0',
            'dependents' => (int) ($c->dependents ?? 0),
            'join' => $c->joined_on?->toDateString(),
        ]);

        $employees = OfficeEmployee::where('status', 'aktif')->orderBy('name')->get()->map(fn (OfficeEmployee $e) => [
            'type' => 'karyawan',
            'id' => $e->id,
            'name' => $e->name,
            'category' => 'Karyawan Kantor',
            'role' => $e->position,
            'employment_type' => $e->employment_type ?? 'PKWTT',
            'wage_type' => $e->wage_type ?? 'Bulanan',
            'basic' => (float) $e->base_salary,
            'allowances' => (float) ($e->allowances ?? 0),
            'ptkp_status' => $e->ptkp_status ?? 'TK/0',
            'dependents' => (int) ($e->dependents ?? 0),
            'join' => $e->join_date?->toDateString(),
        ]);

        return $crew->concat($employees)->values();
    }

    public function findPerson(string $type, int $id): ?array
    {
        return $this->activePeople()->first(fn ($p) => $p['type'] === $type && (int) $p['id'] === $id);
    }

    /** Generate slip Gaji atau THR untuk seluruh pekerja aktif yang belum punya slip tipe tsb di periode. */
    public function generate(PayrollPeriod $period, string $type = 'Gaji'): int
    {
        $month = $period->year_month;
        $count = 0;

        DB::transaction(function () use ($period, $month, $type, &$count) {
            foreach ($this->activePeople() as $person) {
                $existing = PayrollEntry::where('period_id', $period->id)
                    ->where('type', $type)
                    ->where('person_type', $person['type'])
                    ->when($person['type'] === 'abk',
                        fn ($q) => $q->where('crew_id', $person['id']),
                        fn ($q) => $q->where('employee_id', $person['id']))
                    ->first();

                if ($existing) {
                    continue;
                }

                if ($type === 'THR') {
                    $allowItems = $this->normaliseAllowances($person['allowances']);
                    $allowTotal = $this->allowanceTotal($allowItems);
                    $base = $person['basic'] + $allowTotal;
                    $months = min(12, $this->monthsBetween($person['join'] ?? null, $month));
                    $amount = (float) round($base * $months / 12);
                    $pph = $this->irregularTax($base, $amount, $person['ptkp_status'], $person['dependents'], $person['wage_type']);
                    $payload = [
                        'period_id' => $period->id,
                        'type' => 'THR',
                        'person_type' => $person['type'],
                        'crew_id' => $person['type'] === 'abk' ? $person['id'] : null,
                        'employee_id' => $person['type'] === 'karyawan' ? $person['id'] : null,
                        'person_name' => $person['name'],
                        'wage_type' => $person['wage_type'],
                        'gaji_pokok' => 0,
                        'tunjangan' => 0,
                        'allowances_json' => [],
                        'borongan_insentif' => 0,
                        'overtime_pay' => 0,
                        'overtime_hours' => 0,
                        'hadir_days' => 0,
                        'unpaid_days' => 0,
                        'unpaid_pot' => 0,
                        'kasbon_pot' => 0,
                        'deductions_manual' => 0,
                        'potongan_lain' => 0,
                        'bpjs' => 0,
                        'bpjs_kes_kar' => 0,
                        'bpjs_kes_per' => 0,
                        'bpjs_tk_kar' => 0,
                        'bpjs_tk_per' => 0,
                        'pph21' => $pph,
                        'pph_gross_up' => true,
                        'bruto' => $amount,
                        'thr_base' => $base,
                        'masa_bulan' => $months,
                        'bonus_note' => "THR masa kerja {$months} bulan",
                        'total' => $amount,
                        'status' => 'Draft',
                    ];
                    PayrollEntry::create($payload);
                    $count++;

                    continue;
                }

                // Gaji
                $attendanceRows = Attendance::where('employee_type', $person['type'])
                    ->where('employee_id', $person['id'])
                    ->where('status', 'Hadir')
                    ->where('date', 'like', $month.'-%')
                    ->get();
                $overtimeRows = $attendanceRows->filter(fn ($a) => (float) $a->overtime > 0 && $a->ot_status === 'Disetujui');
                $overtimePay = $this->overtimePay($person['basic'], $overtimeRows);
                $hadirDays = $attendanceRows->count();

                $unpaidDays = (int) LeaveRequest::where('employee_type', $person['type'])
                    ->where('employee_id', $person['id'])
                    ->where('type', 'Unpaid')
                    ->whereIn('status', ['Disetujui', 'Disetujui Atasan'])
                    ->where('from_date', 'like', $month.'-%')
                    ->sum('days');
                $unpaidPot = ($person['basic'] > 0 && $unpaidDays > 0)
                    ? (float) round(($person['basic'] / 25) * $unpaidDays)
                    : 0.0;

                $allowances = $this->normaliseAllowances($person['allowances']);
                $calc = $this->calculate(
                    $person['type'],
                    $person['name'],
                    $person['basic'],
                    $allowances,
                    $overtimePay,
                    0,
                    0,
                    $unpaidPot,
                    $person['ptkp_status'],
                    $person['dependents'],
                    $person['wage_type'],
                    $hadirDays,
                );

                PayrollEntry::create([
                    'period_id' => $period->id,
                    'type' => 'Gaji',
                    'person_type' => $person['type'],
                    'crew_id' => $person['type'] === 'abk' ? $person['id'] : null,
                    'employee_id' => $person['type'] === 'karyawan' ? $person['id'] : null,
                    'person_name' => $person['name'],
                    'wage_type' => $person['wage_type'],
                    'gaji_pokok' => $person['basic'],
                    'tunjangan' => $calc['allowance_total'],
                    'allowances_json' => $calc['allowances_json'],
                    'borongan_insentif' => $overtimePay,
                    'overtime_pay' => $overtimePay,
                    'overtime_hours' => round((float) $overtimeRows->sum('overtime'), 2),
                    'hadir_days' => $hadirDays,
                    'unpaid_days' => $unpaidDays,
                    'unpaid_pot' => $calc['unpaid_pot'],
                    'kasbon_pot' => 0,
                    'deductions_manual' => 0,
                    'potongan_lain' => $calc['deductions'],
                    'bpjs' => $calc['bpjs_employee'],
                    'bpjs_kes_kar' => $calc['bpjs_kes_kar'],
                    'bpjs_kes_per' => $calc['bpjs_kes_per'],
                    'bpjs_tk_kar' => $calc['bpjs_tk_kar'],
                    'bpjs_tk_per' => $calc['bpjs_tk_per'],
                    'pph21' => $calc['pph21'],
                    'pph_gross_up' => true,
                    'bruto' => $calc['bruto'],
                    'total' => $calc['net'],
                    'status' => 'Draft',
                ]);
                $count++;
            }
        });

        return $count;
    }

    /** Catat slip Bonus manual. */
    public function createBonus(PayrollPeriod $period, array $person, float $amount, string $note = ''): PayrollEntry
    {
        if ($amount <= 0) {
            throw new InvalidArgumentException('Nominal bonus harus lebih dari 0.');
        }
        $base = $person['basic'] + $person['allowances'];
        $pph = $this->irregularTax($base, $amount, $person['ptkp_status'], $person['dependents'], $person['wage_type']);

        return PayrollEntry::create([
            'period_id' => $period->id,
            'type' => 'Bonus',
            'person_type' => $person['type'],
            'crew_id' => $person['type'] === 'abk' ? $person['id'] : null,
            'employee_id' => $person['type'] === 'karyawan' ? $person['id'] : null,
            'person_name' => $person['name'],
            'wage_type' => $person['wage_type'],
            'gaji_pokok' => 0,
            'tunjangan' => 0,
            'allowances_json' => [],
            'borongan_insentif' => 0,
            'overtime_pay' => 0,
            'overtime_hours' => 0,
            'hadir_days' => 0,
            'unpaid_days' => 0,
            'unpaid_pot' => 0,
            'kasbon_pot' => 0,
            'deductions_manual' => 0,
            'potongan_lain' => 0,
            'bpjs' => 0,
            'bpjs_kes_kar' => 0,
            'bpjs_kes_per' => 0,
            'bpjs_tk_kar' => 0,
            'bpjs_tk_per' => 0,
            'pph21' => $pph,
            'pph_gross_up' => true,
            'bruto' => $amount,
            'bonus_note' => trim($note) ?: 'Bonus',
            'total' => round($amount, 2),
            'status' => 'Draft',
        ]);
    }

    /** Hitung ulang slip Draft hasil edit komponen. */
    public function recalculate(PayrollEntry $entry, array $overrides = []): PayrollEntry
    {
        $entry->fill($overrides);
        $person = $entry->employee();
        $ptkp = $person?->ptkp_status ?? 'TK/0';
        $dependents = (int) ($person?->dependents ?? 0);
        $wageType = $entry->wage_type ?? ($person?->wage_type ?? 'Bulanan');

        if (! $entry->isGaji()) {
            $note = array_key_exists('bonus_note', $overrides) ? (string) $overrides['bonus_note'] : (string) ($entry->bonus_note ?? '');
            $base = (float) ($person?->base_salary ?? 0) + (float) ($person?->allowances ?? 0);

            if ($entry->type === 'Bonus') {
                $nominal = array_key_exists('total', $overrides) ? (float) $overrides['total'] : (float) $entry->total;
                if ($nominal <= 0) {
                    throw new InvalidArgumentException('Nominal bonus harus lebih dari 0.');
                }
                $pph = $this->irregularTax($base, $nominal, $ptkp, $dependents, $wageType);
                $entry->update([
                    'pph21' => $pph,
                    'pph_gross_up' => true,
                    'bruto' => $nominal,
                    'total' => $nominal,
                    'bonus_note' => trim($note) ?: 'Bonus',
                ]);
            } else {
                // THR: nominal tetap, hanya keterangan yang bisa dikoreksi.
                $entry->update([
                    'bonus_note' => trim($note) ?: $entry->bonus_note,
                ]);
            }

            return $entry->fresh();
        }

        $allowances = array_key_exists('allowances_json', $overrides)
            ? $overrides['allowances_json']
            : ($entry->allowances_json ?? []);

        $calc = $this->calculate(
            $entry->person_type,
            $entry->person_name,
            (float) $entry->gaji_pokok,
            $allowances,
            (float) ($entry->borongan_insentif ?? $entry->overtime_pay ?? 0),
            (float) ($entry->deductions_manual ?? 0),
            (float) ($entry->kasbon_pot ?? 0),
            (float) ($entry->unpaid_pot ?? 0),
            $ptkp,
            $dependents,
            $wageType,
            (int) ($entry->hadir_days ?? 0),
        );

        $entry->update([
            'allowances_json' => $calc['allowances_json'],
            'tunjangan' => $calc['allowance_total'],
            'overtime_pay' => (float) $entry->borongan_insentif,
            'potongan_lain' => $calc['deductions'],
            'bpjs' => $calc['bpjs_employee'],
            'bpjs_kes_kar' => $calc['bpjs_kes_kar'],
            'bpjs_kes_per' => $calc['bpjs_kes_per'],
            'bpjs_tk_kar' => $calc['bpjs_tk_kar'],
            'bpjs_tk_per' => $calc['bpjs_tk_per'],
            'pph21' => $calc['pph21'],
            'bruto' => $calc['bruto'],
            'total' => $calc['net'],
        ]);

        return $entry->fresh();
    }

    /** Transisi status alur: Draft -> Dihitung -> Disetujui -> Dibayar; Dihitung/Disetujui -> Draft. */
    public function transitionEntry(PayrollEntry $entry, string $to): PayrollEntry
    {
        $current = $entry->status === 'draft' ? 'Draft' : (string) $entry->status;
        $to = $to === 'draft' ? 'Draft' : $to;

        if (in_array($current, ['Dibayar', 'posted'], true)) {
            throw new InvalidArgumentException('Slip sudah dibayar dan tidak dapat diubah statusnya.');
        }

        if ($to === 'Draft' && in_array($current, ['Dihitung', 'Disetujui'], true)) {
            $entry->update(['status' => 'Draft']);
        } elseif (($current === 'Draft' && $to === 'Dihitung') || ($current === 'Dihitung' && $to === 'Disetujui')) {
            $entry->update(['status' => $to]);
        } elseif ($current === 'Disetujui' && $to === 'Dibayar') {
            $entry->update(['status' => 'Dibayar', 'paid_at' => now()->toDateString()]);
        } else {
            throw new InvalidArgumentException("Transisi {$current} → {$to} tidak diizinkan.");
        }

        return $entry->fresh();
    }

    /**
     * Proses pembayaran slip oleh Finance: settle kasbon FIFO, catat bukti bayar,
     * kurangi kas/bank, dan buat jurnal pembayaran slip.
     *
     * @param  array{date:string, method?:string, ref:string, cash_account_id?:int|null}  $data
     */
    public function payEntry(PayrollEntry $entry, array $data, ?int $userId = null): PayrollEntry
    {
        return DB::transaction(function () use ($entry, $data, $userId) {
            $entry = PayrollEntry::lockForUpdate()->findOrFail($entry->id);
            $current = $entry->status === 'draft' ? 'Draft' : (string) $entry->status;
            if ($current !== 'Disetujui') {
                throw new InvalidArgumentException('Hanya slip berstatus Disetujui yang dapat dibayar.');
            }

            $date = $data['date'];
            $method = $data['method'] ?? 'Transfer';
            $ref = trim((string) ($data['ref'] ?? ''));
            if ($ref === '') {
                throw new InvalidArgumentException('Nomor referensi pembayaran wajib diisi.');
            }

            $kasbonPot = (float) ($entry->kasbon_pot ?? 0);
            if ($entry->isGaji()) {
                [$kasbonPot, $settled] = $this->settleAdvances($entry, $date);
                if ($settled) {
                    $entry->kasbon_pot = $kasbonPot;
                }
                $manual = (float) ($entry->deductions_manual ?? 0);
                $unpaid = (float) ($entry->unpaid_pot ?? 0);
                $entry->potongan_lain = $manual + $unpaid + $kasbonPot;
                $entry->total = (float) $entry->bruto - (float) $entry->potongan_lain - (float) $entry->bpjs;
            }

            $entry->status = 'Dibayar';
            $entry->paid_at = $date;
            $entry->paid_method = $method;
            $entry->paid_ref = $ref;
            $entry->paid_by = $userId ?? auth()->id();

            $journal = $this->postEntryJournal($entry, $date, $method, $ref, $data['cash_account_id'] ?? null);
            $entry->journal_entry_id = $journal?->id;
            $entry->save();

            return $entry->fresh();
        });
    }

    /**
     * Settle cicilan kasbon FIFO saat pembayaran slip.
     *
     * @return array{0: float, 1: bool}
     */
    private function settleAdvances(PayrollEntry $entry, string $date): array
    {
        $query = EmployeeAdvance::where('employee_type', $entry->person_type)
            ->where('employee_id', $entry->person_type === 'abk' ? $entry->crew_id : $entry->employee_id)
            ->where('remaining', '>', 0)
            ->orderBy('date')->orderBy('id');

        if (EmployeeAdvance::where('employee_type', $entry->person_type)
            ->where('employee_id', $entry->person_type === 'abk' ? $entry->crew_id : $entry->employee_id)
            ->exists()) {
            $query->lockForUpdate();
        }

        $advances = $query->get();
        if ($advances->isEmpty()) {
            return [(float) ($entry->kasbon_pot ?? 0), false];
        }

        $period = $entry->period?->year_month ?? now()->format('Y-m');
        $total = 0.0;
        foreach ($advances as $advance) {
            $pot = min((float) $advance->installment, (float) $advance->remaining);
            if ($pot <= 0) {
                continue;
            }
            $history = is_array($advance->history) ? $advance->history : [];
            $history[] = [
                'slip' => (string) $entry->id,
                'period' => $period,
                'tanggal' => $date,
                'jumlah' => $pot,
            ];
            $advance->update([
                'remaining' => max(0, (float) $advance->remaining - $pot),
                'history' => $history,
            ]);
            $total += $pot;
        }

        return [$total, $total > 0];
    }

    /** Kembalikan sisa kasbon bila slip Draft dihapus / dikembalikan. */
    public function restoreAdvances(PayrollEntry $entry): float
    {
        $restored = 0.0;
        $advances = EmployeeAdvance::where('employee_type', $entry->person_type)
            ->where('employee_id', $entry->person_type === 'abk' ? $entry->crew_id : $entry->employee_id)
            ->get();

        foreach ($advances as $advance) {
            $history = is_array($advance->history) ? $advance->history : [];
            $keep = [];
            $refund = 0.0;
            foreach ($history as $h) {
                if ((string) ($h['slip'] ?? '') === (string) $entry->id) {
                    $refund += (float) ($h['jumlah'] ?? 0);
                } else {
                    $keep[] = $h;
                }
            }
            if ($refund > 0) {
                $advance->update([
                    'remaining' => min((float) $advance->amount, (float) $advance->remaining + $refund),
                    'history' => $keep,
                ]);
                $restored += $refund;
            }
        }

        return $restored;
    }

    /** Jurnal pembayaran satu slip (dipanggil dari payEntry). */
    private function postEntryJournal(PayrollEntry $entry, string $date, string $method, string $ref, ?int $cashAccountId = null): ?\App\Models\JournalEntry
    {
        $journal = app(JournalService::class);
        $cash = $this->resolveCashAccount($method, $cashAccountId);
        $cashCode = $cash?->account?->code ?? '1003';

        $pph = (float) $entry->pph21;
        $bpjsEmp = (float) ($entry->bpjs_kes_kar ?? 0) + (float) ($entry->bpjs_tk_kar ?? 0);
        $bpjsCompany = (float) ($entry->bpjs_kes_per ?? 0) + (float) ($entry->bpjs_tk_per ?? 0);
        $potongan = (float) ($entry->potongan_lain ?? 0);
        $net = max(0, (float) $entry->total);

        if ($entry->isGaji()) {
            $gross = (float) ($entry->bruto ?: ((float) $entry->gaji_pokok + (float) $entry->tunjangan + (float) $entry->overtime_pay));
            $debit = $gross + $pph + $bpjsCompany;
            $credit2100 = $bpjsEmp + $bpjsCompany + $potongan;

            $lines = [
                ['account' => '5200', 'debit' => $debit],
                ['account' => '2100', 'credit' => $credit2100],
            ];
            if ($pph > 0) {
                $lines[] = ['account' => '2101', 'credit' => $pph];
            }
            $lines[] = ['account' => $cashCode, 'credit' => $net];
        } else {
            $nominal = (float) ($entry->total ?? 0);
            $lines = [
                ['account' => '5200', 'debit' => $nominal + $pph],
            ];
            if ($pph > 0) {
                $lines[] = ['account' => '2101', 'credit' => $pph];
            }
            $lines[] = ['account' => $cashCode, 'credit' => $nominal];
        }

        $journalEntry = $journal->post(
            $lines,
            "Pembayaran {$entry->type} {$entry->person_name} ({$entry->period?->year_month}) via {$method} {$ref}",
            'payroll_entry',
            $entry->id,
            $date,
        );

        if ($cash) {
            $cash->decrement('balance', $net);
            CashTransaction::create([
                'cash_account_id' => $cash->id,
                'direction' => 'out',
                'amount' => $net,
                'gross_amount' => $net,
                'fee_amount' => 0,
                'date' => $date,
                'category' => 'gaji',
                'reference' => "PAYROLL-{$entry->id}",
                'journal_entry_id' => $journalEntry->id,
                'notes' => "Pembayaran {$entry->type} {$entry->person_name} {$entry->period?->year_month}",
                'created_by' => auth()->id(),
            ]);
        }

        if ($pph > 0) {
            WithholdingTax::updateOrCreate(
                ['ref_type' => 'payroll_entry', 'ref_id' => $entry->id, 'type' => 'pph21'],
                [
                    'period' => $entry->period?->year_month ?? substr($date, 0, 7),
                    'date' => $date,
                    'base_amount' => $entry->isGaji() ? (float) $entry->bruto : (float) $entry->total,
                    'rate' => (float) $entry->bruto > 0 ? round($pph / (float) $entry->bruto * 100, 3) : 0,
                    'tax_amount' => $pph,
                    'counterparty' => $entry->person_name,
                    'status' => 'tercatat',
                ],
            );
        }

        return $journalEntry;
    }

    private function resolveCashAccount(string $method, ?int $cashAccountId = null): ?CashAccount
    {
        if ($cashAccountId) {
            $chosen = CashAccount::find($cashAccountId);
            if ($chosen) {
                return $chosen;
            }
        }
        $type = strcasecmp($method, 'Tunai') === 0 || strcasecmp($method, 'cash') === 0 ? 'kas' : 'bank';

        return CashAccount::where('type', $type)->orderBy('id')->first()
            ?? CashAccount::orderBy('id')->first();
    }

    /**
     * Posting periode payroll (legacy, kompatibel): jurnal beban gaji + PPh 21 ditahan + kas berkurang.
     * Slip yang sudah dijurnal lewat payEntry tidak dijurnal ulang.
     */
    public function post(PayrollPeriod $period, string $cashAccountCode = '1003'): void
    {
        DB::transaction(function () use ($period, $cashAccountCode) {
            $entries = $period->entries()->whereNull('journal_entry_id')->get();

            if ($entries->isNotEmpty()) {
                $gross = (float) $entries->sum('bruto');
                if ($gross <= 0) {
                    $gross = (float) $entries->sum('gaji_pokok') + (float) $entries->sum('tunjangan') + (float) $entries->sum('borongan_insentif');
                }
                $bpjsKaryawan = (float) $entries->sum('bpjs');
                $bpjsPerusahaan = (float) $entries->sum('bpjs_kes_per') + (float) $entries->sum('bpjs_tk_per');
                $potongan = (float) $entries->sum('potongan_lain');
                $pph = (float) $entries->sum('pph21');
                $netto = (float) $entries->sum('total');

                $journal = app(JournalService::class)->post(
                    [
                        ['account' => '5200', 'debit' => $gross + $pph + $bpjsPerusahaan],
                        ['account' => '2100', 'credit' => $bpjsKaryawan + $bpjsPerusahaan + $potongan],
                        ['account' => '2101', 'credit' => $pph],
                        ['account' => $cashAccountCode, 'credit' => $netto],
                    ],
                    "Gaji & upah {$period->year_month} (payroll)",
                    'payroll',
                    $period->id,
                    now()->toDateString(),
                );

                $entries->each(fn (PayrollEntry $entry) => $entry->update(['journal_entry_id' => $journal->id]));

                if ($pph > 0) {
                    WithholdingTax::create([
                        'type' => 'pph21',
                        'period' => $period->year_month,
                        'date' => now()->toDateString(),
                        'base_amount' => $gross,
                        'rate' => $gross > 0 ? round($pph / $gross * 100, 2) : 0,
                        'tax_amount' => $pph,
                        'counterparty' => 'Karyawan & ABK - '.$period->year_month,
                        'ref_type' => 'payroll',
                        'ref_id' => $period->id,
                        'status' => 'tercatat',
                    ]);
                }
            }

            $period->update([
                'status' => 'posted',
                'posted_at' => now(),
                'posted_by' => auth()->id(),
            ]);
            $period->entries()->whereNull('paid_at')->update(['paid_at' => now()->toDateString()]);
            $period->entries()->update(['status' => 'posted']);
        });
    }
}
