import { router } from '@inertiajs/react';
import {
    Anchor,
    Bell,
    Boxes,
    FileStack,
    Landmark,
    Loader2,
    Search,
    Ship,
    UserCog,
    Users,
    X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

interface SearchItem {
    id: string;
    title: string;
    subtitle?: string | null;
    meta?: string | null;
    url: string;
}

interface SearchGroup {
    key: string;
    label: string;
    items: SearchItem[];
}

interface SearchResponse {
    query: string;
    total: number;
    groups: SearchGroup[];
}

const GROUP_ICONS: Record<string, typeof Ship> = {
    fleet: Ship,
    documents: FileStack,
    voyages: Anchor,
    finance: Landmark,
    inventory: Boxes,
    hr: Users,
    accounts: UserCog,
    notifications: Bell,
};

export default function UniversalSearch({
    autoFocus = false,
    onNavigate,
    className = '',
}: {
    autoFocus?: boolean;
    onNavigate?: () => void;
    className?: string;
}) {
    const [query, setQuery] = useState('');
    const [result, setResult] = useState<SearchResponse | null>(null);
    const [loading, setLoading] = useState(false);
    const [open, setOpen] = useState(false);
    const [activeIndex, setActiveIndex] = useState(-1);
    const inputRef = useRef<HTMLInputElement>(null);
    const wrapRef = useRef<HTMLDivElement>(null);
    const abortRef = useRef<AbortController | null>(null);

    const flatItems = useMemo(
        () => (result?.groups ?? []).flatMap((g) => g.items),
        [result],
    );

    useEffect(() => {
        if (autoFocus) {
            const t = window.setTimeout(() => inputRef.current?.focus(), 60);
            return () => window.clearTimeout(t);
        }
    }, [autoFocus]);

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
                e.preventDefault();
                inputRef.current?.focus();
                inputRef.current?.select();
                setOpen(true);
            }
            if (e.key === 'Escape') {
                setOpen(false);
                inputRef.current?.blur();
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, []);

    useEffect(() => {
        const onDocClick = (e: MouseEvent) => {
            if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
                setOpen(false);
            }
        };
        document.addEventListener('mousedown', onDocClick);
        return () => document.removeEventListener('mousedown', onDocClick);
    }, []);

    useEffect(() => {
        const q = query.trim();
        abortRef.current?.abort();
        setActiveIndex(-1);

        if (q.length < 2) {
            setResult(null);
            setLoading(false);
            return;
        }

        setLoading(true);
        const controller = new AbortController();
        abortRef.current = controller;
        const timer = window.setTimeout(async () => {
            try {
                const res = await fetch(`/search?q=${encodeURIComponent(q)}`, {
                    headers: { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
                    credentials: 'same-origin',
                    signal: controller.signal,
                });
                if (!res.ok) throw new Error('Gagal mencari');
                const data = (await res.json()) as SearchResponse;
                setResult(data);
                setOpen(true);
            } catch (err: any) {
                if (err?.name !== 'AbortError') {
                    setResult({ query: q, total: 0, groups: [] });
                    setOpen(true);
                }
            } finally {
                if (!controller.signal.aborted) setLoading(false);
            }
        }, 220);

        return () => {
            window.clearTimeout(timer);
            controller.abort();
        };
    }, [query]);

    const go = useCallback(
        (url: string) => {
            setOpen(false);
            onNavigate?.();
            router.visit(url);
        },
        [onNavigate],
    );

    const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'ArrowDown') {
            e.preventDefault();
            if (flatItems.length === 0) return;
            setActiveIndex((i) => (i + 1) % flatItems.length);
            setOpen(true);
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            if (flatItems.length === 0) return;
            setActiveIndex((i) => (i <= 0 ? flatItems.length - 1 : i - 1));
        } else if (e.key === 'Enter') {
            if (activeIndex >= 0 && flatItems[activeIndex]) {
                e.preventDefault();
                go(flatItems[activeIndex].url);
            }
        } else if (e.key === 'Escape') {
            setOpen(false);
        }
    };

    const showPanel = open && query.trim().length >= 2;
    let runningIndex = -1;

    return (
        <div ref={wrapRef} className={`relative ${className}`}>
            <div className="relative">
                <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8796AA]" />
                <input
                    ref={inputRef}
                    type="search"
                    value={query}
                    onChange={(e) => {
                        setQuery(e.target.value);
                        setOpen(true);
                    }}
                    onFocus={() => setOpen(true)}
                    onKeyDown={onKeyDown}
                    placeholder="Cari kapal, dokumen, transaksi…"
                    aria-label="Pencarian data"
                    className="h-10 w-full rounded-[10px] border border-hairline bg-[#F8FAFC] py-2 pl-10 pr-16 text-[13px] text-ink outline-none transition placeholder:text-[#8796AA] hover:border-[#C5D0DE] hover:bg-white focus:border-primary focus:bg-white focus:ring-[3px] focus:ring-primary/10 [&::-webkit-search-cancel-button]:hidden"
                />
                <div className="absolute right-3 top-1/2 flex -translate-y-1/2 items-center gap-1.5">
                    {loading && <Loader2 size={14} className="animate-spin text-[#5B6B82]" />}
                    {query !== '' && (
                        <button
                            type="button"
                            aria-label="Hapus pencarian"
                            onClick={() => {
                                setQuery('');
                                setResult(null);
                                inputRef.current?.focus();
                            }}
                            className="rounded-full p-1 text-[#5B6B82] hover:bg-[#E2E8F0] hover:text-[#0F172A]"
                        >
                            <X size={13} />
                        </button>
                    )}
                    <kbd className="pointer-events-none hidden rounded-md border border-[#E2E8F0] bg-white px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#5B6B82] shadow-[0_1px_1px_rgba(15,23,42,0.04)] sm:inline">
                        Ctrl K
                    </kbd>
                </div>
            </div>

            {showPanel && (
                <div className="absolute left-0 right-0 top-full z-[80] mt-2 max-h-[70vh] overflow-y-auto rounded-2xl border border-[#E2E8F0] bg-white p-2 shadow-[0_24px_60px_-24px_rgba(15,23,42,0.35)] sm:min-w-[26rem]">
                    {loading && !result && (
                        <div className="flex items-center gap-2 px-3 py-4 text-sm text-[#5B6B82]">
                            <Loader2 size={15} className="animate-spin" /> Mencari data…
                        </div>
                    )}

                    {!loading && result && result.total === 0 && (
                        <div className="px-3 py-5 text-center">
                            <p className="text-sm font-medium text-[#0F172A]">Tidak ada hasil untuk “{query.trim()}”</p>
                            <p className="mt-1 text-xs text-[#5B6B82]">
                                Hasil pencarian hanya mencakup modul yang boleh Anda akses.
                            </p>
                        </div>
                    )}

                    {result && result.total > 0 && (
                        <div className="space-y-2">
                            {result.groups.map((group) => {
                                const Icon = GROUP_ICONS[group.key] ?? Search;
                                return (
                                    <div key={group.key}>
                                        <div className="flex items-center gap-2 px-3 pb-1 pt-1.5">
                                            <Icon size={12} className="text-[#5B6B82]" />
                                            <span className="text-[10.5px] font-bold uppercase tracking-[0.1em] text-[#5B6B82]">
                                                {group.label}
                                            </span>
                                        </div>
                                        <div>
                                            {group.items.map((item) => {
                                                runningIndex += 1;
                                                const idx = runningIndex;
                                                return (
                                                    <button
                                                        key={item.id}
                                                        type="button"
                                                        onMouseEnter={() => setActiveIndex(idx)}
                                                        onClick={() => go(item.url)}
                                                        className={`flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition-colors ${
                                                            activeIndex === idx ? 'bg-[#EEF4FC]' : 'hover:bg-[#F3F6FA]'
                                                        }`}
                                                    >
                                                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#F3F6FA] text-[#0B223D]">
                                                            <Icon size={15} />
                                                        </span>
                                                        <span className="min-w-0 flex-1">
                                                            <span className="block truncate text-[13px] font-semibold text-[#0F172A]">
                                                                {item.title}
                                                            </span>
                                                            {item.subtitle && (
                                                                <span className="mt-0.5 block truncate text-[11px] text-[#5B6B82]">
                                                                    {item.subtitle}
                                                                </span>
                                                            )}
                                                        </span>
                                                        {item.meta && (
                                                            <span className="hidden shrink-0 rounded-full border border-[#E2E8F0] bg-white px-2 py-0.5 font-mono text-[9px] uppercase tracking-wide text-[#5B6B82] sm:inline">
                                                                {item.meta}
                                                            </span>
                                                        )}
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}

                    <div className="mt-1 border-t border-[#EEF2F7] px-3 pb-1 pt-2 text-[10px] text-[#5B6B82]">
                        ↑↓ pilih · Enter buka · Esc tutup · hasil mengikuti hak akses role Anda
                    </div>
                </div>
            )}
        </div>
    );
}
