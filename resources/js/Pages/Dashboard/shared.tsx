import { formatDate, formatDateTime, formatNumber, formatRupiah } from '@/lib/format';
import { Link } from '@inertiajs/react';
import { ArrowRight, ChevronRight, type LucideIcon } from 'lucide-react';
import { ReactNode } from 'react';

export type Tone = 'neutral' | 'primary' | 'navy' | 'success' | 'warning' | 'danger';

export const TONE_COLOR: Record<Tone, string> = {
    neutral: '#111827',
    primary: '#BA0C2F',
    navy: '#00205B',
    success: '#15803D',
    warning: '#B45309',
    danger: '#BA0C2F',
};

export function money(v: number | null | undefined): string {
    return formatRupiah(Number(v ?? 0));
}

export function compactMoney(v: number | null | undefined): string {
    const n = Number(v ?? 0);
    const a = Math.abs(n);
    const sign = n < 0 ? '-' : '';
    if (a >= 1_000_000_000) return `Rp ${sign}${(a / 1_000_000_000).toLocaleString('id-ID', { maximumFractionDigits: 2 })} M`;
    if (a >= 1_000_000) return `Rp ${sign}${(a / 1_000_000).toLocaleString('id-ID', { maximumFractionDigits: 1 })} jt`;
    if (a >= 1_000) return `Rp ${sign}${(a / 1_000).toLocaleString('id-ID', { maximumFractionDigits: 0 })} rb`;
    return `Rp ${sign}${a.toLocaleString('id-ID')}`;
}

export function num(v: number | null | undefined, digits = 0): string {
    return formatNumber(Number(v ?? 0), digits);
}

export function shortDate(v: string | null | undefined): string {
    return v ? formatDate(v) : '-';
}

export function dateTime(v: string | null | undefined): string {
    return v ? formatDateTime(v) : '-';
}

export function Panel({
    title,
    description,
    action,
    children,
    className = '',
    bodyClassName = '',
}: {
    title?: string;
    description?: string;
    action?: ReactNode;
    children: ReactNode;
    className?: string;
    bodyClassName?: string;
}) {
    return (
        <section className={`rounded-2xl border border-[#E3E8F0] bg-white shadow-[0_1px_2px_rgba(17,24,39,0.04),0_18px_40px_-34px_rgba(17,24,39,0.3)] ${className}`}>
            {(title || action) && (
                <header className="flex flex-wrap items-start justify-between gap-3 border-b border-[#EEF1F5] px-5 py-4">
                    <div className="min-w-0">
                        {title && <h2 className="text-sm font-semibold text-[#111827]">{title}</h2>}
                        {description && <p className="mt-0.5 text-xs leading-relaxed text-[#5B6474]">{description}</p>}
                    </div>
                    {action && <div className="shrink-0">{action}</div>}
                </header>
            )}
            <div className={`p-5 ${bodyClassName}`}>{children}</div>
        </section>
    );
}

export function SeeAll({ href, label = 'Lihat semua' }: { href: string; label?: string }) {
    return (
        <Link href={href} className="inline-flex items-center gap-0.5 text-xs font-semibold text-[#BA0C2F] hover:underline">
            {label} <ChevronRight size={13} />
        </Link>
    );
}

export function StatCard({
    label,
    value,
    sub,
    icon: Icon,
    tone = 'neutral',
    href,
}: {
    label: string;
    value: ReactNode;
    sub?: string;
    icon?: LucideIcon;
    tone?: Tone;
    href?: string;
}) {
    const color = TONE_COLOR[tone];
    const inner = (
        <>
            <div className="flex items-start justify-between gap-2">
                <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#5B6474]">{label}</p>
                {Icon && (
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl" style={{ background: `${color}12`, color }}>
                        <Icon size={17} />
                    </span>
                )}
            </div>
            <p className="mt-2 text-[26px] font-semibold leading-none tabular-nums tracking-tight" style={{ color }}>
                {value}
            </p>
            {sub && <p className="mt-2 text-[11px] leading-relaxed text-[#5B6474]">{sub}</p>}
        </>
    );

    if (href) {
        return (
            <Link
                href={href}
                className="group block rounded-2xl border border-[#E3E8F0] bg-white p-4 shadow-[0_1px_2px_rgba(17,24,39,0.03)] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#BA0C2F]/30 hover:shadow-[0_18px_36px_-26px_rgba(17,24,39,0.45)]"
            >
                {inner}
            </Link>
        );
    }

    return <div className="rounded-2xl border border-[#E3E8F0] bg-white p-4 shadow-[0_1px_2px_rgba(17,24,39,0.03)]">{inner}</div>;
}

export function Shortcut({
    href,
    label,
    description,
    icon: Icon,
    tone = 'primary',
}: {
    href: string;
    label: string;
    description?: string;
    icon: LucideIcon;
    tone?: Tone;
}) {
    const color = TONE_COLOR[tone];
    return (
        <Link
            href={href}
            className="group flex items-center gap-3 rounded-xl border border-[#E3E8F0] bg-white px-3.5 py-3 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#BA0C2F]/30 hover:shadow-[0_14px_28px_-22px_rgba(17,24,39,0.45)]"
        >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl" style={{ background: `${color}12`, color }}>
                <Icon size={17} />
            </span>
            <span className="min-w-0 flex-1">
                <span className="block text-[13px] font-semibold text-[#111827]">{label}</span>
                {description && <span className="mt-0.5 block truncate text-[11px] text-[#5B6474]">{description}</span>}
            </span>
            <ArrowRight size={14} className="shrink-0 text-[#8A94A6] transition-transform group-hover:translate-x-0.5 group-hover:text-[#BA0C2F]" />
        </Link>
    );
}

