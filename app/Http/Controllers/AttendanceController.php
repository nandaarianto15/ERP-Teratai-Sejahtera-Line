<?php

namespace App\Http\Controllers;

use App\Models\Attendance;
use App\Models\AttendanceDevice;
use App\Models\AttendanceDeviceCommand;
use App\Models\AttendanceDeviceLog;
use App\Models\AttendanceDeviceUser;
use App\Models\Crew;
use App\Models\OfficeEmployee;
use App\Models\Setting;
use App\Services\AttendanceDeviceService;
use App\Services\AuditService;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

class AttendanceController extends Controller
{
    public const SHIFTS = ['Pagi', 'Siang', 'Malam'];

    public const STATUSES = ['Hadir', 'Izin', 'Sakit', 'Cuti', 'Alpa'];

    public const SHIFT_START = ['Pagi' => '08:00', 'Siang' => '14:00', 'Malam' => '20:00'];

    public function index(Request $request): Response
    {
        Gate::authorize('menu.attendance');

        $dateInput = $request->string('date')->toString();
        $date = preg_match('/^\d{4}-\d{2}-\d{2}$/', $dateInput) ? $dateInput : now()->toDateString();
        $month = $request->string('month')->toString();
        if (! preg_match('/^\d{4}-\d{2}$/', $month)) {
            $month = substr($date, 0, 7);
        }
        $yearInput = $request->integer('year');
        $year = $yearInput >= 2000 && $yearInput <= 2100 ? $yearInput : (int) substr($month, 0, 4);
        $shift = $request->string('shift')->toString();
        if (! in_array($shift, self::SHIFTS, true)) {
            $shift = 'Pagi';
        }
        $employeeKey = $request->string('employee')->toString();

        // Matrix rekap bulanan memiliki filter bulan/tahun sendiri (mengikuti Galangan SB).
        $matrixMonthInput = $request->string('matrix_month')->toString();
        $matrixMonth = preg_match('/^\d{4}-\d{2}$/', $matrixMonthInput) ? $matrixMonthInput : $month;

        $workStart = $this->settingString('WORK_START', '08:00');
        $workEnd = $this->settingString('WORK_END', '17:00');
        $workHours = (float) $this->settingString('WORK_HOURS', '8');
        $maxDaily = (float) $this->settingString('OVERTIME_MAX_DAILY', '4');
        $maxWeekly = (float) $this->settingString('OVERTIME_MAX_WEEKLY', '18');

        $people = $this->people();
        $peopleMap = collect($people)->keyBy('key');
        $activePeople = collect($people)->where('status', 'aktif')->sortBy('name', SORT_NATURAL | SORT_FLAG_CASE)->values();

        $monthStart = $month.'-01';
        $monthEnd = Carbon::parse($monthStart)->endOfMonth()->toDateString();

        $allMonth = Attendance::whereDate('date', '>=', $monthStart)
            ->whereDate('date', '<=', $monthEnd)
            ->orderBy('date')->orderBy('shift')->orderBy('employee_type')->orderBy('employee_id')
            ->get();

        $records = $allMonth->map(fn (Attendance $a) => $this->mapRecord($a, $peopleMap))->values();

        $filteredRecords = $employeeKey
            ? $records->where('employee_key', $employeeKey)->values()
            : $records;

        // Rekap bulanan per pekerja aktif.
        $recap = $activePeople->map(function ($person) use ($allMonth, $workStart) {
            $rows = $allMonth->where('employee_type', $person['employee_type'])->where('employee_id', $person['employee_id']);
            $count = fn (string $status) => $rows->where('status', $status)->count();
            $hadir = $count('Hadir');
            $total = $rows->count();
            $late = $rows->filter(fn ($a) => $a->status === 'Hadir' && $this->isLate($a->check_in, $a->shift, $workStart))->count();
            $lateMinutes = $rows->sum(fn ($a) => $a->status === 'Hadir' ? $this->lateMinutes($a->check_in, $a->shift, $workStart) : 0);

            return [
                'key' => $person['key'],
                'name' => $person['name'],
                'category' => $person['category'],
                'employment_type' => $person['employment_type'],
                'role' => $person['role'],
                'hadir' => $hadir,
                'izin' => $count('Izin'),
                'sakit' => $count('Sakit'),
                'cuti' => $count('Cuti'),
                'alpa' => $count('Alpa'),
                'total' => $total,
                'rate' => $total > 0 ? round($hadir / $total * 100, 1) : 0,
                'late' => $late,
                'late_minutes' => $lateMinutes,
                'overtime' => (float) $rows->sum('overtime'),
                'overtime_total' => (float) $rows->sum('overtime'),
                'overtime_approved' => (float) $rows->where('ot_status', 'Disetujui')->sum('overtime'),
                'overtime_pending' => (float) $rows->where('ot_status', 'Menunggu')->sum('overtime'),
                'overtime_hours' => (float) $rows->sum('overtime'),
            ];
        });

        // Rekap matrix harian per bulan (H/I/S/C/A + jam lembur otomatis per minggu).
        $matrixRowsRaw = $matrixMonth === $month
            ? $allMonth
            : Attendance::whereDate('date', '>=', $matrixMonth.'-01')
                ->whereDate('date', '<=', Carbon::parse($matrixMonth.'-01')->endOfMonth()->toDateString())
                ->orderBy('date')->orderBy('shift')->get();
        $matrix = $this->buildMatrix($matrixMonth, $activePeople, $matrixRowsRaw, [
            'work_hours' => $workHours,
            'max_daily' => $maxDaily,
            'max_weekly' => $maxWeekly,
        ]);

        // Rekap tahunan per pekerja (12 bulan).
        $yearStart = $year.'-01-01';
        $yearEnd = $year.'-12-31';
        $yearRows = Attendance::whereDate('date', '>=', $yearStart)->whereDate('date', '<=', $yearEnd)->get();
        $availableYears = Attendance::query()->pluck('date')
            ->map(fn ($d) => (int) substr((string) $d, 0, 4))
            ->filter(fn ($y) => $y >= 2000 && $y <= 2100)
            ->push((int) now()->format('Y'))->unique()->sortDesc()->values()->all();
        $annualRecap = $activePeople->map(function ($person) use ($yearRows) {
            $rows = $yearRows->where('employee_type', $person['employee_type'])->where('employee_id', $person['employee_id']);
            $perMonth = [];
            for ($m = 1; $m <= 12; $m++) {
                $perMonth[] = $rows->filter(fn ($a) => (int) Carbon::parse($a->date)->format('n') === $m && $a->status === 'Hadir')->count();
            }
            $count = fn ($s) => $rows->where('status', $s)->count();

            return [
                'id' => $person['key'],
                'name' => $person['name'],
                'per_month' => $perMonth,
                'hadir' => $count('Hadir'),
                'other' => [$count('Izin'), $count('Sakit'), $count('Cuti'), $count('Alpa')],
                'any' => $rows->count() > 0,
            ];
        });

        // Tren 12 bulan terakhir.
        $trendStart = now()->startOfMonth()->subMonths(11);
        $trendRows = Attendance::whereDate('date', '>=', $trendStart->toDateString())->get();
        $trend = [];
        $monthShort = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Ags', 'Sep', 'Okt', 'Nov', 'Des'];
        for ($i = 0; $i < 12; $i++) {
            $cursor = $trendStart->copy()->addMonths($i);
            $ym = $cursor->format('Y-m');
            $rows = $trendRows->filter(fn ($a) => str_starts_with((string) Carbon::parse($a->date)->format('Y-m'), $ym));
            $hadir = $rows->where('status', 'Hadir')->count();
            $trend[] = [
                'month' => $ym,
                'label' => $monthShort[((int) $cursor->format('n')) - 1].' '.$cursor->format('Y'),
                'hadir' => $hadir,
                'total' => $rows->count(),
                'rate' => $rows->count() > 0 ? round($hadir / $rows->count() * 100, 1) : null,
            ];
        }

        // Rekap harian tanggal terpilih (semua shift, jam kerja khusus karyawan bila ada).
        $dailySource = Attendance::whereDate('date', $date)->orderBy('shift')->get();
        $dailyRows = $this->buildDailyRows($dailySource, $peopleMap, $workStart, $workEnd, $date);

        $today = now()->toDateString();
        $todayRows = Attendance::whereDate('date', $today)->get();
        $monthHadir = $records->where('status', 'Hadir')->count();
        $monthLate = $records->filter(fn ($r) => $r['status'] === 'Hadir' && $this->isLate($r['check_in'], $r['shift'], $workStart))->count();
        $deviceProps = $this->deviceIndexProps($request, $activePeople, $workStart);

        return Inertia::render('Attendance/Index', [
            ...$deviceProps,
            'month' => $month,
            'date' => $date,
            'shift' => $shift,
            'year' => $year,
            'employeeFilter' => $employeeKey,
            'employees' => $people,
            'activeEmployees' => $activePeople,
            'records' => $filteredRecords,
            'monthRecords' => $records,
            'dailyRows' => $dailyRows,
            'recap' => $recap->values(),
            'annualRecap' => $annualRecap->values(),
            'years' => $availableYears,
            'trend' => $trend,
            'matrixMonth' => $matrixMonth,
            'matrix' => $matrix,
            'matrixRules' => [
                'work_hours' => $workHours,
                'max_daily' => $maxDaily,
                'max_weekly' => $maxWeekly,
            ],
            'shifts' => self::SHIFTS,
            'statuses' => self::STATUSES,
            'workHours' => [
                'start' => $workStart,
                'end' => $workEnd,
                'work_hours' => $workHours,
                'max_daily' => $maxDaily,
                'max_weekly' => $maxWeekly,
            ],
            'stats' => [
                'today_present' => $todayRows->where('status', 'Hadir')->count(),
                'today_total' => $todayRows->count(),
                'active_people' => $activePeople->count() ?: collect($people)->where('status', 'aktif')->count(),
                'month_hadir' => $monthHadir,
                'month_late' => $monthLate,
                'month_records' => $records->count(),
                'month_rate' => $records->count() > 0 ? round($monthHadir / $records->count() * 100, 1) : 0,
                'overtime_pending' => $records->where('ot_status', 'Menunggu')->count(),
                'overtime_hours' => (float) $records->sum('overtime'),
                'overtime_approved_hours' => (float) $records->where('ot_status', 'Disetujui')->sum('overtime'),
            ],
            'today' => $today,
            'canManage' => Gate::allows('menu.attendance'),
            'canEditWorkHours' => Gate::allows('menu.attendance'),
            'initialView' => in_array($request->string('view')->toString(), ['rekap', 'log_mesin', 'mesin', 'users'], true)
                ? $request->string('view')->toString()
                : 'rekap',
        ]);
    }

