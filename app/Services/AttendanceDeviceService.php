<?php

namespace App\Services;

use App\Models\Attendance;
use App\Models\AttendanceDevice;
use App\Models\AttendanceDeviceCommand;
use App\Models\AttendanceDeviceLog;
use App\Models\AttendanceDeviceUser;
use App\Models\Crew;
use App\Models\OfficeEmployee;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use InvalidArgumentException;

/**
 * Layanan mesin absensi (Fingerspot / ADMS / API) mengikuti alur Galangan SB:
 * - Registrasi alat + API key untuk integrasi API
 * - Ingest scan -> log mesin (accepted / pending / invalid / reprocessed) -> absensi harian
 * - Link/unlink user mesin ke karyawan + proses ulang scan pending
 * - Antrean perintah mesin (sinkron jam, muat user, restart, ambil log, baca pengaturan)
 * - Impor CSV punch (employeeNo, timestamp, type in/out)
 */
class AttendanceDeviceService
{
    /** @return array{device: AttendanceDevice, api_key: ?string} */
    public function registerDevice(string $deviceId, string $protocol): array
    {
        $existing = AttendanceDevice::where('device_id', $deviceId)->first();
        if ($existing) {
            throw new InvalidArgumentException('ID alat sudah terdaftar.');
        }
        $apiKey = $protocol === 'api' ? 'bt_'.Str::random(48) : null;
        $device = AttendanceDevice::create([
            'device_id' => $deviceId,
            'protocol' => $protocol,
            'api_key' => $apiKey,
            'is_active' => true,
        ]);

        return ['device' => $device, 'api_key' => $apiKey];
    }

    public function findDeviceByKey(?string $apiKey, ?string $deviceId = null): ?AttendanceDevice
    {
        if ($apiKey) {
            $device = AttendanceDevice::where('api_key', $apiKey)->first();
            if ($device) {
                return $device;
            }
        }
        if ($deviceId) {
            return AttendanceDevice::where('device_id', $deviceId)->first();
        }

        return null;
    }

    /**
     * Terima data scan dari mesin (single atau batch punches).
     *
     * @param  array<string, mixed>  $payload
     * @return array<string, mixed>
     */
    public function ingest(array $payload, ?string $apiKey, ?string $ip): array
    {
        $deviceId = isset($payload['device_id']) ? (string) $payload['device_id'] : (isset($payload['deviceId']) ? (string) $payload['deviceId'] : null);
        $device = $this->findDeviceByKey($apiKey, $deviceId);
        if (! $device || ! $device->is_active) {
            throw new InvalidArgumentException('Alat tidak terdaftar atau tidak aktif.');
        }
        if ($device->protocol === 'api' && (!$apiKey || $apiKey !== $device->api_key)) {
            throw new InvalidArgumentException('API key alat tidak valid.');
        }

        $update = ['last_seen' => now(), 'last_ip' => $ip];
        foreach (['info', 'stats', 'settings'] as $field) {
            if (isset($payload[$field]) && is_array($payload[$field])) {
                $current = is_array($device->{$field}) ? $device->{$field} : [];
                $update[$field] = array_merge($current, $payload[$field]);
            }
        }
        $device->update($update);

        $punches = $payload['punches'] ?? null;
        if (! is_array($punches)) {
            $punches = [[
                'user_id' => $payload['user_id'] ?? $payload['userId'] ?? null,
                'user_name' => $payload['user_name'] ?? $payload['userName'] ?? $payload['name'] ?? null,
                'timestamp' => $payload['timestamp'] ?? $payload['scan_at'] ?? $payload['scanAt'] ?? null,
                'type' => $payload['type'] ?? $payload['kind'] ?? null,
            ]];
        }

        $accepted = 0;
        $pending = 0;
        $invalid = 0;
        foreach ($punches as $punch) {
            $log = $this->processPunch($device, is_array($punch) ? $punch : []);
            if (! $log) {
                $invalid++;

                continue;
            }
            if ($log->status === 'invalid') {
                $invalid++;
            } elseif ($log->status === 'pending') {
                $pending++;
            } else {
                $accepted++;
            }
        }
        $this->recomputeStats($device);

        return [
            'device_id' => $device->device_id,
            'accepted' => $accepted,
            'pending' => $pending,
            'invalid' => $invalid,
        ];
    }

