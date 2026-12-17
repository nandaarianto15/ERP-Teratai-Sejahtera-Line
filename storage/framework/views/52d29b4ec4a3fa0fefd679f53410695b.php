<?php echo $__env->make('pdf.reports.partials.stats', ['stats' => [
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
]], array_diff_key(get_defined_vars(), ['__data' => 1, '__path' => 1]))->render(); ?>

<?php
    $toneLabels = ['success' => 'Baik', 'warning' => 'Perhatian', 'danger' => 'Kritis', 'info' => 'Info'];
?>

<div class="anl-section">Ringkasan Eksekutif dan Temuan Otomatis</div>
<div class="anl-sub">Temuan dan Rekomendasi Lintas Modul</div>
<?php if(count($insights) === 0): ?>
    <div class="rpt-empty">Belum ada temuan otomatis pada periode ini.</div>
<?php else: ?>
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
        <?php $__currentLoopData = $insights; $__env->addLoop($__currentLoopData); foreach($__currentLoopData as $insight): $__env->incrementLoopIndices(); $loop = $__env->getLastLoop(); ?>
            <tr>
                <td class="center"><?php echo e($loop->iteration); ?></td>
                <td><?php echo e($insight['category'] ?? '-'); ?></td>
                <td class="<?php echo e(($insight['tone'] ?? '') === 'danger' ? 'anl-tone-danger' : (($insight['tone'] ?? '') === 'warning' ? 'anl-tone-warning' : 'anl-tone-success')); ?>">
                    <?php echo e($toneLabels[$insight['tone'] ?? 'info'] ?? ucfirst((string) ($insight['tone'] ?? '-'))); ?>

                </td>
                <td><strong><?php echo e($insight['title'] ?? '-'); ?></strong></td>
                <td><?php echo e($insight['detail'] ?? '-'); ?></td>
                <td class="num"><?php echo e($insight['metric'] ?? '-'); ?></td>
            </tr>
        <?php endforeach; $__env->popLoop(); $loop = $__env->getLastLoop(); ?>
        </tbody>
    </table>
