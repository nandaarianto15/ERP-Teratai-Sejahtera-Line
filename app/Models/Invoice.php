<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;

class Invoice extends Model
{
    use SoftDeletes;

    public const RECEIVABLE_KEAGENAN = 'keagenan';

    public const RECEIVABLE_SUPPLIER = 'supplier';

    public const RECEIVABLE_CATEGORIES = [self::RECEIVABLE_KEAGENAN, self::RECEIVABLE_SUPPLIER];

    protected $guarded = [];

    protected $casts = [
        'paid_amount' => 'float',
        'due_date' => 'date:Y-m-d',
        'subtotal' => 'float',
        'pph23_amount' => 'float',
        'issue_date' => 'date:Y-m-d',
        'ppn_rate' => 'float',
        'total' => 'float',
        'ppn_amount' => 'float',
        'jasa_total' => 'float',
        'material_total' => 'float',
        'dpp' => 'float',
        'pph_rate' => 'float',
        'dp_applied' => 'float',
        'retention_pct' => 'float',
        'retention_amount' => 'float',
        'tax_invoice_date' => 'date:Y-m-d',
        'paid_at' => 'date:Y-m-d',
    ];

    /**
     * Kategori piutang bawaan bila tidak dipilih pengguna:
     * voyage beraktivitas keagenan/agency atau customer sektor pelayaran/keagenan
     * masuk "keagenan"; selebihnya "supplier".
     */
    public static function defaultReceivableCategory(?int $customerId, ?int $voyageId = null): string
    {
        if ($voyageId) {
            $activity = strtolower((string) Voyage::whereKey($voyageId)->value('activity_type'));
            if (in_array($activity, ['keagenan', 'agency'], true)) {
                return self::RECEIVABLE_KEAGENAN;
            }
        }

        if ($customerId) {
            $notes = strtolower((string) Customer::whereKey($customerId)->value('notes'));
            if (str_contains($notes, 'pelayaran') || str_contains($notes, 'keagenan')) {
                return self::RECEIVABLE_KEAGENAN;
            }
        }

        return self::RECEIVABLE_SUPPLIER;
    }

    /**
     * Pakai kategori yang dikirim bila valid; jika kosong/tidak valid pakai aturan bawaan.
     */
    public static function resolveReceivableCategory(?string $category, ?int $customerId, ?int $voyageId = null): string
    {
        if (in_array($category, self::RECEIVABLE_CATEGORIES, true)) {
            return $category;
        }

        return self::defaultReceivableCategory($customerId, $voyageId);
    }

    public function customer()
    {
        return $this->belongsTo(Customer::class);
    }

    public function items()
    {
        return $this->hasMany(InvoiceItem::class);
    }

    public function payments()
    {
        return $this->hasMany(Payment::class);
    }

    public function voyage()
    {
        return $this->belongsTo(Voyage::class);
    }

    public function vessel()
    {
        return $this->belongsTo(Vessel::class);
    }

    public function creator()
    {
        return $this->belongsTo(User::class, 'created_by');
    }
}