    public function processPunch(AttendanceDevice $device, array $punch): ?AttendanceDeviceLog
    {
        $userId = isset($punch['user_id']) ? trim((string) $punch['user_id']) : (isset($punch['userId']) ? trim((string) $punch['userId']) : '');
        if ($userId === '') {
            return AttendanceDeviceLog::create([
                'device_id' => $device->device_id,
                'user_id' => '',
                'scan_at' => now(),
                'kind' => 'extra',
                'status' => 'invalid',
                'source' => 'device',
                'raw' => $punch,
            ]);
        }

        $userName = isset($punch['user_name']) ? trim((string) $punch['user_name']) : (isset($punch['userName']) ? trim((string) $punch['userName']) : (isset($punch['name']) ? trim((string) $punch['name']) : null));
        $user = AttendanceDeviceUser::firstOrNew(['device_id' => $device->device_id, 'user_id' => $userId]);
        if ($userName !== null && $userName !== '') {
            $user->user_name = $userName;
        }
        $user->last_seen = now();
        $user->save();

        $rawTs = $punch['timestamp'] ?? $punch['scan_at'] ?? $punch['scanAt'] ?? null;
        try {
            $scanAt = $rawTs ? Carbon::parse((string) $rawTs, config('app.timezone'))->timezone(config('app.timezone')) : now();
        } catch (\Throwable) {
            return AttendanceDeviceLog::create([
                'device_id' => $device->device_id,
                'user_id' => $userId,
                'user_name' => $user->user_name,
                'scan_at' => now(),
                'kind' => 'extra',
                'status' => 'invalid',
                'employee_type' => $user->employee_type,
                'employee_id' => $user->employee_id,
                'source' => 'device',
                'raw' => $punch,
            ]);
        }

        $kindRaw = strtolower(trim((string) ($punch['type'] ?? $punch['kind'] ?? 'extra')));
        $kind = match (true) {
            $kindRaw === 'in', $kindRaw === 'masuk' => 'in',
            $kindRaw === 'out', $kindRaw === 'keluar', $kindRaw === 'pulang' => 'out',
            default => 'extra',
        };

        $date = $scanAt->toDateString();
        $dayScans = AttendanceDeviceLog::where('device_id', $device->device_id)
            ->where('user_id', $userId)->whereDate('scan_at', $date)->count() + 1;

        $linked = $user->employee_type && $user->employee_id;
        $log = AttendanceDeviceLog::create([
            'device_id' => $device->device_id,
            'user_id' => $userId,
            'user_name' => $user->user_name,
            'scan_at' => $scanAt,
            'kind' => $kind,
            'status' => $linked ? 'accepted' : 'pending',
            'employee_type' => $linked ? $user->employee_type : null,
            'employee_id' => $linked ? $user->employee_id : null,
            'source' => 'device',
            'day_scans' => $dayScans,
            'lines' => 1,
            'raw' => $punch,
        ]);

        if ($linked) {
            $this->rebuildAttendance($user->employee_type, (int) $user->employee_id, $date);
        }

        return $log;
    }

    /**
     * Susun ulang absensi harian dari log scan yang diterima (scan pertama masuk,
     * scan terakhir >= 30 menit setelah masuk = pulang, sisanya scan tambahan).
     */
    public function rebuildAttendance(string $employeeType, int $employeeId, string $date): ?Attendance
    {
        $logs = AttendanceDeviceLog::where('employee_type', $employeeType)
            ->where('employee_id', $employeeId)
            ->whereIn('status', ['accepted', 'reprocessed'])
            ->whereDate('scan_at', $date)
            ->orderBy('scan_at')
            ->get();
        if ($logs->isEmpty()) {
            return null;
        }

        $times = $logs->map(fn ($l) => $l->scan_at->format('H:i'))->unique()->values();
        $scanTimes = $logs->pluck('scan_at')->sort()->values();
        $first = $scanTimes->first();
        $last = $scanTimes->last();
        $checkIn = $first->format('H:i');
        $checkOut = null;
        if ($scanTimes->count() >= 2 && $first->diffInMinutes($last) >= 30) {
            $checkOut = $last->format('H:i');
        }

        $existing = Attendance::where('employee_type', $employeeType)
            ->where('employee_id', $employeeId)
            ->whereDate('date', $date)
            ->orderByRaw("CASE WHEN shift = 'Pagi' THEN 0 ELSE 1 END")
            ->orderBy('id')
            ->first();

        $payload = [
            'employee_type' => $employeeType,
            'employee_id' => $employeeId,
            'date' => $date,
            'shift' => $existing?->shift ?? 'Pagi',
            'status' => 'Hadir',
            'check_in' => $checkIn,
            'check_out' => $checkOut,
            'taps' => $times->all(),
            'scan_count' => $logs->count(),
            'source' => 'device',
        ];
        if ($existing) {
            if ($existing->status === 'Hadir' && $existing->overtime > 0) {
                $payload['ot_status'] = $existing->ot_status;
            }
            $existing->update($payload);

            return $existing->fresh();
        }

        return Attendance::create($payload);
    }

