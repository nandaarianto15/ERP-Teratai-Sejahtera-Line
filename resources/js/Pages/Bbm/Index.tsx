import Badge, { type BadgeTone } from '@/Components/ui/Badge';
import Card from '@/Components/ui/Card';
import ConfirmModal from '@/Components/ui/ConfirmModal';
import FilterPanel, { FilterActionLabel, FilterField } from '@/Components/ui/FilterPanel';
import FormErrors from '@/Components/FormErrors';
import Modal from '@/Components/Modal';
import PageHeader from '@/Components/ui/PageHeader';
import PriceInput from '@/Components/PriceInput';
import PrimaryButton from '@/Components/PrimaryButton';
import SecondaryButton from '@/Components/SecondaryButton';
import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { formatDate, formatRupiah } from '@/lib/format';
import { type PageProps } from '@/types';
import { Head, router, useForm } from '@inertiajs/react';
import { Button, Input, Select as AntSelect, Table } from 'antd';
import {
    AlertTriangle,
    ArrowDownToLine,
    ArrowUpFromLine,
    Download,
    Fuel,
    Info,
    Pencil,
    Plus,
    Search,
    Trash2,
} from 'lucide-react';
import { FormEvent, useEffect, useState } from 'react';

const BBM_TONES: Record<string, BadgeTone> = { sale: 'success', purchase: 'info' };

const PAYMENT_STATUS_TONES: Record<string, BadgeTone> = {
    belum_ditagihkan: 'warning',
    menunggu_pembayaran: 'info',
    sebagian_dibayar: 'warning',
    lunas: 'success',
    jatuh_tempo: 'danger',
};

/** Tampilkan kuantitas tanpa desimal nol yang tidak perlu (5,00 -> 5; 1,50 -> 1,5). */
function formatQty(value: unknown, unit?: string): string {
    const n = Number(value ?? 0);
    const safe = Number.isFinite(n) ? n : 0;
    const formatted = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 }).format(safe);
    return unit ? `${formatted} ${unit}` : formatted;
}

