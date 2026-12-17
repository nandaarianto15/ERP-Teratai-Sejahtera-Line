<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class AttendanceDeviceCommand extends Model
{
    protected $guarded = [];

    protected $casts = [
        'params' => 'array',
    ];
}