<?php endif; ?>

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
        <td class="num"><?php echo e($rp($overview['revenue'] ?? 0)); ?> / <?php echo e($rp($overview['cost'] ?? 0)); ?></td>
        <td>Kas Masuk / Keluar Periode</td>
        <td class="num"><?php echo e($rp($finance['summary']['cash_in'] ?? 0)); ?> / <?php echo e($rp($finance['summary']['cash_out'] ?? 0)); ?></td>
        <td>Selisih pendapatan dan biaya menjadi laba.</td>
    </tr>
    <tr>
        <td>Piutang / Hutang</td>
        <td class="num"><?php echo e($rp($overview['receivables'] ?? 0)); ?> / <?php echo e($rp($overview['payables'] ?? 0)); ?></td>
        <td>PPN Neto</td>
        <td class="num"><?php echo e($rp($finance['tax']['ppn_net'] ?? 0)); ?></td>
        <td>PPN keluaran dikurangi PPN masukan.</td>
    </tr>
    <tr>
        <td>Laba</td>
        <td class="num"><?php echo e($rp($overview['profit'] ?? 0)); ?></td>
        <td>Margin</td>
        <td class="num"><?php echo e($pct($overview['margin'] ?? 0)); ?></td>
        <td>Laba dibagi pendapatan.</td>
    </tr>
    <tr>
        <td rowspan="2"><strong>Operasional</strong></td>
        <td>Kapal Aktif / Total</td>
        <td class="num"><?php echo e($num($overview['vessels_active'] ?? 0)); ?> / <?php echo e($num($overview['vessels_total'] ?? 0)); ?></td>
        <td>Voyage Selesai / Total</td>
        <td class="num"><?php echo e($num($operations['summary']['voyages_completed'] ?? 0)); ?> / <?php echo e($num($operations['summary']['voyages_total'] ?? 0)); ?></td>
        <td>Kelengkapan rata-rata <?php echo e($pct($overview['completeness_avg'] ?? 0)); ?>.</td>
    </tr>
    <tr>
        <td>Konsumsi / Biaya BBM Kapal</td>
        <td class="num"><?php echo e($num($overview['fuel_liters'] ?? 0, 2)); ?> L / <?php echo e($rp($overview['fuel_cost'] ?? 0)); ?></td>
        <td>Anomali BBM</td>
        <td class="num"><?php echo e($num($overview['fuel_anomalies'] ?? 0)); ?> trip</td>
        <td>Total servis <?php echo e($num($operations['summary']['service_count'] ?? 0)); ?> pekerjaan.</td>
    </tr>
    <tr>
        <td rowspan="2"><strong>SDM & Payroll</strong></td>
        <td>Tenaga Kerja Aktif</td>
        <td class="num"><?php echo e($num($overview['workforce_active'] ?? 0)); ?> / <?php echo e($num($overview['workforce_total'] ?? 0)); ?></td>
        <td>Payroll Bersih Periode</td>
        <td class="num"><?php echo e($rp($overview['payroll_net'] ?? 0)); ?></td>
        <td>ABK <?php echo e($num($hr['summary']['abk_active'] ?? 0)); ?> aktif, kantor <?php echo e($num($hr['summary']['office_active'] ?? 0)); ?> aktif.</td>
    </tr>
    <tr>
        <td>Tingkat Kehadiran</td>
        <td class="num"><?php echo e($pct($overview['attendance_rate'] ?? 0)); ?></td>
        <td>Sisa Kasbon</td>
        <td class="num"><?php echo e($rp($overview['kasbon_remaining'] ?? 0)); ?></td>
        <td>Kontrak berakhir 90 hari: <?php echo e($num($hr['summary']['contract_expiring_90'] ?? 0)); ?> orang.</td>
    </tr>
    <tr>
        <td rowspan="2"><strong>Inventory & BBM POS</strong></td>
        <td>Nilai Stok Inventory</td>
        <td class="num"><?php echo e($rp($overview['inventory_value'] ?? 0)); ?></td>
        <td>Item Stok Menipis</td>
        <td class="num"><?php echo e($num($overview['inventory_low_stock'] ?? 0)); ?> item</td>
        <td>Total <?php echo e($num($inventory['summary']['items'] ?? 0)); ?> item inventory.</td>
    </tr>
    <tr>
        <td>Stok BBM POS</td>
        <td class="num"><?php echo e($num($overview['bbm_stock_liters'] ?? 0, 2)); ?> L</td>
        <td>Margin BBM POS</td>
        <td class="num"><?php echo e($rp($overview['bbm_margin'] ?? 0)); ?></td>
        <td>Penjualan <?php echo e($num($inventory['summary']['bbm_sales_liters'] ?? 0, 2)); ?> L.</td>
    </tr>
    <tr>
        <td><strong>Dokumen</strong></td>
        <td>Total Dokumen Aktif</td>
        <td class="num"><?php echo e($num($overview['documents_total'] ?? 0)); ?></td>
        <td>Kedaluwarsa / Segera 30 Hari</td>
        <td class="num"><?php echo e($num($overview['documents_expired'] ?? 0)); ?> / <?php echo e($num($overview['documents_expiring_30'] ?? 0)); ?></td>
        <td>Approval total <?php echo e($num($overview['approvals_total'] ?? 0)); ?> catatan.</td>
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
    <?php $__empty_1 = true; $__currentLoopData = ($finance['monthly'] ?? []); $__env->addLoop($__currentLoopData); foreach($__currentLoopData as $row): $__env->incrementLoopIndices(); $loop = $__env->getLastLoop(); $__empty_1 = false; ?>
        <tr>
            <td><?php echo e($row['label'] ?? '-'); ?></td>
            <td class="num"><?php echo e($rp($row['revenue'] ?? 0)); ?></td>
            <td class="num"><?php echo e($rp($row['cost'] ?? 0)); ?></td>
            <td class="num"><?php echo e($rp($row['profit'] ?? 0)); ?></td>
            <td class="num"><?php echo e($row['margin'] !== null ? $pct($row['margin']) : '-'); ?></td>
            <td class="num"><?php echo e($rp($row['cash_in'] ?? 0)); ?></td>
            <td class="num"><?php echo e($rp($row['cash_out'] ?? 0)); ?></td>
            <td class="num"><?php echo e($rp($row['net_cash'] ?? 0)); ?></td>
        </tr>
    <?php endforeach; $__env->popLoop(); $loop = $__env->getLastLoop(); if ($__empty_1): ?>
        <tr><td colspan="8">Belum ada data keuangan bulanan pada periode ini.</td></tr>
    <?php endif; ?>
    </tbody>
