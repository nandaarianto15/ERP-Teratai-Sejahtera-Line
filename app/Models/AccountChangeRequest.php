<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class AccountChangeRequest extends Model
{
    protected $table = 'account_change_requests';

    protected $guarded = [];

    protected $casts = [
        'reviewed_at' => 'datetime',
        'payload' => 'array',
    ];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }

    public function requester(): BelongsTo
    {
        return $this->belongsTo(User::class, 'requested_by');
    }

    public function reviewer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'reviewed_by');
    }

    public function typeLabel(): string
    {
        return match ($this->type) {
            'email' => 'Email',
            'role' => 'Role',
            'status' => 'Status Akun',
            'create' => 'Penambahan Akun',
            'update' => 'Perubahan Akun',
            'delete' => 'Penghapusan Akun',
            default => ucfirst((string) $this->type),
        };
    }
}
