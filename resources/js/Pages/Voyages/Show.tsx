import Badge, { type BadgeTone } from '@/Components/ui/Badge';
import Card from '@/Components/ui/Card';
import EmptyState from '@/Components/ui/EmptyState';
import Modal from '@/Components/Modal';
import NumericInput from '@/Components/NumericInput';
import PrimaryButton from '@/Components/PrimaryButton';
import SecondaryButton from '@/Components/SecondaryButton';
import ConfirmModal from '@/Components/ui/ConfirmModal';
import OperationsMapCanvas from '@/Components/OperationsMapCanvas';
import VoyagePreparationChecklist from '@/Components/VoyagePreparationChecklist';
import VoyageProgressSteps from '@/Components/VoyageProgressSteps';
import { VOYAGE_STATUS_LABELS, voyageStatusLabel } from '@/Constants/navigation';
import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { formatDate, formatDateTime, formatNumber, formatRupiah } from '@/lib/format';
import { type PageProps } from '@/types';
import { Head, Link, router, useForm } from '@inertiajs/react';
import {
    Anchor,
    ArrowLeft,
    Calendar,
    CheckCircle2,
    Download,
    FileStack,
    FileText,
    Fuel,
    GitCommitVertical,
    ListChecks,
    Loader2,
    Map as MapIcon,
    Pencil,
    Printer,
    ShieldCheck,
    Ship,
    Users,
    Wallet,
    Waves,
} from 'lucide-react';
import { FormEvent, useState } from 'react';
import {
    Button,
    Descriptions,
    Divider,
    Popconfirm,
    Progress,
    Select,
    Skeleton,
    Steps,
    Tabs,
    Timeline,
    Typography,
} from 'antd';

const { Text, Paragraph } = Typography;

const STATUS_TONES: Record<string, BadgeTone> = {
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
    completed: 'success',
    delayed: 'danger',
    cancelled: 'danger',
};
const FUEL_ANALYSIS_TONES: Record<string, BadgeTone> = {
    normal: 'success',
    waspada: 'warning',
    tidak_normal: 'danger',
};

const FUEL_ANALYSIS_LABELS: Record<string, string> = {
    normal: 'Normal',
    waspada: 'Waspada',
    tidak_normal: 'Tidak Normal',
};

const CHECK_TONES: Record<string, BadgeTone> = {
    terpenuhi: 'success',
    belum: 'danger',
    tidak_berlaku: 'neutral',
};

const GRAIN = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='0.55'/%3E%3C/svg%3E")`;
const EASE = 'cubic-bezier(0.22,1,0.36,1)';

const CHARTER_STAGES = ['si', 'spal', 'dp', 'keagenan_muat', 'dsr', 'pelunasan', 'keagenan_bongkar', 'closing'];
const CHARTER_LABELS: Record<string, string> = {
    si: 'SI Diterima', spal: 'SPAL Dibuat', dp: 'Invoice DP',
    keagenan_muat: 'Keagenan Muat', dsr: 'DSR Diterima',
    pelunasan: 'Invoice Pelunasan', keagenan_bongkar: 'Keagenan Bongkar', closing: 'Closing',
};

const WORKFLOW_ORDER: Record<string, number> = {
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
    completed: 12,
    delayed: 98,
    cancelled: 99,
};

const isBackwardTransition = (from: string, to: string): boolean => {
    if (from === 'ready_for_departure' && ['standby_bbm', 'filling_bbm'].includes(to)) return false;
    const oFrom = WORKFLOW_ORDER[from] ?? 0;
    const oTo = WORKFLOW_ORDER[to] ?? 0;
    if (oFrom > 0 && oTo > 0) {
        return oTo < oFrom;
    }
    return false;
};

const REPORTING_STATUSES = ['departed', 'in_transit', 'arrived'];

