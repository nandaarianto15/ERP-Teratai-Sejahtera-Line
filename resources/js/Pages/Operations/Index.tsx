import Badge, { type BadgeTone } from '@/Components/ui/Badge';
import Card from '@/Components/ui/Card';
import ConfirmModal from '@/Components/ui/ConfirmModal';
import EmptyState from '@/Components/ui/EmptyState';
import FormErrors from '@/Components/FormErrors';
import Modal from '@/Components/Modal';
import OperationsMapCanvas from '@/Components/OperationsMapCanvas';
import PageHeader from '@/Components/ui/PageHeader';
import NumericInput from '@/Components/NumericInput';
import PrimaryButton from '@/Components/PrimaryButton';
import SearchableSelect from '@/Components/SearchableSelect';
import SecondaryButton from '@/Components/SecondaryButton';
import TabNav from '@/Components/ui/TabNav';
import VoyagePreparationChecklist from '@/Components/VoyagePreparationChecklist';
import VoyageProgressSteps from '@/Components/VoyageProgressSteps';
import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { VOYAGE_STATUS_LABELS } from '@/Constants/navigation';
import { classNames, formatDate, formatDateTime, formatNumber, formatRupiah, relativeTimeId } from '@/lib/format';
import { type PageProps } from '@/types';
import { Head, router } from '@inertiajs/react';
import {
    Activity,
    ClipboardCheck,
    ClipboardList,
    Clock,
    Cog,
    Container,
    Fuel,
    Gauge,
    Info,
    Layers,
    Link2,
    MapPin,
    Maximize2,
    Minimize2,
    Navigation,
    Plus,
    Radio,
    RefreshCw,
    Ruler,
    Search,
    Ship,
    ShipWheel,
    Users,
    Wrench,
} from 'lucide-react';
import { FormEvent, ReactNode, useEffect, useMemo, useState } from 'react';
import { divIcon } from 'leaflet';
import { MapContainer, TileLayer, Marker, Popup, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { Button, Col, Divider, Input, InputNumber, Progress, Row, Select as AntSelect, Skeleton, Switch, Tag, Timeline, Tooltip, Typography } from 'antd';

const { Text } = Typography;

// AIS Vessel Interface
interface AISVessel {
    mmsi: string;
    imo: number;
    vessel_name: string;
    call_sign: string;
    vessel_type: string;
    vessel_type_code: number;
    latitude: number;
    longitude: number;
    speed: number;
    course: number;
    heading: number;
    draught: number;
    nav_status?: string;
    source?: string;
    estimated?: boolean;
    destination: string;
    eta: string;
    last_seen_at: string;
}

// Fleet Vessel with optional AIS data
interface FleetVessel {
    id: number | string;
    vessel_name: string;
    vessel_type: string;
    vessel_type_custom?: string | null;
    operational_status: string;
    last_lat: number | null;
    last_lng: number | null;
    last_position_at: string | null;
    voyage?: any;
    mmsi?: string | null;
    imo?: string | null;
    ais_data?: AISVessel | null;
    source: 'fleet' | 'ais_external';
}

// AIS External Vessel Marker (Blue Circle)
function navStatusFor(vessel: FleetVessel): string {
    if (vessel.ais_data?.nav_status) return vessel.ais_data.nav_status;

    const status = vessel.voyage?.voyage_status;
    if (status === 'in_transit' || status === 'departed' || status === 'delayed') {
        return 'Underway Using Engine';
    }
    if (status === 'ready_for_departure' || status === 'completed') {
        return 'Moored';
    }

    return '-';
}

const NAV_STATUS_LABELS: Record<string, string> = {
    'Underway Using Engine': 'Berlayar (mesin)',
    'Underway Sailing': 'Berlayar (layar)',
    'At Anchor': 'Berlabuh',
    'Moored': 'Bersandar',
    'Not Under Command': 'Tidak terkendali',
    'Restricted Manoeuvrability': 'Manuver terbatas',
    'Constrained By Draught': 'Terbatas sarat air',
    Fishing: 'Menangkap ikan',
    Aground: 'Kandas',
};

function navStatusLabel(value: string | null | undefined): string {
    if (!value || value === '-') return '-';
    return NAV_STATUS_LABELS[value] ?? value;
}

function PopupRow({ label, value, mono = true }: { label: string; value: string; mono?: boolean }) {
    return (
        <div className="flex items-start justify-between gap-3">
            <span className="shrink-0 text-[10px] font-medium uppercase tracking-[0.08em] text-[#5B6B82]">
                {label}
            </span>
            <span
                className={classNames(
                    'text-right text-[11px] font-semibold leading-snug text-[#0F172A]',
                    mono && 'font-mono tabular-nums',
                )}
            >
                {value}
            </span>
        </div>
    );
}

function AisDetails({ vessel }: { vessel: FleetVessel }) {
    const ais = vessel.ais_data;
    const speedCourse = ais
        ? `${Number(ais.speed).toFixed(1)} kn / ${Math.round(Number(ais.course))}°`
        : '-';
    const draught = ais && ais.draught ? `${Number(ais.draught).toFixed(1)} m` : '-';
    const received = relativeTimeId(vessel.last_position_at ?? ais?.last_seen_at ?? null);
    const source = ais
        ? `${ais.source === 'Terrestrial' || !ais.source ? 'Terestrial' : ais.source} · simulasi`
        : 'posisi manual';

    return (
        <div className="space-y-1.5">
            <PopupRow label="Status navigasi" value={navStatusLabel(navStatusFor(vessel))} mono={false} />
            <PopupRow label="Kecepatan / haluan" value={speedCourse} />
            <PopupRow label="Sarat air" value={draught} />
            <PopupRow label="Diterima" value={`${received} (sumber AIS: ${source})`} mono={false} />
        </div>
    );
}

/**
 * Data AIS estimasi untuk kapal armada yang tidak punya pasangan AIS.
 * Semua angka deterministik dari id kapal dan tetap berlabel simulasi.
 */
function estimatedAis(v: Record<string, any>): AISVessel {
    const seed = Math.max(1, Number(v.id) || 1);
    const status = v.voyage?.voyage_status;
    const moving = status === 'in_transit' || status === 'departed' || status === 'delayed';

    return {
        mmsi: String(v.mmsi ?? `9${String(seed).padStart(8, '0')}`),
        imo: Number(v.imo ?? 9_000_000 + seed),
        vessel_name: v.vessel_name,
        call_sign: '-',
        vessel_type: v.vessel_type,
        vessel_type_code: 0,
        latitude: Number(v.last_lat ?? 0),
        longitude: Number(v.last_lng ?? 0),
        speed: moving ? Math.round((6 + ((seed * 13) % 60) / 10) * 10) / 10 : 0,
        course: (seed * 37) % 360,
        heading: (seed * 37) % 360,
        draught: Math.round((4 + ((seed * 7) % 80) / 10) * 10) / 10,
        nav_status: moving
            ? 'Underway Using Engine'
            : v.operational_status === 'aktif'
              ? 'Moored'
              : 'At Anchor',
        source: 'Terrestrial',
        estimated: true,
        destination: v.voyage?.destination ?? 'SAMARINDA',
        eta: '-',
        last_seen_at: v.last_position_at ?? new Date().toISOString(),
    };
}

function AISVesselMarker({ vessel }: { vessel: FleetVessel }) {
    const course = Math.round(Number(vessel.ais_data?.course ?? vessel.ais_data?.heading ?? 0));
    const icon = divIcon({
        className: 'ais-vessel-marker',
        html: `<span style="display:flex;width:24px;height:24px;align-items:center;justify-content:center;border-radius:9999px;background:#0B223D;border:2px solid #fff;box-shadow:0 2px 6px rgba(15,23,42,0.35)">
            <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" style="transform:rotate(${course}deg)" aria-hidden="true">
                <path d="M12 2.5 19 21 12 17.2 5 21Z" fill="#fff"/>
            </svg>
        </span>`,
        iconSize: [24, 24],
        iconAnchor: [12, 12],
        popupAnchor: [0, -12],
    });

    return (
        <Marker
            position={[vessel.last_lat!, vessel.last_lng!]}
            icon={icon}
        >
            <Popup>
                <div className="min-w-[248px] space-y-2 text-xs">
                    <div>
                        <div className="flex items-center gap-2">
                            <strong className="text-sm text-[#0F172A]">{vessel.vessel_name}</strong>
                            <span className="rounded-full bg-[#0B223D]/10 px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-[0.08em] text-[#0B223D]">
                                AIS Eksternal
                            </span>
                        </div>
                        <p className="mt-0.5 text-[11px] capitalize text-[#5B6B82]">
                            {String(vessel.vessel_type).replaceAll('_', ' ')}
                        </p>
                    </div>

                    <div className="border-y border-[#E2E8F0] py-2">
                        <AisDetails vessel={vessel} />
                    </div>

                    {vessel.ais_data?.destination && (
                        <div className="text-[11px] text-[#5B6B82]">
                            Tujuan:{' '}
                            <span className="font-medium text-[#0F172A]">{vessel.ais_data.destination}</span>
                            {vessel.ais_data.eta ? ` · ETA ${vessel.ais_data.eta}` : ''}
                        </div>
                    )}

                    <div className="flex items-center justify-between font-mono text-[10px] text-[#5B6B82]">
                        <span>
                            {Number(vessel.last_lat).toFixed(4)}, {Number(vessel.last_lng).toFixed(4)}
                        </span>
                        {vessel.ais_data?.mmsi && <span>MMSI {vessel.ais_data.mmsi}</span>}
                    </div>
                </div>
            </Popup>
        </Marker>
    );
}

// Coverage Indicator Overlay
function CoverageIndicator({ 
    hasCoverage, 
    lastUpdate, 
    isLoading 
}: { 
    hasCoverage: boolean; 
    lastUpdate: string | null;
    isLoading: boolean;
}) {
    return (
        <div className="absolute bottom-3 right-3 z-[1000] rounded-lg bg-white/95 px-3 py-2 shadow-md">
            <div className="flex items-center gap-2 text-xs">
                <div className={`h-2 w-2 rounded-full ${
                    isLoading ? 'bg-[#B45309] animate-pulse' :
                    hasCoverage ? 'bg-[#15803D]' : 'bg-[#1D4E9E]'
                }`}/>
                <span className="font-medium text-[#0F172A]">
                    {isLoading ? 'Memuat data AIS...' :
                     hasCoverage ? 'Cakupan AIS aktif' : 'Belum ada cakupan AIS'}
                </span>
            </div>
            {lastUpdate && !isLoading && (
                <div className="mt-1 text-[10px] text-[#5B6B82]">
                    Diperbarui: {formatDateTime(lastUpdate)}
                </div>
            )}
        </div>
    );
}

// Calculate radius in nautical miles from map bounds
function calculateRadiusNm(bounds: any): number {
    if (!bounds) return 50;
    const center = bounds.getCenter();
    const northEast = bounds.getNorthEast();
    
    const latDiff = Math.abs(northEast.lat - center.lat);
    const lngDiff = Math.abs(northEast.lng - center.lng);
    
    // Approximate conversion (1 degree lat ≈ 60 nm)
    const radiusLat = latDiff * 60;
    const radiusLng = lngDiff * 60 * Math.cos(center.lat * Math.PI / 180);
    
    return Math.max(Math.round(radiusLat), Math.round(radiusLng), 10);
}

// Ikon daftar kapal mengikuti jenis & status kapal
function VesselTypeIcon({ vessel, size = 16 }: { vessel: FleetVessel; size?: number }) {
    if (vessel.source === 'ais_external') {
        return <Navigation size={size} aria-hidden="true" style={{ color: '#0B223D' }} />;
    }
    const color = vessel.operational_status === 'aktif' ? '#1D4E9E' : '#5B6B82';
    switch (String(vessel.vessel_type)) {
        case 'tugboat':
            return <Navigation size={size} aria-hidden="true" style={{ color }} />;
        case 'tongkang':
            return <Container size={size} aria-hidden="true" style={{ color }} />;
        case 'kapal_penumpang':
            return <Users size={size} aria-hidden="true" style={{ color }} />;
        default:
            return <ShipWheel size={size} aria-hidden="true" style={{ color }} />;
    }
}

const FUEL_TONES: Record<string, BadgeTone> = {
    normal: 'success',
    waspada: 'warning',
    tidak_normal: 'danger',
};
const FUEL_TEXT: Record<string, string> = {
    normal: 'Normal',
    waspada: 'Waspada',
    tidak_normal: 'Tidak Normal',
};

const VOYAGE_STATUS_TONES: Record<string, BadgeTone> = {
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

function voyageTone(status?: string | null): BadgeTone {
    return VOYAGE_STATUS_TONES[String(status ?? '')] ?? 'neutral';
}

function voyageStatusLabel(status?: string | null, labelOverride?: string | null): string {
    if (!status) return 'Belum ada perjalanan';
    return labelOverride || VOYAGE_STATUS_LABELS[status] || status.replaceAll('_', ' ');
}

function MapFocus({ position }: { position: [number, number] | null }) {
    const map = useMap();

    useEffect(() => {
        if (position) map.flyTo(position, Math.max(map.getZoom(), 11), { duration: 0.5 });
    }, [map, position]);

    return null;
}

// Map bounds tracker component
function MapBoundsTracker({ onBoundsChange }: { onBoundsChange: (bounds: any) => void }) {
    const map = useMap();
    useEffect(() => {
        onBoundsChange(map.getBounds());
        map.on('moveend', () => {
            onBoundsChange(map.getBounds());
        });
    }, [map, onBoundsChange]);
    return null;
}

// Pastikan Leaflet menghitung ulang ukuran saat container berubah (fullscreen/resize).
function MapResize({ trigger }: { trigger: unknown }) {
    const map = useMap();
    useEffect(() => {
        const t = setTimeout(() => map.invalidateSize(), 260);
        return () => clearTimeout(t);
    }, [map, trigger]);
    return null;
}

function FleetVesselMarker({
    vessel,
    onClick,
}: {
    vessel: FleetVessel;
    onClick: () => void;
}) {
    const color = vessel.operational_status === 'aktif' ? '#1D4E9E' : '#5B6B82';
    const icon = divIcon({
        className: 'fleet-vessel-marker',
        html: `<svg xmlns="http://www.w3.org/2000/svg" width="22" height="28" viewBox="0 0 48 60" aria-hidden="true"><path d="M24 3 4 55 24 43 44 55Z" fill="${color}" stroke="#fff" stroke-width="5" stroke-linejoin="round"/></svg>`,
        iconSize: [22, 28],
        iconAnchor: [11, 14],
        popupAnchor: [0, -12],
    });

    return (
        <Marker
            position={[Number(vessel.last_lat), Number(vessel.last_lng)]}
            icon={icon}
        >
            <Popup>
                <div className="min-w-[252px] space-y-2 text-xs">
                    <div>
                        <div className="flex items-center gap-2">
                            <strong className="text-sm text-[#0F172A]">{vessel.vessel_name}</strong>
                            <span
                                className={classNames(
                                    'rounded-full px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-[0.08em]',
                                    vessel.operational_status === 'aktif'
                                        ? 'bg-[#15803D]/10 text-[#15803D]'
                                        : 'bg-[#F3F6FA] text-[#5B6B82]',
                                )}
                            >
                                {vessel.operational_status.replaceAll('_', ' ')}
                            </span>
                        </div>
                        <p className="mt-0.5 text-[11px] capitalize text-[#5B6B82]">
                            {vessel.vessel_type === 'lainnya' && vessel.vessel_type_custom
                                ? vessel.vessel_type_custom
                                : String(vessel.vessel_type).replaceAll('_', ' ')}
                            {' · '}
                            {vessel.source === 'fleet'
                                ? voyageStatusLabel(vessel.voyage?.voyage_status, vessel.voyage?.status_label)
                                : vessel.ais_data
                                  ? 'AIS Eksternal'
                                  : 'Posisi manual'}
                        </p>
                    </div>

                    <div className="border-y border-[#E2E8F0] py-2">
                        <AisDetails vessel={vessel} />
                    </div>

                    {vessel.ais_data?.destination && (
                        <div className="text-[11px] text-[#5B6B82]">
                            Tujuan:{' '}
                            <span className="font-medium text-[#0F172A]">{vessel.ais_data.destination}</span>
                            {vessel.ais_data.eta ? ` · ETA ${vessel.ais_data.eta}` : ''}
                        </div>
                    )}

                    <div className="flex items-center justify-between font-mono text-[10px] text-[#5B6B82]">
                        <span>
                            {Number(vessel.last_lat).toFixed(4)}, {Number(vessel.last_lng).toFixed(4)}
                        </span>
                        {vessel.ais_data?.mmsi && <span>MMSI {vessel.ais_data.mmsi}</span>}
                    </div>

                    <button
                        onClick={onClick}
                        className="mt-1 w-full rounded-md bg-[#1D4E9E] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#173F82]"
                    >
                        Lihat Detail
                    </button>
                </div>
            </Popup>
        </Marker>
    );
}

function FormSelect({
    label,
    name,
    options,
    required,
}: {
    label: string;
    name: string;
    options: Array<{ value: string | number; label: string }>;
    required?: boolean;
}) {
    const [value, setValue] = useState('');

    return (
        <div className="min-w-0">
            <label className="text-xs font-medium text-[#5B6B82]">
                {label}
                {required && ' *'}
            </label>
            <SearchableSelect
                name={name}
                value={value}
                options={options.map((option) => ({
                    value: String(option.value),
                    label: option.label,
                }))}
                onChange={setValue}
                placeholder={required ? 'Pilih' : 'Cari atau pilih...'}
                required={required}
            />
        </div>
    );
}

function TextInputField({
    label,
    name,
    type = 'text',
    step,
    required,
    placeholder,
    value,
    onChange,
    error,
}: {
    label: string;
    name: string;
    type?: string;
    step?: string;
    required?: boolean;
    placeholder?: string;
    value?: string;
    onChange?: (value: string) => void;
    error?: string;
}) {
    return (
        <div className="min-w-0">
            <label className="text-xs font-medium text-[#5B6B82]">
                {label}
                {required && ' *'}
            </label>
            {type === 'number' ? (
                <NumericInput
                    name={name}
                    decimalPlaces={step === '0.1' ? 1 : step === '0.01' ? 2 : 0}
                    required={required}
                    value={value}
                    onChange={(event) => onChange?.(event.target.value)}
                    placeholder={placeholder}
                    className="block w-full max-w-full min-w-0"
                    style={{ width: '100%', maxWidth: '100%' }}
                />
            ) : (
                <Input
                    name={name}
                    type={type}
                    step={step}
                    required={required}
                    value={value}
                    onChange={(event) => onChange?.(event.target.value)}
                    placeholder={placeholder}
                    status={error ? 'error' : undefined}
                    className="w-full min-w-0"
                />
            )}
            {error && <p className="mt-1 text-xs font-medium text-[#C0262D]">{error}</p>}
        </div>
    );
}

function VesselMetric({
    icon: Icon,
    label,
    value,
    sub,
    tone = 'neutral',
}: {
    icon: any;
    label: string;
    value: ReactNode;
    sub?: string;
    tone?: 'neutral' | 'success' | 'warning' | 'danger' | 'info' | 'navy';
}) {
    const color =
        tone === 'success' ? '#15803D'
        : tone === 'warning' ? '#B45309'
        : tone === 'danger' ? '#C0262D'
        : tone === 'info' ? '#0369A1'
        : tone === 'navy' ? '#0B223D'
        : '#0F172A';

    return (
        <div className="flex min-w-0 items-start gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
            <span
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                style={{ background: `${color}12`, color }}
            >
                <Icon size={16} />
            </span>
            <div className="min-w-0">
                <p className="truncate font-mono text-[9.5px] font-medium uppercase tracking-[0.13em] text-[#5B6B82]">{label}</p>
                <p
                    className="mt-1 truncate text-[15px] font-semibold leading-snug tabular-nums text-[#0F172A]"
                    title={typeof value === 'string' ? value : undefined}
                >
                    {value}
                </p>
                {sub && <p className="mt-0.5 truncate text-[11px] text-[#5B6B82]">{sub}</p>}
            </div>
        </div>
    );
}

export default function OperationsIndex({
    tab,
    canManage,
    vessels,
    recentPositions,
    conditions,
    services,
    items,
    logs,
    kpis,
    voyages,
    checklistVoyages,
    voyageEvents,
}: PageProps<{
    tab: string;
    canManage: boolean;
    vessels: Array<Record<string, any>>;
    recentPositions?: Array<Record<string, any>>;
    conditions?: Array<Record<string, any>>;
    services?: Array<Record<string, any>>;
    items?: Array<Record<string, any>>;
    logs?: Array<Record<string, any>>;
    voyages?: Array<Record<string, any>>;
    kpis?: { liter_bulan: number; biaya_bulan: number; anomali: number; trip_bulan: number };
    checklistVoyages?: Array<Record<string, any>>;
    voyageEvents?: Array<Record<string, any>>;
}>) {
    const tabs = [
        { key: 'posisi', label: 'Posisi', icon: MapPin },
        { key: 'checklist', label: 'Checklist', icon: ClipboardList },
        { key: 'logs', label: 'Log Berangkat/Tiba', icon: Ship },
    ];

    const [bbmVesselId, setBbmVesselId] = useState('');
    const [bbmVoyageId, setBbmVoyageId] = useState('');
    const [liters, setLiters] = useState('');
    const [pricePerLiter, setPricePerLiter] = useState('');
    const [serviceCost, setServiceCost] = useState('');
    const [duration, setDuration] = useState('');
    const [tripDate, setTripDate] = useState('');
    const [tripRoute, setTripRoute] = useState('');
    const [cargoType, setCargoType] = useState('');
    const [explanation, setExplanation] = useState('');
    const [fuelErrors, setFuelErrors] = useState<Record<string, string>>({});
    const [entryErrors, setEntryErrors] = useState<Record<string, string>>({});
    const [serviceItems, setServiceItems] = useState<Array<{ item_id: string; qty: string }>>([]);
    const [editCondition, setEditCondition] = useState<any>(null);
    const [editService, setEditService] = useState<any>(null);
    const [editFuel, setEditFuel] = useState<any>(null);
    const [confirmDel, setConfirmDel] = useState<{ url: string; label: string } | null>(null);
    const [busy, setBusy] = useState(false);
    const [selectedVesselId, setSelectedVesselId] = useState<number | null>(null);
    const [entryModal, setEntryModal] = useState<'condition' | 'service' | 'fuel' | null>(null);
    const [vesselHistory, setVesselHistory] = useState<{
        conditions: Array<Record<string, any>>;
        services: Array<Record<string, any>>;
        logs: Array<Record<string, any>>;
        currentVoyage: Record<string, any> | null;
        voyageEvents: Array<Record<string, any>>;
        statusOptions: Array<{ code: string; label: string; is_system?: boolean; sort_order?: number }>;
    }>({ conditions: [], services: [], logs: [], currentVoyage: null, voyageEvents: [], statusOptions: [] });
    const [historyItems, setHistoryItems] = useState<Array<Record<string, any>>>([]);
    const [historyVoyages, setHistoryVoyages] = useState<Array<Record<string, any>>>([]);
    const [historyLoading, setHistoryLoading] = useState(false);
    const [historyError, setHistoryError] = useState('');
    const [historyRefresh, setHistoryRefresh] = useState(0);
    const [positionForm, setPositionForm] = useState({ lat: '', lng: '' });
    const [positionErrors, setPositionErrors] = useState<Record<string, string>>({});
    const [positionSaving, setPositionSaving] = useState(false);
    const [voyageModalOpen, setVoyageModalOpen] = useState(false);
    const [voyageSaving, setVoyageSaving] = useState(false);
    const [voyageForm, setVoyageForm] = useState({
        to: '',
        note: '',
        custom_status: '',
        standby_duration_minutes: '',
        vessel_filling_duration_minutes: '',
        lat: '',
        lng: '',
    });
    const [voyageFormErrors, setVoyageFormErrors] = useState<Record<string, string>>({});
    const [mapHasLoaded, setMapHasLoaded] = useState(false);
    const [mapHasError, setMapHasError] = useState(false);

    // AIS (Automatic Identification System) states
    const [aisEnabled, setAisEnabled] = useState(true);
    const [aisVessels, setAisVessels] = useState<AISVessel[]>([]);
    const [aisLoading, setAisLoading] = useState(false);
    const [aisLastUpdate, setAisLastUpdate] = useState<string | null>(null);
    const [aisRefreshInterval, setAisRefreshInterval] = useState(60);
    const [mapBounds, setMapBounds] = useState<any>(null);
    const [vesselFilter, setVesselFilter] = useState<'all' | 'fleet' | 'ais'>('all');
    const [vesselSearch, setVesselSearch] = useState('');
    const [baseLayer, setBaseLayer] = useState<'satellite' | 'street'>('satellite');
    const [showSeamarks, setShowSeamarks] = useState(false);
    const [mapFullscreen, setMapFullscreen] = useState(false);
    const [mapFocusPoint, setMapFocusPoint] = useState<[number, number] | null>(null);

    const bbmVessel = (vessels ?? []).find((v) => String(v.id) === bbmVesselId);
    const selectedVessel = (vessels ?? []).find((v) => v.id === selectedVesselId);
    const bbmBaselineLph =
        Number(bbmVessel?.fuel_baseline_lph ?? selectedVessel?.fuel_baseline_lph ?? 0) || 0;
    const activeFuelVoyage =
        historyVoyages.find((voyage) => String(voyage.id) === String(bbmVoyageId)) ?? null;
    const positionedVessels = (vessels ?? []).filter(
        (v) => v.last_lat !== null && v.last_lat !== undefined &&
            v.last_lng !== null && v.last_lng !== undefined,
    );
    const focusedPosition: [number, number] | null =
        selectedVessel?.last_lat !== null && selectedVessel?.last_lat !== undefined &&
        selectedVessel?.last_lng !== null && selectedVessel?.last_lng !== undefined
            ? [Number(selectedVessel.last_lat), Number(selectedVessel.last_lng)]
            : null;
    const activeVoyage = vesselHistory.currentVoyage ?? selectedVessel?.voyage ?? null;
    const currentVoyageEvents = vesselHistory.voyageEvents ?? [];
    const vesselStatusOptions = vesselHistory.statusOptions ?? [];
    const reportingCurrentStatus = ['departed', 'in_transit', 'arrived'].includes(String(activeVoyage?.voyage_status ?? ''));
    const activeTransitionGuidance = activeVoyage?.transition_guidance?.[voyageForm.to] ?? null;
    const voyageModalNeedsStandby =
        voyageForm.to === 'standby_bbm' ||
        Boolean(activeTransitionGuidance?.requires_standby);
    const voyageModalNeedsVesselFilling =
        voyageForm.to === 'filling_vessel' ||
        Boolean(activeTransitionGuidance?.requires_vessel_filling);
    const voyageModalAllowsReporting =
        reportingCurrentStatus ||
        voyageForm.to === activeVoyage?.voyage_status ||
        ['departed', 'in_transit', 'arrived'].includes(voyageForm.to) ||
        Boolean(activeTransitionGuidance?.allows_reporting);
    const voyageModalChoices = Array.from(
        new Set([
            ...(reportingCurrentStatus && activeVoyage?.voyage_status ? [activeVoyage.voyage_status] : []),
            ...((activeVoyage?.allowed_transitions as string[] | undefined) ?? []),
        ]),
    );
    const activeBlockers: string[] = Array.isArray(activeTransitionGuidance?.blockers)
        ? activeTransitionGuidance.blockers
        : [];
    const activePreparationChecklist: Array<Record<string, any>> = Array.isArray(
        activeTransitionGuidance?.preparation_checklist,
    )
        ? activeTransitionGuidance.preparation_checklist
        : voyageForm.to === '__custom__'
          ? [{ key: 'custom_status', label: 'Ketik status baru', dynamic: 'custom_status' }]
          : [];
    const parsedVoyageLat = voyageForm.lat !== '' ? Number(voyageForm.lat) : NaN;
    const parsedVoyageLng = voyageForm.lng !== '' ? Number(voyageForm.lng) : NaN;
    const voyageFormPosition: [number, number] | null =
        Number.isFinite(parsedVoyageLat) &&
        Number.isFinite(parsedVoyageLng) &&
        parsedVoyageLat >= -90 &&
        parsedVoyageLat <= 90 &&
        parsedVoyageLng >= -180 &&
        parsedVoyageLng <= 180
            ? [parsedVoyageLat, parsedVoyageLng]
            : focusedPosition;
    let currentStatusEventIdx = -1;
    currentVoyageEvents.forEach((event, index) => {
        if (activeVoyage?.voyage_status && event.to_status === activeVoyage.voyage_status) currentStatusEventIdx = index;
    });
    if (currentStatusEventIdx < 0 && currentVoyageEvents.length > 0) currentStatusEventIdx = currentVoyageEvents.length - 1;
    const parsedPositionLat = positionForm.lat !== '' ? Number(positionForm.lat) : NaN;
    const parsedPositionLng = positionForm.lng !== '' ? Number(positionForm.lng) : NaN;
    const positionPreview: [number, number] | null =
        Number.isFinite(parsedPositionLat) && Number.isFinite(parsedPositionLng) &&
        parsedPositionLat >= -90 && parsedPositionLat <= 90 &&
        parsedPositionLng >= -180 && parsedPositionLng <= 180
            ? [parsedPositionLat, parsedPositionLng]
            : focusedPosition;
    
    // Data fusion: combine fleet vessels with AIS data
    const displayVessels: FleetVessel[] = useMemo(() => {
        if (!aisEnabled) {
            return (vessels ?? []).map((v: any) => ({ ...v, source: 'fleet' as const, ais_data: null } as FleetVessel));
        }
        
        // Start with fleet vessels
        const fleetVessels: FleetVessel[] = (vessels ?? []).map((v: any) => {
            const aisMatch = aisVessels.find(a => a.mmsi === v.mmsi || (a.imo && v.imo && a.imo === v.imo));
            return {
                ...v,
                source: 'fleet' as const,
                ais_data: aisMatch ?? estimatedAis(v),
            } as FleetVessel;
        });
        
        // Add external AIS vessels (not in fleet)
        const externalVessels: FleetVessel[] = aisVessels
            .filter(a => !(vessels ?? []).some((v: any) => v.mmsi === a.mmsi || (a.imo && v.imo && a.imo === v.imo)))
            .map((a: any) => ({
                id: `ais-${a.mmsi}`,
                vessel_name: a.vessel_name,
                vessel_type: 'external',
                operational_status: 'ais_tracked',
                last_lat: a.latitude,
                last_lng: a.longitude,
                last_position_at: a.last_seen_at,
                source: 'ais_external' as const,
                ais_data: a,
            } as FleetVessel));
        
        return [...fleetVessels, ...externalVessels];
    }, [vessels, aisVessels, aisEnabled]);

    const selectedDisplayVessel = useMemo(
        () => displayVessels.find((v) => String(v.id) === String(selectedVesselId)) ?? null,
        [displayVessels, selectedVesselId],
    );
    
    // Live search pada daftar kapal & status perjalanan
    const searchMatchedVessels = useMemo(() => {
        const query = vesselSearch.trim().toLowerCase();
        if (!query) return displayVessels;

        return displayVessels.filter((v) => {
            const fields = [
                v.vessel_name,
                v.vessel_type,
                v.vessel_type_custom,
                v.operational_status,
                v.voyage?.voyage_code,
                v.voyage?.origin,
                v.voyage?.destination,
                v.voyage?.voyage_status
                    ? (VOYAGE_STATUS_LABELS[v.voyage.voyage_status] ?? v.voyage.voyage_status)
                    : '',
                v.ais_data?.destination,
                v.ais_data?.vessel_type,
                v.ais_data?.nav_status,
                v.source === 'fleet' ? 'armada fleet' : 'ais external',
            ];
            return fields
                .filter(Boolean)
                .join(' ')
                .toLowerCase()
                .includes(query);
        });
    }, [displayVessels, vesselSearch]);

    // Filter vessels based on selected filter + live search
    const filteredVessels = useMemo(() => {
        if (vesselFilter === 'all') return searchMatchedVessels;
        if (vesselFilter === 'fleet') return searchMatchedVessels.filter(v => v.source === 'fleet');
        if (vesselFilter === 'ais') return searchMatchedVessels.filter(v => v.source === 'ais_external');
        return searchMatchedVessels;
    }, [searchMatchedVessels, vesselFilter]);

    const VESSEL_VISIBLE_COUNT = 7;
    const VESSEL_ROW_HEIGHT = 92;
    const vesselTabCounts = useMemo(() => ({
        all: searchMatchedVessels.length,
        fleet: searchMatchedVessels.filter((v) => v.source === 'fleet').length,
        ais: searchMatchedVessels.filter((v) => v.source === 'ais_external').length,
    }), [searchMatchedVessels]);

    // Auto-refresh AIS data
    useEffect(() => {
        if (!aisEnabled || !mapBounds) return;
        
        const fetchAIS = async () => {
            setAisLoading(true);
            try {
                const center = mapBounds.getCenter();
                const radius = calculateRadiusNm(mapBounds);
                
                const response = await fetch(`/api/ais/radius?lat=${center.lat}&lng=${center.lng}&radius=${radius}`);
                const data = await response.json();
                
                setAisVessels(data.ais_vessels || []);
                setAisLastUpdate(data.timestamp);
            } catch (error) {
                console.error('AIS fetch error:', error);
            } finally {
                setAisLoading(false);
            }
        };
        
        fetchAIS();
        const interval = setInterval(fetchAIS, aisRefreshInterval * 1000);
        
        return () => clearInterval(interval);
    }, [aisEnabled, mapBounds, aisRefreshInterval]);
    const totalFuelCost = (parseFloat(liters) || 0) * (parseFloat(pricePerLiter) || 0);
    const liveAnalysis = useMemo(() => {
        const l = parseFloat(liters);
        const d = parseFloat(duration);
        if (!l || !d) return null;
        const lph = l / d;
        const baseline = bbmBaselineLph;
        if (baseline <= 0) return { lph, diff: 0, status: 'normal', baseline: null };
        const diff = ((lph - baseline) / baseline) * 100;
        const abs = Math.abs(diff);
        const status = abs <= 10 ? 'normal' : abs <= 20 ? 'waspada' : 'tidak_normal';
        return { lph, diff, status, baseline };
    }, [liters, duration, bbmBaselineLph]);

    useEffect(() => {
        if (!selectedVesselId) return;
        const controller = new AbortController();
        setHistoryLoading(true);
        setHistoryError('');
        fetch(`/operasional/kapal/${selectedVesselId}/riwayat`, {
            headers: { Accept: 'application/json' },
            signal: controller.signal,
        })
            .then(async (response) => {
                if (!response.ok) throw new Error('Riwayat kapal gagal dimuat.');
                return response.json();
            })
            .then((result) => {
                setVesselHistory({
                    conditions: result.conditions ?? [],
                    services: result.services ?? [],
                    logs: result.logs ?? [],
                    currentVoyage: result.currentVoyage ?? null,
                    voyageEvents: result.voyageEvents ?? [],
                    statusOptions: result.statusOptions ?? [],
                });
                setHistoryItems(result.items ?? []);
                setHistoryVoyages(result.voyages ?? []);
            })
            .catch((error: Error) => {
                if (error.name !== 'AbortError') setHistoryError(error.message);
            })
            .finally(() => {
                if (!controller.signal.aborted) setHistoryLoading(false);
            });
        return () => controller.abort();
    }, [selectedVesselId, historyRefresh]);

    useEffect(() => {
        setFuelErrors((current) => ({
            ...current,
            explanation:
                liveAnalysis?.status === 'tidak_normal' && !explanation.trim()
                    ? 'Catatan wajib diisi untuk konsumsi Tidak Normal.'
                    : '',
        }));
    }, [liveAnalysis, explanation]);

    const updateFuelField = (field: string, value: string, setValue: (value: string) => void) => {
        setValue(value);
        let message = '';
        if (field === 'duration_hours' && (!value || Number(value) < 0.1)) {
            message = 'Durasi minimal 0,1 jam.';
        } else if (field === 'liters' && (!value || Number(value) < 0.1)) {
            message = 'Jumlah BBM minimal 0,1 liter.';
        } else if (field === 'price_per_liter' && value !== '' && Number(value) < 0) {
            message = 'Harga per liter tidak boleh negatif.';
        } else if (field === 'price_per_liter' && value === '') {
            message = 'Harga per liter wajib diisi.';
        } else if (field === 'trip_date' && value === '') {
            message = 'Tanggal wajib diisi.';
        } else if (field === 'route' && !value.trim()) {
            message = 'Rute wajib diisi.';
        }
        setFuelErrors((current) => ({ ...current, [field]: message }));
    };

    useEffect(() => {
        setEntryErrors({});
    }, [entryModal, editCondition, editService, editFuel]);

    const submitEntryForm = () => {
        const formId =
            entryModal === 'condition'
                ? 'condition-entry-form'
                : entryModal === 'service'
                  ? 'service-entry-form'
                  : 'fuel-entry-form';
        const form = document.getElementById(formId) as HTMLFormElement | null;
        form?.requestSubmit();
    };

    const submitCondition = (e: FormEvent) => {
        e.preventDefault();
        setEntryErrors({});
        router.post('/operasional/kondisi', Object.fromEntries(new FormData(e.currentTarget as HTMLFormElement)), {
            preserveScroll: true,
            onError: (errors) => setEntryErrors(errors),
            onSuccess: () => {
                setEntryErrors({});
                setEntryModal(null);
                setHistoryRefresh((current) => current + 1);
            },
        });
    };
    const submitService = (e: FormEvent) => {
        e.preventDefault();
        setEntryErrors({});
        const fd = new FormData(e.currentTarget as HTMLFormElement);
        const payload: Record<string, any> = Object.fromEntries(fd.entries());
        payload.cost = serviceCost;
        payload.items = serviceItems
            .filter((i) => i.item_id && parseFloat(i.qty) > 0)
            .map((i) => ({ item_id: Number(i.item_id), qty: parseFloat(i.qty) }));
        router.post('/operasional/servis', payload, {
            preserveScroll: true,
            onError: (errors) => setEntryErrors(errors),
            onSuccess: () => {
                setEntryErrors({});
                setEntryModal(null);
                setServiceItems([]);
                setServiceCost('');
                setHistoryRefresh((current) => current + 1);
            },
        });
    };
    const openFuelModal = () => {
        if (!selectedVessel) return;
        const active = activeVoyage;
        const activeRoute = active
            ? active.route || `${active.origin ?? ''} -> ${active.destination ?? ''}`
            : '';
        setBbmVesselId(String(selectedVessel.id));
        setBbmVoyageId(active?.id ? String(active.id) : '');
        setTripDate(new Date().toISOString().slice(0, 10));
        setTripRoute(active ? activeRoute : '');
        setCargoType(active?.cargo_type ?? '');
        setDuration('');
        setLiters('');
        setPricePerLiter('');
        setExplanation('');
        setFuelErrors({});
        setEntryErrors({});
        setEntryModal('fuel');
    };

    const handleFuelVoyageChange = (voyageId: string) => {
        setBbmVoyageId(voyageId);
        const voyage = historyVoyages.find((item) => String(item.id) === voyageId);
        if (voyage) {
            setTripRoute(
                voyage.route || `${voyage.origin ?? ''} -> ${voyage.destination ?? ''}`,
            );
            setCargoType(voyage.cargo_type ?? '');
            setFuelErrors((current) => ({ ...current, route: '', voyage_id: '' }));
        }
    };

    const submitFuel = (e: FormEvent) => {
        e.preventDefault();
        const form = e.currentTarget as HTMLFormElement;
        const payload = Object.fromEntries(new FormData(form));
        const validationErrors: Record<string, string> = {};
        if (!bbmVesselId) validationErrors.vessel_id = 'Pilih kapal.';
        if (!tripDate) validationErrors.trip_date = 'Tanggal wajib diisi.';
        if (!tripRoute.trim()) validationErrors.route = 'Rute wajib diisi.';
        if (!Number.isFinite(Number(duration)) || Number(duration) < 0.1) {
            validationErrors.duration_hours = 'Durasi minimal 0,1 jam.';
        }
        if (!Number.isFinite(Number(liters)) || Number(liters) < 0.1) {
            validationErrors.liters = 'Jumlah BBM minimal 0,1 liter.';
        }
        if (pricePerLiter === '' || !Number.isFinite(Number(pricePerLiter)) || Number(pricePerLiter) < 0) {
            validationErrors.price_per_liter = 'Harga per liter harus diisi dan tidak boleh negatif.';
        }
        if (liveAnalysis?.status === 'tidak_normal' && !explanation.trim()) {
            validationErrors.explanation = 'Catatan wajib diisi untuk konsumsi Tidak Normal.';
        }
        setFuelErrors(validationErrors);
        if (Object.keys(validationErrors).length > 0) return;

        payload.vessel_id = bbmVesselId;
        payload.trip_date = tripDate;
        payload.route = tripRoute;
        payload.duration_hours = duration;
        payload.liters = liters;
        payload.explanation = explanation;
        payload.cost = totalFuelCost.toFixed(2);
        payload.cargo_type = cargoType;
        payload.voyage_id = bbmVoyageId;
        router.post('/operasional/bbm', payload, {
            preserveScroll: true,
            onError: (errors) => {
                setEntryErrors({});
                setFuelErrors(errors);
            },
            onSuccess: () => {
                setEntryErrors({});
                setFuelErrors({});
                setBbmVesselId('');
                setBbmVoyageId('');
                setTripDate('');
                setTripRoute('');
                setCargoType('');
                setDuration('');
                setLiters('');
                setPricePerLiter('');
                setExplanation('');
                setEntryModal(null);
                setHistoryRefresh((current) => current + 1);
            },
        });
    };

    const selectVessel = (vessel: Record<string, any>) => {
        setSelectedVesselId(vessel.id);
        setBbmVesselId(String(vessel.id));
        setBbmVoyageId('');
        setPositionForm({
            lat: vessel.last_lat === null || vessel.last_lat === undefined ? '' : String(vessel.last_lat),
            lng: vessel.last_lng === null || vessel.last_lng === undefined ? '' : String(vessel.last_lng),
        });
        setPositionErrors({});
        setVesselHistory({ conditions: [], services: [], logs: [], currentVoyage: null, voyageEvents: [], statusOptions: [] });
    };

    const submitPosition = (e: FormEvent) => {
        e.preventDefault();
        if (!selectedVessel) return;
        setPositionErrors({});
        router.post(
            '/operasional/posisi',
            { vessel_id: selectedVessel.id, ...positionForm },
            {
                preserveScroll: true,
                onStart: () => setPositionSaving(true),
                onError: (errors) => setPositionErrors(errors),
                onFinish: () => setPositionSaving(false),
            },
        );
    };

    const openVoyageProgressModal = () => {
        if (!activeVoyage) return;
        const firstTarget = (activeVoyage.allowed_transitions as string[] | undefined)?.[0] ?? '';
        setVoyageForm({
            to: firstTarget,
            note: '',
            custom_status: '',
            standby_duration_minutes: '',
            vessel_filling_duration_minutes: '',
            lat: focusedPosition ? String(focusedPosition[0]) : '',
            lng: focusedPosition ? String(focusedPosition[1]) : '',
        });
        setVoyageFormErrors({});
        setVoyageModalOpen(true);
    };

    const submitVoyageProgress = (e: FormEvent) => {
        e.preventDefault();
        if (!activeVoyage) return;
        const errors: Record<string, string> = {};
        if (!voyageForm.to) errors.to = 'Pilih status tujuan.';
        if (voyageForm.to === '__custom__' && !voyageForm.custom_status.trim()) {
            errors.custom_status = 'Nama status kustom wajib diisi.';
        }
        if (voyageForm.to === 'standby_bbm') {
            if (!voyageForm.standby_duration_minutes || Number(voyageForm.standby_duration_minutes) < 1) {
                errors.standby_duration_minutes = 'Durasi standby wajib diisi minimal 1 menit.';
            }
            if (voyageForm.lat === '' || voyageForm.lng === '') {
                errors.lat = 'Titik lokasi wajib diisi saat standby di area pengisian BBM.';
            }
        }
        if (voyageForm.to === 'filling_vessel') {
            if (!voyageForm.vessel_filling_duration_minutes || Number(voyageForm.vessel_filling_duration_minutes) < 1) {
                errors.vessel_filling_duration_minutes = 'Durasi pengisian vessel wajib diisi minimal 1 menit.';
            }
        }
        if (voyageForm.to === activeVoyage.voyage_status && !voyageForm.note.trim() && voyageForm.lat === '' && voyageForm.lng === '') {
            errors.note = 'Isi laporan atau titik lokasi untuk update progres.';
        }
        if (
            voyageForm.to !== activeVoyage.voyage_status &&
            voyageForm.to !== '__custom__' &&
            (Boolean(activeTransitionGuidance?.is_backward) || false) &&
            !voyageForm.note.trim()
        ) {
            errors.to = 'Alasan perubahan status mundur wajib diisi.';
        }
        setVoyageFormErrors(errors);
        if (Object.keys(errors).length > 0) return;

        router.post(
            `/operasional/perjalanan/${activeVoyage.id}/status`,
            {
                to: voyageForm.to,
                note: voyageForm.note.trim(),
                custom_status: voyageForm.custom_status.trim(),
                standby_duration_minutes: voyageForm.standby_duration_minutes,
                vessel_filling_duration_minutes: voyageForm.vessel_filling_duration_minutes,
                lat: voyageForm.lat,
                lng: voyageForm.lng,
            },
            {
                preserveScroll: true,
                onStart: () => setVoyageSaving(true),
                onError: (errors) => setVoyageFormErrors(errors),
                onSuccess: () => {
                    if (voyageForm.lat !== '' && voyageForm.lng !== '') {
                        setPositionForm({ lat: voyageForm.lat, lng: voyageForm.lng });
                    }
                    setVoyageModalOpen(false);
                    setHistoryRefresh((current) => current + 1);
                },
                onFinish: () => setVoyageSaving(false),
            },
        );
    };

    return (
        <AuthenticatedLayout>
            <Head title="Operasional" />

            <PageHeader
                eyebrow="Kendali Operasional"
                title="Operasional"
                description="Peta posisi kapal dan status perjalanan; pantau kondisi, servis, BBM, checklist, dan log perjalanan."
            />

            <TabNav
                tabs={tabs}
                active={tab}
                onChange={(key) => router.get('/operasional', { tab: key }, { preserveState: true })}
            />

            {tab === 'posisi' && (
                <div className="mt-3 space-y-4">
                    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                        {[
                            { label: 'Kapal Terpantau', value: (displayVessels ?? []).filter((v) => v.last_lat != null && v.last_lng != null).length, sub: 'punya posisi terakhir', tone: '#0F172A' },
                            { label: 'Sedang Bergerak', value: (displayVessels ?? []).filter((v) => Number(v.ais_data?.speed ?? 0) > 0.5).length, sub: 'kecepatan AIS > 0,5 kn', tone: '#15803D' },
                            { label: 'Tanpa Posisi', value: (displayVessels ?? []).filter((v) => v.last_lat == null || v.last_lng == null).length, sub: 'perlu update manual', tone: '#B45309' },
                            { label: 'AIS Eksternal', value: (displayVessels ?? []).filter((v) => v.source === 'ais_external').length, sub: 'simulasi, bukan API nyata', tone: '#0B223D' },
                        ].map((kpi) => (
                            <div key={kpi.label} className="rounded-2xl border border-[#E2E8F0] bg-white p-4">
                                <p className="truncate font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-[#5B6B82]">
                                    {kpi.label}
                                </p>
                                <p className="mt-1.5 text-[24px] font-semibold tabular-nums leading-none tracking-tight" style={{ color: kpi.tone }}>
                                    {kpi.value}
                                </p>
                                <p className="mt-1 truncate text-[11px] text-[#5B6B82]">{kpi.sub}</p>
                            </div>
                        ))}
                    </div>
                    <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
                    <Card 
                        title="Peta Posisi Kapal" 
                        description="Posisi manual armada dan kapal AIS eksternal. Data AIS adalah simulasi untuk prototipe."
                        className="overflow-hidden xl:col-span-7"
                        actions={
                            <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                                <Switch
                                    checked={aisEnabled}
                                    onChange={setAisEnabled}
                                    checkedChildren="AIS Aktif"
                                    unCheckedChildren="AIS Nonaktif"
                                />
                                {aisEnabled && (
                                    <>
                                        <AntSelect
                                            value={aisRefreshInterval}
                                            onChange={setAisRefreshInterval}
                                            size="small"
                                            style={{ width: 142 }}
                                            options={[
                                                { value: 30, label: 'Segarkan 30 dtk' },
                                                { value: 60, label: 'Segarkan 1 mnt' },
                                                { value: 120, label: 'Segarkan 2 mnt' },
                                            ]}
                                        />
                                        <Badge 
                                            tone={aisLoading ? 'warning' : 'success'} 
                                            className="text-[9px]"
                                        >
                                            {aisLoading ? 'Memuat...' : `${aisVessels.length} kapal AIS`}
                                        </Badge>
                                    </>
                                )}
                            </div>
                        }
                        noPadding
                    >
                        {displayVessels.length === 0 ? (
                            <div className="p-5">
                                <EmptyState icon={MapPin} title="Belum ada posisi kapal" />
                            </div>
                        ) : (
                            <div
                                className={
                                    mapFullscreen
                                        ? 'fixed inset-0 z-[2000] overflow-hidden bg-white'
                                        : 'relative h-[560px] overflow-hidden xl:h-[780px]'
                                }
                                style={{ isolation: 'isolate' }}
                            >
                                <button
                                    type="button"
                                    onClick={() => setMapFullscreen((v) => !v)}
                                    className="absolute left-3 top-3 z-[1000] inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white/95 px-2.5 py-1.5 text-[11px] font-semibold text-[#0F172A] shadow-md hover:bg-white"
                                >
                                    {mapFullscreen ? <Minimize2 size={12} /> : <Maximize2 size={12} />}
                                    {mapFullscreen ? 'Keluar layar penuh' : 'Layar penuh'}
                                </button>
                                <MapContainer
                                    center={[-0.515, 117.155]}
                                    zoom={11}
                                    style={{ height: '100%', width: '100%' }}
                                    zoomControl={false}
                                >
                                    <MapFocus position={mapFocusPoint ?? focusedPosition} />
                                    <MapBoundsTracker onBoundsChange={setMapBounds} />
                                    <MapResize trigger={mapFullscreen} />
                                    {baseLayer === 'satellite' ? (
                                        <TileLayer
                                            key="satellite"
                                            attribution='&copy; Esri, Maxar, Earthstar Geographics, and the GIS User Community'
                                            url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
                                            maxZoom={19}
                                            eventHandlers={{
                                                load: () => setMapHasLoaded(true),
                                                tileerror: () => setMapHasError(true),
                                            }}
                                        />
                                    ) : (
                                        <TileLayer
                                            key="street"
                                            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                                            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                                            eventHandlers={{
                                                load: () => setMapHasLoaded(true),
                                                tileerror: () => setMapHasError(true),
                                            }}
                                        />
                                    )}
                                    {showSeamarks && (
                                        <TileLayer
                                            key="seamarks"
                                            attribution='&copy; <a href="https://www.openseamap.org/">OpenSeaMap</a>'
                                            url="https://tiles.openseamap.org/seamark/{z}/{x}/{y}.png"
                                            opacity={0.9}
                                        />
                                    )}
                                    
                                    {/* Fleet Vessels (Manual Position) */}
                                    {displayVessels
                                        .filter(v => v.source === 'fleet' && v.last_lat && v.last_lng)
                                        .map(vessel => (
                                            <FleetVesselMarker
                                                key={vessel.id}
                                                vessel={vessel}
                                                onClick={() => selectVessel(vessel)}
                                            />
                                        ))}
                                    
                                    {/* AIS External Vessels */}
                                    {aisEnabled && displayVessels
                                        .filter(v => v.source === 'ais_external')
                                        .map(vessel => (
                                            <AISVesselMarker
                                                key={vessel.id}
                                                vessel={vessel}
                                            />
                                        ))}
                                </MapContainer>

                                {/* Layer switcher: satelit (default) / peta, plus overlay tanda laut */}
                                <div className="absolute right-3 top-3 z-[1000] flex flex-col items-end gap-2">
                                    <div className="flex overflow-hidden rounded-lg border border-[#E2E8F0] bg-white/95 shadow-md">
                                        {[
                                            { key: 'satellite' as const, label: 'Satelit', icon: Layers },
                                            { key: 'street' as const, label: 'Peta', icon: MapPin },
                                        ].map((opt) => {
                                            const OptIcon = opt.icon;
                                            const active = baseLayer === opt.key;
                                            return (
                                                <button
                                                    key={opt.key}
                                                    type="button"
                                                    onClick={() => setBaseLayer(opt.key)}
                                                    aria-pressed={active}
                                                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                                                        active
                                                            ? 'bg-[#1D4E9E] text-white'
                                                            : 'text-[#5B6B82] hover:bg-[#F3F6FA] hover:text-[#0F172A]'
                                                    }`}
                                                >
                                                    <OptIcon size={12} aria-hidden="true" />
                                                    {opt.label}
                                                </button>
                                            );
                                        })}
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => setShowSeamarks((v) => !v)}
                                        aria-pressed={showSeamarks}
                                        className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold shadow-md transition-colors ${
                                            showSeamarks
                                                ? 'border-[#0B223D] bg-[#0B223D] text-white'
                                                : 'border-[#E2E8F0] bg-white/95 text-[#5B6B82] hover:bg-[#F3F6FA] hover:text-[#0F172A]'
                                        }`}
                                    >
                                        <Navigation size={12} aria-hidden="true" />
                                        Tanda laut
                                    </button>
                                </div>
                                
                                {/* Legenda penanda peta agar mudah dipahami pengguna baru */}
                                <div className="pointer-events-none absolute left-3 top-14 z-[1000] flex flex-col gap-1.5 rounded-lg border border-[#E2E8F0] bg-white/95 px-2.5 py-2 text-[10.5px] font-medium text-[#0F172A] shadow-md">
                                    <span className="flex items-center gap-2">
                                        <svg width="12" height="14" viewBox="0 0 48 60" aria-hidden="true">
                                            <path d="M24 3 4 55 24 43 44 55Z" fill="#1D4E9E" stroke="#fff" strokeWidth="5" strokeLinejoin="round" />
                                        </svg>
                                        Kapal armada
                                    </span>
                                    <span className="flex items-center gap-2">
                                        <span className="flex h-4 w-4 items-center justify-center rounded-full border border-white bg-[#0B223D] shadow-sm">
                                            <svg width="8" height="8" viewBox="0 0 24 24" aria-hidden="true">
                                                <path d="M12 2.5 19 21 12 17.2 5 21Z" fill="#fff" />
                                            </svg>
                                        </span>
                                        AIS eksternal
                                    </span>
                                </div>

                                {/* Coverage Indicator */}
                                {aisEnabled && (
                                    <CoverageIndicator
                                        hasCoverage={aisVessels.length > 0}
                                        lastUpdate={aisLastUpdate}
                                        isLoading={aisLoading}
                                    />
                                )}
                                
                                {!mapHasLoaded && !mapHasError && (
                                    <p className="absolute bottom-3 left-3 rounded bg-white/95 px-3 py-2 text-xs text-[#5B6B82] shadow">
                                        Memuat peta...
                                    </p>
                                )}
                                {mapHasError && (
                                    <p role="alert" className="absolute bottom-3 left-3 rounded bg-white/95 px-3 py-2 text-xs text-[#1D4E9E] shadow">
                                        Peta tidak dapat dimuat. Data posisi tetap tersedia pada daftar kapal.
                                    </p>
                                )}
                            </div>
                        )}
                    </Card>
                    
                    <Card title="Kapal & Status Perjalanan" className="xl:col-span-5">
                        {/* Filter Tabs */}
                        <div className="-mt-1 mb-0 flex gap-2 border-b border-[#E2E8F0]">
                            {[
                                { key: 'all', label: 'Semua', count: vesselTabCounts.all },
                                { key: 'fleet', label: 'Armada', count: vesselTabCounts.fleet },
                                { key: 'ais', label: 'AIS Eksternal', count: vesselTabCounts.ais },
                            ].map(tab => (
                                <button
                                    key={tab.key}
                                    onClick={() => setVesselFilter(tab.key as any)}
                                    className={`px-4 py-2 text-sm font-medium transition ${
                                        vesselFilter === tab.key
                                            ? 'text-[#1D4E9E] border-b-2 border-[#1D4E9E]'
                                            : 'text-[#5B6B82] hover:text-[#0F172A]'
                                    }`}
                                >
                                    {tab.label} ({tab.count})
                                </button>
                            ))}
                        </div>

                        {/* Live Search */}
                        <div className="mb-2 mt-3">
                            <Input
                                allowClear
                                size="large"
                                value={vesselSearch}
                                onChange={(e) => setVesselSearch(e.target.value)}
                                prefix={<Search size={16} className="text-[#5B6B82]" />}
                                placeholder="Cari kapal, jenis, kode voyage, rute, atau status..."
                                aria-label="Cari kapal dan status perjalanan"
                                className="!rounded-xl"
                            />
                        </div>

                        {/* Vessel List: scrollable, 7 data awal terlihat */}
                        {(displayVessels ?? []).length === 0 ? (
                            <EmptyState icon={Ship} title="Belum ada kapal terdaftar" />
                        ) : filteredVessels.length === 0 ? (
                            <EmptyState icon={Search} title="Tidak ada kapal yang cocok dengan pencarian" />
                        ) : (
                            <div
                                className="divide-y divide-[#E2E8F0] overflow-y-auto pr-1 [scrollbar-width:thin]"
                                style={{ maxHeight: VESSEL_VISIBLE_COUNT * VESSEL_ROW_HEIGHT }}
                            >
                                {filteredVessels.map((v) => {
                                    const hasPos =
                                        v.last_lat !== null && v.last_lat !== undefined &&
                                        v.last_lng !== null && v.last_lng !== undefined;
                                    const statusClass = v.operational_status === 'aktif'
                                        ? 'bg-[#15803D]/10 text-[#15803D]'
                                        : v.operational_status === 'dalam_perbaikan'
                                            ? 'bg-[#B45309]/10 text-[#B45309]'
                                            : 'bg-[#5B6B82]/10 text-[#5B6B82]';
                                    return (
                                        <div
                                            key={v.id}
                                            style={{ height: VESSEL_ROW_HEIGHT }}
                                            className="flex items-center gap-3 px-1.5 transition-colors hover:bg-[#F3F6FA]/60"
                                        >
                                            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#E2E8F0] bg-[#F3F6FA]">
                                                <VesselTypeIcon vessel={v} size={18} />
                                            </span>
                                            <div className="min-w-0 flex-1">
                                                <div className="flex min-w-0 items-center gap-2">
                                                    <span className="truncate text-[15px] font-semibold text-[#0F172A]">
                                                        {v.vessel_name}
                                                    </span>
                                                    {v.source === 'ais_external' && (
                                                        <Badge tone="info" className="shrink-0 !text-[10px]">AIS Eksternal</Badge>
                                                    )}
                                                    {v.source === 'fleet' && (
                                                        <Badge tone={voyageTone(v.voyage?.voyage_status)} className="shrink-0 !text-[10px]">
                                                            {voyageStatusLabel(v.voyage?.voyage_status, v.voyage?.status_label)}
                                                        </Badge>
                                                    )}
                                                </div>
                                                <div className="mt-1 truncate text-xs text-[#5B6B82]">
                                                    {v.source === 'ais_external'
                                                        ? String(v.vessel_type).replaceAll('_', ' ')
                                                        : (v.vessel_type === 'lainnya' && v.vessel_type_custom
                                                            ? v.vessel_type_custom
                                                            : String(v.vessel_type).replaceAll('_', ' '))}
                                                    {v.source === 'fleet' ? (
                                                        v.voyage ? (
                                                            ` · ${v.voyage.voyage_code} · ${v.voyage.origin} - ${v.voyage.destination}`
                                                        ) : (
                                                            ' · Belum ada perjalanan'
                                                        )
                                                    ) : v.ais_data?.destination ? (
                                                        ` · ${v.ais_data.destination}`
                                                    ) : null}
                                                </div>
                                                <div className="mt-1.5 flex min-w-0 items-center gap-2.5 text-[11px] text-[#5B6B82]">
                                                    {v.source === 'fleet' && (
                                                        <span className={`shrink-0 rounded-full px-2 py-0.5 font-medium capitalize ${statusClass}`}>
                                                            {String(v.operational_status ?? '-').replaceAll('_', ' ')}
                                                        </span>
                                                    )}
                                                    {v.voyage?.planned_departure && (
                                                        <span className="shrink-0 font-medium text-[#0B223D]">
                                                            {formatDate(v.voyage.planned_departure)}
                                                        </span>
                                                    )}
                                                    <span className="truncate font-mono tabular-nums">
                                                        {hasPos
                                                            ? `${Number(v.last_lat).toFixed(4)}, ${Number(v.last_lng).toFixed(4)}`
                                                            : 'Posisi belum tercatat'}
                                                    </span>
                                                </div>
                                            </div>
                                            <div className="flex shrink-0 flex-col items-stretch gap-1.5">
                                                <Button
                                                    className="!h-8 !px-3 !text-xs"
                                                    disabled={!hasPos}
                                                    onClick={() => {
                                                        if (!hasPos) return;
                                                        setMapFocusPoint([Number(v.last_lat), Number(v.last_lng)]);
                                                        document.getElementById('bt-main')?.scrollTo({ top: 0, behavior: 'smooth' });
                                                    }}
                                                >
                                                    Lihat di peta
                                                </Button>
                                                {v.source === 'fleet' && (
                                                    <Button
                                                        type="primary"
                                                        className="!h-8 !px-3 !text-xs"
                                                        onClick={() => selectVessel(v)}
                                                    >
                                                        Detail Kapal
                                                    </Button>
                                                )}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}

                    </Card>
                    </div>

                    <Modal
                        show={!!selectedVessel}
                        onClose={() => {
                            setSelectedVesselId(null);
                            setEntryModal(null);
                        }}
                        maxWidth="5xl"
                    >
                        {selectedVessel && (
                            <div className="min-h-full bg-[#F8FAFC]">
                                <div className="mx-auto w-full max-w-5xl p-4 sm:p-6">
                                    <div className="overflow-hidden rounded-3xl border border-[#E2E8F0] bg-white shadow-[0_18px_45px_-35px_rgba(15,23,42,0.45)]">
                                        <div className="relative p-5 sm:p-6">
                                            <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-16 h-52 w-52 rounded-full bg-[#1D4E9E]/5 blur-2xl" />
                                            <div className="relative flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
                                                <div className="flex min-w-0 items-start gap-4">
                                                    <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-[#1D4E9E]/15 bg-[#EEF4FC] text-[#1D4E9E]">
                                                        <VesselTypeIcon vessel={selectedDisplayVessel ?? (selectedVessel as FleetVessel)} size={26} />
                                                    </span>
                                                    <div className="min-w-0">
                                                        <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-[#5B6B82]">
                                                            Detail Kapal
                                                        </p>
                                                        <h2 className="mt-1 truncate text-2xl font-semibold tracking-tight text-[#0F172A]">
                                                            {selectedVessel.vessel_name}
                                                        </h2>
                                                        <div className="mt-2.5 flex flex-wrap items-center gap-2">
                                                            <Badge tone="info">
                                                                {selectedVessel.vessel_type === 'lainnya' && selectedVessel.vessel_type_custom
                                                                    ? selectedVessel.vessel_type_custom
                                                                    : String(selectedVessel.vessel_type ?? '-').replaceAll('_', ' ')}
                                                            </Badge>
                                                            <Badge tone={selectedVessel.operational_status === 'aktif' ? 'success' : selectedVessel.operational_status === 'dalam_perbaikan' ? 'warning' : 'neutral'}>
                                                                {String(selectedVessel.operational_status ?? '-').replaceAll('_', ' ')}
                                                            </Badge>
                                                            {activeVoyage ? (
                                                                <Badge tone={voyageTone(activeVoyage.voyage_status)}>
                                                                    {voyageStatusLabel(activeVoyage.voyage_status, activeVoyage.status_label)}
                                                                </Badge>
                                                            ) : (
                                                                <Badge tone="neutral">Belum ada perjalanan</Badge>
                                                            )}
                                                            {activeVoyage && (
                                                                <Badge tone="neutral">{activeVoyage.voyage_code}</Badge>
                                                            )}
                                                        </div>
                                                    </div>
                                                </div>
                                                <div className="flex shrink-0 flex-wrap items-center gap-2">
                                                    <Button
                                                        icon={<RefreshCw size={14} />}
                                                        onClick={() => setHistoryRefresh((current) => current + 1)}
                                                    >
                                                        Muat Ulang
                                                    </Button>
                                                    <SecondaryButton
                                                        onClick={() => {
                                                            setSelectedVesselId(null);
                                                            setEntryModal(null);
                                                        }}
                                                    >
                                                        Tutup
                                                    </SecondaryButton>
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                    <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                                        <VesselMetric
                                            icon={MapPin}
                                            label="Posisi Terakhir"
                                            value={
                                                selectedVessel.last_lat !== null && selectedVessel.last_lat !== undefined &&
                                                selectedVessel.last_lng !== null && selectedVessel.last_lng !== undefined
                                                    ? `${Number(selectedVessel.last_lat).toFixed(4)}, ${Number(selectedVessel.last_lng).toFixed(4)}`
                                                    : '-'
                                            }
                                            sub="Koordinat posisi terakhir"
                                            tone="navy"
                                        />
                                        <VesselMetric
                                            icon={Clock}
                                            label="Waktu Pembaruan"
                                            value={formatDateTime(selectedVessel.last_position_at)}
                                            sub={relativeTimeId(selectedVessel.last_position_at)}
                                            tone="info"
                                        />
                                        <VesselMetric
                                            icon={Activity}
                                            label="Kondisi Terakhir"
                                            value={selectedVessel.condition ? `Skor ${selectedVessel.condition.score}/100` : '-'}
                                            sub={selectedVessel.condition ? formatDate(selectedVessel.condition.checked_at) : 'Belum ada pemeriksaan'}
                                            tone={
                                                selectedVessel.condition
                                                    ? selectedVessel.condition.score >= 80 ? 'success' : selectedVessel.condition.score >= 60 ? 'warning' : 'danger'
                                                    : 'neutral'
                                            }
                                        />
                                        <VesselMetric
                                            icon={Fuel}
                                            label="BBM Terakhir"
                                            value={selectedVessel.fuel ? `${formatNumber(selectedVessel.fuel.liters, 2)} L` : '-'}
                                            sub={
                                                selectedVessel.fuel
                                                    ? `${FUEL_TEXT[selectedVessel.fuel.analysis_status] ?? selectedVessel.fuel.analysis_status} · ${formatDate(selectedVessel.fuel.trip_date)}`
                                                    : 'Belum ada catatan BBM'
                                            }
                                            tone={
                                                selectedVessel.fuel?.analysis_status === 'tidak_normal'
                                                    ? 'danger'
                                                    : selectedVessel.fuel?.analysis_status === 'waspada' ? 'warning' : 'neutral'
                                            }
                                        />
                                        <VesselMetric
                                            icon={Navigation}
                                            label="Status Perjalanan"
                                            value={voyageStatusLabel(activeVoyage?.voyage_status, activeVoyage?.status_label)}
                                            sub={activeVoyage ? `${activeVoyage.voyage_code} · ${activeVoyage.origin} - ${activeVoyage.destination}` : 'Belum ada perjalanan'}
                                            tone={
                                                activeVoyage?.voyage_status === 'delayed' || activeVoyage?.voyage_status === 'cancelled'
                                                    ? 'danger'
                                                    : activeVoyage?.voyage_status === 'completed' || activeVoyage?.voyage_status === 'arrived'
                                                      ? 'success'
                                                      : 'navy'
                                            }
                                        />
                                        <VesselMetric
                                            icon={Gauge}
                                            label="Kecepatan / Haluan"
                                            value={
                                                selectedDisplayVessel?.ais_data
                                                    ? `${Number(selectedDisplayVessel.ais_data.speed).toFixed(1)} kn / ${Math.round(Number(selectedDisplayVessel.ais_data.course))}°`
                                                    : '-'
                                            }
                                            sub="Data AIS"
                                            tone="info"
                                        />
                                        <VesselMetric
                                            icon={Ruler}
                                            label="Draught"
                                            value={
                                                selectedDisplayVessel?.ais_data?.draught
                                                    ? `${Number(selectedDisplayVessel.ais_data.draught).toFixed(1)} m`
                                                    : '-'
                                            }
                                            sub="Kedalaman air"
                                            tone="neutral"
                                        />
                                        <VesselMetric
                                            icon={Radio}
                                            label="Sumber Posisi"
                                            value={
                                                selectedDisplayVessel?.ais_data
                                                    ? `${selectedDisplayVessel.ais_data.source ?? 'Terrestrial'}${selectedDisplayVessel.ais_data.estimated ? ' · Estimasi' : ''}`
                                                    : 'Manual'
                                            }
                                            sub={relativeTimeId(selectedVessel.last_position_at)}
                                            tone="neutral"
                                        />
                                    </div>

                                    <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-3">
                                        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] xl:col-span-2">
                                            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                                                <div className="flex min-w-0 items-start gap-3">
                                                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0B223D]/10 text-[#0B223D]">
                                                        <Ship size={18} />
                                                    </span>
                                                    <div className="min-w-0">
                                                        <p className="font-mono text-[9.5px] font-medium uppercase tracking-[0.13em] text-[#5B6B82]">
                                                            Status Perjalanan Terkini
                                                        </p>
                                                        {activeVoyage ? (
                                                            <>
                                                                <p className="mt-0.5 truncate text-sm font-semibold text-[#0F172A]">
                                                                    {activeVoyage.voyage_code} · {activeVoyage.origin} - {activeVoyage.destination}
                                                                </p>
                                                                <div className="mt-1 flex flex-wrap items-center gap-2">
                                                                    <Badge tone={voyageTone(activeVoyage.voyage_status)}>
                                                                        {voyageStatusLabel(activeVoyage.voyage_status, activeVoyage.status_label)}
                                                                    </Badge>
                                                                    {activeVoyage.standby_duration_minutes ? (
                                                                        <Badge tone="warning">
                                                                            Durasi standby: {formatNumber(activeVoyage.standby_duration_minutes)} menit
                                                                        </Badge>
                                                                    ) : null}
                                                                    {activeVoyage.planned_departure && (
                                                                        <span className="text-[11px] text-[#5B6B82]">
                                                                            Rencana berangkat: {formatDateTime(activeVoyage.planned_departure)}
                                                                        </span>
                                                                    )}
                                                                </div>
                                                            </>
                                                        ) : (
                                                            <p className="mt-0.5 text-sm font-semibold text-[#5B6B82]">Belum ada perjalanan tercatat</p>
                                                        )}
                                                    </div>
                                                </div>
                                                {activeVoyage && (
                                                    <div className="flex shrink-0 flex-col items-end gap-1.5">
                                                        <a
                                                            href={`/perjalanan/${activeVoyage.id}`}
                                                            className="btn btn-secondary btn-sm inline-flex !h-7 items-center justify-center !px-2.5 !text-[11px]"
                                                        >
                                                            Buka Voyage Management
                                                        </a>
                                                        {canManage && (
                                                            <Button
                                                                type="primary"
                                                                size="small"
                                                                className="!h-7 !px-2.5 !text-[11px]"
                                                                onClick={openVoyageProgressModal}
                                                            >
                                                                Perbarui Progres Perjalanan
                                                            </Button>
                                                        )}
                                                    </div>
                                                )}
                                            </div>

                                            <div className="mt-4 border-t border-[#E2E8F0] pt-3">
                                                <div className="mb-2 flex items-center justify-between gap-2">
                                                    <p className="text-xs font-semibold text-[#0F172A]">Riwayat Status Perjalanan</p>
                                                    <span className="font-mono text-[10px] text-[#5B6B82]">{currentVoyageEvents.length} kejadian</span>
                                                </div>
                                                {historyLoading ? (
                                                    <Skeleton active paragraph={{ rows: 2 }} title={false} />
                                                ) : currentVoyageEvents.length === 0 ? (
                                                    <p className="rounded-xl border border-dashed border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs text-[#5B6B82]">
                                                        Belum ada riwayat perubahan status untuk perjalanan ini.
                                                    </p>
                                                ) : (
                                                    <div className="max-h-[270px] overflow-y-auto pr-1 [scrollbar-width:thin]">
                                                        <Timeline
                                                            items={currentVoyageEvents.map((event, index) => {
                                                                const fromLabel = event.from_label || (event.from_status ? (VOYAGE_STATUS_LABELS[event.from_status] ?? event.from_status) : null);
                                                                const toLabel = event.to_label || (event.to_status ? (VOYAGE_STATUS_LABELS[event.to_status] ?? event.to_status) : null);
                                                                const hasStatusChange = Boolean(fromLabel && toLabel);
                                                                const isBackward = Boolean(event.is_backward);
                                                                const isCurrent = index === currentStatusEventIdx;
                                                                const reason = event.reason || event.payload?.reason || null;
                                                                return {
                                                                    color: isCurrent ? '#1D4E9E' : isBackward ? '#B45309' : '#94A3B8',
                                                                    children: (
                                                                        <div
                                                                            className={`rounded-xl border p-3 ${
                                                                                isCurrent
                                                                                    ? 'border-[#1D4E9E]/30 bg-[#EEF4FC]/50 shadow-[0_1px_2px_rgba(29,78,158,0.08)]'
                                                                                    : 'border-transparent bg-transparent'
                                                                            }`}
                                                                        >
                                                                            <div className="flex flex-wrap items-center gap-2">
                                                                                <p className={`text-sm font-semibold ${isCurrent ? 'text-[#1D4E9E]' : 'text-[#0F172A]'}`}>
                                                                                    {hasStatusChange ? (isBackward ? 'Status Dimundurkan' : 'Perubahan Status') : event.description}
                                                                                </p>
                                                                                {isBackward && !isCurrent && (
                                                                                    <span className="rounded bg-[#B45309]/15 px-2 py-0.5 text-[11px] font-semibold text-[#B45309]">
                                                                                        Status Mundur
                                                                                    </span>
                                                                                )}
                                                                                {isCurrent && (
                                                                                    <span className="ml-auto shrink-0 rounded-full bg-[#1D4E9E]/10 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#1D4E9E]">
                                                                                        Status Terkini
                                                                                    </span>
                                                                                )}
                                                                            </div>
                                                                            {hasStatusChange && (
                                                                                <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
                                                                                    <span className="text-[#5B6B82]">Status sebelumnya:</span>
                                                                                    <span className="rounded bg-white px-2 py-0.5 font-medium text-[#0F172A] ring-1 ring-[#E2E8F0]">
                                                                                        {fromLabel}
                                                                                    </span>
                                                                                    <span className="text-[#5B6B82]">menjadi</span>
                                                                                    <span className={`rounded px-2 py-0.5 font-semibold ${isCurrent ? 'bg-[#1D4E9E] text-white' : 'bg-[#1D4E9E]/10 text-[#1D4E9E]'}`}>
                                                                                        {toLabel}
                                                                                    </span>
                                                                                </div>
                                                                            )}
                                                                            {reason && (
                                                                                <p className="mt-1.5 rounded bg-[#F3F6FA] px-2.5 py-1.5 text-xs text-[#0F172A]">
                                                                                    <span className="font-semibold text-[#5B6B82]">Alasan: </span>
                                                                                    {reason}
                                                                                </p>
                                                                            )}
                                                                            <p className="mt-1 text-[11px] text-[#5B6B82]">
                                                                                {formatDateTime(event.occurred_at)} · Pelaku: {event.user_name ?? 'Sistem'}
                                                                            </p>
                                                                        </div>
                                                                    ),
                                                                };
                                                            })}
                                                        />
                                                    </div>
                                                )}
                                            </div>
                                        </div>

                                        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
                                            <div className="mb-3 flex items-start justify-between gap-2">
                                                <div className="flex items-center gap-2.5">
                                                    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#1D4E9E]/10 text-[#1D4E9E]">
                                                        <MapPin size={17} />
                                                    </span>
                                                    <div>
                                                        <h4 className="text-sm font-semibold text-[#0F172A]">Posisi Kapal</h4>
                                                        <p className="text-[11px] text-[#5B6B82]">Peta khusus {selectedVessel.vessel_name}</p>
                                                    </div>
                                                </div>
                                            </div>
                                            <OperationsMapCanvas
                                                mode="preview"
                                                position={focusedPosition}
                                                vesselName={selectedVessel.vessel_name}
                                                statusLabel={voyageStatusLabel(activeVoyage?.voyage_status, activeVoyage?.status_label)}
                                                className="h-[300px] min-h-[260px] flex-1"
                                            />
                                            <div className="mt-3 flex items-center justify-between gap-2 text-[11px] text-[#5B6B82]">
                                                <span className="font-mono tabular-nums">
                                                    {focusedPosition
                                                        ? `${focusedPosition[0].toFixed(5)}, ${focusedPosition[1].toFixed(5)}`
                                                        : 'Belum ada koordinat'}
                                                </span>
                                                <span>{relativeTimeId(selectedVessel.last_position_at)}</span>
                                            </div>
                                        </div>
                                    </div>

                                    <section className="mt-6">
                                        <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
                                            <div>
                                                <h3 className="text-base font-semibold tracking-tight text-[#0F172A]">Riwayat & Operasional Kapal</h3>
                                                <p className="mt-0.5 text-xs text-[#5B6B82]">
                                                    Kondisi, servis, dan BBM khusus {selectedVessel.vessel_name}.
                                                </p>
                                            </div>
                                            <Button
                                                size="small"
                                                icon={<RefreshCw size={13} />}
                                                onClick={() => setHistoryRefresh((current) => current + 1)}
                                            >
                                                Muat Ulang Riwayat
                                            </Button>
                                        </div>

                                        {historyLoading ? (
                                            <div className="space-y-3 rounded-2xl border border-[#E2E8F0] bg-white p-5">
                                                <Skeleton active paragraph={{ rows: 3 }} />
                                            </div>
                                        ) : historyError ? (
                                            <div role="alert" className="rounded-2xl border border-[#1D4E9E]/30 bg-[#1D4E9E]/5 p-4 text-sm text-[#1D4E9E]">
                                                {historyError}
                                                <button type="button" className="ml-2 font-semibold underline" onClick={() => setHistoryRefresh((current) => current + 1)}>
                                                    Coba lagi
                                                </button>
                                            </div>
                                        ) : (
                                            <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
                                                <div className="flex min-h-[280px] flex-col rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
                                                    <div className="mb-3 flex items-start justify-between gap-2">
                                                        <div className="flex items-center gap-2.5">
                                                            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0369A1]/10 text-[#0369A1]">
                                                                <Activity size={17} />
                                                            </span>
                                                            <div>
                                                                <h4 className="text-sm font-semibold text-[#0F172A]">Kondisi</h4>
                                                                <p className="text-[11px] text-[#5B6B82]">{vesselHistory.conditions.length} catatan</p>
                                                            </div>
                                                        </div>
                                                        {canManage && (
                                                            <Button size="small" icon={<Plus size={13} />} onClick={() => setEntryModal('condition')}>
                                                                Input
                                                            </Button>
                                                        )}
                                                    </div>
                                                    {vesselHistory.conditions.length === 0 ? (
                                                        <div className="flex flex-1 items-center justify-center rounded-xl border border-dashed border-[#E2E8F0] bg-[#F8FAFC] p-4 text-center text-xs text-[#5B6B82]">
                                                            Belum ada pemeriksaan kondisi.
                                                        </div>
                                                    ) : (
                                                        <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
                                                            {vesselHistory.conditions.map((condition) => (
                                                                <div key={condition.id} className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                                                                    <div className="flex items-center justify-between gap-2">
                                                                        <span className="text-sm font-semibold text-[#0F172A]">Skor {condition.score}/100</span>
                                                                        <Badge tone={condition.score >= 80 ? 'success' : condition.score >= 60 ? 'warning' : 'danger'}>
                                                                            {condition.score >= 80 ? 'Baik' : condition.score >= 60 ? 'Cukup' : 'Perlu Perbaikan'}
                                                                        </Badge>
                                                                    </div>
                                                                    <p className="mt-1 text-[11px] text-[#5B6B82]">
                                                                        {formatDateTime(condition.checked_at)} · {condition.checked_by_name ?? '-'}
                                                                    </p>
                                                                    {condition.notes && <p className="mt-1.5 text-xs leading-relaxed text-[#5B6B82]">{condition.notes}</p>}
                                                                    {canManage && (
                                                                        <div className="mt-2 flex gap-1.5">
                                                                            <Button size="small" onClick={() => setEditCondition({ ...condition, checked_at: String(condition.checked_at).slice(0, 10) })}>Edit</Button>
                                                                            <Button size="small" danger onClick={() => setConfirmDel({ url: `/operasional/kondisi/${condition.id}`, label: `pemeriksaan kondisi ${selectedVessel.vessel_name}` })}>Hapus</Button>
                                                                        </div>
                                                                    )}
                                                                </div>
                                                            ))}
                                                        </div>
                                                    )}
                                                </div>

                                                <div className="flex min-h-[280px] flex-col rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
                                                    <div className="mb-3 flex items-start justify-between gap-2">
                                                        <div className="flex items-center gap-2.5">
                                                            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#B45309]/10 text-[#B45309]">
                                                                <Wrench size={17} />
                                                            </span>
                                                            <div>
                                                                <h4 className="text-sm font-semibold text-[#0F172A]">Servis</h4>
                                                                <p className="text-[11px] text-[#5B6B82]">{vesselHistory.services.length} catatan</p>
                                                            </div>
                                                        </div>
                                                        {canManage && (
                                                            <Button
                                                                size="small"
                                                                icon={<Plus size={13} />}
                                                                onClick={() => {
                                                                    setServiceItems([]);
                                                                    setServiceCost('');
                                                                    setEntryModal('service');
                                                                }}
                                                            >
                                                                Catat
                                                            </Button>
                                                        )}
                                                    </div>
                                                    {vesselHistory.services.length === 0 ? (
                                                        <div className="flex flex-1 items-center justify-center rounded-xl border border-dashed border-[#E2E8F0] bg-[#F8FAFC] p-4 text-center text-xs text-[#5B6B82]">
                                                            Belum ada riwayat servis.
                                                        </div>
                                                    ) : (
                                                        <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
                                                            {vesselHistory.services.map((service) => (
                                                                <div key={service.id} className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                                                                    <div className="flex items-start justify-between gap-2">
                                                                        <span className="text-sm font-semibold text-[#0F172A]">{service.title}</span>
                                                                        <Badge tone={service.status === 'selesai' ? 'success' : service.status === 'proses' ? 'warning' : 'neutral'}>
                                                                            {service.status === 'selesai' ? 'Selesai' : service.status === 'proses' ? 'Proses' : 'Rencana'}
                                                                        </Badge>
                                                                    </div>
                                                                    <p className="mt-1 text-[11px] text-[#5B6B82]">
                                                                        {formatDate(service.start_date)} - {formatDate(service.end_date)} · {formatRupiah(service.cost)}
                                                                    </p>
                                                                    {service.workshop && <p className="mt-1 text-xs text-[#5B6B82]">Bengkel: {service.workshop}</p>}
                                                                    {canManage && (
                                                                        <div className="mt-2 flex gap-1.5">
                                                                            <Button size="small" onClick={() => setEditService({ ...service, start_date: String(service.start_date).slice(0, 10), end_date: service.end_date ? String(service.end_date).slice(0, 10) : '' })}>Edit</Button>
                                                                            <Button size="small" danger onClick={() => setConfirmDel({ url: `/operasional/servis/${service.id}`, label: `servis "${service.title}"` })}>Hapus</Button>
                                                                        </div>
                                                                    )}
                                                                </div>
                                                            ))}
                                                        </div>
                                                    )}
                                                </div>

                                                <div className="flex min-h-[280px] flex-col rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
                                                    <div className="mb-3 flex items-start justify-between gap-2">
                                                        <div className="flex items-center gap-2.5">
                                                            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#1D4E9E]/10 text-[#1D4E9E]">
                                                                <Fuel size={17} />
                                                            </span>
                                                            <div>
                                                                <h4 className="text-sm font-semibold text-[#0F172A]">Monitoring BBM</h4>
                                                                <p className="text-[11px] text-[#5B6B82]">
                                                                    {vesselHistory.logs.length} catatan • Baseline{' '}
                                                                    {bbmBaselineLph > 0
                                                                        ? `${formatNumber(bbmBaselineLph, 1)} L/jam`
                                                                        : 'belum diatur'}
                                                                </p>
                                                            </div>
                                                        </div>
                                                        {canManage && (
                                                            <Button
                                                                size="small"
                                                                icon={<Plus size={13} />}
                                                                onClick={openFuelModal}
                                                            >
                                                                Catat
                                                            </Button>
                                                        )}
                                                    </div>
                                                    {vesselHistory.logs.length === 0 ? (
                                                        <div className="flex flex-1 items-center justify-center rounded-xl border border-dashed border-[#E2E8F0] bg-[#F8FAFC] p-4 text-center text-xs text-[#5B6B82]">
                                                            Belum ada catatan BBM.
                                                        </div>
                                                    ) : (
                                                        <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
                                                            {vesselHistory.logs.map((fuel) => (
                                                                <div key={fuel.id} className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                                                                    <div className="flex items-start justify-between gap-2">
                                                                        <span className="text-sm font-semibold text-[#0F172A]">{fuel.route}</span>
                                                                        <Badge tone={FUEL_TONES[fuel.analysis_status] ?? 'neutral'}>
                                                                            {FUEL_TEXT[fuel.analysis_status] ?? fuel.analysis_status}
                                                                        </Badge>
                                                                    </div>
                                                                    {fuel.voyage_code && (
                                                                        <a
                                                                            href={`/perjalanan/${fuel.voyage_id}`}
                                                                            className="mt-1 inline-flex items-center gap-1 text-[10.5px] font-medium text-[#0B223D] hover:underline"
                                                                        >
                                                                            <Link2 size={11} />
                                                                            {fuel.voyage_code}
                                                                            {fuel.voyage_status_label ? ` • ${fuel.voyage_status_label}` : ''}
                                                                        </a>
                                                                    )}
                                                                    <p className="mt-1 text-[11px] text-[#5B6B82]">
                                                                        {formatDate(fuel.trip_date)} {'•'} {formatNumber(fuel.liters, 2)} L {'•'} {formatNumber(fuel.lph, 1)} L/jam {'•'} {formatRupiah(fuel.cost)}
                                                                    </p>
                                                                    <p className="mt-0.5 text-[10.5px] text-[#5B6B82]">
                                                                        Baseline: {fuel.baseline_lph ? `${formatNumber(fuel.baseline_lph, 1)} L/jam` : 'belum diatur'}
                                                                        {fuel.analysis_diff_pct !== null && fuel.analysis_diff_pct !== undefined
                                                                            ? ` (${Number(fuel.analysis_diff_pct) > 0 ? '+' : ''}${formatNumber(fuel.analysis_diff_pct, 1)}%)`
                                                                            : ''}
                                                                    </p>
                                                                    {fuel.explanation_note && <p className="mt-1.5 text-xs leading-relaxed text-[#5B6B82]">{fuel.explanation_note}</p>}
                                                                    {canManage && (
                                                                        <div className="mt-2 flex gap-1.5">
                                                                            <Button
                                                                                size="small"
                                                                                onClick={() => setEditFuel({
                                                                                    ...fuel,
                                                                                    voyage_id: fuel.voyage_id ? String(fuel.voyage_id) : '',
                                                                                    trip_date: String(fuel.trip_date).slice(0, 10),
                                                                                    cargo_type: fuel.cargo_type ?? '',
                                                                                    explanation: fuel.explanation_note ?? '',
                                                                                    weather_condition: fuel.weather_condition ?? '',
                                                                                    speed_knots: fuel.speed_knots != null ? String(fuel.speed_knots) : '',
                                                                                    delay_hours: fuel.delay_hours != null ? String(fuel.delay_hours) : '',
                                                                                    price_per_liter: Number(fuel.liters) > 0 ? (Number(fuel.cost) / Number(fuel.liters)).toString() : '',
                                                                                })}
                                                                            >
                                                                                Edit
                                                                            </Button>
                                                                            <Button size="small" danger onClick={() => setConfirmDel({ url: `/operasional/bbm/${fuel.id}`, label: `log BBM ${selectedVessel.vessel_name} (${fuel.route})` })}>Hapus</Button>
                                                                        </div>
                                                                    )}
                                                                </div>
                                                            ))}
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        )}
                                    </section>

                                    {canManage && (
                                        <div className="mt-5 rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
                                            <div className="mb-4 flex items-start gap-3">
                                                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0B223D]/10 text-[#0B223D]">
                                                    <MapPin size={18} />
                                                </span>
                                                <div>
                                                    <h3 className="text-sm font-semibold text-[#0F172A]">Perbarui Posisi Manual</h3>
                                                    <p className="mt-0.5 text-xs text-[#5B6B82]">
                                                        Pembaruan ini dicatat sebagai posisi manual dan bukan data AIS/GPS live.
                                                    </p>
                                                </div>
                                            </div>
                                            <div className="space-y-4">
                                                <form onSubmit={submitPosition} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                                    {(['lat', 'lng'] as const).map((field) => (
                                                        <div key={field}>
                                                            <label className="text-xs font-medium text-[#5B6B82]">
                                                                {field === 'lat' ? 'Latitude' : 'Longitude'}
                                                            </label>
                                                            <InputNumber
                                                                type="number"
                                                                step={0.000001}
                                                                min={field === 'lat' ? -90 : -180}
                                                                max={field === 'lat' ? 90 : 180}
                                                                required
                                                                value={positionForm[field] ? Number(positionForm[field]) : undefined}
                                                                onChange={(value) => {
                                                                    setPositionForm((current) => ({
                                                                        ...current,
                                                                        [field]: value !== null ? String(value) : '',
                                                                    }));
                                                                    setPositionErrors({});
                                                                }}
                                                                style={{ width: '100%' }}
                                                                status={positionErrors[field] ? 'error' : undefined}
                                                            />
                                                            {positionErrors[field] && (
                                                                <p className="mt-1 text-xs text-[#C0262D]">{positionErrors[field]}</p>
                                                            )}
                                                        </div>
                                                    ))}
                                                    <div className="sm:col-span-2">
                                                        <PrimaryButton type="submit" disabled={positionSaving} className="w-full sm:w-auto">
                                                            {positionSaving ? 'Menyimpan...' : 'Perbarui Posisi'}
                                                        </PrimaryButton>
                                                    </div>
                                                </form>
                                                <div>
                                                    <p className="mb-1.5 text-xs font-medium text-[#5B6B82]">Preview Posisi di Peta</p>
                                                    <OperationsMapCanvas
                                                        mode="picker"
                                                        position={positionPreview}
                                                        showSeamarksToggle
                                                        onChange={(lat, lng) => {
                                                            setPositionForm({ lat: String(lat), lng: String(lng) });
                                                            setPositionErrors({});
                                                        }}
                                                    />
                                                    <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-[#5B6B82]">
                                                        <span className="font-mono">
                                                            Koordinat terpilih: {positionPreview ? `${positionPreview[0].toFixed(6)}, ${positionPreview[1].toFixed(6)}` : '-'}
                                                        </span>
                                                        <span>Klik peta atau geser pin · scroll/pinch untuk zoom</span>
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                    )}

<Modal
                show={voyageModalOpen}
                onClose={() => setVoyageModalOpen(false)}
                maxWidth="2xl"
                stacked
            >
                {activeVoyage && (
                    <form onSubmit={submitVoyageProgress} className="max-h-[90dvh] overflow-y-auto p-5 sm:p-6">
                        <div className="mb-4 flex items-start justify-between gap-4">
                            <div>
                                <h3 className="text-lg font-semibold text-[#0F172A]">Perbarui Progres Perjalanan</h3>
                                <p className="mt-0.5 text-sm text-[#5B6B82]">
                                    {activeVoyage.voyage_code} · {selectedVessel?.vessel_name} · Status saat ini:{' '}
                                    <strong>{voyageStatusLabel(activeVoyage.voyage_status, activeVoyage.status_label)}</strong>
                                </p>
                            </div>
                            <SecondaryButton type="button" onClick={() => setVoyageModalOpen(false)}>Tutup</SecondaryButton>
                        </div>

                        {(voyageFormErrors.to || voyageFormErrors.custom_status || voyageFormErrors.standby_duration_minutes || voyageFormErrors.vessel_filling_duration_minutes || voyageFormErrors.lat || voyageFormErrors.lng || voyageFormErrors.note || voyageFormErrors.amount) && (
                            <div className="mb-3 rounded-md border border-[#1D4E9E]/25 bg-[#1D4E9E]/5 p-3 text-xs font-medium text-[#1D4E9E]">
                                {voyageFormErrors.to || voyageFormErrors.custom_status || voyageFormErrors.standby_duration_minutes || voyageFormErrors.vessel_filling_duration_minutes || voyageFormErrors.lat || voyageFormErrors.lng || voyageFormErrors.note}
                            </div>
                        )}

                        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_250px]">
                            <div className="min-w-0 space-y-4">
                                <div>
                                    <label className="text-xs font-medium text-[#5B6B82]">Pindah ke / Status Baru</label>
                                    <select
                                        value={voyageForm.to}
                                        onChange={(e) => {
                                            setVoyageForm((current) => ({ ...current, to: e.target.value }));
                                            setVoyageFormErrors({});
                                        }}
                                        className="mt-1 block w-full rounded-md border border-[#E2E8F0] bg-white p-2 text-sm shadow-sm focus:border-[#1D4E9E] focus:outline-none focus:ring-2 focus:ring-[#1D4E9E]/20"
                                    >
                                        {voyageModalChoices.map((code) => {
                                            const optionLabel =
                                                vesselStatusOptions.find((option: any) => option.code === code)?.label ??
                                                voyageStatusLabel(code);
                                            return (
                                                <option key={code} value={code}>
                                                    {code === activeVoyage.voyage_status
                                                        ? `${optionLabel} (Update laporan / titik perjalanan)`
                                                        : optionLabel}
                                                </option>
                                            );
                                        })}
                                        <option value="__custom__">Lainnya/Other</option>
                                    </select>
                                </div>

                                {voyageForm.to === '__custom__' && (
                                    <div>
                                        <label className="text-xs font-medium text-[#5B6B82]">Ketik status</label>
                                        <Input
                                            value={voyageForm.custom_status}
                                            onChange={(e) => setVoyageForm((current) => ({ ...current, custom_status: e.target.value }))}
                                            placeholder="Ketik status"
                                        />
                                        <p className="mt-1 text-[11px] text-[#5B6B82]">Status baru disimpan dan muncul di dropdown status berikutnya.</p>
                                    </div>
                                )}

                                {activeBlockers.length > 0 && (
                                    <div className="rounded-md border border-[#B45309]/25 bg-[#B45309]/5 p-3 text-xs text-[#B45309]">
                                        <p className="font-semibold">Perhatian sebelum melanjutkan:</p>
                                        <ul className="mt-1 list-disc space-y-1 pl-4">
                                            {activeBlockers.map((blocker, index) => (
                                                <li key={index}>{blocker}</li>
                                            ))}
                                        </ul>
                                    </div>
                                )}

                                {voyageModalNeedsVesselFilling && (
                                    <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                                        <p className="mb-0.5 text-xs font-semibold uppercase tracking-wide text-[#5B6B82]">Pengisian Vessel</p>
                                        <p className="mb-2 text-[11px] text-[#5B6B82]">Waktu mulai pengisian tercatat otomatis saat progres disimpan.</p>
                                        <div className="max-w-xs">
                                            <label className="mb-1.5 block text-xs font-medium text-[#5B6B82]">Durasi Pengisian Vessel (menit) *</label>
                                            <Input
                                                type="number"
                                                min="1"
                                                value={voyageForm.vessel_filling_duration_minutes}
                                                onChange={(e) => setVoyageForm((current) => ({ ...current, vessel_filling_duration_minutes: e.target.value }))}
                                                placeholder="mis. 90"
                                            />
                                            {voyageFormErrors.vessel_filling_duration_minutes && (
                                                <p className="mt-1 text-[11px] font-medium text-[#C0262D]">{voyageFormErrors.vessel_filling_duration_minutes}</p>
                                            )}
                                        </div>
                                    </div>
                                )}

                                {voyageModalNeedsStandby && (
                                    <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                                        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-[#5B6B82]">Standby di Area Pengisian BBM</p>
                                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                                            <div>
                                                <label className="text-xs font-medium text-[#5B6B82]">Durasi Standby (menit) *</label>
                                                <Input
                                                    type="number"
                                                    min="1"
                                                    value={voyageForm.standby_duration_minutes}
                                                    onChange={(e) => setVoyageForm((current) => ({ ...current, standby_duration_minutes: e.target.value }))}
                                                    placeholder="mis. 60"
                                                />
                                            </div>
                                            <div>
                                                <label className="text-xs font-medium text-[#5B6B82]">Latitude *</label>
                                                <Input
                                                    type="number"
                                                    step="0.000001"
                                                    value={voyageForm.lat}
                                                    onChange={(e) => setVoyageForm((current) => ({ ...current, lat: e.target.value }))}
                                                />
                                            </div>
                                            <div>
                                                <label className="text-xs font-medium text-[#5B6B82]">Longitude *</label>
                                                <Input
                                                    type="number"
                                                    step="0.000001"
                                                    value={voyageForm.lng}
                                                    onChange={(e) => setVoyageForm((current) => ({ ...current, lng: e.target.value }))}
                                                />
                                            </div>
                                        </div>
                                        <div className="mt-3">
                                            <p className="mb-1.5 text-xs font-medium text-[#5B6B82]">Peta Titik Lokasi</p>
                                            <OperationsMapCanvas
                                                mode="picker"
                                                position={voyageFormPosition}
                                                showSeamarksToggle
                                                onChange={(lat, lng) => {
                                                    setVoyageForm((current) => ({
                                                        ...current,
                                                        lat: String(lat),
                                                        lng: String(lng),
                                                    }));
                                                    setVoyageFormErrors((current) => ({
                                                        ...current,
                                                        lat: '',
                                                        lng: '',
                                                    }));
                                                }}
                                                className="h-[240px]"
                                            />
                                        </div>
                                        <p className="mt-2 text-[11px] text-[#5B6B82]">Titik lokasi kapal diperbarui otomatis saat disimpan.</p>
                                    </div>
                                )}

                                {voyageModalAllowsReporting && !voyageModalNeedsStandby && (
                                    <div className="rounded-xl border border-[#E2E8F0] p-3">
                                        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-[#5B6B82]">Reporting Perjalanan / Perbarui Titik Lokasi (opsional)</p>
                                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                            <div>
                                                <label className="text-xs font-medium text-[#5B6B82]">Latitude</label>
                                                <Input
                                                    type="number"
                                                    step="0.000001"
                                                    value={voyageForm.lat}
                                                    onChange={(e) => setVoyageForm((current) => ({ ...current, lat: e.target.value }))}
                                                />
                                            </div>
                                            <div>
                                                <label className="text-xs font-medium text-[#5B6B82]">Longitude</label>
                                                <Input
                                                    type="number"
                                                    step="0.000001"
                                                    value={voyageForm.lng}
                                                    onChange={(e) => setVoyageForm((current) => ({ ...current, lng: e.target.value }))}
                                                />
                                            </div>
                                        </div>
                                        <div className="mt-3">
                                            <p className="mb-1.5 text-xs font-medium text-[#5B6B82]">Peta Titik Lokasi</p>
                                            <OperationsMapCanvas
                                                mode="picker"
                                                position={voyageFormPosition}
                                                showSeamarksToggle
                                                onChange={(lat, lng) => {
                                                    setVoyageForm((current) => ({
                                                        ...current,
                                                        lat: String(lat),
                                                        lng: String(lng),
                                                    }));
                                                    setVoyageFormErrors((current) => ({
                                                        ...current,
                                                        lat: '',
                                                        lng: '',
                                                    }));
                                                }}
                                                className="h-[240px]"
                                            />
                                        </div>
                                    </div>
                                )}

                                <div>
                                    <label className="text-xs font-medium text-[#5B6B82]">
                                        {voyageModalAllowsReporting ? 'Laporan Perjalanan / Catatan' : 'Catatan'}
                                    </label>
                                    <Input.TextArea
                                        rows={3}
                                        value={voyageForm.note}
                                        onChange={(e) => setVoyageForm((current) => ({ ...current, note: e.target.value }))}
                                        placeholder={voyageModalAllowsReporting ? 'mis. cuaca, posisi terkini, kendala perjalanan...' : 'Catatan opsional...'}
                                    />
                                </div>

                                <VoyagePreparationChecklist
                                    items={activePreparationChecklist as any}
                                    values={{
                                        standby_duration_minutes: voyageForm.standby_duration_minutes,
                                        lat: voyageForm.lat,
                                        lng: voyageForm.lng,
                                        note: voyageForm.note,
                                        custom_status: voyageForm.custom_status,
                                    }}
                                />
                            </div>

                            <div className="min-w-0 lg:relative">
                                <div className="flex flex-col rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 lg:absolute lg:inset-0">
                                    <p className="mb-2 shrink-0 text-xs font-semibold uppercase tracking-wide text-[#5B6B82]">Progress Perjalanan</p>
                                    <div className="min-h-0 flex-1 overflow-y-auto pr-1 [scrollbar-width:thin]">
                                        <VoyageProgressSteps
                                            statusOptions={vesselStatusOptions}
                                            currentStatus={String(activeVoyage.voyage_status)}
                                        />
                                    </div>
                                </div>
                            </div>
                        </div>

                        <div className="mt-5 flex justify-end gap-3">
                            <SecondaryButton type="button" onClick={() => setVoyageModalOpen(false)}>Batal</SecondaryButton>
                            <PrimaryButton type="submit" disabled={voyageSaving}>
                                {voyageSaving ? 'Menyimpan...' : 'Simpan Progres'}
                            </PrimaryButton>
                        </div>
                    </form>
                )}
            </Modal>
<Modal
                show={!!entryModal}
                onClose={() => setEntryModal(null)}
                maxWidth={entryModal === 'condition' ? '3xl' : '4xl'}
                stacked
                eyebrow="Catat Operasional"
                title={
                    entryModal === 'condition'
                        ? 'Pemeriksaan Kondisi'
                        : entryModal === 'service'
                          ? 'Catat Servis'
                          : 'Catat Monitoring BBM'
                }
                description={selectedVessel ? selectedVessel.vessel_name : undefined}
                footer={
                    <div className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end">
                        <SecondaryButton type="button" onClick={() => setEntryModal(null)}>Batal</SecondaryButton>
                        <PrimaryButton
                            type="button"
                            onClick={submitEntryForm}
                            disabled={entryModal === 'fuel' && Object.values(fuelErrors).some(Boolean)}
                        >
                            {entryModal === 'condition'
                                ? 'Simpan Pemeriksaan'
                                : entryModal === 'service'
                                  ? 'Simpan Servis'
                                  : 'Simpan Trip'}
                        </PrimaryButton>
                    </div>
                }
            >
                <div className="bg-[#F8FAFC] p-5 sm:p-6">
                    <FormErrors errors={entryErrors} />
                    {entryModal === 'condition' && (
                        <form id="condition-entry-form" onSubmit={submitCondition} className="space-y-4">
                            <input type="hidden" name="vessel_id" value={selectedVessel.id} />
                            <div className="grid grid-cols-1 gap-4 md:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
                                <div className="space-y-4">
                                    <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
                                        <div className="mb-3 flex items-center gap-2.5">
                                            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0369A1]/10 text-[#0369A1]">
                                                <Activity size={15} />
                                            </span>
                                            <div>
                                                <p className="text-xs font-semibold uppercase tracking-wide text-[#5B6B82]">Data Pemeriksaan</p>
                                                <p className="text-[11px] text-[#5B6B82]">Tanggal dan skor kondisi kapal.</p>
                                            </div>
                                        </div>
                                        <div className="space-y-4">
                                            <TextInputField label="Tanggal Pemeriksaan" name="checked_at" type="date" required />
                                            <TextInputField label="Skor Kondisi (0-100)" name="score" type="number" required placeholder="mis. 85" />
                                        </div>
                                    </div>
                                    <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
                                        <label className="text-xs font-medium text-[#5B6B82]">Catatan</label>
                                        <Input.TextArea name="notes" rows={3} placeholder="Catatan kondisi kapal (opsional)..." />
                                    </div>
                                </div>
                                <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
                                    <div className="mb-3">
                                        <p className="text-xs font-semibold uppercase tracking-wide text-[#5B6B82]">Checklist Kondisi</p>
                                        <p className="text-[11px] text-[#5B6B82]">Nilai kondisi tiap bagian kapal.</p>
                                    </div>
                                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                        {['mesin', 'navigasi', 'keselamatan', 'dek', 'kamar'].map((field) => (
                                            <FormSelect
                                                key={field}
                                                label={field.charAt(0).toUpperCase() + field.slice(1)}
                                                name={field}
                                                required
                                                options={[
                                                    { value: 'baik', label: 'Baik' },
                                                    { value: 'cukup', label: 'Cukup' },
                                                    { value: 'perlu_perbaikan', label: 'Perlu Perbaikan' },
                                                ]}
                                            />
                                        ))}
                                    </div>
                                </div>
                            </div>
                        </form>
                    )}

                    {entryModal === 'service' && (
                        <form id="service-entry-form" onSubmit={submitService} className="space-y-4">
                            <input type="hidden" name="vessel_id" value={selectedVessel.id} />
                            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                                <div className="min-w-0 rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
                                    <div className="mb-3 flex items-center gap-2.5">
                                        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0B223D]/10 text-[#0B223D]">
                                            <Wrench size={15} />
                                        </span>
                                        <div>
                                            <p className="text-xs font-semibold uppercase tracking-wide text-[#5B6B82]">Detail Servis</p>
                                            <p className="text-[11px] text-[#5B6B82]">Jenis pekerjaan, jadwal, dan bengkel.</p>
                                        </div>
                                    </div>
                                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                        <FormSelect
                                            label="Jenis"
                                            name="type"
                                            required
                                            options={[
                                                { value: 'rutin', label: 'Rutin' },
                                                { value: 'urgent', label: 'Urgent' },
                                                { value: 'drydock', label: 'Drydock' },
                                                { value: 'pemeriksaan', label: 'Pemeriksaan' },
                                            ]}
                                        />
                                        <FormSelect
                                            label="Status"
                                            name="status"
                                            required
                                            options={[
                                                { value: 'rencana', label: 'Rencana' },
                                                { value: 'proses', label: 'Proses' },
                                                { value: 'selesai', label: 'Selesai (stok dipotong)' },
                                            ]}
                                        />
                                        <div className="sm:col-span-2">
                                            <TextInputField label="Judul Pekerjaan" name="title" required placeholder="mis. Ganti impeller pompa pendingin" />
                                        </div>
                                        <TextInputField label="Bengkel" name="workshop" placeholder="mis. Bengkel Mitra Samarinda" />
                                        <div className="min-w-0">
                                            <label className="block text-xs font-medium text-[#5B6B82]">Biaya (Rp)</label>
                                            <div className="min-w-0 overflow-hidden rounded-md">
                                                <NumericInput
                                                    decimalPlaces={2}
                                                    value={serviceCost}
                                                    onChange={(event) => setServiceCost(event.target.value)}
                                                    placeholder="0"
                                                    className="block w-full max-w-full min-w-0"
                                                    style={{ width: '100%', maxWidth: '100%' }}
                                                />
                                            </div>
                                        </div>
                                        <TextInputField label="Mulai" name="start_date" type="date" required />
                                        <TextInputField label="Selesai" name="end_date" type="date" />
                                    </div>
                                </div>

                                <div className="space-y-4">
                                    <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
                                        <div className="mb-3 flex items-start justify-between gap-2">
                                            <div>
                                                <p className="text-xs font-semibold uppercase tracking-wide text-[#5B6B82]">Sparepart Dipakai</p>
                                                <p className="text-[11px] text-[#5B6B82]">Stok kantor dipotong otomatis bila status servis selesai.</p>
                                            </div>
                                            <span className="rounded-full bg-[#F3F6FA] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#5B6B82]">
                                                {serviceItems.length} item
                                            </span>
                                        </div>
                                        <div className="space-y-2">
                                            {serviceItems.length === 0 && (
                                                <p className="rounded-xl border border-dashed border-[#E2E8F0] bg-[#F8FAFC] px-3 py-3 text-center text-xs text-[#5B6B82]">
                                                    Belum ada sparepart ditambahkan.
                                                </p>
                                            )}
                                            {serviceItems.map((row, index) => (
                                                <div key={index} className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                                                    <SearchableSelect
                                                        value={row.item_id}
                                                        options={[
                                                            { value: '', label: 'Pilih item' },
                                                            ...historyItems.map((item) => ({
                                                                value: String(item.id),
                                                                label: `${item.sku} • ${item.name} (kantor: ${formatNumber(item.stok_kantor, 0)})`,
                                                            })),
                                                        ]}
                                                        onChange={(value) => setServiceItems((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, item_id: value } : item))}
                                                    />
                                                    <div className="mt-2 flex items-center gap-2">
                                                        <NumericInput
                                                            decimalPlaces={2}
                                                            min={0}
                                                            placeholder="Qty"
                                                            value={row.qty}
                                                            onChange={(event) => setServiceItems((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, qty: event.target.value } : item))}
                                                            className="w-28 shrink-0"
                                                        />
                                                        <Button
                                                            size="small"
                                                            danger
                                                            onClick={() => setServiceItems((current) => current.filter((_, itemIndex) => itemIndex !== index))}
                                                        >
                                                            Hapus
                                                        </Button>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => setServiceItems((current) => [...current, { item_id: '', qty: '' }])}
                                            className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-[#1D4E9E] hover:underline"
                                        >
                                            <Plus size={13} /> Tambah item
                                        </button>
                                    </div>
                                    <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
                                        <label className="text-xs font-medium text-[#5B6B82]">Catatan</label>
                                        <Input.TextArea name="notes" rows={3} placeholder="Catatan servis (opsional)..." />
                                    </div>
                                </div>
                            </div>
                        </form>
                    )}

                    {entryModal === 'fuel' && (
                        <form id="fuel-entry-form" onSubmit={submitFuel} className="space-y-4">
                            <input type="hidden" name="vessel_id" value={selectedVessel.id} />
                            <input type="hidden" name="cost" value={totalFuelCost.toFixed(2)} />

                            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                                <div className={`rounded-2xl border p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] ${activeFuelVoyage ? 'border-[#0B223D]/25 bg-[#0B223D]/[0.03]' : 'border-[#E2E8F0] bg-white'}`}>
                                    <div className="mb-3 flex items-center gap-2.5">
                                        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0B223D]/10 text-[#0B223D]">
                                            <Link2 size={15} />
                                        </span>
                                        <div>
                                            <p className="text-xs font-semibold uppercase tracking-wide text-[#5B6B82]">Perjalanan Terkait</p>
                                            <p className="text-[11px] text-[#5B6B82]">Sinkron dengan Voyage Management.</p>
                                        </div>
                                    </div>
                                    <label className="text-xs font-medium text-[#5B6B82]">Voyage</label>
                                    <SearchableSelect
                                        name="voyage_id"
                                        value={bbmVoyageId}
                                        onChange={handleFuelVoyageChange}
                                        placeholder="Cari perjalanan..."
                                        options={[
                                            { value: '', label: '- Tidak ditautkan ke voyage -' },
                                            ...historyVoyages.map((voyage) => ({
                                                value: String(voyage.id),
                                                label: `${voyage.voyage_code} • ${voyage.status_label ?? voyage.voyage_status ?? '-'}${voyage.route ? ` • ${voyage.route}` : ''}`,
                                            })),
                                        ]}
                                    />
                                    {fuelErrors.voyage_id && (
                                        <p className="mt-1 text-xs font-medium text-[#C0262D]">{fuelErrors.voyage_id}</p>
                                    )}
                                    {activeFuelVoyage ? (
                                        <div className="mt-3 space-y-1.5 rounded-xl border border-[#0B223D]/15 bg-white p-3 text-[11px] text-[#5B6B82]">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <span className="font-semibold text-[#0F172A]">{activeFuelVoyage.voyage_code}</span>
                                                <Badge tone={voyageTone(activeFuelVoyage.voyage_status)}>
                                                    {activeFuelVoyage.status_label ?? voyageStatusLabel(activeFuelVoyage.voyage_status)}
                                                </Badge>
                                            </div>
                                            <p>
                                                Rute: {activeFuelVoyage.route || `${activeFuelVoyage.origin ?? '-'} -> ${activeFuelVoyage.destination ?? '-'}`}
                                                {activeFuelVoyage.cargo_type ? ` • Muatan: ${activeFuelVoyage.cargo_type}` : ''}
                                            </p>
                                            <p>Log BBM ini akan tercatat di Voyage Management dan timeline perjalanan.</p>
                                        </div>
                                    ) : activeVoyage?.id ? (
                                        <div className="mt-3 flex items-start gap-2 rounded-xl border border-[#B45309]/25 bg-[#B45309]/5 p-3 text-[11px] leading-relaxed text-[#B45309]">
                                            <Info size={13} className="mt-0.5 shrink-0" />
                                            <span>
                                                Voyage aktif <strong>{activeVoyage.voyage_code}</strong> tersedia. Pilih voyage agar log ini tertaut dan tersinkron.
                                            </span>
                                        </div>
                                    ) : (
                                        <p className="mt-3 text-[11px] text-[#5B6B82]">
                                            Belum ada voyage aktif untuk kapal ini. Log tetap tersimpan sebagai monitoring BBM kapal.
                                        </p>
                                    )}
                                </div>

                                <div className={`rounded-2xl border p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] ${bbmBaselineLph > 0 ? 'border-[#E2E8F0] bg-white' : 'border-[#B45309]/25 bg-[#B45309]/5'}`}>
                                    <div className="mb-3 flex items-center gap-2.5">
                                        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#1D4E9E]/10 text-[#1D4E9E]">
                                            <Fuel size={15} />
                                        </span>
                                        <div>
                                            <p className="text-xs font-semibold uppercase tracking-wide text-[#5B6B82]">Baseline BBM Kapal</p>
                                            <p className="text-[11px] text-[#5B6B82]">Acuan analisis konsumsi dari Fleet Management.</p>
                                        </div>
                                    </div>
                                    <p className="font-mono text-xl font-semibold tabular-nums text-[#0F172A]">
                                        {bbmBaselineLph > 0 ? `${formatNumber(bbmBaselineLph, 1)} L/jam` : 'Belum ditetapkan'}
                                    </p>
                                    <p className="mt-1 text-[11px] leading-relaxed text-[#5B6B82]">
                                        {bbmBaselineLph > 0
                                            ? 'Analisis Normal (≤10%), Waspada (10–20%), Tidak Normal (>20%) dihitung terhadap baseline ini dan disimpan sebagai snapshot pada log.'
                                            : 'Tanpa baseline, konsumsi hanya dinilai Normal. Atur baseline kapal di Fleet Management agar analisis akurat.'}
                                    </p>
                                    <a
                                        href={`/armada/${selectedVessel.id}/edit`}
                                        className="mt-3 inline-flex items-center gap-1 text-[11px] font-semibold text-[#1D4E9E] hover:underline"
                                    >
                                        <Link2 size={12} /> Atur baseline di Fleet Management
                                    </a>
                                </div>
                            </div>

                            <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
                                <div className="mb-3">
                                    <p className="text-xs font-semibold uppercase tracking-wide text-[#5B6B82]">Data Trip & Konsumsi BBM</p>
                                    <p className="text-[11px] text-[#5B6B82]">Rute dan jenis muatan terisi otomatis saat voyage dipilih.</p>
                                </div>
                                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                                    <TextInputField label="Tanggal" name="trip_date" type="date" required value={tripDate} onChange={(value) => updateFuelField('trip_date', value, setTripDate)} error={fuelErrors.trip_date} />
                                    <div className="sm:col-span-2 xl:col-span-2">
                                        <TextInputField label="Rute" name="route" value={tripRoute} onChange={(value) => updateFuelField('route', value, setTripRoute)} error={fuelErrors.route} placeholder="mis. Samarinda -> Bontang" />
                                    </div>
                                    <TextInputField label="Jenis Muatan" name="cargo_type" value={cargoType} onChange={setCargoType} placeholder="mis. batu_bara" />
                                    <TextInputField label="Durasi (jam) *" name="duration_hours" type="number" step="0.01" value={duration} onChange={(value) => updateFuelField('duration_hours', value, setDuration)} error={fuelErrors.duration_hours} />
                                    <TextInputField label="Jarak (mil)" name="distance_nm" type="number" step="0.01" />
                                    <div>
                                        <label className="text-xs font-medium text-[#5B6B82]">Liter *</label>
                                        <NumericInput name="liters" decimalPlaces={2} value={liters} onChange={(event) => updateFuelField('liters', event.target.value, setLiters)} placeholder="0" />
                                        {fuelErrors.liters && <p className="mt-1 text-xs font-medium text-[#C0262D]">{fuelErrors.liters}</p>}
                                    </div>
                                    <div>
                                        <label className="text-xs font-medium text-[#5B6B82]">Harga per Liter (Rp) *</label>
                                        <NumericInput name="price_per_liter" decimalPlaces={2} value={pricePerLiter} onChange={(event) => updateFuelField('price_per_liter', event.target.value, setPricePerLiter)} placeholder="0" />
                                        {fuelErrors.price_per_liter && <p className="mt-1 text-xs font-medium text-[#C0262D]">{fuelErrors.price_per_liter}</p>}
                                    </div>
                                    <div className="rounded-xl border border-[#1D4E9E]/15 bg-[#EEF4FC]/60 px-3 py-2.5">
                                        <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#5B6B82]">Total Biaya BBM</p>
                                        <p className="mt-0.5 font-mono text-base font-semibold tabular-nums text-[#0F172A]">
                                            {formatRupiah(totalFuelCost)}
                                        </p>
                                    </div>
                                    <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 sm:col-span-2 xl:col-span-2">
                                        {liveAnalysis ? (
                                            <div className="flex flex-wrap items-center justify-between gap-3">
                                                <div>
                                                    <p className="text-xs font-semibold text-[#0F172A]">
                                                        Analisis Konsumsi: <Badge tone={FUEL_TONES[liveAnalysis.status] ?? 'neutral'}>{FUEL_TEXT[liveAnalysis.status] ?? liveAnalysis.status}</Badge>
                                                        <span className="ml-1 font-mono text-[11px] font-semibold text-[#5B6B82]">
                                                            ({liveAnalysis.diff > 0 ? '+' : ''}{formatNumber(liveAnalysis.diff, 1)}%)
                                                        </span>
                                                    </p>
                                                    <p className="mt-1 text-[11px] text-[#5B6B82]">
                                                        {formatNumber(liveAnalysis.lph, 1)} L/jam
                                                        {liveAnalysis.baseline
                                                            ? ` vs baseline ${formatNumber(liveAnalysis.baseline, 1)} L/jam`
                                                            : ' • baseline kapal belum ditetapkan di Fleet Management'}
                                                    </p>
                                                </div>
                                                <div className="text-right">
                                                    <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#5B6B82]">Estimasi L/jam</p>
                                                    <p className="font-mono text-base font-semibold tabular-nums text-[#0F172A]">{formatNumber(liveAnalysis.lph, 2)}</p>
                                                </div>
                                            </div>
                                        ) : (
                                            <p className="flex items-center gap-1.5 text-[11px] text-[#5B6B82]">
                                                <Info size={12} /> Isi liter dan durasi untuk melihat analisis konsumsi terhadap baseline kapal.
                                            </p>
                                        )}
                                    </div>
                                    <TextInputField label="Kecepatan (knot)" name="speed_knots" type="number" step="0.1" />
                                    <TextInputField label="Keterlambatan (jam)" name="delay_hours" type="number" step="0.1" />
                                    <TextInputField label="Kondisi Cuaca" name="weather_condition" placeholder="mis. cerah, gelombang tenang" />
                                    <div className="sm:col-span-2 xl:col-span-3">
                                        <label className="text-xs font-medium text-[#5B6B82]">Catatan penjelasan (wajib bila Tidak Normal)</label>
                                        <Input.TextArea
                                            name="explanation"
                                            rows={2}
                                            value={explanation}
                                            onChange={(event) => updateFuelField('explanation', event.target.value, setExplanation)}
                                            placeholder="Jelaskan penyebab konsumsi di luar kebiasaan bila diperlukan..."
                                            status={fuelErrors.explanation ? 'error' : undefined}
                                        />
                                        {fuelErrors.explanation && <p className="mt-1 text-xs font-medium text-[#C0262D]">{fuelErrors.explanation}</p>}
                                    </div>
                                </div>
                            </div>
                        </form>
                    )}
                </div>
            </Modal>
                                </div>
                            </div>
                        )}
                    </Modal>
                </div>
            )}

            {tab === 'checklist' && (
                <div className="space-y-3">
                    {(checklistVoyages ?? []).length === 0 ? (
                        <EmptyState
                            icon={ClipboardCheck}
                            title="Tidak ada perjalanan dalam pemeriksaan"
                            description="Perjalanan tahap persiapan dokumen / review internal tampil di sini."
                        />
                    ) : (
                        (checklistVoyages ?? []).map((v) => {
                            const pct =
                                v.wajib_total > 0 ? (v.wajib_terpenuhi / v.wajib_total) * 100 : 100;
                            return (
                                <div
                                    key={v.id}
                                    className="flex flex-wrap items-center gap-4 rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-sm"
                                >
                                    <div className="min-w-0 flex-1">
                                        <p className="font-semibold text-[#0F172A]">
                                            {v.voyage_code} · {v.vessel_name}
                                        </p>
                                        <p className="text-xs text-[#5B6B82]">
                                            Jadwal {formatDateTime(v.planned_departure)} ·{' '}
                                            {v.kondisional} item kondisional
                                        </p>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <Progress
                                            percent={Math.round(pct)}
                                            size="small"
                                            strokeColor={pct >= 100 ? '#15803D' : pct >= 60 ? '#B45309' : '#1D4E9E'}
                                            style={{ width: 112 }}
                                            format={() => null}
                                        />
                                        <span className="text-sm font-semibold tabular-nums text-[#0F172A]">
                                            {v.wajib_terpenuhi}/{v.wajib_total}
                                        </span>
                                    </div>
                                    <a
                                        href={`/perjalanan/${v.id}`}
                                        className="btn btn-secondary btn-sm"
                                    >
                                        Buka checklist →
                                    </a>
                                </div>
                            );
                        })
                    )}
                </div>
            )}

            {tab === 'logs' && (
                <Card title="Log Keberangkatan, Kedatangan & Kejadian">
                    {(voyageEvents ?? []).length === 0 ? (
                        <EmptyState icon={Ship} title="Belum ada log" />
                    ) : (
                        <Timeline
                            items={(voyageEvents ?? []).map((e) => ({
                                color: '#1D4E9E',
                                children: (
                                    <div key={e.id}>
                                        <p className="text-sm font-semibold text-[#0F172A]">
                                            {e.voyage_code} · {e.vessel_name}
                                        </p>
                                        <p className="text-sm text-[#5B6B82]">{e.description}</p>
                                        <p className="text-xs text-[#5B6B82]">
                                            {formatDateTime(e.occurred_at)} · {e.user_name ?? 'Sistem'}
                                        </p>
                                    </div>
                                ),
                            }))}
                        />
                    )}
                </Card>
            )}

            {/* Modal Edit Kondisi */}
            {editCondition && (
                <Modal show={!!editCondition} onClose={() => setEditCondition(null)} maxWidth="md" stacked>
                    <form
                        className="space-y-3 p-6"
                        onSubmit={(e) => {
                            e.preventDefault();
                            router.put(
                                `/operasional/kondisi/${editCondition.id}`,
                                {
                                    vessel_id: editCondition.vessel_id,
                                    checked_at: editCondition.checked_at,
                                    score: editCondition.score,
                                    mesin: editCondition.checklist?.mesin ?? 'baik',
                                    navigasi: editCondition.checklist?.navigasi ?? 'baik',
                                    keselamatan: editCondition.checklist?.keselamatan ?? 'baik',
                                    dek: editCondition.checklist?.dek ?? 'baik',
                                    kamar: editCondition.checklist?.kamar ?? 'baik',
                                    notes: editCondition.notes ?? '',
                                },
                                { preserveScroll: true, onSuccess: () => { setEditCondition(null); setHistoryRefresh((current) => current + 1); } },
                            );
                        }}
                    >
                        <h2 className="text-lg font-semibold text-[#0F172A]">Edit Pemeriksaan Kondisi</h2>
                        <Row gutter={12}>
                            <Col xs={12}>
                                <label className="text-xs font-medium text-[#5B6B82]">Tanggal</label>
                                <Input
                                    type="date"
                                    value={editCondition.checked_at}
                                    onChange={(e) => setEditCondition({ ...editCondition, checked_at: e.target.value })}
                                />
                            </Col>
                            {['mesin', 'navigasi', 'keselamatan', 'dek', 'kamar'].map((k) => (
                                <Col xs={12} key={k}>
                                    <label className="text-xs font-medium capitalize text-[#5B6B82]">{k}</label>
                                    <SearchableSelect
                                        value={editCondition.checklist?.[k] ?? 'baik'}
                                        options={[
                                            { value: 'baik', label: 'Baik' },
                                            { value: 'cukup', label: 'Cukup' },
                                            { value: 'perlu_perbaikan', label: 'Perlu Perbaikan' },
                                        ]}
                                        onChange={(value) => setEditCondition({
                                            ...editCondition,
                                            checklist: { ...editCondition.checklist, [k]: value },
                                        })}
                                    />
                                </Col>
                            ))}
                            <Col xs={12}>
                                <label className="text-xs font-medium text-[#5B6B82]">Skor (0–100)</label>
                                <NumericInput
                                    decimalPlaces={0}
                                    value={editCondition.score}
                                    onChange={(e) => setEditCondition({ ...editCondition, score: Number(e.target.value) })}
                                />
                            </Col>
                            <Col xs={24}>
                                <label className="text-xs font-medium text-[#5B6B82]">Catatan</label>
                                <Input.TextArea
                                    value={editCondition.notes ?? ''}
                                    onChange={(e) => setEditCondition({ ...editCondition, notes: e.target.value })}
                                    rows={2}
                                />
                            </Col>
                        </Row>
                        <div className="mt-4 flex justify-end gap-3">
                            <SecondaryButton onClick={() => setEditCondition(null)}>Batal</SecondaryButton>
                            <PrimaryButton htmlType="submit">Simpan</PrimaryButton>
                        </div>
                    </form>
                </Modal>
            )}

            {/* Modal Edit Servis */}
            {editService && (
                <Modal show={!!editService} onClose={() => setEditService(null)} maxWidth="lg" stacked>
                    <form
                        className="space-y-3 p-6"
                        onSubmit={(e) => {
                            e.preventDefault();
                            router.put(
                                `/operasional/servis/${editService.id}`,
                                {
                                    vessel_id: editService.vessel_id,
                                    type: editService.type,
                                    title: editService.title,
                                    start_date: editService.start_date,
                                    end_date: editService.end_date || null,
                                    workshop: editService.workshop ?? '',
                                    cost: editService.cost ?? 0,
                                    status: editService.status,
                                    notes: editService.notes ?? '',
                                    items: (editService.items ?? []).map((i: any) => ({ item_id: i.item_id, qty: i.qty })),
                                },
                                { preserveScroll: true, onSuccess: () => { setEditService(null); setHistoryRefresh((current) => current + 1); } },
                            );
                        }}
                    >
                        <h2 className="text-lg font-semibold text-[#0F172A]">Edit Catatan Servis</h2>
                        <p className="text-xs text-[#5B6B82]">
                            Bila status diubah ke/atau tetap "selesai", stok sparepart dipotong ulang secara otomatis (pemotongan lama dipulihkan).
                        </p>
                        <Row gutter={[12, 12]}>
                            <Col xs={24} sm={12} md={12} className="min-w-0">
                                <label className="text-xs font-medium text-[#5B6B82]">Jenis</label>
                                <SearchableSelect
                                    value={editService.type}
                                    options={[
                                        { value: 'rutin', label: 'Rutin' },
                                        { value: 'urgent', label: 'Urgent' },
                                        { value: 'drydock', label: 'Drydock' },
                                        { value: 'pemeriksaan', label: 'Pemeriksaan' },
                                    ]}
                                    onChange={(value) => setEditService({ ...editService, type: value })}
                                />
                            </Col>
                            <Col xs={24} sm={12} md={12} className="min-w-0">
                                <label className="text-xs font-medium text-[#5B6B82]">Status</label>
                                <SearchableSelect
                                    value={editService.status}
                                    options={[
                                        { value: 'rencana', label: 'Rencana' },
                                        { value: 'proses', label: 'Proses' },
                                        { value: 'selesai', label: 'Selesai' },
                                    ]}
                                    onChange={(value) => setEditService({ ...editService, status: value })}
                                />
                            </Col>
                            <Col xs={24} className="min-w-0">
                                <label className="text-xs font-medium text-[#5B6B82]">Judul Pekerjaan</label>
                                <Input
                                    value={editService.title}
                                    onChange={(e) => setEditService({ ...editService, title: e.target.value })}
                                />
                            </Col>
                            <Col xs={24} sm={12} className="min-w-0">
                                <label className="text-xs font-medium text-[#5B6B82]">Bengkel</label>
                                <Input
                                    value={editService.workshop ?? ''}
                                    onChange={(e) => setEditService({ ...editService, workshop: e.target.value })}
                                />
                            </Col>
                            <Col xs={24} sm={12} className="min-w-0">
                                <label className="block text-xs font-medium text-[#5B6B82]">Biaya (Rp)</label>
                                <NumericInput
                                    decimalPlaces={2}
                                    value={editService.cost ?? 0}
                                    onChange={(e) => setEditService({ ...editService, cost: e.target.value })}
                                    className="block w-full max-w-full min-w-0"
                                    style={{ width: '100%', maxWidth: '100%' }}
                                />
                            </Col>
                            <Col xs={24} sm={12} className="min-w-0">
                                <label className="text-xs font-medium text-[#5B6B82]">Mulai</label>
                                <Input
                                    type="date"
                                    value={editService.start_date}
                                    onChange={(e) => setEditService({ ...editService, start_date: e.target.value })}
                                />
                            </Col>
                            <Col xs={24} sm={12} className="min-w-0">
                                <label className="text-xs font-medium text-[#5B6B82]">Selesai</label>
                                <Input
                                    type="date"
                                    value={editService.end_date ?? ''}
                                    onChange={(e) => setEditService({ ...editService, end_date: e.target.value })}
                                />
                            </Col>
                        </Row>
                        <div>
                            <label className="text-xs font-medium text-[#5B6B82]">Sparepart dipakai</label>
                            {(editService.items ?? []).map((it: any, idx: number) => (
                                <div key={idx} className="mt-2 flex items-center gap-2 text-sm">
                                    <span className="flex-1 text-[#0F172A]">{it.item_name}</span>
                                    <NumericInput
                                        decimalPlaces={2}
                                        value={it.qty}
                                        onChange={(e) => {
                                            const next = [...editService.items];
                                            next[idx] = { ...it, qty: e.target.value };
                                            setEditService({ ...editService, items: next });
                                        }}
                                        className="w-24"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setEditService({ ...editService, items: editService.items.filter((_: any, i: number) => i !== idx) })}
                                        className="btn btn-secondary btn-sm"
                                    >
                                        Hapus
                                    </button>
                                </div>
                            ))}
                            <button
                                type="button"
                                onClick={() =>
                                    setEditService({
                                        ...editService,
                                        items: [...(editService.items ?? []), { item_id: historyItems[0]?.id, item_name: historyItems[0]?.name, qty: 1 }],
                                    })
                                }
                                className="mt-2 text-xs font-medium text-[#1D4E9E] hover:underline"
                            >
                                + Tambah item dari inventory
                            </button>
                        </div>
                        <div className="mt-4 flex justify-end gap-3">
                            <SecondaryButton onClick={() => setEditService(null)}>Batal</SecondaryButton>
                            <PrimaryButton htmlType="submit">Simpan</PrimaryButton>
                        </div>
                    </form>
                </Modal>
            )}

            {/* Modal Edit BBM */}
            {editFuel && (
                <Modal
                    show={!!editFuel}
                    onClose={() => setEditFuel(null)}
                    maxWidth="2xl"
                    stacked
                    eyebrow="Monitoring BBM"
                    title="Edit Log BBM"
                    description="Analisis Normal/Waspada/Tidak Normal dihitung ulang terhadap baseline kapal saat disimpan."
                >
                    {editFuel && (
                        <form
                            className="space-y-4 bg-[#F8FAFC] p-5 sm:p-6"
                            onSubmit={(e) => {
                                e.preventDefault();
                                router.put(
                                    `/operasional/bbm/${editFuel.id}`,
                                    {
                                        vessel_id: editFuel.vessel_id,
                                        voyage_id: editFuel.voyage_id || '',
                                        trip_date: editFuel.trip_date,
                                        route: editFuel.route,
                                        cargo_type: editFuel.cargo_type ?? '',
                                        duration_hours: editFuel.duration_hours,
                                        distance_nm: editFuel.distance_nm ?? '',
                                        liters: editFuel.liters,
                                        cost: editFuel.cost ?? 0,
                                        weather_condition: editFuel.weather_condition ?? '',
                                        speed_knots: editFuel.speed_knots ?? '',
                                        delay_hours: editFuel.delay_hours ?? '',
                                        explanation: editFuel.explanation ?? '',
                                    },
                                    {
                                        preserveScroll: true,
                                        onError: (errors) => setEntryErrors(errors),
                                        onSuccess: () => { setEntryErrors({}); setEditFuel(null); setHistoryRefresh((current) => current + 1); },
                                    },
                                );
                            }}
                        >
                            <FormErrors errors={entryErrors} />
                            <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
                                <div className="mb-3 flex items-center gap-2.5">
                                    <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0B223D]/10 text-[#0B223D]">
                                        <Link2 size={15} />
                                    </span>
                                    <div>
                                        <p className="text-xs font-semibold uppercase tracking-wide text-[#5B6B82]">Perjalanan Terkait</p>
                                        <p className="text-[11px] text-[#5B6B82]">Perubahan voyage ikut tersinkron ke Voyage Management.</p>
                                    </div>
                                </div>
                                <SearchableSelect
                                    value={String(editFuel.voyage_id ?? '')}
                                    onChange={(value) => {
                                        const voyage = historyVoyages.find((item) => String(item.id) === value);
                                        setEditFuel({
                                            ...editFuel,
                                            voyage_id: value,
                                            route: voyage
                                                ? voyage.route || `${voyage.origin ?? ''} -> ${voyage.destination ?? ''}`
                                                : editFuel.route,
                                            cargo_type: voyage ? voyage.cargo_type ?? '' : editFuel.cargo_type,
                                        });
                                    }}
                                    placeholder="Cari perjalanan..."
                                    options={[
                                        { value: '', label: '- Tidak ditautkan ke voyage -' },
                                        ...historyVoyages.map((voyage) => ({
                                            value: String(voyage.id),
                                            label: `${voyage.voyage_code} • ${voyage.status_label ?? voyage.voyage_status ?? '-'}${voyage.route ? ` • ${voyage.route}` : ''}`,
                                        })),
                                    ]}
                                />
                                <p className="mt-2 text-[11px] text-[#5B6B82]">
                                    Baseline tersimpan pada log: {editFuel.baseline_lph ? `${formatNumber(editFuel.baseline_lph, 1)} L/jam` : '-'} • Baseline kapal saat ini:{' '}
                                    {bbmBaselineLph > 0 ? `${formatNumber(bbmBaselineLph, 1)} L/jam` : 'belum diatur'}
                                </p>
                            </div>

                            <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
                                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                                    <div>
                                        <label className="text-xs font-medium text-[#5B6B82]">Tanggal</label>
                                        <Input type="date" value={editFuel.trip_date} onChange={(e) => setEditFuel({ ...editFuel, trip_date: e.target.value })} />
                                    </div>
                                    <div className="lg:col-span-2">
                                        <label className="text-xs font-medium text-[#5B6B82]">Rute</label>
                                        <Input value={editFuel.route} onChange={(e) => setEditFuel({ ...editFuel, route: e.target.value })} />
                                    </div>
                                    <div>
                                        <label className="text-xs font-medium text-[#5B6B82]">Jenis Muatan</label>
                                        <Input value={editFuel.cargo_type ?? ''} onChange={(e) => setEditFuel({ ...editFuel, cargo_type: e.target.value })} />
                                    </div>
                                    <div>
                                        <label className="text-xs font-medium text-[#5B6B82]">Durasi (jam)</label>
                                        <NumericInput decimalPlaces={2} value={editFuel.duration_hours} onChange={(e) => setEditFuel({ ...editFuel, duration_hours: e.target.value })} />
                                    </div>
                                    <div>
                                        <label className="text-xs font-medium text-[#5B6B82]">Jarak (mil)</label>
                                        <NumericInput decimalPlaces={2} value={editFuel.distance_nm ?? ''} onChange={(e) => setEditFuel({ ...editFuel, distance_nm: e.target.value })} />
                                    </div>
                                    <div>
                                        <label className="text-xs font-medium text-[#5B6B82]">Liter</label>
                                        <NumericInput
                                            decimalPlaces={2}
                                            value={editFuel.liters}
                                            onChange={(e) => {
                                                const litersValue = Number(e.target.value) || 0;
                                                const priceValue = Number(editFuel.price_per_liter) || 0;
                                                setEditFuel({
                                                    ...editFuel,
                                                    liters: e.target.value,
                                                    cost: Number((litersValue * priceValue).toFixed(2)),
                                                });
                                            }}
                                        />
                                    </div>
                                    <div>
                                        <label className="text-xs font-medium text-[#5B6B82]">Harga per Liter (Rp)</label>
                                        <NumericInput
                                            decimalPlaces={6}
                                            value={editFuel.price_per_liter ?? ''}
                                            onChange={(e) => {
                                                const priceValue = Number(e.target.value) || 0;
                                                const litersValue = Number(editFuel.liters) || 0;
                                                setEditFuel({
                                                    ...editFuel,
                                                    price_per_liter: e.target.value,
                                                    cost: Number((priceValue * litersValue).toFixed(2)),
                                                });
                                            }}
                                        />
                                    </div>
                                    <div className="rounded-xl border border-[#1D4E9E]/15 bg-[#EEF4FC]/60 px-3 py-2.5">
                                        <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#5B6B82]">Total Biaya BBM</p>
                                        <p className="mt-0.5 font-mono text-base font-semibold tabular-nums text-[#0F172A]">{formatRupiah(editFuel.cost ?? 0)}</p>
                                    </div>
                                    <div>
                                        <label className="text-xs font-medium text-[#5B6B82]">Kecepatan (knot)</label>
                                        <NumericInput decimalPlaces={1} value={editFuel.speed_knots ?? ''} onChange={(e) => setEditFuel({ ...editFuel, speed_knots: e.target.value })} />
                                    </div>
                                    <div>
                                        <label className="text-xs font-medium text-[#5B6B82]">Keterlambatan (jam)</label>
                                        <NumericInput decimalPlaces={1} value={editFuel.delay_hours ?? ''} onChange={(e) => setEditFuel({ ...editFuel, delay_hours: e.target.value })} />
                                    </div>
                                    <div>
                                        <label className="text-xs font-medium text-[#5B6B82]">Kondisi Cuaca</label>
                                        <Input value={editFuel.weather_condition ?? ''} onChange={(e) => setEditFuel({ ...editFuel, weather_condition: e.target.value })} />
                                    </div>
                                    <div className="sm:col-span-2 lg:col-span-3">
                                        <label className="text-xs font-medium text-[#5B6B82]">Penjelasan (wajib bila Tidak Normal)</label>
                                        <Input.TextArea value={editFuel.explanation ?? ''} onChange={(e) => setEditFuel({ ...editFuel, explanation: e.target.value })} rows={2} />
                                    </div>
                                </div>
                            </div>

                            <div className="flex flex-col-reverse gap-2 border-t border-[#E2E8F0] pt-4 sm:flex-row sm:justify-end">
                                <SecondaryButton onClick={() => setEditFuel(null)}>Batal</SecondaryButton>
                                <PrimaryButton htmlType="submit">Simpan</PrimaryButton>
                            </div>
                        </form>
                    )}
                </Modal>
            )}

            <ConfirmModal
                show={!!confirmDel}
                title="Hapus data ini?"
                message={
                    confirmDel
                        ? `Data "${confirmDel.label}" akan dihapus permanen. ${
                              confirmDel.url.includes('/servis/')
                                  ? 'Stok sparepart pada servis selesai akan dipulihkan otomatis.'
                                  : 'Tindakan tercatat di audit trail.'
                          }`
                        : ''
                }
                processing={busy}
                onClose={() => setConfirmDel(null)}
                onConfirm={() => {
                    if (! confirmDel) return;
                    setBusy(true);
                    router.delete(confirmDel.url, {
                        preserveScroll: true,
                        onSuccess: () => setHistoryRefresh((current) => current + 1),
                        onFinish: () => { setBusy(false); setConfirmDel(null); },
                    });
                }}
            />
        </AuthenticatedLayout>
    );
}
