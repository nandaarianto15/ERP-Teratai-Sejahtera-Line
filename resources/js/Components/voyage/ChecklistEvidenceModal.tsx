import Modal from '@/Components/Modal';
import PrimaryButton from '@/Components/PrimaryButton';
import SecondaryButton from '@/Components/SecondaryButton';
import { formatDateTime } from '@/lib/format';
import { router } from '@inertiajs/react';
import {
    AlertTriangle,
    Camera,
    CheckCircle2,
    Download,
    FileText,
    ImagePlus,
    Loader2,
    MapPin,
    Upload,
} from 'lucide-react';
import { ChangeEvent, useEffect, useRef, useState } from 'react';
import CameraCaptureModal, { type CameraCaptureResult } from '@/Components/voyage/CameraCaptureModal';

const MAX_EVIDENCE_BYTES = 5 * 1024 * 1024;

function fileExtension(name: string): string {
    return (name.split('.').pop() ?? '').toLowerCase();
}

function isPdfFile(file: File | null): boolean {
    if (!file) return false;
    return file.type === 'application/pdf' || fileExtension(file.name) === 'pdf';
}

function validateEvidenceFile(file: File): string | null {
    const ext = fileExtension(file.name);
    if (['jpg', 'jpeg', 'png'].includes(ext)) {
        const typeOk = file.type === '' || ['image/jpeg', 'image/jpg', 'image/png'].includes(file.type);
        if (!typeOk) {
            return 'Format foto bukti harus JPG atau PNG.';
        }
        if (file.size > MAX_EVIDENCE_BYTES) {
            return 'Ukuran foto bukti maksimal 5 MB.';
        }
        return null;
    }
    if (ext === 'pdf') {
        const typeOk = file.type === '' || file.type === 'application/pdf';
        if (!typeOk) {
            return 'Format dokumen bukti harus PDF.';
        }
        if (file.size > MAX_EVIDENCE_BYTES) {
            return 'Ukuran dokumen bukti maksimal 5 MB.';
        }
        return null;
    }
    return 'Format bukti checklist harus JPG, PNG, atau PDF.';
}

function sourceLabel(source?: string | null, pdf?: boolean): string {
    if (pdf) return 'Dokumen PDF';
    return source === 'camera' ? 'Kamera langsung' : 'Unggahan galeri';
}

function itemIsPdf(item: Record<string, any> | null): boolean {
    if (!item) return false;
    if (item.evidence_type === 'pdf') return true;
    return (
        fileExtension(String(item.evidence_original_name ?? '')) === 'pdf' ||
        /\.pdf(\?|$)/i.test(String(item.evidence_url ?? ''))
    );
}

function firstErrorMessage(errors: Record<string, string | undefined>): string | null {
    const values = Object.values(errors ?? {}).filter((value): value is string => Boolean(value));
    return values.length > 0 ? values[0] : null;
}

/**
 * Modal bukti checklist: unggah gambar JPG/PNG, ambil foto langsung lewat kamera
 * layar penuh, atau unggah dokumen PDF (maks 5 MB).
 *
 * - `requireMarkTerpenuhi`: dibuka karena pengguna menyimpan status "Terpenuhi".
 *   Bila sudah ada bukti tersimpan, pengguna dapat mengonfirmasi bukti tersebut
 *   atau mengunggah bukti baru; status baru dipersist setelah bukti siap.
 * - Tanpa `requireMarkTerpenuhi`: dipakai tombol Unggah/Ganti Bukti; unggahan
 *   otomatis menandai item Terpenuhi di server.
 */
