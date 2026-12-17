<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;

class OfficeEmployee extends Model
{
    use SoftDeletes;

    protected $guarded = [];

    protected $casts = [
        'join_date' => 'date:Y-m-d',
        'birth_date' => 'date:Y-m-d',
        'contract_end' => 'date:Y-m-d',
        'last_contract_start' => 'date:Y-m-d',
        'base_salary' => 'float',
        'allowances' => 'float',
        'dependents' => 'integer',
    ];
}
