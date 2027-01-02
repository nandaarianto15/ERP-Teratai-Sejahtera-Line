import RequestCreateSheet from '@/Components/kapten-mobile/RequestCreateSheet';
import RequestDetailSheet from '@/Components/kapten-mobile/RequestDetailSheet';
import {
    REQUEST_FILTERS,
    REQUEST_STATUS_LABELS,
    REQUEST_STATUS_TONES,
    normalizeRequestStatus,
} from '@/Components/kapten-mobile/requestMeta';
import { CARD_CLASS, StatusPill, cn } from '@/Components/kapten-mobile/ui';
import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { formatDate } from '@/lib/format';
import { type PageProps } from '@/types';
import { Head, usePage } from '@inertiajs/react';
import { CalendarDays, ChevronRight, ClipboardList, Plus, Ship, ShoppingCart } from 'lucide-react';
import { useState } from 'react';

interface RequestRow {
    id: number;
    request_no: string;
    vessel_id?: number | null;
    vessel_name?: string | null;
    needed_date: string | null;
    priority: string;
    status: string;
    status_label?: string | null;
    rejection_reason?: string | null;
    items_count?: number;
    items_summary?: string;
    created_at: string | null;
    [key: string]: any;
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

interface CanProps {
    create: boolean;
    approve: boolean;
    fulfill: boolean;
    own_scope_only: boolean;
}

/**
 * Halaman Permintaan Barang versi mobile kapten:
 * filter chip besar, kartu permintaan sederhana, sheet detail, dan sheet buat permintaan.
 */
export default function KaptenRequestsIndex({
    requests = [],
    vessels = [],
    inventoryItems = [],
    can = { create: true, approve: false, fulfill: false, own_scope_only: true },
}: {
    requests?: RequestRow[];
    summary?: Record<string, number>;
    vessels?: VesselOption[];
    inventoryItems?: InventoryItemOption[];
    can?: CanProps;
}) {
    const page = usePage<PageProps>();
    const queryString = (page.url ?? '').split('#')[0].split('?')[1] ?? '';
    const [createOpen, setCreateOpen] = useState<boolean>(
        () => new URLSearchParams(queryString).get('create') === '1',
    );
    const [statusFilter, setStatusFilter] = useState<string>('semua');
    const [detailId, setDetailId] = useState<number | null>(null);

    const closeCreate = () => {
        setCreateOpen(false);
        if (typeof window === 'undefined') return;
        const url = new URL(window.location.href);
        if (url.searchParams.has('create')) {
            url.searchParams.delete('create');
            window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
        }
    };

    // Kapal default untuk form baru: kapal pada permintaan terakhir kapten (bila ada).
    const defaultVesselId = String(requests.find((request) => request.vessel_id)?.vessel_id ?? '');

    const filteredRequests = requests.filter(
        (request) => statusFilter === 'semua' || normalizeRequestStatus(request.status) === statusFilter,
    );
    const detailRequest = detailId !== null ? (requests.find((request) => request.id === detailId) ?? null) : null;

    return (
        <AuthenticatedLayout>
            <Head title="Permintaan Barang" />

            <div className="space-y-4">
                <div className="rounded-2xl bg-gradient-to-br from-[#0B223D] via-[#1D4E9E] to-[#173F82] p-4 text-white shadow-[0_18px_34px_-20px_rgba(11,34,61,0.55)]">
                    <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-white">
                        Permintaan Barang / PO
                    </p>
                    <h1 className="mt-1 text-xl font-bold leading-tight text-white">Permintaan Barang Saya</h1>
                    <p className="mt-1 text-sm leading-relaxed text-white">
                        Ajukan kebutuhan kapal dan pantau status persetujuan serta pemenuhannya di sini.
                    </p>
                    {can.create && (
                        <button
                            type="button"
                            onClick={() => setCreateOpen(true)}
                            className="mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-white px-4 text-[15px] font-bold text-[#1D4E9E] shadow-sm transition-transform active:scale-[0.99]"
                        >
                            <Plus size={18} aria-hidden="true" />
                            Buat Permintaan
                        </button>
                    )}
                </div>

                <div
                    className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1"
                    role="tablist"
                    aria-label="Saring status permintaan"
                >
                    {REQUEST_FILTERS.map((filter) => {
                        const active = statusFilter === filter.key;
                        return (
                            <button
                                key={filter.key}
                                type="button"
                                role="tab"
                                aria-selected={active}
                                onClick={() => setStatusFilter(filter.key)}
                                className={cn(
                                    'min-h-12 shrink-0 whitespace-nowrap rounded-xl border-2 px-4 text-[15px] font-bold transition-colors',
                                    active
                                        ? 'border-[#1D4E9E] bg-[#1D4E9E] text-white'
                                        : 'border-[#E2E8F0] bg-white text-[#0B223D] active:bg-[#F6F9FD]',
                                )}
                            >
                                {filter.label}
                            </button>
                        );
                    })}
                </div>

                {filteredRequests.length === 0 ? (
                    <div className={cn(CARD_CLASS, 'px-5 py-8 text-center')}>
                        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#F6F9FD] text-[#5B6B82]">
                            <ShoppingCart size={26} aria-hidden="true" />
                        </span>
                        <p className="mt-3 text-base font-bold text-[#0B223D]">
                            {requests.length === 0
                                ? 'Belum ada permintaan barang'
                                : 'Tidak ada permintaan di status ini'}
                        </p>
                        <p className="mt-1 text-sm leading-snug text-[#5B6B82]">
                            {requests.length === 0
                                ? 'Tekan tombol Buat Permintaan untuk mengajukan kebutuhan kapal.'
                                : 'Coba pilih tombol Semua untuk melihat permintaan lainnya.'}
                        </p>
                    </div>
                ) : (
                    <ul className="space-y-3">
                        {filteredRequests.map((request) => {
                            const status = normalizeRequestStatus(request.status);
                            return (
                                <li key={request.id}>
                                    <button
                                        type="button"
                                        onClick={() => setDetailId(request.id)}
                                        className={cn(
                                            CARD_CLASS,
                                            'block w-full p-4 text-left transition-colors active:bg-[#F6F9FD]',
                                        )}
                                    >
                                        <div className="flex items-start justify-between gap-2">
                                            <p className="min-w-0 break-words font-mono text-[15px] font-bold text-[#0B223D]">
                                                {request.request_no}
                                            </p>
                                            <ChevronRight
                                                size={20}
                                                className="mt-0.5 shrink-0 text-[#8796AA]"
                                                aria-hidden="true"
                                            />
                                        </div>

                                        <div className="mt-2 flex flex-wrap items-center gap-2">
                                            <StatusPill tone={REQUEST_STATUS_TONES[status] ?? 'neutral'}>
                                                {REQUEST_STATUS_LABELS[status] ??
                                                    request.status_label ??
                                                    request.status}
                                            </StatusPill>
                                            {request.priority === 'mendesak' && (
                                                <StatusPill tone="danger" size="sm">
                                                    Mendesak
                                                </StatusPill>
                                            )}
                                        </div>

                                        <div className="mt-3 space-y-1.5 text-sm text-[#5B6B82]">
                                            {request.vessel_name && (
                                                <p className="flex items-center gap-1.5">
                                                    <Ship size={15} className="shrink-0" aria-hidden="true" />
                                                    <span className="truncate">{request.vessel_name}</span>
                                                </p>
                                            )}
                                            <p className="flex items-center gap-1.5">
                                                <CalendarDays size={15} className="shrink-0" aria-hidden="true" />
                                                <span>
                                                    {request.needed_date
                                                        ? `Dibutuhkan ${formatDate(request.needed_date)}`
                                                        : `Dibuat ${formatDate(request.created_at)}`}
                                                </span>
                                            </p>
                                            <p className="flex items-start gap-1.5">
                                                <ClipboardList
                                                    size={15}
                                                    className="mt-0.5 shrink-0"
                                                    aria-hidden="true"
                                                />
                                                <span className="min-w-0 break-words">
                                                    {request.items_count ?? 0} item
                                                    {request.items_summary ? `: ${request.items_summary}` : ''}
                                                </span>
                                            </p>
                                        </div>
                                    </button>
                                </li>
                            );
                        })}
                    </ul>
                )}
            </div>

            {detailRequest && <RequestDetailSheet request={detailRequest} onClose={() => setDetailId(null)} />}

            {createOpen && can.create && (
                <RequestCreateSheet
                    vessels={vessels}
                    inventoryItems={inventoryItems}
                    defaultVesselId={defaultVesselId}
                    onClose={closeCreate}
                />
            )}
        </AuthenticatedLayout>
    );
}