export function StatusPill({ tone = 'neutral', children }: { tone?: Tone; children: ReactNode }) {
    const color = TONE_COLOR[tone];
    return (
        <span
            className="inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-semibold"
            style={{ background: `${color}14`, color }}
        >
            {children}
        </span>
    );
}

export function ProgressBar({ value, tone = 'primary' }: { value: number; tone?: Tone }) {
    const pct = Math.max(0, Math.min(100, Number(value) || 0));
    return (
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#EEF1F5]">
            <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, background: TONE_COLOR[tone] }} />
        </div>
    );
}

export function EmptyLine({ children = 'Belum ada data.' }: { children?: ReactNode }) {
    return <p className="rounded-xl border border-dashed border-[#E3E8F0] bg-[#F8FAFC] px-3 py-5 text-center text-xs text-[#5B6474]">{children}</p>;
}

export interface ActivityRow {
    id: number | string;
    user_name?: string | null;
    action: string;
    entity_type?: string | null;
    summary?: string | null;
    timestamp?: string | null;
}

export function ActivityList({
    items,
    empty = 'Belum ada aktivitas.',
    visibleCount = 4,
    maxItems = 8,
}: {
    items: ActivityRow[];
    empty?: string;
    /** Jumlah baris yang terlihat tanpa scroll. */
    visibleCount?: number;
    /** Batas maksimum data yang ditampilkan (sisanya dapat di-scroll). */
    maxItems?: number;
}) {
    if (!items || items.length === 0) return <EmptyLine>{empty}</EmptyLine>;
    const rows = items.slice(0, maxItems);
    const scrollable = rows.length > visibleCount;
    const rowHeight = 92;

    return (
        <div
            className={scrollable ? 'overflow-y-auto pr-1 [scrollbar-width:thin]' : ''}
            style={scrollable ? { maxHeight: `${visibleCount * rowHeight}px` } : undefined}
        >
            <ul className="divide-y divide-[#F1F4F8]">
                {rows.map((a) => (
                    <li
                        key={a.id}
                        className={`flex items-start gap-3 overflow-hidden py-2.5 first:pt-0 last:pb-0 ${scrollable ? 'h-[92px]' : ''}`}
                    >
                        <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[#BA0C2F]" />
                        <div className="min-w-0 flex-1">
                            <p className="text-[12.5px] leading-snug text-[#111827]">
                                <span className="font-semibold">{a.user_name ?? 'Sistem'}</span>{' '}
                                <span className="text-[#5B6474]">{a.action}</span>
                                {a.entity_type ? <span className="text-[#5B6474]"> · {a.entity_type}</span> : null}
                            </p>
                            {a.summary && <p className="mt-0.5 line-clamp-2 text-[11.5px] leading-relaxed text-[#5B6474]">{a.summary}</p>}
                            <p className="mt-0.5 font-mono text-[10px] text-[#8A94A6]">{dateTime(a.timestamp)}</p>
                        </div>
                    </li>
                ))}
            </ul>
        </div>
    );
}

export function DashHero({
    eyebrow,
    title,
    subtitle,
    icon: Icon,
    accent = '#BA0C2F',
    right,
}: {
    eyebrow: string;
    title: string;
    subtitle: string;
    icon: LucideIcon;
    accent?: string;
    right?: ReactNode;
}) {
    return (
        <section
            className="relative mb-5 overflow-hidden rounded-2xl border border-[#E3E8F0] bg-white p-5 shadow-[0_1px_2px_rgba(17,24,39,0.04)] sm:p-6"
        >
            <div
                aria-hidden="true"
                className="pointer-events-none absolute -right-16 -top-24 h-64 w-64 rounded-full opacity-20 blur-3xl"
                style={{ background: accent }}
            />
            <div className="relative flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                <div className="flex min-w-0 items-start gap-4">
                    <span
                        className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-white shadow-lg"
                        style={{ background: `linear-gradient(135deg, ${accent}, #00205B)` }}
                    >
                        <Icon size={22} />
                    </span>
                    <div className="min-w-0">
                        <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-[#5B6474]">{eyebrow}</p>
                        <h1 className="mt-1 text-[22px] font-semibold leading-tight tracking-tight text-[#111827] sm:text-[26px]">{title}</h1>
                        <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-[#5B6474]">{subtitle}</p>
                    </div>
                </div>
                {right && <div className="shrink-0">{right}</div>}
            </div>
        </section>
    );
}

export function RingkasList({
    items,
    empty = 'Belum ada data.',
}: {
    items: Array<{ key: string | number; label: ReactNode; value?: ReactNode; sub?: ReactNode; href?: string; tone?: Tone }>;
    empty?: string;
}) {
    if (items.length === 0) return <EmptyLine>{empty}</EmptyLine>;
    return (
        <ul className="divide-y divide-[#F1F4F8]">
            {items.map((item) => {
                const content = (
                    <div className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                        <div className="min-w-0">
                            <div className="truncate text-[12.5px] font-medium text-[#111827]">{item.label}</div>
                            {item.sub && <div className="mt-0.5 truncate text-[11px] text-[#5B6474]">{item.sub}</div>}
                        </div>
                        {item.value !== undefined && (
                            <div className="shrink-0 text-right text-[12.5px] font-semibold tabular-nums" style={{ color: TONE_COLOR[item.tone ?? 'neutral'] }}>
                                {item.value}
                            </div>
                        )}
                    </div>
                );
                return (
                    <li key={item.key}>
                        {item.href ? <Link href={item.href} className="block rounded-lg transition-colors hover:bg-[#F8FAFC]">{content}</Link> : content}
                    </li>
                );
            })}
        </ul>
    );
}
