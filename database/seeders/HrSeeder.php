<?php

namespace Database\Seeders;

use App\Enums\CrewMovementType;
use App\Enums\CrewRank;
use App\Models\Attendance;
use App\Models\Crew;
use App\Models\CrewAssignment;
use App\Models\CrewCertificate;
use App\Models\CrewMovement;
use App\Models\EmployeeAdvance;
use App\Models\EmployeeLetter;
use App\Models\HoursOfRestLog;
use App\Models\LeaveRequest;
use App\Models\OfficeEmployee;
use App\Models\SijilRequest;
use App\Models\Training;
use App\Services\CrewComplianceService;
use Database\Seeders\Concerns\SeedsTerataiData;
use Illuminate\Database\Seeder;
use Illuminate\Support\Str;

class HrSeeder extends Seeder
{
    use SeedsTerataiData;

    public function run(): void
    {
        $hr = $this->user('hr');
        $tug = $this->tug();
        $barge = $this->barge();
        $crews = [];

        // --- 11 awak TB Syukur 01 (memenuhi matriks CrewCompliance: 11 jabatan wajib) ---
        $crewRanks = [
            ['nakhoda', 'Capt. Bambang Setiawan', 12500000],
            ['mualim_i', 'Andi Wijaya', 8500000],
            ['mualim_ii', 'Rizky Pratama', 7500000],
            ['kkm', 'Sugianto', 10500000],
            ['masinis_ii', 'Dedi Kurniawan', 8000000],
            ['masinis_iii', 'Fajar Nugroho', 7000000],
            ['juru_mudi_1', 'Agus Salim', 5200000],
            ['juru_mudi_2', 'Hendra Gunawan', 5000000],
            ['juru_mudi_3', 'Slamet Riyadi', 4900000],
            ['juru_minyak', 'Bayu Adi Saputra', 5200000],
            ['juru_masak', 'Joko Susilo', 4800000],
        ];

        foreach ($crewRanks as $idx => [$rankSlug, $name, $salary]) {
            $rank = CrewRank::from($rankSlug);
            $crew = Crew::updateOrCreate(['name' => $name], [
                'kode_nik' => 'TSL-C'.str_pad((string) ($idx + 1), 3, '0', STR_PAD_LEFT),
                'name_ktp' => $name,
                'nik' => '6471'.str_pad((string) (1000000000 + $idx * 7919), 10, '0', STR_PAD_LEFT),
                'birth_place' => 'Samarinda',
                'birth_date' => now()->subYears(30 + $idx)->subDays($idx * 37)->toDateString(),
                'gender' => 'L',
                'religion' => 'Islam',
                'mother_name' => 'Siti Aminah',
                'bank_account' => '0000-TSL-C'.str_pad((string) ($idx + 1), 3, '0', STR_PAD_LEFT),
                'address' => 'Samarinda, Kalimantan Timur',
                'phone' => '0812-5500-'.str_pad((string) ($idx + 1), 4, '0', STR_PAD_LEFT),
                'seafarer_code' => 'TSL-SC-'.str_pad((string) ($idx + 1), 4, '0', STR_PAD_LEFT),
                'sccw' => 'ANT IV M',
                'no_pkl' => 'TSL-PKL-'.str_pad((string) ($idx + 1), 4, '0', STR_PAD_LEFT),
                'rank' => $rank->value,
                'base_salary' => $salary,
                'allowances' => 500000,
                'status' => 'aktif',
                'employment_type' => $idx % 3 === 0 ? 'PKWTT' : 'PKWT',
                'ptkp_status' => $idx % 2 === 0 ? 'K/1' : 'TK/0',
                'dependents' => $idx % 2,
                'joined_on' => now()->subMonths(8 + $idx)->toDateString(),
                'contract_end' => now()->addMonths(10)->toDateString(),
            ]);
            $crews[] = $crew;

            CrewAssignment::updateOrCreate(
                ['crew_id' => $crew->id, 'status' => 'aktif'],
                [
                    'vessel_id' => $tug->id,
                    'role' => $rank->label(),
                    'start_date' => now()->subMonths(6)->toDateString(),
                    'end_date' => null,
                ]
            );

            CrewCertificate::updateOrCreate(
                ['crew_id' => $crew->id, 'cert_type' => 'buku_pelaut'],
                [
                    'number' => 'TSL-BP-'.str_pad((string) ($idx + 1), 4, '0', STR_PAD_LEFT),
                    'issued_at' => now()->subYears(2)->toDateString(),
                    'has_expiry' => true,
                    'expiry_date' => now()->addYears(2)->toDateString(),
                ]
            );
            $required = CrewComplianceService::RANK_CERTIFICATES[$rankSlug] ?? [];
            foreach ($required as $certType) {
                CrewCertificate::updateOrCreate(
                    ['crew_id' => $crew->id, 'cert_type' => $certType],
                    [
                        'number' => strtoupper($certType).'-'.str_pad((string) ($idx + 1), 3, '0', STR_PAD_LEFT),
                        'issued_at' => now()->subYears(1)->toDateString(),
                        'has_expiry' => true,
                        'expiry_date' => now()->addYears(3)->toDateString(),
                    ]
                );
            }

            CrewMovement::firstOrCreate(
                ['crew_id' => $crew->id, 'type' => CrewMovementType::SignOn->value],
                [
                    'vessel_id' => $tug->id,
                    'role' => $rank->label(),
                    'movement_date' => now()->subMonths(6)->toDateString(),
                    'no_surat' => 'TSL-ON-'.str_pad((string) ($idx + 1), 4, '0', STR_PAD_LEFT),
                    'notes' => 'Sign ON awal',
                ]
            );
        }

        // Dua awak tambahan untuk BG Syukur 03.
        foreach ([['juru_mudi_1', 'Muhammad Iqbal', 5000000], ['juru_masak', 'Rudi Hartono', 4700000]] as $j => [$rankSlug, $name, $salary]) {
            $rank = CrewRank::from($rankSlug);
            $crew = Crew::updateOrCreate(['name' => $name], [
                'kode_nik' => 'TSL-B'.str_pad((string) ($j + 1), 3, '0', STR_PAD_LEFT),
                'nik' => '6471'.str_pad((string) (2000000000 + $j * 3571), 10, '0', STR_PAD_LEFT),
                'birth_place' => 'Samarinda',
                'birth_date' => now()->subYears(28 + $j)->toDateString(),
                'gender' => 'L',
                'religion' => 'Islam',
                'address' => 'Samarinda, Kalimantan Timur',
                'seafarer_code' => 'TSL-SCB-'.str_pad((string) ($j + 1), 4, '0', STR_PAD_LEFT),
                'rank' => $rank->value,
                'base_salary' => $salary,
                'status' => 'aktif',
                'employment_type' => 'PKWT',
                'joined_on' => now()->subMonths(5)->toDateString(),
                'contract_end' => now()->addMonths(7)->toDateString(),
            ]);
            $crews[] = $crew;
            CrewAssignment::updateOrCreate(
                ['crew_id' => $crew->id, 'status' => 'aktif'],
                ['vessel_id' => $barge->id, 'role' => $rank->label(), 'start_date' => now()->subMonths(5)->toDateString()]
            );
            CrewCertificate::updateOrCreate(
                ['crew_id' => $crew->id, 'cert_type' => 'buku_pelaut'],
                ['number' => 'TSL-BP-B'.str_pad((string) ($j + 1), 3, '0', STR_PAD_LEFT), 'has_expiry' => true, 'expiry_date' => now()->addYears(2)->toDateString()]
            );
        }

        // --- Karyawan kantor (PKWTT & PKWT) ---
        $offices = [
            ['Siti Rahmawati', 'Direktur Utama', 'Direksi', 25000000, 'PKWTT'],
            ['Budi Santoso', 'Kepala Operasional', 'Operasional', 12000000, 'PKWTT'],
            ['Dewi Lestari', 'Staf Keuangan', 'Keuangan', 7500000, 'PKWTT'],
            ['Bagus Prakoso', 'Akuntan', 'Keuangan', 8000000, 'PKWTT'],
            ['Nurul Hidayah', 'Admin Gudang', 'Operasional', 5500000, 'PKWT'],
            ['Yusuf Maulana', 'HR & GA', 'Umum', 7000000, 'PKWTT'],
            ['Rina Kartika', 'Staf Dokumen', 'Operasional', 6000000, 'PKWT'],
            ['Rizky Ramadhan', 'IT Support', 'Umum', 6500000, 'PKWT'],
        ];
        $employees = [];
        foreach ($offices as $i => [$name, $position, $dept, $salary, $type]) {
            $employees[] = OfficeEmployee::updateOrCreate(['name' => $name], [
                'nik' => '6471'.str_pad((string) (3000000000 + $i * 6151), 10, '0', STR_PAD_LEFT),
                'npwp' => sprintf('8%d.%03d.%03d.000-%03d', 10 + $i, 100 + $i, 200 + $i, 300 + $i),
                'position' => $position,
                'department' => $dept,
                'join_date' => now()->subYears(1 + ($i % 4))->toDateString(),
                'status' => 'aktif',
                'employment_type' => $type,
                'ptkp_status' => $i % 2 === 0 ? 'K/1' : 'TK/0',
                'dependents' => $i % 2,
                'base_salary' => $salary,
                'allowances' => 750000,
                'birth_date' => now()->subYears(28 + $i)->toDateString(),
                'gender' => $i % 2 === 0 ? 'P' : 'L',
                'marital' => 'Kawin',
                'education' => 'S1',
                'contract_end' => $type === 'PKWT' ? now()->addMonths(8)->toDateString() : null,
                'phone' => '0813-5500-'.str_pad((string) ($i + 1), 4, '0', STR_PAD_LEFT),
                'address' => 'Samarinda, Kalimantan Timur',
                'bank_account' => '0000-TSL-E'.str_pad((string) ($i + 1), 3, '0', STR_PAD_LEFT),
            ]);
        }

        Training::updateOrCreate(['title' => 'Basic Safety Training (BST) Refresher'], [
            'date' => now()->subDays(20)->toDateString(),
            'provider' => 'Balai Pelatihan Pelayaran Samarinda',
            'participants' => array_map(fn ($c) => $c->name, array_slice($crews, 0, 6)),
            'status' => 'Selesai',
            'notes' => 'Refresher BST untuk awak TB Syukur 01.',
            'created_by' => $hr->id,
        ]);
        Training::updateOrCreate(['title' => 'Safety Meeting & Drill Bulanan'], [
            'date' => now()->addDays(10)->toDateString(),
            'provider' => 'Internal HSE',
            'participants' => array_map(fn ($c) => $c->name, array_slice($crews, 0, 11)),
            'status' => 'Terjadwal',
            'notes' => 'Drill keselamatan bulanan.',
            'created_by' => $hr->id,
        ]);

        if (! LeaveRequest::where('employee_type', 'karyawan')->where('employee_id', $employees[4]->id)->exists()) {
            LeaveRequest::create([
                'employee_type' => 'karyawan',
                'employee_id' => $employees[4]->id,
                'from_date' => now()->addDays(5)->toDateString(),
                'to_date' => now()->addDays(7)->toDateString(),
                'type' => 'Cuti',
                'days' => 3,
                'status' => 'Diajukan',
                'note' => 'Keperluan keluarga',
                'created_by' => $hr->id,
            ]);
        }
        if (! LeaveRequest::where('employee_type', 'abk')->where('employee_id', $crews[6]->id)->exists()) {
            LeaveRequest::create([
                'employee_type' => 'abk',
                'employee_id' => $crews[6]->id,
                'from_date' => now()->subDays(12)->toDateString(),
                'to_date' => now()->subDays(10)->toDateString(),
                'type' => 'Cuti',
                'days' => 3,
                'status' => 'Disetujui',
                'note' => 'Cuti tahunan',
                'approved_by' => 'Budi Santoso',
                'approved_at' => now()->subDays(14)->toDateString(),
                'created_by' => $hr->id,
            ]);
        }

        if (! EmployeeAdvance::where('employee_type', 'karyawan')->where('employee_id', $employees[4]->id)->exists()) {
            EmployeeAdvance::create([
                'employee_type' => 'karyawan',
                'employee_id' => $employees[4]->id,
                'date' => now()->subMonths(1)->toDateString(),
                'amount' => 1500000,
                'installment' => 500000,
                'remaining' => 1000000,
                'notes' => 'Kasbon karyawan',
                'history' => json_encode([]),
            ]);
        }

        foreach ($employees as $idx => $emp) {
            foreach ([0, 1] as $d) {
                $date = now()->subDays($d)->toDateString();
                if ($date < now()->startOfMonth()->toDateString() && $d === 1) {
                    $date = now()->startOfMonth()->toDateString();
                }
                Attendance::updateOrCreate(
                    ['employee_type' => 'karyawan', 'employee_id' => $emp->id, 'date' => $date, 'shift' => 'Pagi'],
                    [
                        'status' => $idx === 4 && $d === 0 ? 'Izin' : 'Hadir',
                        'check_in' => $idx === 4 && $d === 0 ? null : '08:00',
                        'check_out' => $idx === 4 && $d === 0 ? null : '17:00',
                        'overtime' => 0,
                        'source' => 'manual',
                        'created_by' => $hr->id,
                    ]
                );
            }
        }

        // Hours of Rest: catatan patuh untuk Nakhoda & KKM.
        foreach (array_slice($crews, 0, 2) as $crew) {
            if (HoursOfRestLog::where('crew_id', $crew->id)->exists()) {
                continue;
            }
            $entries = [
                ['start' => '12:00', 'end' => '17:00'],
                ['start' => '21:00', 'end' => '06:00'],
            ];
            HoursOfRestLog::create([
                'crew_id' => $crew->id,
                'log_date' => now()->subDay()->toDateString(),
                'client_uuid' => (string) Str::uuid(),
                'voyage_id' => null,
                'rest_entries' => $entries,
                'total_rest_minutes' => 600,
                'total_work_minutes' => 360,
                'is_compliant' => true,
                'violations' => [],
                'synced_at' => now(),
                'entered_by' => $hr->id,
                'notes' => 'Catatan istirahat harian.',
            ]);
        }

        SijilRequest::updateOrCreate(['no_surat' => '001/AG/TSL-ADM/'.strtoupper(now()->format('M')).'/'.now()->year], [
            'letter_date' => now()->toDateString(),
            'kind' => 'on',
            'vessel_id' => $tug->id,
            'crew_ids' => [$crews[0]->id, $crews[1]->id],
            'signed_by' => 'H. Syarif',
            'status' => 'draft',
            'notes' => 'Permohonan sijil ON.',
        ]);

        // Contoh surat SDM: Surat Keterangan Aktif (ABK) & Slip Gaji (karyawan kantor).
        EmployeeLetter::updateOrCreate(
            ['employee_type' => 'abk', 'employee_id' => $crews[0]->id, 'jenis' => 'Surat Keterangan Aktif'],
            [
                'doc_no' => '001/SDM-TSL/'.now()->year,
                'tanggal' => now()->toDateString(),
                'period' => null,
                'isi' => 'Diterbitkan untuk keperluan administrasi perbankan.',
                'created_by' => $hr->id,
            ]
        );
        EmployeeLetter::updateOrCreate(
            ['employee_type' => 'karyawan', 'employee_id' => $employees[0]->id, 'jenis' => 'Slip Gaji'],
            [
                'doc_no' => '002/SDM-TSL/'.now()->year,
                'tanggal' => now()->toDateString(),
                'period' => now()->format('Y-m'),
                'isi' => 'Slip gaji bulanan.',
                'created_by' => $hr->id,
            ]
        );
    }
}
