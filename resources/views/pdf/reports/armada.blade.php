@extends('pdf.reports.layout')

@section('report')
    @php
        $avg = count($rows) > 0 ? array_sum(array_column($rows, 'kelengkapan')) / count($rows) : 0;
        $perhatian = count(array_filter($rows, fn ($r) => $r['kelengkapan'] < 70 || $r['kurang'] > 0));
    @endphp
    @include('pdf.reports.partials.stats', ['stats' => [
        ['label' => 'Total Kapal', 'value' => number_format((int) ($summary['total'] ?? 0), 0, ',', '.')],
        ['label' => 'Armada Aktif', 'value' => number_format((int) ($summary['aktif'] ?? 0), 0, ',', '.')],
        ['label' => 'Rata-rata Kelengkapan', 'value' => number_format($avg, 1, ',', '.').'%'],
        ['label' => 'Perlu Perhatian', 'value' => number_format($perhatian, 0, ',', '.').' kapal'],
    ]])

    <div class="rpt-section">Daftar Kapal & Kelengkapan Dokumen</div>
    @if (count($rows) === 0)
        <div class="rpt-empty">Tidak ada data kapal pada filter ini.</div>
    @else
        <table class="data rpt">
            <thead>
            <tr>
                <th style="width:4%;" class="center">No</th>
                <th style="width:20%;">Kapal</th>
                <th style="width:10%;">Jenis</th>
                <th style="width:10%;">Navigasi</th>
                <th style="width:8%;">Status</th>
                <th style="width:15%;">Pangkalan</th>
                <th style="width:8%;" class="num">Kelengkapan</th>
                <th style="width:6%;" class="num">Kurang</th>
                <th style="width:7%;" class="num">Perjalanan</th>
            </tr>
            </thead>
            <tbody>
            @foreach ($rows as $row)
                <tr>
                    <td class="center">{{ $loop->iteration }}</td>
                    <td><strong>{{ $row['vessel_name'] }}</strong></td>
                    <td>{{ $row['vessel_type'] ? ucfirst(str_replace('_', ' ', $row['vessel_type'])) : '-' }}</td>
                    <td>{{ $row['navigation_type'] ? ucfirst(str_replace('_', ' ', $row['navigation_type'])) : '-' }}</td>
                    <td>{{ ucfirst((string) ($row['operational_status'] ?? '-')) }}</td>
                    <td>{{ $row['base_location'] ?: '-' }}</td>
                    <td class="num {{ $row['kelengkapan'] >= 90 ? 'rpt-ok' : ($row['kelengkapan'] >= 70 ? 'rpt-warn' : 'rpt-danger') }}">{{ number_format((float) $row['kelengkapan'], 1, ',', '.') }}%</td>
                    <td class="num">{{ $row['kurang'] }}</td>
                    <td class="num">{{ $row['voyages'] }}</td>
                </tr>
            @endforeach
            </tbody>
        </table>
    @endif
@endsection
