import Badge, { type BadgeTone } from '@/Components/ui/Badge';
import Card from '@/Components/ui/Card';
import DocumentPreviewModal, { type PreviewDocument } from '@/Components/DocumentPreviewModal';
import EmptyState from '@/Components/ui/EmptyState';
import Modal from '@/Components/Modal';
import NumericInput from '@/Components/NumericInput';
import PrimaryButton from '@/Components/PrimaryButton';
import SecondaryButton from '@/Components/SecondaryButton';
import ConfirmModal from '@/Components/ui/ConfirmModal';
import OperationsMapCanvas from '@/Components/OperationsMapCanvas';
import VoyagePreparationChecklist from '@/Components/VoyagePreparationChecklist';
import VoyageProgressSteps from '@/Components/VoyageProgressSteps';
import ChecklistEvidenceModal from '@/Components/voyage/ChecklistEvidenceModal';
import CoordinateActions from '@/Components/voyage/CoordinateActions';
import EvidenceViewerModal from '@/Components/voyage/EvidenceViewerModal';
import VoyageChecklistSummary from '@/Components/voyage/VoyageChecklistSummary';
import VoyageReportTab from '@/Components/voyage/VoyageReportTab';
import { useKaptenMobile } from '@/Components/kapten-mobile/useIsMobile';
import KaptenVoyageShow from '@/Pages/KaptenMobile/VoyageShow';
import { VOYAGE_STATUS_LABELS, voyageStatusLabel } from '@/Constants/navigation';
import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { formatDate, formatDateTime, formatNumber, formatRupiah } from '@/lib/format';
import { type PageProps } from '@/types';
import { Head, Link, router, useForm } from '@inertiajs/react';
import {
    Anchor,
    ArrowLeft,
    Calendar,
    Camera,
    CheckCircle2,
    Download,
    ExternalLink,
    Eye,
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
    to_unloading_point: 'info',
    anchored: 'info',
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
    to_unloading_point: 12,
    anchored: 13,
    completed: 14,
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

const REPORTING_STATUSES = ['departed', 'in_transit', 'arrived', 'to_unloading_point', 'anchored'];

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
    crew = [],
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
    actions: {
        can_update: boolean;
        can_edit?: boolean;
        is_kapten_only?: boolean;
        can_transition?: boolean;
        can_report?: boolean;
        can_manage_checklist?: boolean;
        can_approve: boolean;
        can_confirm_external: boolean;
    };
    fuelLogs?: Array<Record<string, any>>;
    demurrage?: Record<string, any>;
    crew?: Array<Record<string, any>>;
}>) {
    const [tab, setTab] = useState('overview');
    const [previewDoc, setPreviewDoc] = useState<PreviewDocument | null>(null);
    const [modal, setModal] = useState<null | 'approve' | 'external' | 'status' | 'cancel'>(null);
    const [nextStatus, setNextStatus] = useState('');
    const [evidenceRequest, setEvidenceRequest] = useState<{
        item: Record<string, any>;
        requireMarkTerpenuhi: boolean;
        notes?: string;
    } | null>(null);
    const [viewerItemId, setViewerItemId] = useState<number | null>(null);
    const [statusDrafts, setStatusDrafts] = useState<Record<number, string>>({});
    const [busy, setBusy] = useState(false);
    const [loading] = useState(false);

    const approveForm = useForm({ decision: 'approved', comments: '' });
    const externalForm = useForm({ evidence: null as File | null, source_note: '' });
    const statusForm = useForm({
        to: '',
        note: '',
        custom_status: '',
        standby_duration_minutes: '',
        vessel_filling_duration_minutes: '',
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
    // canEdit: edit data penuh (tidak pernah untuk kapten murni).
    // canManageChecklist: isi status & unggah bukti checklist (termasuk kapten pada perjalanan yang ditugaskan).
    const canEdit = Boolean(actions.can_edit ?? actions.can_update);
    const canManageChecklist = Boolean(actions.can_manage_checklist ?? actions.can_update);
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
    const targetNeedsVesselFilling =
        statusForm.data.to === 'filling_vessel' || Boolean(selectedGuidance?.requires_vessel_filling);
    const checklistSummary = voyage.checklist_summary ?? null;
    const viewerItem = checklists.find((c) => c.id === viewerItemId) ?? null;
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
        statusForm.errors.vessel_filling_duration_minutes ||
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
            vessel_filling_duration_minutes: '',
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
                statusForm.setError('lat', 'Titik lokasi wajib diisi saat standby di area pengisian BBM.');
                return;
            }
        }
        if (target === 'filling_vessel') {
            if (!statusForm.data.vessel_filling_duration_minutes || Number(statusForm.data.vessel_filling_duration_minutes) < 1) {
                statusForm.setError('vessel_filling_duration_minutes', 'Durasi pengisian vessel wajib diisi minimal 1 menit.');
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
            vessel_filling_duration_minutes: statusForm.data.vessel_filling_duration_minutes,
            lat: statusForm.data.lat,
            lng: statusForm.data.lng,
        }));
        statusForm.post(`/perjalanan/${voyage.id}/status`, {
            preserveScroll: true,
            preserveState: true,
            onSuccess: () => {
                setModal(null);
                statusForm.reset('note', 'custom_status', 'standby_duration_minutes', 'vessel_filling_duration_minutes');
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

    // ===== Helper berkas & laporan perjalanan =====
    const checklistByCode: Record<string, any> = {};
    checklists.forEach((c: any) => {
        if (c.code) checklistByCode[c.code] = c;
    });
    const agencies = agency ?? [];
    const docsByCode = (code?: string | null) => (documents ?? []).filter((d: any) => code && d.requirement_code === code);
    const charterInvList = charterInvoices ?? [];
    const invKinds = charterInvList.map((i: any) => i.invoice_kind);
    const isCharterVoyage = Boolean(voyage.spal_number || voyage.freight_rate || charterInvList.length || voyage.payment_terms);
    const charterSteps = [
        { key: 'spal', label: 'SPAL', done: Boolean(voyage.spal_number), detail: voyage.spal_number ? String(voyage.spal_number) : 'Belum terbit' },
        {
            key: 'dp',
            label: 'Invoice DP',
            done: invKinds.some((k: string) => ['dp', 'dp100'].includes(k)),
            detail: invKinds.some((k: string) => ['dp', 'dp100'].includes(k)) ? 'Sudah terbit' : 'Belum ada',
        },
        {
            key: 'keagenan_muat',
            label: 'Keagenan Muat',
            done: agencies.some((a: any) => a.port_type === 'muat'),
            detail: agencies.filter((a: any) => a.port_type === 'muat').map((a: any) => a.agent_name).join(', ') || 'Belum ada',
        },
        {
            key: 'dsr',
            label: 'DSR',
            done: Boolean(voyage.dsr_mt || voyage.dsr_date || checklistByCode['E_SURAT_MUAT']?.completion_status === 'terpenuhi'),
            detail: voyage.dsr_mt ? `${formatNumber(voyage.dsr_mt)} MT` : checklistByCode['E_SURAT_MUAT']?.completion_status === 'terpenuhi' ? 'Checklist terpenuhi' : 'Belum diisi',
        },
        {
            key: 'pelunasan',
            label: 'Pelunasan',
            done: invKinds.includes('pelunasan'),
            detail: invKinds.includes('pelunasan') ? 'Invoice terbit' : (voyage.dsr_mt ? 'Siap diterbitkan' : 'Butuh DSR'),
        },
        {
            key: 'keagenan_bongkar',
            label: 'Keagenan Bongkar',
            done: agencies.some((a: any) => a.port_type === 'bongkar'),
            detail: agencies.filter((a: any) => a.port_type === 'bongkar').map((a: any) => a.agent_name).join(', ') || 'Belum ada',
        },
        {
            key: 'closing',
            label: 'Closing',
            done: voyage.voyage_status === 'completed' && (checklistByCode['F_BUKTI_BONGKAR']?.completion_status === 'terpenuhi' || docsByCode('F_BUKTI_BONGKAR').length > 0),
            detail: checklistByCode['F_BUKTI_BONGKAR']?.has_evidence ? 'Bukti penutupan tersedia' : docsByCode('F_BUKTI_BONGKAR').length > 0 ? 'Dokumen tersedia' : 'Belum ada bukti',
        },
    ];
    const berkasItems = [
        { code: 'E_SPB', label: 'Permohonan SPB/SPOG' },
        { code: 'E_KONTRAK', label: 'SPAL (Surat Perjanjian Angkutan Laut)' },
        { code: 'E_SURAT_MUAT', label: 'DSR (Draft Survey Report)' },
        { code: 'E_SURAT_ASSIST', label: 'Surat Assist' },
        { code: 'F_LAPORAN_BERANGKAT', label: 'Laporan Keberangkatan' },
        { code: 'F_LAPORAN_TIBA', label: 'Laporan Kedatangan' },
        { code: 'F_BUKTI_BONGKAR', label: 'Bukti Bongkar Muat & Laporan Penutupan' },
        { code: 'F_BUKTI_TERIMA', label: 'Bukti Penerimaan Muatan (Receipt)' },
    ].filter((entry) => checklistByCode[entry.code] || docsByCode(entry.code).length > 0);

    // Kapten murni di layar mobile (< 1024px): halaman detail khusus mobile yang memuat
    // seluruh section detail perjalanan seperti tampilan desktop. Desktop tidak berubah.
    const isKaptenMobile = useKaptenMobile();
    if (isKaptenMobile) {
        return (
            <KaptenVoyageShow
                voyage={voyage}
                relationships={relationships}
                cargo={cargo}
                checklists={checklists}
                documents={documents}
                agency={agency ?? []}
                charterInvoices={charterInvoices ?? []}
                events={events}
                approvals={approvals}
                expenses={expenses}
                actions={actions}
                fuelLogs={fuelLogs}
                demurrage={demurrage}
                crew={crew}
                statusOptions={statusOptions}
            />
        );
    }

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
                className="bt-anim relative mb-6 overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04),0_8px_24px_-8px_rgba(15,23,42,0.06)]"
                style={{ animation: `bt-rise 0.55s ${EASE} both` }}
            >
                <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
                    <div className="absolute inset-0 opacity-[0.02]" style={{ backgroundImage: GRAIN }} />
                </div>

                <div className="relative flex flex-col gap-6 p-6 lg:p-7 xl:flex-row xl:items-end xl:justify-between">
                    <div className="min-w-0 max-w-3xl">
                        <Link
                            href="/perjalanan"
                            className="inline-flex items-center gap-1.5 font-mono text-[11px] font-medium uppercase tracking-[0.2em] text-[#5B6B82] transition-colors hover:text-[#1D4E9E]"
                        >
                            <ArrowLeft size={13} aria-hidden="true" />
                            Register Perjalanan
                        </Link>
                        <p className="mt-3 flex items-center gap-2 font-mono text-[11px] font-medium uppercase tracking-[0.22em] text-[#5B6B82]">
                            <span
                                aria-hidden="true"
                                className="bt-anim h-2 w-2 rounded-full"
                                style={{ background: '#0B223D', animation: 'bt-pulse-dot 2.4s ease-in-out infinite' }}
                            />
                            Detail Perjalanan
                        </p>
                        <h1 className="mt-3 text-2xl font-semibold tracking-tight text-[#0F172A] sm:text-3xl">
                            {voyage.voyage_code}
                        </h1>
                        <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-[#5B6B82]">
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
                        {canEdit && (
                            <Link
                                href={`/perjalanan/${voyage.id}/edit`}
                                className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#1D4E9E] px-3.5 py-2 text-sm font-semibold text-white transition hover:bg-[#173F82]"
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

                <div className="relative grid grid-cols-2 gap-3 border-t border-[#E2E8F0] p-6 pt-5 sm:gap-4 lg:grid-cols-4 lg:p-7 lg:pt-6">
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
                            <p className="truncate font-mono text-[10px] font-medium uppercase tracking-[0.16em] text-[#5B6B82]">
                                {metric.label}
                            </p>
                            <p className="mt-1 truncate text-[22px] font-semibold leading-tight tracking-tight text-[#0F172A] tabular-nums">
                                {metric.value}
                            </p>
                            <p className="mt-0.5 truncate text-[11px] text-[#5B6B82]">{metric.sub}</p>
                        </div>
                    ))}
                </div>
            </section>

            <div
                className="bt-anim mb-6 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-[0_18px_40px_-30px_rgba(15,23,42,0.35)] sm:grid-cols-3 lg:grid-cols-5"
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
                    <div key={item.label} className="border-r border-b border-[#E2E8F0] px-4 py-3.5 last:border-r-0">
                        <p className="truncate font-mono text-[10px] font-medium uppercase tracking-[0.16em] text-[#5B6B82]">
                            {item.label}
                        </p>
                        <p className="mt-1 truncate text-sm font-semibold capitalize text-[#0F172A]" title={item.value}>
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
                                    <span className="rounded-full bg-[#F3F6FA] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#5B6B82]">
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
                    <div className="space-y-5">
                        <Card title="Identitas Perjalanan" description="Data pokok perjalanan, kapal, dan pihak terkait.">
                            <Descriptions
                                column={{ xs: 1, sm: 2, md: 3, xl: 5 }}
                                size="small"
                                items={[
                                    { key: 'activity', label: 'Kegiatan', children: <span className="capitalize">{String(voyage.activity_type ?? '-').replaceAll('_', ' ')}</span> },
                                    { key: 'pic', label: 'PIC', children: voyage.person_in_charge ?? '-' },
                                    { key: 'customer', label: 'Pelanggan / Penyewa', children: voyage.customer_name ?? '-' },
                                    { key: 'contract', label: 'No. Kontrak', children: voyage.contract_no ?? '-' },
                                    { key: 'route', label: 'Tipe Rute', children: <span className="capitalize">{String(voyage.route_type ?? '-').replaceAll('_', ' ')}</span> },
                                    { key: 'vessel', label: 'Kapal Utama', children: voyage.vessel_name ?? '-' },
                                    { key: 'relasi', label: 'Tugboat / Tongkang', children: relationships.length > 0 ? relationships.map((r: any) => `${r.tugboat_name ?? '-'} menarik ${r.barge_name ?? '-'}`).join('; ') : '-' },
                                    { key: 'kapten', label: 'Kapten Ditugaskan', children: voyage.kapten_name ?? '-' },
                                    { key: 'spal', label: 'No. SPAL', children: voyage.spal_number ?? '-' },
                                    { key: 'external', label: 'Persetujuan Eksternal', children: externalLabel },
                                ]}
                            />
                        </Card>

                        <div className="grid grid-cols-1 items-stretch gap-5 xl:grid-cols-3">
                            <Card title="Status Perjalanan" className="flex h-full flex-col xl:col-span-2" bodyClassName="flex flex-1 flex-col">
                                {/* Current Status Badge - Large & Prominent */}
                                <div className="mb-6 overflow-hidden rounded-xl border border-[#E2E8F0] bg-white">
                                    <div className="border-l-4 border-[#1D4E9E] p-5">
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
                                                    {voyage.vessel_filling_duration_minutes ? (
                                                        <Badge tone="info">
                                                            Durasi pengisian vessel: {formatNumber(voyage.vessel_filling_duration_minutes)} menit
                                                            {voyage.vessel_filling_started_at
                                                                ? ` · mulai ${formatDateTime(voyage.vessel_filling_started_at)}`
                                                                : ''}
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
                                    <div className="max-h-[560px] overflow-y-auto pr-1 [scrollbar-width:thin]">
                                        <VoyageProgressSteps
                                            statusOptions={statusOptions}
                                            currentStatus={voyage.voyage_status}
                                        />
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
                                        <Text strong className="text-sm tabular-nums text-[#0F172A]">
                                            {checklistTerpenuhi.length}/{checklistWajib.length}
                                        </Text>
                                    </div>
                                </div>

                                {/* Disclaimer */}
                                <div className="mt-auto rounded-lg bg-[#0B223D]/5 p-2.5">
                                    <Text type="secondary" className="text-[11px]">
                                        Status kesiapan adalah <strong>indikator internal sistem</strong> - bukan
                                        pengganti penilaian nakhoda atau persetujuan otoritas pelayaran.
                                    </Text>
                                </div>
                            </Card>

                            <Card
                                title="Informasi Demurrage & Laytime (SPAL)"
                                description="Data faktual berbasis waktu operasional riil, tanpa asumsi prediktif."
                                className="flex h-full flex-col"
                                bodyClassName="flex flex-1 flex-col justify-between"
                            >
                                <div>
                                    <Descriptions
                                        column={1}
                                        size="small"
                                        className="mb-4"
                                        items={[
                                            { key: 'spal_no', label: 'Nomor SPAL', children: voyage.spal_number ?? 'Belum diterbitkan' },
                                            { key: 'spal_date', label: 'Tanggal SPAL', children: voyage.spal_date ? formatDate(voyage.spal_date) : '-' },
                                            { key: 'freight', label: 'Freight', children: voyage.freight_rate ? `${formatRupiah(voyage.freight_rate)}${voyage.freight_unit === 'MT' ? ' /MT' : ' lumpsum'}` : '-' },
                                            { key: 'laytime', label: 'Laytime Kontrak', children: (demurrage?.laytime_days ?? 0) > 0 ? `${demurrage?.laytime_days} hari` : 'Tidak diatur' },
                                            { key: 'tarif', label: 'Tarif Demurrage', children: (demurrage?.demurrage_rate ?? 0) > 0 ? `${formatRupiah(demurrage?.demurrage_rate ?? 0)} / hari` : 'Tidak diatur' },
                                        ]}
                                    />
                                    <div className="grid grid-cols-2 gap-3">
                                        {[
                                            ['Waktu Operasi Aktual', `${demurrage?.elapsed_days ?? 0} hari`],
                                            ['Kelebihan Hari', (demurrage?.demurrage_days ?? 0) > 0 ? `${demurrage?.demurrage_days} hari` : 'Dalam batas'],
                                            ['Estimasi Demurrage', (demurrage?.demurrage_amount ?? 0) > 0 ? formatRupiah(demurrage?.demurrage_amount ?? 0) : 'Rp 0'],
                                            ['Status Kepatuhan', demurrage?.status ?? 'Dalam batas laytime'],
                                        ].map(([k, v]) => (
                                            <div key={k as string} className="rounded-lg border border-[#E2E8F0] bg-[#F3F6FA]/40 p-3">
                                                <Text type="secondary" className="text-[11px] uppercase tracking-wide">{k}</Text>
                                                <p className="mt-1 text-sm font-semibold text-[#0F172A]">{v as string}</p>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                                <div>
                                    <Divider style={{ margin: '16px 0 12px', borderColor: '#E2E8F0' }} />
                                    <div className="flex flex-wrap items-center gap-2">
                                        <Button size="small" onClick={() => setTab('berkas')}>
                                            Lihat Berkas SPAL &amp; Kontrak
                                        </Button>
                                        <Button size="small" onClick={() => setTab('timeline')}>
                                            Histori Kejadian
                                        </Button>
                                    </div>
                                </div>
                            </Card>
                        </div>
                    </div>
                )}

                {tab === 'vessel' && (
                    <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
                        <Card title="Vessel Utama">
                            <Link
                                href={`/armada/${voyage.vessel_id}`}
                                className="inline-flex items-center gap-2 text-sm font-semibold text-[#1D4E9E] hover:underline"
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
                                        <span className="rounded-lg bg-[#0B223D]/10 px-2.5 py-1 font-medium text-[#0B223D]">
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
                                    <Divider style={{ margin: '16px 0', borderColor: '#E2E8F0' }} />
                                    <Text type="secondary" className="mb-2 block text-xs font-semibold uppercase tracking-wide">Muatan</Text>
                                    {cargo.map((c) => (
                                        <div key={c.id} className="text-sm text-[#0F172A]">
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
                                        <li key={d.id} className="flex items-center justify-between gap-2 rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm">
                                            <Link href={`/dokumen/${d.id}`} className="min-w-0 font-medium text-[#0F172A] hover:text-[#1D4E9E]">
                                                {d.document_name}
                                            </Link>
                                            <div className="ms-auto flex shrink-0 items-center gap-2">
                                                <Text type="secondary" className="text-xs">
                                                    {d.group_code} · {d.verification_status}
                                                </Text>
                                                <Button
                                                    size="small"
                                                    type="text"
                                                    icon={<Eye size={15} />}
                                                    aria-label={`Pratinjau ${d.document_name}`}
                                                    title="Pratinjau dokumen"
                                                    onClick={() => setPreviewDoc(d as PreviewDocument)}
                                                />
                                            </div>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </Card>
                        <Card title="Tautkan Dokumen" description="Pilih dari dokumen kapal/perusahaan yang sudah ada.">
                            {canEdit ? (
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
                                    required
                                    className="block w-full rounded-md border border-[#E2E8F0] bg-white p-2 text-sm shadow-sm focus:border-[#1D4E9E] focus:outline-none focus:ring-2 focus:ring-[#1D4E9E]/20"
                                >
                                    <option value="">Pilih dokumen</option>
                                    {(linkableDocuments ?? []).map((d) => (
                                        <option key={d.id} value={d.id}>
                                            {d.document_name}
                                            {d.requirement_code ? ` (${d.requirement_code})` : ''}
                                        </option>
                                    ))}
                                </select>
                                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                                    <Text type="secondary" className="text-xs">
                                        Pilih dokumen kapal atau perusahaan yang BELUM tertaut ke perjalanan ini.
                                    </Text>
                                    <Button type="primary" htmlType="submit" disabled={(linkableDocuments ?? []).length === 0}>
                                        Tautkan Dokumen
                                    </Button>
                                </div>
                            </form>
                            ) : (
                                <Paragraph type="secondary" className="text-sm mb-0">
                                    Hanya pengguna dengan izin ubah perjalanan yang dapat menautkan dokumen.
                                </Paragraph>
                            )}
                        </Card>
                    </div>
                )}

                {tab === 'checklist' && (
                    <div className="space-y-4">
                        <VoyageChecklistSummary summary={checklistSummary as any} maxItems={8} />

                        <div className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-sm">
                            <div className="overflow-x-auto">
                                <table className="min-w-full divide-y divide-[#E2E8F0] text-sm">
                                    <thead className="bg-[#F3F6FA]">
                                        <tr>
                                            {['Grup', 'Persyaratan', 'Sifat', 'Status', 'Bukti', 'Aksi'].map((h) => (
                                                <th key={h} className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-[#5B6B82]">
                                                    {h}
                                                </th>
                                            ))}
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-[#E2E8F0]">
                                        {checklists.map((c) => {
                                            const pdfEvidence = Boolean(
                                                c.evidence_is_pdf ||
                                                    c.evidence_type === 'pdf' ||
                                                    /\.pdf(\?|$)/i.test(String(c.evidence_url ?? '')) ||
                                                    /\.pdf$/i.test(String(c.evidence_original_name ?? '')),
                                            );
                                            const draftStatus = statusDrafts[c.id] ?? c.completion_status;
                                            return (
                                                <tr key={c.id} className={c.requires_evidence ? 'bg-[#F8FAFC]/60' : undefined}>
                                                    <td className="px-4 py-3 align-top text-[#5B6B82]">{c.group_code}</td>
                                                    <td className="px-4 py-3 align-top">
                                                        <p className="font-medium text-[#0F172A]">{c.name}</p>
                                                        {c.has_linked_document && (
                                                            <p className="mt-0.5 inline-flex items-center gap-1 text-[11px] leading-snug text-[#15803D]">
                                                                <CheckCircle2 size={11} aria-hidden="true" />
                                                                Dokumen persyaratan tertaut
                                                            </p>
                                                        )}
                                                    </td>
                                                    <td className="px-4 py-3 align-top">
                                                        <Badge tone={c.applicability === 'wajib' ? 'info' : 'neutral'}>
                                                            {c.applicability === 'wajib' ? 'Wajib' : c.applicability === 'kondisional' ? 'Kondisional' : 'Menunggu Konfirmasi'}
                                                        </Badge>
                                                    </td>
                                                    <td className="px-4 py-3 align-top">
                                                        <Badge tone={CHECK_TONES[c.completion_status] ?? 'neutral'}>
                                                            {c.completion_status === 'terpenuhi'
                                                                ? 'Terpenuhi'
                                                                : c.completion_status === 'tidak_berlaku'
                                                                  ? 'Tidak Berlaku'
                                                                  : 'Belum'}
                                                        </Badge>
                                                    </td>
                                                    <td className="px-4 py-3 align-top">
                                                        <div className="w-64 space-y-2">
                                                            {c.has_evidence && c.evidence_url ? (
                                                                <div className="flex flex-wrap items-center gap-2">
                                                                    {pdfEvidence ? (
                                                                        <a
                                                                            href={c.evidence_url}
                                                                            className="inline-flex items-center gap-1.5 rounded-lg border border-[#1D4E9E]/30 bg-[#1D4E9E]/5 px-2.5 py-1.5 text-xs font-semibold text-[#1D4E9E] transition-colors hover:bg-[#1D4E9E]/10"
                                                                            title={c.evidence_original_name || 'Unduh dokumen bukti PDF'}
                                                                        >
                                                                            <FileText size={13} aria-hidden="true" /> Unduh PDF
                                                                        </a>
                                                                    ) : (
                                                                        <>
                                                                            <button
                                                                                type="button"
                                                                                onClick={() => setViewerItemId(c.id)}
                                                                                className="relative block h-14 w-24 shrink-0 overflow-hidden rounded-md border border-[#E2E8F0] bg-[#0F172A]"
                                                                                title="Lihat foto bukti"
                                                                            >
                                                                                <img src={c.evidence_url} alt={`Bukti ${c.name ?? 'checklist'}`} className="h-full w-full object-cover" />
                                                                                <span className="pointer-events-none absolute inset-x-0.5 bottom-0.5 rounded bg-[#0F172A]/75 px-1 font-mono text-[7px] leading-tight text-white">
                                                                                    <span className="block truncate">GPS: {c.evidence_lat != null && c.evidence_lng != null ? `${Number(c.evidence_lat).toFixed(5)}, ${Number(c.evidence_lng).toFixed(5)}` : '-'}</span>
                                                                                </span>
                                                                            </button>
                                                                            <button
                                                                                type="button"
                                                                                onClick={() => setViewerItemId(c.id)}
                                                                                className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0F172A] transition-colors hover:border-[#1D4E9E]/40 hover:text-[#1D4E9E]"
                                                                            >
                                                                                <Eye size={13} aria-hidden="true" /> Lihat
                                                                            </button>
                                                                        </>
                                                                    )}
                                                                </div>
                                                            ) : (
                                                                <p className="text-xs text-[#8796AA]">Belum ada bukti.</p>
                                                            )}
                                                            {canManageChecklist && (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => setEvidenceRequest({ item: c, requireMarkTerpenuhi: false, notes: '' })}
                                                                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#1D4E9E]/30 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#1D4E9E] transition-colors hover:bg-[#EEF4FC]"
                                                                >
                                                                    <Camera size={13} aria-hidden="true" />
                                                                    {c.has_evidence ? 'Ganti Bukti' : 'Unggah Bukti'}
                                                                </button>
                                                            )}
                                                        </div>
                                                    </td>
                                                    <td className="px-4 py-3 align-top">
                                                        {canManageChecklist ? (
                                                            <form
                                                                onSubmit={(e) => {
                                                                    e.preventDefault();
                                                                    const sel = (
                                                                        e.currentTarget.elements.namedItem(
                                                                            'completion_status',
                                                                        ) as HTMLSelectElement
                                                                    ).value;
                                                                    if (sel === 'terpenuhi') {
                                                                        // Wajib buka modal bukti sebelum status Terpenuhi dipersist.
                                                                        setEvidenceRequest({
                                                                            item: c,
                                                                            requireMarkTerpenuhi: true,
                                                                            notes: '',
                                                                        });
                                                                        return;
                                                                    }
                                                                    setStatusDrafts((prev) => {
                                                                        const next = { ...prev };
                                                                        delete next[c.id];
                                                                        return next;
                                                                    });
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
                                                                    value={draftStatus}
                                                                    onChange={(e) => {
                                                                        const value = e.target.value;
                                                                        setStatusDrafts((prev) => ({ ...prev, [c.id]: value }));
                                                                    }}
                                                                    className="rounded-md border border-[#E2E8F0] bg-white py-1 text-xs shadow-sm focus:border-[#1D4E9E] focus:outline-none focus:ring-2 focus:ring-[#1D4E9E]/20"
                                                                >
                                                                    <option value="terpenuhi">Terpenuhi</option>
                                                                    <option value="belum">Belum</option>
                                                                    <option value="tidak_berlaku">Tidak Berlaku</option>
                                                                </select>
                                                                <button type="submit" className="text-xs font-medium text-[#1D4E9E] hover:underline">
                                                                    Simpan
                                                                </button>
                                                            </form>
                                                        ) : (
                                                            <Text type="secondary" className="text-xs">-</Text>
                                                        )}
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                            <div className="border-t border-[#E2E8F0] bg-[#F3F6FA] p-3">
                                <Text type="secondary" className="text-xs">
                                    Item kondisional tidak diwajibkan untuk semua perjalanan, hanya berlaku sesuai
                                    jenis kapal & muatan (mis. Surat Assist untuk kapal tunda/tongkang). Status{' '}
                                    <strong>Siap Berangkat</strong> membutuhkan seluruh item wajib terpenuhi (kecuali
                                    bukti bongkar muat yang baru tersedia saat penutupan), sedangkan status{' '}
                                    <strong>Selesai</strong> membutuhkan seluruh item berlaku terpenuhi, termasuk Surat
                                    Assist dan Bukti Bongkar Muat &amp; Laporan Penutupan. Menyimpan status{' '}
                                    <strong>Terpenuhi</strong> membuka modal bukti (foto JPG/PNG, foto kamera, atau
                                    PDF maks 5 MB) sebelum status disimpan.
                                </Text>
                            </div>
                        </div>
                    </div>
                )}

                                {tab === 'berkas' && (
                    <div className="space-y-5">
                        <Card
                            title="Keterkaitan Berkas Perjalanan"
                            description="Setiap berkas saling terhubung: checklist, bukti, dokumen arsip, SPAL, DSR, invoice charter, dan surat keagenan. Status di bawah dihitung dari data nyata perjalanan ini."
                            actions={
                                <div className="flex flex-wrap gap-2">
                                    <Button size="small" onClick={() => setTab('checklist')}>Buka Checklist</Button>
                                    <Button size="small" onClick={() => setTab('documents')}>Buka Dokumen</Button>
                                </div>
                            }
                        >
                            <div className="overflow-x-auto">
                                <table className="min-w-full divide-y divide-[#E2E8F0] text-sm">
                                    <thead className="bg-[#F3F6FA]">
                                        <tr>
                                            {['Berkas Terkait', 'Status', 'Bukti / Dokumen', 'Korelasi'].map((h) => (
                                                <th key={h} className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-[#5B6B82]">{h}</th>
                                            ))}
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-[#E2E8F0]">
                                        {berkasItems.map((entry) => {
                                            const c = checklistByCode[entry.code];
                                            const linked = docsByCode(entry.code);
                                            const done = c ? c.completion_status === 'terpenuhi' : linked.length > 0;
                                            return (
                                                <tr key={entry.code}>
                                                    <td className="px-3 py-2.5 font-medium text-[#0F172A]">
                                                        <span className="mr-1.5 font-mono text-[10px] text-[#8796AA]">{c?.group_code ?? '-'}</span>
                                                        {c?.name ?? linked[0]?.document_name ?? entry.label}
                                                        {c?.applicability === 'kondisional' && (
                                                            <span className="ml-1.5 rounded bg-[#F3F6FA] px-1.5 py-0.5 text-[10px] font-semibold uppercase text-[#5B6B82]">Kondisional</span>
                                                        )}
                                                    </td>
                                                    <td className="px-3 py-2.5">
                                                        <Badge tone={done ? 'success' : c?.completion_status === 'tidak_berlaku' ? 'neutral' : 'warning'} dot={false}>
                                                            {c ? (done ? 'Terpenuhi' : c.completion_status === 'tidak_berlaku' ? 'Tidak Berlaku' : 'Belum') : (done ? 'Tersedia' : 'Belum Ada')}
                                                        </Badge>
                                                    </td>
                                                    <td className="px-3 py-2.5">
                                                        <div className="flex flex-wrap items-center gap-2 text-xs">
                                                            {c?.has_evidence && c?.evidence_url && (
                                                                c.evidence_is_pdf ? (
                                                                    <a
                                                                        href={c.evidence_url}
                                                                        className="inline-flex items-center gap-1 rounded-md border border-[#1D4E9E]/30 bg-[#1D4E9E]/5 px-2 py-1 font-semibold text-[#1D4E9E] hover:bg-[#1D4E9E]/10"
                                                                        title={c.evidence_original_name || 'Unduh bukti PDF'}
                                                                    >
                                                                        <Download size={12} aria-hidden="true" /> Unduh Bukti PDF
                                                                    </a>
                                                                ) : (
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => setViewerItemId(c.id)}
                                                                        className="inline-flex items-center gap-1 rounded-md border border-[#E2E8F0] bg-white px-2 py-1 font-semibold text-[#1D4E9E] hover:border-[#1D4E9E]/40"
                                                                    >
                                                                        Lihat Bukti Foto
                                                                    </button>
                                                                )
                                                            )}
                                                            {linked.length > 0 && (
                                                                <>
                                                                    <Button
                                                                        size="small"
                                                                        icon={<Eye size={13} />}
                                                                        onClick={() => setPreviewDoc(linked[0] as PreviewDocument)}
                                                                    >
                                                                        Pratinjau
                                                                    </Button>
                                                                    <Link
                                                                        href={`/dokumen/${linked[0].id}`}
                                                                        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#1D4E9E]/30 bg-white px-2.5 text-xs font-semibold text-[#1D4E9E] transition-colors hover:bg-[#EEF4FC]"
                                                                    >
                                                                        <ExternalLink size={13} aria-hidden="true" />
                                                                        Buka Arsip ({linked.length})
                                                                    </Link>
                                                                </>
                                                            )}
                                                            {!c?.has_evidence && linked.length === 0 && <span className="text-[#8796AA]">Belum ada</span>}
                                                        </div>
                                                    </td>
                                                    <td className="px-3 py-2.5 text-xs text-[#5B6B82]">
                                                        {entry.code === 'E_KONTRAK' && (
                                                            <span>
                                                                {voyage.spal_number ? `SPAL ${voyage.spal_number}` : 'SPAL belum terbit'}
                                                                {charterInvList.length > 0 ? ` · ${charterInvList.length} invoice charter` : ''}
                                                            </span>
                                                        )}
                                                        {entry.code === 'E_SURAT_MUAT' && (
                                                            <span>
                                                                {voyage.dsr_mt ? `DSR ${formatNumber(voyage.dsr_mt)} MT` : 'DSR belum diisi'}
                                                                {voyage.dsr_date ? ` · ${formatDate(voyage.dsr_date)}` : ''}
                                                                {invKinds.includes('pelunasan') ? ' · invoice pelunasan tersedia' : ''}
                                                            </span>
                                                        )}
                                                        {entry.code === 'E_SPB' && <span>Prasyarat penerbitan SPAL & keberangkatan</span>}
                                                        {entry.code === 'E_SURAT_ASSIST' && <span>Kelengkapan penutupan perjalanan kapal tunda/tongkang</span>}
                                                        {entry.code === 'F_BUKTI_BONGKAR' && (
                                                            <span>
                                                                {c?.has_evidence ? `Bukti ${c.evidence_is_pdf ? 'PDF' : 'foto'} tersimpan` : 'Wajib bukti sebelum Selesai'}
                                                                {voyage.voyage_status === 'completed' ? ' · perjalanan selesai' : ''}
                                                            </span>
                                                        )}
                                                        {(entry.code === 'F_LAPORAN_BERANGKAT' || entry.code === 'F_LAPORAN_TIBA') && (
                                                            <span>{entry.code === 'F_LAPORAN_BERANGKAT' ? 'Terkait waktu Berangkat' : 'Terkait waktu Tiba'} · {voyage.actual_departure && entry.code === 'F_LAPORAN_BERANGKAT' ? formatDateTime(voyage.actual_departure) : voyage.actual_arrival && entry.code === 'F_LAPORAN_TIBA' ? formatDateTime(voyage.actual_arrival) : 'belum tercatat'}</span>
                                                        )}
                                                        {entry.code === 'F_BUKTI_TERIMA' && <span>Serah terima muatan dengan penerima</span>}
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        </Card>

                        {isCharterVoyage && (
                            <Card
                                title="Berkas Charter & SPAL"
                                description="Tahap charter dihitung otomatis dari berkas nyata (SPAL, invoice, DSR, keagenan, bukti penutupan)."
                                actions={voyage.spal_number ? (
                                    <div className="flex flex-wrap gap-2">
                                        <a href={`/cetak/spal/${voyage.id}?preview=1`} target="_blank" rel="noreferrer">
                                            <Button size="small" icon={<Eye size={13} />}>
                                                Pratinjau SPAL
                                            </Button>
                                        </a>
                                        <a href={`/cetak/spal/${voyage.id}`} target="_blank" rel="noreferrer">
                                            <Button type="primary" size="small" icon={<Printer size={13} />}>
                                                Cetak SPAL (PDF)
                                            </Button>
                                        </a>
                                    </div>
                                ) : undefined}
                            >
                                <Steps
                                    size="small"
                                    current={Math.max(0, charterSteps.findIndex((s) => !s.done))}
                                    items={charterSteps.map((s, idx) => ({
                                        title: s.label,
                                        description: s.detail,
                                        status: s.done ? 'finish' : charterSteps.findIndex((x) => !x.done) === idx ? 'process' : 'wait',
                                    }))}
                                />

                                <Divider style={{ margin: '16px 0 12px', borderColor: '#E2E8F0' }} />
                                <Descriptions
                                    column={{ xs: 1, sm: 2, md: 3 }}
                                    size="small"
                                    items={[
                                        { key: 'spal_number', label: 'Nomor SPAL', children: voyage.spal_number ?? 'Belum diterbitkan' },
                                        { key: 'spal_date', label: 'Tanggal SPAL', children: voyage.spal_date ? formatDate(voyage.spal_date) : '-' },
                                        { key: 'payment', label: 'Sistem Bayar', children: <span className="capitalize">{(voyage.payment_terms ?? '').replaceAll('_', ' ') || '-'}</span> },
                                        { key: 'freight', label: 'Freight', children: voyage.freight_rate ? `${formatRupiah(voyage.freight_rate)}${voyage.freight_unit === 'MT' ? ' /MT' : ' lumpsum'}` : '-' },
                                        { key: 'laytime', label: 'Laytime', children: voyage.laytime_days ? `${voyage.laytime_days} hari` : '-' },
                                        { key: 'demurrage', label: 'Demurrage', children: voyage.demurrage_per_day ? `${formatRupiah(voyage.demurrage_per_day)} /hari` : '-' },
                                        { key: 'loading', label: 'Pelabuhan Muat', children: voyage.jetty_loading ?? '-' },
                                        { key: 'discharge', label: 'Pelabuhan Bongkar', children: voyage.jetty_discharge ?? '-' },
                                        { key: 'shipper', label: 'Shipper', children: voyage.shipper ?? '-' },
                                        { key: 'consignee', label: 'Consignee', children: voyage.consignee ?? '-' },
                                        { key: 'dsr', label: 'DSR Nakhoda', children: voyage.dsr_mt ? `${formatNumber(voyage.dsr_mt)} MT${voyage.dsr_date ? ` (${formatDate(voyage.dsr_date)})` : ''}` : 'Belum diisi' },
                                        { key: 'payment_note', label: 'Catatan Pembayaran', children: voyage.payment_terms_note || '-' },
                                    ]}
                                />

                                {canEdit && (
                                    <form
                                        onSubmit={(e) => {
                                            e.preventDefault();
                                            const fd = new FormData(e.currentTarget as HTMLFormElement);
                                            router.post(`/perjalanan/${voyage.id}/charter`, {
                                                charter_stage: voyage.charter_stage || 'spal',
                                                dsr_mt: fd.get('dsr_mt') || null,
                                                dsr_date: fd.get('dsr_date') || null,
                                            }, { preserveScroll: true });
                                        }}
                                        className="mt-4 flex flex-wrap items-end gap-3 border-t border-[#E2E8F0] pt-4"
                                    >
                                        <div>
                                            <Text type="secondary" className="text-xs font-medium">DSR - Total Muatan (MT)</Text>
                                            <NumericInput name="dsr_mt" decimalPlaces={2} defaultValue={voyage.dsr_mt ?? ''} className="mt-1 block w-36 rounded-md border border-[#E2E8F0] bg-white p-2 text-sm shadow-sm focus:border-[#1D4E9E] focus:outline-none focus:ring-2 focus:ring-[#1D4E9E]/20" />
                                        </div>
                                        <div>
                                            <Text type="secondary" className="text-xs font-medium">Tanggal DSR</Text>
                                            <input name="dsr_date" type="date" defaultValue={voyage.dsr_date ?? ''} className="mt-1 block rounded-md border border-[#E2E8F0] bg-white p-2 text-sm shadow-sm focus:border-[#1D4E9E] focus:outline-none focus:ring-2 focus:ring-[#1D4E9E]/20" />
                                        </div>
                                        <Button type="primary" htmlType="submit">
                                            Simpan DSR
                                        </Button>
                                        <Text type="secondary" className="basis-full text-xs">
                                            DSR yang tersimpan di sini terhubung dengan item checklist <strong>DSR (Draft Survey Report)</strong>, invoice pelunasan, dan tahap closing.
                                        </Text>
                                    </form>
                                )}

                                <Divider style={{ margin: '16px 0 12px', borderColor: '#E2E8F0' }} />
                                <Text type="secondary" className="mb-2 block text-xs font-semibold uppercase tracking-wide">
                                    Invoice Charter Terkait SPAL {voyage.spal_number ? `· ${voyage.spal_number}` : ''}
                                </Text>
                                {(charterInvoices ?? []).length === 0 ? (
                                    <Paragraph type="secondary" className="mb-3 text-sm">Belum ada invoice charter untuk perjalanan ini.</Paragraph>
                                ) : (
                                    <ul className="space-y-1.5">
                                        {(charterInvoices ?? []).map((inv: any) => (
                                            <li key={inv.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm">
                                                <span className="font-medium text-[#0F172A]">
                                                    {inv.number}
                                                    <span className="ms-2 rounded bg-[#F3F6FA] px-1.5 py-0.5 font-mono text-[10px] uppercase text-[#5B6B82]">{inv.invoice_kind}</span>
                                                    <Text type="secondary" className="ms-2 text-xs font-normal">
                                                        {inv.fp_number ? `FP: ${inv.fp_number}` : 'FP: -'}
                                                    </Text>
                                                </span>
                                                <span className="flex flex-wrap items-center gap-2">
                                                    <Badge tone={inv.status === 'paid' ? 'success' : inv.status === 'partial' ? 'warning' : 'danger'}>
                                                        {inv.status}
                                                    </Badge>
                                                    <span className="tabular-nums text-[#0F172A]">{formatRupiah(inv.total)}</span>
                                                    {(() => {
                                                        const kindParam = inv.invoice_kind === 'pelunasan' ? 'pelunasan' : inv.invoice_kind === 'dp100' ? 'dp100' : 'dp';
                                                        const charterUrl = `/cetak/invoice-charter/${inv.id}?kind=${kindParam}`;
                                                        return (
                                                            <>
                                                                <a
                                                                    href={`${charterUrl}&preview=1`}
                                                                    target="_blank"
                                                                    rel="noreferrer"
                                                                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-2.5 text-xs font-semibold text-[#0F172A] transition-colors hover:border-[#1D4E9E]/40 hover:text-[#1D4E9E]"
                                                                >
                                                                    <Eye size={13} aria-hidden="true" /> Pratinjau
                                                                </a>
                                                                <a
                                                                    href={charterUrl}
                                                                    target="_blank"
                                                                    rel="noreferrer"
                                                                    className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#1D4E9E] px-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#173F82]"
                                                                >
                                                                    <Printer size={13} aria-hidden="true" /> Cetak
                                                                </a>
                                                            </>
                                                        );
                                                    })()}
                                                </span>
                                            </li>
                                        ))}
                                    </ul>
                                )}

                                {canEdit && voyage.spal_number && (
                                    <>
                                        <Divider style={{ margin: '16px 0 12px', borderColor: '#E2E8F0' }} />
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
                                                    className="mt-1 block w-44 rounded-md border border-[#E2E8F0] bg-white p-2 text-sm shadow-sm focus:border-[#1D4E9E] focus:outline-none focus:ring-2 focus:ring-[#1D4E9E]/20"
                                                >
                                                    <option value="dp">DP (50% / terms)</option>
                                                    <option value="dp100">DP 100% (penuh)</option>
                                                    <option value="pelunasan">Pelunasan (DSR - DP)</option>
                                                </select>
                                            </div>
                                            <div>
                                                <Text type="secondary" className="text-xs">Nomor FP (opsional)</Text>
                                                <input
                                                    value={issueInvForm.data.fp_number}
                                                    onChange={(e) => issueInvForm.setData('fp_number', e.target.value)}
                                                    placeholder="010.045-777.197.2026"
                                                    className="mt-1 block w-56 rounded-md border border-[#E2E8F0] bg-white p-2 text-sm shadow-sm focus:border-[#1D4E9E] focus:outline-none focus:ring-2 focus:ring-[#1D4E9E]/20"
                                                />
                                            </div>
                                            <PrimaryButton type="submit" disabled={issueInvForm.processing || !voyage.spal_number || !voyage.freight_rate}>
                                                Terbitkan & Cetak
                                            </PrimaryButton>
                                        </form>
                                        {!voyage.freight_rate && <Text type="secondary" className="mt-1.5 block text-xs">Isi freight pada Edit Data agar invoice charter dapat dihitung otomatis.</Text>}
                                        {issueInvForm.errors?.kind && <p className="mt-1 text-xs text-[#C0262D]">{issueInvForm.errors.kind}</p>}
                                    </>
                                )}
                            </Card>
                        )}

                        {(voyage.activity_type !== 'penumpang' || agencies.length > 0) && (
                            <Card title="Surat Penunjukan Keagenan" description="Terikat dengan pelabuhan muat/bongkar perjalanan ini dan menjadi bagian berkas charter (keagenan muat & bongkar).">
                                {agencies.length === 0 ? (
                                    <Paragraph type="secondary" className="text-sm mb-0">Belum ada surat keagenan. Surat keagenan diperlukan saat kapal memerlukan agen di pelabuhan muat/bongkar.</Paragraph>
                                ) : (
                                    <ul className="space-y-2">
                                        {agencies.map((ag: any) => (
                                            <li key={ag.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E2E8F0] px-3 py-2.5 text-sm">
                                                <div>
                                                    <p className="font-medium text-[#0F172A]">
                                                        <Text type="secondary" className="font-mono text-xs">{ag.letter_no}</Text> · {ag.agent_name}
                                                        <span className="ms-2 rounded bg-[#F3F6FA] px-1.5 py-0.5 text-[10px] font-semibold uppercase text-[#5B6B82]">
                                                            {ag.port_type === 'muat' ? 'Keagenan Muat' : ag.port_type === 'bongkar' ? 'Keagenan Bongkar' : 'Keagenan Lainnya'}
                                                        </span>
                                                    </p>
                                                    <p className="text-xs capitalize text-[#5B6B82]">
                                                        {ag.port_type} · {ag.port_name ?? '-'} · Nakhoda: {ag.captain_name ?? '-'} {ag.captain_phone ? `(${ag.captain_phone})` : ''} · GRT {ag.grt ?? '-'}
                                                    </p>
                                                </div>
                                                <div className="flex items-center gap-2 text-xs font-medium">
                                                    <a href={`/cetak/keagenan/${ag.id}`} target="_blank" rel="noreferrer" className="text-[#1D4E9E] hover:underline">Cetak</a>
                                                    <Text type="secondary">{formatDate(ag.letter_date)}</Text>
                                                    {canEdit && voyage.activity_type !== 'penumpang' && (
                                                        <Popconfirm
                                                            title="Hapus surat keagenan ini?"
                                                            onConfirm={() => router.delete(`/perjalanan/${voyage.id}/keagenan/${ag.id}`, { preserveScroll: true })}
                                                        >
                                                            <button type="button" className="text-[#C0262D] hover:underline">Hapus</button>
                                                        </Popconfirm>
                                                    )}
                                                </div>
                                            </li>
                                        ))}
                                    </ul>
                                )}
                                {canEdit && voyage.activity_type !== 'penumpang' && (
                                    <form
                                        onSubmit={(e) => {
                                            e.preventDefault();
                                            const fd = new FormData(e.currentTarget as HTMLFormElement);
                                            router.post(`/perjalanan/${voyage.id}/keagenan`, Object.fromEntries(fd), {
                                                preserveScroll: true,
                                                onSuccess: () => (e.currentTarget as HTMLFormElement).reset(),
                                            });
                                        }}
                                        className="mt-4 grid grid-cols-2 gap-3 border-t border-[#E2E8F0] pt-4 md:grid-cols-4"
                                    >
                                        <div>
                                            <Text type="secondary" className="text-xs font-medium">Jenis Pelabuhan *</Text>
                                            <select name="port_type" className="mt-1 block w-full rounded-md border border-[#E2E8F0] bg-white p-2 text-sm shadow-sm focus:border-[#1D4E9E] focus:outline-none focus:ring-2 focus:ring-[#1D4E9E]/20">
                                                <option value="muat">Muat</option>
                                                <option value="bongkar">Bongkar</option>
                                                <option value="lainnya">Lainnya</option>
                                            </select>
                                        </div>
                                        <div>
                                            <Text type="secondary" className="text-xs font-medium">Nama Pelabuhan</Text>
                                            <input name="port_name" className="mt-1 block w-full rounded-md border border-[#E2E8F0] bg-white p-2 text-sm shadow-sm focus:border-[#1D4E9E] focus:outline-none focus:ring-2 focus:ring-[#1D4E9E]/20" />
                                        </div>
                                        <div>
                                            <Text type="secondary" className="text-xs font-medium">Agen *</Text>
                                            <input name="agent_name" required className="mt-1 block w-full rounded-md border border-[#E2E8F0] bg-white p-2 text-sm shadow-sm focus:border-[#1D4E9E] focus:outline-none focus:ring-2 focus:ring-[#1D4E9E]/20" />
                                        </div>
                                        <div>
                                            <Text type="secondary" className="text-xs font-medium">Alamat Agen</Text>
                                            <input name="agent_address" className="mt-1 block w-full rounded-md border border-[#E2E8F0] bg-white p-2 text-sm shadow-sm focus:border-[#1D4E9E] focus:outline-none focus:ring-2 focus:ring-[#1D4E9E]/20" />
                                        </div>
                                        <div>
                                            <Text type="secondary" className="text-xs font-medium">Nakhoda</Text>
                                            <input name="captain_name" className="mt-1 block w-full rounded-md border border-[#E2E8F0] bg-white p-2 text-sm shadow-sm focus:border-[#1D4E9E] focus:outline-none focus:ring-2 focus:ring-[#1D4E9E]/20" />
                                        </div>
                                        <div>
                                            <Text type="secondary" className="text-xs font-medium">HP Nakhoda</Text>
                                            <input name="captain_phone" className="mt-1 block w-full rounded-md border border-[#E2E8F0] bg-white p-2 text-sm shadow-sm focus:border-[#1D4E9E] focus:outline-none focus:ring-2 focus:ring-[#1D4E9E]/20" />
                                        </div>
                                        <div>
                                            <Text type="secondary" className="text-xs font-medium">Tanggal Surat</Text>
                                            <input name="letter_date" type="date" className="mt-1 block w-full rounded-md border border-[#E2E8F0] bg-white p-2 text-sm shadow-sm focus:border-[#1D4E9E] focus:outline-none focus:ring-2 focus:ring-[#1D4E9E]/20" />
                                        </div>
                                        <div className="flex items-end">
                                            <Button type="primary" htmlType="submit">
                                                Terbitkan Surat
                                            </Button>
                                        </div>
                                    </form>
                                )}
                            </Card>
                        )}

                        <Card title="Dokumen Berkas Perjalanan" description="Dokumen tertaut perjalanan ini (arsip terpadu) yang menjadi bukti pendukung berkas di atas.">
                            {documents.length === 0 ? (
                                <Paragraph type="secondary" className="text-sm mb-0">Belum ada dokumen tertaut. Gunakan tab Dokumen untuk menautkan.</Paragraph>
                            ) : (
                                <ul className="grid grid-cols-1 gap-2 md:grid-cols-2">
                                    {documents.map((d: any) => (
                                        <li key={d.id} className="flex items-center justify-between gap-2 rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm">
                                            <div className="min-w-0">
                                                <Link href={`/dokumen/${d.id}`} className="block min-w-0 truncate font-medium text-[#0F172A] hover:text-[#1D4E9E]">
                                                    {d.document_name}
                                                </Link>
                                                <Text type="secondary" className="text-xs">
                                                    {d.group_code ?? '-'} · {d.requirement_code || 'tanpa kode'} · {d.verification_status}
                                                </Text>
                                            </div>
                                            <div className="ms-auto flex shrink-0 items-center gap-2">
                                                {typeof d.has_preview !== 'undefined' && d.has_preview && (
                                                    <Button size="small" icon={<Eye size={13} />} onClick={() => setPreviewDoc(d as PreviewDocument)}>
                                                        Pratinjau
                                                    </Button>
                                                )}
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
                                            <div key={k as string} className="rounded-lg bg-[#F3F6FA] p-3">
                                                <Text type="secondary" className="text-xs uppercase tracking-wide">{k}</Text>
                                                <p className="mt-0.5 text-xl font-semibold tabular-nums text-[#0F172A]">
                                                    {v == null ? '-' : formatNumber(Number(v))}
                                                </p>
                                            </div>
                                        ))}
                                    </div>
                                    {canEdit && (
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
                                            className="mt-4 flex flex-wrap items-end gap-2 border-t border-[#E2E8F0] pt-4"
                                        >
                                            <div>
                                                <Text type="secondary" className="text-xs font-medium">Jenis Log</Text>
                                                <select name="type" className="mt-1 block rounded-md border border-[#E2E8F0] bg-white p-2 text-sm shadow-sm focus:border-[#1D4E9E] focus:outline-none focus:ring-2 focus:ring-[#1D4E9E]/20">
                                                    <option value="keberangkatan">Keberangkatan (jumlah naik)</option>
                                                    <option value="kedatangan">Kedatangan (jumlah turun)</option>
                                                    <option value="batal">Pembatalan tiket</option>
                                                    <option value="perubahan_jumlah">Perubahan jumlah</option>
                                                </select>
                                            </div>
                                            <div>
                                                <Text type="secondary" className="text-xs font-medium">Jumlah</Text>
                                                <NumericInput name="count" min={0} className="mt-1 block w-28 rounded-md border border-[#E2E8F0] bg-white p-2 text-sm shadow-sm focus:border-[#1D4E9E] focus:outline-none focus:ring-2 focus:ring-[#1D4E9E]/20" />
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
                                        <div key={c.id} className="rounded-lg border border-[#E2E8F0] p-3 text-sm">
                                            <p className="font-semibold capitalize text-[#0F172A]">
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
                                        <li key={a.id} className="rounded-lg border border-[#E2E8F0] p-3">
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
                                            <p className="mt-1.5 text-xs text-[#5B6B82]">{a.approver_name} · persetujuan internal</p>
                                            {a.comments && <p className="mt-1 text-sm italic text-[#0F172A]">"{a.comments}"</p>}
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
                            <div className="rounded-lg border border-[#E2E8F0] p-3 text-sm">
                                <p className="font-medium text-[#0F172A]">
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
                                        color: isBackward ? '#B45309' : '#1D4E9E',
                                        children: (
                                            <div>
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <p className="text-sm font-semibold text-[#0F172A]">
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
                                                        <span className="rounded bg-[#F3F6FA] px-2 py-0.5 font-medium text-[#0F172A]">
                                                            {fromLabel}
                                                        </span>
                                                        <Text type="secondary">menjadi</Text>
                                                        <span className="rounded bg-[#1D4E9E]/10 px-2 py-0.5 font-semibold text-[#1D4E9E]">
                                                            {toLabel}
                                                        </span>
                                                    </div>
                                                )}
                                                {reason && (
                                                    <p className="mt-1.5 rounded bg-[#F3F6FA]/80 px-2.5 py-1.5 text-xs text-[#0F172A]">
                                                        <Text type="secondary" className="font-semibold">Alasan: </Text>
                                                        {reason}
                                                    </p>
                                                )}
                                                <p className="mt-1 text-xs text-[#5B6B82]">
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
                            <Link href="/operasional" className="text-xs font-semibold text-[#1D4E9E] hover:underline">
                                Buka Operations
                            </Link>
                        }
                    >
                        <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#5B6B82]">Baseline Kapal</p>
                                <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-[#0F172A]">
                                    {vesselFuelBaseline > 0 ? `${formatNumber(vesselFuelBaseline, 1)} L/jam` : '-'}
                                </p>
                                <p className="text-[11px] text-[#5B6B82]">Fleet Management</p>
                            </div>
                            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#5B6B82]">Total Konsumsi</p>
                                <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-[#0F172A]">
                                    {formatNumber(totalFuelLiters, 2)} L
                                </p>
                                <p className="text-[11px] text-[#5B6B82]">{fuelLogs.length} log tercatat</p>
                            </div>
                            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#5B6B82]">Total Biaya</p>
                                <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-[#0F172A]">
                                    {formatRupiah(totalFuelCost)}
                                </p>
                                <p className="text-[11px] text-[#5B6B82]">Akumulasi log perjalanan</p>
                            </div>
                            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#5B6B82]">Anomali</p>
                                <p className={`mt-1 font-mono text-lg font-semibold tabular-nums ${fuelAnomalyCount > 0 ? 'text-[#C0262D]' : 'text-[#15803D]'}`}>
                                    {fuelAnomalyCount}
                                </p>
                                <p className="text-[11px] text-[#5B6B82]">Konsumsi Tidak Normal</p>
                            </div>
                        </div>

                        {vesselFuelBaseline <= 0 && (
                            <div className="mb-4 flex flex-wrap items-center gap-2 rounded-xl border border-[#B45309]/25 bg-[#B45309]/5 p-3 text-xs text-[#B45309]">
                                <span>Baseline BBM kapal belum ditetapkan di menu Armada Kapal, sehingga analisis konsumsi belum akurat.</span>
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
                                        <tr className="border-b border-[#E2E8F0] font-mono text-[10px] uppercase tracking-[0.12em] text-[#5B6B82]">
                                            <th className="py-2 pr-3">Tanggal</th>
                                            <th className="py-2 pr-3">Rute & Muatan</th>
                                            <th className="py-2 pr-3 text-right">Konsumsi</th>
                                            <th className="py-2 pr-3 text-right">L/Jam</th>
                                            <th className="py-2 pr-3">Status</th>
                                            <th className="py-2 pr-3 text-right">Biaya</th>
                                            <th className="py-2">Catatan</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-[#E2E8F0]">
                                        {fuelLogs.map((log) => (
                                            <tr key={log.id} className="align-top">
                                                <td className="py-2.5 pr-3 whitespace-nowrap text-xs text-[#0F172A]">{formatDate(log.trip_date)}</td>
                                                <td className="py-2.5 pr-3">
                                                    <p className="text-xs font-medium text-[#0F172A]">{log.route}</p>
                                                    <p className="mt-0.5 text-[10.5px] text-[#5B6B82]">
                                                        {log.cargo_type ? String(log.cargo_type).replaceAll('_', ' ') : 'Tanpa muatan'}
                                                        {log.distance_nm ? ` • ${formatNumber(log.distance_nm, 1)} mil` : ''}
                                                    </p>
                                                </td>
                                                <td className="py-2.5 pr-3 text-right font-mono text-xs tabular-nums text-[#0F172A]">
                                                    {formatNumber(log.liters, 2)} L
                                                    <p className="text-[10px] font-normal text-[#5B6B82]">{formatNumber(log.duration_hours, 2)} jam</p>
                                                </td>
                                                <td className="py-2.5 pr-3 text-right font-mono text-xs tabular-nums text-[#0F172A]">
                                                    {formatNumber(log.lph, 1)}
                                                    <p className="text-[10px] font-normal text-[#5B6B82]">
                                                        baseline {log.baseline_lph ? formatNumber(log.baseline_lph, 1) : '-'}
                                                    </p>
                                                </td>
                                                <td className="py-2.5 pr-3">
                                                    <Badge tone={FUEL_ANALYSIS_TONES[log.analysis_status] ?? 'neutral'}>
                                                        {FUEL_ANALYSIS_LABELS[log.analysis_status] ?? log.analysis_status}
                                                    </Badge>
                                                    {log.analysis_diff_pct !== null && log.analysis_diff_pct !== undefined && (
                                                        <p className="mt-1 font-mono text-[10px] text-[#5B6B82]">
                                                            {Number(log.analysis_diff_pct) > 0 ? '+' : ''}
                                                            {formatNumber(log.analysis_diff_pct, 1)}%
                                                        </p>
                                                    )}
                                                </td>
                                                <td className="py-2.5 pr-3 text-right font-mono text-xs tabular-nums text-[#0F172A]">
                                                    {formatRupiah(log.cost)}
                                                </td>
                                                <td className="py-2.5 text-xs text-[#5B6B82]">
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
                                        <li key={b.id} className="flex items-center justify-between rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm">
                                            <span className="font-medium text-[#0F172A]">{b.number} · {b.category}</span>
                                            <span className="tabular-nums text-[#0F172A]">{formatRupiah(b.total)}</span>
                                        </li>
                                    ))}
                                </ul>
                                <Divider style={{ margin: '16px 0', borderColor: '#E2E8F0' }} />
                                <div className="flex items-center justify-between">
                                    <span className="text-sm font-semibold text-[#0F172A]">Total Biaya</span>
                                    <span className="text-lg font-semibold tabular-nums text-[#1D4E9E]">
                                        {formatRupiah(expenses.total)}
                                    </span>
                                </div>
                            </>
                        )}
                    </Card>
                )}

                                {tab === 'reports' && (
                    <VoyageReportTab
                        voyage={voyage}
                        relationships={relationships}
                        cargo={cargo}
                        checklists={checklists}
                        documents={documents}
                        events={events}
                        approvals={approvals}
                        expenses={expenses}
                        fuelLogs={fuelLogs}
                        demurrage={demurrage}
                        charterInvoices={charterInvoices ?? []}
                        agency={agency ?? []}
                        crew={crew}
                        statusOptions={statusOptions}
                    />
                )}
</Skeleton>

            <Modal show={modal === 'approve'} onClose={() => setModal(null)} maxWidth="md">
                <form onSubmit={submitApprove} className="p-6">
                    <h2 className="text-lg font-semibold text-[#0F172A]">Keputusan Persetujuan Internal</h2>
                    <p className="mt-1 text-sm text-[#5B6B82]">
                        Keputusan tercatat di histori & audit trail. Bukan persetujuan otoritas.
                    </p>
                    <div className="mt-4">
                        <label className="text-sm font-medium text-[#0F172A]">Keputusan</label>
                        <select
                            value={approveForm.data.decision}
                            onChange={(e) => approveForm.setData('decision', e.target.value)}
                            className="mt-1 block w-full rounded-md border border-[#E2E8F0] bg-white p-2 text-sm shadow-sm focus:border-[#1D4E9E] focus:outline-none focus:ring-2 focus:ring-[#1D4E9E]/20"
                        >
                            <option value="approved">Approve - Setujui</option>
                            <option value="revision_required">Request Revision - Minta Revisi</option>
                            <option value="rejected">Reject - Tolak</option>
                        </select>
                    </div>
                    <div className="mt-4">
                        <label className="text-sm font-medium text-[#0F172A]">Komentar *</label>
                        <textarea
                            value={approveForm.data.comments}
                            onChange={(e) => approveForm.setData('comments', e.target.value)}
                            rows={3}
                            className="mt-1 block w-full rounded-md border border-[#E2E8F0] bg-white p-2 text-sm shadow-sm focus:border-[#1D4E9E] focus:outline-none focus:ring-2 focus:ring-[#1D4E9E]/20"
                        />
                        {approveForm.errors.comments && (
                            <p className="mt-1 text-xs text-[#C0262D]">{approveForm.errors.comments}</p>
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
                    <h2 className="text-lg font-semibold text-[#0F172A]">Catat Persetujuan Eksternal</h2>
                    <p className="mt-1 text-sm text-[#5B6B82]">
                        Wajib melampirkan bukti sah (berkas dari otoritas/agen/penerima).
                    </p>
                    <div className="mt-4">
                        <label className="text-sm font-medium text-[#0F172A]">Lampiran Bukti *</label>
                        <input
                            type="file"
                            accept=".pdf,.jpg,.jpeg,.png"
                            onChange={(e) => externalForm.setData('evidence', e.target.files?.[0] ?? null)}
                            className="mt-1 block w-full text-sm text-[#5B6B82] file:mr-3 file:rounded-lg file:border-0 file:bg-[#F3F6FA] file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-[#0F172A] hover:file:bg-[#E2E8F0]"
                        />
                    </div>
                    <div className="mt-4">
                        <label className="text-sm font-medium text-[#0F172A]">Sumber / Keterangan *</label>
                        <input
                            value={externalForm.data.source_note}
                            onChange={(e) => externalForm.setData('source_note', e.target.value)}
                            placeholder="mis. Surat Persetujuan KSOP Samarinda No. ..."
                            className="mt-1 block w-full rounded-md border border-[#E2E8F0] bg-white p-2 text-sm shadow-sm focus:border-[#1D4E9E] focus:outline-none focus:ring-2 focus:ring-[#1D4E9E]/20"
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
                    <h2 className="text-lg font-semibold text-[#0F172A]">Perbarui Progres Perjalanan</h2>
                    <p className="mt-1 text-sm text-[#5B6B82]">
                        Status saat ini: <strong>{voyageStatusLabel(voyage.voyage_status, statusOptions, voyage.status_label)}</strong>.
                    </p>

                    {statusFormError && (
                        <div className="mt-3 rounded-md border border-[#C0262D]/25 bg-[#C0262D]/5 p-3 text-xs font-medium text-[#C0262D]">
                            {statusFormError}
                        </div>
                    )}

                    <div className="mt-4 grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_240px]">
                        <div className="min-w-0 space-y-4">
                            <div>
                                <label className="text-sm font-medium text-[#0F172A]">Pindah ke / Status Baru</label>
                                <select
                                    value={statusForm.data.to}
                                    onChange={(e) => {
                                        setNextStatus(e.target.value);
                                        statusForm.setData('to', e.target.value);
                                        statusForm.clearErrors();
                                    }}
                                    className="mt-1 block w-full rounded-md border border-[#E2E8F0] bg-white p-2 text-sm shadow-sm focus:border-[#1D4E9E] focus:outline-none focus:ring-2 focus:ring-[#1D4E9E]/20"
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
                                    <label className="text-sm font-medium text-[#0F172A]">Ketik status</label>
                                    <input
                                        value={statusForm.data.custom_status}
                                        onChange={(e) => statusForm.setData('custom_status', e.target.value)}
                                        placeholder="Ketik status"
                                        className="mt-1 block w-full rounded-md border border-[#E2E8F0] bg-white p-2 text-sm shadow-sm focus:border-[#1D4E9E] focus:outline-none focus:ring-2 focus:ring-[#1D4E9E]/20"
                                    />
                                    <p className="mt-1 text-[11px] text-[#5B6B82]">Status baru akan disimpan dan muncul di dropdown status berikutnya.</p>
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
                                <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                                    <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-[#5B6B82]">Standby di Area Pengisian BBM</p>
                                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                                        <div>
                                            <label className="text-xs font-medium text-[#5B6B82]">Durasi Standby (menit) *</label>
                                            <input
                                                type="number"
                                                min={1}
                                                value={statusForm.data.standby_duration_minutes}
                                                onChange={(e) => statusForm.setData('standby_duration_minutes', e.target.value)}
                                                className="mt-1 block w-full rounded-md border border-[#E2E8F0] bg-white p-2 text-sm shadow-sm focus:border-[#1D4E9E] focus:outline-none"
                                                placeholder="mis. 60"
                                            />
                                        </div>
                                        <div>
                                            <label className="text-xs font-medium text-[#5B6B82]">Latitude *</label>
                                            <input
                                                type="number"
                                                step="0.000001"
                                                value={statusForm.data.lat}
                                                onChange={(e) => statusForm.setData('lat', e.target.value)}
                                                className="mt-1 block w-full rounded-md border border-[#E2E8F0] bg-white p-2 text-sm shadow-sm focus:border-[#1D4E9E] focus:outline-none"
                                                placeholder="mis. -0.502000"
                                            />
                                        </div>
                                        <div>
                                            <label className="text-xs font-medium text-[#5B6B82]">Longitude *</label>
                                            <input
                                                type="number"
                                                step="0.000001"
                                                value={statusForm.data.lng}
                                                onChange={(e) => statusForm.setData('lng', e.target.value)}
                                                className="mt-1 block w-full rounded-md border border-[#E2E8F0] bg-white p-2 text-sm shadow-sm focus:border-[#1D4E9E] focus:outline-none"
                                                placeholder="mis. 117.153000"
                                            />
                                        </div>
                                    </div>
                                    <CoordinateActions
                                        className="mt-3"
                                        vesselLat={voyage.vessel_last_lat}
                                        vesselLng={voyage.vessel_last_lng}
                                        vesselPositionAt={voyage.vessel_last_position_at}
                                        disabled={statusForm.processing}
                                        onSelect={(lat, lng) => {
                                            statusForm.setData({ ...statusForm.data, lat, lng });
                                        }}
                                    />
                                    <div className="mt-3">
                                        <p className="mb-1.5 text-xs font-medium text-[#5B6B82]">Peta Titik Lokasi</p>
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
                                    <p className="mt-2 text-[11px] text-[#5B6B82]">
                                        Titik lokasi dapat diambil dari koordinat HP (Gunakan lokasi saat ini) atau posisi terakhir kapal/AIS.
                                        Titik lokasi kapal akan diperbarui otomatis saat status disimpan.
                                    </p>
                                </div>
                            )}

                            {targetNeedsVesselFilling && (
                                <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                                    <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-[#5B6B82]">Pengisian Vessel</p>
                                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                        <div>
                                            <label className="text-xs font-medium text-[#5B6B82]">Durasi Pengisian Vessel (menit) *</label>
                                            <input
                                                type="number"
                                                min={1}
                                                value={statusForm.data.vessel_filling_duration_minutes}
                                                onChange={(e) => statusForm.setData('vessel_filling_duration_minutes', e.target.value)}
                                                className="mt-1 block w-full rounded-md border border-[#E2E8F0] bg-white p-2 text-sm shadow-sm focus:border-[#1D4E9E] focus:outline-none"
                                                placeholder="mis. 30"
                                            />
                                        </div>
                                        <div className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#5B6B82]">
                                            <p className="font-semibold text-[#0F172A]">Waktu nyata perubahan progres</p>
                                            <p className="mt-1">
                                                Waktu mulai pengisian vessel tercatat otomatis oleh sistem saat progres disimpan
                                                {voyage.vessel_filling_started_at ? ` (tercatat terakhir: ${formatDateTime(voyage.vessel_filling_started_at)})` : ''}.
                                            </p>
                                        </div>
                                    </div>
                                </div>
                            )}

                            {targetAllowsReporting && !targetNeedsStandby && (
                                <div className="rounded-xl border border-[#E2E8F0] p-3">
                                    <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-[#5B6B82]">Laporan Perjalanan / Perbarui Titik Lokasi (opsional)</p>
                                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                        <div>
                                            <label className="text-xs font-medium text-[#5B6B82]">Latitude</label>
                                            <input
                                                type="number"
                                                step="0.000001"
                                                value={statusForm.data.lat}
                                                onChange={(e) => statusForm.setData('lat', e.target.value)}
                                                className="mt-1 block w-full rounded-md border border-[#E2E8F0] bg-white p-2 text-sm shadow-sm focus:border-[#1D4E9E] focus:outline-none"
                                            />
                                        </div>
                                        <div>
                                            <label className="text-xs font-medium text-[#5B6B82]">Longitude</label>
                                            <input
                                                type="number"
                                                step="0.000001"
                                                value={statusForm.data.lng}
                                                onChange={(e) => statusForm.setData('lng', e.target.value)}
                                                className="mt-1 block w-full rounded-md border border-[#E2E8F0] bg-white p-2 text-sm shadow-sm focus:border-[#1D4E9E] focus:outline-none"
                                            />
                                        </div>
                                    </div>
                                    <CoordinateActions
                                        className="mt-3"
                                        vesselLat={voyage.vessel_last_lat}
                                        vesselLng={voyage.vessel_last_lng}
                                        vesselPositionAt={voyage.vessel_last_position_at}
                                        disabled={statusForm.processing}
                                        onSelect={(lat, lng) => {
                                            statusForm.setData({ ...statusForm.data, lat, lng });
                                        }}
                                    />
                                    <div className="mt-3">
                                        <p className="mb-1.5 text-xs font-medium text-[#5B6B82]">Peta Titik Lokasi</p>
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
                                <label className="text-sm font-medium text-[#0F172A]">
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
                                    className="mt-1 block w-full rounded-md border border-[#E2E8F0] bg-white p-2 text-sm shadow-sm focus:border-[#1D4E9E] focus:outline-none focus:ring-2 focus:ring-[#1D4E9E]/20"
                                />
                            </div>

                            <VoyagePreparationChecklist
                                items={selectedPreparationChecklist as any}
                                values={{
                                    standby_duration_minutes: statusForm.data.standby_duration_minutes,
                                    vessel_filling_duration: statusForm.data.vessel_filling_duration_minutes,
                                    lat: statusForm.data.lat,
                                    lng: statusForm.data.lng,
                                    note: statusForm.data.note,
                                    custom_status: statusForm.data.custom_status,
                                }}
                            />
                        </div>

                        <div className="min-w-0 lg:relative">
                            <div className="flex flex-col rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 lg:absolute lg:inset-0">
                                <p className="mb-2 shrink-0 text-xs font-semibold uppercase tracking-wide text-[#5B6B82]">Progress Perjalanan</p>
                                <div className="min-h-0 flex-1 overflow-y-auto pr-1 [scrollbar-width:thin]">
                                    <VoyageProgressSteps
                                        statusOptions={statusOptions}
                                        currentStatus={voyage.voyage_status}
                                        checklistSummary={checklistSummary}
                                        checklistTitle="Checklist & Progres"
                                    />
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

            <ChecklistEvidenceModal
                show={evidenceRequest !== null}
                onClose={() => {
                    if (evidenceRequest?.requireMarkTerpenuhi) {
                        const itemId = evidenceRequest.item?.id;
                        if (itemId !== undefined) {
                            setStatusDrafts((prev) => {
                                const next = { ...prev };
                                delete next[itemId];
                                return next;
                            });
                        }
                    }
                    setEvidenceRequest(null);
                }}
                onSaved={() => {
                    const itemId = evidenceRequest?.item?.id;
                    if (itemId !== undefined) {
                        setStatusDrafts((prev) => {
                            const next = { ...prev };
                            delete next[itemId];
                            return next;
                        });
                    }
                }}
                voyageId={voyage.id}
                voyageCode={voyage.voyage_code}
                item={evidenceRequest?.item ?? null}
                notes={evidenceRequest?.notes ?? ''}
                requireMarkTerpenuhi={Boolean(evidenceRequest?.requireMarkTerpenuhi)}
            />

            <EvidenceViewerModal
                show={viewerItem !== null}
                onClose={() => setViewerItemId(null)}
                item={viewerItem}
                voyageCode={voyage.voyage_code}
            />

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

            <DocumentPreviewModal
                show={Boolean(previewDoc)}
                document={previewDoc}
                onClose={() => setPreviewDoc(null)}
            />
            </div>
        </AuthenticatedLayout>
    );
}
