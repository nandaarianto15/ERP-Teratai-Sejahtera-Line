import { VOYAGE_STATUS_LABELS } from '@/Constants/navigation';
import { Table } from 'antd';
import { Bar, BarChart, CartesianGrid, Cell, ComposedChart, Legend, Line, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AXIS_TICK, ChartBox, ChartCard, EmptyBox, MiniStat, PIE_COLORS, TOOLTIP_STYLE, VIZ, VOYAGE_STATUS_COLORS, buildVoyageStatusSeries, compactNum, compactRp, isEmptySeries, num, pct, rp, sumOf, type Row } from './shared';

export default function OperationsTab({ data }: { data: Record<string, any> }) {
    const operations = data.operations ?? {};
    const summary = operations.summary ?? {};
    const voyageMonthly: Row[] = operations.voyage_monthly ?? [];
    const voyageStatus: Row[] = operations.voyage_status ?? [];
    const voyageSeries = buildVoyageStatusSeries(voyageMonthly, voyageStatus);
    const vesselType: Row[] = operations.vessel_type ?? [];
    const vesselStatus: Row[] = operations.vessel_status ?? [];
    const fuelMonthly: Row[] = operations.fuel_monthly ?? [];
    const fuelByVessel: Row[] = operations.fuel_by_vessel ?? [];
    const fuelStatus: Row[] = operations.fuel_status ?? [];
    const serviceMonthly: Row[] = operations.service_monthly ?? [];
    const serviceByType: Row[] = operations.service_by_type ?? [];
    const serviceStatus: Row[] = operations.service_status ?? [];
    const completenessBuckets: Row[] = operations.completeness_buckets ?? [];
    const completenessLowest: Row[] = operations.completeness_lowest ?? [];
    const routes: Row[] = operations.top_routes ?? [];
    const approvalStatus: Row[] = operations.approval_status ?? [];
    const approvalScope: Row[] = operations.approval_scope ?? [];

    return (
        <div className="space-y-5">
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-8">
                <MiniStat label="Total Kapal" value={`${num(summary.vessels_active)} / ${num(summary.vessels_total)}`} />
                <MiniStat label="Voyage Selesai" value={`${num(summary.voyages_completed)} / ${num(summary.voyages_total)}`} />
                <MiniStat label="Voyage Terlambat" value={num(summary.voyages_delayed)} tone={Number(summary.voyages_delayed ?? 0) > 0 ? 'warning' : undefined} />
                <MiniStat label="Konsumsi BBM" value={`${num(summary.fuel_liters, 2)} L`} />
                <MiniStat label="Biaya BBM" value={rp(summary.fuel_cost)} />
                <MiniStat label="Anomali BBM" value={num(summary.fuel_anomalies)} tone={Number(summary.fuel_anomalies ?? 0) > 0 ? 'danger' : 'success'} />
                <MiniStat label="Biaya Servis" value={rp(summary.service_cost)} />
                <MiniStat label="Kelengkapan Kapal" value={pct(summary.completeness_avg)} />
            </div>

            <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
                <ChartCard title="Tren Voyage Bulanan" hint="Jumlah voyage per status keberangkatan dengan label bahasa Indonesia sesuai Voyage Management" className="xl:col-span-2">
                    <ChartBox height={300} empty={voyageSeries.statuses.length === 0 || isEmptySeries(voyageSeries.data, voyageSeries.statuses)}>
                        <ResponsiveContainer width="100%" height="100%">
                            <ComposedChart data={voyageSeries.data} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                                <CartesianGrid strokeDasharray="3 3" stroke="#E3E8F0" />
                                <XAxis dataKey="label" tick={AXIS_TICK} interval="preserveStartEnd" />
                                <YAxis tick={AXIS_TICK} allowDecimals={false} />
                                <Tooltip contentStyle={TOOLTIP_STYLE} />
                                <Legend wrapperStyle={{ fontSize: 12 }} />
                                {voyageSeries.statuses.map((status) => (
                                    <Bar
                                        key={status}
                                        dataKey={status}
                                        name={VOYAGE_STATUS_LABELS[status] ?? status}
                                        stackId="v"
                                        fill={VOYAGE_STATUS_COLORS[status] ?? PIE_COLORS[0]}
                                        maxBarSize={34}
                                    />
                                ))}
                                <Line type="monotone" dataKey="total" name="Total Voyage" stroke={VIZ.navy} strokeWidth={2} dot={{ r: 2.5 }} />
                            </ComposedChart>
                        </ResponsiveContainer>
                    </ChartBox>
                </ChartCard>

                <ChartCard title="Status Voyage" hint="Distribusi voyage periode ini dengan label status bahasa Indonesia sesuai Voyage Management">
                    {sumOf(voyageStatus, 'count') <= 0 ? (
                        <EmptyBox text="Belum ada voyage pada periode ini." />
                    ) : (
                        <ChartBox height={300}>
                            <ResponsiveContainer width="100%" height="100%">
                                <PieChart>
                                    <Pie data={voyageStatus} dataKey="count" nameKey="label" cx="50%" cy="50%" innerRadius={56} outerRadius={88} paddingAngle={2}>
                                        {voyageStatus.map((_, index) => <Cell key={index} fill={PIE_COLORS[index % PIE_COLORS.length]} />)}
                                    </Pie>
                                    <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(value: any, name: any) => [`${num(value)} voyage`, String(name)]} />
                                    <Legend wrapperStyle={{ fontSize: 11 }} />
                                </PieChart>
                            </ResponsiveContainer>
                        </ChartBox>
                    )}
                </ChartCard>
            </div>

            <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
                <ChartCard title="Armada per Jenis" hint="Komposisi jenis kapal">
                    {sumOf(vesselType, 'count') <= 0 ? (
                        <EmptyBox text="Belum ada data armada." />
                    ) : (
                        <ChartBox height={260}>
                            <ResponsiveContainer width="100%" height="100%">
                                <PieChart>
                                    <Pie data={vesselType} dataKey="count" nameKey="label" cx="50%" cy="50%" innerRadius={50} outerRadius={82} paddingAngle={2}>
                                        {vesselType.map((_, index) => <Cell key={index} fill={[VIZ.navy, VIZ.primary, VIZ.teal, VIZ.amber, VIZ.purple][index % 5]} />)}
                                    </Pie>
                                    <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(value: any, name: any) => [`${num(value)} unit`, String(name)]} />
                                    <Legend wrapperStyle={{ fontSize: 11 }} />
                                </PieChart>
                            </ResponsiveContainer>
                        </ChartBox>
                    )}
                </ChartCard>

                <ChartCard title="Status Operasional Armada" hint="Kondisi operasional seluruh kapal">
                    {sumOf(vesselStatus, 'count') <= 0 ? (
                        <EmptyBox text="Belum ada data armada." />
                    ) : (
                        <ChartBox height={260}>
                            <ResponsiveContainer width="100%" height="100%">
                                <PieChart>
                                    <Pie data={vesselStatus} dataKey="count" nameKey="label" cx="50%" cy="50%" innerRadius={50} outerRadius={82} paddingAngle={2}>
                                        {vesselStatus.map((_, index) => <Cell key={index} fill={[VIZ.green, VIZ.amber, VIZ.primary, VIZ.slate][index % 4]} />)}
                                    </Pie>
                                    <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(value: any, name: any) => [`${num(value)} unit`, String(name)]} />
                                    <Legend wrapperStyle={{ fontSize: 11 }} />
                                </PieChart>
                            </ResponsiveContainer>
                        </ChartBox>
                    )}
                </ChartCard>

                <ChartCard title="Status Analisis BBM" hint="Klasifikasi efisiensi konsumsi bahan bakar">
                    {sumOf(fuelStatus, 'count') <= 0 ? (
                        <EmptyBox text="Belum ada catatan BBM kapal." />
                    ) : (
                        <ChartBox height={260}>
                            <ResponsiveContainer width="100%" height="100%">
                                <PieChart>
                                    <Pie data={fuelStatus} dataKey="count" nameKey="label" cx="50%" cy="50%" innerRadius={50} outerRadius={82} paddingAngle={2}>
                                        {fuelStatus.map((row, index) => (
                                            <Cell key={index} fill={row.status === 'tidak_normal' ? VIZ.primary : row.status === 'waspada' ? VIZ.amber : VIZ.green} />
                                        ))}
                                    </Pie>
                                    <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(value: any, name: any) => [`${num(value)} trip`, String(name)]} />
                                    <Legend wrapperStyle={{ fontSize: 11 }} />
                                </PieChart>
                            </ResponsiveContainer>
                        </ChartBox>
                    )}
                </ChartCard>
            </div>

            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                <ChartCard title="Konsumsi & Biaya BBM Kapal" hint="Volume liter dan biaya bahan bakar per bulan">
                    <ChartBox height={290} empty={isEmptySeries(fuelMonthly, ['liters', 'cost'])}>
                        <ResponsiveContainer width="100%" height="100%">
                            <ComposedChart data={fuelMonthly} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
                                <CartesianGrid strokeDasharray="3 3" stroke="#E3E8F0" />
                                <XAxis dataKey="label" tick={AXIS_TICK} interval="preserveStartEnd" />
                                <YAxis yAxisId="left" tick={AXIS_TICK} tickFormatter={compactNum} width={52} />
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

                <ChartCard title="Biaya BBM per Kapal" hint="Total biaya bahan bakar pada periode terpilih">
                    <ChartBox height={290} empty={isEmptySeries(fuelByVessel, ['cost'])}>
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={fuelByVessel} layout="vertical" margin={{ top: 5, right: 20, left: 12, bottom: 0 }}>
                                <CartesianGrid strokeDasharray="3 3" stroke="#E3E8F0" />
                                <XAxis type="number" tick={AXIS_TICK} tickFormatter={compactRp} />
                                <YAxis type="category" dataKey="vessel" tick={AXIS_TICK} width={120} />
                                <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(value: any) => [rp(value), 'Biaya BBM']} />
                                <Bar dataKey="cost" name="Biaya BBM" fill={VIZ.primary} radius={[0, 4, 4, 0]} maxBarSize={24} />
                            </BarChart>
                        </ResponsiveContainer>
                    </ChartBox>
                </ChartCard>
            </div>

            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                <ChartCard title="Tren Biaya Servis Bulanan" hint="Jumlah pekerjaan servis dan total biaya per bulan">
                    <ChartBox height={280} empty={isEmptySeries(serviceMonthly, ['count', 'cost'])}>
                        <ResponsiveContainer width="100%" height="100%">
                            <ComposedChart data={serviceMonthly} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
                                <CartesianGrid strokeDasharray="3 3" stroke="#E3E8F0" />
                                <XAxis dataKey="label" tick={AXIS_TICK} interval="preserveStartEnd" />
                                <YAxis yAxisId="left" tick={AXIS_TICK} allowDecimals={false} width={44} />
                                <YAxis yAxisId="right" orientation="right" tick={AXIS_TICK} tickFormatter={compactRp} width={70} />
                                <Tooltip
                                    contentStyle={TOOLTIP_STYLE}
                                    formatter={(value: any, name: any) => (String(name).includes('Biaya') ? [rp(value), String(name)] : [`${num(value)} pekerjaan`, String(name)])}
                                />
                                <Legend wrapperStyle={{ fontSize: 12 }} />
                                <Bar yAxisId="left" dataKey="count" name="Jumlah Servis" fill={VIZ.teal} radius={[4, 4, 0, 0]} maxBarSize={30} />
                                <Line yAxisId="right" type="monotone" dataKey="cost" name="Biaya Servis" stroke={VIZ.navy} strokeWidth={2.5} dot={{ r: 3 }} />
                            </ComposedChart>
                        </ResponsiveContainer>
                    </ChartBox>
                </ChartCard>

                <ChartCard title="Servis per Jenis" hint="Jumlah dan biaya servis menurut jenis pekerjaan">
                    {sumOf(serviceByType, 'count') <= 0 ? (
                        <EmptyBox text="Belum ada pekerjaan servis pada periode ini." />
                    ) : (
                        <ChartBox height={280}>
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart data={serviceByType} layout="vertical" margin={{ top: 5, right: 20, left: 8, bottom: 0 }}>
                                    <CartesianGrid strokeDasharray="3 3" stroke="#E3E8F0" />
                                    <XAxis type="number" tick={AXIS_TICK} allowDecimals={false} />
                                    <YAxis type="category" dataKey="label" tick={AXIS_TICK} width={110} />
                                    <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(value: any, name: any) => [String(name) === 'Biaya' ? rp(value) : `${num(value)} pekerjaan`, String(name)]} />
                                    <Legend wrapperStyle={{ fontSize: 12 }} />
                                    <Bar dataKey="count" name="Jumlah" fill={VIZ.navy} radius={[0, 4, 4, 0]} maxBarSize={22} />
                                    <Bar dataKey="cost" name="Biaya" fill={VIZ.amber} radius={[0, 4, 4, 0]} maxBarSize={22} />
                                </BarChart>
                            </ResponsiveContainer>
                        </ChartBox>
                    )}
                </ChartCard>
            </div>

            <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
                <ChartCard title="Kelengkapan Dokumen Kapal" hint={`Rata-rata ${pct(summary.completeness_avg)} dari seluruh armada`}>
                    {completenessBuckets.length === 0 || sumOf(completenessBuckets, 'count') <= 0 ? (
                        <EmptyBox text="Belum ada data kelengkapan kapal." />
                    ) : (
                        <ChartBox height={260}>
                            <ResponsiveContainer width="100%" height="100%">
                                <PieChart>
                                    <Pie data={completenessBuckets} dataKey="count" nameKey="label" cx="50%" cy="50%" innerRadius={48} outerRadius={80} paddingAngle={2}>
                                        {completenessBuckets.map((_, index) => <Cell key={index} fill={[VIZ.green, VIZ.amber, VIZ.primary][index % 3]} />)}
                                    </Pie>
                                    <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(value: any, name: any) => [`${num(value)} kapal`, String(name)]} />
                                    <Legend wrapperStyle={{ fontSize: 11 }} />
                                </PieChart>
                            </ResponsiveContainer>
                        </ChartBox>
                    )}
                </ChartCard>

                <ChartCard title="Kelengkapan Terendah" hint="Kapal dengan persentase kelengkapan dokumen paling rendah">
                    <ChartBox height={260} empty={isEmptySeries(completenessLowest, ['percent'])}>
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={completenessLowest.slice(0, 8)} layout="vertical" margin={{ top: 5, right: 20, left: 8, bottom: 0 }}>
                                <CartesianGrid strokeDasharray="3 3" stroke="#E3E8F0" />
                                <XAxis type="number" domain={[0, 100]} tick={AXIS_TICK} unit="%" />
                                <YAxis type="category" dataKey="vessel" tick={AXIS_TICK} width={112} />
                                <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(value: any) => [`${num(value, 1)}%`, 'Kelengkapan']} />
                                <Bar dataKey="percent" name="Kelengkapan" fill={VIZ.navy} radius={[0, 4, 4, 0]} maxBarSize={20}>
                                    {completenessLowest.slice(0, 8).map((row, index) => (
                                        <Cell key={index} fill={Number(row.percent ?? 0) < 70 ? VIZ.primary : Number(row.percent ?? 0) < 90 ? VIZ.amber : VIZ.green} />
                                    ))}
                                </Bar>
                            </BarChart>
                        </ResponsiveContainer>
                    </ChartBox>
                </ChartCard>

                <ChartCard title="Approval" hint={`Total ${num(summary.approvals_total)} catatan approval`}>
                    <div className="mb-3 grid grid-cols-2 gap-2">
                        <MiniStat label="Disetujui" value={num(summary.approvals_approved)} tone="success" />
                        <MiniStat label="Perlu Revisi" value={num(summary.approvals_revision)} tone="warning" />
                        <MiniStat label="Ditolak" value={num(summary.approvals_rejected)} tone="danger" />
                        <MiniStat label="Total" value={num(summary.approvals_total)} />
                    </div>
                    {sumOf(approvalStatus, 'count') <= 0 ? (
                        <EmptyBox text="Belum ada data approval." />
                    ) : (
                        <ChartBox height={150}>
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart data={approvalScope} layout="vertical" margin={{ top: 0, right: 16, left: 0, bottom: 0 }}>
                                    <XAxis type="number" hide />
                                    <YAxis type="category" dataKey="label" tick={AXIS_TICK} width={64} />
                                    <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(value: any) => [`${num(value)} catatan`, 'Jumlah']} />
                                    <Bar dataKey="count" fill={VIZ.navy} radius={[0, 4, 4, 0]} maxBarSize={20} />
                                </BarChart>
                            </ResponsiveContainer>
                        </ChartBox>
                    )}
                </ChartCard>
            </div>

            <ChartCard title="Rute Voyage Teratas" hint="Rute dengan jumlah voyage terbanyak beserta pendapatan dan biaya terkait">
                {routes.length === 0 ? (
                    <EmptyBox text="Belum ada data rute voyage." />
                ) : (
                    <Table
                        size="small"
                        pagination={false}
                        rowKey={(r: Row) => String(r.route ?? '-')}
                        dataSource={routes}
                        scroll={{ x: 680 }}
                        columns={[
                            { title: 'Rute', dataIndex: 'route', key: 'route', render: (v: string) => <span className="font-medium text-[#111827]">{v}</span> },
                            { title: 'Jumlah Voyage', dataIndex: 'count', key: 'count', align: 'right' as const, render: (v: number) => num(v) },
                            { title: 'Pendapatan', dataIndex: 'revenue', key: 'revenue', align: 'right' as const, render: (v: number) => rp(v) },
                            { title: 'Biaya', dataIndex: 'cost', key: 'cost', align: 'right' as const, render: (v: number) => rp(v) },
                            { title: 'Selisih', key: 'diff', align: 'right' as const, render: (_: any, r: Row) => {
                                const diff = Number(r.revenue ?? 0) - Number(r.cost ?? 0);
                                return <span className={diff >= 0 ? 'font-semibold text-[#15803D]' : 'font-semibold text-[#BA0C2F]'}>{rp(diff)}</span>;
                            } },
                        ]}
                    />
                )}
            </ChartCard>
        </div>
    );
}
