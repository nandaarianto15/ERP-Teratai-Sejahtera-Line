import Badge, { type BadgeTone } from '@/Components/ui/Badge';
import Card from '@/Components/ui/Card';
import PageHeader from '@/Components/ui/PageHeader';
import StatCard from '@/Components/ui/StatCard';
import { useIsMobile } from '@/Components/kapten-mobile/useIsMobile';
import KaptenMobileHome from '@/Pages/KaptenMobile/Home';
import { formatDate, formatDateTime } from '@/lib/format';
import { Link } from '@inertiajs/react';
import {
    Anchor,
    CheckCircle2,
    ClipboardList,
    Clock3,
    PackageCheck,
    Plus,
    ShoppingCart,
} from 'lucide-react';

const STATUS_LABELS: Record<string, string> = {
    diajukan: 'Menunggu Persetujuan',
    disetujui: 'Disetujui',
    disetujui_atasan: 'Disetujui',
    diproses: 'Disetujui',
    ditolak: 'Ditolak',
    selesai: 'Selesai',
};

const STATUS_TONES: Record<string, BadgeTone> = {
    diajukan: 'warning',
    disetujui: 'info',
    disetujui_atasan: 'info',
    diproses: 'info',
    ditolak: 'danger',
    selesai: 'success',
};

const VOYAGE_TONES: Record<string, BadgeTone> = {
    planned: 'info',
    standby_bbm: 'warning',
    filling_bbm: 'warning',
    to_vessel_point: 'info',
    filling_vessel: 'info',
    document_bbm: 'warning',
    document_voyage: 'warning',
    ready_for_departure: 'success',
    departed: 'info',
    in_transit: 'info',
    arrived: 'success',
    to_unloading_point: 'info',
    anchored: 'info',
    completed: 'success',
    delayed: 'danger',
    cancelled: 'danger',
};

function StatusBadge({ status }: { status: string }) {
    return (
        <Badge tone={STATUS_TONES[status] ?? 'neutral'} dot={false}>
            {STATUS_LABELS[status] ?? status}
        </Badge>
    );
}

