import { ReactNode } from 'react';

export type BadgeTone =
    | 'success'
    | 'warning'
    | 'danger'
    | 'info'
    | 'neutral'
    | 'primary';

const TONES: Record<BadgeTone, { bg: string; border: string; text: string; dot: string }> = {
    success: { bg: '#EAF7EF', border: '#C7E6D2', text: '#146C35', dot: '#15803D' },
    warning: { bg: '#FFF6E8', border: '#F3D6A6', text: '#9A4708', dot: '#D97706' },
    danger: { bg: '#FDECEC', border: '#F3C4C6', text: '#B02229', dot: '#C0262D' },
    info: { bg: '#EEF4FC', border: '#C3D7F2', text: '#1D4E9E', dot: '#1D4E9E' },
    neutral: { bg: '#F3F6FA', border: '#E2E8F0', text: '#5B6B82', dot: '#8796AA' },
    primary: { bg: '#1D4E9E', border: '#1D4E9E', text: '#FFFFFF', dot: '#FFFFFF' },
};

/**
 * Badge status reusable — selalu menampilkan titik warna + label agar status
 * dapat dikenali dengan cepat tanpa bergantung pada warna saja.
 */
export default function Badge({
    tone = 'neutral',
    children,
    dot = true,
    className = '',
}: {
    tone?: BadgeTone;
    children: ReactNode;
    dot?: boolean;
    className?: string;
}) {
    const t = TONES[tone];
    return (
        <span
            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-[3px] text-[11.5px] font-semibold leading-[1.45] ${className}`}
            style={{ background: t.bg, borderColor: t.border, color: t.text }}
        >
            {dot && (
                <span
                    aria-hidden="true"
                    className="h-1.5 w-1.5 shrink-0 rounded-full"
                    style={{ background: t.dot }}
                />
            )}
            {children}
        </span>
    );
}
