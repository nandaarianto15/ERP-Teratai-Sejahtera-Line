import { ROLE_LABELS } from '@/Constants/navigation';
import SyncStatusChip from '@/Components/sync/SyncStatusChip';
import UniversalSearch from '@/Components/layout/UniversalSearch';
import { formatDateTime } from '@/lib/format';
import { type PageProps, type RecentNotification } from '@/types';
import { useSync } from '@/lib/sync/SyncProvider';
import { Link, router, useForm, usePage } from '@inertiajs/react';
import { Avatar, Badge, ConfigProvider, Dropdown, Popover, type MenuProps } from 'antd';
import { Bell, BellOff, CheckCheck, ChevronDown, LogOut, Menu, Search, User, X } from 'lucide-react';
import { FormEventHandler, useEffect, useMemo, useState } from 'react';

const CLOCK_TZ = 'Asia/Makassar';
const POP_KEY = 'bt-sidebar-pop';

function notificationTone(type: string): string {
    if (type.includes('kedaluwarsa') || type.includes('terlambat') || type.includes('tolak')) return '#BA0C2F';
    if (type.includes('mendekati') || type.includes('revisi') || type.includes('jatuh_tempo') || type.includes('belum')) return '#B45309';
    return '#00205B';
}

export default function Topbar({ onOpenSidebar }: { onOpenSidebar: () => void }) {
    const { auth, unreadNotifications, recentNotifications = [] } = usePage<PageProps>().props;
    const { state: syncState } = useSync();
    const badgeCount = (unreadNotifications ?? 0) + syncState.notificationsHint;
    const user = auth.user;
    const initials = (user?.name ?? '?')
        .split(' ')
        .slice(0, 2)
        .map((w) => w[0])
        .join('')
        .toUpperCase();
    const roles = (user?.roles ?? []).map((r) => ROLE_LABELS[r] ?? r);

    const photo =
        (user as { profile_photo_url?: string } | undefined)?.profile_photo_url ??
        (user as { avatar?: string } | undefined)?.avatar;

    const { post: postLogout } = useForm({});
    const [now, setNow] = useState<{ date: string; time: string } | null>(null);
    const [notifOpen, setNotifOpen] = useState(false);
    const [searchOpen, setSearchOpen] = useState(false);

    useEffect(() => {
        const dateFmt = new Intl.DateTimeFormat('id-ID', {
            weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: CLOCK_TZ,
        });
        const timeFmt = new Intl.DateTimeFormat('id-ID', {
            hour: '2-digit', minute: '2-digit', hour12: false, timeZone: CLOCK_TZ,
        });
        const tick = () => {
            const d = new Date();
            setNow({ date: dateFmt.format(d), time: timeFmt.format(d).replace(/\./g, ':') });
        };
        tick();
        const id = setInterval(tick, 1000);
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
                    <div className="px-1 py-1">
                        <div className="flex items-center gap-3">
                            <Avatar
                                size={44}
                                src={photo}
                                style={{ background: 'linear-gradient(135deg, #BA0C2F, #00205B)', color: '#FFFFFF' }}
                            >
                                {initials}
                            </Avatar>
                            <div className="min-w-0">
                                <p className="truncate text-sm font-semibold text-[#111827]">{user?.name}</p>
                                <p className="mt-0.5 truncate font-mono text-[11px] text-[#5B6474]">{user?.email}</p>
                            </div>
                        </div>
                        <div className="mt-2 flex flex-wrap gap-1">
                            {roles.map((role) => (
                                <span
                                    key={role}
                                    className="rounded-md border border-[#E3E8F0] bg-[#F5F7FA] px-1.5 py-0.5 font-mono text-[9px] font-medium uppercase tracking-[0.12em] text-[#5B6474]"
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
        [user, photo, initials, roles],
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
        <div className="w-[min(88vw,22rem)]">
            <div className="flex items-center justify-between border-b border-[#EEF1F5] px-4 py-3">
                <div>
                    <p className="text-sm font-semibold text-[#111827]">Notifikasi</p>
                    <p className="mt-0.5 text-[11px] text-[#5B6474]">
                        {badgeCount > 0 ? `${unreadNotifications ?? 0} belum dibaca` : 'Semua sudah dibaca'}
                    </p>
                </div>
                {unreadNotifications ? (
                    <button
                        type="button"
                        onClick={() => router.post('/notifikasi/read-all', {}, { preserveScroll: true })}
                        className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-[#BA0C2F] transition-colors hover:bg-[#FBEAEE]"
                    >
                        <CheckCheck size={13} /> Tandai dibaca
                    </button>
                ) : null}
            </div>

            {recentNotifications.length === 0 ? (
                <div className="flex flex-col items-center gap-2 px-4 py-8 text-center">
                    <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#F5F7FA] text-[#5B6474]">
                        <BellOff size={18} />
                    </span>
                    <p className="text-sm font-medium text-[#111827]">Belum ada notifikasi</p>
                    <p className="text-xs text-[#5B6474]">Notifikasi terbaru Anda akan tampil di sini.</p>
                </div>
            ) : (
                <div className="max-h-[60vh] overflow-y-auto py-1">
                    {recentNotifications.slice(0, 5).map((n) => (
                        <button
                            key={n.id}
                            type="button"
                            onClick={() => openNotification(n)}
                            className={`flex w-full items-start gap-3 px-4 py-2.5 text-left transition-colors hover:bg-[#F5F7FA] ${
                                n.read_status ? '' : 'bg-[#FDF7F8]'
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
                                    <span className={`line-clamp-1 flex-1 text-[12.5px] ${n.read_status ? 'font-medium text-[#111827]' : 'font-semibold text-[#111827]'}`}>
                                        {n.title}
                                    </span>
                                    {!n.read_status && <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#BA0C2F]" />}
                                </span>
                                <span className="mt-0.5 line-clamp-2 block text-[11px] leading-relaxed text-[#5B6474]">
                                    {n.message}
                                </span>
                                <span className="mt-1 block font-mono text-[9.5px] text-[#8A94A6]">
                                    {n.created_at ? formatDateTime(n.created_at) : ''}
                                </span>
                            </span>
                        </button>
                    ))}
                </div>
            )}

            <div className="border-t border-[#EEF1F5] p-2">
                <Link
                    href="/notifikasi"
                    onClick={() => setNotifOpen(false)}
                    className="flex w-full items-center justify-center rounded-xl bg-[#F5F7FA] px-3 py-2 text-xs font-semibold text-[#111827] transition-colors hover:bg-[#FBEAEE] hover:text-[#BA0C2F]"
                >
                    Lihat Semua
                </Link>
            </div>
        </div>
    );

    return (
        <header className="relative z-20 flex h-16 shrink-0 items-center gap-2 border-b border-[#E3E8F0] bg-white px-3 sm:gap-3 sm:px-4 lg:px-6">
            <style>{`
                @keyframes bt-menu {
                    0% { opacity: 0; transform: translateY(-6px); }
                    100% { opacity: 1; transform: translateY(0); }
                }
                .bt-menu { animation: bt-menu 0.2s cubic-bezier(0.22,1,0.36,1) both; }
                .bt-user-menu .ant-dropdown-menu-item { border-radius: 10px; }
                .bt-user-menu .bt-logout-item { color: #BA0C2F !important; }
                .bt-user-menu .bt-logout-item:hover,
                .bt-user-menu .bt-logout-item.ant-dropdown-menu-item-active,
                .bt-user-menu .bt-logout-item.ant-dropdown-menu-item:hover {
                    background: #BA0C2F !important;
                    color: #FFFFFF !important;
                }
                .bt-user-menu .bt-logout-item:hover *,
                .bt-user-menu .bt-logout-item.ant-dropdown-menu-item-active *,
                .bt-user-menu .bt-logout-item.ant-dropdown-menu-item:hover * {
                    color: #FFFFFF !important;
                }
            `}</style>

            <div className="flex min-w-0 items-center gap-2">
                <button
                    type="button"
                    onClick={onOpenSidebar}
                    aria-label="Buka menu"
                    className="rounded-xl p-2 text-[#5B6474] transition-colors hover:bg-[#F5F7FA] hover:text-[#111827] lg:hidden"
                >
                    <Menu size={20} />
                </button>
                <div className="hidden min-w-0 items-center gap-3 rounded-full border border-[#E3E8F0] bg-[#F5F7FA] py-1.5 ps-4 pe-4 lg:flex">
                    <span className="min-w-0 truncate text-[12px] font-medium text-[#5B6474]">
                        {now?.date ?? '\u00A0'}
                    </span>
                    <span aria-hidden="true" className="h-1 w-1 shrink-0 rounded-full bg-[#BA0C2F]" />
                    <span className="min-w-0 shrink-0 font-mono text-[12px] tabular-nums text-[#111827]">
                        {now?.time ?? '\u00A0'}
                        <span className="ms-1.5 hidden text-[10px] text-[#5B6474] xl:inline">WITA</span>
                    </span>
                </div>
            </div>

            <div className="hidden min-w-0 flex-1 sm:block lg:max-w-[34rem]">
                <UniversalSearch className="w-full" />
            </div>

            <div className="ms-auto flex shrink-0 items-center justify-end gap-1 sm:gap-1.5">
                <button
                    type="button"
                    onClick={() => setSearchOpen(true)}
                    aria-label="Cari data"
                    className="rounded-xl p-2 text-[#5B6474] transition-colors hover:bg-[#F5F7FA] hover:text-[#111827] sm:hidden"
                >
                    <Search size={19} />
                </button>

                <SyncStatusChip />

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
                        className="relative rounded-xl p-2 text-[#5B6474] transition-colors hover:bg-[#F5F7FA] hover:text-[#111827]"
                    >
                        <Badge count={badgeCount} size="small" offset={[-2, 2]} overflowCount={9999}>
                            <Bell size={19} />
                        </Badge>
                    </button>
                </Popover>

                <span aria-hidden="true" className="mx-1 hidden h-6 w-px bg-[#E3E8F0] lg:block" />

                <ConfigProvider theme={{ components: { Dropdown: { controlItemBgActive: '#F5F7FA' } } }}>
                    <Dropdown menu={{ items: userMenuItems, className: 'bt-user-menu' }} trigger={['click']} overlayClassName="bt-menu">
                        <button
                            type="button"
                            className="group flex items-center gap-2.5 rounded-full py-1 ps-1.5 pe-1.5 transition-colors hover:bg-[#F5F7FA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#BA0C2F]/40 lg:pe-2.5"
                        >
                            <Avatar
                                size={36}
                                src={photo}
                                style={{ background: 'linear-gradient(135deg, #BA0C2F, #00205B)', flexShrink: 0 }}
                            >
                                {initials}
                            </Avatar>
                            <span className="hidden min-w-0 text-left lg:block">
                                <span className="block max-w-[10rem] truncate text-sm font-medium leading-4 text-[#111827]">
                                    {user?.name}
                                </span>
                                <span className="block max-w-[10rem] truncate text-[11px] leading-4 text-[#5B6474]">
                                    {roles.join(' · ')}
                                </span>
                            </span>
                            <ChevronDown size={14} className="hidden text-[#5B6474] lg:block" />
                        </button>
                    </Dropdown>
                </ConfigProvider>
            </div>

            {searchOpen && (
                <div className="fixed inset-0 z-[120] bg-[#111827]/45 p-3 backdrop-blur-sm sm:hidden" onClick={() => setSearchOpen(false)}>
                    <div className="mx-auto mt-2 w-full max-w-xl" onClick={(e) => e.stopPropagation()}>
                        <div className="mb-2 flex items-center justify-between">
                            <p className="text-sm font-semibold text-white">Universal Search</p>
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
