<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class EmployeeAdvance extends Model
{
    protected $guarded = [];

    protected $casts = [
        'date' => 'date:Y-m-d',
        'amount' => 'float',
        'installment' => 'float',
        'remaining' => 'float',
        'history' => 'array',
    ];
}
