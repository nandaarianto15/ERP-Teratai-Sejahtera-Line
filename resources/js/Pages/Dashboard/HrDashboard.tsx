import { Link } from '@inertiajs/react';
import {
    AlertTriangle,
    CalendarCheck,
    CalendarDays,
    ClipboardList,
    Clock,
    FileStack,
    GraduationCap,
    HeartPulse,
    Users,
    WalletCards,
} from 'lucide-react';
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
    money,
    num,
    shortDate,
} from './shared';

export default function HrDashboard({ data, user }: { data: any; user: any }) {
    const s = data.stats ?? {};
    const att = data.attendance ?? {};
    const payroll = data.payroll ?? {};

    return (
        <>
            <DashHero
                eyebrow="Dashboard HR"
                title="Ringkasan SDM & Payroll"
                subtitle="Pantau kehadiran, cuti, sertifikat awak, dan siklus payroll. Kelola data ABK, karyawan kantor, training, serta Hours of Rest dari satu tempat."
                icon={Users}
                accent="#0A9ADB"
                right={
                    <div className="flex flex-wrap gap-2">
                        <Link href="/sdm" className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D4E9E] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#173F82]">
                            <Users size={14} /> Buka SDM
                        </Link>
                        <Link href="/absensi" className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs font-semibold text-[#0F172A] transition-colors hover:border-[#1D4E9E]/40">
                            <CalendarCheck size={14} /> Absensi
                        </Link>
                    </div>
                }
            />

            <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-4">
                <StatCard label="ABK Aktif" value={num(s.crew_active)} sub={`${num(s.crew_onboard)} sedang onboard`} icon={Users} tone="navy" href="/sdm?tab=abk" />
                <StatCard label="Karyawan Kantor" value={num(s.employees_active)} sub={`${num(s.total_people)} total pekerja aktif`} icon={ClipboardList} tone="neutral" href="/sdm?tab=karyawan" />
                <StatCard label="Hadir (Absensi Terakhir)" value={num(s.attendance_present)} sub={att.date ? `Tanggal ${shortDate(att.date)}` : 'Belum ada data absensi'} icon={CalendarCheck} tone="success" href="/absensi" />
                <StatCard label="Cuti Menunggu" value={num(s.leave_pending)} sub="Perlu persetujuan" icon={CalendarDays} tone={s.leave_pending > 0 ? 'warning' : 'success'} href="/sdm?tab=cuti" />
                <StatCard label="Sertifikat Segera Habis" value={num(s.cert_expiring)} sub="Kedaluwarsa ≤ 30 hari" icon={AlertTriangle} tone={s.cert_expiring > 0 ? 'danger' : 'success'} href="/sdm?tab=abk" />
                <StatCard label="Payroll Belum Dibayar" value={num(s.payroll_unpaid)} sub={payroll.year_month ? `Periode ${payroll.year_month}` : 'Belum ada periode'} icon={WalletCards} tone={s.payroll_unpaid > 0 ? 'warning' : 'success'} href="/payroll" />
                <StatCard label="Program Training" value={num(s.trainings_total)} sub="Total pelatihan tercatat" icon={GraduationCap} tone="navy" href="/sdm?tab=training" />
                <StatCard label="Kepatuhan Hours of Rest" value={s.hor_compliance === null || s.hor_compliance === undefined ? '-' : `${s.hor_compliance}%`} sub={`${num(s.hor_logs_7d)} log 7 hari terakhir`} icon={Clock} tone={(s.hor_compliance ?? 100) >= 90 ? 'success' : 'warning'} href="/sdm?tab=hor" />
            </div>

            <div className="mb-5 grid grid-cols-1 gap-4 xl:grid-cols-3">
                <Panel title="Kehadiran Terakhir" description={att.date ? `Rekap absensi tanggal ${shortDate(att.date)}` : 'Belum ada data absensi'} action={<SeeAll href="/absensi" />}>
                    <div className="space-y-3">
                        <div className="flex items-end justify-between">
                            <div>
                                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#5B6B82]">Total Tercatat</p>
                                <p className="mt-1 text-3xl font-semibold tabular-nums text-[#0F172A]">{num(att.total)}</p>
                            </div>
                            <StatusPill tone="success">{att.total > 0 ? `${Math.round(((att.hadir ?? 0) / att.total) * 100)}% hadir` : 'Belum ada data'}</StatusPill>
                        </div>
                        <div className="space-y-2">
                            <div className="flex items-center gap-3">
                                <span className="w-20 text-[11.5px] text-[#5B6B82]">Hadir</span>
                                <ProgressBar value={att.total ? (att.hadir / att.total) * 100 : 0} tone="success" />
                                <span className="w-8 text-right text-[11.5px] font-semibold tabular-nums text-[#0F172A]">{num(att.hadir)}</span>
                            </div>
                            <div className="flex items-center gap-3">
                                <span className="w-20 text-[11.5px] text-[#5B6B82]">Izin/Sakit/Cuti</span>
                                <ProgressBar value={att.total ? (att.izin / att.total) * 100 : 0} tone="warning" />
                                <span className="w-8 text-right text-[11.5px] font-semibold tabular-nums text-[#0F172A]">{num(att.izin)}</span>
                            </div>
                            <div className="flex items-center gap-3">
                                <span className="w-20 text-[11.5px] text-[#5B6B82]">Lainnya</span>
                                <ProgressBar value={att.total ? (att.lainnya / att.total) * 100 : 0} tone="danger" />
                                <span className="w-8 text-right text-[11.5px] font-semibold tabular-nums text-[#0F172A]">{num(att.lainnya)}</span>
                            </div>
                        </div>
                    </div>
                </Panel>

                <Panel title="Payroll Periode Terakhir" description={payroll.year_month ? `Periode ${payroll.year_month}` : 'Belum ada periode payroll'} action={<SeeAll href="/payroll" />}>
                    <div className="grid grid-cols-2 gap-3">
                        <div className="rounded-xl bg-[#F8FAFC] p-3">
                            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#5B6B82]">Total Bruto</p>
                            <p className="mt-1 text-lg font-semibold tabular-nums text-[#0F172A]">{compactMoney(payroll.total_bruto)}</p>
                        </div>
                        <div className="rounded-xl bg-[#F8FAFC] p-3">
                            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#5B6B82]">Total Neto</p>
                            <p className="mt-1 text-lg font-semibold tabular-nums text-[#15803D]">{compactMoney(payroll.total_net)}</p>
                        </div>
                        <div className="rounded-xl border border-[#E2E8F0] p-3">
                            <p className="text-[10.5px] text-[#5B6B82]">Jumlah Slip</p>
                            <p className="mt-1 text-base font-semibold tabular-nums text-[#0F172A]">{num(payroll.entries)}</p>
                        </div>
                        <div className="rounded-xl border border-[#E2E8F0] p-3">
                            <p className="text-[10.5px] text-[#5B6B82]">Sudah Dibayar</p>
                            <p className="mt-1 text-base font-semibold tabular-nums text-[#0F172A]">{num(payroll.paid)} / {num(payroll.entries)}</p>
                        </div>
                    </div>
                    <p className="mt-3 text-[11px] text-[#5B6B82]">Status periode: <span className="font-semibold uppercase text-[#0F172A]">{payroll.status ?? '-'}</span></p>
                </Panel>

                <Panel title="Sertifikat Mendekati Kedaluwarsa" description="Urut berdasarkan tanggal kedaluwarsa" action={<SeeAll href="/sdm?tab=abk" />}>
                    {(data.certificates ?? []).length ? (
                        <ul className="divide-y divide-[#EEF2F7]">
                            {data.certificates.map((c: any) => {
                                const expired = (c.days_left ?? 0) < 0;
                                return (
                                    <li key={c.id} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                                        <div className="min-w-0">
                                            <p className="truncate text-[12.5px] font-semibold text-[#0F172A]">{c.crew_name}</p>
                                            <p className="truncate text-[11px] text-[#5B6B82]">{String(c.cert_type).replace(/_/g, ' ')} · {shortDate(c.expiry_date)}</p>
                                        </div>
                                        <StatusPill tone={expired ? 'danger' : (c.days_left ?? 99) <= 14 ? 'warning' : 'neutral'}>
                                            {expired ? `Lewat ${Math.abs(c.days_left)} hari` : `${c.days_left} hari lagi`}
                                        </StatusPill>
                                    </li>
                                );
                            })}
                        </ul>
                    ) : (
                        <EmptyLine>Tidak ada sertifikat yang mendekati kedaluwarsa.</EmptyLine>
                    )}
                </Panel>
            </div>

            <div className="mb-5 grid grid-cols-1 gap-4 xl:grid-cols-3">
                <Panel className="xl:col-span-2" title="Pengajuan Cuti & Izin Terbaru" description="Status pengajuan cuti karyawan dan awak" action={<SeeAll href="/sdm?tab=cuti" />}>
                    {(data.leaveRequests ?? []).length ? (
                        <div className="overflow-x-auto">
                            <table className="w-full min-w-[600px] text-left">
                                <thead>
                                    <tr className="border-b border-[#E2E8F0] font-mono text-[10px] uppercase tracking-[0.12em] text-[#5B6B82]">
                                        <th className="py-2 pr-3">Pekerja</th>
                                        <th className="py-2 pr-3">Jenis</th>
                                        <th className="py-2 pr-3">Periode</th>
                                        <th className="py-2 pr-3">Hari</th>
                                        <th className="py-2">Status</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {data.leaveRequests.map((l: any) => (
                                        <tr key={l.id} className="border-b border-[#EEF2F7] text-[12px] text-[#0F172A]">
                                            <td className="py-2.5 pr-3 font-medium">{l.employee_name}</td>
                                            <td className="py-2.5 pr-3 text-[#5B6B82]">{l.type}</td>
                                            <td className="py-2.5 pr-3 text-[#5B6B82]">{shortDate(l.from_date)} – {shortDate(l.to_date)}</td>
                                            <td className="py-2.5 pr-3 tabular-nums">{l.days}</td>
                                            <td className="py-2.5">
                                                <StatusPill tone={l.status === 'Disetujui' ? 'success' : l.status === 'Ditolak' ? 'danger' : 'warning'}>{l.status}</StatusPill>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    ) : (
                        <EmptyLine>Belum ada pengajuan cuti.</EmptyLine>
                    )}
                </Panel>

                <Panel title="Aktivitas SDM Terbaru" description="4 terlihat, scroll hingga 8 aktivitas terbaru">
                    <ActivityList items={data.recentActivities ?? []} empty="Belum ada aktivitas SDM." />
                </Panel>
            </div>

            <Panel title="Akses Cepat" description="Shortcut tanggung jawab HR">
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
                    <Shortcut href="/sdm?tab=abk" label="ABK / Awak Kapal" description="Data awak & sertifikat" icon={Users} tone="primary" />
                    <Shortcut href="/sdm?tab=karyawan" label="Karyawan Kantor" description="Data kepegawaian" icon={ClipboardList} tone="navy" />
                    <Shortcut href="/sdm?tab=cuti" label="Cuti & Izin" description="Persetujuan cuti" icon={CalendarDays} tone="warning" />
                    <Shortcut href="/absensi" label="Absensi" description="Rekap & mesin absensi" icon={CalendarCheck} tone="success" />
                    <Shortcut href="/payroll" label="Payroll" description="Hitung & bayar gaji" icon={WalletCards} tone="primary" />
                    <Shortcut href="/sdm?tab=hor" label="Hours of Rest" description="Kepatuhan MLC 2006" icon={Clock} tone="neutral" />
                    <Shortcut href="/sdm?tab=training" label="Training" description="Pelatihan pekerja" icon={GraduationCap} tone="navy" />
                    <Shortcut href="/dokumen" label="Dokumen" description="Arsip kepegawaian" icon={FileStack} tone="neutral" />
                    <Shortcut href="/analytics" label="Analytics SDM" description="Analisis SDM & payroll" icon={HeartPulse} tone="primary" />
                    <Shortcut href="/laporan" label="Laporan" description="Laporan dokumen & SDM" icon={ClipboardList} tone="success" />
                </div>
            </Panel>
        </>
    );
}
