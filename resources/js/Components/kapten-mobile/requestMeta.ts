import { type MobileTone } from './ui';

const LEGACY_STATUS_MAP: Record<string, string> = {
    disetujui_atasan: 'disetujui',
    diproses: 'disetujui',
};

/** Samakan status lama (dua tahap) dengan status baru satu tahap. */
export function normalizeRequestStatus(status: string | null | undefined): string {
    const raw = String(status ?? '');
    return LEGACY_STATUS_MAP[raw] ?? raw;
}

export const REQUEST_STATUS_LABELS: Record<string, string> = {
    diajukan: 'Menunggu Persetujuan',
    disetujui: 'Disetujui',
    ditolak: 'Ditolak',
    selesai: 'Selesai',
};

export const REQUEST_STATUS_TONES: Record<string, MobileTone> = {
    diajukan: 'warning',
    disetujui: 'info',
    ditolak: 'danger',
    selesai: 'success',
};

export const REQUEST_FILTERS: Array<{ key: string; label: string }> = [
    { key: 'semua', label: 'Semua' },
    { key: 'diajukan', label: 'Menunggu Persetujuan' },
    { key: 'disetujui', label: 'Disetujui' },
    { key: 'ditolak', label: 'Ditolak' },
    { key: 'selesai', label: 'Selesai' },
];

export const FULFILLMENT_LABELS: Record<string, string> = {
    pending: 'Menunggu',
    terpenuhi: 'Terpenuhi',
    non_stok: 'Non-stok',
};

export function formatQty(value: unknown, unit?: string | null): string {
    const n = Number(value ?? 0);
    const safe = Number.isFinite(n) ? n : 0;
    const formatted = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 }).format(safe);
    return unit ? `${formatted} ${unit}` : formatted;
}
