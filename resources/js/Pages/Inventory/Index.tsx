import Badge, { type BadgeTone } from '@/Components/ui/Badge';
import Card from '@/Components/ui/Card';
import ConfirmModal from '@/Components/ui/ConfirmModal';
import FormErrors from '@/Components/FormErrors';
import Modal from '@/Components/Modal';
import PageHeader from '@/Components/ui/PageHeader';
import PriceInput from '@/Components/PriceInput';
import PrimaryButton from '@/Components/PrimaryButton';
import SecondaryButton from '@/Components/SecondaryButton';
import TabNav from '@/Components/ui/TabNav';
import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { classNames, daysUntil, formatDate, formatRupiah } from '@/lib/format';
import { type PageProps } from '@/types';
import { Head, router, useForm } from '@inertiajs/react';
import { Button, Input, Select as AntSelect, Table } from 'antd';
import {
    ArrowDownToLine,
    ArrowUpFromLine,
    Boxes,
    Download,
    Fuel,
    Pencil,
    Plus,
    ReceiptText,
    Ship,
    Trash2,
    Truck,
    Warehouse,
} from 'lucide-react';
import { FormEvent, useEffect, useMemo, useState } from 'react';

const CAT_LABELS: Record<string, string> = {
    sparepart: 'Sparepart',
    habis_pakai: 'Habis Pakai',
    konsumsi: 'Konsumsi',
    ppe: 'APD/PPE',
};

const TYPE_TONES: Record<string, BadgeTone> = {
    masuk: 'success', keluar: 'danger', transfer: 'info', penyesuaian: 'warning',
};

const BBM_TONES: Record<string, BadgeTone> = { sale: 'success', purchase: 'info' };

/** Tampilkan kuantitas tanpa desimal nol yang tidak perlu (5,00 -> 5; 1,50 -> 1,5). */
function formatQty(value: unknown, unit?: string): string {
    const n = Number(value ?? 0);
    const safe = Number.isFinite(n) ? n : 0;
    const formatted = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 }).format(safe);
    return unit ? `${formatted} ${unit}` : formatted;
}

