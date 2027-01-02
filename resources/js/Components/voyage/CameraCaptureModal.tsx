import { AlertTriangle, ImagePlus, Loader2, MapPin, RefreshCw, SwitchCamera, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

export interface CameraCaptureResult {
    file: File;
    lat: number | null;
    lng: number | null;
    capturedAt: string;
    source: 'camera';
}

type CameraFacing = 'environment' | 'user';

/** Format waktu WITA (Asia/Makassar) untuk cap waktu pada pratinjau & foto. */
export function formatWitaTimestamp(date: Date): string {
    try {
        const parts = new Intl.DateTimeFormat('id-ID', {
            timeZone: 'Asia/Makassar',
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            hour12: false,
        }).formatToParts(date);
        const get = (type: string) => parts.find((part) => part.type === type)?.value ?? '';
        return `${get('day')}-${get('month')}-${get('year')} ${get('hour')}:${get('minute')}:${get('second')} WITA`;
    } catch {
        return date.toLocaleString('id-ID');
    }
}

function describeCameraError(error: any): string {
    const name = String(error?.name ?? '');
    if (name === 'NotAllowedError' || name === 'SecurityError') {
        return 'Akses kamera ditolak. Izinkan kamera pada browser/pengaturan situs lalu coba lagi, atau gunakan unggah berkas dari galeri.';
    }
    if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        return 'Kamera tidak ditemukan pada perangkat ini. Gunakan unggah berkas dari galeri sebagai gantinya.';
    }
    if (name === 'NotReadableError' || name === 'TrackStartError') {
        return 'Kamera sedang digunakan aplikasi lain atau tidak dapat dibaca. Tutup aplikasi tersebut lalu coba lagi, atau gunakan unggah berkas dari galeri.';
    }
    if (name === 'OverconstrainedError' || name === 'ConstraintNotSatisfiedError') {
        return 'Kamera dengan arah yang diminta tidak tersedia di perangkat ini. Coba ganti kamera atau gunakan unggah berkas dari galeri.';
    }
    return 'Kamera tidak dapat diakses. Pastikan aplikasi dibuka melalui HTTPS/localhost dan izin kamera aktif, atau gunakan unggah berkas dari galeri.';
}

