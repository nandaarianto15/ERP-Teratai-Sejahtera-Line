<div class="anl-section">Analisis Keuangan</div>
@include('pdf.reports.partials.stats', ['stats' => [
    ['label' => 'Pendapatan Periode', 'value' => $rp($finance['summary']['revenue'] ?? 0)],
    ['label' => 'Biaya Periode', 'value' => $rp($finance['summary']['cost'] ?? 0)],
    ['label' => 'Laba Periode', 'value' => $rp($finance['summary']['profit'] ?? 0)],
    ['label' => 'Margin', 'value' => $pct($finance['summary']['margin'] ?? 0)],
]])

<div class="anl-sub">Tren Keuangan Bulanan</div>
@if (count($finance['monthly'] ?? []) === 0)
    <div class="rpt-empty">Belum ada data keuangan bulanan.</div>
@else
    <table class="data rpt anl">
        <thead>
        <tr>
            <th style="width:12%;">Bulan</th>
            <th class="num">Pendapatan</th>
            <th class="num">Biaya</th>
            <th class="num">Laba</th>
            <th class="num">Margin</th>
            <th class="num">Kas Masuk</th>
            <th class="num">Kas Keluar</th>
            <th class="num">Arus Kas Bersih</th>
            <th class="num">Invoice</th>
            <th class="num">Bill</th>
        </tr>
        </thead>
        <tbody>
        @foreach ($finance['monthly'] as $row)
            <tr>
                <td>{{ $row['label'] ?? '-' }}</td>
                <td class="num">{{ $rp($row['revenue'] ?? 0) }}</td>
                <td class="num">{{ $rp($row['cost'] ?? 0) }}</td>
                <td class="num">{{ $rp($row['profit'] ?? 0) }}</td>
                <td class="num">{{ $row['margin'] !== null ? $pct($row['margin']) : '-' }}</td>
                <td class="num">{{ $rp($row['cash_in'] ?? 0) }}</td>
                <td class="num">{{ $rp($row['cash_out'] ?? 0) }}</td>
                <td class="num">{{ $rp($row['net_cash'] ?? 0) }}</td>
                <td class="num">{{ $num($row['invoice_count'] ?? 0) }}</td>
                <td class="num">{{ $num($row['bill_count'] ?? 0) }}</td>
            </tr>
        @endforeach
        </tbody>
    </table>
@endif

<table class="anl-pair">
    <tr>
        <td>
            <div class="anl-sub">Umur Piutang (AR Aging)</div>
            <table class="data rpt anl">
                <thead><tr><th>Kelompok</th><th class="num">Nilai</th></tr></thead>
                <tbody>
                @foreach ([
                    'Belum Jatuh Tempo' => $finance['aging_ar']['current'] ?? 0,
                    'Terlambat 1-30 Hari' => $finance['aging_ar']['d1_30'] ?? 0,
                    'Terlambat 31-60 Hari' => $finance['aging_ar']['d31_60'] ?? 0,
                    'Terlambat > 60 Hari' => $finance['aging_ar']['d60_plus'] ?? 0,
                    'Total Piutang' => $finance['aging_ar']['total'] ?? 0,
                ] as $label => $value)
                    <tr><td>{{ $label }}</td><td class="num">{{ $rp($value) }}</td></tr>
                @endforeach
                <tr><td>Jumlah Overdue</td><td class="num">{{ $num($finance['aging_ar']['overdue_count'] ?? 0) }} dokumen</td></tr>
                </tbody>
            </table>
        </td>
        <td>
            <div class="anl-sub">Umur Hutang (AP Aging)</div>
            <table class="data rpt anl">
                <thead><tr><th>Kelompok</th><th class="num">Nilai</th></tr></thead>
                <tbody>
                @foreach ([
                    'Belum Jatuh Tempo' => $finance['aging_ap']['current'] ?? 0,
                    'Terlambat 1-30 Hari' => $finance['aging_ap']['d1_30'] ?? 0,
                    'Terlambat 31-60 Hari' => $finance['aging_ap']['d31_60'] ?? 0,
                    'Terlambat > 60 Hari' => $finance['aging_ap']['d60_plus'] ?? 0,
                    'Total Hutang' => $finance['aging_ap']['total'] ?? 0,
                ] as $label => $value)
                    <tr><td>{{ $label }}</td><td class="num">{{ $rp($value) }}</td></tr>
                @endforeach
                <tr><td>Jumlah Overdue</td><td class="num">{{ $num($finance['aging_ap']['overdue_count'] ?? 0) }} dokumen</td></tr>
                </tbody>
            </table>
        </td>
    </tr>
</table>

