import { Link } from '@inertiajs/react';
import {
    Activity,
    Database,
    FileArchive,
    KeyRound,
    Server,
    Settings,
    ShieldCheck,
    Terminal,
    UserCog,
    Users,
} from 'lucide-react';
import {
    ActivityList,
    DashHero,
    EmptyLine,
    Panel,
    RingkasList,
    SeeAll,
    Shortcut,
    StatCard,
    StatusPill,
    dateTime,
    num,
} from './shared';

export default function DeveloperDashboard({ data, user }: { data: any; user: any }) {
    const s = data.stats ?? {};
    const sys = data.system ?? {};

    return (
        <>
            <DashHero
                eyebrow="Dashboard Developer"
                title="Ringkasan Developer"
                subtitle="Pusat kendali teknis: tinjau pengajuan perubahan akun & role, pantau kesehatan sistem, aktivitas developer, dan riwayat ekspor batch."
                icon={Terminal}
                accent="#0F172A"
                right={
                    <div className="flex flex-wrap gap-2">
                        <Link href="/developer?tab=persetujuan" className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D4E9E] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#173F82]">
                            <ShieldCheck size={14} /> Persetujuan
                        </Link>
                        <Link href="/developer" className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs font-semibold text-[#0F172A] transition-colors hover:border-[#1D4E9E]/40">
                            <Terminal size={14} /> Developer Console
                        </Link>
                    </div>
                }
            />

            <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-4 2xl:grid-cols-8">
                <StatCard label="Pengguna" value={num(s.users_total)} sub={`${num(s.users_active)} aktif`} icon={Users} tone="navy" href="/developer?tab=akses" />
                <StatCard label="Role" value={num(s.roles_total)} sub="7 role sistem" icon={KeyRound} tone="neutral" href="/pengaturan?tab=users" />
                <StatCard label="Pengajuan Akun" value={num(s.pending_account_requests)} sub="Menunggu review" icon={UserCog} tone={s.pending_account_requests > 0 ? 'warning' : 'success'} href="/developer?tab=persetujuan" />
                <StatCard label="Pengajuan Role" value={num(s.pending_role_requests)} sub="Menunggu review" icon={ShieldCheck} tone={s.pending_role_requests > 0 ? 'warning' : 'success'} href="/developer?tab=persetujuan" />
                <StatCard label="Jejak Audit" value={num(s.audit_logs_total)} sub="Log aktivitas klien" icon={Activity} tone="primary" href="/audit" />
                <StatCard label="Aktivitas Developer" value={num(s.dev_logs_total)} sub="dev_activity_logs" icon={Terminal} tone="navy" href="/developer?tab=log" />
                <StatCard label="Ekspor Batch" value={num(s.batch_exports_total)} sub="Khusus Developer" icon={FileArchive} tone="warning" href="/audit?tab=batch" />
                <StatCard label="Aktivitas Login" value={num(s.logins_today)} sub="Hari ini" icon={Server} tone="success" href="/audit?tab=login" />
            </div>

            <div className="mb-5 grid grid-cols-1 gap-4 xl:grid-cols-3">
                <Panel
                    className="xl:col-span-2"
                    title="Pengajuan Menunggu Persetujuan"
                    description="Perubahan akun & hak akses role dari Administrator. Hanya Developer yang dapat menyetujui atau menolak."
                    action={<SeeAll href="/developer?tab=persetujuan" label="Buka Persetujuan" />}
                >
                    {(data.pendingRequests ?? []).length ? (
                        <ul className="divide-y divide-[#EEF2F7]">
                            {data.pendingRequests.map((r: any) => (
                                <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                                    <div className="min-w-0 flex-1">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <StatusPill tone={r.kind === 'Role' ? 'navy' : 'primary'}>{r.kind}</StatusPill>
                                            <span className="text-[12.5px] font-semibold text-[#0F172A]">{r.type_label} · {r.subject}</span>
                                        </div>
                                        <p className="mt-1 truncate text-[11.5px] text-[#5B6B82]">{r.detail}</p>
                                        <p className="mt-0.5 font-mono text-[10px] text-[#8796AA]">Diajukan {r.requester ?? '-'} · {dateTime(r.created_at)}</p>
                                    </div>
                                    <Link href="/developer?tab=persetujuan" className="rounded-lg bg-[#1D4E9E] px-3 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-[#173F82]">
                                        Tinjau
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <EmptyLine>Tidak ada pengajuan yang menunggu persetujuan.</EmptyLine>
                    )}
                </Panel>

                <Panel title="Kesehatan Sistem" description="Informasi runtime aplikasi" action={<SeeAll href="/developer?tab=ringkasan" label="Detail" />}>
                    <RingkasList
                        items={[
                            { key: 'app', label: 'Aplikasi', value: sys.app ?? '-', tone: 'neutral' },
                            { key: 'env', label: 'Environment', value: `${sys.environment ?? '-'}${sys.debug ? ' (debug)' : ''}`, tone: sys.environment === 'production' ? 'success' : 'warning' },
                            { key: 'php', label: 'PHP', value: sys.php ?? '-', tone: 'neutral' },
                            { key: 'laravel', label: 'Laravel', value: sys.laravel ?? '-', tone: 'neutral' },
                            { key: 'db', label: 'Database', value: sys.database ?? '-', tone: 'neutral' },
                            { key: 'dev', label: 'DEV_MODE', value: sys.dev_mode ? 'AKTIF' : 'NONAKTIF', tone: sys.dev_mode ? 'success' : 'danger' },
                            { key: 'storage', label: 'Storage bebas', value: sys.storage_free ?? '-', tone: 'neutral' },
                            { key: 'time', label: 'Waktu server', value: sys.server_time ?? '-', tone: 'neutral' },
                        ]}
                    />
                </Panel>
            </div>

            <div className="mb-5 grid grid-cols-1 gap-4 xl:grid-cols-3">
                <Panel className="xl:col-span-2" title="Aktivitas Developer Terbaru" description="Aksi teknis & persetujuan yang dilakukan akun Developer" action={<SeeAll href="/developer?tab=log" />}>
                    {(data.devLogs ?? []).length ? (
                        <ul className="divide-y divide-[#EEF2F7]">
                            {data.devLogs.map((l: any) => (
                                <li key={l.id} className="flex items-start justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                                    <div className="min-w-0">
                                        <p className="text-[12.5px] text-[#0F172A]"><span className="font-semibold">{l.actor}</span> <span className="font-mono text-[11px] text-[#1D4E9E]">{l.action}</span>{l.entity_type ? <span className="text-[#5B6B82]"> · {l.entity_type}</span> : null}</p>
                                        <p className="mt-0.5 line-clamp-2 text-[11.5px] text-[#5B6B82]">{l.summary || '-'}</p>
                                    </div>
                                    <span className="shrink-0 font-mono text-[10px] text-[#8796AA]">{dateTime(l.timestamp)}</span>
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <EmptyLine>Belum ada aktivitas developer.</EmptyLine>
                    )}
                </Panel>

                <Panel title="Riwayat Ekspor Batch" description="Khusus akun Developer" action={<SeeAll href="/audit?tab=batch" />}>
                    {(data.batchExports ?? []).length ? (
                        <ul className="divide-y divide-[#EEF2F7]">
                            {data.batchExports.map((b: any) => (
                                <li key={b.id} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                                    <div className="min-w-0">
                                        <p className="truncate text-[12.5px] font-semibold text-[#0F172A]">{b.file_name || `${b.type}.${b.format}`}</p>
                                        <p className="text-[11px] text-[#5B6B82]">{b.user_name} · {b.type} · {b.item_count} item</p>
                                    </div>
                                    <span className="shrink-0 font-mono text-[10px] text-[#8796AA]">{dateTime(b.created_at)}</span>
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <EmptyLine>Belum ada ekspor batch.</EmptyLine>
                    )}
                </Panel>
            </div>

            <div className="mb-5">
                <Panel title="Aktivitas Klien Terbaru" description="4 terlihat, scroll hingga 8 aktivitas terbaru" action={<SeeAll href="/audit" />}>
                    <ActivityList items={data.recentActivities ?? []} />
                </Panel>
            </div>

            <Panel title="Akses Cepat" description="Shortcut panel Developer">
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
                    <Shortcut href="/developer?tab=persetujuan" label="Persetujuan" description="Akun & role request" icon={ShieldCheck} tone="primary" />
                    <Shortcut href="/developer?tab=akses" label="Masuk Sebagai" description="Impersonasi pengguna" icon={UserCog} tone="navy" />
                    <Shortcut href="/developer?tab=log" label="Log & Aktivitas" description="dev_activity_logs" icon={Activity} tone="warning" />
                    <Shortcut href="/developer?tab=sql" label="SQL Console" description="Query terkendali" icon={Database} tone="neutral" />
                    <Shortcut href="/developer?tab=fitur" label="Feature Flags" description="Toggle fitur" icon={Settings} tone="success" />
                    <Shortcut href="/developer?tab=maintenance" label="Maintenance" description="Optimize & cache" icon={Terminal} tone="navy" />
                    <Shortcut href="/pengaturan?tab=users" label="Pengaturan Akun" description="Lihat akun & role" icon={Users} tone="primary" />
                    <Shortcut href="/audit" label="Audit & Akun" description="Jejak audit lengkap" icon={ShieldCheck} tone="neutral" />
                </div>
            </Panel>
        </>
    );
}
