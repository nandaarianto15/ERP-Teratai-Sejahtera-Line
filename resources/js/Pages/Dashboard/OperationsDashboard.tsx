import { Link } from '@inertiajs/react';
import {
    AlertTriangle,
    Anchor,
    ClipboardCheck,
    FileStack,
    Fuel,
    Gauge,
    MapPin,
    Ship,
    Warehouse,
    Wrench,
} from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { VOYAGE_STATUS_LABELS } from '@/Constants/navigation';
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
    compactMoney,
    dateTime,
    num,
    shortDate,
} from './shared';

const TONE_BY_STATUS: Record<string, 'success' | 'danger' | 'warning' | 'navy' | 'neutral'> = {
    planned: 'neutral',
    standby_bbm: 'warning',
    filling_bbm: 'warning',
    to_vessel_point: 'navy',
    filling_vessel: 'navy',
    document_bbm: 'warning',
    document_voyage: 'warning',
    ready_for_departure: 'success',
    departed: 'navy',
    in_transit: 'navy',
    arrived: 'success',
    completed: 'success',
    delayed: 'danger',
    cancelled: 'danger',
};

export default function OperationsDashboard({ data, user }: { data: any; user: any }) {
    const s = data.stats ?? {};
    const fuel = data.fuel ?? {};
    const approvals = data.pendingApprovals ?? { documents: [], voyages: [] };

    return (
        <>
            <DashHero
                eyebrow="Dashboard Kepala Operasional"
                title="Ringkasan Operasional"
                subtitle="Pantau kesiapan armada, perjalanan aktif, checklist, posisi kapal, konsumsi BBM, dan dokumen operasional yang perlu tindak lanjut."
                icon={Ship}
                accent="#0B223D"
                right={
                    <div className="flex flex-wrap gap-2">
                        <Link href="/perjalanan" className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D4E9E] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#173F82]">
                            <Anchor size={14} /> Voyage
                        </Link>
                        <Link href="/operasional" className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs font-semibold text-[#0F172A] transition-colors hover:border-[#1D4E9E]/40">
                            <Gauge size={14} /> Operations
                        </Link>
                    </div>
                }
            />

            <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 2xl:grid-cols-6">
                <StatCard label="Kapal Aktif" value={`${num(s.vessels_active)} / ${num(s.vessels_total)}`} sub={`${num(s.vessels_repair)} dalam perbaikan`} icon={Ship} tone="navy" href="/armada" />
                <StatCard label="Voyage Aktif" value={num(s.voyages_active)} sub={`${num(s.voyages_delayed)} terlambat`} icon={Anchor} tone="primary" href="/perjalanan" />
                <StatCard label="Menunggu Approval" value={num(s.voyages_pending_approval)} sub="Voyage internal review" icon={ClipboardCheck} tone={s.voyages_pending_approval > 0 ? 'warning' : 'success'} href="/perjalanan" />
                <StatCard label="Dokumen Under Review" value={num(s.docs_under_review)} sub={`${num(s.docs_expiring)} dokumen segera kedaluwarsa`} icon={FileStack} tone={s.docs_under_review > 0 ? 'warning' : 'neutral'} href="/dokumen" />
                <StatCard label="Anomali BBM" value={num(s.fuel_anomalies)} sub="Analisis konsumsi tidak normal" icon={Fuel} tone={s.fuel_anomalies > 0 ? 'danger' : 'success'} href="/laporan?tab=operasional" />
                <StatCard label="Kru Onboard" value={num(s.crew_onboard)} sub={`${num(s.services_open)} servis terbuka`} icon={Wrench} tone="neutral" href="/armada" />
            </div>

            <div className="mb-5 grid grid-cols-1 gap-4 xl:grid-cols-3">
                <Panel className="h-full xl:col-span-2" title="Perjalanan Aktif" description="Maksimal 6 voyage berjalan beserta progres checklist keberangkatan" action={<SeeAll href="/perjalanan" />}>
                    {(data.activeVoyages ?? []).length ? (
                        <div className="overflow-x-auto">
                            <table className="w-full min-w-[680px] text-left">
                                <thead>
                                    <tr className="border-b border-[#E2E8F0] font-mono text-[10px] uppercase tracking-[0.12em] text-[#5B6B82]">
                                        <th className="py-2 pr-3">Voyage</th>
                                        <th className="py-2 pr-3">Kapal & Rute</th>
                                        <th className="py-2 pr-3">Berangkat</th>
                                        <th className="py-2 pr-3">Status</th>
                                        <th className="py-2">Checklist</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {data.activeVoyages.map((v: any) => (
                                        <tr key={v.id} className="border-b border-[#EEF2F7] text-[12px] text-[#0F172A]">
                                            <td className="py-2.5 pr-3">
                                                <Link href={`/perjalanan/${v.id}`} className="font-mono font-semibold text-[#0F172A] hover:text-[#1D4E9E]">{v.code}</Link>
                                            </td>
                                            <td className="py-2.5 pr-3">
                                                <p className="font-medium">{v.vessel ?? '-'}</p>
                                                <p className="text-[11px] text-[#5B6B82]">{v.route}</p>
                                            </td>
                                            <td className="py-2.5 pr-3 text-[#5B6B82]">{shortDate(v.planned_departure)}</td>
                                            <td className="py-2.5 pr-3">
                                                <StatusPill tone={TONE_BY_STATUS[v.status] ?? 'neutral'}>{VOYAGE_STATUS_LABELS[v.status] ?? v.status}</StatusPill>
                                            </td>
                                            <td className="py-2.5">
                                                <div className="flex items-center gap-2">
                                                    <ProgressBar value={v.checklist_percent} tone={v.checklist_percent >= 80 ? 'success' : 'warning'} />
                                                    <span className="w-8 text-right text-[11px] font-semibold tabular-nums text-[#5B6B82]">{v.checklist_percent}%</span>
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    ) : (
                        <EmptyLine>Tidak ada perjalanan aktif saat ini.</EmptyLine>
                    )}
                </Panel>

                <Panel title="Kesiapan Armada & Posisi" description="Kelengkapan dokumen dan posisi terakhir" action={<SeeAll href="/armada" />} className="h-full">
                    <div className="space-y-3">
                        {(data.vessels ?? []).map((v: any) => (
                            <div key={v.id} className="rounded-xl border border-[#E2E8F0] p-3">
                                <div className="flex items-start justify-between gap-2">
                                    <div className="min-w-0">
                                        <Link href={`/armada/${v.id}`} className="truncate text-[13px] font-semibold text-[#0F172A] hover:text-[#1D4E9E]">{v.name}</Link>
                                        <p className="text-[11px] capitalize text-[#5B6B82]">{String(v.type).replace('_', ' ')} · {v.base || '-'}</p>
                                    </div>
                                    <StatusPill tone={v.status === 'aktif' ? 'success' : 'warning'}>{v.status}</StatusPill>
                                </div>
                                <div className="mt-2.5 flex items-center gap-2">
                                    <ProgressBar value={v.doc_percent} tone={v.doc_percent >= 90 ? 'success' : v.doc_percent >= 70 ? 'warning' : 'danger'} />
                                    <span className="w-9 text-right text-[11px] font-semibold tabular-nums text-[#0F172A]">{v.doc_percent}%</span>
                                </div>
                                <div className="mt-2 flex items-center gap-1.5 text-[10.5px] text-[#5B6B82]">
                                    <MapPin size={11} />
                                    {v.lat && v.lng ? `${Number(v.lat).toFixed(4)}, ${Number(v.lng).toFixed(4)}` : 'Posisi belum tersedia'}
                                    {v.last_position_at ? ` · ${dateTime(v.last_position_at)}` : ''}
                                </div>
                            </div>
                        ))}
                        {(data.vessels ?? []).length === 0 && <EmptyLine>Belum ada armada.</EmptyLine>}
                    </div>
                </Panel>
            </div>

            <div className="mb-5">
                <Panel title="Tren Konsumsi BBM Kapal" description="Liters & biaya BBM enam bulan terakhir" action={<SeeAll href="/laporan?tab=operasional" />}>
                    <div className="h-56 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={data.fuelSeries ?? []} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                                <CartesianGrid strokeDasharray="3 3" stroke="#EEF2F7" vertical={false} />
                                <XAxis dataKey="bulan" tick={{ fontSize: 11, fill: '#5B6B82' }} axisLine={false} tickLine={false} />
                                <YAxis tickFormatter={(v) => `${Math.round(Number(v) / 1000)}rb`} tick={{ fontSize: 10, fill: '#5B6B82' }} axisLine={false} tickLine={false} width={44} />
                                <Tooltip formatter={(v: any, name: any) => [name === 'liter' ? `${num(Number(v), 1)} L` : compactMoney(Number(v)), name === 'liter' ? 'Liter' : 'Biaya']} labelStyle={{ color: '#0F172A' }} />
                                <Legend formatter={(v) => (v === 'liter' ? 'Liter' : 'Biaya (Rp)')} wrapperStyle={{ fontSize: 11 }} />
                                <Bar dataKey="liter" fill="#B45309" radius={[4, 4, 0, 0]} maxBarSize={26} />
                                <Bar dataKey="biaya" fill="#0B223D" radius={[4, 4, 0, 0]} maxBarSize={26} />
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                </Panel>
            </div>

            <div className="mb-5 grid grid-cols-1 gap-4 xl:grid-cols-4">
                <Panel title="Konsumsi BBM 30 Hari" description="Ringkasan efisiensi bahan bakar">
                    <div className="grid grid-cols-2 gap-3">
                        <div className="rounded-xl bg-[#F8FAFC] p-3">
                            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#5B6B82]">Biaya</p>
                            <p className="mt-1 text-base font-semibold tabular-nums text-[#0F172A]">{compactMoney(fuel.cost_30)}</p>
                        </div>
                        <div className="rounded-xl bg-[#F8FAFC] p-3">
                            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#5B6B82]">Liter</p>
                            <p className="mt-1 text-base font-semibold tabular-nums text-[#0F172A]">{num(fuel.liters_30, 1)} L</p>
                        </div>
                        <div className="rounded-xl border border-[#E2E8F0] p-3">
                            <p className="text-[10.5px] text-[#5B6B82]">Rata-rata L/jam</p>
                            <p className="mt-1 text-base font-semibold tabular-nums text-[#0F172A]">{num(fuel.avg_lph, 2)}</p>
                        </div>
                        <div className="rounded-xl border border-[#E2E8F0] p-3">
                            <p className="text-[10.5px] text-[#5B6B82]">Trip Tercatat</p>
                            <p className="mt-1 text-base font-semibold tabular-nums text-[#0F172A]">{num(fuel.trips_30)}</p>
                        </div>
                    </div>
                    <Link href="/laporan?tab=operasional" className="mt-3 inline-flex items-center gap-1 text-[11px] font-semibold text-[#1D4E9E] hover:underline">Lihat laporan operasional →</Link>
                </Panel>

                <Panel title="Dokumen Segera Kedaluwarsa" description="≤ 30 hari" action={<SeeAll href="/dokumen" />}>
                    <RingkasList
                        empty="Tidak ada dokumen yang mendekati kedaluwarsa."
                        items={(data.expiringDocuments ?? []).slice(0, 5).map((d: any) => ({
                            key: d.id,
                            label: d.name,
                            sub: `${d.owner ?? '-'} · ${shortDate(d.expiry_date)}`,
                            value: `${d.days_left} hari`,
                            tone: d.days_left <= 7 ? 'danger' : 'warning',
                            href: '/dokumen/' + d.id,
                        }))}
                    />
                </Panel>

                <Panel title="Menunggu Persetujuan" description="Dokumen & voyage" action={<SeeAll href="/persetujuan" label="Lihat" />}>
                    <div className="space-y-3">
                        <div>
                            <div className="mb-1.5 flex items-center justify-between">
                                <span className="text-[11px] font-semibold uppercase tracking-wide text-[#5B6B82]">Dokumen</span>
                                <StatusPill tone="warning">{approvals.documents?.length ?? 0}</StatusPill>
                            </div>
                            {(approvals.documents ?? []).slice(0, 3).map((d: any) => (
                                <Link key={d.id} href={d.url} className="mb-1.5 block rounded-lg border border-[#E2E8F0] px-2.5 py-2 text-[11.5px] text-[#0F172A] hover:border-[#1D4E9E]/35">
                                    <span className="block truncate font-medium">{d.name}</span>
                                    <span className="text-[10.5px] text-[#5B6B82]">{d.owner ?? '-'}</span>
                                </Link>
                            ))}
                            {(approvals.documents ?? []).length === 0 && <p className="text-[11px] text-[#5B6B82]">Tidak ada dokumen menunggu.</p>}
                        </div>
                        <div>
                            <div className="mb-1.5 flex items-center justify-between">
                                <span className="text-[11px] font-semibold uppercase tracking-wide text-[#5B6B82]">Voyage</span>
                                <StatusPill tone="warning">{approvals.voyages?.length ?? 0}</StatusPill>
                            </div>
                            {(approvals.voyages ?? []).slice(0, 3).map((v: any) => (
                                <Link key={v.id} href={v.url} className="mb-1.5 block rounded-lg border border-[#E2E8F0] px-2.5 py-2 text-[11.5px] text-[#0F172A] hover:border-[#1D4E9E]/35">
                                    <span className="block truncate font-medium">{v.code} · {v.route}</span>
                                    <span className="text-[10.5px] text-[#5B6B82]">{v.vessel ?? '-'}</span>
                                </Link>
                            ))}
                            {(approvals.voyages ?? []).length === 0 && <p className="text-[11px] text-[#5B6B82]">Tidak ada voyage menunggu.</p>}
                        </div>
                    </div>
                </Panel>

                <Panel title="Aktivitas Operasional" description="4 terlihat, scroll hingga 8 aktivitas terbaru" className="h-full">
                    <ActivityList items={data.recentActivities ?? []} empty="Belum ada aktivitas." />
                </Panel>
            </div>

            <Panel title="Akses Cepat" description="Shortcut tanggung jawab Kepala Operasional">
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
                    <Shortcut href="/armada" label="Fleet Management" description="Armada & dokumen kapal" icon={Ship} tone="navy" />
                    <Shortcut href="/perjalanan" label="Voyage Management" description="Rencana & status voyage" icon={Anchor} tone="primary" />
                    <Shortcut href="/operasional" label="Operations" description="Posisi, checklist, log" icon={Gauge} tone="success" />
                    <Shortcut href="/inventory" label="Inventory" description="Lihat stok gudang & kapal" icon={Warehouse} tone="warning" />
                    <Shortcut href="/bbm" label="BBM" description="POS, stok & transaksi BBM" icon={Fuel} tone="primary" />
                    <Shortcut href="/dokumen" label="Document Center" description="Dokumen operasional" icon={FileStack} tone="neutral" />
                    <Shortcut href="/laporan" label="Laporan" description="Laporan operasional" icon={AlertTriangle} tone="primary" />
                    <Shortcut href="/analytics" label="Analytics Operasional" description="Analisis armada & BBM" icon={Gauge} tone="navy" />
                </div>
            </Panel>
        </>
    );
}
