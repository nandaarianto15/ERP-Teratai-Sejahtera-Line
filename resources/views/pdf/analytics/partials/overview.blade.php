@include('pdf.reports.partials.stats', ['stats' => [
    ['label' => 'Pendapatan', 'value' => $rp($overview['revenue'] ?? 0)],
    ['label' => 'Biaya', 'value' => $rp($overview['cost'] ?? 0)],
    ['label' => 'Laba', 'value' => $rp($overview['profit'] ?? 0)],
    ['label' => 'Margin', 'value' => $pct($overview['margin'] ?? 0)],
    ['label' => 'Piutang', 'value' => $rp($overview['receivables'] ?? 0)],
    ['label' => 'Hutang', 'value' => $rp($overview['payables'] ?? 0)],
    ['label' => 'Saldo Kas & Bank', 'value' => $rp($overview['cash_balance'] ?? 0)],
    ['label' => 'Arus Kas Bersih', 'value' => $rp($overview['cash_burn'] ?? 0)],
    ['label' => 'Total Voyage', 'value' => $num($overview['voyages_total'] ?? 0)],
    ['label' => 'Tenaga Kerja Aktif', 'value' => $num($overview['workforce_active'] ?? 0)],
    ['label' => 'Nilai Inventory', 'value' => $rp($overview['inventory_value'] ?? 0)],
    ['label' => 'Dokumen Terverifikasi', 'value' => $pct($overview['documents_verified_pct'] ?? 0)],
]])

@php
    $toneLabels = ['success' => 'Baik', 'warning' => 'Perhatian', 'danger' => 'Kritis', 'info' => 'Info'];
@endphp

<div class="anl-section">Ringkasan Eksekutif dan Temuan Otomatis</div>
<div class="anl-sub">Temuan dan Rekomendasi Lintas Modul</div>
@if (count($insights) === 0)
    <div class="rpt-empty">Belum ada temuan otomatis pada periode ini.</div>
@else
    <table class="data rpt anl">
        <thead>
        <tr>
            <th style="width:3%;" class="center">No</th>
            <th style="width:11%;">Kategori</th>
            <th style="width:8%;">Tingkat</th>
            <th style="width:20%;">Temuan</th>
            <th style="width:44%;">Uraian Analisis</th>
            <th style="width:14%;" class="num">Metrik</th>
        </tr>
        </thead>
        <tbody>
        @foreach ($insights as $insight)
            <tr>
                <td class="center">{{ $loop->iteration }}</td>
                <td>{{ $insight['category'] ?? '-' }}</td>
                <td class="{{ ($insight['tone'] ?? '') === 'danger' ? 'anl-tone-danger' : (($insight['tone'] ?? '') === 'warning' ? 'anl-tone-warning' : 'anl-tone-success') }}">
                    {{ $toneLabels[$insight['tone'] ?? 'info'] ?? ucfirst((string) ($insight['tone'] ?? '-')) }}
                </td>
                <td><strong>{{ $insight['title'] ?? '-' }}</strong></td>
                <td>{{ $insight['detail'] ?? '-' }}</td>
                <td class="num">{{ $insight['metric'] ?? '-' }}</td>
            </tr>
        @endforeach
        </tbody>
    </table>
@endif

