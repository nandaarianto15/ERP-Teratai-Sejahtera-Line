import { Table } from 'antd';
import { Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AXIS_TICK, ChartBox, ChartCard, EmptyBox, MiniStat, PIE_COLORS, TOOLTIP_STYLE, VIZ, isEmptySeries, num, pct, sumOf, type Row } from './shared';

export default function DocumentsTab({ data }: { data: Record<string, any> }) {
    const documents = data.documents ?? {};
    const summary = documents.summary ?? {};
    const verification: Row[] = documents.verification ?? [];
    const buckets = documents.expiry_buckets ?? {};
    const endorsement = documents.endorsement ?? {};
    const upcoming: Row[] = documents.upcoming ?? [];
    const groups: Row[] = documents.groups ?? [];
    const categories: Row[] = documents.categories ?? [];
    const expiryMonthly: Row[] = documents.expiry_monthly ?? [];

    const expiryData = [
        { label: 'Kedaluwarsa', value: Number(buckets.expired ?? 0), color: VIZ.primary },
        { label: '<= 30 Hari', value: Number(buckets.d30 ?? 0), color: VIZ.amber },
        { label: '31-60 Hari', value: Number(buckets.d60 ?? 0), color: VIZ.amber },
        { label: '61-90 Hari', value: Number(buckets.d90 ?? 0), color: VIZ.navy },
        { label: '91-180 Hari', value: Number(buckets.d180 ?? 0), color: VIZ.sky },
        { label: '> 180 Hari', value: Number(buckets.gt180 ?? 0), color: VIZ.green },
        { label: 'Tanpa Masa Berlaku', value: Number(buckets.no_expiry ?? 0), color: VIZ.slate },
    ];
    const endorsementData = [
        { name: 'Kedaluwarsa', value: Number(endorsement.expired ?? 0) },
        { name: '<= 30 Hari', value: Number(endorsement.d30 ?? 0) },
        { name: '31-60 Hari', value: Number(endorsement.d60 ?? 0) },
        { name: 'Aman', value: Number(endorsement.safe ?? 0) },
    ];

    return (
        <div className="space-y-5">
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-8">
                <MiniStat label="Dokumen Aktif" value={num(summary.total)} />
                <MiniStat label="Terverifikasi" value={`${num(summary.verified)} (${pct(summary.verified_pct)})`} tone="success" />
                <MiniStat label="Menunggu Proses" value={num(summary.pending)} tone={Number(summary.pending ?? 0) > 0 ? 'warning' : undefined} />
                <MiniStat label="Ditolak" value={num(summary.rejected)} tone={Number(summary.rejected ?? 0) > 0 ? 'danger' : undefined} />
                <MiniStat label="Kedaluwarsa" value={num(summary.expired)} tone={Number(summary.expired ?? 0) > 0 ? 'danger' : undefined} />
                <MiniStat label="Segera 30 Hari" value={num(summary.expiring_30)} tone={Number(summary.expiring_30 ?? 0) > 0 ? 'warning' : undefined} />
                <MiniStat label="Segera 90 Hari" value={num(summary.expiring_90)} />
                <MiniStat label="Endorsement Jatuh Tempo" value={num(summary.endorsement_due)} tone={Number(summary.endorsement_due ?? 0) > 0 ? 'warning' : undefined} />
            </div>

            <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
                <ChartCard title="Status Verifikasi" hint="Komposisi dokumen aktif berdasarkan status verifikasi">
                    {sumOf(verification, 'count') <= 0 ? (
                        <EmptyBox text="Belum ada dokumen aktif." />
                    ) : (
                        <ChartBox height={280}>
                            <ResponsiveContainer width="100%" height="100%">
                                <PieChart>
                                    <Pie data={verification} dataKey="count" nameKey="label" cx="50%" cy="50%" innerRadius={54} outerRadius={86} paddingAngle={2}>
                                        {verification.map((_, index) => <Cell key={index} fill={PIE_COLORS[index % PIE_COLORS.length]} />)}
                                    </Pie>
                                    <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(value: any, name: any) => [`${num(value)} dokumen`, String(name)]} />
                                    <Legend wrapperStyle={{ fontSize: 11 }} />
                                </PieChart>
                            </ResponsiveContainer>
                        </ChartBox>
                    )}
                </ChartCard>

                <ChartCard title="Distribusi Masa Berlaku" hint="Jumlah dokumen menurut sisa masa berlaku">
                    <ChartBox height={280} empty={isEmptySeries(expiryData, ['value'])}>
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={expiryData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                                <CartesianGrid strokeDasharray="3 3" stroke="#E3E8F0" />
                                <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#5B6474' }} interval={0} angle={-15} textAnchor="end" height={48} />
                                <YAxis tick={AXIS_TICK} allowDecimals={false} />
                                <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(value: any) => [`${num(value)} dokumen`, 'Jumlah']} />
                                <Bar dataKey="value" name="Jumlah" radius={[4, 4, 0, 0]} maxBarSize={34}>
                                    {expiryData.map((row, index) => <Cell key={index} fill={row.color} />)}
                                </Bar>
                            </BarChart>
                        </ResponsiveContainer>
                    </ChartBox>
                </ChartCard>

                <ChartCard title="Status Endorsement" hint="Kondisi endorsement dokumen yang memiliki jadwal endorsemen">
                    {sumOf(endorsementData, 'value') <= 0 ? (
                        <EmptyBox text="Belum ada data endorsement." />
                    ) : (
                        <ChartBox height={280}>
                            <ResponsiveContainer width="100%" height="100%">
                                <PieChart>
                                    <Pie data={endorsementData} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={54} outerRadius={86} paddingAngle={2}>
                                        {endorsementData.map((_, index) => <Cell key={index} fill={[VIZ.primary, VIZ.amber, VIZ.navy, VIZ.green][index % 4]} />)}
                                    </Pie>
                                    <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(value: any, name: any) => [`${num(value)} dokumen`, String(name)]} />
                                    <Legend wrapperStyle={{ fontSize: 11 }} />
                                </PieChart>
                            </ResponsiveContainer>
                        </ChartBox>
                    )}
                </ChartCard>
            </div>

            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                <ChartCard title="Dokumen per Grup" hint="Distribusi dokumen aktif berdasarkan grup kategori">
                    <ChartBox height={300} empty={isEmptySeries(groups, ['count'])}>
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={groups} layout="vertical" margin={{ top: 5, right: 20, left: 10, bottom: 0 }}>
                                <CartesianGrid strokeDasharray="3 3" stroke="#E3E8F0" />
                                <XAxis type="number" tick={AXIS_TICK} allowDecimals={false} />
                                <YAxis type="category" dataKey="label" tick={AXIS_TICK} width={100} />
                                <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(value: any) => [`${num(value)} dokumen`, 'Jumlah']} />
                                <Bar dataKey="count" fill={VIZ.navy} radius={[0, 4, 4, 0]} maxBarSize={22} />
                            </BarChart>
                        </ResponsiveContainer>
                    </ChartBox>
                </ChartCard>

                <ChartCard title="Kategori Dokumen Teratas" hint="Sepuluh kategori dengan dokumen aktif terbanyak">
                    <ChartBox height={300} empty={isEmptySeries(categories, ['count'])}>
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={categories} layout="vertical" margin={{ top: 5, right: 20, left: 10, bottom: 0 }}>
                                <CartesianGrid strokeDasharray="3 3" stroke="#E3E8F0" />
                                <XAxis type="number" tick={AXIS_TICK} allowDecimals={false} />
                                <YAxis type="category" dataKey="name" tick={AXIS_TICK} width={140} />
                                <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(value: any) => [`${num(value)} dokumen`, 'Jumlah']} />
                                <Bar dataKey="count" fill={VIZ.primary} radius={[0, 4, 4, 0]} maxBarSize={20} />
                            </BarChart>
                        </ResponsiveContainer>
                    </ChartBox>
                </ChartCard>
            </div>

            <ChartCard title="Proyeksi Kedaluwarsa 6 Bulan" hint="Jumlah dokumen yang akan kedaluwarsa setiap bulan ke depan">
                <ChartBox height={250} empty={isEmptySeries(expiryMonthly, ['count'])}>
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

            <ChartCard title="Dokumen Akan Kedaluwarsa" hint="Dokumen dengan masa berlaku berakhir dalam 90 hari atau sudah kedaluwarsa">
                {upcoming.length === 0 ? (
                    <EmptyBox text="Tidak ada dokumen yang akan kedaluwarsa dalam 90 hari." />
                ) : (
                    <Table
                        size="small"
                        pagination={false}
                        rowKey={(r: Row, idx?: number) => `${r.owner}-${r.document}-${r.expiry_date}-${idx}`}
                        dataSource={upcoming}
                        scroll={{ x: 760 }}
                        columns={[
                            { title: 'Pemilik', dataIndex: 'owner', key: 'owner', width: 180 },
                            { title: 'Dokumen', dataIndex: 'document', key: 'document', render: (v: string) => <span className="font-medium text-[#111827]">{v}</span> },
                            { title: 'Tanggal Kedaluwarsa', dataIndex: 'expiry_date', key: 'expiry_date', width: 150 },
                            {
                                title: 'Sisa Hari', dataIndex: 'days_left', key: 'days_left', align: 'right' as const, width: 110,
                                render: (v: number) => (
                                    <span className={Number(v) < 0 ? 'font-semibold text-[#BA0C2F]' : Number(v) <= 30 ? 'font-semibold text-[#B45309]' : 'font-semibold text-[#00205B]'}>
                                        {num(v)} hari
                                    </span>
                                ),
                            },
                            { title: 'Status Verifikasi', dataIndex: 'status', key: 'status', width: 150 },
                        ]}
                    />
                )}
            </ChartCard>
        </div>
    );
}
