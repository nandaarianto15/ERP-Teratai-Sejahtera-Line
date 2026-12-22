<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class BbmTransaction extends Model
{
    protected $guarded = [];

    protected $casts = [
        'date' => 'date:Y-m-d',
        'qty_liters' => 'float',
        'price_per_liter' => 'float',
        'total' => 'float',
        'paid_at' => 'date:Y-m-d',
    ];

    public function product()
    {
        return $this->belongsTo(BbmProduct::class, 'bbm_product_id');
    }

    public function user()
    {
        return $this->belongsTo(User::class);
    }

    public function invoice()
    {
        return $this->belongsTo(Invoice::class);
    }
}
