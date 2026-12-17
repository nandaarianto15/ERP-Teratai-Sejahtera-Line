<?php if(! empty($stats)): ?>
    <table class="rpt-summary">
        <?php $__currentLoopData = array_chunk($stats, 4); $__env->addLoop($__currentLoopData); foreach($__currentLoopData as $chunk): $__env->incrementLoopIndices(); $loop = $__env->getLastLoop(); ?>
            <tr>
                <?php $__currentLoopData = $chunk; $__env->addLoop($__currentLoopData); foreach($__currentLoopData as $stat): $__env->incrementLoopIndices(); $loop = $__env->getLastLoop(); ?>
                    <td class="stat">
                        <div class="rpt-stat-lbl"><?php echo e($stat['label']); ?></div>
                        <div class="rpt-stat-val"><?php echo e($stat['value']); ?></div>
                    </td>
                <?php endforeach; $__env->popLoop(); $loop = $__env->getLastLoop(); ?>
                <?php for($i = count($chunk); $i < 4; $i++): ?>
                    <td style="border: 0; background: transparent;"></td>
                <?php endfor; ?>
            </tr>
        <?php endforeach; $__env->popLoop(); $loop = $__env->getLastLoop(); ?>
    </table>
<?php endif; ?>
<?php /**PATH C:\Project\TerataiSejahteraLines\resources\views/pdf/reports/partials/stats.blade.php ENDPATH**/ ?>