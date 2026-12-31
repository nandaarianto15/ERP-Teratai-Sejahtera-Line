import { Link } from '@inertiajs/react';
import {
    Activity,
    BarChart3,
    ClipboardCheck,
    FileStack,
    Landmark,
    ShieldCheck,
    Ship,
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
    SeeAll,
    Shortcut,
    StatCard,
    StatusPill,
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

export default function DirekturDashboard({ data, user }: { data: any; user: any }) {
    const s = data.stats ?? {};
    const approvals = data.approvals ?? { documents: [], voyages: [] };

    return (
        <>
            <DashHero
                eyebrow="Dashboard Direktur"
                title="Ringkasan Eksekutif"
                subtitle="Ringkasan eksekutif perusahaan: fokus utama pada kinerja keuangan, kas & bank, piutang/hutang, dilengkapi persetujuan, armada, voyage, dan SDM."
                icon={ShieldCheck}
                right={
                    <div className="flex flex-wrap items-center gap-2">
                        {data.unread_notifications > 0 && (
                            <Link href="/notifikasi" className="inline-flex items-center gap-1.5 rounded-full border border-[#C3D7F2] bg-[#EEF4FC] px-3 py-1.5 text-xs font-semibold text-[#173F82]">
                                {data.unread_notifications} notifikasi baru
                            </Link>
                        )}
                        <Link href="/keuangan" className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D4E9E] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#173F82]">
                            <Landmark size={14} /> Buka Keuangan
                        </Link>
                        <Link href="/persetujuan" className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs font-semibold text-[#0F172A] transition-colors hover:border-[#1D4E9E]/40">
                            <ClipboardCheck size={14} /> Approvals
                        </Link>
                    </div>
                }
            />

            {/* FOKUS UTAMA: KEUANGAN */}
            <ExecutiveFinanceBlocks data={data} />

            {/* RINGKASAN OPERASIONAL */}
            <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 2xl:grid-cols-6">
                <StatCard label="Voyage Aktif" value={num(s.voyages_active)} sub={`${num(s.voyages_selesai)} voyage selesai`} icon={Ship} tone="navy" href="/perjalanan" />
                <StatCard label="Menunggu Persetujuan" value={num(s.pending_approvals)} sub="Dokumen & voyage internal" icon={ClipboardCheck} tone={s.pending_approvals > 0 ? 'warning' : 'success'} href="/persetujuan" />
                <StatCard label="Dokumen Perlu Perhatian" value={num((s.docs_expiring ?? 0) + (s.docs_expired ?? 0))} sub={`${num(s.docs_expiring)} segera · ${num(s.docs_expired)} kedaluwarsa`} icon={FileStack} tone={(s.docs_expired ?? 0) > 0 ? 'danger' : 'warning'} href="/dokumen" />
                <StatCard label="Kru Onboard" value={num(s.crew_onboard)} sub={`${num(s.cert_expiring)} sertifikat segera habis`} icon={Users} tone="navy" href="/sdm?tab=abk" />
                <StatCard label="Stok Menipis" value={num(s.low_stock)} sub="Item di bawah stok minimum" icon={FileStack} tone={s.low_stock > 0 ? 'warning' : 'success'} href="/inventory?tab=gudang" />
                <StatCard label="Anomali BBM" value={num(s.bbm_anomalies)} sub="Konsumsi tidak normal" icon={Ship} tone={s.bbm_anomalies > 0 ? 'danger' : 'success'} href="/laporan?tab=operasional" />
            </div>

            <div className="mb-5 grid grid-cols-1 gap-4 xl:grid-cols-3">
                <Panel
                    className="h-full xl:col-span-2"
                    title="Antrean Persetujuan"
                    description="Dokumen under review dan voyage internal review yang menunggu keputusan Direktur/Administrator."
                    action={<SeeAll href="/persetujuan" />}
                >
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                        <div>
                            <div className="mb-2 flex items-center justify-between">
                                <h3 className="text-xs font-semibold uppercase tracking-wide text-[#5B6B82]">Dokumen</h3>
                                <StatusPill tone={(approvals.documents?.length ?? 0) > 0 ? 'warning' : 'success'}>{approvals.documents?.length ?? 0} menunggu</StatusPill>
                            </div>
                            {approvals.documents?.length ? (
                                <ul className="max-h-[240px] space-y-2 overflow-y-auto pr-1 [scrollbar-width:thin]">
                                    {approvals.documents.map((d: any) => (
                                        <li key={d.id}>
                                            <Link href={d.url} className="block rounded-xl border border-[#E2E8F0] p-3 transition-colors hover:border-[#1D4E9E]/35 hover:bg-[#F6F9FE]">
                                                <p className="truncate text-[12.5px] font-semibold text-[#0F172A]">{d.name}</p>
                                                <p className="mt-0.5 truncate text-[11px] text-[#5B6B82]">{d.number || 'Tanpa nomor'} · {d.owner || '-'}</p>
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
                                <StatusPill tone={(approvals.voyages?.length ?? 0) > 0 ? 'warning' : 'success'}>{approvals.voyages?.length ?? 0} menunggu</StatusPill>
                            </div>
                            {approvals.voyages?.length ? (
                                <ul className="max-h-[240px] space-y-2 overflow-y-auto pr-1 [scrollbar-width:thin]">
                                    {approvals.voyages.map((v: any) => (
                                        <li key={v.id}>
                                            <Link href={v.url} className="block rounded-xl border border-[#E2E8F0] p-3 transition-colors hover:border-[#1D4E9E]/35 hover:bg-[#F6F9FE]">
                                                <p className="truncate text-[12.5px] font-semibold text-[#0F172A]">{v.code} · {v.route}</p>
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

                <Panel title="Kesiapan Armada" description="Kelengkapan dokumen & status operasional" action={<SeeAll href="/armada" />} className="h-full">
                    <div className="max-h-[340px] space-y-4 overflow-y-auto pr-1 [scrollbar-width:thin]">
                        {(data.vessels ?? []).map((v: any) => (
                            <Link key={v.id} href={`/armada/${v.id}`} className="block rounded-xl border border-[#E2E8F0] p-3 transition-colors hover:border-[#1D4E9E]/35">
                                <div className="flex items-start justify-between gap-2">
                                    <div className="min-w-0">
                                        <p className="truncate text-[13px] font-semibold text-[#0F172A]">{v.name}</p>
                                        <p className="text-[11px] text-[#5B6B82] capitalize">{String(v.type).replace('_', ' ')} · {v.base || '-'}</p>
                                    </div>
                                    <StatusPill tone={v.status === 'aktif' ? 'success' : 'warning'}>{v.status}</StatusPill>
                                </div>
                                <div className="mt-2.5 flex items-center gap-2">
                                    <ProgressBar value={v.doc_percent} tone={v.doc_percent >= 90 ? 'success' : v.doc_percent >= 70 ? 'warning' : 'danger'} />
                                    <span className="w-10 shrink-0 text-right text-[11px] font-semibold tabular-nums text-[#0F172A]">{v.doc_percent}%</span>
                                </div>
                                <p className="mt-1.5 text-[10.5px] text-[#5B6B82]">{v.doc_missing} dokumen belum lengkap</p>
                            </Link>
                        ))}
                        {(data.vessels ?? []).length === 0 && <EmptyLine>Belum ada armada.</EmptyLine>}
                    </div>
                </Panel>
            </div>

            <div className="mb-5 grid grid-cols-1 gap-4 xl:grid-cols-3">
                <Panel className="h-full xl:col-span-2" title="Perjalanan Aktif" description="Maksimal 6 voyage terkini" action={<SeeAll href="/perjalanan" />}>
                    {(data.activeVoyages ?? []).length ? (
                        <div className="overflow-x-auto">
                            <table className="w-full min-w-[620px] text-left">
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
                                            <td className="py-2.5 pr-3"><Link href={`/perjalanan/${v.id}`} className="font-mono font-semibold hover:text-[#1D4E9E]">{v.code}</Link></td>
                                            <td className="py-2.5 pr-3"><p className="font-medium">{v.vessel ?? '-'}</p><p className="text-[11px] text-[#5B6B82]">{v.route}</p></td>
                                            <td className="py-2.5 pr-3 text-[#5B6B82]">{shortDate(v.planned_departure)}</td>
                                            <td className="py-2.5 pr-3"><StatusPill tone={TONE_BY_STATUS[v.status] ?? 'neutral'}>{VOYAGE_STATUS_LABELS[v.status] ?? v.status}</StatusPill></td>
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
                        <EmptyLine>Tidak ada perjalanan aktif.</EmptyLine>
                    )}
                </Panel>

                <Panel title="Aktivitas Terbaru" description="4 terlihat, scroll hingga 8 aktivitas terbaru" action={<SeeAll href="/audit" />} className="h-full">
                    <ActivityList items={data.recentActivities ?? []} />
                </Panel>
            </div>

            <Panel title="Akses Cepat" description="Shortcut sesuai tanggung jawab Direktur">
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
                    <Shortcut href="/keuangan" label="Keuangan" description="Kas, piutang, hutang" icon={Landmark} tone="success" />
                    <Shortcut href="/keuangan?tab=invoice" label="Invoice" description="Tagihan & pendapatan" icon={FileStack} tone="primary" />
                    <Shortcut href="/persetujuan" label="Approvals" description="Tinjau dokumen & voyage" icon={ClipboardCheck} tone="primary" />
                    <Shortcut href="/perjalanan" label="Voyage" description="Pantau perjalanan" icon={Ship} tone="navy" />
                    <Shortcut href="/analytics" label="Analytics" description="Analisis lintas modul" icon={BarChart3} tone="navy" />
                    <Shortcut href="/sdm" label="SDM & Payroll" description="Awak, absensi, payroll" icon={Users} tone="warning" />
                    <Shortcut href="/audit" label="Audit & Akun" description="Jejak audit sistem" icon={Activity} tone="neutral" />
                </div>
            </Panel>
        </>
    );
}
