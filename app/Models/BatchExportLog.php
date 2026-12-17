<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class BatchExportLog extends Model
{
    protected $table = 'batch_export_logs';

    public $timestamps = false;

    protected $guarded = [];

    protected $casts = [
        'params' => 'array',
        'created_at' => 'datetime',
    ];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
