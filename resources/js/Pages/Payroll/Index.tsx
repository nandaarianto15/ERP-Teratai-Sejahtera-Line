import Badge, { type BadgeTone } from '@/Components/ui/Badge';
import Card from '@/Components/ui/Card';
import ConfirmModal from '@/Components/ui/ConfirmModal';
import EmptyState from '@/Components/ui/EmptyState';
import FilterPanel, { FilterField } from '@/Components/ui/FilterPanel';
import PageHeader from '@/Components/ui/PageHeader';
import StatCard from '@/Components/ui/StatCard';
import TabNav from '@/Components/ui/TabNav';
import FormErrors from '@/Components/FormErrors';
import Modal from '@/Components/Modal';
import PayrollPayModal, { type PayrollPayEntry } from '@/Components/PayrollPayModal';
import PriceInput from '@/Components/PriceInput';
import PrimaryButton from '@/Components/PrimaryButton';
import SecondaryButton from '@/Components/SecondaryButton';
import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { formatDate, formatNumber, formatRupiah } from '@/lib/format';
import { type PageProps } from '@/types';
import { Head, router, useForm } from '@inertiajs/react';
import { Button, Dropdown, Input, Select as AntSelect, Table } from 'antd';
import {
    ArrowRight,
    Calculator,
    CheckCircle2,
    ChevronDown,
    Download,
    FileText,
    HandCoins,
    Pencil,
    Plus,
    Receipt,
    RotateCcw,
    Search,
    Settings,
    Trash2,
    Wallet,
    WalletCards,
} from 'lucide-react';
import { FormEvent, useMemo, useState } from 'react';

type Entry = Record<string, any>;
type PayrollConfig = Record<string, number>;

const STATUS_TONE: Record<string, BadgeTone> = {
    Draft: 'neutral',
    draft: 'neutral',
    Dihitung: 'info',
    Disetujui: 'warning',
    Dibayar: 'success',
    posted: 'success',
};

const STAGES = ['Draft', 'Dihitung', 'Disetujui', 'Dibayar'] as const;

const CONFIG_FIELDS: Array<{ key: string; label: string; suffix?: string }> = [
    { key: 'pph21_t1_rate', label: 'PPh 21 lapis 1 - tarif', suffix: '%' },
    { key: 'pph21_t1_max', label: 'PPh 21 lapis 1 - batas atas', suffix: 'Rp' },
    { key: 'pph21_t2_rate', label: 'PPh 21 lapis 2 - tarif', suffix: '%' },
    { key: 'pph21_t2_max', label: 'PPh 21 lapis 2 - batas atas', suffix: 'Rp' },
    { key: 'pph21_t3_rate', label: 'PPh 21 lapis 3 - tarif', suffix: '%' },
    { key: 'pph21_t3_max', label: 'PPh 21 lapis 3 - batas atas', suffix: 'Rp' },
    { key: 'pph21_t4_rate', label: 'PPh 21 lapis 4 - tarif', suffix: '%' },
    { key: 'ptkp_tk0', label: 'PTKP TK/0 per tahun', suffix: 'Rp' },
    { key: 'ptkp_k0', label: 'PTKP K/0 per tahun', suffix: 'Rp' },
    { key: 'ptkp_tanggungan', label: 'PTKP tambahan per tanggungan', suffix: 'Rp' },
    { key: 'bpjs_kes_kar', label: 'BPJS Kesehatan - karyawan', suffix: '%' },
    { key: 'bpjs_kes_per', label: 'BPJS Kesehatan - perusahaan', suffix: '%' },
    { key: 'bpjs_tk_kar', label: 'BPJS Ketenagakerjaan - karyawan', suffix: '%' },
    { key: 'bpjs_tk_per', label: 'BPJS Ketenagakerjaan - perusahaan', suffix: '%' },
    { key: 'overtime_div', label: 'Pembagi upah sejam (lembur)', suffix: 'jam' },
];

function todayStr() {
    return new Date().toISOString().slice(0, 10);
}

function downloadCsv(filename: string, rows: Array<Array<string | number>>) {
    const content = '\uFEFF' + rows.map((r) => r.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(';')).join('\r\n');
    const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
}