<div class="anl-sub">Potret Lintas Modul</div>
<table class="data rpt anl anl-kv">
    <thead>
    <tr>
        <th style="width:16%;">Modul</th>
        <th style="width:22%;">Indikator</th>
        <th style="width:12%;" class="num">Nilai</th>
        <th style="width:22%;">Indikator</th>
        <th style="width:12%;" class="num">Nilai</th>
        <th style="width:16%;">Catatan</th>
    </tr>
    </thead>
    <tbody>
    <tr>
        <td rowspan="3"><strong>Keuangan</strong></td>
        <td>Pendapatan / Biaya</td>
        <td class="num">{{ $rp($overview['revenue'] ?? 0) }} / {{ $rp($overview['cost'] ?? 0) }}</td>
        <td>Kas Masuk / Keluar Periode</td>
        <td class="num">{{ $rp($finance['summary']['cash_in'] ?? 0) }} / {{ $rp($finance['summary']['cash_out'] ?? 0) }}</td>
        <td>Selisih pendapatan dan biaya menjadi laba.</td>
    </tr>
    <tr>
        <td>Piutang / Hutang</td>
        <td class="num">{{ $rp($overview['receivables'] ?? 0) }} / {{ $rp($overview['payables'] ?? 0) }}</td>
        <td>PPN Neto</td>
        <td class="num">{{ $rp($finance['tax']['ppn_net'] ?? 0) }}</td>
        <td>PPN keluaran dikurangi PPN masukan.</td>
    </tr>
    <tr>
        <td>Laba</td>
        <td class="num">{{ $rp($overview['profit'] ?? 0) }}</td>
        <td>Margin</td>
        <td class="num">{{ $pct($overview['margin'] ?? 0) }}</td>
        <td>Laba dibagi pendapatan.</td>
    </tr>
    <tr>
        <td rowspan="2"><strong>Operasional</strong></td>
        <td>Kapal Aktif / Total</td>
        <td class="num">{{ $num($overview['vessels_active'] ?? 0) }} / {{ $num($overview['vessels_total'] ?? 0) }}</td>
        <td>Voyage Selesai / Total</td>
        <td class="num">{{ $num($operations['summary']['voyages_completed'] ?? 0) }} / {{ $num($operations['summary']['voyages_total'] ?? 0) }}</td>
        <td>Kelengkapan rata-rata {{ $pct($overview['completeness_avg'] ?? 0) }}.</td>
    </tr>
    <tr>
        <td>Konsumsi / Biaya BBM Kapal</td>
        <td class="num">{{ $num($overview['fuel_liters'] ?? 0, 2) }} L / {{ $rp($overview['fuel_cost'] ?? 0) }}</td>
        <td>Anomali BBM</td>
        <td class="num">{{ $num($overview['fuel_anomalies'] ?? 0) }} trip</td>
        <td>Total servis {{ $num($operations['summary']['service_count'] ?? 0) }} pekerjaan.</td>
    </tr>
    <tr>
        <td rowspan="2"><strong>SDM & Payroll</strong></td>
        <td>Tenaga Kerja Aktif</td>
        <td class="num">{{ $num($overview['workforce_active'] ?? 0) }} / {{ $num($overview['workforce_total'] ?? 0) }}</td>
        <td>Payroll Bersih Periode</td>
        <td class="num">{{ $rp($overview['payroll_net'] ?? 0) }}</td>
        <td>ABK {{ $num($hr['summary']['abk_active'] ?? 0) }} aktif, kantor {{ $num($hr['summary']['office_active'] ?? 0) }} aktif.</td>
    </tr>
    <tr>
        <td>Tingkat Kehadiran</td>
        <td class="num">{{ $pct($overview['attendance_rate'] ?? 0) }}</td>
        <td>Sisa Kasbon</td>
        <td class="num">{{ $rp($overview['kasbon_remaining'] ?? 0) }}</td>
        <td>Kontrak berakhir 90 hari: {{ $num($hr['summary']['contract_expiring_90'] ?? 0) }} orang.</td>
    </tr>
    <tr>
        <td rowspan="2"><strong>Inventory & BBM POS</strong></td>
        <td>Nilai Stok Inventory</td>
        <td class="num">{{ $rp($overview['inventory_value'] ?? 0) }}</td>
        <td>Item Stok Menipis</td>
        <td class="num">{{ $num($overview['inventory_low_stock'] ?? 0) }} item</td>
        <td>Total {{ $num($inventory['summary']['items'] ?? 0) }} item inventory.</td>
    </tr>
    <tr>
        <td>Stok BBM POS</td>
        <td class="num">{{ $num($overview['bbm_stock_liters'] ?? 0, 2) }} L</td>
        <td>Margin BBM POS</td>
        <td class="num">{{ $rp($overview['bbm_margin'] ?? 0) }}</td>
        <td>Penjualan {{ $num($inventory['summary']['bbm_sales_liters'] ?? 0, 2) }} L.</td>
    </tr>
    <tr>
        <td><strong>Dokumen</strong></td>
        <td>Total Dokumen Aktif</td>
        <td class="num">{{ $num($overview['documents_total'] ?? 0) }}</td>
        <td>Kedaluwarsa / Segera 30 Hari</td>
        <td class="num">{{ $num($overview['documents_expired'] ?? 0) }} / {{ $num($overview['documents_expiring_30'] ?? 0) }}</td>
        <td>Approval total {{ $num($overview['approvals_total'] ?? 0) }} catatan.</td>
    </tr>
    </tbody>
