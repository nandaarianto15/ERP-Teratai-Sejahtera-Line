<div class="rpt-head">
    <div class="rpt-head-main">
        <div class="rpt-kicker">Laporan Resmi Perusahaan</div>
        <div class="rpt-title"><?php echo e($meta['title']); ?></div>
        <div class="rpt-sub"><?php echo e($meta['filter']); ?> &middot; <?php echo e($meta['period']); ?></div>
    </div>
    <div class="rpt-id">
        <div class="row"><span class="lbl">Kode Laporan</span><span class="val"><?php echo e($meta['code']); ?></span></div>
        <div class="row"><span class="lbl">Tanggal Cetak</span><span class="val"><?php echo e($meta['generatedAt']); ?> WITA</span></div>
        <div class="row"><span class="lbl">Dicetak Oleh</span><span class="val"><?php echo e($meta['generatedBy']); ?></span></div>
    </div>
</div>
<?php /**PATH C:\Project\TerataiSejahteraLines\resources\views/pdf/reports/partials/header.blade.php ENDPATH**/ ?>