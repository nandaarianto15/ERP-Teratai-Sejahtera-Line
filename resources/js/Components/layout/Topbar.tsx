import { findActiveNav, ROLE_LABELS } from '@/Constants/navigation';
import SyncStatusChip from '@/Components/sync/SyncStatusChip';
import UniversalSearch from '@/Components/layout/UniversalSearch';
import { formatDateTime } from '@/lib/format';
import { type PageProps, type RecentNotification } from '@/types';
import { useSync } from '@/lib/sync/SyncProvider';
import { Link, router, useForm, usePage } from '@inertiajs/react';
import { Avatar, Badge, Dropdown, Popover, type MenuProps } from 'antd';
import {
    Bell,
    BellOff,
    CheckCheck,
    ChevronDown,
    ChevronRight,
    Clock3,
    LogOut,
    Menu,
    Search,
    User,
    X,
} from 'lucide-react';
import { FormEventHandler, useEffect, useMemo, useState } from 'react';

const CLOCK_TZ = 'Asia/Makassar';
const POP_KEY = 'bt-sidebar-pop';

function notificationTone(type: string): string {
    if (type.includes('kedaluwarsa') || type.includes('terlambat') || type.includes('tolak')) return '#C0262D';
    if (type.includes('mendekati') || type.includes('revisi') || type.includes('jatuh_tempo') || type.includes('belum')) return '#B45309';
    return '#1D4E9E';
}

/**
 * Topbar — ringan dan fungsional: breadcrumb modul, pencarian global,
 * status sinkronisasi, notifikasi, dan menu pengguna.
 */
