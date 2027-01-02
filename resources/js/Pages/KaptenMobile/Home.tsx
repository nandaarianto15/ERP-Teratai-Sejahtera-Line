import {
    CARD_CLASS,
    PRIMARY_BTN,
    SECONDARY_BTN,
    StatusPill,
    cn,
    toMobileTone,
    type MobileTone,
} from '@/Components/kapten-mobile/ui';
import { VOYAGE_STATUS_TONES, resolveVoyageStatusLabel } from '@/Components/voyage/voyageStatus';
import { formatDate } from '@/lib/format';
import { Link } from '@inertiajs/react';
import {
    Anchor,
    ArrowRight,
    CalendarDays,
    ChevronRight,
    Clock3,
    ListChecks,
    Plus,
    RefreshCw,
    ShoppingCart,
} from 'lucide-react';
import { useEffect, useState } from 'react';

const REQUEST_SHORT_LABELS: Record<string, string> = {
    diajukan: 'Menunggu',
    disetujui: 'Disetujui',
    ditolak: 'Ditolak',
    selesai: 'Selesai',
};

const REQUEST_TONES: Record<string, MobileTone> = {
    diajukan: 'warning',
    disetujui: 'info',
    ditolak: 'danger',
    selesai: 'success',
};

const STEPS = ['Buka perjalanan', 'Pilih status baru', 'Simpan'];

function useWitaClock(): { dateLabel: string; timeLabel: string } {
    const [now, setNow] = useState<Date>(() => new Date());

    useEffect(() => {
        const timer = window.setInterval(() => setNow(new Date()), 1000);
        return () => window.clearInterval(timer);
    }, []);

    const dateLabel = new Intl.DateTimeFormat('id-ID', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        timeZone: 'Asia/Makassar',
    }).format(now);

    const timeLabel = `${new Intl.DateTimeFormat('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
        timeZone: 'Asia/Makassar',
    }).format(now)} WITA`;

    return { dateLabel, timeLabel };
}

/**
 * Beranda mobile kapten:
 * (1) tanggal & jam WITA, (2) perjalanan aktif + Update Progres,
 * (3) ringkasan & permintaan barang, (4) panduan 3 langkah.
 */
