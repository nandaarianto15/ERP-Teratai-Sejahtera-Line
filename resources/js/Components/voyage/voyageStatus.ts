import type { BadgeTone } from '@/Components/ui/Badge';
import { VOYAGE_STATUS_LABELS } from '@/Constants/navigation';

/**
 * Label status perjalanan terbaru (termasuk status baru & penggantian nama).
 * Dipakai sebagai fallback sebelum Constants/navigation.ts diperbarui, dan
 * tetap aman setelahnya karena label dari server (status_options) selalu diutamakan.
 */
export const VOYAGE_STATUS_FALLBACK_LABELS: Record<string, string> = {
    draft: 'Draf',
    planned: 'Direncanakan',
    standby_bbm: 'Standby di Area Pengisian BBM',
    filling_bbm: 'Proses Pengisian BBM',
    to_vessel_point: 'Selesai Pengisian BBM / Menuju Titik Vessel',
    filling_vessel: 'Pengisian Vessel',
    document_bbm: 'Perlengkapan Dokumen BBM',
    document_voyage: 'Perlengkapan Dokumen Perjalanan',
    ready_for_departure: 'Siap Berangkat',
    departed: 'Berangkat',
    in_transit: 'Dalam Pelayaran',
    arrived: 'Tiba',
    to_unloading_point: 'Menuju Titik Bongkar/Muat',
    anchored: 'Titik Berlabuh',
    completed: 'Selesai',
    delayed: 'Tertunda',
    cancelled: 'Dibatalkan',
};

export const VOYAGE_STATUS_TONES: Record<string, BadgeTone> = {
    planned: 'info',
    standby_bbm: 'warning',
    filling_bbm: 'warning',
    to_vessel_point: 'info',
    filling_vessel: 'info',
    document_bbm: 'warning',
    document_voyage: 'warning',
    ready_for_departure: 'success',
    departed: 'info',
    in_transit: 'info',
    arrived: 'success',
    to_unloading_point: 'info',
    anchored: 'info',
    completed: 'success',
    delayed: 'danger',
    cancelled: 'danger',
};

export const VOYAGE_WORKFLOW_ORDER: Record<string, number> = {
    planned: 1,
    standby_bbm: 2,
    filling_bbm: 3,
    to_vessel_point: 4,
    filling_vessel: 5,
    document_bbm: 6,
    document_voyage: 7,
    ready_for_departure: 8,
    departed: 9,
    in_transit: 10,
    arrived: 11,
    to_unloading_point: 12,
    anchored: 13,
    completed: 14,
    delayed: 98,
    cancelled: 99,
};

/** Status saat kapal berlayar / berada di titik kerja: boleh update laporan & titik lokasi. */
export const REPORTING_VOYAGE_STATUSES = ['departed', 'in_transit', 'arrived', 'to_unloading_point', 'anchored'];

export const isBackwardVoyageTransition = (from: string, to: string): boolean => {
    // Cabang sah: kembali mengisi BBM sebelum berangkat.
    if (from === 'ready_for_departure' && ['standby_bbm', 'filling_bbm'].includes(to)) return false;
    const oFrom = VOYAGE_WORKFLOW_ORDER[from] ?? 0;
    const oTo = VOYAGE_WORKFLOW_ORDER[to] ?? 0;
    if (oFrom > 0 && oTo > 0) {
        return oTo < oFrom;
    }
    return false;
};

export function resolveVoyageStatusLabel(
    status?: string | null,
    options?: Array<{ code: string; label: string }> | null,
    fallback?: string | null,
): string {
    if (!status) return '-';
    const optionLabel = options?.find((option) => option.code === status)?.label;
    return (
        optionLabel ??
        VOYAGE_STATUS_FALLBACK_LABELS[status] ??
        VOYAGE_STATUS_LABELS[status] ??
        fallback ??
        status.replaceAll('_', ' ')
    );
}
