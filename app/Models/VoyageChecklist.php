<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class VoyageChecklist extends Model
{
    protected $guarded = [];

    protected $casts = [
        'evidence_lat' => 'float',
        'evidence_lng' => 'float',
        'evidence_captured_at' => 'datetime',
    ];

    public function requirement()
    {
        return $this->belongsTo(DocumentRequirement::class, 'requirement_id');
    }

    public function hasEvidence(): bool
    {
        return filled($this->evidence_path);
    }
}