</table>

<table class="anl-pair">
    <tr>
        <td>
            <div class="anl-sub">Umur Piutang dan Hutang</div>
            <table class="data rpt anl">
                <thead><tr><th>Kelompok Umur</th><th class="num">Piutang (AR)</th><th class="num">Hutang (AP)</th></tr></thead>
                <tbody>
                <tr><td>Belum Jatuh Tempo</td><td class="num"><?php echo e($rp($finance['aging_ar']['current'] ?? 0)); ?></td><td class="num"><?php echo e($rp($finance['aging_ap']['current'] ?? 0)); ?></td></tr>
                <tr><td>Terlambat 1-30 Hari</td><td class="num"><?php echo e($rp($finance['aging_ar']['d1_30'] ?? 0)); ?></td><td class="num"><?php echo e($rp($finance['aging_ap']['d1_30'] ?? 0)); ?></td></tr>
                <tr><td>Terlambat 31-60 Hari</td><td class="num"><?php echo e($rp($finance['aging_ar']['d31_60'] ?? 0)); ?></td><td class="num"><?php echo e($rp($finance['aging_ap']['d31_60'] ?? 0)); ?></td></tr>
                <tr><td>Terlambat &gt; 60 Hari</td><td class="num"><?php echo e($rp($finance['aging_ar']['d60_plus'] ?? 0)); ?></td><td class="num"><?php echo e($rp($finance['aging_ap']['d60_plus'] ?? 0)); ?></td></tr>
                <tr><td><strong>Total</strong></td><td class="num"><strong><?php echo e($rp($finance['aging_ar']['total'] ?? 0)); ?></strong></td><td class="num"><strong><?php echo e($rp($finance['aging_ap']['total'] ?? 0)); ?></strong></td></tr>
                </tbody>
            </table>
        </td>
        <td>
            <div class="anl-sub">Komposisi Biaya dari Bill per Kategori</div>
            <table class="data rpt anl">
                <thead><tr><th>Kategori Bill</th><th class="num">Jumlah Bill</th><th class="num">Total Biaya</th></tr></thead>
                <tbody>
                <?php $__empty_1 = true; $__currentLoopData = ($finance['bill_categories'] ?? []); $__env->addLoop($__currentLoopData); foreach($__currentLoopData as $row): $__env->incrementLoopIndices(); $loop = $__env->getLastLoop(); $__empty_1 = false; ?>
                    <tr><td><?php echo e($row['label'] ?? $row['category'] ?? 'Tanpa Kategori'); ?></td><td class="num"><?php echo e($num($row['count'] ?? 0)); ?></td><td class="num"><?php echo e($rp($row['total'] ?? 0)); ?></td></tr>
                <?php endforeach; $__env->popLoop(); $loop = $__env->getLastLoop(); if ($__empty_1): ?>
                    <tr><td colspan="3">Belum ada bill pada periode ini.</td></tr>
                <?php endif; ?>
                </tbody>
            </table>
        </td>
    </tr>
</table>

