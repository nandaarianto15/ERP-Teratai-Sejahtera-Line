<div class="anl-section">Analisis Dokumen</div>
@include('pdf.reports.partials.stats', ['stats' => [
    ['label' => 'Total Dokumen Aktif', 'value' => $num($documents['summary']['total'] ?? 0)],
    ['label' => 'Terverifikasi', 'value' => $pct($documents['summary']['verified_pct'] ?? 0)],
    ['label' => 'Menunggu Proses', 'value' => $num($documents['summary']['pending'] ?? 0)],
    ['label' => 'Kedaluwarsa', 'value' => $num($documents['summary']['expired'] ?? 0)],
    ['label' => 'Segera 30 Hari', 'value' => $num($documents['summary']['expiring_30'] ?? 0)],
    ['label' => 'Segera 90 Hari', 'value' => $num($documents['summary']['expiring_90'] ?? 0)],
    ['label' => 'Endorsement Jatuh Tempo', 'value' => $num($documents['summary']['endorsement_due'] ?? 0)],
    ['label' => 'Ditolak', 'value' => $num($documents['summary']['rejected'] ?? 0)],
]])

<table class="anl-pair">
    <tr>
        <td>
            <div class="anl-sub">Status Verifikasi Dokumen</div>
            <table class="data rpt anl">
                <thead><tr><th>Status</th><th class="num">Jumlah</th></tr></thead>
                <tbody>
                @forelse (($documents['verification'] ?? []) as $row)
                    <tr><td>{{ $row['label'] ?? $row['status'] ?? '-' }}</td><td class="num">{{ $num($row['count'] ?? 0) }}</td></tr>
                @empty
                    <tr><td colspan="2">Belum ada dokumen.</td></tr>
                @endforelse
                </tbody>
            </table>
            <div class="anl-sub">Distribusi Masa Berlaku</div>
            <table class="data rpt anl">
                <thead><tr><th>Kelompok</th><th class="num">Jumlah</th></tr></thead>
                <tbody>
                @foreach ([
                    'Kedaluwarsa' => $documents['expiry_buckets']['expired'] ?? 0,
                    '<= 30 Hari' => $documents['expiry_buckets']['d30'] ?? 0,
                    '31-60 Hari' => $documents['expiry_buckets']['d60'] ?? 0,
                    '61-90 Hari' => $documents['expiry_buckets']['d90'] ?? 0,
                    '91-180 Hari' => $documents['expiry_buckets']['d180'] ?? 0,
                    '> 180 Hari' => $documents['expiry_buckets']['gt180'] ?? 0,
                    'Tanpa Masa Berlaku' => $documents['expiry_buckets']['no_expiry'] ?? 0,
                ] as $label => $value)
                    <tr><td>{{ $label }}</td><td class="num">{{ $num($value) }}</td></tr>
                @endforeach
                </tbody>
            </table>
            <div class="anl-sub">Status Endorsement</div>
            <table class="data rpt anl">
                <thead><tr><th>Kelompok</th><th class="num">Jumlah</th></tr></thead>
                <tbody>
                @foreach ([
                    'Kedaluwarsa' => $documents['endorsement']['expired'] ?? 0,
                    '<= 30 Hari' => $documents['endorsement']['d30'] ?? 0,
                    '31-60 Hari' => $documents['endorsement']['d60'] ?? 0,
                    'Aman' => $documents['endorsement']['safe'] ?? 0,
                ] as $label => $value)
                    <tr><td>{{ $label }}</td><td class="num">{{ $num($value) }}</td></tr>
                @endforeach
                </tbody>
            </table>
        </td>
        <td>
            <div class="anl-sub">Dokumen Akan Kedaluwarsa</div>
            <table class="data rpt anl">
                <thead><tr><th>Pemilik</th><th>Dokumen</th><th>Kedaluwarsa</th><th class="num">Sisa Hari</th><th>Status</th></tr></thead>
                <tbody>
                @forelse (($documents['upcoming'] ?? []) as $row)
                    <tr>
                        <td>{{ $row['owner'] ?? '-' }}</td>
                        <td>{{ $row['document'] ?? '-' }}</td>
                        <td>{{ $row['expiry_date'] ?? '-' }}</td>
                        <td class="num {{ ($row['days_left'] ?? 0) < 0 ? 'rpt-danger' : (($row['days_left'] ?? 0) <= 30 ? 'rpt-warn' : '') }}">{{ $num($row['days_left'] ?? 0) }}</td>
                        <td>{{ $row['status'] ?? '-' }}</td>
                    </tr>
                @empty
                    <tr><td colspan="5">Tidak ada dokumen yang akan kedaluwarsa dalam 90 hari.</td></tr>
                @endforelse
                </tbody>
            </table>
            <div class="anl-sub">Proyeksi Kedaluwarsa 6 Bulan</div>
            <table class="data rpt anl">
                <thead><tr><th>Bulan</th><th class="num">Jumlah Dokumen</th></tr></thead>
                <tbody>
                @foreach (($documents['expiry_monthly'] ?? []) as $row)
                    <tr><td>{{ $row['label'] ?? '-' }}</td><td class="num">{{ $num($row['count'] ?? 0) }}</td></tr>
                @endforeach
                </tbody>
            </table>
            <div class="anl-sub">Dokumen per Grup</div>
            <table class="data rpt anl">
                <thead><tr><th>Grup</th><th class="num">Jumlah</th></tr></thead>
                <tbody>
                @forelse (($documents['groups'] ?? []) as $row)
                    <tr><td>{{ $row['label'] ?? $row['group'] ?? '-' }}</td><td class="num">{{ $num($row['count'] ?? 0) }}</td></tr>
                @empty
                    <tr><td colspan="2">Belum ada data grup dokumen.</td></tr>
                @endforelse
                </tbody>
            </table>
        </td>
    </tr>
</table>
