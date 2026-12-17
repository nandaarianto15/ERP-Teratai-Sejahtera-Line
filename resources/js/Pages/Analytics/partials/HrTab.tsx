import { Table } from 'antd';
import { Bar, BarChart, CartesianGrid, Cell, ComposedChart, Legend, Line, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AXIS_TICK, ChartBox, ChartCard, EmptyBox, MiniStat, PIE_COLORS, TOOLTIP_STYLE, VIZ, compactRp, isEmptySeries, num, pct, rp, sumOf, type Row } from './shared';

export default function HrTab({ data }: { data: Record<string, any> }) {
    const hr = data.hr ?? {};
    const summary = hr.summary ?? {};
    const payrollMonthly: Row[] = hr.payroll_monthly ?? [];
    const payrollByCategory: Row[] = hr.payroll_by_category ?? [];
    const payrollByType: Row[] = hr.payroll_by_type ?? [];
    const byCategory: Row[] = hr.by_category ?? [];
    const employment: Row[] = hr.employment_type ?? [];
    const wageTypes: Row[] = hr.wage_type ?? [];
    const gender: Row[] = hr.gender ?? [];
    const rankDist: Row[] = hr.rank_distribution ?? [];
    const deptDist: Row[] = hr.department_distribution ?? [];
    const attendanceMonthly: Row[] = hr.attendance_monthly ?? [];
    const attendanceStatus: Row[] = hr.attendance_status ?? [];
    const leaveByType: Row[] = hr.leave_by_type ?? [];
    const contractsUpcoming: Row[] = hr.contracts_upcoming ?? [];
    const kasbon = hr.kasbon ?? {};
    const contracts = hr.contract_buckets ?? {};
    const certifications = hr.certifications ?? {};

    const contractData = [
        { label: 'Sudah Berakhir', value: Number(contracts.expired ?? 0) },
        { label: '<= 30 Hari', value: Number(contracts.d30 ?? 0) },
        { label: '31-60 Hari', value: Number(contracts.d60 ?? 0) },
        { label: '61-90 Hari', value: Number(contracts.d90 ?? 0) },
    ];
    const kasbonPct = Number(kasbon.total_amount ?? 0) > 0
        ? (Number(kasbon.paid ?? 0) / Number(kasbon.total_amount ?? 1)) * 100
        : 0;

    return (
        <div className="space-y-5">
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-8">
                <MiniStat label="Tenaga Kerja Aktif" value={`${num(summary.workforce_active)} / ${num(summary.workforce_total)}`} />
                <MiniStat label="ABK Aktif" value={num(summary.abk_active)} />
                <MiniStat label="Kantor Aktif" value={num(summary.office_active)} />
                <MiniStat label="PKWT / PKWTT" value={`${num(summary.pkwt)} / ${num(summary.pkwtt)}`} />
                <MiniStat label="Payroll Bersih" value={rp(summary.payroll_net)} />
                <MiniStat label="Kehadiran" value={pct(summary.attendance_rate)} />
                <MiniStat label="Sisa Kasbon" value={rp(summary.kasbon_remaining)} tone={Number(summary.kasbon_remaining ?? 0) > 0 ? 'warning' : undefined} />
                <MiniStat label="Kontrak Berakhir 90H" value={num(summary.contract_expiring_90)} tone={Number(summary.contract_expiring_90 ?? 0) > 0 ? 'warning' : undefined} />
            </div>

            <ChartCard title="Payroll Bulanan" hint="Bruto, bersih, dan PPh 21 payroll per bulan">
                <ChartBox height={310} empty={isEmptySeries(payrollMonthly, ['gross', 'net', 'pph21'])}>
                    <ResponsiveContainer width="100%" height="100%">
                        <ComposedChart data={payrollMonthly} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#E3E8F0" />
                            <XAxis dataKey="label" tick={AXIS_TICK} interval="preserveStartEnd" />
                            <YAxis tick={AXIS_TICK} tickFormatter={compactRp} width={72} />
                            <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(value: any, name: any) => [rp(value), String(name)]} />
                            <Legend wrapperStyle={{ fontSize: 12 }} />
                            <Bar dataKey="gross" name="Bruto" fill={VIZ.navy} radius={[4, 4, 0, 0]} maxBarSize={32} />
                            <Bar dataKey="net" name="Bersih" fill={VIZ.primary} radius={[4, 4, 0, 0]} maxBarSize={32} />
                            <Line type="monotone" dataKey="pph21" name="PPh 21" stroke={VIZ.amber} strokeWidth={2.5} dot={{ r: 3 }} />
                        </ComposedChart>
                    </ResponsiveContainer>
                </ChartBox>
            </ChartCard>

            <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
                <ChartCard title="Komposisi Tenaga Kerja" hint="ABK dan karyawan kantor">
                    {sumOf(byCategory, 'value') <= 0 ? (
                        <EmptyBox text="Belum ada data tenaga kerja." />
                    ) : (
                        <ChartBox height={260}>
                            <ResponsiveContainer width="100%" height="100%">
                                <PieChart>
                                    <Pie data={byCategory} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={50} outerRadius={82} paddingAngle={2}>
                                        {byCategory.map((_, index) => <Cell key={index} fill={[VIZ.primary, VIZ.navy][index % 2]} />)}
                                    </Pie>
                                    <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(value: any, name: any) => [`${num(value)} orang`, String(name)]} />
                                    <Legend wrapperStyle={{ fontSize: 11 }} />
                                </PieChart>
                            </ResponsiveContainer>
                        </ChartBox>
                    )}
                </ChartCard>

                <ChartCard title="Hubungan Kerja" hint="PKWT dan PKWTT">
                    {sumOf(employment, 'value') <= 0 ? (
                        <EmptyBox text="Belum ada data hubungan kerja." />
                    ) : (
                        <ChartBox height={260}>
                            <ResponsiveContainer width="100%" height="100%">
                                <PieChart>
                                    <Pie data={employment} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={50} outerRadius={82} paddingAngle={2}>
                                        {employment.map((_, index) => <Cell key={index} fill={[VIZ.teal, VIZ.navy][index % 2]} />)}
                                    </Pie>
                                    <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(value: any, name: any) => [`${num(value)} orang`, String(name)]} />
                                    <Legend wrapperStyle={{ fontSize: 11 }} />
                                </PieChart>
                            </ResponsiveContainer>
                        </ChartBox>
                    )}
                </ChartCard>

                <ChartCard title="Komposisi Gender" hint="Data jenis kelamin tenaga kerja">
                    {sumOf(gender, 'value') <= 0 ? (
                        <EmptyBox text="Belum ada data gender." />
                    ) : (
                        <ChartBox height={260}>
                            <ResponsiveContainer width="100%" height="100%">
                                <PieChart>
                                    <Pie data={gender} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={50} outerRadius={82} paddingAngle={2}>
                                        {gender.map((_, index) => <Cell key={index} fill={[VIZ.navy, VIZ.primary, VIZ.slate][index % 3]} />)}
                                    </Pie>
                                    <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(value: any, name: any) => [`${num(value)} orang`, String(name)]} />
                                    <Legend wrapperStyle={{ fontSize: 11 }} />
                                </PieChart>
                            </ResponsiveContainer>
                        </ChartBox>
                    )}
                </ChartCard>
            </div>

            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                <ChartCard title="Payroll per Kategori" hint="Bruto dan bersih ABK serta karyawan kantor">
                    <ChartBox height={280} empty={isEmptySeries(payrollByCategory, ['gross', 'net'])}>
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={payrollByCategory} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                                <CartesianGrid strokeDasharray="3 3" stroke="#E3E8F0" />
                                <XAxis dataKey="category" tick={AXIS_TICK} />
                                <YAxis tick={AXIS_TICK} tickFormatter={compactRp} width={72} />
                                <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(value: any, name: any) => [rp(value), String(name)]} />
                                <Legend wrapperStyle={{ fontSize: 12 }} />
                                <Bar dataKey="gross" name="Bruto" fill={VIZ.navy} radius={[4, 4, 0, 0]} maxBarSize={44} />
                                <Bar dataKey="net" name="Bersih" fill={VIZ.primary} radius={[4, 4, 0, 0]} maxBarSize={44} />
                                <Bar dataKey="pph21" name="PPh 21" fill={VIZ.amber} radius={[4, 4, 0, 0]} maxBarSize={44} />
                            </BarChart>
                        </ResponsiveContainer>
                    </ChartBox>
                </ChartCard>

                <ChartCard title="Payroll per Tipe" hint="Gaji, THR, dan bonus">
                    {sumOf(payrollByType, 'net') <= 0 ? (
                        <EmptyBox text="Belum ada data payroll pada periode ini." />
                    ) : (
                        <ChartBox height={280}>
                            <ResponsiveContainer width="100%" height="100%">
                                <PieChart>
                                    <Pie data={payrollByType} dataKey="net" nameKey="type" cx="50%" cy="50%" innerRadius={55} outerRadius={88} paddingAngle={2}>
                                        {payrollByType.map((_, index) => <Cell key={index} fill={PIE_COLORS[index % PIE_COLORS.length]} />)}
                                    </Pie>
                                    <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(value: any, name: any) => [rp(value), String(name)]} />
                                    <Legend wrapperStyle={{ fontSize: 11 }} />
                                </PieChart>
                            </ResponsiveContainer>
                        </ChartBox>
                    )}
                </ChartCard>
            </div>

            <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
                <ChartCard title="Tren Absensi Bulanan" hint="Jumlah status kehadiran dan tingkat kehadiran" className="xl:col-span-2">
                    <ChartBox height={310} empty={isEmptySeries(attendanceMonthly, ['total'])}>
                        <ResponsiveContainer width="100%" height="100%">
                            <ComposedChart data={attendanceMonthly} margin={{ top: 8, right: 4, left: -8, bottom: 0 }}>
                                <CartesianGrid strokeDasharray="3 3" stroke="#E3E8F0" />
                                <XAxis dataKey="label" tick={AXIS_TICK} interval="preserveStartEnd" />
                                <YAxis yAxisId="left" tick={AXIS_TICK} allowDecimals={false} />
                                <YAxis yAxisId="right" orientation="right" domain={[0, 100]} tick={AXIS_TICK} unit="%" width={46} />
                                <Tooltip
                                    contentStyle={TOOLTIP_STYLE}
                                    formatter={(value: any, name: any) => (String(name) === 'Kehadiran (%)' ? [`${num(value, 1)}%`, String(name)] : [num(value), String(name)])}
                                />
                                <Legend wrapperStyle={{ fontSize: 12 }} />
                                <Bar yAxisId="left" dataKey="hadir" name="Hadir" stackId="a" fill={VIZ.green} maxBarSize={32} />
                                <Bar yAxisId="left" dataKey="izin" name="Izin" stackId="a" fill={VIZ.sky} maxBarSize={32} />
                                <Bar yAxisId="left" dataKey="sakit" name="Sakit" stackId="a" fill={VIZ.amber} maxBarSize={32} />
                                <Bar yAxisId="left" dataKey="cuti" name="Cuti" stackId="a" fill={VIZ.purple} maxBarSize={32} />
                                <Bar yAxisId="left" dataKey="alpa" name="Alpa" stackId="a" fill={VIZ.primary} maxBarSize={32} />
                                <Line yAxisId="right" type="monotone" dataKey="rate" name="Kehadiran (%)" stroke={VIZ.navy} strokeWidth={2.5} dot={{ r: 3 }} />
                            </ComposedChart>
                        </ResponsiveContainer>
                    </ChartBox>
                </ChartCard>

                <ChartCard title="Status Absensi" hint="Distribusi seluruh catatan absensi">
                    {sumOf(attendanceStatus, 'count') <= 0 ? (
                        <EmptyBox text="Belum ada catatan absensi." />
                    ) : (
                        <ChartBox height={310}>
                            <ResponsiveContainer width="100%" height="100%">
                                <PieChart>
                                    <Pie data={attendanceStatus} dataKey="count" nameKey="status" cx="50%" cy="50%" innerRadius={56} outerRadius={88} paddingAngle={2}>
                                        {attendanceStatus.map((_, index) => <Cell key={index} fill={[VIZ.green, VIZ.sky, VIZ.amber, VIZ.purple, VIZ.primary][index % 5]} />)}
                                    </Pie>
                                    <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(value: any, name: any) => [`${num(value)} catatan`, String(name)]} />
                                    <Legend wrapperStyle={{ fontSize: 11 }} />
                                </PieChart>
                            </ResponsiveContainer>
                        </ChartBox>
                    )}
                </ChartCard>
            </div>

            <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
                <ChartCard title="Cuti & Izin per Jenis" hint="Jumlah pengajuan per jenis cuti">
                    <ChartBox height={260} empty={isEmptySeries(leaveByType, ['count'])}>
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={leaveByType} layout="vertical" margin={{ top: 5, right: 20, left: 8, bottom: 0 }}>
                                <CartesianGrid strokeDasharray="3 3" stroke="#E3E8F0" />
                                <XAxis type="number" tick={AXIS_TICK} allowDecimals={false} />
                                <YAxis type="category" dataKey="type" tick={AXIS_TICK} width={92} />
                                <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(value: any, name: any) => (String(name) === 'Hari' ? [`${num(value)} hari`, String(name)] : [`${num(value)} pengajuan`, String(name)])} />
                                <Legend wrapperStyle={{ fontSize: 11 }} />
                                <Bar dataKey="count" name="Pengajuan" fill={VIZ.purple} radius={[0, 4, 4, 0]} maxBarSize={20} />
                                <Bar dataKey="days" name="Hari" fill={VIZ.navy} radius={[0, 4, 4, 0]} maxBarSize={20} />
                            </BarChart>
                        </ResponsiveContainer>
                    </ChartBox>
                </ChartCard>

                <ChartCard title="Kontrak Kerja" hint="Kontrak aktif yang berakhir atau sudah berakhir">
                    {sumOf(contractData, 'value') <= 0 ? (
                        <EmptyBox text="Tidak ada kontrak yang perlu perhatian." />
                    ) : (
                        <ChartBox height={260}>
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart data={contractData} margin={{ top: 5, right: 12, left: -16, bottom: 0 }}>
                                    <CartesianGrid strokeDasharray="3 3" stroke="#E3E8F0" />
                                    <XAxis dataKey="label" tick={AXIS_TICK} interval={0} />
                                    <YAxis tick={AXIS_TICK} allowDecimals={false} />
                                    <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(value: any) => [`${num(value)} orang`, 'Jumlah']} />
                                    <Bar dataKey="value" name="Jumlah" fill={VIZ.amber} radius={[4, 4, 0, 0]} maxBarSize={38}>
                                        {contractData.map((_, index) => <Cell key={index} fill={[VIZ.primary, VIZ.amber, VIZ.amber, VIZ.navy][index % 4]} />)}
                                    </Bar>
                                </BarChart>
                            </ResponsiveContainer>
                        </ChartBox>
                    )}
                </ChartCard>

                <ChartCard title="Kasbon & Sertifikasi" hint="Posisi kasbon serta masa berlaku sertifikat awak">
                    <div className="space-y-3">
                        <div className="rounded-xl border border-[#E3E8F0] bg-[#F8FAFC] p-3">
                            <div className="flex items-center justify-between text-xs">
                                <span className="font-medium text-[#111827]">Kasbon dibayar</span>
                                <span className="font-semibold tabular-nums text-[#00205B]">{pct(kasbonPct)}</span>
                            </div>
                            <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#E3E8F0]">
                                <div className="h-full rounded-full bg-[#0F766E]" style={{ width: `${Math.min(100, Math.max(0, kasbonPct))}%` }} />
                            </div>
                            <div className="mt-2 grid grid-cols-2 gap-2 text-[11px] text-[#5B6474]">
                                <span>Terbayar: <strong className="text-[#111827]">{rp(kasbon.paid)}</strong></span>
                                <span className="text-right">Sisa: <strong className="text-[#BA0C2F]">{rp(kasbon.remaining)}</strong></span>
                            </div>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                            <MiniStat label="Kasbon Aktif" value={num(kasbon.active_count)} />
                            <MiniStat label="Total Kasbon" value={rp(kasbon.total_amount)} />
                            <MiniStat label="Sertifikat Kedaluwarsa" value={num(certifications.expired ?? summary.certs_expired)} tone={Number(certifications.expired ?? 0) > 0 ? 'danger' : undefined} />
                            <MiniStat label="Sertifikat 60 Hari" value={num(certifications.expiring_60 ?? summary.certs_expiring_60)} tone={Number(certifications.expiring_60 ?? 0) > 0 ? 'warning' : undefined} />
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                            <MiniStat label="Kontrak Sudah Berakhir" value={num(summary.contract_expired)} tone={Number(summary.contract_expired ?? 0) > 0 ? 'danger' : undefined} />
                            <MiniStat label="Kontrak <= 90 Hari" value={num(summary.contract_expiring_90)} tone={Number(summary.contract_expiring_90 ?? 0) > 0 ? 'warning' : undefined} />
                        </div>
                        <div className="text-[11px] text-[#5B6474]">
                            Tipe upah: {wageTypes.length > 0 ? wageTypes.map((w) => `${w.name ?? '-'} ${num(w.value)}`).join(' · ') : '-'}
                        </div>
                    </div>
                </ChartCard>
            </div>

            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                <ChartCard title="Distribusi Jabatan ABK" hint="Sepuluh jabatan dengan jumlah awak terbanyak">
                    <ChartBox height={300} empty={isEmptySeries(rankDist, ['value'])}>
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={rankDist} layout="vertical" margin={{ top: 5, right: 20, left: 12, bottom: 0 }}>
                                <CartesianGrid strokeDasharray="3 3" stroke="#E3E8F0" />
                                <XAxis type="number" tick={AXIS_TICK} allowDecimals={false} />
                                <YAxis type="category" dataKey="name" tick={AXIS_TICK} width={112} />
                                <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(value: any) => [`${num(value)} orang`, 'Jumlah']} />
                                <Bar dataKey="value" fill={VIZ.navy} radius={[0, 4, 4, 0]} maxBarSize={20} />
                            </BarChart>
                        </ResponsiveContainer>
                    </ChartBox>
                </ChartCard>

                <ChartCard title="Distribusi Departemen" hint="Karyawan kantor per departemen">
                    <ChartBox height={300} empty={isEmptySeries(deptDist, ['value'])}>
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={deptDist} layout="vertical" margin={{ top: 5, right: 20, left: 12, bottom: 0 }}>
                                <CartesianGrid strokeDasharray="3 3" stroke="#E3E8F0" />
                                <XAxis type="number" tick={AXIS_TICK} allowDecimals={false} />
                                <YAxis type="category" dataKey="name" tick={AXIS_TICK} width={120} />
                                <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(value: any) => [`${num(value)} orang`, 'Jumlah']} />
                                <Bar dataKey="value" fill={VIZ.teal} radius={[0, 4, 4, 0]} maxBarSize={20} />
                            </BarChart>
                        </ResponsiveContainer>
                    </ChartBox>
                </ChartCard>
            </div>

            <ChartCard title="Kontrak Mendekati Berakhir" hint="Kontrak aktif yang berakhir dalam 90 hari atau sudah melewati tanggal berakhir">
                {contractsUpcoming.length === 0 ? (
                    <EmptyBox text="Tidak ada kontrak yang berakhir dalam 90 hari." />
                ) : (
                    <Table
                        size="small"
                        pagination={false}
                        rowKey={(r: Row) => `${r.name}-${r.contract_end}`}
                        dataSource={contractsUpcoming}
                        scroll={{ x: 640 }}
                        columns={[
                            { title: 'Nama', dataIndex: 'name', key: 'name', render: (v: string) => <span className="font-medium text-[#111827]">{v}</span> },
                            { title: 'Kategori', dataIndex: 'category', key: 'category' },
                            { title: 'Hubungan Kerja', dataIndex: 'employment_type', key: 'employment_type' },
                            { title: 'Tanggal Berakhir', dataIndex: 'contract_end', key: 'contract_end' },
                            {
                                title: 'Sisa Hari', dataIndex: 'days_left', key: 'days_left', align: 'right' as const,
                                render: (v: number) => (
                                    <span className={Number(v) < 0 ? 'font-semibold text-[#BA0C2F]' : Number(v) <= 30 ? 'font-semibold text-[#B45309]' : 'text-[#5B6474]'}>
                                        {num(v)} hari
                                    </span>
                                ),
                            },
                        ]}
                    />
                )}
            </ChartCard>
        </div>
    );
}
