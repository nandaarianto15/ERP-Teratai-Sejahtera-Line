<div class="anl-section">Analisis Inventory dan BBM POS</div>
@include('pdf.reports.partials.stats', ['stats' => [
    ['label' => 'Item Inventory', 'value' => $num($inventory['summary']['items'] ?? 0)],
    ['label' => 'Nilai Stok Inventory', 'value' => $rp($inventory['summary']['stock_value'] ?? 0)],
    ['label' => 'Stok Menipis', 'value' => $num($inventory['summary']['low_stock'] ?? 0)],
    ['label' => 'Stok Habis', 'value' => $num($inventory['summary']['out_of_stock'] ?? 0)],
    ['label' => 'Stok BBM POS', 'value' => $num($inventory['summary']['bbm_stock_liters'] ?? 0, 2).' L'],
    ['label' => 'Penjualan BBM', 'value' => $rp($inventory['summary']['bbm_sales_amount'] ?? 0)],
    ['label' => 'Pembelian BBM', 'value' => $rp($inventory['summary']['bbm_purchase_amount'] ?? 0)],
    ['label' => 'Margin BBM', 'value' => $rp($inventory['summary']['bbm_margin'] ?? 0)],
]])

<table class="anl-pair">
    <tr>
        <td>
            <div class="anl-sub">Inventory per Kategori</div>
            <table class="data rpt anl">
                <thead><tr><th>Kategori</th><th class="num">Item</th><th class="num">Kuantitas</th><th class="num">Nilai</th></tr></thead>
                <tbody>
                @forelse (($inventory['categories'] ?? []) as $row)
                    <tr><td>{{ $row['label'] ?? $row['category'] ?? '-' }}</td><td class="num">{{ $num($row['items'] ?? 0) }}</td><td class="num">{{ $num($row['qty'] ?? 0, 2) }}</td><td class="num">{{ $rp($row['value'] ?? 0) }}</td></tr>
                @empty
                    <tr><td colspan="4">Belum ada item inventory.</td></tr>
                @endforelse
                </tbody>
            </table>
            <div class="anl-sub">Stok per Lokasi</div>
            <table class="data rpt anl">
                <thead><tr><th>Lokasi</th><th class="num">Item</th><th class="num">Kuantitas</th><th class="num">Nilai</th></tr></thead>
                <tbody>
                @forelse (($inventory['locations'] ?? []) as $row)
                    <tr><td>{{ $row['name'] ?? '-' }}</td><td class="num">{{ $num($row['items'] ?? 0) }}</td><td class="num">{{ $num($row['qty'] ?? 0, 2) }}</td><td class="num">{{ $rp($row['value'] ?? 0) }}</td></tr>
                @empty
                    <tr><td colspan="4">Belum ada saldo stok lokasi.</td></tr>
                @endforelse
                </tbody>
            </table>
            <div class="anl-sub">Daftar Stok Menipis</div>
            <table class="data rpt anl">
                <thead><tr><th>SKU</th><th>Nama Item</th><th class="num">Stok</th><th class="num">Minimum</th><th>Status</th></tr></thead>
                <tbody>
                @forelse (($inventory['low_stock_list'] ?? []) as $row)
                    <tr>
                        <td>{{ $row['sku'] ?? '-' }}</td>
                        <td>{{ $row['name'] ?? '-' }}</td>
                        <td class="num">{{ $num($row['qty'] ?? 0, 2) }} {{ $row['unit'] ?? '' }}</td>
                        <td class="num">{{ $num($row['min_stock'] ?? 0, 2) }}</td>
                        <td class="{{ ! empty($row['out']) ? 'rpt-danger' : 'rpt-warn' }}">{{ ! empty($row['out']) ? 'Habis' : 'Menipis' }}</td>
                    </tr>
                @empty
                    <tr><td colspan="5">Tidak ada item yang menipis.</td></tr>
                @endforelse
                </tbody>
            </table>
        </td>
        <td>
            <div class="anl-sub">Tren BBM POS Bulanan</div>
            <table class="data rpt anl">
                <thead><tr><th>Bulan</th><th class="num">Penjualan (L)</th><th class="num">Nilai Jual</th><th class="num">Pembelian (L)</th><th class="num">Nilai Beli</th><th class="num">Margin</th></tr></thead>
                <tbody>
                @forelse (($inventory['bbm_monthly'] ?? []) as $row)
                    <tr>
                        <td>{{ $row['label'] ?? '-' }}</td>
                        <td class="num">{{ $num($row['sales_liters'] ?? 0, 2) }}</td>
                        <td class="num">{{ $rp($row['sales_amount'] ?? 0) }}</td>
                        <td class="num">{{ $num($row['purchase_liters'] ?? 0, 2) }}</td>
                        <td class="num">{{ $rp($row['purchase_amount'] ?? 0) }}</td>
                        <td class="num">{{ $rp($row['margin'] ?? 0) }}</td>
                    </tr>
                @empty
                    <tr><td colspan="6">Belum ada transaksi BBM POS.</td></tr>
                @endforelse
                </tbody>
            </table>
            <div class="anl-sub">Produk BBM POS</div>
            <table class="data rpt anl">
                <thead><tr><th>Produk</th><th class="num">Stok (L)</th><th class="num">Min (L)</th><th class="num">Penjualan (L)</th><th class="num">Nilai Jual</th><th>Status</th></tr></thead>
                <tbody>
                @forelse (($inventory['bbm_products'] ?? []) as $row)
                    <tr>
                        <td>{{ $row['name'] ?? '-' }}</td>
                        <td class="num">{{ $num($row['stock_liters'] ?? 0, 2) }}</td>
                        <td class="num">{{ $num($row['min_stock'] ?? 0, 2) }}</td>
                        <td class="num">{{ $num($row['sales_liters'] ?? 0, 2) }}</td>
                        <td class="num">{{ $rp($row['sales_amount'] ?? 0) }}</td>
                        <td class="{{ ! empty($row['low']) ? 'rpt-danger' : 'rpt-ok' }}">{{ ! empty($row['low']) ? 'Menipis' : 'Aman' }}</td>
                    </tr>
                @empty
                    <tr><td colspan="6">Belum ada produk BBM.</td></tr>
                @endforelse
                </tbody>
            </table>
            <div class="anl-sub">Pergerakan Inventory Bulanan</div>
            <table class="data rpt anl">
                <thead><tr><th>Bulan</th><th class="num">Masuk</th><th class="num">Keluar</th><th class="num">Transfer</th><th class="num">Penyesuaian</th><th class="num">Total</th></tr></thead>
                <tbody>
                @forelse (($inventory['movement_monthly'] ?? []) as $row)
                    <tr><td>{{ $row['label'] ?? '-' }}</td><td class="num">{{ $num($row['masuk'] ?? 0) }}</td><td class="num">{{ $num($row['keluar'] ?? 0) }}</td><td class="num">{{ $num($row['transfer'] ?? 0) }}</td><td class="num">{{ $num($row['penyesuaian'] ?? 0) }}</td><td class="num">{{ $num($row['total'] ?? 0) }}</td></tr>
                @empty
                    <tr><td colspan="6">Belum ada pergerakan inventory.</td></tr>
                @endforelse
                </tbody>
            </table>
        </td>
    </tr>
</table>

