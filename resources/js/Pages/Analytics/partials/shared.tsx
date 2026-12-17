import { VOYAGE_STATUS_LABELS } from '@/Constants/navigation';
import { classNames, formatNumber, formatRupiah } from '@/lib/format';
import { AlertTriangle, CheckCircle2, Info, TrendingDown, TrendingUp, type LucideIcon } from 'lucide-react';
import { type ReactNode } from 'react';

export type Row = Record<string, any>;

export const VIZ = {
    primary: '#BA0C2F',
    navy: '#00205B',
    teal: '#0F766E',
    green: '#15803D',
    amber: '#B45309',
    purple: '#6D28D9',
    sky: '#0369A1',
    slate: '#64748B',
    pink: '#DB2777',
};

export const PIE_COLORS = [
    '#BA0C2F',
    '#00205B',
    '#0F766E',
    '#B45309',
    '#6D28D9',
    '#0369A1',
    '#15803D',
    '#DB2777',
    '#64748B',
    '#C2410C',
];

export const VOYAGE_STATUS_COLORS: Record<string, string> = {
    draft: '#64748B',
    planned: '#00205B',
    document_preparation: '#0369A1',
    internal_review: '#6D28D9',
    awaiting_external_approval: '#B45309',
    ready_for_departure: '#0F766E',
    departed: '#2563EB',
    in_transit: '#0891B2',
    arrived: '#7C3AED',
    voyage_closure: '#4F46E5',
    completed: '#15803D',
    delayed: '#D97706',
    cancelled: '#BA0C2F',
};

/**
 * Transformasi data voyage bulanan menjadi seri per status nyata.
 * Tidak ada penggabungan status generik: semua status memakai label yang sama
 * dengan halaman Voyage Management (VOYAGE_STATUS_LABELS).
 */
export function buildVoyageStatusSeries(rows: Row[], statusRows: Row[] = []): { data: Row[]; statuses: string[] } {
    const present = new Set<string>();
    (rows ?? []).forEach((row) => {
        Object.entries((row.status_counts ?? {}) as Record<string, number>).forEach(([key, value]) => {
            if (Number(value ?? 0) > 0) present.add(key);
        });
    });
    (statusRows ?? []).forEach((row) => {
        if (Number(row.count ?? 0) > 0 && row.status) present.add(String(row.status));
    });
    if (present.size === 0) {
        (rows ?? []).forEach((row) => {
            if (Number(row.completed ?? 0) > 0) present.add('completed');
            if (Number(row.delayed ?? 0) > 0) present.add('delayed');
            if (Number(row.cancelled ?? 0) > 0) present.add('cancelled');
        });
    }

    const order = Object.keys(VOYAGE_STATUS_LABELS);
    const statuses = [
        ...order.filter((status) => present.has(status)),
        ...Array.from(present).filter((status) => !order.includes(status)),
    ];

    const data = (rows ?? []).map((row) => {
        const counts = (row.status_counts ?? null) as Record<string, number> | null;
        const out: Row = { label: row.label, total: row.total };
        statuses.forEach((status) => {
            if (counts) {
                out[status] = Number(counts[status] ?? 0);
            } else if (status === 'completed') {
                out[status] = Number(row.completed ?? 0);
            } else if (status === 'delayed') {
                out[status] = Number(row.delayed ?? 0);
            } else if (status === 'cancelled') {
                out[status] = Number(row.cancelled ?? 0);
            } else {
                out[status] = 0;
            }
        });
        return out;
    });

    return { data, statuses };
}

export const TOOLTIP_STYLE = {
    borderRadius: 12,
    border: '1px solid #E3E8F0',
    fontSize: 12,
    boxShadow: '0 12px 30px -18px rgba(17,24,39,0.35)',
};

export const AXIS_TICK = { fontSize: 11, fill: '#5B6474' };

export function compactRp(value: number): string {
    const n = Number(value ?? 0);
    const a = Math.abs(n);
    const sign = n < 0 ? '-' : '';
    if (a >= 1_000_000_000) return `${sign}Rp ${(a / 1_000_000_000).toLocaleString('id-ID', { maximumFractionDigits: 1 })} M`;
    if (a >= 1_000_000) return `${sign}Rp ${(a / 1_000_000).toLocaleString('id-ID', { maximumFractionDigits: 1 })} jt`;
    if (a >= 1_000) return `${sign}Rp ${(a / 1_000).toLocaleString('id-ID', { maximumFractionDigits: 0 })} rb`;
    return `${sign}Rp ${a.toLocaleString('id-ID', { maximumFractionDigits: 0 })}`;
}

