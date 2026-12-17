<?php $__env->startSection('title', $meta['title'] ?? 'Laporan Analitik'); ?>

<?php $__env->startPush('styles'); ?>
<style>
    .anl-hero { width: 100%; border-collapse: collapse; margin: 0 0 8px; }
    .anl-hero td { border: 1px solid #D8DEE8; padding: 6px 8px; vertical-align: top; font-size: 7.6pt; }
    .anl-hero .lbl { color: #5B6474; font-size: 6.6pt; text-transform: uppercase; letter-spacing: .4px; }
    .anl-hero .val { color: #111827; font-weight: bold; font-size: 9pt; margin-top: 1px; }
    .anl-section { margin-top: 10px; padding: 6px 8px; background: #00205B; color: #FFFFFF; font-size: 9pt; font-weight: bold; letter-spacing: .5px; text-transform: uppercase; }
    .anl-sub { margin: 7px 0 2px; font-size: 8.4pt; font-weight: bold; color: #111827; }
    .anl-note { margin: 2px 0 6px; font-size: 7pt; color: #5B6474; }
    table.data.anl th { background: #EEF2F7; color: #1F2937; font-size: 6.8pt; padding: 3px 4px; border-color: #CBD5E1; }
    table.data.anl td { font-size: 7.1pt; padding: 2.5px 4px; border-color: #D8DEE8; }
    table.data.anl tr:nth-child(even) td { background: #FAFBFD; }
    .anl-pair { width: 100%; border-collapse: collapse; }
    .anl-pair > tbody > tr > td { width: 50%; vertical-align: top; padding: 0 4px 0 0; border: 0; }
    .anl-pair > tbody > tr > td + td { padding: 0 0 0 4px; }
    .anl-tone-danger { color: #BA0C2F; font-weight: bold; }
    .anl-tone-warning { color: #B45309; font-weight: bold; }
    .anl-tone-success { color: #15803D; font-weight: bold; }
    .anl-page-break { page-break-before: always; }
    .anl-kv td { font-size: 7.4pt; }
</style>
<?php $__env->stopPush(); ?>

<?php $__env->startSection('report'); ?>
    <?php
        $rp = fn ($v) => 'Rp '.number_format((float) ($v ?? 0), 0, ',', '.');
        $num = fn ($v, $d = 0) => number_format((float) ($v ?? 0), $d, ',', '.');
        $pct = fn ($v) => number_format((float) ($v ?? 0), 1, ',', '.').'%';
        $overview = $data['overview'] ?? [];
        $finance = $data['finance'] ?? [];
        $operations = $data['operations'] ?? [];
        $hr = $data['hr'] ?? [];
        $inventory = $data['inventory'] ?? [];
        $documents = $data['documents'] ?? [];
        $insights = $data['insights'] ?? [];
        $metaData = $data['meta'] ?? [];
        $partialMap = [
            'ringkasan' => 'overview',
            'keuangan' => 'finance',
            'operasional' => 'operations',
            'sdm' => 'hr',
            'inventory' => 'inventory',
            'dokumen' => 'documents',
        ];
    ?>

    <table class="anl-hero">
        <tr>
            <td style="width:25%;"><div class="lbl">Periode Analisis</div><div class="val"><?php echo e($metaData['period_label'] ?? '-'); ?></div></td>
            <td style="width:25%;"><div class="lbl">Cakupan</div><div class="val"><?php echo e($metaData['vessel_name'] ?? 'Semua Kapal'); ?></div></td>
            <td style="width:25%;"><div class="lbl">Jumlah Bulan</div><div class="val"><?php echo e($num($metaData['months_count'] ?? 0)); ?> bulan</div></td>
            <td style="width:25%;"><div class="lbl">Sumber</div><div class="val">Data langsung ERP</div></td>
        </tr>
    </table>

    <?php ($firstSection = true); ?>
    <?php $__currentLoopData = ($sections ?? []); $__env->addLoop($__currentLoopData); foreach($__currentLoopData as $sectionKey): $__env->incrementLoopIndices(); $loop = $__env->getLastLoop(); ?>
        <?php if(isset($partialMap[$sectionKey])): ?>
            <?php if(! $firstSection): ?>
                <div class="anl-page-break"></div>
            <?php endif; ?>
            <?php echo $__env->make('pdf.analytics.partials.'.$partialMap[$sectionKey], array_diff_key(get_defined_vars(), ['__data' => 1, '__path' => 1]))->render(); ?>
            <?php ($firstSection = false); ?>
        <?php endif; ?>
    <?php endforeach; $__env->popLoop(); $loop = $__env->getLastLoop(); ?>

    <div class="rpt-note">
        <strong>Catatan metodologi:</strong> seluruh angka dihitung langsung dari basis data Teratai Sejahtera Line ERP pada periode dan filter yang dipilih.
        Analisis bersifat internal untuk membantu pengambilan keputusan manajemen, bukan laporan audit resmi.
        <?php if(empty($metaData['can_view_balances'])): ?>
            Saldo kas dan bank disembunyikan sesuai hak akses pengguna.
        <?php endif; ?>
    </div>
<?php $__env->stopSection(); ?>

<?php echo $__env->make('pdf.reports.layout', array_diff_key(get_defined_vars(), ['__data' => 1, '__path' => 1]))->render(); ?><?php /**PATH C:\Project\TerataiSejahteraLines\resources\views/pdf/analytics/report.blade.php ENDPATH**/ ?>