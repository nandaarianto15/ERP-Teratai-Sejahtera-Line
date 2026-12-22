import Badge, { type BadgeTone } from '@/Components/ui/Badge';
import PageHeader from '@/Components/ui/PageHeader';
import TabNav from '@/Components/ui/TabNav';
import { voyageStatusLabel } from '@/Constants/navigation';
import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { formatDateTime, formatNumber } from '@/lib/format';
import { type PageProps } from '@/types';
import { Head, Link, router } from '@inertiajs/react';
import {
    Anchor,
    CheckCircle2,
    ClipboardCheck,
    Plus,
    RotateCcw,
    SearchX,
    Ship,
    XCircle,
} from 'lucide-react';
import { Button, Col, Input, Row, Select } from 'antd';
import { useState } from 'react';

const STATUS_TONES: Record<string, BadgeTone> = {
    planned: 'info',
    standby_bbm: 'warning',
    filling_bbm: 'warning',
    to_vessel_point: 'info',
    filling_vessel: 'info',
    document_bbm: 'warning',
    document_voyage: 'warning',
    ready_for_departure: 'success',
    departed: 'info',
    in_transit: 'info',
    arrived: 'success',
    completed: 'success',
    delayed: 'danger',
    cancelled: 'danger',
};

const EASE = 'cubic-bezier(0.22,1,0.36,1)';

