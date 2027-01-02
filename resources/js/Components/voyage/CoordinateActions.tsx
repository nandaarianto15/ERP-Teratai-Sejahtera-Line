import { Crosshair, Loader2, Ship } from 'lucide-react';
import { useState } from 'react';

/**
 * Tombol bantu pengisian koordinat pada modal progres perjalanan:
 * - "Gunakan lokasi saat ini" (geolocation browser)
 * - "Gunakan posisi kapal terakhir" (last_lat/last_lng kapal / AIS)
 */
export default function CoordinateActions({
    onSelect,
    vesselLat,
    vesselLng,
    vesselPositionAt,
    disabled = false,
    className = '',
}: {
    onSelect: (lat: string, lng: string, source: 'geolocation' | 'vessel') => void;
    vesselLat?: number | string | null;
    vesselLng?: number | string | null;
    vesselPositionAt?: string | null;
    disabled?: boolean;
    className?: string;
}) {
    const [locating, setLocating] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const vesselLatNum = vesselLat !== null && vesselLat !== undefined && vesselLat !== '' ? Number(vesselLat) : NaN;
    const vesselLngNum = vesselLng !== null && vesselLng !== undefined && vesselLng !== '' ? Number(vesselLng) : NaN;
    const hasVesselPosition =
        Number.isFinite(vesselLatNum) &&
        Number.isFinite(vesselLngNum) &&
        vesselLatNum >= -90 &&
        vesselLatNum <= 90 &&
        vesselLngNum >= -180 &&
        vesselLngNum <= 180;

    const useCurrentLocation = () => {
        setError(null);
        if (typeof navigator === 'undefined' || !navigator.geolocation) {
            setError(
                'Perangkat/browser ini tidak mendukung geolokasi. Isi koordinat manual atau gunakan posisi kapal terakhir.',
            );
            return;
        }
        setLocating(true);
        navigator.geolocation.getCurrentPosition(
            (position) => {
                setLocating(false);
                onSelect(
                    position.coords.latitude.toFixed(6),
                    position.coords.longitude.toFixed(6),
                    'geolocation',
                );
            },
            (geoError) => {
                setLocating(false);
                const message =
                    geoError.code === geoError.PERMISSION_DENIED
                        ? 'Izin lokasi ditolak. Aktifkan izin lokasi di browser, isi koordinat manual, atau gunakan posisi kapal terakhir.'
                        : geoError.code === geoError.TIMEOUT
                          ? 'Waktu permintaan lokasi habis. Coba lagi, isi koordinat manual, atau gunakan posisi kapal terakhir.'
                          : 'Lokasi saat ini tidak tersedia. Isi koordinat manual atau gunakan posisi kapal terakhir.';
                setError(message);
            },
            { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 },
        );
    };

    const useVesselPosition = () => {
        setError(null);
        if (!hasVesselPosition) {
            setError('Posisi terakhir kapal belum tersedia. Perbarui titik lokasi kapal terlebih dahulu.');
            return;
        }
        onSelect(vesselLatNum.toFixed(6), vesselLngNum.toFixed(6), 'vessel');
    };

    return (
        <div className={className}>
            <div className="flex flex-wrap items-center gap-2">
                <button
                    type="button"
                    onClick={useCurrentLocation}
                    disabled={disabled || locating}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#1D4E9E]/30 bg-[#1D4E9E]/5 px-2.5 py-1.5 text-xs font-semibold text-[#1D4E9E] transition hover:bg-[#1D4E9E]/10 disabled:cursor-not-allowed disabled:opacity-60"
                >
                    {locating ? (
                        <Loader2 size={13} className="animate-spin" aria-hidden="true" />
                    ) : (
                        <Crosshair size={13} aria-hidden="true" />
                    )}
                    Gunakan lokasi saat ini
                </button>
                <button
                    type="button"
                    onClick={useVesselPosition}
                    disabled={disabled}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0F172A] transition hover:border-[#1D4E9E]/40 hover:text-[#1D4E9E] disabled:cursor-not-allowed disabled:opacity-60"
                >
                    <Ship size={13} aria-hidden="true" />
                    Gunakan posisi kapal terakhir
                </button>
                {hasVesselPosition && (
                    <span className="font-mono text-[10px] text-[#5B6B82]">
                        {vesselLatNum.toFixed(6)}, {vesselLngNum.toFixed(6)}
                        {vesselPositionAt ? ` · ${vesselPositionAt}` : ''}
                    </span>
                )}
            </div>
            {error && (
                <p className="mt-1.5 rounded-md border border-[#B45309]/25 bg-[#B45309]/5 px-2.5 py-1.5 text-[11px] leading-snug text-[#B45309]">
                    {error}
                </p>
            )}
        </div>
    );
}
