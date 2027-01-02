import { CheckCircle2, ListChecks } from 'lucide-react';

export interface PreparationChecklistItem {
    key: string;
    label: string;
    hint?: string | null;
    ready?: boolean;
    dynamic?: string | null;
}

export interface PreparationChecklistValues {
    standby_duration_minutes?: string;
    vessel_filling_duration?: string;
    lat?: string;
    lng?: string;
    note?: string;
    custom_status?: string;
}

function isReady(item: PreparationChecklistItem, values: PreparationChecklistValues): boolean {
    switch (item.dynamic) {
        case 'standby_duration':
            return Number(values.standby_duration_minutes ?? '') >= 1;
        case 'vessel_filling_duration':
            return Number(values.vessel_filling_duration ?? '') >= 1;
        case 'coordinates': {
            const latText = String(values.lat ?? '').trim();
            const lngText = String(values.lng ?? '').trim();
            if (latText === '' || lngText === '') return false;
            const lat = Number(latText);
            const lng = Number(lngText);
            return (
                Number.isFinite(lat) &&
                Number.isFinite(lng) &&
                lat >= -90 &&
                lat <= 90 &&
                lng >= -180 &&
                lng <= 180
            );
        }
        case 'note':
            return String(values.note ?? '').trim() !== '';
        case 'custom_status':
            return String(values.custom_status ?? '').trim() !== '';
        default:
            return Boolean(item.ready);
    }
}

export default function VoyagePreparationChecklist({
    items,
    values,
    className = '',
}: {
    items: PreparationChecklistItem[];
    values: PreparationChecklistValues;
    className?: string;
}) {
    if (!items || items.length === 0) return null;

    const evaluated = items.map((item) => ({ item, ready: isReady(item, values) }));
    const doneCount = evaluated.filter((entry) => entry.ready).length;
    const allReady = doneCount === evaluated.length;

    return (
        <div className={`rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 ${className}`}>
            <div className="mb-2 flex items-center justify-between gap-2">
                <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[#5B6B82]">
                    <ListChecks size={13} />
                    Checklist Persiapan Progres
                </p>
                <span
                    className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold ${
                        allReady ? 'bg-[#15803D]/10 text-[#15803D]' : 'bg-[#F3F6FA] text-[#5B6B82]'
                    }`}
                >
                    {doneCount}/{evaluated.length}
                </span>
            </div>
            <p className="mb-2 text-[11px] leading-relaxed text-[#5B6B82]">
                {allReady
                    ? 'Semua persiapan sudah siap. Anda dapat melanjutkan progres.'
                    : 'Siapkan item bertanda titik berikut sebelum melanjutkan progres.'}
            </p>
            <ul className="space-y-2">
                {evaluated.map(({ item, ready }) => (
                    <li
                        key={item.key}
                        className={`flex items-start gap-2.5 rounded-lg border px-3 py-2 text-xs transition-colors ${
                            ready
                                ? 'border-[#15803D]/30 bg-[#15803D]/5 text-[#15803D]'
                                : 'border-[#E2E8F0] bg-white text-[#5B6B82]'
                        }`}
                    >
                        {ready ? (
                            <CheckCircle2 size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
                        ) : (
                            <span
                                className="mt-1 inline-block h-2 w-2 shrink-0 rounded-full bg-[#94A3B8]"
                                aria-hidden="true"
                            />
                        )}
                        <span className={ready ? 'font-medium' : ''}>{item.label}</span>
                    </li>
                ))}
            </ul>
        </div>
    );
}