<div class="anl-sub">Realisasi Anggaran</div>
<table class="data rpt anl">
    <thead><tr><th>Nama Anggaran</th><th>Periode</th><th class="num">Anggaran</th><th class="num">Realisasi</th><th class="num">Sisa</th><th class="num">Pemakaian</th></tr></thead>
    <tbody>
    <?php $__empty_1 = true; $__currentLoopData = ($finance['budgets'] ?? []); $__env->addLoop($__currentLoopData); foreach($__currentLoopData as $budget): $__env->incrementLoopIndices(); $loop = $__env->getLastLoop(); $__empty_1 = false; ?>
        <tr>
            <td><?php echo e($budget['name'] ?? '-'); ?></td>
            <td><?php echo e($budget['period'] ?? '-'); ?></td>
            <td class="num"><?php echo e($rp($budget['budget'] ?? 0)); ?></td>
            <td class="num"><?php echo e($rp($budget['real'] ?? 0)); ?></td>
            <td class="num"><?php echo e($rp($budget['remaining'] ?? 0)); ?></td>
            <td class="num"><?php echo e($budget['usage_pct'] !== null ? $pct($budget['usage_pct']) : '-'); ?></td>
        </tr>
    <?php endforeach; $__env->popLoop(); $loop = $__env->getLastLoop(); if ($__empty_1): ?>
        <tr><td colspan="6">Belum ada anggaran pada periode ini.</td></tr>
    <?php endif; ?>
    <?php if(count($finance['budgets'] ?? []) > 0): ?>
        <tr>
            <td colspan="2"><strong>Total</strong></td>
            <td class="num"><strong><?php echo e($rp($finance['budget_total']['budget'] ?? 0)); ?></strong></td>
            <td class="num"><strong><?php echo e($rp($finance['budget_total']['real'] ?? 0)); ?></strong></td>
            <td class="num"><strong><?php echo e($rp($finance['budget_total']['remaining'] ?? 0)); ?></strong></td>
            <td class="num">-</td>
        </tr>
    <?php endif; ?>
    </tbody>
</table>

<div class="anl-sub">Analisis Operasional dan SDM Ringkas</div>
<div class="anl-sub">Tren Voyage Bulanan per Status</div>
<table class="data rpt anl">
    <thead><tr><th style="width:12%;">Bulan</th><th class="num">Total Voyage</th><th>Rincian Status (label sesuai Voyage Management)</th></tr></thead>
    <tbody>
    <?php $__empty_1 = true; $__currentLoopData = ($operations['voyage_monthly'] ?? []); $__env->addLoop($__currentLoopData); foreach($__currentLoopData as $row): $__env->incrementLoopIndices(); $loop = $__env->getLastLoop(); $__empty_1 = false; ?>
        <?php
            $voyageParts = [];
            foreach (($row['status_counts'] ?? []) as $statusKey => $statusCount) {
                if ((int) $statusCount > 0) {
                    $voyageParts[] = (\App\Services\AnalyticsService::voyageLabel($statusKey)).': '.$statusCount;
                }
            }
        ?>
        <tr>
            <td><?php echo e($row['label'] ?? '-'); ?></td>
            <td class="num"><?php echo e($num($row['total'] ?? 0)); ?></td>
            <td><?php echo e(count($voyageParts) > 0 ? implode('; ', $voyageParts) : '-'); ?></td>
        </tr>
    <?php endforeach; $__env->popLoop(); $loop = $__env->getLastLoop(); if ($__empty_1): ?>
        <tr><td colspan="3">Belum ada data voyage pada periode ini.</td></tr>
    <?php endif; ?>
    </tbody>
</table>

