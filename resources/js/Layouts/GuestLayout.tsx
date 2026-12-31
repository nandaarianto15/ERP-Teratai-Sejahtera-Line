import { Head, Link } from '@inertiajs/react';
import BrandLogo from '@/Components/ui/BrandLogo';
import { PropsWithChildren } from 'react';
// [WATERMARK NONAKTIF] Aktifkan kembali watermark dengan menghapus komentar pada import ini
// dan pada pemakaian <SecurityWatermark /> di bagian bawah file ini.
// import SecurityWatermark from '@/Components/watermark/SecurityWatermark';

/**
 * Layout halaman autentikasi selain login (lupa/reset kata sandi, verifikasi).
 * Bersih, fokus, dan konsisten dengan identitas visual TSL.
 */
export default function Guest({ children }: PropsWithChildren) {
    return (
        <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-[#F5F7FB] px-4 py-10 font-sans text-ink">
            <Head title="Teratai Sejahtera Line" />

            <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 h-72 bg-[#0B223D]"
            >
                <div
                    className="absolute inset-0"
                    style={{
                        background:
                            'radial-gradient(70% 90% at 80% 0%, rgba(10,154,219,0.25) 0%, rgba(10,154,219,0) 65%)',
                    }}
                />
            </div>

            <div className="relative z-10 w-full min-w-0 max-w-md">
                <div className="mb-6 flex items-center justify-center gap-3">
                    <Link href="/" className="flex items-center gap-3 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5CC8F5]/60">
                        <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white p-1.5 shadow-[0_8px_22px_-10px_rgba(0,0,0,0.55)]">
                            <BrandLogo variant="full" className="h-full w-full" decorative />
                        </span>
                        <span className="leading-tight">
                            <span className="block text-[16px] font-bold tracking-[-0.01em] text-white">
                                Teratai Sejahtera Line
                            </span>
                            <span className="mt-0.5 block text-[9.5px] font-semibold uppercase tracking-[0.16em] text-[#8FB4D6]">
                                Shipping &amp; Fleet ERP
                            </span>
                        </span>
                    </Link>
                </div>

                <div className="rounded-2xl border border-hairline bg-white p-7 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_24px_60px_-32px_rgba(15,23,42,0.24)] sm:p-8">
                    {children}
                </div>

                <p className="mt-6 text-center text-[11.5px] text-subtle">
                    © 2026 PT Teratai Sejahtera Line · Samarinda
                </p>
            </div>
        </div>
    );
}
