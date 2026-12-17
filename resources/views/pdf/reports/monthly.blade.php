@extends('pdf.reports.layout')

@section('report')
    @include('pdf.reports.partials.stats', ['stats' => [
        ['label' => 'Total Dokumen', 'value' => number_format((int) ($summary['total'] ?? 0), 0, ',', '.')],
        ['label' => 'Kedaluwarsa Bulan Ini', 'value' => number_format((int) ($summary['kedaluwarsa'] ?? 0), 0, ',', '.')],
        ['label' => 'Endorsement Bulan Ini', 'value' => number_format((int) ($summary['endorsement'] ?? 0), 0, ',', '.')],
        ['label' => 'Sudah Jatuh Tempo', 'value' => number_format((int) ($summary['jatuh_tempo'] ?? 0), 0, ',', '.')],
    ]])

    <div class="rpt-section">Dokumen Kedaluwarsa &amp; Endorsement - {{ $meta['period'] }}</div>
    @if (count($rows) === 0)
        <div class="rpt-empty">Tidak ada dokumen kedaluwarsa atau endorsement pada bulan ini.</div>
    @else
        <table class="data rpt">
            <thead>
            <tr>
                <th style="width:4%;" class="center">No</th>
                <th style="width:18%;">Kapal / Pemilik</th>
                <th style="width:28%;">Dokumen</th>
                <th style="width:10%;">Jenis</th>
                <th style="width:9%;">Jatuh Tempo</th>
                <th style="width:7%;" class="num">Sisa Hari</th>
                <th style="width:10%;">Status</th>
                <th style="width:14%;">Keterangan</th>
            </tr>
            </thead>
            <tbody>
            @foreach ($rows as $row)
                <tr>
                    <td class="center">{{ $loop->iteration }}</td>
                    <td><strong>{{ $row['owner_name'] }}</strong></td>
                    <td>{{ $row['document_name'] }}</td>
                    <td>{{ $row['kind'] }}</td>
                    <td>{{ $row['due_date'] }}</td>
                    <td class="num {{ $row['days_left'] < 0 ? 'rpt-danger' : ($row['days_left'] <= 14 ? 'rpt-warn' : '') }}">{{ $row['days_left'] }}</td>
                    <td class="{{ $row['status'] === 'Jatuh tempo' ? 'rpt-danger' : ($row['status'] === 'Mendekati' ? 'rpt-warn' : '') }}">{{ $row['status'] }}</td>
                    <td>{{ $row['note'] }}</td>
                </tr>
            @endforeach
            </tbody>
        </table>
    @endif
@endsection
