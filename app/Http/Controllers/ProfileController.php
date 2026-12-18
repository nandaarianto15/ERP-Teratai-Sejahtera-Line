<?php

namespace App\Http\Controllers;

use App\Http\Requests\ProfileUpdateRequest;
use Illuminate\Contracts\Auth\MustVerifyEmail;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Redirect;
use Inertia\Inertia;
use Inertia\Response;

class ProfileController extends Controller
{
    /**
     * Display the user's profile form.
     */
    public function edit(Request $request): Response
    {
        return Inertia::render('Profile/Edit', [
            'mustVerifyEmail' => $request->user() instanceof MustVerifyEmail,
            'status' => session('status'),
        ]);
    }

    /**
     * Perubahan nama/email akun wajib melalui pengajuan kepada Developer.
     * Profil hanya digunakan untuk mengganti kata sandi sendiri.
     */
    public function update(ProfileUpdateRequest $request): RedirectResponse
    {
        return Redirect::route('profile.edit')->with('error', 'Perubahan nama atau email akun harus diajukan kepada Developer melalui Administrator.');
    }

    /**
     * Penghapusan akun wajib melalui pengajuan kepada Developer.
     */
    public function destroy(Request $request): RedirectResponse
    {
        abort(403, 'Penghapusan akun harus diajukan kepada Developer melalui Administrator.');
    }
}
