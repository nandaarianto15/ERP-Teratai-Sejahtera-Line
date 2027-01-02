import MobileSheet from '@/Components/kapten-mobile/MobileSheet';
import { formatQty } from '@/Components/kapten-mobile/requestMeta';
import {
    ErrorBox,
    FieldError,
    INPUT_CLASS,
    LABEL_CLASS,
    PRIMARY_BTN,
    TEXTAREA_CLASS,
    cn,
} from '@/Components/kapten-mobile/ui';
import { useForm } from '@inertiajs/react';
import { Loader2, Plus, Send, Trash2 } from 'lucide-react';
import { FormEvent, useState } from 'react';

interface CreateItemRow {
    inventory_item_id: string;
    item_name: string;
    specification: string;
    qty: string;
    unit: string;
    notes: string;
}

interface InventoryItemOption {
    id: number;
    sku: string;
    name: string;
    unit: string;
    category?: string;
    stok_kantor: number;
}

function emptyItemRow(): CreateItemRow {
    return { inventory_item_id: '', item_name: '', specification: '', qty: '', unit: '', notes: '' };
}

/**
 * Form buat permintaan barang versi mobile (sheet tinggi penuh, dapat digulir).
 * Payload POST /permintaan-barang sama persis dengan form desktop:
 * vessel_id, needed_date, priority, purpose, notes, items[] (inventory_item_id, item_name,
 * specification, qty, unit, notes).
 */
