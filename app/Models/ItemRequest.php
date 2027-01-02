<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class ItemRequest extends Model
{
    public const STATUS_DIAJUKAN = 'diajukan';
    public const STATUS_DISETUJUI = 'disetujui';
    public const STATUS_DITOLAK = 'ditolak';
    public const STATUS_SELESAI = 'selesai';

    /** @deprecated Status lama (dua tahap persetujuan); dipertahankan hanya untuk pemetaan data lama. */
    public const STATUS_DISETUJUI_ATASAN = 'disetujui_atasan';
    /** @deprecated Status lama; dipetakan ke disetujui. */
    public const STATUS_DIPROSES = 'diproses';

    public const PRIORITY_NORMAL = 'normal';
    public const PRIORITY_MENDESAK = 'mendesak';

    /** Status final yang berlaku (satu tahap persetujuan). @var list<string> */
    public const STATUSES = [
        self::STATUS_DIAJUKAN,
        self::STATUS_DISETUJUI,
        self::STATUS_DITOLAK,
        self::STATUS_SELESAI,
    ];

    /** @var array<string, string> */
    public const STATUS_LABELS = [
        self::STATUS_DIAJUKAN => 'Menunggu Persetujuan',
        self::STATUS_DISETUJUI => 'Disetujui',
        self::STATUS_DITOLAK => 'Ditolak',
        self::STATUS_SELESAI => 'Selesai',
    ];

    /** Pemetaan status lama ke status baru. @var array<string, string> */
    public const LEGACY_STATUS_MAP = [
        'disetujui_atasan' => self::STATUS_DISETUJUI,
        'diproses' => self::STATUS_DISETUJUI,
    ];

    /** Kelompok status di database (termasuk nilai lama) untuk tiap status final. @var array<string, list<string>> */
    public const STATUS_GROUPS = [
        self::STATUS_DIAJUKAN => [self::STATUS_DIAJUKAN],
        self::STATUS_DISETUJUI => [self::STATUS_DISETUJUI, 'disetujui_atasan', 'diproses'],
        self::STATUS_DITOLAK => [self::STATUS_DITOLAK],
        self::STATUS_SELESAI => [self::STATUS_SELESAI],
    ];

    protected $fillable = [
        'request_no',
        'requester_id',
        'vessel_id',
        'needed_date',
        'priority',
        'purpose',
        'notes',
        'status',
        'rejection_reason',
        'atasan_approved_by',
        'atasan_approved_at',
        'fulfilled_by',
        'fulfilled_at',
        'fulfillment_notes',
    ];

    protected $casts = [
        'needed_date' => 'date:Y-m-d',
        'atasan_approved_at' => 'datetime',
        'final_approved_at' => 'datetime',
        'fulfilled_at' => 'datetime',
    ];

    /** Normalisasi status lama ke status baru. */
    public static function normalizeStatus(?string $status): string
    {
        $status = (string) $status;

        return self::LEGACY_STATUS_MAP[$status] ?? $status;
    }

    public static function statusLabel(?string $status): string
    {
        $normalized = self::normalizeStatus($status);

        return self::STATUS_LABELS[$normalized] ?? (string) $status;
    }

    /** Daftar nilai status mentah di database yang termasuk status final tertentu. @return list<string> */
    public static function statusGroup(string $status): array
    {
        $normalized = self::normalizeStatus($status);

        return self::STATUS_GROUPS[$normalized] ?? [$normalized];
    }

    public function normalizedStatus(): string
    {
        return self::normalizeStatus($this->status);
    }

    public function requester()
    {
        return $this->belongsTo(User::class, 'requester_id');
    }

    public function vessel()
    {
        return $this->belongsTo(Vessel::class, 'vessel_id');
    }

    public function items()
    {
        return $this->hasMany(ItemRequestItem::class, 'item_request_id');
    }

    /** Penyetuju tunggal (kolom atasan_approved_* dipakai sebagai kolom persetujuan). */
    public function approver()
    {
        return $this->belongsTo(User::class, 'atasan_approved_by');
    }

    /** @deprecated alias lama untuk approver(). */
    public function atasanApprover()
    {
        return $this->approver();
    }

    /** Fallback data lama yang hanya memiliki final_approved_*. */
    public function finalApprover()
    {
        return $this->belongsTo(User::class, 'final_approved_by');
    }

    public function fulfiller()
    {
        return $this->belongsTo(User::class, 'fulfilled_by');
    }
}
