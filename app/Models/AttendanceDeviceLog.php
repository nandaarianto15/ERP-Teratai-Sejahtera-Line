<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class AttendanceDeviceLog extends Model
{
    protected $guarded = [];

    protected $casts = [
        'scan_at' => 'datetime',
        'raw' => 'array',
    ];
}
