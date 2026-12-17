@extends('pdf.reports.layout')

@section('report')
    @php
        $fmt = fn ($d) => $d ? \Carbon\Carbon::parse($d)->format('d/m/Y') : '-';
        $fuelLabels = ['normal' => 'Normal', 'waspada' => 'Waspada', 'tidak_normal' => 'Tidak Normal'];
    @endphp
    @include('pdf.reports.partials.stats', ['stats' => [
        ['label' => 'Total Trip', 'value' => number_format((int) ($summary['trips'] ?? 0), 0, ',', '.')],
        ['label' => 'Konsumsi BBM', 'value' => number_format((float) ($summary['liter'] ?? 0), 2, ',', '.').' L'],
        ['label' => 'Biaya BBM', 'value' => 'Rp '.number_format((float) ($summary['biaya'] ?? 0), 0, ',', '.')],
        ['label' => 'Anomali BBM', 'value' => number_format((int) ($summary['anomali'] ?? 0), 0, ',', '.')],
        ['label' => 'Biaya Servis', 'value' => 'Rp '.number_format((float) ($summary['servis_biaya'] ?? 0), 0, ',', '.')],
        ['label' => 'Pendapatan', 'value' => 'Rp '.number_format((float) ($summary['pendapatan'] ?? 0), 0, ',', '.')],
    ]])

    <div class="rpt-section">Catatan Operasional BBM</div>
    @if (count($rows) === 0)
        <div class="rpt-empty">Tidak ada catatan operasional pada periode dan filter ini.</div>
    @else
        <table class="data rpt">
            <thead>
            <tr>
                <th style="width:4%;" class="center">No</th>
                <th style="width:9%;">Tanggal</th>
                <th style="width:16%;">Kapal</th>
                <th style="width:20%;">Rute</th>
                <th style="width:7%;" class="num">Durasi</th>
                <th style="width:9%;" class="num">Liter</th>
                <th style="width:7%;" class="num">L/jam</th>
                <th style="width:14%;" class="num">Biaya</th>
                <th style="width:14%;">Analisis</th>
            </tr>
            </thead>
            <tbody>
            @foreach ($rows as $row)
                <tr>
                    <td class="center">{{ $loop->iteration }}</td>
                    <td>{{ $fmt($row['trip_date']) }}</td>
                    <td><strong>{{ $row['vessel_name'] ?: '-' }}</strong></td>
                    <td>{{ $row['route'] ?: '-' }}</td>
                    <td class="num">{{ number_format((float) $row['duration_hours'], 1, ',', '.') }} jam</td>
                    <td class="num">{{ number_format((float) $row['liters'], 2, ',', '.') }}</td>
                    <td class="num">{{ number_format((float) $row['lph'], 1, ',', '.') }}</td>
                    <td class="num">Rp {{ number_format((float) $row['cost'], 0, ',', '.') }}</td>
                    <td class="{{ $row['analysis_status'] === 'tidak_normal' ? 'rpt-danger' : ($row['analysis_status'] === 'waspada' ? 'rpt-warn' : 'rpt-ok') }}">
                        {{ $fuelLabels[$row['analysis_status']] ?? ucfirst((string) $row['analysis_status']) }}
                    </td>
                </tr>
            @endforeach
            </tbody>
        </table>
    @endif
@endsection
