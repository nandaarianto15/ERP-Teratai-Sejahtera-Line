import ChecklistStatusSheet from '@/Components/kapten-mobile/ChecklistStatusSheet';
import VoyageUpdateSheet from '@/Components/kapten-mobile/VoyageUpdateSheet';
import {
    CARD_CLASS,
    PRIMARY_BTN,
    StatusPill,
    cn,
    toMobileTone,
    type MobileTone,
} from '@/Components/kapten-mobile/ui';
import DocumentPreviewModal, { type PreviewDocument } from '@/Components/DocumentPreviewModal';
import EvidenceViewerModal from '@/Components/voyage/EvidenceViewerModal';
import VoyageProgressSteps from '@/Components/VoyageProgressSteps';
import VoyageReportTab from '@/Components/voyage/VoyageReportTab';
import {
    VOYAGE_STATUS_TONES,
    resolveVoyageStatusLabel,
} from '@/Components/voyage/voyageStatus';
import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { formatDate, formatDateTime, formatNumber, formatRupiah } from '@/lib/format';
import { type PageProps } from '@/types';
import { Head, Link, usePage } from '@inertiajs/react';
import {
    Anchor,
    ArrowLeft,
    CalendarDays,
    CheckCircle2,
    ChevronDown,
    Clock3,
    Download,
    ExternalLink,
    Eye,
    FileStack,
    FileText,
    Fuel,
    GitCommitVertical,
    ListChecks,
    MapPin,
    Printer,
    RefreshCw,
    ShieldCheck,
    Ship,
    Users,
    Wallet,
} from 'lucide-react';
import { ReactNode, useState } from 'react';

interface VoyageShowActions {
    can_update?: boolean;
    can_edit?: boolean;
    is_kapten_only?: boolean;
    can_transition?: boolean;
    can_approve?: boolean;
    can_confirm_external?: boolean;
}

const CHECK_TONES: Record<string, MobileTone> = {
    terpenuhi: 'success',
    belum: 'danger',
    tidak_berlaku: 'neutral',
};

const FUEL_TONES: Record<string, MobileTone> = {
    normal: 'success',
    waspada: 'warning',
    tidak_normal: 'danger',
};

const FUEL_LABELS: Record<string, string> = {
    normal: 'Normal',
    waspada: 'Waspada',
    tidak_normal: 'Tidak Normal',
};

const VERIFY_LABELS: Record<string, string> = {
    missing: 'Belum Ada',
    draft: 'Draf',
    uploaded: 'Terunggah',
    under_review: 'Sedang Ditinjau',
    revision_required: 'Perlu Revisi',
    verified: 'Terverifikasi',
    rejected: 'Ditolak',
    archived: 'Diarsipkan',
};

function checklistLabel(status: string | null | undefined): string {
    if (status === 'terpenuhi') return 'Terpenuhi';
    if (status === 'tidak_berlaku') return 'Tidak Berlaku';
    return 'Belum Terpenuhi';
}

function Field({ label, children }: { label: string; children: ReactNode }) {
    return (
        <div className="min-w-0">
            <dt className="font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-[#5B6B82]">{label}</dt>
            <dd className="mt-0.5 break-words text-sm font-semibold leading-snug text-[#0B223D]">{children}</dd>
        </div>
    );
}

/** Kartu section mobile yang ringkas. */
function Panel({
    title,
    description,
    icon,
    children,
}: {
    title: string;
    description?: string;
    icon?: ReactNode;
    children: ReactNode;
}) {
    return (
        <section className={cn(CARD_CLASS, 'p-4')}>
            <div className="flex items-start gap-2.5">
                {icon && (
                    <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#EEF4FC] text-[#1D4E9E]">
                        {icon}
                    </span>
                )}
                <div className="min-w-0">
                    <h3 className="text-base font-bold leading-snug text-[#0B223D]">{title}</h3>
                    {description && <p className="mt-0.5 text-xs leading-snug text-[#5B6B82]">{description}</p>}
                </div>
            </div>
            <div className="mt-3">{children}</div>
        </section>
    );
}

/** Accordion dengan animasi buka-tutup halus (grid-template-rows). */
function Accordion({ open, children }: { open: boolean; children: ReactNode }) {
    return (
        <div
            className={cn(
                'grid transition-all duration-300 ease-out',
                open ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0',
            )}
            aria-hidden={!open}
        >
            <div className="overflow-hidden">{children}</div>
        </div>
    );
}

function EmptyNote({ children = 'Belum ada data.' }: { children?: ReactNode }) {
    return (
        <p className="rounded-xl border border-dashed border-[#E2E8F0] bg-[#F6F9FD] px-3.5 py-3 text-sm text-[#5B6B82]">
            {children}
        </p>
    );
}

