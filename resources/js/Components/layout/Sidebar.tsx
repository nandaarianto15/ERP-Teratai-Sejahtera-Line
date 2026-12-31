import { visibleNavGroups, type NavItem } from '@/Constants/navigation';
import BrandLogo from '@/Components/ui/BrandLogo';
import { type PageProps } from '@/types';
import { Link, usePage } from '@inertiajs/react';
import { Drawer, Popover } from 'antd';
import {
    Bell,
    BellRing,
    CalendarClock,
    ChevronLeft,
    ChevronRight,
    ClipboardCheck,
    X,
} from 'lucide-react';
import { useMemo } from 'react';

const EASE = 'cubic-bezier(0.22,1,0.36,1)';
export const SIDEBAR_WIDTH = 272;
export const SIDEBAR_COLLAPSED_WIDTH = 80;

type NotifKey = 'unread' | 'reminder' | 'workflow';

const NOTIF_ITEMS: Array<{
    key: NotifKey;
    label: string;
    icon: typeof Bell;
    color: string;
}> = [
    { key: 'unread', label: 'Belum Dibaca', icon: BellRing, color: '#5CC8F5' },
    { key: 'reminder', label: 'Reminder Dokumen', icon: CalendarClock, color: '#F5B95B' },
    { key: 'workflow', label: 'Workflow & Operasional', icon: ClipboardCheck, color: '#8FB8FF' },
];

/**
 * Sidebar utama — rail navy dengan identitas logo TSL, pengelompokan menu
 * berdasarkan alur kerja, dan blok notifikasi di bagian bawah.
 */