</table>

<div class="anl-sub">Analisis Keuangan Ringkas</div>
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
    </tr>
    </thead>
    <tbody>
    @forelse (($finance['monthly'] ?? []) as $row)
        <tr>
            <td>{{ $row['label'] ?? '-' }}</td>
            <td class="num">{{ $rp($row['revenue'] ?? 0) }}</td>
            <td class="num">{{ $rp($row['cost'] ?? 0) }}</td>
            <td class="num">{{ $rp($row['profit'] ?? 0) }}</td>
            <td class="num">{{ $row['margin'] !== null ? $pct($row['margin']) : '-' }}</td>
            <td class="num">{{ $rp($row['cash_in'] ?? 0) }}</td>
            <td class="num">{{ $rp($row['cash_out'] ?? 0) }}</td>
            <td class="num">{{ $rp($row['net_cash'] ?? 0) }}</td>
        </tr>
    @empty
        <tr><td colspan="8">Belum ada data keuangan bulanan pada periode ini.</td></tr>
    @endforelse
    </tbody>
</table>

<table class="anl-pair">
    <tr>
        <td>
            <div class="anl-sub">Umur Piutang dan Hutang</div>
            <table class="data rpt anl">
                <thead><tr><th>Kelompok Umur</th><th class="num">Piutang (AR)</th><th class="num">Hutang (AP)</th></tr></thead>
                <tbody>
                <tr><td>Belum Jatuh Tempo</td><td class="num">{{ $rp($finance['aging_ar']['current'] ?? 0) }}</td><td class="num">{{ $rp($finance['aging_ap']['current'] ?? 0) }}</td></tr>
                <tr><td>Terlambat 1-30 Hari</td><td class="num">{{ $rp($finance['aging_ar']['d1_30'] ?? 0) }}</td><td class="num">{{ $rp($finance['aging_ap']['d1_30'] ?? 0) }}</td></tr>
                <tr><td>Terlambat 31-60 Hari</td><td class="num">{{ $rp($finance['aging_ar']['d31_60'] ?? 0) }}</td><td class="num">{{ $rp($finance['aging_ap']['d31_60'] ?? 0) }}</td></tr>
                <tr><td>Terlambat &gt; 60 Hari</td><td class="num">{{ $rp($finance['aging_ar']['d60_plus'] ?? 0) }}</td><td class="num">{{ $rp($finance['aging_ap']['d60_plus'] ?? 0) }}</td></tr>
                <tr><td><strong>Total</strong></td><td class="num"><strong>{{ $rp($finance['aging_ar']['total'] ?? 0) }}</strong></td><td class="num"><strong>{{ $rp($finance['aging_ap']['total'] ?? 0) }}</strong></td></tr>
                </tbody>
            </table>
        </td>
        <td>
            <div class="anl-sub">Komposisi Biaya dari Bill per Kategori</div>
            <table class="data rpt anl">
                <thead><tr><th>Kategori Bill</th><th class="num">Jumlah Bill</th><th class="num">Total Biaya</th></tr></thead>
                <tbody>
                @forelse (($finance['bill_categories'] ?? []) as $row)
                    <tr><td>{{ $row['label'] ?? $row['category'] ?? 'Tanpa Kategori' }}</td><td class="num">{{ $num($row['count'] ?? 0) }}</td><td class="num">{{ $rp($row['total'] ?? 0) }}</td></tr>
                @empty
                    <tr><td colspan="3">Belum ada bill pada periode ini.</td></tr>
                @endforelse
                </tbody>
            </table>
        </td>
    </tr>
</table>