    /** @return array{reprocessed: int, dates: array<int, string>} */
    public function linkUser(string $deviceId, string $userId, string $employeeType, int $employeeId): array
    {
        $exists = $employeeType === 'abk'
            ? Crew::whereKey($employeeId)->exists()
            : OfficeEmployee::whereKey($employeeId)->exists();
        if (! $exists) {
            throw new InvalidArgumentException('Karyawan tidak ditemukan.');
        }

        $user = AttendanceDeviceUser::firstOrNew(['device_id' => $deviceId, 'user_id' => $userId]);
        $user->employee_type = $employeeType;
        $user->employee_id = $employeeId;
        $user->save();

        $pending = AttendanceDeviceLog::where('device_id', $deviceId)
            ->where('user_id', $userId)
            ->where('status', 'pending')
            ->orderBy('scan_at')->get();
        $dates = [];
        foreach ($pending as $log) {
            $log->update([
                'status' => 'reprocessed',
                'employee_type' => $employeeType,
                'employee_id' => $employeeId,
            ]);
            $dates[$log->scan_at->toDateString()] = true;
        }
        foreach (array_keys($dates) as $date) {
            $this->rebuildAttendance($employeeType, $employeeId, $date);
        }

        return ['reprocessed' => $pending->count(), 'dates' => array_keys($dates)];
    }

    public function unlinkUser(string $deviceId, string $userId): void
    {
        $user = AttendanceDeviceUser::where('device_id', $deviceId)->where('user_id', $userId)->first();
        if ($user) {
            $user->update(['employee_type' => null, 'employee_id' => null]);
        }
    }

    public function pullUsers(AttendanceDevice $device, ?string $from = null, ?string $to = null): int
    {
        $logs = AttendanceDeviceLog::where('device_id', $device->device_id)
            ->whereNotNull('user_id')
            ->when($from, fn ($q) => $q->whereDate('scan_at', '>=', $from))
            ->when($to, fn ($q) => $q->whereDate('scan_at', '<=', $to))
            ->orderBy('scan_at')
            ->get();
        $count = 0;
        foreach ($logs->groupBy('user_id') as $userId => $rows) {
            $last = $rows->last();
            $user = AttendanceDeviceUser::firstOrNew(['device_id' => $device->device_id, 'user_id' => (string) $userId]);
            if (! $user->exists || (! $user->user_name && $last->user_name)) {
                $user->user_name = $user->user_name ?: $last->user_name;
                $active = $rows->whereIn('status', ['accepted', 'reprocessed'])->first();
                if ($active) {
                    $user->employee_type = $active->employee_type;
                    $user->employee_id = $active->employee_id;
                }
                $user->last_seen = $last->scan_at;
                $user->save();
                $count++;
            }
        }

        return $count;
    }

    /** @return array<string, mixed> */
    public function recomputeStats(AttendanceDevice $device): array
    {
        $existing = is_array($device->stats) ? $device->stats : [];
        $users = AttendanceDeviceUser::where('device_id', $device->device_id)->count();
        $logs = AttendanceDeviceLog::where('device_id', $device->device_id)->count();
        $stats = array_merge([
            'user_count' => $users,
            'user_max' => 2000,
            'fp_count' => 0,
            'fp_max' => 10000,
            'face_count' => 0,
            'face_max' => 1000,
            'pv_count' => 0,
            'pv_max' => 1000,
            'idcard_count' => 0,
            'idcard_max' => 2000,
            'all_log_count' => $logs,
            'total_log_max' => 200000,
        ], $existing);
        $stats['user_count'] = $users;
        $stats['all_log_count'] = $logs;
        $stats['at'] = now()->toIso8601String();

        $device->update(['stats' => $stats, 'last_status_at' => now()]);

        return $stats;
    }

    public function enqueueCommand(AttendanceDevice $device, string $code, array $params = [], ?int $userId = null): AttendanceDeviceCommand
    {
        return AttendanceDeviceCommand::create([
            'device_id' => $device->device_id,
            'code' => strtoupper(trim($code)),
            'params' => $params ?: null,
            'status' => 'queued',
            'created_by' => $userId ?? auth()->id(),
        ]);
    }

    /** @return array{device: array<string, mixed>, commands: array<int, array<string, mixed>>} */
    public function pollCommands(string $deviceId, ?string $apiKey): array
    {
        $device = AttendanceDevice::where('device_id', $deviceId)->first();
        if (! $device) {
            throw new InvalidArgumentException('Alat tidak terdaftar.');
        }
        if ($device->protocol === 'api' && (!$apiKey || $apiKey !== $device->api_key)) {
            throw new InvalidArgumentException('API key alat tidak valid.');
        }
        $device->update(['last_seen' => now()]);
        $commands = AttendanceDeviceCommand::where('device_id', $deviceId)->where('status', 'queued')->orderBy('id')->limit(20)->get();
        foreach ($commands as $cmd) {
            $cmd->update(['status' => 'sent']);
        }

        return [
            'device' => ['device_id' => $device->device_id, 'server_time' => now()->toIso8601String()],
            'commands' => $commands->map(fn ($c) => ['id' => $c->id, 'code' => $c->code, 'params' => $c->params])->values()->all(),
        ];
    }