<table class="anl-pair">
    <tr>
        <td>
            <div class="anl-sub">Pajak</div>
            <table class="data rpt anl">
                <thead><tr><th>Jenis</th><th class="num">Nilai</th></tr></thead>
                <tbody>
                @foreach ([
                    'PPN Keluaran' => $finance['tax']['ppn_keluaran'] ?? 0,
                    'PPN Masukan' => $finance['tax']['ppn_masukan'] ?? 0,
                    'PPN Neto' => $finance['tax']['ppn_net'] ?? 0,
                    'PPh 23' => $finance['tax']['pph23'] ?? 0,
                    'PPh 21' => $finance['tax']['pph21'] ?? 0,
                ] as $label => $value)
                    <tr><td>{{ $label }}</td><td class="num">{{ $rp($value) }}</td></tr>
                @endforeach
                </tbody>
            </table>
            <div class="anl-sub">Aset Tetap</div>
            <table class="data rpt anl">
                <thead><tr><th>Kategori</th><th class="num">Jumlah</th><th class="num">Nilai Buku</th></tr></thead>
                <tbody>
                @forelse (($finance['assets']['by_category'] ?? []) as $asset)
                    <tr><td>{{ $asset['category'] ?? '-' }}</td><td class="num">{{ $num($asset['count'] ?? 0) }}</td><td class="num">{{ $rp($asset['book_value'] ?? 0) }}</td></tr>
                @empty
                    <tr><td colspan="3">Belum ada data aset.</td></tr>
                @endforelse
                <tr><td><strong>Total</strong></td><td class="num"><strong>{{ $num($finance['assets']['count'] ?? 0) }}</strong></td><td class="num"><strong>{{ $rp($finance['assets']['book_value'] ?? 0) }}</strong></td></tr>
                </tbody>
            </table>
        </td>
        <td>
            <div class="anl-sub">Realisasi Anggaran</div>
            <table class="data rpt anl">
                <thead><tr><th>Anggaran</th><th>Periode</th><th class="num">Anggaran</th><th class="num">Realisasi</th><th class="num">Pemakaian</th></tr></thead>
                <tbody>
                @forelse (($finance['budgets'] ?? []) as $budget)
                    <tr>
                        <td>{{ $budget['name'] ?? '-' }}</td>
                        <td>{{ $budget['period'] ?? '-' }}</td>
                        <td class="num">{{ $rp($budget['budget'] ?? 0) }}</td>
                        <td class="num">{{ $rp($budget['real'] ?? 0) }}</td>
                        <td class="num">{{ $budget['usage_pct'] !== null ? $pct($budget['usage_pct']) : '-' }}</td>
                    </tr>
                @empty
                    <tr><td colspan="5">Belum ada anggaran pada periode ini.</td></tr>
                @endforelse
                @if (count($finance['budgets'] ?? []) > 0)
                    <tr>
                        <td colspan="2"><strong>Total</strong></td>
                        <td class="num"><strong>{{ $rp($finance['budget_total']['budget'] ?? 0) }}</strong></td>
                        <td class="num"><strong>{{ $rp($finance['budget_total']['real'] ?? 0) }}</strong></td>
                        <td class="num">-</td>
                    </tr>
                @endif
                </tbody>
            </table>
            <div class="anl-sub">Customer Teratas</div>
            <table class="data rpt anl">
                <thead><tr><th>Customer</th><th class="num">Invoice</th><th class="num">Total</th><th class="num">Outstanding</th></tr></thead>
                <tbody>
                @forelse (($finance['top_customers'] ?? []) as $row)
                    <tr><td>{{ $row['name'] ?? '-' }}</td><td class="num">{{ $num($row['count'] ?? 0) }}</td><td class="num">{{ $rp($row['total'] ?? 0) }}</td><td class="num">{{ $rp($row['outstanding'] ?? 0) }}</td></tr>
                @empty
                    <tr><td colspan="4">Belum ada invoice pada periode ini.</td></tr>
                @endforelse
                </tbody>
            </table>
        </td>
    </tr>
</table>

<div class="anl-sub">Supplier Teratas</div>
<table class="data rpt anl">
    <thead><tr><th>Supplier</th><th class="num">Jumlah Bill</th><th class="num">Total</th><th class="num">Terbayar</th><th class="num">Outstanding</th></tr></thead>
    <tbody>
    @forelse (($finance['top_suppliers'] ?? []) as $row)
        <tr><td>{{ $row['name'] ?? '-' }}</td><td class="num">{{ $num($row['count'] ?? 0) }}</td><td class="num">{{ $rp($row['total'] ?? 0) }}</td><td class="num">{{ $rp($row['paid'] ?? 0) }}</td><td class="num">{{ $rp($row['outstanding'] ?? 0) }}</td></tr>
    @empty
        <tr><td colspan="5">Belum ada bill pada periode ini.</td></tr>
    @endforelse
    </tbody>
</table>