export default function Topbar({ onOpenSidebar }: { onOpenSidebar: () => void }) {
    const page = usePage<PageProps>();
    const { auth, unreadNotifications, recentNotifications = [] } = page.props;
    const { state: syncState } = useSync();
    const badgeCount = (unreadNotifications ?? 0) + syncState.notificationsHint;
    const user = auth.user;
    const initials = (user?.name ?? '?')
        .split(' ')
        .slice(0, 2)
        .map((w) => w[0])
        .join('')
        .toUpperCase();
    const roleSlugs = user?.roles ?? [];
    const roles = roleSlugs.map((r) => ROLE_LABELS[r] ?? r);
    const activeNav = findActiveNav(page.url, roleSlugs, user?.permissions ?? []);
    const path = page.url.split('?')[0];
    const pageLabel = activeNav?.label
        ?? (path.startsWith('/notifikasi')
            ? 'Notifikasi'
            : path.startsWith('/profile')
              ? 'Profil Saya'
              : path.startsWith('/search')
                ? 'Hasil Pencarian'
                : 'Dashboard');

    const photo =
        (user as { profile_photo_url?: string } | undefined)?.profile_photo_url ??
        (user as { avatar?: string } | undefined)?.avatar;

    const { post: postLogout } = useForm({});
    const [now, setNow] = useState<{ date: string; time: string } | null>(null);
    const [notifOpen, setNotifOpen] = useState(false);
    const [searchOpen, setSearchOpen] = useState(false);

    useEffect(() => {
        const dateFmt = new Intl.DateTimeFormat('id-ID', {
            weekday: 'long', day: 'numeric', month: 'short', year: 'numeric', timeZone: CLOCK_TZ,
        });
        const timeFmt = new Intl.DateTimeFormat('id-ID', {
            hour: '2-digit', minute: '2-digit', hour12: false, timeZone: CLOCK_TZ,
        });
        const tick = () => {
            const d = new Date();
            setNow({ date: dateFmt.format(d), time: timeFmt.format(d).replace(/\./g, ':') });
        };
        tick();
        const id = setInterval(tick, 30000);
        return () => clearInterval(id);
    }, []);

    useEffect(() => {
        if (!searchOpen) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setSearchOpen(false);
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [searchOpen]);

    const logout: FormEventHandler = (e) => {
        e.preventDefault();
        try {
            window.sessionStorage.removeItem(POP_KEY);
        } catch {}
        postLogout(route('logout'), {
            onFinish: () => {
                window.location.assign('/login');
            },
        });
    };

    const userMenuItems: MenuProps['items'] = useMemo(
        () => [
            {
                key: 'user-info',
                type: 'group',
                label: (
                    <div className="px-1 py-1.5">
                        <div className="flex items-center gap-3">
                            <Avatar
                                size={42}
                                src={photo}
                                style={{ background: '#1D4E9E', color: '#FFFFFF', fontWeight: 700 }}
                            >
                                {initials}
                            </Avatar>
                            <div className="min-w-0">
                                <p className="truncate text-[13.5px] font-semibold text-ink">{user?.name}</p>
                                <p className="mt-0.5 truncate text-[11.5px] text-muted">{user?.email}</p>
                            </div>
                        </div>
                        <div className="mt-2.5 flex flex-wrap gap-1">
                            {roles.map((role) => (
                                <span
                                    key={role}
                                    className="rounded-md border border-primary/15 bg-primary-tint px-2 py-0.5 text-[10px] font-semibold text-primary"
                                >
                                    {role}
                                </span>
                            ))}
                        </div>
                    </div>
                ),
            },
            { type: 'divider' },
            {
                key: 'profile',
                icon: <User size={15} />,
                label: <Link href={route('profile.edit')}>Profil Saya</Link>,
            },
            {
                key: 'logout',
                className: 'bt-logout-item',
                icon: <LogOut size={15} />,
                label: (
                    <form onSubmit={logout} className="w-full">
                        <button type="submit" className="w-full text-start text-inherit">Keluar</button>
                    </form>
                ),
            },
        ],
        [user, photo, initials, roles.join(',')],
    );

    const openNotification = (n: RecentNotification) => {
        setNotifOpen(false);
        if (!n.read_status) {
            router.post(`/notifikasi/${n.id}/read`, {}, {
                preserveScroll: true,
                onSuccess: () => {
                    if (n.link) router.visit(n.link);
                    else router.visit('/notifikasi');
                },
            });
        } else {
            router.visit(n.link || '/notifikasi');
        }
    };

    const notificationContent = (
        <div className="w-[min(88vw,23rem)]">
            <div className="flex items-center justify-between border-b border-hairline-soft px-4 py-3.5">
                <div>
                    <p className="text-[14px] font-bold text-ink">Notifikasi</p>
                    <p className="mt-0.5 text-[11.5px] text-muted">
                        {badgeCount > 0 ? `${unreadNotifications ?? 0} belum dibaca` : 'Semua sudah dibaca'}
                    </p>
                </div>
                {unreadNotifications ? (
                    <button
                        type="button"
                        onClick={() => router.post('/notifikasi/read-all', {}, { preserveScroll: true })}
                        className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11.5px] font-semibold text-primary transition-colors hover:bg-primary-tint"
                    >
                        <CheckCheck size={14} /> Tandai dibaca
                    </button>
                ) : null}
            </div>

            {recentNotifications.length === 0 ? (
                <div className="flex flex-col items-center gap-1.5 px-4 py-9 text-center">
                    <span className="mb-1 flex h-11 w-11 items-center justify-center rounded-2xl bg-[#F3F6FA] text-muted">
                        <BellOff size={19} />
                    </span>
                    <p className="text-[13.5px] font-semibold text-ink">Belum ada notifikasi</p>
                    <p className="text-[12px] text-muted">Notifikasi terbaru Anda akan tampil di sini.</p>
                </div>
            ) : (
                <div className="max-h-[60vh] overflow-y-auto py-1">
                    {recentNotifications.slice(0, 5).map((n) => (
                        <button
                            key={n.id}
                            type="button"
                            onClick={() => openNotification(n)}
                            className={`flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-[#F5F8FD] ${
                                n.read_status ? '' : 'bg-[#F7FAFF]'
                            }`}
                        >
                            <span
                                className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
                                style={{ background: `${notificationTone(n.notification_type)}14`, color: notificationTone(n.notification_type) }}
                            >
                                <Bell size={14} />
                            </span>
                            <span className="min-w-0 flex-1">
                                <span className="flex items-start gap-2">
                                    <span className={`line-clamp-1 flex-1 text-[12.5px] ${n.read_status ? 'font-medium text-ink' : 'font-semibold text-ink'}`}>
                                        {n.title}
                                    </span>
                                    {!n.read_status && <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />}
                                </span>
                                <span className="mt-0.5 line-clamp-2 block text-[11.5px] leading-relaxed text-muted">
                                    {n.message}
                                </span>
                                <span className="mt-1 block text-[10.5px] text-subtle">
                                    {n.created_at ? formatDateTime(n.created_at) : ''}
                                </span>
                            </span>
                        </button>
                    ))}
                </div>
            )}

            <div className="border-t border-hairline-soft p-2">
                <Link
                    href="/notifikasi"
                    onClick={() => setNotifOpen(false)}
                    className="flex w-full items-center justify-center rounded-lg bg-[#F3F6FA] px-3 py-2 text-[12px] font-semibold text-ink transition-colors hover:bg-primary-tint hover:text-primary"
                >
                    Lihat semua notifikasi
                </Link>
            </div>
        </div>
    );

    return (
        <header className="relative z-30 flex h-16 shrink-0 items-center gap-2 border-b border-hairline bg-white px-3 sm:gap-3 sm:px-5 lg:px-7">
            <style>{`
                .bt-user-menu .ant-dropdown-menu-item { border-radius: 9px; }
                .bt-user-menu .bt-logout-item { color: #C0262D !important; }
                .bt-user-menu .bt-logout-item:hover,
                .bt-user-menu .bt-logout-item.ant-dropdown-menu-item-active {
                    background: #FDECEC !important;
                    color: #9F1D24 !important;
                }
                .bt-user-menu .bt-logout-item:hover * { color: #9F1D24 !important; }
            `}</style>

            <div className="flex min-w-0 shrink-0 items-center gap-1.5">
                <button
                    type="button"
                    onClick={onOpenSidebar}
                    aria-label="Buka menu"
                    className="flex h-9 w-9 items-center justify-center rounded-lg text-muted transition-colors hover:bg-[#F3F6FA] hover:text-ink lg:hidden"
                >
                    <Menu size={20} />
                </button>
                <nav aria-label="Breadcrumb" className="hidden min-w-0 items-center gap-1.5 text-[13px] md:flex">
                    <span className="text-subtle">ERP</span>
                    <ChevronRight size={13} className="shrink-0 text-[#B2BFCE]" aria-hidden="true" />
                    <span className="truncate font-semibold text-ink">
                        {pageLabel}
                    </span>
                </nav>
            </div>

            <div className="hidden min-w-0 flex-1 sm:block md:mx-3 md:max-w-[27rem] lg:max-w-[32rem]">
                <UniversalSearch className="w-full" />
            </div>

            <div className="ms-auto flex shrink-0 items-center justify-end gap-1 sm:gap-2">
                {now && (
                    <div className="hidden h-9 items-center gap-2 rounded-lg border border-hairline bg-[#F8FAFC] px-3 text-[12px] xl:flex">
                        <Clock3 size={14} className="text-subtle" aria-hidden="true" />
                        <span className="text-muted">{now.date}</span>
                        <span aria-hidden="true" className="h-3.5 w-px bg-hairline" />
                        <span className="tsl-num font-mono font-medium text-ink">{now.time}</span>
                        <span className="text-[10px] font-medium text-subtle">WITA</span>
                    </div>
                )}

                <button
                    type="button"
                    onClick={() => setSearchOpen(true)}
                    aria-label="Cari data"
                    className="flex h-9 w-9 items-center justify-center rounded-lg text-muted transition-colors hover:bg-[#F3F6FA] hover:text-ink sm:hidden"
                >
                    <Search size={19} />
                </button>

                <div className="hidden sm:block">
                    <SyncStatusChip />
                </div>

                <Popover
                    open={notifOpen}
                    onOpenChange={setNotifOpen}
                    trigger="click"
                    placement="bottomRight"
                    arrow={false}
                    content={notificationContent}
                    styles={{ container: { padding: 0, borderRadius: 16, overflow: 'hidden' } }}
                >
                    <button
                        type="button"
                        title="Notifikasi"
                        aria-label={`Notifikasi (${badgeCount})`}
                        className="relative flex h-9 w-9 items-center justify-center rounded-lg text-muted transition-colors hover:bg-[#F3F6FA] hover:text-ink"
                    >
                        <Badge count={badgeCount} size="small" offset={[2, -1]} overflowCount={9999} color="#1D4E9E">
                            <Bell size={19} />
                        </Badge>
                    </button>
                </Popover>

                <span aria-hidden="true" className="mx-0.5 hidden h-6 w-px bg-hairline lg:block" />

                <Dropdown menu={{ items: userMenuItems, className: 'bt-user-menu' }} trigger={['click']} placement="bottomRight">
                    <button
                        type="button"
                        className="group flex items-center gap-2.5 rounded-full py-1 ps-1 pe-1 transition-colors hover:bg-[#F3F6FA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 lg:pe-2"
                    >
                        <Avatar
                            size={34}
                            src={photo}
                            style={{ background: '#1D4E9E', flexShrink: 0, fontWeight: 700 }}
                        >
                            {initials}
                        </Avatar>
                        <span className="hidden min-w-0 text-left lg:block">
                            <span className="block max-w-[9.5rem] truncate text-[12.5px] font-semibold leading-4 text-ink">
                                {user?.name}
                            </span>
                            <span className="mt-0.5 block max-w-[9.5rem] truncate text-[10.5px] leading-4 text-muted">
                                {roles.join(' · ')}
                            </span>
                        </span>
                        <ChevronDown size={14} className="hidden text-subtle lg:block" />
                    </button>
                </Dropdown>
            </div>

            {searchOpen && (
                <div
                    className="fixed inset-0 z-[120] bg-[#0B223D]/45 p-3 backdrop-blur-sm sm:hidden"
                    onClick={() => setSearchOpen(false)}
                >
                    <div className="mx-auto mt-2 w-full max-w-xl" onClick={(e) => e.stopPropagation()}>
                        <div className="mb-2 flex items-center justify-between">
                            <p className="text-sm font-semibold text-white">Cari data</p>
                            <button
                                type="button"
                                onClick={() => setSearchOpen(false)}
                                aria-label="Tutup pencarian"
                                className="rounded-full bg-white/15 p-1.5 text-white hover:bg-white/25"
                            >
                                <X size={18} />
                            </button>
                        </div>
                        <UniversalSearch autoFocus onNavigate={() => setSearchOpen(false)} />
                    </div>
                </div>
            )}
        </header>
    );
}
