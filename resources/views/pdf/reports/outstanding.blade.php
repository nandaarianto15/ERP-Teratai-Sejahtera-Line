@extends('pdf.reports.layout')

@section('report')
    @include('pdf.reports.partials.stats', ['stats' => [
        ['label' => 'Jumlah Rencana', 'value' => number_format((int) ($summary['rencana'] ?? 0), 0, ',', '.')],
        ['label' => 'Total Outstanding', 'value' => 'Rp '.number_format((float) ($summary['total'] ?? 0), 0, ',', '.')],
    ]])

    <div class="rpt-section">Outstanding - Rencana Pembayaran Belum Lunas</div>
    @if (count($rows) === 0)
        <div class="rpt-empty">Tidak ada rencana pembayaran yang belum lunas.</div>
    @else
        <table class="data rpt">
            <thead>
            <tr>
                <th style="width:5%;" class="center">No</th>
                <th style="width:21%;">Toko / Supplier</th>
                <th style="width:26%;">Keterangan</th>
                <th style="width:14%;">Nomor Cek / BG</th>
                <th style="width:17%;" class="num">Jumlah</th>
                <th style="width:17%;">Rencana Pembayaran</th>
            </tr>
            </thead>
            <tbody>
            @php $grandTotal = 0; @endphp
            @foreach ($rows as $row)
                @php $grandTotal += (float) $row['amount']; @endphp
                <tr>
                    <td class="center">{{ $loop->iteration }}</td>
                    <td><strong>{{ $row['supplier'] }}</strong></td>
                    <td>{{ $row['description'] }}</td>
                    <td>{{ $row['cheque'] }}</td>
                    <td class="num">Rp {{ number_format((float) $row['amount'], 0, ',', '.') }}</td>
                    <td>{{ $row['due_date'] ?: '-' }} ({{ $row['status'] }})</td>
                </tr>
            @endforeach
            <tr class="total">
                <td colspan="4" class="num">Total</td>
                <td class="num">Rp {{ number_format($grandTotal, 0, ',', '.') }}</td>
                <td></td>
            </tr>
            </tbody>
        </table>
    @endif
@endsection
