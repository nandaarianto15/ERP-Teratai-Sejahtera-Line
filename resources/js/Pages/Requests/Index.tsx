import FormErrors from '@/Components/FormErrors';
import { useKaptenMobile } from '@/Components/kapten-mobile/useIsMobile';
import Modal from '@/Components/Modal';
import KaptenRequestsIndex from '@/Pages/KaptenMobile/RequestsIndex';
import PrimaryButton from '@/Components/PrimaryButton';
import SecondaryButton from '@/Components/SecondaryButton';
import Badge, { type BadgeTone } from '@/Components/ui/Badge';
import Card from '@/Components/ui/Card';
import ConfirmModal from '@/Components/ui/ConfirmModal';
import FilterPanel, { FilterActionLabel, FilterField } from '@/Components/ui/FilterPanel';
import PageHeader from '@/Components/ui/PageHeader';
import TabNav from '@/Components/ui/TabNav';
import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { formatDate, formatDateTime } from '@/lib/format';
import { type PageProps } from '@/types';
import { Head, router, useForm } from '@inertiajs/react';
import { Button, Checkbox, Input, InputNumber, Select as AntSelect, Table } from 'antd';
import {
    CheckCircle2,
    ClipboardList,
    Eye,
    PackageCheck,
    Plus,
    Search,
    ShoppingCart,
    Trash2,
    XCircle,
} from 'lucide-react';
import { FormEvent, useEffect, useState } from 'react';

interface RequestItemRow {
    id: number;
    inventory_item_id: number | null;
    inventory_item_name?: string | null;
    inventory_item_sku?: string | null;
    inventory_item_unit?: string | null;
    item_name: string;
    specification: string | null;
    qty: number;
    unit: string;
    notes: string | null;
    fulfilled_inventory_item_id: number | null;
    fulfilled_inventory_item_name?: string | null;
    fulfilled_location: string | null;
    fulfillment_status: string;
    fulfillment_note: string | null;
    fulfilled_at: string | null;
}

interface RequestRow {
    id: number;
    request_no: string;
    requester_id: number | null;
    requester_name?: string | null;
    vessel_id: number | null;
    vessel_name?: string | null;
    needed_date: string | null;
    priority: string;
    purpose: string | null;
    notes: string | null;
    status: string;
    rejection_reason: string | null;
    status_label?: string | null;
    approved_by: number | null;
    approved_by_name?: string | null;
    approved_at: string | null;
    fulfilled_by: number | null;
    fulfilled_by_name?: string | null;
    fulfilled_at: string | null;
    fulfillment_notes: string | null;
    items: RequestItemRow[];
    items_count: number;
    items_summary: string;
    created_at: string | null;
    updated_at: string | null;
}

interface VesselOption {
    id: number;
    vessel_name: string;
}

interface InventoryItemOption {
    id: number;
    sku: string;
    name: string;
    unit: string;
    category?: string;
    stok_kantor: number;
}

interface CreateItemRow {
    inventory_item_id: string;
    item_name: string;
    specification: string;
    qty: string;
    unit: string;
    notes: string;
}

interface FulfillRow {
    id: number;
    item_name: string;
    qty: number;
    unit: string;
    inventory_item_id: string;
    destination: string;
    mode: 'stock' | 'non_stok';
    note: string;
}

interface CanProps {
    create: boolean;
    approve: boolean;
    fulfill: boolean;
    own_scope_only: boolean;
}

const LEGACY_STATUS_MAP: Record<string, string> = {
    disetujui_atasan: 'disetujui',
    diproses: 'disetujui',
};

function normalizeStatus(status: string | null | undefined): string {
    const raw = String(status ?? '');
    return LEGACY_STATUS_MAP[raw] ?? raw;
}

const STATUS_LABELS: Record<string, string> = {
    diajukan: 'Menunggu Persetujuan',
    disetujui: 'Disetujui',
    ditolak: 'Ditolak',
    selesai: 'Selesai',
};

const STATUS_TONES: Record<string, BadgeTone> = {
    diajukan: 'warning',
    disetujui: 'info',
    ditolak: 'danger',
    selesai: 'success',
};

const FULFILLMENT_LABELS: Record<string, string> = {
    pending: 'Menunggu',
    terpenuhi: 'Terpenuhi',
    non_stok: 'Non-stok',
};

const FULFILLMENT_TONES: Record<string, BadgeTone> = {
    pending: 'neutral',
    terpenuhi: 'success',
    non_stok: 'warning',
};

function formatQty(value: unknown, unit?: string): string {
    const n = Number(value ?? 0);
    const safe = Number.isFinite(n) ? n : 0;
    const formatted = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 }).format(safe);
    return unit ? `${formatted} ${unit}` : formatted;
}

function emptyItemRow(): CreateItemRow {
    return { inventory_item_id: '', item_name: '', specification: '', qty: '', unit: '', notes: '' };
}

function locationLabel(location: string | null | undefined, vessels: VesselOption[]): string {
    if (!location) return '-';
    if (location.startsWith('kapal:')) {
        const id = Number(location.slice(6));
        return vessels.find((v) => v.id === id)?.vessel_name ?? `Kapal #${id}`;
    }
    if (location === 'kantor') return 'Gudang Kantor';
    if (location === 'keluar') return 'Keluar gudang (tanpa kapal)';
    return location;
}

type ConfirmKind = 'approve' | 'reject' | 'fulfill';

