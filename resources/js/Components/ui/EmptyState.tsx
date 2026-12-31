import { type LucideIcon } from 'lucide-react';
import { ReactNode } from 'react';

/**
 * Empty state informatif: menjelaskan kondisi kosong dan langkah berikutnya.
 */
export default function EmptyState({
    icon: Icon,
    title,
    description,
    action,
}: {
    icon?: LucideIcon;
    title: string;
    description?: string;
    action?: ReactNode;
}) {
    return (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#D5DEE9] bg-[#FAFCFE] px-6 py-12 text-center">
            {Icon && (
                <span className="mb-3.5 flex h-12 w-12 items-center justify-center rounded-2xl border border-primary/10 bg-primary-tint text-primary">
                    <Icon size={22} strokeWidth={1.8} />
                </span>
            )}
            <h3 className="text-[14.5px] font-semibold text-ink">{title}</h3>
            {description && (
                <p className="mt-1.5 max-w-md text-[13px] leading-relaxed text-muted">
                    {description}
                </p>
            )}
            {action && <div className="mt-4">{action}</div>}
        </div>
    );
}
