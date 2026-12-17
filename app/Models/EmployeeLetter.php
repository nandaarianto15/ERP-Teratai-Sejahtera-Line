<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class EmployeeLetter extends Model
{
    protected $guarded = [];

    protected $casts = [
        'tanggal' => 'date:Y-m-d',
        'contract_start' => 'date:Y-m-d',
        'contract_end' => 'date:Y-m-d',
    ];
}
