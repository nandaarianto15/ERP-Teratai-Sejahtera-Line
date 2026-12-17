<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class PeriodClosure extends Model
{
    protected $guarded = [];

    protected $casts = [
        'snapshot' => 'array',
        'closed_at' => 'datetime',
        'reopened_at' => 'datetime',
    ];

    /** Apakah periode (YYYY-MM dari tanggal) sedang dikunci tutup buku? */
    public static function isLocked($date = null): bool
    {
        if ($date instanceof \DateTimeInterface) {
            $date = $date->format('Y-m-d');
        }
        $date = $date ?: now()->toDateString();
        $ym = substr((string) $date, 0, 7);
        $year = substr((string) $date, 0, 4);
        try {
            if (! \Illuminate\Support\Facades\Schema::hasTable('period_closures')) {
                return false;
            }

            return static::where('status', 'closed')
                ->where(function ($q) use ($ym, $year) {
                    $q->where(fn ($m) => $m->where('type', 'month')->where('period', $ym))
                        ->orWhere(fn ($y) => $y->where('type', 'year')->where('period', 'like', $year.'-%'));
                })->exists();
        } catch (\Throwable) {
            return false;
        }
    }
}