export default function VoyagesShow({
    voyage,
    relationships,
    cargo,
    checklists,
    documents,
    linkableDocuments,
    agency,
    charterInvoices,
    events,
    approvals,
    expenses,
    actions,
    fuelLogs = [],
    demurrage,
}: PageProps<{
    voyage: Record<string, any>;
    relationships: Array<Record<string, any>>;
    cargo: Array<Record<string, any>>;
    checklists: Array<Record<string, any>>;
    documents: Array<Record<string, any>>;
    linkableDocuments?: Array<Record<string, any>>;
    agency?: Array<Record<string, any>>;
    charterInvoices?: Array<Record<string, any>>;
    events: Array<Record<string, any>>;
    approvals: Array<Record<string, any>>;
    expenses: { bills: Array<Record<string, any>>; total: number };
    actions: { can_update: boolean; can_transition?: boolean; can_approve: boolean; can_confirm_external: boolean };
    fuelLogs?: Array<Record<string, any>>;
    demurrage?: Record<string, any>;
}>) {
    const [tab, setTab] = useState('overview');
    const [modal, setModal] = useState<null | 'approve' | 'external' | 'status' | 'cancel'>(null);
    const [nextStatus, setNextStatus] = useState('');
    const [busy, setBusy] = useState(false);
    const [loading] = useState(false);

    const approveForm = useForm({ decision: 'approved', comments: '' });
    const externalForm = useForm({ evidence: null as File | null, source_note: '' });
    const statusForm = useForm({
        to: '',
        note: '',
        custom_status: '',
        standby_duration_minutes: '',
        lat: '',
        lng: '',
    });
    const issueInvForm = useForm({ kind: 'dp', fp_number: '' });

    const tabs = [
        { key: 'overview', label: 'Ringkasan', icon: Anchor },
        { key: 'vessel', label: 'Kapal & Rute', icon: Ship },
        { key: 'documents', label: 'Dokumen', icon: FileStack, count: documents.length },
        { key: 'checklist', label: 'Checklist', icon: ListChecks, count: checklists.length },
        { key: 'bbm', label: 'Monitoring BBM', icon: Fuel, count: fuelLogs.length },
        { key: 'berkas', label: 'Berkas Perjalanan', icon: FileStack },
        { key: 'manifest', label: 'Manifest', icon: Users },
        { key: 'expenses', label: 'Biaya Operasional', icon: Wallet },
        { key: 'approvals', label: 'Persetujuan', icon: ShieldCheck, count: approvals.length },
        { key: 'timeline', label: 'Linimasa', icon: GitCommitVertical, count: events.length },
        { key: 'reports', label: 'Laporan', icon: Printer },
    ];

    const cargoWeight = cargo.reduce((sum, item) => sum + Number(item.weight_ton ?? 0), 0);
    const externalLabel =
        voyage.external_approval_status === 'terkonfirmasi'
            ? 'Terkonfirmasi'
            : voyage.external_approval_status === 'menunggu'
              ? 'Menunggu'
              : 'Tidak Berlaku';

    const submitApprove = (e: FormEvent) => {
        e.preventDefault();
        approveForm.post(`/perjalanan/${voyage.id}/approve`, {
            preserveScroll: true,
            onSuccess: () => setModal(null),
        });
    };

    const submitExternal = (e: FormEvent) => {
        e.preventDefault();
        router.post(
            `/perjalanan/${voyage.id}/confirm-external`,
            {
                evidence: externalForm.data.evidence,
                source_note: externalForm.data.source_note,
            },
            {
                forceFormData: true,
                preserveScroll: true,
                onSuccess: () => setModal(null),
            },
        );
    };

    const canTransition = Boolean(actions.can_transition ?? actions.can_update);
    const statusOptions = voyage.status_options ?? [];
    const selectedGuidance = voyage.transition_guidance?.[statusForm.data.to] ?? null;
    const statusBlockers: string[] = Array.isArray(selectedGuidance?.blockers) ? selectedGuidance.blockers : [];
    const isReportingStatus = REPORTING_STATUSES.includes(voyage.voyage_status);
    const nextStatusChoices = Array.from(
        new Set([
            ...(isReportingStatus ? [voyage.voyage_status] : []),
            ...(voyage.allowed_transitions ?? []),
        ]),
    );
    const targetNeedsStandby = statusForm.data.to === 'standby_bbm' || Boolean(selectedGuidance?.requires_standby);
    const targetAllowsReporting =
        isReportingStatus ||
        statusForm.data.to === voyage.voyage_status ||
        REPORTING_STATUSES.includes(statusForm.data.to) ||
        Boolean(selectedGuidance?.allows_reporting);
    const selectedPreparationChecklist: Array<Record<string, any>> = Array.isArray(
        selectedGuidance?.preparation_checklist,
    )
        ? selectedGuidance.preparation_checklist
        : statusForm.data.to === '__custom__'
          ? [{ key: 'custom_status', label: 'Ketik status baru', dynamic: 'custom_status' }]
          : [];
    const parsedStatusLat = statusForm.data.lat !== '' ? Number(statusForm.data.lat) : NaN;
    const parsedStatusLng = statusForm.data.lng !== '' ? Number(statusForm.data.lng) : NaN;
    const statusPickerPosition: [number, number] | null =
        Number.isFinite(parsedStatusLat) &&
        Number.isFinite(parsedStatusLng) &&
        parsedStatusLat >= -90 &&
        parsedStatusLat <= 90 &&
        parsedStatusLng >= -180 &&
        parsedStatusLng <= 180
            ? [parsedStatusLat, parsedStatusLng]
            : voyage.vessel_last_lat != null && voyage.vessel_last_lng != null
              ? [Number(voyage.vessel_last_lat), Number(voyage.vessel_last_lng)]
              : null;
    const statusFormError =
        statusForm.errors.to ||
        statusForm.errors.custom_status ||
        statusForm.errors.standby_duration_minutes ||
        statusForm.errors.lat ||
        statusForm.errors.lng ||
        statusForm.errors.note ||
        '';

    const openStatusModal = (target?: string) => {
        const next = target || voyage.allowed_transitions?.[0] || '';
        setNextStatus(next);
        statusForm.clearErrors();
        statusForm.setData({
            to: next,
            note: '',
            custom_status: '',
            standby_duration_minutes: '',
            lat: voyage.vessel_last_lat != null ? String(voyage.vessel_last_lat) : '',
            lng: voyage.vessel_last_lng != null ? String(voyage.vessel_last_lng) : '',
        });
        setModal('status');
    };

    const submitStatus = (e: FormEvent) => {
        e.preventDefault();
        const target = statusForm.data.to;
        const trimmedNote = (statusForm.data.note || '').trim();
        statusForm.clearErrors();
        if (!target) {
            statusForm.setError('to', 'Pilih status tujuan.');
            return;
        }
        if (target === '__custom__' && !statusForm.data.custom_status.trim()) {
            statusForm.setError('custom_status', 'Nama status kustom wajib diisi.');
            return;
        }
        if (target === '__custom__' && statusOptions.some((o: any) => o.label.toLowerCase() === statusForm.data.custom_status.trim().toLowerCase())) {
            // label sudah ada: backend akan memakai kode yang sama; tetap lanjutkan
        }
        if (target === 'standby_bbm') {
            if (!statusForm.data.standby_duration_minutes || Number(statusForm.data.standby_duration_minutes) < 1) {
                statusForm.setError('standby_duration_minutes', 'Durasi standby wajib diisi minimal 1 menit.');
                return;
            }
            if (statusForm.data.lat === '' || statusForm.data.lng === '') {
                statusForm.setError('lat', 'Titik lokasi wajib diisi saat standby di area BBM.');
                return;
            }
        }
        const guidanceBackward = Boolean(selectedGuidance?.is_backward) || (target !== '__custom__' && isBackwardTransition(voyage.voyage_status, target));
        if (target === voyage.voyage_status) {
            if (trimmedNote === '' && statusForm.data.lat === '' && statusForm.data.lng === '') {
                statusForm.setError('note', 'Isi laporan atau titik lokasi untuk update progres.');
                return;
            }
        } else if (guidanceBackward && trimmedNote === '') {
            statusForm.setError('to', 'Alasan perubahan wajib diisi jika status dimundurkan.');
            return;
        }
        statusForm.transform(() => ({
            to: target,
            note: trimmedNote,
            custom_status: statusForm.data.custom_status.trim(),
            standby_duration_minutes: statusForm.data.standby_duration_minutes,
            lat: statusForm.data.lat,
            lng: statusForm.data.lng,
        }));
        statusForm.post(`/perjalanan/${voyage.id}/status`, {
            preserveScroll: true,
            preserveState: true,
            onSuccess: () => {
                setModal(null);
                statusForm.reset('note', 'custom_status', 'standby_duration_minutes');
            },
        });
    };

    const checklistWajib = checklists.filter((c) => c.applicability === 'wajib');
    const checklistTerpenuhi = checklistWajib.filter((c) => c.completion_status === 'terpenuhi');
    const checklistPct = checklistWajib.length > 0
        ? Math.round((checklistTerpenuhi.length / checklistWajib.length) * 100)
        : 100;

    const totalFuelLiters = fuelLogs.reduce((sum, item) => sum + Number(item.liters ?? 0), 0);
    const totalFuelCost = fuelLogs.reduce((sum, item) => sum + Number(item.cost ?? 0), 0);
    const fuelAnomalyCount = fuelLogs.filter((item) => item.analysis_status === 'tidak_normal').length;
    const vesselFuelBaseline = Number(voyage.vessel_fuel_baseline_lph ?? 0) || 0;

    const charterStepIdx = voyage.charter_stage ? CHARTER_STAGES.indexOf(voyage.charter_stage) : -1;

    return (
        <AuthenticatedLayout>
            <Head title={`Perjalanan ${voyage.voyage_code}`} />
            <div id={`record-voyage-${voyage.id}`}>

                        <style>{`
                @keyframes bt-rise {
                    0% { opacity: 0; transform: translateY(16px) scale(0.995); }
                    100% { opacity: 1; transform: translateY(0) scale(1); }
                }
                @keyframes bt-pulse-dot {
                    0%, 100% { opacity: 0.55; }
                    50% { opacity: 1; }
                }
                @media (prefers-reduced-motion: reduce) {
                    .bt-anim, .bt-anim * { animation: none !important; }
                }
            `}</style>

            <section
                className="bt-anim relative mb-6 overflow-hidden rounded-2xl border border-[#E3E8F0] bg-white shadow-[0_1px_3px_rgba(17,24,39,0.04),0_8px_24px_-8px_rgba(17,24,39,0.06)]"
                style={{ animation: `bt-rise 0.55s ${EASE} both` }}
            >
                <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
                    <div className="absolute inset-0 opacity-[0.02]" style={{ backgroundImage: GRAIN }} />
                </div>

                <div className="relative flex flex-col gap-6 p-6 lg:p-7 xl:flex-row xl:items-end xl:justify-between">
                    <div className="min-w-0 max-w-3xl">
                        <Link
                            href="/perjalanan"
                            className="inline-flex items-center gap-1.5 font-mono text-[11px] font-medium uppercase tracking-[0.2em] text-[#5B6474] transition-colors hover:text-[#BA0C2F]"
                        >
                            <ArrowLeft size={13} aria-hidden="true" />
                            Register Perjalanan
                        </Link>
                        <p className="mt-3 flex items-center gap-2 font-mono text-[11px] font-medium uppercase tracking-[0.22em] text-[#5B6474]">
                            <span
                                aria-hidden="true"
                                className="bt-anim h-2 w-2 rounded-full"
                                style={{ background: '#00205B', animation: 'bt-pulse-dot 2.4s ease-in-out infinite' }}
                            />
                            Detail Perjalanan
                        </p>
                        <h1 className="mt-3 text-2xl font-semibold tracking-tight text-[#111827] sm:text-3xl">
                            {voyage.voyage_code}
                        </h1>
                        <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-[#5B6474]">
                            <span>{voyage.vessel_name}</span>
                            <span aria-hidden="true">·</span>
                            <span>{voyage.origin} → {voyage.destination}</span>
                            <span aria-hidden="true">·</span>
                            <span className="capitalize">{String(voyage.activity_type ?? '-').replace('_', ' ')}</span>
                        </p>
                        <div className="mt-3.5 flex flex-wrap items-center gap-2">
                            <Badge tone={STATUS_TONES[voyage.voyage_status] ?? 'neutral'}>
                                <span className="text-xs font-semibold">
                                    {voyageStatusLabel(voyage.voyage_status, statusOptions, voyage.status_label)}
                                </span>
                            </Badge>
                            <Badge
                                tone={
                                    voyage.external_approval_status === 'terkonfirmasi'
                                        ? 'success'
                                        : voyage.external_approval_status === 'menunggu'
                                          ? 'warning'
                                          : 'neutral'
                                }
                            >
                                Eksternal: {externalLabel}
                            </Badge>
                            {voyage.charter_stage && (
                                <Badge tone="info">
                                    Charter: {CHARTER_LABELS[voyage.charter_stage] ?? voyage.charter_stage}
                                </Badge>
                            )}
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 xl:shrink-0">
                        {actions.can_update && (
                            <Link
                                href={`/perjalanan/${voyage.id}/edit`}
                                className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#BA0C2F] px-3.5 py-2 text-sm font-semibold text-white transition hover:bg-[#8E0924]"
                            >
                                <Pencil size={16} aria-hidden="true" />
                                Edit Data
                            </Link>
                        )}
                        {canTransition && voyage.allowed_transitions.length > 0 && (
                            <Button
                                type="primary"
                                onClick={() => openStatusModal()}
                               
                            >
                                Perbarui Status Perjalanan
                            </Button>
                        )}
                        {canTransition && !['cancelled', 'completed'].includes(voyage.voyage_status) && (
                            <Button danger onClick={() => setModal('cancel')}>
                                Batalkan
                            </Button>
                        )}
                    </div>
                </div>

                <div className="relative grid grid-cols-2 gap-3 border-t border-[#E3E8F0] p-6 pt-5 sm:gap-4 lg:grid-cols-4 lg:p-7 lg:pt-6">
                    {[
                        {
                            label: 'Status Perjalanan',
                            value: voyageStatusLabel(voyage.voyage_status, statusOptions, voyage.status_label),
                            sub: `Persetujuan eksternal: ${externalLabel}`,
                        },
                        {
                            label: 'Progres Checklist',
                            value: `${checklistPct}%`,
                            sub: `${checklistTerpenuhi.length} dari ${checklistWajib.length} item wajib`,
                        },
                        {
                            label: 'Dokumen Tertaut',
                            value: formatNumber(documents.length),
                            sub: 'dalam arsip terpadu',
                        },
                        {
                            label: 'Muatan & Biaya',
                            value: cargoWeight > 0 ? `${formatNumber(cargoWeight, 2)} MT` : `${cargo.length} item`,
                            sub: `Biaya ${formatRupiah(expenses.total)}`,
                        },
                    ].map((metric) => (
                        <div key={metric.label} className="min-w-0">
                            <p className="truncate font-mono text-[10px] font-medium uppercase tracking-[0.16em] text-[#5B6474]">
                                {metric.label}
                            </p>
                            <p className="mt-1 truncate text-[22px] font-semibold leading-tight tracking-tight text-[#111827] tabular-nums">
                                {metric.value}
                            </p>
                            <p className="mt-0.5 truncate text-[11px] text-[#5B6474]">{metric.sub}</p>
                        </div>
                    ))}
                </div>
            </section>

            <div
                className="bt-anim mb-6 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-[#E3E8F0] bg-white shadow-[0_18px_40px_-30px_rgba(17,24,39,0.35)] sm:grid-cols-3 lg:grid-cols-5"
                style={{ animation: `bt-rise 0.45s ${EASE} 70ms both` }}
            >
                {[
                    { label: 'Kegiatan', value: String(voyage.activity_type ?? '-').replace('_', ' ') },
                    { label: 'Customer', value: voyage.customer_name ?? '-' },
                    { label: 'PIC', value: voyage.person_in_charge ?? '-' },
                    { label: 'No. Kontrak', value: voyage.contract_no ?? '-' },
                    {
                        label: 'Relasi Kapal',
                        value: relationships.length > 0
                            ? `${relationships[0].tugboat_name ?? '-'} ↔ ${relationships[0].barge_name ?? '-'}`
                            : voyage.vessel_name,
                    },
                ].map((item) => (
                    <div key={item.label} className="border-r border-b border-[#E3E8F0] px-4 py-3.5 last:border-r-0">
                        <p className="truncate font-mono text-[10px] font-medium uppercase tracking-[0.16em] text-[#5B6474]">
                            {item.label}
                        </p>
                        <p className="mt-1 truncate text-sm font-semibold capitalize text-[#111827]" title={item.value}>
                            {item.value}
                        </p>
                    </div>
                ))}
            </div>

            <div className="bt-anim mb-5" style={{ animation: `bt-rise 0.45s ${EASE} 110ms both` }}>
                <Tabs
                    activeKey={tab}
                    onChange={setTab}
                    type="card"
                    size="small"
                    tabBarGutter={4}
                    items={tabs.map(({ key, label, icon: Icon, count }) => ({
                        key,
                        label: (
                            <span className="inline-flex items-center gap-2">
                                <Icon size={14} aria-hidden="true" />
                                {label}
                                {typeof count === 'number' && (
                                    <span className="rounded-full bg-[#F5F7FA] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#5B6474]">
                                        {count}
                                    </span>
                                )}
                            </span>
                        ),
                    }))}
                />
            </div>

<Skeleton loading={loading} active paragraph={{ rows: 8 }}>
                {tab === 'overview' && (
                    <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
                        <Card title="Status Perjalanan" className="h-fit self-start xl:col-span-2">
                            {/* Current Status Badge - Large & Prominent */}
                            <div className="mb-6 overflow-hidden rounded-xl border border-[#E3E8F0] bg-white">
                                <div className="border-l-4 border-[#BA0C2F] p-5">
                                    <div className="flex flex-wrap items-start justify-between gap-4">
                                        <div className="flex-1">
                                            <Text type="secondary" className="text-xs uppercase tracking-wide">
                                                Status Saat Ini
                                            </Text>
                                            <div className="mt-2 flex flex-wrap items-center gap-2">
                                                <Badge tone={STATUS_TONES[voyage.voyage_status] ?? 'neutral'}>
                                                    <span className="text-base font-semibold">
                                                        {voyageStatusLabel(voyage.voyage_status, statusOptions, voyage.status_label)}
                                                    </span>
                                                </Badge>
                                                {voyage.standby_duration_minutes ? (
                                                    <Badge tone="warning">
                                                        Durasi standby: {formatNumber(voyage.standby_duration_minutes)} menit
                                                    </Badge>
                                                ) : null}
                                            </div>
                                        </div>
                                        {canTransition && voyage.allowed_transitions.length > 0 && (
                                            <Button type="primary" size="small" onClick={() => openStatusModal()}>
                                                Perbarui Progres
                                            </Button>
                                        )}
                                    </div>
                                </div>
                            </div>

                            {/* Progress Perjalanan */}
                            <div className="mb-6">
                                <Text type="secondary" className="mb-3 block text-xs font-semibold uppercase tracking-wide">
                                    Progress Perjalanan
                                </Text>
                                <div className="max-h-[360px] overflow-y-auto pr-1 [scrollbar-width:thin]">
                                    <VoyageProgressSteps statusOptions={statusOptions} currentStatus={voyage.voyage_status} />
                                </div>
                            </div>
                            {/* Schedule Info */}
                            <Descriptions
                                column={{ xs: 1, sm: 2, md: 4 }}
                                size="small"
                                className="mb-5"
                                items={[
                                    { key: 'planned_dep', label: 'Jadwal Berangkat', children: formatDateTime(voyage.planned_departure) },
                                    { key: 'actual_dep', label: 'Berangkat Aktual', children: formatDateTime(voyage.actual_departure) },
                                    { key: 'est_arr', label: 'Perkiraan Tiba', children: formatDateTime(voyage.estimated_arrival) },
                                    { key: 'actual_arr', label: 'Tiba Aktual', children: formatDateTime(voyage.actual_arrival) },
                                ]}
                            />

                            {/* Checklist Progress */}
                            <div className="mb-4">
                                <Text type="secondary" className="text-xs uppercase tracking-wide">Progres Checklist Wajib</Text>
                                <div className="mt-1.5 flex items-center gap-3">
                                    <Progress
                                        percent={checklistPct}
                                        size="small"
                                        strokeColor={checklistTerpenuhi.length === checklistWajib.length && checklistWajib.length > 0 ? '#15803D' : '#B45309'}
                                        className="flex-1"
                                    />
                                    <Text strong className="text-sm tabular-nums text-[#111827]">
                                        {checklistTerpenuhi.length}/{checklistWajib.length}
                                    </Text>
                                </div>
                            </div>

                            {/* Disclaimer */}
                            <div className="rounded-lg bg-[#00205B]/5 p-2.5">
                                <Text type="secondary" className="text-[11px]">
                                    Status kesiapan adalah <strong>indikator internal sistem</strong> - bukan
                                    pengganti penilaian nakhoda atau persetujuan otoritas pelayaran.
                                </Text>
                            </div>
                        </Card>
                        <Card title="Identitas Perjalanan" className="h-fit self-start">
                            <Descriptions
                                column={1}
                                size="small"
                                items={[
                                    { key: 'activity', label: 'Kegiatan', children: <span className="capitalize">{voyage.activity_type?.replace('_', ' ')}</span> },
                                    { key: 'pic', label: 'PIC', children: voyage.person_in_charge },
                                    { key: 'customer', label: 'Customer', children: voyage.customer_name ?? '-' },
                                    { key: 'contract', label: 'No. Kontrak', children: voyage.contract_no ?? '-' },
                                    { key: 'route', label: 'Tipe Rute', children: voyage.route_type },
                                ]}
                            />
                        </Card>

                        <Card
                            title="Informasi Demurrage & Laytime (SPAL)"
                            description="Data faktual berbasis waktu operasional riil, tanpa asumsi prediktif."
                            className="xl:col-span-3"
                        >
                            <div className="grid grid-cols-2 gap-4 md:grid-cols-5">
                                {[
                                    ['Laytime Kontrak', (demurrage?.laytime_days ?? 0) > 0 ? `${demurrage?.laytime_days} hari` : 'Tidak diatur'],
                                    ['Tarif Demurrage', (demurrage?.demurrage_rate ?? 0) > 0 ? `${formatRupiah(demurrage?.demurrage_rate ?? 0)} / hari` : 'Tidak diatur'],
                                    ['Waktu Operasi Aktual', `${demurrage?.elapsed_days ?? 0} hari`],
                                    ['Kelebihan Hari', (demurrage?.demurrage_days ?? 0) > 0 ? `${demurrage?.demurrage_days} hari` : 'Dalam batas'],
                                    ['Estimasi Demurrage', (demurrage?.demurrage_amount ?? 0) > 0 ? formatRupiah(demurrage?.demurrage_amount ?? 0) : 'Rp 0'],
                                ].map(([k, v]) => (
                                    <div key={k as string} className="rounded-lg border border-[#E3E8F0] bg-[#F5F7FA]/30 p-3">
                                        <Text type="secondary" className="text-xs uppercase tracking-wide">{k}</Text>
                                        <p className="mt-1 font-semibold text-[#111827]">{v as string}</p>
                                    </div>
                                ))}
                            </div>
                            <Divider style={{ margin: '16px 0 12px', borderColor: '#E3E8F0' }} />
                            <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                                <Text type="secondary">
                                    Status kepatuhan: <Text strong className="text-[#111827]">{demurrage?.status ?? 'Dalam batas laytime'}</Text>
                                </Text>
                                <div className="flex gap-2">
                                    <Button type="link" size="small" onClick={() => setTab('berkas')}>
                                        Lihat Berkas SPAL & Kontrak &rarr;
                                    </Button>
                                    <Button type="link" size="small" onClick={() => setTab('timeline')}>
                                        Histori Kejadian Perjalanan &rarr;
                                    </Button>
                                </div>
                            </div>
                        </Card>
                    </div>
                )}

                {tab === 'vessel' && (
                    <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
                        <Card title="Vessel Utama">
                            <Link
                                href={`/armada/${voyage.vessel_id}`}
                                className="inline-flex items-center gap-2 text-sm font-semibold text-[#BA0C2F] hover:underline"
                            >
                                <Ship size={16} /> {voyage.vessel_name} ({voyage.vessel_type?.replace('_', ' ')})
                            </Link>
                            <Paragraph type="secondary" className="mt-2 text-sm mb-0">
                                Rute: {voyage.origin} → {voyage.destination} ({voyage.route_type})
                            </Paragraph>
                        </Card>
                        <Card title="Relasi Tugboat ↔ Tongkang" description="Dicatat per perjalanan, bukan permanen.">
                            {relationships.length === 0 ? (
                                <Paragraph type="secondary" className="text-sm mb-0">
                                    Tidak ada relasi (kapal penumpang / tanpa penarikan).
                                </Paragraph>
                            ) : (
                                relationships.map((r, i) => (
                                    <div key={i} className="flex items-center gap-3 text-sm">
                                        <span className="rounded-lg bg-[#00205B]/10 px-2.5 py-1 font-medium text-[#00205B]">
                                            {r.tugboat_name}
                                        </span>
                                        <Text type="secondary">menarik</Text>
                                        <span className="rounded-lg bg-[#B45309]/10 px-2.5 py-1 font-medium text-[#B45309]">
                                            {r.barge_name}
                                        </span>
                                    </div>
                                ))
                            )}
                            {cargo.length > 0 && (
                                <>
                                    <Divider style={{ margin: '16px 0', borderColor: '#E3E8F0' }} />
                                    <Text type="secondary" className="mb-2 block text-xs font-semibold uppercase tracking-wide">Muatan</Text>
                                    {cargo.map((c) => (
                                        <div key={c.id} className="text-sm text-[#111827]">
                                            <span className="capitalize">{c.commodity_type?.replace('_', ' ')}</span>
                                            {c.weight_ton && (
                                                <Text type="secondary"> · {formatNumber(c.weight_ton, 1)} ton</Text>
                                            )}
                                            <Text type="secondary"> · {c.origin} → {c.destination}</Text>
                                        </div>
                                    ))}
                                </>
                            )}
                        </Card>
                    </div>
                )}

                {tab === 'documents' && (
                    <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
                        <Card title="Dokumen Tertaut" description="Dipakai ulang tanpa upload ganda.">
                            {documents.length === 0 ? (
                                <Paragraph type="secondary" className="text-sm mb-0">Belum ada dokumen tertaut.</Paragraph>
                            ) : (
                                <ul className="space-y-2">
                                    {documents.map((d) => (
                                        <li key={d.id} className="flex items-center justify-between gap-2 rounded-lg border border-[#E3E8F0] px-3 py-2 text-sm">
                                            <Link href={`/dokumen/${d.id}`} className="min-w-0 font-medium text-[#111827] hover:text-[#BA0C2F]">
                                                {d.document_name}
                                            </Link>
                                            <div className="ms-auto flex shrink-0 items-center gap-2">
                                                <Text type="secondary" className="text-xs">
                                                    {d.group_code} · {d.verification_status}
                                                </Text>
                                                <a href={`/dokumen/${d.id}/download`} aria-label={`Unduh ${d.document_name}`}>
                                                    <Button
                                                        size="small"
                                                        type="text"
                                                        icon={<Download size={15} />}
                                                        title="Unduh dokumen untuk diperiksa"
                                                    />
                                                </a>
                                            </div>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </Card>
                        <Card title="Tautkan Dokumen" description="Pilih dari dokumen kapal/perusahaan yang sudah ada.">
                            <form
                                onSubmit={(e) => {
                                    e.preventDefault();
                                    const sel = (e.currentTarget.elements.namedItem('document_id') as HTMLSelectElement).value;
                                    if (!sel) return;
                                    router.post(
                                        `/perjalanan/${voyage.id}/link-document`,
                                        { document_id: sel },
                                        { preserveScroll: true },
                                    );
                                }}
                            >
                                <select
                                    name="document_id"
                                    className="block w-full rounded-md border border-[#E3E8F0] bg-white p-2 text-sm shadow-sm focus:border-[#BA0C2F] focus:outline-none focus:ring-2 focus:ring-[#BA0C2F]/20"
                                >
                                    <option value="">Pilih dokumen</option>
                                    {(linkableDocuments ?? []).map((d) => (
                                        <option key={d.id} value={d.id}>
                                            {d.document_name}
                                        </option>
                                    ))}
                                </select>
                                <Text type="secondary" className="mt-2 block text-xs">
                                    Pilih dokumen kapal atau perusahaan yang BELUM tertaut ke perjalanan ini.
                                </Text>
                            </form>
                        </Card>
                    </div>
                )}

                {tab === 'checklist' && (
                    <div className="overflow-hidden rounded-xl border border-[#E3E8F0] bg-white shadow-sm">
                        <table className="min-w-full divide-y divide-[#E3E8F0] text-sm">
                            <thead className="bg-[#F5F7FA]">
                                <tr>
                                    {['Grup', 'Persyaratan', 'Sifat', 'Status', 'Aksi'].map((h) => (
                                        <th key={h} className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-[#5B6474]">
                                            {h}
                                        </th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[#E3E8F0]">
                                {checklists.map((c) => (
                                    <tr key={c.id}>
                                        <td className="px-4 py-3 text-[#5B6474]">{c.group_code}</td>
                                        <td className="px-4 py-3 font-medium text-[#111827]">{c.name}</td>
                                        <td className="px-4 py-3">
                                            <Badge tone={c.applicability === 'wajib' ? 'info' : 'neutral'}>
                                                {c.applicability === 'wajib' ? 'Wajib' : c.applicability === 'kondisional' ? 'Kondisional' : 'Menunggu Konfirmasi'}
                                            </Badge>
                                        </td>
                                        <td className="px-4 py-3">
                                            <Badge tone={CHECK_TONES[c.completion_status] ?? 'neutral'}>
                                                {c.completion_status === 'terpenuhi'
                                                    ? 'Terpenuhi'
                                                    : c.completion_status === 'tidak_berlaku'
                                                      ? 'Tidak Berlaku'
                                                      : 'Belum'}
                                            </Badge>
                                        </td>
                                        <td className="px-4 py-3">
                                            {actions.can_update ? (
                                                <form
                                                    onSubmit={(e) => {
                                                        e.preventDefault();
                                                        const sel = (e.currentTarget.elements.namedItem('completion_status') as HTMLSelectElement).value;
                                                        router.post(
                                                            `/perjalanan/${voyage.id}/checklist/${c.id}`,
                                                            { completion_status: sel },
                                                            { preserveScroll: true },
                                                        );
                                                    }}
                                                    className="flex items-center gap-2"
                                                >
                                                    <select
                                                        name="completion_status"
                                                        defaultValue={c.completion_status}
                                                        className="rounded-md border border-[#E3E8F0] bg-white py-1 text-xs shadow-sm focus:border-[#BA0C2F] focus:outline-none focus:ring-2 focus:ring-[#BA0C2F]/20"
                                                    >
                                                        <option value="terpenuhi">Terpenuhi</option>
                                                        <option value="belum">Belum</option>
                                                        <option value="tidak_berlaku">Tidak Berlaku</option>
                                                    </select>
                                                    <button type="submit" className="text-xs font-medium text-[#BA0C2F] hover:underline">
                                                        Simpan
                                                    </button>
                                                </form>
                                            ) : (
                                                <Text type="secondary" className="text-xs">-</Text>
                                            )}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                        <div className="border-t border-[#E3E8F0] bg-[#F5F7FA] p-3">
                            <Text type="secondary" className="text-xs">
                                Item kondisional tidak diwajibkan untuk semua perjalanan, hanya berlaku sesuai
                                jenis kapal & muatan.
                            </Text>
                        </div>
                    </div>
                )}

                {tab === 'berkas' && (
                    <div className="space-y-5">
                        {voyage.charter_stage && (
                            <Card title="Tahap Berkas SPAL" description="SI → SPAL → DP → Keagenan Muat → DSR → Pelunasan → Keagenan Bongkar → Closing.">
                                <Steps
                                    current={charterStepIdx >= 0 ? charterStepIdx : 0}
                                    size="small"
                                    items={CHARTER_STAGES.map((s) => ({
                                        title: CHARTER_LABELS[s],
                                        status: CHARTER_STAGES.indexOf(s) < charterStepIdx ? 'finish' : CHARTER_STAGES.indexOf(s) === charterStepIdx ? 'process' : 'wait',
                                    }))}
                                />
                                {actions.can_update && (
                                    <form
                                        onSubmit={(e) => {
                                            e.preventDefault();
                                            const fd = new FormData(e.currentTarget as HTMLFormElement);
                                            router.post(`/perjalanan/${voyage.id}/charter`, {
                                                charter_stage: fd.get('charter_stage'),
                                                dsr_mt: fd.get('dsr_mt') || null,
                                                dsr_date: fd.get('dsr_date') || null,
                                            }, { preserveScroll: true });
                                        }}
                                        className="mt-4 flex flex-wrap items-end gap-3 border-t border-[#E3E8F0] pt-4"
                                    >
                                        <div>
                                            <Text type="secondary" className="text-xs font-medium">Tahap saat ini</Text>
                                            <select name="charter_stage" defaultValue={voyage.charter_stage} className="mt-1 block rounded-md border border-[#E3E8F0] bg-white p-2 text-sm shadow-sm focus:border-[#BA0C2F] focus:outline-none focus:ring-2 focus:ring-[#BA0C2F]/20">
                                                {CHARTER_STAGES.map((s) => (
                                                    <option key={s} value={s}>{CHARTER_LABELS[s]}</option>
                                                ))}
                                            </select>
                                        </div>
                                        <div>
                                            <Text type="secondary" className="text-xs font-medium">DSR - Total Muatan (MT)</Text>
                                            <NumericInput name="dsr_mt" decimalPlaces={2} defaultValue={voyage.dsr_mt ?? ''} className="mt-1 block w-32 rounded-md border border-[#E3E8F0] bg-white p-2 text-sm shadow-sm focus:border-[#BA0C2F] focus:outline-none focus:ring-2 focus:ring-[#BA0C2F]/20" />
                                        </div>
                                        <div>
                                            <Text type="secondary" className="text-xs font-medium">Tanggal DSR</Text>
                                            <input name="dsr_date" type="date" defaultValue={voyage.dsr_date ?? ''} className="mt-1 block rounded-md border border-[#E3E8F0] bg-white p-2 text-sm shadow-sm focus:border-[#BA0C2F] focus:outline-none focus:ring-2 focus:ring-[#BA0C2F]/20" />
                                        </div>
                                        <Button type="primary" htmlType="submit">
                                            Simpan Tahap
                                        </Button>
                                    </form>
                                )}
                                <Text type="secondary" className="mt-3 block text-xs">
                                    Tahap <strong>pelunasan</strong> membutuhkan DSR dari nakhoda. Invoice DP/pelunasan diterbitkan lewat menu Keuangan → Invoice (tag voyage ini).
                                </Text>
                            </Card>
                        )}

                        {voyage.spal_number && (
                            <Card
                                title={`SPAL ${voyage.spal_number}`}
                                actions={
                                    <a href={`/cetak/spal/${voyage.id}`} target="_blank" rel="noreferrer">
                                        <Button type="primary" size="small" icon={<Printer size={13} />}>
                                            Cetak SPAL (PDF)
                                        </Button>
                                    </a>
                                }
                            >
                                <Descriptions
                                    column={{ xs: 1, sm: 2, md: 3 }}
                                    size="small"
                                    items={[
                                        { key: 'spal_date', label: 'Tanggal SPAL', children: voyage.spal_date },
                                        { key: 'payment', label: 'Sistem Bayar', children: <span className="capitalize">{(voyage.payment_terms ?? '').replace('_', ' ')}</span> },
                                        { key: 'freight', label: 'Freight', children: voyage.freight_rate ? `${formatRupiah(voyage.freight_rate)}${voyage.freight_unit === 'MT' ? ' /MT' : ' lumpsum'}` : '-' },
                                        { key: 'laytime', label: 'Laytime', children: voyage.laytime_days ? `${voyage.laytime_days} hari` : '-' },
                                        { key: 'demurrage', label: 'Demurrage', children: voyage.demurrage_per_day ? `${formatRupiah(voyage.demurrage_per_day)} /hari` : '-' },
                                        { key: 'loading', label: 'Muat', children: voyage.jetty_loading ?? '-' },
                                        { key: 'discharge', label: 'Bongkar', children: voyage.jetty_discharge ?? '-' },
                                        { key: 'shipper', label: 'Shipper', children: voyage.shipper ?? '-' },
                                        { key: 'consignee', label: 'Consignee', children: voyage.consignee ?? '-' },
                                    ]}
                                />
                                {(charterInvoices ?? []).length > 0 && (
                                    <>
                                        <Divider style={{ margin: '16px 0 12px', borderColor: '#E3E8F0' }} />
                                        <Text type="secondary" className="mb-2 block text-xs font-semibold uppercase tracking-wide">
                                            Invoice Charter (DP / Pelunasan)
                                        </Text>
                                        <ul className="space-y-1.5">
                                            {(charterInvoices ?? []).map((inv: any) => (
                                                <li key={inv.id} className="flex items-center justify-between gap-2 rounded-lg border border-[#E3E8F0] px-3 py-2 text-sm">
                                                    <span className="font-medium text-[#111827]">
                                                        {inv.number}
                                                        <Text type="secondary" className="ms-2 text-xs font-normal">
                                                            {inv.fp_number ? `FP: ${inv.fp_number}` : 'FP: -'}
                                                        </Text>
                                                    </span>
                                                    <span className="flex items-center gap-2">
                                                        <Badge tone={inv.status === 'paid' ? 'success' : inv.status === 'partial' ? 'warning' : 'danger'}>
                                                            {inv.status}
                                                        </Badge>
                                                        <span className="tabular-nums text-[#111827]">{formatRupiah(inv.total)}</span>
                                                        <a href={`/cetak/invoice-charter/${inv.id}?kind=${inv.invoice_kind === 'pelunasan' ? 'pelunasan' : 'dp'}`} target="_blank" rel="noreferrer" className="text-xs font-medium text-[#BA0C2F] hover:underline">
                                                            Cetak
                                                        </a>
                                                    </span>
                                                </li>
                                            ))}
                                        </ul>
                                    </>
                                )}
                                <Divider style={{ margin: '16px 0 12px', borderColor: '#E3E8F0' }} />
                                <Text type="secondary" className="mb-2 block text-xs font-semibold uppercase tracking-wide">Terbitkan Invoice Charter</Text>
                                <Text type="secondary" className="mb-2 block text-xs">
                                    Auto-fill dari SPAL (rate x MT). Pelunasan memakai DSR. PPN 11%, PPh 1,2%, nomor terbit urut, PDF otomatis terarsip. Kolom FP: nomor & file (sistem tidak menerbitkan FP).
                                </Text>
                                <form
                                    onSubmit={(e: FormEvent) => {
                                        e.preventDefault();
                                        issueInvForm.post(`/perjalanan/${voyage.id}/invoice-charter`, { preserveScroll: true, onSuccess: () => issueInvForm.reset() });
                                    }}
                                    className="flex flex-wrap items-end gap-2"
                                >
                                    <div>
                                        <Text type="secondary" className="text-xs">Tahap</Text>
                                        <select
                                            value={issueInvForm.data.kind}
                                            onChange={(e) => issueInvForm.setData('kind', e.target.value)}
                                            className="mt-1 block w-44 rounded-md border border-[#E3E8F0] bg-white p-2 text-sm shadow-sm focus:border-[#BA0C2F] focus:outline-none focus:ring-2 focus:ring-[#BA0C2F]/20"
                                        >
                                            <option value="dp">DP (50% / terms)</option>
                                            <option value="dp100">DP 100% (penuh)</option>
                                            <option value="pelunasan">Pelunasan (DSR − DP)</option>
                                        </select>
                                    </div>
                                    <div>
                                        <Text type="secondary" className="text-xs">Nomor FP (opsional)</Text>
                                        <input
                                            value={issueInvForm.data.fp_number}
                                            onChange={(e) => issueInvForm.setData('fp_number', e.target.value)}
                                            placeholder="010.045-777.197.2026"
                                            className="mt-1 block w-56 rounded-md border border-[#E3E8F0] bg-white p-2 text-sm shadow-sm focus:border-[#BA0C2F] focus:outline-none focus:ring-2 focus:ring-[#BA0C2F]/20"
                                        />
                                    </div>
                                    <PrimaryButton type="submit" disabled={issueInvForm.processing || !voyage.spal_number || !voyage.freight_rate}>
                                        Terbitkan & Cetak
                                    </PrimaryButton>
                                </form>
                                {!voyage.spal_number && <Text type="secondary" className="mt-1.5 block text-xs">Terbitkan SPAL terlebih dahulu.</Text>}
                                {issueInvForm.errors?.kind && <p className="mt-1 text-xs text-[#BA0C2F]">{issueInvForm.errors.kind}</p>}
                            </Card>
                        )}

                        <Card title="Penunjukan Keagenan" description="Surat penunjukan agen sebelum kapal tiba di pelabuhan muat & bongkar.">
                            {(agency ?? []).length === 0 ? (
                                <Paragraph type="secondary" className="text-sm mb-0">Belum ada surat keagenan.</Paragraph>
                            ) : (
                                <ul className="space-y-2">
                                    {(agency ?? []).map((ag: any) => (
                                        <li key={ag.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E3E8F0] px-3 py-2.5 text-sm">
                                            <div>
                                                <p className="font-medium text-[#111827]">
                                                    <Text type="secondary" className="font-mono text-xs">{ag.letter_no}</Text> · {ag.agent_name}
                                                </p>
                                                <p className="text-xs capitalize text-[#5B6474]">
                                                    {ag.port_type} · {ag.port_name ?? '-'} · Nakhoda: {ag.captain_name ?? '-'} {ag.captain_phone ? `(${ag.captain_phone})` : ''} · GRT {ag.grt ?? '-'}
                                                </p>
                                            </div>
                                            <div className="flex items-center gap-2 text-xs font-medium">
                                                <a href={`/cetak/keagenan/${ag.id}`} target="_blank" rel="noreferrer" className="text-[#BA0C2F] hover:underline">Cetak</a>
                                                <Text type="secondary">{formatDate(ag.letter_date)}</Text>
                                                {actions.can_update && (
                                                    <Popconfirm
                                                        title="Hapus surat keagenan ini?"
                                                        onConfirm={() => router.delete(`/perjalanan/${voyage.id}/keagenan/${ag.id}`, { preserveScroll: true })}
                                                    >
                                                        <button type="button" className="text-[#BA0C2F] hover:underline">Hapus</button>
                                                    </Popconfirm>
                                                )}
                                            </div>
                                        </li>
                                    ))}
                                </ul>
                            )}
                            {actions.can_update && (
                                <form
                                    onSubmit={(e) => {
                                        e.preventDefault();
                                        const fd = new FormData(e.currentTarget as HTMLFormElement);
                                        router.post(`/perjalanan/${voyage.id}/keagenan`, Object.fromEntries(fd), {
                                            preserveScroll: true,
                                            onSuccess: () => (e.currentTarget as HTMLFormElement).reset(),
                                        });
                                    }}
                                    className="mt-4 grid grid-cols-2 gap-3 border-t border-[#E3E8F0] pt-4 md:grid-cols-4"
                                >
                                    <div>
                                        <Text type="secondary" className="text-xs font-medium">Jenis Pelabuhan *</Text>
                                        <select name="port_type" className="mt-1 block rounded-md border border-[#E3E8F0] bg-white p-2 text-sm shadow-sm focus:border-[#BA0C2F] focus:outline-none focus:ring-2 focus:ring-[#BA0C2F]/20">
                                            <option value="muat">Muat</option>
                                            <option value="bongkar">Bongkar</option>
                                            <option value="lainnya">Lainnya</option>
                                        </select>
                                    </div>
                                    <div>
                                        <Text type="secondary" className="text-xs font-medium">Nama Pelabuhan</Text>
                                        <input name="port_name" className="mt-1 block rounded-md border border-[#E3E8F0] bg-white p-2 text-sm shadow-sm focus:border-[#BA0C2F] focus:outline-none focus:ring-2 focus:ring-[#BA0C2F]/20" />
                                    </div>
                                    <div>
                                        <Text type="secondary" className="text-xs font-medium">Agen *</Text>
                                        <input name="agent_name" required className="mt-1 block rounded-md border border-[#E3E8F0] bg-white p-2 text-sm shadow-sm focus:border-[#BA0C2F] focus:outline-none focus:ring-2 focus:ring-[#BA0C2F]/20" />
                                    </div>
                                    <div>
                                        <Text type="secondary" className="text-xs font-medium">Alamat Agen</Text>
                                        <input name="agent_address" className="mt-1 block rounded-md border border-[#E3E8F0] bg-white p-2 text-sm shadow-sm focus:border-[#BA0C2F] focus:outline-none focus:ring-2 focus:ring-[#BA0C2F]/20" />
                                    </div>
                                    <div>
                                        <Text type="secondary" className="text-xs font-medium">Nakhoda</Text>
                                        <input name="captain_name" className="mt-1 block rounded-md border border-[#E3E8F0] bg-white p-2 text-sm shadow-sm focus:border-[#BA0C2F] focus:outline-none focus:ring-2 focus:ring-[#BA0C2F]/20" />
                                    </div>
                                    <div>
                                        <Text type="secondary" className="text-xs font-medium">HP Nakhoda</Text>
                                        <input name="captain_phone" className="mt-1 block rounded-md border border-[#E3E8F0] bg-white p-2 text-sm shadow-sm focus:border-[#BA0C2F] focus:outline-none focus:ring-2 focus:ring-[#BA0C2F]/20" />
                                    </div>
                                    <div>
                                        <Text type="secondary" className="text-xs font-medium">Tanggal Surat</Text>
                                        <input name="letter_date" type="date" className="mt-1 block rounded-md border border-[#E3E8F0] bg-white p-2 text-sm shadow-sm focus:border-[#BA0C2F] focus:outline-none focus:ring-2 focus:ring-[#BA0C2F]/20" />
                                    </div>
                                    <div className="flex items-end">
                                        <Button type="primary" htmlType="submit">
                                            Terbitkan Surat
                                        </Button>
                                    </div>
                                </form>
                            )}
                        </Card>

                        <Card title="Dokumen Berkas Perjalanan" description="Dokumen tertaut perjalanan ini, arsip terpadu.">
                            {documents.length === 0 ? (
                                <Paragraph type="secondary" className="text-sm mb-0">Belum ada dokumen tertaut. Gunakan tab Documents untuk menautkan.</Paragraph>
                            ) : (
                                <ul className="grid grid-cols-1 gap-2 md:grid-cols-2">
                                    {documents.map((d: any) => (
                                        <li key={d.id} className="flex items-center justify-between gap-2 rounded-lg border border-[#E3E8F0] px-3 py-2 text-sm">
                                            <Link href={`/dokumen/${d.id}`} className="min-w-0 font-medium text-[#111827] hover:text-[#BA0C2F]">
                                                {d.document_name}
                                            </Link>
                                            <div className="ms-auto flex shrink-0 items-center gap-2">
                                                <Text type="secondary" className="text-xs">{d.group_code} · {d.verification_status}</Text>
                                                <a href={`/dokumen/${d.id}/download`} aria-label={`Unduh ${d.document_name}`}>
                                                    <Button
                                                        size="small"
                                                        type="text"
                                                        icon={<Download size={15} />}
                                                        title="Unduh dokumen untuk diperiksa"
                                                    />
                                                </a>
                                            </div>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </Card>
                    </div>
                )}

                {tab === 'manifest' && (
                    <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
                        {voyage.vessel_type === 'kapal_penumpang' ? (
                            <>
                                <Card title="Rekap Penumpang">
                                    <div className="grid grid-cols-2 gap-4 text-sm md:grid-cols-4">
                                        {[
                                            ['Kapasitas', voyage.capacity],
                                            ['Tiket Terjual', voyage.tickets_sold],
                                            ['Naik (Boarded)', voyage.boarded],
                                            ['Turun (Landed)', voyage.landed],
                                            ['Batal', voyage.cancelled],
                                        ].map(([k, v]) => (
                                            <div key={k as string} className="rounded-lg bg-[#F5F7FA] p-3">
                                                <Text type="secondary" className="text-xs uppercase tracking-wide">{k}</Text>
                                                <p className="mt-0.5 text-xl font-semibold tabular-nums text-[#111827]">
                                                    {v == null ? '-' : formatNumber(Number(v))}
                                                </p>
                                            </div>
                                        ))}
                                    </div>
                                    {actions.can_update && (
                                        <form
                                            onSubmit={(e) => {
                                                e.preventDefault();
                                                const type = (e.currentTarget.elements.namedItem('type') as HTMLSelectElement).value;
                                                const count = (e.currentTarget.elements.namedItem('count') as HTMLInputElement).value;
                                                router.post(
                                                    `/perjalanan/${voyage.id}/passenger-log`,
                                                    { type, count: count || null },
                                                    { preserveScroll: true },
                                                );
                                            }}
                                            className="mt-4 flex flex-wrap items-end gap-2 border-t border-[#E3E8F0] pt-4"
                                        >
                                            <div>
                                                <Text type="secondary" className="text-xs font-medium">Jenis Log</Text>
                                                <select name="type" className="mt-1 block rounded-md border border-[#E3E8F0] bg-white p-2 text-sm shadow-sm focus:border-[#BA0C2F] focus:outline-none focus:ring-2 focus:ring-[#BA0C2F]/20">
                                                    <option value="keberangkatan">Keberangkatan (jumlah naik)</option>
                                                    <option value="kedatangan">Kedatangan (jumlah turun)</option>
                                                    <option value="batal">Pembatalan tiket</option>
                                                    <option value="perubahan_jumlah">Perubahan jumlah</option>
                                                </select>
                                            </div>
                                            <div>
                                                <Text type="secondary" className="text-xs font-medium">Jumlah</Text>
                                                <NumericInput name="count" min={0} className="mt-1 block w-28 rounded-md border border-[#E3E8F0] bg-white p-2 text-sm shadow-sm focus:border-[#BA0C2F] focus:outline-none focus:ring-2 focus:ring-[#BA0C2F]/20" />
                                            </div>
                                            <Button type="primary" htmlType="submit">
                                                Catat Log
                                            </Button>
                                        </form>
                                    )}
                                    <Text type="secondary" className="mt-3 block text-xs">
                                        Data penumpang bersifat simulasi/agregat. Produksi wajib
                                        pembatasan akses data pribadi.
                                    </Text>
                                </Card>
                                <Card title="Cek Kesiapan Penumpang">
                                    <Paragraph type="secondary" className="text-sm mb-0">
                                        Cek kesiapan (kapasitas vs jumlah, life jacket, APAR) dicatat pada
                                        pemeriksaan kesiapan sebelum berangkat. Lihat Operations & Dokumen
                                        keselamatan kapal.
                                    </Paragraph>
                                </Card>
                            </>
                        ) : (
                            <Card title="Muatan" description="Data terstruktur perjalanan tongkang/tugboat.">
                                {cargo.length === 0 ? (
                                    <Paragraph type="secondary" className="text-sm mb-0">Tidak ada data muatan.</Paragraph>
                                ) : (
                                    cargo.map((c) => (
                                        <div key={c.id} className="rounded-lg border border-[#E3E8F0] p-3 text-sm">
                                            <p className="font-semibold capitalize text-[#111827]">
                                                {c.commodity_type?.replace('_', ' ')}
                                            </p>
                                            <Text type="secondary">
                                                {formatNumber(c.weight_ton, 1)} ton · {c.origin} → {c.destination}
                                            </Text>
                                        </div>
                                    ))
                                )}
                            </Card>
                        )}
                    </div>
                )}

                {tab === 'approvals' && (
                    <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
                        <Card
                            title="Persetujuan Internal"
                            actions={
                                actions.can_approve && (
                                    <Button type="primary" size="small" style={{ background: '#15803D', borderColor: '#15803D' }} onClick={() => setModal('approve')}>
                                        Beri Keputusan
                                    </Button>
                                )
                            }
                        >
                            {approvals.filter((a) => a.scope === 'internal').length === 0 ? (
                                <Paragraph type="secondary" className="text-sm mb-0">
                                    Belum ada persetujuan internal. Diberikan supervisor setelah pemeriksaan.
                                </Paragraph>
                            ) : (
                                <ul className="space-y-3">
                                    {approvals.filter((a) => a.scope === 'internal').map((a) => (
                                        <li key={a.id} className="rounded-lg border border-[#E3E8F0] p-3">
                                            <div className="flex items-center justify-between">
                                                <Badge
                                                    tone={
                                                        a.status === 'approved'
                                                            ? 'success'
                                                            : a.status === 'rejected'
                                                              ? 'danger'
                                                              : 'warning'
                                                    }
                                                >
                                                    {a.status === 'approved' ? 'Disetujui' : a.status === 'rejected' ? 'Ditolak' : 'Perlu Revisi'}
                                                </Badge>
                                                <Text type="secondary" className="text-xs">{formatDateTime(a.decision_timestamp)}</Text>
                                            </div>
                                            <p className="mt-1.5 text-xs text-[#5B6474]">{a.approver_name} · persetujuan internal</p>
                                            {a.comments && <p className="mt-1 text-sm italic text-[#111827]">"{a.comments}"</p>}
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </Card>
                        <Card
                            title="Persetujuan Eksternal"
                            actions={
                                actions.can_confirm_external && (
                                    <Button type="primary" size="small" onClick={() => setModal('external')}>
                                        Catat dengan Bukti
                                    </Button>
                                )
                            }
                        >
                            <div className="rounded-lg border border-[#E3E8F0] p-3 text-sm">
                                <p className="font-medium text-[#111827]">
                                    Status:{' '}
                                    {voyage.external_approval_status === 'terkonfirmasi'
                                        ? 'Terkonfirmasi'
                                        : voyage.external_approval_status === 'menunggu'
                                          ? 'Menunggu'
                                          : 'Tidak berlaku untuk jenis perjalanan ini'}
                                </p>
                                {voyage.has_external_evidence && (
                                    <p className="mt-1 flex items-center gap-1.5 text-xs text-[#15803D]">
                                        <CheckCircle2 size={14} /> Bukti lampiran tersimpan
                                    </p>
                                )}
                            </div>
                            <div className="mt-3 rounded-lg bg-[#B45309]/5 p-3">
                                <Text type="secondary" className="text-xs leading-relaxed">
                                    Persetujuan eksternal hanya dapat dikonfirmasi dengan <strong>lampiran
                                    bukti/sumber sah</strong> (berkas dari pihak otoritas/agen/penerima).
                                    Persetujuan internal di sistem ini <strong>bukan</strong> persetujuan resmi
                                    otoritas pelayaran.
                                </Text>
                            </div>
                        </Card>
                    </div>
                )}

                {tab === 'timeline' && (
                    <Card title="Timeline Perjalanan" description="Semua kejadian riil perjalanan beserta waktu, pelaku, dan status.">
                        {events.length === 0 ? (
                            <Paragraph type="secondary" className="text-sm mb-0">Belum ada riwayat kejadian tercatat.</Paragraph>
                        ) : (
                            <Timeline
                                items={events.map((e) => {
                                    const fromLabel = e.from_label || (e.from_status ? (VOYAGE_STATUS_LABELS[e.from_status] ?? e.from_status) : null);
                                    const toLabel = e.to_label || (e.to_status ? (VOYAGE_STATUS_LABELS[e.to_status] ?? e.to_status) : null);
                                    const hasStatusChange = Boolean(fromLabel && toLabel);
                                    const isBackward = Boolean(e.is_backward);
                                    const reason = e.reason || (e.payload && e.payload.reason) || null;

                                    return {
                                        color: isBackward ? '#B45309' : '#BA0C2F',
                                        children: (
                                            <div>
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <p className="text-sm font-semibold text-[#111827]">
                                                        {isBackward
                                                            ? 'Status Dimundurkan'
                                                            : (hasStatusChange ? 'Perubahan Status' : e.description)}
                                                    </p>
                                                    {isBackward && (
                                                        <span className="rounded bg-[#B45309]/15 px-2 py-0.5 text-[11px] font-semibold text-[#B45309]">
                                                            Status Mundur
                                                        </span>
                                                    )}
                                                </div>
                                                {hasStatusChange && (
                                                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                                                        <Text type="secondary">Status sebelumnya:</Text>
                                                        <span className="rounded bg-[#F5F7FA] px-2 py-0.5 font-medium text-[#111827]">
                                                            {fromLabel}
                                                        </span>
                                                        <Text type="secondary">menjadi</Text>
                                                        <span className="rounded bg-[#BA0C2F]/10 px-2 py-0.5 font-semibold text-[#BA0C2F]">
                                                            {toLabel}
                                                        </span>
                                                    </div>
                                                )}
                                                {reason && (
                                                    <p className="mt-1.5 rounded bg-[#F5F7FA]/80 px-2.5 py-1.5 text-xs text-[#111827]">
                                                        <Text type="secondary" className="font-semibold">Alasan: </Text>
                                                        {reason}
                                                    </p>
                                                )}
                                                <p className="mt-1 text-xs text-[#5B6474]">
                                                    {formatDateTime(e.occurred_at)} · Pelaku: {e.user_name ?? 'Sistem'}
                                                </p>
                                            </div>
                                        ),
                                    };
                                })}
                            />
                        )}
                    </Card>
                )}

                {tab === 'bbm' && (
                    <Card
                        title="Monitoring BBM Perjalanan"
                        description="Log konsumsi BBM kapal yang tertaut ke perjalanan ini dari Operations, dianalisis terhadap baseline kapal di Fleet Management."
                        actions={
                            <Link href="/operasional" className="text-xs font-semibold text-[#BA0C2F] hover:underline">
                                Buka Operations
                            </Link>
                        }
                    >
                        <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                            <div className="rounded-xl border border-[#E3E8F0] bg-[#F8FAFC] p-3">
                                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#5B6474]">Baseline Kapal</p>
                                <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-[#111827]">
                                    {vesselFuelBaseline > 0 ? `${formatNumber(vesselFuelBaseline, 1)} L/jam` : '-'}
                                </p>
                                <p className="text-[11px] text-[#5B6474]">Fleet Management</p>
                            </div>
                            <div className="rounded-xl border border-[#E3E8F0] bg-[#F8FAFC] p-3">
                                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#5B6474]">Total Konsumsi</p>
                                <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-[#111827]">
                                    {formatNumber(totalFuelLiters, 2)} L
                                </p>
                                <p className="text-[11px] text-[#5B6474]">{fuelLogs.length} log tercatat</p>
                            </div>
                            <div className="rounded-xl border border-[#E3E8F0] bg-[#F8FAFC] p-3">
                                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#5B6474]">Total Biaya</p>
                                <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-[#111827]">
                                    {formatRupiah(totalFuelCost)}
                                </p>
                                <p className="text-[11px] text-[#5B6474]">Akumulasi log voyage</p>
                            </div>
                            <div className="rounded-xl border border-[#E3E8F0] bg-[#F8FAFC] p-3">
                                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#5B6474]">Anomali</p>
                                <p className={`mt-1 font-mono text-lg font-semibold tabular-nums ${fuelAnomalyCount > 0 ? 'text-[#BA0C2F]' : 'text-[#15803D]'}`}>
                                    {fuelAnomalyCount}
                                </p>
                                <p className="text-[11px] text-[#5B6474]">Konsumsi Tidak Normal</p>
                            </div>
                        </div>

                        {vesselFuelBaseline <= 0 && (
                            <div className="mb-4 flex flex-wrap items-center gap-2 rounded-xl border border-[#B45309]/25 bg-[#B45309]/5 p-3 text-xs text-[#B45309]">
                                <span>Baseline BBM kapal belum ditetapkan di Fleet Management, sehingga analisis konsumsi belum akurat.</span>
                                <Link href={`/armada/${voyage.vessel_id}/edit`} className="font-semibold underline">
                                    Atur di Fleet Management
                                </Link>
                            </div>
                        )}

                        {fuelLogs.length === 0 ? (
                            <Paragraph type="secondary" className="mb-0 text-sm">
                                Belum ada log Monitoring BBM yang tertaut ke voyage ini. Catat dari Operations (detail kapal, Monitoring BBM) agar otomatis tersinkron ke sini.
                            </Paragraph>
                        ) : (
                            <div className="overflow-x-auto">
                                <table className="w-full min-w-[900px] text-left text-sm">
                                    <thead>
                                        <tr className="border-b border-[#E3E8F0] font-mono text-[10px] uppercase tracking-[0.12em] text-[#5B6474]">
                                            <th className="py-2 pr-3">Tanggal</th>
                                            <th className="py-2 pr-3">Rute & Muatan</th>
                                            <th className="py-2 pr-3 text-right">Konsumsi</th>
                                            <th className="py-2 pr-3 text-right">L/Jam</th>
                                            <th className="py-2 pr-3">Status</th>
                                            <th className="py-2 pr-3 text-right">Biaya</th>
                                            <th className="py-2">Catatan</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-[#E3E8F0]">
                                        {fuelLogs.map((log) => (
                                            <tr key={log.id} className="align-top">
                                                <td className="py-2.5 pr-3 whitespace-nowrap text-xs text-[#111827]">{formatDate(log.trip_date)}</td>
                                                <td className="py-2.5 pr-3">
                                                    <p className="text-xs font-medium text-[#111827]">{log.route}</p>
                                                    <p className="mt-0.5 text-[10.5px] text-[#5B6474]">
                                                        {log.cargo_type ? String(log.cargo_type).replaceAll('_', ' ') : 'Tanpa muatan'}
                                                        {log.distance_nm ? ` • ${formatNumber(log.distance_nm, 1)} mil` : ''}
                                                    </p>
                                                </td>
                                                <td className="py-2.5 pr-3 text-right font-mono text-xs tabular-nums text-[#111827]">
                                                    {formatNumber(log.liters, 2)} L
                                                    <p className="text-[10px] font-normal text-[#5B6474]">{formatNumber(log.duration_hours, 2)} jam</p>
                                                </td>
                                                <td className="py-2.5 pr-3 text-right font-mono text-xs tabular-nums text-[#111827]">
                                                    {formatNumber(log.lph, 1)}
                                                    <p className="text-[10px] font-normal text-[#5B6474]">
                                                        baseline {log.baseline_lph ? formatNumber(log.baseline_lph, 1) : '-'}
                                                    </p>
                                                </td>
                                                <td className="py-2.5 pr-3">
                                                    <Badge tone={FUEL_ANALYSIS_TONES[log.analysis_status] ?? 'neutral'}>
                                                        {FUEL_ANALYSIS_LABELS[log.analysis_status] ?? log.analysis_status}
                                                    </Badge>
                                                    {log.analysis_diff_pct !== null && log.analysis_diff_pct !== undefined && (
                                                        <p className="mt-1 font-mono text-[10px] text-[#5B6474]">
                                                            {Number(log.analysis_diff_pct) > 0 ? '+' : ''}
                                                            {formatNumber(log.analysis_diff_pct, 1)}%
                                                        </p>
                                                    )}
                                                </td>
                                                <td className="py-2.5 pr-3 text-right font-mono text-xs tabular-nums text-[#111827]">
                                                    {formatRupiah(log.cost)}
                                                </td>
                                                <td className="py-2.5 text-xs text-[#5B6474]">
                                                    {log.explanation_note || '-'}
                                                    {log.created_by_name && (
                                                        <p className="mt-0.5 text-[10px] text-[#94A3B8]">oleh {log.created_by_name}</p>
                                                    )}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </Card>
                )}

                {tab === 'expenses' && (
                    <Card title="Operational Expenses" description="Biaya ter-tag perjalanan (bill), dari modul Keuangan.">
                        {expenses.bills.length === 0 ? (
                            <Paragraph type="secondary" className="text-sm mb-0">
                                Belum ada biaya tercatat untuk perjalanan ini.
                            </Paragraph>
                        ) : (
                            <>
                                <ul className="space-y-2">
                                    {expenses.bills.map((b) => (
                                        <li key={b.id} className="flex items-center justify-between rounded-lg border border-[#E3E8F0] px-3 py-2 text-sm">
                                            <span className="font-medium text-[#111827]">{b.number} · {b.category}</span>
                                            <span className="tabular-nums text-[#111827]">{formatRupiah(b.total)}</span>
                                        </li>
                                    ))}
                                </ul>
                                <Divider style={{ margin: '16px 0', borderColor: '#E3E8F0' }} />
                                <div className="flex items-center justify-between">
                                    <span className="text-sm font-semibold text-[#111827]">Total Biaya</span>
                                    <span className="text-lg font-semibold tabular-nums text-[#BA0C2F]">
                                        {formatRupiah(expenses.total)}
                                    </span>
                                </div>
                            </>
                        )}
                    </Card>
                )}

                {tab === 'reports' && (
                    <Card
                        title="Ringkasan Perjalanan"
                        actions={
                            <Button icon={<Printer size={14} />} onClick={() => window.print()}>
                                Cetak
                            </Button>
                        }
                    >
                        <Descriptions
                            column={{ xs: 1, sm: 2, md: 3 }}
                            size="small"
                            items={[
                                { key: 'code', label: 'Kode', children: voyage.voyage_code },
                                { key: 'vessel', label: 'Vessel', children: voyage.vessel_name },
                                { key: 'route', label: 'Rute', children: `${voyage.origin} → ${voyage.destination}` },
                                { key: 'status', label: 'Status', children: VOYAGE_STATUS_LABELS[voyage.voyage_status] },
                                { key: 'dep', label: 'Berangkat', children: formatDateTime(voyage.actual_departure) },
                                { key: 'arr', label: 'Tiba', children: formatDateTime(voyage.actual_arrival) },
                                { key: 'checklist', label: 'Checklist Wajib', children: `${checklistTerpenuhi.length}/${checklistWajib.length} terpenuhi` },
                                { key: 'cost', label: 'Biaya', children: formatRupiah(expenses.total) },
                                { key: 'pic', label: 'PIC', children: voyage.person_in_charge },
                            ]}
                        />
                        <div className="mt-6 rounded-lg bg-[#F5F7FA] p-3">
                            <Text type="secondary" className="text-xs">
                                Dokumen resmi PT Teratai Sejahtera Line - DEMO DATA. Indikator kesiapan bersifat internal.
                            </Text>
                        </div>
                    </Card>
                )}
            </Skeleton>

            <Modal show={modal === 'approve'} onClose={() => setModal(null)} maxWidth="md">
                <form onSubmit={submitApprove} className="p-6">
                    <h2 className="text-lg font-semibold text-[#111827]">Keputusan Persetujuan Internal</h2>
                    <p className="mt-1 text-sm text-[#5B6474]">
                        Keputusan tercatat di histori & audit trail. Bukan persetujuan otoritas.
                    </p>
                    <div className="mt-4">
                        <label className="text-sm font-medium text-[#111827]">Keputusan</label>
                        <select
                            value={approveForm.data.decision}
                            onChange={(e) => approveForm.setData('decision', e.target.value)}
                            className="mt-1 block w-full rounded-md border border-[#E3E8F0] bg-white p-2 text-sm shadow-sm focus:border-[#BA0C2F] focus:outline-none focus:ring-2 focus:ring-[#BA0C2F]/20"
                        >
                            <option value="approved">Approve - Setujui</option>
                            <option value="revision_required">Request Revision - Minta Revisi</option>
                            <option value="rejected">Reject - Tolak</option>
                        </select>
                    </div>
                    <div className="mt-4">
                        <label className="text-sm font-medium text-[#111827]">Komentar *</label>
                        <textarea
                            value={approveForm.data.comments}
                            onChange={(e) => approveForm.setData('comments', e.target.value)}
                            rows={3}
                            className="mt-1 block w-full rounded-md border border-[#E3E8F0] bg-white p-2 text-sm shadow-sm focus:border-[#BA0C2F] focus:outline-none focus:ring-2 focus:ring-[#BA0C2F]/20"
                        />
                        {approveForm.errors.comments && (
                            <p className="mt-1 text-xs text-[#BA0C2F]">{approveForm.errors.comments}</p>
                        )}
                    </div>
                    <div className="mt-5 flex justify-end gap-3">
                        <SecondaryButton type="button" onClick={() => setModal(null)}>
                            Batal
                        </SecondaryButton>
                        <PrimaryButton type="submit" disabled={approveForm.processing || !approveForm.data.comments.trim()}>
                            Simpan Keputusan
                        </PrimaryButton>
                    </div>
                </form>
            </Modal>

            <Modal show={modal === 'external'} onClose={() => setModal(null)} maxWidth="md">
                <form onSubmit={submitExternal} className="p-6">
                    <h2 className="text-lg font-semibold text-[#111827]">Catat Persetujuan Eksternal</h2>
                    <p className="mt-1 text-sm text-[#5B6474]">
                        Wajib melampirkan bukti sah (berkas dari otoritas/agen/penerima).
                    </p>
                    <div className="mt-4">
                        <label className="text-sm font-medium text-[#111827]">Lampiran Bukti *</label>
                        <input
                            type="file"
                            accept=".pdf,.jpg,.jpeg,.png"
                            onChange={(e) => externalForm.setData('evidence', e.target.files?.[0] ?? null)}
                            className="mt-1 block w-full text-sm text-[#5B6474] file:mr-3 file:rounded-lg file:border-0 file:bg-[#F5F7FA] file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-[#111827] hover:file:bg-[#E3E8F0]"
                        />
                    </div>
                    <div className="mt-4">
                        <label className="text-sm font-medium text-[#111827]">Sumber / Keterangan *</label>
                        <input
                            value={externalForm.data.source_note}
                            onChange={(e) => externalForm.setData('source_note', e.target.value)}
                            placeholder="mis. Surat Persetujuan KSOP Samarinda No. ..."
                            className="mt-1 block w-full rounded-md border border-[#E3E8F0] bg-white p-2 text-sm shadow-sm focus:border-[#BA0C2F] focus:outline-none focus:ring-2 focus:ring-[#BA0C2F]/20"
                        />
                    </div>
                    <div className="mt-5 flex justify-end gap-3">
                        <SecondaryButton type="button" onClick={() => setModal(null)}>
                            Batal
                        </SecondaryButton>
                        <PrimaryButton type="submit" disabled={externalForm.processing || !externalForm.data.evidence}>
                            Simpan Bukti
                        </PrimaryButton>
                    </div>
                </form>
            </Modal>

            <Modal show={modal === 'status'} onClose={() => setModal(null)} maxWidth="2xl">
                <form onSubmit={submitStatus} className="p-6">
                    <h2 className="text-lg font-semibold text-[#111827]">Perbarui Progres Perjalanan</h2>
                    <p className="mt-1 text-sm text-[#5B6474]">
                        Status saat ini: <strong>{voyageStatusLabel(voyage.voyage_status, statusOptions, voyage.status_label)}</strong>.
                    </p>

                    {statusFormError && (
                        <div className="mt-3 rounded-md border border-[#BA0C2F]/25 bg-[#BA0C2F]/5 p-3 text-xs font-medium text-[#BA0C2F]">
                            {statusFormError}
                        </div>
                    )}

                    <div className="mt-4 grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_240px]">
                        <div className="min-w-0 space-y-4">
                            <div>
                                <label className="text-sm font-medium text-[#111827]">Pindah ke / Status Baru</label>
                                <select
                                    value={statusForm.data.to}
                                    onChange={(e) => {
                                        setNextStatus(e.target.value);
                                        statusForm.setData('to', e.target.value);
                                        statusForm.clearErrors();
                                    }}
                                    className="mt-1 block w-full rounded-md border border-[#E3E8F0] bg-white p-2 text-sm shadow-sm focus:border-[#BA0C2F] focus:outline-none focus:ring-2 focus:ring-[#BA0C2F]/20"
                                >
                                    {nextStatusChoices.map((s: string) => {
                                        const isBwd = isBackwardTransition(voyage.voyage_status, s);
                                        const label = voyageStatusLabel(s, statusOptions);
                                        return (
                                            <option key={s} value={s}>
                                                {s === voyage.voyage_status
                                                    ? `${label} (Update laporan / titik perjalanan)`
                                                    : `${isBwd ? '<< Mundur ke: ' : ''}${label}`}
                                            </option>
                                        );
                                    })}
                                    <option value="__custom__">Lainnya/Other</option>
                                </select>
                            </div>

                            {statusForm.data.to === '__custom__' && (
                                <div>
                                    <label className="text-sm font-medium text-[#111827]">Ketik status</label>
                                    <input
                                        value={statusForm.data.custom_status}
                                        onChange={(e) => statusForm.setData('custom_status', e.target.value)}
                                        placeholder="Ketik status"
                                        className="mt-1 block w-full rounded-md border border-[#E3E8F0] bg-white p-2 text-sm shadow-sm focus:border-[#BA0C2F] focus:outline-none focus:ring-2 focus:ring-[#BA0C2F]/20"
                                    />
                                    <p className="mt-1 text-[11px] text-[#5B6474]">Status baru akan disimpan dan muncul di dropdown status berikutnya.</p>
                                </div>
                            )}

                            {statusBlockers.length > 0 && (
                                <div className="rounded-md border border-[#B45309]/25 bg-[#B45309]/5 p-3 text-xs text-[#B45309]">
                                    <p className="font-semibold">Perhatian sebelum melanjutkan:</p>
                                    <ul className="mt-1 list-disc space-y-1 pl-4">
                                        {statusBlockers.map((blocker, index) => (
                                            <li key={index}>{blocker}</li>
                                        ))}
                                    </ul>
                                </div>
                            )}

                            {selectedGuidance?.is_backward && (
                                <div className="rounded-md bg-[#B45309]/15 p-3 text-xs text-[#B45309]">
                                    <strong>Perhatian:</strong> Anda memilih status mundur. Alasan perubahan wajib diisi.
                                </div>
                            )}

                            {targetNeedsStandby && (
                                <div className="rounded-xl border border-[#E3E8F0] bg-[#F8FAFC] p-3">
                                    <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-[#5B6474]">Standby di Area BBM</p>
                                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                                        <div>
                                            <label className="text-xs font-medium text-[#5B6474]">Durasi Standby (menit) *</label>
                                            <input
                                                type="number"
                                                min={1}
                                                value={statusForm.data.standby_duration_minutes}
                                                onChange={(e) => statusForm.setData('standby_duration_minutes', e.target.value)}
                                                className="mt-1 block w-full rounded-md border border-[#E3E8F0] bg-white p-2 text-sm shadow-sm focus:border-[#BA0C2F] focus:outline-none"
                                                placeholder="mis. 60"
                                            />
                                        </div>
                                        <div>
                                            <label className="text-xs font-medium text-[#5B6474]">Latitude *</label>
                                            <input
                                                type="number"
                                                step="0.000001"
                                                value={statusForm.data.lat}
                                                onChange={(e) => statusForm.setData('lat', e.target.value)}
                                                className="mt-1 block w-full rounded-md border border-[#E3E8F0] bg-white p-2 text-sm shadow-sm focus:border-[#BA0C2F] focus:outline-none"
                                                placeholder="mis. -0.502000"
                                            />
                                        </div>
                                        <div>
                                            <label className="text-xs font-medium text-[#5B6474]">Longitude *</label>
                                            <input
                                                type="number"
                                                step="0.000001"
                                                value={statusForm.data.lng}
                                                onChange={(e) => statusForm.setData('lng', e.target.value)}
                                                className="mt-1 block w-full rounded-md border border-[#E3E8F0] bg-white p-2 text-sm shadow-sm focus:border-[#BA0C2F] focus:outline-none"
                                                placeholder="mis. 117.153000"
                                            />
                                        </div>
                                    </div>
                                    <div className="mt-3">
                                        <p className="mb-1.5 text-xs font-medium text-[#5B6474]">Peta Titik Lokasi</p>
                                        <OperationsMapCanvas
                                            mode="picker"
                                            position={statusPickerPosition}
                                            showSeamarksToggle
                                            onChange={(lat, lng) => {
                                                statusForm.setData({
                                                    ...statusForm.data,
                                                    lat: String(lat),
                                                    lng: String(lng),
                                                });
                                            }}
                                            className="h-[240px]"
                                        />
                                    </div>
                                    <p className="mt-2 text-[11px] text-[#5B6474]">Titik lokasi kapal akan diperbarui otomatis saat status disimpan.</p>
                                </div>
                            )}

                            {targetAllowsReporting && !targetNeedsStandby && (
                                <div className="rounded-xl border border-[#E3E8F0] p-3">
                                    <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-[#5B6474]">Reporting Perjalanan / Update Titik Lokasi (opsional)</p>
                                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                        <div>
                                            <label className="text-xs font-medium text-[#5B6474]">Latitude</label>
                                            <input
                                                type="number"
                                                step="0.000001"
                                                value={statusForm.data.lat}
                                                onChange={(e) => statusForm.setData('lat', e.target.value)}
                                                className="mt-1 block w-full rounded-md border border-[#E3E8F0] bg-white p-2 text-sm shadow-sm focus:border-[#BA0C2F] focus:outline-none"
                                            />
                                        </div>
                                        <div>
                                            <label className="text-xs font-medium text-[#5B6474]">Longitude</label>
                                            <input
                                                type="number"
                                                step="0.000001"
                                                value={statusForm.data.lng}
                                                onChange={(e) => statusForm.setData('lng', e.target.value)}
                                                className="mt-1 block w-full rounded-md border border-[#E3E8F0] bg-white p-2 text-sm shadow-sm focus:border-[#BA0C2F] focus:outline-none"
                                            />
                                        </div>
                                    </div>
                                    <div className="mt-3">
                                        <p className="mb-1.5 text-xs font-medium text-[#5B6474]">Peta Titik Lokasi</p>
                                        <OperationsMapCanvas
                                            mode="picker"
                                            position={statusPickerPosition}
                                            showSeamarksToggle
                                            onChange={(lat, lng) => {
                                                statusForm.setData({
                                                    ...statusForm.data,
                                                    lat: String(lat),
                                                    lng: String(lng),
                                                });
                                            }}
                                            className="h-[240px]"
                                        />
                                    </div>
                                </div>
                            )}

                            <div>
                                <label className="text-sm font-medium text-[#111827]">
                                    {selectedGuidance?.is_backward
                                        ? 'Alasan Perubahan Status (Wajib)'
                                        : targetAllowsReporting
                                          ? 'Laporan Perjalanan / Catatan'
                                          : 'Catatan'}
                                </label>
                                <textarea
                                    value={statusForm.data.note}
                                    onChange={(e) => statusForm.setData('note', e.target.value)}
                                    rows={2}
                                    placeholder={
                                        selectedGuidance?.is_backward
                                            ? 'Tuliskan alasan jelas pemunduran status...'
                                            : targetAllowsReporting
                                              ? 'mis. cuaca, posisi terkini, kendala perjalanan...'
                                              : 'Catatan opsional...'
                                    }
                                    className="mt-1 block w-full rounded-md border border-[#E3E8F0] bg-white p-2 text-sm shadow-sm focus:border-[#BA0C2F] focus:outline-none focus:ring-2 focus:ring-[#BA0C2F]/20"
                                />
                            </div>

                            <VoyagePreparationChecklist
                                items={selectedPreparationChecklist as any}
                                values={{
                                    standby_duration_minutes: statusForm.data.standby_duration_minutes,
                                    lat: statusForm.data.lat,
                                    lng: statusForm.data.lng,
                                    note: statusForm.data.note,
                                    custom_status: statusForm.data.custom_status,
                                }}
                            />
                        </div>

                        <div className="min-w-0 lg:relative">
                            <div className="flex flex-col rounded-xl border border-[#E3E8F0] bg-[#F8FAFC] p-3 lg:absolute lg:inset-0">
                                <p className="mb-2 shrink-0 text-xs font-semibold uppercase tracking-wide text-[#5B6474]">Progress Perjalanan</p>
                                <div className="min-h-0 flex-1 overflow-y-auto pr-1 [scrollbar-width:thin]">
                                    <VoyageProgressSteps statusOptions={statusOptions} currentStatus={voyage.voyage_status} />
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="mt-5 flex justify-end gap-3">
                        <SecondaryButton type="button" onClick={() => setModal(null)}>
                            Batal
                        </SecondaryButton>
                        <PrimaryButton type="submit" disabled={statusForm.processing}>
                            {statusForm.processing ? <Loader2 size={16} className="animate-spin" /> : null}
                            Simpan Progres
                        </PrimaryButton>
                    </div>
                </form>
            </Modal>

            <ConfirmModal
                show={modal === 'cancel'}
                title="Batalkan perjalanan ini?"
                message={`Perjalanan ${voyage.voyage_code} (${voyage.vessel_name}) akan dibatalkan. Transisi status tercatat di timeline; dokumen tetap tersimpan.`}
                confirmLabel="Ya, batalkan"
                tone="danger"
                processing={busy}
                onClose={() => setModal(null)}
                onConfirm={() => {
                    setBusy(true);
                    router.post(
                        `/perjalanan/${voyage.id}/status`,
                        { to: 'cancelled', note: 'Dibatalkan oleh pengguna' },
                        {
                            preserveScroll: true,
                            onFinish: () => { setBusy(false); setModal(null); },
                        },
                    );
                }}
            />
            </div>
        </AuthenticatedLayout>
    );
}