<div class="anl-sub">Realisasi Anggaran</div>
<table class="data rpt anl">
    <thead><tr><th>Nama Anggaran</th><th>Periode</th><th class="num">Anggaran</th><th class="num">Realisasi</th><th class="num">Sisa</th><th class="num">Pemakaian</th></tr></thead>
    <tbody>
    @forelse (($finance['budgets'] ?? []) as $budget)
        <tr>
            <td>{{ $budget['name'] ?? '-' }}</td>
            <td>{{ $budget['period'] ?? '-' }}</td>
            <td class="num">{{ $rp($budget['budget'] ?? 0) }}</td>
            <td class="num">{{ $rp($budget['real'] ?? 0) }}</td>
            <td class="num">{{ $rp($budget['remaining'] ?? 0) }}</td>
            <td class="num">{{ $budget['usage_pct'] !== null ? $pct($budget['usage_pct']) : '-' }}</td>
        </tr>
    @empty
        <tr><td colspan="6">Belum ada anggaran pada periode ini.</td></tr>
    @endforelse
    @if (count($finance['budgets'] ?? []) > 0)
        <tr>
            <td colspan="2"><strong>Total</strong></td>
            <td class="num"><strong>{{ $rp($finance['budget_total']['budget'] ?? 0) }}</strong></td>
            <td class="num"><strong>{{ $rp($finance['budget_total']['real'] ?? 0) }}</strong></td>
            <td class="num"><strong>{{ $rp($finance['budget_total']['remaining'] ?? 0) }}</strong></td>
            <td class="num">-</td>
        </tr>
    @endif
    </tbody>
</table>

<div class="anl-sub">Analisis Operasional dan SDM Ringkas</div>
<div class="anl-sub">Tren Voyage Bulanan per Status</div>
<table class="data rpt anl">
    <thead><tr><th style="width:12%;">Bulan</th><th class="num">Total Voyage</th><th>Rincian Status (label sesuai Voyage Management)</th></tr></thead>
    <tbody>
    @forelse (($operations['voyage_monthly'] ?? []) as $row)
        @php
            $voyageParts = [];
            foreach (($row['status_counts'] ?? []) as $statusKey => $statusCount) {
                if ((int) $statusCount > 0) {
                    $voyageParts[] = (\App\Services\AnalyticsService::voyageLabel($statusKey)).': '.$statusCount;
                }
            }
        @endphp
        <tr>
            <td>{{ $row['label'] ?? '-' }}</td>
            <td class="num">{{ $num($row['total'] ?? 0) }}</td>
            <td>{{ count($voyageParts) > 0 ? implode('; ', $voyageParts) : '-' }}</td>
        </tr>
    @empty
        <tr><td colspan="3">Belum ada data voyage pada periode ini.</td></tr>
    @endforelse
    </tbody>
</table>

<table class="anl-pair">
    <tr>
        <td>
            <div class="anl-sub">Tren BBM Kapal Bulanan</div>
            <table class="data rpt anl">
                <thead><tr><th>Bulan</th><th class="num">Liter</th><th class="num">Biaya</th><th class="num">Trip</th><th class="num">Anomali</th></tr></thead>
                <tbody>
                @forelse (($operations['fuel_monthly'] ?? []) as $row)
                    <tr><td>{{ $row['label'] ?? '-' }}</td><td class="num">{{ $num($row['liters'] ?? 0, 2) }}</td><td class="num">{{ $rp($row['cost'] ?? 0) }}</td><td class="num">{{ $num($row['trips'] ?? 0) }}</td><td class="num">{{ $num($row['anomalies'] ?? 0) }}</td></tr>
                @empty
                    <tr><td colspan="5">Belum ada data BBM kapal.</td></tr>
                @endforelse
                </tbody>
            </table>
        </td>
        <td>
            <div class="anl-sub">Rute Voyage Teratas</div>
            <table class="data rpt anl">
                <thead><tr><th>Rute</th><th class="num">Voyage</th><th class="num">Pendapatan</th><th class="num">Biaya</th></tr></thead>
                <tbody>
                @forelse (array_slice(($operations['top_routes'] ?? []), 0, 8) as $row)
                    <tr><td>{{ $row['route'] ?? '-' }}</td><td class="num">{{ $num($row['count'] ?? 0) }}</td><td class="num">{{ $rp($row['revenue'] ?? 0) }}</td><td class="num">{{ $rp($row['cost'] ?? 0) }}</td></tr>
                @empty
                    <tr><td colspan="4">Belum ada rute voyage.</td></tr>
                @endforelse
                </tbody>
            </table>
        </td>
    </tr>
</table>