export default function BbmIndex({
    bbm = { products: [], transactions: [], summary: {} },
    canManage = false,
    paymentStatuses = [],
    cashAccounts = [],
}: PageProps<{
    bbm?: {
        products: Array<Record<string, any>>;
        transactions: Array<Record<string, any>>;
        summary: Record<string, any>;
        filters?: Record<string, string>;
    };
    canManage?: boolean;
    paymentStatuses?: Array<{ code: string; label: string }>;
    cashAccounts?: Array<{ id: number; name: string; type: string; account_number?: string | null }>;
}>) {
    const [modal, setModal] = useState<null | 'bbmProduct'>(null);
    const [editProduct, setEditProduct] = useState<any>(null);
    const [statusTarget, setStatusTarget] = useState<any>(null);
    const [confirm, setConfirm] = useState<{ url: string; label: string; note?: string } | null>(null);
    const [busy, setBusy] = useState(false);
    const [bbmType, setBbmType] = useState<'sale' | 'purchase'>('sale');
    const [bbmFilter, setBbmFilter] = useState({
        from: String(bbm.filters?.from ?? ''),
        to: String(bbm.filters?.to ?? ''),
        period: String(bbm.filters?.period ?? ''),
        type: String(bbm.filters?.type ?? ''),
        product_id: String(bbm.filters?.product_id ?? ''),
    });
    const bbmFilterSignature = JSON.stringify(bbm.filters ?? {});
    useEffect(() => {
        setBbmFilter({
            from: String(bbm.filters?.from ?? ''),
            to: String(bbm.filters?.to ?? ''),
            period: String(bbm.filters?.period ?? ''),
            type: String(bbm.filters?.type ?? ''),
            product_id: String(bbm.filters?.product_id ?? ''),
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [bbmFilterSignature]);
    const bbmQueryString = new URLSearchParams(
        Object.entries(bbmFilter).filter(([, v]) => v) as [string, string][],
    ).toString();

    const bbmProductForm = useForm({
        code: '',
        name: '',
        unit: 'Liter',
        price_per_liter: '',
        cost_per_liter: '',
        stock_liters: '',
        min_stock: '',
        is_active: true,
    });
    const bbmTxForm = useForm({
        bbm_product_id: '',
        date: new Date().toISOString().slice(0, 10),
        qty_liters: '',
        price_per_liter: '',
        party_name: '',
        payment_method: 'cash',
        notes: '',
    });
    const statusForm = useForm({
        payment_status: 'menunggu_pembayaran',
        amount: '',
        cash_account_id: '',
        method: 'transfer',
        date: new Date().toISOString().slice(0, 10),
        notes: '',
    });

    const applyBbmFilter = () => {
        router.get(
            '/bbm',
            {
                ...(bbmFilter.from ? { from: bbmFilter.from } : {}),
                ...(bbmFilter.to ? { to: bbmFilter.to } : {}),
                ...(bbmFilter.period ? { period: bbmFilter.period } : {}),
                ...(bbmFilter.type ? { type: bbmFilter.type } : {}),
                ...(bbmFilter.product_id ? { product_id: bbmFilter.product_id } : {}),
            },
            { preserveState: true, preserveScroll: true },
        );
    };

    const applyBbmPeriod = (period: 'hari_ini' | 'sebulan' | 'setahun') => {
        const nextPeriod = bbmFilter.period === period ? '' : period;
        setBbmFilter({ ...bbmFilter, from: '', to: '', period: nextPeriod });
        router.get(
            '/bbm',
            {
                ...(nextPeriod ? { period: nextPeriod } : {}),
                ...(bbmFilter.type ? { type: bbmFilter.type } : {}),
                ...(bbmFilter.product_id ? { product_id: bbmFilter.product_id } : {}),
            },
            { preserveState: true, preserveScroll: true },
        );
    };

    const submitBbmProduct = (e: FormEvent) => {
        e.preventDefault();
        const opts = {
            preserveScroll: true,
            onSuccess: () => {
                setModal(null);
                setEditProduct(null);
                bbmProductForm.reset();
            },
        };
        if (editProduct) bbmProductForm.put(`/bbm/products/${editProduct.id}`, opts);
        else bbmProductForm.post('/bbm/products', opts);
    };

    const submitBbmTx = (e: FormEvent) => {
        e.preventDefault();
        const qty = Number(bbmTxForm.data.qty_liters || 0);
        if (!bbmTxForm.data.bbm_product_id) {
            bbmTxForm.setError('bbm_product_id', 'Pilih produk BBM terlebih dahulu.');
            return;
        }
        if (!Number.isFinite(qty) || qty <= 0) {
            bbmTxForm.setError('qty_liters', 'Volume harus lebih dari 0 liter.');
            return;
        }
        if (bbmType === 'sale' && selectedProduct && qty > availableStock + 0.000001) {
            bbmTxForm.setError(
                'qty_liters',
                `Stok ${selectedProduct.name} tidak mencukupi. Tersedia ${formatQty(availableStock)} L, diminta ${formatQty(qty)} L.`,
            );
            return;
        }
        if (bbmTxForm.data.price_per_liter === '' || Number(bbmTxForm.data.price_per_liter) < 0) {
            bbmTxForm.setError('price_per_liter', 'Harga per liter wajib diisi dan tidak boleh negatif.');
            return;
        }
        bbmTxForm.clearErrors();
        bbmTxForm.transform((data) => ({ ...data, type: bbmType }));
        bbmTxForm.post('/bbm/transactions', {
            preserveScroll: true,
            onSuccess: () => {
                bbmTxForm.reset('qty_liters', 'party_name', 'notes');
            },
        });
    };

    const openProduct = (product?: any) => {
        setEditProduct(product ?? null);
        bbmProductForm.setData(
            product
                ? {
                      code: product.code ?? '',
                      name: product.name ?? '',
                      unit: product.unit ?? 'Liter',
                      price_per_liter: String(product.price_per_liter ?? ''),
                      cost_per_liter: String(product.cost_per_liter ?? ''),
                      stock_liters: String(product.stock_liters ?? ''),
                      min_stock: String(product.min_stock ?? ''),
                      is_active: Boolean(product.is_active),
                  }
                : {
                      code: '',
                      name: '',
                      unit: 'Liter',
                      price_per_liter: '',
                      cost_per_liter: '',
                      stock_liters: '',
                      min_stock: '',
                      is_active: true,
                  },
        );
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
        bbmTxForm.clearErrors('bbm_product_id', 'qty_liters');
    };

    const switchBbmType = (nextType: 'sale' | 'purchase') => {
        setBbmType(nextType);
        const p = selectedProduct;
        bbmTxForm.setData(
            'price_per_liter',
            String(nextType === 'sale' ? (p?.price_per_liter ?? '') : (p?.cost_per_liter ?? '')),
        );
        bbmTxForm.clearErrors('qty_liters', 'price_per_liter');
    };

    const openStatusModal = (row: any) => {
        setStatusTarget(row);
        const paid = row.invoice_status === 'paid' || row.payment_status === 'lunas';
        const hasInvoice = Boolean(row.invoice_id);
        const defaultStatus = paid
            ? 'lunas'
            : !hasInvoice
              ? 'menunggu_pembayaran'
              : Number(row.invoice_paid_amount ?? 0) > 0
                ? 'sebagian_dibayar'
                : 'lunas';
        statusForm.clearErrors();
        statusForm.setData({
            payment_status: defaultStatus,
            amount: hasInvoice && row.invoice_remaining != null ? String(row.invoice_remaining) : '',
            cash_account_id: cashAccounts[0] ? String(cashAccounts[0].id) : '',
            method: 'transfer',
            date: new Date().toISOString().slice(0, 10),
            notes: '',
        });
    };

    const submitStatus = (e: FormEvent) => {
        e.preventDefault();
        if (!statusTarget) return;
        statusForm.transform((data) => ({
            ...data,
            amount: ['sebagian_dibayar', 'lunas'].includes(data.payment_status) ? data.amount : '',
        }));
        statusForm.post(`/bbm/transactions/${statusTarget.id}/status`, {
            preserveScroll: true,
            onSuccess: () => {
                setStatusTarget(null);
                statusForm.reset();
            },
        });
    };

    const selectedProduct = bbm.products.find((p) => String(p.id) === String(bbmTxForm.data.bbm_product_id));
    const availableStock = Number(selectedProduct?.stock_liters ?? 0);
    const qtyValue = Number(bbmTxForm.data.qty_liters || 0);
    const overStock =
        bbmType === 'sale' && Boolean(selectedProduct) && Number.isFinite(qtyValue) && qtyValue > availableStock + 0.000001;
    const quantityError = overStock
        ? `Volume melebihi stok tersedia (${formatQty(availableStock)} L).`
        : bbmTxForm.errors.qty_liters;
    const bbmTotal = qtyValue * Number(bbmTxForm.data.price_per_liter || 0);

    return (
        <AuthenticatedLayout>
            <Head title="BBM" />

            <PageHeader
                eyebrow="BBM & Energi"
                title="BBM"
                description="POS penjualan & pembelian BBM, stok liter per produk, harga jual/beli, serta riwayat dan ekspor laporan transaksi."
                metrics={[
                    {
                        label: 'Penjualan Bulan Ini',
                        value: formatRupiah(bbm.summary.sales_month ?? 0),
                        sub: `${formatQty(bbm.summary.sales_liters_month ?? 0)} liter terjual`,
                        tone: 'success',
                    },
                    {
                        label: 'Pembelian Bulan Ini',
                        value: formatRupiah(bbm.summary.purchase_month ?? 0),
                        sub: `${formatQty(bbm.summary.purchase_liters_month ?? 0)} liter masuk`,
                        tone: 'navy',
                    },
                    {
                        label: 'Stok BBM',
                        value: `${formatQty(bbm.summary.stock_liters ?? 0)} L`,
                        sub: `Nilai ${formatRupiah(bbm.summary.stock_value ?? 0)}`,
                        tone: 'neutral',
                    },
                    {
                        label: 'Stok Menipis',
                        value: bbm.summary.low_stock ?? 0,
                        sub: 'produk di bawah minimum',
                        tone: (bbm.summary.low_stock ?? 0) > 0 ? 'warning' : 'success',
                    },
                ]}
                actions={
                    canManage ? (
                        <PrimaryButton onClick={() => openProduct()} icon={<Plus size={15} />}>
                            Produk BBM
                        </PrimaryButton>
                    ) : undefined
                }
            />

            <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-12">
                <Card
                    title="POS BBM"
                    description="Pilih produk (atau klik kartu produk di samping), masukkan volume liter, lalu catat penjualan atau pembelian."
                    className="xl:order-2 xl:col-span-5"
                >
                    {canManage ? (
                        <form onSubmit={submitBbmTx} className="space-y-4">
                            <FormErrors errors={bbmTxForm.errors} />
                            <div className="grid grid-cols-2 gap-2 rounded-xl bg-[#F3F6FA] p-1">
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
                                            onClick={() => switchBbmType(opt.key)}
                                            className={`inline-flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold transition-colors ${active ? 'bg-white text-[#0F172A] shadow-sm ring-1 ring-[#E2E8F0]' : 'text-[#5B6B82] hover:text-[#0F172A]'}`}
                                        >
                                            <Icon size={14} /> {opt.label}
                                        </button>
                                    );
                                })}
                            </div>
                            <div>
                                <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Produk BBM *</label>
                                <AntSelect
                                    className="w-full"
                                    status={bbmTxForm.errors.bbm_product_id ? 'error' : undefined}
                                    value={bbmTxForm.data.bbm_product_id || undefined}
                                    onChange={selectBbmProduct}
                                    placeholder="Pilih produk"
                                    options={bbm.products
                                        .filter((p) => p.is_active)
                                        .map((p) => ({
                                            value: String(p.id),
                                            label: `${p.name} · stok ${formatQty(p.stock_liters)} L`,
                                        }))}
                                />
                                {bbmTxForm.errors.bbm_product_id && (
                                    <p className="mt-1 text-xs font-medium text-[#C0262D]">{bbmTxForm.errors.bbm_product_id}</p>
                                )}
                            </div>

                            {selectedProduct ? (
                                <div className="grid grid-cols-3 gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                                    <div className="min-w-0">
                                        <p className="font-mono text-[9.5px] uppercase tracking-[0.12em] text-[#5B6B82]">Stok Tersedia</p>
                                        <p
                                            className={`mt-0.5 truncate text-sm font-semibold tabular-nums ${
                                                availableStock <= Number(selectedProduct.min_stock) ? 'text-[#B45309]' : 'text-[#0F172A]'
                                            }`}
                                        >
                                            {formatQty(availableStock)} L
                                        </p>
                                    </div>
                                    <div className="min-w-0">
                                        <p className="font-mono text-[9.5px] uppercase tracking-[0.12em] text-[#5B6B82]">Harga Jual</p>
                                        <p className="mt-0.5 truncate font-mono text-sm font-semibold tabular-nums text-[#0F172A]">
                                            {formatRupiah(selectedProduct.price_per_liter)}
                                        </p>
                                    </div>
                                    <div className="min-w-0">
                                        <p className="font-mono text-[9.5px] uppercase tracking-[0.12em] text-[#5B6B82]">Harga Beli</p>
                                        <p className="mt-0.5 truncate font-mono text-sm font-semibold tabular-nums text-[#0F172A]">
                                            {formatRupiah(selectedProduct.cost_per_liter)}
                                        </p>
                                    </div>
                                </div>
                            ) : (
                                <div className="flex items-start gap-2 rounded-xl border border-dashed border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs text-[#5B6B82]">
                                    <Info size={14} className="mt-0.5 shrink-0" />
                                    Pilih produk terlebih dahulu untuk melihat stok tersedia dan batas volume.
                                </div>
                            )}

                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                <div>
                                    <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Tanggal *</label>
                                    <Input type="date" value={bbmTxForm.data.date} onChange={(e) => bbmTxForm.setData('date', e.target.value)} />
                                </div>
                                <div>
                                    <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Pembayaran</label>
                                    <AntSelect
                                        className="w-full"
                                        value={bbmTxForm.data.payment_method}
                                        onChange={(v) => bbmTxForm.setData('payment_method', v)}
                                        options={['cash', 'transfer', 'kredit'].map((v) => ({
                                            value: v,
                                            label: v === 'cash' ? 'Tunai' : v === 'transfer' ? 'Transfer' : 'Kredit',
                                        }))}
                                    />
                                </div>
                            </div>

                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                <div>
                                    <div className="mb-1 flex items-center justify-between gap-2">
                                        <label className="block text-xs font-medium text-[#5B6B82]">Volume (Liter) *</label>
                                        {bbmType === 'sale' && selectedProduct && availableStock > 0 && (
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    bbmTxForm.setData('qty_liters', String(availableStock));
                                                    bbmTxForm.clearErrors('qty_liters');
                                                }}
                                                className="text-[11px] font-semibold text-[#1D4E9E] hover:underline"
                                            >
                                                Isi maks. stok
                                            </button>
                                        )}
                                    </div>
                                    <Input
                                        type="number"
                                        min="0"
                                        max={bbmType === 'sale' && selectedProduct ? availableStock : undefined}
                                        step="0.01"
                                        status={quantityError ? 'error' : undefined}
                                        value={bbmTxForm.data.qty_liters}
                                        onChange={(e) => {
                                            bbmTxForm.setData('qty_liters', e.target.value);
                                            if (bbmTxForm.errors.qty_liters) bbmTxForm.clearErrors('qty_liters');
                                        }}
                                    />
                                    {quantityError ? (
                                        <p className="mt-1 flex items-start gap-1 text-xs font-medium text-[#1D4E9E]">
                                            <AlertTriangle size={12} className="mt-0.5 shrink-0" />
                                            {quantityError}
                                        </p>
                                    ) : bbmType === 'sale' && selectedProduct ? (
                                        <p className="mt-1 text-[11px] text-[#5B6B82]">
                                            Maksimal penjualan: {formatQty(availableStock)} L (sesuai stok produk).
                                        </p>
                                    ) : null}
                                </div>
                                <div>
                                    <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Harga / Liter *</label>
                                    <PriceInput
                                        value={bbmTxForm.data.price_per_liter}
                                        onChange={(e) => bbmTxForm.setData('price_per_liter', e.target.value)}
                                        className="block w-full"
                                    />
                                    {bbmTxForm.errors.price_per_liter && (
                                        <p className="mt-1 text-xs font-medium text-[#C0262D]">{bbmTxForm.errors.price_per_liter}</p>
                                    )}
                                </div>
                            </div>

                            <div>
                                <label className="mb-1 block text-xs font-medium text-[#5B6B82]">
                                    {bbmType === 'sale' ? 'Pembeli' : 'Supplier'}
                                </label>
                                <Input
                                    value={bbmTxForm.data.party_name}
                                    onChange={(e) => bbmTxForm.setData('party_name', e.target.value)}
                                    placeholder={bbmType === 'sale' ? 'Nama pembeli / kapal' : 'Nama supplier'}
                                />
                            </div>
                            <div>
                                <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Catatan</label>
                                <Input
                                    value={bbmTxForm.data.notes}
                                    onChange={(e) => bbmTxForm.setData('notes', e.target.value)}
                                    placeholder="Opsional"
                                />
                            </div>
                            <div className="flex items-center justify-between rounded-xl bg-[#F3F6FA] px-3 py-2.5">
                                <span className="text-xs font-medium text-[#5B6B82]">Total transaksi</span>
                                <span className="font-mono text-lg font-semibold tabular-nums text-[#0F172A]">{formatRupiah(bbmTotal)}</span>
                            </div>
                            <PrimaryButton
                                type="submit"
                                disabled={bbmTxForm.processing || overStock}
                                loading={bbmTxForm.processing}
                                icon={<Fuel size={15} />}
                                className="w-full sm:w-auto"
                            >
                                Catat {bbmType === 'sale' ? 'Penjualan' : 'Pembelian'}
                            </PrimaryButton>
                        </form>
                    ) : (
                        <p className="text-sm text-[#5B6B82]">Anda hanya dapat melihat laporan BBM.</p>
                    )}
                </Card>

                <Card
                    title="Produk & Harga BBM"
                    description="Klik kartu produk untuk memilihnya di POS. Kelola harga jual, harga beli, dan stok minimum."
                    className="xl:order-1 xl:col-span-7"
                    actions={
                        canManage ? (
                            <PrimaryButton onClick={() => openProduct()} icon={<Plus size={14} />}>
                                Produk BBM
                            </PrimaryButton>
                        ) : undefined
                    }
                >
                    {bbm.products.length === 0 ? (
                        <p className="text-sm text-[#5B6B82]">Belum ada produk BBM. Tambahkan produk terlebih dahulu.</p>
                    ) : (
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            {bbm.products.map((p) => {
                                const low = Number(p.stock_liters) <= Number(p.min_stock);
                                const selected = String(p.id) === String(bbmTxForm.data.bbm_product_id);
                                return (
                                    <div
                                        key={p.id}
                                        role={canManage && p.is_active ? 'button' : undefined}
                                        tabIndex={canManage && p.is_active ? 0 : undefined}
                                        onClick={() => {
                                            if (canManage && p.is_active) selectBbmProduct(String(p.id));
                                        }}
                                        onKeyDown={(e) => {
                                            if (canManage && p.is_active && (e.key === 'Enter' || e.key === ' ')) {
                                                e.preventDefault();
                                                selectBbmProduct(String(p.id));
                                            }
                                        }}
                                        className={`rounded-xl border p-3.5 transition-all ${
                                            selected
                                                ? 'border-[#1D4E9E] bg-[#EEF4FC]/40 shadow-sm ring-1 ring-[#1D4E9E]/20'
                                                : low
                                                  ? 'border-[#B45309]/40 bg-[#FEF7EC]'
                                                  : 'border-[#E2E8F0] bg-white'
                                        } ${canManage && p.is_active ? 'cursor-pointer hover:border-[#1D4E9E]/50 hover:shadow-sm' : ''}`}
                                    >
                                        <div className="flex items-start justify-between gap-2">
                                            <div className="min-w-0">
                                                <div className="flex flex-wrap items-center gap-1.5">
                                                    <p className="truncate text-sm font-semibold text-[#0F172A]">{p.name}</p>
                                                    {selected && <Badge tone="primary">Dipilih di POS</Badge>}
                                                    {!p.is_active && <Badge tone="neutral">Nonaktif</Badge>}
                                                </div>
                                                <p className="mt-0.5 font-mono text-[11px] text-[#5B6B82]">
                                                    {p.code} · {p.unit}
                                                </p>
                                            </div>
                                            {canManage && (
                                                <Button
                                                    size="small"
                                                    icon={<Pencil size={12} />}
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        openProduct(p);
                                                    }}
                                                />
                                            )}
                                        </div>
                                        <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                                            <div>
                                                <p className="text-[#5B6B82]">Harga jual</p>
                                                <p className="font-mono font-semibold tabular-nums text-[#0F172A]">
                                                    {formatRupiah(p.price_per_liter)}/L
                                                </p>
                                            </div>
                                            <div>
                                                <p className="text-[#5B6B82]">Harga beli</p>
                                                <p className="font-mono font-semibold tabular-nums text-[#0F172A]">
                                                    {formatRupiah(p.cost_per_liter)}/L
                                                </p>
                                            </div>
                                        </div>
                                        <div className="mt-3 flex items-end justify-between border-t border-[#E2E8F0] pt-3">
                                            <div>
                                                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#5B6B82]">Stok</p>
                                                <p
                                                    className={`font-mono text-lg font-semibold tabular-nums ${low ? 'text-[#B45309]' : 'text-[#0F172A]'}`}
                                                >
                                                    {formatQty(p.stock_liters)} L
                                                </p>
                                                <p className="text-[10.5px] text-[#5B6B82]">Min. {formatQty(p.min_stock)} L</p>
                                            </div>
                                            {low && <Badge tone="warning">Stok Menipis</Badge>}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </Card>
            </div>

                        <FilterPanel
                className="mt-5"
                title="Filter Transaksi BBM"
                hint="Saring riwayat penjualan/pembelian; ekspor CSV mengikuti filter aktif"
                activeCount={[bbmFilter.from, bbmFilter.to, bbmFilter.period, bbmFilter.type, bbmFilter.product_id].filter(Boolean).length}
                onReset={() => {
                    setBbmFilter({ from: '', to: '', period: '', type: '', product_id: '' });
                    router.get('/bbm', {}, { preserveState: true, preserveScroll: true });
                }}
                actions={
                    <a href={`/bbm/export${bbmQueryString ? `?${bbmQueryString}` : ''}`}>
                        <Button size="small" icon={<Download size={13} />}>Ekspor CSV</Button>
                    </a>
                }
            >
                <div className="grid grid-cols-1 items-end gap-3 md:grid-cols-2 xl:grid-cols-[minmax(0,auto)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,0.9fr)_minmax(0,1fr)_auto]">
                    <FilterField label="Periode cepat">
                        <div className="flex h-10 flex-wrap items-center gap-1.5">
                            {([
                                { key: 'hari_ini' as const, label: 'Hari Ini' },
                                { key: 'sebulan' as const, label: 'Sebulan' },
                                { key: 'setahun' as const, label: 'Setahun' },
                            ]).map((option) => (
                                <button
                                    key={option.key}
                                    type="button"
                                    onClick={() => applyBbmPeriod(option.key)}
                                    aria-pressed={bbmFilter.period === option.key}
                                    className={`inline-flex h-9 items-center rounded-lg border px-3 text-xs font-semibold transition-colors ${
                                        bbmFilter.period === option.key
                                            ? 'border-primary bg-primary text-white'
                                            : 'border-[#E2E8F0] bg-white text-[#5B6B82] hover:border-primary/40 hover:text-primary'
                                    }`}
                                >
                                    {option.label}
                                </button>
                            ))}
                        </div>
                    </FilterField>
                    <FilterField label="Dari tanggal">
                        <Input
                            type="date"
                            className="w-full"
                            value={bbmFilter.from}
                            onChange={(e) => setBbmFilter({ ...bbmFilter, from: e.target.value, period: '' })}
                        />
                    </FilterField>
                    <FilterField label="Sampai tanggal">
                        <Input
                            type="date"
                            className="w-full"
                            value={bbmFilter.to}
                            onChange={(e) => setBbmFilter({ ...bbmFilter, to: e.target.value, period: '' })}
                        />
                    </FilterField>
                    <FilterField label="Jenis transaksi">
                        <AntSelect
                            className="w-full"
                            value={bbmFilter.type || 'all'}
                            onChange={(v) => setBbmFilter({ ...bbmFilter, type: v === 'all' ? '' : v })}
                            options={[
                                { value: 'all', label: 'Semua' },
                                { value: 'sale', label: 'Penjualan' },
                                { value: 'purchase', label: 'Pembelian' },
                            ]}
                        />
                    </FilterField>
                    <FilterField label="Produk">
                        <AntSelect
                            className="w-full"
                            value={bbmFilter.product_id || 'all'}
                            onChange={(v) => setBbmFilter({ ...bbmFilter, product_id: v === 'all' ? '' : v })}
                            options={[
                                { value: 'all', label: 'Semua Produk' },
                                ...bbm.products.map((p) => ({ value: String(p.id), label: p.name })),
                            ]}
                        />
                    </FilterField>
                    <FilterField label={<FilterActionLabel />} className="xl:w-auto">
                        <Button type="primary" icon={<Search size={15} />} onClick={applyBbmFilter} className="h-10 w-full px-6 xl:w-auto">
                            Terapkan
                        </Button>
                    </FilterField>
                </div>
            </FilterPanel>

            <Card title="Riwayat & Laporan Transaksi BBM" description="Daftar transaksi penjualan dan pembelian sesuai filter aktif.">
                <div className="mb-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
                    <div className="rounded-lg border border-[#E2E8F0] px-3 py-2">
                        <p className="text-[11px] text-[#5B6B82]">Total Penjualan</p>
                        <p className="font-mono text-sm font-semibold tabular-nums text-[#15803D]">
                            {formatRupiah(bbm.summary.filter_sales_total ?? 0)}
                        </p>
                        <p className="text-[11px] text-[#5B6B82]">{formatQty(bbm.summary.filter_sales_liters ?? 0)} liter</p>
                    </div>
                    <div className="rounded-lg border border-[#E2E8F0] px-3 py-2">
                        <p className="text-[11px] text-[#5B6B82]">Total Pembelian</p>
                        <p className="font-mono text-sm font-semibold tabular-nums text-[#0B223D]">
                            {formatRupiah(bbm.summary.filter_purchase_total ?? 0)}
                        </p>
                        <p className="text-[11px] text-[#5B6B82]">{formatQty(bbm.summary.filter_purchase_liters ?? 0)} liter</p>
                    </div>
                    <div className="rounded-lg border border-[#E2E8F0] px-3 py-2">
                        <p className="text-[11px] text-[#5B6B82]">Margin Kotor</p>
                        <p className="font-mono text-sm font-semibold tabular-nums text-[#0F172A]">
                            {formatRupiah(
                                Number(bbm.summary.filter_sales_total ?? 0) - Number(bbm.summary.filter_purchase_total ?? 0),
                            )}
                        </p>
                        <p className="text-[11px] text-[#5B6B82]">Penjualan − pembelian</p>
                    </div>
                </div>
                <div className="overflow-x-auto">
                    <Table
                        columns={[
                            {
                                title: 'Tanggal',
                                dataIndex: 'date',
                                key: 'date',
                                render: (v: string) => <span className="whitespace-nowrap">{formatDate(v)}</span>,
                            },
                            {
                                title: 'Jenis',
                                dataIndex: 'type',
                                key: 'type',
                                render: (v: string) => (
                                    <Badge tone={BBM_TONES[v] ?? 'neutral'}>{v === 'sale' ? 'Penjualan' : 'Pembelian'}</Badge>
                                ),
                            },
                            {
                                title: 'Produk',
                                dataIndex: 'product_name',
                                key: 'product_name',
                                render: (v: string) => <span className="font-medium text-[#0F172A]">{v}</span>,
                            },
                            {
                                title: 'Volume',
                                dataIndex: 'qty_liters',
                                key: 'qty_liters',
                                align: 'right' as const,
                                render: (v: number) => <span className="font-mono tabular-nums">{formatQty(v)} L</span>,
                            },
                            {
                                title: 'Harga/L',
                                dataIndex: 'price_per_liter',
                                key: 'price_per_liter',
                                align: 'right' as const,
                                render: (v: number) => <span className="tabular-nums">{formatRupiah(v)}</span>,
                            },
                            {
                                title: 'Total',
                                dataIndex: 'total',
                                key: 'total',
                                align: 'right' as const,
                                render: (v: number) => <span className="font-semibold tabular-nums">{formatRupiah(v)}</span>,
                            },
                            {
                                title: 'Pihak',
                                dataIndex: 'party_name',
                                key: 'party_name',
                                render: (v: string) => <span className="text-[#5B6B82]">{v || '-'}</span>,
                            },
                            {
                                title: 'Bayar',
                                dataIndex: 'payment_method',
                                key: 'payment_method',
                                render: (v: string) => <span className="text-xs capitalize text-[#5B6B82]">{v || '-'}</span>,
                            },
                            {
                                title: 'Status Pembayaran',
                                key: 'payment_status',
                                render: (_: any, r: any) => (
                                    <div className="min-w-[150px] space-y-1">
                                        <Badge tone={PAYMENT_STATUS_TONES[r.payment_status] ?? 'neutral'}>
                                            {r.payment_status_label ?? r.payment_status ?? '-'}
                                        </Badge>
                                        {r.invoice_number && (
                                            <p className="text-[10.5px] leading-snug text-[#5B6B82]">
                                                Invoice: <span className="font-mono font-semibold text-[#0F172A]">{r.invoice_number}</span>
                                                {r.invoice_due_date ? ` · jatuh tempo ${formatDate(r.invoice_due_date)}` : ''}
                                            </p>
                                        )}
                                        {r.invoice_remaining != null && r.payment_status !== 'lunas' && (
                                            <p className="text-[10.5px] text-[#5B6B82]">
                                                Sisa: <span className="font-mono font-semibold text-[#0F172A]">{formatRupiah(r.invoice_remaining)}</span>
                                            </p>
                                        )}
                                        {r.payment_status === 'lunas' && r.paid_at && (
                                            <p className="text-[10.5px] text-[#15803D]">Lunas {formatDate(r.paid_at)}</p>
                                        )}
                                    </div>
                                ),
                            },
                            ...(canManage
                                ? [
                                      {
                                          title: 'Aksi',
                                          key: 'actions',
                                          align: 'right' as const,
                                          render: (_: any, r: any) => (
                                              <div className="flex flex-wrap items-center justify-end gap-1.5">
                                                  {r.type === 'sale' && r.invoice_status !== 'paid' && (
                                                      <Button size="small" type="primary" onClick={() => openStatusModal(r)}>
                                                          Update Status
                                                      </Button>
                                                  )}
                                                  <Button
                                                      size="small"
                                                      danger
                                                      icon={<Trash2 size={12} />}
                                                      onClick={() =>
                                                          setConfirm({
                                                              url: `/bbm/transactions/${r.id}`,
                                                              label: `${r.type === 'sale' ? 'penjualan' : 'pembelian'} BBM ${r.product_name} ${formatQty(r.qty_liters)} L`,
                                                          })
                                                      }
                                                  />
                                              </div>
                                          ),
                                      },
                                  ]
                                : []),
                        ]}
                        dataSource={bbm.transactions}
                        rowKey="id"
                        pagination={bbm.transactions.length > 10 ? { pageSize: 10, showSizeChanger: false } : false}
                        scroll={{ x: 1120 }}
                        size="small"
                        locale={{ emptyText: 'Belum ada transaksi BBM.' }}
                    />
                </div>
            </Card>

            <Modal
                show={modal === 'bbmProduct'}
                onClose={() => {
                    setModal(null);
                    setEditProduct(null);
                }}
                maxWidth="xl"
                title={editProduct ? `Edit Produk BBM - ${editProduct.name}` : 'Produk BBM Baru'}
                description="Harga jual dipakai untuk POS penjualan, harga beli untuk penerimaan stok."
                footer={
                    <>
                        <SecondaryButton
                            onClick={() => {
                                setModal(null);
                                setEditProduct(null);
                            }}
                        >
                            Batal
                        </SecondaryButton>
                        <PrimaryButton type="submit" form="bbm-product-form" loading={bbmProductForm.processing}>
                            Simpan Produk
                        </PrimaryButton>
                    </>
                }
            >
                <form id="bbm-product-form" onSubmit={submitBbmProduct} className="space-y-4 p-4 sm:p-6">
                    <FormErrors errors={bbmProductForm.errors} />
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Kode *</label>
                            <Input
                                value={bbmProductForm.data.code}
                                onChange={(e) => bbmProductForm.setData('code', e.target.value)}
                                placeholder="mis. SOLAR-B35"
                            />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Nama Produk *</label>
                            <Input
                                value={bbmProductForm.data.name}
                                onChange={(e) => bbmProductForm.setData('name', e.target.value)}
                                placeholder="mis. Solar B35"
                            />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Harga Jual / Liter *</label>
                            <PriceInput
                                value={bbmProductForm.data.price_per_liter}
                                onChange={(e) => bbmProductForm.setData('price_per_liter', e.target.value)}
                                className="block w-full"
                            />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Harga Beli / Liter</label>
                            <PriceInput
                                value={bbmProductForm.data.cost_per_liter}
                                onChange={(e) => bbmProductForm.setData('cost_per_liter', e.target.value)}
                                className="block w-full"
                            />
                        </div>
                        {!editProduct && (
                            <div>
                                <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Stok Awal (Liter)</label>
                                <Input
                                    type="number"
                                    min="0"
                                    step="0.01"
                                    value={bbmProductForm.data.stock_liters}
                                    onChange={(e) => bbmProductForm.setData('stock_liters', e.target.value)}
                                />
                            </div>
                        )}
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Stok Minimum (Liter)</label>
                            <Input
                                type="number"
                                min="0"
                                step="0.01"
                                value={bbmProductForm.data.min_stock}
                                onChange={(e) => bbmProductForm.setData('min_stock', e.target.value)}
                            />
                        </div>
                    </div>
                </form>
            </Modal>

            <Modal
                show={Boolean(statusTarget)}
                onClose={() => setStatusTarget(null)}
                maxWidth="lg"
                title="Perbarui Status Pembayaran BBM"
                description="Status terhubung dengan invoice yang diterbitkan. Pelunasan/pembayaran sebagian otomatis dicatat ke invoice & jurnal."
                footer={
                    <>
                        <SecondaryButton onClick={() => setStatusTarget(null)}>Batal</SecondaryButton>
                        <PrimaryButton type="submit" form="bbm-status-form" loading={statusForm.processing}>
                            Simpan Status
                        </PrimaryButton>
                    </>
                }
            >
                {statusTarget && (
                    <form id="bbm-status-form" onSubmit={submitStatus} className="space-y-4 p-4 sm:p-6">
                        <FormErrors errors={statusForm.errors} />
                        <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="font-semibold text-[#0F172A]">
                                    {statusTarget.product_name} · {formatQty(statusTarget.qty_liters)} L
                                </span>
                                <span className="font-mono font-semibold text-[#0F172A]">{formatRupiah(statusTarget.total)}</span>
                            </div>
                            <p className="mt-1 text-[#5B6B82]">
                                {formatDate(statusTarget.date)} · {statusTarget.party_name || 'Tanpa nama pembeli'}
                            </p>
                            {statusTarget.invoice_id && (
                                <div className="mt-2 border-t border-[#E2E8F0] pt-2 text-[11px] text-[#5B6B82]">
                                    Invoice <span className="font-mono font-semibold text-[#0F172A]">{statusTarget.invoice_number}</span>
                                    {' · '}status invoice: <span className="font-semibold capitalize text-[#0F172A]">{statusTarget.invoice_status}</span>
                                    {statusTarget.invoice_due_date ? ` · jatuh tempo ${formatDate(statusTarget.invoice_due_date)}` : ''}
                                    {statusTarget.invoice_remaining != null && ` · sisa ${formatRupiah(statusTarget.invoice_remaining)}`}
                                </div>
                            )}
                        </div>

                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Status Pembayaran *</label>
                            <AntSelect
                                className="w-full"
                                value={statusForm.data.payment_status}
                                onChange={(value) => {
                                    statusForm.setData({
                                        ...statusForm.data,
                                        payment_status: value,
                                        amount:
                                            value === 'lunas' && statusTarget.invoice_remaining != null
                                                ? String(statusTarget.invoice_remaining)
                                                : value === 'sebagian_dibayar'
                                                  ? ''
                                                  : statusForm.data.amount,
                                    });
                                }}
                                options={
                                    !statusTarget.invoice_id
                                        ? [{ value: 'menunggu_pembayaran', label: 'Terbitkan Invoice / Menunggu Pembayaran' }]
                                        : [
                                              ...(Number(statusTarget.invoice_paid_amount ?? 0) <= 0
                                                  ? [{ value: 'menunggu_pembayaran', label: 'Menunggu Pembayaran' }]
                                                  : []),
                                              { value: 'sebagian_dibayar', label: 'Dibayar Sebagian' },
                                              { value: 'lunas', label: 'Lunas (Pelunasan)' },
                                              { value: 'jatuh_tempo', label: 'Jatuh Tempo' },
                                          ]
                                }
                            />
                            {!statusTarget.invoice_id && statusForm.data.payment_status === 'menunggu_pembayaran' && (
                                <p className="mt-1.5 text-[11px] text-[#5B6B82]">
                                    Invoice akan dibuat otomatis untuk pembeli ini dan ditautkan ke transaksi BBM.
                                </p>
                            )}
                        </div>

                        {['sebagian_dibayar', 'lunas'].includes(statusForm.data.payment_status) && (
                            <>
                                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                    <div>
                                        <label className="mb-1 block text-xs font-medium text-[#5B6B82]">
                                            {statusForm.data.payment_status === 'lunas' ? 'Nominal Pelunasan *' : 'Nominal Pembayaran *'}
                                        </label>
                                        <Input
                                            type="number"
                                            min="0"
                                            step="0.01"
                                            status={statusForm.errors.amount ? 'error' : undefined}
                                            value={statusForm.data.amount}
                                            onChange={(e) => statusForm.setData('amount', e.target.value)}
                                        />
                                        {statusForm.data.payment_status === 'sebagian_dibayar' && (
                                            <p className="mt-1 text-[11px] text-[#5B6B82]">Harus lebih kecil dari sisa tagihan.</p>
                                        )}
                                    </div>
                                    <div>
                                        <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Tanggal Bayar *</label>
                                        <Input
                                            type="date"
                                            value={statusForm.data.date}
                                            onChange={(e) => statusForm.setData('date', e.target.value)}
                                        />
                                    </div>
                                    <div>
                                        <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Metode Pembayaran</label>
                                        <AntSelect
                                            className="w-full"
                                            value={statusForm.data.method}
                                            onChange={(value) => statusForm.setData('method', value)}
                                            options={[
                                                { value: 'transfer', label: 'Transfer' },
                                                { value: 'cash', label: 'Tunai' },
                                                { value: 'giro', label: 'Giro' },
                                            ]}
                                        />
                                    </div>
                                    <div>
                                        <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Rekening Kas / Bank *</label>
                                        <AntSelect
                                            className="w-full"
                                            value={statusForm.data.cash_account_id || undefined}
                                            onChange={(value) => statusForm.setData('cash_account_id', value)}
                                            placeholder="Pilih rekening"
                                            options={cashAccounts.map((cash) => ({
                                                value: String(cash.id),
                                                label: `${cash.name}${cash.account_number ? ` · ${cash.account_number}` : ''}`,
                                            }))}
                                        />
                                    </div>
                                </div>
                                <div>
                                    <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Catatan Pembayaran</label>
                                    <Input
                                        value={statusForm.data.notes}
                                        onChange={(e) => statusForm.setData('notes', e.target.value)}
                                        placeholder="Opsional"
                                    />
                                </div>
                            </>
                        )}

                        {statusForm.data.payment_status === 'jatuh_tempo' && (
                            <p className="rounded-lg border border-[#1D4E9E]/20 bg-[#1D4E9E]/5 p-3 text-xs text-[#1D4E9E]">
                                Status akan ditandai Jatuh Tempo. Invoice tetap belum lunas sampai pembayaran dicatat.
                            </p>
                        )}
                    </form>
                )}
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
                    router.delete(confirm.url, {
                        preserveScroll: true,
                        onFinish: () => {
                            setBusy(false);
                            setConfirm(null);
                        },
                    });
                }}
            />
        </AuthenticatedLayout>
    );
}