    /**
     * Data untuk tab Log Absen Mesin, Detail Mesin, User Settings, dan banner impor/daftar alat.
     *
     * @return array<string, mixed>
     */
    private function deviceIndexProps(Request $request, $activePeople, string $workStart): array
    {
        $devices = AttendanceDevice::orderBy('device_id')->get();
        $employees = collect($this->people())->keyBy('key');

        $deviceUsers = AttendanceDeviceUser::orderBy('device_id')->orderBy('user_id')->get();
        $pendingMap = AttendanceDeviceLog::where('status', 'pending')
            ->selectRaw('device_id, user_id, COUNT(*) as total')->groupBy('device_id', 'user_id')->get()
            ->keyBy(fn ($r) => $r->device_id.'|'.$r->user_id);

        $mappedUsers = $deviceUsers->map(function (AttendanceDeviceUser $u) {
            $key = ($u->employee_type && $u->employee_id) ? $u->employee_type.':'.$u->employee_id : null;

            return [
                'id' => $u->id,
                'device_id' => $u->device_id,
                'user_id' => $u->user_id,
                'user_name' => $u->user_name,
                'employee_key' => $key,
                'employee_name' => null,
                'last_seen' => $u->last_seen?->toIso8601String(),
                'pending' => (int) ($pendingMap[$u->device_id.'|'.$u->user_id]->total ?? 0),
            ];
        });
        $nameByKey = $employees->map(fn ($p) => $p['name']);
        $mappedUsers = $mappedUsers->map(function ($u) use ($nameByKey) {
            if ($u['employee_key']) {
                $u['employee_name'] = $nameByKey[$u['employee_key']] ?? $u['employee_name'];
            }

            return $u;
        });

        $linkedByEmployee = $mappedUsers->whereNotNull('employee_key')->groupBy('employee_key');
        $deviceEmployees = $activePeople->map(function ($p) use ($linkedByEmployee) {
            $links = collect($linkedByEmployee->get($p['key'], []))->values();

            return [
                'key' => $p['key'],
                'name' => $p['name'],
                'nik' => $p['nik'] ?? null,
                'category' => $p['category'],
                'employment_type' => $p['employment_type'],
                'role' => $p['role'],
                'linked' => $links,
                'pending' => (int) $links->sum('pending'),
            ];
        })->values();
        $unlinkedDeviceUsers = $mappedUsers->whereNull('employee_key')->values();
        $unlinkedEmployeeCount = $deviceEmployees->filter(fn ($e) => count($e['linked']) === 0)->count();

        // Log mesin dengan filter rentang tanggal / status / mesin / pencarian.
        $logFrom = $request->string('log_from')->toString();
        $logTo = $request->string('log_to')->toString();
        $logFrom = preg_match('/^\d{4}-\d{2}-\d{2}$/', $logFrom) ? $logFrom : now()->subDays(6)->toDateString();
        $logTo = preg_match('/^\d{4}-\d{2}-\d{2}$/', $logTo) ? $logTo : now()->toDateString();
        $logStatus = $request->string('log_status')->toString();
        $logDevice = $request->string('log_device')->toString();
        $logQ = trim($request->string('log_q')->toString());
        $logLimit = max(20, min(1000, $request->integer('log_limit') ?: 100));

        $baseLogs = AttendanceDeviceLog::query()
            ->whereDate('scan_at', '>=', $logFrom)
            ->whereDate('scan_at', '<=', $logTo)
            ->when($logDevice !== '', fn ($q) => $q->where('device_id', $logDevice))
            ->when($logQ !== '', function ($q) use ($logQ, $employees) {
                $keys = $employees->filter(fn ($p) => str_contains(strtolower($p['name']), strtolower($logQ)))->keys()
                    ->map(fn ($k) => explode(':', $k));
                $q->where(function ($sub) use ($logQ, $keys) {
                    $sub->where('user_id', 'like', "%{$logQ}%")
                        ->orWhere('user_name', 'like', "%{$logQ}%")
                        ->orWhere('device_id', 'like', "%{$logQ}%");
                    foreach ($keys as $pair) {
                        $sub->orWhere(fn ($x) => $x->where('employee_type', $pair[0] ?? '')->where('employee_id', $pair[1] ?? 0));
                    }
                });
            });

        $byStatus = (clone $baseLogs)->selectRaw('status, COUNT(*) as total')->groupBy('status')->pluck('total', 'status');
        $totalLogs = (int) $byStatus->sum();
        $logRows = (clone $baseLogs)
            ->when(in_array($logStatus, ['accepted', 'reprocessed', 'pending', 'invalid'], true), fn ($q) => $q->where('status', $logStatus))
            ->orderByDesc('scan_at')->orderByDesc('id')
            ->limit($logLimit)->get();

        $deviceLogs = [
            'from' => $logFrom,
            'to' => $logTo,
            'status' => $logStatus,
            'device_id' => $logDevice,
            'q' => $logQ,
            'limit' => $logLimit,
            'total' => $totalLogs,
            'loaded' => $logRows->count(),
            'summary' => [
                'accepted' => (int) ($byStatus['accepted'] ?? 0),
                'reprocessed' => (int) ($byStatus['reprocessed'] ?? 0),
                'pending' => (int) ($byStatus['pending'] ?? 0),
                'invalid' => (int) ($byStatus['invalid'] ?? 0),
            ],
            'devices' => $devices->pluck('device_id')->values()->all(),
            'rows' => $logRows->map(function (AttendanceDeviceLog $l) use ($nameByKey) {
                $key = ($l->employee_type && $l->employee_id) ? $l->employee_type.':'.$l->employee_id : null;

                return [
                    'id' => $l->id,
                    'device_id' => $l->device_id,
                    'user_id' => $l->user_id,
                    'user_name' => $l->user_name,
                    'employee_key' => $key,
                    'employee_name' => $key ? ($nameByKey[$key] ?? null) : null,
                    'scan_at' => $l->scan_at?->toIso8601String(),
                    'scan_label' => $this->formatWita($l->scan_at),
                    'received_label' => $this->formatWita($l->created_at),
                    'kind' => $l->kind,
                    'status' => $l->status,
                    'day_scans' => (int) $l->day_scans,
                    'lines' => (int) $l->lines,
                ];
            })->values(),
        ];

        $deviceCards = $devices->map(fn (AttendanceDevice $d) => $this->mapDeviceCard($d))->values();

        return [
            'registeredDevice' => session()->pull('device_registered'),
            'devices' => $deviceCards,
            'deviceLogs' => $deviceLogs,
            'deviceEmployees' => $deviceEmployees,
            'deviceUsers' => $mappedUsers->values(),
            'unlinkedDeviceUsers' => $unlinkedDeviceUsers,
            'unlinkedEmployeeCount' => $unlinkedEmployeeCount,
        ];
    }