export default function RequestsIndex({
    requests = [],
    filters = { q: '', status: '', priority: '' },
    summary = {},
    vessels = [],
    inventoryItems = [],
    can = { create: false, approve: false, fulfill: false, own_scope_only: false },
}: PageProps<{
    requests?: RequestRow[];
    filters?: { q?: string; status?: string; priority?: string };
    summary?: Record<string, number>;
    vessels?: VesselOption[];
    inventoryItems?: InventoryItemOption[];
    can?: CanProps;
}>) {
    const [filter, setFilter] = useState({
        q: String(filters.q ?? ''),
        status: String(filters.status ?? ''),
        priority: String(filters.priority ?? ''),
    });
    const filterSignature = JSON.stringify(filters);
    useEffect(() => {
        setFilter({
            q: String(filters.q ?? ''),
            status: String(filters.status ?? ''),
            priority: String(filters.priority ?? ''),
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [filterSignature]);

    const applyFilter = (override?: Partial<typeof filter>) => {
        const next = { ...filter, ...(override ?? {}) };
        setFilter(next);
        router.get(
            '/permintaan-barang',
            {
                ...(next.q.trim() ? { q: next.q.trim() } : {}),
                ...(next.status && next.status !== 'semua' ? { status: next.status } : {}),
                ...(next.priority && next.priority !== 'semua' ? { priority: next.priority } : {}),
            },
            { preserveState: true, preserveScroll: true, replace: true },
        );
    };

    const activeFilterCount = [filter.q.trim(), filter.status && filter.status !== 'semua' ? filter.status : '', filter.priority && filter.priority !== 'semua' ? filter.priority : ''].filter(Boolean).length;

    // ===== Modal & aksi =====
    const [detailTarget, setDetailTarget] = useState<RequestRow | null>(null);
    const [createOpen, setCreateOpen] = useState(false);
    const [createClientError, setCreateClientError] = useState<string | null>(null);
    const [rejectTarget, setRejectTarget] = useState<RequestRow | null>(null);
    const [rejectClientError, setRejectClientError] = useState<string | null>(null);
    const [fulfillTarget, setFulfillTarget] = useState<RequestRow | null>(null);
    const [fulfillErrors, setFulfillErrors] = useState<Record<string, string>>({});
    const [confirm, setConfirm] = useState<{ kind: ConfirmKind; request: RequestRow } | null>(null);
    const [processing, setProcessing] = useState(false);

    const detailRequest = detailTarget ? requests.find((r) => r.id === detailTarget.id) ?? detailTarget : null;

    const createForm = useForm({
        vessel_id: '',
        needed_date: '',
        priority: 'normal',
        purpose: '',
        notes: '',
        items: [emptyItemRow()] as CreateItemRow[],
    });

    const rejectForm = useForm({ rejection_reason: '' });

    const fulfillForm = useForm({
        fulfillment_notes: '',
        items: [] as FulfillRow[],
    });

    // Kapten murni di layar mobile (< 1024px): halaman permintaan sederhana (semua hook di atas
    // sudah dipanggil agar urutan hook tetap stabil). Desktop dan role lain tidak berubah.
    const isKaptenMobile = useKaptenMobile();
    if (isKaptenMobile) {
        return (
            <KaptenRequestsIndex
                requests={requests}
                summary={summary}
                vessels={vessels}
                inventoryItems={inventoryItems}
                can={can}
            />
        );
    }

    const openCreate = () => {
        createForm.clearErrors();
        setCreateClientError(null);
        createForm.setData({
            vessel_id: '',
            needed_date: '',
            priority: 'normal',
            purpose: '',
            notes: '',
            items: [emptyItemRow()],
        });
        setCreateOpen(true);
    };

    const updateCreateItem = (index: number, patch: Partial<CreateItemRow>) => {
        const next = createForm.data.items.map((item, i) => (i === index ? { ...item, ...patch } : item));
        createForm.setData('items', next);
    };

    const selectCreateInventory = (index: number, value: string) => {
        const inv = inventoryItems.find((item) => String(item.id) === value);
        updateCreateItem(index, {
            inventory_item_id: value,
            ...(inv ? { item_name: inv.name, unit: inv.unit } : {}),
        });
    };

    const addCreateItem = () => {
        createForm.setData('items', [...createForm.data.items, emptyItemRow()]);
    };

    const removeCreateItem = (index: number) => {
        if (createForm.data.items.length <= 1) return;
        createForm.setData('items', createForm.data.items.filter((_, i) => i !== index));
    };

    const submitCreate = (e: FormEvent) => {
        e.preventDefault();
        const items = createForm.data.items;
        if (items.length === 0) {
            setCreateClientError('Tambahkan minimal satu item barang.');
            return;
        }
        for (let i = 0; i < items.length; i++) {
            const item = items[i];
            if (!item.item_name.trim()) {
                setCreateClientError(`Nama barang pada item ke-${i + 1} wajib diisi.`);
                return;
            }
            const qty = Number(item.qty);
            if (!Number.isFinite(qty) || qty <= 0) {
                setCreateClientError(`Jumlah pada item ke-${i + 1} harus lebih dari 0.`);
                return;
            }
            if (!item.unit.trim()) {
                setCreateClientError(`Satuan pada item ke-${i + 1} wajib diisi.`);
                return;
            }
        }
        setCreateClientError(null);
        createForm.post('/permintaan-barang', {
            preserveScroll: true,
            onSuccess: () => {
                setCreateOpen(false);
                createForm.reset();
            },
        });
    };

    const openReject = (row: RequestRow) => {
        setRejectTarget(row);
        setRejectClientError(null);
        rejectForm.clearErrors();
        rejectForm.setData({ rejection_reason: '' });
    };

    const askRejectConfirm = () => {
        if (!rejectTarget) return;
        if (!rejectForm.data.rejection_reason.trim()) {
            setRejectClientError('Alasan penolakan wajib diisi.');
            return;
        }
        setRejectClientError(null);
        setConfirm({ kind: 'reject', request: rejectTarget });
    };

    const openFulfill = (row: RequestRow) => {
        setFulfillErrors({});
        fulfillForm.clearErrors();
        const defaultDestination = row.vessel_id ? `kapal:${row.vessel_id}` : 'keluar';
        fulfillForm.setData({
            fulfillment_notes: '',
            items: row.items.map((item) => ({
                id: item.id,
                item_name: item.item_name,
                qty: Number(item.qty),
                unit: item.unit,
                inventory_item_id: item.inventory_item_id ? String(item.inventory_item_id) : '',
                destination: defaultDestination,
                mode: 'stock' as const,
                note: '',
            })),
        });
        setFulfillTarget(row);
    };

    const updateFulfillRow = (index: number, patch: Partial<FulfillRow>) => {
        const next = fulfillForm.data.items.map((item, i) => (i === index ? { ...item, ...patch } : item));
        fulfillForm.setData('items', next);
    };

    const askFulfillConfirm = () => {
        if (!fulfillTarget) return;
        const items = fulfillForm.data.items;
        for (let i = 0; i < items.length; i++) {
            const item = items[i];
            if (item.mode === 'non_stok') {
                if (!item.note.trim()) {
                    setFulfillErrors({ items: `Catatan wajib diisi untuk item non-stok: ${item.item_name}.` });
                    return;
                }
                continue;
            }
            if (!item.inventory_item_id) {
                setFulfillErrors({ items: `Pilih item inventory untuk ${item.item_name}, atau tandai sebagai non-stok.` });
                return;
            }
            const inv = inventoryItems.find((x) => String(x.id) === item.inventory_item_id);
            if (inv && Number(inv.stok_kantor) + 0.0001 < Number(item.qty)) {
                setFulfillErrors({
                    items: `Stok gudang kantor untuk ${inv.name} tidak mencukupi (tersedia ${formatQty(inv.stok_kantor)}, diminta ${formatQty(item.qty, item.unit)}).`,
                });
                return;
            }
        }
        setFulfillErrors({});
        setConfirm({ kind: 'fulfill', request: fulfillTarget });
    };

    // Tujuan pemenuhan mengikuti kapal pada permintaan (sama dengan aturan backend).
    const fulfillVessel = fulfillTarget?.vessel_id
        ? vessels.find((v) => v.id === fulfillTarget.vessel_id) ?? null
        : null;
    const destinationOptions = fulfillTarget?.vessel_id
        ? [
              {
                  value: `kapal:${fulfillTarget.vessel_id}`,
                  label: `Kirim ke ${fulfillVessel?.vessel_name ?? fulfillTarget.vessel_name ?? `Kapal #${fulfillTarget.vessel_id}`}`,
              },
          ]
        : [{ value: 'keluar', label: 'Keluar gudang (tanpa kapal)' }];

    const handleConfirm = () => {
        if (!confirm) return;
        const id = confirm.request.id;
        setProcessing(true);

        if (confirm.kind === 'approve') {
            router.post(
                `/permintaan-barang/${id}/approve`,
                {},
                {
                    preserveScroll: true,
                    onSuccess: () => setConfirm(null),
                    onFinish: () => setProcessing(false),
                },
            );
            return;
        }

        if (confirm.kind === 'reject') {
            rejectForm.post(`/permintaan-barang/${id}/reject`, {
                preserveScroll: true,
                onSuccess: () => {
                    setConfirm(null);
                    setRejectTarget(null);
                    rejectForm.reset();
                },
                onError: () => setConfirm(null),
                onFinish: () => setProcessing(false),
            });
            return;
        }

        // fulfill
        const payloadItems = fulfillForm.data.items.map((item) => ({
            id: item.id,
            inventory_item_id: item.mode === 'non_stok' || !item.inventory_item_id ? null : Number(item.inventory_item_id),
            destination: confirm.request.vessel_id ? `kapal:${confirm.request.vessel_id}` : 'keluar',
            mode: item.mode,
            note: item.note,
        }));
        router.post(
            `/permintaan-barang/${id}/fulfill`,
            {
                fulfillment_notes: fulfillForm.data.fulfillment_notes,
                items: payloadItems,
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setConfirm(null);
                    setFulfillTarget(null);
                    fulfillForm.reset();
                },
                onError: (errors) => {
                    setConfirm(null);
                    setFulfillErrors(errors as Record<string, string>);
                },
                onFinish: () => setProcessing(false),
            },
        );
    };

    const confirmConfig = (() => {
        if (!confirm) return null;
        const no = confirm.request.request_no;
        switch (confirm.kind) {
            case 'approve':
                return {
                    title: 'Setujui Permintaan',
                    message: `Setujui permintaan ${no}? Setelah disetujui, permintaan langsung dapat ditindaklanjuti gudang.`,
                    confirmLabel: 'Ya, setujui',
                    tone: 'primary' as const,
                };
            case 'reject':
                return {
                    title: 'Tolak Permintaan',
                    message: `Tolak permintaan ${no}? Alasan penolakan akan disimpan dan diberitahukan kepada pemohon.`,
                    confirmLabel: 'Ya, tolak',
                    tone: 'danger' as const,
                };
            case 'fulfill':
            default:
                return {
                    title: 'Proses Tindak Lanjut',
                    message: `Catat pemenuhan permintaan ${no}? Stok gudang kantor akan dikurangi dan dicatat sebagai mutasi${
                        confirm.request.vessel_id ? ' transfer ke gudang kapal.' : ' keluar gudang.'
                    }`,
                    confirmLabel: 'Ya, proses',
                    tone: 'primary' as const,
                };
        }
    })();

    const tabs = [
        { key: 'semua', label: 'Semua', count: summary.total ?? requests.length },
        { key: 'diajukan', label: 'Menunggu Persetujuan', count: summary.diajukan ?? 0 },
        { key: 'disetujui', label: 'Disetujui', count: summary.disetujui ?? 0 },
        { key: 'ditolak', label: 'Ditolak', count: summary.ditolak ?? 0 },
        { key: 'selesai', label: 'Selesai', count: summary.selesai ?? 0 },
    ];

    const waitingCount = summary.diajukan ?? 0;
    const readyCount = summary.disetujui ?? 0;

    const tableHint = can.own_scope_only
        ? 'Menampilkan permintaan barang yang Anda ajukan beserta status persetujuannya.'
        : can.fulfill && !can.create
          ? 'Antrean permintaan yang telah disetujui dan siap dipenuhi dari gudang.'
          : can.approve
            ? 'Permintaan barang yang menunggu persetujuan penyetuju.'
            : 'Daftar seluruh permintaan barang beserta status dan riwayat pemenuhannya.';

    return (
        <AuthenticatedLayout>
            <Head title="Permintaan Barang" />

            <PageHeader
                eyebrow="Permintaan Barang / PO"
                title={can.own_scope_only ? 'Permintaan Barang Saya' : 'Permintaan Barang'}
                description="Pengajuan kebutuhan barang kapal oleh kapten/awak, persetujuan satu tingkat, serta tindak lanjut pemenuhan stok gudang."
                metrics={[
                    {
                        label: 'Total Permintaan',
                        value: summary.total ?? requests.length,
                        sub: can.own_scope_only ? 'Permintaan Anda' : 'Sesuai cakupan akses',
                        tone: 'navy',
                    },
                    {
                        label: 'Menunggu Persetujuan',
                        value: waitingCount,
                        sub: 'Menunggu persetujuan penyetuju',
                        tone: waitingCount > 0 ? 'warning' : 'success',
                    },
                    {
                        label: 'Disetujui / Siap Diproses',
                        value: readyCount,
                        sub: 'Menunggu tindak lanjut gudang',
                        tone: 'primary',
                    },
                    {
                        label: 'Selesai',
                        value: summary.selesai ?? 0,
                        sub: `${summary.ditolak ?? 0} permintaan ditolak`,
                        tone: 'success',
                    },
                ]}
                actions={
                    can.create ? (
                        <PrimaryButton onClick={openCreate} icon={<Plus size={15} />}>
                            Buat Permintaan
                        </PrimaryButton>
                    ) : undefined
                }
            />

            <TabNav
                tabs={tabs}
                active={filter.status || 'semua'}
                onChange={(key) => applyFilter({ status: key === 'semua' ? '' : key })}
            />

            <FilterPanel
                title="Filter Permintaan Barang"
                hint="Cari nomor permintaan, pemohon, atau nama barang; saring berdasarkan status dan prioritas"
                activeCount={activeFilterCount}
                onReset={() => {
                    setFilter({ q: '', status: '', priority: '' });
                    router.get('/permintaan-barang', {}, { preserveState: true, preserveScroll: true, replace: true });
                }}
            >
                <div className="grid grid-cols-1 items-end gap-3 md:grid-cols-2 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1fr)_auto]">
                    <FilterField label="Cari (no. permintaan / pemohon / barang)">
                        <Input
                            allowClear
                            prefix={<Search size={14} className="text-[#8796AA]" />}
                            placeholder="Contoh: REQ-2027-0001, nama kapten, oli mesin"
                            value={filter.q}
                            onChange={(e) => setFilter({ ...filter, q: e.target.value })}
                            onPressEnter={() => applyFilter()}
                        />
                    </FilterField>
                    <FilterField label="Status">
                        <AntSelect
                            className="w-full"
                            value={filter.status || 'semua'}
                            onChange={(value) => applyFilter({ status: value === 'semua' ? '' : value })}
                            options={[
                                { value: 'semua', label: 'Semua Status' },
                                { value: 'diajukan', label: 'Menunggu Persetujuan' },
                                { value: 'disetujui', label: 'Disetujui' },
                                { value: 'ditolak', label: 'Ditolak' },
                                { value: 'selesai', label: 'Selesai' },
                            ]}
                        />
                    </FilterField>
                    <FilterField label="Prioritas">
                        <AntSelect
                            className="w-full"
                            value={filter.priority || 'semua'}
                            onChange={(value) => setFilter({ ...filter, priority: value === 'semua' ? '' : value })}
                            options={[
                                { value: 'semua', label: 'Semua Prioritas' },
                                { value: 'normal', label: 'Normal' },
                                { value: 'mendesak', label: 'Mendesak' },
                            ]}
                        />
                    </FilterField>
                    <FilterField label={<FilterActionLabel />} className="xl:w-auto">
                        <Button
                            type="primary"
                            icon={<Search size={15} />}
                            onClick={() => applyFilter()}
                            className="h-10 w-full px-6 xl:w-auto"
                        >
                            Terapkan
                        </Button>
                    </FilterField>
                </div>
            </FilterPanel>

            <Card
                title={
                    <span className="inline-flex items-center gap-2">
                        <ShoppingCart size={15} className="text-primary" />
                        {can.own_scope_only ? 'Daftar Permintaan Saya' : 'Daftar Permintaan Barang'}
                    </span>
                }
                description={tableHint}
                noPadding
            >
                <div className="overflow-x-auto">
                    <Table<RequestRow>
                        rowKey="id"
                        dataSource={requests}
                        pagination={{ pageSize: 10, showSizeChanger: false, hideOnSinglePage: true }}
                        locale={{
                            emptyText: (
                                <div className="py-8 text-center text-sm text-[#5B6B82]">
                                    Belum ada permintaan barang sesuai filter.
                                </div>
                            ),
                        }}
                        scroll={{ x: 1180 }}
                        columns={[
                            {
                                title: 'No. Permintaan',
                                dataIndex: 'request_no',
                                key: 'request_no',
                                width: 170,
                                render: (_: unknown, row: RequestRow) => (
                                    <div>
                                        <span className="font-mono text-[12.5px] font-semibold text-[#0F172A]">{row.request_no}</span>
                                        <p className="mt-0.5 text-[11px] text-[#5B6B82]">{formatDateTime(row.created_at)}</p>
                                    </div>
                                ),
                            },
                            {
                                title: 'Pemohon & Kapal',
                                key: 'requester',
                                width: 190,
                                render: (_: unknown, row: RequestRow) => (
                                    <div>
                                        <p className="text-[12.5px] font-medium text-[#0F172A]">{row.requester_name ?? '-'}</p>
                                        <p className="mt-0.5 text-[11px] text-[#5B6B82]">{row.vessel_name ?? 'Tanpa kapal'}</p>
                                    </div>
                                ),
                            },
                            {
                                title: 'Dibutuhkan',
                                dataIndex: 'needed_date',
                                key: 'needed_date',
                                width: 125,
                                render: (value: string | null) => (
                                    <span className="whitespace-nowrap text-[12.5px] text-[#0F172A]">{formatDate(value)}</span>
                                ),
                            },
                            {
                                title: 'Prioritas',
                                dataIndex: 'priority',
                                key: 'priority',
                                width: 115,
                                render: (value: string) => (
                                    <Badge tone={value === 'mendesak' ? 'danger' : 'neutral'}>
                                        {value === 'mendesak' ? 'Mendesak' : 'Normal'}
                                    </Badge>
                                ),
                            },
                            {
                                title: 'Status',
                                dataIndex: 'status',
                                key: 'status',
                                width: 165,
                                render: (value: string, row: RequestRow) => (
                                    <div className="space-y-1">
                                        <Badge tone={STATUS_TONES[normalizeStatus(value)] ?? 'neutral'}>
                                            {STATUS_LABELS[normalizeStatus(value)] ?? row.status_label ?? value}
                                        </Badge>
                                        {normalizeStatus(value) === 'ditolak' && row.rejection_reason && (
                                            <p className="max-w-[200px] text-[11px] leading-snug text-[#B02229]">
                                                {row.rejection_reason}
                                            </p>
                                        )}
                                    </div>
                                ),
                            },
                            {
                                title: 'Barang',
                                key: 'items',
                                width: 220,
                                render: (_: unknown, row: RequestRow) => (
                                    <div>
                                        <p className="max-w-[240px] text-[12.5px] text-[#0F172A]">{row.items_summary || '-'}</p>
                                        <p className="mt-0.5 text-[11px] text-[#5B6B82]">{row.items_count} item</p>
                                    </div>
                                ),
                            },
                            {
                                title: 'Aksi',
                                key: 'actions',
                                width: 280,
                                fixed: 'right',
                                render: (_: unknown, row: RequestRow) => {
                                    const status = normalizeStatus(row.status);
                                    return (
                                        <div className="flex flex-wrap items-center justify-end gap-1.5">
                                            <Button size="small" icon={<Eye size={13} />} onClick={() => setDetailTarget(row)}>
                                                Detail
                                            </Button>
                                            {status === 'diajukan' && can.approve && (
                                                <Button
                                                    size="small"
                                                    type="primary"
                                                    icon={<CheckCircle2 size={13} />}
                                                    onClick={() => setConfirm({ kind: 'approve', request: row })}
                                                >
                                                    Setujui
                                                </Button>
                                            )}
                                            {status === 'disetujui' && can.fulfill && (
                                                <Button
                                                    size="small"
                                                    type="primary"
                                                    icon={<PackageCheck size={13} />}
                                                    onClick={() => openFulfill(row)}
                                                >
                                                    Tindak Lanjut
                                                </Button>
                                            )}
                                            {(status === 'diajukan' || status === 'disetujui') && can.approve && (
                                                <Button
                                                    size="small"
                                                    danger
                                                    icon={<XCircle size={13} />}
                                                    onClick={() => openReject(row)}
                                                >
                                                    Tolak
                                                </Button>
                                            )}
                                        </div>
                                    );
                                },
                            },
                        ]}
                    />
                </div>
            </Card>

            {/* ===== Modal Detail ===== */}
            <Modal
                show={detailRequest !== null}
                onClose={() => setDetailTarget(null)}
                maxWidth="4xl"
                eyebrow="Permintaan Barang"
                title={detailRequest ? `Detail ${detailRequest.request_no}` : 'Detail Permintaan'}
                description={detailRequest ? `Diajukan ${formatDateTime(detailRequest.created_at)} oleh ${detailRequest.requester_name ?? '-'}` : undefined}
            >
                {detailRequest && (
                    <div className="space-y-5 p-5 sm:p-6">
                        <div className="flex flex-wrap items-center gap-2">
                            <Badge tone={STATUS_TONES[normalizeStatus(detailRequest.status)] ?? 'neutral'}>
                                {STATUS_LABELS[normalizeStatus(detailRequest.status)] ?? detailRequest.status_label ?? detailRequest.status}
                            </Badge>
                            <Badge tone={detailRequest.priority === 'mendesak' ? 'danger' : 'neutral'}>
                                Prioritas {detailRequest.priority === 'mendesak' ? 'Mendesak' : 'Normal'}
                            </Badge>
                            {detailRequest.vessel_name && <Badge tone="info">{detailRequest.vessel_name}</Badge>}
                        </div>

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-3">
                                <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#5B6B82]">Pemohon</p>
                                <p className="mt-1 text-[13px] font-semibold text-[#0F172A]">{detailRequest.requester_name ?? '-'}</p>
                            </div>
                            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-3">
                                <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#5B6B82]">Kapal</p>
                                <p className="mt-1 text-[13px] font-semibold text-[#0F172A]">{detailRequest.vessel_name ?? 'Tanpa kapal'}</p>
                            </div>
                            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-3">
                                <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#5B6B82]">Tanggal Dibutuhkan</p>
                                <p className="mt-1 text-[13px] font-semibold text-[#0F172A]">{formatDate(detailRequest.needed_date)}</p>
                            </div>
                            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-3">
                                <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#5B6B82]">Jumlah Item</p>
                                <p className="mt-1 text-[13px] font-semibold text-[#0F172A]">{detailRequest.items_count} item</p>
                            </div>
                        </div>

                        {(detailRequest.purpose || detailRequest.notes) && (
                            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                                {detailRequest.purpose && (
                                    <div className="rounded-xl border border-[#E2E8F0] px-3.5 py-3">
                                        <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#5B6B82]">Tujuan / Keperluan</p>
                                        <p className="mt-1 whitespace-pre-line text-[13px] leading-relaxed text-[#0F172A]">{detailRequest.purpose}</p>
                                    </div>
                                )}
                                {detailRequest.notes && (
                                    <div className="rounded-xl border border-[#E2E8F0] px-3.5 py-3">
                                        <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#5B6B82]">Catatan Pemohon</p>
                                        <p className="mt-1 whitespace-pre-line text-[13px] leading-relaxed text-[#0F172A]">{detailRequest.notes}</p>
                                    </div>
                                )}
                            </div>
                        )}

                        {normalizeStatus(detailRequest.status) === 'ditolak' && detailRequest.rejection_reason && (
                            <div className="rounded-xl border border-[#F3C4C6] bg-[#FDECEC] px-3.5 py-3">
                                <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#B02229]">Alasan Penolakan</p>
                                <p className="mt-1 whitespace-pre-line text-[13px] leading-relaxed text-[#8F1D1D]">{detailRequest.rejection_reason}</p>
                            </div>
                        )}

                        <div className="rounded-xl border border-[#E2E8F0]">
                            <div className="border-b border-[#EDF1F7] bg-[#F6F9FD] px-3.5 py-2.5">
                                <p className="text-[12.5px] font-semibold text-[#0F172A]">Daftar Barang Diminta</p>
                            </div>
                            <div className="overflow-x-auto">
                                <table className="w-full min-w-[680px] text-left text-[12.5px]">
                                    <thead>
                                        <tr className="border-b border-[#E2E8F0] font-mono text-[10px] uppercase tracking-[0.1em] text-[#5B6B82]">
                                            <th className="px-3.5 py-2">Nama Barang & Keterangan</th>
                                            <th className="px-3.5 py-2">Jumlah</th>
                                            <th className="px-3.5 py-2">Status Pemenuhan</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {detailRequest.items.map((item) => (
                                            <tr key={item.id} className="border-b border-[#EEF2F7] align-top last:border-0">
                                                <td className="px-3.5 py-3">
                                                    <p className="font-semibold text-[#0F172A]">{item.item_name}</p>
                                                    {item.specification && (
                                                        <p className="mt-1 whitespace-pre-line text-[12px] leading-relaxed text-[#5B6B82]">
                                                            {item.specification}
                                                        </p>
                                                    )}
                                                    {item.inventory_item_name && (
                                                        <p className="mt-1 text-[11px] text-[#1D4E9E]">
                                                            Stok inventory: {item.inventory_item_name}
                                                            {item.inventory_item_sku ? ` (${item.inventory_item_sku})` : ''}
                                                        </p>
                                                    )}
                                                    {item.notes && (
                                                        <p className="mt-1 text-[11px] text-[#5B6B82]">Catatan: {item.notes}</p>
                                                    )}
                                                </td>
                                                <td className="whitespace-nowrap px-3.5 py-3 font-semibold text-[#0F172A]">
                                                    {formatQty(item.qty, item.unit)}
                                                </td>
                                                <td className="px-3.5 py-3">
                                                    <Badge tone={FULFILLMENT_TONES[item.fulfillment_status] ?? 'neutral'}>
                                                        {FULFILLMENT_LABELS[item.fulfillment_status] ?? item.fulfillment_status}
                                                    </Badge>
                                                    {item.fulfillment_status === 'terpenuhi' && (
                                                        <div className="mt-1 text-[11px] leading-snug text-[#5B6B82]">
                                                            {item.fulfilled_inventory_item_name ?? item.inventory_item_name ?? 'Item inventory'}
                                                            <br />
                                                            Tujuan: {locationLabel(item.fulfilled_location, vessels)}
                                                        </div>
                                                    )}
                                                    {item.fulfillment_note && (
                                                        <p className="mt-1 max-w-[220px] text-[11px] leading-snug text-[#5B6B82]">
                                                            Catatan: {item.fulfillment_note}
                                                        </p>
                                                    )}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                            <div className="rounded-xl border border-[#E2E8F0] px-3.5 py-3">
                                <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#5B6B82]">Diajukan</p>
                                <p className="mt-1 text-[13px] font-semibold text-[#0F172A]">{detailRequest.requester_name ?? '-'}</p>
                                <p className="text-[11px] text-[#5B6B82]">{formatDateTime(detailRequest.created_at)}</p>
                            </div>
                            <div className="rounded-xl border border-[#E2E8F0] px-3.5 py-3">
                                <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#5B6B82]">Persetujuan</p>
                                {detailRequest.approved_at ? (
                                    <>
                                        <p className="mt-1 text-[13px] font-semibold text-[#0F172A]">
                                            {detailRequest.approved_by_name ?? '-'}
                                        </p>
                                        <p className="text-[11px] text-[#5B6B82]">{formatDateTime(detailRequest.approved_at)}</p>
                                    </>
                                ) : normalizeStatus(detailRequest.status) === 'ditolak' ? (
                                    <p className="mt-1 text-[12.5px] text-[#B02229]">Ditolak sebelum disetujui</p>
                                ) : (
                                    <p className="mt-1 text-[12.5px] text-[#5B6B82]">Belum disetujui</p>
                                )}
                            </div>
                            <div className="rounded-xl border border-[#E2E8F0] px-3.5 py-3">
                                <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#5B6B82]">Tindak Lanjut Gudang</p>
                                {detailRequest.fulfilled_at ? (
                                    <>
                                        <p className="mt-1 text-[13px] font-semibold text-[#0F172A]">
                                            {detailRequest.fulfilled_by_name ?? '-'}
                                        </p>
                                        <p className="text-[11px] text-[#5B6B82]">{formatDateTime(detailRequest.fulfilled_at)}</p>
                                        {detailRequest.fulfillment_notes && (
                                            <p className="mt-1.5 whitespace-pre-line text-[11.5px] leading-snug text-[#5B6B82]">
                                                {detailRequest.fulfillment_notes}
                                            </p>
                                        )}
                                    </>
                                ) : (
                                    <p className="mt-1 text-[12.5px] text-[#5B6B82]">Belum ditindaklanjuti</p>
                                )}
                            </div>
                        </div>
                    </div>
                )}
            </Modal>

            {/* ===== Modal Buat Permintaan ===== */}
            <Modal
                show={createOpen}
                onClose={() => setCreateOpen(false)}
                maxWidth="4xl"
                eyebrow="Permintaan Barang"
                title="Buat Permintaan Barang"
                description="Ajukan kebutuhan barang untuk kapal. Status awal permintaan adalah Menunggu Persetujuan."
            >
                <form onSubmit={submitCreate} className="space-y-5 p-5 sm:p-6">
                    <FormErrors
                        errors={{
                            ...(createForm.errors as Record<string, string | undefined>),
                            ...(createClientError ? { general: createClientError } : {}),
                        }}
                    />

                    <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-4">
                        <FilterField label="Kapal (opsional)">
                            <AntSelect
                                className="w-full"
                                allowClear
                                placeholder="Pilih kapal"
                                value={createForm.data.vessel_id || undefined}
                                onChange={(value) => createForm.setData('vessel_id', value ? String(value) : '')}
                                options={vessels.map((v) => ({ value: String(v.id), label: v.vessel_name }))}
                            />
                        </FilterField>
                        <FilterField label="Tanggal Dibutuhkan">
                            <Input
                                type="date"
                                value={createForm.data.needed_date}
                                onChange={(e) => createForm.setData('needed_date', e.target.value)}
                            />
                        </FilterField>
                        <FilterField label="Prioritas">
                            <AntSelect
                                className="w-full"
                                value={createForm.data.priority}
                                onChange={(value) => createForm.setData('priority', value)}
                                options={[
                                    { value: 'normal', label: 'Normal' },
                                    { value: 'mendesak', label: 'Mendesak' },
                                ]}
                            />
                        </FilterField>
                        <FilterField label="Tujuan / Keperluan">
                            <Input
                                placeholder="Contoh: kebutuhan operasional pelayaran"
                                value={createForm.data.purpose}
                                onChange={(e) => createForm.setData('purpose', e.target.value)}
                            />
                        </FilterField>
                    </div>

                    <div>
                        <div className="mb-2 flex items-center justify-between gap-2">
                            <div>
                                <p className="text-[13px] font-semibold text-[#0F172A]">Daftar Barang</p>
                                <p className="text-[11.5px] text-[#5B6B82]">
                                    Pilih item inventory (opsional) agar nama dan satuan terisi otomatis, atau tulis barang manual.
                                </p>
                            </div>
                            <SecondaryButton onClick={addCreateItem} icon={<Plus size={14} />}>
                                Tambah Item
                            </SecondaryButton>
                        </div>

                        <div className="space-y-3">
                            {createForm.data.items.map((item, index) => (
                                <div key={index} className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
                                    <div className="mb-2.5 flex items-center justify-between gap-2">
                                        <p className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#0F172A]">
                                            <ClipboardList size={14} className="text-primary" /> Item {index + 1}
                                        </p>
                                        <button
                                            type="button"
                                            onClick={() => removeCreateItem(index)}
                                            disabled={createForm.data.items.length <= 1}
                                            className="inline-flex items-center gap-1 rounded-lg border border-[#F3C4C6] bg-white px-2 py-1 text-[11px] font-semibold text-[#B02229] transition-colors hover:bg-[#FDECEC] disabled:cursor-not-allowed disabled:opacity-40"
                                        >
                                            <Trash2 size={12} /> Hapus
                                        </button>
                                    </div>
                                    <div className="grid grid-cols-1 gap-2.5 md:grid-cols-12">
                                        <div className="md:col-span-4">
                                            <label className="mb-1 block text-[11.5px] font-semibold text-[#52627A]">
                                                Item Inventory (opsional)
                                            </label>
                                            <AntSelect
                                                className="w-full"
                                                showSearch
                                                allowClear
                                                optionFilterProp="label"
                                                placeholder="Pilih item inventory"
                                                value={item.inventory_item_id || undefined}
                                                onChange={(value) => selectCreateInventory(index, value ? String(value) : '')}
                                                options={inventoryItems.map((inv) => ({
                                                    value: String(inv.id),
                                                    label: `${inv.name} (${inv.sku}) - stok kantor ${formatQty(inv.stok_kantor)} ${inv.unit}`,
                                                }))}
                                            />
                                        </div>
                                        <div className="md:col-span-4">
                                            <label className="mb-1 block text-[11.5px] font-semibold text-[#52627A]">
                                                Nama Barang <span className="text-[#B02229]">*</span>
                                            </label>
                                            <Input
                                                placeholder="Nama barang yang diminta"
                                                value={item.item_name}
                                                onChange={(e) => updateCreateItem(index, { item_name: e.target.value })}
                                            />
                                        </div>
                                        <div className="md:col-span-2">
                                            <label className="mb-1 block text-[11.5px] font-semibold text-[#52627A]">
                                                Jumlah <span className="text-[#B02229]">*</span>
                                            </label>
                                            <InputNumber
                                                className="w-full"
                                                min={0.01}
                                                step={1}
                                                value={item.qty === '' ? null : Number(item.qty)}
                                                onChange={(value) =>
                                                    updateCreateItem(index, {
                                                        qty: value === null || value === undefined ? '' : String(value),
                                                    })
                                                }
                                            />
                                        </div>
                                        <div className="md:col-span-2">
                                            <label className="mb-1 block text-[11.5px] font-semibold text-[#52627A]">
                                                Satuan <span className="text-[#B02229]">*</span>
                                            </label>
                                            <Input
                                                placeholder="pcs, liter, roll"
                                                value={item.unit}
                                                onChange={(e) => updateCreateItem(index, { unit: e.target.value })}
                                            />
                                        </div>
                                        <div className="md:col-span-6">
                                            <label className="mb-1 block text-[11.5px] font-semibold text-[#52627A]">
                                                Keterangan Detail Item
                                            </label>
                                            <Input
                                                placeholder="Spesifikasi / ukuran / merek (opsional)"
                                                value={item.specification}
                                                onChange={(e) => updateCreateItem(index, { specification: e.target.value })}
                                            />
                                        </div>
                                        <div className="md:col-span-6">
                                            <label className="mb-1 block text-[11.5px] font-semibold text-[#52627A]">
                                                Catatan Item
                                            </label>
                                            <Input
                                                placeholder="Catatan tambahan untuk item ini (opsional)"
                                                value={item.notes}
                                                onChange={(e) => updateCreateItem(index, { notes: e.target.value })}
                                            />
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>

                    <div>
                        <label className="mb-1 block text-[11.5px] font-semibold text-[#52627A]">Catatan Permintaan</label>
                        <Input.TextArea
                            rows={2}
                            placeholder="Catatan tambahan untuk permintaan ini (opsional)"
                            value={createForm.data.notes}
                            onChange={(e) => createForm.setData('notes', e.target.value)}
                        />
                    </div>

                    <div className="flex flex-col-reverse gap-2 border-t border-[#E2E8F0] pt-4 sm:flex-row sm:justify-end">
                        <SecondaryButton onClick={() => setCreateOpen(false)} disabled={createForm.processing}>
                            Batal
                        </SecondaryButton>
                        <PrimaryButton type="submit" loading={createForm.processing} icon={<Plus size={15} />}>
                            Ajukan Permintaan
                        </PrimaryButton>
                    </div>
                </form>
            </Modal>

            {/* ===== Modal Tolak ===== */}
            <Modal
                show={rejectTarget !== null}
                onClose={() => setRejectTarget(null)}
                maxWidth="lg"
                eyebrow="Permintaan Barang"
                title={rejectTarget ? `Tolak ${rejectTarget.request_no}` : 'Tolak Permintaan'}
                description="Alasan penolakan wajib diisi dan akan ditampilkan kepada pemohon."
            >
                {rejectTarget && (
                    <div className="space-y-4 p-5 sm:p-6">
                        <FormErrors
                            errors={{
                                ...(rejectForm.errors as Record<string, string | undefined>),
                                ...(rejectClientError ? { rejection_reason: rejectClientError } : {}),
                            }}
                        />
                        <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-3 text-[12.5px]">
                            <p className="font-semibold text-[#0F172A]">
                                {rejectTarget.requester_name ?? '-'} - {rejectTarget.vessel_name ?? 'Tanpa kapal'}
                            </p>
                            <p className="mt-0.5 text-[#5B6B82]">{rejectTarget.items_summary}</p>
                        </div>
                        <div>
                            <label className="mb-1 block text-[11.5px] font-semibold text-[#52627A]">
                                Alasan Penolakan <span className="text-[#B02229]">*</span>
                            </label>
                            <Input.TextArea
                                rows={4}
                                placeholder="Contoh: stok tidak tersedia, jumlah melebihi kebutuhan, atau data belum lengkap"
                                value={rejectForm.data.rejection_reason}
                                onChange={(e) => {
                                    setRejectClientError(null);
                                    rejectForm.setData('rejection_reason', e.target.value);
                                }}
                            />
                        </div>
                        <div className="flex flex-col-reverse gap-2 border-t border-[#E2E8F0] pt-4 sm:flex-row sm:justify-end">
                            <SecondaryButton onClick={() => setRejectTarget(null)} disabled={rejectForm.processing}>
                                Batal
                            </SecondaryButton>
                            <Button danger type="primary" icon={<XCircle size={14} />} onClick={askRejectConfirm}>
                                Tolak Permintaan
                            </Button>
                        </div>
                    </div>
                )}
            </Modal>

            {/* ===== Modal Tindak Lanjut (Fulfill) ===== */}
            <Modal
                show={fulfillTarget !== null}
                onClose={() => setFulfillTarget(null)}
                maxWidth="4xl"
                eyebrow="Tindak Lanjut Permintaan"
                title={fulfillTarget ? `Tindak Lanjut ${fulfillTarget.request_no}` : 'Tindak Lanjut'}
                description="Pilih item inventory untuk setiap barang. Stok gudang kantor akan dikurangi; bila permintaan terhubung kapal, stok ditambahkan ke gudang kapal dan dicatat sebagai mutasi transfer."
            >
                {fulfillTarget && (
                    <div className="space-y-4 p-5 sm:p-6">
                        <FormErrors errors={fulfillErrors as Record<string, string | undefined>} />

                        <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-3 text-[12.5px]">
                            <p className="font-semibold text-[#0F172A]">
                                {fulfillTarget.requester_name ?? '-'} - {fulfillTarget.vessel_name ?? 'Tanpa kapal'}
                            </p>
                            <p className="mt-0.5 text-[#5B6B82]">
                                {fulfillTarget.items_count} item - dibutuhkan {formatDate(fulfillTarget.needed_date)}
                            </p>
                        </div>

                        <div className="space-y-3">
                            {fulfillForm.data.items.map((item, index) => {
                                const inv = inventoryItems.find((x) => String(x.id) === item.inventory_item_id);
                                const isNonStock = item.mode === 'non_stok';
                                const insufficient = Boolean(inv) && !isNonStock && Number(inv?.stok_kantor ?? 0) + 0.0001 < Number(item.qty);
                                return (
                                    <div key={item.id} className="rounded-xl border border-[#E2E8F0] bg-white p-3.5">
                                        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                                            <div>
                                                <p className="text-[13px] font-semibold text-[#0F172A]">{item.item_name}</p>
                                                <p className="text-[11.5px] text-[#5B6B82]">
                                                    Diminta: <span className="font-semibold text-[#0F172A]">{formatQty(item.qty, item.unit)}</span>
                                                </p>
                                            </div>
                                            <Checkbox
                                                checked={isNonStock}
                                                onChange={(e) => updateFulfillRow(index, { mode: e.target.checked ? 'non_stok' : 'stock' })}
                                            >
                                                Tandai non-stok (tidak tersedia)
                                            </Checkbox>
                                        </div>

                                        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-12">
                                            <div className="md:col-span-5">
                                                <label className="mb-1 block text-[11.5px] font-semibold text-[#52627A]">
                                                    Item Inventory
                                                </label>
                                                <AntSelect
                                                    className="w-full"
                                                    showSearch
                                                    allowClear
                                                    optionFilterProp="label"
                                                    disabled={isNonStock}
                                                    placeholder="Pilih item inventory"
                                                    value={item.inventory_item_id || undefined}
                                                    onChange={(value) => updateFulfillRow(index, { inventory_item_id: value ? String(value) : '' })}
                                                    options={inventoryItems.map((opt) => ({
                                                        value: String(opt.id),
                                                        label: `${opt.name} (${opt.sku}) - stok kantor ${formatQty(opt.stok_kantor)} ${opt.unit}`,
                                                    }))}
                                                />
                                                {inv && !isNonStock && (
                                                    <p className={`mt-1 text-[11px] ${insufficient ? 'font-semibold text-[#B02229]' : 'text-[#5B6B82]'}`}>
                                                        Stok gudang kantor: {formatQty(inv.stok_kantor, inv.unit)}
                                                        {insufficient ? ' (tidak mencukupi)' : ''}
                                                    </p>
                                                )}
                                            </div>
                                            <div className="md:col-span-4">
                                                <label className="mb-1 block text-[11.5px] font-semibold text-[#52627A]">
                                                    Lokasi Tujuan
                                                </label>
                                                <AntSelect
                                                    className="w-full"
                                                    disabled
                                                    value={item.destination}
                                                    options={destinationOptions}
                                                />
                                            </div>
                                            <div className="md:col-span-3">
                                                <label className="mb-1 block text-[11.5px] font-semibold text-[#52627A]">
                                                    Catatan {isNonStock && <span className="text-[#B02229]">*</span>}
                                                </label>
                                                <Input
                                                    placeholder={isNonStock ? 'Alasan tidak tersedia' : 'Opsional'}
                                                    value={item.note}
                                                    onChange={(e) => updateFulfillRow(index, { note: e.target.value })}
                                                />
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>

                        <div>
                            <label className="mb-1 block text-[11.5px] font-semibold text-[#52627A]">
                                Catatan Pemenuhan (keseluruhan)
                            </label>
                            <Input.TextArea
                                rows={2}
                                placeholder="Contoh: barang diserahkan ke kapten / dikirim ke kapal (opsional)"
                                value={fulfillForm.data.fulfillment_notes}
                                onChange={(e) => fulfillForm.setData('fulfillment_notes', e.target.value)}
                            />
                        </div>

                        <div className="flex flex-col-reverse gap-2 border-t border-[#E2E8F0] pt-4 sm:flex-row sm:justify-end">
                            <SecondaryButton onClick={() => setFulfillTarget(null)}>
                                Batal
                            </SecondaryButton>
                            <PrimaryButton onClick={askFulfillConfirm} icon={<PackageCheck size={15} />}>
                                Proses Pemenuhan
                            </PrimaryButton>
                        </div>
                    </div>
                )}
            </Modal>

            {/* ===== Konfirmasi aksi ===== */}
            <ConfirmModal
                show={confirmConfig !== null}
                title={confirmConfig?.title ?? ''}
                message={confirmConfig?.message ?? ''}
                confirmLabel={confirmConfig?.confirmLabel}
                tone={confirmConfig?.tone}
                processing={processing}
                onConfirm={handleConfirm}
                onClose={() => {
                    if (!processing) setConfirm(null);
                }}
            />
        </AuthenticatedLayout>
    );
}