export default function ChecklistEvidenceModal({
    show,
    onClose,
    voyageId,
    voyageCode,
    item,
    notes,
    requireMarkTerpenuhi = false,
    onSaved,
}: {
    show: boolean;
    onClose: () => void;
    voyageId: number;
    voyageCode: string;
    item: Record<string, any> | null;
    notes?: string;
    requireMarkTerpenuhi?: boolean;
    onSaved?: () => void;
}) {
    const imageInputRef = useRef<HTMLInputElement | null>(null);
    const pdfInputRef = useRef<HTMLInputElement | null>(null);

    const [mode, setMode] = useState<'image' | 'camera' | 'pdf'>('image');
    const [file, setFile] = useState<File | null>(null);
    const [previewUrl, setPreviewUrl] = useState<string | null>(null);
    const [source, setSource] = useState<'camera' | 'upload'>('upload');
    const [lat, setLat] = useState<number | null>(null);
    const [lng, setLng] = useState<number | null>(null);
    const [capturedAt, setCapturedAt] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [processing, setProcessing] = useState(false);
    const [cameraOpen, setCameraOpen] = useState(false);

    useEffect(() => {
        return () => {
            if (previewUrl) URL.revokeObjectURL(previewUrl);
        };
    }, [previewUrl]);

    useEffect(() => {
        if (!show) return;
        setMode('image');
        setFile(null);
        setPreviewUrl((previous) => {
            if (previous) URL.revokeObjectURL(previous);
            return null;
        });
        setSource('upload');
        setLat(null);
        setLng(null);
        setCapturedAt(null);
        setError(null);
        setProcessing(false);
        setCameraOpen(false);
        if (imageInputRef.current) imageInputRef.current.value = '';
        if (pdfInputRef.current) pdfInputRef.current.value = '';
    }, [show, item?.id, requireMarkTerpenuhi]);

    const applyFile = (
        nextFile: File,
        nextSource: 'camera' | 'upload',
        nextLat: number | null,
        nextLng: number | null,
        nextCapturedAt: string | null,
    ) => {
        setPreviewUrl((previous) => {
            if (previous) URL.revokeObjectURL(previous);
            return URL.createObjectURL(nextFile);
        });
        setFile(nextFile);
        setSource(nextSource);
        setLat(nextLat);
        setLng(nextLng);
        setCapturedAt(nextCapturedAt);
        setError(null);
    };

    const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
        const selected = event.target.files?.[0] ?? null;
        if (!selected) return;
        const validationError = validateEvidenceFile(selected);
        if (validationError) {
            setError(validationError);
            event.target.value = '';
            return;
        }
        applyFile(selected, 'upload', null, null, null);
    };

    const handleCaptured = (result: CameraCaptureResult) => {
        applyFile(result.file, 'camera', result.lat, result.lng, result.capturedAt);
        setCameraOpen(false);
        setMode('camera');
    };

    const hasExistingEvidence = Boolean(item?.has_evidence && item?.evidence_url);
    const existingIsPdf = itemIsPdf(item);
    const newFileIsPdf = isPdfFile(file);
    const canSubmit = Boolean(file) || (requireMarkTerpenuhi && hasExistingEvidence);

    const submit = () => {
        if (!item?.id) return;
        if (!canSubmit) {
            setError(
                mode === 'pdf'
                    ? 'Pilih dokumen PDF terlebih dahulu.'
                    : 'Pilih gambar, ambil foto langsung, atau pilih dokumen PDF terlebih dahulu.',
            );
            return;
        }
        setError(null);
        setProcessing(true);

        const trimmedNotes = (notes ?? '').trim();
        const finish = () => {
            setProcessing(false);
            onSaved?.();
            onClose();
        };

        // Setelah bukti ada, simpan status Terpenuhi (beserta catatan bila diisi).
        const persistMarkedStatus = (uploadedNewFile: boolean) => {
            if (!requireMarkTerpenuhi) {
                finish();
                return;
            }
            // Unggah bukti sudah otomatis menandai Terpenuhi di server; cukup selesai
            // bila tidak ada catatan tambahan yang perlu disimpan.
            if (uploadedNewFile && trimmedNotes === '') {
                finish();
                return;
            }
            const payload: { completion_status: string; notes?: string } = { completion_status: 'terpenuhi' };
            if (trimmedNotes !== '') payload.notes = trimmedNotes;
            router.post(`/perjalanan/${voyageId}/checklist/${item.id}`, payload, {
                preserveScroll: true,
                preserveState: true,
                onSuccess: finish,
                onError: (errors) => {
                    setProcessing(false);
                    setError(
                        firstErrorMessage(errors) ??
                            'Bukti tersimpan, tetapi status checklist gagal diperbarui. Muat ulang halaman lalu simpan status kembali.',
                    );
                },
            });
        };

        if (file) {
            router.post(
                `/perjalanan/${voyageId}/checklist/${item.id}/evidence`,
                {
                    evidence: file,
                    source: newFileIsPdf ? 'upload' : source,
                    lat: lat !== null && !newFileIsPdf ? String(lat) : '',
                    lng: lng !== null && !newFileIsPdf ? String(lng) : '',
                    captured_at: newFileIsPdf ? '' : (capturedAt ?? ''),
                },
                {
                    forceFormData: true,
                    preserveScroll: true,
                    preserveState: true,
                    onSuccess: () => persistMarkedStatus(true),
                    onError: (errors) => {
                        setProcessing(false);
                        setError(
                            firstErrorMessage(errors) ??
                                'Gagal menyimpan bukti checklist. Periksa kembali berkas lalu coba lagi.',
                        );
                    },
                },
            );
            return;
        }

        // Tidak ada berkas baru: hanya boleh saat mengonfirmasi bukti yang sudah tersimpan.
        persistMarkedStatus(false);
    };

    const openImagePicker = () => imageInputRef.current?.click();
    const openPdfPicker = () => pdfInputRef.current?.click();

    const modeCardClass = (active: boolean) =>
        `flex items-start gap-2.5 rounded-xl border px-3 py-2.5 text-left transition ${
            active ? 'border-[#1D4E9E] bg-[#1D4E9E]/5' : 'border-[#E2E8F0] bg-white hover:border-[#1D4E9E]/40'
        }`;

    return (
        <>
            <Modal
                show={show && !cameraOpen}
                onClose={() => {
                    if (!processing) onClose();
                }}
                maxWidth="2xl"
                stacked
                title={requireMarkTerpenuhi ? 'Bukti untuk Status Terpenuhi' : 'Bukti Checklist'}
                description={`Lengkapi bukti untuk ${item?.name ?? 'item checklist'} pada perjalanan ${voyageCode}. Format gambar JPG/PNG, foto kamera langsung, atau dokumen PDF maksimal 5 MB.`}
            >
                <div className="space-y-4 p-4 sm:p-6">
                    {error && (
                        <div className="flex items-start gap-2 rounded-md border border-[#B02229]/25 bg-[#FDECEC] px-3 py-2 text-xs leading-snug text-[#B02229]">
                            <AlertTriangle size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
                            <span>{error}</span>
                        </div>
                    )}

                    {hasExistingEvidence && (
                        <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-[#5B6B82]">
                                Bukti Tersimpan Saat Ini
                            </p>
                            <div className="flex flex-col gap-3 sm:flex-row">
                                {existingIsPdf ? (
                                    <a
                                        href={item?.evidence_url}
                                        className="flex h-28 w-full shrink-0 flex-col items-center justify-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white text-xs font-semibold text-[#B02229] transition hover:bg-[#FDECEC] sm:w-40"
                                        title="Unduh dokumen bukti PDF"
                                    >
                                        <FileText size={26} aria-hidden="true" />
                                        PDF
                                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#1D4E9E]">
                                            <Download size={12} aria-hidden="true" /> Unduh
                                        </span>
                                    </a>
                                ) : (
                                    <a
                                        href={item?.evidence_url}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="block h-28 w-full shrink-0 overflow-hidden rounded-lg border border-[#E2E8F0] bg-white sm:w-40"
                                        title="Buka bukti ukuran penuh"
                                    >
                                        <img
                                            src={item?.evidence_url}
                                            alt="Bukti checklist tersimpan"
                                            className="h-full w-full object-cover"
                                        />
                                    </a>
                                )}
                                <div className="min-w-0 space-y-1 text-xs text-[#5B6B82]">
                                    <p className="inline-flex items-center gap-1.5 font-semibold text-[#15803D]">
                                        <CheckCircle2 size={13} aria-hidden="true" />
                                        {sourceLabel(item?.evidence_source, existingIsPdf)}
                                    </p>
                                    {item?.evidence_original_name && (
                                        <p className="truncate text-[#0F172A]" title={item.evidence_original_name}>
                                            {item.evidence_original_name}
                                        </p>
                                    )}
                                    {!existingIsPdf && (
                                        <>
                                            <p>
                                                Diambil:{' '}
                                                <span className="text-[#0F172A]">
                                                    {formatDateTime(item?.evidence_captured_at)}
                                                </span>
                                            </p>
                                            <p className="inline-flex items-center gap-1 font-mono text-[11px]">
                                                <MapPin size={12} aria-hidden="true" />
                                                {item?.evidence_lat !== null &&
                                                item?.evidence_lat !== undefined &&
                                                item?.evidence_lng !== null &&
                                                item?.evidence_lng !== undefined
                                                    ? `${Number(item.evidence_lat).toFixed(6)}, ${Number(item.evidence_lng).toFixed(6)}`
                                                    : 'GPS: -'}
                                            </p>
                                        </>
                                    )}
                                    {existingIsPdf && (
                                        <p className="text-[11px] leading-snug">
                                            Dokumen PDF hanya disajikan sebagai unduhan, tanpa pratinjau di aplikasi.
                                        </p>
                                    )}
                                    <p className="text-[11px] leading-snug">
                                        {requireMarkTerpenuhi
                                            ? 'Gunakan bukti tersimpan ini untuk menandai Terpenuhi, atau unggah bukti pengganti.'
                                            : 'Unggah bukti baru untuk mengganti bukti yang tersimpan.'}
                                    </p>
                                </div>
                            </div>
                        </div>
                    )}

                    <div>
                        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-[#5B6B82]">
                            Pilih Sumber Bukti
                        </p>
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                            <button type="button" onClick={() => setMode('image')} className={modeCardClass(mode === 'image')}>
                                <ImagePlus size={16} className="mt-0.5 shrink-0 text-[#1D4E9E]" aria-hidden="true" />
                                <span>
                                    <span className="block text-sm font-semibold text-[#0F172A]">Unggah Gambar</span>
                                    <span className="block text-[11px] leading-snug text-[#5B6B82]">
                                        Foto JPG/PNG dari galeri (maks 5 MB).
                                    </span>
                                </span>
                            </button>
                            <button type="button" onClick={() => setMode('camera')} className={modeCardClass(mode === 'camera')}>
                                <Camera size={16} className="mt-0.5 shrink-0 text-[#1D4E9E]" aria-hidden="true" />
                                <span>
                                    <span className="block text-sm font-semibold text-[#0F172A]">Ambil Foto Langsung</span>
                                    <span className="block text-[11px] leading-snug text-[#5B6B82]">
                                        Kamera layar penuh dengan cap waktu, GPS, dan kode perjalanan.
                                    </span>
                                </span>
                            </button>
                            <button type="button" onClick={() => setMode('pdf')} className={modeCardClass(mode === 'pdf')}>
                                <FileText size={16} className="mt-0.5 shrink-0 text-[#1D4E9E]" aria-hidden="true" />
                                <span>
                                    <span className="block text-sm font-semibold text-[#0F172A]">Unggah PDF</span>
                                    <span className="block text-[11px] leading-snug text-[#5B6B82]">
                                        Dokumen PDF (maks 5 MB), disajikan sebagai unduhan.
                                    </span>
                                </span>
                            </button>
                        </div>
                    </div>

                    <input
                        ref={imageInputRef}
                        type="file"
                        accept="image/jpeg,image/png"
                        className="hidden"
                        onChange={handleFileChange}
                    />
                    <input
                        ref={pdfInputRef}
                        type="file"
                        accept="application/pdf"
                        className="hidden"
                        onChange={handleFileChange}
                    />

                    {mode === 'image' && (
                        <div className="rounded-xl border border-dashed border-[#E2E8F0] bg-[#F8FAFC] p-4">
                            <button
                                type="button"
                                onClick={openImagePicker}
                                className="inline-flex items-center gap-2 rounded-lg border border-[#1D4E9E]/30 bg-white px-3 py-2 text-sm font-semibold text-[#1D4E9E] transition hover:bg-[#1D4E9E]/5"
                            >
                                <ImagePlus size={15} aria-hidden="true" />
                                Pilih Gambar JPG/PNG
                            </button>
                            <p className="mt-2 text-[11px] leading-snug text-[#5B6B82]">
                                Bukti unggahan gambar tidak memiliki cap waktu/GPS otomatis. Gunakan Ambil Foto Langsung
                                bila bukti memerlukan koordinat dan waktu tangkap.
                            </p>
                        </div>
                    )}

                    {mode === 'pdf' && (
                        <div className="rounded-xl border border-dashed border-[#E2E8F0] bg-[#F8FAFC] p-4">
                            <button
                                type="button"
                                onClick={openPdfPicker}
                                className="inline-flex items-center gap-2 rounded-lg border border-[#1D4E9E]/30 bg-white px-3 py-2 text-sm font-semibold text-[#1D4E9E] transition hover:bg-[#1D4E9E]/5"
                            >
                                <FileText size={15} aria-hidden="true" />
                                Pilih Dokumen PDF
                            </button>
                            <p className="mt-2 text-[11px] leading-snug text-[#5B6B82]">
                                Dokumen PDF tidak dipratinjau di aplikasi. Setelah tersimpan, dokumen dapat diunduh
                                dari kolom Bukti pada tabel checklist.
                            </p>
                        </div>
                    )}

                    {mode === 'camera' && (
                        <div className="rounded-xl border border-dashed border-[#E2E8F0] bg-[#F8FAFC] p-4">
                            <div className="flex flex-wrap items-center gap-2">
                                <button
                                    type="button"
                                    onClick={() => setCameraOpen(true)}
                                    className="inline-flex items-center gap-2 rounded-lg border border-[#1D4E9E]/30 bg-white px-3 py-2 text-sm font-semibold text-[#1D4E9E] transition hover:bg-[#1D4E9E]/5"
                                >
                                    <Camera size={15} aria-hidden="true" />
                                    {file && source === 'camera' ? 'Ambil Ulang Foto' : 'Buka Kamera'}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setMode('image');
                                        openImagePicker();
                                    }}
                                    className="inline-flex items-center gap-2 rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm font-semibold text-[#0F172A] transition hover:border-[#1D4E9E]/40 hover:text-[#1D4E9E]"
                                >
                                    <Upload size={15} aria-hidden="true" />
                                    Unggah dari Galeri
                                </button>
                            </div>
                            <p className="mt-2 text-[11px] leading-snug text-[#5B6B82]">
                                Kamera terbuka layar penuh dengan cap waktu WITA, koordinat GPS, dan kode perjalanan.
                                Bila kamera tidak tersedia, gunakan unggah gambar atau PDF.
                            </p>
                        </div>
                    )}

                    {previewUrl && file && (
                        <div className="rounded-xl border border-[#E2E8F0] bg-white p-3">
                            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                                <p className="text-xs font-semibold uppercase tracking-wide text-[#5B6B82]">
                                    Pratinjau Bukti Baru
                                </p>
                                <span className="rounded-full bg-[#F3F6FA] px-2 py-0.5 text-[11px] font-semibold text-[#5B6B82]">
                                    {sourceLabel(source, newFileIsPdf)}
                                </span>
                            </div>
                            <div className="flex flex-col gap-3 sm:flex-row">
                                {newFileIsPdf ? (
                                    <div className="flex h-40 w-full shrink-0 flex-col items-center justify-center gap-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] text-[#B02229] sm:w-60">
                                        <FileText size={34} aria-hidden="true" />
                                        <span className="text-xs font-semibold">Dokumen PDF</span>
                                    </div>
                                ) : (
                                    <div className="h-40 w-full shrink-0 overflow-hidden rounded-lg border border-[#E2E8F0] bg-[#0F172A] sm:w-60">
                                        <img
                                            src={previewUrl}
                                            alt="Pratinjau bukti baru"
                                            className="h-full w-full object-contain"
                                        />
                                    </div>
                                )}
                                <div className="min-w-0 space-y-1 text-xs text-[#5B6B82]">
                                    <p className="truncate font-medium text-[#0F172A]" title={file.name}>
                                        {file.name}
                                    </p>
                                    <p>Ukuran: {(file.size / 1024).toFixed(0)} KB (maks 5 MB)</p>
                                    {newFileIsPdf ? (
                                        <p className="text-[11px] leading-snug">
                                            Dokumen PDF akan diunduh dari kolom Bukti, tanpa pratinjau di aplikasi.
                                        </p>
                                    ) : (
                                        <>
                                            <p>
                                                Waktu:{' '}
                                                <span className="text-[#0F172A]">
                                                    {capturedAt ? formatDateTime(capturedAt) : 'mengikuti waktu unggah'}
                                                </span>
                                            </p>
                                            <p className="inline-flex items-center gap-1 font-mono text-[11px]">
                                                <MapPin size={12} aria-hidden="true" />
                                                {lat !== null && lng !== null
                                                    ? `${lat.toFixed(6)}, ${lng.toFixed(6)}`
                                                    : 'GPS: -'}
                                            </p>
                                            {source === 'camera' && lat === null && (
                                                <p className="rounded-md border border-[#B45309]/25 bg-[#B45309]/5 px-2 py-1 text-[11px] leading-snug text-[#B45309]">
                                                    Koordinat GPS tidak tersedia saat pengambilan foto (ditampilkan &quot;-&quot;
                                                    pada foto). Bukti tetap dapat disimpan.
                                                </p>
                                            )}
                                        </>
                                    )}
                                </div>
                            </div>
                        </div>
                    )}

                    <div className="flex flex-wrap justify-end gap-2 border-t border-[#E2E8F0] pt-4">
                        <SecondaryButton type="button" onClick={onClose} disabled={processing}>
                            Batal
                        </SecondaryButton>
                        <PrimaryButton
                            type="button"
                            onClick={submit}
                            disabled={!canSubmit || processing}
                            icon={processing ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />}
                        >
                            {processing
                                ? 'Menyimpan...'
                                : file
                                  ? requireMarkTerpenuhi
                                      ? 'Simpan Bukti & Tandai Terpenuhi'
                                      : 'Simpan Bukti'
                                  : hasExistingEvidence && requireMarkTerpenuhi
                                    ? 'Gunakan Bukti Tersimpan & Tandai Terpenuhi'
                                    : 'Simpan Bukti & Tandai Terpenuhi'}
                        </PrimaryButton>
                    </div>
                </div>
            </Modal>

            <CameraCaptureModal
                show={cameraOpen}
                onClose={() => setCameraOpen(false)}
                voyageCode={voyageCode}
                onCaptured={handleCaptured}
                onFallbackUpload={() => {
                    setCameraOpen(false);
                    setMode('image');
                    window.setTimeout(() => imageInputRef.current?.click(), 120);
                }}
            />
        </>
    );
}
