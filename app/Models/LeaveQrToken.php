<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class LeaveQrToken extends Model
{
    public const VALID_HOURS = 12;

    protected $guarded = [];

    protected $casts = [
        'expires_at' => 'datetime',
        'revoked_at' => 'datetime',
    ];

    public function issuer()
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function isActive(): bool
    {
        return $this->revoked_at === null && $this->expires_at !== null && $this->expires_at->isFuture();
    }

    public static function findActive(string $token): ?self
    {
        return static::where('token', $token)
            ->whereNull('revoked_at')
            ->where('expires_at', '>', now())
            ->first();
    }
}
