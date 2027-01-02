import Modal from '@/Components/Modal';
import { formatDateTime } from '@/lib/format';
import { Download, FileText, MapPin } from 'lucide-react';

/**
 * Modal detail bukti checklist:
 * - gambar JPG/PNG: ditampilkan besar dengan overlay waktu/GPS/kode voyage;
 * - PDF: TIDAK dipratinjau di aplikasi (kebijakan TSL) - hanya tautan unduh.
 */
export default function EvidenceViewerModal({
    show,
    onClose,
    item,
    voyageCode,
}: {
    show: boolean;
    onClose: () => void;
    item: Record<string, any> | null;
    voyageCode: string;
}) {
    if (!item?.evidence_url) return null;

    const isPdf = Boolean(
        item.evidence_is_pdf ||
            item.evidence_type === 'pdf' ||
            /\.pdf(\?|$)/i.test(String(item.evidence_url ?? '')) ||
            /\.pdf$/i.test(String(item.evidence_original_name ?? '')),
    );
    const coords =
        item.evidence_lat != null && item.evidence_lng != null
            ? `${Number(item.evidence_lat).toFixed(6)}, ${Number(item.evidence_lng).toFixed(6)}`
            : '-';
    const sourceLabel = item.evidence_source === 'camera' ? 'Kamera langsung' : isPdf ? 'Dokumen PDF' : 'Unggahan';

    return (
        <Modal
            show={show}
            onClose={onClose}
            maxWidth="4xl"
            stacked
            title={`Bukti - ${item.name ?? 'Checklist'}`}
            description={`Bukti item checklist perjalanan ${voyageCode}.`}
        >
            <div className="space-y-4 p-4 sm:p-6">
                {isPdf ? (
                    <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <span className="inline-flex min-w-0 items-center gap-2 text-sm font-semibold text-[#0F172A]">
                                <FileText size={16} className="shrink-0 text-[#1D4E9E]" aria-hidden="true" />
                                <span className="truncate" title={item.evidence_original_name || 'Dokumen PDF'}>
                                    {item.evidence_original_name || 'Dokumen PDF'}
                                </span>
                            </span>
                            <a
                                href={item.evidence_url}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D4E9E] px-3 py-2 text-xs font-semibold text-white transition hover:bg-[#173F82]"
                            >
                                <Download size={14} aria-hidden="true" /> Unduh PDF
                            </a>
                        </div>
                        <p className="mt-3 text-xs leading-relaxed text-[#5B6B82]">
                            Dokumen PDF hanya disajikan sebagai unduhan, tanpa pratinjau di aplikasi.
                        </p>
                    </div>
                ) : (
                    <div className="relative mx-auto max-h-[68vh] w-fit max-w-full overflow-hidden rounded-xl border border-[#E2E8F0] bg-[#0F172A]">
                        <img
                            src={item.evidence_url}
                            alt={`Bukti ${item.name ?? 'checklist'}`}
                            className="max-h-[68vh] w-auto max-w-full object-contain"
                        />
                        <span className="pointer-events-none absolute bottom-3 left-3 max-w-[calc(100%-1.5rem)] rounded-md bg-[#0F172A]/78 px-3 py-2 font-mono text-[11px] leading-snug text-white shadow-lg">
                            <span className="block whitespace-nowrap">
                                {item.evidence_captured_at ? formatDateTime(item.evidence_captured_at) : '-'}
                            </span>
                            <span className="block whitespace-nowrap">GPS: {coords}</span>
                            <span className="block whitespace-nowrap">Voyage: {voyageCode}</span>
                        </span>
                    </div>
                )}

                <div className="grid grid-cols-1 gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs text-[#5B6B82] sm:grid-cols-3">
                    <div>
                        <p className="font-semibold uppercase tracking-wide text-[#5B6B82]">Sumber</p>
                        <p className="mt-1 text-[#0F172A]">{sourceLabel}</p>
                    </div>
                    <div>
                        <p className="font-semibold uppercase tracking-wide text-[#5B6B82]">Waktu</p>
                        <p className="mt-1 text-[#0F172A]">
                            {item.evidence_captured_at ? formatDateTime(item.evidence_captured_at) : '-'}
                        </p>
                    </div>
                    <div>
                        <p className="font-semibold uppercase tracking-wide text-[#5B6B82]">Koordinat GPS</p>
                        <p className="mt-1 inline-flex items-center gap-1 font-mono text-[#0F172A]">
                            <MapPin size={12} aria-hidden="true" /> {isPdf ? '-' : coords}
                        </p>
                    </div>
                </div>
            </div>
        </Modal>
    );
}