export default function PayrollIndex({
    month,
    period,
    entries = [],
    stats,
    people = [],
    advances = [],
    periods = [],
    config = {},
    cashAccounts = [],
    canManage = false,
    canPay = false,
}: PageProps<{
    month: string;
    period: { id: number; year_month: string; status: string; posted_at?: string | null };
    entries?: Entry[];
    stats: Record<string, any>;
    people?: Array<Record<string, any>>;
    advances?: Array<Record<string, any>>;
    periods?: Array<Record<string, any>>;
    config?: PayrollConfig;
    configKeys?: Record<string, string>;
    cashAccounts?: Array<{ id: number; name: string; type?: string }>;
    canManage?: boolean;
    canPay?: boolean;
}>) {
    const [tab, setTab] = useState<'Gaji' | 'THR & Bonus' | 'Kasbon'>('Gaji');
    const [stage, setStage] = useState<string>('Semua');
    const [search, setSearch] = useState('');
    const [editEntry, setEditEntry] = useState<Entry | null>(null);
    const [slipEntry, setSlipEntry] = useState<Entry | null>(null);
    const [payEntry, setPayEntry] = useState<PayrollPayEntry | null>(null);
    const [confirm, setConfirm] = useState<{ url: string; label: string } | null>(null);
    const [busy, setBusy] = useState(false);
    const [settingsOpen, setSettingsOpen] = useState(false);
    const [pesangonOpen, setPesangonOpen] = useState(false);
    const [pesangon, setPesangon] = useState({ masaKerja: '5', upah: '6500000' });
    const [bonusFormKey, setBonusFormKey] = useState(0);

    const editForm = useForm<{
        gaji_pokok: string;
        overtime_pay: string;
        deductions_manual: string;
        unpaid_pot: string;
        total: string;
        bonus_note: string;
        allowances: Array<{ label: string; amount: string }>;
    }>({
        gaji_pokok: '',
        overtime_pay: '',
        deductions_manual: '',
        unpaid_pot: '',
        total: '',
        bonus_note: '',
        allowances: [],
    });

    const advanceForm = useForm({
        employee: '',
        date: todayStr(),
        amount: '',
        installment: '500000',
        notes: '',
    });

    const bonusForm = useForm({
        employee: '',
        amount: '',
        note: '',
    });

    const slipForm = useForm({
        received: false,
        date: todayStr(),
    });

    const configForm = useForm<{ config: Record<string, string> }>({ config: {} });

    const personOptions = useMemo(
        () => people.map((p) => ({
            value: `${p.type}:${p.id}`,
            label: `${p.name} - ${p.category} · ${p.employment_type} · ${p.wage_type ?? 'Bulanan'}`,
        })),
        [people],
    );

    const applyMonth = (value: string) => {
        if (!value) return;
        router.get('/payroll', { month: value }, { preserveState: true, preserveScroll: true });
    };

    const gajiRows = useMemo(() => entries.filter((e) => (e.type ?? 'Gaji') === 'Gaji'), [entries]);
    const otherRows = useMemo(() => entries.filter((e) => ['THR', 'Bonus'].includes(String(e.type))), [entries]);
    const baseRows = tab === 'Gaji' ? gajiRows : otherRows;

    const stageCounts = useMemo(() => {
        const counts: Record<string, number> = { Draft: 0, Dihitung: 0, Disetujui: 0, Dibayar: 0 };
        for (const e of baseRows) {
            const s = e.status === 'draft' ? 'Draft' : e.status === 'posted' ? 'Dibayar' : String(e.status);
            if (s in counts) counts[s] += 1;
        }
        return counts;
    }, [baseRows]);

    const filteredRows = useMemo(() => {
        return baseRows.filter((e) => {
            const s = e.status === 'draft' ? 'Draft' : e.status === 'posted' ? 'Dibayar' : String(e.status);
            if (stage !== 'Semua' && s !== stage) return false;
            if (search.trim()) {
                const q = search.toLowerCase();
                const hay = `${e.person_name} ${e.employment_type} ${e.category} ${e.wage_type} ${e.type}`.toLowerCase();
                if (!hay.includes(q)) return false;
            }
            return true;
        });
    }, [baseRows, stage, search]);

    const gajiStats = stats?.gaji ?? {};
    const otherStats = stats?.other ?? {};

    const generate = (type: 'Gaji' | 'THR') => {
        router.post('/payroll/generate', { month, type }, { preserveScroll: true });
    };

    const transition = (entry: Entry, to: string) => {
        router.post(`/payroll/entries/${entry.id}/transition`, { to }, { preserveScroll: true });
    };

    const bulkTransition = (to: 'Dihitung' | 'Disetujui') => {
        const from = to === 'Dihitung' ? 'Draft' : 'Dihitung';
        const ids = baseRows
            .filter((e) => (e.status === 'draft' ? 'Draft' : e.status) === from)
            .map((e) => e.id);
        if (ids.length === 0) return;
        router.post('/payroll/entries/bulk-transition', { ids, to }, { preserveScroll: true });
    };

    const openEdit = (entry: Entry) => {
        setEditEntry(entry);
        editForm.clearErrors();
        if ((entry.type ?? 'Gaji') === 'Gaji') {
            editForm.setData({
                gaji_pokok: String(entry.gaji_pokok ?? 0),
                overtime_pay: String(entry.overtime_pay ?? 0),
                deductions_manual: String(entry.deductions_manual ?? 0),
                unpaid_pot: String(entry.unpaid_pot ?? 0),
                total: '',
                bonus_note: '',
                allowances: (entry.allowances_json ?? []).length > 0
                    ? (entry.allowances_json ?? []).map((a: any) => ({ label: String(a.label ?? 'Tunjangan'), amount: String(a.amount ?? 0) }))
                    : [{ label: 'Tunjangan', amount: '0' }],
            });
        } else {
            editForm.setData({
                gaji_pokok: '',
                overtime_pay: '',
                deductions_manual: '',
                unpaid_pot: '',
                total: String(entry.total ?? 0),
                bonus_note: String(entry.bonus_note ?? ''),
                allowances: [],
            });
        }
    };

    const submitEdit = (e: FormEvent) => {
        e.preventDefault();
        if (!editEntry) return;
        const type = editEntry.type ?? 'Gaji';
        if (type === 'Gaji') {
            editForm.transform((data) => ({
                gaji_pokok: data.gaji_pokok,
                overtime_pay: data.overtime_pay,
                deductions_manual: data.deductions_manual,
                unpaid_pot: data.unpaid_pot,
                allowances_json: data.allowances
                    .filter((a) => a.label.trim() !== '' || Number(a.amount) > 0)
                    .map((a) => ({ label: a.label.trim() || 'Tunjangan', amount: Number(a.amount || 0) })),
            }));
        } else if (type === 'Bonus') {
            editForm.transform((data) => ({ total: data.total, bonus_note: data.bonus_note }));
        } else {
            editForm.transform((data) => ({ bonus_note: data.bonus_note }));
        }
        editForm.put(`/payroll/entries/${editEntry.id}`, {
            preserveScroll: true,
            onSuccess: () => setEditEntry(null),
        });
    };

    const submitAdvance = (e: FormEvent) => {
        e.preventDefault();
        const [employee_type, employee_id] = advanceForm.data.employee.split(':');
        advanceForm.transform((data) => ({
            employee_type,
            employee_id: Number(employee_id),
            date: data.date,
            amount: data.amount,
            installment: data.installment,
            notes: data.notes,
        }));
        advanceForm.post('/payroll/advances', {
            preserveScroll: true,
            onSuccess: () => advanceForm.setData({ employee: '', date: todayStr(), amount: '', installment: '500000', notes: '' }),
        });
    };

    const submitBonus = (e: FormEvent) => {
        e.preventDefault();
        const [employee_type, employee_id] = bonusForm.data.employee.split(':');
        bonusForm.transform((data) => ({
            month,
            employee_type,
            employee_id: Number(employee_id),
            amount: data.amount,
            note: data.note,
        }));
        bonusForm.post('/payroll/bonus', {
            preserveScroll: true,
            onSuccess: () => {
                bonusForm.setData({ employee: '', amount: '', note: '' });
                setBonusFormKey((k) => k + 1);
            },
        });
    };

    const openSlip = (entry: Entry) => {
        setSlipEntry(entry);
        slipForm.setData({
            received: Boolean(entry.slip_received_at),
            date: entry.slip_received_at ? String(entry.slip_received_at).slice(0, 10) : todayStr(),
        });
        slipForm.clearErrors();
    };

    const submitSlipReceived = (e: FormEvent) => {
        e.preventDefault();
        if (!slipEntry) return;
        slipForm.post(`/payroll/entries/${slipEntry.id}/slip-received`, {
            preserveScroll: true,
            onSuccess: () => setSlipEntry(null),
        });
    };

    const openSettings = () => {
        const values: Record<string, string> = {};
        CONFIG_FIELDS.forEach((f) => {
            values[f.key] = String(config?.[f.key] ?? 0);
        });
        configForm.setData({ config: values });
        configForm.clearErrors();
        setSettingsOpen(true);
    };

    const submitSettings = (e: FormEvent) => {
        e.preventDefault();
        configForm.put('/payroll/settings', {
            preserveScroll: true,
            onSuccess: () => setSettingsOpen(false),
        });
    };

    const pesangonCalc = useMemo(() => {
        const n = Math.max(0, Number(pesangon.masaKerja) || 0);
        const upah = Math.max(0, Number(pesangon.upah) || 0);
        const pesMonths = n < 1 ? 1 : Math.min(9, Math.floor(n) + 1);
        const upmkMonths = n < 3 ? 0 : n < 6 ? 2 : n < 9 ? 3 : n < 12 ? 4 : n < 15 ? 5 : n < 18 ? 6 : n < 21 ? 7 : n < 24 ? 8 : 10;
        const pesangonAmt = pesMonths * upah;
        const upmk = upmkMonths * upah;
        const uph = Math.round(0.15 * (pesangonAmt + upmk));
        return { pesMonths, upmkMonths, pesangon: pesangonAmt, upmk, uph, total: pesangonAmt + upmk + uph };
    }, [pesangon]);

    const exportPesangon = () => {
        downloadCsv('kalkulator-pesangon.csv', [
            ['Komponen', 'Nilai'],
            ['Masa kerja (tahun)', Number(pesangon.masaKerja || 0)],
            ['Upah bulanan', Number(pesangon.upah || 0)],
            [`Pesangon (${pesangonCalc.pesMonths}x upah, maks 9)`, pesangonCalc.pesangon],
            [`UPMK (${pesangonCalc.upmkMonths}x upah)`, pesangonCalc.upmk],
            ['UPH (15% x (pesangon + UPMK))', pesangonCalc.uph],
            ['Total', pesangonCalc.total],
        ]);
    };

    const statusLabel = (entry: Entry) => (entry.status === 'draft' ? 'Draft' : entry.status ?? 'Draft');

    const renderActions = (entry: Entry) => {
        const s = statusLabel(entry);
        return (
            <div className="flex flex-wrap items-center justify-end gap-1.5">
                {s === 'Draft' && canManage && (
                    <>
                        <Button size="small" icon={<Pencil size={12} />} onClick={() => openEdit(entry)}>Edit</Button>
                        <Button size="small" type="primary" onClick={() => transition(entry, 'Dihitung')}>Hitung</Button>
                        <Button size="small" danger icon={<Trash2 size={12} />} onClick={() => setConfirm({ url: `/payroll/entries/${entry.id}`, label: `slip ${entry.person_name}` })} />
                    </>
                )}
                {s === 'Dihitung' && canManage && (
                    <>
                        <Button size="small" type="primary" onClick={() => transition(entry, 'Disetujui')}>Setujui</Button>
                        <Button size="small" icon={<RotateCcw size={12} />} onClick={() => transition(entry, 'Draft')}>Draft</Button>
                        <Button size="small" danger icon={<Trash2 size={12} />} onClick={() => setConfirm({ url: `/payroll/entries/${entry.id}`, label: `slip ${entry.person_name}` })} />
                    </>
                )}
                {s === 'Disetujui' && (
                    canPay ? (
                        <Button
                            size="small"
                            type="primary"
                            icon={<Wallet size={12} />}
                            onClick={() => setPayEntry({
                                id: entry.id,
                                type: entry.type,
                                person_name: entry.person_name,
                                total: entry.total,
                                net: entry.net,
                                pph21: entry.pph21,
                                kasbon_pot: entry.kasbon_pot,
                                status: s,
                            })}
                        >
                            Bayar
                        </Button>
                    ) : (
                        <span className="text-xs text-[#5B6B82]">Menunggu Finance</span>
                    )
                )}
                {s === 'Dihitung' && canManage && (
                    <Button size="small" icon={<RotateCcw size={12} />} onClick={() => transition(entry, 'Draft')}>Kembalikan</Button>
                )}
                {s === 'Disetujui' && canManage && (
                    <Button size="small" icon={<RotateCcw size={12} />} onClick={() => transition(entry, 'Draft')}>Kembalikan</Button>
                )}
                {s !== 'Draft' && (
                    <Button size="small" icon={<Receipt size={12} />} onClick={() => openSlip(entry)}>{s === 'Dibayar' ? 'Slip' : 'Tanda Terima'}</Button>
                )}
                {s === 'Dibayar' && (
                    <Button size="small" icon={<Receipt size={12} />} onClick={() => openSlip(entry)}>Lihat Slip</Button>
                )}
            </div>
        );
    };

    // Hindari duplikasi tombol slip untuk status Dibayar (render satu saja).
    const renderRowActions = (entry: Entry) => {
        const s = statusLabel(entry);
        return (
            <div className="flex flex-wrap items-center justify-end gap-1.5">
                {s === 'Draft' && canManage && (
                    <>
                        <Button size="small" icon={<Pencil size={12} />} onClick={() => openEdit(entry)}>Edit</Button>
                        <Button size="small" type="primary" onClick={() => transition(entry, 'Dihitung')}>Hitung</Button>
                        <Button size="small" danger icon={<Trash2 size={12} />} onClick={() => setConfirm({ url: `/payroll/entries/${entry.id}`, label: `slip ${entry.person_name}` })} />
                    </>
                )}
                {s === 'Dihitung' && canManage && (
                    <>
                        <Button size="small" type="primary" onClick={() => transition(entry, 'Disetujui')}>Setujui</Button>
                        <Button size="small" icon={<RotateCcw size={12} />} onClick={() => transition(entry, 'Draft')}>Draft</Button>
                        <Button size="small" danger icon={<Trash2 size={12} />} onClick={() => setConfirm({ url: `/payroll/entries/${entry.id}`, label: `slip ${entry.person_name}` })} />
                    </>
                )}
                {s === 'Disetujui' && (
                    <>
                        {canPay ? (
                            <Button
                                size="small"
                                type="primary"
                                icon={<Wallet size={12} />}
                                onClick={() => setPayEntry({
                                    id: entry.id,
                                    type: entry.type,
                                    person_name: entry.person_name,
                                    total: entry.total,
                                    net: entry.net,
                                    pph21: entry.pph21,
                                    kasbon_pot: entry.kasbon_pot,
                                    status: s,
                                })}
                            >
                                Bayar
                            </Button>
                        ) : (
                            <span className="text-xs text-[#5B6B82]">Menunggu Finance</span>
                        )}
                        {canManage && (
                            <Button size="small" icon={<RotateCcw size={12} />} onClick={() => transition(entry, 'Draft')}>Kembalikan</Button>
                        )}
                    </>
                )}
                <Button size="small" icon={<Receipt size={12} />} onClick={() => openSlip(entry)}>
                    {s === 'Disetujui' ? 'Slip' : 'Lihat Slip'}
                </Button>
            </div>
        );
    };

    const gajiColumns: any[] = [
        { title: 'ID', dataIndex: 'id', key: 'id', width: 64, render: (v: number) => <span className="font-mono text-xs text-[#5B6B82]">#{v}</span> },
        {
            title: 'Pekerja',
            key: 'person',
            render: (_: any, r: Entry) => (
                <div>
                    <p className="font-medium text-[#0F172A]">{r.person_name}</p>
                    <p className="text-xs text-[#5B6B82]">{r.category} · {r.employment_type} · {r.wage_type}</p>
                </div>
            ),
        },
        { title: 'Pokok', dataIndex: 'gaji_pokok', key: 'gaji_pokok', align: 'right' as const, render: (v: number) => <span className="tabular-nums">{formatRupiah(v)}</span> },
        { title: 'Tunjangan', dataIndex: 'tunjangan', key: 'tunjangan', align: 'right' as const, render: (v: number) => <span className="tabular-nums">{formatRupiah(v)}</span> },
        { title: 'Lembur', dataIndex: 'overtime_pay', key: 'overtime_pay', align: 'right' as const, render: (v: number, r: Entry) => <span className="tabular-nums" title={`${formatNumber(r.overtime_hours, 1)} jam`}>{formatRupiah(v)}</span> },
        { title: 'Kasbon', dataIndex: 'kasbon_pot', key: 'kasbon_pot', align: 'right' as const, render: (v: number) => <span className="tabular-nums">{formatRupiah(v)}</span> },
        { title: 'Pot. Manual', dataIndex: 'deductions_manual', key: 'deductions_manual', align: 'right' as const, render: (v: number, r: Entry) => <span className="tabular-nums" title={`Potongan tidak dibayar ${formatRupiah(r.unpaid_pot ?? 0)}`}>{formatRupiah(v)}</span> },
        { title: 'PPh 21', dataIndex: 'pph21', key: 'pph21', align: 'right' as const, render: (v: number) => <span className="tabular-nums text-[#5B6B82]">{formatRupiah(v)}</span> },
        { title: 'BPJS (Kar)', key: 'bpjs', align: 'right' as const, render: (_: any, r: Entry) => <span className="tabular-nums">{formatRupiah(Number(r.bpjs_kes_kar ?? 0) + Number(r.bpjs_tk_kar ?? 0))}</span> },
        { title: 'Gaji Bersih', dataIndex: 'total', key: 'total', align: 'right' as const, render: (v: number) => <span className="font-semibold tabular-nums text-[#0F172A]">{formatRupiah(v)}</span> },
        { title: 'Status', dataIndex: 'status', key: 'status', width: 110, render: (v: string) => <Badge tone={STATUS_TONE[v] ?? 'neutral'}>{v === 'draft' ? 'Draft' : v}</Badge> },
        { title: 'Aksi', key: 'actions', align: 'right' as const, render: (_: any, r: Entry) => renderRowActions(r) },
    ];

    const otherColumns: any[] = [
        { title: 'ID', dataIndex: 'id', key: 'id', width: 64, render: (v: number) => <span className="font-mono text-xs text-[#5B6B82]">#{v}</span> },
        {
            title: 'Pekerja',
            key: 'person',
            render: (_: any, r: Entry) => (
                <div>
                    <p className="font-medium text-[#0F172A]">{r.person_name}</p>
                    <p className="text-xs text-[#5B6B82]">{r.category} · {r.employment_type}</p>
                </div>
            ),
        },
        { title: 'Tipe', dataIndex: 'type', key: 'type', render: (v: string) => <Badge tone={v === 'THR' ? 'warning' : 'info'}>{v}</Badge> },
        { title: 'Nominal', dataIndex: 'total', key: 'total', align: 'right' as const, render: (v: number) => <span className="font-semibold tabular-nums">{formatRupiah(v)}</span> },
        { title: 'PPh 21', dataIndex: 'pph21', key: 'pph21', align: 'right' as const, render: (v: number) => <span className="tabular-nums text-[#5B6B82]">{formatRupiah(v)}</span> },
        {
            title: 'Keterangan',
            key: 'note',
            render: (_: any, r: Entry) => r.type === 'THR'
                ? `Basis ${formatRupiah(r.thr_base ?? 0)} × ${r.masa_bulan ?? 0}/12`
                : (r.bonus_note || '-'),
        },
        { title: 'Status', dataIndex: 'status', key: 'status', width: 110, render: (v: string) => <Badge tone={STATUS_TONE[v] ?? 'neutral'}>{v === 'draft' ? 'Draft' : v}</Badge> },
        { title: 'Aksi', key: 'actions', align: 'right' as const, render: (_: any, r: Entry) => renderRowActions(r) },
    ];

    const advanceColumns: any[] = [
        { title: 'ID', dataIndex: 'id', key: 'id', render: (v: number) => <span className="font-mono text-xs text-[#5B6B82]">KSB-{v}</span> },
        { title: 'Pekerja', dataIndex: 'employee_name', key: 'employee_name', render: (v: string, r: Entry) => <div><p className="font-medium text-[#0F172A]">{v}</p><p className="text-xs text-[#5B6B82]">{r.employee_type === 'abk' ? 'ABK / Awak Kapal' : 'Karyawan Kantor'}</p></div> },
        { title: 'Tanggal', dataIndex: 'date', key: 'date', render: (v: string) => formatDate(v) },
        { title: 'Jumlah', dataIndex: 'amount', key: 'amount', align: 'right' as const, render: (v: number) => <span className="tabular-nums">{formatRupiah(v)}</span> },
        { title: 'Cicilan', dataIndex: 'installment', key: 'installment', align: 'right' as const, render: (v: number) => <span className="tabular-nums">{formatRupiah(v)}/bln</span> },
        { title: 'Sisa', dataIndex: 'remaining', key: 'remaining', align: 'right' as const, render: (v: number) => <span className="font-semibold tabular-nums text-[#0F172A]">{formatRupiah(v)}</span> },
        {
            title: 'Riwayat Cicilan',
            key: 'history',
            render: (_: any, r: Entry) => {
                const history = Array.isArray(r.history) ? r.history : [];
                if (history.length === 0) return <span className="text-xs text-[#5B6B82]">-</span>;
                return (
                    <ul className="space-y-0.5 text-xs text-[#5B6B82]">
                        {history.map((h: any, i: number) => (
                            <li key={i}>{h.period} · {formatRupiah(Number(h.jumlah ?? 0))} <span className="font-mono text-[10px]">slip #{h.slip}</span></li>
                        ))}
                    </ul>
                );
            },
        },
        {
            title: 'Aksi',
            key: 'actions',
            align: 'right' as const,
            render: (_: any, r: Entry) => canManage && (
                <Button size="small" danger icon={<Trash2 size={12} />} onClick={() => setConfirm({ url: `/payroll/advances/${r.id}`, label: `kasbon ${r.employee_name}` })} />
            ),
        },
    ];

    const activeAdvances = advances;

    return (
        <AuthenticatedLayout>
            <Head title="Payroll" />
            <div className="space-y-4">
                <PageHeader
                    eyebrow="SDM & Penggajian"
                    title="Payroll"
                    description="Hitung, setujui, dan bayar gaji, THR/bonus, serta kasbon pekerja. Terintegrasi dengan absensi, SDM, dan Keuangan."
                    actions={
                        <>
                            <SecondaryButton onClick={() => setPesangonOpen(true)} icon={<Calculator size={14} />}>Kalkulator Pesangon</SecondaryButton>
                            {canManage && <SecondaryButton onClick={openSettings} icon={<Settings size={14} />}>Pengaturan</SecondaryButton>}
                            {tab !== 'Kasbon' && (
                                <Dropdown
                                    trigger={['click']}
                                    menu={{
                                        items: (tab === 'Gaji'
                                            ? [
                                                  { key: 'rekap', label: 'Rekap Gaji (CSV)' },
                                                  { key: 'pph', label: 'PPh 21 (CSV)' },
                                                  { key: 'bpjs', label: 'BPJS (CSV)' },
                                              ]
                                            : [{ key: 'thr-bonus', label: 'THR & Bonus (CSV)' }]
                                        ).map((item) => ({ key: item.key, label: item.label })),
                                        onClick: ({ key }) => {
                                            window.location.href = `/payroll/export?month=${month}&jenis=${key}`;
                                        },
                                    }}
                                >
                                    <Button icon={<Download size={14} />}>
                                        Ekspor CSV <ChevronDown size={13} className="ms-0.5" />
                                    </Button>
                                </Dropdown>
                            )}
                            {tab === 'Gaji' && canManage && (
                                <PrimaryButton onClick={() => generate('Gaji')} icon={<WalletCards size={15} />}>
                                    Hitung Gaji {month}
                                </PrimaryButton>
                            )}
                            {tab === 'THR & Bonus' && canManage && (
                                <PrimaryButton onClick={() => generate('THR')} icon={<HandCoins size={15} />}>
                                    Hitung THR {month}
                                </PrimaryButton>
                            )}
                        </>
                    }
                />

                <FilterPanel
                    title="Periode Penggajian"
                    hint="Pilih periode aktif atau buka riwayat periode yang pernah dihitung"
                    actions={
                        <>
                            <Badge tone={period.status === 'posted' ? 'success' : 'info'}>{period.status === 'posted' ? 'Periode Diposting' : 'Periode Draf'}</Badge>
                            {period.posted_at && <span className="hidden text-[11px] text-[#5B6B82] sm:inline">Diposting {formatDate(period.posted_at)}</span>}
                            {canPay && period.status !== 'posted' && entries.length > 0 && (
                                <Button size="small" onClick={() => router.post(`/payroll/periods/${period.id}/post`, {}, { preserveScroll: true })}>
                                    Posting Periode
                                </Button>
                            )}
                        </>
                    }
                >
                    <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(0,220px)_minmax(0,340px)_minmax(0,1fr)]">
                        <FilterField label="Periode aktif">
                            <Input type="month" value={month} onChange={(e) => applyMonth(e.target.value)} aria-label="Periode penggajian" />
                        </FilterField>
                        {periods.length > 0 && (
                            <FilterField label="Riwayat periode">
                                <AntSelect
                                    className="w-full"
                                    value={period.year_month}
                                    onChange={(v) => applyMonth(v)}
                                    options={periods.map((p) => ({ value: p.year_month, label: `${p.year_month} · ${p.entries_count} slip · ${p.status === 'posted' ? 'Diposting' : 'Draf'}` }))}
                                />
                            </FilterField>
                        )}
                        <p className="text-xs leading-relaxed text-[#5B6B82] sm:col-span-2 xl:col-span-1 xl:pb-2.5 xl:text-right">
                            {tab === 'Kasbon'
                                ? 'Kasbon berlaku lintas periode dan dicicil otomatis saat gaji dibayarkan.'
                                : `Slip dan rekap di bawah mengikuti periode ${month}.`}
                        </p>
                    </div>
                </FilterPanel>

                {tab !== 'Kasbon' && (
                    tab === 'Gaji' ? (
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                            <StatCard label="Penghasilan Bruto" value={formatRupiah(gajiStats.bruto ?? 0)} sub={`${gajiStats.slips ?? 0} slip gaji · ${month}`} tone="neutral" />
                            <StatCard label="Gaji Bersih" value={formatRupiah(gajiStats.net ?? 0)} sub="Total netto dibayarkan" tone="success" />
                            <StatCard label="PPh 21 (Gross-up)" value={formatRupiah(gajiStats.pph21 ?? 0)} sub="Ditanggung perusahaan" tone="warning" />
                            <StatCard label="BPJS Karyawan" value={formatRupiah(gajiStats.bpjs ?? 0)} sub={`Beban perusahaan ${formatRupiah(gajiStats.bpjs_perusahaan ?? 0)}`} tone="info" />
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                            <StatCard label="Total THR" value={formatRupiah(otherStats.thr ?? 0)} sub={`${otherRows.filter((e) => e.type === 'THR').length} slip THR`} tone="warning" />
                            <StatCard label="Total Bonus" value={formatRupiah(otherStats.bonus ?? 0)} sub={`${otherRows.filter((e) => e.type === 'Bonus').length} slip bonus`} tone="info" />
                            <StatCard label="PPh 21 THR/Bonus" value={formatRupiah(otherStats.pph21 ?? 0)} sub="Ditanggung perusahaan" tone="neutral" />
                            <StatCard label="Jumlah Slip" value={String(otherRows.length)} sub={`Periode ${month}`} tone="success" />
                        </div>
                    )
                )}

                <TabNav
                    tabs={[
                        { key: 'Gaji', label: 'Gaji', icon: WalletCards, count: gajiRows.length },
                        { key: 'THR & Bonus', label: 'THR & Bonus', icon: HandCoins, count: otherRows.length },
                        { key: 'Kasbon', label: 'Kasbon', icon: Receipt, count: activeAdvances.length },
                    ]}
                    active={tab}
                    onChange={(key) => { setTab(key as typeof tab); setStage('Semua'); setSearch(''); }}
                />

                <Card noPadding>
                    {tab === 'Gaji' && (
                        <div className="space-y-4 p-4 sm:p-5">
                            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                            <div className="flex flex-wrap items-center gap-2">
                                {STAGES.map((s, i) => {
                                    const active = stage === s;
                                    const count = stageCounts[s] ?? 0;
                                    return (
                                        <button
                                            key={s}
                                            type="button"
                                            onClick={() => setStage(active ? 'Semua' : s)}
                                            aria-pressed={active}
                                            className={`inline-flex h-9 items-center gap-2 rounded-full border px-3.5 text-xs font-semibold transition-colors ${active ? 'border-primary bg-primary text-white shadow-[0_6px_14px_-8px_rgba(29,78,158,0.7)]' : 'border-[#E2E8F0] bg-white text-[#5B6B82] hover:border-primary/40 hover:text-primary'}`}
                                        >
                                            <span className={`flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold ${active ? 'bg-white/20 text-white' : 'bg-[#EEF4FC] text-primary'}`}>{i + 1}</span>
                                            {s}
                                            <span className={`rounded-full px-1.5 py-0.5 text-[10.5px] leading-none ${active ? 'bg-white/20 text-white' : 'bg-[#F3F6FA] text-[#5B6B82]'}`}>{count}</span>
                                            {i < STAGES.length - 1 && <ArrowRight size={11} className={active ? 'text-white/70' : 'text-[#B6C2D2]'} />}
                                        </button>
                                    );
                                })}
                                <div className="ms-auto w-full sm:w-72">
                                    <Input
                                        prefix={<Search size={14} className="text-[#9AA3B2]" />}
                                        allowClear
                                        value={search}
                                        onChange={(e) => setSearch(e.target.value)}
                                        placeholder="Cari nama, kategori, atau status kerja…"
                                        className="w-full"
                                        aria-label="Cari slip gaji"
                                    />
                                </div>
                            </div>
                            </div>
                            {canManage && ((stageCounts.Draft ?? 0) > 0 || (stageCounts.Dihitung ?? 0) > 0) && (
                                <div className="flex flex-wrap items-center justify-end gap-2">
                                    {(stageCounts.Draft ?? 0) > 0 && (
                                        <Button size="small" onClick={() => bulkTransition('Dihitung')}>Proses Draft → Dihitung ({(stageCounts.Draft ?? 0)})</Button>
                                    )}
                                    {(stageCounts.Dihitung ?? 0) > 0 && (
                                        <Button size="small" type="primary" onClick={() => bulkTransition('Disetujui')}>Dihitung → Disetujui ({(stageCounts.Dihitung ?? 0)})</Button>
                                    )}
                                </div>
                            )}
                            {filteredRows.length === 0 ? (
                                <EmptyState
                                    icon={WalletCards}
                                    title={baseRows.length === 0 ? `Belum ada slip gaji ${month}` : `Tidak ada slip berstatus ${stage}`}
                                    description={baseRows.length === 0 ? 'Klik "Hitung Gaji" untuk menghitung slip seluruh pekerja aktif dari data SDM & absensi.' : 'Ubah filter status atau cari nama lain.'}
                                />
                            ) : (
                                <div className="overflow-x-auto">
                                    <Table
                                        columns={gajiColumns}
                                        dataSource={filteredRows}
                                        rowKey="id"
                                        size="small"
                                        pagination={filteredRows.length > 15 ? { pageSize: 15, showSizeChanger: false } : false}
                                        scroll={{ x: 1320 }}
                                        locale={{ emptyText: 'Tidak ada slip.' }}
                                    />
                                </div>
                            )}
                        </div>
                    )}

                    {tab === 'THR & Bonus' && (
                        <div className="space-y-4 p-4 sm:p-5">
                            {canManage && (
                                <div className="rounded-xl border border-[#D9E3EF] bg-[#F6F9FD] p-4">
                                    <div className="flex items-start gap-3">
                                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#D9E3EF] bg-white text-primary">
                                            <HandCoins size={15} aria-hidden="true" />
                                        </span>
                                        <div>
                                            <h3 className="text-sm font-semibold text-ink">Catat Bonus Manual</h3>
                                            <p className="mt-0.5 text-xs leading-relaxed text-[#5B6B82]">Tambahkan bonus di luar THR. THR dihitung otomatis dari masa kerja pekerja.</p>
                                        </div>
                                    </div>
                                    <form key={bonusFormKey} onSubmit={submitBonus} className="mt-4 grid grid-cols-1 items-end gap-3 md:grid-cols-2 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,0.8fr)_minmax(0,1.4fr)_auto]">
                                        <div className="min-w-0">
                                            <label className="mb-1.5 block text-[11.5px] font-semibold text-[#52627A]">Pekerja *</label>
                                            <AntSelect
                                                className="w-full"
                                                showSearch
                                                optionFilterProp="label"
                                                value={bonusForm.data.employee || undefined}
                                                onChange={(v) => bonusForm.setData('employee', v ?? '')}
                                                placeholder="Pilih pekerja aktif"
                                                options={personOptions}
                                            />
                                        </div>
                                        <div className="min-w-0">
                                            <label className="mb-1.5 block text-[11.5px] font-semibold text-[#52627A]">Nominal *</label>
                                            <PriceInput value={bonusForm.data.amount} onChange={(e) => bonusForm.setData('amount', e.target.value)} className="block w-full" />
                                        </div>
                                        <div className="min-w-0">
                                            <label className="mb-1.5 block text-[11.5px] font-semibold text-[#52627A]">Keterangan</label>
                                            <Input value={bonusForm.data.note} onChange={(e) => bonusForm.setData('note', e.target.value)} placeholder="cth: Bonus kinerja" />
                                        </div>
                                        <PrimaryButton type="submit" loading={bonusForm.processing} icon={<Plus size={14} />} className="w-full xl:w-auto">Tambah Bonus</PrimaryButton>
                                    </form>
                                    <FormErrors errors={bonusForm.errors} />
                                </div>
                            )}

                            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                            <div className="flex flex-wrap items-center gap-2">
                                {STAGES.map((s, i) => {
                                    const active = stage === s;
                                    const count = stageCounts[s] ?? 0;
                                    return (
                                        <button
                                            key={s}
                                            type="button"
                                            onClick={() => setStage(active ? 'Semua' : s)}
                                            aria-pressed={active}
                                            className={`inline-flex h-9 items-center gap-2 rounded-full border px-3.5 text-xs font-semibold transition-colors ${active ? 'border-primary bg-primary text-white shadow-[0_6px_14px_-8px_rgba(29,78,158,0.7)]' : 'border-[#E2E8F0] bg-white text-[#5B6B82] hover:border-primary/40 hover:text-primary'}`}
                                        >
                                            <span className={`flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold ${active ? 'bg-white/20 text-white' : 'bg-[#EEF4FC] text-primary'}`}>{i + 1}</span>
                                            {s}
                                            <span className={`rounded-full px-1.5 py-0.5 text-[10.5px] leading-none ${active ? 'bg-white/20 text-white' : 'bg-[#F3F6FA] text-[#5B6B82]'}`}>{count}</span>
                                        </button>
                                    );
                                })}
                                <div className="ms-auto w-full sm:w-72">
                                    <Input
                                        prefix={<Search size={14} className="text-[#9AA3B2]" />}
                                        allowClear
                                        value={search}
                                        onChange={(e) => setSearch(e.target.value)}
                                        placeholder="Cari nama atau keterangan…"
                                        className="w-full"
                                        aria-label="Cari THR atau bonus"
                                    />
                                </div>
                            </div>
                            </div>
                            {canManage && ((stageCounts.Draft ?? 0) > 0 || (stageCounts.Dihitung ?? 0) > 0) && (
                                <div className="flex flex-wrap items-center justify-end gap-2">
                                    {(stageCounts.Draft ?? 0) > 0 && (
                                        <Button size="small" onClick={() => bulkTransition('Dihitung')}>Proses Draft → Dihitung ({(stageCounts.Draft ?? 0)})</Button>
                                    )}
                                    {(stageCounts.Dihitung ?? 0) > 0 && (
                                        <Button size="small" type="primary" onClick={() => bulkTransition('Disetujui')}>Dihitung → Disetujui ({(stageCounts.Dihitung ?? 0)})</Button>
                                    )}
                                </div>
                            )}
                            {filteredRows.length === 0 ? (
                                <EmptyState
                                    icon={HandCoins}
                                    title={baseRows.length === 0 ? `Belum ada THR / bonus ${month}` : `Tidak ada slip berstatus ${stage}`}
                                    description="Hitung THR otomatis berdasarkan masa kerja atau catat bonus manual."
                                />
                            ) : (
                                <div className="overflow-x-auto">
                                    <Table
                                        columns={otherColumns}
                                        dataSource={filteredRows}
                                        rowKey="id"
                                        size="small"
                                        pagination={filteredRows.length > 15 ? { pageSize: 15, showSizeChanger: false } : false}
                                        scroll={{ x: 1040 }}
                                    />
                                </div>
                            )}
                        </div>
                    )}

                    {tab === 'Kasbon' && (
                        <div className="space-y-4 p-4 sm:p-5">
                            {canManage && (
                                <div className="rounded-xl border border-[#D9E3EF] bg-[#F6F9FD] p-4">
                                    <div className="flex items-start gap-3">
                                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#D9E3EF] bg-white text-primary">
                                            <Receipt size={15} aria-hidden="true" />
                                        </span>
                                        <div>
                                            <h3 className="text-sm font-semibold text-ink">Catat Kasbon Pekerja</h3>
                                            <p className="mt-0.5 text-xs leading-relaxed text-[#5B6B82]">
                                                Kasbon dicicil otomatis saat slip gaji dibayarkan (FIFO, maksimal sebesar cicilan per bulan).
                                            </p>
                                        </div>
                                    </div>
                                    <form onSubmit={submitAdvance} className="mt-4 grid grid-cols-1 items-end gap-3 md:grid-cols-2 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,0.7fr)_minmax(0,0.9fr)_minmax(0,0.9fr)_minmax(0,1fr)_auto]">
                                        <div className="min-w-0">
                                            <label className="mb-1.5 block text-[11.5px] font-semibold text-[#52627A]">Pekerja *</label>
                                            <AntSelect
                                                className="w-full"
                                                showSearch
                                                optionFilterProp="label"
                                                value={advanceForm.data.employee || undefined}
                                                onChange={(v) => advanceForm.setData('employee', v ?? '')}
                                                placeholder="Pilih pekerja aktif"
                                                options={personOptions}
                                            />
                                        </div>
                                        <div className="min-w-0">
                                            <label className="mb-1.5 block text-[11.5px] font-semibold text-[#52627A]">Tanggal *</label>
                                            <Input type="date" className="w-full" value={advanceForm.data.date} onChange={(e) => advanceForm.setData('date', e.target.value)} />
                                        </div>
                                        <div className="min-w-0">
                                            <label className="mb-1.5 block text-[11.5px] font-semibold text-[#52627A]">Jumlah *</label>
                                            <PriceInput value={advanceForm.data.amount} onChange={(e) => advanceForm.setData('amount', e.target.value)} className="block w-full" />
                                        </div>
                                        <div className="min-w-0">
                                            <label className="mb-1.5 block text-[11.5px] font-semibold text-[#52627A]">Cicilan / Bulan *</label>
                                            <AntSelect
                                                className="w-full"
                                                value={advanceForm.data.installment}
                                                onChange={(v) => advanceForm.setData('installment', v)}
                                                options={[
                                                    { value: '500000', label: 'Rp 500.000 / bulan' },
                                                    { value: '1000000', label: 'Rp 1.000.000 / bulan' },
                                                    { value: '1500000', label: 'Rp 1.500.000 / bulan' },
                                                ]}
                                            />
                                        </div>
                                        <div className="min-w-0">
                                            <label className="mb-1.5 block text-[11.5px] font-semibold text-[#52627A]">Catatan</label>
                                            <Input value={advanceForm.data.notes} onChange={(e) => advanceForm.setData('notes', e.target.value)} placeholder="Opsional" />
                                        </div>
                                        <PrimaryButton type="submit" loading={advanceForm.processing} icon={<Plus size={14} />} className="w-full xl:w-auto">Catat Kasbon</PrimaryButton>
                                    </form>
                                    <FormErrors errors={advanceForm.errors} />
                                </div>
                            )}
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <h3 className="text-sm font-semibold text-[#0F172A]">Daftar Kasbon Aktif</h3>
                                {activeAdvances.length > 0 && (
                                    <span className="text-xs text-[#5B6B82]">{activeAdvances.length} kasbon aktif</span>
                                )}
                            </div>
                            {activeAdvances.length === 0 ? (
                                <EmptyState icon={HandCoins} title="Belum ada kasbon" description="Catat pinjaman/kasbon pekerja agar cicilannya otomatis dipotong saat pembayaran gaji." />
                            ) : (
                                <div className="overflow-x-auto">
                                    <Table columns={advanceColumns} dataSource={activeAdvances} rowKey="id" size="small" pagination={activeAdvances.length > 12 ? { pageSize: 12, showSizeChanger: false } : false} scroll={{ x: 920 }} />
                                </div>
                            )}
                        </div>
                    )}
                </Card>
            </div>

            {/* Edit modal */}
            <Modal
                show={editEntry !== null}
                onClose={() => setEditEntry(null)}
                maxWidth="2xl"
                title={editEntry ? `Edit ${editEntry.type ?? 'Gaji'} - ${editEntry.person_name}` : ''}
                description="Hanya slip Draft / Dihitung yang dapat diubah. PPh 21, BPJS, dan gaji bersih dihitung ulang otomatis."
                footer={
                    <>
                        <SecondaryButton onClick={() => setEditEntry(null)}>Batal</SecondaryButton>
                        <PrimaryButton type="submit" form="payroll-edit-form" loading={editForm.processing}>Simpan & Hitung Ulang</PrimaryButton>
                    </>
                }
            >
                <form id="payroll-edit-form" onSubmit={submitEdit} className="space-y-4 p-4 sm:p-6">
                    <FormErrors errors={editForm.errors} />
                    {editEntry && (editEntry.type ?? 'Gaji') === 'Gaji' && (
                        <>
                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                <div>
                                    <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Gaji Pokok *</label>
                                    <PriceInput value={editForm.data.gaji_pokok} onChange={(e) => editForm.setData('gaji_pokok', e.target.value)} className="block w-full" />
                                </div>
                                <div>
                                    <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Upah Lembur *</label>
                                    <PriceInput value={editForm.data.overtime_pay} onChange={(e) => editForm.setData('overtime_pay', e.target.value)} className="block w-full" />
                                </div>
                                <div>
                                    <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Potongan Manual</label>
                                    <PriceInput value={editForm.data.deductions_manual} onChange={(e) => editForm.setData('deductions_manual', e.target.value)} className="block w-full" />
                                </div>
                                <div>
                                    <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Potongan Hari Tidak Dibayar</label>
                                    <PriceInput value={editForm.data.unpaid_pot} onChange={(e) => editForm.setData('unpaid_pot', e.target.value)} className="block w-full" />
                                </div>
                            </div>
                            <div className="rounded-lg bg-[#F3F6FA] px-3 py-2 text-xs text-[#5B6B82]">
                                Hari hadir: <b className="text-[#0F172A]">{editEntry.hadir_days ?? 0}</b> · Lembur: <b className="text-[#0F172A]">{formatNumber(editEntry.overtime_hours ?? 0, 1)} jam</b> · Tipe upah: <b className="text-[#0F172A]">{editEntry.wage_type ?? 'Bulanan'}</b> · Kasbon dipotong saat pembayaran.
                            </div>
                            <div>
                                <div className="mb-2 flex items-center justify-between">
                                    <p className="text-sm font-semibold text-[#0F172A]">Rincian Tunjangan</p>
                                    <Button
                                        size="small"
                                        icon={<Plus size={12} />}
                                        onClick={() => editForm.setData('allowances', [...editForm.data.allowances, { label: '', amount: '0' }])}
                                    >
                                        Tambah Tunjangan
                                    </Button>
                                </div>
                                <div className="space-y-2">
                                    {editForm.data.allowances.map((a, idx) => (
                                        <div key={idx} className="flex flex-wrap items-center gap-2">
                                            <Input
                                                className="min-w-[160px] flex-1"
                                                value={a.label}
                                                onChange={(e) => {
                                                    const next = [...editForm.data.allowances];
                                                    next[idx] = { ...next[idx], label: e.target.value };
                                                    editForm.setData('allowances', next);
                                                }}
                                                placeholder="cth: Tunjangan Transport"
                                            />
                                            <PriceInput
                                                className="w-44"
                                                value={a.amount}
                                                onChange={(e) => {
                                                    const next = [...editForm.data.allowances];
                                                    next[idx] = { ...next[idx], amount: e.target.value };
                                                    editForm.setData('allowances', next);
                                                }}
                                            />
                                            <Button
                                                size="small"
                                                danger
                                                icon={<Trash2 size={12} />}
                                                onClick={() => editForm.setData('allowances', editForm.data.allowances.filter((_, i) => i !== idx))}
                                            />
                                        </div>
                                    ))}
                                    {editForm.data.allowances.length === 0 && <p className="text-xs text-[#5B6B82]">Belum ada tunjangan.</p>}
                                </div>
                            </div>
                        </>
                    )}
                    {editEntry && editEntry.type === 'THR' && (
                        <>
                            <div className="rounded-lg bg-[#F3F6FA] px-3 py-2 text-xs text-[#5B6B82]">
                                Basis: <b className="text-[#0F172A]">{formatRupiah(editEntry.thr_base ?? 0)}</b>/bulan · Masa kerja: <b className="text-[#0F172A]">{editEntry.masa_bulan ?? 0}/12 bulan</b> · Nominal THR: <b className="text-[#0F172A]">{formatRupiah(editEntry.total ?? 0)}</b>
                            </div>
                            <div>
                                <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Keterangan</label>
                                <Input value={editForm.data.bonus_note} onChange={(e) => editForm.setData('bonus_note', e.target.value)} />
                            </div>
                        </>
                    )}
                    {editEntry && editEntry.type === 'Bonus' && (
                        <>
                            <div>
                                <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Nominal Bonus *</label>
                                <PriceInput value={editForm.data.total} onChange={(e) => editForm.setData('total', e.target.value)} className="block w-full" />
                            </div>
                            <div>
                                <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Keterangan</label>
                                <Input value={editForm.data.bonus_note} onChange={(e) => editForm.setData('bonus_note', e.target.value)} />
                            </div>
                        </>
                    )}
                </form>
            </Modal>

            {/* Slip modal */}
            <Modal
                show={slipEntry !== null}
                onClose={() => setSlipEntry(null)}
                maxWidth="2xl"
                title={slipEntry ? `Slip ${slipEntry.type ?? 'Gaji'} - ${slipEntry.person_name}` : ''}
                description={slipEntry ? `Periode ${month} · ${slipEntry.category ?? ''} · ${slipEntry.employment_type ?? ''} · Status ${statusLabel(slipEntry)}` : ''}
                footer={
                    <>
                        <SecondaryButton onClick={() => setSlipEntry(null)}>Tutup</SecondaryButton>
                        {slipEntry && (
                            <PrimaryButton onClick={() => window.open(`/payroll/entries/${slipEntry.id}/slip`, '_blank')} icon={<FileText size={14} />}>
                                Unduh PDF Slip
                            </PrimaryButton>
                        )}
                    </>
                }
            >
                {slipEntry && (
                    <div className="space-y-4 p-4 sm:p-6">
                        <dl className="divide-y divide-[#E2E8F0] rounded-xl border border-[#E2E8F0] text-sm">
                            {(slipEntry.type ?? 'Gaji') === 'Gaji' ? (
                                <>
                                    <SlipRow label={slipEntry.wage_type === 'Harian' ? `Upah harian (${slipEntry.hadir_days ?? 0} hari)` : 'Gaji pokok'} value={formatRupiah(slipEntry.gaji_pokok ?? 0)} />
                                    {(slipEntry.allowances_json ?? []).map((a: any, i: number) => (
                                        <SlipRow key={i} label={`Tunjangan - ${a.label}`} value={formatRupiah(a.amount ?? 0)} />
                                    ))}
                                    <SlipRow label="Upah lembur" value={formatRupiah(slipEntry.overtime_pay ?? 0)} />
                                    <SlipRow label="Potongan hari tidak dibayar" value={`- ${formatRupiah(slipEntry.unpaid_pot ?? 0)}`} />
                                    <SlipRow label="Cicilan kasbon" value={`- ${formatRupiah(slipEntry.kasbon_pot ?? 0)}`} />
                                    <SlipRow label="Potongan manual" value={`- ${formatRupiah(slipEntry.deductions_manual ?? 0)}`} />
                                    <SlipRow label={`PPh 21 (${slipEntry.pph_gross_up ? 'ditanggung perusahaan' : 'ditahan'})`} value={formatRupiah(slipEntry.pph21 ?? 0)} />
                                    <SlipRow label={`BPJS Kesehatan karyawan (${config.bpjs_kes_kar ?? 1}%)`} value={`- ${formatRupiah(slipEntry.bpjs_kes_kar ?? 0)}`} />
                                    <SlipRow label={`BPJS Ketenagakerjaan karyawan (${config.bpjs_tk_kar ?? 3}%)`} value={`- ${formatRupiah(slipEntry.bpjs_tk_kar ?? 0)}`} />
                                    <SlipRow label={`BPJS Kesehatan perusahaan (${config.bpjs_kes_per ?? 4}%)`} value={formatRupiah(slipEntry.bpjs_kes_per ?? 0)} />
                                    <SlipRow label={`BPJS Ketenagakerjaan perusahaan (${config.bpjs_tk_per ?? 6.24}%)`} value={formatRupiah(slipEntry.bpjs_tk_per ?? 0)} />
                                    <SlipRow label="Gaji bersih" value={formatRupiah(slipEntry.total ?? 0)} strong />
                                </>
                            ) : (
                                <>
                                    <SlipRow label="Tipe" value={slipEntry.type} />
                                    <SlipRow label="Nominal" value={formatRupiah(slipEntry.total ?? 0)} strong />
                                    <SlipRow label="Keterangan" value={slipEntry.type === 'THR' ? `Basis ${formatRupiah(slipEntry.thr_base ?? 0)} × ${slipEntry.masa_bulan ?? 0}/12` : (slipEntry.bonus_note || '-')} />
                                    <SlipRow label="PPh 21 (ditanggung perusahaan)" value={formatRupiah(slipEntry.pph21 ?? 0)} />
                                </>
                            )}
                            <SlipRow label="Status" value={statusLabel(slipEntry)} />
                            {slipEntry.paid_at && <SlipRow label="Dibayar" value={`${formatDate(slipEntry.paid_at)}${slipEntry.paid_method ? ` · ${slipEntry.paid_method}` : ''}${slipEntry.paid_ref ? ` · ${slipEntry.paid_ref}` : ''}`} />}
                        </dl>

                        {canManage && (
                            <form onSubmit={submitSlipReceived} className="rounded-xl bg-[#F3F6FA] p-4">
                                <p className="text-xs font-semibold uppercase tracking-wide text-[#5B6B82]">Tanda Terima Slip</p>
                                <div className="mt-2 flex flex-wrap items-center gap-3">
                                    <label className="flex items-center gap-2 text-sm text-[#0F172A]">
                                        <input type="checkbox" checked={slipForm.data.received} onChange={(e) => slipForm.setData('received', e.target.checked)} />
                                        Slip sudah diterima pekerja
                                    </label>
                                    {slipForm.data.received && (
                                        <Input type="date" value={slipForm.data.date} onChange={(e) => slipForm.setData('date', e.target.value)} className="w-auto" />
                                    )}
                                    <Button htmlType="submit" loading={slipForm.processing} icon={<CheckCircle2 size={14} />}>Simpan Tanda Terima</Button>
                                </div>
                                <FormErrors errors={slipForm.errors} />
                            </form>
                        )}
                    </div>
                )}
            </Modal>

            {/* Settings modal */}
            <Modal
                show={settingsOpen}
                onClose={() => setSettingsOpen(false)}
                maxWidth="3xl"
                title="Pengaturan Perhitungan Payroll"
                description="Tarif dan batas mengikuti parameter Galangan SB (disimpan di tabel settings, dibaca oleh modul Payroll & Keuangan)."
                footer={
                    <>
                        <SecondaryButton onClick={() => setSettingsOpen(false)}>Batal</SecondaryButton>
                        <PrimaryButton type="submit" form="payroll-settings-form" loading={configForm.processing}>Simpan Pengaturan</PrimaryButton>
                    </>
                }
            >
                <form id="payroll-settings-form" onSubmit={submitSettings} className="p-4 sm:p-6">
                    <FormErrors errors={configForm.errors} />
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                        {CONFIG_FIELDS.map((f) => (
                            <div key={f.key}>
                                <label className="mb-1 block text-xs font-medium text-[#5B6B82]">{f.label} {f.suffix ? `(${f.suffix})` : ''}</label>
                                <Input
                                    type="number"
                                    step="any"
                                    value={configForm.data.config[f.key] ?? ''}
                                    onChange={(e) => configForm.setData('config', { ...configForm.data.config, [f.key]: e.target.value })}
                                />
                            </div>
                        ))}
                    </div>
                </form>
            </Modal>

            {/* Pesangon modal */}
            <Modal
                show={pesangonOpen}
                onClose={() => setPesangonOpen(false)}
                maxWidth="xl"
                title="Kalkulator Pesangon"
                description="Estimasi pesangon, UPMK, dan UPH berdasarkan masa kerja & upah bulanan (UU 6/2023 / PP 35/2021)."
                footer={
                    <>
                        <SecondaryButton onClick={() => setPesangonOpen(false)}>Tutup</SecondaryButton>
                        <PrimaryButton onClick={exportPesangon} icon={<Download size={14} />}>Ekspor Hasil</PrimaryButton>
                    </>
                }
            >
                <div className="space-y-4 p-4 sm:p-6">
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Masa kerja (tahun)</label>
                            <Input type="number" min="0" step="0.5" value={pesangon.masaKerja} onChange={(e) => setPesangon({ ...pesangon, masaKerja: e.target.value })} />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Upah bulanan</label>
                            <PriceInput value={pesangon.upah} onChange={(e) => setPesangon({ ...pesangon, upah: e.target.value })} className="block w-full" />
                        </div>
                    </div>
                    <dl className="divide-y divide-[#E2E8F0] rounded-xl bg-[#F3F6FA] px-4 text-sm">
                        <div className="flex justify-between py-2.5"><dt className="text-[#5B6B82]">Pesangon ({pesangonCalc.pesMonths}× upah, maks 9×)</dt><dd className="font-medium tabular-nums">{formatRupiah(pesangonCalc.pesangon)}</dd></div>
                        <div className="flex justify-between py-2.5"><dt className="text-[#5B6B82]">UPMK ({pesangonCalc.upmkMonths}× upah)</dt><dd className="font-medium tabular-nums">{formatRupiah(pesangonCalc.upmk)}</dd></div>
                        <div className="flex justify-between py-2.5"><dt className="text-[#5B6B82]">UPH (15% × pesangon + UPMK)</dt><dd className="font-medium tabular-nums">{formatRupiah(pesangonCalc.uph)}</dd></div>
                        <div className="flex justify-between py-2.5"><dt className="font-semibold text-[#0F172A]">Total</dt><dd className="font-bold tabular-nums text-[#0F172A]">{formatRupiah(pesangonCalc.total)}</dd></div>
                    </dl>
                </div>
            </Modal>

            <PayrollPayModal entry={payEntry} cashAccounts={cashAccounts} onClose={() => setPayEntry(null)} />

            <ConfirmModal
                show={Boolean(confirm)}
                title="Hapus data ini?"
                message={confirm ? `${confirm.label} akan dihapus. Tindakan tercatat di audit trail.` : ''}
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

function SlipRow({ label, value, strong = false }: { label: string; value: string | number; strong?: boolean }) {
    return (
        <div className="flex items-center justify-between gap-3 px-4 py-2.5">
            <dt className="text-[#5B6B82]">{label}</dt>
            <dd className={strong ? 'font-bold tabular-nums text-[#0F172A]' : 'font-medium tabular-nums text-[#0F172A]'}>{value}</dd>
        </div>
    );
}
