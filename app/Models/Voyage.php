<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;

class Voyage extends Model
{
    use SoftDeletes;

    protected $guarded = [];

    protected $casts = [
        'actual_arrival' => 'datetime',
        'spal_date' => 'date:Y-m-d',
        'dsr_date' => 'date:Y-m-d',
        'freight_rate' => 'float',
        'demurrage_per_day' => 'float',
        'dsr_mt' => 'float',
        'actual_departure' => 'datetime',
        'estimated_arrival' => 'datetime',
        'planned_departure' => 'datetime',
        'vessel_filling_started_at' => 'datetime',
    ];

    public function vessel()
    {
        return $this->belongsTo(Vessel::class);
    }

    public function tugboat()
    {
        return $this->belongsTo(Vessel::class, 'tugboat_id');
    }

    public function barge()
    {
        return $this->belongsTo(Vessel::class, 'barge_id');
    }

    public function cargo()
    {
        return $this->hasMany(VoyageCargo::class);
    }

    public function documents()
    {
        return $this->belongsToMany(Document::class, 'document_voyage_links')->withTimestamps();
    }

    public function checklists()
    {
        return $this->hasMany(VoyageChecklist::class);
    }

    public function events()
    {
        return $this->hasMany(VoyageEvent::class);
    }

    public function safetyChecks()
    {
        return $this->hasMany(VoyageSafetyCheck::class);
    }

    public function relationships()
    {
        return $this->hasMany(VesselRelationship::class);
    }

    public function invoices()
    {
        return $this->hasMany(Invoice::class);
    }

    public function bills()
    {
        return $this->hasMany(Bill::class);
    }

    public function fuelLogs()
    {
        return $this->hasMany(FuelLog::class);
    }

    public function customer()
    {
        return $this->belongsTo(Customer::class);
    }

    public function kapten()
    {
        return $this->belongsTo(User::class, 'kapten_id');
    }

    public function approvals()
    {
        return $this->morphMany(Approval::class, 'approvable');
    }

    public function agencyAppointments()
    {
        return $this->hasMany(AgencyAppointment::class);
    }

    /**
     * Perjalanan yang ditugaskan kepada kapten:
     * 1) voyages.kapten_id terisi dan sama dengan akun kapten; ATAU
     * 2) voyages.kapten_id kosong (data lama) dan crew milik kapten memiliki
     *    CrewAssignment aktif pada kapal utama voyage, atau pada tugboat/tongkang
     *    voyage (melalui vessel_relationships).
     */
    public function scopeVisibleToKapten(Builder $query, User $user): Builder
    {
        $userId = (int) $user->getKey();
        $crewIds = $user->kaptenCrewIds();
        $vesselIds = [];

        if ($crewIds !== []) {
            $vesselIds = CrewAssignment::query()
                ->whereIn('crew_id', $crewIds)
                ->where('status', 'aktif')
                ->pluck('vessel_id')
                ->map(fn ($id) => (int) $id)
                ->unique()
                ->values()
                ->all();
        }

        return $query->where(function (Builder $q) use ($userId, $vesselIds) {
            $q->where('voyages.kapten_id', $userId);

            if ($vesselIds !== []) {
                $q->orWhere(function (Builder $fallback) use ($vesselIds) {
                    $fallback->whereNull('voyages.kapten_id')
                        ->where(function (Builder $vesselScope) use ($vesselIds) {
                            $vesselScope->whereIn('voyages.vessel_id', $vesselIds)
                                ->orWhereHas('relationships', function (Builder $relationship) use ($vesselIds) {
                                    $relationship->whereIn('tugboat_id', $vesselIds)
                                        ->orWhereIn('barge_id', $vesselIds);
                                });
                        });
                });
            }
        });
    }

    public function isAssignedToKapten(User $user): bool
    {
        if ($this->kapten_id !== null) {
            return (int) $this->kapten_id === (int) $user->getKey();
        }

        return static::query()
            ->whereKey($this->getKey())
            ->visibleToKapten($user)
            ->exists();
    }
}