export default function VoyagesIndex({
    voyages,
    group,
    filters,
    vessels = [],
    statusCounts,
    statusOptions = [],
    canCreate,
}: PageProps<{
    voyages: Array<Record<string, any>>;
    group: string;
    filters: Record<string, any>;
    vessels?: Array<{ id: number; vessel_name: string }>;
    statusCounts: { aktif: number; pending_review: number; completed: number; cancelled: number };
    statusOptions?: Array<{ code: string; label: string; is_system?: boolean }>;
    canCreate?: boolean;
}>) {
    const statusFilterOptions = [
        { value: '', label: 'Semua Status' },
        ...statusOptions.map((option) => ({ value: option.code, label: option.label })),
    ];
    const [search, setSearch] = useState(filters.search ?? '');

    const apply = (patch: Record<string, any> = {}) => {
        router.get(
            '/perjalanan',
            { group, ...filters, search: search || undefined, ...patch },
            { preserveState: true, preserveScroll: true, replace: true },
        );
    };

    const resetFilters = () => {
        setSearch('');
        router.get('/perjalanan', group !== 'semua' ? { group } : {}, {
            preserveState: true,
            preserveScroll: true,
            replace: true,
        });
    };

    const tabs = [
        { key: 'semua', label: 'Semua', icon: Anchor },
        { key: 'aktif', label: 'Aktif', count: statusCounts.aktif, icon: Ship },
        { key: 'pending_review', label: 'Persiapan Dokumen', count: statusCounts.pending_review, icon: ClipboardCheck },
        { key: 'completed', label: 'Selesai', count: statusCounts.completed, icon: CheckCircle2 },
        { key: 'cancelled', label: 'Dibatalkan', count: statusCounts.cancelled, icon: XCircle },
    ];

    const activeFilterCount = ['search', 'status', 'vessel_id'].filter((key) => (filters[key] ?? '') !== '').length;
    const isFilteredEmpty = voyages.length === 0 && activeFilterCount > 0;

    const headline =
        statusCounts.aktif > 0
            ? `${formatNumber(statusCounts.aktif)} perjalanan sedang berjalan.`
            : statusCounts.completed > 0
              ? 'Seluruh perjalanan telah ditutup.'
              : 'Belum ada perjalanan tercatat.';

    return (
        <AuthenticatedLayout>
            <Head title="Voyage Management" />

            <style>{`
                @keyframes bt-rise {
                    0% { opacity: 0; transform: translateY(16px) scale(0.995); }
                    100% { opacity: 1; transform: translateY(0) scale(1); }
                }
                @media (prefers-reduced-motion: reduce) {
                    .bt-anim, .bt-anim * { animation: none !important; }
                }
            `}</style>

            <PageHeader
                eyebrow="Register Perjalanan"
                title={headline}
                description="Perencanaan hingga penutupan perjalanan: checklist dinamis, persetujuan internal, dan bukti persetujuan eksternal dalam satu register."
                metrics={[
                    { label: 'Perjalanan Aktif', value: formatNumber(statusCounts.aktif), sub: 'sedang berjalan', tone: 'primary' },
                    { label: 'Persiapan Dokumen', value: formatNumber(statusCounts.pending_review), sub: 'dokumen BBM & perjalanan', tone: 'warning' },
                    { label: 'Selesai', value: formatNumber(statusCounts.completed), sub: 'tertutup', tone: 'success' },
                    { label: 'Dibatalkan', value: formatNumber(statusCounts.cancelled), sub: 'status batal', tone: 'danger' },
                ]}
                actions={
                    canCreate && (
                        <Link
                            href="/perjalanan/create"
                            className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#BA0C2F] px-3.5 py-2 text-sm font-semibold text-white transition hover:bg-[#8E0924]"
                        >
                            <Plus size={16} aria-hidden="true" />
                            Buat Perjalanan
                        </Link>
                    )
                }
            />

            <TabNav
                tabs={tabs}
                active={group}
                onChange={(key) => {
                    setSearch('');
                    router.get('/perjalanan', { group: key }, { preserveState: true, replace: true });
                }}
            />

            <div
                className="bt-anim mt-3 mb-5 rounded-2xl border p-4 shadow-[0_18px_40px_-30px_rgba(17,24,39,0.35)]"
                style={{ animation: `bt-rise 0.45s ${EASE} 110ms both`, borderColor: '#E3E8F0', background: '#fff' }}
            >
                <Row gutter={[12, 12]} align="middle">
                    <Col xs={24} sm={12} md={8}>
                        <Input.Search
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            onSearch={() => apply()}
                            placeholder="Cari kode, asal, atau tujuan…"
                            enterButton="Terapkan"
                            allowClear
                        />
                    </Col>
                    <Col xs={12} sm={6} md={5}>
                        <Select
                            value={filters.status ?? ''}
                            onChange={(value) => apply({ status: value || undefined })}
                            options={statusFilterOptions}
                            className="w-full"
                            placeholder="Status"
                        />
                    </Col>
                    <Col xs={12} sm={6} md={5}>
                        <Select
                            value={filters.vessel_id ? String(filters.vessel_id) : ''}
                            onChange={(value) => apply({ vessel_id: value || undefined })}
                            options={[
                                { value: '', label: 'Semua Kapal' },
                                ...vessels.map((v) => ({ value: String(v.id), label: v.vessel_name })),
                            ]}
                            className="w-full"
                            placeholder="Kapal"
                            showSearch
                            optionFilterProp="label"
                        />
                    </Col>
                    {activeFilterCount > 0 && (
                        <Col xs={24} md={6} className="text-right">
                            <span className="me-2 font-mono text-xs text-[#5B6474]">{activeFilterCount} filter aktif</span>
                            <Button type="link" size="small" onClick={resetFilters} icon={<RotateCcw size={13} />}>
                                Reset
                            </Button>
                        </Col>
                    )}
                </Row>
            </div>

            <section className="bt-anim" style={{ animation: `bt-rise 0.45s ${EASE} 150ms both` }}>
                {voyages.length > 0 && (
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                        <p className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-[#5B6474]">
                            {formatNumber(voyages.length)} perjalanan ditemukan
                        </p>
                    </div>
                )}

                {voyages.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-[#E3E8F0] bg-[#F5F7FA]/40 px-6 py-16 text-center">
                        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-white text-[#5B6474] shadow-sm">
                            {isFilteredEmpty ? <SearchX size={20} /> : <Anchor size={20} />}
                        </span>
                        <p className="mt-4 text-sm font-semibold text-[#111827]">
                            {isFilteredEmpty ? 'Tidak ada perjalanan cocok' : 'Belum ada perjalanan'}
                        </p>
                        <p className="mt-1 text-xs text-[#5B6474]">
                            {isFilteredEmpty
                                ? 'Ubah kata kunci, status, atau kapal yang dipakai.'
                                : 'Buat perjalanan pertama. Checklist akan dibuat otomatis sesuai kapal dan muatan.'}
                        </p>
                        {isFilteredEmpty ? (
                            <Button onClick={resetFilters} className="mt-5" icon={<RotateCcw size={15} />}>
                                Hapus Filter
                            </Button>
                        ) : canCreate ? (
                            <Link
                                href="/perjalanan/create"
                                className="mt-5 inline-flex items-center gap-2 rounded-lg bg-[#BA0C2F] px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:opacity-90"
                            >
                                <Plus size={15} />
                                Buat Perjalanan Pertama
                            </Link>
                        ) : null}
                    </div>
                ) : (
                    <div className="overflow-x-auto rounded-2xl border border-[#E3E8F0] bg-white shadow-[0_20px_44px_-32px_rgba(17,24,39,0.4)]">
                        <table className="w-full" style={{ minWidth: '56rem' }}>
                            <thead>
                                <tr className="border-b border-[#E3E8F0] bg-[#F5F7FA]/70">
                                    {['Perjalanan', 'Rute', 'Jadwal', 'Status', 'Persetujuan Eksternal', ''].map((label, index) => (
                                        <th
                                            key={label || index}
                                            className={`px-4 py-3 font-mono text-[10px] font-medium uppercase tracking-[0.16em] text-[#5B6474] ${
                                                index === 5 ? 'text-right' : 'text-left'
                                            }`}
                                        >
                                            {label}
                                        </th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody>
                                {voyages.map((row) => {
                                    const railColor =
                                        row.voyage_status === 'cancelled'
                                            ? '#BA0C2F'
                                            : row.voyage_status === 'delayed'
                                              ? '#B45309'
                                              : null;
                                    return (
                                        <tr
                                            key={row.id}
                                            id={`record-voyage-${row.id}`}
                                            className="border-b border-[#E3E8F0] transition-colors duration-150 hover:bg-[#F5F7FA]/50"
                                        >
                                            <td className="relative px-4 py-3.5 align-middle">
                                                {railColor && (
                                                    <span
                                                        aria-hidden="true"
                                                        className="absolute left-0 top-2 bottom-2 w-[3px] rounded-full"
                                                        style={{ background: railColor }}
                                                    />
                                                )}
                                                <div className="flex items-center gap-3">
                                                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#E3E8F0] bg-[#F5F7FA] text-[#5B6474]">
                                                        <Ship size={16} aria-hidden="true" />
                                                    </span>
                                                    <div className="min-w-0">
                                                        <Link
                                                            href={`/perjalanan/${row.id}`}
                                                            className="text-sm font-semibold text-[#111827] transition-colors hover:underline"
                                                        >
                                                            {row.voyage_code}
                                                        </Link>
                                                        <p className="mt-0.5 text-xs text-[#5B6474]">
                                                            {row.vessel_name ?? '-'} · {String(row.activity_type ?? '-').replace('_', ' ')}
                                                        </p>
                                                    </div>
                                                </div>
                                            </td>
                                            <td className="px-4 py-3.5 align-middle">
                                                <p className="text-sm text-[#111827]">
                                                    {row.origin ?? '-'} <span className="text-[#5B6474]">→</span> {row.destination ?? '-'}
                                                </p>
                                                <p className="mt-0.5 text-xs text-[#5B6474]">{row.person_in_charge ?? 'PIC belum diatur'}</p>
                                            </td>
                                            <td className="px-4 py-3.5 align-middle">
                                                <p className="font-mono text-[13px] text-[#111827]">{formatDateTime(row.planned_departure)}</p>
                                                <p className="mt-0.5 text-xs text-[#5B6474]">
                                                    Tiba: {row.actual_arrival ? formatDateTime(row.actual_arrival) : '-'}
                                                </p>
                                            </td>
                                            <td className="px-4 py-3.5 align-middle">
                                                <Badge tone={STATUS_TONES[row.voyage_status] ?? 'neutral'}>
                                                    {voyageStatusLabel(row.voyage_status, statusOptions, row.status_label)}
                                                </Badge>
                                            </td>
                                            <td className="px-4 py-3.5 align-middle">
                                                <Badge
                                                    tone={
                                                        row.external_approval_status === 'terkonfirmasi'
                                                            ? 'success'
                                                            : row.external_approval_status === 'menunggu'
                                                              ? 'warning'
                                                              : 'neutral'
                                                    }
                                                >
                                                    {row.external_approval_status === 'terkonfirmasi'
                                                        ? 'Terkonfirmasi'
                                                        : row.external_approval_status === 'menunggu'
                                                          ? 'Menunggu'
                                                          : 'Tidak Berlaku'}
                                                </Badge>
                                            </td>
                                            <td className="px-4 py-3.5 text-right align-middle">
                                                <Link
                                                    href={`/perjalanan/${row.id}`}
                                                    className="text-sm font-semibold text-[#BA0C2F] hover:underline"
                                                >
                                                    Detail
                                                </Link>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                )}
            </section>
        </AuthenticatedLayout>
    );
}