    /** @return array<string, mixed> */
    private function mapDeviceCard(AttendanceDevice $device): array
    {
        $stats = is_array($device->stats) ? $device->stats : [];
        $stats = array_merge([
            'user_count' => 0, 'user_max' => 2000,
            'fp_count' => 0, 'fp_max' => 10000,
            'face_count' => 0, 'face_max' => 1000,
            'pv_count' => 0, 'pv_max' => 1000,
            'idcard_count' => 0, 'idcard_max' => 2000,
            'all_log_count' => 0, 'total_log_max' => 200000,
        ], $stats);
        $stats['user_count'] = AttendanceDeviceUser::where('device_id', $device->device_id)->count();
        $stats['all_log_count'] = AttendanceDeviceLog::where('device_id', $device->device_id)->count();

        $online = $device->last_seen && $device->last_seen->gt(now()->subMinutes(2));
        $todayLogs = AttendanceDeviceLog::where('device_id', $device->device_id)->whereDate('scan_at', now()->toDateString())->get();
        $hourly = array_fill(0, 24, 0);
        foreach ($todayLogs as $log) {
            $hour = (int) $log->scan_at->format('G');
            $hourly[$hour]++;
        }
        $daily = [];
        for ($i = 13; $i >= 0; $i--) {
            $day = now()->subDays($i);
            $daily[] = [
                'date' => $day->toDateString(),
                'label' => $day->format('d/m'),
                'count' => AttendanceDeviceLog::where('device_id', $device->device_id)->whereDate('scan_at', $day->toDateString())->count(),
            ];
        }
        $logsLastHour = AttendanceDeviceLog::where('device_id', $device->device_id)
            ->where('scan_at', '>=', now()->subHour())->count();

        $commands = AttendanceDeviceCommand::where('device_id', $device->device_id)
            ->orderByDesc('id')->limit(12)->get()
            ->map(fn (AttendanceDeviceCommand $c) => [
                'id' => $c->id,
                'code' => $c->code,
                'params' => $c->params,
                'status' => $c->status,
                'result' => $c->result,
                'created_at' => $this->formatWita($c->created_at),
            ])->values();

        return [
            'id' => $device->id,
            'device_id' => $device->device_id,
            'protocol' => $device->protocol,
            'kind_label' => match ($device->protocol) {
                'fk' => 'Fingerspot Revo (koneksi server)',
                'adms' => 'Mesin ADMS / iClock (ZKTeco dkk.)',
                default => 'Integrasi API (JSON + API key)',
            },
            'firmware' => $device->info['firmware'] ?? null,
            'online' => $online,
            'last_seen' => $device->last_seen?->toIso8601String(),
            'last_seen_label' => $this->formatWita($device->last_seen),
            'last_ip' => $device->last_ip,
            'last_status_at' => $this->formatWita($device->last_status_at),
            'stats' => $stats,
            'settings' => is_array($device->settings) ? $device->settings : null,
            'hourly' => $hourly,
            'today_scans' => $todayLogs->count(),
            'daily' => $daily,
            'logs_last_hour' => $logsLastHour,
            'commands' => $commands,
        ];
    }

    private function formatWita($dt): string
    {
        if (! $dt) {
            return '-';
        }

        return $dt->copy()->timezone(config('app.timezone'))->locale('id')->translatedFormat('d M Y, H.i.s').' WITA';
    }