export default function RequestCreateSheet({
    vessels = [],
    inventoryItems = [],
    defaultVesselId = '',
    onClose,
}: {
    vessels?: Array<{ id: number; vessel_name: string }>;
    inventoryItems?: InventoryItemOption[];
    defaultVesselId?: string;
    onClose: () => void;
}) {
    const [clientError, setClientError] = useState<string | null>(null);

    const form = useForm({
        vessel_id: defaultVesselId,
        needed_date: '',
        priority: 'normal',
        purpose: '',
        notes: '',
        items: [emptyItemRow()] as CreateItemRow[],
    });

    const fieldErrors = form.errors as Record<string, string | undefined>;

    const updateItem = (index: number, patch: Partial<CreateItemRow>) => {
        form.setData(
            'items',
            form.data.items.map((item, i) => (i === index ? { ...item, ...patch } : item)),
        );
    };

    const selectInventory = (index: number, value: string) => {
        const inv = inventoryItems.find((item) => String(item.id) === value);
        if (inv) {
            updateItem(index, { inventory_item_id: value, item_name: inv.name, unit: inv.unit });
        } else {
            updateItem(index, { inventory_item_id: '' });
        }
    };

    const addItem = () => {
        setClientError(null);
        form.setData('items', [...form.data.items, emptyItemRow()]);
    };

    const removeItem = (index: number) => {
        if (form.data.items.length <= 1) return;
        setClientError(null);
        form.setData(
            'items',
            form.data.items.filter((_, i) => i !== index),
        );
    };

    const submit = (event: FormEvent) => {
        event.preventDefault();
        if (form.processing) return;
        setClientError(null);

        const items = form.data.items;
        if (items.length === 0) {
            setClientError('Tambahkan minimal satu item barang.');
            return;
        }
        for (let i = 0; i < items.length; i++) {
            const item = items[i];
            if (!item.item_name.trim()) {
                setClientError(`Nama barang pada item ke-${i + 1} wajib diisi.`);
                return;
            }
            const qty = Number(item.qty);
            if (!item.qty.trim() || !Number.isFinite(qty) || qty <= 0) {
                setClientError(`Jumlah pada item ke-${i + 1} harus lebih dari 0.`);
                return;
            }
            if (!item.unit.trim()) {
                setClientError(`Satuan pada item ke-${i + 1} wajib diisi.`);
                return;
            }
        }

        form.post('/permintaan-barang', {
            preserveScroll: true,
            onSuccess: () => onClose(),
        });
    };

    const errorMessages = [
        ...(clientError ? [clientError] : []),
        ...Object.values(form.errors).filter(
            (value): value is string => typeof value === 'string' && value.trim() !== '',
        ),
    ];

    return (
        <MobileSheet
            title="Buat Permintaan Barang"
            subtitle="Status awal: Menunggu Persetujuan"
            onClose={onClose}
            fullHeight
            closeDisabled={form.processing}
            footerError={errorMessages[0] ?? null}
            footer={
                <div className="space-y-1.5">
                    <button
                        type="submit"
                        form="kapten-request-create-form"
                        disabled={form.processing}
                        className={PRIMARY_BTN}
                    >
                        {form.processing ? (
                            <Loader2 size={20} className="animate-spin" aria-hidden="true" />
                        ) : (
                            <Send size={20} aria-hidden="true" />
                        )}
                        Ajukan Permintaan
                    </button>
                    <button
                        type="button"
                        onClick={onClose}
                        disabled={form.processing}
                        className="min-h-12 w-full rounded-xl text-[15px] font-semibold text-[#5B6B82] transition-colors hover:bg-[#F6F9FD] disabled:opacity-50"
                    >
                        Batal
                    </button>
                </div>
            }
        >
            <form id="kapten-request-create-form" onSubmit={submit} className="space-y-5" noValidate>
                <ErrorBox messages={errorMessages} />

                <section className="space-y-3.5">
                    <h3 className="text-base font-bold text-[#0B223D]">Informasi Permintaan</h3>

                    <label className="block">
                        <span className={LABEL_CLASS}>Kapal (opsional)</span>
                        <select
                            value={form.data.vessel_id}
                            onChange={(event) => form.setData('vessel_id', event.target.value)}
                            className={INPUT_CLASS}
                        >
                            <option value="">Tanpa kapal</option>
                            {vessels.map((vessel) => (
                                <option key={vessel.id} value={String(vessel.id)}>
                                    {vessel.vessel_name}
                                </option>
                            ))}
                        </select>
                        <FieldError message={fieldErrors.vessel_id} />
                    </label>

                    <label className="block">
                        <span className={LABEL_CLASS}>Tanggal Dibutuhkan (opsional)</span>
                        <input
                            type="date"
                            value={form.data.needed_date}
                            onChange={(event) => form.setData('needed_date', event.target.value)}
                            className={INPUT_CLASS}
                        />
                        <FieldError message={fieldErrors.needed_date} />
                    </label>

                    <div>
                        <span className={LABEL_CLASS}>Prioritas</span>
                        <div className="grid grid-cols-2 gap-2.5" role="radiogroup" aria-label="Prioritas">
                            {(['normal', 'mendesak'] as const).map((priority) => {
                                const active = form.data.priority === priority;
                                return (
                                    <button
                                        key={priority}
                                        type="button"
                                        role="radio"
                                        aria-checked={active}
                                        onClick={() => form.setData('priority', priority)}
                                        className={cn(
                                            'min-h-12 rounded-xl border-2 px-3 text-[15px] font-bold transition-colors',
                                            active
                                                ? priority === 'mendesak'
                                                    ? 'border-[#B02229] bg-[#FDECEC] text-[#B02229]'
                                                    : 'border-[#1D4E9E] bg-[#EEF4FC] text-[#1D4E9E]'
                                                : 'border-[#E2E8F0] bg-white text-[#5B6B82] active:bg-[#F6F9FD]',
                                        )}
                                    >
                                        {priority === 'mendesak' ? 'Mendesak' : 'Normal'}
                                    </button>
                                );
                            })}
                        </div>
                        <FieldError message={fieldErrors.priority} />
                    </div>

                    <label className="block">
                        <span className={LABEL_CLASS}>Tujuan / Keperluan (opsional)</span>
                        <textarea
                            value={form.data.purpose}
                            onChange={(event) => form.setData('purpose', event.target.value)}
                            rows={2}
                            placeholder="Contoh: kebutuhan operasional pelayaran"
                            className={TEXTAREA_CLASS}
                        />
                        <FieldError message={fieldErrors.purpose} />
                    </label>
                </section>

                <section className="space-y-3">
                    <div>
                        <h3 className="text-base font-bold text-[#0B223D]">Daftar Barang</h3>
                        <p className="mt-0.5 text-sm leading-snug text-[#5B6B82]">
                            Pilih dari stok gudang agar nama dan satuan terisi otomatis, atau tulis manual.
                        </p>
                    </div>

                    <FieldError message={fieldErrors.items} />

                    {form.data.items.map((item, index) => (
                        <div
                            key={index}
                            className="space-y-3 rounded-2xl border border-[#E2E8F0] bg-[#F6F9FD] p-3.5"
                        >
                            <div className="flex items-center justify-between gap-2">
                                <p className="text-sm font-bold text-[#0B223D]">Item {index + 1}</p>
                                <button
                                    type="button"
                                    onClick={() => removeItem(index)}
                                    disabled={form.data.items.length <= 1}
                                    aria-label={`Hapus item ${index + 1}`}
                                    className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#F3C4C6] bg-white px-3 text-sm font-semibold text-[#B02229] transition-colors active:bg-[#FDECEC] disabled:cursor-not-allowed disabled:opacity-40"
                                >
                                    <Trash2 size={15} aria-hidden="true" />
                                    Hapus
                                </button>
                            </div>

                            <label className="block">
                                <span className={LABEL_CLASS}>Pilih dari Stok Gudang (opsional)</span>
                                <select
                                    value={item.inventory_item_id}
                                    onChange={(event) => selectInventory(index, event.target.value)}
                                    className={INPUT_CLASS}
                                >
                                    <option value="">Tulis manual (tanpa stok gudang)</option>
                                    {inventoryItems.map((inv) => (
                                        <option key={inv.id} value={String(inv.id)}>
                                            {inv.name} ({inv.sku}) - stok {formatQty(inv.stok_kantor, inv.unit)}
                                        </option>
                                    ))}
                                </select>
                                <FieldError message={fieldErrors[`items.${index}.inventory_item_id`]} />
                            </label>

                            <label className="block">
                                <span className={LABEL_CLASS}>Nama Barang *</span>
                                <input
                                    type="text"
                                    value={item.item_name}
                                    onChange={(event) => updateItem(index, { item_name: event.target.value })}
                                    placeholder="Nama barang yang diminta"
                                    className={INPUT_CLASS}
                                />
                                <FieldError message={fieldErrors[`items.${index}.item_name`]} />
                            </label>

                            <div className="grid grid-cols-2 gap-2.5">
                                <label className="block">
                                    <span className={LABEL_CLASS}>Jumlah *</span>
                                    <input
                                        type="number"
                                        min={0.01}
                                        step="any"
                                        inputMode="decimal"
                                        value={item.qty}
                                        onChange={(event) => updateItem(index, { qty: event.target.value })}
                                        placeholder="mis. 2"
                                        className={cn(INPUT_CLASS, 'px-3')}
                                    />
                                    <FieldError message={fieldErrors[`items.${index}.qty`]} />
                                </label>
                                <label className="block">
                                    <span className={LABEL_CLASS}>Satuan *</span>
                                    <input
                                        type="text"
                                        value={item.unit}
                                        onChange={(event) => updateItem(index, { unit: event.target.value })}
                                        placeholder="pcs, liter, roll"
                                        className={cn(INPUT_CLASS, 'px-3')}
                                    />
                                    <FieldError message={fieldErrors[`items.${index}.unit`]} />
                                </label>
                            </div>

                            <label className="block">
                                <span className={LABEL_CLASS}>Keterangan Detail Item (opsional)</span>
                                <input
                                    type="text"
                                    value={item.specification}
                                    onChange={(event) => updateItem(index, { specification: event.target.value })}
                                    placeholder="Spesifikasi / ukuran / merek"
                                    className={INPUT_CLASS}
                                />
                                <FieldError message={fieldErrors[`items.${index}.specification`]} />
                            </label>

                            <label className="block">
                                <span className={LABEL_CLASS}>Catatan Item (opsional)</span>
                                <input
                                    type="text"
                                    value={item.notes}
                                    onChange={(event) => updateItem(index, { notes: event.target.value })}
                                    placeholder="Catatan tambahan untuk item ini"
                                    className={INPUT_CLASS}
                                />
                                <FieldError message={fieldErrors[`items.${index}.notes`]} />
                            </label>
                        </div>
                    ))}

                    <button
                        type="button"
                        onClick={addItem}
                        className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[#1D4E9E] bg-[#EEF4FC] px-4 text-[15px] font-bold text-[#1D4E9E] transition-colors active:bg-[#E1ECFA]"
                    >
                        <Plus size={19} aria-hidden="true" />
                        Tambah Item
                    </button>
                </section>

                <section>
                    <label className="block">
                        <span className={LABEL_CLASS}>Catatan Permintaan (opsional)</span>
                        <textarea
                            value={form.data.notes}
                            onChange={(event) => form.setData('notes', event.target.value)}
                            rows={2}
                            placeholder="Catatan tambahan untuk permintaan ini"
                            className={TEXTAREA_CLASS}
                        />
                        <FieldError message={fieldErrors.notes} />
                    </label>
                </section>
            </form>
        </MobileSheet>
    );
}
