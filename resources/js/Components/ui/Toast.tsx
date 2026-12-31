import { AlertCircle, CheckCircle2, Info, TriangleAlert, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

export type ToastTone = 'success' | 'error' | 'warning' | 'info';

const TONE_STYLE: Record<
    ToastTone,
    { icon: typeof CheckCircle2; color: string; bg: string; border: string; bar: string }
> = {
    success: {
        icon: CheckCircle2,
        color: '#146C35',
        bg: '#F3FBF6',
        border: '#C7E6D2',
        bar: '#15803D',
    },
    error: {
        icon: AlertCircle,
        color: '#B02229',
        bg: '#FEF5F5',
        border: '#F3C4C6',
        bar: '#C0262D',
    },
    warning: {
        icon: TriangleAlert,
        color: '#9A4708',
        bg: '#FFFBF3',
        border: '#F3D6A6',
        bar: '#D97706',
    },
    info: {
        icon: Info,
        color: '#1D4E9E',
        bg: '#F5F9FF',
        border: '#C3D7F2',
        bar: '#1D4E9E',
    },
};

/** Toast reusable — notifikasi ringan di pojok layar dengan durasi wajar. */
export function Toast({
    tone,
    title,
    message,
    onClose,
}: {
    tone: ToastTone;
    title: string;
    message?: string;
    onClose: () => void;
}) {
    const style = TONE_STYLE[tone];
    const Icon = style.icon;
    return (
        <div
            role={tone === 'error' ? 'alert' : 'status'}
            className="pointer-events-auto relative flex w-[min(92vw,23rem)] items-start gap-3 overflow-hidden rounded-xl border bg-white p-3.5 pe-9 shadow-pop"
            style={{ borderColor: style.border, background: style.bg }}
        >
            <span aria-hidden="true" className="absolute inset-y-0 left-0 w-1" style={{ background: style.bar }} />
            <Icon size={18} className="mt-0.5 shrink-0" style={{ color: style.color }} aria-hidden="true" />
            <div className="min-w-0">
                <p className="text-[13px] font-semibold leading-snug" style={{ color: style.color }}>
                    {title}
                </p>
                {message && <p className="mt-0.5 text-[12.5px] leading-relaxed text-muted">{message}</p>}
            </div>
            <button
                type="button"
                onClick={onClose}
                aria-label="Tutup notifikasi"
                className="absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-md text-muted transition-colors hover:bg-black/5 hover:text-ink"
            >
                <X size={14} />
            </button>
        </div>
    );
}

interface FlashToast {
    id: number;
    tone: ToastTone;
    title: string;
    message?: string;
}

/**
 * Host toast global untuk pesan flash dari server (berhasil / gagal).
 * Toast hilang otomatis setelah 5 detik dan dapat ditutup manual.
 */
export function ToastHost({ success, error }: { success?: string | null; error?: string | null }) {
    const [toasts, setToasts] = useState<FlashToast[]>([]);
    const seq = useRef(0);
    const lastKey = useRef<string>('');

    useEffect(() => {
        const key = `${success ?? ''}|${error ?? ''}`;
        if (key === '|' || key === lastKey.current) return;
        lastKey.current = key;
        const additions: FlashToast[] = [];
        if (success) {
            seq.current += 1;
            additions.push({ id: seq.current, tone: 'success', title: 'Berhasil', message: success });
        }
        if (error) {
            seq.current += 1;
            additions.push({ id: seq.current, tone: 'error', title: 'Terjadi kendala', message: error });
        }
        setToasts((prev) => [...prev.slice(-2), ...additions]);
        const ids = additions.map((t) => t.id);
        window.setTimeout(() => {
            setToasts((prev) => prev.filter((t) => !ids.includes(t.id)));
        }, 5200);
    }, [success, error]);

    if (toasts.length === 0) return null;

    return (
        <div
            aria-live="polite"
            className="pointer-events-none fixed bottom-5 right-4 z-[2000] flex flex-col gap-2 sm:right-6"
        >
            {toasts.map((t) => (
                <Toast
                    key={t.id}
                    tone={t.tone}
                    title={t.title}
                    message={t.message}
                    onClose={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}
                />
            ))}
        </div>
    );
}
