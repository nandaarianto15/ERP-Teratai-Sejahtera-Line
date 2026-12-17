import GuestLayout from '@/Layouts/GuestLayout';
import { type PageProps } from '@/types';
import { Head, useForm, usePage } from '@inertiajs/react';
import { FormEventHandler } from 'react';

export default function ForceChangePassword({ user }: { user: { name: string; email: string } }) {
    const { flash } = usePage<PageProps>().props;
    const { data, setData, put, processing, errors, reset } = useForm({
        current_password: '',
        password: '',
        password_confirmation: '',
    });

    const submit: FormEventHandler = (e) => {
        e.preventDefault();
        put('/ganti-password', {
            preserveScroll: true,
            onSuccess: () => {
                // Muat ulang penuh agar sync engine & realtime aktif dengan sesi baru.
                window.location.assign('/dashboard');
            },
        });
    };

    return (
        <GuestLayout>
            <Head title="Ganti Kata Sandi" />

            <p className="font-mono text-[11px] font-medium uppercase tracking-[0.2em] text-[#5B6474]">
                Keamanan Akun
            </p>
            <h1 className="mt-2 text-xl font-semibold tracking-tight text-[#111827]">
                Ganti Kata Sandi Pertama Anda
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-[#5B6474]">
                Halo <span className="font-medium text-[#111827]">{user.name}</span> ({user.email}).
                Untuk keamanan, Anda wajib mengganti kata sandi awal sebelum mengakses modul Teratai Sejahtera Line.
            </p>

            {flash?.error && (
                <p className="mt-4 rounded-md border-l-2 border-[#C94C4C] bg-[#C94C4C]/10 px-3.5 py-2.5 text-sm font-medium text-[#C94C4C]">
                    {flash.error}
                </p>
            )}

            <form onSubmit={submit} className="mt-6 space-y-4">
                <div>
                    <label htmlFor="current_password" className="block text-sm font-medium text-[#111827]">
                        Kata Sandi Awal
                    </label>
                    <input
                        id="current_password"
                        type="password"
                        value={data.current_password}
                        autoComplete="current-password"
                        autoFocus
                        onChange={(e) => setData('current_password', e.target.value)}
                        className="mt-1.5 block h-11 w-full rounded-lg border border-[#D5DAE3] bg-white px-3.5 text-sm text-[#111827] focus:border-[#BA0C2F] focus:outline-none focus:ring-4 focus:ring-[#BA0C2F]/15"
                    />
                    {errors.current_password && <p className="mt-1.5 text-sm text-[#C94C4C]">{errors.current_password}</p>}
                </div>

                <div>
                    <label htmlFor="password" className="block text-sm font-medium text-[#111827]">
                        Kata Sandi Baru
                    </label>
                    <input
                        id="password"
                        type="password"
                        value={data.password}
                        autoComplete="new-password"
                        onChange={(e) => setData('password', e.target.value)}
                        className="mt-1.5 block h-11 w-full rounded-lg border border-[#D5DAE3] bg-white px-3.5 text-sm text-[#111827] focus:border-[#BA0C2F] focus:outline-none focus:ring-4 focus:ring-[#BA0C2F]/15"
                    />
                    <p className="mt-1 text-xs text-[#5B6474]">Minimal 8 karakter, mengandung huruf dan angka, serta berbeda dari kata sandi awal.</p>
                    {errors.password && <p className="mt-1.5 text-sm text-[#C94C4C]">{errors.password}</p>}
                </div>

                <div>
                    <label htmlFor="password_confirmation" className="block text-sm font-medium text-[#111827]">
                        Konfirmasi Kata Sandi Baru
                    </label>
                    <input
                        id="password_confirmation"
                        type="password"
                        value={data.password_confirmation}
                        autoComplete="new-password"
                        onChange={(e) => setData('password_confirmation', e.target.value)}
                        className="mt-1.5 block h-11 w-full rounded-lg border border-[#D5DAE3] bg-white px-3.5 text-sm text-[#111827] focus:border-[#BA0C2F] focus:outline-none focus:ring-4 focus:ring-[#BA0C2F]/15"
                    />
                    {errors.password_confirmation && <p className="mt-1.5 text-sm text-[#C94C4C]">{errors.password_confirmation}</p>}
                </div>

                <button
                    type="submit"
                    disabled={processing}
                    className="inline-flex h-11 w-full items-center justify-center rounded-lg bg-[#BA0C2F] px-5 text-sm font-semibold text-white transition hover:bg-[#8E0924] disabled:opacity-60"
                >
                    {processing ? 'Menyimpan...' : 'Simpan & Lanjutkan'}
                </button>
            </form>
        </GuestLayout>
    );
}
