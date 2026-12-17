<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class BbmProduct extends Model
{
    protected $guarded = [];

    protected $casts = [
        'price_per_liter' => 'float',
        'cost_per_liter' => 'float',
        'stock_liters' => 'float',
        'min_stock' => 'float',
        'is_active' => 'boolean',
    ];
}
