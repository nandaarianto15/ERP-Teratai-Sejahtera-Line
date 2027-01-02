import MobileSheet from '@/Components/kapten-mobile/MobileSheet';
import VoyagePreparationChecklist from '@/Components/VoyagePreparationChecklist';
import VoyageProgressSteps from '@/Components/VoyageProgressSteps';
import {
    ErrorBox,
    FieldError,
    INPUT_CLASS,
    LABEL_CLASS,
    PRIMARY_BTN,
    RadioCard,
    TEXTAREA_CLASS,
    cn,
} from '@/Components/kapten-mobile/ui';
import {
    REPORTING_VOYAGE_STATUSES,
    isBackwardVoyageTransition,
    resolveVoyageStatusLabel,
} from '@/Components/voyage/voyageStatus';
import { useForm } from '@inertiajs/react';
import { AlertTriangle, Crosshair, Loader2, Ship } from 'lucide-react';
import { FormEvent, useState } from 'react';

/**
 * Bottom sheet "Update Progres" untuk kapten mobile.
 * Payload POST /perjalanan/{id}/status disamakan persis dengan modal desktop
 * (to, note, custom_status, standby_duration_minutes, vessel_filling_duration_minutes, lat, lng).
 */
export default function VoyageUpdateSheet({
    voyage,
    onClose,
}: {
    voyage: Record<string, any>;
    onClose: () => void;
}) {
    const statusOptions: Array<{ code: string; label: string }> = Array.isArray(voyage.status_options)
        ? voyage.status_options
        : [];
    const currentStatus: string = String(voyage.voyage_status ?? '');
    const isReportingStatus = REPORTING_VOYAGE_STATUSES.includes(currentStatus);
    const allowedTransitions: string[] = Array.isArray(voyage.allowed_transitions)
        ? voyage.allowed_transitions
        : [];
    const nextStatusChoices = Array.from(
        new Set<string>([...(isReportingStatus ? [currentStatus] : []), ...allowedTransitions]),
    );
    const initialTarget = allowedTransitions[0] || (isReportingStatus ? currentStatus : '');

    const form = useForm({
        to: initialTarget,
        note: '',
        custom_status: '',
        standby_duration_minutes: '',
        vessel_filling_duration_minutes: '',
        lat: voyage.vessel_last_lat != null ? String(voyage.vessel_last_lat) : '',
        lng: voyage.vessel_last_lng != null ? String(voyage.vessel_last_lng) : '',
    });

    const [locationNotice, setLocationNotice] = useState<string | null>(null);
    const [geoLocating, setGeoLocating] = useState(false);
    const [geoError, setGeoError] = useState<string | null>(null);
    const [progressOpen, setProgressOpen] = useState(true);

    const target = form.data.to;
    const selectedGuidance = target && target !== '__custom__' ? (voyage.transition_guidance?.[target] ?? null) : null;
    const statusBlockers: string[] = Array.isArray(selectedGuidance?.blockers) ? selectedGuidance.blockers : [];
    const guidanceBackward =
        Boolean(selectedGuidance?.is_backward) ||
        (target !== '__custom__' && isBackwardVoyageTransition(currentStatus, target));
    const selectedPreparationChecklist: Array<Record<string, any>> = Array.isArray(
        selectedGuidance?.preparation_checklist,
    )
        ? selectedGuidance.preparation_checklist
        : target === '__custom__'
          ? [{ key: 'custom_status', label: 'Ketik status baru', dynamic: 'custom_status' }]
          : [];
    const targetNeedsStandby = target === 'standby_bbm' || Boolean(selectedGuidance?.requires_standby);
    const targetNeedsVesselFilling = target === 'filling_vessel' || Boolean(selectedGuidance?.requires_vessel_filling);
    const targetAllowsReporting =
        isReportingStatus ||
        target === currentStatus ||
        REPORTING_VOYAGE_STATUSES.includes(target) ||
        Boolean(selectedGuidance?.allows_reporting);
    const currentLabel = resolveVoyageStatusLabel(currentStatus, statusOptions, voyage.status_label);

    const vesselLat = voyage.vessel_last_lat;
    const vesselLng = voyage.vessel_last_lng;
    const hasVesselPosition =
        vesselLat !== null &&
        vesselLat !== undefined &&
        vesselLat !== '' &&
        vesselLng !== null &&
        vesselLng !== undefined &&
        vesselLng !== '' &&
        Number.isFinite(Number(vesselLat)) &&
        Number.isFinite(Number(vesselLng));

    const choiceCodes = [...nextStatusChoices, '__custom__'];

    const useCurrentLocation = () => {
        setGeoError(null);
        if (typeof navigator === 'undefined' || !navigator.geolocation) {
            setGeoError(
                'Perangkat ini tidak mendukung lokasi. Isi koordinat manual atau pakai posisi kapal terakhir.',
            );
            return;
        }
        setGeoLocating(true);
        navigator.geolocation.getCurrentPosition(
            (position) => {
                setGeoLocating(false);
                form.setData({
                    ...form.data,
                    lat: position.coords.latitude.toFixed(6),
                    lng: position.coords.longitude.toFixed(6),
                });
                form.clearErrors('lat', 'lng');
                setLocationNotice('Lokasi saat ini sudah terisi.');
            },
            (error) => {
                setGeoLocating(false);
                setGeoError(
                    error.code === error.PERMISSION_DENIED
                        ? 'Izin lokasi ditolak. Aktifkan izin lokasi di browser, atau pakai posisi kapal terakhir.'
                        : 'Lokasi saat ini tidak tersedia. Coba lagi atau pakai posisi kapal terakhir.',
                );
            },
            { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 },
        );
    };

    const useVesselPosition = () => {
        setGeoError(null);
        if (!hasVesselPosition) {
            setGeoError('Posisi terakhir kapal belum tersedia. Isi koordinat manual.');
            return;
        }
        form.setData({
            ...form.data,
            lat: Number(vesselLat).toFixed(6),
            lng: Number(vesselLng).toFixed(6),
        });
        form.clearErrors('lat', 'lng');
        setLocationNotice('Koordinat diisi dari posisi kapal terakhir.');
    };

    const locationHelpers = (
        <div className="space-y-2.5">
            <div className="grid grid-cols-1 gap-2.5">
                <button
                    type="button"
                    onClick={useCurrentLocation}
                    disabled={geoLocating}
                    className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border-2 border-[#1D4E9E] bg-white px-3 text-[15px] font-bold text-[#1D4E9E] transition-colors active:bg-[#EEF4FC] disabled:opacity-60"
                >
                    {geoLocating ? (
                        <Loader2 size={18} className="animate-spin" aria-hidden="true" />
                    ) : (
                        <Crosshair size={18} aria-hidden="true" />
                    )}
                    Gunakan Lokasi Saya
                </button>
                <button
                    type="button"
                    onClick={useVesselPosition}
                    disabled={!hasVesselPosition}
                    className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border-2 border-[#E2E8F0] bg-white px-3 text-[15px] font-bold text-[#0B223D] transition-colors active:bg-[#F6F9FD] disabled:opacity-50"
                >
                    <Ship size={18} aria-hidden="true" />
                    Posisi Kapal Terakhir
                </button>
            </div>
            {hasVesselPosition && (
                <p className="text-xs leading-snug text-[#5B6B82]">
                    Posisi terakhir kapal: {Number(vesselLat).toFixed(6)}, {Number(vesselLng).toFixed(6)}
                    {voyage.vessel_last_position_at ? ` (${voyage.vessel_last_position_at})` : ''}
                </p>
            )}
            {locationNotice && <p className="text-sm font-medium text-[#15803D]">{locationNotice}</p>}
            {geoError && (
                <p className="rounded-xl border border-[#F3D6A6] bg-[#FFF6E8] px-3 py-2 text-sm leading-snug text-[#9A4708]">
                    {geoError}
                </p>
            )}
            <div className="grid grid-cols-2 gap-2.5">
                <label className="block">
                    <span className={LABEL_CLASS}>Latitude</span>
                    <input
                        type="number"
                        step="0.000001"
                        inputMode="decimal"
                        value={form.data.lat}
                        onChange={(event) => form.setData('lat', event.target.value)}
                        placeholder="mis. -0.502000"
                        className={cn(INPUT_CLASS, 'px-3')}
                    />
                </label>
                <label className="block">
                    <span className={LABEL_CLASS}>Longitude</span>
                    <input
                        type="number"
                        step="0.000001"
                        inputMode="decimal"
                        value={form.data.lng}
                        onChange={(event) => form.setData('lng', event.target.value)}
                        placeholder="mis. 117.153000"
                        className={cn(INPUT_CLASS, 'px-3')}
                    />
                </label>
            </div>
            <FieldError message={form.errors.lat || form.errors.lng} />
        </div>
    );

    const validateClient = (): boolean => {
        form.clearErrors();
        const trimmedNote = form.data.note.trim();

        if (!target) {
            form.setError('to', 'Pilih status tujuan.');
            return false;
        }
        if (target === '__custom__' && !form.data.custom_status.trim()) {
            form.setError('custom_status', 'Nama status baru wajib diisi.');
            return false;
        }
        if (target === 'standby_bbm') {
            if (!form.data.standby_duration_minutes || Number(form.data.standby_duration_minutes) < 1) {
                form.setError('standby_duration_minutes', 'Durasi standby wajib diisi minimal 1 menit.');
                return false;
            }
            if (form.data.lat === '' || form.data.lng === '') {
                form.setError('lat', 'Titik lokasi wajib diisi saat standby di area pengisian BBM.');
                return false;
            }
        }
        if (target === 'filling_vessel') {
            if (
                !form.data.vessel_filling_duration_minutes ||
                Number(form.data.vessel_filling_duration_minutes) < 1
            ) {
                form.setError('vessel_filling_duration_minutes', 'Durasi pengisian vessel wajib diisi minimal 1 menit.');
                return false;
            }
        }
        if (statusBlockers.length > 0) {
            return false;
        }
        if (target === currentStatus) {
            if (trimmedNote === '' && form.data.lat === '' && form.data.lng === '') {
                form.setError('note', 'Isi laporan atau titik lokasi untuk update progres.');
                return false;
            }
        } else if (guidanceBackward && trimmedNote === '') {
            form.setError('to', 'Alasan perubahan wajib diisi jika status dimundurkan.');
            return false;
        }

        return true;
    };

    const submit = (event: FormEvent) => {
        event.preventDefault();
        if (form.processing) return;
        if (!validateClient()) return;

        const trimmedNote = form.data.note.trim();
        form.transform(() => ({
            to: target,
            note: trimmedNote,
            custom_status: form.data.custom_status.trim(),
            standby_duration_minutes: form.data.standby_duration_minutes,
            vessel_filling_duration_minutes: form.data.vessel_filling_duration_minutes,
            lat: form.data.lat,
            lng: form.data.lng,
        }));
        form.post(`/perjalanan/${voyage.id}/status`, {
            preserveScroll: true,
            preserveState: true,
            onSuccess: () => onClose(),
        });
    };

    const errorMessages = Object.values(form.errors).filter(
        (value): value is string => typeof value === 'string' && value.trim() !== '',
    );
    const noteLabel = guidanceBackward
        ? 'Alasan Perubahan Status (Wajib)'
        : targetAllowsReporting
          ? 'Laporan Perjalanan / Catatan'
          : 'Catatan (opsional)';
    const notePlaceholder = guidanceBackward
        ? 'Tuliskan alasan jelas mengapa status dimundurkan...'
        : targetAllowsReporting
          ? 'mis. cuaca, posisi terkini, kendala perjalanan...'
          : 'Catatan tambahan (opsional)...';

    return (
        <MobileSheet
            title="Update Progres"
            subtitle={`Status saat ini: ${currentLabel}`}
            onClose={onClose}
            closeDisabled={form.processing}
            footerError={errorMessages[0] ?? null}
            footer={
                <div className="space-y-1.5">
                    <button
                        type="submit"
                        form="kapten-voyage-status-form"
                        disabled={form.processing || statusBlockers.length > 0}
                        className={PRIMARY_BTN}
                    >
                        {form.processing && <Loader2 size={20} className="animate-spin" aria-hidden="true" />}
                        Simpan Progres
                    </button>
                    <button
                        type="button"
                        onClick={onClose}
                        disabled={form.processing}
                        className="min-h-12 w-full rounded-xl text-[15px] font-semibold text-[#5B6B82] transition-colors hover:bg-[#F6F9FD] disabled:opacity-50"
                    >
                        Batal
                    </button>
                </div>
            }
        >
            <form id="kapten-voyage-status-form" onSubmit={submit} className="space-y-4">
                <p className="rounded-xl border border-[#C3D7F2] bg-[#EEF4FC] px-3.5 py-2.5 text-sm font-medium leading-relaxed text-[#0B223D]">
                    Pilih status baru, isi data yang perlu, lalu tekan Simpan.
                </p>

                <ErrorBox messages={errorMessages} />

                <div>
                    <p className={LABEL_CLASS}>Pilih Status Baru</p>
                    <div className="space-y-2.5" role="radiogroup" aria-label="Pilih status baru">
                        {choiceCodes.map((code) => {
                            const isCustom = code === '__custom__';
                            const isBackward = !isCustom && isBackwardVoyageTransition(currentStatus, code);
                            const label = isCustom
                                ? 'Status Lainnya'
                                : resolveVoyageStatusLabel(
                                      code,
                                      statusOptions,
                                      code === currentStatus ? voyage.status_label : null,
                                  );
                            const hint = isCustom
                                ? 'Tulis nama status baru sendiri'
                                : code === currentStatus
                                  ? 'Update laporan atau titik lokasi'
                                  : isBackward
                                    ? 'Mundur ke status ini, alasan wajib diisi'
                                    : null;

                            return (
                                <RadioCard
                                    key={code}
                                    selected={target === code}
                                    onClick={() => {
                                        if (form.processing) return;
                                        form.setData('to', code);
                                        form.clearErrors();
                                        setLocationNotice(null);
                                        setGeoError(null);
                                    }}
                                    title={label}
                                    description={hint ?? undefined}
                                />
                            );
                        })}
                    </div>
                    <FieldError message={form.errors.to} />
                </div>

                {target === '__custom__' && (
                    <label className="block">
                        <span className={LABEL_CLASS}>Nama Status Baru *</span>
                        <input
                            type="text"
                            value={form.data.custom_status}
                            onChange={(event) => form.setData('custom_status', event.target.value)}
                            placeholder="Ketik nama status baru"
                            className={INPUT_CLASS}
                        />
                        <FieldError message={form.errors.custom_status} />
                        <p className="mt-1.5 text-sm text-[#5B6B82]">
                            Status baru akan tersimpan dan muncul di pilihan status berikutnya.
                        </p>
                    </label>
                )}

                {statusBlockers.length > 0 && (
                    <div
                        role="alert"
                        className="rounded-xl border border-[#F3D6A6] bg-[#FFF6E8] p-3.5 text-sm leading-relaxed text-[#9A4708]"
                    >
                        <p className="flex items-start gap-2 font-bold">
                            <AlertTriangle size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
                            <span>Belum bisa dilanjutkan ke status ini:</span>
                        </p>
                        <ul className="mt-1.5 list-disc space-y-1 pl-5">
                            {statusBlockers.map((blocker, index) => (
                                <li key={index}>{blocker}</li>
                            ))}
                        </ul>
                    </div>
                )}

                {guidanceBackward && (
                    <div className="rounded-xl border border-[#F3D6A6] bg-[#FFF6E8] p-3.5 text-sm leading-relaxed text-[#9A4708]">
                        <strong>Perhatian:</strong> Anda memilih status mundur. Alasan perubahan wajib diisi.
                    </div>
                )}

                {targetNeedsVesselFilling && (
                    <div className="rounded-xl border border-[#E2E8F0] bg-[#F6F9FD] p-3.5">
                        <label className="block">
                            <span className={LABEL_CLASS}>Durasi Pengisian Vessel (menit) *</span>
                            <input
                                type="number"
                                min={1}
                                inputMode="numeric"
                                value={form.data.vessel_filling_duration_minutes}
                                onChange={(event) =>
                                    form.setData('vessel_filling_duration_minutes', event.target.value)
                                }
                                placeholder="mis. 120"
                                className={INPUT_CLASS}
                            />
                        </label>
                        <FieldError message={form.errors.vessel_filling_duration_minutes} />
                        <p className="mt-1.5 text-sm leading-snug text-[#5B6B82]">
                            Isi berapa menit pengisian vessel berlangsung (minimal 1 menit). Waktu mulai dicatat
                            otomatis saat disimpan.
                        </p>
                    </div>
                )}

                {targetNeedsStandby && (
                    <div className="rounded-xl border border-[#E2E8F0] bg-[#F6F9FD] p-3.5">
                        <p className="mb-2 text-sm font-bold text-[#0B223D]">Lokasi Standby di Area Pengisian BBM *</p>
                        {locationHelpers}
                        <label className="mt-3 block">
                            <span className={LABEL_CLASS}>Durasi Standby (menit) *</span>
                            <input
                                type="number"
                                min={1}
                                inputMode="numeric"
                                value={form.data.standby_duration_minutes}
                                onChange={(event) => form.setData('standby_duration_minutes', event.target.value)}
                                placeholder="mis. 60"
                                className={INPUT_CLASS}
                            />
                        </label>
                        <FieldError message={form.errors.standby_duration_minutes} />
                        <p className="mt-1.5 text-sm leading-snug text-[#5B6B82]">
                            Titik lokasi kapal akan diperbarui otomatis saat status disimpan.
                        </p>
                    </div>
                )}

                {targetAllowsReporting && !targetNeedsStandby && (
                    <div className="rounded-xl border border-[#E2E8F0] bg-[#F6F9FD] p-3.5">
                        <p className="mb-2 text-sm font-bold text-[#0B223D]">Lokasi Kapal (opsional)</p>
                        {locationHelpers}
                    </div>
                )}

                <label className="block">
                    <span className={LABEL_CLASS}>{noteLabel}</span>
                    <textarea
                        value={form.data.note}
                        onChange={(event) => form.setData('note', event.target.value)}
                        rows={3}
                        placeholder={notePlaceholder}
                        className={TEXTAREA_CLASS}
                    />
                    <FieldError message={form.errors.note} />
                </label>

                <VoyagePreparationChecklist
                    items={selectedPreparationChecklist as any}
                    values={{
                        standby_duration_minutes: form.data.standby_duration_minutes,
                        vessel_filling_duration: form.data.vessel_filling_duration_minutes,
                        lat: form.data.lat,
                        lng: form.data.lng,
                        note: form.data.note,
                        custom_status: form.data.custom_status,
                    }}
                />

                {/* Daftar progress perjalanan (sama seperti panel di modal desktop). */}
                <section className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-[#F6F9FD]">
                    <button
                        type="button"
                        onClick={() => setProgressOpen((open) => !open)}
                        aria-expanded={progressOpen}
                        className="flex min-h-12 w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left"
                    >
                        <span className="text-sm font-bold text-[#0B223D]">Progress Perjalanan</span>
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5B6B82]">
                            {progressOpen ? 'Sembunyikan' : 'Lihat daftar'}
                            <svg
                                width="16"
                                height="16"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2.2"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                aria-hidden="true"
                                className={`transition-transform duration-300 ${progressOpen ? 'rotate-180' : ''}`}
                            >
                                <path d="m6 9 6 6 6-6" />
                            </svg>
                        </span>
                    </button>
                    <div
                        className={`grid transition-all duration-300 ease-out ${
                            progressOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
                        }`}
                        aria-hidden={!progressOpen}
                    >
                        <div className="overflow-hidden">
                            <div className="max-h-72 overflow-y-auto border-t border-[#E2E8F0] bg-white p-3.5 pr-2 [scrollbar-width:thin]">
                                <VoyageProgressSteps
                                    statusOptions={voyage.status_options ?? statusOptions}
                                    currentStatus={currentStatus}
                                    checklistSummary={voyage.checklist_summary ?? null}
                                    checklistTitle="Checklist & Progres"
                                />
                            </div>
                        </div>
                    </div>
                </section>
            </form>
        </MobileSheet>
    );
}
