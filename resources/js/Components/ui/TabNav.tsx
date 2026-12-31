import { type LucideIcon } from 'lucide-react';

export interface Tab {
    key: string;
    label: string;
    icon?: LucideIcon;
    count?: number;
}

/**
 * Navigasi tab berbentuk pil yang dapat di-scroll horizontal. Dipakai untuk
 * berpindah sub-modul tanpa memenuhi layar dengan tab yang berjajar.
 */
export default function TabNav({
    tabs,
    active,
    onChange,
}: {
    tabs: Tab[];
    active: string;
    onChange: (key: string) => void;
}) {
    return (
        <div
            role="tablist"
            aria-label="Navigasi tab"
            className="mb-5 flex items-center gap-1 overflow-x-auto rounded-xl border border-hairline bg-white p-1.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
            {tabs.map((tab) => {
                const Icon = tab.icon;
                const isActive = active === tab.key;
                return (
                    <button
                        key={tab.key}
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        onClick={() => onChange(tab.key)}
                        className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-3.5 text-[13px] font-semibold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 ${
                            isActive
                                ? 'bg-primary text-white shadow-[0_6px_14px_-8px_rgba(29,78,158,0.7)]'
                                : 'text-muted hover:bg-[#F3F6FA] hover:text-ink'
                        }`}
                    >
                        {Icon && <Icon size={15} strokeWidth={2} aria-hidden="true" />}
                        <span className="whitespace-nowrap">{tab.label}</span>
                        {tab.count !== undefined && (
                            <span
                                className={`tsl-num inline-flex min-w-[20px] items-center justify-center rounded-full px-1.5 py-px text-[10.5px] font-bold leading-4 ${
                                    isActive
                                        ? 'bg-white/20 text-white'
                                        : 'bg-[#EEF2F7] text-muted'
                                }`}
                            >
                                {tab.count}
                            </span>
                        )}
                    </button>
                );
            })}
        </div>
    );
}
