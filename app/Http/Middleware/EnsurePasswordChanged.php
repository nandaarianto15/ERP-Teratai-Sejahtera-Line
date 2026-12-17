<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Symfony\Component\HttpFoundation\Response;

/**
 * Keamanan akun:
 * 1. Akun nonaktif langsung dikeluarkan.
 * 2. Pengguna dengan must_change_password=true wajib mengganti kata sandi
 *    terlebih dahulu sebelum mengakses modul lain.
 */
class EnsurePasswordChanged
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();

        if (! $user) {
            return $next($request);
        }

        if ($user->is_active === false) {
            Auth::guard('web')->logout();
            $request->session()->invalidate();
            $request->session()->regenerateToken();

            return redirect()->route('login')->with('error', 'Akun Anda sedang dinonaktifkan. Hubungi Administrator.');
        }

        if ($user->must_change_password) {
            $allowed = $request->routeIs('password.force.*')
                || $request->routeIs('logout')
                || $request->routeIs('password.update')
                || $request->routeIs('dev.impersonate.stop')
                || $request->is('ganti-password');

            if (! $allowed) {
                if ($request->isMethod('GET')) {
                    return redirect()->route('password.force.edit');
                }

                abort(403, 'Anda wajib mengganti kata sandi terlebih dahulu sebelum melanjutkan.');
            }
        }

        return $next($request);
    }
}
