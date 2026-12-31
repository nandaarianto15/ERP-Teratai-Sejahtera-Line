import { type LucideIcon } from 'lucide-react';
import { ReactNode } from 'react';

const TONES: Record<string, { color: string; bg: string; border: string }> = {
    neutral: { color: '#0F172A', bg: '#F1F5F9', border: '#E2E8F0' },
    success: { color: '#15803D', bg: '#EAF7EF', border: '#C7E6D2' },
    warning: { color: '#B45309', bg: '#FFF6E8', border: '#F3D6A6' },
    danger: { color: '#C0262D', bg: '#FDECEC', border: '#F3C4C6' },
    info: { color: '#1D4E9E', bg: '#EEF4FC', border: '#C3D7F2' },
};

/**
 * Kartu KPI ringkas — angka menjadi fokus utama, label dan konteks dibuat
 * tenang agar mudah dipindai.
 */
export default function StatCard({
    label,
    value,
    sub,
    icon: Icon,
    tone = 'neutral',
    onClick,
}: {
    label: string;
    value: ReactNode;
    sub?: ReactNode;
    icon?: LucideIcon;
    tone?: 'neutral' | 'success' | 'warning' | 'danger' | 'info';
    onClick?: () => void;
}) {
    const t = TONES[tone] ?? TONES.neutral;
    const Tag = onClick ? 'button' : 'div';

    return (
        <Tag
            type={onClick ? 'button' : undefined}
            onClick={onClick}
            className={`group block w-full rounded-2xl border border-hairline bg-white p-4 text-left shadow-card transition-all duration-200 ${
                onClick
                    ? 'cursor-pointer hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-card-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30'
                    : ''
            }`}
        >
            <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                    <p className="truncate text-[11.5px] font-semibold uppercase tracking-[0.06em] text-muted">
                        {label}
                    </p>
                    <div className="tsl-num mt-1.5 break-words text-[24px] font-bold leading-tight tracking-tight text-ink">
                        {value}
                    </div>
                    {sub && (
                        <p className="mt-1.5 text-[11.5px] leading-relaxed text-muted">{sub}</p>
                    )}
                </div>
                {Icon && (
                    <span
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border"
                        style={{ color: t.color, background: t.bg, borderColor: t.border }}
                    >
                        <Icon size={17} strokeWidth={2} />
                    </span>
                )}
            </div>
        </Tag>
    );
}