    /**
     * Matrix rekap bulanan: status per tanggal + jam kerja + lembur otomatis
     * (jam standar/hari, maks lembur harian & mingguan, reset tiap Senin) seperti Galangan SB.
     *
     * @return array{month: string, days: array<int, array{date: string, day: int}>, rows: array<int, array<string, mixed>>}
     */
    private function buildMatrix(string $month, $activePeople, $attendanceRows, array $cfg): array
    {
        $start = Carbon::parse($month.'-01');
        $days = [];
        for ($d = 1; $d <= $start->daysInMonth; $d++) {
            $days[] = ['date' => $start->copy()->day($d)->toDateString(), 'day' => $d];
        }
        $grouped = $attendanceRows->groupBy(fn (Attendance $a) => $a->employee_type.':'.$a->employee_id);

        $rows = $activePeople->map(function ($person) use ($grouped, $cfg) {
            $empRows = $grouped->get($person['key'], collect());
            $byDate = [];
            foreach ($empRows as $a) {
                $date = $a->date?->toDateString();
                if (! $date) {
                    continue;
                }
                $hours = $a->status === 'Hadir' ? $this->durationHours($a->check_in, $a->check_out) : 0.0;
                $existing = $byDate[$date] ?? null;
                $byDate[$date] = [
                    'status' => ($existing && ($existing['status'] ?? '') === 'Hadir') ? 'Hadir' : (string) $a->status,
                    'hours' => round((float) ($existing['hours'] ?? 0) + $hours, 2),
                ];
            }

            $dates = array_keys($byDate);
            sort($dates);
            $weekUsed = [];
            $totalOt = 0.0;
            foreach ($dates as $date) {
                $weekStart = Carbon::parse($date)->startOfWeek(Carbon::MONDAY)->toDateString();
                $used = (float) ($weekUsed[$weekStart] ?? 0);
                $remainingWeekly = max(0, $cfg['max_weekly'] - $used);
                $dailyOt = min($cfg['max_daily'], max(0, (float) $byDate[$date]['hours'] - $cfg['work_hours']));
                $ot = round(min($remainingWeekly, max(0, $dailyOt)), 2);
                $weekUsed[$weekStart] = round($used + $ot, 2);
                $byDate[$date]['overtime'] = $ot;
                $totalOt += $ot;
            }

            $present = count(array_filter($byDate, fn ($v) => ($v['status'] ?? '') === 'Hadir'));
            $hoursTotal = array_sum(array_column($byDate, 'hours'));

            return [
                'key' => $person['key'],
                'name' => $person['name'],
                'category' => $person['category'],
                'employment_type' => $person['employment_type'],
                'role' => $person['role'],
                'by_date' => $byDate,
                'present' => $present,
                'absent' => count($byDate) - $present,
                'hours' => round((float) $hoursTotal, 1),
                'overtime' => round($totalOt, 1),
            ];
        })->values()->all();

        return ['month' => $month, 'days' => $days, 'rows' => $rows];
    }

    private function durationHours(?string $checkIn, ?string $checkOut): float
    {
        $in = $this->toMinutes($checkIn);
        $out = $this->toMinutes($checkOut);
        if ($in === null || $out === null) {
            return 0.0;
        }
        $minutes = $out >= $in ? $out - $in : $out + 1440 - $in;

        return round($minutes / 60, 2);
    }

    /**
     * Rekap harian diagregasi per pekerja (semua shift) dengan jam kerja karyawan bila diatur.
     *
     * @return array<int, array<string, mixed>>
     */
    private function buildDailyRows($attendanceRows, $peopleMap, string $defaultStart, string $defaultEnd, string $date): array
    {
        $today = now()->toDateString();
        $nowMin = now()->hour * 60 + now()->minute;

        return $attendanceRows->groupBy(fn (Attendance $a) => $a->employee_type.':'.$a->employee_id)
            ->map(function ($group, $key) use ($peopleMap, $defaultStart, $defaultEnd, $date, $today, $nowMin) {
                $person = $peopleMap->get($key);
                $first = $group->first();
                $wStart = ($person['work_start'] ?? null) ?: $defaultStart;
                $wEnd = ($person['work_end'] ?? null) ?: $defaultEnd;
                $start = $this->toMinutes($wStart) ?? 480;
                $end = $this->toMinutes($wEnd) ?? 1020;

                $statuses = $group->pluck('status');
                $status = $statuses->contains('Hadir') ? 'Hadir' : (string) ($statuses->first() ?? 'Hadir');
                $hadirRows = $group->where('status', 'Hadir');

                $inTimes = $hadirRows->pluck('check_in')->filter()->values();
                $outTimes = $hadirRows->pluck('check_out')->filter()->values();
                $checkIn = $inTimes->sortBy(fn ($t) => $this->toMinutes($t) ?? 9999)->first();
                $checkOut = $outTimes->sortBy(fn ($t) => $this->toMinutes($t) ?? -1)->last();

                $in = $this->toMinutes($checkIn);
                $out = $this->toMinutes($checkOut);
                $net = null;
                $late = $in !== null ? max(0, $in - $start) : 0;
                $early = 0;
                $otMin = 0;
                $overnight = false;

                if ($out !== null) {
                    $outAdj = $out;
                    if ($in !== null && $out < $in) {
                        $overnight = true;
                        $outAdj = $out + 1440;
                    }
                    if ($in !== null) {
                        $net = max(0, $outAdj - $in);
                    }
                    $early = max(0, $end - $outAdj);
                    $otMin = max(0, $outAdj - $end);
                }

                $flags = [];
                if ($status === 'Hadir') {
                    if ($late > 0) {
                        $flags[] = 'late';
                    }
                    if ($early > 0 && $out !== null) {
                        $flags[] = 'early_leave';
                    }
                    if ($otMin > 0 || (float) $group->sum('overtime') > 0) {
                        $flags[] = 'overtime';
                    }
                    if ($checkOut === null) {
                        if ($date === $today && $nowMin <= $end + 60) {
                            $flags[] = 'in_office';
                        } else {
                            $flags[] = 'no_checkout';
                        }
                    }
                    if ($overnight) {
                        $flags[] = 'overnight';
                    }
                }

                $taps = $group->flatMap(fn ($a) => is_array($a->taps) ? $a->taps : [])->filter()->unique()->values();
                $scanCount = (int) $group->sum(fn ($a) => (int) ($a->scan_count ?? 0));
                if ($scanCount <= 0) {
                    $scanCount = ($checkIn ? 1 : 0) + ($checkOut ? 1 : 0);
                }
                if ($taps->isEmpty()) {
                    $taps = collect(array_values(array_filter([$checkIn, $checkOut])));
                }

                return [
                    'id' => $first->id,
                    'employee_key' => $key,
                    'employee_name' => $person['name'] ?? '-',
                    'category' => $first->employee_type === 'abk' ? 'ABK / Awak Kapal' : 'Karyawan Kantor',
                    'role' => $person['role'] ?? '-',
                    'status' => $status,
                    'shift' => $group->pluck('shift')->unique()->implode(' / '),
                    'check_in' => $checkIn,
                    'check_out' => $checkOut,
                    'overtime' => (float) $group->sum('overtime'),
                    'ot_status' => $group->pluck('ot_status')->filter()->first(),
                    'net_min' => $net,
                    'break_min' => 0,
                    'late_min' => $late,
                    'early_min' => $early,
                    'overtime_min' => $otMin,
                    'scan_count' => $scanCount,
                    'taps' => $taps->values()->all(),
                    'flags' => $flags,
                    'notes' => $group->pluck('notes')->filter()->implode('; ') ?: null,
                    'work_start' => $wStart,
                    'work_end' => $wEnd,
                ];
            })
            ->sortBy('employee_name')
            ->values()
            ->all();
    }

