import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { CARD_CLASS, StatusPill, cn, toMobileTone } from '@/Components/kapten-mobile/ui';
import { VOYAGE_STATUS_TONES, resolveVoyageStatusLabel } from '@/Components/voyage/voyageStatus';
import { formatDateTime } from '@/lib/format';
import { Head, Link } from '@inertiajs/react';
import { Anchor, CalendarDays, ChevronRight, Ship } from 'lucide-react';
import { useState } from 'react';

type FilterKey = 'aktif' | 'selesai' | 'semua';

const isClosed = (voyage: Record<string, any>): boolean =>
    voyage.voyage_status === 'completed' || voyage.voyage_status === 'cancelled';

/**
 * Daftar perjalanan versi mobile kapten: filter chip besar (Aktif / Selesai / Semua)
 * dan kartu besar yang seluruhnya dapat disentuh menuju detail perjalanan.
 */
export default function KaptenVoyagesIndex({
    voyages = [],
    statusOptions = [],
}: {
    voyages?: Array<Record<string, any>>;
    statusOptions?: Array<{ code: string; label: string; is_system?: boolean }>;
}) {
    const [filter, setFilter] = useState<FilterKey>('aktif');

    const activeVoyages = voyages.filter((voyage) => !isClosed(voyage));
    const finishedVoyages = voyages.filter((voyage) => voyage.voyage_status === 'completed');
    const shown = filter === 'aktif' ? activeVoyages : filter === 'selesai' ? finishedVoyages : voyages;

    const chips: Array<{ key: FilterKey; label: string; count: number }> = [
        { key: 'aktif', label: 'Aktif', count: activeVoyages.length },
        { key: 'selesai', label: 'Selesai', count: finishedVoyages.length },
        { key: 'semua', label: 'Semua', count: voyages.length },
    ];

    const emptyTitle =
        voyages.length === 0
            ? 'Belum ada perjalanan yang ditugaskan'
            : filter === 'selesai'
              ? 'Belum ada perjalanan selesai'
              : 'Tidak ada perjalanan di bagian ini';
    const emptyHint =
        voyages.length === 0
            ? 'Perjalanan yang ditugaskan kepada Anda akan muncul di sini.'
            : 'Coba pilih tombol Semua untuk melihat perjalanan lainnya.';

    return (
        <AuthenticatedLayout>
            <Head title="Perjalanan Saya" />

            <div className="space-y-4">
                <div>
                    <h1 className="text-2xl font-bold leading-tight text-[#0B223D]">Perjalanan Saya</h1>
                    <p className="mt-1 text-[15px] leading-snug text-[#5B6B82]">
                        Pilih perjalanan untuk update progres atau checklist.
                    </p>
                </div>

                <div className="flex gap-2" role="tablist" aria-label="Saring perjalanan">
                    {chips.map((chip) => {
                        const active = filter === chip.key;
                        return (
                            <button
                                key={chip.key}
                                type="button"
                                role="tab"
                                aria-selected={active}
                                onClick={() => setFilter(chip.key)}
                                className={cn(
                                    'flex min-h-12 flex-1 items-center justify-center gap-1.5 rounded-xl border-2 px-2 text-[15px] font-bold transition-colors',
                                    active
                                        ? 'border-[#1D4E9E] bg-[#1D4E9E] text-white'
                                        : 'border-[#E2E8F0] bg-white text-[#0B223D] active:bg-[#F6F9FD]',
                                )}
                            >
                                {chip.label}
                                <span
                                    className={cn(
                                        'rounded-full px-1.5 py-0.5 text-xs font-bold leading-none',
                                        active ? 'bg-white/25 text-white' : 'bg-[#F3F6FA] text-[#5B6B82]',
                                    )}
                                >
                                    {chip.count}
                                </span>
                            </button>
                        );
                    })}
                </div>

                {shown.length === 0 ? (
                    <div className={cn(CARD_CLASS, 'px-5 py-8 text-center')}>
                        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#F6F9FD] text-[#5B6B82]">
                            <Anchor size={26} aria-hidden="true" />
                        </span>
                        <p className="mt-3 text-base font-bold text-[#0B223D]">{emptyTitle}</p>
                        <p className="mt-1 text-sm leading-snug text-[#5B6B82]">{emptyHint}</p>
                    </div>
                ) : (
                    <ul className="space-y-3">
                        {shown.map((voyage) => (
                            <li key={voyage.id}>
                                <Link
                                    href={`/perjalanan/${voyage.id}`}
                                    className={cn(CARD_CLASS, 'block p-4 transition-colors active:bg-[#F6F9FD]')}
                                >
                                    <div className="flex items-start justify-between gap-3">
                                        <div className="min-w-0">
                                            <p className="font-mono text-base font-bold text-[#0B223D]">
                                                {voyage.voyage_code}
                                            </p>
                                            <p className="mt-1 flex items-center gap-1.5 text-sm text-[#5B6B82]">
                                                <Ship size={15} className="shrink-0" aria-hidden="true" />
                                                <span className="truncate">{voyage.vessel_name ?? '-'}</span>
                                            </p>
                                        </div>
                                        <ChevronRight size={22} className="mt-1 shrink-0 text-[#8796AA]" aria-hidden="true" />
                                    </div>

                                    <div className="mt-3 flex flex-wrap items-center gap-2">
                                        <StatusPill tone={toMobileTone(VOYAGE_STATUS_TONES[voyage.voyage_status])}>
                                            {resolveVoyageStatusLabel(
                                                voyage.voyage_status,
                                                statusOptions,
                                                voyage.status_label,
                                            )}
                                        </StatusPill>
                                    </div>

                                    <p className="mt-3 text-base font-semibold leading-snug text-[#0B223D]">
                                        {voyage.origin ?? '-'} → {voyage.destination ?? '-'}
                                    </p>
                                    <p className="mt-1.5 flex items-center gap-1.5 text-sm text-[#5B6B82]">
                                        <CalendarDays size={15} className="shrink-0" aria-hidden="true" />
                                        <span>Berangkat: {formatDateTime(voyage.planned_departure)}</span>
                                    </p>
                                </Link>
                            </li>
                        ))}
                    </ul>
                )}
            </div>
        </AuthenticatedLayout>
    );
}
