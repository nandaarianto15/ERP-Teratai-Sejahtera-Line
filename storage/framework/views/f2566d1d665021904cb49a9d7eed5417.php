<!DOCTYPE html>
<html lang="<?php echo e(str_replace('_', '-', app()->getLocale())); ?>">
    <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <meta name="theme-color" content="#BA0C2F">

        
        <link rel="manifest" href="/build/manifest.webmanifest">

        <title inertia><?php echo e(config('app.name', 'Laravel')); ?></title>

        <!-- Fonts -->
        <link rel="preconnect" href="https://fonts.bunny.net">
        

        <link rel="preconnect" href="https://fonts.googleapis.com">
        <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
        <link href="https://fonts.googleapis.com/css2?family=Archivo:wght@400;500;600&family=IBM+Plex+Mono:wght@400;500;600&display=swap" rel="stylesheet">

        <!-- Scripts -->
        <?php echo app('Tighten\Ziggy\BladeRouteGenerator')->generate(); ?>
        
        <?php
            $reverb = config('broadcasting.connections.reverb', []);
            $btRealtime = [
                'broadcast' => config('broadcasting.default') === 'reverb'
                    && \App\Services\Dev\FeatureFlagService::enabled('realtime')
                    ? [
                        'key' => $reverb['key'] ?? null,
                        'host' => $reverb['options']['host'] ?? null,
                        'port' => $reverb['options']['port'] ?? null,
                        'scheme' => $reverb['options']['scheme'] ?? null,
                    ]
                    : null,
                'user_id' => auth()->id(),
                'roles' => auth()->user()?->roles()->pluck('slug')->values() ?? [],
            ];
        ?>
        <script>window.__BT_REALTIME__ = <?php echo json_encode($btRealtime, 15, 512) ?>;</script>
        <?php echo app('Illuminate\Foundation\Vite')->reactRefresh(); ?>
        <?php echo app('Illuminate\Foundation\Vite')(['resources/js/app.tsx', "resources/js/Pages/{$page['component']}.tsx"]); ?>
        <?php if (!isset($__inertiaSsrDispatched)) { $__inertiaSsrDispatched = true; $__inertiaSsrResponse = app(\Inertia\Ssr\Gateway::class)->dispatch($page); }  if ($__inertiaSsrResponse) { echo $__inertiaSsrResponse->head; } ?>
    </head>
    <body class="font-sans antialiased">
        <?php if (!isset($__inertiaSsrDispatched)) { $__inertiaSsrDispatched = true; $__inertiaSsrResponse = app(\Inertia\Ssr\Gateway::class)->dispatch($page); }  if ($__inertiaSsrResponse) { echo $__inertiaSsrResponse->body; } elseif (config('inertia.use_script_element_for_initial_page')) { ?><script data-page="app" type="application/json"><?php echo json_encode($page, JSON_HEX_TAG); ?></script><div id="app"></div><?php } else { ?><div id="app" data-page="<?php echo e(json_encode($page)); ?>"></div><?php } ?>
    </body>
</html>
<?php /**PATH C:\Project\TerataiSejahteraLines\resources\views/app.blade.php ENDPATH**/ ?>