    /** @param \Illuminate\Support\Collection<string, array<string, mixed>> $peopleMap */
    private function mapRecord(Attendance $a, $peopleMap): array
    {
        $person = $peopleMap->get($a->employee_type.':'.$a->employee_id);

        return [
            'id' => $a->id,
            'employee_key' => $a->employee_type.':'.$a->employee_id,
            'employee_type' => $a->employee_type,
            'employee_id' => $a->employee_id,
            'employee_name' => $person['name'] ?? '-',
            'category' => $a->employee_type === 'abk' ? 'ABK / Awak Kapal' : 'Karyawan Kantor',
            'employment_type' => $person['employment_type'] ?? '-',
            'role' => $person['role'] ?? '-',
            'date' => $a->date?->toDateString(),
            'shift' => $a->shift,
            'status' => $a->status,
            'check_in' => $a->check_in,
            'check_out' => $a->check_out,
            'overtime' => (float) $a->overtime,
            'ot_status' => $a->ot_status,
            'source' => $a->source,
            'notes' => $a->notes,
            'work_start' => $person['work_start'] ?? null,
            'work_end' => $person['work_end'] ?? null,
        ];
    }

    public function store(Request $request)
    {
        Gate::authorize('menu.attendance');
        $data = $this->validated($request);
        $date = $data['date'];
        if ($date > now()->toDateString()) {
            return back()->with('error', 'Tanggal absensi tidak boleh di masa depan.');
        }

        // Satu karyawan satu tanggal (upsert) mengikuti alur manual Galangan SB.
        $existing = Attendance::where('employee_type', $data['employee_type'])
            ->where('employee_id', $data['employee_id'])
            ->whereDate('date', $data['date'])
            ->orderByRaw("CASE WHEN shift = 'Pagi' THEN 0 ELSE 1 END")
            ->orderBy('id')
            ->first();

        if ($existing) {
            $before = $existing->toArray();
            $data['shift'] = $existing->shift;
            $data['ot_status'] = $this->nextOtStatus((float) $data['overtime'], $existing->ot_status);
            $existing->update([...$data, 'source' => $existing->source ?: 'manual']);
            AuditService::log('updated', 'attendance', $existing->id, $before, $data, 'Absensi diperbarui');
        } else {
            $data['ot_status'] = $this->nextOtStatus((float) $data['overtime'], null);
            $existing = Attendance::create([...$data, 'source' => 'manual', 'created_by' => auth()->id()]);
            AuditService::log('created', 'attendance', $existing->id, null, $data, 'Absensi dicatat');
        }

        return back()->with('success', 'Absensi berhasil disimpan.');
    }

    /** Simpan grid absensi massal (mode Catat). */
    public function bulkSave(Request $request)
    {
        Gate::authorize('menu.attendance');
        $payload = $request->validate([
            'rows' => ['required', 'array', 'min:1'],
            'rows.*.employee_type' => ['required', 'in:abk,karyawan'],
            'rows.*.employee_id' => ['required', 'integer'],
            'rows.*.date' => ['required', 'date'],
            'rows.*.shift' => ['required', 'in:'.implode(',', self::SHIFTS)],
            'rows.*.status' => ['required', 'in:'.implode(',', self::STATUSES)],
            'rows.*.check_in' => ['nullable', 'date_format:H:i'],
            'rows.*.check_out' => ['nullable', 'date_format:H:i'],
            'rows.*.overtime' => ['nullable', 'numeric', 'min:0', 'max:8'],
            'rows.*.notes' => ['nullable', 'string', 'max:500'],
        ]);

        $created = 0;
        $updated = 0;
        DB::transaction(function () use ($payload, &$created, &$updated) {
            foreach ($payload['rows'] as $row) {
                $isHadir = $row['status'] === 'Hadir';
                $overtime = $isHadir ? (float) ($row['overtime'] ?? 0) : 0.0;
                $data = [
                    'employee_type' => $row['employee_type'],
                    'employee_id' => (int) $row['employee_id'],
                    'date' => $row['date'],
                    'shift' => $row['shift'],
                    'status' => $row['status'],
                    'check_in' => $isHadir ? ($row['check_in'] ?? null) : null,
                    'check_out' => $isHadir ? ($row['check_out'] ?? null) : null,
                    'overtime' => $overtime,
                    'notes' => $row['notes'] ?? null,
                ];
                $existing = Attendance::where('employee_type', $data['employee_type'])
                    ->where('employee_id', $data['employee_id'])
                    ->whereDate('date', $data['date'])
                    ->where('shift', $data['shift'])->first();
                if ($existing) {
                    $data['ot_status'] = $this->nextOtStatus($overtime, $existing->ot_status);
                    $existing->update($data);
                    $updated++;
                } else {
                    $data['ot_status'] = $this->nextOtStatus($overtime, null);
                    Attendance::create([...$data, 'source' => 'manual', 'created_by' => auth()->id()]);
                    $created++;
                }
            }
        });
        AuditService::log('created', 'attendance', 0, null, ['created' => $created, 'updated' => $updated], "Input absensi massal: {$created} baru, {$updated} diperbarui");

        return back()->with('success', "Absensi tersimpan: {$created} baru, {$updated} diperbarui.");
    }

    public function update(Request $request, Attendance $attendance)
    {
        Gate::authorize('menu.attendance');
        $data = $this->validated($request);
        $before = $attendance->toArray();
        $data['ot_status'] = $this->nextOtStatus((float) $data['overtime'], $attendance->ot_status);
        $attendance->update($data);
        AuditService::log('updated', 'attendance', $attendance->id, $before, $data, 'Absensi diperbarui');

        return back()->with('success', 'Absensi berhasil diperbarui.');
    }

    public function destroy(Attendance $attendance)
    {
        Gate::authorize('menu.attendance');
        if ($attendance->overtime > 0 && $attendance->ot_status === 'Disetujui') {
            return back()->with('error', 'Absensi dengan lembur disetujui tidak dapat dihapus. Batalkan persetujuan lembur terlebih dahulu.');
        }
        AuditService::log('deleted', 'attendance', $attendance->id, $attendance->toArray(), null, 'Absensi dihapus');
        $attendance->delete();

        return back()->with('success', 'Absensi dihapus.');
    }