function CameraFullscreen({
    voyageCode,
    onCaptured,
    onCancel,
    onFallbackUpload,
}: {
    voyageCode: string;
    onCaptured: (result: CameraCaptureResult) => void;
    onCancel: () => void;
    onFallbackUpload?: () => void;
}) {
    const videoRef = useRef<HTMLVideoElement | null>(null);
    const streamRef = useRef<MediaStream | null>(null);
    const geoWatchRef = useRef<number | null>(null);
    const devicesRef = useRef<MediaDeviceInfo[]>([]);

    const [facing, setFacing] = useState<CameraFacing>('environment');
    const [activeFacing, setActiveFacing] = useState<CameraFacing>('environment');
    const [cameraState, setCameraState] = useState<'starting' | 'ready' | 'error'>('starting');
    const [cameraError, setCameraError] = useState<string | null>(null);
    const [cameraCount, setCameraCount] = useState<number>(0);
    const [attempt, setAttempt] = useState(0);
    const [geo, setGeo] = useState<{ lat: number; lng: number; accuracy: number | null } | null>(null);
    const [geoWarning, setGeoWarning] = useState<string | null>(null);
    const [now, setNow] = useState<Date>(() => new Date());
    const [capturing, setCapturing] = useState(false);
    const [captureError, setCaptureError] = useState<string | null>(null);

    const isMirrored = activeFacing === 'user';

    const stopStream = useCallback(() => {
        if (streamRef.current) {
            streamRef.current.getTracks().forEach((track) => track.stop());
            streamRef.current = null;
        }
        const video = videoRef.current;
        if (video) {
            try {
                video.srcObject = null;
            } catch {
                // abaikan
            }
        }
    }, []);

    // Kunci scroll halaman selama overlay kamera penuh terbuka.
    useEffect(() => {
        if (typeof document === 'undefined') return;
        const previous = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        return () => {
            document.body.style.overflow = previous;
        };
    }, []);

    // Mulai / ganti kamera setiap kali arah kamera berubah atau pengguna menekan coba lagi.
    useEffect(() => {
        let cancelled = false;

        const refreshDevices = async () => {
            try {
                if (navigator.mediaDevices?.enumerateDevices) {
                    const devices = await navigator.mediaDevices.enumerateDevices();
                    const cameras = devices.filter((device) => device.kind === 'videoinput');
                    devicesRef.current = cameras;
                    if (!cancelled) setCameraCount(cameras.length);
                }
            } catch {
                // daftar perangkat opsional
            }
        };

        const pickDeviceId = (target: CameraFacing): string | null => {
            const cameras = devicesRef.current.filter((device) => device.kind === 'videoinput' && device.deviceId);
            if (cameras.length < 2) return null;
            const pattern = target === 'user' ? /front|depan|user|face/i : /back|rear|belakang|environment|world/i;
            return cameras.find((device) => pattern.test(device.label || ''))?.deviceId ?? null;
        };

        const startCamera = async () => {
            setCameraState('starting');
            setCameraError(null);
            setCaptureError(null);

            if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
                setCameraState('error');
                setCameraError(
                    'Kamera tidak tersedia di browser ini. Pastikan aplikasi diakses melalui HTTPS atau localhost dan perangkat memiliki kamera, atau gunakan unggah berkas dari galeri.',
                );
                return;
            }

            stopStream();

            const videoConstraints: MediaTrackConstraints = {
                facingMode: { ideal: facing },
                width: { ideal: 1280 },
                height: { ideal: 720 },
            };
            const deviceId = pickDeviceId(facing);
            if (deviceId) {
                videoConstraints.deviceId = { ideal: deviceId };
            }

            try {
                const stream = await navigator.mediaDevices.getUserMedia({
                    video: videoConstraints,
                    audio: false,
                });
                if (cancelled) {
                    stream.getTracks().forEach((track) => track.stop());
                    return;
                }
                streamRef.current = stream;

                // Tentukan arah kamera aktual dari track agar pencerminan pratinjau & hasil foto konsisten.
                const track = stream.getVideoTracks()[0];
                const settings = typeof track?.getSettings === 'function' ? track.getSettings() : {};
                const settingsFacing =
                    settings.facingMode === 'user' || settings.facingMode === 'environment'
                        ? (settings.facingMode as CameraFacing)
                        : null;
                if (!cancelled) {
                    setActiveFacing(settingsFacing ?? facing);
                }

                const video = videoRef.current;
                if (video) {
                    video.srcObject = stream;
                    try {
                        await video.play();
                    } catch {
                        // atribut autoPlay + playsInline tetap menjalankan pratinjau
                    }
                }
                await refreshDevices();
                if (!cancelled) {
                    setCameraState('ready');
                }
            } catch (error: any) {
                if (cancelled) return;
                setCameraState('error');
                setCameraError(describeCameraError(error));
            }
        };

        startCamera();

        return () => {
            cancelled = true;
            stopStream();
        };
    }, [facing, attempt, stopStream]);

    // Geolokasi realtime untuk overlay & metadata foto.
    useEffect(() => {
        if (typeof navigator !== 'undefined' && navigator.geolocation) {
            geoWatchRef.current = navigator.geolocation.watchPosition(
                (position) => {
                    setGeo({
                        lat: position.coords.latitude,
                        lng: position.coords.longitude,
                        accuracy: Number.isFinite(position.coords.accuracy) ? position.coords.accuracy : null,
                    });
                    setGeoWarning(null);
                },
                (geoError) => {
                    setGeo(null);
                    setGeoWarning(
                        geoError.code === geoError.PERMISSION_DENIED
                            ? 'Izin lokasi ditolak. Koordinat GPS ditampilkan "-" dan tidak tercatat pada foto.'
                            : 'Lokasi GPS tidak tersedia. Koordinat GPS ditampilkan "-" dan tidak tercatat pada foto.',
                    );
                },
                { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
            );
        } else {
            setGeoWarning(
                'Perangkat/browser tidak mendukung geolokasi. Koordinat GPS ditampilkan "-" dan tidak tercatat pada foto.',
            );
        }

        const timer = window.setInterval(() => setNow(new Date()), 1000);

        return () => {
            window.clearInterval(timer);
            if (geoWatchRef.current !== null && typeof navigator !== 'undefined' && navigator.geolocation) {
                navigator.geolocation.clearWatch(geoWatchRef.current);
                geoWatchRef.current = null;
            }
        };
    }, []);

    const coordsText = geo ? `${geo.lat.toFixed(6)}, ${geo.lng.toFixed(6)}` : '-';

    const handleSwitchCamera = () => {
        if (cameraState === 'starting') return;
        setCaptureError(null);
        setFacing((previous) => (previous === 'environment' ? 'user' : 'environment'));
    };

    const handleFallback = () => {
        if (onFallbackUpload) {
            onFallbackUpload();
        } else {
            onCancel();
        }
    };

    const capture = async () => {
        const video = videoRef.current;
        if (!video || cameraState !== 'ready' || video.readyState < 2 || !video.videoWidth || !video.videoHeight) {
            setCaptureError('Pratinjau kamera belum siap. Tunggu sebentar lalu coba lagi.');
            return;
        }

        setCaptureError(null);
        setCapturing(true);
        try {
            const capturedDate = new Date();
            const width = video.videoWidth;
            const height = video.videoHeight;

            const canvas = document.createElement('canvas');
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext('2d');
            if (!ctx) {
                throw new Error('canvas-unavailable');
            }

            // Kamera depan dicerminkan persis seperti pratinjau (scaleX(-1));
            // kamera belakang digambar apa adanya (tidak dibalik).
            if (isMirrored) {
                ctx.save();
                ctx.translate(width, 0);
                ctx.scale(-1, 1);
                ctx.drawImage(video, 0, 0, width, height);
                ctx.restore();
            } else {
                ctx.drawImage(video, 0, 0, width, height);
            }

            // Overlay dibakar permanen ke dalam foto (tidak ikut tercermin).
            const lines = [
                formatWitaTimestamp(capturedDate),
                `GPS: ${coordsText}`,
                `Voyage: ${voyageCode}`,
            ];
            const fontSize = Math.max(14, Math.round(width * 0.024));
            const padX = Math.round(fontSize * 0.8);
            const padY = Math.round(fontSize * 0.6);
            const lineHeight = Math.round(fontSize * 1.4);
            ctx.font = `600 ${fontSize}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
            ctx.textBaseline = 'top';

            const textWidth = Math.max(...lines.map((line) => ctx.measureText(line).width));
            const boxWidth = Math.min(width - padX * 2, Math.ceil(textWidth + padX * 2));
            const boxHeight = padY * 2 + lineHeight * lines.length;
            const boxX = padX;
            const boxY = Math.max(padX, height - boxHeight - padX);

            ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
            ctx.fillRect(boxX, boxY, boxWidth, boxHeight);
            ctx.fillStyle = 'rgba(29, 78, 158, 0.95)';
            ctx.fillRect(boxX, boxY, Math.max(4, Math.round(fontSize * 0.18)), boxHeight);

            ctx.fillStyle = '#FFFFFF';
            lines.forEach((line, index) => {
                ctx.fillText(line, boxX + padX, boxY + padY + index * lineHeight);
            });

            const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.9));
            if (!blob) {
                throw new Error('blob-failed');
            }

            const stamp = `${capturedDate.getFullYear()}${String(capturedDate.getMonth() + 1).padStart(2, '0')}${String(
                capturedDate.getDate(),
            ).padStart(2, '0')}-${String(capturedDate.getHours()).padStart(2, '0')}${String(
                capturedDate.getMinutes(),
            ).padStart(2, '0')}${String(capturedDate.getSeconds()).padStart(2, '0')}`;
            const safeCode = String(voyageCode || 'voyage').replace(/[^A-Za-z0-9_-]+/g, '_');
            const file = new File([blob], `bukti-${safeCode}-${stamp}.jpg`, { type: 'image/jpeg' });

            onCaptured({
                file,
                lat: geo ? Number(geo.lat.toFixed(6)) : null,
                lng: geo ? Number(geo.lng.toFixed(6)) : null,
                capturedAt: capturedDate.toISOString(),
                source: 'camera',
            });
        } catch {
            setCaptureError('Gagal memproses foto. Coba ambil ulang.');
        } finally {
            setCapturing(false);
        }
    };

    return (
        <div
            className="fixed inset-0 z-[3000] flex h-[100dvh] w-screen flex-col bg-[#0B1220] text-white"
            role="dialog"
            aria-modal="true"
            aria-label="Ambil Foto Bukti Langsung"
        >
            {/* Bilah atas: tombol tutup jelas, judul, tombol ganti kamera depan/belakang */}
            <div className="relative z-20 flex shrink-0 items-center justify-between gap-3 px-4 py-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
                <button
                    type="button"
                    onClick={onCancel}
                    aria-label="Tutup kamera"
                    className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-white/10 px-3 text-sm font-semibold text-white transition hover:bg-white/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
                >
                    <X size={20} aria-hidden="true" />
                    <span>Tutup</span>
                </button>
                <div className="min-w-0 text-center">
                    <p className="truncate text-sm font-semibold">Ambil Foto Bukti Langsung</p>
                    <p className="truncate font-mono text-[11px] text-white/65">Voyage {voyageCode}</p>
                </div>
                <button
                    type="button"
                    onClick={handleSwitchCamera}
                    disabled={cameraState === 'starting'}
                    aria-label="Ganti kamera depan atau belakang"
                    title={facing === 'environment' ? 'Beralih ke kamera depan' : 'Beralih ke kamera belakang'}
                    className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-white/10 px-3 text-xs font-semibold text-white transition hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
                >
                    <SwitchCamera size={18} aria-hidden="true" />
                    <span>{facing === 'environment' ? 'Kamera Depan' : 'Kamera Belakang'}</span>
                </button>
            </div>

            {/* Area pratinjau kamera penuh */}
            <div className="relative min-h-0 flex-1 overflow-hidden bg-black">
                <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className="absolute inset-0 h-full w-full object-contain"
                    style={isMirrored ? { transform: 'scaleX(-1)' } : undefined}
                />

                {cameraState === 'ready' && (
                    <div className="pointer-events-none absolute left-4 top-4 max-w-[calc(100%-2rem)] rounded-lg bg-[#0F172A]/80 px-3 py-2 font-mono text-[11px] leading-snug text-white shadow-lg backdrop-blur-sm sm:text-xs">
                        <p className="whitespace-nowrap">{formatWitaTimestamp(now)}</p>
                        <p className="whitespace-nowrap">GPS: {coordsText}</p>
                        <p className="whitespace-nowrap">Voyage: {voyageCode}</p>
                        {geoWarning && (
                            <p className="mt-1 flex items-start gap-1 font-sans text-[10px] leading-snug text-[#F3D6A6]">
                                <AlertTriangle size={11} className="mt-0.5 shrink-0" aria-hidden="true" />
                                <span>GPS tidak tersedia. Koordinat ditampilkan &quot;-&quot;.</span>
                            </p>
                        )}
                    </div>
                )}

                {cameraState === 'ready' && (
                    <div className="pointer-events-none absolute right-4 top-4 rounded-full bg-[#0F172A]/70 px-2.5 py-1 text-[10px] font-semibold text-white/85">
                        {isMirrored ? 'Kamera depan (cermin)' : 'Kamera belakang'}
                        {cameraCount > 1 ? ` · ${cameraCount} kamera` : ''}
                    </div>
                )}

                {cameraState === 'starting' && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[#0B1220]/85 px-6 text-center">
                        <Loader2 size={26} className="animate-spin" aria-hidden="true" />
                        <p className="text-sm font-medium">Menyiapkan kamera...</p>
                        <p className="max-w-xs text-xs text-white/65">
                            {facing === 'user' ? 'Mengaktifkan kamera depan.' : 'Mengaktifkan kamera belakang.'}
                        </p>
                    </div>
                )}

                {cameraState === 'error' && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 overflow-y-auto bg-[#0B1220]/95 px-6 py-8 text-center">
                        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#F3D6A6]/15 text-[#F3D6A6]">
                            <AlertTriangle size={24} aria-hidden="true" />
                        </span>
                        <p className="max-w-md text-sm font-semibold">Kamera tidak dapat digunakan</p>
                        <p className="max-w-md text-xs leading-relaxed text-white/75">{cameraError}</p>
                        <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
                            <button
                                type="button"
                                onClick={() => setAttempt((value) => value + 1)}
                                className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-semibold text-[#0F172A] transition hover:bg-white/90"
                            >
                                <RefreshCw size={14} aria-hidden="true" />
                                Coba Lagi
                            </button>
                            <button
                                type="button"
                                onClick={handleFallback}
                                className="inline-flex items-center gap-1.5 rounded-full bg-[#1D4E9E] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#173F82]"
                            >
                                <ImagePlus size={14} aria-hidden="true" />
                                Unggah dari Galeri
                            </button>
                        </div>
                    </div>
                )}

                {captureError && (
                    <div className="absolute bottom-4 left-1/2 z-20 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 rounded-lg border border-[#B02229]/40 bg-[#FDECEC] px-3 py-2 text-center text-xs font-medium text-[#B02229] shadow-lg">
                        {captureError}
                    </div>
                )}
            </div>

            {/* Bilah bawah: galeri, tombol rana, info arah kamera */}
            <div className="relative z-20 flex shrink-0 items-center justify-between gap-4 px-6 py-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
                <button
                    type="button"
                    onClick={handleFallback}
                    disabled={capturing}
                    className="inline-flex w-24 flex-col items-center gap-1 text-[11px] font-medium text-white/80 transition hover:text-white disabled:opacity-50"
                >
                    <ImagePlus size={22} aria-hidden="true" />
                    Unggah Galeri
                </button>

                <button
                    type="button"
                    onClick={capture}
                    disabled={cameraState !== 'ready' || capturing}
                    aria-label="Ambil foto"
                    className="relative flex h-[78px] w-[78px] shrink-0 items-center justify-center rounded-full border-4 border-white bg-white/15 transition active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 focus:outline-none focus-visible:ring-4 focus-visible:ring-white/40"
                >
                    {capturing ? (
                        <Loader2 size={28} className="animate-spin" aria-hidden="true" />
                    ) : (
                        <span className="block h-[58px] w-[58px] rounded-full bg-white shadow-[0_0_0_2px_rgba(15,23,42,0.2)]" />
                    )}
                </button>

                <div className="w-24 text-center font-mono text-[10px] leading-tight text-white/60">
                    {isMirrored ? 'Kamera depan' : 'Kamera belakang'}
                    <br />
                    {geo ? (
                        <span className="inline-flex items-center gap-1 text-[#86EFAC]">
                            <MapPin size={10} aria-hidden="true" /> GPS aktif
                        </span>
                    ) : (
                        <span className="text-[#F3D6A6]">GPS -</span>
                    )}
                </div>
            </div>

            {geoWarning && cameraState !== 'ready' && (
                <p className="pointer-events-none absolute bottom-28 left-1/2 z-10 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 rounded-lg bg-[#B45309]/25 px-3 py-1.5 text-center text-[11px] text-[#F3D6A6]">
                    {geoWarning}
                </p>
            )}
        </div>
    );
}

/**
 * Kamera live layar penuh (overlay fixed z-[3000], bukan modal popup).
 * Menampilkan cap waktu WITA, koordinat GPS, dan kode perjalanan; mendukung
 * ganti kamera depan/belakang, pencerminan kamera depan, serta fallback unggah berkas.
 */
export default function CameraCaptureModal({
    show,
    onClose,
    voyageCode,
    onCaptured,
    onFallbackUpload,
}: {
    show: boolean;
    onClose: () => void;
    voyageCode: string;
    onCaptured: (result: CameraCaptureResult) => void;
    onFallbackUpload?: () => void;
}) {
    if (!show || typeof document === 'undefined') {
        return null;
    }

    return createPortal(
        <CameraFullscreen
            voyageCode={voyageCode}
            onCaptured={onCaptured}
            onCancel={onClose}
            onFallbackUpload={onFallbackUpload}
        />,
        document.body,
    );
}
