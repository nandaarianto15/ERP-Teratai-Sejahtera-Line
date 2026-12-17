<div class="anl-section">Analisis SDM, Payroll, dan Absensi</div>
@include('pdf.reports.partials.stats', ['stats' => [
    ['label' => 'Tenaga Kerja Aktif', 'value' => $num($hr['summary']['workforce_active'] ?? 0)],
    ['label' => 'ABK Aktif', 'value' => $num($hr['summary']['abk_active'] ?? 0)],
    ['label' => 'Karyawan Kantor Aktif', 'value' => $num($hr['summary']['office_active'] ?? 0)],
    ['label' => 'Payroll Bersih', 'value' => $rp($hr['summary']['payroll_net'] ?? 0)],
    ['label' => 'PPh 21 Payroll', 'value' => $rp($hr['summary']['payroll_pph21'] ?? 0)],
    ['label' => 'BPJS Perusahaan', 'value' => $rp($hr['summary']['payroll_bpjs_company'] ?? 0)],
    ['label' => 'Kehadiran', 'value' => $pct($hr['summary']['attendance_rate'] ?? 0)],
    ['label' => 'Sisa Kasbon', 'value' => $rp($hr['summary']['kasbon_remaining'] ?? 0)],
]])

<div class="anl-sub">Payroll Bulanan</div>
@if (count($hr['payroll_monthly'] ?? []) === 0)
    <div class="rpt-empty">Belum ada data payroll pada periode ini.</div>
@else
    <table class="data rpt anl">
        <thead><tr><th>Bulan</th><th class="num">Slip</th><th class="num">Bruto</th><th class="num">Bersih</th><th class="num">PPh 21</th><th class="num">BPJS Karyawan</th><th class="num">BPJS Perusahaan</th><th class="num">Rata-rata Bersih</th></tr></thead>
        <tbody>
        @foreach ($hr['payroll_monthly'] as $row)
            <tr>
                <td>{{ $row['label'] ?? '-' }}</td>
                <td class="num">{{ $num($row['slips'] ?? 0) }}</td>
                <td class="num">{{ $rp($row['gross'] ?? 0) }}</td>
                <td class="num">{{ $rp($row['net'] ?? 0) }}</td>
                <td class="num">{{ $rp($row['pph21'] ?? 0) }}</td>
                <td class="num">{{ $rp($row['bpjs_employee'] ?? 0) }}</td>
                <td class="num">{{ $rp($row['bpjs_company'] ?? 0) }}</td>
                <td class="num">{{ $rp($row['avg_net'] ?? 0) }}</td>
            </tr>
        @endforeach
        </tbody>
    </table>
@endif

