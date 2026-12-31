import { type PageProps } from '@/types';
import BrandLogo from '@/Components/ui/BrandLogo';
import { Head, router, usePage } from '@inertiajs/react';
import { ArrowRight, Eye, EyeOff, Lock, Mail, ShieldCheck } from 'lucide-react';
import { FormEventHandler, useRef, useState } from 'react';

const POP_KEY = 'bt-sidebar-pop';

export default function Login({
    status,
}: {
    status?: string;
    canResetPassword: boolean;
}) {
    const { errors } = usePage<PageProps>().props;

    // Input email & kata sandi sengaja TIDAK dikendalikan state React (uncontrolled).
    // Nilai dibaca langsung dari elemen form saat submit agar isian dari browser
    // autofill / password manager tidak pernah hilang dan selalu terkirim ke server.
    const emailRef = useRef<HTMLInputElement>(null);
    const passwordRef = useRef<HTMLInputElement>(null);
    const [remember, setRemember] = useState(false);
    const [processing, setProcessing] = useState(false);
    const [showPassword, setShowPassword] = useState(false);

    const submit: FormEventHandler = (e) => {
        e.preventDefault();
        if (processing) return;

        const email = (emailRef.current?.value ?? '').trim();
        const password = passwordRef.current?.value ?? '';

        setProcessing(true);
        router.post(
            route('login'),
            { email, password, remember },
            {
                preserveScroll: true,
                onSuccess: () => {
                    try {
                        window.sessionStorage.setItem(POP_KEY, '1');
                    } catch {
                        /* sessionStorage tak tersedia: penanda dilewati. */
                    }
                    window.location.assign('/dashboard');
                },
                onError: () => {
                    if (passwordRef.current) passwordRef.current.value = '';
                },
                onFinish: () => setProcessing(false),
            },
        );
    };

    return (
        <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#0B223D] px-5 py-8 font-sans text-ink antialiased sm:px-8">
            <Head title="Masuk" />

            {/* Latar laut: navy pekat tanpa grid/glow, dengan garis gelombang dan kompas tipis. */}
            <div aria-hidden="true" className="pointer-events-none absolute inset-0">
                <svg
                    className="absolute inset-x-0 bottom-0 h-[42vh] w-full"
                    viewBox="0 0 1440 420"
                    preserveAspectRatio="none"
                >
                    <path
                        d="M0 210 C220 130 360 280 580 200 C800 120 940 270 1160 190 C1300 142 1380 160 1440 140 L1440 420 L0 420 Z"
                        fill="#0E2C4F"
                    />
                    <path
                        d="M0 262 C240 186 400 330 620 250 C840 170 1000 320 1220 240 C1340 198 1400 214 1440 200 L1440 420 L0 420 Z"
                        fill="#0A2342"
                    />
                    <path
                        d="M0 330 C260 262 440 392 680 320 C900 254 1080 380 1300 312 C1370 290 1410 292 1440 284 L1440 420 L0 420 Z"
                        fill="#071B33"
                    />
                    <path
                        d="M0 210 C220 130 360 280 580 200 C800 120 940 270 1160 190 C1300 142 1380 160 1440 140"
                        fill="none"
                        stroke="#0A9ADB"
                        strokeOpacity="0.35"
                        strokeWidth="1.5"
                    />
                    <path
                        d="M0 262 C240 186 400 330 620 250 C840 170 1000 320 1220 240 C1340 198 1400 214 1440 200"
                        fill="none"
                        stroke="#35B8EE"
                        strokeOpacity="0.18"
                        strokeWidth="1.5"
                    />
                </svg>

                {/* Kompas garis tipis: penanda arah, bukan ornamen dekoratif berlebih. */}
                <svg
                    className="absolute -right-24 top-1/2 hidden h-[460px] w-[460px] -translate-y-1/2 opacity-[0.08] lg:block"
                    viewBox="0 0 400 400"
                    fill="none"
                    stroke="#9AD8F7"
                    strokeWidth="1.2"
                >
                    <circle cx="200" cy="200" r="150" />
                    <circle cx="200" cy="200" r="104" />
                    <circle cx="200" cy="200" r="58" />
                    <path d="M200 20 V380 M20 200 H380 M86 86 L314 314 M314 86 L86 314" />
                    <path
                        d="M200 58 L214 186 L342 200 L214 214 L200 342 L186 214 L58 200 L186 186 Z"
                        fill="#9AD8F7"
                        fillOpacity="0.35"
                        stroke="none"
                    />
                </svg>
            </div>

            <div className="relative z-10 flex w-full min-w-0 max-w-6xl flex-col items-center">
                {/* Identitas & pesan utama, terpusat */}
                <header className="flex w-full flex-col items-center text-center">
                    <div className="flex flex-col items-center gap-3 sm:flex-row sm:gap-4">
                        <span className="flex h-24 w-24 shrink-0 items-center justify-center rounded-2xl bg-white p-2 shadow-[0_24px_50px_-24px_rgba(0,0,0,0.75)]">
                            <BrandLogo variant="full" className="h-full w-full" />
                        </span>
                        <span className="text-center sm:text-left">
                            <span className="block text-[22px] font-extrabold leading-tight tracking-[-0.02em] text-white sm:text-[26px]">
                                Teratai Sejahtera Line
                            </span>
                            <span className="mt-1 block text-[10.5px] font-bold uppercase tracking-[0.22em] text-[#7DD3F5]">
                                Shipping &amp; Fleet ERP
                            </span>
                        </span>
                    </div>

                    <p className="mt-5 flex items-center gap-3 text-[10.5px] font-bold uppercase tracking-[0.2em] text-[#8FD3F4]">
                        <span aria-hidden="true" className="h-px w-8 bg-[#35B8EE]/70" />
                        Sistem ERP Pelayaran Terpadu
                        <span aria-hidden="true" className="h-px w-8 bg-[#35B8EE]/70" />
                    </p>
                </header>

                {/* Form masuk */}
                <main className="mt-6 w-full min-w-0 max-w-[430px]">
                    <div className="rounded-2xl border border-white/10 bg-white p-6 shadow-[0_40px_90px_-42px_rgba(0,0,0,0.85)] sm:p-7">
                        <div className="mb-5">
                            {/* <p className="flex items-center gap-2 text-[10.5px] font-bold uppercase tracking-[0.16em] text-primary">
                                <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-accent" />
                                Akses Sistem
                            </p> */}
                            <h2 className="mt-2 text-[23px] font-bold leading-tight tracking-[-0.025em] text-ink">
                                Masuk ke akun Anda
                            </h2>
                            <p className="mt-1.5 text-[13px] leading-relaxed text-muted">
                                Gunakan email dan kata sandi yang diberikan Administrator.
                            </p>
                        </div>

                        {status && (
                            <div
                                role="status"
                                className="mb-5 flex items-start gap-2.5 rounded-xl border border-[#C7E6D2] bg-[#F3FBF6] px-3.5 py-2.5 text-[12.5px] font-medium leading-relaxed text-[#146C35]"
                            >
                                <ShieldCheck size={16} className="mt-0.5 shrink-0" />
                                <span>{status}</span>
                            </div>
                        )}

                        <form onSubmit={submit} noValidate>
                            <div>
                                <label htmlFor="email" className="mb-1.5 block text-[13px] font-semibold text-ink">
                                    Email
                                </label>
                                <div className="relative">
                                    <Mail
                                        size={16}
                                        aria-hidden="true"
                                        className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8796AA]"
                                    />
                                    <input
                                        ref={emailRef}
                                        id="email"
                                        type="email"
                                        name="email"
                                        defaultValue=""
                                        autoFocus
                                        autoComplete="username"
                                        placeholder="nama@tsl.com"
                                        aria-invalid={Boolean(errors.email)}
                                        className={`block h-11 w-full rounded-[10px] border bg-white py-2 pl-10 pr-3.5 text-[13.5px] text-ink transition placeholder:text-[#9AA8BA] hover:border-[#B9C5D6] focus:outline-none focus:ring-[3px] ${
                                            errors.email
                                                ? 'border-[#D98D91] focus:border-danger focus:ring-danger/10'
                                                : 'border-hairline focus:border-primary focus:ring-primary/10'
                                        }`}
                                    />
                                </div>
                                {errors.email && (
                                    <p role="alert" className="mt-1.5 text-[12.5px] font-medium text-danger">
                                        {errors.email}
                                    </p>
                                )}
                            </div>

                            <div className="mt-4">
                                <label htmlFor="password" className="mb-1.5 block text-[13px] font-semibold text-ink">
                                    Kata Sandi
                                </label>
                                <div className="relative">
                                    <Lock
                                        size={16}
                                        aria-hidden="true"
                                        className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8796AA]"
                                    />
                                    <input
                                        ref={passwordRef}
                                        id="password"
                                        type={showPassword ? 'text' : 'password'}
                                        name="password"
                                        defaultValue=""
                                        autoComplete="current-password"
                                        placeholder="Masukkan kata sandi"
                                        aria-invalid={Boolean(errors.password)}
                                        className={`block h-11 w-full rounded-[10px] border bg-white py-2 pl-10 pr-11 text-[13.5px] text-ink transition placeholder:text-[#9AA8BA] hover:border-[#B9C5D6] focus:outline-none focus:ring-[3px] ${
                                            errors.password
                                                ? 'border-[#D98D91] focus:border-danger focus:ring-danger/10'
                                                : 'border-hairline focus:border-primary focus:ring-primary/10'
                                        }`}
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setShowPassword((v) => !v)}
                                        onMouseDown={(e) => e.preventDefault()}
                                        aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                                        title={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                                        className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-[10px] text-[#8796AA] transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/40"
                                    >
                                        {showPassword ? <EyeOff size={17} aria-hidden="true" /> : <Eye size={17} aria-hidden="true" />}
                                    </button>
                                </div>
                                {errors.password && (
                                    <p role="alert" className="mt-1.5 text-[12.5px] font-medium text-danger">
                                        {errors.password}
                                    </p>
                                )}
                            </div>

                            <div className="mt-4 flex items-center justify-between gap-4">
                                <label className="flex cursor-pointer select-none items-center gap-2">
                                    <input
                                        type="checkbox"
                                        id="remember"
                                        name="remember"
                                        checked={remember}
                                        onChange={(e) => setRemember(e.target.checked)}
                                        className="h-4 w-4 rounded-[4px] border-[#C5D0DE] text-primary focus:ring-2 focus:ring-primary/25"
                                    />
                                    <span className="text-[13px] text-muted">Ingat saya di perangkat ini</span>
                                </label>
                            </div>

                            <button
                                type="submit"
                                disabled={processing}
                                className="mt-6 inline-flex h-11 w-full items-center justify-center gap-2 rounded-[10px] bg-primary px-5 text-[13.5px] font-semibold text-white shadow-[0_12px_26px_-12px_rgba(29,78,158,0.7)] transition-colors hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
                            >
                                {processing ? (
                                    <>
                                        <span
                                            aria-hidden="true"
                                            className="h-4 w-4 animate-spin rounded-full border-2 border-white/35 border-t-white"
                                        />
                                        Memproses...
                                    </>
                                ) : (
                                    <>
                                        Masuk
                                        <ArrowRight size={16} aria-hidden="true" />
                                    </>
                                )}
                            </button>
                        </form>

                        <div className="mt-5 flex items-start gap-2 border-t border-hairline-soft pt-4 text-[11.5px] leading-relaxed text-muted">
                            <ShieldCheck size={14} className="mt-0.5 shrink-0 text-[#15803D]" aria-hidden="true" />
                            <span>
                                Koneksi aman. Hubungi Administrator bila mengalami kendala akses.
                            </span>
                        </div>
                    </div>

                    <p className="mt-5 text-center text-[11.5px] text-[#8FA9C6]">
                        © 2026 PT Teratai Sejahtera Line · Samarinda, Kalimantan Timur
                    </p>
                </main>
            </div>
        </div>
    );
}