export function compactNum(value: number): string {
    const n = Number(value ?? 0);
    const a = Math.abs(n);
    const sign = n < 0 ? '-' : '';
    if (a >= 1_000_000_000) return `${sign}${(a / 1_000_000_000).toLocaleString('id-ID', { maximumFractionDigits: 1 })} M`;
    if (a >= 1_000_000) return `${sign}${(a / 1_000_000).toLocaleString('id-ID', { maximumFractionDigits: 1 })} jt`;
    if (a >= 1_000) return `${sign}${(a / 1_000).toLocaleString('id-ID', { maximumFractionDigits: 1 })} rb`;
    return `${sign}${a.toLocaleString('id-ID', { maximumFractionDigits: 1 })}`;
}

export function rp(value: unknown): string {
    return formatRupiah(Number(value ?? 0));
}

export function num(value: unknown, digits = 0): string {
    return formatNumber(Number(value ?? 0), digits);
}

export function pct(value: unknown, digits = 1): string {
    const n = Number(value ?? 0);
    return `${formatNumber(Number.isFinite(n) ? n : 0, digits)}%`;
}

export function sumOf(rows: Row[], key: string): number {
    return (rows ?? []).reduce((acc, row) => acc + Number(row?.[key] ?? 0), 0);
}

export function isEmptySeries(rows: Row[], keys: string[]): boolean {
    if (!rows || rows.length === 0) return true;
    return rows.every((row) => keys.every((key) => Number(row?.[key] ?? 0) === 0));
}

export function Panel({ className = '', children }: { className?: string; children: ReactNode }) {
    return (
        <section
            className={classNames(
                'rounded-[20px] border border-[#E3E8F0] bg-white p-5 shadow-[0_1px_2px_rgba(17,24,39,0.04),0_18px_40px_-34px_rgba(17,24,39,0.35)]',
                className,
            )}
        >
            {children}
        </section>
    );
}

export function ChartCard({
    title,
    hint,
    action,
    className = '',
    children,
}: {
    title: string;
    hint?: string;
    action?: ReactNode;
    className?: string;
    children: ReactNode;
}) {
    return (
        <Panel className={className}>
            <div className="mb-4 flex items-start justify-between gap-3">
                <div className="min-w-0">
                    <h3 className="text-[13px] font-semibold uppercase tracking-[0.06em] text-[#111827]">{title}</h3>
                    {hint && <p className="mt-0.5 text-[11px] leading-relaxed text-[#5B6474]">{hint}</p>}
                </div>
                {action && <div className="shrink-0">{action}</div>}
            </div>
            {children}
        </Panel>
    );
}

export function ChartBox({
    height = 280,
    empty = false,
    emptyText = 'Belum ada data untuk ditampilkan pada periode ini.',
    children,
}: {
    height?: number;
    empty?: boolean;
    emptyText?: string;
    children: ReactNode;
}) {
    return (
        <div className="relative w-full" style={{ height }}>
            {children}
            {empty && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                    <p className="rounded-xl border border-[#E3E8F0] bg-white/95 px-4 py-2 text-xs text-[#5B6474] shadow-sm">
                        {emptyText}
                    </p>
                </div>
            )}
        </div>
    );
}

export function EmptyBox({ text }: { text: string }) {
    return (
        <div className="flex h-[260px] items-center justify-center rounded-xl border border-dashed border-[#E3E8F0] bg-[#F8FAFC] text-xs text-[#5B6474]">
            {text}
        </div>
    );
}

const KPI_TONES: Record<string, string> = {
    neutral: '#111827',
    primary: '#BA0C2F',
    navy: '#00205B',
    success: '#15803D',
    warning: '#B45309',
    info: '#0369A1',
};