<table class="anl-pair">
    <tr>
        <td>
            <div class="anl-sub">Tren BBM Kapal Bulanan</div>
            <table class="data rpt anl">
                <thead><tr><th>Bulan</th><th class="num">Liter</th><th class="num">Biaya</th><th class="num">Trip</th><th class="num">Anomali</th></tr></thead>
                <tbody>
                <?php $__empty_1 = true; $__currentLoopData = ($operations['fuel_monthly'] ?? []); $__env->addLoop($__currentLoopData); foreach($__currentLoopData as $row): $__env->incrementLoopIndices(); $loop = $__env->getLastLoop(); $__empty_1 = false; ?>
                    <tr><td><?php echo e($row['label'] ?? '-'); ?></td><td class="num"><?php echo e($num($row['liters'] ?? 0, 2)); ?></td><td class="num"><?php echo e($rp($row['cost'] ?? 0)); ?></td><td class="num"><?php echo e($num($row['trips'] ?? 0)); ?></td><td class="num"><?php echo e($num($row['anomalies'] ?? 0)); ?></td></tr>
                <?php endforeach; $__env->popLoop(); $loop = $__env->getLastLoop(); if ($__empty_1): ?>
                    <tr><td colspan="5">Belum ada data BBM kapal.</td></tr>
                <?php endif; ?>
                </tbody>
            </table>
        </td>
        <td>
            <div class="anl-sub">Rute Voyage Teratas</div>
            <table class="data rpt anl">
                <thead><tr><th>Rute</th><th class="num">Voyage</th><th class="num">Pendapatan</th><th class="num">Biaya</th></tr></thead>
                <tbody>
                <?php $__empty_1 = true; $__currentLoopData = array_slice(($operations['top_routes'] ?? []), 0, 8); $__env->addLoop($__currentLoopData); foreach($__currentLoopData as $row): $__env->incrementLoopIndices(); $loop = $__env->getLastLoop(); $__empty_1 = false; ?>
                    <tr><td><?php echo e($row['route'] ?? '-'); ?></td><td class="num"><?php echo e($num($row['count'] ?? 0)); ?></td><td class="num"><?php echo e($rp($row['revenue'] ?? 0)); ?></td><td class="num"><?php echo e($rp($row['cost'] ?? 0)); ?></td></tr>
                <?php endforeach; $__env->popLoop(); $loop = $__env->getLastLoop(); if ($__empty_1): ?>
                    <tr><td colspan="4">Belum ada rute voyage.</td></tr>
                <?php endif; ?>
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
                <?php $__empty_1 = true; $__currentLoopData = ($hr['payroll_monthly'] ?? []); $__env->addLoop($__currentLoopData); foreach($__currentLoopData as $row): $__env->incrementLoopIndices(); $loop = $__env->getLastLoop(); $__empty_1 = false; ?>
                    <tr><td><?php echo e($row['label'] ?? '-'); ?></td><td class="num"><?php echo e($num($row['slips'] ?? 0)); ?></td><td class="num"><?php echo e($rp($row['gross'] ?? 0)); ?></td><td class="num"><?php echo e($rp($row['net'] ?? 0)); ?></td><td class="num"><?php echo e($rp($row['pph21'] ?? 0)); ?></td></tr>
                <?php endforeach; $__env->popLoop(); $loop = $__env->getLastLoop(); if ($__empty_1): ?>
                    <tr><td colspan="5">Belum ada data payroll.</td></tr>
                <?php endif; ?>
                </tbody>
            </table>
        </td>
        <td>
            <div class="anl-sub">Tingkat Kehadiran Bulanan</div>
            <table class="data rpt anl">
                <thead><tr><th>Bulan</th><th class="num">Hadir</th><th class="num">Total Catatan</th><th class="num">Kehadiran</th><th class="num">Terlambat</th></tr></thead>
                <tbody>
                <?php $__empty_1 = true; $__currentLoopData = ($hr['attendance_monthly'] ?? []); $__env->addLoop($__currentLoopData); foreach($__currentLoopData as $row): $__env->incrementLoopIndices(); $loop = $__env->getLastLoop(); $__empty_1 = false; ?>
                    <tr><td><?php echo e($row['label'] ?? '-'); ?></td><td class="num"><?php echo e($num($row['hadir'] ?? 0)); ?></td><td class="num"><?php echo e($num($row['total'] ?? 0)); ?></td><td class="num"><?php echo e($pct($row['rate'] ?? 0)); ?></td><td class="num"><?php echo e($num($row['late'] ?? 0)); ?></td></tr>
                <?php endforeach; $__env->popLoop(); $loop = $__env->getLastLoop(); if ($__empty_1): ?>
                    <tr><td colspan="5">Belum ada data absensi.</td></tr>
                <?php endif; ?>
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
                <?php $__empty_1 = true; $__currentLoopData = ($inventory['categories'] ?? []); $__env->addLoop($__currentLoopData); foreach($__currentLoopData as $row): $__env->incrementLoopIndices(); $loop = $__env->getLastLoop(); $__empty_1 = false; ?>
                    <tr><td><?php echo e($row['label'] ?? $row['category'] ?? 'Tanpa Kategori'); ?></td><td class="num"><?php echo e($num($row['items'] ?? 0)); ?></td><td class="num"><?php echo e($num($row['qty'] ?? 0, 2)); ?></td><td class="num"><?php echo e($rp($row['value'] ?? 0)); ?></td></tr>
                <?php endforeach; $__env->popLoop(); $loop = $__env->getLastLoop(); if ($__empty_1): ?>
                    <tr><td colspan="4">Belum ada item inventory.</td></tr>
                <?php endif; ?>
                </tbody>
            </table>
        </td>
        <td>
            <div class="anl-sub">Status Verifikasi Dokumen</div>
            <table class="data rpt anl">
                <thead><tr><th>Status</th><th class="num">Jumlah Dokumen</th></tr></thead>
                <tbody>
                <?php $__empty_1 = true; $__currentLoopData = ($documents['verification'] ?? []); $__env->addLoop($__currentLoopData); foreach($__currentLoopData as $row): $__env->incrementLoopIndices(); $loop = $__env->getLastLoop(); $__empty_1 = false; ?>
                    <tr><td><?php echo e($row['label'] ?? $row['status'] ?? '-'); ?></td><td class="num"><?php echo e($num($row['count'] ?? 0)); ?></td></tr>
                <?php endforeach; $__env->popLoop(); $loop = $__env->getLastLoop(); if ($__empty_1): ?>
                    <tr><td colspan="2">Belum ada dokumen aktif.</td></tr>
                <?php endif; ?>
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
                <?php $__empty_1 = true; $__currentLoopData = ($inventory['bbm_monthly'] ?? []); $__env->addLoop($__currentLoopData); foreach($__currentLoopData as $row): $__env->incrementLoopIndices(); $loop = $__env->getLastLoop(); $__empty_1 = false; ?>
                    <tr>
                        <td><?php echo e($row['label'] ?? '-'); ?></td>
                        <td class="num"><?php echo e($num($row['sales_liters'] ?? 0, 2)); ?></td>
                        <td class="num"><?php echo e($rp($row['sales_amount'] ?? 0)); ?></td>
                        <td class="num"><?php echo e($num($row['purchase_liters'] ?? 0, 2)); ?></td>
                        <td class="num"><?php echo e($rp($row['purchase_amount'] ?? 0)); ?></td>
                        <td class="num"><?php echo e($rp($row['margin'] ?? 0)); ?></td>
                    </tr>
                <?php endforeach; $__env->popLoop(); $loop = $__env->getLastLoop(); if ($__empty_1): ?>
                    <tr><td colspan="6">Belum ada transaksi BBM POS.</td></tr>
                <?php endif; ?>
                </tbody>
            </table>
        </td>
        <td>
            <div class="anl-sub">Proyeksi Kedaluwarsa Dokumen 6 Bulan</div>
            <table class="data rpt anl">
                <thead><tr><th>Bulan</th><th class="num">Jumlah Dokumen</th></tr></thead>
                <tbody>
                <?php $__empty_1 = true; $__currentLoopData = ($documents['expiry_monthly'] ?? []); $__env->addLoop($__currentLoopData); foreach($__currentLoopData as $row): $__env->incrementLoopIndices(); $loop = $__env->getLastLoop(); $__empty_1 = false; ?>
                    <tr><td><?php echo e($row['label'] ?? '-'); ?></td><td class="num"><?php echo e($num($row['count'] ?? 0)); ?></td></tr>
                <?php endforeach; $__env->popLoop(); $loop = $__env->getLastLoop(); if ($__empty_1): ?>
                    <tr><td colspan="2">Belum ada proyeksi kedaluwarsa.</td></tr>
                <?php endif; ?>
                </tbody>
            </table>
        </td>
    </tr>
</table>
<?php /**PATH C:\Project\TerataiSejahteraLines\resources\views/pdf/analytics/partials/overview.blade.php ENDPATH**/ ?>