    public function overtime(Request $request, Attendance $attendance)
    {
        Gate::authorize('menu.attendance');
        $data = $request->validate(['decision' => ['required', 'in:Disetujui,Ditolak,Menunggu']]);
        $before = ['ot_status' => $attendance->ot_status];
        $attendance->update(['ot_status' => $data['decision']]);
        AuditService::log('updated', 'attendance', $attendance->id, $before, ['ot_status' => $attendance->ot_status], 'Persetujuan lembur diperbarui');

        return back()->with('success', "Lembur {$attendance->overtime} jam {$attendance->ot_status}.");
    }

    public function bulkOvertime(Request $request)
    {
        Gate::authorize('menu.attendance');
        $data = $request->validate([
            'ids' => ['required', 'array', 'min:1'],
            'ids.*' => ['exists:attendances,id'],
            'decision' => ['required', 'in:Disetujui,Ditolak'],
        ]);
        $count = Attendance::whereIn('id', $data['ids'])->update(['ot_status' => $data['decision']]);
        AuditService::log('updated', 'attendance', (int) reset($data['ids']), null, $data, "Persetujuan lembur massal ({$count} record)");

        return back()->with('success', "{$count} lembur diproses.");
    }

    public function updateWorkHours(Request $request)
    {
        Gate::authorize('menu.attendance');
        $data = $request->validate([
            'start' => ['required', 'date_format:H:i'],
            'end' => ['required', 'date_format:H:i', 'after:start'],
            'max_daily' => ['nullable', 'numeric', 'min:0', 'max:12'],
            'max_weekly' => ['nullable', 'numeric', 'min:0', 'max:60'],
        ]);
        $start = $this->toMinutes($data['start']);
        $end = $this->toMinutes($data['end']);
        $hours = max(0, (($end ?? 0) - ($start ?? 0)) / 60);
        $values = [
            'WORK_START' => $data['start'],
            'WORK_END' => $data['end'],
            'WORK_HOURS' => (string) round($hours, 2),
        ];
        if (isset($data['max_daily'])) {
            $values['OVERTIME_MAX_DAILY'] = (string) $data['max_daily'];
        }
        if (isset($data['max_weekly'])) {
            $values['OVERTIME_MAX_WEEKLY'] = (string) $data['max_weekly'];
        }
        foreach ($values as $key => $value) {
            Setting::updateOrCreate(['key' => $key], ['value' => $value, 'group' => 'attendance']);
        }
        AuditService::log('updated', 'attendance_settings', 0, null, $values, 'Pengaturan jam kerja absensi diperbarui');

        return back()->with('success', "Jam kerja diperbarui: {$data['start']} - {$data['end']} ({$hours} jam).");
    }

    public function export(Request $request): StreamedResponse
    {
        Gate::authorize('menu.attendance');
        $month = $request->string('month')->toString();
        if (! preg_match('/^\d{4}-\d{2}$/', $month)) {
            $month = now()->format('Y-m');
        }
        $start = $month.'-01';
        $end = Carbon::parse($start)->endOfMonth()->toDateString();
        $workStart = $this->settingString('WORK_START', '08:00');
        $people = collect($this->people())->where('status', 'aktif')->values();
        $rows = Attendance::whereDate('date', '>=', $start)->whereDate('date', '<=', $end)->get();

        $filename = "rekap-absensi-{$month}.csv";

        return response()->streamDownload(function () use ($people, $rows, $workStart, $month) {
            $out = fopen('php://output', 'w');
            fwrite($out, "\xEF\xBB\xBF");
            fputcsv($out, ['Karyawan', 'Kategori', 'Status Kerja', 'Hadir', 'Izin', 'Sakit', 'Cuti', 'Alpa', 'Lembur (jam)', 'Telat', 'Kehadiran %']);
            foreach ($people as $person) {
                $emp = $rows->where('employee_type', $person['employee_type'])->where('employee_id', $person['employee_id']);
                $count = fn ($s) => $emp->where('status', $s)->count();
                $hadir = $count('Hadir');
                $total = $emp->count();
                $late = $emp->filter(fn ($a) => $a->status === 'Hadir' && $this->isLate($a->check_in, $a->shift, $workStart))->count();
                fputcsv($out, [
                    $person['name'], $person['category'], $person['employment_type'],
                    $hadir, $count('Izin'), $count('Sakit'), $count('Cuti'), $count('Alpa'),
                    round((float) $emp->sum('overtime'), 2), $late,
                    $total > 0 ? round($hadir / $total * 100, 1) : 0,
                ]);
            }
            fclose($out);
        }, $filename, ['Content-Type' => 'text/csv; charset=UTF-8']);
    }

    /** Export matrix rekap bulanan (Karyawan, tanggal 1..31, Hadir, Tidak hadir, Jam kerja, Lembur). */
    public function exportMatrix(Request $request): StreamedResponse
    {
        Gate::authorize('menu.attendance');
        $month = $request->string('month')->toString();
        if (! preg_match('/^\d{4}-\d{2}$/', $month)) {
            $month = now()->format('Y-m');
        }
        $people = collect($this->people())->where('status', 'aktif')->values();
        $rows = Attendance::whereDate('date', '>=', $month.'-01')
            ->whereDate('date', '<=', Carbon::parse($month.'-01')->endOfMonth()->toDateString())
            ->orderBy('date')->orderBy('shift')->get();
        $matrix = $this->buildMatrix($month, $people, $rows, [
            'work_hours' => (float) $this->settingString('WORK_HOURS', '8'),
            'max_daily' => (float) $this->settingString('OVERTIME_MAX_DAILY', '4'),
            'max_weekly' => (float) $this->settingString('OVERTIME_MAX_WEEKLY', '18'),
        ]);
        $code = ['Hadir' => 'H', 'Izin' => 'I', 'Sakit' => 'S', 'Cuti' => 'C', 'Alpa' => 'A'];
        $filename = "rekap-absensi-{$month}.csv";

        return response()->streamDownload(function () use ($matrix, $code) {
            $out = fopen('php://output', 'w');
            fwrite($out, "\xEF\xBB\xBF");
            fputcsv($out, ['Karyawan', ...array_map(fn ($d) => $d['day'], $matrix['days']), 'Hadir', 'Tidak hadir', 'Jam kerja', 'Lembur (jam)']);
            foreach ($matrix['rows'] as $row) {
                fputcsv($out, [
                    $row['name'],
                    ...array_map(fn ($d) => $code[$row['by_date'][$d['date']]['status'] ?? ''] ?? '', $matrix['days']),
                    $row['present'], $row['absent'], $row['hours'], $row['overtime'],
                ]);
            }
            fclose($out);
        }, $filename, ['Content-Type' => 'text/csv; charset=UTF-8']);
    }

    // ===== Mesin Absensi / CSV / User Settings (mengikuti fitur Galangan SB) =====