export default function KaptenDashboard({ data, user }: { data: any; user: any }) {
    const isMobile = useIsMobile();

    // Kapten murni di layar mobile: beranda mobile khusus (desktop tidak berubah).
    if (user?.is_kapten_only && isMobile) {
        return <KaptenMobileHome data={data} user={user} />;
    }

    const s = data?.stats ?? {};
    const requests: any[] = Array.isArray(data?.requests) ? data.requests : [];
    const activities: any[] = Array.isArray(data?.recentActivities) ? data.recentActivities : [];
    const voyages: any[] = Array.isArray(data?.voyages) ? data.voyages : [];
    const activeVoyage: any[] = data?.activeVoyage ? [data.activeVoyage] : [];
    const focusVoyage = activeVoyage[0] ?? voyages[0] ?? null;

    const waiting = Number(s.requests_pending ?? 0);
    const query = focusVoyage ? `?voyage=${focusVoyage.id}` : '';

    return (
        <>
            <PageHeader
                eyebrow="Dashboard Kapten / Awak Kapal"
                title={`Selamat bertugas, ${user?.name ?? 'Kapten'}`}
                description="Pantau perjalanan kapal yang ditugaskan kepada Anda, perbarui progres/checklist, dan ajukan kebutuhan operasional kapal kepada kantor."
                actions={
                    <div className="flex flex-wrap gap-2">
                        <Link
                            href="/perjalanan"
                            className="inline-flex items-center gap-1.5 rounded-xl border border-[#1D4E9E]/30 bg-white px-4 py-2.5 text-sm font-semibold text-[#1D4E9E] transition-colors hover:bg-[#EEF4FC]"
                        >
                            <Anchor size={15} /> Perjalanan Kapal
                        </Link>
                        <Link
                            href="/permintaan-barang?create=1"
                            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1D4E9E] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#173F82]"
                        >
                            <Plus size={15} /> Permintaan Barang
                        </Link>
                    </div>
                }
            />

            <div className="mb-5 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
                <StatCard
                    label="Perjalanan Aktif"
                    value={Number(s.voyages_active ?? 0)}
                    sub={`${Number(s.voyages_total ?? 0)} perjalanan ditugaskan`}
                    icon={Anchor}
                    tone="info"
                    onClick={() => window.location.assign('/perjalanan')}
                />
                <StatCard
                    label="Total Permintaan"
                    value={Number(s.requests_total ?? 0)}
                    sub="Seluruh pengajuan Anda"
                    icon={ClipboardList}
                    tone="info"
                    onClick={() => window.location.assign('/permintaan-barang')}
                />
                <StatCard
                    label="Menunggu Persetujuan"
                    value={waiting}
                    sub="Menunggu persetujuan atasan"
                    icon={Clock3}
                    tone={waiting > 0 ? 'warning' : 'success'}
                    onClick={() => window.location.assign('/permintaan-barang')}
                />
                <StatCard
                    label="Disetujui / Siap Diproses"
                    value={Number(s.requests_approved ?? 0)}
                    sub="Disetujui, menunggu gudang"
                    icon={PackageCheck}
                    tone="info"
                    onClick={() => window.location.assign('/permintaan-barang')}
                />
                <StatCard
                    label="Selesai"
                    value={Number(s.requests_completed ?? 0)}
                    sub={`${Number(s.requests_rejected ?? 0)} permintaan ditolak`}
                    icon={CheckCircle2}
                    tone="success"
                    onClick={() => window.location.assign('/permintaan-barang')}
                />
            </div>

            <div className="mb-5 grid grid-cols-1 gap-5 xl:grid-cols-3">
                <Card
                    className="xl:col-span-2"
                    title="Perjalanan Kapal yang Ditugaskan"
                    description="Perjalanan yang di-assign kepada Anda; klik untuk melihat detail, update progres, dan checklist."
                    icon={<Anchor size={15} />}
                    noPadding
                >
                    {voyages.length === 0 ? (
                        <p className="px-5 py-8 text-center text-sm text-[#5B6B82]">Belum ada perjalanan yang ditugaskan kepada Anda.</p>
                    ) : (
                        <div className="divide-y divide-[#E2E8F0]">
                            {voyages.slice(0, 5).map((v: any) => (
                                <Link key={v.id} href={`/perjalanan/${v.id}${query}`} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 transition-colors hover:bg-[#F6F9FD]">
                                    <div className="min-w-0">
                                        <p className="font-mono text-xs font-semibold text-[#0F172A]">{v.voyage_code}</p>
                                        <p className="text-sm font-medium text-[#0F172A]">{v.vessel_name} · {v.origin} → {v.destination}</p>
                                        <p className="text-[11px] text-[#5B6B82]">
                                            Berangkat {formatDateTime(v.planned_departure)} · Checklist {v.checklist_done}/{v.checklist_total}
                                        </p>
                                    </div>
                                    <Badge tone={VOYAGE_TONES[v.voyage_status] ?? 'neutral'} dot={false}>{v.status_label}</Badge>
                                </Link>
                            ))}
                        </div>
                    )}
                </Card>

                <Card title="Aktivitas Permintaan" description="Riwayat terbaru permintaan Anda">
                    {activities.length > 0 ? (
                        <ul className="space-y-3 p-4">
                            {activities.map((a) => (
                                <li key={a.id} className="border-b border-[#EEF2F7] pb-2.5 last:border-b-0 last:pb-0">
                                    <p className="text-xs font-semibold text-[#0F172A]">{a.summary}</p>
                                    <p className="mt-0.5 text-[11px] text-[#5B6B82]">
                                        {a.user_name} · {formatDateTime(a.timestamp)}
                                    </p>
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <p className="px-5 py-8 text-center text-sm text-[#5B6B82]">Belum ada aktivitas.</p>
                    )}
                </Card>
            </div>

            <Card
                title="Permintaan Barang Terbaru"
                description="Enam pengajuan terakhir yang Anda buat"
                icon={<ShoppingCart size={15} />}
                actions={
                    <Link href="/permintaan-barang" className="text-xs font-semibold text-[#1D4E9E] hover:underline">
                        Lihat semua
                    </Link>
                }
            >
                {requests.length > 0 ? (
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[620px] text-left text-sm">
                            <thead className="border-b border-[#E2E8F0] bg-[#F6F9FD] text-[11px] uppercase tracking-wide text-[#5B6B82]">
                                <tr>
                                    <th className="px-3 py-2.5 font-semibold">No. Permintaan</th>
                                    <th className="px-3 py-2.5 font-semibold">Barang</th>
                                    <th className="px-3 py-2.5 font-semibold">Dibutuhkan</th>
                                    <th className="px-3 py-2.5 font-semibold">Prioritas</th>
                                    <th className="px-3 py-2.5 font-semibold">Status</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[#E2E8F0]">
                                {requests.map((r) => (
                                    <tr key={r.id} className="text-[#0F172A]">
                                        <td className="px-3 py-2.5">
                                            <Link href="/permintaan-barang" className="font-mono text-xs font-semibold hover:text-[#1D4E9E]">
                                                {r.request_no}
                                            </Link>
                                            <p className="text-[11px] text-[#5B6B82]">{r.vessel_name ?? '-'}</p>
                                        </td>
                                        <td className="px-3 py-2.5">
                                            <p className="font-medium">{r.items_summary || `${r.items_count} item`}</p>
                                            <p className="text-[11px] text-[#5B6B82]">{r.items_count} item</p>
                                        </td>
                                        <td className="px-3 py-2.5 text-[#5B6B82]">{formatDate(r.needed_date)}</td>
                                        <td className="px-3 py-2.5">
                                            <Badge tone={r.priority === 'mendesak' ? 'danger' : 'neutral'} dot={false}>
                                                {r.priority === 'mendesak' ? 'Mendesak' : 'Normal'}
                                            </Badge>
                                        </td>
                                        <td className="px-3 py-2.5">
                                            <StatusBadge status={r.status} />
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                ) : (
                    <p className="px-5 py-8 text-center text-sm text-[#5B6B82]">
                        Belum ada permintaan barang. Ajukan kebutuhan kapal melalui menu Permintaan Barang.
                    </p>
                )}
            </Card>
        </>
    );
}