export default function InventoryIndex({
    tab,
    vesselId,
    items = [],
    vessels = [],
    expiringBatches = [],
    lowStock = [],
    movements = [],
    stockByLocation = [],
    bbm = { products: [], transactions: [], summary: {} },
    canManage = false,
}: PageProps<{
    tab: string;
    vesselId: number;
    items?: Array<Record<string, any>>;
    vessels?: Array<{ id: number; vessel_name: string }>;
    expiringBatches?: Array<Record<string, any>>;
    lowStock?: Array<Record<string, any>>;
    movements?: Array<Record<string, any>>;
    stockByLocation?: Array<Record<string, any>>;
    bbm?: { products: Array<Record<string, any>>; transactions: Array<Record<string, any>>; summary: Record<string, any>; filters?: Record<string, string> };
    canManage?: boolean;
}>) {
    const validTabs = ['katalog', 'bbm', 'terima_keluar', 'gudang', 'pergerakan'];
    const activeTab = validTabs.includes(tab) ? tab : 'gudang';
    const [modal, setModal] = useState<null | 'item' | 'editItem' | 'batch' | 'editBatch' | 'bbmProduct'>(null);
    const [editItem, setEditItem] = useState<any>(null);
    const [editBatch, setEditBatch] = useState<any>(null);
    const [editProduct, setEditProduct] = useState<any>(null);
    const [confirm, setConfirm] = useState<{ url: string; label: string; note?: string } | null>(null);
    const [busy, setBusy] = useState(false);
    const [locationType, setLocationType] = useState<'kantor' | 'vessel'>(() => (
        vesselId && stockByLocation.some((l) => l.key === `vessel:${vesselId}`) ? 'vessel' : 'kantor'
    ));
    const [selectedVesselKey, setSelectedVesselKey] = useState<string>(() => {
        const routeKey = vesselId ? `vessel:${vesselId}` : '';
        return stockByLocation.some((l) => l.key === routeKey)
            ? routeKey
            : (stockByLocation.find((l) => l.type === 'vessel')?.key ?? '');
    });
    const [movementType, setMovementType] = useState<'masuk' | 'keluar'>('masuk');
    const [movementSearch, setMovementSearch] = useState('');
    const [movementTypeFilter, setMovementTypeFilter] = useState('Semua');
    const [bbmType, setBbmType] = useState<'sale' | 'purchase'>('sale');
    const [bbmFilter, setBbmFilter] = useState({
        from: String(bbm.filters?.from ?? ''),
        to: String(bbm.filters?.to ?? ''),
        type: String(bbm.filters?.type ?? ''),
        product_id: String(bbm.filters?.product_id ?? ''),
    });
    const applyBbmFilter = () => {
        router.get('/inventory', {
            tab: 'bbm',
            ...(bbmFilter.from ? { from: bbmFilter.from } : {}),
            ...(bbmFilter.to ? { to: bbmFilter.to } : {}),
            ...(bbmFilter.type ? { type: bbmFilter.type } : {}),
            ...(bbmFilter.product_id ? { product_id: bbmFilter.product_id } : {}),
        }, { preserveState: true, preserveScroll: true });
    };
    const bbmQueryString = new URLSearchParams(Object.entries(bbmFilter).filter(([, v]) => v) as [string, string][]).toString();

    const itemForm = useForm({
        sku: '', name: '', category: 'sparepart', unit: 'pcs', unit_price: '',
        is_consumable: true, is_perishable: false, min_stock: '', stok_awal: '',
    });
    const editItemForm = useForm({
        sku: '', name: '', category: 'sparepart', unit: 'pcs', unit_price: '',
        is_consumable: true, is_perishable: false, min_stock: '',
    });
    const batchForm = useForm({ item_id: '', location_type: 'kantor', vessel_id: '', batch_no: '', qty: '', expires_at: '' });
    const editBatchForm = useForm({ batch_no: '', qty: '', expires_at: '' });
    const quickMoveForm = useForm({ item_id: '', type: 'masuk', qty: '', location_type: 'kantor', vessel_id: '', notes: '' });
    const bbmProductForm = useForm({
        code: '', name: '', unit: 'Liter', price_per_liter: '', cost_per_liter: '', stock_liters: '', min_stock: '', is_active: true,
    });
    const bbmTxForm = useForm({
        bbm_product_id: '', date: new Date().toISOString().slice(0, 10), qty_liters: '', price_per_liter: '',
        party_name: '', payment_method: 'cash', notes: '',
    });

    const tabs = [
        { key: 'katalog', label: 'Katalog', icon: Boxes },
        { key: 'bbm', label: 'BBM', icon: Fuel },
        { key: 'terima_keluar', label: 'Terima & Keluar', icon: Truck },
        { key: 'gudang', label: 'Stok per Gudang', icon: Warehouse },
        { key: 'pergerakan', label: 'Pergerakan', icon: ReceiptText },
    ];

    const changeTab = (key: string) => {
        router.get('/inventory', key === 'gudang' && vesselId ? { tab: key, vessel_id: vesselId } : { tab: key }, { preserveState: true, preserveScroll: true });
    };

    const submitItem = (e: FormEvent) => {
        e.preventDefault();
        itemForm.post('/inventory/items', { preserveScroll: true, onSuccess: () => { setModal(null); itemForm.reset(); } });
    };
    const submitEditItem = (e: FormEvent) => {
        e.preventDefault();
        if (!editItem) return;
        editItemForm.put(`/inventory/items/${editItem.id}`, { preserveScroll: true, onSuccess: () => { setModal(null); setEditItem(null); } });
    };
    const submitBatch = (e: FormEvent) => {
        e.preventDefault();
        batchForm.post('/inventory/batches', { preserveScroll: true, onSuccess: () => { setModal(null); batchForm.reset(); } });
    };
    const submitEditBatch = (e: FormEvent) => {
        e.preventDefault();
        if (!editBatch) return;
        editBatchForm.put(`/inventory/batches/${editBatch.id}`, { preserveScroll: true, onSuccess: () => { setModal(null); setEditBatch(null); } });
    };

    const submitQuickMove = (e: FormEvent) => {
        e.preventDefault();
        const loc = quickMoveForm.data.location_type;
        const payload: Record<string, any> = {
            item_id: quickMoveForm.data.item_id,
            type: quickMoveForm.data.type,
            qty: quickMoveForm.data.qty,
            notes: quickMoveForm.data.notes,
        };
        if (quickMoveForm.data.type === 'masuk') {
            payload.to_location = loc;
            if (loc === 'kapal') payload.to_vessel_id = quickMoveForm.data.vessel_id;
        } else if (quickMoveForm.data.type === 'keluar') {
            payload.from_location = loc;
            if (loc === 'kapal') payload.from_vessel_id = quickMoveForm.data.vessel_id;
        } else {
            payload.from_location = 'kantor';
            payload.to_location = 'kapal';
            payload.to_vessel_id = quickMoveForm.data.vessel_id;
        }
        router.post('/inventory/movements', payload, {
            preserveScroll: true,
            onSuccess: () => quickMoveForm.reset('item_id', 'qty', 'notes'),
        });
    };

    const submitBbmProduct = (e: FormEvent) => {
        e.preventDefault();
        const opts = { preserveScroll: true, onSuccess: () => { setModal(null); setEditProduct(null); bbmProductForm.reset(); } };
        if (editProduct) bbmProductForm.put(`/inventory/bbm/products/${editProduct.id}`, opts);
        else bbmProductForm.post('/inventory/bbm/products', opts);
    };

    const submitBbmTx = (e: FormEvent) => {
        e.preventDefault();
        bbmTxForm.transform((data) => ({ ...data, type: bbmType }));
        bbmTxForm.post('/inventory/bbm/transactions', {
            preserveScroll: true,
            onSuccess: () => {
                bbmTxForm.reset('qty_liters', 'party_name', 'notes');
            },
        });
    };

    const openEditItem = (row: any) => {
        setEditItem(row);
        editItemForm.setData({
            sku: row.sku ?? '', name: row.name ?? '', category: row.category ?? 'sparepart',
            unit: row.unit ?? 'pcs', unit_price: String(row.unit_price ?? ''),
            is_consumable: Boolean(row.is_consumable), is_perishable: Boolean(row.is_perishable),
            min_stock: String(row.min_stock ?? ''),
        });
        setModal('editItem');
    };

    const openProduct = (product?: any) => {
        setEditProduct(product ?? null);
        bbmProductForm.setData(product ? {
            code: product.code ?? '', name: product.name ?? '', unit: product.unit ?? 'Liter',
            price_per_liter: String(product.price_per_liter ?? ''), cost_per_liter: String(product.cost_per_liter ?? ''),
            stock_liters: String(product.stock_liters ?? ''), min_stock: String(product.min_stock ?? ''),
            is_active: Boolean(product.is_active),
        } : {
            code: '', name: '', unit: 'Liter', price_per_liter: '', cost_per_liter: '', stock_liters: '', min_stock: '', is_active: true,
        });
        bbmProductForm.clearErrors();
        setModal('bbmProduct');
    };

    const selectBbmProduct = (id: string) => {
        const p = bbm.products.find((x) => String(x.id) === String(id));
        bbmTxForm.setData({
            ...bbmTxForm.data,
            bbm_product_id: id,
            price_per_liter: String(bbmType === 'sale' ? (p?.price_per_liter ?? '') : (p?.cost_per_liter ?? '')),
        });
    };

    const warehouseLocation = stockByLocation.find((l) => l.type === 'kantor') ?? null;
    const vesselLocations = stockByLocation.filter((l) => l.type === 'vessel');
    const selectedLocation = locationType === 'kantor'
        ? warehouseLocation
        : (vesselLocations.find((l) => l.key === selectedVesselKey) ?? vesselLocations[0] ?? null);
    const selectedProduct = bbm.products.find((p) => String(p.id) === String(bbmTxForm.data.bbm_product_id));

    useEffect(() => {
        if (vesselId && stockByLocation.some((l) => l.key === `vessel:${vesselId}`)) {
            setLocationType('vessel');
            setSelectedVesselKey(`vessel:${vesselId}`);
        }
    }, [vesselId]);
    const bbmTotal = Number(bbmTxForm.data.qty_liters || 0) * Number(bbmTxForm.data.price_per_liter || 0);

    const filteredMovements = useMemo(() => {
        return movements.filter((m) => {
            if (movementTypeFilter !== 'Semua' && m.type !== movementTypeFilter) return false;
            if (!movementSearch.trim()) return true;
            const q = movementSearch.toLowerCase();
            return String(m.item_name ?? '').toLowerCase().includes(q) || String(m.notes ?? '').toLowerCase().includes(q) || String(m.user_name ?? '').toLowerCase().includes(q);
        });
    }, [movements, movementSearch, movementTypeFilter]);

    const catalogueColumns = [
        {
            title: 'Item',
            key: 'item',
            render: (_: any, r: any) => (
                <div>
                    <p className="font-semibold text-[#111827]">{r.name}</p>
                    <p className="mt-0.5 font-mono text-[11px] text-[#5B6474]">{r.sku} · {r.unit}</p>
                </div>
            ),
        },
        { title: 'Kategori', dataIndex: 'category', key: 'category', render: (v: string) => <Badge tone="neutral">{CAT_LABELS[v] ?? v}</Badge> },
        { title: 'Harga Satuan', dataIndex: 'unit_price', key: 'unit_price', align: 'right' as const, render: (v: number) => <span className="tabular-nums">{formatRupiah(v)}</span> },
        { title: 'Stok Kantor', dataIndex: 'stok_kantor', key: 'stok_kantor', align: 'right' as const, render: (v: number, r: any) => <span className="tabular-nums">{formatQty(v)} {r.unit}</span> },
        { title: 'Stok Kapal', dataIndex: 'stok_kapal', key: 'stok_kapal', align: 'right' as const, render: (v: number, r: any) => <span className="tabular-nums">{formatQty(v)} {r.unit}</span> },
        {
            title: 'Total Stok',
            dataIndex: 'qty',
            key: 'qty',
            align: 'right' as const,
            render: (v: number, r: any) => (
                <span className={classNames('font-semibold tabular-nums', v <= r.min_stock ? 'text-[#B45309]' : 'text-[#111827]')}>
                    {formatQty(v)} {r.unit}
                </span>
            ),
        },
        { title: 'Min', dataIndex: 'min_stock', key: 'min_stock', align: 'right' as const, render: (v: number, r: any) => <span className="tabular-nums text-[#5B6474]">{formatQty(v)} {r.unit}</span> },
        {
            title: 'Flag',
            key: 'flag',
            render: (_: any, r: any) => (
                <div className="flex flex-wrap gap-1">
                    {r.is_consumable && <Badge tone="info">Habis Pakai</Badge>}
                    {r.is_perishable && <Badge tone="warning">Batch</Badge>}
                </div>
            ),
        },
        {
            title: 'Masa Berlaku',
            key: 'masa_berlaku',
            render: (_: any, r: any) => {
                if (!r.is_perishable) return <span className="text-[#8A94A6]">-</span>;
                const batches = r.batches ?? [];
                if (batches.length === 0) return <Badge tone="warning">Belum ada batch</Badge>;
                const nearest = r.nearest_expiry;
                const days = daysUntil(nearest);
                const expired = Boolean(r.has_expired_batch) || (days !== null && days < 0);
                return (
                    <div>
                        <p className={classNames('text-xs font-medium', expired ? 'text-[#BA0C2F]' : 'text-[#111827]')}>
                            {nearest ? formatDate(nearest) : '-'}
                        </p>
                        <p className="mt-0.5 text-[11px] text-[#5B6474]">
                            {batches.length} batch{expired ? ' · ada kedaluwarsa' : days !== null ? ` · ${days} hari lagi` : ''}
                        </p>
                    </div>
                );
            },
        },
        ...(canManage ? [{
            title: 'Kelola',
            key: 'actions',
            align: 'right' as const,
            render: (_: any, r: any) => (
                <div className="flex justify-end gap-1.5">
                    <Button size="small" icon={<Pencil size={13} />} onClick={() => openEditItem(r)}>Edit</Button>
                    <Button size="small" danger onClick={() => setConfirm({ url: `/inventory/items/${r.id}`, label: `item ${r.name}`, note: 'Hanya bisa dihapus jika stok kosong.' })}>Hapus</Button>
                </div>
            ),
        }] : []),
    ];

    const catalogTableColumns = catalogueColumns as any;

    return (
        <AuthenticatedLayout>
            <Head title="Inventory" />

            <PageHeader
                eyebrow="Inventory & Logistik"
                title="Inventory"
                description="Katalog barang, penerimaan & pengeluaran, stok per gudang, riwayat pergerakan, dan POS BBM dalam satu modul."
                metrics={[
                    { label: 'SKU Katalog', value: items.length, sub: 'item terdaftar' },
                    { label: 'Nilai Stok', value: formatRupiah(items.reduce((s, i) => s + Number(i.nilai ?? 0), 0)), tone: 'navy', sub: 'seluruh lokasi' },
                    { label: 'Stok Minimum', value: lowStock.length, tone: lowStock.length > 0 ? 'warning' : 'success', sub: 'perlu pengadaan' },
                    { label: 'Batch Bermasalah', value: expiringBatches.length, tone: expiringBatches.length > 0 ? 'danger' : 'success', sub: 'kedaluwarsa / mendekati' },
                ]}
                actions={canManage ? (
                    <>
                        <SecondaryButton onClick={() => setModal('batch')} icon={<Plus size={15} />}>Tambah Batch</SecondaryButton>
                        <SecondaryButton onClick={() => changeTab('terima_keluar')} icon={<Truck size={15} />}>Mutasi Stok</SecondaryButton>
                        <PrimaryButton onClick={() => setModal('item')} icon={<Plus size={15} />}>Item Baru</PrimaryButton>
                    </>
                ) : undefined}
            />

            <TabNav tabs={tabs} active={activeTab} onChange={changeTab} />

            {activeTab === 'katalog' && (
                <div className="mt-4 space-y-5">
                    <div className="overflow-hidden rounded-2xl border border-[#E3E8F0] bg-white">
                        <Table
                            columns={catalogTableColumns}
                            dataSource={items}
                            rowKey="id"
                            pagination={items.length > 20 ? { pageSize: 20, showSizeChanger: false } : false}
                            scroll={{ x: 1240 }}
                            rowClassName={() => 'hover:bg-[#F5F7FA]'}
                            locale={{ emptyText: 'Belum ada item katalog.' }}
                        />
                    </div>
                    {(lowStock.length > 0 || expiringBatches.length > 0) && (
                        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                            {lowStock.length > 0 && (
                                <Card title="Stok Minimum" description="Perlu pengadaan / restock.">
                                    <div className="space-y-1.5">
                                        {lowStock.map((i) => (
                                            <div key={i.id} className="flex items-center justify-between gap-3 rounded-lg bg-[#B453090D] px-3 py-2 text-sm">
                                                <span className="text-[#111827]">{i.sku} · {i.name}</span>
                                                <span className="shrink-0 font-semibold text-[#B45309]">{formatQty(i.qty)} / min {formatQty(i.min_stock)} {i.unit}</span>
                                            </div>
                                        ))}
                                    </div>
                                </Card>
                            )}
                            {expiringBatches.length > 0 && (
                                <Card title="Batch Kedaluwarsa / Mendekati" description="Item perishable.">
                                    <div className="space-y-1.5">
                                        {expiringBatches.map((b) => (
                                            <div key={b.id} className="flex items-center justify-between gap-3 rounded-lg border border-[#E3E8F0] px-3 py-2 text-sm">
                                                <div>
                                                    <p className="text-[#111827]">{b.item_name} · batch {b.batch_no}</p>
                                                    <p className="text-xs text-[#5B6474]">{b.location} · {formatDate(b.expires_at)}</p>
                                                </div>
                                                <div className="flex items-center gap-1.5">
                                                    <Badge tone={b.is_expired ? 'danger' : 'warning'}>
                                                        {b.is_expired ? `Lewat ${Math.abs(daysUntil(b.expires_at) ?? 0)} hr` : `${daysUntil(b.expires_at)} hr lagi`}
                                                    </Badge>
                                                    {canManage && (
                                                        <>
                                                            <Button size="small" onClick={() => { setEditBatch(b); editBatchForm.setData({ batch_no: b.batch_no, qty: String(b.qty), expires_at: b.expires_at ? String(b.expires_at).slice(0, 10) : '' }); setModal('editBatch'); }}>Edit</Button>
                                                            <Button size="small" danger onClick={() => setConfirm({ url: `/inventory/batches/${b.id}`, label: `batch ${b.batch_no}` })}>Hapus</Button>
                                                        </>
                                                    )}
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </Card>
                            )}
                        </div>
                    )}
                </div>
            )}

            {activeTab === 'terima_keluar' && (
                <div className="mt-4 grid grid-cols-1 gap-5 xl:grid-cols-12">
                    <Card
                        title="Terima & Keluar Barang"
                        description="Catat barang masuk dari supplier, keluar untuk operasional, atau transfer ke kapal."
                        className="xl:col-span-5"
                    >
                        {canManage ? (
                            <form onSubmit={submitQuickMove} className="space-y-4">
                                <FormErrors errors={quickMoveForm.errors} />
                                <div>
                                    <label className="mb-1 block text-xs font-medium text-[#5B6474]">Item *</label>
                                    <AntSelect
                                        className="w-full"
                                        value={quickMoveForm.data.item_id || undefined}
                                        onChange={(v) => quickMoveForm.setData('item_id', v)}
                                        placeholder="Pilih item"
                                        showSearch
                                        optionFilterProp="label"
                                        options={items.map((i: any) => ({ value: String(i.id), label: `${i.sku} · ${i.name} (${formatQty(i.qty)} ${i.unit})` }))}
                                    />
                                </div>
                                <div className="grid grid-cols-2 gap-3">
                                    <div>
                                        <label className="mb-1 block text-xs font-medium text-[#5B6474]">Jenis *</label>
                                        <AntSelect
                                            className="w-full"
                                            value={quickMoveForm.data.type}
                                            onChange={(v) => setQuickMoveFormType(v, setMovementType, quickMoveForm)}
                                            options={[
                                                { value: 'masuk', label: 'Terima / Masuk' },
                                                { value: 'keluar', label: 'Keluar' },
                                                { value: 'transfer', label: 'Transfer ke Kapal' },
                                            ]}
                                        />
                                    </div>
                                    <div>
                                        <label className="mb-1 block text-xs font-medium text-[#5B6474]">Qty *</label>
                                        <Input type="number" min="0" step="0.01" value={quickMoveForm.data.qty} onChange={(e) => quickMoveForm.setData('qty', e.target.value)} />
                                    </div>
                                    <div>
                                        <label className="mb-1 block text-xs font-medium text-[#5B6474]">{quickMoveForm.data.type === 'masuk' ? 'Ke Lokasi' : 'Dari Lokasi'}</label>
                                        <AntSelect
                                            className="w-full"
                                            value={quickMoveForm.data.location_type}
                                            disabled={quickMoveForm.data.type === 'transfer'}
                                            onChange={(v) => quickMoveForm.setData('location_type', v)}
                                            options={[
                                                { value: 'kantor', label: 'Gudang Kantor' },
                                                { value: 'kapal', label: 'Kapal' },
                                            ]}
                                        />
                                    </div>
                                    {(quickMoveForm.data.location_type === 'kapal' || quickMoveForm.data.type === 'transfer') && (
                                        <div>
                                            <label className="mb-1 block text-xs font-medium text-[#5B6474]">Kapal *</label>
                                            <AntSelect
                                                className="w-full"
                                                value={quickMoveForm.data.vessel_id || undefined}
                                                onChange={(v) => quickMoveForm.setData('vessel_id', v)}
                                                placeholder="Pilih kapal"
                                                showSearch
                                                optionFilterProp="label"
                                                options={vessels.map((v) => ({ value: String(v.id), label: v.vessel_name }))}
                                            />
                                        </div>
                                    )}
                                </div>
                                <div>
                                    <label className="mb-1 block text-xs font-medium text-[#5B6474]">Catatan</label>
                                    <Input.TextArea rows={2} value={quickMoveForm.data.notes} onChange={(e) => quickMoveForm.setData('notes', e.target.value)} placeholder="Opsional, mis. nomor surat jalan" />
                                </div>
                                <PrimaryButton type="submit" disabled={quickMoveForm.processing} icon={movementType === 'masuk' ? <ArrowDownToLine size={15} /> : <ArrowUpFromLine size={15} />}>
                                    Simpan {movementType === 'masuk' ? 'Penerimaan' : 'Pengeluaran'}
                                </PrimaryButton>
                            </form>
                        ) : (
                            <p className="text-sm text-[#5B6474]">Anda hanya dapat melihat data inventori.</p>
                        )}
                    </Card>
                    <Card title="Mutasi Terbaru" description="10 pergerakan terakhir." className="xl:col-span-7">
                        <div className="divide-y divide-[#E3E8F0]">
                            {movements.slice(0, 10).map((m: any) => (
                                <div key={m.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-sm">
                                    <div className="min-w-0">
                                        <p className="font-medium text-[#111827]">{m.item_name} <span className="font-normal text-[#5B6474]">· {m.item_sku}</span></p>
                                        <p className="text-xs text-[#5B6474]">{formatDate(m.movement_date)} · {m.from_location ?? '-'} → {m.to_location ?? '-'} · {m.user_name ?? '-'}</p>
                                    </div>
                                    <div className="flex shrink-0 items-center gap-2">
                                        <span className="font-mono text-[13px] font-semibold tabular-nums text-[#111827]">{formatQty(m.qty)} {m.item_unit}</span>
                                        <Badge tone={TYPE_TONES[m.type] ?? 'neutral'}>{m.type}</Badge>
                                    </div>
                                </div>
                            ))}
                            {movements.length === 0 && <p className="text-sm text-[#5B6474]">Belum ada mutasi stok.</p>}
                        </div>
                    </Card>
                </div>
            )}

            {activeTab === 'gudang' && (
                <div className="mt-4 space-y-4">
                    <Card
                        title="Pilih Lokasi Stok"
                        description="Pilih Gudang (hanya satu gudang kantor) atau Kapal. Jika memilih Kapal, pilih kapal yang ingin dilihat isinya."
                    >
                        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-stretch">
                            <div className="space-y-4 lg:col-span-5">
                                <div>
                                    <label className="mb-2 block text-xs font-medium text-[#5B6474]">Jenis Lokasi</label>
                                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                        <button
                                            type="button"
                                            onClick={() => setLocationType('kantor')}
                                            className={`flex items-center gap-3 rounded-2xl border px-4 py-3 text-left transition ${
                                                locationType === 'kantor'
                                                    ? 'border-[#BA0C2F] bg-[#FBEAEE] shadow-[0_10px_24px_-20px_rgba(186,12,47,0.55)]'
                                                    : 'border-[#E3E8F0] bg-white hover:border-[#111827]/20 hover:bg-[#F8FAFC]'
                                            }`}
                                        >
                                            <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${locationType === 'kantor' ? 'bg-[#BA0C2F] text-white' : 'bg-[#F5F7FA] text-[#5B6474]'}`}>
                                                <Warehouse size={18} />
                                            </span>
                                            <span className="min-w-0">
                                                <span className={`block text-sm font-semibold ${locationType === 'kantor' ? 'text-[#BA0C2F]' : 'text-[#111827]'}`}>Gudang</span>
                                                <span className="mt-0.5 block text-[11px] text-[#5B6474]">
                                                    Gudang Kantor{warehouseLocation ? ` · ${formatQty(warehouseLocation.total_items)} item` : ''}
                                                </span>
                                            </span>
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setLocationType('vessel');
                                                if (!selectedVesselKey && vesselLocations[0]) {
                                                    setSelectedVesselKey(vesselLocations[0].key);
                                                }
                                            }}
                                            className={`flex items-center gap-3 rounded-2xl border px-4 py-3 text-left transition ${
                                                locationType === 'vessel'
                                                    ? 'border-[#BA0C2F] bg-[#FBEAEE] shadow-[0_10px_24px_-20px_rgba(186,12,47,0.55)]'
                                                    : 'border-[#E3E8F0] bg-white hover:border-[#111827]/20 hover:bg-[#F8FAFC]'
                                            }`}
                                        >
                                            <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${locationType === 'vessel' ? 'bg-[#BA0C2F] text-white' : 'bg-[#F5F7FA] text-[#5B6474]'}`}>
                                                <Ship size={18} />
                                            </span>
                                            <span className="min-w-0">
                                                <span className={`block text-sm font-semibold ${locationType === 'vessel' ? 'text-[#BA0C2F]' : 'text-[#111827]'}`}>Kapal</span>
                                                <span className="mt-0.5 block text-[11px] text-[#5B6474]">{vesselLocations.length} kapal tersedia</span>
                                            </span>
                                        </button>
                                    </div>
                                </div>

                                {locationType === 'vessel' ? (
                                    <div>
                                        <label className="mb-1 block text-xs font-medium text-[#5B6474]">Pilih Kapal</label>
                                        <AntSelect
                                            className="w-full"
                                            value={selectedLocation?.key}
                                            onChange={setSelectedVesselKey}
                                            placeholder="Pilih kapal"
                                            showSearch
                                            optionFilterProp="label"
                                            options={vesselLocations.map((loc) => ({
                                                value: loc.key,
                                                label: `${loc.label} (${formatQty(loc.total_items)} item)`,
                                            }))}
                                        />
                                        {selectedLocation && (
                                            <p className="mt-1.5 text-xs text-[#5B6474]">
                                                Kapal terpilih memiliki{' '}
                                                <strong className="font-semibold text-[#111827]">{formatQty(selectedLocation.total_items)} item</strong>{' '}
                                                inventory.
                                            </p>
                                        )}
                                    </div>
                                ) : (
                                    <div className="rounded-2xl border border-[#E3E8F0] bg-[#F8FAFC] p-4">
                                        <div className="flex items-start gap-3">
                                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#00205B]/10 text-[#00205B]">
                                                <Warehouse size={17} />
                                            </span>
                                            <div className="min-w-0">
                                                <p className="text-sm font-semibold text-[#111827]">Gudang Kantor</p>
                                                <p className="mt-0.5 text-xs leading-relaxed text-[#5B6474]">
                                                    Lokasi gudang tunggal untuk stok kantor pusat. Pilih kartu <strong>Kapal</strong> di atas jika ingin melihat stok yang tersimpan di kapal tertentu.
                                                </p>
                                            </div>
                                        </div>
                                    </div>
                                )}
                            </div>

                            <div className="lg:col-span-7">
                                {selectedLocation ? (
                                    <div className="flex h-full flex-col justify-between rounded-2xl border border-[#E3E8F0] bg-[#F8FAFC] p-4">
                                        <div className="flex items-start justify-between gap-3">
                                            <div className="flex min-w-0 items-center gap-3">
                                                <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${locationType === 'kantor' ? 'bg-[#00205B]/10 text-[#00205B]' : 'bg-[#BA0C2F]/10 text-[#BA0C2F]'}`}>
                                                    {locationType === 'kantor' ? <Warehouse size={20} /> : <Ship size={20} />}
                                                </span>
                                                <div className="min-w-0">
                                                    <p className="font-mono text-[9.5px] font-medium uppercase tracking-[0.13em] text-[#5B6474]">Lokasi Terpilih</p>
                                                    <p className="mt-0.5 truncate text-base font-semibold text-[#111827]">{selectedLocation.label}</p>
                                                    <p className="mt-0.5 text-[11px] text-[#5B6474]">
                                                        {locationType === 'kantor' ? 'Gudang kantor pusat' : 'Stok yang tersimpan di kapal'}
                                                    </p>
                                                </div>
                                            </div>
                                            <Badge tone={locationType === 'kantor' ? 'info' : 'primary'}>
                                                {locationType === 'kantor' ? 'Gudang' : 'Kapal'}
                                            </Badge>
                                        </div>
                                        <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-3">
                                            <div className="rounded-xl border border-[#E3E8F0] bg-white px-3 py-2.5">
                                                <p className="font-mono text-[9.5px] uppercase tracking-[0.12em] text-[#5B6474]">Jumlah Item</p>
                                                <p className="mt-1 text-lg font-semibold tabular-nums leading-none text-[#111827]">{formatQty(selectedLocation.total_items)} <span className="text-xs font-medium text-[#5B6474]">item</span></p>
                                            </div>
                                            <div className="rounded-xl border border-[#E3E8F0] bg-white px-3 py-2.5">
                                                <p className="font-mono text-[9.5px] uppercase tracking-[0.12em] text-[#5B6474]">Total Kuantitas</p>
                                                <p className="mt-1 text-lg font-semibold tabular-nums leading-none text-[#111827]">{formatQty(selectedLocation.total_qty)}</p>
                                            </div>
                                            <div className="rounded-xl border border-[#E3E8F0] bg-white px-3 py-2.5">
                                                <p className="font-mono text-[9.5px] uppercase tracking-[0.12em] text-[#5B6474]">Nilai Stok</p>
                                                <p className="mt-1 truncate text-[15px] font-semibold tabular-nums leading-tight text-[#111827]">{formatRupiah(selectedLocation.total_value)}</p>
                                            </div>
                                        </div>
                                    </div>
                                ) : (
                                    <div className="flex h-full min-h-[170px] items-center justify-center rounded-2xl border border-dashed border-[#E3E8F0] bg-[#F8FAFC] px-4 text-center text-sm text-[#5B6474]">
                                        {locationType === 'vessel' ? 'Belum ada data kapal untuk dipilih.' : 'Data gudang belum tersedia.'}
                                    </div>
                                )}
                            </div>
                        </div>
                    </Card>

                    <Card
                        title={selectedLocation ? `Isi Stok - ${selectedLocation.label}` : 'Isi Stok'}
                        description="Saldo stok aktual pada lokasi terpilih. Gunakan tab Terima & Keluar untuk mutasi."
                    >
                        <div className="overflow-x-auto">
                            <Table
                                columns={[
                                    { title: 'Item', key: 'item', render: (_: any, r: any) => <div><p className="font-semibold text-[#111827]">{r.name}</p><p className="font-mono text-[11px] text-[#5B6474]">{r.sku} · {r.unit}</p></div> },
                                    { title: 'Kategori', dataIndex: 'category', key: 'category', render: (v: string) => <Badge tone="neutral">{CAT_LABELS[v] ?? v}</Badge> },
                                    { title: 'Qty', dataIndex: 'qty', key: 'qty', align: 'right' as const, render: (v: number, r: any) => <span className={classNames('font-semibold tabular-nums', v <= r.min_stock && v > 0 ? 'text-[#B45309]' : v <= 0 ? 'text-[#5B6474]' : 'text-[#111827]')}>{formatQty(v, r.unit)}</span> },
                                    { title: 'Min Stok', dataIndex: 'min_stock', key: 'min_stock', align: 'right' as const, render: (v: number, r: any) => <span className="tabular-nums text-[#5B6474]">{formatQty(v, r.unit)}</span> },
                                    { title: 'Harga Satuan', dataIndex: 'unit_price', key: 'unit_price', align: 'right' as const, render: (v: number) => <span className="tabular-nums">{formatRupiah(v)}</span> },
                                    { title: 'Nilai', dataIndex: 'nilai', key: 'nilai', align: 'right' as const, render: (v: number) => <span className="font-semibold tabular-nums">{formatRupiah(v)}</span> },
                                    { title: 'Status', key: 'status', render: (_: any, r: any) => r.qty <= 0 ? <Badge tone="neutral">Kosong</Badge> : r.qty <= r.min_stock ? <Badge tone="warning">Menipis</Badge> : <Badge tone="success">Aman</Badge> },
                                ]}
                                dataSource={selectedLocation?.items ?? []}
                                rowKey={(r: any) => `${selectedLocation?.key}-${r.item_id}`}
                                pagination={(selectedLocation?.items?.length ?? 0) > 15 ? { pageSize: 15, showSizeChanger: false } : false}
                                scroll={{ x: 760 }}
                                locale={{ emptyText: 'Belum ada stok di lokasi ini.' }}
                            />
                        </div>
                    </Card>
                </div>
            )}

            {activeTab === 'pergerakan' && (
                <div className="mt-4 space-y-4">
                    <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-[#E3E8F0] bg-white p-4">
                        <Input
                            value={movementSearch}
                            onChange={(e) => setMovementSearch(e.target.value)}
                            placeholder="Cari item, catatan, atau petugas…"
                            allowClear
                            style={{ maxWidth: 320 }}
                        />
                        <AntSelect
                            value={movementTypeFilter}
                            onChange={setMovementTypeFilter}
                            style={{ width: 160 }}
                            options={['Semua', 'masuk', 'keluar', 'transfer', 'penyesuaian'].map((v) => ({ value: v, label: v === 'Semua' ? 'Semua Jenis' : v }))}
                        />
                        <span className="ms-auto font-mono text-xs text-[#5B6474]">{filteredMovements.length} pergerakan</span>
                    </div>
                    <div className="overflow-hidden rounded-2xl border border-[#E3E8F0] bg-white">
                        <Table
                            columns={[
                                { title: 'Tanggal', dataIndex: 'movement_date', key: 'movement_date', render: (v: string) => <span className="whitespace-nowrap">{formatDate(v)}</span> },
                                { title: 'Item', key: 'item', render: (_: any, r: any) => <div><p className="font-semibold text-[#111827]">{r.item_name}</p><p className="font-mono text-[11px] text-[#5B6474]">{r.item_sku}</p></div> },
                                { title: 'Jenis', dataIndex: 'type', key: 'type', render: (v: string) => <Badge tone={TYPE_TONES[v] ?? 'neutral'}>{v}</Badge> },
                                { title: 'Qty', dataIndex: 'qty', key: 'qty', align: 'right' as const, render: (v: number, r: any) => <span className="font-mono font-semibold tabular-nums">{formatQty(v)} {r.item_unit}</span> },
                                { title: 'Asal → Tujuan', key: 'route', render: (_: any, r: any) => <span className="text-xs text-[#5B6474]">{r.from_location ?? '-'} → {r.to_location ?? '-'}</span> },
                                { title: 'Ref', dataIndex: 'ref_type', key: 'ref_type', render: (v: string) => <span className="text-xs text-[#5B6474]">{v ?? '-'}</span> },
                                { title: 'Petugas', dataIndex: 'user_name', key: 'user_name', render: (v: string) => <span className="text-xs text-[#5B6474]">{v ?? '-'}</span> },
                                { title: 'Catatan', dataIndex: 'notes', key: 'notes', render: (v: string) => <span className="text-xs text-[#5B6474]">{v ?? '-'}</span> },
                            ]}
                            dataSource={filteredMovements}
                            rowKey="id"
                            pagination={filteredMovements.length > 25 ? { pageSize: 25, showSizeChanger: false } : false}
                            scroll={{ x: 980 }}
                            locale={{ emptyText: 'Tidak ada pergerakan cocok.' }}
                        />
                    </div>
                </div>
            )}

            {activeTab === 'bbm' && (
                <div className="mt-4 space-y-5">
                    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                        {[
                            { label: 'Penjualan Bulan Ini', value: formatRupiah(bbm.summary.sales_month ?? 0), sub: `${formatQty(bbm.summary.sales_liters_month ?? 0)} liter terjual`, tone: 'text-[#15803D]' },
                            { label: 'Pembelian Bulan Ini', value: formatRupiah(bbm.summary.purchase_month ?? 0), sub: `${formatQty(bbm.summary.purchase_liters_month ?? 0)} liter masuk`, tone: 'text-[#00205B]' },
                            { label: 'Stok BBM', value: `${formatQty(bbm.summary.stock_liters ?? 0)} L`, sub: `Nilai ${formatRupiah(bbm.summary.stock_value ?? 0)}`, tone: 'text-[#111827]' },
                            { label: 'Stok Menipis', value: bbm.summary.low_stock ?? 0, sub: 'produk di bawah minimum', tone: (bbm.summary.low_stock ?? 0) > 0 ? 'text-[#B45309]' : 'text-[#15803D]' },
                        ].map((k) => (
                            <div key={k.label} className="rounded-2xl border border-[#E3E8F0] bg-white p-4">
                                <p className="truncate font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-[#5B6474]">{k.label}</p>
                                <p className={`mt-1.5 truncate text-[21px] font-semibold tabular-nums leading-tight ${k.tone}`}>{k.value}</p>
                                <p className="mt-1 truncate text-[11px] text-[#5B6474]">{k.sub}</p>
                            </div>
                        ))}
                    </div>

                    <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
                        <Card
                            title="POS BBM"
                            description="Pilih produk, masukkan volume liter, lalu catat penjualan atau pembelian. Stok dan harga diperbarui otomatis."
                            className="xl:col-span-5"
                        >
                            {canManage ? (
                                <form onSubmit={submitBbmTx} className="space-y-4">
                                    <FormErrors errors={bbmTxForm.errors} />
                                    <div className="grid grid-cols-2 gap-2 rounded-xl bg-[#F5F7FA] p-1">
                                        {[
                                            { key: 'sale' as const, label: 'Jual BBM', icon: ArrowUpFromLine },
                                            { key: 'purchase' as const, label: 'Beli / Terima', icon: ArrowDownToLine },
                                        ].map((opt) => {
                                            const Icon = opt.icon;
                                            const active = bbmType === opt.key;
                                            return (
                                                <button
                                                    key={opt.key}
                                                    type="button"
                                                    onClick={() => {
                                                        setBbmType(opt.key);
                                                        const p = selectedProduct;
                                                        bbmTxForm.setData('price_per_liter', String(opt.key === 'sale' ? (p?.price_per_liter ?? '') : (p?.cost_per_liter ?? '')));
                                                    }}
                                                    className={`inline-flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold transition-colors ${active ? 'bg-white text-[#111827] shadow-sm ring-1 ring-[#E3E8F0]' : 'text-[#5B6474] hover:text-[#111827]'}`}
                                                >
                                                    <Icon size={14} /> {opt.label}
                                                </button>
                                            );
                                        })}
                                    </div>
                                    <div>
                                        <label className="mb-1 block text-xs font-medium text-[#5B6474]">Produk BBM *</label>
                                        <AntSelect
                                            className="w-full"
                                            value={bbmTxForm.data.bbm_product_id || undefined}
                                            onChange={selectBbmProduct}
                                            placeholder="Pilih produk"
                                            options={bbm.products.filter((p) => p.is_active).map((p) => ({ value: String(p.id), label: `${p.name} · stok ${formatQty(p.stock_liters)} L` }))}
                                        />
                                        {selectedProduct && (
                                            <p className="mt-1 text-xs text-[#5B6474]">Stok tersedia: <strong className="text-[#111827]">{formatQty(selectedProduct.stock_liters)} liter</strong></p>
                                        )}
                                    </div>
                                    <div className="grid grid-cols-2 gap-3">
                                        <div>
                                            <label className="mb-1 block text-xs font-medium text-[#5B6474]">Tanggal *</label>
                                            <Input type="date" value={bbmTxForm.data.date} onChange={(e) => bbmTxForm.setData('date', e.target.value)} />
                                        </div>
                                        <div>
                                            <label className="mb-1 block text-xs font-medium text-[#5B6474]">Volume (Liter) *</label>
                                            <Input type="number" min="0" step="0.01" value={bbmTxForm.data.qty_liters} onChange={(e) => bbmTxForm.setData('qty_liters', e.target.value)} />
                                        </div>
                                        <div>
                                            <label className="mb-1 block text-xs font-medium text-[#5B6474]">Harga / Liter *</label>
                                            <PriceInput value={bbmTxForm.data.price_per_liter} onChange={(e) => bbmTxForm.setData('price_per_liter', e.target.value)} className="block w-full" />
                                        </div>
                                        <div>
                                            <label className="mb-1 block text-xs font-medium text-[#5B6474]">Pembayaran</label>
                                            <AntSelect
                                                className="w-full"
                                                value={bbmTxForm.data.payment_method}
                                                onChange={(v) => bbmTxForm.setData('payment_method', v)}
                                                options={['cash', 'transfer', 'kredit'].map((v) => ({ value: v, label: v === 'cash' ? 'Tunai' : v === 'transfer' ? 'Transfer' : 'Kredit' }))}
                                            />
                                        </div>
                                    </div>
                                    <div>
                                        <label className="mb-1 block text-xs font-medium text-[#5B6474]">{bbmType === 'sale' ? 'Pembeli' : 'Supplier'}</label>
                                        <Input value={bbmTxForm.data.party_name} onChange={(e) => bbmTxForm.setData('party_name', e.target.value)} placeholder={bbmType === 'sale' ? 'Nama pembeli / kapal' : 'Nama supplier'} />
                                    </div>
                                    <div>
                                        <label className="mb-1 block text-xs font-medium text-[#5B6474]">Catatan</label>
                                        <Input value={bbmTxForm.data.notes} onChange={(e) => bbmTxForm.setData('notes', e.target.value)} placeholder="Opsional" />
                                    </div>
                                    <div className="flex items-center justify-between rounded-xl bg-[#F5F7FA] px-3 py-2.5">
                                        <span className="text-xs font-medium text-[#5B6474]">Total transaksi</span>
                                        <span className="font-mono text-lg font-semibold tabular-nums text-[#111827]">{formatRupiah(bbmTotal)}</span>
                                    </div>
                                    <PrimaryButton type="submit" disabled={bbmTxForm.processing} icon={<Fuel size={15} />}>
                                        Catat {bbmType === 'sale' ? 'Penjualan' : 'Pembelian'}
                                    </PrimaryButton>
                                </form>
                            ) : (
                                <p className="text-sm text-[#5B6474]">Anda hanya dapat melihat laporan BBM.</p>
                            )}
                        </Card>

                        <div className="space-y-5 xl:col-span-7">
                            <Card
                                title="Produk & Harga BBM"
                                description="Kelola produk, harga jual, harga beli, dan stok liter."
                                actions={
                                    <div className="flex gap-2">
                                        <a href="/inventory/bbm/export"><Button size="small" icon={<Download size={13} />}>Export CSV</Button></a>
                                        {canManage && <PrimaryButton onClick={() => openProduct()} icon={<Plus size={14} />}>Produk BBM</PrimaryButton>}
                                    </div>
                                }
                            >
                                {bbm.products.length === 0 ? (
                                    <p className="text-sm text-[#5B6474]">Belum ada produk BBM. Tambahkan produk terlebih dahulu.</p>
                                ) : (
                                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                        {bbm.products.map((p) => {
                                            const low = Number(p.stock_liters) <= Number(p.min_stock);
                                            return (
                                                <div key={p.id} className={`rounded-xl border p-3.5 ${low ? 'border-[#B45309]/40 bg-[#FEF7EC]' : 'border-[#E3E8F0] bg-white'}`}>
                                                    <div className="flex items-start justify-between gap-2">
                                                        <div className="min-w-0">
                                                            <p className="truncate text-sm font-semibold text-[#111827]">{p.name}</p>
                                                            <p className="mt-0.5 font-mono text-[11px] text-[#5B6474]">{p.code} · {p.unit}</p>
                                                        </div>
                                                        {canManage && (
                                                            <Button size="small" icon={<Pencil size={12} />} onClick={() => openProduct(p)} />
                                                        )}
                                                    </div>
                                                    <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                                                        <div>
                                                            <p className="text-[#5B6474]">Harga jual</p>
                                                            <p className="font-mono font-semibold tabular-nums text-[#111827]">{formatRupiah(p.price_per_liter)}/L</p>
                                                        </div>
                                                        <div>
                                                            <p className="text-[#5B6474]">Harga beli</p>
                                                            <p className="font-mono font-semibold tabular-nums text-[#111827]">{formatRupiah(p.cost_per_liter)}/L</p>
                                                        </div>
                                                    </div>
                                                    <div className="mt-3 flex items-end justify-between border-t border-[#E3E8F0] pt-3">
                                                        <div>
                                                            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#5B6474]">Stok</p>
                                                            <p className={`font-mono text-lg font-semibold tabular-nums ${low ? 'text-[#B45309]' : 'text-[#111827]'}`}>{formatQty(p.stock_liters)} L</p>
                                                        </div>
                                                        {low && <Badge tone="warning">Stok Menipis</Badge>}
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}
                            </Card>

                            <Card
                                title="Riwayat & Laporan Transaksi BBM"
                                description="Filter transaksi penjualan/pembelian untuk laporan; ekspor CSV mengikuti filter aktif."
                                actions={<a href={`/inventory/bbm/export${bbmQueryString ? `?${bbmQueryString}` : ''}`}><Button size="small" icon={<Download size={13} />}>Export CSV</Button></a>}
                            >
                                <div className="mb-3 flex flex-wrap items-end gap-2 rounded-xl border border-[#E3E8F0] bg-[#F8FAFC] p-3">
                                    <div>
                                        <label className="mb-1 block text-[11px] font-medium text-[#5B6474]">Dari Tanggal</label>
                                        <Input type="date" value={bbmFilter.from} onChange={(e) => setBbmFilter({ ...bbmFilter, from: e.target.value })} />
                                    </div>
                                    <div>
                                        <label className="mb-1 block text-[11px] font-medium text-[#5B6474]">Sampai Tanggal</label>
                                        <Input type="date" value={bbmFilter.to} onChange={(e) => setBbmFilter({ ...bbmFilter, to: e.target.value })} />
                                    </div>
                                    <div>
                                        <label className="mb-1 block text-[11px] font-medium text-[#5B6474]">Jenis</label>
                                        <AntSelect
                                            className="w-36"
                                            value={bbmFilter.type || 'all'}
                                            onChange={(v) => setBbmFilter({ ...bbmFilter, type: v === 'all' ? '' : v })}
                                            options={[{ value: 'all', label: 'Semua' }, { value: 'sale', label: 'Penjualan' }, { value: 'purchase', label: 'Pembelian' }]}
                                        />
                                    </div>
                                    <div>
                                        <label className="mb-1 block text-[11px] font-medium text-[#5B6474]">Produk</label>
                                        <AntSelect
                                            className="w-44"
                                            value={bbmFilter.product_id || 'all'}
                                            onChange={(v) => setBbmFilter({ ...bbmFilter, product_id: v === 'all' ? '' : v })}
                                            options={[{ value: 'all', label: 'Semua Produk' }, ...bbm.products.map((p) => ({ value: String(p.id), label: p.name }))]}
                                        />
                                    </div>
                                    <Button type="primary" onClick={applyBbmFilter}>Terapkan</Button>
                                    <Button onClick={() => { setBbmFilter({ from: '', to: '', type: '', product_id: '' }); router.get('/inventory', { tab: 'bbm' }, { preserveState: true, preserveScroll: true }); }}>Reset</Button>
                                </div>
                                <div className="mb-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
                                    <div className="rounded-lg border border-[#E3E8F0] px-3 py-2">
                                        <p className="text-[11px] text-[#5B6474]">Total Penjualan (filter)</p>
                                        <p className="font-mono text-sm font-semibold tabular-nums text-[#15803D]">{formatRupiah(bbm.summary.filter_sales_total ?? 0)}</p>
                                        <p className="text-[11px] text-[#5B6474]">{formatQty(bbm.summary.filter_sales_liters ?? 0)} liter</p>
                                    </div>
                                    <div className="rounded-lg border border-[#E3E8F0] px-3 py-2">
                                        <p className="text-[11px] text-[#5B6474]">Total Pembelian (filter)</p>
                                        <p className="font-mono text-sm font-semibold tabular-nums text-[#00205B]">{formatRupiah(bbm.summary.filter_purchase_total ?? 0)}</p>
                                        <p className="text-[11px] text-[#5B6474]">{formatQty(bbm.summary.filter_purchase_liters ?? 0)} liter</p>
                                    </div>
                                    <div className="rounded-lg border border-[#E3E8F0] px-3 py-2">
                                        <p className="text-[11px] text-[#5B6474]">Margin Kotor (filter)</p>
                                        <p className="font-mono text-sm font-semibold tabular-nums text-[#111827]">{formatRupiah(Number(bbm.summary.filter_sales_total ?? 0) - Number(bbm.summary.filter_purchase_total ?? 0))}</p>
                                        <p className="text-[11px] text-[#5B6474]">Penjualan − pembelian</p>
                                    </div>
                                </div>
                                <div className="overflow-x-auto">
                                    <Table
                                        columns={[
                                            { title: 'Tanggal', dataIndex: 'date', key: 'date', render: (v: string) => <span className="whitespace-nowrap">{formatDate(v)}</span> },
                                            { title: 'Jenis', dataIndex: 'type', key: 'type', render: (v: string) => <Badge tone={BBM_TONES[v] ?? 'neutral'}>{v === 'sale' ? 'Penjualan' : 'Pembelian'}</Badge> },
                                            { title: 'Produk', dataIndex: 'product_name', key: 'product_name', render: (v: string) => <span className="font-medium text-[#111827]">{v}</span> },
                                            { title: 'Volume', dataIndex: 'qty_liters', key: 'qty_liters', align: 'right' as const, render: (v: number) => <span className="font-mono tabular-nums">{formatQty(v)} L</span> },
                                            { title: 'Harga/L', dataIndex: 'price_per_liter', key: 'price_per_liter', align: 'right' as const, render: (v: number) => <span className="tabular-nums">{formatRupiah(v)}</span> },
                                            { title: 'Total', dataIndex: 'total', key: 'total', align: 'right' as const, render: (v: number) => <span className="font-semibold tabular-nums">{formatRupiah(v)}</span> },
                                            { title: 'Pihak', dataIndex: 'party_name', key: 'party_name', render: (v: string) => <span className="text-[#5B6474]">{v || '-'}</span> },
                                            { title: 'Bayar', dataIndex: 'payment_method', key: 'payment_method', render: (v: string) => <span className="text-xs capitalize text-[#5B6474]">{v || '-'}</span> },
                                            ...(canManage ? [{
                                                title: 'Aksi', key: 'actions', align: 'right' as const,
                                                render: (_: any, r: any) => (
                                                    <Button size="small" danger icon={<Trash2 size={12} />} onClick={() => setConfirm({ url: `/inventory/bbm/transactions/${r.id}`, label: `${r.type === 'sale' ? 'penjualan' : 'pembelian'} BBM ${r.product_name} ${formatQty(r.qty_liters)} L` })} />
                                                ),
                                            }] : []),
                                        ]}
                                        dataSource={bbm.transactions}
                                        rowKey="id"
                                        pagination={bbm.transactions.length > 10 ? { pageSize: 10, showSizeChanger: false } : false}
                                        scroll={{ x: 860 }}
                                        size="small"
                                        locale={{ emptyText: 'Belum ada transaksi BBM.' }}
                                    />
                                </div>
                            </Card>
                        </div>
                    </div>
                </div>
            )}

            {/* Modals */}
            <Modal show={modal === 'item'} onClose={() => setModal(null)} maxWidth="2xl" title="Item Inventory Baru"
                description="Lengkapi data katalog. Stok awal dicatat di gudang kantor."
                footer={<><SecondaryButton onClick={() => setModal(null)}>Batal</SecondaryButton><PrimaryButton type="submit" form="item-form" loading={itemForm.processing}>Simpan Item</PrimaryButton></>}
            >
                <form id="item-form" onSubmit={submitItem} className="p-4 sm:p-6">
                    <FormErrors errors={itemForm.errors} />
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div><label className="mb-1 block text-xs font-medium text-[#5B6474]">SKU *</label><Input value={itemForm.data.sku} onChange={(e) => itemForm.setData('sku', e.target.value)} /></div>
                        <div><label className="mb-1 block text-xs font-medium text-[#5B6474]">Nama *</label><Input value={itemForm.data.name} onChange={(e) => itemForm.setData('name', e.target.value)} /></div>
                        <div><label className="mb-1 block text-xs font-medium text-[#5B6474]">Kategori</label><AntSelect className="w-full" value={itemForm.data.category} onChange={(v) => itemForm.setData('category', v)} options={Object.entries(CAT_LABELS).map(([k, v]) => ({ value: k, label: v }))} /></div>
                        <div><label className="mb-1 block text-xs font-medium text-[#5B6474]">Satuan</label><Input value={itemForm.data.unit} onChange={(e) => itemForm.setData('unit', e.target.value)} /></div>
                        <div><label className="mb-1 block text-xs font-medium text-[#5B6474]">Harga Satuan</label><PriceInput value={itemForm.data.unit_price} onChange={(e) => itemForm.setData('unit_price', e.target.value)} className="block w-full" /></div>
                        <div><label className="mb-1 block text-xs font-medium text-[#5B6474]">Stok Minimum</label><Input type="number" value={itemForm.data.min_stock} onChange={(e) => itemForm.setData('min_stock', e.target.value)} /></div>
                        <div><label className="mb-1 block text-xs font-medium text-[#5B6474]">Stok Awal (kantor)</label><Input type="number" value={itemForm.data.stok_awal} onChange={(e) => itemForm.setData('stok_awal', e.target.value)} /></div>
                        <div className="flex flex-col justify-end gap-2 pb-1">
                            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={itemForm.data.is_consumable} onChange={(e) => itemForm.setData('is_consumable', e.target.checked)} /> Habis pakai</label>
                            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={itemForm.data.is_perishable} onChange={(e) => itemForm.setData('is_perishable', e.target.checked)} /> Ada masa berlaku (batch)</label>
                        </div>
                    </div>
                </form>
            </Modal>

            <Modal show={modal === 'editItem'} onClose={() => { setModal(null); setEditItem(null); }} maxWidth="2xl" title="Edit Item Inventory"
                description="Perbarui data katalog. Untuk item dengan masa berlaku, kelola batch dan tanggal kedaluwarsa di bawah."
                footer={<><SecondaryButton onClick={() => { setModal(null); setEditItem(null); }}>Batal</SecondaryButton><PrimaryButton type="submit" form="edit-item-form" loading={editItemForm.processing}>Simpan Perubahan</PrimaryButton></>}
            >
                <form id="edit-item-form" onSubmit={submitEditItem} className="p-4 sm:p-6">
                    <FormErrors errors={editItemForm.errors} />
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div><label className="mb-1 block text-xs font-medium text-[#5B6474]">SKU *</label><Input value={editItemForm.data.sku} onChange={(e) => editItemForm.setData('sku', e.target.value)} /></div>
                        <div><label className="mb-1 block text-xs font-medium text-[#5B6474]">Nama *</label><Input value={editItemForm.data.name} onChange={(e) => editItemForm.setData('name', e.target.value)} /></div>
                        <div><label className="mb-1 block text-xs font-medium text-[#5B6474]">Kategori</label><AntSelect className="w-full" value={editItemForm.data.category} onChange={(v) => editItemForm.setData('category', v)} options={Object.entries(CAT_LABELS).map(([k, v]) => ({ value: k, label: v }))} /></div>
                        <div><label className="mb-1 block text-xs font-medium text-[#5B6474]">Satuan</label><Input value={editItemForm.data.unit} onChange={(e) => editItemForm.setData('unit', e.target.value)} /></div>
                        <div><label className="mb-1 block text-xs font-medium text-[#5B6474]">Harga Satuan</label><PriceInput value={editItemForm.data.unit_price} onChange={(e) => editItemForm.setData('unit_price', e.target.value)} className="block w-full" /></div>
                        <div><label className="mb-1 block text-xs font-medium text-[#5B6474]">Stok Minimum</label><Input type="number" value={editItemForm.data.min_stock} onChange={(e) => editItemForm.setData('min_stock', e.target.value)} /></div>
                        <div className="flex flex-col justify-end gap-2 pb-1 sm:col-span-2">
                            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={editItemForm.data.is_consumable} onChange={(e) => editItemForm.setData('is_consumable', e.target.checked)} /> Habis pakai</label>
                            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={editItemForm.data.is_perishable} onChange={(e) => editItemForm.setData('is_perishable', e.target.checked)} /> Ada masa berlaku (batch)</label>
                        </div>
                        {editItemForm.data.is_perishable && (
                            <div className="rounded-xl border border-[#E3E8F0] bg-[#F8FAFC] p-3 sm:col-span-2">
                                <div className="flex flex-wrap items-start justify-between gap-2">
                                    <div>
                                        <p className="text-sm font-semibold text-[#111827]">Masa Berlaku (Batch)</p>
                                        <p className="mt-0.5 text-xs text-[#5B6474]">
                                            {(editItem?.batches ?? []).length === 0
                                                ? 'Belum ada batch. Tambahkan batch untuk mengisi tanggal kedaluwarsa.'
                                                : `Kedaluwarsa terdekat: ${editItem?.nearest_expiry ? formatDate(editItem.nearest_expiry) : '-'} · ${(editItem?.batches ?? []).length} batch`}
                                        </p>
                                    </div>
                                    {canManage && editItem && (
                                        <Button
                                            size="small"
                                            icon={<Plus size={13} />}
                                            onClick={() => {
                                                const itemId = editItem.id;
                                                setEditItem(null);
                                                batchForm.clearErrors();
                                                batchForm.setData({
                                                    item_id: String(itemId),
                                                    location_type: 'kantor',
                                                    vessel_id: '',
                                                    batch_no: '',
                                                    qty: '',
                                                    expires_at: '',
                                                });
                                                setModal('batch');
                                            }}
                                        >
                                            Tambah Batch
                                        </Button>
                                    )}
                                </div>
                                {(editItem?.batches ?? []).length > 0 && (
                                    <div className="mt-3 space-y-2">
                                        {(editItem.batches as Array<Record<string, any>>).map((batch) => {
                                            const days = daysUntil(batch.expires_at);
                                            const expired = Boolean(batch.is_expired) || (days !== null && days < 0);
                                            return (
                                                <div key={batch.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E3E8F0] bg-white px-3 py-2">
                                                    <div className="min-w-0">
                                                        <p className="text-xs font-semibold text-[#111827]">
                                                            Batch {batch.batch_no} · {formatQty(batch.qty, editItem?.unit)}
                                                        </p>
                                                        <p className="mt-0.5 text-[11px] text-[#5B6474]">
                                                            {batch.location} · {batch.expires_at ? `Kedaluwarsa ${formatDate(batch.expires_at)}` : 'Tanpa tanggal kedaluwarsa'}
                                                        </p>
                                                    </div>
                                                    <div className="flex flex-wrap items-center gap-1.5">
                                                        <Badge tone={expired ? 'danger' : days !== null && days <= 60 ? 'warning' : 'neutral'}>
                                                            {batch.expires_at
                                                                ? (expired ? `Lewat ${Math.abs(days ?? 0)} hari` : `${days} hari lagi`)
                                                                : 'Tanpa masa berlaku'}
                                                        </Badge>
                                                        {canManage && (
                                                            <Button
                                                                size="small"
                                                                icon={<Pencil size={12} />}
                                                                onClick={() => {
                                                                    setEditItem(null);
                                                                    setEditBatch(batch);
                                                                    editBatchForm.clearErrors();
                                                                    editBatchForm.setData({
                                                                        batch_no: batch.batch_no,
                                                                        qty: String(batch.qty),
                                                                        expires_at: batch.expires_at ? String(batch.expires_at).slice(0, 10) : '',
                                                                    });
                                                                    setModal('editBatch');
                                                                }}
                                                            >
                                                                Edit Masa Berlaku
                                                            </Button>
                                                        )}
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                </form>
            </Modal>

            <Modal show={modal === 'batch'} onClose={() => setModal(null)} maxWidth="2xl" title="Tambah Batch (Barang Berkadaluarsa)"
                description="Batch dipakai untuk melacak masa berlaku stok barang habis pakai."
                footer={<><SecondaryButton onClick={() => setModal(null)}>Batal</SecondaryButton><PrimaryButton type="submit" form="batch-form" loading={batchForm.processing}>Simpan Batch</PrimaryButton></>}
            >
                <form id="batch-form" onSubmit={submitBatch} className="p-4 sm:p-6">
                    <FormErrors errors={batchForm.errors} />
                    <div className="space-y-4">
                        <div><label className="mb-1 block text-xs font-medium text-[#5B6474]">Item *</label><AntSelect className="w-full" value={batchForm.data.item_id || undefined} onChange={(v) => batchForm.setData('item_id', v)} placeholder="Pilih item" showSearch optionFilterProp="label" options={items.map((i: any) => ({ value: String(i.id), label: `${i.sku} · ${i.name}` }))} /></div>
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                            <div><label className="mb-1 block text-xs font-medium text-[#5B6474]">Lokasi</label><AntSelect className="w-full" value={batchForm.data.location_type} onChange={(v) => batchForm.setData('location_type', v)} options={[{ value: 'kantor', label: 'Kantor' }, { value: 'kapal', label: 'Kapal' }]} /></div>
                            {batchForm.data.location_type === 'kapal' && <div><label className="mb-1 block text-xs font-medium text-[#5B6474]">Kapal *</label><AntSelect className="w-full" value={batchForm.data.vessel_id || undefined} onChange={(v) => batchForm.setData('vessel_id', v)} placeholder="Pilih kapal" showSearch optionFilterProp="label" options={vessels.map((v) => ({ value: String(v.id), label: v.vessel_name }))} /></div>}
                            <div><label className="mb-1 block text-xs font-medium text-[#5B6474]">No. Batch *</label><Input value={batchForm.data.batch_no} onChange={(e) => batchForm.setData('batch_no', e.target.value)} /></div>
                            <div><label className="mb-1 block text-xs font-medium text-[#5B6474]">Qty *</label><Input type="number" value={batchForm.data.qty} onChange={(e) => batchForm.setData('qty', e.target.value)} /></div>
                            <div><label className="mb-1 block text-xs font-medium text-[#5B6474]">Kadaluarsa</label><Input type="date" value={batchForm.data.expires_at} onChange={(e) => batchForm.setData('expires_at', e.target.value)} /></div>
                        </div>
                    </div>
                </form>
            </Modal>

            <Modal show={modal === 'editBatch'} onClose={() => { setModal(null); setEditBatch(null); }} maxWidth="lg" title={`Edit Batch ${editBatch?.batch_no ?? ''}`}
                footer={<><SecondaryButton onClick={() => { setModal(null); setEditBatch(null); }}>Batal</SecondaryButton><PrimaryButton type="submit" form="edit-batch-form" loading={editBatchForm.processing}>Simpan</PrimaryButton></>}
            >
                <form id="edit-batch-form" onSubmit={submitEditBatch} className="space-y-4 p-4 sm:p-6">
                    <FormErrors errors={editBatchForm.errors} />
                    <div><label className="mb-1 block text-xs font-medium text-[#5B6474]">No. Batch *</label><Input value={editBatchForm.data.batch_no} onChange={(e) => editBatchForm.setData('batch_no', e.target.value)} /></div>
                    <div><label className="mb-1 block text-xs font-medium text-[#5B6474]">Qty *</label><Input type="number" value={editBatchForm.data.qty} onChange={(e) => editBatchForm.setData('qty', e.target.value)} /></div>
                    <div><label className="mb-1 block text-xs font-medium text-[#5B6474]">Kadaluarsa</label><Input type="date" value={editBatchForm.data.expires_at} onChange={(e) => editBatchForm.setData('expires_at', e.target.value)} /></div>
                </form>
            </Modal>

            <Modal show={modal === 'bbmProduct'} onClose={() => { setModal(null); setEditProduct(null); }} maxWidth="xl" title={editProduct ? `Edit Produk BBM - ${editProduct.name}` : 'Produk BBM Baru'}
                description="Harga jual dipakai untuk POS penjualan, harga beli untuk penerimaan stok."
                footer={<><SecondaryButton onClick={() => { setModal(null); setEditProduct(null); }}>Batal</SecondaryButton><PrimaryButton type="submit" form="bbm-product-form" loading={bbmProductForm.processing}>Simpan Produk</PrimaryButton></>}
            >
                <form id="bbm-product-form" onSubmit={submitBbmProduct} className="space-y-4 p-4 sm:p-6">
                    <FormErrors errors={bbmProductForm.errors} />
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div><label className="mb-1 block text-xs font-medium text-[#5B6474]">Kode *</label><Input value={bbmProductForm.data.code} onChange={(e) => bbmProductForm.setData('code', e.target.value)} placeholder="mis. SOLAR-B35" /></div>
                        <div><label className="mb-1 block text-xs font-medium text-[#5B6474]">Nama Produk *</label><Input value={bbmProductForm.data.name} onChange={(e) => bbmProductForm.setData('name', e.target.value)} placeholder="mis. Solar B35" /></div>
                        <div><label className="mb-1 block text-xs font-medium text-[#5B6474]">Harga Jual / Liter *</label><PriceInput value={bbmProductForm.data.price_per_liter} onChange={(e) => bbmProductForm.setData('price_per_liter', e.target.value)} className="block w-full" /></div>
                        <div><label className="mb-1 block text-xs font-medium text-[#5B6474]">Harga Beli / Liter</label><PriceInput value={bbmProductForm.data.cost_per_liter} onChange={(e) => bbmProductForm.setData('cost_per_liter', e.target.value)} className="block w-full" /></div>
                        {!editProduct && <div><label className="mb-1 block text-xs font-medium text-[#5B6474]">Stok Awal (Liter)</label><Input type="number" min="0" step="0.01" value={bbmProductForm.data.stock_liters} onChange={(e) => bbmProductForm.setData('stock_liters', e.target.value)} /></div>}
                        <div><label className="mb-1 block text-xs font-medium text-[#5B6474]">Stok Minimum (Liter)</label><Input type="number" min="0" step="0.01" value={bbmProductForm.data.min_stock} onChange={(e) => bbmProductForm.setData('min_stock', e.target.value)} /></div>
                    </div>
                </form>
            </Modal>

            <ConfirmModal
                show={Boolean(confirm)}
                title="Hapus data ini?"
                message={confirm ? `${confirm.label} akan dihapus. ${confirm.note ?? 'Tindakan tercatat di audit trail.'}` : ''}
                processing={busy}
                onClose={() => setConfirm(null)}
                onConfirm={() => {
                    if (!confirm) return;
                    setBusy(true);
                    router.delete(confirm.url, { preserveScroll: true, onFinish: () => { setBusy(false); setConfirm(null); } });
                }}
            />
        </AuthenticatedLayout>
    );
}

function setQuickMoveFormType(value: string, setMovementType: (v: 'masuk' | 'keluar') => void, form: any) {
    form.setData('type', value);
    setMovementType(value === 'masuk' ? 'masuk' : 'keluar');
}
