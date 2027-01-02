import Badge from '@/Components/ui/Badge';
import { AlertCircle, CheckCircle2, ListChecks } from 'lucide-react';

export interface VoyageChecklistPendingItem {
    id: number | null;
    name: string;
    group_code?: string | null;
    applicability?: string | null;
    code?: string | null;
}

export interface VoyageChecklistSummaryData {
    wajib_total: number;
    wajib_done: number;
    departure_total: number;
    departure_done: number;
    departure_pending: VoyageChecklistPendingItem[];
    applicable_total: number;
    applicable_done: number;
    applicable_pending: VoyageChecklistPendingItem[];
    departure_ready: boolean;
    completion_ready: boolean;
}

/**
 * Ringkasan checklist yang terhubung ke progres perjalanan:
 * - Syarat Berangkat: item wajib (kecuali bukti bongkar muat yang baru tersedia saat penutupan).
 * - Syarat Selesai: seluruh item berlaku, termasuk Surat Assist dan bukti foto penutupan.
 */
export default function VoyageChecklistSummary({
    summary,
    title = 'Ringkasan Checklist',
    onOpenChecklist,
    compact = false,
    maxItems = 6,
    className = '',
}: {
    summary?: VoyageChecklistSummaryData | null;
    title?: string;
    onOpenChecklist?: () => void;
    compact?: boolean;
    maxItems?: number;
    className?: string;
}) {
    if (!summary) return null;

    const departurePending = Array.isArray(summary.departure_pending) ? summary.departure_pending : [];
    const applicablePending = Array.isArray(summary.applicable_pending) ? summary.applicable_pending : [];
    const shownPending = applicablePending.slice(0, maxItems);
    const remainingPending = Math.max(0, applicablePending.length - shownPending.length);
    const departurePct =
        summary.departure_total > 0
            ? Math.round((summary.departure_done / summary.departure_total) * 100)
            : 100;
    const completionPct =
        summary.applicable_total > 0
            ? Math.round((summary.applicable_done / summary.applicable_total) * 100)
            : 100;

    const rows: Array<{
        key: string;
        label: string;
        done: number;
        total: number;
        pct: number;
        ready: boolean;
        hint: string;
    }> = [
        {
            key: 'departure',
            label: 'Syarat Berangkat',
            done: summary.departure_done,
            total: summary.departure_total,
            pct: departurePct,
            ready: Boolean(summary.departure_ready),
            hint: 'Checklist wajib sebelum status Siap Berangkat.',
        },
        {
            key: 'completion',
            label: 'Syarat Selesai',
            done: summary.applicable_done,
            total: summary.applicable_total,
            pct: completionPct,
            ready: Boolean(summary.completion_ready),
            hint: 'Semua item berlaku termasuk Surat Assist dan bukti bongkar muat.',
        },
    ];

    return (
        <div
            className={`rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] ${compact ? 'p-3' : 'p-4'} ${className}`}
        >
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[#5B6B82]">
                    <ListChecks size={13} aria-hidden="true" />
                    {title}
                </p>
                {onOpenChecklist && (
                    <button
                        type="button"
                        onClick={onOpenChecklist}
                        className="text-[11px] font-semibold text-[#1D4E9E] hover:underline"
                    >
                        Buka tab Checklist
                    </button>
                )}
            </div>

            <div className="space-y-2.5">
                {rows.map((row) => (
                    <div key={row.key} className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-2">
                        <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-[#0F172A]">{row.label}</span>
                            <Badge tone={row.ready ? 'success' : 'warning'} dot={false}>
                                {row.ready ? 'Siap' : 'Belum lengkap'} {row.done}/{row.total}
                            </Badge>
                        </div>
                        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#E2E8F0]">
                            <div
                                className="h-full rounded-full transition-all"
                                style={{
                                    width: `${row.pct}%`,
                                    background: row.ready ? '#15803D' : '#B45309',
                                }}
                            />
                        </div>
                        <p className="mt-1 text-[11px] leading-snug text-[#5B6B82]">{row.hint}</p>
                    </div>
                ))}
            </div>

            {applicablePending.length > 0 ? (
                <div className="mt-3 rounded-lg border border-[#B45309]/25 bg-[#B45309]/5 p-2.5">
                    <p className="mb-1.5 inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#B45309]">
                        <AlertCircle size={13} aria-hidden="true" />
                        Item checklist belum selesai ({applicablePending.length})
                    </p>
                    <ul className="space-y-1">
                        {shownPending.map((item, index) => (
                            <li
                                key={`${item.id ?? item.code ?? item.name}-${index}`}
                                className="flex items-start justify-between gap-2 text-[11px] leading-snug text-[#0F172A]"
                            >
                                <span>
                                    <span className="mr-1 font-mono text-[10px] text-[#5B6B82]">
                                        {item.group_code ?? '-'}
                                    </span>
                                    {item.name}
                                    {item.applicability === 'kondisional' && (
                                        <span className="ml-1.5 rounded bg-[#F3F6FA] px-1 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-[#5B6B82]">
                                            Kondisional
                                        </span>
                                    )}
                                </span>
                            </li>
                        ))}
                    </ul>
                    {remainingPending > 0 && (
                        <p className="mt-1 text-[11px] text-[#5B6B82]">+{remainingPending} item lainnya.</p>
                    )}
                </div>
            ) : (
                <p className="mt-3 inline-flex items-center gap-1.5 text-[11px] font-medium text-[#15803D]">
                    <CheckCircle2 size={13} aria-hidden="true" />
                    Seluruh checklist berlaku sudah terpenuhi.
                </p>
            )}

            {departurePending.length > 0 && summary.departure_total > 0 && (
                <p className="mt-2 text-[11px] leading-snug text-[#5B6B82]">
                    Penghalang keberangkatan: {departurePending.map((item) => item.name).join(', ')}.
                </p>
            )}
        </div>
    );
}
