@extends('pdf.reports.layout')

@section('report')
    @include('pdf.reports.partials.stats', ['stats' => [
        ['label' => 'Jumlah Nota', 'value' => number_format(count($rows), 0, ',', '.')],
        ['label' => 'Total Nilai', 'value' => 'Rp '.number_format((float) ($summary['total'] ?? 0), 0, ',', '.')],
        ['label' => 'Lunas', 'value' => number_format((int) ($summary['lunas'] ?? 0), 0, ',', '.')],
        ['label' => 'Belum Lunas', 'value' => number_format((int) ($summary['belum'] ?? 0), 0, ',', '.')],
    ]])

    <div class="rpt-section">Rekap Nota per Toko</div>
    @if (count($rows) === 0)
        <div class="rpt-empty">Tidak ada nota pada rentang tanggal ini.</div>
    @else
        <table class="data rpt">
            <thead>
            <tr>
                <th style="width:5%;" class="center">No</th>
                <th style="width:24%;">Toko / Supplier</th>
                <th style="width:16%;">Ref PO / Kode</th>
                <th style="width:11%;">Tanggal Nota</th>
                <th style="width:16%;" class="num">Jumlah</th>
                <th style="width:12%;">Rencana Bayar</th>
                <th style="width:16%;">Status</th>
            </tr>
            </thead>
            <tbody>
            @php $grandTotal = 0; @endphp
            @foreach ($rows as $row)
                @php $grandTotal += (float) $row['total']; @endphp
                <tr>
                    <td class="center">{{ $loop->iteration }}</td>
                    <td><strong>{{ $row['supplier'] }}</strong></td>
                    <td>{{ $row['ref'] }}</td>
                    <td>{{ $row['issue_date'] }}</td>
                    <td class="num">Rp {{ number_format((float) $row['total'], 0, ',', '.') }}</td>
                    <td>{{ $row['due_date'] }}</td>
                    <td class="{{ $row['status'] === 'LUNAS' ? 'rpt-ok' : 'rpt-danger' }}">{{ $row['status'] }}</td>
                </tr>
            @endforeach
            <tr class="total">
                <td colspan="4" class="num">Total</td>
                <td class="num">Rp {{ number_format($grandTotal, 0, ',', '.') }}</td>
                <td colspan="2"></td>
            </tr>
            </tbody>
        </table>
    @endif
@endsection
