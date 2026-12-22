<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class VoyageStatusOption extends Model
{
    protected $table = 'voyage_statuses';

    protected $guarded = [];

    protected $casts = [
        'is_system' => 'boolean',
        'is_active' => 'boolean',
        'sort_order' => 'integer',
    ];
}
