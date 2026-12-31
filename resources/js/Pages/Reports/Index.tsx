import Badge, { type BadgeTone } from '@/Components/ui/Badge';
import FilterPanel, { FilterActionLabel, FilterField } from '@/Components/ui/FilterPanel';
import Card from '@/Components/ui/Card';
import PageHeader from '@/Components/ui/PageHeader';
import TabNav from '@/Components/ui/TabNav';
import { VOYAGE_STATUS_LABELS, VERIFICATION_STATUS_LABELS } from '@/Constants/navigation';
import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { classNames, formatDate, formatNumber, formatRupiah } from '@/lib/format';
import { type PageProps } from '@/types';
import { Head, router } from '@inertiajs/react';
import { Table, Button, Select, Row, Col } from 'antd';
import { Fuel, ClipboardList, Download, FileSpreadsheet, Printer, Ship, FileStack, CheckSquare } from 'lucide-react';
import { useState } from 'react';

const VERIF_TONES: Record<string, BadgeTone> = {
    verified: 'success', under_review: 'info', uploaded: 'info',
    revision_required: 'warning', rejected: 'danger', draft: 'neutral', missing: 'danger',
};
const FUEL_TONES: Record<string, BadgeTone> = {
    normal: 'success', waspada: 'warning', tidak_normal: 'danger',
};

const SUMMARY_LABELS: Record<string, { label: string; format: 'number' | 'rupiah' | 'liter' }> = {
    total: { label: 'Total Data', format: 'number' },
    aktif: { label: 'Armada Aktif', format: 'number' },
    verified: { label: 'Terverifikasi', format: 'number' },
    expiring: { label: 'Segera Kedaluwarsa', format: 'number' },
    expired: { label: 'Kedaluwarsa', format: 'number' },
    selesai: { label: 'Perjalanan Selesai', format: 'number' },
    tertunda: { label: 'Perjalanan Tertunda', format: 'number' },
    dibatalkan: { label: 'Perjalanan Dibatalkan', format: 'number' },
    trips: { label: 'Total Trip', format: 'number' },
    liter: { label: 'Konsumsi BBM', format: 'liter' },
    biaya: { label: 'Biaya BBM', format: 'rupiah' },
    anomali: { label: 'Anomali BBM', format: 'number' },
    servis_biaya: { label: 'Biaya Servis', format: 'rupiah' },
    pendapatan: { label: 'Pendapatan', format: 'rupiah' },
};

const SUMMARY_TAB_LABELS: Record<string, Record<string, string>> = {
    armada: { total: 'Total Kapal', aktif: 'Armada Aktif' },
    dokumen: { total: 'Total Dokumen', verified: 'Terverifikasi', expiring: 'Segera Kedaluwarsa', expired: 'Kedaluwarsa' },
    perjalanan: { total: 'Total Perjalanan', selesai: 'Selesai', tertunda: 'Tertunda', dibatalkan: 'Dibatalkan' },
    operasional: { trips: 'Total Trip', liter: 'Konsumsi BBM', biaya: 'Biaya BBM', anomali: 'Anomali BBM', servis_biaya: 'Biaya Servis', pendapatan: 'Pendapatan' },
};

type ExportLabel = {
    key: string;
    label: string;
    filename: string;
    group: 'laporan' | 'register';
    description: string;
    has_excel: boolean;
};

const EXCEL_ROUTES: Record<string, string> = {
    'master-tracker': '/laporan/export/master-tracker',
    monthly: '/laporan/export/monthly',
    'rekap-nota': '/laporan/export/rekap-nota',
    outstanding: '/laporan/export/outstanding',
};

function summaryMeta(tab: string, key: string): { label: string; format: 'number' | 'rupiah' | 'liter' } {
    const base = SUMMARY_LABELS[key] ?? {
        label: key.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
        format: 'number' as const,
    };
    const tabLabel = SUMMARY_TAB_LABELS[tab]?.[key];
    return { ...base, label: tabLabel ?? base.label };
}

