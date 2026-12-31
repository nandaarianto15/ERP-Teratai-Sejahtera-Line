import { RotateCcw, SlidersHorizontal } from 'lucide-react';
import { ReactNode } from 'react';

/**
 * Panel filter & pencarian standar untuk halaman daftar (Armada, Perjalanan,
 * Dokumen, Laporan). Memberi struktur yang jelas: kepala panel berwarna lembut
 * dengan ikon, jumlah filter aktif + tombol Reset, lalu isi filter berlabel.
 */
export default function FilterPanel({
    title = 'Filter & Pencarian',
    hint,
    activeCount = 0,
    onReset,
    actions,
    children,
    className = '',
}: {
    title?: string;
    hint?: string;
    activeCount?: number;
    onReset?: () => void;
    actions?: ReactNode;
    children: ReactNode;
    className?: string;
}) {
    return (
        <section
            className={`mb-5 overflow-hidden rounded-2xl border border-[#D9E3EF] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04),0_22px_46px_-32px_rgba(15,23,42,0.38)] ${className}`}
        >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EDF1F7] bg-[#F6F9FD] px-4 py-3 sm:px-5">
                <div className="flex min-w-0 items-center gap-2.5">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#D9E3EF] bg-white text-primary shadow-[0_1px_2px_rgba(15,23,42,0.05)]">
                        <SlidersHorizontal size={15} aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                        <p className="text-[12.5px] font-semibold leading-tight text-ink">{title}</p>
                        {hint && <p className="mt-0.5 truncate text-[11px] leading-tight text-[#8796AA]">{hint}</p>}
                    </div>
                </div>
                <div className="flex items-center gap-2">
                    {actions}
                    {onReset && activeCount > 0 && (
                        <>
                            <span className="rounded-full border border-[#C3D7F2] bg-white px-2.5 py-1 font-mono text-[10.5px] font-semibold text-primary">
                                {activeCount} filter aktif
                            </span>
                            <button
                                type="button"
                                onClick={onReset}
                                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-2.5 text-[11.5px] font-semibold text-[#5B6B82] transition-colors hover:border-primary/40 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
                            >
                                <RotateCcw size={12} aria-hidden="true" /> Reset
                            </button>
                        </>
                    )}
                </div>
            </div>
            <div className="p-4 sm:p-5">{children}</div>
        </section>
    );
}

/** Pembungkus satu bidang filter: label di atas, kontrol di bawah. */
export function FilterField({
    label,
    className = '',
    children,
}: {
    label: ReactNode;
    className?: string;
    children: ReactNode;
}) {
    return (
        <div className={`min-w-0 ${className}`}>
            <span className="mb-1.5 block text-[11.5px] font-semibold leading-4 text-[#52627A]">{label}</span>
            {children}
        </div>
    );
}

/** Label tak terlihat untuk merapikan tombol aksi agar sejajar dengan kontrol lain. */
export function FilterActionLabel({ children = 'Terapkan' }: { children?: ReactNode }) {
    return (
        <span aria-hidden="true" className="select-none opacity-0">
            {children}
        </span>
    );
}
