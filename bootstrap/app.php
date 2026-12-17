<?php

use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        commands: __DIR__.'/../routes/console.php',
        channels: __DIR__.'/../routes/channels.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        // Catatan: AddLinkHeadersForPreloadedAssets sengaja TIDAK dipakai.
        // Di build produksi middleware itu menulis header `Link` berisi puluhan
        // asset (4KB+ untuk halaman dashboard) yang melampaui fastcgi_buffer_size
        // nginx (4KB) sehingga nginx membalas 502 Bad Gateway. Preload asset sudah
        // ditangani tag <link rel="modulepreload"> di HTML oleh @vite.
        $middleware->web(append: [
            \App\Http\Middleware\HandleInertiaRequests::class,
            \App\Http\Middleware\EnsureActiveAccount::class,
        ]);

        $middleware->alias([
            'dev' => \App\Http\Middleware\EnsureDeveloper::class,
        ]);

        $middleware->validateCsrfTokens(except: [
            'api/attendance/ingest',
        ]);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        //
    })->create();
