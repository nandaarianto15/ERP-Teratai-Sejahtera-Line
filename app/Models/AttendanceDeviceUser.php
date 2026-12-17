<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class AttendanceDeviceUser extends Model
{
    protected $guarded = [];

    protected $casts = [
        'last_seen' => 'datetime',
    ];
}
