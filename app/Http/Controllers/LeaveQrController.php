<?php

namespace App\Http\Controllers;

use App\Enums\CrewRank;
use App\Models\Crew;
use App\Models\LeaveQrToken;
use App\Models\LeaveRequest;
use App\Models\OfficeEmployee;
use App\Models\Setting;
use App\Services\AuditService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Pengajuan cuti/izin lewat QR: HR menerbitkan QR (berlaku 12 jam),
 * karyawan/ABK scan QR lalu mengisi form pengajuan dari ponsel.
 */
class LeaveQrController extends Controller
{
    private const LEAVE_TYPES = ['Tahunan', 'Sakit', 'Izin', 'Melahirkan', 'Cuti Besar', 'Unpaid'];

    /** HR menerbitkan QR baru; QR lama yang masih aktif otomatis dicabut. */
    public function issue(Request $request): RedirectResponse|JsonResponse
    {
        Gate::authorize('hr.crew');

        $token = DB::transaction(function () use ($request) {
            LeaveQrToken::whereNull('revoked_at')
                ->where('expires_at', '>', now())
                ->update(['revoked_at' => now()]);

            $created = LeaveQrToken::create([
                'token' => bin2hex(random_bytes(24)),
                'created_by' => $request->user()?->id,
                'expires_at' => now()->addHours(LeaveQrToken::VALID_HOURS),
            ]);

            AuditService::log(
                'created',
                'leave_qr_token',
                $created->id,
                null,
                ['expires_at' => $created->expires_at?->toDateTimeString()],
                'QR pengajuan cuti diterbitkan (berlaku '.LeaveQrToken::VALID_HOURS.' jam)'
            );

            return $created;
        });

        $payload = [
            'message' => 'QR pengajuan cuti berhasil diterbitkan. Berlaku '.LeaveQrToken::VALID_HOURS.' jam.',
            'token' => $token->token,
            'expires_at' => $token->expires_at?->toIso8601String(),
        ];

        if ($request->expectsJson()) {
            return response()->json($payload, 201);
        }

        return back()->with('success', $payload['message']);
    }

    /** Halaman publik pengajuan cuti (target scan QR). */
    public function show(Request $request, string $token): Response
    {
        $qr = LeaveQrToken::findActive($token);
        $latest = LeaveQrToken::where('token', $token)->first();
        $valid = $qr !== null;

        $people = $valid ? $this->peopleOptions() : [];
        $jatah = (int) (Setting::where('key', 'CUTI_JATAH')->value('value') ?: 12);
        $used = [];
        if ($valid) {
            $used = LeaveRequest::where('type', 'Tahunan')
                ->whereIn('status', ['Disetujui', 'Disetujui Atasan'])
                ->get()
                ->groupBy(fn ($l) => $l->employee_type.':'.$l->employee_id)
                ->map(fn ($rows) => (int) $rows->sum('days'))
                ->all();
        }

        $submitted = $request->session()->get('leave_qr_submitted');

        return Inertia::render('Leave/Apply', [
            'valid' => $valid,
            'token' => $token,
            'expiresAt' => $qr?->expires_at?->toIso8601String() ?? $latest?->expires_at?->toIso8601String(),
            'expiresAtLabel' => $qr?->expires_at?->timezone('Asia/Makassar')->format('d M Y, H:i').' WITA',
            'expired' => ! $valid && $latest !== null && ($latest->revoked_at !== null || $latest->expires_at?->isPast()),
            'people' => $people,
            'leaveTypes' => self::LEAVE_TYPES,
            'jatah' => $jatah,
            'usedByKey' => $used,
            'submitted' => is_array($submitted) ? $submitted : null,
            'today' => now()->toDateString(),
        ]);
    }

