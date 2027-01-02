import Badge, { type BadgeTone } from '@/Components/ui/Badge';
import Card from '@/Components/ui/Card';
import FilterPanel, { FilterField } from '@/Components/ui/FilterPanel';
import ConfirmModal from '@/Components/ui/ConfirmModal';
import Modal from '@/Components/Modal';
import FormErrors from '@/Components/FormErrors';
import NumericInput from '@/Components/NumericInput';
import PageHeader from '@/Components/ui/PageHeader';
import StatCard from '@/Components/ui/StatCard';
import PayrollPayModal, { type PayrollPayEntry } from '@/Components/PayrollPayModal';
import PriceInput from '@/Components/PriceInput';
import PrimaryButton from '@/Components/PrimaryButton';
import SecondaryButton from '@/Components/SecondaryButton';
import TabNav from '@/Components/ui/TabNav';
import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { classNames, formatDate, formatDateTime, formatNumber, formatRupiah } from '@/lib/format';
import { type PageProps } from '@/types';
import { Head, router, useForm } from '@inertiajs/react';
import {
    Table, Tag, Button, Input, Select, Row, Col, Skeleton, Divider, Tooltip,
    DatePicker, Switch, Form, InputNumber, Checkbox, Dropdown,
} from 'antd';
import type { MenuProps } from 'antd';
import {
    BookOpen, Boxes, Coins, FileText, Landmark, MoreHorizontal, Pencil, Plus, Printer, Receipt, Search,
    TrendingDown, TrendingUp, Trash2, Users, Wallet, Calculator,
} from 'lucide-react';
import { FormEvent, useEffect, useMemo, useState } from 'react';

const TABS = [
    { key: 'invoice', label: 'Invoice', icon: FileText },
    { key: 'piutang', label: 'Piutang (AR)', icon: Wallet },
    { key: 'hutang', label: 'Hutang (AP)', icon: Receipt },
    { key: 'po', label: 'PO', icon: Boxes },
    { key: 'jadwal', label: 'Jadwal Bayar', icon: Calculator },
    { key: 'kas', label: 'Kas & Bank', icon: Landmark },
    { key: 'jurnal', label: 'Jurnal', icon: BookOpen },
    { key: 'bb', label: 'Buku Besar', icon: BookOpen },
    { key: 'lr', label: 'Laba Rugi', icon: TrendingUp },
    { key: 'neraca', label: 'Neraca', icon: Boxes },
    { key: 'pl', label: 'Project P&L', icon: TrendingDown },
    { key: 'pajak', label: 'Pajak', icon: Calculator },
    { key: 'payroll', label: 'Payroll', icon: Users },
    { key: 'aset', label: 'Aset', icon: Boxes },
    { key: 'akun', label: 'Akun', icon: BookOpen },
    { key: 'rab', label: 'RAB', icon: Calculator },
    { key: 'tutup_buku', label: 'Tutup Buku', icon: BookOpen },
];

// Tab dikelompokkan agar tidak menumpuk dalam satu baris.
const TAB_CLUSTERS: Array<{ key: string; label: string; desc: string; icon: any; tabs: string[] }> = [
    { key: 'penjualan', label: 'Penjualan & Piutang', desc: 'Invoice, piutang, jadwal bayar', icon: FileText, tabs: ['invoice', 'piutang', 'jadwal'] },
    { key: 'pembelian', label: 'Pembelian & Hutang', desc: 'Tagihan hutang & purchase order', icon: Receipt, tabs: ['hutang', 'po'] },
    { key: 'akuntansi', label: 'Kas & Akuntansi', desc: 'Kas, jurnal, laporan, akun', icon: BookOpen, tabs: ['kas', 'jurnal', 'bb', 'lr', 'neraca', 'pl', 'akun', 'rab', 'tutup_buku'] },
    { key: 'pajak', label: 'Pajak, Payroll & Aset', desc: 'Pajak, payroll, aset tetap', icon: Calculator, tabs: ['pajak', 'payroll', 'aset'] },
];

const STATUS_TONES: Record<string, BadgeTone> = {
    paid: 'success', lunas: 'success', partial: 'warning', unpaid: 'danger',
    draft: 'neutral', menunggu: 'warning', telat: 'danger', posted: 'success',
    tercatat: 'info', setor: 'success',
};

const STATUS_LABELS: Record<string, string> = {
    paid: 'Lunas',
    lunas: 'Lunas',
    partial: 'Dibayar Sebagian',
    unpaid: 'Belum Dibayar',
    draft: 'Draf',
    menunggu: 'Menunggu',
    telat: 'Terlambat',
    posted: 'Terposting',
    tercatat: 'Tercatat',
    setor: 'Disetor',
};

function statusLabel(status: string): string {
    return STATUS_LABELS[status] ?? status;
}

const RECEIVABLE_CATEGORIES = [
    { key: 'keagenan', label: 'Piutang Keagenan', short: 'Keagenan', tone: 'info' as BadgeTone },
    { key: 'supplier', label: 'Piutang Supplier', short: 'Supplier', tone: 'warning' as BadgeTone },
] as const;

const RECEIVABLE_CATEGORY_LABELS: Record<string, string> = {
    keagenan: 'Piutang Keagenan',
    supplier: 'Piutang Supplier',
};

const RECEIVABLE_CATEGORY_SHORT: Record<string, string> = {
    keagenan: 'Keagenan',
    supplier: 'Supplier',
};

const RECEIVABLE_CATEGORY_TONES: Record<string, BadgeTone> = {
    keagenan: 'info',
    supplier: 'warning',
};

type ReceivableAging = { jatuh_tempo: number; lebih_30: number; lebih_60: number; lebih_90: number };

type ReceivableSummary = {
    total: number;
    count: number;
    overdue_count: number;
    overdue_total: number;
    aging: ReceivableAging;
};

type ReceivableCategoryKey = 'keagenan' | 'supplier';
type PiutangCategoryFilter = 'all' | ReceivableCategoryKey;

function receivableCategoryOf(value: unknown): ReceivableCategoryKey {
    return value === 'keagenan' ? 'keagenan' : 'supplier';
}

const ACCOUNT_TYPE_LABELS: Record<string, string> = {
    asset: 'Aset',
    liability: 'Kewajiban',
    equity: 'Ekuitas',
    revenue: 'Pendapatan',
    expense: 'Beban',
};

type AccountTreeNode = { account: any; children: AccountTreeNode[] };

/**
 * Susun Bagan Akun menjadi pohon langsung dari nomor akun:
 * angka awal (1, 2, 3, ...) menjadi akar, lalu akun disusun bertingkat
 * berdasarkan awalan nomornya (mis. 2101 menjadi anak 2100, 1399 anak 1300).
 */
function buildAccountTreeRows(rows: any[]) {
    const nodes = new Map<string, AccountTreeNode>();
    rows.forEach((account) => {
        const code = String(account.code ?? '');
        if (code) nodes.set(code, { account, children: [] });
    });

    const roots: AccountTreeNode[] = [];
    nodes.forEach((node, code) => {
        const band = code.length >= 4 ? `${code.slice(0, 2)}00` : '';
        const parent = band && band !== code ? nodes.get(band) : undefined;
        if (parent) parent.children.push(node);
        else roots.push(node);
    });

    const sortNodes = (list: AccountTreeNode[]) => {
        list.sort((a, b) => String(a.account.code).localeCompare(String(b.account.code)));
        list.forEach((n) => sortNodes(n.children));
    };
    sortNodes(roots);

    const byGroup = new Map<string, AccountTreeNode[]>();
    roots.forEach((node) => {
        const digit = String(node.account.code ?? '').charAt(0) || '9';
        if (!byGroup.has(digit)) byGroup.set(digit, []);
        byGroup.get(digit)!.push(node);
    });

    const out: any[] = [];
    const countNodes = (items: AccountTreeNode[]): number =>
        items.reduce((sum, item) => sum + 1 + countNodes(item.children), 0);
    const flatten = (list: AccountTreeNode[], indent: string) => {
        list.forEach((node, idx) => {
            const isLast = idx === list.length - 1;
            out.push({
                kind: 'account',
                key: `acc-${node.account.id ?? node.account.code}`,
                account: node.account,
                prefix: `${indent}${isLast ? '└─ ' : '├─ '}`,
            });
            if (node.children.length > 0) {
                flatten(node.children, `${indent}${isLast ? '   ' : '│  '}`);
            }
        });
    };

    Array.from(byGroup.keys()).sort().forEach((digit) => {
        const list = byGroup.get(digit)!;
        out.push({
            kind: 'group',
            key: `group-${digit}`,
            groupCode: digit,
            count: countNodes(list),
        });
        flatten(list, '');
    });

    return out;
}

type RowAction = {
    key: string;
    label: string;
    href?: string;
    onClick?: () => void;
    danger?: boolean;
};

function RowActionMenu({ items, iconOnly = false }: { items: RowAction[]; iconOnly?: boolean }) {
    const menu: MenuProps['items'] = items.map((item) => ({
        key: item.key,
        danger: item.danger,
        label: item.href ? (
            <a href={item.href} target="_blank" rel="noreferrer">
                {item.label}
            </a>
        ) : (
            item.label
        ),
        onClick: item.onClick,
    }));

    return (
        <Dropdown menu={{ items: menu }} trigger={['click']} placement="bottomRight">
            <Button size="small" icon={<MoreHorizontal size={14} />} aria-label="Aksi lainnya">
                {iconOnly ? null : 'Kelola'}
            </Button>
        </Dropdown>
    );
}
// ===== Form Invoice (dipakai bersama modal Buat & Edit Invoice) =====

type InvoiceCustomer = { id: string; name: string };

type InvoiceItemRow = { description: string; qty: string; price: string; kind: string };

type InvoiceFormData = {
    customer_id: string;
    voyage_id: string;
    issue_date: string;
    due_date: string;
    pph_type: string;
    pph23: boolean;
    pph_rate: string;
    ppn_rate: string;
    dp_applied: string;
    retention_pct: string;
    nsfp: string;
    tax_invoice_no: string;
    tax_invoice_date: string;
    invoice_kind: string;
    receivable_category: string;
    notes: string;
    items: InvoiceItemRow[];
};

// Kode pph_type sama dengan FinanceController::PPH_RATES. rate = fraksi (0.02 = 2%).
const PPH_OPTIONS: Array<{ value: string; label: string; rate: string }> = [
    { value: 'none', label: 'Tanpa Potongan PPh', rate: '0' },
    { value: 'pph23_2', label: 'PPh 23 - Jasa (2%)', rate: '0.02' },
    { value: 'pph23_12', label: 'PPh 23 - Charter/Sewa (1,2%)', rate: '0.012' },
    { value: 'pph23_05', label: 'PPh 23 - 0,5%', rate: '0.005' },
    { value: 'pph4_2_25', label: 'PPh 4(2) Final - Jasa Konstruksi (2,5%)', rate: '0.025' },
    { value: 'pph4_2_10', label: 'PPh 4(2) Final - Sewa (10%)', rate: '0.1' },
];

const PPH_RATE_OPTIONS: Array<{ value: string; label: string }> = [
    { value: '0', label: '0% - Tanpa Potongan' },
    { value: '0.005', label: '0,5%' },
    { value: '0.012', label: '1,2% (charter/sewa)' },
    { value: '0.02', label: '2% (jasa)' },
    { value: '0.025', label: '2,5% (PPh 4(2) final konstruksi)' },
    { value: '0.1', label: '10% (PPh 4(2) final sewa)' },
];

function pphOptionForRate(rate: string) {
    return PPH_OPTIONS.find((o) => Number(o.rate) === Number(rate)) ?? PPH_OPTIONS[0];
}

/** Prefill PPh dari baris invoice (termasuk data lama tanpa pph_type). */
function resolveInvoicePph(row: any): { pph_type: string; pph_rate: string; pph23: boolean } {
    const rawType = String(row?.pph_type ?? '');
    if (PPH_OPTIONS.some((o) => o.value === rawType)) {
        const opt = PPH_OPTIONS.find((o) => o.value === rawType)!;
        return { pph_type: opt.value, pph_rate: opt.rate, pph23: opt.value !== 'none' && Number(opt.rate) > 0 };
    }
    const amount = Number(row?.pph23_amount ?? 0);
    if (amount > 0) {
        const stored = Number(row?.pph_rate ?? 0);
        // Invoice lama dari jalur voyage menyimpan pph_rate sebagai fraksi (0.012); data finance memakai persen (2, 1.2).
        const pct = stored > 0 && stored < 0.1 ? stored * 100 : stored;
        const matched = PPH_OPTIONS.find((o) => o.value !== 'none' && Math.abs(Number(o.rate) * 100 - pct) < 0.01)
            ?? PPH_OPTIONS.find((o) => o.value === 'pph23_2')!;
        return { pph_type: matched.value, pph_rate: matched.rate, pph23: true };
    }
    return { pph_type: 'none', pph_rate: '0', pph23: false };
}

/** Combobox customer: bisa dicari, atau tambah customer baru langsung dari dropdown. */
function InvoiceCustomerSelect({
    value, customers, onChange, onCreated,
}: {
    value: string;
    customers: InvoiceCustomer[];
    onChange: (value: string) => void;
    onCreated: (customer: InvoiceCustomer) => void;
}) {
    const [search, setSearch] = useState('');
    const [creating, setCreating] = useState(false);
    const [error, setError] = useState('');
    const trimmed = search.trim();
    const exists = trimmed.length > 0 && customers.some((c) => c.name.trim().toLowerCase() === trimmed.toLowerCase());

    const createCustomer = async () => {
        if (!trimmed || creating) return;
        setCreating(true);
        setError('');
        try {
            const meta = document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') ?? '';
            const xsrfRow = document.cookie.split('; ').find((row) => row.startsWith('XSRF-TOKEN='));
            const xsrf = xsrfRow ? decodeURIComponent(xsrfRow.split('=').slice(1).join('=')) : '';
            const response = await fetch('/keuangan/customer', {
                method: 'POST',
                credentials: 'same-origin',
                headers: {
                    'Content-Type': 'application/json',
                    Accept: 'application/json',
                    'X-Requested-With': 'XMLHttpRequest',
                    ...(meta ? { 'X-CSRF-TOKEN': meta } : {}),
                    ...(xsrf ? { 'X-XSRF-TOKEN': xsrf } : {}),
                },
                body: JSON.stringify({ name: trimmed }),
            });
            const payload = await response.json().catch(() => ({}));
            if (!response.ok) {
                const firstError = payload?.errors ? Object.values(payload.errors).flat()[0] : null;
                setError(String(firstError ?? payload?.message ?? 'Gagal menambah customer.'));
                return;
            }
            const created: InvoiceCustomer = { id: String(payload.id), name: String(payload.name ?? trimmed) };
            onCreated(created);
            onChange(created.id);
            setSearch('');
        } catch {
            setError('Gagal menambah customer. Periksa koneksi lalu coba lagi.');
        } finally {
            setCreating(false);
        }
    };

    return (
        <div>
            <Select
                className="mt-1 w-full"
                value={value || undefined}
                onChange={(v) => onChange(v ?? '')}
                placeholder="Cari atau ketik nama customer"
                allowClear
                showSearch={{
                    searchValue: search,
                    onSearch: setSearch,
                    optionFilterProp: 'label',
                    filterOption: (input, option) => String(option?.label ?? '').toLowerCase().includes(input.toLowerCase()),
                }}
                onSelect={() => setSearch('')}
                onClear={() => setSearch('')}
                options={customers.map((c) => ({ value: String(c.id), label: c.name }))}
                notFoundContent={trimmed ? null : 'Belum ada customer'}
                popupRender={(menu) => (
                    <>
                        {menu}
                        {trimmed.length > 0 && !exists && (
                            <div className="border-t border-[#E2E8F0] p-1">
                                <button
                                    type="button"
                                    disabled={creating}
                                    onMouseDown={(e) => e.preventDefault()}
                                    onClick={createCustomer}
                                    className="flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-left text-xs font-medium text-[#1D4E9E] hover:bg-[#EEF4FC] disabled:opacity-60"
                                >
                                    <Plus size={13} /> {creating ? `Menambah customer '${trimmed}'...` : `Tambah customer '${trimmed}'`}
                                </button>
                            </div>
                        )}
                        {error && <p className="px-2 pb-1.5 text-[11px] leading-snug text-[#B91C1C]">{error}</p>}
                    </>
                )}
            />
            <p className="mt-1 text-[11px] leading-snug text-[#8796AA]">Ketik untuk mencari. Bila belum ada, pilih "Tambah customer" di daftar.</p>
        </div>
    );
}

