<?php $__env->startSection('title', $meta['title'] ?? 'Laporan'); ?>

<?php $__env->startPush('styles'); ?>
<style>
    .rpt-head { display: table; width: 100%; border-collapse: collapse; margin: 0 0 8px; border-bottom: 2px solid #BA0C2F; padding-bottom: 4px; }
    .rpt-head-main { display: table-cell; vertical-align: top; padding-bottom: 4px; }
    .rpt-id { display: table-cell; width: 38%; vertical-align: top; font-size: 7.6pt; padding-bottom: 4px; }
    .rpt-id .row { display: table; width: 100%; margin-bottom: 1px; }
    .rpt-id .lbl { display: table-cell; width: 42%; color: #5B6474; }
    .rpt-id .val { display: table-cell; font-weight: bold; color: #111827; }
    .rpt-kicker { font-size: 7pt; letter-spacing: 1px; text-transform: uppercase; color: #BA0C2F; font-weight: bold; }
    .rpt-title { font-size: 13.5pt; margin: 1px 0; color: #00205B; }
    .rpt-sub { font-size: 8.2pt; color: #444; }
    .rpt-summary { width: 100%; border-collapse: separate; border-spacing: 4px 0; margin: 0 0 7px; }
    .rpt-summary td.stat { width: 25%; border: 1px solid #E3E8F0; padding: 4px 6px; background: #F8FAFC; vertical-align: top; }
    .rpt-stat-lbl { font-size: 6.4pt; text-transform: uppercase; letter-spacing: .5px; color: #5B6474; }
    .rpt-stat-val { font-size: 9.5pt; font-weight: bold; color: #111827; margin-top: 1px; }
    .rpt-section { font-size: 8.8pt; font-weight: bold; color: #111827; margin: 7px 0 3px; }
    table.data.rpt { table-layout: auto; margin: 1px 0 4px; }
    table.data.rpt th { background: #EEF2F7; color: #1F2937; font-size: 7pt; text-transform: uppercase; letter-spacing: .2px; padding: 3px 4px; border-color: #CBD5E1; line-height: 1.2; }
    table.data.rpt td { font-size: 7.4pt; padding: 2.5px 4px; border-color: #D8DEE8; line-height: 1.25; }
    table.data.rpt tr:nth-child(even) td { background: #FAFBFD; }
    table.data.rpt td.num, table.data.rpt th.num { text-align: right; white-space: nowrap; }
    table.data.rpt td.center, table.data.rpt th.center { text-align: center; }
    table.data.rpt tr.total td { font-weight: bold; background: #F1F5F9 !important; }
    .rpt-empty { padding: 14px; text-align: center; color: #5B6474; border: 1px solid #E3E8F0; font-size: 8.5pt; }
    .rpt-note { margin-top: 8px; font-size: 7.2pt; color: #5B6474; page-break-inside: avoid; line-height: 1.35; }
    .rpt-danger { color: #BA0C2F; font-weight: bold; }
    .rpt-warn { color: #B45309; font-weight: bold; }
    .rpt-ok { color: #15803D; font-weight: bold; }
</style>
<?php $__env->stopPush(); ?>

<?php $__env->startSection('content'); ?>
    <?php echo $__env->make('pdf.reports.partials.header', array_diff_key(get_defined_vars(), ['__data' => 1, '__path' => 1]))->render(); ?>
    <?php echo $__env->yieldContent('report'); ?>
    <div class="rpt-note">
        Sumber data: <?php echo e($meta['source']); ?>. Filter: <?php echo e($meta['filter']); ?>, periode <?php echo e($meta['period']); ?>.
        Laporan ini dihasilkan otomatis oleh sistem dan sah tanpa tanda tangan basah.
    </div>
<?php $__env->stopSection(); ?>

<?php echo $__env->make('pdf.layout', array_diff_key(get_defined_vars(), ['__data' => 1, '__path' => 1]))->render(); ?><?php /**PATH C:\Project\TerataiSejahteraLines\resources\views/pdf/reports/layout.blade.php ENDPATH**/ ?>