import { Table } from 'antd';
import { Area, Bar, BarChart, CartesianGrid, Cell, ComposedChart, Legend, Line, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AXIS_TICK, ChartBox, ChartCard, EmptyBox, MiniStat, PIE_COLORS, Panel, TOOLTIP_STYLE, VIZ, compactRp, isEmptySeries, num, pct, rp, sumOf, type Row } from './shared';

function statusPie(rows: Row[], labelKey = 'label'): Array<{ name: string; value: number }> {
    return (rows ?? []).map((r) => ({ name: String(r[labelKey] ?? r.status ?? '-'), value: Number(r.total ?? r.count ?? 0) }));
}

export default function FinanceTab({ data }: { data: Record<string, any> }) {
    const finance = data.finance ?? {};
    const summary = finance.summary ?? {};
    const monthly: Row[] = finance.monthly ?? [];
    const invoicePie = statusPie(finance.invoice_status ?? []);
    const billPie = statusPie(finance.bill_status ?? []);
    const cashAccounts: Row[] = finance.cash_accounts ?? [];
    const ar = finance.aging_ar ?? {};
    const ap = finance.aging_ap ?? {};
    const topCustomers: Row[] = finance.top_customers ?? [];
    const topSuppliers: Row[] = finance.top_suppliers ?? [];
    const budgets: Row[] = finance.budgets ?? [];
    const assets = finance.assets ?? {};
    const assetCategories: Row[] = assets.by_category ?? [];
    const tax = finance.tax ?? {};

    const agingData = [
        { label: 'Belum JT', AR: Number(ar.current ?? 0), AP: Number(ap.current ?? 0) },
        { label: '1-30 Hari', AR: Number(ar.d1_30 ?? 0), AP: Number(ap.d1_30 ?? 0) },
        { label: '31-60 Hari', AR: Number(ar.d31_60 ?? 0), AP: Number(ap.d31_60 ?? 0) },
        { label: '> 60 Hari', AR: Number(ar.d60_plus ?? 0), AP: Number(ap.d60_plus ?? 0) },
    ];
    const budgetChart = budgets.map((b) => ({ name: b.name ?? b.period ?? '-', Anggaran: Number(b.budget ?? 0), Realisasi: Number(b.real ?? 0) }));
    const assetChart = assetCategories.map((a) => ({ name: a.label ?? a.category ?? 'Tanpa Kategori', value: Number(a.book_value ?? 0), cost: Number(a.cost ?? 0) }));

    return (
        <div className="space-y-5">
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-8">
                <MiniStat label="Pendapatan" value={rp(summary.revenue)} />
                <MiniStat label="Biaya" value={rp(summary.cost)} />
                <MiniStat label="Laba" value={rp(summary.profit)} tone={Number(summary.profit ?? 0) >= 0 ? 'success' : 'danger'} />
                <MiniStat label="Margin" value={summary.margin !== null && summary.margin !== undefined ? pct(summary.margin) : '-'} />
                <MiniStat label="Piutang" value={rp(summary.receivables)} tone={Number(summary.receivables ?? 0) > 0 ? 'warning' : undefined} />
                <MiniStat label="Hutang" value={rp(summary.payables)} tone={Number(summary.payables ?? 0) > 0 ? 'warning' : undefined} />
                <MiniStat label="Kas Masuk" value={rp(summary.cash_in)} />
                <MiniStat label="Kas Keluar" value={rp(summary.cash_out)} />
            </div>

            <ChartCard title="Tren Pendapatan, Biaya, dan Laba" hint="Nilai invoice dan bill berdasarkan tanggal terbit per bulan">
                <ChartBox height={320} empty={isEmptySeries(monthly, ['revenue', 'cost'])}>
                    <ResponsiveContainer width="100%" height="100%">
                        <ComposedChart data={monthly} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#E3E8F0" />
                            <XAxis dataKey="label" tick={AXIS_TICK} interval="preserveStartEnd" />
                            <YAxis tick={AXIS_TICK} tickFormatter={compactRp} width={72} />
                            <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(value: any, name: any) => [rp(value), String(name)]} />
                            <Legend wrapperStyle={{ fontSize: 12 }} />
                            <Bar dataKey="revenue" name="Pendapatan" fill={VIZ.primary} radius={[4, 4, 0, 0]} maxBarSize={36} />
                            <Bar dataKey="cost" name="Biaya" fill={VIZ.navy} radius={[4, 4, 0, 0]} maxBarSize={36} />
                            <Line type="monotone" dataKey="profit" name="Laba" stroke={VIZ.green} strokeWidth={2.5} dot={{ r: 3 }} />
                        </ComposedChart>
                    </ResponsiveContainer>
                </ChartBox>
            </ChartCard>

            <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
                <ChartCard title="Status Pembayaran Invoice" hint="Status pelunasan invoice: Draft, Belum Dibayar, Dibayar Sebagian, atau Lunas.">
                    {sumOf(invoicePie, 'value') <= 0 ? (
                        <EmptyBox text="Belum ada invoice pada periode ini." />
                    ) : (
                        <ChartBox height={270}>
                            <ResponsiveContainer width="100%" height="100%">
                                <PieChart>
                                    <Pie data={invoicePie} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={52} outerRadius={84} paddingAngle={2}>
                                        {invoicePie.map((_, index) => <Cell key={index} fill={PIE_COLORS[index % PIE_COLORS.length]} />)}
                                    </Pie>
                                    <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(value: any, name: any) => [rp(value), String(name)]} />
                                    <Legend wrapperStyle={{ fontSize: 11 }} />
                                </PieChart>
                            </ResponsiveContainer>
                        </ChartBox>
                    )}
                </ChartCard>

                <ChartCard title="Status Pembayaran Bill" hint="Status pelunasan tagihan supplier (bill): Belum Dibayar, Dibayar Sebagian, atau Lunas.">
                    {sumOf(billPie, 'value') <= 0 ? (
                        <EmptyBox text="Belum ada bill pada periode ini." />
                    ) : (
                        <ChartBox height={270}>
                            <ResponsiveContainer width="100%" height="100%">
                                <PieChart>
                                    <Pie data={billPie} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={52} outerRadius={84} paddingAngle={2}>
                                        {billPie.map((_, index) => <Cell key={index} fill={[VIZ.navy, VIZ.amber, VIZ.primary, VIZ.slate][index % 4]} />)}
                                    </Pie>
                                    <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(value: any, name: any) => [rp(value), String(name)]} />
                                    <Legend wrapperStyle={{ fontSize: 11 }} />
                                </PieChart>
                            </ResponsiveContainer>
                        </ChartBox>
                    )}
                </ChartCard>

                <Panel>
                    <h3 className="text-[13px] font-semibold uppercase tracking-[0.06em] text-[#111827]">Saldo Kas & Bank</h3>
                    <p className="mt-0.5 text-[11px] text-[#5B6474]">Total saldo tercatat: {summary.cash_balance === null || summary.cash_balance === undefined ? 'Terbatas' : rp(summary.cash_balance)}</p>
                    <div className="mt-4 space-y-2">
                        {cashAccounts.length === 0 ? (
                            <p className="text-xs text-[#5B6474]">Belum ada akun kas atau bank.</p>
                        ) : (
                            cashAccounts.map((account) => (
                                <div key={account.name} className="flex items-center justify-between gap-3 rounded-xl border border-[#E3E8F0] bg-[#F8FAFC] px-3 py-2.5">
                                    <div className="min-w-0">
                                        <p className="truncate text-sm font-medium text-[#111827]">{account.name}</p>
                                        <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#5B6474]">{account.type ?? '-'}</p>
                                    </div>
                                    <p className="shrink-0 text-sm font-semibold tabular-nums text-[#00205B]">
                                        {account.balance === null || account.balance === undefined ? 'Terbatas' : rp(account.balance)}
                                    </p>
                                </div>
                            ))
                        )}
                    </div>
                </Panel>
            </div>

            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                <ChartCard title="Arus Kas Bulanan" hint="Kas masuk, kas keluar, dan arus kas bersih dari transaksi kas">
                    <ChartBox height={290} empty={isEmptySeries(monthly, ['cash_in', 'cash_out'])}>
                        <ResponsiveContainer width="100%" height="100%">
                            <ComposedChart data={monthly} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                                <defs>
                                    <linearGradient id="cashInGrad" x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="0%" stopColor={VIZ.green} stopOpacity={0.25} />
                                        <stop offset="100%" stopColor={VIZ.green} stopOpacity={0.02} />
                                    </linearGradient>
                                    <linearGradient id="cashOutGrad" x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="0%" stopColor={VIZ.primary} stopOpacity={0.25} />
                                        <stop offset="100%" stopColor={VIZ.primary} stopOpacity={0.02} />
                                    </linearGradient>
                                </defs>
                                <CartesianGrid strokeDasharray="3 3" stroke="#E3E8F0" />
                                <XAxis dataKey="label" tick={AXIS_TICK} interval="preserveStartEnd" />
                                <YAxis tick={AXIS_TICK} tickFormatter={compactRp} width={72} />
                                <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(value: any, name: any) => [rp(value), String(name)]} />
                                <Legend wrapperStyle={{ fontSize: 12 }} />
                                <Area type="monotone" dataKey="cash_in" name="Kas Masuk" stroke={VIZ.green} strokeWidth={2} fill="url(#cashInGrad)" />
                                <Area type="monotone" dataKey="cash_out" name="Kas Keluar" stroke={VIZ.primary} strokeWidth={2} fill="url(#cashOutGrad)" />
                                <Line type="monotone" dataKey="net_cash" name="Arus Kas Bersih" stroke={VIZ.navy} strokeWidth={2.5} dot={{ r: 2.5 }} />
                            </ComposedChart>
                        </ResponsiveContainer>
                    </ChartBox>
                </ChartCard>

                <ChartCard title="Umur Piutang dan Hutang" hint="Perbandingan nilai piutang (AR) dan hutang (AP) berdasarkan umur jatuh tempo">
                    <ChartBox height={290} empty={isEmptySeries(agingData, ['AR', 'AP'])}>
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={agingData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                                <CartesianGrid strokeDasharray="3 3" stroke="#E3E8F0" />
                                <XAxis dataKey="label" tick={AXIS_TICK} />
                                <YAxis tick={AXIS_TICK} tickFormatter={compactRp} width={72} />
                                <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(value: any, name: any) => [rp(value), String(name)]} />
                                <Legend wrapperStyle={{ fontSize: 12 }} />
                                <Bar dataKey="AR" name="Piutang" fill={VIZ.navy} radius={[4, 4, 0, 0]} maxBarSize={38} />
                                <Bar dataKey="AP" name="Hutang" fill={VIZ.primary} radius={[4, 4, 0, 0]} maxBarSize={38} />
                            </BarChart>
                        </ResponsiveContainer>
                    </ChartBox>
                </ChartCard>
            </div>

            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                <ChartCard title="Customer Teratas" hint="Berdasarkan total nilai invoice pada periode ini">
                    <ChartBox height={310} empty={isEmptySeries(topCustomers, ['total'])}>
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={topCustomers} layout="vertical" margin={{ top: 5, right: 20, left: 12, bottom: 0 }}>
                                <CartesianGrid strokeDasharray="3 3" stroke="#E3E8F0" />
                                <XAxis type="number" tick={AXIS_TICK} tickFormatter={compactRp} />
                                <YAxis type="category" dataKey="name" tick={AXIS_TICK} width={128} />
                                <Tooltip
                                    contentStyle={TOOLTIP_STYLE}
                                    formatter={(value: any, name: any) => [rp(value), String(name)]}
                                />
                                <Legend wrapperStyle={{ fontSize: 12 }} />
                                <Bar dataKey="total" name="Total Invoice" fill={VIZ.primary} radius={[0, 4, 4, 0]} maxBarSize={22} />
                                <Bar dataKey="outstanding" name="Outstanding" fill={VIZ.amber} radius={[0, 4, 4, 0]} maxBarSize={22} />
                            </BarChart>
                        </ResponsiveContainer>
                    </ChartBox>
                </ChartCard>

                <ChartCard title="Supplier Teratas" hint="Berdasarkan total nilai bill pada periode ini">
                    <ChartBox height={310} empty={isEmptySeries(topSuppliers, ['total'])}>
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={topSuppliers} layout="vertical" margin={{ top: 5, right: 20, left: 12, bottom: 0 }}>
                                <CartesianGrid strokeDasharray="3 3" stroke="#E3E8F0" />
                                <XAxis type="number" tick={AXIS_TICK} tickFormatter={compactRp} />
                                <YAxis type="category" dataKey="name" tick={AXIS_TICK} width={128} />
                                <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(value: any, name: any) => [rp(value), String(name)]} />
                                <Legend wrapperStyle={{ fontSize: 12 }} />
                                <Bar dataKey="total" name="Total Bill" fill={VIZ.navy} radius={[0, 4, 4, 0]} maxBarSize={22} />
                                <Bar dataKey="outstanding" name="Outstanding" fill={VIZ.amber} radius={[0, 4, 4, 0]} maxBarSize={22} />
                            </BarChart>
                        </ResponsiveContainer>
                    </ChartBox>
                </ChartCard>
            </div>

            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                <ChartCard title="Realisasi Anggaran" hint="Perbandingan anggaran dan realisasi jurnal per periode anggaran">
                    <ChartBox height={280} empty={isEmptySeries(budgetChart, ['Anggaran', 'Realisasi'])}>
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={budgetChart} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                                <CartesianGrid strokeDasharray="3 3" stroke="#E3E8F0" />
                                <XAxis dataKey="name" tick={AXIS_TICK} interval="preserveStartEnd" />
                                <YAxis tick={AXIS_TICK} tickFormatter={compactRp} width={72} />
                                <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(value: any, name: any) => [rp(value), String(name)]} />
                                <Legend wrapperStyle={{ fontSize: 12 }} />
                                <Bar dataKey="Anggaran" fill={VIZ.slate} radius={[4, 4, 0, 0]} maxBarSize={34} />
                                <Bar dataKey="Realisasi" fill={VIZ.primary} radius={[4, 4, 0, 0]} maxBarSize={34} />
                            </BarChart>
                        </ResponsiveContainer>
                    </ChartBox>
                    {budgets.length > 0 && (
                        <div className="mt-4 overflow-x-auto">
                            <Table
                                size="small"
                                pagination={false}
                                rowKey={(r: Row) => `${r.period}-${r.name}`}
                                dataSource={budgets}
                                scroll={{ x: 620 }}
                                columns={[
                                    { title: 'Anggaran', dataIndex: 'name', key: 'name', render: (v: string) => <span className="font-medium text-[#111827]">{v}</span> },
                                    { title: 'Periode', dataIndex: 'period', key: 'period', width: 90 },
                                    { title: 'Anggaran', dataIndex: 'budget', key: 'budget', align: 'right' as const, render: (v: number) => rp(v) },
                                    { title: 'Realisasi', dataIndex: 'real', key: 'real', align: 'right' as const, render: (v: number) => rp(v) },
                                    { title: 'Sisa', dataIndex: 'remaining', key: 'remaining', align: 'right' as const, render: (v: number) => <span className={Number(v) < 0 ? 'font-semibold text-[#BA0C2F]' : ''}>{rp(v)}</span> },
                                    {
                                        title: 'Pemakaian', dataIndex: 'usage_pct', key: 'usage_pct', width: 150,
                                        render: (v: number | null) => {
                                            const value = Number(v ?? 0);
                                            const color = value > 100 ? '#BA0C2F' : value >= 80 ? '#B45309' : '#15803D';
                                            return (
                                                <div className="flex items-center gap-2">
                                                    <div className="h-1.5 w-20 overflow-hidden rounded-full bg-[#EEF1F5]">
                                                        <div className="h-full rounded-full" style={{ width: `${Math.min(100, Math.max(0, value))}%`, background: color }} />
                                                    </div>
                                                    <span className="text-xs font-semibold tabular-nums" style={{ color }}>{pct(value)}</span>
                                                </div>
                                            );
                                        },
                                    },
                                ]}
                            />
                        </div>
                    )}
                </ChartCard>

                <div className="space-y-4">
                    <ChartCard title="Pajak" hint="Rekap PPN dan PPh dari invoice, bill, dan payroll">
                        <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
                            <MiniStat label="PPN Keluaran" value={rp(tax.ppn_keluaran)} />
                            <MiniStat label="PPN Masukan" value={rp(tax.ppn_masukan)} />
                            <MiniStat label="PPN Neto" value={rp(tax.ppn_net)} tone={Number(tax.ppn_net ?? 0) >= 0 ? 'success' : 'warning'} />
                            <MiniStat label="PPh 23" value={rp(tax.pph23)} />
                            <MiniStat label="PPh 21" value={rp(tax.pph21)} />
                            <MiniStat label="Total Pajak" value={rp(Number(tax.ppn_keluaran ?? 0) + Number(tax.pph23 ?? 0) + Number(tax.pph21 ?? 0))} />
                        </div>
                    </ChartCard>

                    <ChartCard title="Nilai Buku Aset Tetap" hint={`Total ${num(assets.count ?? 0)} aset dengan nilai perolehan ${rp(assets.cost)}`}>
                        {assetChart.length === 0 ? (
                            <EmptyBox text="Belum ada data aset tetap." />
                        ) : (
                            <ChartBox height={230}>
                                <ResponsiveContainer width="100%" height="100%">
                                    <BarChart data={assetChart} margin={{ top: 5, right: 12, left: 0, bottom: 0 }}>
                                        <CartesianGrid strokeDasharray="3 3" stroke="#E3E8F0" />
                                        <XAxis dataKey="name" tick={AXIS_TICK} />
                                        <YAxis tick={AXIS_TICK} tickFormatter={compactRp} width={72} />
                                        <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(value: any, name: any) => [rp(value), String(name)]} />
                                        <Bar dataKey="value" name="Nilai Buku" fill={VIZ.teal} radius={[4, 4, 0, 0]} maxBarSize={38} />
                                    </BarChart>
                                </ResponsiveContainer>
                            </ChartBox>
                        )}
                    </ChartCard>
                </div>
            </div>
        </div>
    );
}