export default function Sidebar({
    mobileOpen,
    onClose,
    collapsed,
    onToggleCollapse,
}: {
    mobileOpen: boolean;
    onClose: () => void;
    /** Kondisi visual rail saat ini (desktop). */
    collapsed: boolean;
    onToggleCollapse: () => void;
}) {
    const page = usePage<PageProps>();
    const { auth, unreadNotifications, notifCounts } = page.props;
    const currentUrl = page.url.split('?')[0];
    const currentQuery = page.url.split('?')[1] ?? '';
    const roles = auth.user?.roles ?? [];
    const permissions = auth.user?.permissions ?? [];
    const groups = useMemo(
        () => visibleNavGroups(roles, permissions),
        [roles.join(','), permissions.join(',')],
    );
    const flatItems = useMemo(() => groups.flatMap((g) => g.items), [groups]);

    const counts = notifCounts ?? {
        total: unreadNotifications ?? 0,
        unread: unreadNotifications ?? 0,
        reminder: 0,
        workflow: 0,
    };
    const totalNotif = counts.total ?? 0;
    const notifActiveKey = currentUrl === '/notifikasi'
        ? (new URLSearchParams(currentQuery).get('filter') ?? 'semua')
        : null;

    const activeHref = useMemo(() => {
        const match = flatItems
            .filter((item) => currentUrl === item.href || currentUrl.startsWith(item.href + '/'))
            .sort((a, b) => b.href.length - a.href.length)[0];
        return match?.href ?? null;
    }, [flatItems, currentUrl]);

    const notifBlock = (
        <div className="mx-3 mb-3 rounded-xl border border-white/[0.08] bg-white/[0.045] p-2.5">
            <div className="mb-2 flex items-center justify-between gap-2 px-1.5">
                <span className="flex items-center gap-2">
                    <BellRing size={12} className="text-[#5CC8F5]" />
                    <span className="text-[10.5px] font-bold uppercase tracking-[0.13em] text-[#A9BDD4]">
                        Notifikasi
                    </span>
                </span>
                <span
                    className="tsl-num inline-flex min-w-[24px] items-center justify-center rounded-full border border-[#5CC8F5]/25 bg-[#0A9ADB]/20 px-1.5 py-0.5 text-[10px] font-bold leading-none text-[#8AD8F7]"
                    title={`${totalNotif} notifikasi`}
                >
                    {totalNotif}
                </span>
            </div>

            <div className="space-y-0.5">
                {NOTIF_ITEMS.map((n) => {
                    const Icon = n.icon;
                    const count = counts[n.key] ?? 0;
                    const active = notifActiveKey === n.key;
                    return (
                        <Link
                            key={n.key}
                            href={`/notifikasi?filter=${n.key}`}
                            onClick={onClose}
                            className={`group flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-[12px] transition-colors ${
                                active
                                    ? 'bg-white/[0.09] font-semibold text-white'
                                    : 'text-[#C2D1E2] hover:bg-white/[0.06] hover:text-white'
                            }`}
                        >
                            <Icon size={14} className="shrink-0" style={{ color: n.color }} />
                            <span className="min-w-0 flex-1 truncate">{n.label}</span>
                            <span
                                className={`tsl-num shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold leading-none ${
                                    count > 0 ? 'bg-white/10 text-white' : 'text-[#7F97B5]'
                                }`}
                            >
                                {count}
                            </span>
                        </Link>
                    );
                })}
            </div>

            <Link
                href="/notifikasi"
                onClick={onClose}
                className="mt-1.5 flex items-center justify-center rounded-lg px-2 py-1.5 text-[11.5px] font-semibold text-[#7DD3F5] transition-colors hover:bg-white/[0.06] hover:text-white"
            >
                Lihat semua notifikasi
            </Link>
        </div>
    );

    const collapsedNotif = (
        <Popover
            placement="right"
            trigger="click"
            content={
                <div className="w-60">
                    <div className="mb-2 flex items-center justify-between">
                        <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted">
                            Notifikasi
                        </p>
                        <span className="tsl-num rounded-full bg-primary px-2 py-0.5 text-[10px] font-bold leading-none text-white">
                            {totalNotif}
                        </span>
                    </div>
                    <div className="space-y-0.5">
                        {NOTIF_ITEMS.map((n) => {
                            const Icon = n.icon;
                            const count = counts[n.key] ?? 0;
                            return (
                                <Link
                                    key={n.key}
                                    href={`/notifikasi?filter=${n.key}`}
                                    onClick={onClose}
                                    className="flex items-center gap-2 rounded-lg px-2 py-2 text-[12px] text-ink transition-colors hover:bg-[#F3F6FA]"
                                >
                                    <Icon size={14} className="text-primary" />
                                    <span className="flex-1">{n.label}</span>
                                    <span className="tsl-num text-[11px] font-semibold text-primary">{count}</span>
                                </Link>
                            );
                        })}
                    </div>
                    <Link
                        href="/notifikasi"
                        onClick={onClose}
                        className="mt-2 flex items-center justify-center rounded-lg bg-primary-tint px-2 py-2 text-[11.5px] font-semibold text-primary hover:bg-[#E1ECFA]"
                    >
                        Lihat semua notifikasi
                    </Link>
                </div>
            }
        >
            <button
                type="button"
                className="relative flex h-11 w-11 items-center justify-center rounded-xl border border-white/10 bg-white/[0.05] text-[#C2D1E2] transition-colors hover:bg-white/10 hover:text-white"
                aria-label={`Notifikasi (${totalNotif})`}
                title="Notifikasi"
            >
                <Bell size={18} />
                {totalNotif > 0 && (
                    <span className="tsl-num absolute -right-1 -top-1 inline-flex min-w-[17px] items-center justify-center rounded-full bg-[#0A9ADB] px-1 text-[9.5px] font-bold leading-[17px] text-white">
                        {totalNotif > 99 ? '99+' : totalNotif}
                    </span>
                )}
            </button>
        </Popover>
    );

    const renderContent = (railCollapsed: boolean, inDrawer = false) => (
        <div className="relative flex h-full flex-col overflow-hidden bg-[#0B223D] text-white">
            {/* Aksen halus di bagian atas rail agar tidak terasa datar */}
            <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 h-56 opacity-70"
                style={{
                    background:
                        'radial-gradient(120% 90% at 0% 0%, rgba(10,154,219,0.20) 0%, rgba(10,154,219,0) 62%)',
                }}
            />

            <header
                className={`relative z-10 flex h-[76px] shrink-0 items-center border-b border-white/[0.07] ${
                    railCollapsed ? 'justify-center px-2' : 'gap-2 px-4'
                }`}
            >
                <Link
                    href="/dashboard"
                    onClick={onClose}
                    className="flex min-w-0 flex-1 items-center gap-3 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5CC8F5]/60"
                    title="Teratai Sejahtera Line"
                >
                    {/* Logo utuh (tidak di-zoom/crop) di atas kartu putih agar terbaca di rail navy. */}
                    <span className="flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-xl bg-white p-1 shadow-[0_6px_18px_-8px_rgba(0,0,0,0.55)]">
                        <BrandLogo variant="full" className="h-full w-full" decorative />
                    </span>
                    {!railCollapsed && (
                        <span className="min-w-0 flex-1 leading-tight">
                            <span className="block truncate text-[13.5px] font-bold tracking-[-0.01em] text-white">
                                Teratai Sejahtera Line
                            </span>
                            <span className="mt-1 block truncate text-[9.5px] font-semibold uppercase tracking-[0.15em] text-[#87A2C0]">
                                Shipping &amp; Fleet ERP
                            </span>
                        </span>
                    )}
                </Link>

                {inDrawer && (
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Tutup menu"
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#8FA9C6] transition-colors hover:bg-white/10 hover:text-white"
                    >
                        <X size={18} />
                    </button>
                )}
            </header>

            <nav
                aria-label="Navigasi utama"
                className={`relative z-10 min-h-0 flex-1 overflow-y-auto overflow-x-hidden py-4 [scrollbar-width:thin] [scrollbar-color:rgba(255,255,255,0.16)_transparent] ${
                    railCollapsed ? 'px-2.5' : 'px-3'
                }`}
            >
                <div className={railCollapsed ? 'space-y-3' : 'space-y-5'}>
                    {groups.map((group) => (
                        <div key={group.key}>
                            {!railCollapsed ? (
                                <p className="mb-1.5 px-3 text-[10px] font-bold uppercase tracking-[0.14em] text-[#7189A6]">
                                    {group.label}
                                </p>
                            ) : (
                                <div aria-hidden="true" className="mx-auto mb-2 h-px w-8 bg-white/10" />
                            )}
                            <div className="space-y-0.5">
                                {group.items.map((item) => (
                                    <NavLinkItem
                                        key={item.href}
                                        item={item}
                                        active={activeHref === item.href}
                                        collapsed={railCollapsed}
                                        onNavigate={onClose}
                                    />
                                ))}
                            </div>
                        </div>
                    ))}
                </div>
            </nav>

            <div className="relative z-10 shrink-0 border-t border-white/[0.07] pt-3">
                {railCollapsed ? (
                    <div className="flex justify-center pb-4">{collapsedNotif}</div>
                ) : (
                    notifBlock
                )}
            </div>
        </div>
    );

    return (
        <>
            <Drawer
                open={mobileOpen}
                onClose={onClose}
                placement="left"
                size={288}
                closable={false}
                styles={{
                    body: { padding: 0, background: '#0B223D' },
                    header: { display: 'none' },
                    wrapper: { boxShadow: '0 24px 60px -20px rgba(15,23,42,0.45)' },
                }}
                className="lg:hidden"
            >
                {renderContent(false, true)}
            </Drawer>

            <aside
                className="fixed inset-y-0 left-0 z-40 hidden border-r border-white/[0.06] shadow-[8px_0_28px_-24px_rgba(15,23,42,0.55)] transition-[width] duration-300 lg:block"
                style={{
                    width: collapsed ? SIDEBAR_COLLAPSED_WIDTH : SIDEBAR_WIDTH,
                    transitionTimingFunction: EASE,
                }}
            >
                {renderContent(collapsed)}

                {/* Pegangan ringkas/perluas: tepat di tengah tinggi sidebar, menempel di tepi kanan. */}
                <button
                    type="button"
                    onClick={onToggleCollapse}
                    aria-label={collapsed ? 'Perluas sidebar' : 'Ringkas sidebar'}
                    aria-expanded={!collapsed}
                    title={collapsed ? 'Perluas sidebar' : 'Ringkas sidebar'}
                    className="absolute right-0 top-1/2 z-50 flex h-8 w-8 -translate-y-1/2 translate-x-1/2 items-center justify-center rounded-full border border-[#E2E8F0] bg-white text-[#5B6B82] shadow-[0_2px_10px_rgba(15,23,42,0.2)] transition-colors hover:border-primary/40 hover:bg-primary-tint hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5CC8F5]/70"
                >
                    {collapsed ? <ChevronRight size={16} aria-hidden="true" /> : <ChevronLeft size={16} aria-hidden="true" />}
                </button>
            </aside>
        </>
    );
}