<table class="anl-pair">
    <tr>
        <td>
            <div class="anl-sub">Tren Payroll Bulanan</div>
            <table class="data rpt anl">
                <thead><tr><th>Bulan</th><th class="num">Slip</th><th class="num">Bruto</th><th class="num">Bersih</th><th class="num">PPh 21</th></tr></thead>
                <tbody>
                @forelse (($hr['payroll_monthly'] ?? []) as $row)
                    <tr><td>{{ $row['label'] ?? '-' }}</td><td class="num">{{ $num($row['slips'] ?? 0) }}</td><td class="num">{{ $rp($row['gross'] ?? 0) }}</td><td class="num">{{ $rp($row['net'] ?? 0) }}</td><td class="num">{{ $rp($row['pph21'] ?? 0) }}</td></tr>
                @empty
                    <tr><td colspan="5">Belum ada data payroll.</td></tr>
                @endforelse
                </tbody>
            </table>
        </td>
        <td>
            <div class="anl-sub">Tingkat Kehadiran Bulanan</div>
            <table class="data rpt anl">
                <thead><tr><th>Bulan</th><th class="num">Hadir</th><th class="num">Total Catatan</th><th class="num">Kehadiran</th><th class="num">Terlambat</th></tr></thead>
                <tbody>
                @forelse (($hr['attendance_monthly'] ?? []) as $row)
                    <tr><td>{{ $row['label'] ?? '-' }}</td><td class="num">{{ $num($row['hadir'] ?? 0) }}</td><td class="num">{{ $num($row['total'] ?? 0) }}</td><td class="num">{{ $pct($row['rate'] ?? 0) }}</td><td class="num">{{ $num($row['late'] ?? 0) }}</td></tr>
                @empty
                    <tr><td colspan="5">Belum ada data absensi.</td></tr>
                @endforelse
                </tbody>
            </table>
        </td>
    </tr>
</table>

<div class="anl-sub">Analisis Inventory, BBM POS, dan Dokumen Ringkas</div>
<table class="anl-pair">
    <tr>
        <td>
            <div class="anl-sub">Nilai Stok Inventory per Kategori</div>
            <table class="data rpt anl">
                <thead><tr><th>Kategori</th><th class="num">Item</th><th class="num">Kuantitas</th><th class="num">Nilai Stok</th></tr></thead>
                <tbody>
                @forelse (($inventory['categories'] ?? []) as $row)
                    <tr><td>{{ $row['label'] ?? $row['category'] ?? 'Tanpa Kategori' }}</td><td class="num">{{ $num($row['items'] ?? 0) }}</td><td class="num">{{ $num($row['qty'] ?? 0, 2) }}</td><td class="num">{{ $rp($row['value'] ?? 0) }}</td></tr>
                @empty
                    <tr><td colspan="4">Belum ada item inventory.</td></tr>
                @endforelse
                </tbody>
            </table>
        </td>
        <td>
            <div class="anl-sub">Status Verifikasi Dokumen</div>
            <table class="data rpt anl">
                <thead><tr><th>Status</th><th class="num">Jumlah Dokumen</th></tr></thead>
                <tbody>
                @forelse (($documents['verification'] ?? []) as $row)
                    <tr><td>{{ $row['label'] ?? $row['status'] ?? '-' }}</td><td class="num">{{ $num($row['count'] ?? 0) }}</td></tr>
                @empty
                    <tr><td colspan="2">Belum ada dokumen aktif.</td></tr>
                @endforelse
                </tbody>
            </table>
        </td>
    </tr>
</table>

<table class="anl-pair">
    <tr>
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
        </td>
        <td>
            <div class="anl-sub">Proyeksi Kedaluwarsa Dokumen 6 Bulan</div>
            <table class="data rpt anl">
                <thead><tr><th>Bulan</th><th class="num">Jumlah Dokumen</th></tr></thead>
                <tbody>
                @forelse (($documents['expiry_monthly'] ?? []) as $row)
                    <tr><td>{{ $row['label'] ?? '-' }}</td><td class="num">{{ $num($row['count'] ?? 0) }}</td></tr>
                @empty
                    <tr><td colspan="2">Belum ada proyeksi kedaluwarsa.</td></tr>
                @endforelse
                </tbody>
            </table>
        </td>
    </tr>
</table>
