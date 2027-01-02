import { type BadgeTone } from '@/Components/ui/Badge';
import { AlertTriangle } from 'lucide-react';
import { type ReactNode } from 'react';

export function cn(...parts: Array<string | false | null | undefined>): string {
    return parts.filter(Boolean).join(' ');
}

export type MobileTone = 'success' | 'warning' | 'danger' | 'info' | 'neutral';

export const TONE_BOX: Record<MobileTone, string> = {
    success: 'border-[#C7E6D2] bg-[#EAF7EF] text-[#15803D]',
    warning: 'border-[#F3D6A6] bg-[#FFF6E8] text-[#9A4708]',
    danger: 'border-[#F3C4C6] bg-[#FDECEC] text-[#B02229]',
    info: 'border-[#C3D7F2] bg-[#EEF4FC] text-[#1D4E9E]',
    neutral: 'border-[#E2E8F0] bg-[#F3F6FA] text-[#5B6B82]',
};

const TONE_DOT: Record<MobileTone, string> = {
    success: 'bg-[#15803D]',
    warning: 'bg-[#D97706]',
    danger: 'bg-[#C0262D]',
    info: 'bg-[#1D4E9E]',
    neutral: 'bg-[#8796AA]',
};

export function toMobileTone(tone: BadgeTone | string | null | undefined): MobileTone {
    if (tone === 'primary') return 'info';
    if (tone === 'success' || tone === 'warning' || tone === 'danger' || tone === 'info' || tone === 'neutral') {
        return tone;
    }
    return 'neutral';
}

/** Kelas dasar kartu putih di atas latar #F6F9FD. */
export const CARD_CLASS =
    'rounded-2xl border border-[#E2E8F0] bg-white shadow-[0_14px_34px_-26px_rgba(11,34,61,0.45)]';

/** Tombol utama besar (tinggi minimal 56px) - satu aksi utama per layar. */
export const PRIMARY_BTN =
    'inline-flex min-h-14 w-full items-center justify-center gap-2 rounded-xl bg-[#1D4E9E] px-4 text-base font-bold text-white transition-colors hover:bg-[#173F82] active:bg-[#173F82] disabled:cursor-not-allowed disabled:opacity-60';

/** Tombol sekunder besar (tinggi minimal 48px). */
export const SECONDARY_BTN =
    'inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border-2 border-[#E2E8F0] bg-white px-4 text-[15px] font-semibold text-[#0B223D] transition-colors hover:border-[#1D4E9E]/40 active:bg-[#F6F9FD] disabled:cursor-not-allowed disabled:opacity-60';

/** Tombol outline biru besar (tinggi minimal 48px) untuk aksi sekunder di kartu. */
export const OUTLINE_BTN =
    'inline-flex min-h-12 items-center justify-center gap-1.5 rounded-xl border-2 border-[#1D4E9E] bg-white px-3 text-[15px] font-bold text-[#1D4E9E] transition-colors active:bg-[#EEF4FC] disabled:cursor-not-allowed disabled:opacity-60';

/** Input besar (tinggi minimal 56px, teks 16px agar tidak auto-zoom di iOS). */
export const INPUT_CLASS =
    'block w-full min-h-14 rounded-xl border border-[#E2E8F0] bg-white px-3.5 text-base text-[#0B223D] placeholder:text-[#8796AA] focus:border-[#1D4E9E] focus:outline-none focus:ring-2 focus:ring-[#1D4E9E]/20';

/** Textarea besar (area sentuh lega, teks 16px). */
export const TEXTAREA_CLASS =
    'block w-full rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-3 text-base leading-relaxed text-[#0B223D] placeholder:text-[#8796AA] focus:border-[#1D4E9E] focus:outline-none focus:ring-2 focus:ring-[#1D4E9E]/20';

export const LABEL_CLASS = 'mb-1.5 block text-sm font-semibold text-[#0B223D]';

export function StatusPill({
    tone = 'neutral',
    size = 'md',
    children,
    className = '',
}: {
    tone?: MobileTone;
    size?: 'sm' | 'md' | 'lg';
    children: ReactNode;
    className?: string;
}) {
    return (
        <span
            className={cn(
                'inline-flex items-center gap-1.5 rounded-full border font-semibold leading-tight',
                TONE_BOX[tone],
                size === 'lg'
                    ? 'px-3.5 py-2 text-[15px]'
                    : size === 'sm'
                      ? 'px-2.5 py-1 text-xs'
                      : 'px-3 py-1.5 text-[13px]',
                className,
            )}
        >
            <span aria-hidden="true" className={cn('h-2 w-2 shrink-0 rounded-full', TONE_DOT[tone])} />
            {children}
        </span>
    );
}

/** Kotak ringkasan kesalahan (daftar pesan validasi) - selalu mudah dibaca. */
export function ErrorBox({ messages, title = 'Periksa kembali isian berikut:' }: { messages: string[]; title?: string }) {
    const list = Array.from(new Set(messages.filter((message) => Boolean(message && message.trim()))));
    if (list.length === 0) return null;

    return (
        <div
            role="alert"
            className="rounded-xl border border-[#F3C4C6] bg-[#FDECEC] p-3.5 text-sm font-medium leading-relaxed text-[#B02229]"
        >
            <p className="flex items-start gap-2 font-bold">
                <AlertTriangle size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
                <span>{title}</span>
            </p>
            <ul className="mt-1.5 list-disc space-y-1 pl-5">
                {list.map((message, index) => (
                    <li key={index}>{message}</li>
                ))}
            </ul>
        </div>
    );
}

export function FieldError({ message }: { message?: string | null }) {
    if (!message) return null;
    return <p className="mt-1.5 text-sm font-medium text-[#B02229]">{message}</p>;
}

/** Kartu pilihan radio besar untuk bottom sheet (status baru / status checklist). */
export function RadioCard({
    selected,
    onClick,
    title,
    description,
}: {
    selected: boolean;
    onClick: () => void;
    title: ReactNode;
    description?: ReactNode;
}) {
    return (
        <button
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={onClick}
            className={cn(
                'flex min-h-14 w-full items-center gap-3 rounded-xl border-2 p-3.5 text-left transition-colors',
                selected ? 'border-[#1D4E9E] bg-[#EEF4FC]' : 'border-[#E2E8F0] bg-white active:bg-[#F6F9FD]',
            )}
        >
            <span
                aria-hidden="true"
                className={cn(
                    'flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2',
                    selected ? 'border-[#1D4E9E]' : 'border-[#CBD5E1]',
                )}
            >
                {selected && <span className="h-3 w-3 rounded-full bg-[#1D4E9E]" />}
            </span>
            <span className="min-w-0">
                <span className={cn('block text-base font-bold leading-snug', selected ? 'text-[#1D4E9E]' : 'text-[#0B223D]')}>
                    {title}
                </span>
                {description && <span className="mt-0.5 block text-sm leading-snug text-[#5B6B82]">{description}</span>}
            </span>
        </button>
    );
}
