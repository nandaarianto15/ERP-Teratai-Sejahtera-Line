import MobileSheet from '@/Components/kapten-mobile/MobileSheet';
import {
    ErrorBox,
    LABEL_CLASS,
    PRIMARY_BTN,
    RadioCard,
    TEXTAREA_CLASS,
} from '@/Components/kapten-mobile/ui';
import ChecklistEvidenceModal from '@/Components/voyage/ChecklistEvidenceModal';
import { router } from '@inertiajs/react';
import { Camera, CheckCircle2, Loader2 } from 'lucide-react';
import { useState } from 'react';

const STATUS_OPTIONS: Array<{ value: 'terpenuhi' | 'belum' | 'tidak_berlaku'; label: string; description: string }> = [
    { value: 'terpenuhi', label: 'Terpenuhi', description: 'Sudah dikerjakan dan bukti lengkap' },
    { value: 'belum', label: 'Belum Terpenuhi', description: 'Belum dikerjakan atau belum selesai' },
    { value: 'tidak_berlaku', label: 'Tidak Berlaku', description: 'Tidak diperlukan untuk perjalanan ini' },
];

function firstError(errors: Record<string, string | undefined>): string | null {
    const values = Object.values(errors ?? {}).filter((value): value is string => Boolean(value));
    return values.length > 0 ? values[0] : null;
}

/**
 * Bottom sheet ubah status satu item checklist.
 * - "Belum Terpenuhi" / "Tidak Berlaku": POST /perjalanan/{id}/checklist/{item}
 *   dengan { completion_status, notes? } (notes hanya dikirim bila diisi, sama seperti modal bukti desktop).
 * - "Terpenuhi" tanpa bukti/dokumen tertaut: membuka ChecklistEvidenceModal (requireMarkTerpenuhi)
 *   untuk unggah foto galeri, foto kamera langsung, atau PDF maks 5 MB; setelah bukti ada,
 *   status Terpenuhi disimpan seperti alur desktop.
 * - "Terpenuhi" saat bukti / dokumen persyaratan sudah ada: konfirmasi lalu simpan langsung.
 */
