<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Attendance extends Model
{
    protected $guarded = [];

    protected $casts = [
        'date' => 'date:Y-m-d',
        'overtime' => 'float',
        'taps' => 'array',
        'scan_count' => 'integer',
    ];
}
