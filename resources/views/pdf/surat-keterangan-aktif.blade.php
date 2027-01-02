@extends('pdf.layout')
@section('title', 'Surat Keterangan Aktif - ' . $person['name'])

@section('content')
    <h2 class="doc-title">Surat Keterangan Aktif</h2>
    <div class="doc-no">Nomor: {{ $letter->doc_no ?: '-' }}</div>

    <div style="font-size:10.5pt; line-height:1.6; text-align:justify;">
        Yang bertanda tangan di bawah ini, Direktur PT Teratai Sejahtera Line, dengan ini menerangkan bahwa:
    </div>

    <table style="width:100%; margin:8px 0 10px 0; font-size:10pt; border-collapse:collapse;">
        <tr>
            <td style="width:30%; padding:2px 0; vertical-align:top;">Nama</td>
            <td style="width:2%; vertical-align:top;">:</td>
            <td style="vertical-align:top;"><b>{{ $person['name'] }}</b></td>
        </tr>
        <tr>
            <td style="padding:2px 0; vertical-align:top;">NIK</td>
            <td style="vertical-align:top;">:</td>
            <td style="vertical-align:top;">{{ $person['nik'] ?: '-' }}</td>
        </tr>
        <tr>
            <td style="padding:2px 0; vertical-align:top;">{{ $person['category'] === 'ABK / Awak Kapal' ? 'Jabatan / Rank' : 'Jabatan' }}</td>
            <td style="vertical-align:top;">:</td>
            <td style="vertical-align:top;">{{ $person['position'] ?: '-' }}</td>
        </tr>
        <tr>
            <td style="padding:2px 0; vertical-align:top;">Kategori Pekerja</td>
            <td style="vertical-align:top;">:</td>
            <td style="vertical-align:top;">{{ $person['category'] }}</td>
        </tr>
        <tr>
            <td style="padding:2px 0; vertical-align:top;">Status Hubungan Kerja</td>
            <td style="vertical-align:top;">:</td>
            <td style="vertical-align:top;">{{ $person['employment_type'] }} / {{ $person['wage_type'] }}</td>
        </tr>
        <tr>
            <td style="padding:2px 0; vertical-align:top;">Tanggal Masuk</td>
            <td style="vertical-align:top;">:</td>
            <td style="vertical-align:top;">
                {{ $person['joined_on'] ? \Illuminate\Support\Carbon::parse($person['joined_on'])->translatedFormat('d F Y') : '-' }}
            </td>
        </tr>
        @if ($person['category'] === 'ABK / Awak Kapal')
            <tr>
                <td style="padding:2px 0; vertical-align:top;">Penempatan Saat Ini</td>
                <td style="vertical-align:top;">:</td>
                <td style="vertical-align:top;">
                    @if ($assignment)
                        {{ $assignment->vessel?->vessel_name ?? '-' }} - {{ $assignment->role }}
                        (sejak {{ $assignment->start_date ? \Illuminate\Support\Carbon::parse($assignment->start_date)->translatedFormat('d F Y') : '-' }})
                    @else
                        Belum ditempatkan
                    @endif
                </td>
            </tr>
        @endif
        <tr>
            <td style="padding:2px 0; vertical-align:top;">Status</td>
            <td style="vertical-align:top;">:</td>
            <td style="vertical-align:top;"><b>Aktif</b></td>
        </tr>
    </table>

    <div style="font-size:10.5pt; line-height:1.6; text-align:justify;">
        Adalah benar pekerja / awak kapal PT Teratai Sejahtera Line yang saat ini berstatus <b>aktif</b> bekerja
        dan masih terikat hubungan kerja dengan perusahaan. Surat keterangan ini dibuat untuk keperluan
        administrasi yang bersangkutan dan dapat dipergunakan sebagaimana mestinya.
    </div>

    @if (trim((string) $letter->isi) !== '')
        <div style="margin-top:10px; font-size:10pt; line-height:1.5; text-align:justify;">
            <b>Catatan:</b> {!! nl2br(e($letter->isi)) !!}
        </div>
    @endif

    <div class="sign-row">
        <div class="sign-col">&nbsp;</div>
        <div class="sign-col">
            Samarinda, {{ $tanggal_label }}<br>
            PT Teratai Sejahtera Line<br>
            <div class="sign-space"></div>
            <b>{{ $signer }}</b><br>{{ $signerTitle }}
        </div>
    </div>

    <div class="footer-note">Surat diterbitkan elektronik oleh Teratai Sejahtera Line - {{ now()->translatedFormat('d F Y H:i') }} WITA.</div>
@endsection