function InvoiceFormFields({
    data, setData, customers, voyagesList, serviceCatalog, onCustomerCreated,
}: {
    data: InvoiceFormData;
    setData: (key: any, value: any) => void;
    customers: InvoiceCustomer[];
    voyagesList: any[];
    serviceCatalog: any[];
    onCustomerCreated: (customer: InvoiceCustomer) => void;
}) {
    const items = data.items ?? [];
    const setItems = (next: InvoiceItemRow[]) => setData('items', next);
    const updateItem = (idx: number, patch: Partial<InvoiceItemRow>) => {
        setItems(items.map((p, i) => (i === idx ? { ...p, ...patch } : p)));
    };
    const removeItem = (idx: number) => setItems(items.filter((_, i) => i !== idx));
    const addItem = () => setItems([...items, { description: '', qty: '1', price: '', kind: 'jasa' }]);

    const handlePphTypeChange = (value: string) => {
        const opt = PPH_OPTIONS.find((o) => o.value === value) ?? PPH_OPTIONS[0];
        setData('pph_type', opt.value);
        setData('pph_rate', opt.rate);
        setData('pph23', opt.value !== 'none' && Number(opt.rate) > 0);
    };

    const handlePphRateChange = (value: string) => {
        const rate = value || '0';
        const opt = pphOptionForRate(rate);
        setData('pph_rate', rate);
        setData('pph_type', opt.value);
        setData('pph23', Number(rate) > 0);
    };

    const catalogOptions = (serviceCatalog ?? [])
        .filter((s: any) => s.kind === 'pendapatan')
        .map((s: any) => ({ value: String(s.name), label: String(s.name) }));

    return (
        <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                    <label className="text-xs font-medium text-[#5B6B82]">Customer *</label>
                    <InvoiceCustomerSelect
                        value={data.customer_id}
                        customers={customers}
                        onChange={(v) => setData('customer_id', v)}
                        onCreated={onCustomerCreated}
                    />
                </div>
                <div>
                    <label className="text-xs font-medium text-[#5B6B82]">Tertaut Voyage (Project P&L)</label>
                    <Select className="mt-1 w-full" value={data.voyage_id || undefined} onChange={(v) => setData('voyage_id', v ?? '')} placeholder="Tanpa voyage" allowClear showSearch optionFilterProp="label"
                        options={(voyagesList ?? []).map((v: any) => ({ value: String(v.id), label: `${v.voyage_code} (${v.origin} → ${v.destination})` }))}
                    />
                </div>
                <div>
                    <label className="text-xs font-medium text-[#5B6B82]">Tanggal *</label>
                    <Input type="date" className="mt-1 w-full" value={data.issue_date} onChange={(e) => setData('issue_date', e.target.value)} />
                </div>
                <div>
                    <label className="text-xs font-medium text-[#5B6B82]">Jatuh Tempo</label>
                    <Input type="date" className="mt-1 w-full" value={data.due_date} onChange={(e) => setData('due_date', e.target.value)} />
                </div>
                <div className="sm:col-span-2">
                    <label className="text-xs font-medium text-[#5B6B82]">Kategori Piutang</label>
                    <Select
                        className="mt-1 w-full"
                        value={data.receivable_category || 'auto'}
                        onChange={(v) => setData('receivable_category', v === 'auto' ? '' : v)}
                        options={[
                            { value: 'auto', label: 'Otomatis (sesuai voyage / customer)' },
                            { value: 'keagenan', label: 'Piutang Keagenan' },
                            { value: 'supplier', label: 'Piutang Supplier' },
                        ]}
                    />
                    <p className="mt-1 text-[11px] leading-snug text-[#8796AA]">Piutang Keagenan untuk tagihan jasa keagenan, Piutang Supplier untuk tagihan non-keagenan. Mode otomatis: voyage berjenis keagenan atau customer bercatatan pelayaran/keagenan masuk Keagenan, sisanya Supplier.</p>
                </div>
            </div>

            <div className="mt-5">
                <div className="flex items-center justify-between gap-2">
                    <label className="text-xs font-medium text-[#5B6B82]">Item (towing / sewa tongkang / tiket)</label>
                    <button type="button" onClick={addItem} className="text-xs font-medium text-[#1D4E9E] hover:underline">+ Tambah baris</button>
                </div>
                <div className="mt-2 space-y-2">
                    {items.map((item, idx) => {
                        const rowOptions = item.description && !catalogOptions.some((o) => o.value === item.description)
                            ? [...catalogOptions, { value: item.description, label: item.description }]
                            : catalogOptions;
                        return (
                            <div key={idx} className="grid grid-cols-1 gap-2 rounded-xl border border-[#E2E8F0] p-2 sm:grid-cols-12 sm:items-center sm:border-0 sm:p-0">
                                <div className="sm:col-span-4">
                                    <Select
                                        className="w-full"
                                        value={item.description || undefined}
                                        placeholder="Pilih layanan"
                                        showSearch
                                        optionFilterProp="label"
                                        onChange={(v) => {
                                            const cat = (serviceCatalog ?? []).find((s: any) => s.name === v && s.kind === 'pendapatan');
                                            updateItem(idx, { description: String(v ?? ''), ...(cat ? { price: String(cat.default_price) } : {}) });
                                        }}
                                        options={rowOptions}
                                    />
                                </div>
                                <div className="sm:col-span-2">
                                    <Select className="w-full" value={item.kind || 'jasa'} onChange={(v) => updateItem(idx, { kind: v })}
                                        options={[{ value: 'jasa', label: 'Jasa' }, { value: 'material', label: 'Material' }]}
                                    />
                                </div>
                                <div className="sm:col-span-2">
                                    <NumericInput decimalPlaces={2} value={item.qty} onChange={(e) => updateItem(idx, { qty: e.target.value })} className="w-full" aria-label="Qty" />
                                </div>
                                <div className="sm:col-span-3">
                                    <PriceInput value={item.price} onChange={(e) => updateItem(idx, { price: e.target.value })} className="w-full" aria-label="Harga" />
                                </div>
                                <div className="flex justify-end sm:col-span-1">
                                    <button
                                        type="button"
                                        onClick={() => removeItem(idx)}
                                        disabled={items.length <= 1}
                                        aria-label="Hapus baris item"
                                        title={items.length <= 1 ? 'Minimal satu item' : 'Hapus baris'}
                                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E2E8F0] text-[#5B6B82] transition-colors hover:border-[#B91C1C]/30 hover:bg-[#FEF2F2] hover:text-[#B91C1C] disabled:cursor-not-allowed disabled:opacity-40"
                                    >
                                        <Trash2 size={14} />
                                    </button>
                                </div>
                            </div>
                        );
                    })}
                </div>
                <p className="mt-2 text-[11px] leading-snug text-[#8796AA]">PPh hanya dihitung dari item Jasa; item Material tidak dipotong PPh. Subtotal = total semua item.</p>
            </div>

            <div className="mt-5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 sm:p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-[#0F172A]">Pajak Invoice (PPN &amp; PPh)</p>
                    <span className="text-[11px] text-[#5B6B82]">Total = Subtotal + PPN - PPh - DP - Retensi</span>
                </div>
                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                        <label className="text-xs font-medium text-[#5B6B82]">Jenis Potongan PPh</label>
                        <Select
                            className="mt-1 w-full"
                            value={data.pph_type || 'none'}
                            onChange={handlePphTypeChange}
                            options={PPH_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
                        />
                    </div>
                    <div>
                        <label className="text-xs font-medium text-[#5B6B82]">Tarif PPh</label>
                        <Select
                            className="mt-1 w-full"
                            value={data.pph_rate ?? '0'}
                            onChange={handlePphRateChange}
                            options={PPH_RATE_OPTIONS}
                        />
                    </div>
                </div>
                <p className="mt-2 text-[11px] leading-snug text-[#5B6B82]">
                    PPh dipotong dari nilai jasa dan mengurangi total tagihan. Pilih "Tanpa Potongan PPh" atau tarif 0% bila tidak ada pemotongan.
                </p>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div>
                    <label className="text-xs font-medium text-[#5B6B82]">PPN % (DPP 11/12)</label>
                    <Input type="number" step="0.01" min="0" max="100" className="mt-1 w-full" value={data.ppn_rate} onChange={(e) => setData('ppn_rate', e.target.value)} />
                </div>
                <div>
                    <label className="text-xs font-medium text-[#5B6B82]">DP Dipakai (Rp)</label>
                    <PriceInput value={data.dp_applied} onChange={(e) => setData('dp_applied', e.target.value)} className="mt-1 block w-full" />
                </div>
                <div>
                    <label className="text-xs font-medium text-[#5B6B82]">Retensi %</label>
                    <Input type="number" step="0.01" min="0" max="100" className="mt-1 w-full" value={data.retention_pct} onChange={(e) => setData('retention_pct', e.target.value)} placeholder="0" />
                </div>
                <div>
                    <label className="text-xs font-medium text-[#5B6B82]">Tgl Faktur Pajak</label>
                    <Input type="date" className="mt-1 w-full" value={data.tax_invoice_date} onChange={(e) => setData('tax_invoice_date', e.target.value)} />
                </div>
                <p className="col-span-2 text-[11px] leading-snug text-[#5B6B82] sm:col-span-4">
                    PPN dihitung dari DPP (subtotal x 11/12) lalu ditambahkan ke total tagihan. Isi 0 bila tidak dikenakan PPN. Retensi mengurangi total yang dibayar saat ini.
                </p>
                <div className="col-span-2">
                    <label className="text-xs font-medium text-[#5B6B82]">NSFP</label>
                    <Input className="mt-1 w-full" value={data.nsfp} onChange={(e) => setData('nsfp', e.target.value)} placeholder="Nomor Seri Faktur Pajak" />
                </div>
                <div className="col-span-2">
                    <label className="text-xs font-medium text-[#5B6B82]">No. Faktur Pajak</label>
                    <Input className="mt-1 w-full" value={data.tax_invoice_no} onChange={(e) => setData('tax_invoice_no', e.target.value)} placeholder="010.045-..." />
                </div>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                    <label className="text-xs font-medium text-[#5B6B82]">Tahap Invoice</label>
                    <Select className="mt-1 w-full" value={data.invoice_kind || 'umum'} onChange={(v) => setData('invoice_kind', v)}
                        options={[{ value: 'umum', label: 'Umum' }, { value: 'dp', label: 'Charter - DP' }, { value: 'pelunasan', label: 'Charter - Pelunasan' }, { value: 'dp100', label: 'Charter - DP 100%' }]}
                    />
                </div>
                <div className="sm:col-span-2">
                    <label className="text-xs font-medium text-[#5B6B82]">Catatan</label>
                    <Input.TextArea rows={2} className="mt-1 w-full" value={data.notes} onChange={(e) => setData('notes', e.target.value)} placeholder="Catatan invoice (opsional)" />
                </div>
            </div>
        </>
    );
}

export default function FinanceIndex({
    tab, canManage, customers, suppliers, voyagesList, cashAccounts, serviceCatalog,
    invoices, openInvoices, aging, receivableByCategory, openBills, assistTotal, schedules, cashTransactions,
    entries, bbAccount, bbAccounts, bbLines, bbBalance, lrPeriod, pendapatan, beban,
    neracaAsof, neracaRows, labaBerjalan, revenues, expenses, projectPL, pajakPeriod,
    ppnKeluaran, ppnMasukan, ppnNet, pph23Kutip, withholdings, payrollPeriods, assets,
    accounts, pos, vesselsPo,
    receivables, payables, receivableCount, payableCount, monthRevenue, monthCost,
    payrollMonth, payrollEntries = [], payrollSummary = {}, payrollPeriod,
    rabPeriod, rabAccounts = [], rabBudgets = [],
    periodClosures = [], closedPeriods = [],
}: PageProps<Record<string, any>>) {
    const [modal, setModal] = useState<null | 'invoice' | 'bill' | 'payInvoice' | 'payBill' | 'cash' | 'journal' | 'editInvoice' | 'editBill' | 'editCash' | 'editJournal' | 'addAsset' | 'editAsset' | 'addSchedule' | 'editSchedule' | 'addAccount' | 'editAccount' | 'editPayrollEntry' | 'po' | 'rab' | 'rabEdit' | 'budgetDetail'>(null);
    // Daftar customer untuk modal invoice: gabungan prop server + customer yang ditambah pada sesi ini.
    const [customerList, setCustomerList] = useState<InvoiceCustomer[]>(() =>
        (customers ?? []).map((c: any) => ({ id: String(c.id), name: String(c.name ?? '') })),
    );
    useEffect(() => {
        const incoming: InvoiceCustomer[] = (customers ?? []).map((c: any) => ({ id: String(c.id), name: String(c.name ?? '') }));
        setCustomerList((prev) => {
            const map = new Map<string, InvoiceCustomer>();
            incoming.forEach((c) => map.set(c.id, c));
            prev.forEach((c) => {
                if (!map.has(c.id)) map.set(c.id, c);
            });
            return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
        });
    }, [customers]);
    const handleCustomerCreated = (customer: InvoiceCustomer) => {
        setCustomerList((prev) => (
            prev.some((c) => c.id === customer.id)
                ? prev
                : [...prev, customer].sort((a, b) => a.name.localeCompare(b.name))
        ));
    };
    const [payrollPayTarget, setPayrollPayTarget] = useState<PayrollPayEntry | null>(null);
    const [editBudget, setEditBudget] = useState<any>(null);
    const [budgetDetail, setBudgetDetail] = useState<any>(null);
    const [closingPeriod, setClosingPeriod] = useState(new Date().toISOString().slice(0, 7));
    const [closingType, setClosingType] = useState<'month' | 'year'>('month');
    const budgetForm = useForm({
        name: '',
        period: rabPeriod ?? new Date().toISOString().slice(0, 7),
        notes: '',
        lines: [{ account_id: '', description: '', amount: '' }],
    });
    const submitBudget = (e: FormEvent) => {
        e.preventDefault();
        budgetForm.transform((data) => ({
            name: data.name,
            period: data.period,
            notes: data.notes,
            lines: (data.lines ?? []).map((l: any) => ({
                account_id: Number(l.account_id),
                description: l.description,
                amount: l.amount,
            })),
        }));
        if (editBudget) {
            budgetForm.put(`/keuangan/rab/${editBudget.id}`, {
                preserveScroll: true,
                onSuccess: () => { setModal(null); setEditBudget(null); },
            });
        } else {
            budgetForm.post('/keuangan/rab', {
                preserveScroll: true,
                onSuccess: () => { setModal(null); setEditBudget(null); },
            });
        }
    };
    const activeCluster = TAB_CLUSTERS.find((c) => c.tabs.includes(tab)) ?? TAB_CLUSTERS[0];
    const clusterTabs = TABS.filter((t) => activeCluster.tabs.includes(t.key));
    const [payTarget, setPayTarget] = useState<any>(null);
    const [editTarget, setEditTarget] = useState<any>(null);
    const [confirmDel, setConfirmDel] = useState<{ url: string; label: string; note?: string } | null>(null);
    const [busy, setBusy] = useState(false);
    const [invoiceQuery, setInvoiceQuery] = useState('');
    const [invoiceStatus, setInvoiceStatus] = useState<'all' | 'unpaid' | 'partial' | 'paid'>('all');
    const [piutangCategory, setPiutangCategory] = useState<PiutangCategoryFilter>('all');
    const [accountQuery, setAccountQuery] = useState('');
    const filteredAccounts = useMemo(() => {
        const q = accountQuery.trim().toLowerCase();
        const rows = (accounts ?? []) as any[];
        if (!q) return rows;
        return rows.filter(
            (a) =>
                String(a.code ?? '').toLowerCase().includes(q) ||
                String(a.name ?? '').toLowerCase().includes(q) ||
                String(a.type ?? '').toLowerCase().includes(q),
        );
    }, [accounts, accountQuery]);
    const accountTreeRows = useMemo(() => buildAccountTreeRows(filteredAccounts), [filteredAccounts]);

    const invoiceRows = useMemo<any[]>(() => invoices?.data ?? invoices ?? [], [invoices]);
    const invoiceCounts = useMemo(() => {
        const base = { all: invoiceRows.length, unpaid: 0, partial: 0, paid: 0 };
        invoiceRows.forEach((row) => {
            if (row.status === 'unpaid') base.unpaid += 1;
            else if (row.status === 'partial') base.partial += 1;
            else if (row.status === 'paid') base.paid += 1;
        });
        return base;
    }, [invoiceRows]);
    const filteredInvoices = useMemo(() => {
        const q = invoiceQuery.trim().toLowerCase();
        return invoiceRows.filter((row) => {
            const matchStatus = invoiceStatus === 'all' || row.status === invoiceStatus;
            const matchQuery = !q
                || String(row.number ?? '').toLowerCase().includes(q)
                || String(row.customer_name ?? '').toLowerCase().includes(q);
            return matchStatus && matchQuery;
        });
    }, [invoiceRows, invoiceQuery, invoiceStatus]);

    // Ringkasan piutang per kategori: pakai prop backend bila tersedia,
    // jika tidak dihitung dari openInvoices agar tampilan tetap berfungsi.
    const piutangSummary = useMemo<Record<ReceivableCategoryKey, ReceivableSummary>>(() => {
        const empty = (): ReceivableSummary => ({
            total: 0, count: 0, overdue_count: 0, overdue_total: 0,
            aging: { jatuh_tempo: 0, lebih_30: 0, lebih_60: 0, lebih_90: 0 },
        });
        const out: Record<ReceivableCategoryKey, ReceivableSummary> = { keagenan: empty(), supplier: empty() };

        if (receivableByCategory) {
            (['keagenan', 'supplier'] as const).forEach((key) => {
                const src = receivableByCategory[key];
                if (!src) return;
                out[key] = {
                    total: Number(src.total ?? 0),
                    count: Number(src.count ?? 0),
                    overdue_count: Number(src.overdue_count ?? 0),
                    overdue_total: Number(src.overdue_total ?? 0),
                    aging: {
                        jatuh_tempo: Number(src.aging?.jatuh_tempo ?? 0),
                        lebih_30: Number(src.aging?.lebih_30 ?? 0),
                        lebih_60: Number(src.aging?.lebih_60 ?? 0),
                        lebih_90: Number(src.aging?.lebih_90 ?? 0),
                    },
                };
            });
            return out;
        }

        (openInvoices ?? []).forEach((i: any) => {
            const key = receivableCategoryOf(i.receivable_category);
            const sisa = Number(i.sisa ?? 0);
            const lewat = Number(i.hari_lewat ?? 0);
            out[key].total += sisa;
            out[key].count += 1;
            if (lewat > 0) {
                out[key].overdue_count += 1;
                out[key].overdue_total += sisa;
            }
            const bucket: keyof ReceivableAging = lewat <= 0 ? 'jatuh_tempo' : lewat <= 30 ? 'lebih_30' : lewat <= 60 ? 'lebih_60' : 'lebih_90';
            out[key].aging[bucket] += sisa;
        });
        return out;
    }, [receivableByCategory, openInvoices]);

    const piutangTotals = useMemo(() => {
        const k = piutangSummary.keagenan;
        const s = piutangSummary.supplier;
        return {
            total: k.total + s.total,
            count: k.count + s.count,
            overdue_count: k.overdue_count + s.overdue_count,
            aging: {
                jatuh_tempo: k.aging.jatuh_tempo + s.aging.jatuh_tempo,
                lebih_30: k.aging.lebih_30 + s.aging.lebih_30,
                lebih_60: k.aging.lebih_60 + s.aging.lebih_60,
                lebih_90: k.aging.lebih_90 + s.aging.lebih_90,
            } as ReceivableAging,
        };
    }, [piutangSummary]);

    const piutangCategoryTabs: Array<{ key: PiutangCategoryFilter; label: string; total: number; count: number; overdue: number }> = [
        { key: 'all', label: 'Semua Piutang', total: piutangTotals.total, count: piutangTotals.count, overdue: piutangTotals.overdue_count },
        ...RECEIVABLE_CATEGORIES.map((c) => ({
            key: c.key as PiutangCategoryFilter,
            label: c.label,
            total: piutangSummary[c.key].total,
            count: piutangSummary[c.key].count,
            overdue: piutangSummary[c.key].overdue_count,
        })),
    ];

    const activeAging: ReceivableAging = piutangCategory === 'all' ? (aging ?? piutangTotals.aging) : piutangSummary[piutangCategory].aging;
    const selectedPiutang = piutangCategory === 'all' ? null : piutangSummary[piutangCategory];
    const filteredOpenInvoices = useMemo<any[]>(() => {
        const rows = (openInvoices ?? []) as any[];
        if (piutangCategory === 'all') return rows;
        return rows.filter((i) => receivableCategoryOf(i.receivable_category) === piutangCategory);
    }, [openInvoices, piutangCategory]);

    const editInvoiceForm = useForm({
        customer_id: '', voyage_id: '', issue_date: '', due_date: '',
        pph_type: 'none', pph23: false, pph_rate: '0', notes: '',
        ppn_rate: '12', dp_applied: '0', retention_pct: '0', nsfp: '', tax_invoice_no: '', tax_invoice_date: '',
        invoice_kind: 'umum', receivable_category: '',
        items: [{ description: '', qty: '1', price: '', kind: 'jasa' }],
    });
    const editBillForm = useForm({
        supplier_id: '', voyage_id: '', category: 'assist', issue_date: '', due_date: '', pph_type: '', notes: '',
        items: [{ description: '', amount: '' }],
    });
    const editCashForm = useForm({ cash_account_id: '', direction: 'out', amount: '', date: '', category: 'lainnya', notes: '' });
    const editJournalForm = useForm({
        entry_date: '', memo: '',
        lines: [{ account: '1001', debit: '', credit: '' }, { account: '4300', debit: '', credit: '' }],
    });
    const assetForm = useForm({
        name: '', category: 'peralatan', acquisition_cost: '', acquisition_date: new Date().toISOString().slice(0, 10),
        useful_life_months: '60', salvage_value: '', vessel_id: '',
    });
    const editAssetForm = useForm({
        name: '', category: 'peralatan', acquisition_cost: '', acquisition_date: '',
        useful_life_months: '60', salvage_value: '', status: 'aktif',
    });
    const scheduleForm = useForm({ due_date: '', amount: '', description: '' });
    const editScheduleForm = useForm({ due_date: '', amount: '', description: '', status: 'menunggu' });
    const accountForm = useForm({ code: '', name: '', type: 'expense', is_cash: false });
    const editAccountForm = useForm({ code: '', name: '', type: 'expense' });
    const payrollEntryForm = useForm({
        gaji_pokok: '', tunjangan: '', borongan_insentif: '', potongan_lain: '', bpjs: '',
    });
    const poForm = useForm({
        order_date: new Date().toISOString().slice(0, 10),
        supplier_id: '', vessel_id: '', dept: 'ENGINE', notes: '',
        items: [{ item_name: '', item_code: '', qty: '1', unit: 'pcs', price: '' }],
    });
    const payBillFormExtra = useForm({ cheque_number: '' });

    const submitPo = (e: FormEvent) => {
        e.preventDefault();
        poForm.post('/keuangan/po', { preserveScroll: true, onSuccess: () => { setModal(null); poForm.reset(); } });
    };

    const invoiceForm = useForm({
        customer_id: '', voyage_id: '', issue_date: new Date().toISOString().slice(0, 10),
        due_date: '', pph_type: 'none', pph23: false, pph_rate: '0', invoice_kind: 'umum', receivable_category: '',
        ppn_rate: '12', dp_applied: '0', retention_pct: '0', nsfp: '', tax_invoice_no: '', tax_invoice_date: '',
        notes: '',
        items: [{ description: 'Jasa Towing (Penarikan)', qty: '1', price: '15000000', kind: 'jasa' }],
    });
    const payForm = useForm({ amount: '', bank_fee: '', cash_account_id: '', date: new Date().toISOString().slice(0, 10), method: 'transfer', cheque_number: '' });
    const billForm = useForm({
        supplier_id: '', voyage_id: '', category: 'assist',
        issue_date: new Date().toISOString().slice(0, 10), due_date: '', pph_type: '', notes: '',
        items: [{ description: 'Jasa Assist Kolong Jembatan', amount: '5000000' }],
    });
    const cashForm = useForm({ cash_account_id: '', direction: 'out', amount: '', bank_fee: '', date: new Date().toISOString().slice(0, 10), category: 'lainnya', notes: '' });
    const journalForm = useForm({
        entry_date: new Date().toISOString().slice(0, 10), memo: '',
        lines: [{ account: '1001', debit: '', credit: '' }, { account: '4300', debit: '', credit: '' }],
    });

    const submitInvoice = (e: FormEvent) => { e.preventDefault(); invoiceForm.post('/keuangan/invoice', { preserveScroll: true, onSuccess: () => setModal(null) }); };
    const submitPay = (e: FormEvent) => { e.preventDefault(); if (!payTarget) return; payForm.post(`/keuangan/${payTarget.kind}/${payTarget.id}/pay`, { preserveScroll: true, onSuccess: () => { setModal(null); setPayTarget(null); } }); };
    const submitBill = (e: FormEvent) => { e.preventDefault(); billForm.post('/keuangan/bill', { preserveScroll: true, onSuccess: () => setModal(null) }); };
    const submitCash = (e: FormEvent) => { e.preventDefault(); cashForm.post('/keuangan/cash', { preserveScroll: true, onSuccess: () => setModal(null) }); };
    const submitJournal = (e: FormEvent) => { e.preventDefault(); journalForm.post('/keuangan/jurnal', { preserveScroll: true, onSuccess: () => setModal(null) }); };
    const closeEdit = () => { setModal(null); setEditTarget(null); };
    const submitEditInvoice = (e: FormEvent) => { e.preventDefault(); if (!editTarget) return; editInvoiceForm.put(`/keuangan/invoice/${editTarget.id}`, { preserveScroll: true, onSuccess: closeEdit }); };
    const submitEditBill = (e: FormEvent) => { e.preventDefault(); if (!editTarget) return; editBillForm.put(`/keuangan/bill/${editTarget.id}`, { preserveScroll: true, onSuccess: closeEdit }); };
    const submitEditCash = (e: FormEvent) => { e.preventDefault(); if (!editTarget) return; editCashForm.put(`/keuangan/cash/${editTarget.id}`, { preserveScroll: true, onSuccess: closeEdit }); };
    const submitEditJournal = (e: FormEvent) => { e.preventDefault(); if (!editTarget) return; editJournalForm.put(`/keuangan/jurnal/${editTarget.id}`, { preserveScroll: true, onSuccess: closeEdit }); };
    const submitAsset = (e: FormEvent) => { e.preventDefault(); assetForm.post('/keuangan/aset', { preserveScroll: true, onSuccess: () => setModal(null) }); };
    const submitEditAsset = (e: FormEvent) => { e.preventDefault(); if (!editTarget) return; editAssetForm.put(`/keuangan/aset/${editTarget.id}`, { preserveScroll: true, onSuccess: closeEdit }); };
    const submitSchedule = (e: FormEvent) => { e.preventDefault(); scheduleForm.post('/keuangan/jadwal', { preserveScroll: true, onSuccess: () => setModal(null) }); };
    const submitEditSchedule = (e: FormEvent) => { e.preventDefault(); if (!editTarget) return; editScheduleForm.put(`/keuangan/jadwal/${editTarget.id}`, { preserveScroll: true, onSuccess: closeEdit }); };
    const submitAccount = (e: FormEvent) => { e.preventDefault(); accountForm.post('/keuangan/akun', { preserveScroll: true, onSuccess: () => setModal(null) }); };
    const submitEditAccount = (e: FormEvent) => { e.preventDefault(); if (!editTarget) return; editAccountForm.put(`/keuangan/akun/${editTarget.id}`, { preserveScroll: true, onSuccess: closeEdit }); };
    const submitEditPayrollEntry = (e: FormEvent) => { e.preventDefault(); if (!editTarget) return; payrollEntryForm.put(`/keuangan/payroll-entries/${editTarget.id}`, { preserveScroll: true, onSuccess: closeEdit }); };
    return (
        <AuthenticatedLayout>
            <Head title="Keuangan" />
            <PageHeader
                eyebrow="Kendali Keuangan"
                title="Keuangan"
                description="Kelola penjualan, tagihan, pembayaran, kas & bank, pajak, dan aset perusahaan dalam satu tempat."
                metrics={[
                    { label: 'Kas & Bank', value: (cashAccounts ?? []).some((a: any) => a.balance !== null) ? formatRupiah((cashAccounts ?? []).reduce((s: number, a: any) => s + Number(a.balance ?? 0), 0)) : 'Terbatas', tone: 'navy', sub: 'saldo terkini · lihat kas', href: '/keuangan?tab=kas' },
                    { label: 'Piutang', value: formatRupiah(Number(receivables ?? 0)), tone: 'primary', sub: `${formatNumber(Number(receivableCount ?? 0))} invoice terbuka · tagih sekarang`, href: '/keuangan?tab=piutang' },
                    { label: 'Hutang', value: formatRupiah(Number(payables ?? 0)), tone: 'warning', sub: `${formatNumber(Number(payableCount ?? 0))} tagihan terbuka · jadwalkan bayar`, href: '/keuangan?tab=hutang' },
                    { label: 'Laba Bulan Ini', value: formatRupiah(Number(monthRevenue ?? 0) - Number(monthCost ?? 0)), tone: 'success', sub: 'pendapatan dikurangi biaya · lihat laba rugi', href: '/keuangan?tab=lr' },
                ]}
            />
            <div className="mb-3 grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4" role="tablist" aria-label="Kelompok modul keuangan">
                {TAB_CLUSTERS.map((c) => {
                    const active = c.key === activeCluster.key;
                    const Icon = c.icon;
                    return (
                        <button
                            key={c.key}
                            type="button"
                            role="tab"
                            aria-selected={active}
                            onClick={() => {
                                if (!active) {
                                    router.get('/keuangan', { tab: c.tabs[0] }, { preserveState: true });
                                }
                            }}
                            className={`flex items-center gap-3 rounded-2xl border px-3.5 py-3 text-left transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 ${
                                active
                                    ? 'border-primary/50 bg-primary-tint shadow-[0_10px_24px_-18px_rgba(29,78,158,0.6)]'
                                    : 'border-[#E2E8F0] bg-white hover:border-primary/30 hover:bg-[#F8FAFD]'
                            }`}
                        >
                            <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-colors ${active ? 'bg-primary text-white shadow-[0_6px_14px_-8px_rgba(29,78,158,0.8)]' : 'bg-[#EEF4FC] text-primary'}`}>
                                <Icon size={16} aria-hidden="true" />
                            </span>
                            <span className="min-w-0">
                                <span className={`block truncate text-[13px] font-semibold leading-tight ${active ? 'text-primary' : 'text-ink'}`}>{c.label}</span>
                                <span className="mt-1 block truncate text-[11px] leading-tight text-muted">{c.desc}</span>
                            </span>
                        </button>
                    );
                })}
            </div>
            <TabNav tabs={clusterTabs} active={tab} onChange={(key) => router.get('/keuangan', { tab: key }, { preserveState: true })} />

            {tab === 'invoice' && (
                <>
                    <FilterPanel
                        title="Filter Invoice"
                        hint="Cari nomor invoice atau nama customer, lalu saring status pembayaran"
                        activeCount={(invoiceStatus !== 'all' ? 1 : 0) + (invoiceQuery.trim() ? 1 : 0)}
                        onReset={() => {
                            setInvoiceStatus('all');
                            setInvoiceQuery('');
                        }}
                        actions={canManage ? (
                            <PrimaryButton onClick={() => setModal('invoice')}>
                                <Plus size={15} className="inline me-1" /> Buat Invoice
                            </PrimaryButton>
                        ) : undefined}
                    >
                        <div className="grid grid-cols-1 items-end gap-3 xl:grid-cols-[minmax(0,1fr)_minmax(0,320px)]">
                            <FilterField label="Status pembayaran">
                                <div className="flex flex-wrap items-center gap-2">
                                    {([
                                        { key: 'all', label: 'Semua', count: invoiceCounts.all },
                                        { key: 'unpaid', label: 'Belum Dibayar', count: invoiceCounts.unpaid },
                                        { key: 'partial', label: 'Dibayar Sebagian', count: invoiceCounts.partial },
                                        { key: 'paid', label: 'Lunas', count: invoiceCounts.paid },
                                    ] as const).map((chip) => {
                                        const active = invoiceStatus === chip.key;
                                        return (
                                            <button
                                                key={chip.key}
                                                type="button"
                                                onClick={() => setInvoiceStatus(chip.key)}
                                                aria-pressed={active}
                                                className={`inline-flex h-10 items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition-colors ${
                                                    active
                                                        ? 'border-primary bg-primary text-white shadow-[0_6px_14px_-8px_rgba(29,78,158,0.7)]'
                                                        : 'border-[#E2E8F0] bg-white text-[#5B6B82] hover:border-primary/40 hover:text-primary'
                                                }`}
                                            >
                                                {chip.label}
                                                <span className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] leading-none ${active ? 'bg-white/20 text-white' : 'bg-[#F3F6FA] text-[#5B6B82]'}`}>
                                                    {formatNumber(chip.count)}
                                                </span>
                                            </button>
                                        );
                                    })}
                                </div>
                            </FilterField>
                            <FilterField label="Cari invoice">
                                <Input
                                    allowClear
                                    value={invoiceQuery}
                                    onChange={(e) => setInvoiceQuery(e.target.value)}
                                    prefix={<Search size={15} className="text-[#8796AA]" />}
                                    placeholder="Nomor invoice atau customer…"
                                    className="w-full"
                                    aria-label="Cari invoice"
                                />
                            </FilterField>
                        </div>
                    </FilterPanel>

                    <Table dataSource={filteredInvoices} rowKey="id" pagination={false} size="small" scroll={{ x: 920 }} className="rounded-xl"
                        locale={{ emptyText: invoiceQuery || invoiceStatus !== 'all' ? 'Tidak ada invoice yang cocok dengan pencarian/filter.' : 'Belum ada invoice.' }}
                        columns={[
                        { title: 'Nomor', dataIndex: 'number', key: 'number', width: 100, render: (t: string) => <span className="whitespace-nowrap text-[12.5px] font-medium text-[#0F172A]">{t}</span> },
                        {
                            title: 'Customer', dataIndex: 'customer_name', key: 'customer_name', width: 190,
                            render: (t: string, r: any) => {
                                const category = receivableCategoryOf(r.receivable_category);
                                return (
                                    <div className="flex flex-col items-start gap-1">
                                        <span className="text-[#5B6B82]">{t}</span>
                                        <Badge tone={RECEIVABLE_CATEGORY_TONES[category]} dot={false}>
                                            {RECEIVABLE_CATEGORY_SHORT[category]}
                                        </Badge>
                                    </div>
                                );
                            },
                        },
                        { title: 'Jatuh Tempo', dataIndex: 'due_date', key: 'due_date', width: 96, render: (t: string) => <span className="whitespace-nowrap text-[12.5px] text-[#5B6B82]">{formatDate(t)}</span> },
                        {
                            title: 'Total', dataIndex: 'total', key: 'total', align: 'right' as const, width: 200,
                            render: (_v: number, r: any) => (
                                <div>
                                    <p className="whitespace-nowrap font-semibold tabular-nums text-[#0F172A]">{formatRupiah(r.total)}</p>
                                    <p className="mt-0.5 text-[10px] leading-snug tabular-nums text-[#8796AA]">
                                        DPP {formatNumber(Number(r.subtotal ?? 0))} · PPN {formatNumber(Number(r.ppn_amount ?? 0))}
                                        {Number(r.pph23_amount ?? 0) > 0 ? ` · PPh ${formatNumber(Number(r.pph23_amount))}` : ''}
                                    </p>
                                </div>
                            ),
                        },
                        { title: 'Dibayar', dataIndex: 'paid_amount', key: 'paid_amount', align: 'right' as const, width: 100, render: (v: number) => <span className="whitespace-nowrap text-[12.5px] tabular-nums">{formatRupiah(v)}</span> },
                        { title: 'Status', dataIndex: 'status', key: 'status', width: 126, render: (s: string) => <Badge tone={STATUS_TONES[s] ?? 'neutral'}>{statusLabel(s)}</Badge> },
                        { title: 'Aksi', key: 'actions', align: 'right' as const, width: 134, render: (_: any, r: any) => canManage && (
                            <div className="flex items-center justify-end gap-1.5">
                                {r.status !== 'paid' && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setPayTarget({ kind: 'invoice', id: r.id, sisa: r.total - r.paid_amount, label: r.number });
                                            setModal('payInvoice');
                                        }}
                                        className="inline-flex h-8 items-center rounded-lg bg-[#1D4E9E] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#173F82]"
                                    >
                                        Bayar
                                    </button>
                                )}
                            <RowActionMenu iconOnly items={[
                                { key: 'print', label: 'Cetak Invoice', href: `/cetak/invoice/${r.id}` },
                                ...(r.voyage_id ? [{ key: 'charter', label: 'Cetak Charter', href: `/cetak/invoice-charter/${r.id}?kind=dp` }] : []),
                                ...(r.status !== 'paid' ? [{
                                    key: 'pay',
                                    label: 'Bayar',
                                    onClick: () => {
                                        setPayTarget({ kind: 'invoice', id: r.id, sisa: r.total - r.paid_amount, label: r.number });
                                        setModal('payInvoice');
                                    },
                                }] : []),
                                ...(r.status === 'unpaid' ? [{
                                    key: 'edit',
                                    label: 'Edit',
                                    onClick: () => {
                                        setEditTarget(r);
                                        const pph = resolveInvoicePph(r);
                                        const items: InvoiceItemRow[] = Array.isArray(r.items) && r.items.length > 0
                                            ? r.items.map((it: any) => ({
                                                description: String(it.description ?? ''),
                                                qty: String(it.qty ?? 1),
                                                price: String(it.price ?? 0),
                                                kind: it.kind === 'material' ? 'material' : 'jasa',
                                            }))
                                            : [{ description: r.notes || 'Item invoice', qty: '1', price: String(r.subtotal ?? r.total ?? 0), kind: 'jasa' }];
                                        editInvoiceForm.setData({
                                            customer_id: String(r.customer_id ?? ''),
                                            voyage_id: r.voyage_id ? String(r.voyage_id) : '',
                                            issue_date: String(r.issue_date ?? '').slice(0, 10),
                                            due_date: r.due_date ? String(r.due_date).slice(0, 10) : '',
                                            pph_type: pph.pph_type,
                                            pph23: pph.pph23,
                                            pph_rate: pph.pph_rate,
                                            notes: r.notes ?? '',
                                            receivable_category: r.receivable_category ? receivableCategoryOf(r.receivable_category) : '',
                                            invoice_kind: r.invoice_kind ?? 'umum',
                                            ppn_rate: String(r.ppn_rate ?? 12),
                                            dp_applied: String(r.dp_applied ?? 0),
                                            retention_pct: String(r.retention_pct ?? 0),
                                            nsfp: r.nsfp ?? '',
                                            tax_invoice_no: r.tax_invoice_no || r.fp_number || '',
                                            tax_invoice_date: r.tax_invoice_date ? String(r.tax_invoice_date).slice(0, 10) : '',
                                            items,
                                        });
                                        setModal('editInvoice');
                                    },
                                }] : []),
                                ...(r.status !== 'paid' ? [{
                                    key: 'delete',
                                    label: 'Hapus',
                                    danger: true,
                                    onClick: () => setConfirmDel({ url: `/keuangan/invoice/${r.id}`, label: `invoice ${r.number}`, note: 'Jurnal invoice akan dibatalkan.' }),
                                }] : []),
                                ...(r.last_payment_id ? [{
                                    key: 'delete-payment',
                                    label: 'Hapus Pembayaran',
                                    danger: true,
                                    onClick: () => setConfirmDel({ url: `/keuangan/payment/${r.last_payment_id}`, label: `pembayaran terakhir invoice ${r.number}`, note: 'Kas & jurnal pembayaran akan dibalikkan; status invoice disesuaikan.' }),
                                }] : []),
                            ]} />
                            </div>
                        ) },
                    ]}
                />
                </>
            )}
            {tab === 'piutang' && (
                <>
                    <Card
                        className="mb-5"
                        title="Kategori Piutang"
                        description="Pilih kategori untuk menyaring aging dan daftar invoice outstanding. Piutang Keagenan untuk tagihan jasa keagenan, Piutang Supplier untuk tagihan non-keagenan."
                    >
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3" role="tablist" aria-label="Kategori piutang">
                            {piutangCategoryTabs.map((item) => {
                                const active = piutangCategory === item.key;
                                return (
                                    <button
                                        key={item.key}
                                        type="button"
                                        role="tab"
                                        aria-selected={active}
                                        onClick={() => setPiutangCategory(item.key)}
                                        className={`rounded-xl border px-4 py-3 text-left transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 ${
                                            active
                                                ? 'border-primary/50 bg-primary-tint shadow-[0_10px_24px_-18px_rgba(29,78,158,0.6)]'
                                                : 'border-[#E2E8F0] bg-white hover:border-primary/30 hover:bg-[#F8FAFD]'
                                        }`}
                                    >
                                        <span className="flex items-center justify-between gap-2">
                                            <span className={`text-[13px] font-semibold leading-tight ${active ? 'text-primary' : 'text-ink'}`}>{item.label}</span>
                                            <span className={`rounded-full px-2 py-0.5 font-mono text-[10px] leading-none ${active ? 'bg-primary text-white' : 'bg-[#F3F6FA] text-[#5B6B82]'}`}>
                                                {formatNumber(item.count)}
                                            </span>
                                        </span>
                                        <span className="mt-1.5 block text-base font-semibold tabular-nums text-[#0F172A]">{formatRupiah(item.total)}</span>
                                        <span className="mt-0.5 block text-[11px] leading-tight text-[#5B6B82]">{formatNumber(item.overdue)} invoice lewat jatuh tempo</span>
                                    </button>
                                );
                            })}
                        </div>
                    </Card>
                    <Row gutter={[20, 20]}>
                        <Col xs={24} xl={8}>
                            <Card
                                title={piutangCategory === 'all' ? 'Aging Piutang' : `Aging ${RECEIVABLE_CATEGORY_LABELS[piutangCategory]}`}
                                description={piutangCategory === 'all' ? 'Seluruh invoice terbuka.' : `Hanya invoice kategori ${RECEIVABLE_CATEGORY_SHORT[piutangCategory]}.`}
                            >
                                <div className="mb-3 grid grid-cols-2 gap-2">
                                    <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFD] px-3 py-2">
                                        <p className="text-[11px] text-[#5B6B82]">Total Outstanding</p>
                                        <p className="mt-0.5 text-base font-semibold tabular-nums text-[#0F172A]">{formatRupiah(selectedPiutang ? selectedPiutang.total : piutangTotals.total)}</p>
                                    </div>
                                    <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFD] px-3 py-2">
                                        <p className="text-[11px] text-[#5B6B82]">Invoice Terbuka</p>
                                        <p className="mt-0.5 text-base font-semibold tabular-nums text-[#0F172A]">{formatNumber(selectedPiutang ? selectedPiutang.count : piutangTotals.count)}</p>
                                        <p className="mt-0.5 text-[10px] leading-tight text-[#B45309]">{formatNumber(selectedPiutang ? selectedPiutang.overdue_count : piutangTotals.overdue_count)} lewat jatuh tempo</p>
                                    </div>
                                </div>
                                <div className="space-y-2 text-sm">
                                    {([
                                        ['Belum Jatuh Tempo', activeAging.jatuh_tempo, 'text-[#15803D]'],
                                        ['\u2264 30 Hari Lewat', activeAging.lebih_30, 'text-[#B45309]'],
                                        ['31\u201360 Hari', activeAging.lebih_60, 'text-[#B45309]'],
                                        ['> 60 Hari', activeAging.lebih_90, 'text-[#1D4E9E]'],
                                    ] as const).map(([l, v, c]) => (
                                        <div key={l} className="flex justify-between border-b border-[#E2E8F0] py-2">
                                            <span className="text-[#5B6B82]">{l}</span>
                                            <span className={classNames('font-semibold tabular-nums', c)}>{formatRupiah((v as number) ?? 0)}</span>
                                        </div>
                                    ))}
                                </div>
                            </Card>
                        </Col>
                        <Col xs={24} xl={16}>
                            <Card
                                title={piutangCategory === 'all' ? 'Invoice Outstanding' : `Invoice Outstanding ${RECEIVABLE_CATEGORY_LABELS[piutangCategory]}`}
                                description={piutangCategory === 'all' ? 'Gabungan piutang keagenan dan supplier.' : `Daftar tagihan terbuka kategori ${RECEIVABLE_CATEGORY_SHORT[piutangCategory]}.`}
                                actions={piutangCategory === 'all' ? undefined : (
                                    <Badge tone={RECEIVABLE_CATEGORY_TONES[piutangCategory]}>{RECEIVABLE_CATEGORY_LABELS[piutangCategory]}</Badge>
                                )}
                            >
                                {filteredOpenInvoices.length === 0 ? (
                                    <p className="rounded-lg border border-dashed border-[#E2E8F0] px-3 py-6 text-center text-sm text-[#5B6B82]">
                                        Belum ada piutang pada kategori ini.
                                    </p>
                                ) : (
                                    <ul className="space-y-2">
                                        {filteredOpenInvoices.map((i: any) => {
                                            const category = receivableCategoryOf(i.receivable_category);
                                            return (
                                                <li key={i.id} id={`record-invoice-${i.id}`} className="flex items-center justify-between gap-3 rounded-lg border border-[#E2E8F0] px-3 py-2.5 text-sm">
                                                    <div className="min-w-0">
                                                        <p className="font-medium text-[#0F172A]">{i.number} {'\u00b7'} {i.customer_name}</p>
                                                        <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-[#5B6B82]">
                                                            <Badge tone={RECEIVABLE_CATEGORY_TONES[category]} dot={false}>{RECEIVABLE_CATEGORY_SHORT[category]}</Badge>
                                                            <span>Jatuh tempo {formatDate(i.due_date)}</span>
                                                            {i.hari_lewat > 0 && <span className="font-semibold text-[#1D4E9E]">{'\u00b7'} lewat {i.hari_lewat} hari</span>}
                                                        </p>
                                                    </div>
                                                    <div className="shrink-0 text-right">
                                                        <p className="font-semibold tabular-nums text-[#0F172A]">{formatRupiah(i.sisa)}</p>
                                                        {canManage && <button type="button" onClick={() => { setPayTarget({ kind: 'invoice', id: i.id, sisa: i.sisa, label: i.number }); setModal('payInvoice'); }} className="btn btn-secondary btn-sm">Bayar</button>}
                                                    </div>
                                                </li>
                                            );
                                        })}
                                    </ul>
                                )}
                            </Card>
                        </Col>
                    </Row>
                </>
            )}

            {tab === 'hutang' && (
                <Row gutter={[20, 20]}>
                    <Col xs={24} xl={8}>
                        <div className="space-y-5">
                            <Card title="Aging Hutang">
                                <div className="space-y-2 text-sm">
                                    {([
                                        ['Belum Jatuh Tempo', aging?.jatuh_tempo],
                                        ['\u2264 30 Hari Lewat', aging?.lebih_30],
                                        ['31\u201360 Hari', aging?.lebih_60],
                                        ['> 60 Hari', aging?.lebih_90],
                                    ] as const).map(([l, v]) => (
                                        <div key={l} className="flex justify-between border-b border-[#E2E8F0] py-2">
                                            <span className="text-[#5B6B82]">{l}</span>
                                            <span className="font-semibold tabular-nums text-[#0F172A]">{formatRupiah((v as number) ?? 0)}</span>
                                        </div>
                                    ))}
                                </div>
                            </Card>
                            <Card title="Total Jasa Assist Kolong Jembatan" description="Dibayar PT Teratai Sejahtera Line (beban).">
                                <p className="text-2xl font-semibold tabular-nums text-[#1D4E9E]">{formatRupiah(assistTotal ?? 0)}</p>
                            </Card>
                        </div>
                    </Col>
                    <Col xs={24} xl={16}>
                        <Card title="Bill Outstanding" actions={canManage && <PrimaryButton onClick={() => setModal('bill')}><Plus size={14} className="inline me-1" /> Bill Baru</PrimaryButton>}>
                            <ul className="space-y-2">
                                {(openBills ?? []).map((b: any) => (
                                    <li key={b.id} id={`record-bill-${b.id}`} className="flex items-center justify-between rounded-lg border border-[#E2E8F0] px-3 py-2.5 text-sm">
                                        <div>
                                            <p className="font-medium text-[#0F172A]">{b.number} {'\u00b7'} {b.supplier_name}</p>
                                            <p className="text-xs capitalize text-[#5B6B82]">{b.category}{b.voyage_code ? ` {'\u00b7'} ${b.voyage_code}` : ''} {'\u00b7'} jatuh tempo {formatDate(b.due_date)}</p>
                                        </div>
                                        <div className="text-right">
                                            <p className="font-semibold tabular-nums text-[#0F172A]">{formatRupiah(b.sisa)}</p>
                                            {canManage && (
                                                <div className="flex justify-end gap-2 text-xs font-medium">
                                                    <button type="button" onClick={() => { setPayTarget({ kind: 'bill', id: b.id, sisa: b.sisa, label: b.number }); setModal('payBill'); }} className="btn btn-secondary btn-sm">Bayar</button>
                                                    <button type="button" onClick={() => {
                                                        setEditTarget(b);
                                                        editBillForm.setData({
                                                            supplier_id: String(b.supplier_id ?? ''), voyage_id: String(b.voyage_id ?? ''),
                                                            category: b.category ?? 'assist',
                                                            issue_date: String(b.issue_date ?? '').slice(0, 10),
                                                            due_date: b.due_date ? String(b.due_date).slice(0, 10) : '',
                                                            pph_type: b.pph_type ?? '', notes: b.notes ?? '',
                                                            items: [{ description: b.category ?? '', amount: String(b.total) }],
                                                        });
                                                        setModal('editBill');
                                                    }} className="btn btn-secondary btn-sm">Edit</button>
                                                    <button type="button" onClick={() => setConfirmDel({ url: `/keuangan/bill/${b.id}`, label: `bill ${b.number}`, note: 'Jurnal & jadwal bayar akan dibatalkan.' })} className="btn btn-secondary btn-sm">Hapus</button>
                                                    {b.last_payment_id && <button type="button" onClick={() => setConfirmDel({ url: `/keuangan/bill-payment/${b.last_payment_id}`, label: `pembayaran terakhir bill ${b.number}`, note: 'Kas & jurnal pembayaran akan dibalikkan.' })} className="inline-flex items-center rounded-md border border-[#B45309]/40 bg-white px-2.5 py-1 text-xs font-semibold text-[#B45309] transition-colors hover:bg-[#FEF3E2]">Hapus Bayar</button>}
                                                </div>
                                            )}
                                        </div>
                                    </li>
                                ))}
                            </ul>
                        </Card>
                    </Col>
                </Row>
            )}
            {tab === 'jadwal' && (
                <Card title="Jadwal Pembayaran Mendatang" description="Otomatis dari bill + entri manual."
                    actions={<><a href="/laporan/export/outstanding" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-medium text-[#0F172A] hover:border-[#1D4E9E]/40">Ekspor Excel Outstanding</a>{canManage && <PrimaryButton onClick={() => setModal('addSchedule')}><Plus size={14} className="inline me-1" /> Entri Manual</PrimaryButton>}</>}
                >
                    <ul className="divide-y divide-[#E2E8F0]">
                        {(schedules ?? []).map((s: any) => (
                            <li key={s.id} className="flex items-center justify-between py-2.5 text-sm">
                                <div>
                                    <p className="font-medium text-[#0F172A]">{s.description}</p>
                                    <p className="text-xs text-[#5B6B82]">Jatuh tempo {formatDate(s.due_date)} {'\u00b7'} {s.ref_type}</p>
                                </div>
                                <div className="flex items-center gap-3">
                                    <span className="font-semibold tabular-nums">{formatRupiah(s.amount)}</span>
                                    <Badge tone={STATUS_TONES[s.status] ?? 'neutral'}>{statusLabel(s.status)}</Badge>
                                    {canManage && (
                                        <div className="flex gap-2 text-xs font-medium">
                                            <button type="button" onClick={() => { setEditTarget(s); editScheduleForm.setData({ due_date: String(s.due_date).slice(0, 10), amount: String(s.amount), description: s.description, status: s.status }); setModal('editSchedule'); }} className="btn btn-secondary btn-sm">Edit</button>
                                            <button type="button" onClick={() => setConfirmDel({ url: `/keuangan/jadwal/${s.id}`, label: `jadwal "${s.description}"` })} className="btn btn-secondary btn-sm">Hapus</button>
                                        </div>
                                    )}
                                </div>
                            </li>
                        ))}
                    </ul>
                </Card>
            )}

            {tab === 'po' && (
                <>
                    {canManage && <div className="mb-4"><PrimaryButton onClick={() => setModal('po')}><Plus size={14} className="inline me-1" /> Purchase Order Baru</PrimaryButton></div>}
                    <div className="space-y-3">
                        {(pos ?? []).map((po: any) => (
                            <div key={po.id} id={`record-po-${po.id}`} className="rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-sm">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div>
                                        <p className="font-semibold text-[#0F172A]">{po.po_number}<span className="ms-2 text-sm font-normal text-[#5B6B82]">{'\u2192'} {po.supplier_name}</span></p>
                                        <p className="text-xs text-[#5B6B82]">{formatDate(po.order_date)} {'\u00b7'} {po.dept} {'\u00b7'} {po.vessel_name ?? 'Umum (tanpa unit kapal)'}</p>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <Badge tone={po.status === 'lunas' ? 'success' : po.status === 'di_bill' ? 'info' : po.status === 'diambil' ? 'warning' : 'neutral'}>{po.status}</Badge>
                                        <span className="font-semibold tabular-nums text-[#0F172A]">{formatRupiah(po.subtotal)}</span>
                                        {canManage && (
                                            <div className="flex gap-2 text-xs font-medium">
                                                <a href={`/cetak/po/${po.id}`} target="_blank" rel="noreferrer" className="btn btn-secondary btn-sm">Cetak</a>
                                                {po.status === 'diterima' && <button type="button" onClick={() => router.post(`/keuangan/po/${po.id}/receive`, {}, { preserveScroll: true })} className="btn btn-secondary btn-sm">Barang Diterima</button>}
                                                {po.status !== 'di_bill' && po.status !== 'lunas' && <button type="button" onClick={() => router.post(`/keuangan/po/${po.id}/make-bill`, {}, { preserveScroll: true })} className="btn btn-secondary btn-sm">Buat Bill dari PO</button>}
                                                <button type="button" onClick={() => setConfirmDel({ url: `/keuangan/po/${po.id}`, label: `PO ${po.po_number}`, note: 'Diblokir bila PO sudah memiliki bill.' })} className="btn btn-secondary btn-sm">Hapus</button>
                                            </div>
                                        )}
                                    </div>
                                </div>
                                <Table dataSource={po.items} rowKey="id" pagination={false} size="small" className="mt-3"
                                    columns={[
                                        { title: 'Barang', dataIndex: 'item_name', key: 'item_name', render: (t: string) => <span className="text-[#0F172A]">{t}</span> },
                                        { title: 'Kode', dataIndex: 'item_code', key: 'item_code', render: (t: string) => <span className="text-[#5B6B82]">{t ?? '-'}</span> },
                                        { title: 'Qty', dataIndex: 'qty', key: 'qty', align: 'right' as const, render: (v: number, r: any) => <span className="tabular-nums">{formatNumber(v, 2)} {r.unit ?? ''}</span> },
                                        { title: 'Harga', dataIndex: 'price', key: 'price', align: 'right' as const, render: (v: number) => <span className="tabular-nums">{formatRupiah(v)}</span> },
                                        { title: 'Jumlah', dataIndex: 'amount', key: 'amount', align: 'right' as const, render: (v: number) => <span className="tabular-nums">{formatRupiah(v)}</span> },
                                    ]}
                                />
                                {po.bill_numbers?.length > 0 && <p className="mt-2 text-xs text-[#15803D]">Tertaut bill: {po.bill_numbers.join(', ')}</p>}
                                {po.receipt_number && (
                                    <div className="mt-2 rounded-md border border-[#15803D]/30 bg-[#15803D]/5 px-3 py-2 text-xs">
                                        <p className="font-semibold text-[#15803D]">{'\u2713'} Tanda Terima: {po.receipt_number}</p>
                                        <p className="text-[#5B6B82]">{po.receipt_date} {'\u00b7'} {po.received_by ?? '-'}</p>
                                        {po.receipt_notes && <p className="text-[#5B6B82]">{po.receipt_notes}</p>}
                                    </div>
                                )}
                            </div>
                        ))}
                    </div>
                </>
            )}
            {tab === 'kas' && (
                <>
                    <Row gutter={[16, 16]} className="mb-5">
                        {(cashAccounts ?? []).map((c: any) => (
                            <Col xs={24} md={8} key={c.id}>
                                <div className="rounded-xl border border-[#E2E8F0] bg-white p-4">
                                    <p className="text-xs uppercase tracking-wide text-[#5B6B82]">{c.type} {'\u00b7'} {c.account_number ?? '-'}</p>
                                    <p className="mt-1 text-lg font-semibold text-[#0F172A]">{c.name}</p>
                                    <p className="mt-1 text-2xl font-semibold tabular-nums text-[#1D4E9E]">{formatRupiah(c.balance)}</p>
                                </div>
                            </Col>
                        ))}
                    </Row>
                    {canManage && <div className="mb-4"><PrimaryButton onClick={() => setModal('cash')}>Transaksi Kas/Bank</PrimaryButton></div>}
                    <Card title="Mutasi Terakhir">
                        <Table dataSource={cashTransactions as any[]} rowKey="id" pagination={false} size="small" scroll={{ x: 1000 }}
                            columns={[
                                { title: 'Tanggal', dataIndex: 'date', key: 'date', render: (t: string) => formatDate(t) },
                                { title: 'Akun', dataIndex: 'account_name', key: 'account_name', render: (t: string) => <span className="text-[#5B6B82]">{t}</span> },
                                { title: 'Masuk', dataIndex: 'amount', key: 'masuk', align: 'right' as const, render: (v: number, r: any) => r.direction === 'in' ? <span className="tabular-nums text-[#15803D]">{formatRupiah(v)}</span> : '-' },
                                { title: 'Keluar', dataIndex: 'amount', key: 'keluar', align: 'right' as const, render: (v: number, r: any) => r.direction === 'out' ? <span className="tabular-nums text-[#1D4E9E]">{formatRupiah(v)}</span> : '-' },
                                { title: 'Kategori', dataIndex: 'category', key: 'category', render: (t: string) => <span className="capitalize text-[#5B6B82]">{t}</span> },
                                { title: 'Ref', dataIndex: 'reference', key: 'reference', render: (t: string) => <span className="text-[#5B6B82]">{t}</span> },
                                { title: 'Catatan', dataIndex: 'notes', key: 'notes', render: (t: string) => <span className="text-xs text-[#5B6B82]">{t}</span> },
                                { title: 'Kelola', key: 'actions', align: 'right' as const, render: (_: any, r: any) => canManage && (
                                    <div className="flex gap-2 text-xs font-medium">
                                        <button type="button" onClick={() => { setEditTarget(r); editCashForm.setData({ cash_account_id: String(r.cash_account_id), direction: r.direction, amount: String(r.amount), date: String(r.date).slice(0, 10), category: r.category ?? 'lainnya', notes: r.notes ?? '' }); setModal('editCash'); }} className="btn btn-secondary btn-sm">Edit</button>
                                        <button type="button" onClick={() => setConfirmDel({ url: `/keuangan/cash/${r.id}`, label: `transaksi kas ${r.reference ?? r.category}`, note: 'Saldo kas & jurnal akan dibatalkan (hanya transaksi manual).' })} className="btn btn-secondary btn-sm">Hapus</button>
                                    </div>
                                ) },
                            ]}
                        />
                    </Card>
                </>
            )}

            {tab === 'jurnal' && (
                <div className="space-y-4">
                    {canManage && <div><PrimaryButton onClick={() => setModal('journal')}>Jurnal Manual</PrimaryButton></div>}
                    {(entries ?? []).map((e: any) => (
                        <Card key={e.id} title={e.memo} description={`${formatDate(e.entry_date)} {'\u00b7'} ${e.source_type} {'\u00b7'} ${e.posted_by ?? '-'}`}
                            actions={canManage && e.source_type === 'manual' ? (
                                <div className="flex gap-2 text-xs font-medium">
                                    <button type="button" onClick={() => { setEditTarget(e); editJournalForm.setData({ entry_date: String(e.entry_date).slice(0, 10), memo: e.memo ?? '', lines: e.lines.map((l: any) => ({ account: l.account_code, debit: l.debit > 0 ? String(l.debit) : '', credit: l.credit > 0 ? String(l.credit) : '' })) }); setModal('editJournal'); }} className="btn btn-secondary btn-sm">Edit</button>
                                    <button type="button" onClick={() => setConfirmDel({ url: `/keuangan/jurnal/${e.id}`, label: `jurnal "${e.memo}"`, note: 'Hanya jurnal manual yang dapat dihapus.' })} className="btn btn-secondary btn-sm">Hapus</button>
                                </div>
                            ) : null}
                        >
                            <Table dataSource={e.lines.map((l: any, idx: number) => ({ ...l, _idx: idx }))} rowKey="_idx" pagination={false} size="small"
                                columns={[
                                    { title: 'Akun', key: 'account', render: (_: any, l: any) => <span className="text-[#0F172A]">{l.account_code} {'\u00b7'} {l.account_name}</span> },
                                    { title: 'Debit', key: 'debit', align: 'right' as const, render: (_: any, l: any) => <span className="tabular-nums">{l.debit > 0 ? formatRupiah(l.debit) : ''}</span> },
                                    { title: 'Kredit', key: 'credit', align: 'right' as const, render: (_: any, l: any) => <span className="tabular-nums">{l.credit > 0 ? formatRupiah(l.credit) : ''}</span> },
                                ]}
                            />
                        </Card>
                    ))}
                </div>
            )}

            {tab === 'bb' && (
                <Card title={`Buku Besar - ${bbAccount?.code} ${bbAccount?.name}`} description={`Saldo: ${formatRupiah(bbBalance)}`}
                    actions={<Select defaultValue={bbAccount?.code} onChange={(v) => router.get('/keuangan', { tab: 'bb', account: v }, { preserveState: true })} className="min-w-[200px]"
                        options={(bbAccounts ?? []).map((a: any) => ({ value: a.code, label: `${a.code} - ${a.name}` }))}
                    />}
                >
                    <Table dataSource={bbLines as any[]} rowKey="id" pagination={false} size="small"
                        columns={[
                            { title: 'Tanggal', dataIndex: 'entry_date', key: 'entry_date', render: (t: string) => formatDate(t) },
                            { title: 'Memo', dataIndex: 'memo', key: 'memo', render: (t: string) => <span className="text-[#5B6B82]">{t}</span> },
                            { title: 'Debit', dataIndex: 'debit', key: 'debit', align: 'right' as const, render: (v: number) => <span className="tabular-nums">{v > 0 ? formatRupiah(v) : ''}</span> },
                            { title: 'Kredit', dataIndex: 'credit', key: 'credit', align: 'right' as const, render: (v: number) => <span className="tabular-nums">{v > 0 ? formatRupiah(v) : ''}</span> },
                        ]}
                    />
                </Card>
            )}
            {tab === 'lr' && (
                <Card title="Laba Rugi" description={`Periode ${formatDate(lrPeriod?.from)} \u2013 ${formatDate(lrPeriod?.to)}`}
                    actions={<Button onClick={() => window.print()} icon={<Printer size={13} />}>Cetak</Button>}
                >
                    <div className="space-y-2 text-sm">
                        {(revenues ?? []).map((r: any) => (
                            <div key={r.code} className="flex justify-between border-b border-[#E2E8F0] py-2">
                                <span className="text-[#5B6B82]">{r.code} {'\u00b7'} {r.name}</span>
                                <span className="tabular-nums text-[#15803D]">{formatRupiah(r.amount)}</span>
                            </div>
                        ))}
                        <div className="flex justify-between py-2 text-base font-semibold">
                            <span>Total Pendapatan</span><span className="tabular-nums text-[#15803D]">{formatRupiah(pendapatan)}</span>
                        </div>
                        {(expenses ?? []).map((x: any) => (
                            <div key={x.code} className="flex justify-between border-b border-[#E2E8F0] py-2">
                                <span className="text-[#5B6B82]">{x.code} {'\u00b7'} {x.name}</span>
                                <span className="tabular-nums text-[#1D4E9E]">{formatRupiah(x.amount)}</span>
                            </div>
                        ))}
                        <div className="flex justify-between py-2 text-base font-semibold">
                            <span>Total Beban</span><span className="tabular-nums text-[#1D4E9E]">{formatRupiah(beban)}</span>
                        </div>
                        <div className={classNames('mt-3 flex justify-between rounded-xl p-4 text-lg font-bold', pendapatan - beban >= 0 ? 'bg-[#15803D]/10 text-[#15803D]' : 'bg-[#1D4E9E]/10 text-[#1D4E9E]')}>
                            <span>{pendapatan - beban >= 0 ? 'Laba Bersih' : 'Rugi Bersih'}</span>
                            <span className="tabular-nums">{formatRupiah(pendapatan - beban)}</span>
                        </div>
                    </div>
                </Card>
            )}

            {tab === 'neraca' && (
                <Card title="Neraca (Ringkas)" description={`Per ${formatDate(neracaAsof)}`}>
                    {(['asset', 'liability', 'equity'] as const).map((type) => {
                        const rows = (neracaRows ?? []).filter((r: any) => r.type === type);
                        const total = rows.reduce((s: number, r: any) => s + r.balance, 0);
                        return (
                            <div key={type} className="mb-5">
                                <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-[#5B6B82]">
                                    {type === 'asset' ? 'Aset' : type === 'liability' ? 'Kewajiban' : 'Ekuitas'}
                                </h3>
                                {rows.map((r: any) => (
                                    <div key={r.code} className="flex justify-between border-b border-[#E2E8F0] py-1.5 text-sm">
                                        <span className="text-[#5B6B82]">{r.code} {'\u00b7'} {r.name}</span>
                                        <span className="tabular-nums text-[#0F172A]">{formatRupiah(r.balance)}</span>
                                    </div>
                                ))}
                                <div className="mt-1 flex justify-between py-1.5 text-sm font-semibold">
                                    <span>Total</span><span className="tabular-nums">{formatRupiah(total)}</span>
                                </div>
                            </div>
                        );
                    })}
                    <div className="rounded-xl bg-[#F3F6FA] p-4 text-sm">
                        <div className="flex justify-between font-semibold"><span>Laba Berjalan Tahun Ini</span><span className="tabular-nums">{formatRupiah(labaBerjalan)}</span></div>
                        <p className="mt-1 text-xs text-[#5B6B82]">Aset = Kewajiban + Ekuitas + Laba Ditahan (implementasi ringkas).</p>
                    </div>
                </Card>
            )}

            {tab === 'pl' && (
                <Card title="Project P&L - Per Voyage/Job" description="Pendapatan invoice tag \u2212 biaya (bill + BBM) per perjalanan.">
                    <Table dataSource={projectPL as any[]} rowKey="id" pagination={false} size="small" scroll={{ x: 1000 }}
                        columns={[
                            { title: 'Kode', dataIndex: 'voyage_code', key: 'voyage_code', render: (t: string) => <span className="font-medium text-[#0F172A]">{t}</span> },
                            { title: 'Kapal', dataIndex: 'vessel_name', key: 'vessel_name', render: (t: string) => <span className="text-[#5B6B82]">{t}</span> },
                            { title: 'Rute', dataIndex: 'route', key: 'route', render: (t: string) => <span className="text-[#5B6B82]">{t}</span> },
                            { title: 'Pendapatan', dataIndex: 'income', key: 'income', align: 'right' as const, render: (v: number) => <span className="tabular-nums">{formatRupiah(v)}</span> },
                            { title: 'Biaya', dataIndex: 'cost', key: 'cost', align: 'right' as const, render: (v: number) => <span className="tabular-nums">{formatRupiah(v)}</span> },
                            { title: 'Profit', dataIndex: 'profit', key: 'profit', align: 'right' as const, render: (v: number) => <span className={classNames('font-semibold tabular-nums', v >= 0 ? 'text-[#15803D]' : 'text-[#1D4E9E]')}>{formatRupiah(v)}</span> },
                            { title: 'Margin', dataIndex: 'margin', key: 'margin', align: 'right' as const, render: (v: number | null) => <span className="tabular-nums text-[#5B6B82]">{v !== null ? `${v}%` : '-'}</span> },
                        ]}
                    />
                </Card>
            )}

            {tab === 'pajak' && (
                <Row gutter={[20, 20]}>
                    <Col xs={24} xl={8}>
                        <div className="space-y-5">
                            <Card
                                title={`PPN Periode ${pajakPeriod}`}
                                actions={<a href={`/keuangan/pajak/efaktur?period=${pajakPeriod}`}><Button size="small" icon={<FileText size={13} />}>Ekspor e-Faktur CSV</Button></a>}
                            >
                                <div className="space-y-2 text-sm">
                                    <div className="flex justify-between border-b border-[#E2E8F0] py-2"><span className="text-[#5B6B82]">PPN Keluaran (12% × DPP 11/12)</span><span className="tabular-nums">{formatRupiah(ppnKeluaran)}</span></div>
                                    <div className="flex justify-between border-b border-[#E2E8F0] py-2"><span className="text-[#5B6B82]">PPN Masukan</span><span className="tabular-nums">{formatRupiah(ppnMasukan)}</span></div>
                                    <div className="flex justify-between py-2 font-semibold"><span>Net (Setor / Refund)</span><span className={classNames('tabular-nums', (ppnNet ?? 0) >= 0 ? 'text-[#1D4E9E]' : 'text-[#15803D]')}>{formatRupiah(ppnNet)}</span></div>
                                </div>
                            </Card>
                            <Card title="PPh 23 Terkutip (Customer)">
                                <p className="text-2xl font-semibold tabular-nums text-[#0F172A]">{formatRupiah(pph23Kutip)}</p>
                                <p className="text-xs text-[#5B6B82]">Ditahan customer, dicatat sebagai kewajiban pajak.</p>
                            </Card>
                        </div>
                    </Col>
                    <Col xs={24} xl={16}>
                        <Card title="Buku Pajak Ringkas (PPh 21/23/4(2))">
                            <Table dataSource={withholdings as any[]} rowKey="id" pagination={false} size="small" scroll={{ x: 1100 }}
                                columns={[
                                    { title: 'Jenis', dataIndex: 'type', key: 'type', render: (t: string) => <span className="font-medium uppercase text-[#0F172A]">{t}</span> },
                                    { title: 'Tanggal', dataIndex: 'date', key: 'date', render: (t: string) => formatDate(t) },
                                    { title: 'Dasar', dataIndex: 'base_amount', key: 'base_amount', align: 'right' as const, render: (v: number) => <span className="tabular-nums">{formatRupiah(v)}</span> },
                                    { title: 'Tarif', dataIndex: 'rate', key: 'rate', align: 'right' as const, render: (v: number) => <span className="tabular-nums">{v}%</span> },
                                    { title: 'Pajak', dataIndex: 'tax_amount', key: 'tax_amount', align: 'right' as const, render: (v: number) => <span className="font-semibold tabular-nums text-[#1D4E9E]">{formatRupiah(v)}</span> },
                                    { title: 'Lawan Transaksi', dataIndex: 'counterparty', key: 'counterparty', render: (t: string) => <span className="text-[#5B6B82]">{t}</span> },
                                    { title: 'Status', dataIndex: 'status', key: 'status', render: (s: string) => <Badge tone={STATUS_TONES[s] ?? 'neutral'}>{statusLabel(s)}</Badge> },
                                    { title: '', key: 'actions', align: 'right' as const, render: (_: any, r: any) => canManage && r.status === 'tercatat' && <button type="button" onClick={() => router.post(`/keuangan/pajak/${r.id}/setor`, {}, { preserveScroll: true })} className="btn btn-secondary btn-sm">Setor {'\u2192'}</button> },
                                ]}
                            />
                        </Card>
                    </Col>
                </Row>
            )}
            {tab === 'payroll' && (
                <div className="space-y-4">
                    <Card
                        title="Pembayaran Gaji (Payroll)"
                        description="Sumber data & perhitungan sama dengan modul Payroll. Hanya slip berstatus Disetujui yang dapat dibayarkan; pembayaran otomatis membuat jurnal, mutasi kas/bank, dan memotong cicilan kasbon."
                        actions={
                            <div className="flex flex-wrap items-center gap-2">
                                <Input
                                    type="month"
                                    className="w-40"
                                    value={payrollMonth}
                                    onChange={(e) => e.target.value && router.get('/keuangan', { tab: 'payroll', month: e.target.value }, { preserveState: true, preserveScroll: true })}
                                />
                                <a href={`/payroll/export?month=${payrollMonth}&jenis=pph`}><Button icon={<FileText size={14} />}>PPh 21 CSV</Button></a>
                                <a href={`/payroll/export?month=${payrollMonth}&jenis=bpjs`}><Button icon={<FileText size={14} />}>BPJS CSV</Button></a>
                                <a href={`/payroll?month=${payrollMonth}`}><Button>Buka Modul Payroll</Button></a>
                            </div>
                        }
                    >
                        <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                            <StatCard label="Gaji Siap Dibayar" value={formatRupiah(payrollSummary.ready_amount ?? 0)} sub={`${payrollSummary.ready_count ?? 0} slip disetujui · ${payrollMonth}`} tone="warning" />
                            <StatCard label="Gaji Sudah Dibayar" value={formatRupiah(payrollSummary.paid_amount ?? 0)} sub={`${payrollSummary.paid_count ?? 0} slip dibayar`} tone="success" />
                            <StatCard label="PPh 21 Periode" value={formatRupiah(payrollSummary.pph21 ?? 0)} sub="Ditanggung perusahaan (gross-up)" tone="neutral" />
                            <StatCard label="Beban BPJS Perusahaan" value={formatRupiah(payrollSummary.bpjs_company ?? 0)} sub="BPJS Kesehatan + Ketenagakerjaan" tone="info" />
                        </div>

                        {(payrollEntries ?? []).length === 0 ? (
                            <div className="rounded-xl border border-dashed border-[#E2E8F0] bg-[#F8FAFC] px-4 py-8 text-center">
                                <p className="text-sm font-medium text-[#0F172A]">Belum ada slip disetujui untuk periode {payrollMonth}</p>
                                <p className="mt-1 text-xs text-[#5B6B82]">
                                    {payrollPeriod?.status === 'posted'
                                        ? `Periode ${payrollMonth} sudah diposting.`
                                        : 'Generate & setujui slip di modul Payroll terlebih dahulu, lalu kembali ke tab ini untuk pembayaran.'}
                                </p>
                                <a href={`/payroll?month=${payrollMonth}`} className="mt-3 inline-block"><Button type="primary">Buka Modul Payroll</Button></a>
                            </div>
                        ) : (
                            <div className="overflow-x-auto">
                                <Table
                                    dataSource={payrollEntries as any[]}
                                    rowKey="id"
                                    size="small"
                                    pagination={(payrollEntries ?? []).length > 12 ? { pageSize: 12, showSizeChanger: false } : false}
                                    scroll={{ x: 1120 }}
                                    columns={[
                                        { title: 'ID', dataIndex: 'id', key: 'id', width: 64, render: (v: number) => <span className="font-mono text-xs text-[#5B6B82]">#{v}</span> },
                                        {
                                            title: 'Pekerja', key: 'person',
                                            render: (_: any, r: any) => (
                                                <div>
                                                    <p className="font-medium text-[#0F172A]">{r.person_name}</p>
                                                    <p className="text-xs text-[#5B6B82]">{r.category} · {r.employment_type}</p>
                                                </div>
                                            ),
                                        },
                                        { title: 'Tipe', dataIndex: 'type', key: 'type', render: (t: string) => <Badge tone={t === 'THR' ? 'warning' : t === 'Bonus' ? 'info' : 'neutral'}>{t ?? 'Gaji'}</Badge> },
                                        { title: 'Gaji Bersih', dataIndex: 'total', key: 'total', align: 'right' as const, render: (v: number) => <span className="font-semibold tabular-nums text-[#0F172A]">{formatRupiah(v)}</span> },
                                        { title: 'PPh 21', dataIndex: 'pph21', key: 'pph21', align: 'right' as const, render: (v: number) => <span className="tabular-nums text-[#5B6B82]">{formatRupiah(v)}</span> },
                                        { title: 'BPJS', key: 'bpjs', align: 'right' as const, render: (_: any, r: any) => <span className="tabular-nums text-[#5B6B82]">{formatRupiah(Number(r.bpjs_kes_kar ?? 0) + Number(r.bpjs_tk_kar ?? 0))}</span> },
                                        { title: 'Status', dataIndex: 'status', key: 'status', render: (s: string) => <Badge tone={s === 'Dibayar' ? 'success' : 'warning'}>{s}</Badge> },
                                        {
                                            title: 'Dibayar', key: 'paid',
                                            render: (_: any, r: any) => r.paid_at
                                                ? <span className="text-xs text-[#5B6B82]">{formatDate(r.paid_at)}{r.paid_method ? ` · ${r.paid_method}` : ''}{r.paid_ref ? ` · ${r.paid_ref}` : ''}</span>
                                                : <span className="text-xs text-[#9AA3B2]">-</span>,
                                        },
                                        {
                                            title: 'Aksi', key: 'actions', align: 'right' as const,
                                            render: (_: any, r: any) => r.status === 'Disetujui'
                                                ? (canManage ? (
                                                    <PrimaryButton
                                                        onClick={() => setPayrollPayTarget({
                                                            id: r.id,
                                                            type: r.type,
                                                            person_name: r.person_name,
                                                            total: r.total,
                                                            net: r.net,
                                                            pph21: r.pph21,
                                                            kasbon_pot: r.kasbon_pot,
                                                            status: r.status,
                                                        })}
                                                        icon={<Wallet size={14} />}
                                                    >
                                                        Bayar
                                                    </PrimaryButton>
                                                ) : <span className="text-xs text-[#5B6B82]">Menunggu Finance</span>)
                                                : <span className="text-xs text-[#15803D]">Sudah dibayar</span>,
                                        },
                                    ]}
                                />
                            </div>
                        )}
                    </Card>
                </div>
            )}

            {tab === 'rab' && (
                <div className="space-y-4">
                    <Card
                        title={`RAB Belanja Rutin - ${rabPeriod ?? ''}`}
                        description="Rencana Anggaran Biaya per akun beban. Realisasi dihitung dari jurnal debit akun pada periode berjalan."
                        actions={
                            <div className="flex flex-wrap items-center gap-2">
                                <Input
                                    type="month"
                                    className="w-40"
                                    value={rabPeriod}
                                    onChange={(e) => e.target.value && router.get('/keuangan', { tab: 'rab', period: e.target.value }, { preserveState: true, preserveScroll: true })}
                                />
                                {canManage && (
                                    <PrimaryButton
                                        onClick={() => {
                                            setEditBudget(null);
                                            budgetForm.setData({ name: '', period: rabPeriod ?? new Date().toISOString().slice(0, 7), notes: '', lines: [{ account_id: '', description: '', amount: '' }] });
                                            budgetForm.clearErrors();
                                            setModal('rab');
                                        }}
                                        icon={<Plus size={14} />}
                                    >
                                        Tambah RAB
                                    </PrimaryButton>
                                )}
                            </div>
                        }
                    >
                        {(rabBudgets ?? []).length === 0 ? (
                            <div className="rounded-xl border border-dashed border-[#E2E8F0] bg-[#F8FAFC] px-4 py-8 text-center">
                                <p className="text-sm font-medium text-[#0F172A]">Belum ada RAB untuk periode {rabPeriod}</p>
                                <p className="mt-1 text-xs text-[#5B6B82]">Tambahkan anggaran per akun beban, lalu bandingkan dengan realisasi jurnal.</p>
                            </div>
                        ) : (
                            <div className="space-y-4">
                                {(rabBudgets as any[]).map((b) => (
                                    <div key={b.id} className="rounded-xl border border-[#E2E8F0]">
                                        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3">
                                            <div>
                                                <p className="text-sm font-semibold text-[#0F172A]">{b.name}</p>
                                                <p className="text-xs text-[#5B6B82]">Periode {b.period}{b.notes ? ` · ${b.notes}` : ''}</p>
                                            </div>
                                            <div className="flex flex-wrap items-center gap-3">
                                                <div className="text-right">
                                                    <p className="text-[11px] text-[#5B6B82]">Anggaran</p>
                                                    <p className="font-mono text-sm font-semibold tabular-nums text-[#0F172A]">{formatRupiah(b.total)}</p>
                                                </div>
                                                <div className="text-right">
                                                    <p className="text-[11px] text-[#5B6B82]">Realisasi</p>
                                                    <p className="font-mono text-sm font-semibold tabular-nums text-[#0B223D]">{formatRupiah(b.real)}</p>
                                                </div>
                                                <div className="text-right">
                                                    <p className="text-[11px] text-[#5B6B82]">Sisa</p>
                                                    <p className={`font-mono text-sm font-semibold tabular-nums ${b.remain < 0 ? 'text-[#1D4E9E]' : 'text-[#15803D]'}`}>{formatRupiah(b.remain)}</p>
                                                </div>
                                                {canManage && (
                                                    <div className="flex gap-1.5">
                                                        <Button
                                                            size="small"
                                                            icon={<Pencil size={12} />}
                                                            onClick={() => {
                                                                setEditBudget(b);
                                                                budgetForm.setData({
                                                                    name: b.name,
                                                                    period: b.period,
                                                                    notes: b.notes ?? '',
                                                                    lines: (b.lines ?? []).map((l: any) => ({ account_id: String(l.account_id), description: l.description ?? '', amount: String(l.amount ?? 0) })),
                                                                });
                                                                budgetForm.clearErrors();
                                                                setModal('rab');
                                                            }}
                                                        >
                                                            Edit
                                                        </Button>
                                                        <Button size="small" danger icon={<Trash2 size={12} />} onClick={() => setConfirmDel({ url: `/keuangan/rab/${b.id}`, label: `RAB ${b.name}` })} />
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                        <div className="overflow-x-auto">
                                            <Table
                                                dataSource={b.lines ?? []}
                                                rowKey="id"
                                                size="small"
                                                pagination={false}
                                                columns={[
                                                    { title: 'Akun', key: 'account', render: (_: any, l: any) => <span className="font-mono text-xs text-[#5B6B82]">{l.account_code} · {l.account_name}</span> },
                                                    { title: 'Uraian', dataIndex: 'description', key: 'description', render: (v: string) => v || '-' },
                                                    { title: 'Anggaran', dataIndex: 'amount', key: 'amount', align: 'right' as const, render: (v: number) => <span className="tabular-nums">{formatRupiah(v)}</span> },
                                                    { title: 'Realisasi', dataIndex: 'real', key: 'real', align: 'right' as const, render: (v: number) => <span className="tabular-nums">{formatRupiah(v)}</span> },
                                                    { title: 'Sisa', dataIndex: 'remain', key: 'remain', align: 'right' as const, render: (v: number) => <span className={v < 0 ? 'font-semibold tabular-nums text-[#1D4E9E]' : 'tabular-nums text-[#0F172A]'}>{formatRupiah(v)}</span> },
                                                ]}
                                            />
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </Card>
                </div>
            )}

            {tab === 'tutup_buku' && (
                <div className="space-y-4">
                    <Card
                        title="Tutup Buku & Kunci Periode"
                        description="Menutup buku akan mengunci seluruh jurnal pada periode tersebut. Snapshot kondisi keuangan (laba rugi, kas & bank, piutang, hutang, neraca) diarsipkan dan tidak berubah walau ada transaksi sesudahnya."
                    >
                        {canManage ? (
                            <div className="flex flex-wrap items-end gap-3">
                                <div>
                                    <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Periode</label>
                                    <Input type="month" className="w-44" value={closingPeriod} onChange={(e) => setClosingPeriod(e.target.value)} />
                                </div>
                                <div>
                                    <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Jenis Tutup Buku</label>
                                    <Select
                                        className="w-44"
                                        value={closingType}
                                        onChange={(v) => setClosingType(v)}
                                        options={[
                                            { value: 'month', label: 'Tutup Bulan' },
                                            { value: 'year', label: 'Tutup Tahun' },
                                        ]}
                                    />
                                </div>
                                <PrimaryButton
                                    onClick={() => {
                                        if (window.confirm(`Tutup buku ${closingType === 'year' ? `tahun ${String(closingPeriod).slice(0, 4)}` : `periode ${closingPeriod}`}? Jurnal pada periode ini akan dikunci.`)) {
                                            router.post('/keuangan/tutup-buku', { period: closingPeriod, type: closingType }, { preserveScroll: true });
                                        }
                                    }}
                                    icon={<BookOpen size={14} />}
                                >
                                    Tutup Buku
                                </PrimaryButton>
                            </div>
                        ) : (
                            <p className="text-sm text-[#5B6B82]">Hanya Finance / Direktur yang dapat menutup atau membuka periode.</p>
                        )}
                        {(closedPeriods ?? []).length > 0 && (
                            <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-[#5B6B82]">
                                <span>Periode terkunci:</span>
                                {(closedPeriods as any[]).map((p: any, i: number) => (
                                    <Badge key={i} tone="danger">{p.type === 'year' ? `Tahun ${String(p.period).slice(0, 4)}` : p.period}</Badge>
                                ))}
                            </div>
                        )}
                    </Card>

                    <Card title="Riwayat Tutup Buku" description="Arsip snapshot kondisi keuangan saat periode ditutup.">
                        {(periodClosures ?? []).length === 0 ? (
                            <p className="text-sm text-[#5B6B82]">Belum ada arsip tutup buku.</p>
                        ) : (
                            <div className="overflow-x-auto">
                                <Table
                                    dataSource={periodClosures as any[]}
                                    rowKey="id"
                                    size="small"
                                    pagination={false}
                                    scroll={{ x: 960 }}
                                    columns={[
                                        { title: 'Periode', dataIndex: 'period', key: 'period', render: (v: string, r: any) => <span className="font-medium text-[#0F172A]">{r.type === 'year' ? `Tahun ${String(v).slice(0, 4)}` : v}</span> },
                                        { title: 'Jenis', dataIndex: 'type', key: 'type', render: (v: string) => <Badge tone={v === 'year' ? 'info' : 'neutral'}>{v === 'year' ? 'Tahun' : 'Bulan'}</Badge> },
                                        { title: 'Status', dataIndex: 'status', key: 'status', render: (v: string) => <Badge tone={v === 'closed' ? 'success' : 'warning'}>{v === 'closed' ? 'Terkunci' : 'Dibuka'}</Badge> },
                                        { title: 'Ditutup', key: 'closed', render: (_: any, r: any) => <span className="text-xs text-[#5B6B82]">{r.closed_at ? formatDateTime(r.closed_at) : '-'}{r.closed_by ? ` · ${r.closed_by}` : ''}</span> },
                                        { title: 'Laba Periode', key: 'laba', align: 'right' as const, render: (_: any, r: any) => <span className="tabular-nums">{formatRupiah(r.snapshot?.labaRugi?.labaPeriode ?? 0)}</span> },
                                        { title: 'Kas & Bank', key: 'kas', align: 'right' as const, render: (_: any, r: any) => <span className="tabular-nums">{formatRupiah(r.snapshot?.kasBank?.total ?? 0)}</span> },
                                        {
                                            title: 'Aksi', key: 'actions', align: 'right' as const,
                                            render: (_: any, r: any) => (
                                                <div className="flex justify-end gap-1.5">
                                                    <Button size="small" onClick={() => { setBudgetDetail(r); setModal('budgetDetail'); }}>Detail</Button>
                                                    {canManage && r.status === 'closed' && (
                                                        <Button size="small" danger onClick={() => { if (window.confirm(`Buka kunci periode ${r.period}?`)) router.post(`/keuangan/tutup-buku/${r.id}/buka`, {}, { preserveScroll: true }); }}>
                                                            Buka Kunci
                                                        </Button>
                                                    )}
                                                </div>
                                            ),
                                        },
                                    ]}
                                />
                            </div>
                        )}
                    </Card>
                </div>
            )}


            {tab === 'aset' && (
                <Row gutter={[20, 20]}>
                    <Col xs={24} xl={16}>
                        <Card title="Aset Tetap" actions={canManage && <PrimaryButton onClick={() => setModal('addAsset')}><Plus size={14} className="inline me-1" /> Aset Baru</PrimaryButton>}>
                            <Table dataSource={assets as any[]} rowKey="id" pagination={false} size="small" scroll={{ x: 1000 }}
                                columns={[
                                    { title: 'Nama', dataIndex: 'name', key: 'name', render: (t: string) => <span className="font-medium text-[#0F172A]">{t}</span> },
                                    { title: 'Kategori', dataIndex: 'category', key: 'category', render: (t: string) => <span className="capitalize text-[#5B6B82]">{t}</span> },
                                    { title: 'Perolehan', dataIndex: 'acquisition_cost', key: 'acquisition_cost', align: 'right' as const, render: (v: number) => <span className="tabular-nums">{formatRupiah(v)}</span> },
                                    { title: 'Umur', dataIndex: 'useful_life_months', key: 'useful_life_months', render: (v: number) => <span className="text-[#5B6B82]">{v} bln</span> },
                                    { title: 'Akum. Susut', key: 'accumulated_depreciation', align: 'right' as const, render: (_: any, r: any) => <span className="tabular-nums">{formatRupiah(r.accumulated_depreciation)}</span> },
                                    { title: 'Nilai Buku', key: 'book_value', align: 'right' as const, render: (_: any, r: any) => <span className="font-semibold tabular-nums">{formatRupiah(r.acquisition_cost - r.accumulated_depreciation)}</span> },
                                    { title: 'Kelola', key: 'actions', render: (_: any, r: any) => canManage && (
                                        <div className="flex gap-2 text-xs font-medium">
                                            <button type="button" onClick={() => { setEditTarget(r); editAssetForm.setData({ name: r.name, category: r.category, acquisition_cost: String(r.acquisition_cost), acquisition_date: String(r.acquisition_date ?? '').slice(0, 10), useful_life_months: String(r.useful_life_months), salvage_value: String(r.salvage_value ?? 0), status: r.status ?? 'aktif' }); setModal('editAsset'); }} className="btn btn-secondary btn-sm">Edit</button>
                                            <button type="button" onClick={() => setConfirmDel({ url: `/keuangan/aset/${r.id}`, label: `aset ${r.name}` })} className="btn btn-secondary btn-sm">Hapus</button>
                                        </div>
                                    ) },
                                ]}
                            />
                        </Card>
                    </Col>
                    <Col xs={24} xl={8}>
                        <Card title="Penyusutan" description="Penyusutan garis lurus bulanan, otomatis menjadi jurnal.">
                            {canManage && <PrimaryButton onClick={() => router.post('/keuangan/depreciation', {}, { preserveScroll: true })}>Hitung Penyusutan Periode Berjalan</PrimaryButton>}
                            <p className="mt-3 text-xs text-[#5B6B82]">Debit 5500 Beban Penyusutan {'\u00b7'} Kredit 1399 Akumulasi Penyusutan.</p>
                        </Card>
                    </Col>
                </Row>
            )}

            {tab === 'akun' && (
                <>
                <FilterPanel
                    title="Cari Akun"
                    hint="Cari berdasarkan kode, nama, atau tipe akun"
                    activeCount={accountQuery.trim() ? 1 : 0}
                    onReset={() => setAccountQuery('')}
                    actions={canManage ? (
                        <PrimaryButton onClick={() => setModal('addAccount')}>
                            <Plus size={14} className="inline me-1" /> Akun Baru
                        </PrimaryButton>
                    ) : undefined}
                >
                    <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
                        <FilterField label="Kata kunci">
                            <Input
                                allowClear
                                value={accountQuery}
                                onChange={(e) => setAccountQuery(e.target.value)}
                                prefix={<Search size={15} className="text-[#8796AA]" />}
                                placeholder="Kode, nama, atau tipe akun…"
                                className="w-full"
                                aria-label="Cari akun"
                            />
                        </FilterField>
                        <p className="text-xs text-[#5B6B82] sm:pb-2.5 sm:text-right">
                            {formatNumber(filteredAccounts.length)} dari {formatNumber((accounts ?? []).length)} akun
                        </p>
                    </div>
                </FilterPanel>
                <Card title="Bagan Akun (COA)">
                    <Table dataSource={accountTreeRows} rowKey="key" pagination={false} size="small" scroll={{ x: 860 }}
                        locale={{ emptyText: accountQuery ? 'Akun tidak ditemukan.' : 'Belum ada akun.' }}
                        rowClassName={(r: any) => (r.kind === 'group' ? 'bg-[#F8FAFC]' : '')}
                        columns={[
                            {
                                title: 'Kode & Nama Akun', key: 'account', width: 400,
                                onCell: (r: any) => ({ colSpan: r.kind === 'group' ? 4 : 1 }),
                                render: (_: any, r: any) => {
                                    if (r.kind === 'group') {
                                        return (
                                            <div className="flex items-center gap-2 py-0.5">
                                                <span className="font-mono text-sm font-bold text-[#1D4E9E]">{r.groupCode}</span>
                                                <span className="text-xs text-[#8796AA]">· {formatNumber(r.count)} akun</span>
                                            </div>
                                        );
                                    }
                                    return (
                                        <div className="flex items-center whitespace-nowrap">
                                            <span aria-hidden="true" className="select-none whitespace-pre font-mono text-xs leading-6 text-[#94A3B8]">{r.prefix}</span>
                                            <span className="font-mono text-[13px] font-medium text-[#1D4E9E]">{r.account.code}</span>
                                            <span className="ml-2.5 text-[#0F172A]">{r.account.name}</span>
                                        </div>
                                    );
                                },
                            },
                            {
                                title: 'Tipe', key: 'type', width: 130,
                                onCell: (r: any) => ({ colSpan: r.kind === 'group' ? 0 : 1 }),
                                render: (_: any, r: any) => (
                                    r.kind === 'group' ? null : (
                                        <Badge tone="neutral">{ACCOUNT_TYPE_LABELS[r.account.type] ?? r.account.type}</Badge>
                                    )
                                ),
                            },
                            {
                                title: 'Saldo Normal', key: 'normal_balance', width: 130,
                                onCell: (r: any) => ({ colSpan: r.kind === 'group' ? 0 : 1 }),
                                render: (_: any, r: any) => (
                                    r.kind === 'group' ? null : (
                                        <span className="text-xs text-[#5B6B82]">
                                            {r.account.normal_balance === 'credit' ? 'Kredit' : 'Debit'}
                                        </span>
                                    )
                                ),
                            },
                            {
                                title: 'Kelola', key: 'actions', align: 'right' as const, width: 150,
                                onCell: (r: any) => ({ colSpan: r.kind === 'group' ? 0 : 1 }),
                                render: (_: any, r: any) => (canManage && r.kind === 'account' ? (
                                    <div className="flex justify-end gap-2 text-xs font-medium">
                                        <button type="button" onClick={() => { setEditTarget(r.account); editAccountForm.setData({ code: r.account.code, name: r.account.name, type: r.account.type }); setModal('editAccount'); }} className="btn btn-secondary btn-sm">Edit</button>
                                        <button type="button" onClick={() => setConfirmDel({ url: `/keuangan/akun/${r.account.id}`, label: `akun ${r.account.code} - ${r.account.name}` })} className="btn btn-secondary btn-sm">Hapus</button>
                                    </div>
                                ) : null),
                            },
                        ]}
                    />
                </Card>
                </>
            )}

            {/* ===== MODALS ===== */}
            <Modal
                show={modal === 'invoice'}
                onClose={() => setModal(null)}
                maxWidth="4xl"
                title="Buat Invoice Jasa"
                description="PPN dihitung dari DPP (11/12 subtotal) dan ditambahkan ke total. PPh dipotong dari nilai jasa dan mengurangi total tagihan. Faktur Pajak hanya dicatat nomornya, sistem tidak menerbitkan Faktur Pajak."
                footer={
                    <>
                        <SecondaryButton type="button" onClick={() => setModal(null)}>Batal</SecondaryButton>
                        <PrimaryButton type="submit" form="invoice-form" loading={invoiceForm.processing} disabled={invoiceForm.processing}>Simpan Invoice</PrimaryButton>
                    </>
                }
            >
                <form id="invoice-form" onSubmit={submitInvoice} className="p-4 sm:p-6">
                    <FormErrors errors={invoiceForm.errors} />
                    <InvoiceFormFields
                        data={invoiceForm.data as unknown as InvoiceFormData}
                        setData={invoiceForm.setData as any}
                        customers={customerList}
                        voyagesList={voyagesList ?? []}
                        serviceCatalog={serviceCatalog ?? []}
                        onCustomerCreated={handleCustomerCreated}
                    />
                </form>
            </Modal>

            <Modal
                show={modal === 'bill'}
                onClose={() => setModal(null)}
                maxWidth="3xl"
                title="Buat Bill (Hutang)"
                description="Termasuk jasa assist kolong jembatan (beban yang dibayar perusahaan)."
                footer={
                    <>
                        <SecondaryButton type="button" onClick={() => setModal(null)}>Batal</SecondaryButton>
                        <PrimaryButton type="submit" form="bill-form" loading={billForm.processing} disabled={billForm.processing}>Simpan Bill</PrimaryButton>
                    </>
                }
            >
                <form id="bill-form" onSubmit={submitBill} className="p-4 sm:p-6">
                    <FormErrors errors={billForm.errors} />
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                            <label className="text-xs font-medium text-[#5B6B82]">Supplier *</label>
                            <Select className="mt-1 w-full" value={billForm.data.supplier_id || undefined} onChange={(v) => billForm.setData('supplier_id', v)} placeholder="Pilih supplier"
                                options={(suppliers ?? []).map((s: any) => ({ value: String(s.id), label: s.name }))}
                            />
                        </div>
                        <div>
                            <label className="text-xs font-medium text-[#5B6B82]">Kategori *</label>
                            <Select className="mt-1 w-full" value={billForm.data.category} onChange={(v) => billForm.setData('category', v)}
                                options={[{ value: 'assist', label: 'Jasa Assist Kolong Jembatan' }, { value: 'sparepart', label: 'sparepart' }, { value: 'drydock', label: 'drydock' }, { value: 'bbm', label: 'bbm' }, { value: 'jasa_bengkel', label: 'jasa_bengkel' }, { value: 'sewa', label: 'sewa' }, { value: 'lainnya', label: 'lainnya' }]}
                            />
                        </div>
                    </div>
                    <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
                        <div>
                            <label className="text-xs font-medium text-[#5B6B82]">Tanggal *</label>
                            <Input type="date" className="mt-1 w-full" value={billForm.data.issue_date} onChange={(e) => billForm.setData('issue_date', e.target.value)} />
                        </div>
                        <div>
                            <label className="text-xs font-medium text-[#5B6B82]">Jatuh Tempo</label>
                            <Input type="date" className="mt-1 w-full" value={billForm.data.due_date} onChange={(e) => billForm.setData('due_date', e.target.value)} />
                        </div>
                        <div>
                            <label className="text-xs font-medium text-[#5B6B82]">Tertaut Voyage</label>
                            <Select className="mt-1 w-full" value={billForm.data.voyage_id || undefined} onChange={(v) => billForm.setData('voyage_id', v)} placeholder="Tanpa voyage" allowClear
                                options={(voyagesList ?? []).map((v: any) => ({ value: String(v.id), label: v.voyage_code }))}
                            />
                        </div>
                    </div>
                    <div className="mt-4 sm:max-w-xs">
                        <label className="text-xs font-medium text-[#5B6B82]">PPh Dipotong</label>
                        <Select className="mt-1 w-full" value={billForm.data.pph_type || undefined} onChange={(v) => billForm.setData('pph_type', v)} placeholder="Tidak dipotong" allowClear
                            options={[{ value: 'pph23', label: 'PPh 23 (2%)' }, { value: 'pph4(2)', label: 'PPh 4(2) (2,5%)' }]}
                        />
                    </div>
                    <div className="mt-5">
                        <label className="text-xs font-medium text-[#5B6B82]">Rincian</label>
                        <div className="mt-2 space-y-2">
                            {billForm.data.items.map((item, idx) => (
                                <div key={idx} className="grid grid-cols-1 gap-2 sm:grid-cols-12 sm:items-center">
                                    <div className="sm:col-span-8">
                                        <Select className="w-full" value={item.description || undefined} placeholder="Pilih rincian biaya" onChange={(v) => billForm.setData('items', billForm.data.items.map((p, i) => i === idx ? { ...p, description: v } : p))}
                                            options={(serviceCatalog ?? []).filter((s: any) => s.kind === 'biaya').map((s: any) => ({ value: s.name, label: s.name }))}
                                        />
                                    </div>
                                    <div className="sm:col-span-4">
                                        <PriceInput value={item.amount} onChange={(e) => billForm.setData('items', billForm.data.items.map((p, i) => i === idx ? { ...p, amount: e.target.value } : p))} className="w-full" />
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                </form>
            </Modal>

            <Modal
                show={modal === 'payInvoice' || modal === 'payBill'}
                onClose={() => { setModal(null); setPayTarget(null); }}
                maxWidth="xl"
                title={`Bayar ${payTarget?.label ?? ''}`}
                description={`Sisa tagihan: ${formatRupiah(payTarget?.sisa)}`}
                footer={
                    <>
                        <SecondaryButton type="button" onClick={() => { setModal(null); setPayTarget(null); }}>Batal</SecondaryButton>
                        <PrimaryButton type="submit" form="pay-form" loading={payForm.processing} disabled={payForm.processing}>Simpan Pembayaran</PrimaryButton>
                    </>
                }
            >
                <form id="pay-form" onSubmit={submitPay} className="p-4 sm:p-6">
                    <FormErrors errors={payForm.errors} />
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                            <label className="text-xs font-medium text-[#5B6B82]">Jumlah Bruto *</label>
                            <PriceInput max={payTarget?.sisa} value={payForm.data.amount} onChange={(e) => payForm.setData('amount', e.target.value)} className="mt-1 block w-full" />
                        </div>
                        <div>
                            <label className="text-xs font-medium text-[#5B6B82]">Potongan / Biaya Bank</label>
                            <PriceInput min="0" value={payForm.data.bank_fee} onChange={(e) => payForm.setData('bank_fee', e.target.value)} placeholder="0" className="mt-1 block w-full" />
                        </div>
                        <div className="sm:col-span-2">
                            <label className="text-xs font-medium text-[#5B6B82]">Akun Kas/Bank *</label>
                            <Select className="mt-1 w-full" value={payForm.data.cash_account_id || undefined} onChange={(v) => payForm.setData('cash_account_id', v)} placeholder="Pilih akun kas/bank"
                                options={(cashAccounts ?? []).map((c: any) => ({ value: String(c.id), label: `${c.name} (${formatRupiah(c.balance)})` }))}
                            />
                        </div>
                        {(Number(payForm.data.amount) > 0 || Number(payForm.data.bank_fee) > 0) && (
                            <div className="rounded-lg border border-[#E2E8F0] bg-[#F3F6FA] px-3 py-2 text-xs sm:col-span-2">
                                <div className="flex justify-between"><span className="text-[#5B6B82]">Bruto</span><span className="font-mono font-medium text-[#0F172A]">{formatRupiah(Number(payForm.data.amount))}</span></div>
                                <div className="flex justify-between text-[#B45309]"><span>Potongan bank</span><span className="font-mono">- {formatRupiah(Number(payForm.data.bank_fee ?? 0))}</span></div>
                                <div className="mt-1 flex justify-between border-t border-[#E2E8F0] pt-1 font-semibold"><span className="text-[#0F172A]">{modal === 'payInvoice' ? 'Bersih diterima' : 'Total dikeluarkan'}</span><span className="font-mono text-[#1D4E9E]">{formatRupiah(modal === 'payInvoice' ? Math.max(0, Number(payForm.data.amount) - Number(payForm.data.bank_fee ?? 0)) : Number(payForm.data.amount) + Number(payForm.data.bank_fee ?? 0))}</span></div>
                            </div>
                        )}
                    </div>
                    <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
                        <div>
                            <label className="text-xs font-medium text-[#5B6B82]">Tanggal *</label>
                            <Input type="date" className="mt-1 w-full" value={payForm.data.date} onChange={(e) => payForm.setData('date', e.target.value)} />
                        </div>
                        <div>
                            <label className="text-xs font-medium text-[#5B6B82]">Metode</label>
                            <Select className="mt-1 w-full" value={payForm.data.method} onChange={(v) => payForm.setData('method', v)}
                                options={[{ value: 'transfer', label: 'Transfer' }, { value: 'cash', label: 'Tunai' }, { value: 'giro', label: 'Cek / BG (Giro)' }]}
                            />
                        </div>
                        <div>
                            <label className="text-xs font-medium text-[#5B6B82]">No. Cek / BG</label>
                            <Input className="mt-1 w-full" value={payForm.data.cheque_number} onChange={(e) => payForm.setData('cheque_number', e.target.value)} placeholder="mis. BG 123456" />
                        </div>
                    </div>
                </form>
            </Modal>

            <Modal
                show={modal === 'cash'}
                onClose={() => setModal(null)}
                maxWidth="xl"
                title="Transaksi Kas & Bank"
                description="Catat transaksi kas masuk atau keluar beserta biaya bank bila ada."
                footer={
                    <>
                        <SecondaryButton type="button" onClick={() => setModal(null)}>Batal</SecondaryButton>
                        <PrimaryButton type="submit" form="cash-form" loading={cashForm.processing} disabled={cashForm.processing}>Simpan</PrimaryButton>
                    </>
                }
            >
                <form id="cash-form" onSubmit={submitCash} className="p-4 sm:p-6">
                    <FormErrors errors={cashForm.errors} />
                    <div className="space-y-4">
                        <div>
                            <label className="text-xs font-medium text-[#5B6B82]">Akun *</label>
                            <Select className="mt-1 w-full" value={cashForm.data.cash_account_id || undefined} onChange={(v) => cashForm.setData('cash_account_id', v)} placeholder="Pilih akun"
                                options={(cashAccounts ?? []).map((c: any) => ({ value: String(c.id), label: c.name }))}
                            />
                        </div>
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                            <div>
                                <label className="text-xs font-medium text-[#5B6B82]">Arah *</label>
                                <Select className="mt-1 w-full" value={cashForm.data.direction} onChange={(v) => cashForm.setData('direction', v)}
                                    options={[{ value: 'out', label: 'Keluar' }, { value: 'in', label: 'Masuk' }]}
                                />
                            </div>
                            <div>
                                <label className="text-xs font-medium text-[#5B6B82]">Kategori</label>
                                <Select className="mt-1 w-full" value={cashForm.data.category} onChange={(v) => cashForm.setData('category', v)}
                                    options={['lainnya', 'bbm', 'gaji', 'pajak', 'servis', 'pendapatan'].map((c) => ({ value: c, label: c }))}
                                />
                            </div>
                            <div>
                                <label className="text-xs font-medium text-[#5B6B82]">Jumlah Bruto *</label>
                                <PriceInput value={cashForm.data.amount} onChange={(e) => cashForm.setData('amount', e.target.value)} className="mt-1 block w-full" />
                            </div>
                            <div>
                                <label className="text-xs font-medium text-[#5B6B82]">Biaya Bank</label>
                                <PriceInput min="0" value={cashForm.data.bank_fee} onChange={(e) => cashForm.setData('bank_fee', e.target.value)} placeholder="0" className="mt-1 block w-full" />
                            </div>
                            <div className="sm:col-span-2">
                                <label className="text-xs font-medium text-[#5B6B82]">Tanggal *</label>
                                <Input type="date" className="mt-1 w-full" value={cashForm.data.date} onChange={(e) => cashForm.setData('date', e.target.value)} />
                            </div>
                        </div>
                    </div>
                </form>
            </Modal>

            <Modal
                show={modal === 'journal'}
                onClose={() => setModal(null)}
                maxWidth="3xl"
                title="Jurnal Manual"
                description="Total debit harus sama dengan total kredit sebelum jurnal dapat disimpan."
                footer={
                    <>
                        <SecondaryButton type="button" onClick={() => setModal(null)}>Batal</SecondaryButton>
                        <PrimaryButton type="submit" form="journal-form" loading={journalForm.processing} disabled={journalForm.processing}>Simpan Jurnal</PrimaryButton>
                    </>
                }
            >
                <form id="journal-form" onSubmit={submitJournal} className="p-4 sm:p-6">
                    <FormErrors errors={journalForm.errors} />
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                            <label className="text-xs font-medium text-[#5B6B82]">Tanggal *</label>
                            <Input type="date" className="mt-1 w-full" value={journalForm.data.entry_date} onChange={(e) => journalForm.setData('entry_date', e.target.value)} />
                        </div>
                        <div>
                            <label className="text-xs font-medium text-[#5B6B82]">Memo *</label>
                            <Input className="mt-1 w-full" value={journalForm.data.memo} onChange={(e) => journalForm.setData('memo', e.target.value)} />
                        </div>
                    </div>
                    <div className="mt-4">
                        <div className="mb-2 flex items-center justify-between">
                            <label className="text-xs font-medium text-[#5B6B82]">Baris Jurnal</label>
                            <button type="button" onClick={() => journalForm.setData('lines', [...journalForm.data.lines, { account: '1001', debit: '', credit: '' }])} className="text-xs font-medium text-[#1D4E9E] hover:underline">+ Tambah baris</button>
                        </div>
                        <div className="space-y-2">
                            {journalForm.data.lines.map((line, idx) => (
                                <div key={idx} className="grid grid-cols-1 gap-2 rounded-xl border border-[#E2E8F0] p-2 sm:grid-cols-12 sm:items-center sm:border-0 sm:p-0">
                                    <div className="sm:col-span-6">
                                        <Select className="w-full" value={line.account} placeholder="Pilih akun" onChange={(v) => journalForm.setData('lines', journalForm.data.lines.map((p, i) => i === idx ? { ...p, account: v } : p))}
                                            options={(accounts ?? bbAccounts ?? []).map((a: any) => ({ value: a.code, label: `${a.code} - ${a.name}` }))}
                                        />
                                    </div>
                                    <div className="sm:col-span-3">
                                        <PriceInput placeholder="Debit" value={line.debit} onChange={(e) => journalForm.setData('lines', journalForm.data.lines.map((p, i) => i === idx ? { ...p, debit: e.target.value } : p))} className="w-full" />
                                    </div>
                                    <div className="sm:col-span-3">
                                        <PriceInput placeholder="Kredit" value={line.credit} onChange={(e) => journalForm.setData('lines', journalForm.data.lines.map((p, i) => i === idx ? { ...p, credit: e.target.value } : p))} className="w-full" />
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                </form>
            </Modal>

            {/* ===== MODALS CRUD ===== */}
            <Modal
                show={modal === 'editInvoice'}
                onClose={closeEdit}
                maxWidth="4xl"
                title={`Edit Invoice ${editTarget?.number ?? ''}`}
                description="Hanya invoice tanpa pembayaran. PPN ditambahkan ke total, PPh dipotong dari nilai jasa. Jurnal dan catatan PPh ditulis ulang otomatis."
                footer={
                    <>
                        <SecondaryButton type="button" onClick={closeEdit}>Batal</SecondaryButton>
                        <PrimaryButton type="submit" form="edit-invoice-form" loading={editInvoiceForm.processing} disabled={editInvoiceForm.processing}>Simpan & Tulis Ulang Jurnal</PrimaryButton>
                    </>
                }
            >
                <form id="edit-invoice-form" onSubmit={submitEditInvoice} className="p-4 sm:p-6">
                    <FormErrors errors={editInvoiceForm.errors} />
                    <InvoiceFormFields
                        data={editInvoiceForm.data as unknown as InvoiceFormData}
                        setData={editInvoiceForm.setData as any}
                        customers={customerList}
                        voyagesList={voyagesList ?? []}
                        serviceCatalog={serviceCatalog ?? []}
                        onCustomerCreated={handleCustomerCreated}
                    />
                </form>
            </Modal>

            <Modal
                show={modal === 'editBill'}
                onClose={closeEdit}
                maxWidth="3xl"
                title={`Edit Bill ${editTarget?.number ?? ''}`}
                description="Hanya bill tanpa pembayaran. Jurnal ditulis ulang otomatis."
                footer={
                    <>
                        <SecondaryButton type="button" onClick={closeEdit}>Batal</SecondaryButton>
                        <PrimaryButton type="submit" form="edit-bill-form" loading={editBillForm.processing} disabled={editBillForm.processing}>Simpan & Tulis Ulang Jurnal</PrimaryButton>
                    </>
                }
            >
                <form id="edit-bill-form" onSubmit={submitEditBill} className="p-4 sm:p-6">
                    <FormErrors errors={editBillForm.errors} />
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                            <label className="text-xs font-medium text-[#5B6B82]">Supplier *</label>
                            <Select className="mt-1 w-full" value={editBillForm.data.supplier_id || undefined} onChange={(v) => editBillForm.setData('supplier_id', v)} placeholder="Pilih supplier"
                                options={(suppliers ?? []).map((s: any) => ({ value: String(s.id), label: s.name }))}
                            />
                        </div>
                        <div>
                            <label className="text-xs font-medium text-[#5B6B82]">Kategori *</label>
                            <Select className="mt-1 w-full" value={editBillForm.data.category} onChange={(v) => editBillForm.setData('category', v)}
                                options={[{ value: 'assist', label: 'Jasa Assist Kolong Jembatan' }, { value: 'sparepart', label: 'sparepart' }, { value: 'drydock', label: 'drydock' }, { value: 'bbm', label: 'bbm' }, { value: 'jasa_bengkel', label: 'jasa_bengkel' }, { value: 'sewa', label: 'sewa' }, { value: 'lainnya', label: 'lainnya' }]}
                            />
                        </div>
                    </div>
                    <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
                        <div>
                            <label className="text-xs font-medium text-[#5B6B82]">Tanggal *</label>
                            <Input type="date" className="mt-1 w-full" value={editBillForm.data.issue_date} onChange={(e) => editBillForm.setData('issue_date', e.target.value)} />
                        </div>
                        <div>
                            <label className="text-xs font-medium text-[#5B6B82]">Jatuh Tempo</label>
                            <Input type="date" className="mt-1 w-full" value={editBillForm.data.due_date} onChange={(e) => editBillForm.setData('due_date', e.target.value)} />
                        </div>
                        <div>
                            <label className="text-xs font-medium text-[#5B6B82]">PPh Dipotong</label>
                            <Select className="mt-1 w-full" value={editBillForm.data.pph_type || undefined} onChange={(v) => editBillForm.setData('pph_type', v)} placeholder="Tidak dipotong" allowClear
                                options={[{ value: 'pph23', label: 'PPh 23 (2%)' }, { value: 'pph4(2)', label: 'PPh 4(2) (2,5%)' }]}
                            />
                        </div>
                        <div>
                            <label className="text-xs font-medium text-[#5B6B82]">Deskripsi *</label>
                            <Input className="mt-1 w-full" value={editBillForm.data.items[0].description} onChange={(e) => editBillForm.setData('items', [{ ...editBillForm.data.items[0], description: e.target.value }])} />
                        </div>
                        <div>
                            <label className="text-xs font-medium text-[#5B6B82]">Nilai (Rp) *</label>
                            <PriceInput value={editBillForm.data.items[0].amount} onChange={(e) => editBillForm.setData('items', [{ ...editBillForm.data.items[0], amount: e.target.value }])} className="mt-1 block w-full" />
                        </div>
                    </div>
                </form>
            </Modal>

            <Modal
                show={modal === 'editCash'}
                onClose={closeEdit}
                maxWidth="xl"
                title="Edit Transaksi Kas Manual"
                description="Saldo kas dan jurnal disesuaikan otomatis. Transaksi dari invoice atau bill tidak dapat diedit di sini."
                footer={
                    <>
                        <SecondaryButton type="button" onClick={closeEdit}>Batal</SecondaryButton>
                        <PrimaryButton type="submit" form="edit-cash-form" loading={editCashForm.processing} disabled={editCashForm.processing}>Simpan</PrimaryButton>
                    </>
                }
            >
                <form id="edit-cash-form" onSubmit={submitEditCash} className="p-4 sm:p-6">
                    <FormErrors errors={editCashForm.errors} />
                    <div className="space-y-4">
                        <div>
                            <label className="text-xs font-medium text-[#5B6B82]">Akun Kas/Bank *</label>
                            <Select className="mt-1 w-full" value={editCashForm.data.cash_account_id || undefined} onChange={(v) => editCashForm.setData('cash_account_id', v)}
                                options={(cashAccounts ?? []).map((c: any) => ({ value: String(c.id), label: c.name }))}
                            />
                        </div>
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                            <div>
                                <label className="text-xs font-medium text-[#5B6B82]">Arah *</label>
                                <Select className="mt-1 w-full" value={editCashForm.data.direction} onChange={(v) => editCashForm.setData('direction', v)}
                                    options={[{ value: 'in', label: 'Masuk' }, { value: 'out', label: 'Keluar' }]}
                                />
                            </div>
                            <div>
                                <label className="text-xs font-medium text-[#5B6B82]">Kategori</label>
                                <Select className="mt-1 w-full" value={editCashForm.data.category} onChange={(v) => editCashForm.setData('category', v)}
                                    options={['lainnya', 'bbm', 'gaji', 'pajak', 'servis', 'pendapatan'].map((c) => ({ value: c, label: c }))}
                                />
                            </div>
                            <div>
                                <label className="text-xs font-medium text-[#5B6B82]">Jumlah *</label>
                                <PriceInput value={editCashForm.data.amount} onChange={(e) => editCashForm.setData('amount', e.target.value)} className="mt-1 block w-full" />
                            </div>
                            <div>
                                <label className="text-xs font-medium text-[#5B6B82]">Tanggal *</label>
                                <Input type="date" className="mt-1 w-full" value={editCashForm.data.date} onChange={(e) => editCashForm.setData('date', e.target.value)} />
                            </div>
                        </div>
                    </div>
                </form>
            </Modal>

            <Modal
                show={modal === 'editJournal'}
                onClose={closeEdit}
                maxWidth="3xl"
                title="Edit Jurnal Manual"
                description="Jurnal lama dihapus dan ditulis ulang. Total debit harus sama dengan total kredit."
                footer={
                    <>
                        <SecondaryButton type="button" onClick={closeEdit}>Batal</SecondaryButton>
                        <PrimaryButton type="submit" form="edit-journal-form" loading={editJournalForm.processing} disabled={editJournalForm.processing}>Tulis Ulang</PrimaryButton>
                    </>
                }
            >
                <form id="edit-journal-form" onSubmit={submitEditJournal} className="p-4 sm:p-6">
                    <FormErrors errors={editJournalForm.errors} />
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                            <label className="text-xs font-medium text-[#5B6B82]">Tanggal *</label>
                            <Input type="date" className="mt-1 w-full" value={editJournalForm.data.entry_date} onChange={(e) => editJournalForm.setData('entry_date', e.target.value)} />
                        </div>
                        <div>
                            <label className="text-xs font-medium text-[#5B6B82]">Memo *</label>
                            <Input className="mt-1 w-full" value={editJournalForm.data.memo} onChange={(e) => editJournalForm.setData('memo', e.target.value)} />
                        </div>
                    </div>
                    <div className="mt-4 space-y-2">
                        {editJournalForm.data.lines.map((line, idx) => (
                            <div key={idx} className="grid grid-cols-1 gap-2 rounded-xl border border-[#E2E8F0] p-2 sm:grid-cols-12 sm:items-center sm:border-0 sm:p-0">
                                <div className="sm:col-span-6">
                                    <Select className="w-full" value={line.account} placeholder="Pilih akun" onChange={(v) => editJournalForm.setData('lines', editJournalForm.data.lines.map((p, i) => i === idx ? { ...p, account: v } : p))}
                                        options={(bbAccounts ?? accounts ?? []).map((a: any) => ({ value: a.code, label: `${a.code} - ${a.name}` }))}
                                    />
                                </div>
                                <div className="sm:col-span-3">
                                    <PriceInput placeholder="Debit" value={line.debit} onChange={(e) => editJournalForm.setData('lines', editJournalForm.data.lines.map((p, i) => i === idx ? { ...p, debit: e.target.value } : p))} className="w-full" />
                                </div>
                                <div className="sm:col-span-3">
                                    <PriceInput placeholder="Kredit" value={line.credit} onChange={(e) => editJournalForm.setData('lines', editJournalForm.data.lines.map((p, i) => i === idx ? { ...p, credit: e.target.value } : p))} className="w-full" />
                                </div>
                            </div>
                        ))}
                    </div>
                </form>
            </Modal>

            <Modal
                show={modal === 'addAsset'}
                onClose={() => setModal(null)}
                maxWidth="2xl"
                title="Aset Tetap Baru"
                description="Aset akan disusutkan otomatis sesuai umur manfaat."
                footer={
                    <>
                        <SecondaryButton type="button" onClick={() => setModal(null)}>Batal</SecondaryButton>
                        <PrimaryButton type="submit" form="asset-form" loading={assetForm.processing} disabled={assetForm.processing}>Simpan Aset</PrimaryButton>
                    </>
                }
            >
                <form id="asset-form" onSubmit={submitAsset} className="p-4 sm:p-6">
                    <FormErrors errors={assetForm.errors} />
                    <div className="space-y-4">
                        <div>
                            <label className="text-xs font-medium text-[#5B6B82]">Nama *</label>
                            <Input className="mt-1 w-full" value={assetForm.data.name} onChange={(e) => assetForm.setData('name', e.target.value)} />
                        </div>
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                            <div>
                                <label className="text-xs font-medium text-[#5B6B82]">Kategori</label>
                                <Select className="mt-1 w-full" value={assetForm.data.category} onChange={(v) => assetForm.setData('category', v)}
                                    options={['kapal', 'tongkang', 'peralatan', 'kendaraan', 'bangunan', 'lainnya'].map((c) => ({ value: c, label: c }))}
                                />
                            </div>
                            <div>
                                <label className="text-xs font-medium text-[#5B6B82]">Nilai Perolehan *</label>
                                <PriceInput value={assetForm.data.acquisition_cost} onChange={(e) => assetForm.setData('acquisition_cost', e.target.value)} className="mt-1 block w-full" />
                            </div>
                            <div>
                                <label className="text-xs font-medium text-[#5B6B82]">Tanggal Perolehan *</label>
                                <Input type="date" className="mt-1 w-full" value={assetForm.data.acquisition_date} onChange={(e) => assetForm.setData('acquisition_date', e.target.value)} />
                            </div>
                            <div>
                                <label className="text-xs font-medium text-[#5B6B82]">Umur (bulan) *</label>
                                <NumericInput value={assetForm.data.useful_life_months} onChange={(e) => assetForm.setData('useful_life_months', e.target.value)} className="mt-1 block w-full" />
                            </div>
                            <div className="sm:col-span-2">
                                <label className="text-xs font-medium text-[#5B6B82]">Nilai Sisa</label>
                                <PriceInput value={assetForm.data.salvage_value} onChange={(e) => assetForm.setData('salvage_value', e.target.value)} className="mt-1 block w-full" />
                            </div>
                        </div>
                    </div>
                </form>
            </Modal>

            <Modal
                show={modal === 'editAsset'}
                onClose={closeEdit}
                maxWidth="2xl"
                title={`Edit Aset - ${editTarget?.name ?? ''}`}
                footer={
                    <>
                        <SecondaryButton type="button" onClick={closeEdit}>Batal</SecondaryButton>
                        <PrimaryButton type="submit" form="edit-asset-form" loading={editAssetForm.processing} disabled={editAssetForm.processing}>Simpan</PrimaryButton>
                    </>
                }
            >
                <form id="edit-asset-form" onSubmit={submitEditAsset} className="p-4 sm:p-6">
                    <FormErrors errors={editAssetForm.errors} />
                    <div className="space-y-4">
                        <div>
                            <label className="text-xs font-medium text-[#5B6B82]">Nama *</label>
                            <Input className="mt-1 w-full" value={editAssetForm.data.name} onChange={(e) => editAssetForm.setData('name', e.target.value)} />
                        </div>
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                            <div>
                                <label className="text-xs font-medium text-[#5B6B82]">Kategori</label>
                                <Select className="mt-1 w-full" value={editAssetForm.data.category} onChange={(v) => editAssetForm.setData('category', v)}
                                    options={['kapal', 'tongkang', 'peralatan', 'kendaraan', 'bangunan', 'lainnya'].map((c) => ({ value: c, label: c }))}
                                />
                            </div>
                            <div>
                                <label className="text-xs font-medium text-[#5B6B82]">Nilai Perolehan *</label>
                                <PriceInput value={editAssetForm.data.acquisition_cost} onChange={(e) => editAssetForm.setData('acquisition_cost', e.target.value)} className="mt-1 block w-full" />
                            </div>
                            <div>
                                <label className="text-xs font-medium text-[#5B6B82]">Tanggal Perolehan *</label>
                                <Input type="date" className="mt-1 w-full" value={editAssetForm.data.acquisition_date} onChange={(e) => editAssetForm.setData('acquisition_date', e.target.value)} />
                            </div>
                            <div>
                                <label className="text-xs font-medium text-[#5B6B82]">Umur (bulan) *</label>
                                <NumericInput value={editAssetForm.data.useful_life_months} onChange={(e) => editAssetForm.setData('useful_life_months', e.target.value)} className="mt-1 block w-full" />
                            </div>
                            <div>
                                <label className="text-xs font-medium text-[#5B6B82]">Nilai Sisa</label>
                                <PriceInput value={editAssetForm.data.salvage_value} onChange={(e) => editAssetForm.setData('salvage_value', e.target.value)} className="mt-1 block w-full" />
                            </div>
                            <div>
                                <label className="text-xs font-medium text-[#5B6B82]">Status</label>
                                <Select className="mt-1 w-full" value={editAssetForm.data.status} onChange={(v) => editAssetForm.setData('status', v)}
                                    options={[{ value: 'aktif', label: 'Aktif' }, { value: 'disposal', label: 'Disposal' }]}
                                />
                            </div>
                        </div>
                    </div>
                </form>
            </Modal>

            <Modal
                show={modal === 'addSchedule'}
                onClose={() => setModal(null)}
                maxWidth="xl"
                title="Entri Jadwal Bayar Manual"
                description="Catat rencana pembayaran yang belum tercakup invoice atau bill."
                footer={
                    <>
                        <SecondaryButton type="button" onClick={() => setModal(null)}>Batal</SecondaryButton>
                        <PrimaryButton type="submit" form="schedule-form" loading={scheduleForm.processing} disabled={scheduleForm.processing}>Simpan</PrimaryButton>
                    </>
                }
            >
                <form id="schedule-form" onSubmit={submitSchedule} className="p-4 sm:p-6">
                    <FormErrors errors={scheduleForm.errors} />
                    <div className="space-y-4">
                        <div>
                            <label className="text-xs font-medium text-[#5B6B82]">Deskripsi *</label>
                            <Input className="mt-1 w-full" value={scheduleForm.data.description} onChange={(e) => scheduleForm.setData('description', e.target.value)} placeholder="mis. Sewa gudang bulan depan" />
                        </div>
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                            <div>
                                <label className="text-xs font-medium text-[#5B6B82]">Jumlah *</label>
                                <PriceInput value={scheduleForm.data.amount} onChange={(e) => scheduleForm.setData('amount', e.target.value)} className="mt-1 block w-full" />
                            </div>
                            <div>
                                <label className="text-xs font-medium text-[#5B6B82]">Jatuh Tempo *</label>
                                <Input type="date" className="mt-1 w-full" value={scheduleForm.data.due_date} onChange={(e) => scheduleForm.setData('due_date', e.target.value)} />
                            </div>
                        </div>
                    </div>
                </form>
            </Modal>

            <Modal
                show={modal === 'editSchedule'}
                onClose={closeEdit}
                maxWidth="xl"
                title="Edit Jadwal Bayar"
                footer={
                    <>
                        <SecondaryButton type="button" onClick={closeEdit}>Batal</SecondaryButton>
                        <PrimaryButton type="submit" form="edit-schedule-form" loading={editScheduleForm.processing} disabled={editScheduleForm.processing}>Simpan</PrimaryButton>
                    </>
                }
            >
                <form id="edit-schedule-form" onSubmit={submitEditSchedule} className="p-4 sm:p-6">
                    <FormErrors errors={editScheduleForm.errors} />
                    <div className="space-y-4">
                        <div>
                            <label className="text-xs font-medium text-[#5B6B82]">Deskripsi *</label>
                            <Input className="mt-1 w-full" value={editScheduleForm.data.description} onChange={(e) => editScheduleForm.setData('description', e.target.value)} />
                        </div>
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                            <div>
                                <label className="text-xs font-medium text-[#5B6B82]">Jumlah *</label>
                                <PriceInput value={editScheduleForm.data.amount} onChange={(e) => editScheduleForm.setData('amount', e.target.value)} className="mt-1 block w-full" />
                            </div>
                            <div>
                                <label className="text-xs font-medium text-[#5B6B82]">Jatuh Tempo *</label>
                                <Input type="date" className="mt-1 w-full" value={editScheduleForm.data.due_date} onChange={(e) => editScheduleForm.setData('due_date', e.target.value)} />
                            </div>
                            <div>
                                <label className="text-xs font-medium text-[#5B6B82]">Status</label>
                                <Select className="mt-1 w-full" value={editScheduleForm.data.status} onChange={(v) => editScheduleForm.setData('status', v)}
                                    options={['menunggu', 'lunas', 'telat'].map((s) => ({ value: s, label: s }))}
                                />
                            </div>
                        </div>
                    </div>
                </form>
            </Modal>

            <Modal
                show={modal === 'addAccount'}
                onClose={() => setModal(null)}
                maxWidth="lg"
                title="Akun COA Baru"
                description="Tambahkan akun ke bagan akun agar dapat dipakai pada jurnal."
                footer={
                    <>
                        <SecondaryButton type="button" onClick={() => setModal(null)}>Batal</SecondaryButton>
                        <PrimaryButton type="submit" form="account-form" loading={accountForm.processing} disabled={accountForm.processing}>Simpan Akun</PrimaryButton>
                    </>
                }
            >
                <form id="account-form" onSubmit={submitAccount} className="p-4 sm:p-6">
                    <FormErrors errors={accountForm.errors} />
                    <div className="space-y-4">
                        <div>
                            <label className="text-xs font-medium text-[#5B6B82]">Kode *</label>
                            <Input className="mt-1 w-full" value={accountForm.data.code} onChange={(e) => accountForm.setData('code', e.target.value)} placeholder="mis. 5700" />
                        </div>
                        <div>
                            <label className="text-xs font-medium text-[#5B6B82]">Nama *</label>
                            <Input className="mt-1 w-full" value={accountForm.data.name} onChange={(e) => accountForm.setData('name', e.target.value)} />
                        </div>
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                            <div>
                                <label className="text-xs font-medium text-[#5B6B82]">Tipe</label>
                                <Select className="mt-1 w-full" value={accountForm.data.type} onChange={(v) => accountForm.setData('type', v)}
                                    options={['asset', 'liability', 'equity', 'revenue', 'expense'].map((t) => ({ value: t, label: t }))}
                                />
                            </div>
                            <div className="flex items-end pb-1">
                                <label className="flex items-center gap-2 text-sm">
                                    <Checkbox checked={accountForm.data.is_cash} onChange={(e) => accountForm.setData('is_cash', e.target.checked)} />
                                    Akun kas/bank
                                </label>
                            </div>
                        </div>
                    </div>
                </form>
            </Modal>

            <Modal
                show={modal === 'editAccount'}
                onClose={closeEdit}
                maxWidth="lg"
                title={`Edit Akun - ${editTarget?.code ?? ''}`}
                footer={
                    <>
                        <SecondaryButton type="button" onClick={closeEdit}>Batal</SecondaryButton>
                        <PrimaryButton type="submit" form="edit-account-form" loading={editAccountForm.processing} disabled={editAccountForm.processing}>Simpan</PrimaryButton>
                    </>
                }
            >
                <form id="edit-account-form" onSubmit={submitEditAccount} className="p-4 sm:p-6">
                    <FormErrors errors={editAccountForm.errors} />
                    <div className="space-y-4">
                        <div>
                            <label className="text-xs font-medium text-[#5B6B82]">Kode *</label>
                            <Input className="mt-1 w-full" value={editAccountForm.data.code} onChange={(e) => editAccountForm.setData('code', e.target.value)} />
                        </div>
                        <div>
                            <label className="text-xs font-medium text-[#5B6B82]">Nama *</label>
                            <Input className="mt-1 w-full" value={editAccountForm.data.name} onChange={(e) => editAccountForm.setData('name', e.target.value)} />
                        </div>
                        <div>
                            <label className="text-xs font-medium text-[#5B6B82]">Tipe</label>
                            <Select className="mt-1 w-full" value={editAccountForm.data.type} onChange={(v) => editAccountForm.setData('type', v)}
                                options={['asset', 'liability', 'equity', 'revenue', 'expense'].map((t) => ({ value: t, label: t }))}
                            />
                        </div>
                    </div>
                </form>
            </Modal>

            <Modal
                show={modal === 'editPayrollEntry'}
                onClose={closeEdit}
                maxWidth="xl"
                title={`Edit Entri Payroll - ${editTarget?.person_name ?? ''}`}
                description="Hanya periode draft. PPh 21 dihitung ulang otomatis (tarif UU HPP)."
                footer={
                    <>
                        <SecondaryButton type="button" onClick={closeEdit}>Batal</SecondaryButton>
                        <PrimaryButton type="submit" form="payroll-entry-form" loading={payrollEntryForm.processing} disabled={payrollEntryForm.processing}>Simpan</PrimaryButton>
                    </>
                }
            >
                <form id="payroll-entry-form" onSubmit={submitEditPayrollEntry} className="p-4 sm:p-6">
                    <FormErrors errors={payrollEntryForm.errors} />
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                            <label className="text-xs font-medium text-[#5B6B82]">Gaji Pokok *</label>
                            <PriceInput value={payrollEntryForm.data.gaji_pokok} onChange={(e) => payrollEntryForm.setData('gaji_pokok', e.target.value)} className="mt-1 block w-full" />
                        </div>
                        <div>
                            <label className="text-xs font-medium text-[#5B6B82]">Tunjangan</label>
                            <PriceInput value={payrollEntryForm.data.tunjangan} onChange={(e) => payrollEntryForm.setData('tunjangan', e.target.value)} className="mt-1 block w-full" />
                        </div>
                        <div>
                            <label className="text-xs font-medium text-[#5B6B82]">Borongan/Insentif</label>
                            <PriceInput value={payrollEntryForm.data.borongan_insentif} onChange={(e) => payrollEntryForm.setData('borongan_insentif', e.target.value)} className="mt-1 block w-full" />
                        </div>
                        <div>
                            <label className="text-xs font-medium text-[#5B6B82]">Potongan Lain</label>
                            <PriceInput value={payrollEntryForm.data.potongan_lain} onChange={(e) => payrollEntryForm.setData('potongan_lain', e.target.value)} className="mt-1 block w-full" />
                        </div>
                        <div>
                            <label className="text-xs font-medium text-[#5B6B82]">BPJS</label>
                            <PriceInput value={payrollEntryForm.data.bpjs} onChange={(e) => payrollEntryForm.setData('bpjs', e.target.value)} className="mt-1 block w-full" />
                        </div>
                    </div>
                </form>
            </Modal>

            <Modal
                show={modal === 'po'}
                onClose={() => setModal(null)}
                maxWidth="5xl"
                title="Purchase Order Baru"
                description="Nomor PO terbit otomatis ({seq}/PO-BT/TB/{bulan romawi}/{tahun}). Unit kapal kosong berarti PO Umum."
                footer={
                    <>
                        <SecondaryButton type="button" onClick={() => setModal(null)}>Batal</SecondaryButton>
                        <PrimaryButton type="submit" form="po-form" loading={poForm.processing} disabled={poForm.processing}>Terbitkan PO</PrimaryButton>
                    </>
                }
            >
                <form id="po-form" onSubmit={submitPo} className="p-4 sm:p-6">
                    <FormErrors errors={poForm.errors} />
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                            <label className="text-xs font-medium text-[#5B6B82]">Tanggal *</label>
                            <Input type="date" className="mt-1 w-full" value={poForm.data.order_date} onChange={(e) => poForm.setData('order_date', e.target.value)} />
                        </div>
                        <div>
                            <label className="text-xs font-medium text-[#5B6B82]">Supplier *</label>
                            <Select className="mt-1 w-full" value={poForm.data.supplier_id || undefined} onChange={(v) => poForm.setData('supplier_id', v)} placeholder="Pilih supplier"
                                options={(suppliers ?? []).map((s: any) => ({ value: String(s.id), label: s.name }))}
                            />
                        </div>
                        <div>
                            <label className="text-xs font-medium text-[#5B6B82]">Unit Kapal (PO milik kapal)</label>
                            <Select className="mt-1 w-full" value={poForm.data.vessel_id || undefined} onChange={(v) => poForm.setData('vessel_id', v)} placeholder="Umum (kantor)" allowClear
                                options={(vesselsPo ?? []).map((v: any) => ({ value: String(v.id), label: v.vessel_name }))}
                            />
                        </div>
                        <div>
                            <label className="text-xs font-medium text-[#5B6B82]">Dept *</label>
                            <Select className="mt-1 w-full" value={poForm.data.dept} onChange={(v) => poForm.setData('dept', v)}
                                options={['ENGINE', 'DECK', 'HRD', 'OPERATION'].map((d) => ({ value: d, label: d }))}
                            />
                        </div>
                    </div>

                    <div className="mt-5">
                        <div className="flex items-center justify-between gap-2">
                            <label className="text-xs font-medium text-[#5B6B82]">Item *</label>
                            <button type="button" onClick={() => poForm.setData('items', [...poForm.data.items, { item_name: '', item_code: '', qty: '1', unit: 'pcs', price: '' }])} className="text-xs font-medium text-[#1D4E9E] hover:underline">+ Tambah baris item</button>
                        </div>
                        <div className="mt-2 space-y-2">
                            {poForm.data.items.map((row, idx) => (
                                <div key={idx} className="grid grid-cols-2 gap-2 rounded-xl border border-[#E2E8F0] p-2 sm:grid-cols-12 sm:items-center sm:border-0 sm:p-0">
                                    <div className="col-span-2 sm:col-span-4">
                                        <Input placeholder="Nama barang" value={row.item_name} onChange={(e) => poForm.setData('items', poForm.data.items.map((p, i) => i === idx ? { ...p, item_name: e.target.value } : p))} />
                                    </div>
                                    <div className="sm:col-span-2">
                                        <Input placeholder="No. barang" value={row.item_code} onChange={(e) => poForm.setData('items', poForm.data.items.map((p, i) => i === idx ? { ...p, item_code: e.target.value } : p))} />
                                    </div>
                                    <div className="sm:col-span-2">
                                        <NumericInput decimalPlaces={2} placeholder="Qty" value={row.qty} onChange={(e) => poForm.setData('items', poForm.data.items.map((p, i) => i === idx ? { ...p, qty: e.target.value } : p))} className="w-full" />
                                    </div>
                                    <div className="sm:col-span-1">
                                        <Input placeholder="Satuan" value={row.unit} onChange={(e) => poForm.setData('items', poForm.data.items.map((p, i) => i === idx ? { ...p, unit: e.target.value } : p))} />
                                    </div>
                                    <div className="col-span-2 sm:col-span-3">
                                        <PriceInput placeholder="Harga" value={row.price} onChange={(e) => poForm.setData('items', poForm.data.items.map((p, i) => i === idx ? { ...p, price: e.target.value } : p))} className="w-full" />
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                </form>
            </Modal>

            <ConfirmModal
                show={!!confirmDel}
                title="Hapus / batalkan data ini?"
                message={confirmDel ? `${confirmDel.label} - ${confirmDel.note ?? 'Tindakan tercatat di audit trail.'}` : ''}
                processing={busy}
                onClose={() => setConfirmDel(null)}
                onConfirm={() => {
                    if (!confirmDel) return;
                    setBusy(true);
                    router.delete(confirmDel.url, {
                        preserveScroll: true,
                        onFinish: () => { setBusy(false); setConfirmDel(null); },
                    });
                }}
            />
            <Modal
                show={modal === 'rab'}
                onClose={() => { setModal(null); setEditBudget(null); }}
                maxWidth="3xl"
                title={editBudget ? `Edit RAB ${editBudget.name}` : 'Tambah RAB'}
                description="Isi nama RAB, periode, dan rincian akun beban yang dianggarkan."
                footer={
                    <>
                        <SecondaryButton onClick={() => { setModal(null); setEditBudget(null); }}>Batal</SecondaryButton>
                        <PrimaryButton type="submit" form="rab-form" loading={budgetForm.processing}>Simpan RAB</PrimaryButton>
                    </>
                }
            >
                <form id="rab-form" onSubmit={submitBudget} className="space-y-4 p-4 sm:p-6">
                    <FormErrors errors={budgetForm.errors} />
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                        <div className="sm:col-span-2">
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Nama RAB *</label>
                            <Input value={budgetForm.data.name} onChange={(e) => budgetForm.setData('name', e.target.value)} placeholder="cth: RAB Operasional Bulanan" />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Periode *</label>
                            <Input type="month" value={budgetForm.data.period} onChange={(e) => budgetForm.setData('period', e.target.value)} />
                        </div>
                        <div className="sm:col-span-3">
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Catatan</label>
                            <Input value={budgetForm.data.notes} onChange={(e) => budgetForm.setData('notes', e.target.value)} placeholder="Opsional" />
                        </div>
                    </div>
                    <div>
                        <div className="mb-2 flex items-center justify-between">
                            <p className="text-sm font-semibold text-[#0F172A]">Rincian Anggaran</p>
                            <Button
                                size="small"
                                icon={<Plus size={12} />}
                                onClick={() => budgetForm.setData('lines', [...budgetForm.data.lines, { account_id: '', description: '', amount: '' }])}
                            >
                                Tambah Baris
                            </Button>
                        </div>
                        <div className="space-y-2">
                            {(budgetForm.data.lines ?? []).map((line: any, idx: number) => (
                                <div key={idx} className="grid grid-cols-12 gap-2">
                                    <div className="col-span-12 sm:col-span-4">
                                        <Select
                                            className="w-full"
                                            showSearch
                                            optionFilterProp="label"
                                            value={line.account_id || undefined}
                                            onChange={(v) => {
                                                const next = [...budgetForm.data.lines];
                                                next[idx] = { ...next[idx], account_id: String(v ?? '') };
                                                budgetForm.setData('lines', next);
                                            }}
                                            placeholder="Pilih akun beban"
                                            options={(rabAccounts ?? []).map((a: any) => ({ value: String(a.id), label: `${a.code} · ${a.name}` }))}
                                        />
                                    </div>
                                    <div className="col-span-12 sm:col-span-4">
                                        <Input
                                            value={line.description}
                                            placeholder="Uraian"
                                            onChange={(e) => {
                                                const next = [...budgetForm.data.lines];
                                                next[idx] = { ...next[idx], description: e.target.value };
                                                budgetForm.setData('lines', next);
                                            }}
                                        />
                                    </div>
                                    <div className="col-span-10 sm:col-span-3">
                                        <PriceInput
                                            className="w-full"
                                            value={line.amount}
                                            onChange={(e) => {
                                                const next = [...budgetForm.data.lines];
                                                next[idx] = { ...next[idx], amount: e.target.value };
                                                budgetForm.setData('lines', next);
                                            }}
                                        />
                                    </div>
                                    <div className="col-span-2 flex items-center sm:col-span-1 justify-end">
                                        <Button
                                            size="small"
                                            danger
                                            icon={<Trash2 size={12} />}
                                            disabled={(budgetForm.data.lines ?? []).length <= 1}
                                            onClick={() => budgetForm.setData('lines', budgetForm.data.lines.filter((_: any, i: number) => i !== idx))}
                                        />
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                    <div className="flex items-center justify-between rounded-xl bg-[#F3F6FA] px-4 py-3 text-sm">
                        <span className="text-[#5B6B82]">Total Anggaran</span>
                        <span className="font-mono font-semibold tabular-nums text-[#0F172A]">
                            {formatRupiah((budgetForm.data.lines ?? []).reduce((sum: number, l: any) => sum + Number(l.amount || 0), 0))}
                        </span>
                    </div>
                </form>
            </Modal>

            <Modal
                show={modal === 'budgetDetail' && budgetDetail !== null}
                onClose={() => { setModal(null); setBudgetDetail(null); }}
                maxWidth="2xl"
                title={budgetDetail ? `Arsip Tutup Buku - ${budgetDetail.type === 'year' ? `Tahun ${String(budgetDetail.period).slice(0, 4)}` : budgetDetail.period}` : ''}
                footer={<SecondaryButton onClick={() => { setModal(null); setBudgetDetail(null); }}>Tutup</SecondaryButton>}
            >
                {budgetDetail && (
                    <div className="space-y-4 p-4 sm:p-6 text-sm">
                        <dl className="divide-y divide-[#E2E8F0] rounded-xl border border-[#E2E8F0]">
                            <div className="flex justify-between px-4 py-2.5"><dt className="text-[#5B6B82]">Status</dt><dd><Badge tone={budgetDetail.status === 'closed' ? 'success' : 'warning'}>{budgetDetail.status === 'closed' ? 'Terkunci' : 'Dibuka'}</Badge></dd></div>
                            <div className="flex justify-between px-4 py-2.5"><dt className="text-[#5B6B82]">Ditutup</dt><dd className="font-medium">{budgetDetail.closed_at ? formatDateTime(budgetDetail.closed_at) : '-'}{budgetDetail.closed_by ? ` · ${budgetDetail.closed_by}` : ''}</dd></div>
                            <div className="flex justify-between px-4 py-2.5"><dt className="text-[#5B6B82]">Rentang Periode</dt><dd className="font-medium">{budgetDetail.snapshot?.start ?? '-'} s/d {budgetDetail.snapshot?.end ?? '-'}</dd></div>
                            <div className="flex justify-between px-4 py-2.5"><dt className="text-[#5B6B82]">Pendapatan</dt><dd className="tabular-nums">{formatRupiah(budgetDetail.snapshot?.labaRugi?.pendapatan ?? 0)}</dd></div>
                            <div className="flex justify-between px-4 py-2.5"><dt className="text-[#5B6B82]">Beban</dt><dd className="tabular-nums">{formatRupiah(budgetDetail.snapshot?.labaRugi?.beban ?? 0)}</dd></div>
                            <div className="flex justify-between px-4 py-2.5"><dt className="font-semibold text-[#0F172A]">Laba Periode</dt><dd className="font-bold tabular-nums">{formatRupiah(budgetDetail.snapshot?.labaRugi?.labaPeriode ?? 0)}</dd></div>
                            <div className="flex justify-between px-4 py-2.5"><dt className="text-[#5B6B82]">Kas & Bank</dt><dd className="tabular-nums">{formatRupiah(budgetDetail.snapshot?.kasBank?.total ?? 0)}</dd></div>
                            <div className="flex justify-between px-4 py-2.5"><dt className="text-[#5B6B82]">Piutang Berjalan</dt><dd className="tabular-nums">{formatRupiah(budgetDetail.snapshot?.piutang ?? 0)}</dd></div>
                            <div className="flex justify-between px-4 py-2.5"><dt className="text-[#5B6B82]">Hutang Berjalan</dt><dd className="tabular-nums">{formatRupiah(budgetDetail.snapshot?.hutang ?? 0)}</dd></div>
                            <div className="flex justify-between px-4 py-2.5"><dt className="text-[#5B6B82]">Total Aset / Kewajiban / Ekuitas</dt><dd className="font-medium tabular-nums">{formatRupiah(budgetDetail.snapshot?.neraca?.asset ?? 0)} / {formatRupiah(budgetDetail.snapshot?.neraca?.liability ?? 0)} / {formatRupiah(budgetDetail.snapshot?.neraca?.equity ?? 0)}</dd></div>
                        </dl>
                        {(budgetDetail.snapshot?.kasBank?.accounts ?? []).length > 0 && (
                            <div>
                                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-[#5B6B82]">Rincian Kas & Bank saat ditutup</p>
                                <ul className="space-y-1 rounded-xl bg-[#F3F6FA] p-3 text-xs">
                                    {(budgetDetail.snapshot.kasBank.accounts as any[]).map((a, i) => (
                                        <li key={i} className="flex justify-between"><span>{a.name}</span><span className="font-mono tabular-nums">{formatRupiah(a.balance ?? 0)}</span></li>
                                    ))}
                                </ul>
                            </div>
                        )}
                    </div>
                )}
            </Modal>

            <PayrollPayModal entry={payrollPayTarget} cashAccounts={cashAccounts} onClose={() => setPayrollPayTarget(null)} />


        </AuthenticatedLayout>
    );
}