<table class="anl-pair">
    <tr>
        <td>
            <div class="anl-sub">Komposisi Tenaga Kerja</div>
            <table class="data rpt anl">
                <thead><tr><th>Kategori</th><th class="num">Total</th><th class="num">Aktif</th></tr></thead>
                <tbody>
                @foreach (($hr['by_category'] ?? []) as $row)
                    <tr><td>{{ $row['name'] ?? '-' }}</td><td class="num">{{ $num($row['value'] ?? 0) }}</td><td class="num">{{ $num($row['active'] ?? 0) }}</td></tr>
                @endforeach
                </tbody>
            </table>
            <div class="anl-sub">Hubungan Kerja & Tipe Upah</div>
            <table class="data rpt anl">
                <thead><tr><th>Kelompok</th><th class="num">Jumlah</th></tr></thead>
                <tbody>
                @foreach (($hr['employment_type'] ?? []) as $row)
                    <tr><td>{{ $row['name'] ?? '-' }}</td><td class="num">{{ $num($row['value'] ?? 0) }}</td></tr>
                @endforeach
                @foreach (($hr['wage_type'] ?? []) as $row)
                    <tr><td>Upah {{ $row['name'] ?? '-' }}</td><td class="num">{{ $num($row['value'] ?? 0) }}</td></tr>
                @endforeach
                </tbody>
            </table>
            <div class="anl-sub">Kontrak Mendekati Berakhir</div>
            <table class="data rpt anl">
                <thead><tr><th>Nama</th><th>Kategori</th><th>Berakhir</th><th class="num">Sisa Hari</th></tr></thead>
                <tbody>
                @forelse (($hr['contracts_upcoming'] ?? []) as $row)
                    <tr><td>{{ $row['name'] ?? '-' }}</td><td>{{ $row['category'] ?? '-' }}</td><td>{{ $row['contract_end'] ?? '-' }}</td><td class="num">{{ $num($row['days_left'] ?? 0) }}</td></tr>
                @empty
                    <tr><td colspan="4">Tidak ada kontrak yang berakhir dalam 90 hari.</td></tr>
                @endforelse
                </tbody>
            </table>
        </td>
        <td>
            <div class="anl-sub">Tren Absensi Bulanan</div>
            <table class="data rpt anl">
                <thead><tr><th>Bulan</th><th class="num">Hadir</th><th class="num">Izin</th><th class="num">Sakit</th><th class="num">Cuti</th><th class="num">Alpa</th><th class="num">Rate</th><th class="num">Telat</th><th class="num">Lembur</th></tr></thead>
                <tbody>
                @forelse (($hr['attendance_monthly'] ?? []) as $row)
                    <tr>
                        <td>{{ $row['label'] ?? '-' }}</td>
                        <td class="num">{{ $num($row['hadir'] ?? 0) }}</td>
                        <td class="num">{{ $num($row['izin'] ?? 0) }}</td>
                        <td class="num">{{ $num($row['sakit'] ?? 0) }}</td>
                        <td class="num">{{ $num($row['cuti'] ?? 0) }}</td>
                        <td class="num">{{ $num($row['alpa'] ?? 0) }}</td>
                        <td class="num">{{ $pct($row['rate'] ?? 0) }}</td>
                        <td class="num">{{ $num($row['late'] ?? 0) }}</td>
                        <td class="num">{{ $num($row['overtime'] ?? 0, 1) }} j</td>
                    </tr>
                @empty
                    <tr><td colspan="9">Belum ada data absensi.</td></tr>
                @endforelse
                </tbody>
            </table>
            <div class="anl-sub">Cuti & Izin per Jenis</div>
            <table class="data rpt anl">
                <thead><tr><th>Jenis</th><th class="num">Pengajuan</th><th class="num">Total Hari</th></tr></thead>
                <tbody>
                @forelse (($hr['leave_by_type'] ?? []) as $row)
                    <tr><td>{{ $row['type'] ?? '-' }}</td><td class="num">{{ $num($row['count'] ?? 0) }}</td><td class="num">{{ $num($row['days'] ?? 0) }}</td></tr>
                @empty
                    <tr><td colspan="3">Belum ada pengajuan cuti atau izin.</td></tr>
                @endforelse
                </tbody>
            </table>
            <div class="anl-sub">Sertifikasi Awak</div>
            <table class="data rpt anl">
                <thead><tr><th>Keterangan</th><th class="num">Jumlah</th></tr></thead>
                <tbody>
                <tr><td>Kedaluwarsa</td><td class="num">{{ $num($hr['certifications']['expired'] ?? 0) }}</td></tr>
                <tr><td>Kedaluwarsa dalam 60 Hari</td><td class="num">{{ $num($hr['certifications']['expiring_60'] ?? 0) }}</td></tr>
                <tr><td>Kontrak Sudah Berakhir</td><td class="num">{{ $num($hr['summary']['contract_expired'] ?? 0) }}</td></tr>
                <tr><td>Kontrak Berakhir 90 Hari</td><td class="num">{{ $num($hr['summary']['contract_expiring_90'] ?? 0) }}</td></tr>
                </tbody>
            </table>
        </td>
    </tr>
</table>