    /** Simpan pengajuan cuti dari form publik. */
    public function store(Request $request, string $token): RedirectResponse
    {
        $qr = LeaveQrToken::findActive($token);
        if (! $qr) {
            return redirect()->route('leave.qr.apply', $token)
                ->with('error', 'QR sudah kedaluwarsa atau tidak berlaku. Minta HR menerbitkan QR baru.');
        }

        $data = $request->validate([
            'employee_type' => ['required', 'in:abk,karyawan'],
            'employee_id' => ['required', 'integer'],
            'type' => ['required', 'in:'.implode(',', self::LEAVE_TYPES)],
            'from_date' => ['required', 'date', 'after_or_equal:today'],
            'to_date' => ['required', 'date', 'after_or_equal:from_date'],
            'note' => ['nullable', 'string', 'max:500'],
            'file_url' => ['nullable', 'string', 'max:255'],
        ], [
            'from_date.after_or_equal' => 'Tanggal mulai tidak boleh sebelum hari ini.',
            'to_date.after_or_equal' => 'Tanggal selesai harus sama atau setelah tanggal mulai.',
        ]);

        $exists = $data['employee_type'] === 'abk'
            ? Crew::whereKey($data['employee_id'])->where('status', 'aktif')->exists()
            : OfficeEmployee::whereKey($data['employee_id'])->where('status', 'aktif')->exists();

        if (! $exists) {
            return back()->withInput()->withErrors(['employee_id' => 'Pekerja tidak ditemukan atau tidak berstatus aktif.']);
        }

        $days = $this->leaveDays($data['from_date'], $data['to_date']);
        $overlap = LeaveRequest::where('employee_type', $data['employee_type'])
            ->where('employee_id', $data['employee_id'])->where('status', '!=', 'Ditolak')
            ->whereDate('from_date', '<=', $data['to_date'])->whereDate('to_date', '>=', $data['from_date'])->exists();
        if ($overlap) {
            return back()->withInput()->withErrors(['from_date' => 'Tanggal cuti/izin bertumpang tindih dengan pengajuan lain yang masih aktif.']);
        }

        if ($data['type'] === 'Tahunan') {
            $jatah = (int) (Setting::where('key', 'CUTI_JATAH')->value('value') ?: 12);
            $used = (int) LeaveRequest::where('employee_type', $data['employee_type'])->where('employee_id', $data['employee_id'])
                ->where('type', 'Tahunan')->whereIn('status', ['Disetujui', 'Disetujui Atasan'])->sum('days');
            if ($used + $days > $jatah) {
                return back()->withInput()->withErrors(['type' => "Saldo cuti tahunan tidak cukup (jatah {$jatah}, terpakai {$used}, diminta {$days})."]);
            }
        }

        if (in_array($data['type'], ['Sakit', 'Unpaid'], true) && trim((string) ($data['note'] ?? '')) === '') {
            return back()->withInput()->withErrors(['note' => 'Keterangan wajib diisi untuk cuti Sakit atau Unpaid.']);
        }

        $leave = LeaveRequest::create([
            ...$data,
            'days' => $days,
            'status' => 'Diajukan',
            'created_by' => null,
            'qr_token_id' => $qr->id,
        ]);

        AuditService::log('created', 'leave_request', $leave->id, null, $leave->toArray(), "Pengajuan cuti/izin via QR {$days} hari: {$data['type']}");

        $name = $data['employee_type'] === 'abk'
            ? Crew::whereKey($data['employee_id'])->value('name')
            : OfficeEmployee::whereKey($data['employee_id'])->value('name');

        return redirect()->route('leave.qr.apply', $token)->with('leave_qr_submitted', [
            'id' => $leave->id,
            'name' => $name,
            'type' => $leave->type,
            'from_date' => $leave->from_date?->toDateString(),
            'to_date' => $leave->to_date?->toDateString(),
            'days' => $leave->days,
            'status' => $leave->status,
        ]);
    }

    private function leaveDays(string $from, string $to): int
    {
        return (int) (\Carbon\Carbon::parse($from)->diffInDays(\Carbon\Carbon::parse($to)) + 1);
    }

    private function peopleOptions(): array
    {
        $crew = Crew::where('status', 'aktif')->orderBy('name')->get()->map(fn (Crew $c) => [
            'key' => 'abk:'.$c->id,
            'type' => 'abk',
            'id' => $c->id,
            'name' => $c->name,
            'category' => 'ABK / Awak Kapal',
            'role' => CrewRank::tryFrom($c->rank)?->label() ?? $c->rank,
        ]);

        $employees = OfficeEmployee::where('status', 'aktif')->orderBy('name')->get()->map(fn (OfficeEmployee $e) => [
            'key' => 'karyawan:'.$e->id,
            'type' => 'karyawan',
            'id' => $e->id,
            'name' => $e->name,
            'category' => 'Karyawan Kantor',
            'role' => $e->position,
        ]);

        return $crew->concat($employees)->values()->all();
    }
}