    /**
     * Impor punch CSV dengan format employeeNo,timestamp,type (in/out).
     *
     * @param  array<int, array{employee_no:string, timestamp:string, type:string}>  $punches
     * @return array{accepted:int, unknown:array<int, string>, rows:int}
     */
    public function importPunches(array $punches): array
    {
        $map = [];
        $put = function ($key, array $value) use (&$map) {
            $key = strtolower(trim((string) $key));
            if ($key !== '' && ! isset($map[$key])) {
                $map[$key] = $value;
            }
        };
        $crews = Crew::all();
        $employees = OfficeEmployee::all();
        foreach ($crews as $c) {
            $val = ['type' => 'abk', 'id' => $c->id];
            $put($c->nik, $val);
            $put($c->kode_nik, $val);
            $put('abk:'.$c->id, $val);
        }
        foreach ($employees as $e) {
            $val = ['type' => 'karyawan', 'id' => $e->id];
            $put($e->nik, $val);
            $put('karyawan:'.$e->id, $val);
        }
        // Fallback ID internal (tidak menimpa NIK / prefixed ID yang sudah terdaftar).
        foreach ($crews as $c) {
            $put((string) $c->id, ['type' => 'abk', 'id' => $c->id]);
        }
        foreach ($employees as $e) {
            $put((string) $e->id, ['type' => 'karyawan', 'id' => $e->id]);
        }

        $accepted = 0;
        $unknown = [];
        $groups = [];
        foreach ($punches as $punch) {
            $no = trim((string) ($punch['employee_no'] ?? ''));
            $type = strtolower(trim((string) ($punch['type'] ?? '')));
            $tsRaw = (string) ($punch['timestamp'] ?? '');
            if ($no === '' || ! in_array($type, ['in', 'out'], true)) {
                continue;
            }
            try {
                $ts = Carbon::parse($tsRaw, config('app.timezone'))->timezone(config('app.timezone'));
            } catch (\Throwable) {
                continue;
            }
            $person = $map[strtolower($no)] ?? null;
            if (! $person) {
                $unknown[$no] = true;

                continue;
            }
            $accepted++;
            $date = $ts->toDateString();
            $key = $person['type'].':'.$person['id'].':'.$date;
            $groups[$key] ??= ['person' => $person, 'date' => $date, 'taps' => []];
            $groups[$key]['taps'][] = ['time' => $ts->format('H:i'), 'ts' => $ts, 'type' => $type];
        }

        DB::transaction(function () use ($groups) {
            foreach ($groups as $group) {
                $taps = collect($group['taps'])->sortBy(fn ($t) => $t['ts']->timestamp)->values();
                $first = $taps->first();
                $last = $taps->last();
                $inTap = $taps->firstWhere('type', 'in') ?? $first;
                $checkIn = $inTap['time'];
                $checkOut = null;
                $outTaps = $taps->where('type', 'out')->filter(fn ($t) => $t['ts']->timestamp >= $inTap['ts']->timestamp + 30 * 60);
                if ($outTaps->isNotEmpty()) {
                    $checkOut = $outTaps->last()['time'];
                } elseif ($taps->count() >= 2 && $last['ts']->diffInMinutes($inTap['ts']) >= 30) {
                    $checkOut = $last['time'];
                }

                $person = $group['person'];
                $existing = Attendance::where('employee_type', $person['type'])
                    ->where('employee_id', $person['id'])
                    ->whereDate('date', $group['date'])
                    ->orderByRaw("CASE WHEN shift = 'Pagi' THEN 0 ELSE 1 END")
                    ->orderBy('id')
                    ->first();
                $payload = [
                    'employee_type' => $person['type'],
                    'employee_id' => $person['id'],
                    'date' => $group['date'],
                    'shift' => $existing?->shift ?? 'Pagi',
                    'status' => 'Hadir',
                    'check_in' => $checkIn,
                    'check_out' => $checkOut,
                    'taps' => $taps->pluck('time')->unique()->values()->all(),
                    'scan_count' => $taps->count(),
                    'source' => 'csv',
                ];
                if ($existing) {
                    $existing->update($payload);
                } else {
                    Attendance::create($payload);
                }
            }
        });

        return [
            'accepted' => $accepted,
            'unknown' => array_keys($unknown),
            'rows' => count($groups),
        ];
    }
}