export default function KaptenMobileHome({ data }: { data: any; user?: any }) {
    const stats = data?.stats ?? {};
    const activeVoyages: Array<Record<string, any>> = Array.isArray(data?.activeVoyages) ? data.activeVoyages : [];
    const requests: Array<Record<string, any>> = Array.isArray(data?.requests) ? data.requests : [];
    const primaryVoyage = activeVoyages[0] ?? null;
    const recentRequests = requests.slice(0, 3);
    const { dateLabel, timeLabel } = useWitaClock();

    const requestCounts = [
        { label: 'Menunggu', value: Number(stats.requests_pending ?? 0), color: 'text-[#9A4708]' },
        { label: 'Disetujui', value: Number(stats.requests_approved ?? 0), color: 'text-[#1D4E9E]' },
        { label: 'Selesai', value: Number(stats.requests_completed ?? 0), color: 'text-[#15803D]' },
    ];

    const checklistSummary = primaryVoyage?.checklist_summary ?? null;
    const checklistTotal = Number(checklistSummary?.applicable_total ?? 0);
    const checklistDone = Number(checklistSummary?.applicable_done ?? 0);
    const checklistPercent = checklistTotal > 0 ? Math.min(100, Math.round((checklistDone / checklistTotal) * 100)) : 0;

    return (
        <div className="space-y-4">
            {/* ===== Tanggal & jam (pengganti greeting) ===== */}
            <section className="rounded-2xl bg-gradient-to-br from-[#0B223D] via-[#1D4E9E] to-[#173F82] p-4 text-white shadow-[0_18px_34px_-20px_rgba(11,34,61,0.55)]">
                <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-white">
                    Dashboard Kapten / Awak Kapal
                </p>
                <div className="mt-2 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                        <p className="text-lg font-bold leading-tight text-white">{dateLabel}</p>
                        <p className="mt-0.5 text-xs font-medium leading-snug text-white">
                            Update progres perjalanan dan permintaan barang di sini.
                        </p>
                    </div>
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/20 text-white">
                        <Clock3 size={20} aria-hidden="true" />
                    </span>
                </div>
                <p className="mt-3 font-mono text-3xl font-bold leading-none tracking-tight text-white tabular-nums">
                    {timeLabel}
                </p>
            </section>

            {/* ===== Perjalanan Aktif ===== */}
            <section className={cn(CARD_CLASS, 'p-4')} aria-labelledby="kapten-active-voyage">
                <div className="flex items-center gap-2.5">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EEF4FC] text-[#1D4E9E]">
                        <Anchor size={20} aria-hidden="true" />
                    </span>
                    <h2 id="kapten-active-voyage" className="text-lg font-bold text-[#0B223D]">
                        Perjalanan Aktif
                    </h2>
                </div>

                {primaryVoyage ? (
                    <>
                        <div className="mt-4">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <p className="font-mono text-base font-bold text-[#0B223D]">
                                    {primaryVoyage.voyage_code}
                                </p>
                                <StatusPill tone={toMobileTone(VOYAGE_STATUS_TONES[primaryVoyage.voyage_status])}>
                                    {resolveVoyageStatusLabel(
                                        primaryVoyage.voyage_status,
                                        null,
                                        primaryVoyage.status_label,
                                    )}
                                </StatusPill>
                            </div>

                            <p className="mt-3 text-[15px] font-semibold text-[#0B223D]">
                                {primaryVoyage.vessel_name ?? '-'}
                            </p>
                            <p className="mt-1 flex flex-wrap items-center gap-1.5 text-base font-semibold leading-snug text-[#0B223D]">
                                <span>{primaryVoyage.origin ?? '-'}</span>
                                <ArrowRight size={17} className="shrink-0 text-[#5B6B82]" aria-hidden="true" />
                                <span>{primaryVoyage.destination ?? '-'}</span>
                            </p>
                            <p className="mt-2 flex items-center gap-1.5 text-sm text-[#5B6B82]">
                                <CalendarDays size={16} className="shrink-0" aria-hidden="true" />
                                <span>Berangkat rencana: {formatDate(primaryVoyage.planned_departure)}</span>
                            </p>

                            {checklistTotal > 0 && (
                                <div className="mt-3">
                                    <div className="flex items-center justify-between gap-2 text-sm font-semibold text-[#0B223D]">
                                        <span className="inline-flex items-center gap-1.5">
                                            <ListChecks size={16} className="text-[#1D4E9E]" aria-hidden="true" />
                                            Checklist
                                        </span>
                                        <span>
                                            {checklistDone}/{checklistTotal} terpenuhi
                                        </span>
                                    </div>
                                    <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[#E2E8F0]" aria-hidden="true">
                                        <div
                                            className="h-full rounded-full bg-[#1D4E9E] transition-[width] duration-500"
                                            style={{ width: `${checklistPercent}%` }}
                                        />
                                    </div>
                                </div>
                            )}
                        </div>

                        <Link href={`/perjalanan/${primaryVoyage.id}?update=1`} className={cn(PRIMARY_BTN, 'mt-4')}>
                            <RefreshCw size={20} aria-hidden="true" />
                            Update Progres
                        </Link>

                        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                            <Link
                                href="/perjalanan"
                                className="inline-flex min-h-12 items-center gap-1 text-[15px] font-semibold text-[#1D4E9E]"
                            >
                                Lihat semua perjalanan
                                <ChevronRight size={18} aria-hidden="true" />
                            </Link>
                            {activeVoyages.length > 1 && (
                                <span className="text-sm font-medium text-[#5B6B82]">
                                    {activeVoyages.length} perjalanan aktif
                                </span>
                            )}
                        </div>
                    </>
                ) : (
                    <div className="mt-4 text-center">
                        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#F3F6FA] text-[#5B6B82]">
                            <Anchor size={24} aria-hidden="true" />
                        </span>
                        <p className="mt-3 text-base font-bold text-[#0B223D]">Belum ada perjalanan aktif</p>
                        <p className="mt-1 text-sm leading-snug text-[#5B6B82]">
                            Perjalanan yang ditugaskan kepada Anda akan muncul di sini.
                        </p>
                        <Link href="/perjalanan" className={cn(SECONDARY_BTN, 'mt-4')}>
                            Lihat Perjalanan
                        </Link>
                    </div>
                )}
            </section>

            {/* ===== Permintaan Barang ===== */}
            <section className={cn(CARD_CLASS, 'p-4')} aria-labelledby="kapten-item-requests">
                <div className="flex items-center gap-2.5">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EEF4FC] text-[#1D4E9E]">
                        <ShoppingCart size={20} aria-hidden="true" />
                    </span>
                    <h2 id="kapten-item-requests" className="text-lg font-bold text-[#0B223D]">
                        Permintaan Barang
                    </h2>
                </div>

                <div className="mt-4 grid grid-cols-3 gap-2">
                    {requestCounts.map((item) => (
                        <div key={item.label} className="rounded-xl border border-[#E2E8F0] bg-[#F6F9FD] px-2 py-3 text-center">
                            <p className={cn('text-2xl font-bold leading-none', item.color)}>{item.value}</p>
                            <p className="mt-1.5 text-xs font-semibold text-[#5B6B82]">{item.label}</p>
                        </div>
                    ))}
                </div>

                <div className="mt-4 grid grid-cols-1 gap-2.5">
                    <Link href="/permintaan-barang?create=1" className={PRIMARY_BTN}>
                        <Plus size={20} aria-hidden="true" />
                        Buat Permintaan
                    </Link>
                    <Link href="/permintaan-barang" className={SECONDARY_BTN}>
                        Lihat Permintaan
                    </Link>
                </div>

                {recentRequests.length > 0 && (
                    <div className="mt-4 border-t border-[#E2E8F0] pt-3">
                        <p className="text-sm font-semibold text-[#5B6B82]">Permintaan terbaru</p>
                        <ul className="mt-2 space-y-2">
                            {recentRequests.map((request) => (
                                <li key={request.id}>
                                    <Link
                                        href="/permintaan-barang"
                                        className="flex min-h-14 items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2.5 active:bg-[#F6F9FD]"
                                    >
                                        <div className="min-w-0">
                                            <p className="truncate font-mono text-sm font-bold text-[#0B223D]">
                                                {request.request_no}
                                            </p>
                                            <p className="mt-0.5 text-xs text-[#5B6B82]">
                                                {request.needed_date
                                                    ? `Dibutuhkan ${formatDate(request.needed_date)}`
                                                    : `Dibuat ${formatDate(request.created_at)}`}
                                            </p>
                                        </div>
                                        <div className="flex shrink-0 items-center gap-1">
                                            <StatusPill tone={REQUEST_TONES[request.status] ?? 'neutral'} size="sm">
                                                {REQUEST_SHORT_LABELS[request.status] ??
                                                    request.status_label ??
                                                    request.status}
                                            </StatusPill>
                                            <ChevronRight size={18} className="text-[#8796AA]" aria-hidden="true" />
                                        </div>
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    </div>
                )}
            </section>

            {/* ===== Panduan 3 langkah ===== */}
            <section className="rounded-2xl border border-[#C3D7F2] bg-[#EEF4FC] p-4" aria-labelledby="kapten-steps">
                <h2 id="kapten-steps" className="text-base font-bold text-[#0B223D]">
                    Cara Update Perjalanan
                </h2>
                <ol className="mt-3 space-y-2.5">
                    {STEPS.map((step, index) => (
                        <li key={step} className="flex items-center gap-3 text-[15px] font-semibold text-[#0B223D]">
                            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#1D4E9E] text-sm font-bold text-white">
                                {index + 1}
                            </span>
                            <span>{step}</span>
                        </li>
                    ))}
                </ol>
            </section>
        </div>
    );
}
