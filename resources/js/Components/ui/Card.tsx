import { ReactNode } from 'react';

/**
 * Card reusable — permukaan putih netral dengan hairline tipis dan bayangan
 * lembut. Header hanya dirender bila title/description/actions diisi.
 */
export default function Card({
    title,
    description,
    actions,
    children,
    className = '',
    noPadding = false,
    bodyClassName = '',
    icon,
}: {
    title?: ReactNode;
    description?: ReactNode;
    actions?: ReactNode;
    children: ReactNode;
    className?: string;
    noPadding?: boolean;
    bodyClassName?: string;
    icon?: ReactNode;
}) {
    const hasHeader = Boolean(title || description || actions);
    return (
        <section
            className={`overflow-hidden rounded-2xl border border-hairline bg-white shadow-card ${className}`}
        >
            {hasHeader && (
                <header className="flex flex-wrap items-start justify-between gap-3 border-b border-hairline-soft px-5 py-4">
                    <div className="flex min-w-0 items-start gap-3">
                        {icon && (
                            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary-tint text-primary">
                                {icon}
                            </span>
                        )}
                        <div className="min-w-0">
                            {title && (
                                <h2 className="text-[14px] font-semibold leading-snug text-ink">
                                    {title}
                                </h2>
                            )}
                            {description && (
                                <p className="mt-0.5 text-[12px] leading-relaxed text-muted">
                                    {description}
                                </p>
                            )}
                        </div>
                    </div>
                    {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
                </header>
            )}
            <div className={`${noPadding ? '' : 'p-5'} ${bodyClassName}`}>{children}</div>
        </section>
    );
}
