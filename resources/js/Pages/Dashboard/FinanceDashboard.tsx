import { Link } from '@inertiajs/react';
import {
    AlertTriangle,
    ArrowDownRight,
    ArrowUpRight,
    Banknote,
    BookOpen,
    Calculator,
    FileText,
    Landmark,
    Receipt,
    TrendingDown,
    TrendingUp,
    Wallet,
} from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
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

function AgingBars({ title, aging, tone }: { title: string; aging: any; tone: 'primary' | 'warning' }) {
    const b = aging?.buckets ?? {};
    const total = Number(aging?.total ?? 0) || 1;
    const rows = [
        { key: 'current', label: 'Belum jatuh tempo', value: b.current ?? 0 },
        { key: 'd1_30', label: 'Terlambat 1–30 hari', value: b.d1_30 ?? 0 },
        { key: 'd31_60', label: 'Terlambat 31–60 hari', value: b.d31_60 ?? 0 },
        { key: 'd60_plus', label: 'Terlambat > 60 hari', value: b.d60_plus ?? 0 },
    ];
    return (
        <div>
            <div className="mb-2 flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-[#5B6B82]">{title}</h3>
                <StatusPill tone={(aging?.overdue ?? 0) > 0 ? 'danger' : 'success'}>{num(aging?.overdue)} overdue</StatusPill>
            </div>
            <div className="space-y-2">
                {rows.map((r) => (
                    <div key={r.key} className="flex items-center gap-2">
                        <span className="w-36 shrink-0 text-[11px] text-[#5B6B82]">{r.label}</span>
                        <ProgressBar value={(Number(r.value) / total) * 100} tone={r.key === 'current' ? 'success' : r.key === 'd1_30' ? 'warning' : 'danger'} />
                        <span className="w-24 shrink-0 text-right text-[11px] font-semibold tabular-nums text-[#0F172A]">{compactMoney(r.value)}</span>
                    </div>
                ))}
            </div>
        </div>
    );
}

