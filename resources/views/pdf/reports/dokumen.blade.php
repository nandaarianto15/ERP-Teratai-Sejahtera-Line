@extends('pdf.reports.layout')

@section('report')
    @php
        $fmt = fn ($d) => $d ? \Carbon\Carbon::parse($d)->format('d/m/Y') : '-';
        $verifLabels = [
            'verified' => 'Terverifikasi', 'under_review' => 'Dalam Tinjauan', 'uploaded' => 'Terunggah',
            'revision_required' => 'Perlu Revisi', 'rejected' => 'Ditolak', 'draft' => 'Draft', 'missing' => 'Belum Ada',
        ];
    @endphp
    @include('pdf.reports.partials.stats', ['stats' => [
        ['label' => 'Total Dokumen', 'value' => number_format((int) ($summary['total'] ?? 0), 0, ',', '.')],
        ['label' => 'Terverifikasi', 'value' => number_format((int) ($summary['verified'] ?? 0), 0, ',', '.')],
        ['label' => 'Segera Kedaluwarsa', 'value' => number_format((int) ($summary['expiring'] ?? 0), 0, ',', '.')],
        ['label' => 'Kedaluwarsa', 'value' => number_format((int) ($summary['expired'] ?? 0), 0, ',', '.')],
    ]])

    <div class="rpt-section">Register Dokumen Aktif</div>
    @if (count($rows) === 0)
        <div class="rpt-empty">Tidak ada dokumen pada filter ini.</div>
    @else
        <table class="data rpt">
            <thead>
            <tr>
                <th style="width:4%;" class="center">No</th>
                <th style="width:30%;">Nama Dokumen</th>
                <th style="width:7%;" class="center">Grup</th>
                <th style="width:19%;">Pemilik</th>
                <th style="width:12%;">Verifikasi</th>
                <th style="width:12%;">Berlaku s/d</th>
                <th style="width:9%;" class="num">Sisa Hari</th>
            </tr>
            </thead>
            <tbody>
            @foreach ($rows as $row)
                <tr>
                    <td class="center">{{ $loop->iteration }}</td>
                    <td>{{ $row['document_name'] }}</td>
                    <td class="center">{{ $row['group_code'] ?: '-' }}</td>
                    <td>{{ $row['owner_name'] ?: '-' }} ({{ $row['owner_type'] }})</td>
                    <td>{{ $verifLabels[$row['verification_status']] ?? $row['verification_status'] }}</td>
                    <td>{{ $row['has_expiry'] ? $fmt($row['expiry_date']) : 'Tanpa masa berlaku' }}</td>
                    <td class="num {{ $row['days_left'] !== null && $row['days_left'] < 0 ? 'rpt-danger' : ($row['days_left'] !== null && $row['days_left'] <= 30 ? 'rpt-warn' : '') }}">
                        {{ $row['days_left'] !== null ? $row['days_left'] : '-' }}
                    </td>
                </tr>
            @endforeach
            </tbody>
        </table>
    @endif
@endsection
