<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class LeaveRequest extends Model
{
    protected $guarded = [];

    protected $casts = [
        'from_date' => 'date:Y-m-d',
        'to_date' => 'date:Y-m-d',
        'supervisor_approved_at' => 'date:Y-m-d',
        'approved_at' => 'date:Y-m-d',
        'days' => 'integer',
    ];
}
