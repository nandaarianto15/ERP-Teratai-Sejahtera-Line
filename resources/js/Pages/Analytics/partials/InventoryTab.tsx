import { Table } from 'antd';
import { Bar, BarChart, CartesianGrid, Cell, ComposedChart, Legend, Line, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AXIS_TICK, ChartBox, ChartCard, EmptyBox, MiniStat, PIE_COLORS, TOOLTIP_STYLE, VIZ, compactNum, compactRp, isEmptySeries, num, rp, sumOf, type Row } from './shared';

export default function InventoryTab({ data }: { data: Record<string, any> }) {
    const inventory = data.inventory ?? {};
    const summary = inventory.summary ?? {};
    const categories: Row[] = inventory.categories ?? [];
    const locations: Row[] = inventory.locations ?? [];
    const lowStock: Row[] = inventory.low_stock_list ?? [];
    const movementMonthly: Row[] = inventory.movement_monthly ?? [];
    const movementByType: Row[] = inventory.movement_by_type ?? [];
    const bbmMonthly: Row[] = inventory.bbm_monthly ?? [];
    const bbmProducts: Row[] = inventory.bbm_products ?? [];

    const categoryValue = categories.map((c) => ({ name: c.label ?? c.category ?? '-', value: Number(c.value ?? 0) }));
    const locationChart = locations.map((l) => ({ name: l.name ?? '-', Nilai: Number(l.value ?? 0), Kuantitas: Number(l.qty ?? 0) }));
    const movementTypePie = movementByType.map((m) => ({ name: m.label ?? m.type ?? '-', value: Number(m.count ?? 0) }));

    return (
        <div className="space-y-5">
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-8">
                <MiniStat label="Item Inventory" value={num(summary.items)} />
                <MiniStat label="Nilai Stok" value={rp(summary.stock_value)} />
                <MiniStat label="Stok Menipis" value={num(summary.low_stock)} tone={Number(summary.low_stock ?? 0) > 0 ? 'warning' : undefined} />
                <MiniStat label="Stok Habis" value={num(summary.out_of_stock)} tone={Number(summary.out_of_stock ?? 0) > 0 ? 'danger' : undefined} />
                <MiniStat label="Stok BBM POS" value={`${num(summary.bbm_stock_liters, 2)} L`} />
                <MiniStat label="Penjualan BBM" value={rp(summary.bbm_sales_amount)} />
                <MiniStat label="Pembelian BBM" value={rp(summary.bbm_purchase_amount)} />
                <MiniStat label="Margin BBM" value={rp(summary.bbm_margin)} tone={Number(summary.bbm_margin ?? 0) >= 0 ? 'success' : 'danger'} />
            </div>

            <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
                <ChartCard title="Nilai Inventory per Kategori" hint="Kuantitas stok dikalikan harga satuan item">
                    {sumOf(categoryValue, 'value') <= 0 ? (
                        <EmptyBox text="Belum ada nilai stok inventory." />
                    ) : (
                        <ChartBox height={280}>
                            <ResponsiveContainer width="100%" height="100%">
                                <PieChart>
                                    <Pie data={categoryValue} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={54} outerRadius={86} paddingAngle={2}>
                                        {categoryValue.map((_, index) => <Cell key={index} fill={PIE_COLORS[index % PIE_COLORS.length]} />)}
                                    </Pie>
                                    <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(value: any, name: any) => [rp(value), String(name)]} />
                                    <Legend wrapperStyle={{ fontSize: 11 }} />
                                </PieChart>
                            </ResponsiveContainer>
                        </ChartBox>
                    )}
                </ChartCard>

                <ChartCard title="Nilai Stok per Lokasi" hint="Gudang kantor dan penyimpanan di kapal">
                    <ChartBox height={280} empty={isEmptySeries(locationChart, ['Nilai'])}>
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={locationChart} layout="vertical" margin={{ top: 5, right: 20, left: 10, bottom: 0 }}>
                                <CartesianGrid strokeDasharray="3 3" stroke="#E3E8F0" />
                                <XAxis type="number" tick={AXIS_TICK} tickFormatter={compactRp} />
                                <YAxis type="category" dataKey="name" tick={AXIS_TICK} width={122} />
                                <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(value: any) => [rp(value), 'Nilai Stok']} />
                                <Bar dataKey="Nilai" fill={VIZ.navy} radius={[0, 4, 4, 0]} maxBarSize={22} />
                            </BarChart>
                        </ResponsiveContainer>
                    </ChartBox>
                </ChartCard>

                <ChartCard title="Pergerakan Inventory per Tipe" hint="Jumlah transaksi masuk, keluar, transfer, dan penyesuaian">
                    {sumOf(movementTypePie, 'value') <= 0 ? (
                        <EmptyBox text="Belum ada pergerakan inventory." />
                    ) : (
                        <ChartBox height={280}>
                            <ResponsiveContainer width="100%" height="100%">
                                <PieChart>
                                    <Pie data={movementTypePie} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={54} outerRadius={86} paddingAngle={2}>
                                        {movementTypePie.map((_, index) => <Cell key={index} fill={[VIZ.green, VIZ.primary, VIZ.navy, VIZ.amber, VIZ.slate][index % 5]} />)}
                                    </Pie>
                                    <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(value: any, name: any) => [`${num(value)} transaksi`, String(name)]} />
                                    <Legend wrapperStyle={{ fontSize: 11 }} />
                                </PieChart>
                            </ResponsiveContainer>
                        </ChartBox>
                    )}
                </ChartCard>
            </div>

            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                <ChartCard title="Tren Pergerakan Inventory Bulanan" hint="Jumlah transaksi inventory per bulan">
                    <ChartBox height={290} empty={isEmptySeries(movementMonthly, ['total'])}>
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={movementMonthly} margin={{ top: 8, right: 12, left: -14, bottom: 0 }}>
                                <CartesianGrid strokeDasharray="3 3" stroke="#E3E8F0" />
                                <XAxis dataKey="label" tick={AXIS_TICK} interval="preserveStartEnd" />
                                <YAxis tick={AXIS_TICK} allowDecimals={false} />
                                <Tooltip contentStyle={TOOLTIP_STYLE} />
                                <Legend wrapperStyle={{ fontSize: 12 }} />
                                <Bar dataKey="masuk" name="Masuk" stackId="mv" fill={VIZ.green} maxBarSize={34} />
                                <Bar dataKey="keluar" name="Keluar" stackId="mv" fill={VIZ.primary} maxBarSize={34} />
                                <Bar dataKey="transfer" name="Transfer" stackId="mv" fill={VIZ.navy} maxBarSize={34} />
                                <Bar dataKey="penyesuaian" name="Penyesuaian" stackId="mv" fill={VIZ.amber} maxBarSize={34} />
                            </BarChart>
                        </ResponsiveContainer>
                    </ChartBox>
                </ChartCard>

                <ChartCard title="Volume BBM POS Bulanan" hint="Liter penjualan dan pembelian bahan bakar">
                    <ChartBox height={290} empty={isEmptySeries(bbmMonthly, ['sales_liters', 'purchase_liters'])}>
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={bbmMonthly} margin={{ top: 8, right: 12, left: -8, bottom: 0 }}>
                                <CartesianGrid strokeDasharray="3 3" stroke="#E3E8F0" />
                                <XAxis dataKey="label" tick={AXIS_TICK} interval="preserveStartEnd" />
                                <YAxis tick={AXIS_TICK} tickFormatter={compactNum} width={62} />
                                <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(value: any, name: any) => [`${num(value, 2)} L`, String(name)]} />
                                <Legend wrapperStyle={{ fontSize: 12 }} />
                                <Bar dataKey="sales_liters" name="Penjualan" fill={VIZ.primary} radius={[4, 4, 0, 0]} maxBarSize={32} />
                                <Bar dataKey="purchase_liters" name="Pembelian" fill={VIZ.navy} radius={[4, 4, 0, 0]} maxBarSize={32} />
                            </BarChart>
                        </ResponsiveContainer>
                    </ChartBox>
                </ChartCard>
            </div>

            <ChartCard title="Nilai Transaksi & Margin BBM POS" hint="Nilai penjualan, pembelian, dan margin per bulan">
                <ChartBox height={300} empty={isEmptySeries(bbmMonthly, ['sales_amount', 'purchase_amount', 'margin'])}>
                    <ResponsiveContainer width="100%" height="100%">
                        <ComposedChart data={bbmMonthly} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#E3E8F0" />
                            <XAxis dataKey="label" tick={AXIS_TICK} interval="preserveStartEnd" />
                            <YAxis tick={AXIS_TICK} tickFormatter={compactRp} width={72} />
                            <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(value: any, name: any) => [rp(value), String(name)]} />
                            <Legend wrapperStyle={{ fontSize: 12 }} />
                            <Bar dataKey="sales_amount" name="Nilai Penjualan" fill={VIZ.green} radius={[4, 4, 0, 0]} maxBarSize={34} />
                            <Bar dataKey="purchase_amount" name="Nilai Pembelian" fill={VIZ.navy} radius={[4, 4, 0, 0]} maxBarSize={34} />
                            <Line type="monotone" dataKey="margin" name="Margin" stroke={VIZ.primary} strokeWidth={2.5} dot={{ r: 3 }} />
                        </ComposedChart>
                    </ResponsiveContainer>
                </ChartBox>
            </ChartCard>

            <div className="grid grid-cols-1 gap-4">
                <ChartCard title="Produk BBM POS" hint="Stok, harga, penjualan, dan pembelian per produk">
                    {bbmProducts.length === 0 ? (
                        <EmptyBox text="Belum ada produk BBM." />
                    ) : (
                        <div className="overflow-x-auto">
                            <Table
                                size="small"
                                pagination={false}
                                rowKey={(r: Row) => String(r.id ?? r.code ?? r.name)}
                                dataSource={bbmProducts}
                                scroll={{ x: 1080 }}
                                columns={[
                                    { title: 'Kode', dataIndex: 'code', key: 'code', width: 90 },
                                    { title: 'Produk', dataIndex: 'name', key: 'name', render: (v: string) => <span className="font-medium text-[#111827]">{v}</span> },
                                    { title: 'Stok (L)', dataIndex: 'stock_liters', key: 'stock_liters', align: 'right' as const, render: (v: number) => num(v, 2) },
                                    { title: 'Min (L)', dataIndex: 'min_stock', key: 'min_stock', align: 'right' as const, render: (v: number) => num(v, 2) },
                                    { title: 'Harga Jual', dataIndex: 'price_per_liter', key: 'price_per_liter', align: 'right' as const, render: (v: number) => rp(v) },
                                    { title: 'Harga Modal', dataIndex: 'cost_per_liter', key: 'cost_per_liter', align: 'right' as const, render: (v: number) => rp(v) },
                                    { title: 'Penjualan (L)', dataIndex: 'sales_liters', key: 'sales_liters', align: 'right' as const, render: (v: number) => num(v, 2) },
                                    { title: 'Nilai Jual', dataIndex: 'sales_amount', key: 'sales_amount', align: 'right' as const, render: (v: number) => rp(v) },
                                    { title: 'Pembelian (L)', dataIndex: 'purchase_liters', key: 'purchase_liters', align: 'right' as const, render: (v: number) => num(v, 2) },
                                    { title: 'Nilai Beli', dataIndex: 'purchase_amount', key: 'purchase_amount', align: 'right' as const, render: (v: number) => rp(v) },
                                    {
                                        title: 'Status', dataIndex: 'low', key: 'low',
                                        render: (low: boolean) => (
                                            <span className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${low ? 'bg-[#FDF2F4] text-[#BA0C2F]' : 'bg-[#F0FDF4] text-[#15803D]'}`}>
                                                {low ? 'Menipis' : 'Aman'}
                                            </span>
                                        ),
                                    },
                                ]}
                            />
                        </div>
                    )}
                </ChartCard>

                <ChartCard title="Daftar Stok Menipis" hint="Item inventory pada atau di bawah stok minimum">
                    {lowStock.length === 0 ? (
                        <EmptyBox text="Semua stok inventory berada di atas batas minimum." />
                    ) : (
                        <div className="overflow-x-auto">
                            <Table
                                size="small"
                                pagination={false}
                                rowKey={(r: Row) => String(r.id ?? r.sku)}
                                dataSource={lowStock}
                                scroll={{ x: 860 }}
                                columns={[
                                    { title: 'SKU', dataIndex: 'sku', key: 'sku', width: 110 },
                                    { title: 'Nama Item', dataIndex: 'name', key: 'name', render: (v: string) => <span className="font-medium text-[#111827]">{v}</span> },
                                    { title: 'Kategori', dataIndex: 'category', key: 'category' },
                                    { title: 'Stok', dataIndex: 'qty', key: 'qty', align: 'right' as const, render: (v: number, r: Row) => `${num(v, 2)} ${r.unit ?? ''}` },
                                    { title: 'Minimum', dataIndex: 'min_stock', key: 'min_stock', align: 'right' as const, render: (v: number) => num(v, 2) },
                                    { title: 'Harga Satuan', dataIndex: 'unit_price', key: 'unit_price', align: 'right' as const, render: (v: number) => rp(v) },
                                    { title: 'Nilai Stok', dataIndex: 'value', key: 'value', align: 'right' as const, render: (v: number) => rp(v) },
                                    {
                                        title: 'Status', key: 'status',
                                        render: (_: any, r: Row) => (
                                            <span className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${r.out ? 'bg-[#FDF2F4] text-[#BA0C2F]' : 'bg-[#FFFBEB] text-[#B45309]'}`}>
                                                {r.out ? 'Habis' : 'Menipis'}
                                            </span>
                                        ),
                                    },
                                ]}
                            />
                        </div>
                    )}
                </ChartCard>
            </div>
        </div>
    );
}
