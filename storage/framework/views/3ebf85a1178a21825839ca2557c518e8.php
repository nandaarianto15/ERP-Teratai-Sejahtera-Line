<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="utf-8">
    <title><?php echo $__env->yieldContent('title', 'Dokumen'); ?></title>
    <style>
        @page { margin: 16mm 14mm 14mm 14mm; }
        * { box-sizing: border-box; }
        body { font-family: "DejaVu Sans", Arial, sans-serif; font-size: 10.5pt; color: #111; margin: 0; padding: 0; line-height: 1.4; word-wrap: break-word; }
        .kop { border-bottom: 2px solid #BA0C2F; padding-bottom: 8px; margin-bottom: 14px; }
        .kop table { width: 100%; border: 0; table-layout: fixed; }
        .kop td { border: 0; vertical-align: middle; padding: 0; word-wrap: break-word; }
        .kop .logo { width: 60px; height: 60px; background: #BA0C2F; color: #fff; text-align: center;
            font-size: 20pt; font-weight: bold; line-height: 60px; border-radius: 6px; letter-spacing: 1px; }
        .kop h1 { font-size: 15pt; margin: 0 0 3px 0; letter-spacing: 1.5px; color: #00205B; font-weight: bold; }
        .kop .sub { font-size: 8.5pt; color: #333; line-height: 1.4; }
        h2.doc-title { text-align: center; font-size: 13pt; text-transform: uppercase; letter-spacing: 2px;
            text-decoration: underline; margin: 12px 0 6px; }
        .doc-no { text-align: center; font-size: 10pt; margin-bottom: 14px; }
        table { border-collapse: collapse; page-break-inside: auto; }
        tr { page-break-inside: avoid; page-break-after: auto; }
        thead { display: table-header-group; }
        tfoot { display: table-footer-group; }
        table.data { width: 100%; border-collapse: collapse; margin: 8px 0; table-layout: fixed; word-wrap: break-word; }
        table.data th, table.data td { border: 1px solid #444; padding: 5px 7px; font-size: 9.5pt; vertical-align: top; word-wrap: break-word; overflow-wrap: break-word; }
        table.data th { background: #E3E8F0; }
        .clause { margin-bottom: 7px; font-size: 10pt; line-height: 1.45; text-align: justify; word-wrap: break-word; }
        .clause b { display: inline-block; min-width: 26px; }
        .field { display: table; width: 100%; margin-bottom: 6px; font-size: 10pt; table-layout: fixed; word-wrap: break-word; }
        .field .lbl { display: table-cell; width: 44%; vertical-align: top; font-weight: bold; word-wrap: break-word; }
        .field .val { display: table-cell; width: 56%; vertical-align: top; word-wrap: break-word; }
        .amount { text-align: right; white-space: nowrap; }
        .total-line { border-top: 2px solid #111; font-weight: bold; font-size: 11pt; }
        .sign-row { margin-top: 28px; display: table; width: 100%; page-break-inside: avoid; }
        .sign-col { display: table-cell; width: 50%; text-align: center; font-size: 10pt; vertical-align: top; }
        .sign-space { height: 64px; }
        .materai { font-size: 8.5pt; color: #555; }
        .page-break { page-break-before: always; }
        .footer-note { font-size: 8pt; color: #555; margin-top: 14px; page-break-inside: avoid; }
        .watermark { text-align: center; font-size: 8pt; color: #999; letter-spacing: 2px; margin-top: 8px; page-break-inside: avoid; }
        .amount-big { font-size: 12pt; font-weight: bold; }

        /* Watermark keamanan (statis, diulang tiap halaman oleh dompdf) */
        .wm-layer { position: fixed; top: -25mm; left: -25mm; width: 240mm; height: 340mm; opacity: 0.45; }
        .wm-row { position: absolute; white-space: nowrap; font-size: 7.5pt; letter-spacing: 0.6px; }
        .wm-item { margin-right: 12mm; }
    </style>
    <?php echo $__env->yieldPushContent('styles'); ?>
</head>
<body>
    <div class="kop">
        <table>
            <tr>
                <td style="width:65px; vertical-align:middle;"><div class="logo">BT</div></td>
                <td style="text-align:left; padding-left:14px; vertical-align:middle;">
                    <h1>PT TERATAI SEJAHTERA LINE</h1>
                    <div class="sub">
                        <?php echo e($lh['address'] ?? 'Jl. Mulawarman No. 23, Samarinda, Kalimantan Timur'); ?><br>
                        Telepon: <?php echo e($lh['phone'] ?? '(0541) 731034'); ?> &nbsp;|&nbsp; Email: <?php echo e($lh['email'] ?? 'admin@tertaisejahteraline.co.id'); ?>

                    </div>
                </td>
            </tr>
        </table>
    </div>

    <?php echo $__env->yieldContent('content'); ?>

    <?php ($wm = \App\Services\WatermarkService::pdf()); ?>
    <?php if($wm): ?>
        <div class="wm-layer">
            <?php for($r = 0; $r < 15; $r++): ?>
                <div class="wm-row" style="top: <?php echo e($r * 22); ?>mm; left: <?php echo e($r * 13); ?>mm; color: <?php echo e($wm['color']); ?>;">
                    <?php for($c = 0; $c < 3; $c++): ?>
                        <span class="wm-item"><?php echo e($wm['line1']); ?> &nbsp;&middot;&nbsp; <?php echo e($wm['line2']); ?></span>
                    <?php endfor; ?>
                </div>
            <?php endfor; ?>
        </div>
    <?php endif; ?>

    <div class="watermark">TERATAI SEJAHTERA LINE - DOKUMEN SISTEM</div>
</body>
</html>
<?php /**PATH C:\Project\TerataiSejahteraLines\resources\views/pdf/layout.blade.php ENDPATH**/ ?>