function summaryValue(value: unknown, format: 'number' | 'rupiah' | 'liter'): string {
    const num = Number(value ?? 0);
    if (format === 'rupiah') return formatRupiah(num);
    if (format === 'liter') return `${formatNumber(num, 2)} L`;
    return formatNumber(num);
}

export default function ReportsIndex({
    tab,
    allowedTabs = ['armada', 'dokumen', 'perjalanan', 'operasional', 'ekspor'],
    filters,
    vessels,
    rows,
    summary,
    exportLabels = [],
    canBatch = false,
}: PageProps<{
    tab: string;
    allowedTabs?: string[];
    filters: Record<string, any>;
    vessels: Array<{ id: number; vessel_name: string }>;
    rows: Array<Record<string, any>>;
    summary: Record<string, any>;
    exportLabels?: ExportLabel[];
    canBatch?: boolean;
}>) {
    const [vesselId, setVesselId] = useState(filters.vessel_id ? String(filters.vessel_id) : '');
    const [from, setFrom] = useState(filters.from ?? undefined);
    const [to, setTo] = useState(filters.to ?? undefined);
    const [monthlyPeriod, setMonthlyPeriod] = useState(new Date().toISOString().slice(0, 7));
    const [selectedLabels, setSelectedLabels] = useState<string[]>(exportLabels.map((l) => l.key));

    const tabs = [
        { key: 'armada', label: 'Laporan Armada', icon: Ship },
        { key: 'dokumen', label: 'Laporan Dokumen', icon: FileStack },
        { key: 'perjalanan', label: 'Laporan Perjalanan', icon: ClipboardList },
        { key: 'operasional', label: 'Laporan Operasional', icon: Fuel },
        { key: 'ekspor', label: 'Ekspor Laporan', icon: Download },
    ].filter((t) => allowedTabs.includes(t.key));

    const reportLabels = exportLabels.filter((l) => l.group === 'laporan');
    const registerLabels = exportLabels.filter((l) => l.group === 'register');
    const allSelected = exportLabels.length > 0 && selectedLabels.length === exportLabels.length;

    const apply = () => {
        router.get('/laporan', {
            tab,
            vessel_id: vesselId || undefined,
            from: from || undefined,
            to: to || undefined,
        }, { preserveState: true });
    };

    // Export selalu mengikuti filter yang sedang diterapkan pada laporan.
    const exportParams = (includePeriod = true): URLSearchParams => {
        const params = new URLSearchParams();
        if (filters.vessel_id) params.set('vessel_id', String(filters.vessel_id));
        if (filters.from) params.set('from', String(filters.from));
        if (filters.to) params.set('to', String(filters.to));
        if (includePeriod) params.set('period', monthlyPeriod);
        return params;
    };

    const downloadPdf = (key: string) => {
        window.location.href = `/laporan/export/pdf/${key}?${exportParams().toString()}`;
    };

    const downloadExcel = (key: string) => {
        const route = EXCEL_ROUTES[key];
        if (!route) return;
        const params = new URLSearchParams();
        if (key === 'monthly') params.set('period', monthlyPeriod);
        if (key === 'rekap-nota') {
            params.set('from', String(filters.from ?? ''));
            params.set('to', String(filters.to ?? ''));
        }
        const qs = params.toString();
        window.location.href = `${route}${qs ? `?${qs}` : ''}`;
    };

    const downloadBatch = (keys: string[]) => {
        if (keys.length === 0) return;
        const params = exportParams();
        keys.forEach((key) => params.append('labels[]', key));
        window.location.href = `/laporan/export/batch?${params.toString()}`;
    };

    const toggleLabel = (key: string) => {
        setSelectedLabels((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
    };

    const toggleAll = () => {
        setSelectedLabels(allSelected ? [] : exportLabels.map((l) => l.key));
    };

    const armadaColumns = [
        { title: 'Kapal', dataIndex: 'vessel_name', key: 'vessel_name', render: (v: string) => <span className="font-medium text-[#0F172A]">{v}</span> },
        { title: 'Jenis', dataIndex: 'vessel_type', key: 'vessel_type', render: (v: string) => <span className="text-[#5B6B82] capitalize">{v?.replace('_', ' ')}</span> },
        { title: 'Navigasi', dataIndex: 'navigation_type', key: 'navigation_type', render: (v: string) => <span className="text-[#5B6B82] capitalize">{v?.replace('_', ' ')}</span> },
        { title: 'Status Ops', dataIndex: 'operational_status', key: 'operational_status', render: (v: string) => <Badge tone={v === 'aktif' ? 'success' : 'warning'}>{v}</Badge> },
        { title: 'Pangkalan', dataIndex: 'base_location', key: 'base_location', render: (v: string) => <span className="text-[#5B6B82]">{v}</span> },
        { title: 'Kelengkapan', dataIndex: 'kelengkapan', key: 'kelengkapan', render: (v: number) => (
            <span className={classNames('font-semibold tabular-nums', v >= 90 ? 'text-[#15803D]' : v >= 70 ? 'text-[#B45309]' : 'text-[#1D4E9E]')}>
                {formatNumber(v, 1)}%
            </span>
        )},
        { title: 'Kurang', dataIndex: 'kurang', key: 'kurang', render: (v: number) => <span className="tabular-nums text-[#5B6B82]">{v}</span> },
        { title: 'Perjalanan', dataIndex: 'voyages', key: 'voyages', render: (v: number) => <span className="tabular-nums text-[#5B6B82]">{v}</span> },
    ];

    const dokumenColumns = [
        { title: 'Dokumen', dataIndex: 'document_name', key: 'document_name', render: (v: string) => <span className="font-medium text-[#0F172A]">{v}</span> },
        { title: 'Grup', dataIndex: 'group_code', key: 'group_code', render: (v: string) => <span className="text-[#5B6B82]">{v}</span> },
        { title: 'Milik', key: 'owner', render: (_: any, r: any) => (
            <span className="text-[#5B6B82]">{r.owner_name} <span className="text-[10px] uppercase">({r.owner_type})</span></span>
        )},
        { title: 'Verifikasi', dataIndex: 'verification_status', key: 'verification_status', render: (v: string) => (
            <Badge tone={VERIF_TONES[v] ?? 'neutral'}>{VERIFICATION_STATUS_LABELS[v] ?? v}</Badge>
        )},
        { title: 'Berlaku s/d', key: 'expiry', render: (_: any, r: any) => <span className="text-[#5B6B82]">{r.has_expiry ? r.expiry_date : 'Tanpa masa berlaku'}</span> },
        { title: 'Sisa Hari', dataIndex: 'days_left', key: 'days_left', render: (v: number | null) => (
            <span className={classNames('font-semibold tabular-nums', v !== null && v < 0 ? 'text-[#1D4E9E]' : v !== null && v <= 30 ? 'text-[#B45309]' : 'text-[#5B6B82]')}>
                {v !== null ? v : '-'}
            </span>
        )},
    ];

    const perjalananColumns = [
        { title: 'Kode', dataIndex: 'voyage_code', key: 'voyage_code', render: (v: string) => <span className="font-medium text-[#0F172A]">{v}</span> },
        { title: 'Kapal', dataIndex: 'vessel_name', key: 'vessel_name', render: (v: string) => <span className="text-[#5B6B82]">{v}</span> },
        { title: 'Rute', key: 'route', render: (_: any, r: any) => <span className="text-[#5B6B82]">{r.origin} → {r.destination}</span> },
        { title: 'Berangkat', dataIndex: 'planned_departure', key: 'planned_departure', render: (v: string) => <span className="text-[#5B6B82]">{formatDate(v)}</span> },
        { title: 'Status', dataIndex: 'voyage_status', key: 'voyage_status', render: (v: string) => (
            <Badge tone={v === 'completed' ? 'success' : v === 'delayed' || v === 'cancelled' ? 'danger' : 'info'}>
                {VOYAGE_STATUS_LABELS[v] ?? v}
            </Badge>
        )},
        { title: 'Tiba', dataIndex: 'actual_arrival', key: 'actual_arrival', render: (v: string) => <span className="text-[#5B6B82]">{formatDate(v)}</span> },
        { title: 'Biaya', dataIndex: 'biaya', key: 'biaya', render: (v: number) => <span className="tabular-nums">{formatRupiah(v)}</span> },
    ];

    const operasionalColumns = [
        { title: 'Tanggal', dataIndex: 'trip_date', key: 'trip_date', render: (v: string) => formatDate(v) },
        { title: 'Kapal', dataIndex: 'vessel_name', key: 'vessel_name', render: (v: string) => <span className="font-medium text-[#0F172A]">{v}</span> },
        { title: 'Rute', dataIndex: 'route', key: 'route', render: (v: string) => <span className="text-[#5B6B82]">{v}</span> },
        { title: 'Durasi', dataIndex: 'duration_hours', key: 'duration_hours', render: (v: number) => <span className="tabular-nums">{v} jam</span> },
        { title: 'Liter', dataIndex: 'liters', key: 'liters', render: (v: number) => <span className="tabular-nums">{formatNumber(v, 2)} L</span> },
        { title: 'L/jam', dataIndex: 'lph', key: 'lph', render: (v: number) => <span className="tabular-nums">{formatNumber(v, 1)}</span> },
        { title: 'Biaya', dataIndex: 'cost', key: 'cost', render: (v: number) => <span className="tabular-nums">{formatRupiah(v)}</span> },
        { title: 'Analisis', dataIndex: 'analysis_status', key: 'analysis_status', render: (v: string) => (
            <Badge tone={FUEL_TONES[v] ?? 'neutral'}>
                {v === 'tidak_normal' ? 'Tidak Normal' : v === 'waspada' ? 'Waspada' : 'Normal'}
            </Badge>
        )},
    ];

    const getColumns = () => {
        switch (tab) {
            case 'armada': return armadaColumns;
            case 'dokumen': return dokumenColumns;
            case 'perjalanan': return perjalananColumns;
            case 'operasional': return operasionalColumns;
            default: return [];
        }
    };

    const activeVesselName = filters.vessel_id
        ? vessels.find((v) => String(v.id) === String(filters.vessel_id))?.vessel_name ?? `Kapal #${filters.vessel_id}`
        : 'Semua kapal';

    return (
        <AuthenticatedLayout>
            <Head title="Laporan" />

            <PageHeader
                eyebrow="Laporan & Ekspor"
                title="Laporan"
                description="Laporan armada, dokumen, perjalanan, dan operasional dengan filter kapal dan periode. Ekspor individual tersedia dalam PDF bertemplate dan Excel. Batch ZIP hanya untuk akun Developer."
                actions={
                    tab !== 'ekspor' ? (
                        <Button onClick={() => downloadPdf(tab)} icon={<Printer size={16} />}>
                            Cetak PDF
                        </Button>
                    ) : undefined
                }
            />

            <TabNav
                tabs={tabs}
                active={tab}
                onChange={(key) => router.get('/laporan', { tab: key }, { preserveState: true })}
            />

            <FilterPanel
                title="Filter Laporan"
                hint="Pilih kapal dan rentang tanggal, lalu terapkan pada laporan"
                className="bt-anim mt-3"
            >
                <form
                    onSubmit={(e) => {
                        e.preventDefault();
                        apply();
                    }}
                    className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1fr)_auto]"
                >
                    <FilterField label="Kapal">
                        <Select
                            value={vesselId}
                            onChange={setVesselId}
                            className="w-full"
                            options={[{ value: '', label: 'Semua kapal' }, ...vessels.map((v) => ({ value: String(v.id), label: v.vessel_name }))]}
                        />
                    </FilterField>
                    <FilterField label="Dari tanggal">
                        <input
                            type="date"
                            value={from || ''}
                            onChange={(e) => setFrom(e.target.value || null)}
                            className="h-10 w-full rounded-[10px] border border-hairline bg-white px-3 text-[13.5px] text-ink transition focus:border-primary focus:outline-none focus:ring-[3px] focus:ring-primary/10"
                        />
                    </FilterField>
                    <FilterField label="Sampai tanggal">
                        <input
                            type="date"
                            value={to || ''}
                            onChange={(e) => setTo(e.target.value || null)}
                            className="h-10 w-full rounded-[10px] border border-hairline bg-white px-3 text-[13.5px] text-ink transition focus:border-primary focus:outline-none focus:ring-[3px] focus:ring-primary/10"
                        />
                    </FilterField>
                    <FilterField label={<FilterActionLabel />} className="lg:w-auto">
                        <Button type="primary" htmlType="submit" className="h-10 w-full px-6 lg:w-auto">
                            Terapkan
                        </Button>
                    </FilterField>
                </form>
            </FilterPanel>

            <div className="mb-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
                {Object.entries(summary ?? {}).map(([k, v]) => {
                    const meta = summaryMeta(tab, k);
                    return (
                        <div key={k} className="rounded-2xl border border-[#E2E8F0] bg-white p-4">
                            <p className="truncate font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-[#5B6B82]">
                                {meta.label}
                            </p>
                            <p className="mt-1.5 truncate text-[22px] font-semibold tabular-nums tracking-tight text-[#0F172A]">
                                {summaryValue(v, meta.format)}
                            </p>
                        </div>
                    );
                })}
            </div>

            {tab !== 'ekspor' && (
                <div className="overflow-x-auto rounded-2xl border border-[#E2E8F0] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
                    <Table
                        columns={getColumns()}
                        dataSource={rows}
                        rowKey="id"
                        pagination={false}
                        size="small"
                        scroll={{ x: 760 }}
                    />
                </div>
            )}

            <p className="mt-4 text-xs text-[#5B6B82]">
                Laporan dihasilkan dari data sistem. Indikator kesiapan bersifat internal, bukan penilaian otoritas.
            </p>

            {tab === 'ekspor' && (
                <div className="space-y-5">
                    {canBatch ? (
                    <Card
                        title="Ekspor Batch (ZIP) - Khusus Developer"
                        description="Pilih beberapa label atau seluruh label. Setiap label dibuat sebagai berkas laporan terpisah di dalam satu ZIP."
                        actions={
                            <Button
                                size="small"
                                onClick={toggleAll}
                                icon={<CheckSquare size={14} />}
                            >
                                {allSelected ? 'Kosongkan pilihan' : 'Pilih semua label'}
                            </Button>
                        }
                    >
                        <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs text-[#5B6B82]">
                            <span>Filter: <strong className="font-medium text-[#0F172A]">{activeVesselName}</strong></span>
                            <span>Periode: <strong className="font-medium text-[#0F172A]">{formatDate(filters.from)} s/d {formatDate(filters.to)}</strong></span>
                            <span>Bulan laporan bulanan: <strong className="font-medium text-[#0F172A]">{monthlyPeriod}</strong></span>
                        </div>

                        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                            {exportLabels.map((item) => {
                                const checked = selectedLabels.includes(item.key);
                                return (
                                    <label
                                        key={item.key}
                                        className={classNames(
                                            'flex cursor-pointer items-start gap-2.5 rounded-xl border px-3 py-2.5 transition-colors',
                                            checked ? 'border-[#1D4E9E] bg-[#EEF4FC]/60' : 'border-[#E2E8F0] bg-white hover:border-[#0F172A]/20',
                                        )}
                                    >
                                        <input
                                            type="checkbox"
                                            checked={checked}
                                            onChange={() => toggleLabel(item.key)}
                                            className="mt-0.5 h-4 w-4 shrink-0 rounded border-[#CBD5E1] accent-[#1D4E9E]"
                                        />
                                        <span className="min-w-0">
                                            <span className="block text-sm font-medium text-[#0F172A]">{item.label}</span>
                                            <span className="mt-0.5 block text-[11px] leading-snug text-[#5B6B82]">
                                                {item.group === 'laporan' ? 'PDF' : 'PDF + Excel'}
                                            </span>
                                        </span>
                                    </label>
                                );
                            })}
                        </div>

                        <div className="mt-4 flex flex-col gap-3 border-t border-[#E2E8F0] pt-4 sm:flex-row sm:items-center sm:justify-between">
                            <div className="flex flex-wrap items-center gap-3">
                                <label className="text-xs font-medium text-[#5B6B82]" htmlFor="batch-monthly-period">Bulan laporan bulanan</label>
                                <input
                                    id="batch-monthly-period"
                                    type="month"
                                    value={monthlyPeriod}
                                    onChange={(e) => setMonthlyPeriod(e.target.value)}
                                    className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-sm text-[#0F172A] focus:border-[#1D4E9E] focus:outline-none focus:ring-2 focus:ring-[#1D4E9E]/20"
                                />
                                <span className="text-xs text-[#5B6B82]">{selectedLabels.length} dari {exportLabels.length} label dipilih</span>
                            </div>
                            <Button
                                type="primary"
                                icon={<Download size={15} />}
                                disabled={selectedLabels.length === 0}
                                onClick={() => downloadBatch(selectedLabels)}
                               
                            >
                                Unduh ZIP ({selectedLabels.length} label)
                            </Button>
                        </div>
                    </Card>
                    ) : (
                        <Card title="Ekspor Batch (ZIP) - Khusus Developer">
                            <p className="text-sm leading-relaxed text-[#5B6B82]">
                                Batch export hanya dapat dilakukan oleh akun Developer. Sebagai role perusahaan,
                                Anda dapat mengekspor satu laporan dalam satu waktu melalui tombol unduh individual di bawah ini.
                            </p>
                        </Card>
                    )}

                    <div>
                        <div className="mb-2 flex items-center gap-2">
                            <h2 className="text-sm font-semibold text-[#0F172A]">Laporan PDF</h2>
                            <span className="rounded-full bg-[#F3F6FA] px-2 py-0.5 font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-[#5B6B82]">
                                Template dokumen khusus
                            </span>
                        </div>
                        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                            {reportLabels.map((item) => (
                                <Card key={item.key} title={item.label} description={item.description}>
                                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                                        <Button type="primary" icon={<Download size={15} />} onClick={() => downloadPdf(item.key)}>
                                            Unduh PDF
                                        </Button>
                                        <span className="text-xs text-[#5B6B82]">Format berkas: {item.filename.replace(/_/g, ' ')} (PDF)</span>
                                    </div>
                                </Card>
                            ))}
                        </div>
                    </div>

                    <div>
                        <div className="mb-2 flex items-center gap-2">
                            <h2 className="text-sm font-semibold text-[#0F172A]">Register & Rekap</h2>
                            <span className="rounded-full bg-[#F3F6FA] px-2 py-0.5 font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-[#5B6B82]">
                                PDF + Excel resmi
                            </span>
                        </div>
                        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                            {registerLabels.map((item) => (
                                <Card key={item.key} title={item.label} description={item.description}>
                                    <div className="flex flex-col gap-3">
                                        {item.key === 'monthly' && (
                                            <div>
                                                <label className="block text-xs font-medium text-[#5B6B82]">Bulan laporan</label>
                                                <input
                                                    type="month"
                                                    value={monthlyPeriod}
                                                    onChange={(e) => setMonthlyPeriod(e.target.value)}
                                                    className="mt-1 block rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-sm text-[#0F172A] focus:border-[#1D4E9E] focus:outline-none focus:ring-2 focus:ring-[#1D4E9E]/20"
                                                />
                                            </div>
                                        )}
                                        <div className="flex flex-wrap gap-2">
                                            <Button type="primary" icon={<Download size={15} />} onClick={() => downloadPdf(item.key)}>
                                                Unduh PDF
                                            </Button>
                                            {item.has_excel && EXCEL_ROUTES[item.key] && (
                                                <Button icon={<FileSpreadsheet size={15} />} onClick={() => downloadExcel(item.key)}>
                                                    Unduh Excel
                                                </Button>
                                            )}
                                        </div>
                                        {item.key === 'rekap-nota' && (
                                            <p className="text-xs text-[#5B6B82]">Mengikuti rentang tanggal filter yang diterapkan.</p>
                                        )}
                                        {item.key === 'monthly' && (
                                            <p className="text-xs text-[#5B6B82]">Periode bulanan memakai input Bulan laporan di atas.</p>
                                        )}
                                    </div>
                                </Card>
                            ))}
                        </div>
                    </div>
                </div>
            )}
        </AuthenticatedLayout>
    );
}