    public function registerDevice(Request $request, AttendanceDeviceService $service)
    {
        Gate::authorize('menu.attendance');
        $data = $request->validate([
            'device_type' => ['required', 'in:fk,adms,api'],
            'device_id' => ['required', 'string', 'regex:/^[A-Za-z0-9_-]{1,64}$/'],
        ]);
        try {
            $result = $service->registerDevice($data['device_id'], $data['device_type']);
        } catch (\InvalidArgumentException $e) {
            return back()->with('error', $e->getMessage());
        }
        $device = $result['device'];
        AuditService::log('created', 'attendance_device', $device->id, null, [
            'device_id' => $device->device_id, 'protocol' => $device->protocol,
        ], "Alat absensi {$device->device_id} didaftarkan");
        session()->flash('device_registered', [
            'device_id' => $device->device_id,
            'kind' => $device->protocol,
            'api_key' => $result['api_key'],
        ]);

        return back()->with('success', "Alat {$device->device_id} terdaftar.");
    }

    public function deviceAction(Request $request, AttendanceDevice $device, AttendanceDeviceService $service)
    {
        Gate::authorize('menu.attendance');
        $data = $request->validate(['action' => ['required', 'in:status,sync_time,pull_users,restart']]);

        $message = match ($data['action']) {
            'status' => (function () use ($service, $device) {
                $service->recomputeStats($device);

                return "Status mesin {$device->device_id} diperbarui.";
            })(),
            'sync_time' => (function () use ($service, $device) {
                $service->enqueueCommand($device, 'SYNC_TIME');

                return 'Perintah sinkron jam diantrikan untuk mesin pada koneksi berikutnya.';
            })(),
            'pull_users' => (function () use ($service, $device) {
                $count = $service->pullUsers($device);

                return "{$count} user mesin diperbarui dari riwayat scan.";
            })(),
            'restart' => (function () use ($service, $device) {
                $service->enqueueCommand($device, 'RESTART');

                return 'Perintah restart mesin diantrikan (mesin tidak dapat dipakai scan sementara).';
            })(),
        };
        AuditService::log('updated', 'attendance_device', $device->id, null, ['action' => $data['action']], "Aksi mesin {$device->device_id}: {$data['action']}");

        return back()->with('success', $message);
    }

    public function deviceCommand(Request $request, AttendanceDevice $device, AttendanceDeviceService $service)
    {
        Gate::authorize('menu.attendance');
        $data = $request->validate([
            'code' => ['required', 'string', 'regex:/^[A-Z0-9_]{1,60}$/'],
            'params' => ['nullable', 'string', 'max:1000'],
        ]);
        $params = null;
        if (trim((string) ($data['params'] ?? '')) !== '') {
            $decoded = json_decode((string) $data['params'], true);
            if (! is_array($decoded)) {
                return back()->with('error', 'Parameter harus objek JSON yang sah.');
            }
            $params = $decoded;
        }
        $cmd = $service->enqueueCommand($device, $data['code'], $params ?? []);
        AuditService::log('created', 'attendance_device_command', $cmd->id, null, $cmd->toArray(), "Perintah {$cmd->code} diantrikan untuk mesin {$device->device_id}");

        return back()->with('success', "Perintah {$cmd->code} masuk antrean.");
    }

    public function devicePullLogs(Request $request, AttendanceDevice $device, AttendanceDeviceService $service)
    {
        Gate::authorize('menu.attendance');
        $data = $request->validate([
            'from' => ['required', 'date'],
            'to' => ['required', 'date', 'after_or_equal:from'],
        ]);
        $service->enqueueCommand($device, 'PULL_LOGS', ['from' => $data['from'], 'to' => $data['to']]);
        AuditService::log('created', 'attendance_device_command', $device->id, null, $data, "Minta log mesin {$device->device_id} {$data['from']} s/d {$data['to']}");

        return back()->with('success', 'Permintaan ambil log dikirim. Hasil muncul di Log Absen Mesin setelah mesin mengirim data.');
    }

    public function deviceReadSettings(Request $request, AttendanceDevice $device, AttendanceDeviceService $service)
    {
        Gate::authorize('menu.attendance');
        $service->enqueueCommand($device, 'GET_SETTINGS');
        AuditService::log('created', 'attendance_device_command', $device->id, null, null, "Minta pengaturan mesin {$device->device_id}");

        return back()->with('success', 'Permintaan baca pengaturan dikirim ke mesin.');
    }

    private function nextDeviceUserId(string $deviceId): string
    {
        $used = AttendanceDeviceUser::where('device_id', $deviceId)->pluck('user_id')->map(fn ($v) => (int) $v)->filter()->all();
        $next = $used ? max($used) + 1 : 1;
        while (in_array($next, $used, true)) {
            $next++;
        }

        return (string) $next;
    }

    public function pushUser(Request $request, AttendanceDevice $device, AttendanceDeviceService $service)
    {
        Gate::authorize('menu.attendance');
        $data = $request->validate([
            'employee_key' => ['required', 'string'],
            'user_id' => ['nullable', 'string', 'regex:/^\d{1,9}$/'],
        ]);
        $people = collect($this->people())->keyBy('key');
        $person = $people->get($data['employee_key']);
        if (! $person) {
            return back()->with('error', 'Karyawan tidak ditemukan.');
        }
        $userId = trim((string) ($data['user_id'] ?? ''));
        if ($userId === '') {
            $userId = $this->nextDeviceUserId($device->device_id);
        }
        $existing = AttendanceDeviceUser::where('device_id', $device->device_id)->where('user_id', $userId)->first();
        if ($existing && $existing->employee_type && ($existing->employee_type.':'.$existing->employee_id) !== $person['key']) {
            return back()->with('error', "ID mesin {$userId} sudah dipakai karyawan lain.");
        }
        $result = $service->linkUser($device->device_id, $userId, $person['employee_type'], (int) $person['employee_id']);
        AttendanceDeviceUser::where('device_id', $device->device_id)->where('user_id', $userId)
            ->update(['user_name' => $person['name']]);
        $service->enqueueCommand($device, 'PUSH_USER', ['user_id' => $userId, 'name' => $person['name']]);
        AuditService::log('created', 'attendance_device_command', $device->id, null, ['user_id' => $userId, 'employee' => $person['key']], "Daftarkan {$person['name']} ke mesin {$device->device_id} sebagai ID {$userId}");

        return back()->with('success', "{$person['name']} dijadwalkan terdaftar di mesin {$device->device_id} sebagai ID {$userId} (".$result['reprocessed'].' scan lama diproses ulang).');
    }

    public function pushAll(Request $request, AttendanceDevice $device, AttendanceDeviceService $service)
    {
        Gate::authorize('menu.attendance');
        $linkedKeys = AttendanceDeviceUser::where('device_id', $device->device_id)
            ->whereNotNull('employee_type')->whereNotNull('employee_id')->get()
            ->map(fn ($u) => $u->employee_type.':'.$u->employee_id)->all();
        $people = collect($this->people())->where('status', 'aktif')->reject(fn ($p) => in_array($p['key'], $linkedKeys, true));
        if ($people->isEmpty()) {
            return back()->with('success', 'Semua karyawan aktif sudah memiliki ID mesin.');
        }
        $count = 0;
        foreach ($people as $person) {
            $userId = $this->nextDeviceUserId($device->device_id);
            $service->linkUser($device->device_id, $userId, $person['employee_type'], (int) $person['employee_id']);
            AttendanceDeviceUser::where('device_id', $device->device_id)->where('user_id', $userId)
                ->update(['user_name' => $person['name']]);
            $service->enqueueCommand($device, 'PUSH_USER', ['user_id' => $userId, 'name' => $person['name']]);
            $count++;
        }
        AuditService::log('created', 'attendance_device_command', $device->id, null, ['count' => $count], "Daftarkan {$count} karyawan ke mesin {$device->device_id}");

        return back()->with('success', "{$count} karyawan masuk antrean pendaftaran ke mesin.");
    }

