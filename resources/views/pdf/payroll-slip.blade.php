@extends('pdf.layout')
@section('title', 'Slip ' . ($entry->type ?? 'Gaji') . ' ' . $entry->person_name)

@php
    $rp = fn ($v) => 'Rp ' . number_format((float) $v, 0, ',', '.');
    $allowances = is_array($entry->allowances_json) ? $entry->allowances_json : [];
    $isGaji = ($entry->type ?? 'Gaji') === 'Gaji';
    $potonganManual = (float) $entry->deductions_manual;
    $kasbonPot = (float) $entry->kasbon_pot;
    $net = (float) $entry->total;
@endphp

@section('content')
    <h2 class="doc-title">SLIP {{ strtoupper($entry->type ?? 'GAJI') }} KARYAWAN</h2>
    <p style="text-align:center; font-size:9pt; margin-top:-4px;">
        Periode {{ $entry->period?->year_month ?? '-' }} &middot; {{ $entry->person_type === 'abk' ? 'ABK / Awak Kapal' : 'Karyawan Kantor' }}
        &middot; {{ $entry->employment_type ?? '' }} / {{ $entry->wage_type ?? 'Bulanan' }}
    </p>

    <table style="width:100%; margin-bottom:10px; font-size:9pt;">
        <tr>
            <td style="width:22%">Nama</td><td style="width:2%">:</td>
            <td style="width:30%"><b>{{ $entry->person_name }}</b></td>
            <td style="width:20%">ID Slip</td><td style="width:2%">:</td>
            <td>{{ $entry->id }}</td>
        </tr>
        <tr>
            <td>Status</td><td>:</td>
            <td>{{ $entry->status }}</td>
            <td>Tanggal Bayar</td><td>:</td>
            <td>{{ $entry->paid_at ? $entry->paid_at->format('d-m-Y') : '-' }}</td>
        </tr>
        @if ($entry->paid_method || $entry->paid_ref)
            <tr>
                <td>Pembayaran</td><td>:</td>
                <td colspan="4">{{ $entry->paid_method ?? '-' }} &middot; {{ $entry->paid_ref ?? '-' }}</td>
            </tr>
        @endif
    </table>

    <table class="data">
        <thead>
            <tr>
                <th style="width:65%; text-align:left;">Komponen</th>
                <th style="width:35%; text-align:right;">Nilai</th>
            </tr>
        </thead>
        <tbody>
            @if ($isGaji)
                <tr><td>Gaji pokok{{ ($entry->wage_type ?? '') === 'Harian' ? ' (upah harian)' : '' }}</td><td style="text-align:right;">{{ $rp($entry->gaji_pokok) }}</td></tr>
                @foreach ($allowances as $a)
                    <tr><td>Tunjangan - {{ $a['label'] ?? 'Tunjangan' }}</td><td style="text-align:right;">{{ $rp($a['amount'] ?? 0) }}</td></tr>
                @endforeach
                <tr><td>Upah lembur ({{ number_format((float) $entry->overtime_hours, 1, ',', '.') }} jam)</td><td style="text-align:right;">{{ $rp($entry->overtime_pay) }}</td></tr>
                <tr><td>Potongan hari tidak dibayar ({{ (int) $entry->unpaid_days }} hari)</td><td style="text-align:right;">- {{ $rp($entry->unpaid_pot) }}</td></tr>
                <tr><td>Cicilan kasbon</td><td style="text-align:right;">- {{ $rp($kasbonPot) }}</td></tr>
                <tr><td>Potongan manual</td><td style="text-align:right;">- {{ $rp($potonganManual) }}</td></tr>
                <tr><td>PPh 21 ({{ $entry->pph_gross_up ? 'ditanggung perusahaan' : 'ditahan' }})</td><td style="text-align:right;">{{ $entry->pph_gross_up ? $rp($entry->pph21) : '- ' . $rp($entry->pph21) }}</td></tr>
                <tr><td>BPJS Kesehatan karyawan ({{ $config['bpjs_kes_kar'] }}%)</td><td style="text-align:right;">- {{ $rp($entry->bpjs_kes_kar) }}</td></tr>
                <tr><td>BPJS Ketenagakerjaan karyawan ({{ $config['bpjs_tk_kar'] }}%)</td><td style="text-align:right;">- {{ $rp($entry->bpjs_tk_kar) }}</td></tr>
                <tr><td>BPJS Kesehatan perusahaan ({{ $config['bpjs_kes_per'] }}%)</td><td style="text-align:right;">{{ $rp($entry->bpjs_kes_per) }}</td></tr>
                <tr><td>BPJS Ketenagakerjaan perusahaan ({{ $config['bpjs_tk_per'] }}%)</td><td style="text-align:right;">{{ $rp($entry->bpjs_tk_per) }}</td></tr>
                <tr><td><b>Gaji bersih</b></td><td style="text-align:right;"><b>{{ $rp($net) }}</b></td></tr>
            @else
                <tr><td>Tipe</td><td style="text-align:right;">{{ $entry->type }}</td></tr>
                @if ($entry->type === 'THR')
                    <tr><td>Basis</td><td style="text-align:right;">{{ $rp($entry->thr_base) }}/bulan</td></tr>
                    <tr><td>Masa kerja</td><td style="text-align:right;">{{ (int) $entry->masa_bulan }} / 12 bulan</td></tr>
                @else
                    <tr><td>Keterangan</td><td style="text-align:right;">{{ $entry->bonus_note ?? '-' }}</td></tr>
                @endif
                <tr><td>PPh 21 (ditanggung perusahaan)</td><td style="text-align:right;">{{ $rp($entry->pph21) }}</td></tr>
                <tr><td><b>Nominal diterima</b></td><td style="text-align:right;"><b>{{ $rp($net) }}</b></td></tr>
            @endif
        </tbody>
    </table>

    <table style="width:100%; margin-top:24px; font-size:9pt;">
        <tr>
            <td style="width:50%; text-align:center;">
                Diterima oleh,<br><br><br><br>
                <b>{{ $entry->person_name }}</b><br>
                Tanggal: {{ $entry->slip_received_at ? $entry->slip_received_at->format('d-m-Y') : '........................' }}
            </td>
            <td style="width:50%; text-align:center;">
                Dibayar oleh,<br><br><br><br>
                <b>Bagian Keuangan</b><br>
                {{ $company?->company_name ?? 'PT Teratai Sejahtera Line' }}
            </td>
        </tr>
    </table>
@endsection