export function KpiCard({
    label,
    value,
    sub,
    icon: Icon,
    tone = 'neutral',
    delta,
    deltaInvert = false,
}: {
    label: string;
    value: ReactNode;
    sub?: ReactNode;
    icon?: LucideIcon;
    tone?: keyof typeof KPI_TONES;
    delta?: number | null;
    deltaInvert?: boolean;
}) {
    const color = KPI_TONES[tone] ?? KPI_TONES.neutral;
    const hasDelta = delta !== null && delta !== undefined && Number.isFinite(Number(delta));
    const up = Number(delta) >= 0;
    const good = deltaInvert ? !up : up;

    return (
        <div className="rounded-2xl border border-[#E3E8F0] bg-white p-4 shadow-[0_1px_2px_rgba(17,24,39,0.03)]">
            <div className="flex items-start justify-between gap-2">
                <p className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-[#5B6474]">{label}</p>
                {Icon && (
                    <span
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl"
                        style={{ background: `${color}14`, color }}
                    >
                        <Icon size={15} />
                    </span>
                )}
            </div>
            <p className="mt-2 truncate text-[21px] font-semibold leading-none tabular-nums tracking-tight" style={{ color }}>
                {value}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-[#5B6474]">
                {hasDelta && (
                    <span
                        className={classNames(
                            'inline-flex items-center gap-0.5 font-semibold',
                            good ? 'text-[#15803D]' : 'text-[#BA0C2F]',
                        )}
                    >
                        {up ? <TrendingUp size={12} /> : <TrendingDown size={12} />}
                        {up ? '+' : ''}
                        {formatNumber(Number(delta), 1)}%
                    </span>
                )}
                {sub && <span className="min-w-0 truncate">{sub}</span>}
            </div>
        </div>
    );
}

export function MiniStat({ label, value, tone }: { label: string; value: ReactNode; tone?: 'danger' | 'success' | 'warning' }) {
    const color = tone === 'danger' ? '#BA0C2F' : tone === 'success' ? '#15803D' : tone === 'warning' ? '#B45309' : '#111827';
    return (
        <div className="rounded-xl border border-[#E3E8F0] bg-[#F8FAFC] px-3 py-2.5">
            <p className="truncate font-mono text-[9.5px] uppercase tracking-[0.12em] text-[#5B6474]">{label}</p>
            <p className="mt-1 truncate text-sm font-semibold tabular-nums" style={{ color }}>
                {value}
            </p>
        </div>
    );
}

const INSIGHT_ICON: Record<string, LucideIcon> = {
    success: CheckCircle2,
    danger: AlertTriangle,
    warning: AlertTriangle,
    info: Info,
};

const INSIGHT_COLOR: Record<string, { bg: string; border: string; color: string }> = {
    success: { bg: '#F0FDF4', border: '#BBF7D0', color: '#15803D' },
    danger: { bg: '#FDF2F4', border: '#F5C2CC', color: '#BA0C2F' },
    warning: { bg: '#FFFBEB', border: '#FDE68A', color: '#B45309' },
    info: { bg: '#EFF6FF', border: '#BFDBFE', color: '#0369A1' },
};

export function InsightCard({ insight }: { insight: Row }) {
    const tone = String(insight.tone ?? 'info');
    const Icon = INSIGHT_ICON[tone] ?? Info;
    const palette = INSIGHT_COLOR[tone] ?? INSIGHT_COLOR.info;
    return (
        <div
            className="rounded-2xl border p-4"
            style={{ background: palette.bg, borderColor: palette.border }}
        >
            <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                    <span
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/80"
                        style={{ color: palette.color }}
                    >
                        <Icon size={14} />
                    </span>
                    <span
                        className="font-mono text-[9.5px] font-semibold uppercase tracking-[0.14em]"
                        style={{ color: palette.color }}
                    >
                        {insight.category ?? 'Analisis'}
                    </span>
                </div>
                <span
                    className="shrink-0 rounded-full bg-white/80 px-2 py-0.5 font-mono text-[10px] font-semibold tabular-nums"
                    style={{ color: palette.color }}
                >
                    {insight.metric ?? '-'}
                </span>
            </div>
            <p className="mt-2.5 text-[13px] font-semibold text-[#111827]">{insight.title ?? '-'}</p>
            <p className="mt-1 text-[11.5px] leading-relaxed text-[#4B5563]">{insight.detail ?? '-'}</p>
        </div>
    );
}

export function SectionLabel({ children, hint }: { children: ReactNode; hint?: string }) {
    return (
        <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
            <h2 className="text-base font-semibold tracking-tight text-[#111827]">{children}</h2>
            {hint && <p className="text-xs text-[#5B6474]">{hint}</p>}
        </div>
    );
}
