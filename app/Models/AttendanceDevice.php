<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class AttendanceDevice extends Model
{
    protected $guarded = [];

    protected $casts = [
        'last_seen' => 'datetime',
        'last_status_at' => 'datetime',
        'info' => 'array',
        'stats' => 'array',
        'settings' => 'array',
        'is_active' => 'boolean',
    ];

    public function users()
    {
        return $this->hasMany(AttendanceDeviceUser::class, 'device_id', 'device_id');
    }

    public function logs()
    {
        return $this->hasMany(AttendanceDeviceLog::class, 'device_id', 'device_id');
    }

    public function commands()
    {
        return $this->hasMany(AttendanceDeviceCommand::class, 'device_id', 'device_id');
    }
}