    public function linkDeviceUser(Request $request, AttendanceDeviceService $service)
    {
        Gate::authorize('menu.attendance');
        $data = $request->validate([
            'device_id' => ['required', 'string'],
            'user_id' => ['required', 'string'],
            'employee_key' => ['required', 'string'],
        ]);
        [$type, $id] = array_pad(explode(':', $data['employee_key'], 2), 2, null);
        if (! in_array($type, ['abk', 'karyawan'], true) || ! $id) {
            return back()->with('error', 'Karyawan tidak valid.');
        }
        try {
            $result = $service->linkUser($data['device_id'], $data['user_id'], $type, (int) $id);
        } catch (\InvalidArgumentException $e) {
            return back()->with('error', $e->getMessage());
        }
        AuditService::log('updated', 'attendance_device_user', 0, null, $data, "ID mesin {$data['user_id']} ({$data['device_id']}) dihubungkan ke {$data['employee_key']}");

        return back()->with('success', "ID mesin {$data['user_id']} terhubung. {$result['reprocessed']} scan lama diproses ulang.");
    }

    public function unlinkDeviceUser(Request $request, AttendanceDeviceService $service)
    {
        Gate::authorize('menu.attendance');
        $data = $request->validate([
            'device_id' => ['required', 'string'],
            'user_id' => ['required', 'string'],
        ]);
        $service->unlinkUser($data['device_id'], $data['user_id']);
        AuditService::log('updated', 'attendance_device_user', 0, $data, null, "ID mesin {$data['user_id']} ({$data['device_id']}) dilepas");

        return back()->with('success', "ID mesin {$data['user_id']} dilepas dari karyawan.");
    }

    public function importCsv(Request $request, AttendanceDeviceService $service)
    {
        Gate::authorize('menu.attendance');
        $data = $request->validate([
            'punches' => ['required', 'array', 'min:1'],
            'punches.*.employee_no' => ['required', 'string', 'max:64'],
            'punches.*.timestamp' => ['required', 'string', 'max:40'],
            'punches.*.type' => ['required', 'in:in,out'],
        ]);
        $result = $service->importPunches($data['punches']);
        AuditService::log('created', 'attendance', 0, null, $result, 'Impor CSV absensi: '.$result['accepted'].' tap diterima');

        return back()->with('success', "{$result['accepted']} tap diterima, ".count($result['unknown']).' NIK tidak dikenal.');
    }

    /** @return array<string, mixed> */
    private function validated(Request $request): array
    {
        $data = $request->validate([
            'employee_type' => ['required', 'in:abk,karyawan'],
            'employee_id' => ['required', 'integer'],
            'date' => ['required', 'date'],
            'shift' => ['nullable', 'in:'.implode(',', self::SHIFTS)],
            'status' => ['required', 'in:'.implode(',', self::STATUSES)],
            'check_in' => ['nullable', 'date_format:H:i'],
            'check_out' => ['nullable', 'date_format:H:i'],
            'overtime' => ['nullable', 'numeric', 'min:0', 'max:12'],
            'notes' => ['nullable', 'string', 'max:500'],
        ]);

        $exists = $data['employee_type'] === 'abk'
            ? Crew::whereKey($data['employee_id'])->exists()
            : OfficeEmployee::whereKey($data['employee_id'])->exists();
        abort_unless($exists, 422, 'Pekerja tidak ditemukan.');

        $data['shift'] = $data['shift'] ?? 'Pagi';
        $isHadir = $data['status'] === 'Hadir';
        $data['check_in'] = $isHadir ? ($data['check_in'] ?? null) : null;
        $data['check_out'] = $isHadir ? ($data['check_out'] ?? null) : null;
        $data['overtime'] = $isHadir ? (float) ($data['overtime'] ?? 0) : 0.0;

        return $data;
    }

    private function nextOtStatus(float $overtime, ?string $existing): ?string
    {
        if ($overtime <= 0) {
            return null;
        }

        return $existing ?: 'Menunggu';
    }

    private function settingString(string $key, string $default): string
    {
        try {
            $value = Setting::where('key', $key)->value('value');

            return $value !== null && $value !== '' ? (string) $value : $default;
        } catch (\Throwable) {
            return $default;
        }
    }

    private function toMinutes(?string $time): ?int
    {
        if (! $time || ! preg_match('/^(\d{1,2}):(\d{2})/', $time, $m)) {
            return null;
        }

        return ((int) $m[1]) * 60 + (int) $m[2];
    }

    private function isLate(?string $checkIn, ?string $shift, string $workStart): bool
    {
        return $this->lateMinutes($checkIn, $shift, $workStart) > 0;
    }

    private function lateMinutes(?string $checkIn, ?string $shift, string $workStart): int
    {
        $in = $this->toMinutes($checkIn);
        if ($in === null) {
            return 0;
        }
        // Referensi Galangan SB: telat bulanan dihitung terhadap jam mulai shift.
        $start = $this->toMinutes(self::SHIFT_START[$shift ?? 'Pagi'] ?? $workStart) ?? 480;

        return max(0, $in - $start);
    }

    /** @return array<int, array<string, mixed>> */
    private function people(): array
    {
        $crew = Crew::orderBy('name')->get()->map(fn (Crew $c) => [
            'key' => 'abk:'.$c->id,
            'employee_type' => 'abk',
            'employee_id' => $c->id,
            'name' => $c->name,
            'nik' => $c->kode_nik ?: $c->nik,
            'category' => 'ABK / Awak Kapal',
            'employment_type' => $c->employment_type ?? 'PKWT',
            'role' => \App\Enums\CrewRank::tryFrom($c->rank)?->label() ?? $c->rank,
            'department' => 'Armada',
            'status' => $c->status,
            'work_start' => $c->work_start,
            'work_end' => $c->work_end,
        ]);

        $employees = OfficeEmployee::orderBy('name')->get()->map(fn (OfficeEmployee $e) => [
            'key' => 'karyawan:'.$e->id,
            'employee_type' => 'karyawan',
            'employee_id' => $e->id,
            'name' => $e->name,
            'nik' => $e->nik,
            'category' => 'Karyawan Kantor',
            'employment_type' => $e->employment_type ?? 'PKWTT',
            'role' => $e->position,
            'department' => $e->department,
            'status' => $e->status,
            'work_start' => $e->work_start,
            'work_end' => $e->work_end,
        ]);

        return $crew->concat($employees)->values()->all();
    }
}