export default function KaptenVoyageShow({
    voyage,
    relationships = [],
    cargo = [],
    checklists = [],
    documents = [],
    agency = [],
    charterInvoices = [],
    events = [],
    approvals = [],
    expenses,
    actions = {},
    fuelLogs = [],
    demurrage,
    crew = [],
    statusOptions = [],
}: {
    voyage: Record<string, any>;
    relationships?: Array<Record<string, any>>;
    cargo?: Array<Record<string, any>>;
    checklists?: Array<Record<string, any>>;
    documents?: Array<Record<string, any>>;
    agency?: Array<Record<string, any>>;
    charterInvoices?: Array<Record<string, any>>;
    events?: Array<Record<string, any>>;
    approvals?: Array<Record<string, any>>;
    expenses?: { bills: Array<Record<string, any>>; total: number };
    actions?: VoyageShowActions;
    fuelLogs?: Array<Record<string, any>>;
    demurrage?: Record<string, any> | null;
    crew?: Array<Record<string, any>>;
    statusOptions?: Array<{ code: string; label: string }>;
}) {
    const page = usePage<PageProps>();
    const queryString = (page.url ?? '').split('#')[0].split('?')[1] ?? '';
    const [updateOpen, setUpdateOpen] = useState<boolean>(
        () => new URLSearchParams(queryString).get('update') === '1',
    );
    const [tab, setTab] = useState<string>('overview');
    const [checklistOpenId, setChecklistOpenId] = useState<number | null>(null);
    const [checklistTarget, setChecklistTarget] = useState<Record<string, any> | null>(null);
    const [viewerItem, setViewerItem] = useState<Record<string, any> | null>(null);
    const [previewDoc, setPreviewDoc] = useState<PreviewDocument | null>(null);

    const currentStatus = String(voyage.voyage_status ?? '');
    const options: Array<{ code: string; label: string }> = Array.isArray(voyage.status_options)
        ? voyage.status_options
        : statusOptions;
    const currentLabel = resolveVoyageStatusLabel(currentStatus, options, voyage.status_label);
    const canUpdate = Boolean(actions.can_transition ?? actions.can_update);
    const canManageChecklist = Boolean(actions.can_update);
    const checklistSummary = voyage.checklist_summary ?? null;
    const applicableChecklists = checklists.filter((item) => item.applicability !== 'tidak_berlaku');
    const checklistDone = Number(
        checklistSummary?.applicable_done ??
            applicableChecklists.filter((item) => item.completion_status === 'terpenuhi').length,
    );
    const checklistTotal = Number(checklistSummary?.applicable_total ?? applicableChecklists.length);
    const checklistPercent = checklistTotal > 0 ? Math.min(100, Math.round((checklistDone / checklistTotal) * 100)) : 0;

    const cargoWeight = cargo.reduce((sum, item) => sum + Number(item.weight_ton ?? 0), 0);
    const totalFuelLiters = fuelLogs.reduce((sum, item) => sum + Number(item.liters ?? 0), 0);
    const totalFuelCost = fuelLogs.reduce((sum, item) => sum + Number(item.cost ?? 0), 0);
    const fuelAnomalyCount = fuelLogs.filter((item) => item.analysis_status === 'tidak_normal').length;
    const fuelWarningCount = fuelLogs.filter((item) => item.analysis_status === 'waspada').length;
    const bills = expenses?.bills ?? [];
    const expensesTotal = Number(expenses?.total ?? 0);
    const invoiceTotal = charterInvoices.reduce((sum, inv) => sum + Number(inv.total ?? 0), 0);
    const charterInvList = charterInvoices ?? [];
    const agencies = agency ?? [];
    const invKinds = charterInvList.map((i: any) => i.invoice_kind);
    const isCharterVoyage = Boolean(voyage.spal_number || voyage.freight_rate || charterInvList.length || voyage.payment_terms);
    const checklistByCode: Record<string, any> = {};
    checklists.forEach((c: any) => {
        if (c.code) checklistByCode[c.code] = c;
    });
    const docsByCode = (code?: string | null) => documents.filter((d: any) => code && d.requirement_code === code);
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
            detail: invKinds.includes('pelunasan') ? 'Invoice terbit' : voyage.dsr_mt ? 'Siap diterbitkan' : 'Butuh DSR',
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
    const externalLabel =
        voyage.external_approval_status === 'terkonfirmasi'
            ? 'Terkonfirmasi'
            : voyage.external_approval_status === 'menunggu'
              ? 'Menunggu'
              : 'Tidak Berlaku';
    const sortedEvents = [...events].sort((a, b) => {
        const timeA = new Date(String(a.occurred_at ?? '').replace(' ', 'T')).getTime();
        const timeB = new Date(String(b.occurred_at ?? '').replace(' ', 'T')).getTime();
        return (Number.isFinite(timeB) ? timeB : 0) - (Number.isFinite(timeA) ? timeA : 0);
    });
    const sortedFuelLogs = [...fuelLogs].sort((a, b) => String(b.trip_date ?? '').localeCompare(String(a.trip_date ?? '')));

    const tabs: Array<{ key: string; label: string; count?: number }> = [
        { key: 'overview', label: 'Ringkasan' },
        { key: 'vessel', label: 'Kapal & Rute' },
        { key: 'documents', label: 'Dokumen', count: documents.length },
        { key: 'checklist', label: 'Checklist', count: checklists.length },
        { key: 'bbm', label: 'BBM', count: fuelLogs.length },
        { key: 'berkas', label: 'Berkas' },
        { key: 'manifest', label: 'Manifest' },
        { key: 'expenses', label: 'Biaya' },
        { key: 'approvals', label: 'Persetujuan', count: approvals.length },
        { key: 'timeline', label: 'Linimasa', count: events.length },
        { key: 'reports', label: 'Laporan' },
    ];

    const closeUpdate = () => {
        setUpdateOpen(false);
        if (typeof window === 'undefined') return;
        const url = new URL(window.location.href);
        if (url.searchParams.has('update')) {
            url.searchParams.delete('update');
            window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
        }
    };

    return (
        <AuthenticatedLayout>
            <Head title={`Perjalanan ${voyage.voyage_code}`} />

            <div className="space-y-4">
                {/* ===== Judul + Kembali ===== */}
                <div>
                    <Link
                        href="/perjalanan"
                        className="-ml-1 inline-flex min-h-11 items-center gap-1.5 pr-2 text-[15px] font-bold text-[#1D4E9E]"
                    >
                        <ArrowLeft size={19} aria-hidden="true" />
                        Kembali
                    </Link>
                    <div className="mt-0.5 flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                            <h1 className="font-mono text-xl font-bold leading-tight text-[#0B223D]">
                                {voyage.voyage_code}
                            </h1>
                            <p className="mt-0.5 text-[15px] font-semibold text-[#0B223D]">{voyage.vessel_name ?? '-'}</p>
                            <p className="flex flex-wrap items-center gap-1 text-sm leading-snug text-[#5B6B82]">
                                <MapPin size={14} className="shrink-0" aria-hidden="true" />
                                {voyage.origin ?? '-'} → {voyage.destination ?? '-'}
                            </p>
                        </div>
                        <StatusPill tone={toMobileTone(VOYAGE_STATUS_TONES[currentStatus])}>
                            {currentLabel}
                        </StatusPill>
                    </div>
                </div>

                {/* ===== Kartu status saat ini + tombol Update Progres ===== */}
                <section className={cn(CARD_CLASS, 'p-4')} aria-labelledby="kapten-voyage-status">
                    <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                            <p className="text-xs font-bold uppercase tracking-wide text-[#5B6B82]">Status Saat Ini</p>
                            <p className="mt-1 text-lg font-bold leading-snug text-[#0B223D]">{currentLabel}</p>
                        </div>
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EEF4FC] text-[#1D4E9E]">
                            <Anchor size={20} aria-hidden="true" />
                        </span>
                    </div>

                    <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                        <div className="rounded-xl bg-[#F6F9FD] px-3 py-2.5">
                            <p className="text-[#5B6B82]">Checklist berlaku</p>
                            <p className="mt-0.5 font-bold text-[#0B223D]">
                                {checklistDone}/{checklistTotal} terpenuhi
                            </p>
                        </div>
                        <div className="rounded-xl bg-[#F6F9FD] px-3 py-2.5">
                            <p className="text-[#5B6B82]">Berangkat rencana</p>
                            <p className="mt-0.5 font-bold text-[#0B223D]">{formatDate(voyage.planned_departure)}</p>
                        </div>
                    </div>

                    {(voyage.standby_duration_minutes || voyage.vessel_filling_duration_minutes) && (
                        <div className="mt-2 space-y-1.5 text-xs leading-snug text-[#0B223D]">
                            {voyage.standby_duration_minutes ? (
                                <p className="rounded-xl bg-[#F6F9FD] px-3 py-2">
                                    Durasi standby: <strong>{formatNumber(voyage.standby_duration_minutes)} menit</strong>
                                </p>
                            ) : null}
                            {voyage.vessel_filling_duration_minutes ? (
                                <p className="rounded-xl bg-[#F6F9FD] px-3 py-2">
                                    Pengisian vessel: <strong>{formatNumber(voyage.vessel_filling_duration_minutes)} menit</strong>
                                    {voyage.vessel_filling_started_at ? ` · mulai ${formatDateTime(voyage.vessel_filling_started_at)}` : ''}
                                </p>
                            ) : null}
                        </div>
                    )}

                    {canUpdate ? (
                        <button type="button" onClick={() => setUpdateOpen(true)} className={cn(PRIMARY_BTN, 'mt-3')}>
                            <RefreshCw size={19} aria-hidden="true" />
                            Update Progres
                        </button>
                    ) : (
                        <p className="mt-3 text-sm leading-snug text-[#5B6B82]">
                            Anda hanya dapat melihat data perjalanan ini.
                        </p>
                    )}
                </section>

                {/* ===== Tab horizontal (semua section desktop) ===== */}
                <div
                    className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1"
                    role="tablist"
                    aria-label="Bagian detail perjalanan"
                >
                    {tabs.map((item) => {
                        const active = tab === item.key;
                        return (
                            <button
                                key={item.key}
                                type="button"
                                role="tab"
                                aria-selected={active}
                                onClick={() => setTab(item.key)}
                                className={cn(
                                    'inline-flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border-2 px-3.5 text-sm font-bold transition-colors',
                                    active
                                        ? 'border-[#1D4E9E] bg-[#1D4E9E] text-white'
                                        : 'border-[#E2E8F0] bg-white text-[#0B223D] active:bg-[#F6F9FD]',
                                )}
                            >
                                {item.label}
                                {typeof item.count === 'number' && (
                                    <span
                                        className={cn(
                                            'rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none',
                                            active ? 'bg-white/25 text-white' : 'bg-[#F3F6FA] text-[#5B6B82]',
                                        )}
                                    >
                                        {item.count}
                                    </span>
                                )}
                            </button>
                        );
                    })}
                </div>

                {/* ===== RINGKASAN ===== */}
                {tab === 'overview' && (
                    <div className="space-y-3.5">
                        <Panel title="Progress Perjalanan" description="Tahapan status perjalanan saat ini." icon={<CheckCircle2 size={16} />}>
                            <VoyageProgressSteps
                                statusOptions={options}
                                currentStatus={currentStatus}
                                checklistSummary={checklistSummary}
                                checklistTitle="Checklist & Progres"
                            />
                        </Panel>

                        <Panel title="Jadwal Perjalanan" icon={<CalendarDays size={16} />}>
                            <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
                                <Field label="Jadwal Berangkat">{formatDateTime(voyage.planned_departure)}</Field>
                                <Field label="Berangkat Aktual">{formatDateTime(voyage.actual_departure)}</Field>
                                <Field label="Perkiraan Tiba">{formatDateTime(voyage.estimated_arrival)}</Field>
                                <Field label="Tiba Aktual">{formatDateTime(voyage.actual_arrival)}</Field>
                            </dl>
                            <div className="mt-3">
                                <div className="flex items-center justify-between text-xs font-semibold text-[#5B6B82]">
                                    <span>Progres checklist berlaku</span>
                                    <span>{checklistDone}/{checklistTotal}</span>
                                </div>
                                <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[#E2E8F0]">
                                    <div className="h-full rounded-full bg-[#1D4E9E] transition-[width] duration-500" style={{ width: `${checklistPercent}%` }} />
                                </div>
                            </div>
                        </Panel>

                        <Panel title="Identitas Perjalanan" icon={<Ship size={16} />}>
                            <dl className="grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-2">
                                <Field label="Kegiatan">
                                    <span className="capitalize">{String(voyage.activity_type ?? '-').replaceAll('_', ' ')}</span>
                                </Field>
                                <Field label="Tipe Rute">
                                    <span className="capitalize">{String(voyage.route_type ?? '-').replaceAll('_', ' ')}</span>
                                </Field>
                                <Field label="Pelanggan / Penyewa">{voyage.customer_name ?? '-'}</Field>
                                <Field label="No. Kontrak">{voyage.contract_no ?? '-'}</Field>
                                <Field label="PIC">{voyage.person_in_charge ?? '-'}</Field>
                                <Field label="Kapten Ditugaskan">{voyage.kapten_name ?? '-'}</Field>
                                <Field label="Tugboat / Tongkang">
                                    {relationships.length > 0
                                        ? relationships.map((r: any, i: number) => (
                                              <span key={i} className="mt-0.5 block">
                                                  {r.tugboat_name ?? '-'} menarik {r.barge_name ?? '-'}
                                              </span>
                                          ))
                                        : '-'}
                                </Field>
                                <Field label="Persetujuan Eksternal">{externalLabel}</Field>
                            </dl>
                            {voyage.notes && (
                                <div className="mt-3 rounded-xl bg-[#F6F9FD] px-3 py-2.5 text-sm leading-snug text-[#0B223D]">
                                    <span className="block text-[10px] font-semibold uppercase tracking-wide text-[#5B6B82]">Catatan</span>
                                    <span className="mt-0.5 block whitespace-pre-line">{voyage.notes}</span>
                                </div>
                            )}
                        </Panel>

                        {demurrage && (
                            <Panel title="Demurrage & Laytime (SPAL)" description="Data faktual berbasis waktu operasional riil." icon={<Clock3 size={16} />}>
                                <dl className="grid grid-cols-2 gap-2.5 text-xs">
                                    {[
                                        ['Laytime Kontrak', (demurrage.laytime_days ?? 0) > 0 ? `${demurrage.laytime_days} hari` : 'Tidak diatur'],
                                        ['Tarif Demurrage', (demurrage.demurrage_rate ?? 0) > 0 ? `${formatRupiah(demurrage.demurrage_rate ?? 0)} / hari` : 'Tidak diatur'],
                                        ['Waktu Operasi Aktual', `${demurrage.elapsed_days ?? 0} hari`],
                                        ['Kelebihan Hari', (demurrage.demurrage_days ?? 0) > 0 ? `${demurrage.demurrage_days} hari` : 'Dalam batas'],
                                        ['Estimasi Demurrage', (demurrage.demurrage_amount ?? 0) > 0 ? formatRupiah(demurrage.demurrage_amount ?? 0) : 'Rp 0'],
                                        ['Status Kepatuhan', demurrage.status ?? 'Dalam batas laytime'],
                                    ].map(([k, v]) => (
                                        <div key={k as string} className="rounded-xl border border-[#E2E8F0] bg-[#F6F9FD] p-2.5">
                                            <dt className="text-[10px] uppercase tracking-wide text-[#5B6B82]">{k}</dt>
                                            <dd className="mt-0.5 text-sm font-bold text-[#0B223D]">{v as string}</dd>
                                        </div>
                                    ))}
                                </dl>
                            </Panel>
                        )}
                    </div>
                )}

                {/* ===== KAPAL & RUTE ===== */}
                {tab === 'vessel' && (
                    <div className="space-y-3.5">
                        <Panel title="Kapal Utama" icon={<Ship size={16} />}>
                            <dl className="grid grid-cols-1 gap-3">
                                <Field label="Nama Kapal">{voyage.vessel_name ?? '-'}</Field>
                                <Field label="Tipe Kapal">
                                    <span className="capitalize">{String(voyage.vessel_type ?? '-').replaceAll('_', ' ')}</span>
                                </Field>
                                <Field label="Rute">
                                    {voyage.origin ?? '-'} → {voyage.destination ?? '-'}
                                </Field>
                                <Field label="Tipe Rute">
                                    <span className="capitalize">{String(voyage.route_type ?? '-').replaceAll('_', ' ')}</span>
                                </Field>
                                <Field label="PIC">{voyage.person_in_charge ?? '-'}</Field>
                            </dl>
                        </Panel>
                        <Panel title="Relasi Tugboat ↔ Tongkang" description="Dicatat per perjalanan, bukan permanen." icon={<Anchor size={16} />}>
                            {relationships.length === 0 ? (
                                <EmptyNote>Tidak ada relasi (kapal penumpang / tanpa penarikan).</EmptyNote>
                            ) : (
                                <ul className="space-y-2">
                                    {relationships.map((r: any, i: number) => (
                                        <li key={i} className="flex flex-wrap items-center gap-2 rounded-xl border border-[#E2E8F0] px-3 py-2.5 text-sm">
                                            <span className="rounded-lg bg-[#EEF4FC] px-2.5 py-1 font-semibold text-[#1D4E9E]">
                                                {r.tugboat_name ?? '-'}
                                            </span>
                                            <span className="text-[#5B6B82]">menarik</span>
                                            <span className="rounded-lg bg-[#FFF6E8] px-2.5 py-1 font-semibold text-[#9A4708]">
                                                {r.barge_name ?? '-'}
                                            </span>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </Panel>
                        <Panel title="Awak Terkait" description="Awak dengan penugasan aktif pada kapal perjalanan ini." icon={<Users size={16} />}>
                            {crew.length === 0 ? (
                                <EmptyNote>Belum ada data awak terkait.</EmptyNote>
                            ) : (
                                <ul className="divide-y divide-[#EEF2F7]">
                                    {crew.map((member: any, idx: number) => (
                                        <li key={member.id ?? idx} className="flex flex-wrap items-center justify-between gap-2 py-2 first:pt-0 last:pb-0">
                                            <div className="min-w-0">
                                                <p className="truncate text-sm font-semibold text-[#0B223D]">{member.name ?? '-'}</p>
                                                <p className="text-xs text-[#5B6B82]">
                                                    {member.role ?? String(member.rank ?? '-').replaceAll('_', ' ')}
                                                    {member.vessel_name ? ` · ${member.vessel_name}` : ''}
                                                </p>
                                            </div>
                                            <span className="shrink-0 font-mono text-[11px] text-[#5B6B82]">
                                                {member.start_date ? `Sejak ${formatDate(member.start_date)}` : 'Aktif'}
                                            </span>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </Panel>
                    </div>
                )}

                {/* ===== DOKUMEN ===== */}
                {tab === 'documents' && (
                    <Panel title="Dokumen Tertaut" description="Dipakai ulang tanpa upload ganda. Ketuk Pratinjau untuk melihat isi berkas." icon={<FileStack size={16} />}>
                        {documents.length === 0 ? (
                            <EmptyNote>Belum ada dokumen tertaut.</EmptyNote>
                        ) : (
                            <ul className="space-y-2">
                                {documents.map((d: any) => (
                                    <li key={d.id} className="rounded-xl border border-[#E2E8F0] p-3">
                                        <p className="text-sm font-semibold leading-snug text-[#0B223D]">{d.document_name}</p>
                                        <p className="mt-0.5 text-[11px] leading-snug text-[#5B6B82]">
                                            {[d.requirement_code || d.group_code, d.category_name, d.issue_date ? formatDate(d.issue_date) : null]
                                                .filter(Boolean)
                                                .join(' · ') || '-'}
                                        </p>
                                        <div className="mt-2 flex flex-wrap items-center gap-2">
                                            <StatusPill
                                                tone={
                                                    d.verification_status === 'verified'
                                                        ? 'success'
                                                        : d.verification_status === 'rejected'
                                                          ? 'danger'
                                                          : d.verification_status === 'revision_required'
                                                            ? 'warning'
                                                            : 'neutral'
                                                }
                                                size="sm"
                                            >
                                                {VERIFY_LABELS[d.verification_status] ?? d.verification_status ?? '-'}
                                            </StatusPill>
                                            <button
                                                type="button"
                                                onClick={() => setPreviewDoc(d as PreviewDocument)}
                                                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border-2 border-[#1D4E9E] bg-white px-3 text-xs font-bold text-[#1D4E9E] active:bg-[#EEF4FC]"
                                            >
                                                <Eye size={14} aria-hidden="true" /> Pratinjau
                                            </button>
                                            <Link
                                                href={`/dokumen/${d.id}`}
                                                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border-2 border-[#E2E8F0] bg-white px-3 text-xs font-bold text-[#0B223D] active:bg-[#F6F9FD]"
                                            >
                                                <ExternalLink size={14} aria-hidden="true" /> Buka Arsip
                                            </Link>
                                        </div>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </Panel>
                )}

                {/* ===== CHECKLIST (accordion beranimasi) ===== */}
                {tab === 'checklist' && (
                    <div className="space-y-3.5">
                        <Panel title="Checklist Perjalanan" description="Ketuk item untuk melihat detail, bukti, dan aksi." icon={<ListChecks size={16} />}>
                            <div className="flex items-center justify-between text-xs font-semibold text-[#5B6B82]">
                                <span>Progres item berlaku</span>
                                <span>{checklistDone}/{checklistTotal} terpenuhi</span>
                            </div>
                            <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[#E2E8F0]">
                                <div className="h-full rounded-full bg-[#1D4E9E] transition-[width] duration-500" style={{ width: `${checklistPercent}%` }} />
                            </div>
                            {!canManageChecklist && (
                                <p className="mt-2 text-xs leading-snug text-[#5B6B82]">Anda hanya dapat melihat checklist ini.</p>
                            )}
                        </Panel>

                        {checklists.length === 0 ? (
                            <EmptyNote>Belum ada item checklist untuk perjalanan ini.</EmptyNote>
                        ) : (
                            <ul className="space-y-2.5">
                                {checklists.map((item: any) => {
                                    const open = checklistOpenId === item.id;
                                    const showEvidenceButton = Boolean(item.has_evidence && item.evidence_url);
                                    const isPdf = Boolean(item.evidence_is_pdf || item.evidence_type === 'pdf');

                                    return (
                                        <li key={item.id} className={cn(CARD_CLASS, 'overflow-hidden')}>
                                            <button
                                                type="button"
                                                onClick={() => setChecklistOpenId(open ? null : item.id)}
                                                aria-expanded={open}
                                                className="flex w-full items-start justify-between gap-2.5 px-4 py-3.5 text-left"
                                            >
                                                <div className="min-w-0">
                                                    <p className="text-[15px] font-bold leading-snug text-[#0B223D]">
                                                        {item.name ?? 'Item checklist'}
                                                    </p>
                                                    <p className="mt-0.5 font-mono text-[10px] uppercase tracking-wide text-[#5B6B82]">
                                                        {item.group_code ?? '-'} ·{' '}
                                                        {item.applicability === 'wajib'
                                                            ? 'Wajib'
                                                            : item.applicability === 'kondisional'
                                                              ? 'Kondisional'
                                                              : String(item.applicability ?? '-').replaceAll('_', ' ')}
                                                    </p>
                                                </div>
                                                <div className="flex shrink-0 items-center gap-1.5">
                                                    <StatusPill tone={CHECK_TONES[item.completion_status] ?? 'neutral'} size="sm">
                                                        {checklistLabel(item.completion_status)}
                                                    </StatusPill>
                                                    <ChevronDown
                                                        size={18}
                                                        aria-hidden="true"
                                                        className={cn(
                                                            'text-[#5B6B82] transition-transform duration-300',
                                                            open && 'rotate-180',
                                                        )}
                                                    />
                                                </div>
                                            </button>

                                            <Accordion open={open}>
                                                <div className="space-y-2.5 border-t border-[#E2E8F0] bg-[#F6F9FD] px-4 py-3.5">
                                                    {item.requires_evidence && !item.has_evidence && (
                                                        <p className="rounded-lg border border-[#F3D6A6] bg-[#FFF6E8] px-3 py-2 text-xs font-medium leading-snug text-[#9A4708]">
                                                            Item ini memerlukan bukti foto/PDF sebelum ditandai Terpenuhi.
                                                        </p>
                                                    )}
                                                    {item.notes && (
                                                        <p className="whitespace-pre-line text-xs leading-relaxed text-[#5B6B82]">
                                                            <span className="font-semibold text-[#0B223D]">Catatan: </span>
                                                            {item.notes}
                                                        </p>
                                                    )}

                                                    <div className="flex flex-wrap gap-2">
                                                        {showEvidenceButton &&
                                                            (isPdf ? (
                                                                <a
                                                                    href={item.evidence_url}
                                                                    className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border-2 border-[#E2E8F0] bg-white px-3 text-sm font-bold text-[#0B223D]"
                                                                >
                                                                    <Download size={16} aria-hidden="true" /> Unduh PDF
                                                                </a>
                                                            ) : (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => setViewerItem(item)}
                                                                    className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border-2 border-[#E2E8F0] bg-white px-3 text-sm font-bold text-[#0B223D]"
                                                                >
                                                                    <Eye size={16} aria-hidden="true" /> Lihat Bukti
                                                                </button>
                                                            ))}
                                                        {canManageChecklist && (
                                                            <button
                                                                type="button"
                                                                onClick={() => setChecklistTarget(item)}
                                                                className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border-2 border-[#1D4E9E] bg-white px-3 text-sm font-bold text-[#1D4E9E] active:bg-[#EEF4FC]"
                                                            >
                                                                Ubah Status
                                                            </button>
                                                        )}
                                                    </div>
                                                    {!showEvidenceButton && !canManageChecklist && (
                                                        <p className="text-xs text-[#5B6B82]">Belum ada bukti.</p>
                                                    )}
                                                </div>
                                            </Accordion>
                                        </li>
                                    );
                                })}
                            </ul>
                        )}
                    </div>
                )}

                {/* ===== MONITORING BBM ===== */}
                {tab === 'bbm' && (
                    <div className="space-y-3.5">
                        <Panel title="Ringkasan BBM" description="Log konsumsi BBM yang tertaut ke perjalanan ini." icon={<Fuel size={16} />}>
                            <dl className="grid grid-cols-2 gap-2.5 text-xs">
                                <div className="rounded-xl border border-[#E2E8F0] bg-[#F6F9FD] p-3">
                                    <dt className="text-[#5B6B82]">Baseline Kapal</dt>
                                    <dd className="mt-0.5 text-base font-bold text-[#0B223D]">
                                        {Number(voyage.vessel_fuel_baseline_lph ?? 0) > 0
                                            ? `${formatNumber(voyage.vessel_fuel_baseline_lph, 1)} L/jam`
                                            : '-'}
                                    </dd>
                                </div>
                                <div className="rounded-xl border border-[#E2E8F0] bg-[#F6F9FD] p-3">
                                    <dt className="text-[#5B6B82]">Total Konsumsi</dt>
                                    <dd className="mt-0.5 text-base font-bold text-[#0B223D]">{formatNumber(totalFuelLiters, 2)} L</dd>
                                    <dd className="text-[11px] text-[#5B6B82]">{fuelLogs.length} log</dd>
                                </div>
                                <div className="rounded-xl border border-[#E2E8F0] bg-[#F6F9FD] p-3">
                                    <dt className="text-[#5B6B82]">Total Biaya</dt>
                                    <dd className="mt-0.5 text-base font-bold text-[#0B223D]">{formatRupiah(totalFuelCost)}</dd>
                                </div>
                                <div className="rounded-xl border border-[#E2E8F0] bg-[#F6F9FD] p-3">
                                    <dt className="text-[#5B6B82]">Anomali</dt>
                                    <dd className={cn('mt-0.5 text-base font-bold', fuelAnomalyCount > 0 ? 'text-[#C0262D]' : 'text-[#15803D]')}>
                                        {fuelAnomalyCount}
                                    </dd>
                                    {fuelWarningCount > 0 && (
                                        <dd className="text-[11px] text-[#9A4708]">+ {fuelWarningCount} waspada</dd>
                                    )}
                                </div>
                            </dl>
                        </Panel>

                        {sortedFuelLogs.length === 0 ? (
                            <EmptyNote>Belum ada log Monitoring BBM yang tertaut ke perjalanan ini.</EmptyNote>
                        ) : (
                            <ul className="space-y-2.5">
                                {sortedFuelLogs.map((log: any) => (
                                    <li key={log.id} className={cn(CARD_CLASS, 'p-3.5')}>
                                        <div className="flex items-start justify-between gap-2">
                                            <div className="min-w-0">
                                                <p className="text-sm font-semibold leading-snug text-[#0B223D]">{log.route ?? '-'}</p>
                                                <p className="mt-0.5 text-xs text-[#5B6B82]">
                                                    {formatDate(log.trip_date)} · {log.cargo_type ? String(log.cargo_type).replaceAll('_', ' ') : 'Tanpa muatan'}
                                                    {log.distance_nm ? ` · ${formatNumber(Number(log.distance_nm), 1)} mil` : ''}
                                                </p>
                                            </div>
                                            <StatusPill tone={FUEL_TONES[log.analysis_status] ?? 'neutral'} size="sm">
                                                {FUEL_LABELS[log.analysis_status] ?? log.analysis_status ?? '-'}
                                            </StatusPill>
                                        </div>
                                        <dl className="mt-2.5 grid grid-cols-3 gap-2 text-xs">
                                            <div className="rounded-lg bg-[#F6F9FD] px-2.5 py-2">
                                                <dt className="text-[#5B6B82]">Konsumsi</dt>
                                                <dd className="mt-0.5 font-bold text-[#0B223D]">{formatNumber(Number(log.liters ?? 0), 2)} L</dd>
                                                <dd className="text-[10px] text-[#5B6B82]">{formatNumber(Number(log.duration_hours ?? 0), 2)} jam</dd>
                                            </div>
                                            <div className="rounded-lg bg-[#F6F9FD] px-2.5 py-2">
                                                <dt className="text-[#5B6B82]">L/Jam</dt>
                                                <dd className="mt-0.5 font-bold text-[#0B223D]">{formatNumber(Number(log.lph ?? 0), 1)}</dd>
                                                <dd className="text-[10px] text-[#5B6B82]">
                                                    baseline {log.baseline_lph ? formatNumber(Number(log.baseline_lph), 1) : '-'}
                                                </dd>
                                            </div>
                                            <div className="rounded-lg bg-[#F6F9FD] px-2.5 py-2">
                                                <dt className="text-[#5B6B82]">Biaya</dt>
                                                <dd className="mt-0.5 font-bold text-[#0B223D]">{formatRupiah(Number(log.cost ?? 0))}</dd>
                                            </div>
                                        </dl>
                                        {log.explanation_note && (
                                            <p className="mt-2 rounded-lg bg-[#F6F9FD] px-3 py-2 text-xs leading-snug text-[#5B6B82]">
                                                {log.explanation_note}
                                            </p>
                                        )}
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>
                )}

                {/* ===== BERKAS PERJALANAN ===== */}
                {tab === 'berkas' && (
                    <div className="space-y-3.5">
                        {isCharterVoyage && (
                            <Panel
                                title="Berkas Charter & SPAL"
                                description="Tahap charter dihitung otomatis dari berkas nyata (SPAL, invoice, DSR, keagenan, bukti penutupan)."
                                icon={<FileStack size={16} />}
                            >
                                <ol className="space-y-2">
                                    {charterSteps.map((step, idx) => (
                                        <li key={step.key} className="flex items-start gap-2.5 rounded-xl border border-[#E2E8F0] p-2.5">
                                            <span
                                                className={cn(
                                                    'flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold',
                                                    step.done ? 'bg-[#15803D] text-white' : 'bg-[#F3F6FA] text-[#5B6B82]',
                                                )}
                                            >
                                                {step.done ? <CheckCircle2 size={14} aria-hidden="true" /> : idx + 1}
                                            </span>
                                            <div className="min-w-0 flex-1">
                                                <p className="text-sm font-bold leading-snug text-[#0B223D]">{step.label}</p>
                                                <p className="mt-0.5 text-xs leading-snug text-[#5B6B82]">{step.detail}</p>
                                            </div>
                                            <StatusPill tone={step.done ? 'success' : 'neutral'} size="sm">
                                                {step.done ? 'Selesai' : 'Menunggu'}
                                            </StatusPill>
                                        </li>
                                    ))}
                                </ol>

                                {voyage.spal_number && (
                                    <div className="mt-3 flex flex-wrap gap-2">
                                        <a
                                            href={`/cetak/spal/${voyage.id}?preview=1`}
                                            target="_blank"
                                            rel="noreferrer"
                                            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border-2 border-[#1D4E9E] bg-white px-3 text-xs font-bold text-[#1D4E9E] active:bg-[#EEF4FC]"
                                        >
                                            <Eye size={14} aria-hidden="true" /> Pratinjau SPAL
                                        </a>
                                        <a
                                            href={`/cetak/spal/${voyage.id}`}
                                            target="_blank"
                                            rel="noreferrer"
                                            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border-2 border-[#E2E8F0] bg-white px-3 text-xs font-bold text-[#0B223D] active:bg-[#F6F9FD]"
                                        >
                                            <Printer size={14} aria-hidden="true" /> Cetak SPAL
                                        </a>
                                    </div>
                                )}
                                <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 rounded-xl bg-[#F6F9FD] p-3">
                                    <Field label="Nomor SPAL">{voyage.spal_number ?? 'Belum diterbitkan'}</Field>
                                    <Field label="Tanggal SPAL">{voyage.spal_date ? formatDate(voyage.spal_date) : '-'}</Field>
                                    <Field label="Sistem Bayar">
                                        <span className="capitalize">{String(voyage.payment_terms ?? '-').replaceAll('_', ' ') || '-'}</span>
                                    </Field>
                                    <Field label="Freight">
                                        {voyage.freight_rate
                                            ? `${formatRupiah(voyage.freight_rate)}${voyage.freight_unit === 'MT' ? ' /MT' : ' lumpsum'}`
                                            : '-'}
                                    </Field>
                                    <Field label="Laytime">{voyage.laytime_days ? `${voyage.laytime_days} hari` : '-'}</Field>
                                    <Field label="Demurrage">
                                        {voyage.demurrage_per_day ? `${formatRupiah(voyage.demurrage_per_day)} /hari` : '-'}
                                    </Field>
                                    <Field label="Pelabuhan Muat">{voyage.jetty_loading ?? '-'}</Field>
                                    <Field label="Pelabuhan Bongkar">{voyage.jetty_discharge ?? '-'}</Field>
                                    <Field label="Shipper">{voyage.shipper ?? '-'}</Field>
                                    <Field label="Consignee">{voyage.consignee ?? '-'}</Field>
                                    <Field label="DSR Nakhoda">
                                        {voyage.dsr_mt
                                            ? `${formatNumber(voyage.dsr_mt)} MT${voyage.dsr_date ? ` (${formatDate(voyage.dsr_date)})` : ''}`
                                            : 'Belum diisi'}
                                    </Field>
                                    <Field label="Catatan Pembayaran">{voyage.payment_terms_note || '-'}</Field>
                                </dl>
                            </Panel>
                        )}

                        {charterInvList.length > 0 && (
                            <Panel title="Invoice Charter Terkait SPAL" description="Cetak atau pratinjau PDF invoice charter." icon={<FileText size={16} />}>
                                <ul className="space-y-2">
                                    {charterInvList.map((inv: any) => {
                                        const kind = inv.invoice_kind === 'pelunasan' ? 'pelunasan' : inv.invoice_kind === 'dp100' ? 'dp100' : 'dp';
                                        const fileUrl = `/cetak/invoice-charter/${inv.id}?kind=${kind}`;
                                        return (
                                            <li key={inv.id} className="rounded-xl border border-[#E2E8F0] p-3">
                                                <div className="flex flex-wrap items-start justify-between gap-2">
                                                    <div className="min-w-0">
                                                        <p className="text-sm font-bold text-[#0B223D]">{inv.number}</p>
                                                        <p className="mt-0.5 text-xs text-[#5B6B82]">
                                                            {inv.invoice_kind === 'pelunasan' ? 'Pelunasan' : inv.invoice_kind === 'dp100' ? 'DP 100%' : 'DP'} · FP: {inv.fp_number || '-'}
                                                        </p>
                                                    </div>
                                                    <StatusPill tone={inv.status === 'paid' ? 'success' : inv.status === 'partial' ? 'warning' : 'danger'} size="sm">
                                                        {inv.status}
                                                    </StatusPill>
                                                </div>
                                                <p className="mt-2 text-base font-bold tabular-nums text-[#0B223D]">{formatRupiah(inv.total)}</p>
                                                <div className="mt-2 flex flex-wrap gap-2">
                                                    <a
                                                        href={`${fileUrl}&preview=1`}
                                                        target="_blank"
                                                        rel="noreferrer"
                                                        className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border-2 border-[#1D4E9E] bg-white px-3 text-xs font-bold text-[#1D4E9E] active:bg-[#EEF4FC]"
                                                    >
                                                        <Eye size={14} aria-hidden="true" /> Pratinjau
                                                    </a>
                                                    <a
                                                        href={fileUrl}
                                                        target="_blank"
                                                        rel="noreferrer"
                                                        className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border-2 border-[#E2E8F0] bg-white px-3 text-xs font-bold text-[#0B223D] active:bg-[#F6F9FD]"
                                                    >
                                                        <Printer size={14} aria-hidden="true" /> Cetak PDF
                                                    </a>
                                                </div>
                                            </li>
                                        );
                                    })}
                                </ul>
                            </Panel>
                        )}

                        {agencies.length > 0 && (
                            <Panel title="Surat Penunjukan Keagenan" description="Terikat pelabuhan muat/bongkar perjalanan ini." icon={<FileText size={16} />}>
                                <ul className="space-y-2">
                                    {agencies.map((ag: any) => (
                                        <li key={ag.id} className="rounded-xl border border-[#E2E8F0] p-3 text-sm">
                                            <div className="flex flex-wrap items-start justify-between gap-2">
                                                <div className="min-w-0">
                                                    <p className="font-semibold text-[#0B223D]">
                                                        <span className="font-mono text-xs text-[#5B6B82]">{ag.letter_no}</span> · {ag.agent_name}
                                                    </p>
                                                    <p className="mt-0.5 text-xs capitalize text-[#5B6B82]">
                                                        {ag.port_type} · {ag.port_name ?? '-'} · Nakhoda: {ag.captain_name ?? '-'} · GRT {ag.grt ?? '-'}
                                                    </p>
                                                </div>
                                                <span className="text-xs text-[#5B6B82]">{formatDate(ag.letter_date)}</span>
                                            </div>
                                            <a
                                                href={`/cetak/keagenan/${ag.id}`}
                                                target="_blank"
                                                rel="noreferrer"
                                                className="mt-2 inline-flex min-h-10 items-center gap-1.5 rounded-xl border-2 border-[#E2E8F0] bg-white px-3 text-xs font-bold text-[#0B223D]"
                                            >
                                                <Printer size={14} aria-hidden="true" /> Cetak Surat
                                            </a>
                                        </li>
                                    ))}
                                </ul>
                            </Panel>
                        )}

                        <Panel title="Dokumen Berkas Perjalanan" description="Dokumen tertaut beserta kode persyaratan dan status verifikasi." icon={<FileStack size={16} />}>
                            {documents.length === 0 ? (
                                <EmptyNote>Belum ada dokumen tertaut.</EmptyNote>
                            ) : (
                                <ul className="space-y-2">
                                    {documents.map((d: any) => (
                                        <li key={d.id} className="flex items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] px-3 py-2.5">
                                            <div className="min-w-0">
                                                <p className="truncate text-sm font-semibold text-[#0B223D]">{d.document_name}</p>
                                                <p className="mt-0.5 text-[11px] text-[#5B6B82]">
                                                    {[d.requirement_code || 'Tanpa kode', d.group_code, d.category_name].filter(Boolean).join(' · ')}
                                                </p>
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => setPreviewDoc(d as PreviewDocument)}
                                                className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl border-2 border-[#1D4E9E] bg-white px-3 text-xs font-bold text-[#1D4E9E] active:bg-[#EEF4FC]"
                                            >
                                                <Eye size={14} aria-hidden="true" /> Pratinjau
                                            </button>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </Panel>
                    </div>
                )}

                {/* ===== MANIFEST / MUATAN ===== */}
                {tab === 'manifest' && (
                    <div className="space-y-3.5">
                        {voyage.vessel_type === 'kapal_penumpang' ? (
                            <Panel title="Rekap Penumpang" icon={<Users size={16} />}>
                                <dl className="grid grid-cols-2 gap-2.5 text-xs">
                                    {[
                                        ['Kapasitas', voyage.capacity],
                                        ['Tiket Terjual', voyage.tickets_sold],
                                        ['Naik (Boarded)', voyage.boarded],
                                        ['Turun (Landed)', voyage.landed],
                                        ['Batal', voyage.cancelled],
                                    ].map(([k, v]) => (
                                        <div key={k as string} className="rounded-xl bg-[#F6F9FD] p-3">
                                            <dt className="text-[#5B6B82]">{k}</dt>
                                            <dd className="mt-0.5 text-lg font-bold tabular-nums text-[#0B223D]">
                                                {v == null ? '-' : formatNumber(Number(v))}
                                            </dd>
                                        </div>
                                    ))}
                                </dl>
                            </Panel>
                        ) : (
                            <Panel title="Muatan" description="Data terstruktur perjalanan tongkang/tugboat." icon={<Ship size={16} />}>
                                {cargo.length === 0 ? (
                                    <EmptyNote>Tidak ada data muatan.</EmptyNote>
                                ) : (
                                    <ul className="space-y-2">
                                        {cargo.map((c: any) => (
                                            <li key={c.id} className="rounded-xl border border-[#E2E8F0] p-3 text-sm">
                                                <p className="font-bold capitalize text-[#0B223D]">
                                                    {String(c.commodity_type ?? '-').replaceAll('_', ' ')}
                                                </p>
                                                <p className="mt-0.5 text-xs text-[#5B6B82]">
                                                    {Number(c.weight_ton ?? 0) > 0 ? `${formatNumber(Number(c.weight_ton), 1)} ton` : '-'} · {c.origin ?? '-'} → {c.destination ?? '-'}
                                                </p>
                                                {c.notes && <p className="mt-1 text-xs text-[#5B6B82]">Catatan: {c.notes}</p>}
                                            </li>
                                        ))}
                                    </ul>
                                )}
                                {cargoWeight > 0 && (
                                    <p className="mt-2.5 text-xs font-semibold text-[#0B223D]">
                                        Total berat muatan: {formatNumber(cargoWeight, 2)} MT
                                    </p>
                                )}
                            </Panel>
                        )}
                    </div>
                )}

                {/* ===== BIAYA OPERASIONAL ===== */}
                {tab === 'expenses' && (
                    <div className="space-y-3.5">
                        <Panel title="Biaya Operasional" description="Biaya ter-tag perjalanan (bill) dari modul Keuangan." icon={<Wallet size={16} />}>
                            {bills.length === 0 ? (
                                <EmptyNote>Belum ada biaya tercatat untuk perjalanan ini.</EmptyNote>
                            ) : (
                                <>
                                    <ul className="space-y-2">
                                        {bills.map((b: any) => (
                                            <li key={b.id} className="flex items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] px-3 py-2.5 text-sm">
                                                <span className="min-w-0 truncate font-semibold text-[#0B223D]">
                                                    {b.number} · {b.category}
                                                </span>
                                                <span className="shrink-0 tabular-nums font-semibold text-[#0B223D]">{formatRupiah(b.total)}</span>
                                            </li>
                                        ))}
                                    </ul>
                                    <div className="mt-3 flex items-center justify-between rounded-xl bg-[#EEF4FC] px-3.5 py-3">
                                        <span className="text-sm font-bold text-[#0B223D]">Total Biaya</span>
                                        <span className="text-lg font-bold tabular-nums text-[#1D4E9E]">{formatRupiah(expensesTotal)}</span>
                                    </div>
                                </>
                            )}
                        </Panel>
                        {charterInvList.length > 0 && (
                            <Panel title="Invoice Charter" description="Total invoice charter terkait perjalanan ini." icon={<FileText size={16} />}>
                                <ul className="space-y-2">
                                    {charterInvList.map((inv: any) => (
                                        <li key={inv.id} className="flex items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] px-3 py-2.5 text-sm">
                                            <span className="min-w-0 truncate font-semibold text-[#0B223D]">{inv.number}</span>
                                            <span className="shrink-0 tabular-nums font-semibold text-[#0B223D]">{formatRupiah(inv.total)}</span>
                                        </li>
                                    ))}
                                </ul>
                                <p className="mt-2 text-xs font-semibold text-[#5B6B82]">Total invoice charter: {formatRupiah(invoiceTotal)}</p>
                            </Panel>
                        )}
                    </div>
                )}

                {/* ===== PERSETUJUAN ===== */}
                {tab === 'approvals' && (
                    <div className="space-y-3.5">
                        <Panel title="Persetujuan Internal" icon={<ShieldCheck size={16} />}>
                            {approvals.filter((a: any) => a.scope === 'internal').length === 0 ? (
                                <EmptyNote>Belum ada persetujuan internal.</EmptyNote>
                            ) : (
                                <ul className="space-y-2">
                                    {approvals
                                        .filter((a: any) => a.scope === 'internal')
                                        .map((a: any) => (
                                            <li key={a.id} className="rounded-xl border border-[#E2E8F0] p-3">
                                                <div className="flex items-center justify-between gap-2">
                                                    <StatusPill
                                                        tone={a.status === 'approved' ? 'success' : a.status === 'rejected' ? 'danger' : 'warning'}
                                                        size="sm"
                                                    >
                                                        {a.status === 'approved' ? 'Disetujui' : a.status === 'rejected' ? 'Ditolak' : 'Perlu Revisi'}
                                                    </StatusPill>
                                                    <span className="text-[11px] text-[#5B6B82]">{formatDateTime(a.decision_timestamp)}</span>
                                                </div>
                                                <p className="mt-1.5 text-xs text-[#5B6B82]">{a.approver_name} · persetujuan internal</p>
                                                {a.comments && <p className="mt-1 text-sm italic text-[#0B223D]">&quot;{a.comments}&quot;</p>}
                                            </li>
                                        ))}
                                </ul>
                            )}
                        </Panel>
                        <Panel title="Persetujuan Eksternal" icon={<ShieldCheck size={16} />}>
                            <div className="rounded-xl border border-[#E2E8F0] p-3 text-sm">
                                <p className="font-semibold text-[#0B223D]">Status: {externalLabel}</p>
                                <p className="mt-1 text-xs leading-snug text-[#5B6B82]">
                                    {voyage.has_external_evidence
                                        ? 'Bukti lampiran persetujuan eksternal tersedia.'
                                        : 'Belum ada lampiran bukti persetujuan eksternal.'}
                                </p>
                            </div>
                            <p className="mt-2 rounded-xl bg-[#FFF6E8] px-3 py-2.5 text-xs leading-relaxed text-[#9A4708]">
                                Persetujuan eksternal hanya dapat dikonfirmasi dengan lampiran bukti/sumber sah. Persetujuan
                                internal di sistem ini bukan persetujuan resmi otoritas pelayaran.
                            </p>
                        </Panel>
                    </div>
                )}

                {/* ===== LINIMASA ===== */}
                {tab === 'timeline' && (
                    <Panel title="Linimasa Perjalanan" description="Semua kejadian riil perjalanan beserta waktu, pelaku, dan status." icon={<GitCommitVertical size={16} />}>
                        {sortedEvents.length === 0 ? (
                            <EmptyNote>Belum ada riwayat kejadian tercatat.</EmptyNote>
                        ) : (
                            <ol className="relative space-y-3 border-l-2 border-[#E2E8F0] pl-4">
                                {sortedEvents.map((e: any) => (
                                    <li key={e.id} className="relative">
                                        <span
                                            aria-hidden="true"
                                            className={cn(
                                                'absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-white',
                                                e.is_backward ? 'bg-[#B45309]' : 'bg-[#1D4E9E]',
                                            )}
                                        />
                                        <p className="text-sm font-semibold leading-snug text-[#0B223D]">
                                            {e.is_backward
                                                ? 'Status Dimundurkan'
                                                : e.from_label && e.to_label && e.from_label !== e.to_label
                                                  ? `${e.from_label} → ${e.to_label}`
                                                  : e.description ?? '-'}
                                        </p>
                                        {e.from_label && e.to_label && e.from_label !== e.to_label && e.description && (
                                            <p className="mt-0.5 text-xs leading-snug text-[#5B6B82]">{e.description}</p>
                                        )}
                                        {(e.reason || e.payload?.reason) && (
                                            <p className="mt-1 rounded-lg bg-[#F6F9FD] px-2.5 py-1.5 text-xs text-[#0B223D]">
                                                <span className="font-semibold text-[#5B6B82]">Alasan: </span>
                                                {e.reason || e.payload?.reason}
                                            </p>
                                        )}
                                        <p className="mt-1 text-[11px] text-[#5B6B82]">
                                            {formatDateTime(e.occurred_at)} · Pelaku: {e.user_name ?? 'Sistem'}
                                        </p>
                                    </li>
                                ))}
                            </ol>
                        )}
                    </Panel>
                )}

                {/* ===== LAPORAN (komponen laporan lengkap) ===== */}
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
                        demurrage={demurrage ?? undefined}
                        charterInvoices={charterInvList}
                        agency={agencies}
                        crew={crew}
                        statusOptions={options}
                    />
                )}
            </div>

            {updateOpen && <VoyageUpdateSheet voyage={voyage} onClose={closeUpdate} />}

            {checklistTarget && (
                <ChecklistStatusSheet
                    voyageId={Number(voyage.id)}
                    voyageCode={String(voyage.voyage_code ?? '')}
                    item={checklistTarget}
                    onClose={() => setChecklistTarget(null)}
                />
            )}

            <EvidenceViewerModal
                show={viewerItem !== null}
                onClose={() => setViewerItem(null)}
                item={viewerItem}
                voyageCode={String(voyage.voyage_code ?? '')}
            />

            <DocumentPreviewModal
                show={Boolean(previewDoc)}
                document={previewDoc}
                onClose={() => setPreviewDoc(null)}
            />
        </AuthenticatedLayout>
    );
}
