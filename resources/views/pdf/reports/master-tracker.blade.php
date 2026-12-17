@extends('pdf.reports.layout')

@section('report')
    @include('pdf.reports.partials.stats', ['stats' => [
        ['label' => 'Kapal', 'value' => number_format((int) ($summary['kapal'] ?? 0), 0, ',', '.')],
        ['label' => 'Dokumen', 'value' => number_format((int) ($summary['dokumen'] ?? 0), 0, ',', '.')],
        ['label' => 'Kedaluwarsa', 'value' => number_format((int) ($summary['kedaluwarsa'] ?? 0), 0, ',', '.')],
        ['label' => 'Mendekati Kedaluwarsa', 'value' => number_format((int) ($summary['mendekati'] ?? 0), 0, ',', '.')],
    ]])

    <div class="rpt-section">Master Tracker Dokumen TB &amp; BG</div>
    @if (count($rows) === 0)
        <div class="rpt-empty">Tidak ada dokumen kapal pada filter ini.</div>
    @else
        <table class="data rpt">
            <thead>
            <tr>
                <th style="width:3%;" class="center">No</th>
                <th style="width:13%;">Kapal</th>
                <th style="width:6%;">Tipe</th>
                <th style="width:5%;" class="num">GT</th>
                <th style="width:20%;">Dokumen</th>
                <th style="width:8%;">Kedaluwarsa</th>
                <th style="width:5%;" class="num">Sisa</th>
                <th style="width:8%;">Status</th>
                <th style="width:7%;">Verifikasi</th>
                <th style="width:8%;">Endorsement</th>
                <th style="width:12%;">Status Endorsement</th>
            </tr>
            </thead>
            <tbody>
            @foreach ($rows as $row)
                <tr>
                    <td class="center">{{ $loop->iteration }}</td>
                    <td><strong>{{ $row['vessel_name'] }}</strong></td>
                    <td>{{ $row['vessel_type'] }}</td>
                    <td class="num">{{ $row['gt'] !== null ? number_format((float) $row['gt'], 0, ',', '.') : '-' }}</td>
                    <td>{{ ($row['requirement_code'] ? $row['requirement_code'].' | ' : '').$row['document_name'] }}</td>
                    <td>{{ $row['expiry_date'] }}</td>
                    <td class="num {{ $row['days_left'] !== null && $row['days_left'] < 0 ? 'rpt-danger' : ($row['days_left'] !== null && $row['days_left'] <= 30 ? 'rpt-warn' : '') }}">
                        {{ $row['days_left'] !== null ? $row['days_left'] : '-' }}
                    </td>
                    <td class="{{ $row['validity'] === 'Kedaluwarsa' ? 'rpt-danger' : ($row['validity'] === 'Mendekati' ? 'rpt-warn' : '') }}">{{ $row['validity'] }}</td>
                    <td>{{ $row['verified'] }}</td>
                    <td>{{ $row['endorsement_next'] }}</td>
                    <td>{{ $row['endorsement_status'] }}</td>
                </tr>
            @endforeach
            </tbody>
        </table>
    @endif
@endsection
