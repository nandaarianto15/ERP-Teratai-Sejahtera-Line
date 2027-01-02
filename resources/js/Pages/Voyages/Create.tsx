import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import VoyageForm from '@/Pages/Voyages/VoyageForm';
import { type PageProps } from '@/types';
import { Head, Link } from '@inertiajs/react';
import { Anchor, ArrowLeft, CalendarClock, ClipboardCheck, ListChecks, Ship } from 'lucide-react';
import { Tag } from 'antd';

const GRAIN = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='0.55'/%3E%3C/svg%3E")`;

const EASE = 'cubic-bezier(0.22,1,0.36,1)';

export default function Create({
    vessels,
    customers,
    kaptenList = [],
}: PageProps<{
    vessels: Array<{ id: number; vessel_name: string; vessel_type: string; navigation_type: string }>;
    customers: Array<{ id: number; name: string }>;
    kaptenList?: Array<{ id: number; name: string }>;
}>) {
    return (
        <AuthenticatedLayout>
            <Head title="Buat Perjalanan" />

            <style>{`
                @keyframes bt-rise {
                    0% { opacity: 0; transform: translateY(16px) scale(0.995); }
                    100% { opacity: 1; transform: translateY(0) scale(1); }
                }
                @media (prefers-reduced-motion: reduce) {
                    .bt-anim, .bt-anim * { animation: none !important; }
                }
            `}</style>

            <section
                className="bt-anim relative mb-6 overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04),0_8px_24px_-8px_rgba(15,23,42,0.06)]"
                style={{ animation: `bt-rise 0.55s ${EASE} both` }}
            >
                <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
                    <div className="absolute inset-0 opacity-[0.02]" style={{ backgroundImage: GRAIN }} />
                </div>
                <div className="relative p-6 lg:p-7">
                    <div className="max-w-2xl">
                        <Link
                            href="/perjalanan"
                            className="inline-flex items-center gap-1.5 font-mono text-[11px] font-medium uppercase tracking-[0.2em] text-[#5B6B82] transition-colors hover:text-[#1D4E9E]"
                        >
                            <ArrowLeft size={13} aria-hidden="true" />
                            Register Perjalanan
                        </Link>
                        <h1 className="mt-4 text-2xl font-semibold tracking-tight text-[#0F172A] sm:text-3xl">
                            Buat Perjalanan.
                        </h1>
                        <p className="mt-2 text-sm leading-relaxed text-[#5B6B82]">
                            Daftarkan rencana perjalanan baru. Checklist dokumen dibuat otomatis sesuai jenis kapal,
                            tipe navigasi, rute, dan muatan.
                        </p>
                        <div className="mt-4 flex flex-wrap gap-2">
                            <Tag className="inline-flex items-center gap-1.5 rounded-full border border-[#E2E8F0] bg-[#F3F6FA] px-3 py-1 text-[11px] font-medium text-[#5B6B82]">
                                <Ship size={12} aria-hidden="true" style={{ color: '#0B223D' }} />
                                Kapal & Kegiatan
                            </Tag>
                            <Tag className="inline-flex items-center gap-1.5 rounded-full border border-[#E2E8F0] bg-[#F3F6FA] px-3 py-1 text-[11px] font-medium text-[#5B6B82]">
                                <Anchor size={12} aria-hidden="true" style={{ color: '#0B223D' }} />
                                Rute & Jadwal
                            </Tag>
                            <Tag className="inline-flex items-center gap-1.5 rounded-full border border-[#E2E8F0] bg-[#F3F6FA] px-3 py-1 text-[11px] font-medium text-[#5B6B82]">
                                <ClipboardCheck size={12} aria-hidden="true" style={{ color: '#0B223D' }} />
                                Kontrak SPAL (Charter)
                            </Tag>
                            <Tag className="inline-flex items-center gap-1.5 rounded-full border border-[#E2E8F0] bg-[#F3F6FA] px-3 py-1 text-[11px] font-medium text-[#5B6B82]">
                                <ListChecks size={12} aria-hidden="true" style={{ color: '#0B223D' }} />
                                Checklist otomatis
                            </Tag>
                        </div>
                    </div>
                </div>
            </section>

            <VoyageForm vessels={vessels} customers={customers} kaptenList={kaptenList} />
        </AuthenticatedLayout>
    );
}
