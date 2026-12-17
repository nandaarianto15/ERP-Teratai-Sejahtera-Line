import FormErrors from '@/Components/FormErrors';
import Modal from '@/Components/Modal';
import PrimaryButton from '@/Components/PrimaryButton';
import SecondaryButton from '@/Components/SecondaryButton';
import { formatRupiah } from '@/lib/format';
import { useForm } from '@inertiajs/react';
import { Input, Select as AntSelect } from 'antd';
import { FormEvent, useEffect } from 'react';

export interface PayrollPayEntry {
    id: number;
    type?: string;
    person_name: string;
    total?: number;
    net?: number;
    pph21?: number;
    kasbon_pot?: number;
    status?: string;
}

const today = () => new Date().toISOString().slice(0, 10);

export default function PayrollPayModal({
    entry,
    cashAccounts = [],
    onClose,
}: {
    entry: PayrollPayEntry | null;
    cashAccounts?: Array<{ id: number; name: string; type?: string }>;
    onClose: () => void;
}) {
    const form = useForm({
        date: today(),
        method: 'Transfer',
        ref: '',
        cash_account_id: '' as string,
    });

    useEffect(() => {
        if (entry) {
            form.setData({
                date: today(),
                method: 'Transfer',
                ref: '',
                cash_account_id: '',
            });
            form.clearErrors();
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [entry?.id]);

    if (!entry) return null;

    const submit = (e: FormEvent) => {
        e.preventDefault();
        form.transform((data) => ({
            date: data.date,
            method: data.method,
            ref: data.ref,
            cash_account_id: data.cash_account_id ? Number(data.cash_account_id) : null,
        }));
        form.post(`/payroll/entries/${entry.id}/pay`, {
            preserveScroll: true,
            onSuccess: () => onClose(),
        });
    };

    const net = Number(entry.total ?? entry.net ?? 0);

    return (
        <Modal
            show={Boolean(entry)}
            maxWidth="xl"
            onClose={onClose}
            title={`Bayar ${entry.type ?? 'Gaji'} - ${entry.person_name}`}
            description="Pembayaran slip dicatat oleh Finance. Cicilan kasbon aktif dipotong otomatis (FIFO), jurnal dan mutasi kas/bank dibuat otomatis."
            footer={
                <>
                    <SecondaryButton type="button" onClick={onClose}>
                        Batal
                    </SecondaryButton>
                    <PrimaryButton type="submit" form="payroll-pay-form" loading={form.processing}>
                        Konfirmasi Pembayaran
                    </PrimaryButton>
                </>
            }
        >
            <form id="payroll-pay-form" onSubmit={submit} className="space-y-4 p-4 sm:p-6">
                <FormErrors errors={form.errors} />
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                        <label className="mb-1 block text-xs font-medium text-[#5B6474]">Tanggal Bayar *</label>
                        <Input type="date" value={form.data.date} onChange={(e) => form.setData('date', e.target.value)} />
                    </div>
                    <div>
                        <label className="mb-1 block text-xs font-medium text-[#5B6474]">Metode Pembayaran</label>
                        <AntSelect
                            className="w-full"
                            value={form.data.method}
                            onChange={(v) => form.setData('method', v)}
                            options={['Transfer', 'Tunai', 'Giro'].map((m) => ({ value: m, label: m }))}
                        />
                    </div>
                    <div className="sm:col-span-2">
                        <label className="mb-1 block text-xs font-medium text-[#5B6474]">No. Referensi / Bukti Bayar *</label>
                        <Input
                            value={form.data.ref}
                            onChange={(e) => form.setData('ref', e.target.value)}
                            placeholder="cth: TRF-2026-0912 / nomor giro / kuitansi"
                        />
                    </div>
                    <div className="sm:col-span-2">
                        <label className="mb-1 block text-xs font-medium text-[#5B6474]">Rekening Kas / Bank (opsional)</label>
                        <AntSelect
                            className="w-full"
                            allowClear
                            value={form.data.cash_account_id || undefined}
                            onChange={(v) => form.setData('cash_account_id', v ? String(v) : '')}
                            placeholder="Otomatis: Tunai → Kas, Transfer/Giro → Bank"
                            options={(cashAccounts ?? []).map((c) => ({ value: String(c.id), label: `${c.name}${c.type ? ` (${c.type})` : ''}` }))}
                        />
                    </div>
                </div>
                <div className="rounded-xl bg-[#F5F7FA] p-4 text-sm">
                    <div className="flex items-center justify-between border-b border-[#E3E8F0] pb-2">
                        <span className="text-[#5B6474]">Gaji bersih sesuai slip</span>
                        <span className="font-mono font-semibold tabular-nums text-[#111827]">{formatRupiah(net)}</span>
                    </div>
                    <div className="mt-2 flex items-center justify-between">
                        <span className="text-[#5B6474]">PPh 21 ditanggung perusahaan</span>
                        <span className="font-mono tabular-nums text-[#5B6474]">{formatRupiah(Number(entry.pph21 ?? 0))}</span>
                    </div>
                    <p className="mt-2 text-xs text-[#5B6474]">
                        Jika pekerja masih memiliki kasbon aktif, cicilan akan mengurangi gaji bersih yang dibayarkan dan tercatat di riwayat kasbon.
                    </p>
                </div>
            </form>
        </Modal>
    );
}
