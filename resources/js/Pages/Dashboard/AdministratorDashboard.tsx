import { Link } from '@inertiajs/react';
import {
    Activity,
    BarChart3,
    BellRing,
    BookOpen,
    Briefcase,
    ClipboardCheck,
    Cog,
    KeyRound,
    Landmark,
    ScrollText,
    ShieldCheck,
    Ship,
    UserCog,
    Users,
} from 'lucide-react';
import { VOYAGE_STATUS_LABELS } from '@/Constants/navigation';
import ExecutiveFinanceBlocks from './ExecutiveFinance';
import {
    ActivityList,
    DashHero,
    EmptyLine,
    Panel,
    ProgressBar,
    RingkasList,
    SeeAll,
    Shortcut,
    StatCard,
    StatusPill,
    dateTime,
    num,
    shortDate,
} from './shared';

export default function AdministratorDashboard({ data, user }: { data: any; user: any }) {
    const s = data.stats ?? {};
    const approvals = data.approvals ?? { documents: [], voyages: [] };

    return (
        <>
            <DashHero
                eyebrow="Dashboard Administrator"
                title="Ringkasan Administrasi"
                subtitle="Akses setara Direktur: fokus utama kinerja keuangan perusahaan, dilengkapi persetujuan, armada, serta tata kelola pengguna, role, dan audit sistem."
                icon={UserCog}
                accent="#0B223D"
                right={
                    <div className="flex flex-wrap items-center gap-2">
                        {data.unread_notifications > 0 && (
                            <Link
                                href="/notifikasi"
                                className="inline-flex items-center gap-1.5 rounded-full border border-[#C3D7F2] bg-[#EEF4FC] px-3 py-1.5 text-xs font-semibold text-[#173F82]"
                            >
                                {data.unread_notifications} notifikasi baru
                            </Link>
                        )}
                        <Link
                            href="/keuangan"
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D4E9E] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#173F82]"
                        >
                            <Landmark size={14} /> Buka Keuangan
                        </Link>
                        <Link
                            href="/pengaturan?tab=users"
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs font-semibold text-[#0F172A] transition-colors hover:border-[#1D4E9E]/40"
                        >
                            <Cog size={14} /> Pengaturan
                        </Link>
                    </div>
                }
            />

            <ExecutiveFinanceBlocks data={data} />

            <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-4 2xl:grid-cols-8">
                <StatCard label="Pengguna Perusahaan" value={num(s.users_total)} sub={`${num(s.users_active)} aktif · ${num(s.users_inactive)} nonaktif`} icon={Users} tone="navy" href="/pengaturan?tab=users" />
                <StatCard label="Role Perusahaan" value={num(s.roles_total)} sub="Grup hak akses" icon={ShieldCheck} tone="neutral" href="/pengaturan?tab=users" />
                <StatCard label="Pengajuan Akun" value={num(s.pending_account_requests)} sub="Menunggu Developer" icon={UserCog} tone={s.pending_account_requests > 0 ? 'warning' : 'success'} href="/pengaturan?tab=users" />
                <StatCard label="Pengajuan Role" value={num(s.pending_role_requests)} sub="Menunggu Developer" icon={KeyRound} tone={s.pending_role_requests > 0 ? 'warning' : 'success'} href="/pengaturan?tab=rbac" />
                <StatCard label="Voyage Aktif" value={num(s.voyages_active)} sub={`${num(s.voyages_selesai)} selesai`} icon={Ship} tone="navy" href="/perjalanan" />
                <StatCard label="Menunggu Persetujuan" value={num(s.pending_approvals)} sub="Dokumen & voyage" icon={ClipboardCheck} tone={s.pending_approvals > 0 ? 'warning' : 'success'} href="/persetujuan" />
                <StatCard label="Template & Kategori" value={`${num(s.templates_total)} / ${num(s.categories_total)}`} sub="Template nomor / kategori dok." icon={ScrollText} tone="neutral" href="/pengaturan?tab=template" />
                <StatCard label="Login Hari Ini" value={num(s.logins_today)} sub={`${num(s.audit_logs_total)} total jejak audit`} icon={Activity} tone="primary" href="/audit?tab=login" />
            </div>

            <div className="mb-5 grid grid-cols-1 gap-4 xl:grid-cols-3">
                <Panel
                    className="h-full xl:col-span-2"
                    title="Antrean Persetujuan"
                    description="Dokumen dalam tinjauan dan perjalanan yang menunggu keputusan Direktur/Administrator."
                    action={<SeeAll href="/persetujuan" />}
                >
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                        <div>
                            <div className="mb-2 flex items-center justify-between">
                                <h3 className="text-xs font-semibold uppercase tracking-wide text-[#5B6B82]">Dokumen</h3>
                                <StatusPill tone={(approvals.documents?.length ?? 0) > 0 ? 'warning' : 'success'}>
                                    {approvals.documents?.length ?? 0} menunggu
                                </StatusPill>
                            </div>
                            {approvals.documents?.length ? (
                                <ul className="max-h-[240px] space-y-2 overflow-y-auto pr-1 [scrollbar-width:thin]">
                                    {approvals.documents.map((d: any) => (
                                        <li key={d.id}>
                                            <Link
                                                href={d.url}
                                                className="block rounded-xl border border-[#E2E8F0] p-3 transition-colors hover:border-[#1D4E9E]/35 hover:bg-[#F6F9FE]"
                                            >
                                                <p className="truncate text-[12.5px] font-semibold text-[#0F172A]">{d.name}</p>
                                                <p className="mt-0.5 truncate text-[11px] text-[#5B6B82]">
                                                    {d.number || 'Tanpa nomor'} · {d.owner || '-'}
                                                </p>
                                            </Link>
                                        </li>
                                    ))}
                                </ul>
                            ) : (
                                <EmptyLine>Semua dokumen sudah ditinjau.</EmptyLine>
                            )}
                        </div>
                        <div>
                            <div className="mb-2 flex items-center justify-between">
                                <h3 className="text-xs font-semibold uppercase tracking-wide text-[#5B6B82]">Voyage</h3>
                                <StatusPill tone={(approvals.voyages?.length ?? 0) > 0 ? 'warning' : 'success'}>
                                    {approvals.voyages?.length ?? 0} menunggu
                                </StatusPill>
                            </div>
                            {approvals.voyages?.length ? (
                                <ul className="max-h-[240px] space-y-2 overflow-y-auto pr-1 [scrollbar-width:thin]">
                                    {approvals.voyages.map((v: any) => (
                                        <li key={v.id}>
                                            <Link
                                                href={v.url}
                                                className="block rounded-xl border border-[#E2E8F0] p-3 transition-colors hover:border-[#1D4E9E]/35 hover:bg-[#F6F9FE]"
                                            >
                                                <p className="truncate text-[12.5px] font-semibold text-[#0F172A]">
                                                    {v.code} · {v.route}
                                                </p>
                                                <p className="mt-0.5 truncate text-[11px] text-[#5B6B82]">{v.vessel || '-'}</p>
                                            </Link>
                                        </li>
                                    ))}
                                </ul>
                            ) : (
                                <EmptyLine>Tidak ada voyage menunggu persetujuan.</EmptyLine>
                            )}
                        </div>
                    </div>
                </Panel>

                <Panel
                    title="Pengajuan Menunggu Developer"
                    description="Pengajuan akun & role dari Administrator/Direktur"
                    action={<SeeAll href="/pengaturan?tab=users" label="Kelola" />}
                    className="h-full"
                >
                    {(data.pendingRequests ?? []).length ? (
                        <ul className="divide-y divide-[#EEF2F7]">
                            {data.pendingRequests.slice(0, 6).map((r: any) => (
                                <li key={r.id} className="flex items-start justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                                    <div className="min-w-0">
                                        <div className="flex flex-wrap items-center gap-1.5">
                                            <StatusPill tone={r.kind === 'Role' ? 'navy' : 'primary'}>{r.kind}</StatusPill>
                                            <span className="truncate text-[12px] font-semibold text-[#0F172A]">{r.subject}</span>
                                        </div>
                                        <p className="mt-0.5 truncate text-[11px] text-[#5B6B82]">
                                            {r.type_label} · {r.detail}
                                        </p>
                                        <p className="font-mono text-[10px] text-[#8796AA]">
                                            {r.requester ?? '-'} · {dateTime(r.created_at)}
                                        </p>
                                    </div>
                                    <Link
                                        href={r.kind === 'Role' ? '/pengaturan?tab=rbac' : '/pengaturan?tab=users'}
                                        className="btn btn-secondary btn-sm shrink-0"
                                    >
                                        Lihat
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <EmptyLine>Tidak ada pengajuan yang menunggu Developer.</EmptyLine>
                    )}
                </Panel>
            </div>

            <div className="mb-5 grid grid-cols-1 gap-4 xl:grid-cols-3">
                <Panel
                    title="Kesiapan Armada"
                    description="Kelengkapan dokumen & status operasional"
                    action={<SeeAll href="/armada" />}
                    className="h-full"
                >
                    <div className="max-h-[340px] space-y-4 overflow-y-auto pr-1 [scrollbar-width:thin]">
                        {(data.vessels ?? []).map((v: any) => (
                            <Link
                                key={v.id}
                                href={`/armada/${v.id}`}
                                className="block rounded-xl border border-[#E2E8F0] p-3 transition-colors hover:border-[#1D4E9E]/35"
                            >
                                <div className="flex items-start justify-between gap-2">
                                    <div className="min-w-0">
                                        <p className="truncate text-[13px] font-semibold text-[#0F172A]">{v.name}</p>
                                        <p className="text-[11px] text-[#5B6B82] capitalize">
                                            {String(v.type).replace('_', ' ')} · {v.base || '-'}
                                        </p>
                                    </div>
                                    <StatusPill tone={v.status === 'aktif' ? 'success' : 'warning'}>{v.status}</StatusPill>
                                </div>
                                <div className="mt-2.5 flex items-center gap-2">
                                    <ProgressBar
                                        value={v.doc_percent}
                                        tone={v.doc_percent >= 90 ? 'success' : v.doc_percent >= 70 ? 'warning' : 'danger'}
                                    />
                                    <span className="w-10 shrink-0 text-right text-[11px] font-semibold tabular-nums text-[#0F172A]">
                                        {v.doc_percent}%
                                    </span>
                                </div>
                                <p className="mt-1.5 text-[10.5px] text-[#5B6B82]">{v.doc_missing} dokumen belum lengkap</p>
                            </Link>
                        ))}
                        {(data.vessels ?? []).length === 0 && <EmptyLine>Belum ada armada.</EmptyLine>}
                    </div>
                </Panel>

                <Panel title="Komposisi Akun per Role" description="Jumlah pengguna perusahaan per role" className="h-full">
                    <RingkasList
                        items={(data.roleCounts ?? []).map((r: any) => ({
                            key: r.role,
                            label: r.role,
                            value: `${num(r.count)} akun`,
                            tone: 'navy' as const,
                            href: '/pengaturan?tab=users',
                        }))}
                    />
                </Panel>

                <Panel
                    title="Perjalanan Aktif"
                    description="Maksimal 6 voyage terkini"
                    action={<SeeAll href="/perjalanan" />}
                    className="h-full"
                >
                    {(data.activeVoyages ?? []).length ? (
                        <ul className="space-y-3">
                            {data.activeVoyages.slice(0, 6).map((v: any) => (
                                <li key={v.id}>
                                    <Link
                                        href={`/perjalanan/${v.id}`}
                                        className="block rounded-xl border border-[#E2E8F0] p-3 transition-colors hover:border-[#1D4E9E]/35"
                                    >
                                        <div className="flex items-start justify-between gap-2">
                                            <div className="min-w-0">
                                                <p className="truncate text-[12.5px] font-semibold text-[#0F172A]">{v.code}</p>
                                                <p className="truncate text-[11px] text-[#5B6B82]">
                                                    {v.vessel} · {v.route}
                                                </p>
                                            </div>
                                            <StatusPill tone={v.status === 'delayed' ? 'danger' : 'navy'}>
                                                {VOYAGE_STATUS_LABELS[v.status] ?? v.status}
                                            </StatusPill>
                                        </div>
                                        <p className="mt-1.5 font-mono text-[10px] text-[#8796AA]">
                                            Berangkat: {shortDate(v.planned_departure)}
                                        </p>
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <EmptyLine>Tidak ada perjalanan aktif.</EmptyLine>
                    )}
                </Panel>
            </div>

            <div className="mb-5 grid grid-cols-1 gap-4 xl:grid-cols-3">
                <Panel
                    className="h-full xl:col-span-2"
                    title="Aktivitas Audit Terbaru"
                    description="4 terlihat, scroll hingga 8 aktivitas terbaru"
                    action={<SeeAll href="/audit" />}
                >
                    <ActivityList items={data.recentActivities ?? []} />
                </Panel>

                <Panel
                    title="Riwayat Login Terbaru"
                    description="Aktivitas masuk pengguna"
                    action={<SeeAll href="/audit?tab=login" />}
                    className="h-full"
                >
                    {(data.recentLogins ?? []).length ? (
                        <ul className="divide-y divide-[#EEF2F7]">
                            {data.recentLogins.map((l: any) => (
                                <li key={l.id} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                                    <div className="min-w-0">
                                        <p className="truncate text-[12.5px] font-semibold text-[#0F172A]">{l.user_name}</p>
                                        <p className="truncate font-mono text-[10.5px] text-[#5B6B82]">
                                            {l.email} · {l.ip_address ?? '-'}
                                        </p>
                                    </div>
                                    <div className="shrink-0 text-right">
                                        <StatusPill
                                            tone={l.event === 'login_failed' ? 'danger' : l.event === 'logout' ? 'neutral' : 'success'}
                                        >
                                            {l.event}
                                        </StatusPill>
                                        <p className="mt-1 font-mono text-[10px] text-[#8796AA]">{dateTime(l.created_at)}</p>
                                    </div>
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <EmptyLine>Belum ada riwayat login.</EmptyLine>
                    )}
                </Panel>
            </div>

            <Panel title="Akses Cepat" description="Shortcut keuangan & administrasi sistem">
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
                    <Shortcut href="/keuangan" label="Keuangan" description="Kas, piutang, hutang" icon={Landmark} tone="success" />
                    <Shortcut href="/persetujuan" label="Persetujuan" description="Tinjau dokumen & voyage" icon={ClipboardCheck} tone="primary" />
                    <Shortcut href="/pengaturan?tab=users" label="Pengguna & Role" description="Akun & pengajuan" icon={Users} tone="primary" />
                    <Shortcut href="/pengaturan?tab=rbac" label="Hak Akses (RBAC)" description="Ajukan perubahan role" icon={KeyRound} tone="navy" />
                    <Shortcut href="/pengaturan?tab=template" label="Template & Nomor" description="Pola penomoran surat" icon={ScrollText} tone="warning" />
                    <Shortcut href="/pengaturan?tab=kategori" label="Kategori Dokumen" description="18 kategori A-G" icon={BookOpen} tone="success" />
                    <Shortcut href="/pengaturan?tab=master" label="Master Data" description="Customer, supplier, katalog" icon={Briefcase} tone="neutral" />
                    <Shortcut href="/audit" label="Audit & Akun" description="Jejak audit & login" icon={Activity} tone="primary" />
                    <Shortcut href="/analytics" label="Analitik" description="Analisis lintas modul" icon={BarChart3} tone="navy" />
                    <Shortcut href="/laporan" label="Laporan" description="Cetak & unduh" icon={ScrollText} tone="warning" />
                    <Shortcut href="/armada" label="Armada Kapal" description="Armada & dokumen" icon={Ship} tone="navy" />
                    <Shortcut href="/notifikasi" label="Notifikasi" description="Pusat notifikasi" icon={BellRing} tone="neutral" />
                </div>
            </Panel>
        </>
    );
}
