import { X } from 'lucide-react';
import { ReactNode, useEffect } from 'react';
import { cn } from './ui';

/**
 * Bottom sheet mobile yang sederhana: panel putih dari bawah, sudut atas membulat,
 * isi dapat digulir, tombol tutup besar (48px), dan footer aksi opsional yang selalu terlihat.
 * z-index di bawah Modal global (z-[1000]) agar ChecklistEvidenceModal / EvidencePreviewModal
 * tetap tampil di atas sheet ini.
 */
export default function MobileSheet({
    title,
    subtitle,
    onClose,
    children,
    footer,
    footerError,
    fullHeight = false,
    closeDisabled = false,
}: {
    title: ReactNode;
    subtitle?: ReactNode;
    onClose: () => void;
    children: ReactNode;
    footer?: ReactNode;
    /** Pesan kesalahan ringkas yang selalu terlihat tepat di atas tombol footer. */
    footerError?: string | null;
    fullHeight?: boolean;
    closeDisabled?: boolean;
}) {
    const requestClose = () => {
        if (!closeDisabled) onClose();
    };

    useEffect(() => {
        const onKey = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                if (!closeDisabled) onClose();
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [closeDisabled, onClose]);

    return (
        <div
            className="fixed inset-0 z-[900] flex flex-col justify-end"
            role="dialog"
            aria-modal="true"
            aria-label={typeof title === 'string' ? title : undefined}
        >
            <style>{`
                @keyframes bt-sheet-up {
                    from { transform: translateY(28px); opacity: 0.5; }
                    to { transform: translateY(0); opacity: 1; }
                }
                .bt-sheet-panel { animation: bt-sheet-up 0.22s cubic-bezier(0.22, 1, 0.36, 1) both; }
                @media (prefers-reduced-motion: reduce) {
                    .bt-sheet-panel { animation: none; }
                }
            `}</style>

            <button
                type="button"
                aria-label="Tutup"
                tabIndex={-1}
                onClick={requestClose}
                className="absolute inset-0 cursor-default bg-[#0B223D]/55"
            />

            <div
                className={cn(
                    'bt-sheet-panel relative flex w-full flex-col overflow-hidden rounded-t-3xl bg-white shadow-[0_-18px_50px_-18px_rgba(11,34,61,0.5)]',
                    fullHeight ? 'h-[93dvh]' : 'max-h-[90dvh]',
                )}
            >
                <div className="mx-auto mt-2.5 h-1.5 w-10 shrink-0 rounded-full bg-[#E2E8F0]" aria-hidden="true" />

                <div className="flex shrink-0 items-start justify-between gap-3 px-5 pb-3 pt-1.5">
                    <div className="min-w-0 pt-1">
                        <h2 className="text-lg font-bold leading-snug text-[#0B223D]">{title}</h2>
                        {subtitle && <div className="mt-0.5 text-sm leading-snug text-[#5B6B82]">{subtitle}</div>}
                    </div>
                    <button
                        type="button"
                        onClick={requestClose}
                        disabled={closeDisabled}
                        aria-label="Tutup"
                        className="-mr-1.5 flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-[#5B6B82] transition-colors hover:bg-[#F6F9FD] hover:text-[#0B223D] disabled:opacity-40"
                    >
                        <X size={24} aria-hidden="true" />
                    </button>
                </div>

                <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-5">{children}</div>

                {(footer || footerError) && (
                    <div className="shrink-0 border-t border-[#E2E8F0] bg-white px-5 pb-[calc(0.9rem+env(safe-area-inset-bottom))] pt-3">
                        {footerError && (
                            <p
                                role="alert"
                                className="mb-2.5 rounded-xl border border-[#F3C4C6] bg-[#FDECEC] px-3.5 py-2.5 text-sm font-semibold leading-snug text-[#B02229]"
                            >
                                {footerError}
                            </p>
                        )}
                        {footer}
                    </div>
                )}
            </div>
        </div>
    );
}
