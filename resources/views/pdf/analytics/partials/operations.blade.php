<div class="anl-section">Analisis Operasional, Armada, Voyage, dan BBM</div>
@include('pdf.reports.partials.stats', ['stats' => [
    ['label' => 'Total Kapal', 'value' => $num($operations['summary']['vessels_total'] ?? 0)],
    ['label' => 'Voyage Selesai', 'value' => $num($operations['summary']['voyages_completed'] ?? 0)],
    ['label' => 'Konsumsi BBM', 'value' => $num($operations['summary']['fuel_liters'] ?? 0, 2).' L'],
    ['label' => 'Biaya BBM', 'value' => $rp($operations['summary']['fuel_cost'] ?? 0)],
    ['label' => 'Anomali BBM', 'value' => $num($operations['summary']['fuel_anomalies'] ?? 0)],
    ['label' => 'Biaya Servis', 'value' => $rp($operations['summary']['service_cost'] ?? 0)],
    ['label' => 'Kelengkapan Kapal', 'value' => $pct($operations['summary']['completeness_avg'] ?? 0)],
    ['label' => 'Total Approval', 'value' => $num($operations['summary']['approvals_total'] ?? 0)],
]])

<div class="anl-sub">Tren Voyage Bulanan</div>
@if (count($operations['voyage_monthly'] ?? []) === 0)
    <div class="rpt-empty">Belum ada data voyage pada periode ini.</div>
@else
    <table class="data rpt anl">
        <thead><tr><th>Bulan</th><th class="num">Total</th><th class="num">Selesai</th><th class="num">Terlambat</th><th class="num">Dibatalkan</th><th class="num">Status Selesai (%)</th></tr></thead>
        <tbody>
        @foreach ($operations['voyage_monthly'] as $row)
            <tr>
                <td>{{ $row['label'] ?? '-' }}</td>
                <td class="num">{{ $num($row['total'] ?? 0) }}</td>
                <td class="num">{{ $num($row['completed'] ?? 0) }}</td>
                <td class="num">{{ $num($row['delayed'] ?? 0) }}</td>
                <td class="num">{{ $num($row['cancelled'] ?? 0) }}</td>
                <td class="num">{{ ($row['total'] ?? 0) > 0 ? $pct((($row['completed'] ?? 0) / $row['total']) * 100) : '-' }}</td>
            </tr>
        @endforeach
        </tbody>
    </table>
@endif

<table class="anl-pair">
    <tr>
        <td>
            <div class="anl-sub">Rute Teratas</div>
            <table class="data rpt anl">
                <thead><tr><th>Rute</th><th class="num">Voyage</th><th class="num">Pendapatan</th><th class="num">Biaya</th></tr></thead>
                <tbody>
                @forelse (($operations['top_routes'] ?? []) as $row)
                    <tr><td>{{ $row['route'] ?? '-' }}</td><td class="num">{{ $num($row['count'] ?? 0) }}</td><td class="num">{{ $rp($row['revenue'] ?? 0) }}</td><td class="num">{{ $rp($row['cost'] ?? 0) }}</td></tr>
                @empty
                    <tr><td colspan="4">Belum ada rute voyage.</td></tr>
                @endforelse
                </tbody>
            </table>
            <div class="anl-sub">Status Voyage</div>
            <table class="data rpt anl">
                <thead><tr><th>Status</th><th class="num">Jumlah</th></tr></thead>
                <tbody>
                @forelse (($operations['voyage_status'] ?? []) as $row)
                    <tr><td>{{ $row['label'] ?? $row['status'] ?? '-' }}</td><td class="num">{{ $num($row['count'] ?? 0) }}</td></tr>
                @empty
                    <tr><td colspan="2">Belum ada voyage.</td></tr>
                @endforelse
                </tbody>
            </table>
            <div class="anl-sub">Konsumsi BBM per Kapal</div>
            <table class="data rpt anl">
                <thead><tr><th>Kapal</th><th class="num">Trip</th><th class="num">Liter</th><th class="num">Biaya</th><th class="num">L/jam</th></tr></thead>
                <tbody>
                @forelse (($operations['fuel_by_vessel'] ?? []) as $row)
                    <tr><td>{{ $row['vessel'] ?? '-' }}</td><td class="num">{{ $num($row['trips'] ?? 0) }}</td><td class="num">{{ $num($row['liters'] ?? 0, 2) }}</td><td class="num">{{ $rp($row['cost'] ?? 0) }}</td><td class="num">{{ $num($row['avg_lph'] ?? 0, 2) }}</td></tr>
                @empty
                    <tr><td colspan="5">Belum ada data BBM kapal.</td></tr>
                @endforelse
                </tbody>
            </table>
        </td>
        <td>
            <div class="anl-sub">Tren BBM Kapal Bulanan</div>
            <table class="data rpt anl">
                <thead><tr><th>Bulan</th><th class="num">Liter</th><th class="num">Biaya</th><th class="num">Trip</th><th class="num">Anomali</th></tr></thead>
                <tbody>
                @forelse (($operations['fuel_monthly'] ?? []) as $row)
                    <tr><td>{{ $row['label'] ?? '-' }}</td><td class="num">{{ $num($row['liters'] ?? 0, 2) }}</td><td class="num">{{ $rp($row['cost'] ?? 0) }}</td><td class="num">{{ $num($row['trips'] ?? 0) }}</td><td class="num">{{ $num($row['anomalies'] ?? 0) }}</td></tr>
                @empty
                    <tr><td colspan="5">Belum ada data BBM bulanan.</td></tr>
                @endforelse
                </tbody>
            </table>
            <div class="anl-sub">Servis per Jenis</div>
            <table class="data rpt anl">
                <thead><tr><th>Jenis Servis</th><th class="num">Jumlah</th><th class="num">Biaya</th></tr></thead>
                <tbody>
                @forelse (($operations['service_by_type'] ?? []) as $row)
                    <tr><td>{{ $row['label'] ?? $row['type'] ?? '-' }}</td><td class="num">{{ $num($row['count'] ?? 0) }}</td><td class="num">{{ $rp($row['cost'] ?? 0) }}</td></tr>
                @empty
                    <tr><td colspan="3">Belum ada data servis.</td></tr>
                @endforelse
                </tbody>
            </table>
            <div class="anl-sub">Kelengkapan Dokumen Kapal Terendah</div>
            <table class="data rpt anl">
                <thead><tr><th>Kapal</th><th>Jenis</th><th class="num">Kelengkapan</th><th class="num">Kurang</th></tr></thead>
                <tbody>
                @forelse (($operations['completeness_lowest'] ?? []) as $row)
                    <tr><td>{{ $row['vessel'] ?? '-' }}</td><td>{{ $row['vessel_type'] ?? '-' }}</td><td class="num">{{ $pct($row['percent'] ?? 0) }}</td><td class="num">{{ $num($row['missing'] ?? 0) }}</td></tr>
                @empty
                    <tr><td colspan="4">Belum ada data kapal.</td></tr>
                @endforelse
                </tbody>
            </table>
            <div class="anl-sub">Approval per Status</div>
            <table class="data rpt anl">
                <thead><tr><th>Status</th><th class="num">Jumlah</th></tr></thead>
                <tbody>
                @forelse (($operations['approval_status'] ?? []) as $row)
                    <tr><td>{{ $row['label'] ?? $row['status'] ?? '-' }}</td><td class="num">{{ $num($row['count'] ?? 0) }}</td></tr>
                @empty
                    <tr><td colspan="2">Belum ada approval.</td></tr>
                @endforelse
                </tbody>
            </table>
        </td>
    </tr>
</table>

