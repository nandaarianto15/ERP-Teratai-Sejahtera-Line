import ImpersonationBanner from '@/Components/dev/ImpersonationBanner';
import OfflineBanner from '@/Components/sync/OfflineBanner';
import SyncDrawer from '@/Components/sync/SyncDrawer';
import BrandLogo from '@/Components/ui/BrandLogo';
import { ToastHost } from '@/Components/ui/Toast';
import { type PageProps } from '@/types';
import { Link, usePage } from '@inertiajs/react';
import { Anchor, Bell, House, ShoppingCart, UserRound } from 'lucide-react';
import { ReactNode } from 'react';
import { cn } from './ui';

const NAV_ITEMS = [
    {
        href: '/dashboard',
        label: 'Beranda',
        icon: House,
        match: (path: string) => path === '/' || path.startsWith('/dashboard'),
    },
    {
        href: '/perjalanan',
        label: 'Perjalanan',
        icon: Anchor,
        match: (path: string) => path.startsWith('/perjalanan'),
    },
    {
        href: '/permintaan-barang',
        label: 'Permintaan',
        icon: ShoppingCart,
        match: (path: string) => path.startsWith('/permintaan-barang'),
    },
    {
        href: '/profile',
        label: 'Akun',
        icon: UserRound,
        match: (path: string) => path.startsWith('/profile') || path.startsWith('/notifikasi'),
    },
] as const;