export default function FinanceDashboard({ data, user }: { data: any; user: any }) {
    const s = data.stats ?? {};
    const series = data.series ?? [];

    return (
        <>
            <DashHero
                eyebrow="Dashboard Finance"
                title="Ringkasan Keuangan"
                subtitle="Pantau saldo kas & bank, piutang, hutang, arus kas, aging, serta kinerja pendapatan dan biaya perusahaan."
                icon={Landmark}
                accent="#15803D"
                right={
                    <div className="flex flex-wrap gap-2">
                        <Link href="/keuangan?tab=invoice" className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D4E9E] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#173F82]">
                            <FileText size={14} /> Invoice
                        </Link>
                        <Link href="/keuangan?tab=kas" className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs font-semibold text-[#0F172A] transition-colors hover:border-[#1D4E9E]/40">
                            <Wallet size={14} /> Kas & Bank
                        </Link>
                    </div>
                }
            />

            <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 2xl:grid-cols-6">
                <StatCard label="Kas & Bank" value={compactMoney(s.cash_total)} sub={`Kas ${compactMoney(s.kas_total)} · Bank ${compactMoney(s.bank_total)}`} icon={Landmark} tone="success" href="/keuangan?tab=kas" />
                <StatCard label="Piutang (AR)" value={compactMoney(s.receivables)} sub={`${num(s.invoices_unpaid)} invoice · ${num(s.overdue_invoices)} overdue`} icon={TrendingUp} tone="primary" href="/keuangan?tab=piutang" />
                <StatCard label="Hutang (AP)" value={compactMoney(s.payables)} sub={`${num(s.bills_unpaid)} tagihan · ${num(s.overdue_bills)} overdue`} icon={TrendingDown} tone="warning" href="/keuangan?tab=hutang" />
                <StatCard label="Pendapatan Bulan Ini" value={compactMoney(s.revenue_month)} sub={`YTD ${compactMoney(s.revenue_ytd)}`} icon={ArrowUpRight} tone="primary" href="/keuangan?tab=invoice" />
                <StatCard label="Biaya Bulan Ini" value={compactMoney(s.cost_month)} sub={`YTD ${compactMoney(s.cost_ytd)}`} icon={ArrowDownRight} tone="navy" href="/keuangan?tab=hutang" />
                <StatCard label="Laba Bulan Ini" value={compactMoney(s.profit_month)} sub={`Margin ${s.revenue_month > 0 ? Math.round((s.profit_month / s.revenue_month) * 100) : 0}%`} icon={Banknote} tone={(s.profit_month ?? 0) >= 0 ? 'success' : 'danger'} href="/keuangan?tab=lr" />
            </div>

            <div className="mb-5 grid grid-cols-1 gap-4 xl:grid-cols-3">
                <Panel className="xl:col-span-2" title="Arus Kas & Profitabilitas" description="Enam bulan terakhir" action={<SeeAll href="/analytics" />}>
                    <div className="h-64 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={series} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                                <CartesianGrid strokeDasharray="3 3" stroke="#EEF2F7" vertical={false} />
                                <XAxis dataKey="bulan" tick={{ fontSize: 11, fill: '#5B6B82' }} axisLine={false} tickLine={false} />
                                <YAxis tickFormatter={(v) => compactMoney(v).replace('Rp ', '')} tick={{ fontSize: 10, fill: '#5B6B82' }} axisLine={false} tickLine={false} width={54} />
                                <Tooltip formatter={(v: any, name: any) => [money(Number(v)), name === 'pendapatan' ? 'Pendapatan' : name === 'biaya' ? 'Biaya' : 'Laba']} labelStyle={{ color: '#0F172A' }} />
                                <Legend formatter={(v) => (v === 'pendapatan' ? 'Pendapatan' : v === 'biaya' ? 'Biaya' : 'Laba')} wrapperStyle={{ fontSize: 11 }} />
                                <Bar dataKey="pendapatan" fill="#1D4E9E" radius={[4, 4, 0, 0]} maxBarSize={22} />
                                <Bar dataKey="biaya" fill="#0B223D" radius={[4, 4, 0, 0]} maxBarSize={22} />
                                <Bar dataKey="laba" fill="#15803D" radius={[4, 4, 0, 0]} maxBarSize={22} />
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                    <div className="mt-3 grid grid-cols-3 gap-3">
                        <div className="rounded-xl border border-[#E2E8F0] p-3">
                            <p className="text-[10.5px] text-[#5B6B82]">Kas Masuk 30 Hari</p>
                            <p className="mt-1 text-sm font-semibold tabular-nums text-[#15803D]">{compactMoney(s.cash_in_30)}</p>
                        </div>
                        <div className="rounded-xl border border-[#E2E8F0] p-3">
                            <p className="text-[10.5px] text-[#5B6B82]">Kas Keluar 30 Hari</p>
                            <p className="mt-1 text-sm font-semibold tabular-nums text-[#1D4E9E]">{compactMoney(s.cash_out_30)}</p>
                        </div>
                        <div className="rounded-xl border border-[#E2E8F0] p-3">
                            <p className="text-[10.5px] text-[#5B6B82]">Arus Kas Neto 30 Hari</p>
                            <p className={`mt-1 text-sm font-semibold tabular-nums ${(s.net_cash_30 ?? 0) >= 0 ? 'text-[#15803D]' : 'text-[#1D4E9E]'}`}>{compactMoney(s.net_cash_30)}</p>
                        </div>
                    </div>
                </Panel>

                <Panel title="Rekening Kas & Bank" description="Saldo aktual per rekening" action={<SeeAll href="/keuangan?tab=kas" />}>
                    <div className="space-y-2.5">
                        {(data.cashAccounts ?? []).map((c: any) => (
                            <div key={c.id} className="flex items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] p-3">
                                <div className="flex min-w-0 items-center gap-2.5">
                                    <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${c.type === 'bank' ? 'bg-[#0B223D]/10 text-[#0B223D]' : 'bg-[#15803D]/10 text-[#15803D]'}`}>
                                        {c.type === 'bank' ? <Landmark size={16} /> : <Wallet size={16} />}
                                    </span>
                                    <div className="min-w-0">
                                        <p className="truncate text-[12.5px] font-semibold text-[#0F172A]">{c.name}</p>
                                        <p className="truncate font-mono text-[10.5px] text-[#5B6B82]">{c.account_number || (c.type === 'bank' ? 'Bank' : 'Kas tunai')}</p>
                                    </div>
                                </div>
                                <span className="shrink-0 text-[12.5px] font-semibold tabular-nums text-[#0F172A]">{compactMoney(c.balance)}</span>
                            </div>
                        ))}
                        {(data.cashAccounts ?? []).length === 0 && <EmptyLine>Belum ada rekening kas/bank.</EmptyLine>}
                    </div>
                    <div className="mt-4 rounded-xl bg-[#F8FAFC] p-3">
                        <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#5B6B82]">Total Saldo</p>
                        <p className="mt-1 text-2xl font-semibold tabular-nums text-[#0F172A]">{money(s.cash_total)}</p>
                    </div>
                </Panel>
            </div>

            <div className="mb-5 grid grid-cols-1 gap-4 xl:grid-cols-2">
                <Panel title="Aging Piutang (AR)" description={`Total ${compactMoney(data.arAging?.total)} dari ${num(data.arAging?.count)} invoice`}>
                    <AgingBars title="Piutang" aging={data.arAging} tone="primary" />
                </Panel>
                <Panel title="Aging Hutang (AP)" description={`Total ${compactMoney(data.apAging?.total)} dari ${num(data.apAging?.count)} tagihan`}>
                    <AgingBars title="Hutang" aging={data.apAging} tone="warning" />
                </Panel>
            </div>

            <div className="mb-5 grid grid-cols-1 gap-4 xl:grid-cols-3">
                <Panel title="Piutang Terbesar" description="Invoice belum lunas" action={<SeeAll href="/keuangan?tab=piutang" />}>
                    <RingkasList
                        empty="Tidak ada piutang."
                        items={(data.topReceivables ?? []).map((r: any) => ({
                            key: r.id,
                            label: r.number,
                            sub: `${r.party} · ${shortDate(r.due_date)}${r.days_left !== null && r.days_left < 0 ? ' · terlambat' : ''}`,
                            value: compactMoney(r.remaining),
                            tone: r.days_left !== null && r.days_left < 0 ? 'danger' : 'primary',
                            href: '/keuangan?tab=piutang',
                        }))}
                    />
                </Panel>
                <Panel title="Hutang Terbesar" description="Tagihan belum lunas" action={<SeeAll href="/keuangan?tab=hutang" />}>
                    <RingkasList
                        empty="Tidak ada hutang."
                        items={(data.topPayables ?? []).map((r: any) => ({
                            key: r.id,
                            label: r.number,
                            sub: `${r.party} · ${shortDate(r.due_date)}${r.days_left !== null && r.days_left < 0 ? ' · terlambat' : ''}`,
                            value: compactMoney(r.remaining),
                            tone: r.days_left !== null && r.days_left < 0 ? 'danger' : 'warning',
                            href: '/keuangan?tab=hutang',
                        }))}
                    />
                </Panel>
                <Panel title="Invoice Terbaru" description="Lima invoice terakhir" action={<SeeAll href="/keuangan?tab=invoice" />}>
                    <RingkasList
                        empty="Belum ada invoice."
                        items={(data.recentInvoices ?? []).map((i: any) => ({
                            key: i.id,
                            label: i.number,
                            sub: `${i.party} · ${shortDate(i.issue_date)}`,
                            value: compactMoney(i.total),
                            tone: i.status === 'paid' ? 'success' : i.status === 'partial' ? 'warning' : 'neutral',
                            href: '/keuangan?tab=invoice',
                        }))}
                    />
                </Panel>
            </div>

            <div className="mb-5">
                <Panel title="Aktivitas Keuangan Terbaru" description="4 terlihat, scroll hingga 8 aktivitas terbaru">
                    <ActivityList items={data.recentActivities ?? []} empty="Belum ada aktivitas keuangan." />
                </Panel>
            </div>

            <Panel title="Akses Cepat" description="Shortcut tanggung jawab Finance">
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
                    <Shortcut href="/keuangan?tab=invoice" label="Invoice" description="Buat & kelola invoice" icon={FileText} tone="primary" />
                    <Shortcut href="/keuangan?tab=piutang" label="Piutang (AR)" description="Tagihan pelanggan" icon={TrendingUp} tone="primary" />
                    <Shortcut href="/keuangan?tab=hutang" label="Hutang (AP)" description="Tagihan supplier" icon={Receipt} tone="warning" />
                    <Shortcut href="/keuangan?tab=kas" label="Kas & Bank" description="Saldo & mutasi kas" icon={Landmark} tone="success" />
                    <Shortcut href="/keuangan?tab=jurnal" label="Jurnal & Buku Besar" description="Akuntansi double-entry" icon={BookOpen} tone="navy" />
                    <Shortcut href="/keuangan?tab=tutup_buku" label="Tutup Buku" description="Penutupan periode" icon={Calculator} tone="neutral" />
                    <Shortcut href="/keuangan?tab=lr" label="Laba Rugi" description="Laporan laba rugi" icon={TrendingDown} tone="success" />
                    <Shortcut href="/analytics" label="Analytics Keuangan" description="Analisis keuangan" icon={TrendingUp} tone="navy" />
                    <Shortcut href="/laporan?tab=ekspor" label="Ekspor Laporan" description="Rekap nota & outstanding" icon={AlertTriangle} tone="warning" />
                </div>
            </Panel>
        </>
    );
}
