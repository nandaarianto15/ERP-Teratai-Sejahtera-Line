import PageHeader from '@/Components/ui/PageHeader';
import FilterPanel, { FilterActionLabel, FilterField } from '@/Components/ui/FilterPanel';
import TabNav from '@/Components/ui/TabNav';
import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { formatDateTime } from '@/lib/format';
import { type PageProps } from '@/types';
import { Head, router } from '@inertiajs/react';
import { Button, Checkbox, Modal, Select } from 'antd';
import {
    Activity,
    Boxes,
    CalendarCheck,
    CalendarDays,
    Download,
    FileSpreadsheet,
    FileText,
    Fuel,
    Landmark,
    RefreshCw,
    Search,
    Ship,
    TrendingUp,
    Users,
    Wallet,
} from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import DocumentsTab from './partials/DocumentsTab';
import FinanceTab from './partials/FinanceTab';
import HrTab from './partials/HrTab';
import InventoryTab from './partials/InventoryTab';
import OperationsTab from './partials/OperationsTab';
import OverviewTab from './partials/OverviewTab';
import { KpiCard, Panel, pct, rp } from './partials/shared';

type ExportLabel = {
    key: string;
    label: string;
    filename: string;
    description: string;
};

type PageAnalyticsProps = PageProps<{
    analytics: Record<string, any>;
    filters: { vessel_id: number; from: string; to: string };
    vessels: Array<{ id: number; vessel_name: string; vessel_type?: string | null }>;
    exportLabels: ExportLabel[];
    allowedTabs?: string[];
    canFullExport?: boolean;
    canBatch?: boolean;
    exportUrls: { pdf: string; xlsx: string; batch: string; labels: Record<string, string> };
}>;

function localDate(d: Date): string {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
}

function presetRange(key: 'month' | '3m' | '6m' | 'ytd'): { from: string; to: string } {
    const now = new Date();
    const to = localDate(now);
    if (key === 'ytd') return { from: `${now.getFullYear()}-01-01`, to };
    const monthsBack = key === 'month' ? 0 : key === '3m' ? 2 : 5;
    const start = new Date(now.getFullYear(), now.getMonth() - monthsBack, 1);
    return { from: localDate(start), to };
}

