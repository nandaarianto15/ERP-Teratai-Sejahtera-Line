@extends('pdf.layout')
@section('title', 'Slip Gaji - ' . $person['name'])

@php
    $rp = fn ($v) => 'Rp ' . number_format((float) $v, 0, ',', '.');
@endphp

@section('content')
    <h2 class="doc-title">Slip Gaji Karyawan</h2>
    <div class="doc-no">Nomor: {{ $letter->doc_no ?: '-' }} &middot; Periode {{ $period_label }} ({{ $period }})</div>

    <table style="width:100%; margin-bottom:10px; font-size:9.5pt; border-collapse:collapse;">
        <tr>
            <td style="width:22%; padding:2px 0;">Nama</td>
            <td style="width:2%;">:</td>
            <td style="width:26%;"><b>{{ $person['name'] }}</b></td>
            <td style="width:20%;">NIK</td>
            <td style="width:2%;">:</td>
            <td>{{ $person['nik'] ?: '-' }}</td>
        </tr>
        <tr>
            <td style="padding:2px 0;">{{ $person['category'] === 'ABK / Awak Kapal' ? 'Jabatan / Rank' : 'Jabatan' }}</td>
            <td>:</td>
            <td>{{ $person['position'] ?: '-' }}</td>
            <td>Kategori</td>
            <td>:</td>
            <td>{{ $person['category'] }}</td>
        </tr>
        <tr>
            <td style="padding:2px 0;">Status Kerja</td>
            <td>:</td>
            <td>{{ $person['employment_type'] }} / {{ $person['wage_type'] }}</td>
            <td>Tanggal Masuk</td>
            <td>:</td>
            <td>{{ $person['joined_on'] ? \Illuminate\Support\Carbon::parse($person['joined_on'])->translatedFormat('d F Y') : '-' }}</td>
        </tr>
        <tr>
            <td style="padding:2px 0;">NPWP</td>
            <td>:</td>
            <td>{{ $person['npwp'] ?: '-' }}</td>
            <td>No. Rekening</td>
            <td>:</td>
            <td>{{ $person['bank_account'] ?: '-' }}</td>
        </tr>
    </table>

    @if (! $slip['available'])
        <div style="border:1px solid #D97706; background:#FFF6E8; color:#9A4708; padding:7px 10px; font-size:9pt; margin-bottom:10px;">
            {{ $slip['note'] }}
        </div>
    @endif

    <table class="data">
        <thead>
            <tr>
                <th colspan="2" style="text-align:left;">Rincian Penghasilan</th>
            </tr>
        </thead>
        <tbody>
            @foreach ($slip['earnings'] as $row)
                <tr>
                    <td style="width:70%;">{{ $row['label'] }}</td>
                    <td class="amount" style="width:30%;">{{ $rp($row['amount']) }}</td>
                </tr>
            @endforeach
            <tr>
                <td><b>Total Penghasilan</b></td>
                <td class="amount"><b>{{ $rp($slip['earnings_total']) }}</b></td>
            </tr>
        </tbody>
    </table>

    <table class="data">
        <thead>
            <tr>
                <th colspan="2" style="text-align:left;">Rincian Potongan</th>
            </tr>
        </thead>
        <tbody>
            @foreach ($slip['deductions'] as $row)
                <tr>
                    <td style="width:70%;">{{ $row['label'] }}</td>
                    <td class="amount" style="width:30%;">
                        {{ $row['deducted'] ? '- ' . $rp($row['amount']) : $rp($row['amount']) }}
                    </td>
                </tr>
            @endforeach
            <tr>
                <td><b>Total Potongan</b></td>
                <td class="amount"><b>- {{ $rp($slip['deductions_total']) }}</b></td>
            </tr>
        </tbody>
    </table>

    <table class="data">
        <tbody>
            <tr>
                <td style="width:70%; font-size:11pt;"><b>Gaji Bersih</b></td>
                <td class="amount" style="width:30%; font-size:11pt;"><b>{{ $rp($slip['net']) }}</b></td>
            </tr>
        </tbody>
    </table>

    @if ($slip['available'])
        <div style="font-size:8.5pt; color:#555; margin-top:4px;">
            Sumber data: Payroll periode {{ $period_label }} (status slip: {{ $slip['entry_status'] ?: '-' }}@if ($slip['paid_at']), dibayar {{ \Illuminate\Support\Carbon::parse($slip['paid_at'])->translatedFormat('d F Y') }}@endif).
        </div>
    @endif

    <div class="sign-row">
        <div class="sign-col">
            Diterima oleh,<br>
            <div class="sign-space"></div>
            <b>{{ $person['name'] }}</b>
        </div>
        <div class="sign-col">
            Samarinda, {{ $tanggal_label }}<br>
            Dibayar oleh, PT Teratai Sejahtera Line<br>
            <div class="sign-space"></div>
            <b>{{ $signer }}</b><br>{{ $signerTitle }}
        </div>
    </div>

    <div class="footer-note">
        Slip gaji diterbitkan elektronik oleh Teratai Sejahtera Line - {{ now()->translatedFormat('d F Y H:i') }} WITA.
        Slip resmi tetap mengacu pada modul Payroll.
    </div>
@endsection
