<?php $__env->startSection('report'); ?>
    <?php
        $avg = count($rows) > 0 ? array_sum(array_column($rows, 'kelengkapan')) / count($rows) : 0;
        $perhatian = count(array_filter($rows, fn ($r) => $r['kelengkapan'] < 70 || $r['kurang'] > 0));
    ?>
    <?php echo $__env->make('pdf.reports.partials.stats', ['stats' => [
        ['label' => 'Total Kapal', 'value' => number_format((int) ($summary['total'] ?? 0), 0, ',', '.')],
        ['label' => 'Armada Aktif', 'value' => number_format((int) ($summary['aktif'] ?? 0), 0, ',', '.')],
        ['label' => 'Rata-rata Kelengkapan', 'value' => number_format($avg, 1, ',', '.').'%'],
        ['label' => 'Perlu Perhatian', 'value' => number_format($perhatian, 0, ',', '.').' kapal'],
    ]], array_diff_key(get_defined_vars(), ['__data' => 1, '__path' => 1]))->render(); ?>

    <div class="rpt-section">Daftar Kapal & Kelengkapan Dokumen</div>
    <?php if(count($rows) === 0): ?>
        <div class="rpt-empty">Tidak ada data kapal pada filter ini.</div>
    <?php else: ?>
        <table class="data rpt">
            <thead>
            <tr>
                <th style="width:4%;" class="center">No</th>
                <th style="width:20%;">Kapal</th>
                <th style="width:10%;">Jenis</th>
                <th style="width:10%;">Navigasi</th>
                <th style="width:8%;">Status</th>
                <th style="width:15%;">Pangkalan</th>
                <th style="width:8%;" class="num">Kelengkapan</th>
                <th style="width:6%;" class="num">Kurang</th>
                <th style="width:7%;" class="num">Perjalanan</th>
            </tr>
            </thead>
            <tbody>
            <?php $__currentLoopData = $rows; $__env->addLoop($__currentLoopData); foreach($__currentLoopData as $row): $__env->incrementLoopIndices(); $loop = $__env->getLastLoop(); ?>
                <tr>
                    <td class="center"><?php echo e($loop->iteration); ?></td>
                    <td><strong><?php echo e($row['vessel_name']); ?></strong></td>
                    <td><?php echo e($row['vessel_type'] ? ucfirst(str_replace('_', ' ', $row['vessel_type'])) : '-'); ?></td>
                    <td><?php echo e($row['navigation_type'] ? ucfirst(str_replace('_', ' ', $row['navigation_type'])) : '-'); ?></td>
                    <td><?php echo e(ucfirst((string) ($row['operational_status'] ?? '-'))); ?></td>
                    <td><?php echo e($row['base_location'] ?: '-'); ?></td>
                    <td class="num <?php echo e($row['kelengkapan'] >= 90 ? 'rpt-ok' : ($row['kelengkapan'] >= 70 ? 'rpt-warn' : 'rpt-danger')); ?>"><?php echo e(number_format((float) $row['kelengkapan'], 1, ',', '.')); ?>%</td>
                    <td class="num"><?php echo e($row['kurang']); ?></td>
                    <td class="num"><?php echo e($row['voyages']); ?></td>
                </tr>
            <?php endforeach; $__env->popLoop(); $loop = $__env->getLastLoop(); ?>
            </tbody>
        </table>
    <?php endif; ?>
<?php $__env->stopSection(); ?>

<?php echo $__env->make('pdf.reports.layout', array_diff_key(get_defined_vars(), ['__data' => 1, '__path' => 1]))->render(); ?><?php /**PATH C:\Project\TerataiSejahteraLines\resources\views/pdf/reports/armada.blade.php ENDPATH**/ ?>