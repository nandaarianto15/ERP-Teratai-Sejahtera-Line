import { VOYAGE_STATUS_LABELS } from '@/Constants/navigation';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, ComposedChart, Legend, Line, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AXIS_TICK, ChartBox, ChartCard, EmptyBox, InsightCard, PIE_COLORS, SectionLabel, TOOLTIP_STYLE, VIZ, VOYAGE_STATUS_COLORS, buildVoyageStatusSeries, compactNum, compactRp, isEmptySeries, num, rp, sumOf, type Row } from './shared';

export default function OverviewTab({ data }: { data: Record<string, any> }) {
    const insights: Row[] = data.insights ?? [];
    const finance = data.finance ?? {};
    const operations = data.operations ?? {};
    const hr = data.hr ?? {};
    const inventory = data.inventory ?? {};
    const documents = data.documents ?? {};

    const monthly: Row[] = finance.monthly ?? [];
    const voyageMonthly: Row[] = operations.voyage_monthly ?? [];
    const topRoutes: Row[] = operations.top_routes ?? [];
    const fuelMonthly: Row[] = operations.fuel_monthly ?? [];
    const payrollMonthly: Row[] = hr.payroll_monthly ?? [];
    const attendanceMonthly: Row[] = hr.attendance_monthly ?? [];
    const bbmMonthly: Row[] = inventory.bbm_monthly ?? [];
    const verification: Row[] = documents.verification ?? [];
    const expiryMonthly: Row[] = documents.expiry_monthly ?? [];
    const categories: Row[] = inventory.categories ?? [];
    const billCategories: Row[] = finance.bill_categories ?? [];
    const workforce: Row[] = hr.by_category ?? [];
    const budgets: Row[] = finance.budgets ?? [];

    const voyageSeries = buildVoyageStatusSeries(voyageMonthly, operations.voyage_status ?? []);
    const expenseData = billCategories.map((r) => ({ name: r.label ?? r.category ?? 'Tanpa Kategori', value: Number(r.total ?? 0) }));
    const expenseTotal = sumOf(expenseData, 'value');
    const workforceData = workforce.map((r) => ({ name: r.name ?? '-', value: Number(r.value ?? 0), active: Number(r.active ?? 0) }));
    const inventoryValueData = categories.map((r) => ({ name: r.label ?? r.category ?? 'Tanpa Kategori', value: Number(r.value ?? 0) }));
    const budgetData = budgets.map((b) => ({
        name: b.name ?? b.period ?? '-',
        Anggaran: Number(b.budget ?? 0),
        Realisasi: Number(b.real ?? 0),
    }));
    const agingData = [
        { label: 'Belum JT', AR: Number(finance.aging_ar?.current ?? 0), AP: Number(finance.aging_ap?.current ?? 0) },
        { label: '1-30 Hari', AR: Number(finance.aging_ar?.d1_30 ?? 0), AP: Number(finance.aging_ap?.d1_30 ?? 0) },
        { label: '31-60 Hari', AR: Number(finance.aging_ar?.d31_60 ?? 0), AP: Number(finance.aging_ap?.d31_60 ?? 0) },
        { label: '> 60 Hari', AR: Number(finance.aging_ar?.d60_plus ?? 0), AP: Number(finance.aging_ap?.d60_plus ?? 0) },
    ];

    return (
        <div className="space-y-6">
            <section>
                <SectionLabel hint="Temuan otomatis dari analisis lintas modul">Temuan & Rekomendasi</SectionLabel>
                {insights.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-[#E3E8F0] bg-white p-6 text-center text-sm text-[#5B6474]">
                        Belum ada temuan otomatis untuk periode ini.
                    </div>
                ) : (
                    <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
                        {insights.map((insight, index) => (
                            <InsightCard key={`${insight.category}-${index}`} insight={insight} />
                        ))}
                    </div>
                )}
            </section>

            <section className="space-y-4">
                <SectionLabel hint="Tren pendapatan, arus kas, komposisi biaya, aging, dan realisasi anggaran">
                    Analisis Keuangan
                </SectionLabel>

                <ChartCard
                    title="Tren Pendapatan, Biaya, dan Laba"
                    hint="Hasil agregasi invoice dan bill per bulan pada periode terpilih"
                >
                    <ChartBox height={320} empty={isEmptySeries(monthly, ['revenue', 'cost'])}>
                        <ResponsiveContainer width="100%" height="100%">
                            <ComposedChart data={monthly} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                                <CartesianGrid strokeDasharray="3 3" stroke="#E3E8F0" />
                                <XAxis dataKey="label" tick={AXIS_TICK} interval="preserveStartEnd" />
                                <YAxis tick={AXIS_TICK} tickFormatter={compactRp} width={72} />
                                <Tooltip
                                    contentStyle={TOOLTIP_STYLE}
                                    formatter={(value: any, name: any) => [rp(value), String(name)]}
                                />
                                <Legend wrapperStyle={{ fontSize: 12 }} />
                                <Bar dataKey="revenue" name="Pendapatan" fill={VIZ.primary} radius={[4, 4, 0, 0]} maxBarSize={34} />
                                <Bar dataKey="cost" name="Biaya" fill={VIZ.navy} radius={[4, 4, 0, 0]} maxBarSize={34} />
                                <Line type="monotone" dataKey="profit" name="Laba" stroke={VIZ.green} strokeWidth={2.5} dot={{ r: 3 }} />
                            </ComposedChart>
                        </ResponsiveContainer>
                    </ChartBox>
                </ChartCard>

                <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                    <ChartCard title="Arus Kas Bulanan" hint="Kas masuk, kas keluar, dan arus kas bersih dari transaksi kas periode terpilih">
                        <ChartBox height={290} empty={isEmptySeries(monthly, ['cash_in', 'cash_out'])}>
                            <ResponsiveContainer width="100%" height="100%">
                                <ComposedChart data={monthly} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                                    <defs>
                                        <linearGradient id="ovCashInGrad" x1="0" y1="0" x2="0" y2="1">
                                            <stop offset="0%" stopColor={VIZ.green} stopOpacity={0.25} />
                                            <stop offset="100%" stopColor={VIZ.green} stopOpacity={0.02} />
                                        </linearGradient>
                                        <linearGradient id="ovCashOutGrad" x1="0" y1="0" x2="0" y2="1">
                                            <stop offset="0%" stopColor={VIZ.primary} stopOpacity={0.25} />
                                            <stop offset="100%" stopColor={VIZ.primary} stopOpacity={0.02} />
                                        </linearGradient>
                                    </defs>
                                    <CartesianGrid strokeDasharray="3 3" stroke="#E3E8F0" />
                                    <XAxis dataKey="label" tick={AXIS_TICK} interval="preserveStartEnd" />
                                    <YAxis tick={AXIS_TICK} tickFormatter={compactRp} width={72} />
                                    <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(value: any, name: any) => [rp(value), String(name)]} />
                                    <Legend wrapperStyle={{ fontSize: 12 }} />
                                    <Area type="monotone" dataKey="cash_in" name="Kas Masuk" stroke={VIZ.green} strokeWidth={2} fill="url(#ovCashInGrad)" />
                                    <Area type="monotone" dataKey="cash_out" name="Kas Keluar" stroke={VIZ.primary} strokeWidth={2} fill="url(#ovCashOutGrad)" />
                                    <Line type="monotone" dataKey="net_cash" name="Arus Kas Bersih" stroke={VIZ.navy} strokeWidth={2.5} dot={{ r: 2.5 }} />
                                </ComposedChart>
                            </ResponsiveContainer>
                        </ChartBox>
                    </ChartCard>

                    <ChartCard title="Umur Piutang dan Hutang" hint="Nilai piutang (AR) dan hutang (AP) berdasarkan kelompok umur jatuh tempo">
                        <ChartBox height={290} empty={isEmptySeries(agingData, ['AR', 'AP'])}>
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart data={agingData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                                    <CartesianGrid strokeDasharray="3 3" stroke="#E3E8F0" />
                                    <XAxis dataKey="label" tick={AXIS_TICK} />
                                    <YAxis tick={AXIS_TICK} tickFormatter={compactRp} width={72} />
                                    <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(value: any, name: any) => [rp(value), String(name) === 'AR' ? 'Piutang' : 'Hutang']} />
                                    <Legend wrapperStyle={{ fontSize: 12 }} formatter={(value: string) => (value === 'AR' ? 'Piutang' : 'Hutang')} />
                                    <Bar dataKey="AR" name="AR" fill={VIZ.navy} radius={[4, 4, 0, 0]} maxBarSize={38} />
                                    <Bar dataKey="AP" name="AP" fill={VIZ.primary} radius={[4, 4, 0, 0]} maxBarSize={38} />
                                </BarChart>
                            </ResponsiveContainer>
                        </ChartBox>
                    </ChartCard>
                </div>

                <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                    <ChartCard
                        title="Komposisi Biaya dari Bill"
                        hint={`Sumber: total nilai Bill (tagihan supplier) periode terpilih, dikelompokkan berdasarkan kategori bill. Total biaya ${rp(expenseTotal)}.`}
                    >
                        {expenseTotal <= 0 ? (
                            <EmptyBox text="Belum ada bill atau biaya pada periode ini." />
                        ) : (
                            <ChartBox height={280}>
                                <ResponsiveContainer width="100%" height="100%">
                                    <PieChart>
                                        <Pie data={expenseData} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={54} outerRadius={86} paddingAngle={2}>
                                            {expenseData.map((_, index) => (
                                                <Cell key={index} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                                            ))}
                                        </Pie>
                                        <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(value: any, name: any) => [rp(value), String(name)]} />
                                        <Legend wrapperStyle={{ fontSize: 11 }} />
                                    </PieChart>
                                </ResponsiveContainer>
                            </ChartBox>
                        )}
                    </ChartCard>

                    <ChartCard title="Realisasi Anggaran" hint="Perbandingan total anggaran dan realisasi jurnal per periode anggaran">
                        <ChartBox height={280} empty={isEmptySeries(budgetData, ['Anggaran', 'Realisasi'])}>
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart data={budgetData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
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
                    </ChartCard>
                </div>
            </section>

            <section className="space-y-4">
                <SectionLabel hint="Kinerja voyage, BBM, rute, payroll, tenaga kerja, dan kehadiran">
                    Analisis Operasional & SDM
                </SectionLabel>

                <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                    <ChartCard title="Voyage per Bulan" hint="Jumlah voyage per status keberangkatan dengan label status sesuai Voyage Management">
                        <ChartBox height={300} empty={voyageSeries.statuses.length === 0 || isEmptySeries(voyageSeries.data, voyageSeries.statuses)}>
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart data={voyageSeries.data} margin={{ top: 5, right: 8, left: -14, bottom: 0 }}>
                                    <CartesianGrid strokeDasharray="3 3" stroke="#E3E8F0" />
                                    <XAxis dataKey="label" tick={AXIS_TICK} interval="preserveStartEnd" />
                                    <YAxis tick={AXIS_TICK} allowDecimals={false} />
                                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                                    <Legend wrapperStyle={{ fontSize: 11 }} />
                                    {voyageSeries.statuses.map((status) => (
                                        <Bar
                                            key={status}
                                            dataKey={status}
                                            name={VOYAGE_STATUS_LABELS[status] ?? status}
                                            stackId="voyage"
                                            fill={VOYAGE_STATUS_COLORS[status] ?? PIE_COLORS[0]}
                                            maxBarSize={34}
                                        />
                                    ))}
                                </BarChart>
                            </ResponsiveContainer>
                        </ChartBox>
                    </ChartCard>

                    <ChartCard title="Konsumsi & Biaya BBM Kapal" hint="Liter bahan bakar dan biaya per bulan">
                        <ChartBox height={300} empty={isEmptySeries(fuelMonthly, ['liters', 'cost'])}>
                            <ResponsiveContainer width="100%" height="100%">
                                <ComposedChart data={fuelMonthly} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
                                    <CartesianGrid strokeDasharray="3 3" stroke="#E3E8F0" />
                                    <XAxis dataKey="label" tick={AXIS_TICK} interval="preserveStartEnd" />
                                    <YAxis yAxisId="left" tick={AXIS_TICK} tickFormatter={compactNum} width={58} />
                                    <YAxis yAxisId="right" orientation="right" tick={AXIS_TICK} tickFormatter={compactRp} width={70} />
                                    <Tooltip
                                        contentStyle={TOOLTIP_STYLE}
                                        formatter={(value: any, name: any) => (String(name).includes('Biaya') ? [rp(value), String(name)] : [`${num(value, 2)} L`, String(name)])}
                                    />
                                    <Legend wrapperStyle={{ fontSize: 12 }} />
                                    <Bar yAxisId="left" dataKey="liters" name="Konsumsi (L)" fill={VIZ.navy} radius={[4, 4, 0, 0]} maxBarSize={30} />
                                    <Line yAxisId="right" type="monotone" dataKey="cost" name="Biaya BBM" stroke={VIZ.primary} strokeWidth={2.5} dot={{ r: 3 }} />
                                </ComposedChart>
                            </ResponsiveContainer>
                        </ChartBox>
                    </ChartCard>
                </div>

                <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                    <ChartCard title="Pendapatan & Biaya Rute Voyage Teratas" hint="Delapan rute dengan jumlah voyage terbanyak beserta pendapatan dan biaya terkait">
                        <ChartBox height={310} empty={topRoutes.length === 0}>
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart data={topRoutes.slice(0, 8)} layout="vertical" margin={{ top: 5, right: 18, left: 8, bottom: 0 }}>
                                    <CartesianGrid strokeDasharray="3 3" stroke="#E3E8F0" />
                                    <XAxis type="number" tick={AXIS_TICK} tickFormatter={compactRp} />
                                    <YAxis type="category" dataKey="route" tick={AXIS_TICK} width={132} />
                                    <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(value: any, name: any) => [rp(value), String(name)]} />
                                    <Legend wrapperStyle={{ fontSize: 12 }} />
                                    <Bar dataKey="revenue" name="Pendapatan" fill={VIZ.green} radius={[0, 4, 4, 0]} maxBarSize={18} />
                                    <Bar dataKey="cost" name="Biaya" fill={VIZ.primary} radius={[0, 4, 4, 0]} maxBarSize={18} />
                                </BarChart>
                            </ResponsiveContainer>
                        </ChartBox>
                    </ChartCard>

                    <ChartCard title="Tren Payroll Bulanan" hint="Bruto, bersih, dan PPh 21 payroll per bulan">
                        <ChartBox height={310} empty={isEmptySeries(payrollMonthly, ['gross', 'net', 'pph21'])}>
                            <ResponsiveContainer width="100%" height="100%">
                                <ComposedChart data={payrollMonthly} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                                    <CartesianGrid strokeDasharray="3 3" stroke="#E3E8F0" />
                                    <XAxis dataKey="label" tick={AXIS_TICK} interval="preserveStartEnd" />
                                    <YAxis tick={AXIS_TICK} tickFormatter={compactRp} width={72} />
                                    <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(value: any, name: any) => [rp(value), String(name)]} />
                                    <Legend wrapperStyle={{ fontSize: 12 }} />
                                    <Bar dataKey="gross" name="Bruto" fill={VIZ.navy} radius={[4, 4, 0, 0]} maxBarSize={30} />
                                    <Bar dataKey="net" name="Bersih" fill={VIZ.primary} radius={[4, 4, 0, 0]} maxBarSize={30} />
                                    <Line type="monotone" dataKey="pph21" name="PPh 21" stroke={VIZ.amber} strokeWidth={2.5} dot={{ r: 3 }} />
                                </ComposedChart>
                            </ResponsiveContainer>
                        </ChartBox>
                    </ChartCard>
                </div>

                <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                    <ChartCard title="Komposisi Tenaga Kerja" hint="ABK / Awak Kapal dan Karyawan Kantor">
                        {sumOf(workforceData, 'value') <= 0 ? (
                            <EmptyBox text="Belum ada data tenaga kerja." />
                        ) : (
                            <ChartBox height={280}>
                                <ResponsiveContainer width="100%" height="100%">
                                    <PieChart>
                                        <Pie data={workforceData} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={54} outerRadius={86} paddingAngle={2}>
                                            {workforceData.map((_, index) => (
                                                <Cell key={index} fill={[VIZ.primary, VIZ.navy, VIZ.teal, VIZ.amber][index % 4]} />
                                            ))}
                                        </Pie>
                                        <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(value: any, name: any) => [`${num(value)} orang`, String(name)]} />
                                        <Legend wrapperStyle={{ fontSize: 11 }} />
                                    </PieChart>
                                </ResponsiveContainer>
                            </ChartBox>
                        )}
                    </ChartCard>

                    <ChartCard title="Tingkat Kehadiran Bulanan" hint="Rasio kehadiran dari seluruh catatan absensi">
                        <ChartBox height={280} empty={isEmptySeries(attendanceMonthly, ['total'])}>
                            <ResponsiveContainer width="100%" height="100%">
                                <AreaChart data={attendanceMonthly} margin={{ top: 8, right: 12, left: -14, bottom: 0 }}>
                                    <defs>
                                        <linearGradient id="anlAttGrad" x1="0" y1="0" x2="0" y2="1">
                                            <stop offset="0%" stopColor={VIZ.primary} stopOpacity={0.28} />
                                            <stop offset="100%" stopColor={VIZ.primary} stopOpacity={0.02} />
                                        </linearGradient>
                                    </defs>
                                    <CartesianGrid strokeDasharray="3 3" stroke="#E3E8F0" />
                                    <XAxis dataKey="label" tick={AXIS_TICK} interval="preserveStartEnd" />
                                    <YAxis domain={[0, 100]} tick={AXIS_TICK} unit="%" width={46} />
                                    <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(value: any) => [`${num(value, 1)}%`, 'Kehadiran']} />
                                    <Area type="monotone" dataKey="rate" name="Kehadiran" stroke={VIZ.primary} strokeWidth={2.5} fill="url(#anlAttGrad)" dot={{ r: 3 }} />
                                </AreaChart>
                            </ResponsiveContainer>
                        </ChartBox>
                    </ChartCard>
                </div>
            </section>

            <section className="space-y-4">
                <SectionLabel hint="Nilai stok, margin BBM POS, verifikasi, dan proyeksi kedaluwarsa dokumen">
                    Analisis Inventory, BBM POS & Dokumen
                </SectionLabel>

                <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                    <ChartCard title="Nilai Stok Inventory per Kategori" hint="Kuantitas stok dikalikan harga satuan item">
                        <ChartBox height={290} empty={isEmptySeries(inventoryValueData, ['value'])}>
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart data={inventoryValueData} layout="vertical" margin={{ top: 5, right: 24, left: 14, bottom: 0 }}>
                                    <CartesianGrid strokeDasharray="3 3" stroke="#E3E8F0" />
                                    <XAxis type="number" tick={AXIS_TICK} tickFormatter={compactRp} />
                                    <YAxis type="category" dataKey="name" tick={AXIS_TICK} width={132} />
                                    <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(value: any) => [rp(value), 'Nilai Stok']} />
                                    <Bar dataKey="value" name="Nilai Stok" fill={VIZ.teal} radius={[0, 4, 4, 0]} maxBarSize={26} />
                                </BarChart>
                            </ResponsiveContainer>
                        </ChartBox>
                    </ChartCard>

                    <ChartCard title="Tren BBM POS Bulanan" hint="Nilai penjualan, pembelian, dan margin BBM POS per bulan">
                        <ChartBox height={290} empty={isEmptySeries(bbmMonthly, ['sales_amount', 'purchase_amount', 'margin'])}>
                            <ResponsiveContainer width="100%" height="100%">
                                <ComposedChart data={bbmMonthly} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                                    <CartesianGrid strokeDasharray="3 3" stroke="#E3E8F0" />
                                    <XAxis dataKey="label" tick={AXIS_TICK} interval="preserveStartEnd" />
                                    <YAxis tick={AXIS_TICK} tickFormatter={compactRp} width={72} />
                                    <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(value: any, name: any) => [rp(value), String(name)]} />
                                    <Legend wrapperStyle={{ fontSize: 12 }} />
                                    <Bar dataKey="sales_amount" name="Nilai Penjualan" fill={VIZ.green} radius={[4, 4, 0, 0]} maxBarSize={30} />
                                    <Bar dataKey="purchase_amount" name="Nilai Pembelian" fill={VIZ.navy} radius={[4, 4, 0, 0]} maxBarSize={30} />
                                    <Line type="monotone" dataKey="margin" name="Margin" stroke={VIZ.primary} strokeWidth={2.5} dot={{ r: 3 }} />
                                </ComposedChart>
                            </ResponsiveContainer>
                        </ChartBox>
                    </ChartCard>
                </div>

                <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                    <ChartCard title="Status Verifikasi Dokumen" hint="Distribusi dokumen aktif berdasarkan status verifikasi">
                        <ChartBox height={280} empty={isEmptySeries(verification, ['count'])}>
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart data={verification} layout="vertical" margin={{ top: 5, right: 20, left: 10, bottom: 0 }}>
                                    <CartesianGrid strokeDasharray="3 3" stroke="#E3E8F0" />
                                    <XAxis type="number" tick={AXIS_TICK} allowDecimals={false} />
                                    <YAxis type="category" dataKey="label" tick={AXIS_TICK} width={128} />
                                    <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(value: any) => [`${num(value)} dokumen`, 'Jumlah']} />
                                    <Bar dataKey="count" name="Jumlah" fill={VIZ.navy} radius={[0, 4, 4, 0]} maxBarSize={26} />
                                </BarChart>
                            </ResponsiveContainer>
                        </ChartBox>
                    </ChartCard>

                    <ChartCard title="Proyeksi Kedaluwarsa Dokumen 6 Bulan" hint="Jumlah dokumen yang akan kedaluwarsa setiap bulan ke depan">
                        <ChartBox height={280} empty={isEmptySeries(expiryMonthly, ['count'])}>
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart data={expiryMonthly} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                                    <CartesianGrid strokeDasharray="3 3" stroke="#E3E8F0" />
                                    <XAxis dataKey="label" tick={AXIS_TICK} />
                                    <YAxis tick={AXIS_TICK} allowDecimals={false} />
                                    <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(value: any) => [`${num(value)} dokumen`, 'Jumlah']} />
                                    <Bar dataKey="count" name="Dokumen" fill={VIZ.teal} radius={[4, 4, 0, 0]} maxBarSize={40} />
                                </BarChart>
                            </ResponsiveContainer>
                        </ChartBox>
                    </ChartCard>
                </div>
            </section>
        </div>
    );
}
