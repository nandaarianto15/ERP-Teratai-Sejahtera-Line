import { Link } from '@inertiajs/react';
import {
    AlertTriangle,
    ArrowDownToLine,
    ArrowRightLeft,
    Boxes,
    Fuel,
    PackageSearch,
    ReceiptText,
    Ship,
    Truck,
    Warehouse,
} from 'lucide-react';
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
    compactMoney,
    money,
    num,
    shortDate,
} from './shared';

export default function InventoryDashboard({ data, user }: { data: any; user: any }) {
    const s = data.stats ?? {};

    return (
        <>
            <DashHero
                eyebrow="Dashboard Inventory"
                title={`Selamat datang, ${user?.name ?? 'Inventory'}`}
                subtitle="Pantau stok gudang kantor & kapal, pergerakan barang, serta stok dan transaksi BBM POS. Pastikan stok minimum selalu terpantau."
                icon={Boxes}
                accent="#B45309"
                right={
                    <div className="flex flex-wrap gap-2">
                        <Link href="/inventory?tab=katalog" className="inline-flex items-center gap-1.5 rounded-lg bg-[#BA0C2F] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#8E0924]">
                            <Boxes size={14} /> Katalog
                        </Link>
                        <Link href="/inventory?tab=bbm" className="inline-flex items-center gap-1.5 rounded-lg border border-[#E3E8F0] bg-white px-3.5 py-2 text-xs font-semibold text-[#111827] transition-colors hover:border-[#BA0C2F]/40">
                            <Fuel size={14} /> BBM POS
                        </Link>
                    </div>
                }
            />

            <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-6">
                <StatCard label="Jenis Barang" value={num(s.items_total)} sub={`${num(s.items_qty, 1)} unit total stok`} icon={Boxes} tone="navy" href="/inventory?tab=katalog" />
                <StatCard label="Nilai Stok" value={compactMoney(s.stock_value)} sub="Harga satuan × stok saat ini" icon={ReceiptText} tone="success" href="/inventory?tab=gudang" />
                <StatCard label="Stok Menipis" value={num(s.low_stock)} sub="Qty ≤ stok minimum" icon={AlertTriangle} tone={s.low_stock > 0 ? 'danger' : 'success'} href="/inventory?tab=gudang" />
                <StatCard label="Stok BBM" value={`${num(s.bbm_stock_liters, 0)} L`} sub={`${num(s.bbm_low_stock)} produk di bawah minimum`} icon={Fuel} tone={s.bbm_low_stock > 0 ? 'warning' : 'navy'} href="/inventory?tab=bbm" />
                <StatCard label="Penjualan BBM Bulan Ini" value={compactMoney(s.bbm_sales_month)} sub={`${num(s.bbm_liters_month, 0)} liter tersalurkan`} icon={ArrowRightLeft} tone="primary" href="/inventory?tab=bbm" />
                <StatCard label="Mutasi Bulan Ini" value={num(s.movements_month)} sub={`${num(s.expiring_batches)} batch segera kedaluwarsa`} icon={Truck} tone="warning" href="/inventory?tab=pergerakan" />
            </div>

            <div className="mb-5 grid grid-cols-1 gap-4 xl:grid-cols-3">
                <Panel
                    className="xl:col-span-2"
                    title="Peringatan Stok Menipis"
                    description="Barang dengan jumlah stok saat ini sama atau di bawah stok minimum"
                    action={<SeeAll href="/inventory?tab=gudang" />}
                >
                    {(data.lowStock ?? []).length ? (
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            {data.lowStock.map((i: any) => {
                                const pct = i.min_stock > 0 ? Math.min(100, (i.qty / i.min_stock) * 100) : 100;
                                return (
                                    <div key={i.id} className="rounded-xl border border-[#F3D2D9] bg-[#FDF9FA] p-3">
                                        <div className="flex items-start justify-between gap-2">
                                            <div className="min-w-0">
                                                <p className="truncate text-[12.5px] font-semibold text-[#111827]">{i.name}</p>
                                                <p className="font-mono text-[10.5px] text-[#5B6474]">{i.sku}</p>
                                            </div>
                                            <StatusPill tone="danger">Menipis</StatusPill>
                                        </div>
                                        <div className="mt-2.5 flex items-center gap-2">
                                            <ProgressBar value={pct} tone="danger" />
                                            <span className="shrink-0 text-[11px] font-semibold tabular-nums text-[#111827]">{num(i.qty, 1)} / {num(i.min_stock, 1)} {i.unit}</span>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    ) : (
                        <EmptyLine>Semua stok berada di atas batas minimum.</EmptyLine>
                    )}
                </Panel>

                <Panel title="Stok BBM per Produk" description="Stok saat ini dibanding stok minimum" action={<SeeAll href="/inventory?tab=bbm" />}>
                    <div className="space-y-3">
                        {(data.bbmProducts ?? []).map((p: any) => {
                            const low = p.stock_liters <= p.min_stock;
                            return (
                                <div key={p.id} className="rounded-xl border border-[#E3E8F0] p-3">
                                    <div className="flex items-start justify-between gap-2">
                                        <div>
                                            <p className="text-[12.5px] font-semibold text-[#111827]">{p.name}</p>
                                            <p className="font-mono text-[10.5px] text-[#5B6474]">{p.code}</p>
                                        </div>
                                        <StatusPill tone={low ? 'danger' : 'success'}>{low ? 'Menipis' : 'Aman'}</StatusPill>
                                    </div>
                                    <div className="mt-2 flex items-center gap-2">
                                        <ProgressBar value={p.min_stock > 0 ? Math.min(100, (p.stock_liters / (p.min_stock * 2)) * 100) : 100} tone={low ? 'danger' : 'success'} />
                                        <span className="shrink-0 text-[11px] font-semibold tabular-nums text-[#111827]">{num(p.stock_liters, 0)} L</span>
                                    </div>
                                    <p className="mt-1 text-[10.5px] text-[#5B6474]">Minimum: {num(p.min_stock, 0)} L</p>
                                </div>
                            );
                        })}
                        {(data.bbmProducts ?? []).length === 0 && <EmptyLine>Belum ada produk BBM.</EmptyLine>}
                    </div>
                </Panel>
            </div>

            <div className="mb-5 grid grid-cols-1 gap-4 xl:grid-cols-2">
                <Panel title="Sebaran Stok per Lokasi" description="Nilai dan jumlah stok di gudang kantor vs kapal" action={<SeeAll href="/inventory?tab=gudang" />}>
                    <div className="space-y-4">
                        {(data.locations ?? []).map((loc: any) => {
                            const totalQty = (data.locations ?? []).reduce((acc: number, l: any) => acc + Number(l.qty ?? 0), 0) || 1;
                            return (
                                <div key={loc.key} className="rounded-xl border border-[#E3E8F0] p-3">
                                    <div className="flex items-center justify-between gap-2">
                                        <div>
                                            <p className="text-[13px] font-semibold text-[#111827]">{loc.label}</p>
                                            <p className="text-[11px] text-[#5B6474]">Nilai stok {compactMoney(loc.value)}</p>
                                        </div>
                                        <span className="text-[13px] font-semibold tabular-nums text-[#111827]">{num(loc.qty, 1)} unit</span>
                                    </div>
                                    <div className="mt-2.5">
                                        <ProgressBar value={(Number(loc.qty ?? 0) / totalQty) * 100} tone={loc.key === 'kapal' ? 'navy' : 'success'} />
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </Panel>
                <Panel title="Ringkasan BBM POS" description="Stok, penjualan, dan pembelian bulan berjalan" action={<SeeAll href="/inventory?tab=bbm" />}>
                    <div className="grid grid-cols-2 gap-3">
                        <div className="rounded-xl bg-[#F8FAFC] p-3">
                            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#5B6474]">Stok BBM</p>
                            <p className="mt-1 text-lg font-semibold tabular-nums text-[#111827]">{num(s.bbm_stock_liters, 0)} L</p>
                        </div>
                        <div className="rounded-xl bg-[#F8FAFC] p-3">
                            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#5B6474]">Nilai Stok BBM</p>
                            <p className="mt-1 text-lg font-semibold tabular-nums text-[#111827]">{compactMoney(s.bbm_stock_value)}</p>
                        </div>
                        <div className="rounded-xl border border-[#E3E8F0] p-3">
                            <p className="text-[10.5px] text-[#5B6474]">Penjualan Bulan Ini</p>
                            <p className="mt-1 text-base font-semibold tabular-nums text-[#15803D]">{compactMoney(s.bbm_sales_month)}</p>
                            <p className="text-[10.5px] text-[#5B6474]">{num(s.bbm_liters_month, 0)} liter</p>
                        </div>
                        <div className="rounded-xl border border-[#E3E8F0] p-3">
                            <p className="text-[10.5px] text-[#5B6474]">Pembelian Bulan Ini</p>
                            <p className="mt-1 text-base font-semibold tabular-nums text-[#BA0C2F]">{compactMoney(s.bbm_purchase_month)}</p>
                            <p className="text-[10.5px] text-[#5B6474]">{num(s.bbm_low_stock)} produk di bawah minimum</p>
                        </div>
                    </div>
                </Panel>
            </div>

            <div className="mb-5 grid grid-cols-1 gap-4 xl:grid-cols-3">
                <Panel title="Mutasi Barang Terbaru" description="Transfer, masuk, keluar & penyesuaian stok" action={<SeeAll href="/inventory?tab=pergerakan" />}>
                    {(data.movements ?? []).length ? (
                        <ul className="divide-y divide-[#F1F4F8]">
                            {data.movements.map((m: any) => (
                                <li key={m.id} className="flex items-start justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                                    <div className="min-w-0">
                                        <p className="truncate text-[12.5px] font-semibold text-[#111827]">{m.item_name}</p>
                                        <p className="truncate text-[11px] text-[#5B6474]">
                                            {m.type} · {m.from_location ?? '-'} → {m.to_location ?? '-'}
                                        </p>
                                        <p className="font-mono text-[10px] text-[#8A94A6]">{shortDate(m.movement_date)} · {m.user_name ?? '-'}</p>
                                    </div>
                                    <span className="shrink-0 text-[12.5px] font-semibold tabular-nums text-[#111827]">{num(m.qty, 1)} {m.unit ?? ''}</span>
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <EmptyLine>Belum ada mutasi stok.</EmptyLine>
                    )}
                </Panel>

                <Panel title="Transaksi BBM Terbaru" description="Penjualan & pembelian BBM POS" action={<SeeAll href="/inventory?tab=bbm" />}>
                    {(data.bbmTransactions ?? []).length ? (
                        <ul className="divide-y divide-[#F1F4F8]">
                            {data.bbmTransactions.map((t: any) => (
                                <li key={t.id} className="flex items-start justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                                    <div className="min-w-0">
                                        <p className="truncate text-[12.5px] font-semibold text-[#111827]">{t.product_name}</p>
                                        <p className="truncate text-[11px] text-[#5B6474]">{t.type === 'sale' ? 'Penjualan' : 'Pembelian'} · {t.party_name || '-'}</p>
                                        <p className="font-mono text-[10px] text-[#8A94A6]">{shortDate(t.date)} · {num(t.qty_liters, 1)} L</p>
                                    </div>
                                    <span className="shrink-0 text-[12.5px] font-semibold tabular-nums text-[#111827]">{compactMoney(t.total)}</span>
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <EmptyLine>Belum ada transaksi BBM.</EmptyLine>
                    )}
                </Panel>

                <Panel title="Aktivitas Inventory Terbaru" description="Jejak audit modul inventory & BBM">
                    <ActivityList items={data.recentActivities ?? []} empty="Belum ada aktivitas inventory." />
                </Panel>
            </div>

            <Panel title="Akses Cepat" description="Shortcut tanggung jawab Inventory">
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
                    <Shortcut href="/inventory?tab=katalog" label="Katalog Barang" description="Master item & stok minimum" icon={Boxes} tone="primary" />
                    <Shortcut href="/inventory?tab=bbm" label="BBM POS" description="Stok & transaksi BBM" icon={Fuel} tone="warning" />
                    <Shortcut href="/inventory?tab=terima_keluar" label="Terima & Keluar" description="Barang masuk/keluar" icon={Truck} tone="success" />
                    <Shortcut href="/inventory?tab=gudang" label="Stok per Gudang" description="Kantor & kapal" icon={Warehouse} tone="navy" />
                    <Shortcut href="/inventory?tab=pergerakan" label="Pergerakan" description="Riwayat mutasi stok" icon={ReceiptText} tone="neutral" />
                    <Shortcut href="/laporan" label="Laporan" description="Laporan dokumen & operasional" icon={PackageSearch} tone="primary" />
                    <Shortcut href="/armada" label="Armada" description="Lihat kapal (hanya lihat)" icon={Ship} tone="navy" />
                    <Shortcut href="/analytics" label="Analytics Inventory" description="Analisis stok & BBM" icon={ArrowDownToLine} tone="success" />
                </div>
            </Panel>
        </>
    );
}
