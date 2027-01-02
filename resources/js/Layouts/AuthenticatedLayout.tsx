import OfflineBanner from '@/Components/sync/OfflineBanner';
import SyncDrawer from '@/Components/sync/SyncDrawer';
import ImpersonationBanner from '@/Components/dev/ImpersonationBanner';
// [WATERMARK NONAKTIF] Aktifkan kembali watermark dengan menghapus komentar pada import ini
// dan pada pemakaian <SecurityWatermark /> di bagian bawah file ini.
// import SecurityWatermark from '@/Components/watermark/SecurityWatermark';
import KaptenMobileShell from '@/Components/kapten-mobile/KaptenMobileShell';
import { useKaptenMobile } from '@/Components/kapten-mobile/useIsMobile';
import Sidebar from '@/Components/layout/Sidebar';
import Topbar from '@/Components/layout/Topbar';
import { ToastHost } from '@/Components/ui/Toast';
import { type PageProps } from '@/types';
import { usePage } from '@inertiajs/react';
import { ReactNode, useEffect, useState } from 'react';

const SIDEBAR_COLLAPSED_KEY = 'bt-sidebar-collapsed';
const EASE = 'cubic-bezier(0.22,1,0.36,1)';

const cx = (...classes: Array<string | false | undefined>) =>
    classes.filter(Boolean).join(' ');

export default function AuthenticatedLayout({
    header,
    children,
}: {
    header?: ReactNode;
    children: ReactNode;
}) {
    const { flash } = usePage<PageProps>().props;
    const isKaptenMobile = useKaptenMobile();
    const [sidebarOpen, setSidebarOpen] = useState(false);

    // Sidebar dikontrol manual lewat tombol di header rail.
    const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
        if (typeof window === 'undefined') return false;
        try {
            return window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === '1';
        } catch {
            return false;
        }
    });

    useEffect(() => {
        try {
            window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY, sidebarCollapsed ? '1' : '0');
        } catch {}
    }, [sidebarCollapsed]);

    const sidebarExpanded = !sidebarCollapsed;

    useEffect(() => {
        if (!sidebarOpen) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setSidebarOpen(false);
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [sidebarOpen]);

    const currentUrl = usePage().url;
    useEffect(() => {
        const handleHighlight = () => {
            const hash = window.location.hash ? window.location.hash.substring(1) : '';
            if (!hash) return;
            const el = document.getElementById(hash) || document.querySelector(`[data-record-id="${hash}"]`);
            if (el) {
                el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                el.classList.remove('bt-record-highlight');
                void (el as HTMLElement).offsetWidth;
                el.classList.add('bt-record-highlight');
                setTimeout(() => el.classList.remove('bt-record-highlight'), 3000);
            }
        };
        const timer = setTimeout(handleHighlight, 350);
        window.addEventListener('hashchange', handleHighlight);
        return () => {
            clearTimeout(timer);
            window.removeEventListener('hashchange', handleHighlight);
        };
    }, [currentUrl]);

    // Kapten murni di layar mobile (< 1024px): kerangka mobile khusus dengan bottom bar floating.
    // Desktop dan role lain tetap memakai Sidebar + Topbar seperti sebelumnya.
    if (isKaptenMobile) {
        return <KaptenMobileShell>{children}</KaptenMobileShell>;
    }

    return (
        <div className="h-dvh overflow-hidden bg-appbg">
            <style>{`
                @keyframes bt-record-pulse {
                    0%, 100% { box-shadow: 0 0 0 0 rgba(29, 78, 158, 0); background-color: transparent; }
                    50% { box-shadow: 0 0 0 4px rgba(29, 78, 158, 0.35); background-color: rgba(29, 78, 158, 0.08); }
                }
                .bt-record-highlight {
                    animation: bt-record-pulse 1s ease-in-out 3;
                    border-radius: 0.75rem;
                    position: relative;
                    z-index: 10;
                }
                @media (prefers-reduced-motion: reduce) {
                    .bt-record-highlight { animation: none; outline: 3px solid rgba(29, 78, 158, 0.55); }
                }
            `}</style>

            <Sidebar
                mobileOpen={sidebarOpen}
                onClose={() => setSidebarOpen(false)}
                collapsed={sidebarCollapsed}
                onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
            />

            <div
                className={cx(
                    'flex h-full flex-col transition-[padding] duration-300',
                    sidebarExpanded ? 'lg:pl-[272px]' : 'lg:pl-[80px]',
                )}
                style={{ transitionTimingFunction: EASE }}
            >
                <Topbar onOpenSidebar={() => setSidebarOpen(true)} />

                <ImpersonationBanner />

                <div className="shrink-0">
                    <OfflineBanner />
                </div>

                <main
                    id="bt-main"
                    className="flex-1 overflow-y-auto overscroll-contain px-4 py-5 sm:px-6 lg:px-8 lg:py-7"
                >
                    {header && (
                        <div className="mb-5 rounded-2xl border border-hairline bg-white px-5 py-4 shadow-card">
                            {header}
                        </div>
                    )}
                    <div className="mx-auto w-full max-w-[1680px]">{children}</div>
                </main>
            </div>

            <SyncDrawer />
            <ToastHost success={flash?.success} error={flash?.error} />

            {/* [WATERMARK NONAKTIF] Hapus komentar pada baris di bawah untuk menampilkan watermark lagi */}
            {/* <SecurityWatermark /> */}
        </div>
    );
}
