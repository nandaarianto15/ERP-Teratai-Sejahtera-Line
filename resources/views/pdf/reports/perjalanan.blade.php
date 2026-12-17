@extends('pdf.reports.layout')

@section('report')
    @php
        $fmt = fn ($d) => $d ? \Carbon\Carbon::parse($d)->format('d/m/Y') : '-';
        $statusLabels = [
            'draft' => 'Draft', 'planned' => 'Direncanakan', 'ready_for_departure' => 'Siap Berangkat',
            'in_progress' => 'Berlayar', 'completed' => 'Selesai', 'delayed' => 'Tertunda', 'cancelled' => 'Dibatalkan',
            'on_hold' => 'Ditunda', 'arrived' => 'Tiba', 'loading' => 'Muat', 'discharging' => 'Bongkar',
            'documents_pending' => 'Menunggu Dokumen', 'approval_pending' => 'Menunggu Persetujuan',
        ];
    @endphp
    @include('pdf.reports.partials.stats', ['stats' => [
        ['label' => 'Total Perjalanan', 'value' => number_format((int) ($summary['total'] ?? 0), 0, ',', '.')],
        ['label' => 'Selesai', 'value' => number_format((int) ($summary['selesai'] ?? 0), 0, ',', '.')],
        ['label' => 'Tertunda', 'value' => number_format((int) ($summary['tertunda'] ?? 0), 0, ',', '.')],
        ['label' => 'Dibatalkan', 'value' => number_format((int) ($summary['dibatalkan'] ?? 0), 0, ',', '.')],
    ]])

    <div class="rpt-section">Daftar Perjalanan (Voyage)</div>
    @if (count($rows) === 0)
        <div class="rpt-empty">Tidak ada perjalanan pada periode dan filter ini.</div>
    @else
        <table class="data rpt">
            <thead>
            <tr>
                <th style="width:4%;" class="center">No</th>
                <th style="width:15%;">Kode Voyage</th>
                <th style="width:17%;">Kapal</th>
                <th style="width:20%;">Rute</th>
                <th style="width:10%;">Berangkat</th>
                <th style="width:10%;">Tiba</th>
                <th style="width:12%;">Status</th>
                <th style="width:12%;" class="num">Biaya</th>
            </tr>
            </thead>
            <tbody>
            @foreach ($rows as $row)
                <tr>
                    <td class="center">{{ $loop->iteration }}</td>
                    <td><strong>{{ $row['voyage_code'] }}</strong></td>
                    <td>{{ $row['vessel_name'] ?: '-' }}</td>
                    <td>{{ $row['origin'] ?: '-' }} &rarr; {{ $row['destination'] ?: '-' }}</td>
                    <td>{{ $fmt($row['planned_departure']) }}</td>
                    <td>{{ $fmt($row['actual_arrival']) }}</td>
                    <td>{{ $statusLabels[$row['voyage_status']] ?? ucfirst(str_replace('_', ' ', (string) $row['voyage_status'])) }}</td>
                    <td class="num">Rp {{ number_format((float) $row['biaya'], 0, ',', '.') }}</td>
                </tr>
            @endforeach
            </tbody>
        </table>
    @endif
@endsection
