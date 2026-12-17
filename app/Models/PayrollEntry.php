<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class PayrollEntry extends Model
{
    protected $guarded = [];

    protected $casts = [
        'bpjs' => 'float',
        'bpjs_kes_kar' => 'float',
        'bpjs_kes_per' => 'float',
        'bpjs_tk_kar' => 'float',
        'bpjs_tk_per' => 'float',
        'bruto' => 'float',
        'allowances_json' => 'array',
        'overtime_hours' => 'float',
        'overtime_pay' => 'float',
        'unpaid_days' => 'integer',
        'unpaid_pot' => 'float',
        'kasbon_pot' => 'float',
        'deductions_manual' => 'float',
        'hadir_days' => 'integer',
        'pph_gross_up' => 'boolean',
        'paid_at' => 'date:Y-m-d',
        'slip_received_at' => 'date:Y-m-d',
        'pph21' => 'float',
        'potongan_lain' => 'float',
        'borongan_insentif' => 'float',
        'total' => 'float',
        'gaji_pokok' => 'float',
        'tunjangan' => 'float',
        'thr_base' => 'float',
        'masa_bulan' => 'integer',
    ];

    public function employee()
    {
        return $this->person_type === 'abk'
            ? Crew::find($this->crew_id)
            : OfficeEmployee::find($this->employee_id);
    }

    public function isGaji(): bool
    {
        return ($this->type ?? 'Gaji') === 'Gaji';
    }

    public function period()
    {
        return $this->belongsTo(PayrollPeriod::class, 'period_id');
    }
}