function NavLinkItem({
    item,
    active,
    collapsed,
    onNavigate,
}: {
    item: NavItem;
    active: boolean;
    collapsed: boolean;
    onNavigate: () => void;
}) {
    const Icon = item.icon;
    return (
        <Link
            href={item.href}
            onClick={onNavigate}
            title={collapsed ? item.label : undefined}
            aria-current={active ? 'page' : undefined}
            className={`group relative flex items-center rounded-[10px] text-[13px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5CC8F5]/60 ${
                collapsed ? 'h-11 justify-center' : 'h-10 gap-3 px-3'
            } ${
                active
                    ? 'bg-[#113A63] font-semibold text-white shadow-[inset_0_0_0_1px_rgba(92,200,245,0.15)]'
                    : 'text-[#B9C9DB] hover:bg-white/[0.06] hover:text-white'
            }`}
        >
            {active && (
                <span
                    aria-hidden="true"
                    className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-[#35B8EE]"
                />
            )}
            <Icon
                size={18}
                strokeWidth={2}
                className={`shrink-0 transition-colors ${
                    active ? 'text-[#5CC8F5]' : 'text-[#8FA9C6] group-hover:text-white'
                }`}
            />
            {!collapsed && <span className="truncate">{item.label}</span>}
        </Link>
    );
}
