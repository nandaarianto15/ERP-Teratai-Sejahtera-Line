<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class ItemRequestItem extends Model
{
    public const FULFILLMENT_PENDING = 'pending';
    public const FULFILLMENT_TERPENUHI = 'terpenuhi';
    public const FULFILLMENT_NON_STOK = 'non_stok';

    protected $fillable = [
        'item_request_id',
        'inventory_item_id',
        'item_name',
        'specification',
        'qty',
        'unit',
        'notes',
        'fulfilled_inventory_item_id',
        'fulfilled_location',
        'fulfillment_status',
        'fulfillment_note',
        'fulfilled_at',
    ];

    protected $casts = [
        'qty' => 'float',
        'fulfilled_at' => 'datetime',
    ];

    public function itemRequest()
    {
        return $this->belongsTo(ItemRequest::class, 'item_request_id');
    }

    public function inventoryItem()
    {
        return $this->belongsTo(InventoryItem::class, 'inventory_item_id');
    }

    public function fulfilledInventoryItem()
    {
        return $this->belongsTo(InventoryItem::class, 'fulfilled_inventory_item_id');
    }
}