function initialsOf(name: string): string {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return 'K';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

/**
 * Floating bottom bar kapten dengan bentuk "menukik" di menu aktif:
 * latar bar berupa SVG dengan lekukan di posisi item aktif, dan item aktif
 * memiliki lingkaran sendiri yang sedikit terangkat (naik) di atas lekukan.
 */
function KaptenBottomNav({ path }: { path: string }) {
    const foundIndex = NAV_ITEMS.findIndex((item) => item.match(path));
    const activeIndex = foundIndex >= 0 ? foundIndex : 0;
    const notchX = 45 + activeIndex * 90;
    const left = notchX - 46;
    const right = notchX + 46;

    // Bar 360x76 dengan empat item sama lebar; lekukan halus di sekitar item aktif.
    const barPath = [
        'M 24 6',
        `H ${left}`,
        `C ${notchX - 29} 6 ${notchX - 32} 44 ${notchX} 44`,
        `C ${notchX + 32} 44 ${notchX + 29} 6 ${right} 6`,
        'H 336',
        'Q 360 6 360 30',
        'V 46',
        'Q 360 70 336 70',
        'H 24',
        'Q 0 70 0 46',
        'V 30',
        'Q 0 6 24 6',
        'Z',
    ].join(' ');

    return (
        <nav
            aria-label="Navigasi utama"
            className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center px-4 pb-[max(0.85rem,env(safe-area-inset-bottom))]"
        >
            <style>{`
                .bt-kapten-notch { transition: d 0.38s cubic-bezier(0.22, 1, 0.36, 1); }
                @supports not (d: path('M 0 0')) {
                    .bt-kapten-notch { transition: none; }
                }
                @media (prefers-reduced-motion: reduce) {
                    .bt-kapten-notch, .bt-kapten-bubble, .bt-kapten-page { transition: none !important; animation: none !important; }
                }
            `}</style>

            <div className="pointer-events-auto relative h-[76px] w-full max-w-sm">
                <svg
                    viewBox="0 0 360 76"
                    preserveAspectRatio="none"
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 h-full w-full overflow-visible drop-shadow-[0_16px_26px_rgba(11,34,61,0.28)]"
                >
                    <path className="bt-kapten-notch" d={barPath} fill="#FFFFFF" stroke="#E2E8F0" strokeWidth="1" />
                </svg>

                {/* Lingkaran aktif yang meluncur dan terangkat ke atas mengikuti menu terpilih. */}
                <span
                    aria-hidden="true"
                    className="bt-kapten-bubble pointer-events-none absolute top-[-20px] z-10 flex h-[52px] w-[52px] -translate-x-1/2 items-center justify-center rounded-full bg-[#1D4E9E] text-white shadow-[0_12px_22px_-8px_rgba(29,78,158,0.85)] ring-[3px] ring-[#F3F6FA] transition-[left] duration-[380ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
                    style={{ left: `${((activeIndex + 0.5) / NAV_ITEMS.length) * 100}%` }}
                >
                    {(() => {
                        const ActiveIcon = NAV_ITEMS[activeIndex].icon;
                        return <ActiveIcon size={23} strokeWidth={2.4} />;
                    })()}
                </span>

                <div className="absolute inset-0 flex items-stretch px-1">
                    {NAV_ITEMS.map((item, index) => {
                        const active = index === activeIndex;
                        const Icon = item.icon;

                        return (
                            <Link
                                key={item.href}
                                href={item.href}
                                aria-current={active ? 'page' : undefined}
                                className={cn(
                                    'group relative flex min-w-0 flex-1 flex-col items-center rounded-2xl text-[11px] font-bold transition-colors',
                                    active ? 'justify-end pb-[13px]' : 'justify-center',
                                )}
                            >
                                {active ? (
                                    <span className="truncate leading-none text-[#1D4E9E]">{item.label}</span>
                                ) : (
                                    <>
                                        <Icon
                                            size={21}
                                            strokeWidth={2}
                                            aria-hidden="true"
                                            className="text-[#5B6B82] transition-colors group-hover:text-[#0B223D]"
                                        />
                                        <span className="mt-1 truncate leading-none text-[#5B6B82] transition-colors group-hover:text-[#0B223D]">
                                            {item.label}
                                        </span>
                                    </>
                                )}
                            </Link>
                        );
                    })}
                </div>
            </div>
        </nav>
    );
}

/**
 * Kerangka mobile khusus kapten murni:
 * - header tipis: logo + label "Kapten", lonceng notifikasi, avatar inisial ke profil
 * - konten dapat digulir dengan ruang bawah agar tidak tertutup navigasi
 * - navigasi bawah mengambang dengan animasi lekukan dan lingkaran aktif
 * Toast, SyncDrawer, OfflineBanner, dan ImpersonationBanner tetap aktif.
 */
export default function KaptenMobileShell({ children }: { children: ReactNode }) {
    const page = usePage<PageProps>();
    const { flash, auth, unreadNotifications } = page.props;
    const user = auth.user;
    const path = (page.url ?? '').split('?')[0].split('#')[0] || '/dashboard';
    const unread = typeof unreadNotifications === 'number' ? unreadNotifications : 0;

    return (
        <div className="flex h-dvh flex-col overflow-hidden bg-[#F3F6FA] text-[#0B223D]">
            <header className="shrink-0 border-b border-[#E2E8F0] bg-white pt-[env(safe-area-inset-top)]">
                <div className="mx-auto flex h-14 w-full max-w-lg items-center justify-between gap-3 px-4">
                    <Link href="/dashboard" className="flex min-h-12 items-center gap-2.5" aria-label="Ke Beranda">
                        <BrandLogo className="h-7 w-auto" decorative />
                        <span className="rounded-full bg-[#EEF4FC] px-2.5 py-1 text-xs font-bold uppercase tracking-wide text-[#1D4E9E]">
                            Kapten
                        </span>
                    </Link>

                    <div className="flex items-center gap-1">
                        <Link
                            href="/notifikasi"
                            aria-label={unread > 0 ? `Notifikasi, ${unread} belum dibaca` : 'Notifikasi'}
                            className="relative flex h-12 w-12 items-center justify-center rounded-full text-[#0B223D] transition-colors hover:bg-[#F6F9FD]"
                        >
                            <Bell size={22} aria-hidden="true" />
                            {unread > 0 && (
                                <span className="absolute right-1.5 top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#1D4E9E] px-1 text-[11px] font-bold leading-none text-white">
                                    {unread > 99 ? '99+' : unread}
                                </span>
                            )}
                        </Link>
                        <Link href="/profile" aria-label="Profil Saya" className="flex h-12 w-12 items-center justify-center">
                            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#1D4E9E] text-sm font-bold text-white">
                                {initialsOf(user?.name ?? 'Kapten')}
                            </span>
                        </Link>
                    </div>
                </div>
            </header>

            <div className="shrink-0">
                <ImpersonationBanner />
            </div>
            <div className="shrink-0">
                <OfflineBanner />
            </div>

            <main id="bt-main" className="flex-1 overflow-y-auto overscroll-contain">
                <style>{`
                    @keyframes bt-kapten-page-in {
                        from { opacity: 0; transform: translateY(10px); }
                        to { opacity: 1; transform: translateY(0); }
                    }
                    .bt-kapten-page { animation: bt-kapten-page-in 0.28s cubic-bezier(0.22, 1, 0.36, 1); }
                `}</style>
                <div
                    key={path}
                    className="bt-kapten-page mx-auto w-full max-w-lg px-4 pb-[calc(132px+env(safe-area-inset-bottom))] pt-4"
                >
                    {children}
                </div>
            </main>

            <KaptenBottomNav path={path} />

            <SyncDrawer />
            <ToastHost success={flash?.success} error={flash?.error} />
        </div>
    );
}
