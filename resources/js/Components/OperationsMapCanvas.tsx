import { divIcon } from 'leaflet';
import { Info, Layers } from 'lucide-react';
import { MutableRefObject, useEffect, useRef, useState } from 'react';
import { MapContainer, Marker, Popup, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';

export type OperationsMapMode = 'preview' | 'picker';

export function VesselPinIcon(color = '#BA0C2F') {
    return divIcon({
        className: 'fleet-vessel-pin cursor-grab active:cursor-grabbing',
        html: `<svg xmlns="http://www.w3.org/2000/svg" width="26" height="34" viewBox="0 0 48 60" aria-hidden="true"><path d="M24 3 4 55 24 43 44 55Z" fill="${color}" stroke="#fff" stroke-width="5" stroke-linejoin="round"/></svg>`,
        iconSize: [26, 34],
        iconAnchor: [13, 17],
        popupAnchor: [0, -14],
    });
}

function PickerMapEvents({ onChange }: { onChange: (lat: number, lng: number) => void }) {
    useMapEvents({
        click(event) {
            onChange(Number(event.latlng.lat.toFixed(6)), Number(event.latlng.lng.toFixed(6)));
        },
    });
    return null;
}

function PositionSync({
    position,
    suppressSync,
}: {
    position: [number, number];
    suppressSync?: MutableRefObject<boolean>;
}) {
    const map = useMap();
    useEffect(() => {
        if (suppressSync?.current) {
            suppressSync.current = false;
            return;
        }
        const center = map.getCenter();
        if (Math.abs(center.lat - position[0]) > 0.000002 || Math.abs(center.lng - position[1]) > 0.000002) {
            map.panTo(position, { animate: true });
        }
    }, [map, position[0], position[1], suppressSync]);
    return null;
}

function MapResize({ trigger }: { trigger: unknown }) {
    const map = useMap();
    useEffect(() => {
        const timer = setTimeout(() => map.invalidateSize(), 260);
        return () => clearTimeout(timer);
    }, [map, trigger]);
    return null;
}

export default function OperationsMapCanvas({
    position,
    mode = 'preview',
    onChange,
    vesselName,
    statusLabel,
    className = 'h-[300px]',
    markerColor,
    showSeamarksToggle = false,
    emptyLabel = 'Posisi kapal belum tercatat.',
    zoom = 15,
    hint = 'Klik peta atau geser pin',
}: {
    position: [number, number] | null;
    mode?: OperationsMapMode;
    onChange?: (lat: number, lng: number) => void;
    vesselName?: string;
    statusLabel?: string;
    className?: string;
    markerColor?: string;
    showSeamarksToggle?: boolean;
    emptyLabel?: string;
    zoom?: number;
    hint?: string;
}) {
    const [layer, setLayer] = useState<'satellite' | 'street'>('satellite');
    const [showSeamarks, setShowSeamarks] = useState(false);
    const suppressSyncRef = useRef(false);
    const fallback: [number, number] = [-0.502, 117.153];
    const isPicker = mode === 'picker';

    if (!position && !isPicker) {
        return (
            <div
                className={`flex items-center justify-center rounded-xl border border-dashed border-[#E3E8F0] bg-[#F8FAFC] text-xs text-[#5B6474] ${className}`}
            >
                {emptyLabel}
            </div>
        );
    }

    const markerPosition = position ?? fallback;
    const pinColor = markerColor ?? (isPicker ? '#00205B' : '#BA0C2F');

    return (
        <div
            className={`relative overflow-hidden rounded-xl border border-[#E3E8F0] ${className}`}
            style={{ isolation: 'isolate' }}
        >
            <MapContainer
                center={markerPosition}
                zoom={zoom}
                style={{ height: '100%', width: '100%' }}
                scrollWheelZoom
                zoomControl
            >
                {layer === 'satellite' ? (
                    <TileLayer
                        key="ops-map-satellite"
                        attribution="&copy; Esri, Maxar, Earthstar Geographics, and the GIS User Community"
                        url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
                        maxZoom={19}
                    />
                ) : (
                    <TileLayer
                        key="ops-map-street"
                        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                    />
                )}
                {showSeamarks && (
                    <TileLayer
                        key="ops-map-seamarks"
                        attribution='&copy; <a href="https://www.openseamap.org/">OpenSeaMap</a>'
                        url="https://tiles.openseamap.org/seamark/{z}/{x}/{y}.png"
                        opacity={0.9}
                    />
                )}
                <MapResize trigger={`${markerPosition[0]},${markerPosition[1]}-${layer}-${showSeamarks}`} />
                <PositionSync position={markerPosition} suppressSync={suppressSyncRef} />
                {isPicker && onChange ? (
                    <PickerMapEvents
                        onChange={(lat, lng) => {
                            suppressSyncRef.current = true;
                            onChange(lat, lng);
                        }}
                    />
                ) : null}
                <Marker
                    position={markerPosition}
                    icon={VesselPinIcon(pinColor)}
                    draggable={isPicker}
                    eventHandlers={
                        isPicker && onChange
                            ? {
                                  dragend: (event: any) => {
                                      const latLng = event.target.getLatLng();
                                      suppressSyncRef.current = true;
                                      onChange(
                                          Number(latLng.lat.toFixed(6)),
                                          Number(latLng.lng.toFixed(6)),
                                      );
                                  },
                              }
                            : undefined
                    }
                >
                    {!isPicker && (vesselName || statusLabel) ? (
                        <Popup>
                            <div className="min-w-[170px] text-xs">
                                {vesselName ? <strong className="text-[#111827]">{vesselName}</strong> : null}
                                <p className="mt-0.5 text-[11px] text-[#5B6474]">
                                    {statusLabel ?? 'Status perjalanan terkini'}
                                </p>
                                <p className="mt-1 font-mono text-[10px] text-[#5B6474]">
                                    {Number(markerPosition[0]).toFixed(5)}, {Number(markerPosition[1]).toFixed(5)}
                                </p>
                            </div>
                        </Popup>
                    ) : null}
                </Marker>
            </MapContainer>

            <div className="absolute right-2 top-2 z-[500] flex flex-col items-end gap-1.5">
                <div className="flex overflow-hidden rounded-lg border border-[#E3E8F0] bg-white/95 shadow-md">
                    {[
                        { key: 'satellite' as const, label: 'Satelit' },
                        { key: 'street' as const, label: 'Peta' },
                    ].map((opt) => (
                        <button
                            key={opt.key}
                            type="button"
                            onClick={() => setLayer(opt.key)}
                            className={`px-2 py-1 text-[10px] font-semibold transition-colors ${
                                layer === opt.key
                                    ? 'bg-[#BA0C2F] text-white'
                                    : 'text-[#5B6474] hover:bg-[#F5F7FA]'
                            }`}
                        >
                            {opt.label}
                        </button>
                    ))}
                </div>
                {showSeamarksToggle && (
                    <button
                        type="button"
                        onClick={() => setShowSeamarks((value) => !value)}
                        className={`inline-flex items-center gap-1 rounded-lg border border-[#E3E8F0] px-2 py-1 text-[10px] font-semibold shadow-md transition-colors ${
                            showSeamarks
                                ? 'bg-[#00205B] text-white'
                                : 'bg-white/95 text-[#5B6474] hover:bg-[#F5F7FA]'
                        }`}
                    >
                        <Layers size={11} />
                        Tanda laut
                    </button>
                )}
            </div>

            {isPicker && (
                <div className="pointer-events-none absolute bottom-2 left-2 z-[500] inline-flex items-center gap-1 rounded-md bg-white/80 px-2 py-1 text-[10px] font-medium text-[#5B6474] backdrop-blur-sm">
                    <Info size={11} aria-hidden="true" />
                    <span>{hint}</span>
                </div>
            )}
        </div>
    );
}
