import { Link } from '@inertiajs/react';
import { ArrowUpRight } from 'lucide-react';
import { ReactNode } from 'react';

export interface PageHeaderMetric {
    label: string;
    value: ReactNode;
    sub?: string;
    tone?: 'neutral' | 'primary' | 'navy' | 'success' | 'warning' | 'danger';
    /** Bila diisi, kartu metrik menjadi tautan cepat ke halaman/tab terkait. */
    href?: string;
}

const TONE: Record<string, string> = {
    neutral: '#0F172A',
    primary: '#1D4E9E',
    navy: '#0B223D',
    success: '#15803D',
    warning: '#B45309',
    danger: '#C0262D',
};

/**
 * Header halaman standar: judul, deskripsi singkat, aksi utama di kanan,
 * dan (opsional) deretan metrik ringkas di bawahnya.
 */
export default function PageHeader({
    title,
    description,
    actions,
    eyebrow,
    metrics,
}: {
    title: string;
    description?: string;
    actions?: ReactNode;
    eyebrow?: string;
    metrics?: PageHeaderMetric[];
}) {
    return (
        <div className="mb-6">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
                <div className="min-w-0 lg:flex-1">
                    {eyebrow && (
                        <p className="mb-1.5 flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.14em] text-primary">
                            <span aria-hidden="true" className="h-1 w-4 rounded-full bg-accent" />
                            {eyebrow}
                        </p>
                    )}
                    <h1 className="text-[26px] font-bold leading-tight tracking-[-0.025em] text-ink sm:text-[28px]">
                        {title}
                    </h1>
                    {description && (
                        <p className="mt-1.5 max-w-3xl text-[13.5px] leading-relaxed text-muted">
                            {description}
                        </p>
                    )}
                </div>
                {actions && (
                    <div className="flex shrink-0 flex-wrap items-center gap-2 lg:max-w-[58%] lg:justify-end">
                        {actions}
                    </div>
                )}
            </div>

            {metrics && metrics.length > 0 && (
                <div className="mt-5 grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 lg:grid-cols-4">
                    {metrics.map((m) => {
                        const cardClass = `block min-w-0 rounded-xl border border-hairline bg-white px-4 py-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]${
                            m.href
                                ? ' group transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30'
                                : ''
                        }`;
                        const inner = (
                            <>
                                <div className="flex items-center justify-between gap-2">
                                    <p className="truncate text-[11px] font-semibold uppercase tracking-[0.06em] text-muted">
                                        {m.label}
                                    </p>
                                    {m.href && (
                                        <ArrowUpRight
                                            size={14}
                                            aria-hidden="true"
                                            className="shrink-0 text-subtle transition-colors group-hover:text-primary"
                                        />
                                    )}
                                </div>
                                <p
                                    className="tsl-num mt-1 truncate text-[22px] font-bold leading-tight tracking-tight"
                                    style={{ color: TONE[m.tone ?? 'neutral'] }}
                                >
                                    {m.value}
                                </p>
                                {m.sub && (
                                    <p className="mt-1 truncate text-[11.5px] text-muted">{m.sub}</p>
                                )}
                            </>
                        );
                        return m.href ? (
                            <Link key={m.label} href={m.href} className={cardClass}>
                                {inner}
                            </Link>
                        ) : (
                            <div key={m.label} className={cardClass}>
                                {inner}
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