export default function ChecklistStatusSheet({
    voyageId,
    voyageCode,
    item,
    onClose,
}: {
    voyageId: number;
    voyageCode: string;
    item: Record<string, any>;
    onClose: () => void;
}) {
    const initialStatus = ['terpenuhi', 'belum', 'tidak_berlaku'].includes(String(item.completion_status))
        ? String(item.completion_status)
        : 'belum';
    const [status, setStatus] = useState<string>(initialStatus);
    const [notes, setNotes] = useState<string>(String(item.notes ?? ''));
    const [processing, setProcessing] = useState(false);
    const [serverError, setServerError] = useState<string | null>(null);
    const [evidenceOpen, setEvidenceOpen] = useState(false);

    const hasEvidence = Boolean(item.has_evidence);
    const hasLinkedDocument = Boolean(item.has_linked_document);
    const hasProof = hasEvidence || hasLinkedDocument;
    const needsEvidenceFirst = status === 'terpenuhi' && !hasProof;

    const save = () => {
        if (processing) return;
        setServerError(null);

        if (status === 'terpenuhi' && !hasProof) {
            setEvidenceOpen(true);
            return;
        }

        setProcessing(true);
        const trimmedNotes = notes.trim();
        const payload: { completion_status: string; notes?: string } = { completion_status: status };
        if (trimmedNotes !== '') payload.notes = trimmedNotes;

        router.post(`/perjalanan/${voyageId}/checklist/${item.id}`, payload, {
            preserveScroll: true,
            preserveState: true,
            onSuccess: () => onClose(),
            onError: (errors) => {
                setProcessing(false);
                setServerError(
                    firstError(errors as Record<string, string | undefined>) ??
                        'Status checklist gagal disimpan. Coba lagi.',
                );
            },
            onFinish: () => setProcessing(false),
        });
    };

    const submitLabel = needsEvidenceFirst
        ? 'Unggah Bukti & Simpan'
        : status === 'terpenuhi'
          ? 'Simpan & Tandai Terpenuhi'
          : 'Simpan Status';

    return (
        <>
            <MobileSheet
                title="Ubah Status Checklist"
                subtitle={item.name ?? 'Item checklist'}
                onClose={onClose}
                closeDisabled={processing}
                footerError={serverError}
                footer={
                    <div className="space-y-1.5">
                        <button type="button" onClick={save} disabled={processing} className={PRIMARY_BTN}>
                            {processing ? (
                                <Loader2 size={20} className="animate-spin" aria-hidden="true" />
                            ) : needsEvidenceFirst ? (
                                <Camera size={20} aria-hidden="true" />
                            ) : null}
                            {submitLabel}
                        </button>
                        <button
                            type="button"
                            onClick={onClose}
                            disabled={processing}
                            className="min-h-12 w-full rounded-xl text-[15px] font-semibold text-[#5B6B82] transition-colors hover:bg-[#F6F9FD] disabled:opacity-50"
                        >
                            Batal
                        </button>
                    </div>
                }
            >
                <div className="space-y-4">
                    <ErrorBox messages={serverError ? [serverError] : []} />

                    <div>
                        <p className={LABEL_CLASS}>Pilih Status</p>
                        <div className="space-y-2.5" role="radiogroup" aria-label="Pilih status checklist">
                            {STATUS_OPTIONS.map((option) => (
                                <RadioCard
                                    key={option.value}
                                    selected={status === option.value}
                                    onClick={() => {
                                        if (processing) return;
                                        setStatus(option.value);
                                        setServerError(null);
                                    }}
                                    title={option.label}
                                    description={option.description}
                                />
                            ))}
                        </div>
                    </div>

                    {status === 'terpenuhi' && hasProof && (
                        <div className="rounded-xl border border-[#C7E6D2] bg-[#EAF7EF] p-3.5 text-sm leading-relaxed text-[#15803D]">
                            <p className="flex items-start gap-2 font-semibold">
                                <CheckCircle2 size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
                                <span>
                                    {hasEvidence && hasLinkedDocument
                                        ? 'Bukti dan dokumen persyaratan sudah tersedia.'
                                        : hasEvidence
                                          ? 'Bukti sudah tersimpan.'
                                          : 'Dokumen persyaratan sudah tertaut.'}
                                </span>
                            </p>
                            <p className="mt-1 pl-[26px]">
                                Tekan tombol di bawah untuk menandai item ini Terpenuhi.
                            </p>
                            {hasEvidence && (
                                <button
                                    type="button"
                                    onClick={() => setEvidenceOpen(true)}
                                    disabled={processing}
                                    className="mt-2 ml-[26px] inline-flex min-h-12 items-center gap-1.5 rounded-xl border-2 border-[#1D4E9E] bg-white px-3.5 text-sm font-bold text-[#1D4E9E] active:bg-[#EEF4FC] disabled:opacity-60"
                                >
                                    <Camera size={16} aria-hidden="true" />
                                    Ganti Bukti
                                </button>
                            )}
                        </div>
                    )}

                    {status === 'terpenuhi' && !hasProof && (
                        <div className="rounded-xl border border-[#F3D6A6] bg-[#FFF6E8] p-3.5 text-sm leading-relaxed text-[#9A4708]">
                            Item berstatus <strong>Terpenuhi</strong> wajib punya bukti. Tekan tombol di bawah
                            untuk mengunggah foto JPG/PNG, mengambil foto langsung, atau dokumen PDF (maks 5 MB).
                        </div>
                    )}

                    <label className="block">
                        <span className={LABEL_CLASS}>Catatan (opsional)</span>
                        <textarea
                            value={notes}
                            onChange={(event) => setNotes(event.target.value)}
                            rows={2}
                            placeholder="Tambahkan catatan bila perlu..."
                            className={TEXTAREA_CLASS}
                            disabled={processing}
                        />
                    </label>
                </div>
            </MobileSheet>

            {evidenceOpen && (
                <ChecklistEvidenceModal
                    show={evidenceOpen}
                    onClose={() => setEvidenceOpen(false)}
                    onSaved={() => {
                        setEvidenceOpen(false);
                        onClose();
                    }}
                    voyageId={voyageId}
                    voyageCode={voyageCode}
                    item={item}
                    notes={notes}
                    requireMarkTerpenuhi
                />
            )}
        </>
    );
}
