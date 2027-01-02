import Badge, { type BadgeTone } from '@/Components/ui/Badge';
import FilterPanel, { FilterActionLabel, FilterField } from '@/Components/ui/FilterPanel';
import Modal from '@/Components/Modal';
import PageHeader from '@/Components/ui/PageHeader';
import TabNav from '@/Components/ui/TabNav';
import { VERIFICATION_STATUS_LABELS } from '@/Constants/navigation';
import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { formatNumber } from '@/lib/format';
import { type PageProps } from '@/types';
import {
    Button,
    Col,
    Input,
    Row,
    Select,
    Table,
    Tag,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { Head, Link, router, useForm, usePage } from '@inertiajs/react';
import {
    CalendarClock,
    ChevronRight,
    Download,
    FileCheck2,
    FileStack,
    FileText,
    Plus,
    Search,
} from 'lucide-react';
import { FormEvent, useMemo, useState } from 'react';

type ExportBasis = 'label' | 'kelompok' | 'pemilik' | 'vessel';

const EXPORT_BASIS_OPTIONS: Array<{ value: ExportBasis; label: string; hint: string }> = [
    { value: 'label', label: 'Label', hint: 'Folder per kategori dokumen, lalu pemilik' },
    { value: 'kelompok', label: 'Kelompok', hint: 'Folder per kelompok A sampai G, lalu kategori' },
    { value: 'pemilik', label: 'Pemilik', hint: 'Folder per jenis pemilik, nama pemilik, lalu kategori' },
    { value: 'vessel', label: 'Kapal', hint: 'Folder per kapal, lalu kategori dokumen' },
];

interface DocRow {
    id: number;
    document_name: string;
    document_number?: string;
    owner_type: string;
    owner_name: string;
    group_code?: string;
    category_name?: string;
    has_expiry: boolean;
    expiry_date?: string;
    verification_status: string;
    validity: string;
    days_left?: number | null;
    responsible_person?: string;
    updated_at?: string;
    source_type?: string;
    archive_number?: string;
    is_voided?: boolean;
    has_endorsement?: boolean;
    endorsement_next_date?: string;
}

const GROUPS: Array<{ code: string; label: string }> = [
    { code: '', label: 'Semua' },
    { code: 'A', label: 'Perusahaan' },
    { code: 'B', label: 'Identitas Kapal' },
    { code: 'C', label: 'Sertifikat' },
    { code: 'D', label: 'Awak' },
    { code: 'E', label: 'Perjalanan' },
    { code: 'F', label: 'Operasional' },
    { code: 'G', label: 'Laporan' },
];

const TABS = [
    { key: 'arsip', label: 'Arsip Semua', icon: FileStack },
    { key: 'terbitan', label: 'Terbitan', icon: FileCheck2 },
    { key: 'unggahan', label: 'Unggahan', icon: FileText },
    { key: 'expiring', label: 'Masa Berlaku & Endorsemen', icon: CalendarClock },
];

const VERIF_TONES: Record<string, BadgeTone> = {
    verified: 'success',
    under_review: 'info',
    revision_required: 'warning',
    rejected: 'danger',
    uploaded: 'info',
    draft: 'neutral',
    missing: 'danger',
    archived: 'neutral',
};

const VALIDITY_TONES: Record<string, BadgeTone> = {
    normal: 'success',
    expiring_soon: 'warning',
    expired: 'danger',
    no_expiry: 'neutral',
};

const VALIDITY_TEXT: Record<string, string> = {
    normal: 'Normal',
    expiring_soon: '≤30 Hari',
    expired: 'Kedaluwarsa',
    no_expiry: 'Tanpa Masa Berlaku',
};

const VALIDITY_TILES: Array<{ key: string; label: string; color: string }> = [
    { key: 'normal', label: 'Normal', color: '#15803D' },
    { key: 'expiring_soon', label: 'Segera Berakhir', color: '#B45309' },
    { key: 'expired', label: 'Kedaluwarsa', color: '#C0262D' },
    { key: 'no_expiry', label: 'Tanpa Masa Berlaku', color: '#5B6B82' },
];

export default function DocumentsIndex({
    documents,
    tab,
    filters,
    categories,
    vessels,
    groupCounts,
    validityCounts,
    canCreate,
}: PageProps<{
    tab?: string;
    documents: {
        data: DocRow[];
        current_page: number;
        last_page: number;
        per_page: number;
        total: number;
        from: number | null;
        to: number | null;
        prev_page_url: string | null;
        next_page_url: string | null;
    };
    filters: Record<string, any>;
    categories: Array<{ code: string; name: string; group_code: string }>;
    vessels: Array<{ id: number; vessel_name: string; vessel_type: string }>;
    groupCounts: Record<string, number>;
    validityCounts: Record<string, number>;
    canCreate?: boolean;
}>) {
    const { auth } = usePage<PageProps>().props;
    // Batch download/export HANYA untuk akun Developer. Role perusahaan hanya boleh unduh individual.
    const canBatch = Boolean(auth.user?.can_batch);
    const [search, setSearch] = useState(filters.search ?? '');
    const [letterOpen, setLetterOpen] = useState(false);
    const [exportOpen, setExportOpen] = useState(false);
    const [exportBasis, setExportBasis] = useState<ExportBasis>('label');
    const [exportValues, setExportValues] = useState<string[]>([]);
    const letterForm = useForm({
        to: '',
        subject: '',
        body: '',
        date: new Date().toISOString().slice(0, 10),
        signer: '',
        signer_title: '',
    });

    const group = filters.group ?? '';
    const activeTab = tab ?? 'arsip';
    const activeValidity = filters.validity ?? '';

    const totalAll = VALIDITY_TILES.reduce((s, t) => s + (validityCounts[t.key] ?? 0), 0);

    const exportOptions = useMemo(() => {
        if (exportBasis === 'label') {
            return categories.map((c) => ({ value: c.code, label: `${c.code} · ${c.name}` }));
        }
        if (exportBasis === 'kelompok') {
            return GROUPS.filter((g) => g.code).map((g) => ({ value: g.code, label: `${g.code} · ${g.label}` }));
        }
        if (exportBasis === 'pemilik') {
            return [
                { value: 'company', label: 'Perusahaan (PT Teratai Sejahtera Line)' },
                { value: 'vessel', label: 'Kapal (seluruh vessel)' },
                { value: 'crew', label: 'ABK' },
            ];
        }
        return vessels.map((v) => ({ value: String(v.id), label: v.vessel_name }));
    }, [exportBasis, categories, vessels]);

    const toggleExportValue = (value: string) => {
        setExportValues((prev) =>
            prev.includes(value) ? prev.filter((v) => v !== value) : [...prev, value],
        );
    };

    const changeExportBasis = (basis: ExportBasis) => {
        setExportBasis(basis);
        setExportValues([]);
    };

    const downloadExport = () => {
        if (exportValues.length === 0) return;
        const params = new URLSearchParams();
        params.set('basis', exportBasis);
        exportValues.forEach((value) => params.append('values[]', value));
        window.location.href = `/dokumen/export/zip?${params.toString()}`;
        setExportOpen(false);
    };

    const activeFilterCount = [
        'search',
        'group',
        'owner_type',
        'vessel_id',
        'verification',
        'validity',
    ].filter((k) => (filters[k] ?? '') !== '').length;

    const apply = (e: FormEvent) => {
        e.preventDefault();
        router.get('/dokumen', { ...filters, search }, { preserveState: true, replace: true });
    };

    const setFilter = (key: string, value: string) => {
        router.get(
            '/dokumen',
            { ...filters, [key]: value || undefined },
            { preserveState: true, replace: true },
        );
    };

    const toggleValidity = (key: string) => {
        setFilter('validity', activeValidity === key ? '' : key);
    };

    const resetFilters = () => {
        setSearch('');
        router.get(
            '/dokumen',
            activeTab !== 'arsip' ? { tab: activeTab } : {},
            { preserveState: true, replace: true },
        );
    };

    const columns: ColumnsType<DocRow> = [
        {
            title: 'Dokumen',
            key: 'document',
            width: '35%',
            render: (_, row) => {
                const railColor =
                    row.validity === 'expired'
                        ? '#1D4E9E'
                        : row.validity === 'expiring_soon'
                          ? '#B45309'
                          : 'transparent';
                return (
                    <div className="flex items-start gap-3">
                        {railColor !== 'transparent' && (
                            <div
                                style={{
                                    width: 3,
                                    minHeight: 48,
                                    borderRadius: 999,
                                    background: railColor,
                                    flexShrink: 0,
                                }}
                            />
                        )}
                        <div className="min-w-0">
                            <Link
                                href={`/dokumen/${row.id}`}
                                className="text-sm font-semibold text-[#0F172A] hover:text-[#1D4E9E]"
                            >
                                {row.document_name}
                            </Link>
                            <p className="mt-0.5 text-xs text-[#5B6B82]">
                                {row.category_name ?? 'Tanpa kategori'}
                                {row.document_number ? ` · No. ${row.document_number}` : ''}
                                {row.archive_number ? ` · ${row.archive_number}` : ''}
                            </p>
                            <div className="mt-1 flex flex-wrap gap-1">
                                <Badge tone={row.source_type === 'terbitan' ? 'primary' : 'info'}>
                                    {row.source_type === 'terbitan' ? 'Terbitan' : 'Unggahan'}
                                </Badge>
                                {row.is_voided && <Badge tone="danger">VOID</Badge>}
                                {row.has_endorsement && <Badge tone="warning">Endorsemen</Badge>}
                            </div>
                        </div>
                    </div>
                );
            },
        },
        {
            title: 'Milik',
            key: 'owner',
            width: '15%',
            render: (_, row) => (
                <div>
                    <p className="text-sm text-[#0F172A]">{row.owner_name}</p>
                    <Tag
                        style={{
                            background: '#F3F6FA',
                            borderColor: '#E2E8F0',
                            color: '#5B6B82',
                            fontSize: 10,
                            fontFamily: 'monospace',
                            textTransform: 'uppercase',
                            letterSpacing: '0.05em',
                        }}
                    >
                        {row.owner_type === 'company'
                            ? 'Perusahaan'
                            : row.owner_type === 'crew'
                              ? 'ABK'
                              : 'Kapal'}
                    </Tag>
                </div>
            ),
        },
        {
            title: 'Masa Berlaku',
            key: 'expiry',
            width: '18%',
            render: (_, row) => {
                const d = row.days_left ?? null;
                if (!row.has_expiry || !row.expiry_date) {
                    return <span className="text-xs text-[#5B6B82]">Tanpa masa berlaku</span>;
                }
                if (d === null) {
                    return (
                        <div>
                            <p className="font-mono text-[13px] text-[#0F172A]">
                                {row.expiry_date}
                            </p>
                            <p className="mt-0.5 text-xs text-[#5B6B82]">sisa hari tidak tersedia</p>
                        </div>
                    );
                }
                const textColor = d < 0 ? '#1D4E9E' : d <= 30 ? '#B45309' : '#5B6B82';
                return (
                    <div>
                        <p className="font-mono text-[13px] text-[#0F172A]">{row.expiry_date}</p>
                        <p className="mt-0.5 text-xs font-medium" style={{ color: textColor }}>
                            {d < 0 ? `lewat ${Math.abs(d)} hari` : `${d} hari lagi`}
                        </p>
                    </div>
                );
            },
        },
        {
            title: 'Status Berlaku',
            key: 'validity',
            width: '15%',
            render: (_, row) => (
                <Badge tone={VALIDITY_TONES[row.validity] ?? 'neutral'}>
                    {VALIDITY_TEXT[row.validity] ?? row.validity}
                </Badge>
            ),
        },
        {
            title: 'Verifikasi',
            key: 'verification',
            width: '12%',
            render: (_, row) => (
                <Badge tone={VERIF_TONES[row.verification_status] ?? 'neutral'}>
                    {VERIFICATION_STATUS_LABELS[row.verification_status] ??
                        row.verification_status}
                </Badge>
            ),
        },
        {
            title: '',
            key: 'actions',
            width: '5%',
            align: 'right',
            render: (_, row) => (
                <Link href={`/dokumen/${row.id}`} className="btn-detail">
                    Lihat Detail <ChevronRight size={13} aria-hidden="true" />
                </Link>
            ),
        },
    ];

    return (
        <AuthenticatedLayout>
            <Head title="Dokumen" />

            <PageHeader
                eyebrow="Register Dokumen"
                title="Pusat Dokumen"
                description="Seluruh dokumen perusahaan, kapal, awak, dan perjalanan dalam satu register terpadu. Status verifikasi dan masa berlaku disajikan terpisah agar keduanya tidak tertukar."
                actions={
                    <>
                        {canCreate && (
                            <>
                                <Button onClick={() => setLetterOpen(true)} icon={<FileText size={15} />}>
                                    Terbitkan Surat Umum
                                </Button>
                                <Link href="/dokumen/create">
                                    <Button type="primary" icon={<Plus size={16} />}>
                                        Unggah Dokumen
                                    </Button>
                                </Link>
                            </>
                        )}
                        {canBatch && (
                            <Button onClick={() => setExportOpen(true)} icon={<Download size={15} />}>
                                Ekspor ZIP (Developer)
                            </Button>
                        )}
                    </>
                }
            />

            <div className="mb-5 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-5">
                    <div className="col-span-2 flex min-w-0 flex-col rounded-2xl bg-[#1D4E9E] p-4 text-white shadow-[0_10px_30px_-16px_rgba(29,78,158,0.6)] lg:col-span-1">
                        <p className="flex items-center gap-1.5 truncate font-mono text-[10px] font-medium uppercase tracking-[0.16em] text-white/80">
                            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-white/80" />
                            Total Dokumen
                        </p>
                        <div className="mt-2 flex flex-1 flex-col justify-center">
                            <p className="text-[28px] font-semibold leading-tight tabular-nums tracking-tight">
                                {formatNumber(totalAll)}
                            </p>
                            <p className="mt-0.5 text-[11px] text-white/75">di seluruh register</p>
                        </div>
                    </div>
                    {VALIDITY_TILES.map((t) => {
                        const count = validityCounts[t.key] ?? 0;
                        const pct = totalAll > 0 ? Math.round((count / totalAll) * 100) : 0;
                        const isActive = activeValidity === t.key;
                        return (
                            <button
                                key={t.key}
                                type="button"
                                onClick={() => toggleValidity(t.key)}
                                className="flex min-w-0 flex-col rounded-2xl border bg-white p-4 text-left transition-colors hover:border-[#0F172A]/20"
                                style={{
                                    background: isActive ? '#EEF4FC' : '#FFFFFF',
                                    borderColor: isActive ? '#1D4E9E' : '#E2E8F0',
                                }}
                            >
                                <p className="flex items-center gap-1.5 truncate font-mono text-[10px] font-medium uppercase tracking-[0.16em] text-[#5B6B82]">
                                    <span
                                        className="h-1.5 w-1.5 shrink-0 rounded-full"
                                        style={{ background: t.color }}
                                    />
                                    {t.label}
                                </p>
                                <div className="mt-2 flex flex-1 flex-col justify-center">
                                    <p className="text-[26px] font-semibold leading-tight tabular-nums tracking-tight text-[#0F172A]">
                                        {formatNumber(count)}
                                    </p>
                                    <p className="mt-0.5 truncate text-[11px] text-[#5B6B82]">
                                        {isActive ? 'Filter aktif · klik untuk lepas' : `${pct}% dari total`}
                                    </p>
                                </div>
                            </button>
                        );
                    })}
            </div>

            <TabNav
                tabs={TABS.map((t) => ({ key: t.key, label: t.label, icon: t.icon }))}
                active={activeTab}
                onChange={(key) =>
                    router.get('/dokumen', { ...filters, tab: key }, { preserveState: true })
                }
            />

                        <FilterPanel
                className="mt-3"
                activeCount={activeFilterCount}
                onReset={resetFilters}
                hint="Saring dokumen berdasarkan kelompok, pemilik, kapal, verifikasi, dan masa berlaku"
            >
                <div className="flex flex-wrap items-center gap-1.5">
                    <span className="me-1 hidden font-mono text-[10px] font-medium uppercase tracking-[0.16em] text-[#5B6B82] sm:inline">
                        Kelompok
                    </span>
                    {GROUPS.map((g) => {
                        const isActive = (group ?? '') === g.code;
                        return (
                            <Button
                                key={g.code}
                                size="small"
                                type={isActive ? 'primary' : 'default'}
                                onClick={() => setFilter('group', g.code)}
                                style={
                                    !isActive
                                        ? { borderColor: '#E2E8F0', color: '#5B6B82', background: '#fff' }
                                        : undefined
                                }
                            >
                                {g.code && (
                                    <span
                                        className="me-1 font-mono text-[11px] font-semibold"
                                        style={{ color: isActive ? '#0B223D' : 'rgba(29,78,158,0.6)' }}
                                    >
                                        {g.code}
                                    </span>
                                )}
                                {g.label}
                                {g.code && groupCounts[g.code] !== undefined && (
                                    <span
                                        className="ms-1 rounded-full px-1.5 py-0.5 font-mono text-[10px] font-medium"
                                        style={{
                                            background: isActive ? 'rgba(255,255,255,0.2)' : '#F3F6FA',
                                            color: isActive ? '#fff' : '#5B6B82',
                                        }}
                                    >
                                        {formatNumber(groupCounts[g.code])}
                                    </span>
                                )}
                            </Button>
                        );
                    })}
                </div>
                <div className="my-4 h-px bg-[#EDF1F7]" />
                <form onSubmit={apply} className="grid grid-cols-1 items-end gap-3 md:grid-cols-2 xl:grid-cols-12">
                    <FilterField label="Cari dokumen" className="md:col-span-2 xl:col-span-6">
                        <Input
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Nama atau nomor dokumen…"
                            prefix={<Search size={15} className="text-[#8796AA]" />}
                            allowClear
                            aria-label="Cari dokumen"
                        />
                    </FilterField>
                    <FilterField label="Pemilik" className="xl:col-span-3">
                        <Select
                            value={filters.owner_type ?? ''}
                            onChange={(v) => setFilter('owner_type', v)}
                            className="w-full"
                            options={[
                                { value: '', label: 'Semua Pemilik' },
                                { value: 'company', label: 'Perusahaan' },
                                { value: 'vessel', label: 'Kapal' },
                            ]}
                        />
                    </FilterField>
                    <FilterField label="Kapal" className="xl:col-span-3">
                        <Select
                            value={filters.vessel_id ?? ''}
                            onChange={(v) => setFilter('vessel_id', v)}
                            className="w-full"
                            options={[
                                { value: '', label: 'Semua Kapal' },
                                ...vessels.map((v) => ({
                                    value: String(v.id),
                                    label: v.vessel_name,
                                })),
                            ]}
                        />
                    </FilterField>
                    <FilterField label="Status verifikasi" className="xl:col-span-5">
                        <Select
                            value={filters.verification ?? ''}
                            onChange={(v) => setFilter('verification', v)}
                            className="w-full"
                            options={[
                                { value: '', label: 'Semua Verifikasi' },
                                ...Object.entries(VERIFICATION_STATUS_LABELS).map(([k, v]) => ({
                                    value: k,
                                    label: v,
                                })),
                            ]}
                        />
                    </FilterField>
                    <FilterField label="Masa berlaku" className="xl:col-span-5">
                        <Select
                            value={filters.validity ?? ''}
                            onChange={(v) => setFilter('validity', v)}
                            className="w-full"
                            options={[
                                { value: '', label: 'Semua Masa Berlaku' },
                                { value: 'normal', label: 'Normal' },
                                { value: 'expiring_14', label: '≤14 Hari' },
                                { value: 'expiring_soon', label: '≤30 Hari' },
                                { value: 'expired', label: 'Kedaluwarsa' },
                                { value: 'no_expiry', label: 'Tanpa Masa Berlaku' },
                            ]}
                        />
                    </FilterField>
                    <FilterField label={<FilterActionLabel />} className="xl:col-span-2">
                        <Button type="primary" htmlType="submit" icon={<Search size={15} />} className="h-10 w-full">
                            Terapkan
                        </Button>
                    </FilterField>
                </form>
            </FilterPanel>

            <section>
                {documents.data.length > 0 && (
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                        <p className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-[#5B6B82]">
                            {formatNumber(documents.total)} dokumen ditemukan
                            {documents.last_page > 1 &&
                                ` · halaman ${documents.current_page} / ${documents.last_page}`}
                        </p>
                        <p className="flex items-center gap-3 text-[11px] text-[#5B6B82]">
                            <span className="flex items-center gap-1.5">
                                <span
                                    aria-hidden="true"
                                    className="h-3 w-[3px] rounded-full"
                                    style={{ background: '#B45309' }}
                                />
                                ≤ 30 hari
                            </span>
                            <span className="flex items-center gap-1.5">
                                <span
                                    aria-hidden="true"
                                    className="h-3 w-[3px] rounded-full"
                                    style={{ background: '#1D4E9E' }}
                                />
                                kedaluwarsa
                            </span>
                        </p>
                    </div>
                )}

                {documents.data.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-[#E2E8F0] bg-[#F3F6FA]/40 px-6 py-16 text-center">
                        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-white text-[#5B6B82] shadow-sm ring-1 ring-inset ring-[#E2E8F0]">
                            <FileStack size={20} />
                        </span>
                        <p className="mt-4 text-sm font-semibold text-[#0F172A]">
                            Tidak ada dokumen cocok
                        </p>
                        <p className="mt-1 text-xs text-[#5B6B82]">
                            Ubah filter atau unggah dokumen baru.
                        </p>
                        {canCreate && (
                            <Link href="/dokumen/create">
                                <Button type="primary" className="mt-5" icon={<Plus size={15} />}>
                                    Unggah Dokumen
                                </Button>
                            </Link>
                        )}
                    </div>
                ) : (
                    <Table
                        columns={columns}
                        dataSource={documents.data}
                        rowKey="id"
                        pagination={false}
                        scroll={{ x: 800 }}
                        className="rounded-2xl border border-[#E2E8F0] bg-white shadow-[0_20px_44px_-32px_rgba(15,23,42,0.4)]"
                        size="middle"
                        onRow={(record) => ({
                            id: `record-doc-${record.id}`,
                        })}
                    />
                )}

                {documents.last_page > 1 && (
                    <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <p className="text-xs text-[#5B6B82]">
                            Menampilkan{' '}
                            <span className="font-mono font-semibold text-[#0F172A]">
                                {documents.from}–{documents.to}
                            </span>{' '}
                            dari{' '}
                            <span className="font-mono font-semibold text-[#0F172A]">
                                {formatNumber(documents.total)}
                            </span>{' '}
                            dokumen
                        </p>
                        <div className="flex items-center gap-2">
                            <Button
                                disabled={!documents.prev_page_url}
                                onClick={() =>
                                    documents.prev_page_url &&
                                    router.get(documents.prev_page_url, {}, { preserveState: true })
                                }
                            >
                                Sebelumnya
                            </Button>
                            <span className="rounded-lg bg-[#F3F6FA] px-3 py-1.5 font-mono text-xs font-medium text-[#5B6B82]">
                                {documents.current_page} / {documents.last_page}
                            </span>
                            <Button
                                disabled={!documents.next_page_url}
                                onClick={() =>
                                    documents.next_page_url &&
                                    router.get(documents.next_page_url, {}, { preserveState: true })
                                }
                            >
                                Berikutnya
                            </Button>
                        </div>
                    </div>
                )}
            </section>

            <Modal show={letterOpen} onClose={() => setLetterOpen(false)} maxWidth="lg">
                <form
                    onSubmit={(e) => {
                        e.preventDefault();
                        letterForm.post('/dokumen/surat-umum', {
                            preserveScroll: true,
                            onSuccess: () => {
                                setLetterOpen(false);
                                letterForm.reset();
                            },
                        });
                    }}
                >
                    <div className="border-b border-[#E2E8F0] px-6 py-5">
                        <p className="font-mono text-[10px] font-medium uppercase tracking-[0.18em] text-[#5B6B82]">
                            Surat Keluar
                        </p>
                        <h2 className="mt-1 text-lg font-semibold tracking-tight text-[#0F172A]">
                            Terbitkan Surat Umum
                        </h2>
                        <p className="mt-1.5 text-xs leading-relaxed text-[#5B6B82]">
                            Nomor surat dibuat otomatis mengikuti pola{' '}
                            {'{seq}/TSL/{bulan romawi}/{tahun}'}. PDF berkop PT Teratai Sejahtera Line
                            diarsipkan otomatis ke register.
                        </p>
                    </div>
                    <div className="p-6">
                        <Row gutter={16}>
                            <Col span={24}>
                                <label className="block font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-[#5B6B82]">
                                    Kepada Yth. <span className="text-[#1D4E9E]">*</span>
                                </label>
                                <Input
                                    value={letterForm.data.to}
                                    onChange={(e) => letterForm.setData('to', e.target.value)}
                                    placeholder="mis. PT Sinar Laut Maritim"
                                    className="mt-1"
                                />
                            </Col>
                            <Col span={24}>
                                <label className="mt-4 block font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-[#5B6B82]">
                                    Perihal / Subjek <span className="text-[#1D4E9E]">*</span>
                                </label>
                                <Input
                                    value={letterForm.data.subject}
                                    onChange={(e) => letterForm.setData('subject', e.target.value)}
                                    placeholder="mis. Surat Perintah Bongkar Muat"
                                    className="mt-1"
                                />
                            </Col>
                            <Col span={12}>
                                <label className="mt-4 block font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-[#5B6B82]">
                                    Tanggal
                                </label>
                                <Input
                                    type="date"
                                    value={letterForm.data.date}
                                    onChange={(e) => letterForm.setData('date', e.target.value)}
                                    className="mt-1"
                                />
                            </Col>
                            <Col span={12}>
                                <label className="mt-4 block font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-[#5B6B82]">
                                    Penandatangan
                                </label>
                                <Input
                                    value={letterForm.data.signer}
                                    onChange={(e) => letterForm.setData('signer', e.target.value)}
                                    placeholder="H. Syarif"
                                    className="mt-1"
                                />
                            </Col>
                            <Col span={24}>
                                <label className="mt-4 block font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-[#5B6B82]">
                                    Isi Surat <span className="text-[#1D4E9E]">*</span>
                                </label>
                                <Input.TextArea
                                    rows={6}
                                    value={letterForm.data.body}
                                    onChange={(e) => letterForm.setData('body', e.target.value)}
                                    placeholder="Dengan hormat, bersama ini kami menyampaikan ..."
                                    className="mt-1"
                                />
                                {letterForm.errors.body && (
                                    <p className="mt-1 text-xs text-[#1D4E9E]">
                                        {letterForm.errors.body}
                                    </p>
                                )}
                            </Col>
                        </Row>
                    </div>
                    <div className="flex flex-col-reverse gap-2 border-t border-[#E2E8F0] bg-[#F3F6FA]/50 px-6 py-4 sm:flex-row sm:justify-end">
                        <Button onClick={() => setLetterOpen(false)}>Batal</Button>
                        <Button
                            type="primary"
                            htmlType="submit"
                            loading={letterForm.processing}
                        >
                            {letterForm.processing ? 'Menerbitkan…' : 'Terbitkan & Cetak PDF'}
                        </Button>
                    </div>
                </form>
            </Modal>

            {canBatch && (
            <Modal
                show={exportOpen}
                onClose={() => setExportOpen(false)}
                maxWidth="lg"
                title="Ekspor Dokumen (ZIP) - Khusus Developer"
                description="Pilih dasar pengelompokan, lalu pilih satu atau beberapa kategori. Struktur folder di dalam ZIP mengikuti kategori yang dipilih."
                footer={
                    <>
                        <Button onClick={() => setExportOpen(false)}>Batal</Button>
                        <Button
                            type="primary"
                            icon={<Download size={15} />}
                            disabled={exportValues.length === 0}
                            onClick={downloadExport}
                        >
                            Unduh ZIP ({exportValues.length} dipilih)
                        </Button>
                    </>
                }
            >
                <div className="space-y-5 p-4 sm:p-6">
                    <div>
                        <label className="mb-1.5 block text-xs font-medium text-[#5B6B82]">
                            Kelompokkan berdasarkan
                        </label>
                        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                            {EXPORT_BASIS_OPTIONS.map((option) => {
                                const active = exportBasis === option.value;
                                return (
                                    <button
                                        key={option.value}
                                        type="button"
                                        onClick={() => changeExportBasis(option.value)}
                                        className={`rounded-xl border px-3 py-2 text-left text-sm font-medium transition-colors ${
                                            active
                                                ? 'border-[#1D4E9E] bg-[#EEF4FC] text-[#1D4E9E]'
                                                : 'border-[#E2E8F0] bg-white text-[#0F172A] hover:border-[#0F172A]/20'
                                        }`}
                                    >
                                        {option.label}
                                    </button>
                                );
                            })}
                        </div>
                        <p className="mt-1.5 text-xs text-[#5B6B82]">
                            {EXPORT_BASIS_OPTIONS.find((o) => o.value === exportBasis)?.hint}.
                        </p>
                    </div>

                    <div>
                        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                            <label className="text-xs font-medium text-[#5B6B82]">
                                Pilih {EXPORT_BASIS_OPTIONS.find((o) => o.value === exportBasis)?.label}
                            </label>
                            <div className="flex items-center gap-3 text-xs">
                                <button
                                    type="button"
                                    className="font-medium text-[#1D4E9E] hover:underline"
                                    onClick={() => setExportValues(exportOptions.map((o) => o.value))}
                                >
                                    Pilih semua
                                </button>
                                <button
                                    type="button"
                                    className="font-medium text-[#5B6B82] hover:underline"
                                    onClick={() => setExportValues([])}
                                >
                                    Kosongkan
                                </button>
                            </div>
                        </div>
                        <div className="max-h-64 overflow-y-auto rounded-xl border border-[#E2E8F0] bg-white">
                            {exportOptions.map((option) => (
                                <label
                                    key={option.value}
                                    className="flex cursor-pointer items-center gap-2.5 border-b border-[#EEF2F7] px-3 py-2.5 text-sm text-[#0F172A] last:border-b-0 hover:bg-[#F8FAFC]"
                                >
                                    <input
                                        type="checkbox"
                                        checked={exportValues.includes(option.value)}
                                        onChange={() => toggleExportValue(option.value)}
                                        className="h-4 w-4 rounded border-[#CBD5E1] accent-[#1D4E9E]"
                                    />
                                    <span className="min-w-0 break-words">{option.label}</span>
                                </label>
                            ))}
                        </div>
                        <p className="mt-2 text-xs leading-relaxed text-[#5B6B82]">
                            ZIP berisi berkas dokumen sesuai struktur folder pilihan dan
                            Daftar_Dokumen.csv sebagai manifest. Dokumen tanpa berkas tetap
                            tercatat di manifest.
                        </p>
                    </div>
                </div>
            </Modal>
            )}
        </AuthenticatedLayout>
    );
}