export default function AnalyticsIndex({
    analytics,
    filters,
    vessels,
    exportLabels = [],
    allowedTabs = ['ringkasan', 'keuangan', 'operasional', 'sdm', 'inventory', 'dokumen'],
    canFullExport = true,
    canBatch = false,
    exportUrls,
}: PageAnalyticsProps) {
    const [tab, setTab] = useState(allowedTabs[0] ?? 'ringkasan');
    const [vesselId, setVesselId] = useState<string>(filters.vessel_id ? String(filters.vessel_id) : 'all');
    const [from, setFrom] = useState(filters.from);
    const [to, setTo] = useState(filters.to);
    const [loading, setLoading] = useState(false);
    const [pdfOpen, setPdfOpen] = useState(false);
    const [showDateRange, setShowDateRange] = useState(false);
    const [selectedLabels, setSelectedLabels] = useState<string[]>(exportLabels.map((l) => l.key));

    useEffect(() => {
        if (!allowedTabs.includes(tab)) {
            setTab(allowedTabs[0] ?? 'ringkasan');
        }
    }, [allowedTabs.join(',')]);

    useEffect(() => {
        setVesselId(filters.vessel_id ? String(filters.vessel_id) : 'all');
        setFrom(filters.from);
        setTo(filters.to);
    }, [filters.vessel_id, filters.from, filters.to]);

    useEffect(() => {
        const removeStart = router.on('start', () => setLoading(true));
        const removeFinish = router.on('finish', () => setLoading(false));
        return () => {
            removeStart();
            removeFinish();
        };
    }, []);

    const meta = analytics.meta ?? {};
    const overview = analytics.overview ?? {};
    const finance = analytics.finance ?? {};
    const operations = analytics.operations ?? {};
    const hr = analytics.hr ?? {};
    const inventory = analytics.inventory ?? {};
    const documents = analytics.documents ?? {};

    const apply = (nextFrom = from, nextTo = to, nextVessel = vesselId) => {
        router.get(
            '/analytics',
            {
                vessel_id: nextVessel === 'all' ? undefined : nextVessel,
                from: nextFrom || undefined,
                to: nextTo || undefined,
            },
            { preserveState: true, preserveScroll: true },
        );
    };

    const applyPreset = (key: 'month' | '3m' | '6m' | 'ytd') => {
        const range = presetRange(key);
        setFrom(range.from);
        setTo(range.to);
        apply(range.from, range.to, vesselId);
    };

    const hasOverview = Boolean(overview && Object.keys(overview).length > 0);
    const tabs = useMemo(
        () => [
            { key: 'ringkasan', label: 'Ringkasan', icon: Activity },
            { key: 'keuangan', label: 'Keuangan', icon: Wallet },
            { key: 'operasional', label: 'Operasional & Armada', icon: Ship },
            { key: 'sdm', label: 'SDM & Payroll', icon: Users },
            { key: 'inventory', label: 'Inventory & BBM', icon: Boxes },
            { key: 'dokumen', label: 'Dokumen', icon: FileText },
        ].filter((t) => allowedTabs.includes(t.key)),
        [allowedTabs.join(',')],
    );

    const triggerDownload = (url: string) => {
        window.location.href = url;
    };
    const exportXlsx = () => {
        triggerDownload(exportUrls.xlsx);
    };

    const toggleLabel = (key: string) => {
        setSelectedLabels((prev) => (prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key]));
    };
    const allLabelsSelected = exportLabels.length > 0 && selectedLabels.length === exportLabels.length;
    const toggleAllLabels = () => {
        setSelectedLabels(allLabelsSelected ? [] : exportLabels.map((label) => label.key));
    };
    const batchDownloadUrl = () => {
        const params = new URLSearchParams();
        if (filters.vessel_id) params.set('vessel_id', String(filters.vessel_id));
        if (filters.from) params.set('from', filters.from);
        if (filters.to) params.set('to', filters.to);
        selectedLabels.forEach((key) => params.append('labels[]', key));
        return `${exportUrls.batch}?${params.toString()}`;
    };

    const kpis: Array<{
        label: string;
        value: ReactNode;
        sub?: ReactNode;
        icon: any;
        tone?: 'neutral' | 'primary' | 'navy' | 'success' | 'warning' | 'info';
        delta?: number | null;
        deltaInvert?: boolean;
    }> = [
        {
            label: 'Pendapatan',
            value: rp(overview.revenue),
            sub: `${formatDateTime(meta.generated_at)} · ${meta.period_label ?? '-'}`,
            icon: TrendingUp,
            tone: 'primary',
            delta: overview.revenue_delta,
        },
        {
            label: 'Laba Bersih',
            value: rp(overview.profit),
            sub: `Margin ${overview.margin !== null && overview.margin !== undefined ? pct(overview.margin) : '-'}`,
            icon: TrendingUp,
            tone: Number(overview.profit ?? 0) >= 0 ? 'success' : 'primary',
            delta: overview.profit_delta,
        },
        {
            label: 'Saldo Kas & Bank',
            value: overview.cash_balance === null || overview.cash_balance === undefined ? 'Terbatas' : rp(overview.cash_balance),
            sub: `Arus kas bersih ${rp(overview.cash_burn)}`,
            icon: Landmark,
            tone: 'navy',
        },
        {
            label: 'Piutang Usaha',
            value: rp(overview.receivables),
            sub: `${formatDateTime(meta.generated_at)} · ${meta.vessel_name ?? 'Semua Kapal'}`,
            icon: Wallet,
            tone: Number(overview.receivables ?? 0) > 0 ? 'warning' : 'neutral',
        },
        {
            label: 'Hutang Usaha',
            value: rp(overview.payables),
            sub: `${finance.summary?.bill_count ?? 0} tagihan periode ini`,
            icon: Wallet,
            tone: Number(overview.payables ?? 0) > 0 ? 'warning' : 'neutral',
        },
        {
            label: 'Nilai Inventory',
            value: rp(overview.inventory_value),
            sub: `${overview.inventory_low_stock ?? 0} item stok menipis`,
            icon: Boxes,
            tone: 'info',
        },
        {
            label: 'Payroll Bersih',
            value: rp(overview.payroll_net),
            sub: `${overview.workforce_active ?? 0} dari ${overview.workforce_total ?? 0} tenaga kerja aktif`,
            icon: Users,
            tone: 'navy',
            delta: overview.payroll_delta,
        },
        {
            label: 'Tingkat Kehadiran',
            value: pct(overview.attendance_rate),
            sub: `${hr.attendance?.hadir ?? 0} kehadiran · ${hr.attendance?.late ?? 0} terlambat`,
            icon: CalendarCheck,
            tone: Number(overview.attendance_rate ?? 0) >= 90 ? 'success' : 'warning',
        },
    ];

    const secondary: Array<{ label: string; value: string; sub: string; icon: any; tone?: 'neutral' | 'primary' | 'navy' | 'success' | 'warning' | 'info' }> = [
        {
            label: 'Operasional Voyage',
            value: `${operations.summary?.voyages_completed ?? 0} selesai`,
            sub: `${operations.summary?.voyages_total ?? 0} voyage · ${operations.summary?.voyages_delayed ?? 0} terlambat`,
            icon: Ship,
            tone: 'navy',
        },
        {
            label: 'Konsumsi BBM Kapal',
            value: `${Number(operations.summary?.fuel_liters ?? 0).toLocaleString('id-ID', { maximumFractionDigits: 1 })} L`,
            sub: `${rp(operations.summary?.fuel_cost)} · ${operations.summary?.fuel_anomalies ?? 0} anomali`,
            icon: Fuel,
            tone: Number(operations.summary?.fuel_anomalies ?? 0) > 0 ? 'warning' : 'info',
        },
        {
            label: 'Stok BBM POS',
            value: `${Number(overview.bbm_stock_liters ?? 0).toLocaleString('id-ID', { maximumFractionDigits: 2 })} L`,
            sub: `Margin ${rp(overview.bbm_margin)}`,
            icon: Fuel,
            tone: 'info',
        },
        {
            label: 'Dokumen Terverifikasi',
            value: pct(overview.documents_verified_pct),
            sub: `${overview.documents_total ?? 0} dokumen aktif · ${overview.documents_expired ?? 0} kedaluwarsa`,
            icon: FileText,
            tone: Number(overview.documents_expired ?? 0) > 0 ? 'primary' : 'success',
        },
    ];

    return (
        <AuthenticatedLayout>
            <Head title="Analitik" />

            <PageHeader
                eyebrow="Analitik & Intelijen Bisnis"
                title="Analitik"
                description="Pantau kinerja keuangan, operasional, armada, SDM, inventory, BBM, dan dokumen dalam satu tampilan. Seluruh angka dihitung langsung dari data sistem."
                actions={
                    <>
                        <Button
                            icon={<RefreshCw size={14} className={loading ? 'animate-spin' : ''} />}
                            onClick={() => apply()}
                            loading={loading}
                        >
                            Muat Ulang
                        </Button>
                        <Button icon={<FileText size={14} />} onClick={() => setPdfOpen(true)}>
                            Ekspor PDF
                        </Button>
                        {canFullExport && (
                            <Button
                                type="primary"
                                icon={<FileSpreadsheet size={14} />}
                                onClick={exportXlsx}
                                style={{ background: '#1D4E9E', borderColor: '#1D4E9E' }}
                            >
                                Ekspor Excel
                            </Button>
                        )}
                    </>
                }
            />

                        <FilterPanel
                title="Filter Analitik"
                hint="Pilih kapal, periode cepat, atau atur rentang tanggal khusus"
                activeCount={(vesselId !== 'all' ? 1 : 0) + (showDateRange ? 1 : 0)}
                onReset={() => {
                    setVesselId('all');
                    setShowDateRange(false);
                    apply('', '', 'all');
                }}
            >
                <div className="flex flex-wrap items-end gap-3">
                    <FilterField label="Kapal" className="w-full sm:w-[200px]">
                        <Select
                            value={vesselId}
                            onChange={setVesselId}
                            className="w-full"
                            options={[
                                { value: 'all', label: 'Semua Kapal' },
                                ...vessels.map((v) => ({ value: String(v.id), label: v.vessel_name })),
                            ]}
                        />
                    </FilterField>
                    <FilterField label="Periode cepat" className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                            {([
                                ['month', 'Bulan Ini'],
                                ['3m', '3 Bulan'],
                                ['6m', '6 Bulan'],
                                ['ytd', 'Tahun Ini'],
                            ] as const).map(([key, label]) => (
                                <button
                                    key={key}
                                    type="button"
                                    onClick={() => applyPreset(key)}
                                    className="h-10 whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-white px-3.5 text-xs font-semibold text-[#0F172A] transition-colors hover:border-primary/40 hover:bg-[#EEF4FC] hover:text-primary"
                                >
                                    {label}
                                </button>
                            ))}
                            <Button
                                icon={<CalendarDays size={14} />}
                                onClick={() => setShowDateRange((v) => !v)}
                                className="h-10"
                                type={showDateRange ? 'primary' : 'default'}
                                ghost={showDateRange}
                            >
                                {showDateRange ? 'Tutup Tanggal' : 'Pilih Tanggal'}
                            </Button>
                        </div>
                    </FilterField>
                    <FilterField label={<FilterActionLabel />}>
                        <Button type="primary" icon={<Search size={15} />} onClick={() => apply()} className="h-10 w-full px-6 sm:w-auto">
                            Terapkan Filter
                        </Button>
                    </FilterField>
                </div>

                {showDateRange && (
                    <div className="mt-3 flex flex-wrap items-end gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                        <FilterField label="Dari tanggal" className="w-full sm:w-[170px]">
                            <input
                                type="date"
                                value={from}
                                onChange={(e) => setFrom(e.target.value)}
                                className="h-10 w-full rounded-[10px] border border-hairline bg-white px-3 text-[13.5px] text-ink transition focus:border-primary focus:outline-none focus:ring-[3px] focus:ring-primary/10"
                            />
                        </FilterField>
                        <FilterField label="Sampai tanggal" className="w-full sm:w-[170px]">
                            <input
                                type="date"
                                value={to}
                                onChange={(e) => setTo(e.target.value)}
                                className="h-10 w-full rounded-[10px] border border-hairline bg-white px-3 text-[13.5px] text-ink transition focus:border-primary focus:outline-none focus:ring-[3px] focus:ring-primary/10"
                            />
                        </FilterField>
                        <p className="pb-2.5 text-[11px] text-[#8796AA]">Rentang analisis maksimal 24 bulan.</p>
                    </div>
                )}

                <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-[#EEF2F7] pt-3 text-[11px] text-[#5B6B82]">
                    <span>Periode: <strong className="font-medium text-[#0F172A]">{meta.period_label ?? '-'}</strong></span>
                    <span>Cakupan: <strong className="font-medium text-[#0F172A]">{meta.vessel_name ?? 'Semua Kapal'}</strong></span>
                    <span className="text-[#8796AA]">Dibuat {meta.generated_at ?? '-'} oleh {meta.generated_by ?? 'Sistem'}</span>
                </div>
            </FilterPanel>

            {hasOverview && (
                <>
                    <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                        {kpis.map((kpi) => (
                            <KpiCard
                                key={kpi.label}
                                label={kpi.label}
                                value={kpi.value}
                                sub={kpi.sub}
                                icon={kpi.icon}
                                tone={kpi.tone}
                                delta={kpi.delta}
                                deltaInvert={kpi.deltaInvert}
                            />
                        ))}
                    </div>

                    <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                        {secondary.map((item) => (
                            <div key={item.label} className="flex items-center gap-3 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3">
                                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-[#0B223D] shadow-[0_1px_2px_rgba(15,23,42,0.06)]">
                                    <item.icon size={16} />
                                </span>
                                <div className="min-w-0">
                                    <p className="truncate font-mono text-[9.5px] font-medium uppercase tracking-[0.13em] text-[#5B6B82]">{item.label}</p>
                                    <p className="truncate text-sm font-semibold tabular-nums text-[#0F172A]">{item.value}</p>
                                    <p className="truncate text-[10.5px] text-[#5B6B82]">{item.sub}</p>
                                </div>
                            </div>
                        ))}
                    </div>
                </>
            )}

            <div className="mb-3">
                <TabNav tabs={tabs} active={tab} onChange={setTab} />
            </div>

            <div className={loading ? 'opacity-60 transition-opacity' : 'transition-opacity'}>
                {tab === 'ringkasan' && <OverviewTab data={analytics} />}
                {tab === 'keuangan' && <FinanceTab data={analytics} />}
                {tab === 'operasional' && <OperationsTab data={analytics} />}
                {tab === 'sdm' && <HrTab data={analytics} />}
                {tab === 'inventory' && <InventoryTab data={analytics} />}
                {tab === 'dokumen' && <DocumentsTab data={analytics} />}
            </div>

            <p className="mt-5 text-[11px] leading-relaxed text-[#5B6B82]">
                Analytics bersifat internal untuk membantu pengambilan keputusan manajemen. Ekspor PDF dan Excel menggunakan format laporan manajemen tersendiri,
                bukan salinan tampilan halaman ini. Data mengikuti filter kapal dan periode yang sedang diterapkan.
            </p>

            <Modal
                open={pdfOpen}
                onCancel={() => setPdfOpen(false)}
                footer={null}
                width={780}
                title="Ekspor PDF Analitik"
                destroyOnHidden
            >
                <div className="space-y-5 pt-1">
                    <div>
                        <h3 className="text-sm font-semibold text-[#0F172A]">Ekspor Per Label</h3>
                        <p className="mt-1 text-xs text-[#5B6B82]">Unduh satu bagian analisis sebagai PDF tersendiri.</p>
                        <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                            {exportLabels.map((label) => (
                                <div key={label.key} className="flex flex-col justify-between gap-2.5 rounded-xl border border-[#E2E8F0] bg-white p-3">
                                    <div>
                                        <p className="text-[13px] font-semibold text-[#0F172A]">{label.label}</p>
                                        <p className="mt-1 text-[11px] leading-relaxed text-[#5B6B82]">{label.description}</p>
                                    </div>
                                    <div>
                                        <Button
                                            size="small"
                                            icon={<FileText size={13} />}
                                            onClick={() => triggerDownload(exportUrls.labels[label.key])}
                                        >
                                            Unduh PDF
                                        </Button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>

                    {canBatch && (
                    <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                            <div className="min-w-0">
                                <h3 className="text-sm font-semibold text-[#0F172A]">Semua Analisis dalam 1 PDF - Khusus Developer</h3>
                                <p className="mt-1 text-xs leading-relaxed text-[#5B6B82]">
                                    Menggabungkan Ringkasan, Keuangan, Operasional, SDM & Payroll, Inventory & BBM, dan Dokumen menjadi satu laporan PDF lengkap.
                                </p>
                            </div>
                            <Button
                                type="primary"
                                icon={<Download size={14} />}
                                onClick={() => triggerDownload(exportUrls.pdf)}
                                style={{ background: '#1D4E9E', borderColor: '#1D4E9E' }}
                            >
                                Unduh PDF Lengkap
                            </Button>
                        </div>
                    </div>
                    )}

                    {canBatch && (
                    <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4">
                        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                            <div>
                                <h3 className="text-sm font-semibold text-[#0F172A]">Batch ZIP (Beberapa Label) - Khusus Developer</h3>
                                <p className="mt-1 text-xs leading-relaxed text-[#5B6B82]">
                                    Pilih beberapa label. Setiap label dibuat sebagai berkas PDF terpisah di dalam satu arsip ZIP beserta daftar berkas.
                                </p>
                            </div>
                            <Button size="small" onClick={toggleAllLabels}>
                                {allLabelsSelected ? 'Kosongkan Pilihan' : 'Pilih Semua Label'}
                            </Button>
                        </div>
                        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                            {exportLabels.map((label) => (
                                <Checkbox
                                    key={label.key}
                                    checked={selectedLabels.includes(label.key)}
                                    onChange={() => toggleLabel(label.key)}
                                >
                                    <span className="text-xs text-[#0F172A]">{label.label}</span>
                                </Checkbox>
                            ))}
                        </div>
                        <div className="mt-4 flex flex-wrap items-center gap-3">
                            <Button
                                type="primary"
                                disabled={selectedLabels.length === 0}
                                icon={<FileText size={14} />}
                                onClick={() => triggerDownload(batchDownloadUrl())}
                            >
                                Unduh Batch ZIP ({selectedLabels.length} label)
                            </Button>
                            <span className="text-[11px] text-[#5B6B82]">Filter kapal dan periode mengikuti filter yang sedang diterapkan.</span>
                        </div>
                    </div>
                    )}
                </div>
            </Modal>
        </AuthenticatedLayout>
    );
}
