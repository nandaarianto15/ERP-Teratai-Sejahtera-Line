import Badge from '@/Components/ui/Badge';
import { formatDate, formatDateTime, formatNumber, formatRupiah } from '@/lib/format';
import {
    Anchor,
    Calendar,
    Camera,
    CheckCircle2,
    Clock,
    FileStack,
    FileText,
    Fuel,
    GitCommitVertical,
    ListChecks,
    MapPin,
    Printer,
    ShieldCheck,
    Ship,
    Users,
    Wallet,
} from 'lucide-react';
import { type ReactNode } from 'react';
import { resolveVoyageStatusLabel, VOYAGE_STATUS_TONES } from '@/Components/voyage/voyageStatus';

const VERIFICATION_LABELS: Record<string, string> = {
    missing: 'Belum Ada',
    draft: 'Draf',
    uploaded: 'Terunggah',
    under_review: 'Sedang Ditinjau',
    revision_required: 'Perlu Revisi',
    verified: 'Terverifikasi',
    rejected: 'Ditolak',
    archived: 'Diarsipkan',
};

const APPROVAL_LABELS: Record<string, string> = {
    approved: 'Disetujui',
    revision_required: 'Perlu Revisi',
    rejected: 'Ditolak',
    pending: 'Menunggu',
};

const FUEL_STATUS_LABELS: Record<string, string> = {
    normal: 'Normal',
    waspada: 'Waspada',
    tidak_normal: 'Tidak Normal',
};

const CHECK_STATUS_LABELS: Record<string, string> = {
    terpenuhi: 'Terpenuhi',
    belum: 'Belum',
    tidak_berlaku: 'Tidak Berlaku',
};

const CHARTER_LABELS: Record<string, string> = {
    si: 'SI Diterima',
    spal: 'SPAL Dibuat',
    dp: 'Invoice DP',
    keagenan_muat: 'Keagenan Muat',
    dsr: 'DSR Diterima',
    pelunasan: 'Invoice Pelunasan',
    keagenan_bongkar: 'Keagenan Bongkar',
    closing: 'Closing',
};

const EVIDENCE_SOURCE_LABELS: Record<string, string> = {
    camera: 'Kamera langsung',
    upload: 'Unggahan berkas',
};

function parseDate(value?: string | null): Date | null {
    if (!value) return null;
    const date = new Date(String(value).replace(' ', 'T'));
    return Number.isNaN(date.getTime()) ? null : date;
}

function formatDuration(start?: string | null, end?: string | null): string | null {
    const from = parseDate(start);
    const to = parseDate(end);
    if (!from || !to || to.getTime() < from.getTime()) return null;
    const totalMinutes = Math.round((to.getTime() - from.getTime()) / 60000);
    const days = Math.floor(totalMinutes / 1440);
    const hours = Math.floor((totalMinutes % 1440) / 60);
    const minutes = totalMinutes % 60;
    const parts: string[] = [];
    if (days > 0) parts.push(`${days} hari`);
    if (hours > 0) parts.push(`${hours} jam`);
    if (days === 0 && parts.length === 0) parts.push(`${minutes} menit`);
    return parts.join(' ');
}

function Field({
    label,
    children,
    className = '',
}: {
    label: string;
    children: ReactNode;
    className?: string;
}) {
    return (
        <div className={`min-w-0 ${className}`}>
            <dt className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-[#5B6B82]">{label}</dt>
            <dd className="mt-0.5 break-words text-sm font-medium text-[#0F172A]">{children}</dd>
        </div>
    );
}

function ReportCard({
    title,
    description,
    icon,
    children,
    className = '',
}: {
    title: string;
    description?: string;
    icon?: ReactNode;
    children: ReactNode;
    className?: string;
}) {
    return (
        <section className={`break-inside-avoid rounded-2xl border border-[#E2E8F0] bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)] ${className}`}>
            <header className="flex items-start gap-2.5 border-b border-[#E2E8F0] px-4 py-3">
                {icon && (
                    <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#1D4E9E]/10 text-[#1D4E9E]">
                        {icon}
                    </span>
                )}
                <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-[#0F172A]">{title}</h3>
                    {description && <p className="mt-0.5 text-[11px] leading-snug text-[#5B6B82]">{description}</p>}
                </div>
            </header>
            <div className="p-4">{children}</div>
        </section>
    );
}

function EmptyNote({ children = 'Belum ada data' }: { children?: ReactNode }) {
    return <p className="rounded-lg border border-dashed border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2.5 text-xs text-[#5B6B82]">{children}</p>;
}

function Bar({ pct, tone }: { pct: number; tone: 'ok' | 'warn' | 'info' }) {
    const color = tone === 'ok' ? '#15803D' : tone === 'info' ? '#1D4E9E' : '#B45309';
    return (
        <div className="h-2 w-full overflow-hidden rounded-full bg-[#E2E8F0]">
            <div className="h-full rounded-full transition-all" style={{ width: `${Math.min(100, Math.max(0, pct))}%`, background: color }} />
        </div>
    );
}

/**
 * Tab Laporan: laporan perjalanan terstruktur untuk admin & direktur.
 * Seluruh data diambil dari props halaman detail perjalanan (tanpa data karangan).
 */
export default function VoyageReportTab({
    voyage,
    relationships = [],
    cargo = [],
    checklists = [],
    documents = [],
    events = [],
    approvals = [],
    expenses,
    fuelLogs = [],
    demurrage,
    charterInvoices = [],
    agency = [],
    crew = [],
    statusOptions = [],
}: {
    voyage: Record<string, any>;
    relationships?: Array<Record<string, any>>;
    cargo?: Array<Record<string, any>>;
    checklists?: Array<Record<string, any>>;
    documents?: Array<Record<string, any>>;
    events?: Array<Record<string, any>>;
    approvals?: Array<Record<string, any>>;
    expenses?: { bills: Array<Record<string, any>>; total: number };
    fuelLogs?: Array<Record<string, any>>;
    demurrage?: Record<string, any>;
    charterInvoices?: Array<Record<string, any>>;
    agency?: Array<Record<string, any>>;
    crew?: Array<Record<string, any>>;
    statusOptions?: Array<{ code: string; label: string }>;
}) {
    const statusLabel = resolveVoyageStatusLabel(voyage.voyage_status, statusOptions, voyage.status_label);
    const externalLabel =
        voyage.external_approval_status === 'terkonfirmasi'
            ? 'Terkonfirmasi'
            : voyage.external_approval_status === 'menunggu'
              ? 'Menunggu'
              : 'Tidak Berlaku';

    // ===== Jadwal =====
    const plannedDuration = formatDuration(voyage.planned_departure, voyage.estimated_arrival);
    const actualDuration = formatDuration(voyage.actual_departure, voyage.actual_arrival);
    const runningDuration =
        voyage.actual_departure && !voyage.actual_arrival
            ? formatDuration(voyage.actual_departure, new Date().toISOString())
            : null;
    const departureDelay =
        voyage.planned_departure && voyage.actual_departure
            ? formatDuration(voyage.planned_departure, voyage.actual_departure)
            : null;
    const depDateTime = parseDate(voyage.actual_departure);
    const planDepDateTime = parseDate(voyage.planned_departure);
    const isLateDeparture = Boolean(depDateTime && planDepDateTime && depDateTime.getTime() > planDepDateTime.getTime());

    // ===== Muatan =====
    const cargoWeight = cargo.reduce((sum, item) => sum + Number(item.weight_ton ?? 0), 0);
    const isPassenger = voyage.vessel_type === 'kapal_penumpang';

    // ===== Checklist =====
    const wajib = checklists.filter((c) => c.applicability === 'wajib');
    const kondisional = checklists.filter((c) => c.applicability === 'kondisional');
    const wajibDone = wajib.filter((c) => c.completion_status === 'terpenuhi');
    const kondisionalDone = kondisional.filter((c) => c.completion_status === 'terpenuhi');
    const applicable = checklists.filter((c) => c.completion_status !== 'tidak_berlaku');
    const applicableDone = applicable.filter((c) => c.completion_status === 'terpenuhi');
    const pendingItems = applicable.filter((c) => c.completion_status !== 'terpenuhi');
    const notApplicable = checklists.filter((c) => c.completion_status === 'tidak_berlaku');
    const checklistPct = applicable.length > 0 ? Math.round((applicableDone.length / applicable.length) * 100) : checklists.length > 0 ? 100 : 0;

    // ===== Dokumen =====
    const verifiedDocs = documents.filter((d) => d.verification_status === 'verified');
    const docStatusCounts = documents.reduce<Record<string, number>>((acc, doc) => {
        const key = String(doc.verification_status ?? 'uploaded');
        acc[key] = (acc[key] ?? 0) + 1;
        return acc;
    }, {});

    // ===== Persetujuan =====
    const internalApprovals = approvals.filter((a) => a.scope === 'internal');
    const externalApprovals = approvals.filter((a) => a.scope === 'external' || a.scope === 'eksternal');

    // ===== Operasional =====
    const totalFuelLiters = fuelLogs.reduce((sum, item) => sum + Number(item.liters ?? 0), 0);
    const totalFuelCost = fuelLogs.reduce((sum, item) => sum + Number(item.cost ?? 0), 0);
    const fuelAnomalyCount = fuelLogs.filter((item) => item.analysis_status === 'tidak_normal').length;
    const fuelWarningCount = fuelLogs.filter((item) => item.analysis_status === 'waspada').length;
    const bills = expenses?.bills ?? [];
    const expensesTotal = Number(expenses?.total ?? 0);
    const invoiceTotal = charterInvoices.reduce((sum, inv) => sum + Number(inv.total ?? 0), 0);

    // ===== Kronologi =====
    const sortedEvents = [...events].sort((a, b) => {
        const timeA = parseDate(a.occurred_at)?.getTime() ?? 0;
        const timeB = parseDate(b.occurred_at)?.getTime() ?? 0;
        return timeB - timeA;
    });
    const latestEvents = sortedEvents.slice(0, 10);

    // ===== Bukti & catatan penutupan =====
    const evidenceItems = checklists.filter((c) => c.has_evidence && c.evidence_url);
    const closingItems = checklists.filter((c) => ['F_BUKTI_BONGKAR', 'E_SURAT_ASSIST', 'E_KONTRAK', 'E_SURAT_MUAT'].includes(String(c.code ?? '')));

    return (
        <div id="voyage-report-print" className="space-y-5">
            <style>{`
                @media print {
                    body * { visibility: hidden !important; }
                    #voyage-report-print, #voyage-report-print * { visibility: visible !important; }
                    #voyage-report-print { position: absolute; left: 0; top: 0; width: 100%; padding: 0; }
                    #voyage-report-print .no-print { display: none !important; }
                    #voyage-report-print section { box-shadow: none !important; break-inside: avoid; }
                }
            `}</style>

            {/* Kepala laporan */}
            <section className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white">
                <div className="flex flex-wrap items-start justify-between gap-4 border-l-4 border-[#1D4E9E] p-5">
                    <div className="min-w-0">
                        <p className="font-mono text-[10px] font-medium uppercase tracking-[0.2em] text-[#5B6B82]">
                            PT Teratai Sejahtera Line · Laporan Perjalanan Kapal
                        </p>
                        <h2 className="mt-1.5 text-xl font-semibold tracking-tight text-[#0F172A]">
                            {voyage.voyage_code}
                        </h2>
                        <p className="mt-1 text-sm text-[#5B6B82]">
                            {voyage.vessel_name ?? '-'} · {voyage.origin ?? '-'} → {voyage.destination ?? '-'}
                        </p>
                        <div className="mt-2.5 flex flex-wrap items-center gap-2">
                            <Badge tone={VOYAGE_STATUS_TONES[voyage.voyage_status] ?? 'neutral'}>{statusLabel}</Badge>
                            <Badge tone={externalLabel === 'Terkonfirmasi' ? 'success' : externalLabel === 'Menunggu' ? 'warning' : 'neutral'}>
                                Persetujuan eksternal: {externalLabel}
                            </Badge>
                            {voyage.charter_stage && (
                                <Badge tone="info">Tahap charter: {CHARTER_LABELS[voyage.charter_stage] ?? voyage.charter_stage}</Badge>
                            )}
                        </div>
                        <p className="mt-2 text-[11px] text-[#5B6B82]">
                            Dicetak dari sistem pada {formatDateTime(new Date().toISOString())} WITA · Indikator kesiapan bersifat internal sistem.
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={() => window.print()}
                        className="no-print inline-flex items-center gap-2 rounded-lg bg-[#1D4E9E] px-3.5 py-2 text-sm font-semibold text-white transition hover:bg-[#173F82]"
                    >
                        <Printer size={15} aria-hidden="true" />
                        Cetak Laporan
                    </button>
                </div>
            </section>

            <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
                {/* 1. Identitas Perjalanan */}
                <ReportCard title="Identitas Perjalanan" description="Data pokok perjalanan, kapal, dan pihak terkait." icon={<Anchor size={15} aria-hidden="true" />}>
                    <dl className="grid grid-cols-1 gap-x-5 gap-y-3 sm:grid-cols-2">
                        <Field label="Kode Perjalanan">
                            <span className="font-mono">{voyage.voyage_code}</span>
                        </Field>
                        <Field label="Status">{statusLabel}</Field>
                        <Field label="Kegiatan">
                            <span className="capitalize">{String(voyage.activity_type ?? '-').replaceAll('_', ' ')}</span>
                        </Field>
                        <Field label="Tipe Rute">
                            <span className="capitalize">{String(voyage.route_type ?? '-').replaceAll('_', ' ')}</span>
                        </Field>
                        <Field label="Rute Asal → Tujuan">
                            {voyage.origin ?? '-'} → {voyage.destination ?? '-'}
                        </Field>
                        <Field label="Kapal Utama">
                            {voyage.vessel_name ?? '-'}
                            {voyage.vessel_type && (
                                <span className="block text-[11px] font-normal capitalize text-[#5B6B82]">
                                    {String(voyage.vessel_type).replaceAll('_', ' ')}
                                </span>
                            )}
                        </Field>
                        <Field label="Tugboat / Tongkang" className="sm:col-span-2">
                            {relationships.length > 0 ? (
                                <span className="flex flex-wrap items-center gap-1.5">
                                    {relationships.map((r, index) => (
                                        <span key={index} className="rounded-lg bg-[#F3F6FA] px-2 py-1 text-xs font-medium text-[#0F172A]">
                                            {r.tugboat_name ?? '-'} ↔ {r.barge_name ?? '-'}
                                        </span>
                                    ))}
                                </span>
                            ) : (
                                '-'
                            )}
                        </Field>
                        <Field label="Charterer / Customer">{voyage.customer_name ?? '-'}</Field>
                        <Field label="No. Kontrak">{voyage.contract_no ?? '-'}</Field>
                        <Field label="PIC">{voyage.person_in_charge ?? '-'}</Field>
                        <Field label="No. SPAL / Tanggal">
                            {voyage.spal_number ? (
                                <>
                                    <span className="font-mono">{voyage.spal_number}</span>
                                    <span className="block text-[11px] font-normal text-[#5B6B82]">
                                        {voyage.spal_date ? formatDate(voyage.spal_date) : 'Tanggal belum diisi'}
                                    </span>
                                </>
                            ) : (
                                '-'
                            )}
                        </Field>
                    </dl>
                </ReportCard>

                {/* 2. Jadwal */}
                <ReportCard title="Jadwal Perjalanan" description="Perbandingan rencana dan realisasi keberangkatan serta ketibaan." icon={<Calendar size={15} aria-hidden="true" />}>
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm">
                            <thead>
                                <tr className="border-b border-[#E2E8F0] font-mono text-[10px] uppercase tracking-[0.12em] text-[#5B6B82]">
                                    <th className="py-2 pr-3">Tahap</th>
                                    <th className="py-2 pr-3">Rencana</th>
                                    <th className="py-2">Aktual</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[#E2E8F0]">
                                <tr>
                                    <td className="py-2.5 pr-3 text-xs font-semibold text-[#0F172A]">Keberangkatan</td>
                                    <td className="py-2.5 pr-3 text-xs text-[#0F172A]">{formatDateTime(voyage.planned_departure)}</td>
                                    <td className="py-2.5 text-xs text-[#0F172A]">
                                        {formatDateTime(voyage.actual_departure)}
                                        {isLateDeparture && departureDelay && (
                                            <span className="mt-0.5 block text-[11px] font-medium text-[#B45309]">
                                                Terlambat {departureDelay} dari rencana
                                            </span>
                                        )}
                                    </td>
                                </tr>
                                <tr>
                                    <td className="py-2.5 pr-3 text-xs font-semibold text-[#0F172A]">Ketibaan</td>
                                    <td className="py-2.5 pr-3 text-xs text-[#0F172A]">{formatDateTime(voyage.estimated_arrival)}</td>
                                    <td className="py-2.5 text-xs text-[#0F172A]">{formatDateTime(voyage.actual_arrival)}</td>
                                </tr>
                            </tbody>
                        </table>
                    </div>
                    <dl className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                            <dt className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#5B6B82]">Durasi Rencana</dt>
                            <dd className="mt-1 text-sm font-semibold text-[#0F172A]">{plannedDuration ?? '-'}</dd>
                        </div>
                        <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                            <dt className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#5B6B82]">Durasi Aktual</dt>
                            <dd className="mt-1 text-sm font-semibold text-[#0F172A]">
                                {actualDuration ?? (runningDuration ? `Masih berjalan (${runningDuration})` : '-')}
                            </dd>
                        </div>
                        <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                            <dt className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#5B6B82]">Durasi Standby / Pengisian Vessel</dt>
                            <dd className="mt-1 text-sm font-semibold text-[#0F172A]">
                                {voyage.standby_duration_minutes ? `${formatNumber(voyage.standby_duration_minutes)} menit` : '-'}
                                {' / '}
                                {voyage.vessel_filling_duration_minutes ? `${formatNumber(voyage.vessel_filling_duration_minutes)} menit` : '-'}
                            </dd>
                            {voyage.vessel_filling_started_at && (
                                <dd className="mt-0.5 text-[11px] text-[#5B6B82]">
                                    Mulai pengisian vessel: {formatDateTime(voyage.vessel_filling_started_at)}
                                </dd>
                            )}
                        </div>
                    </dl>
                </ReportCard>

                {/* 3. Muatan */}
                <ReportCard title="Muatan & Manifest" description="Rincian muatan, kapasitas, dan manifest penumpang bila ada." icon={<Ship size={15} aria-hidden="true" />}>
                    {cargo.length > 0 ? (
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-sm">
                                <thead>
                                    <tr className="border-b border-[#E2E8F0] font-mono text-[10px] uppercase tracking-[0.12em] text-[#5B6B82]">
                                        <th className="py-2 pr-3">Jenis Muatan</th>
                                        <th className="py-2 pr-3 text-right">Berat (ton)</th>
                                        <th className="py-2">Rute</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-[#E2E8F0]">
                                    {cargo.map((c) => (
                                        <tr key={c.id ?? `${c.commodity_type}-${c.origin}-${c.destination}`}>
                                            <td className="py-2.5 pr-3 text-xs font-medium capitalize text-[#0F172A]">
                                                {String(c.commodity_type ?? '-').replaceAll('_', ' ')}
                                            </td>
                                            <td className="py-2.5 pr-3 text-right font-mono text-xs tabular-nums text-[#0F172A]">
                                                {c.weight_ton !== null && c.weight_ton !== undefined ? formatNumber(Number(c.weight_ton), 2) : '-'}
                                            </td>
                                            <td className="py-2.5 text-xs text-[#5B6B82]">
                                                {c.origin ?? '-'} → {c.destination ?? '-'}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    ) : (
                        <EmptyNote>Belum ada data muatan tercatat.</EmptyNote>
                    )}
                    <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                        <Field label="Total Berat Muatan">{cargoWeight > 0 ? `${formatNumber(cargoWeight, 2)} MT` : '-'}</Field>
                        <Field label="Kapasitas">{voyage.capacity !== null && voyage.capacity !== undefined ? formatNumber(Number(voyage.capacity)) : '-'}</Field>
                        <Field label="Tiket Terjual">{voyage.tickets_sold !== null && voyage.tickets_sold !== undefined ? formatNumber(Number(voyage.tickets_sold)) : '-'}</Field>
                        <Field label="Jenis Perjalanan">{isPassenger ? 'Penumpang' : 'Barang / Charter'}</Field>
                    </dl>
                    {isPassenger && (
                        <dl className="mt-3 grid grid-cols-3 gap-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                            <Field label="Naik (Boarded)">{voyage.boarded !== null && voyage.boarded !== undefined ? formatNumber(Number(voyage.boarded)) : '-'}</Field>
                            <Field label="Turun (Landed)">{voyage.landed !== null && voyage.landed !== undefined ? formatNumber(Number(voyage.landed)) : '-'}</Field>
                            <Field label="Batal">{voyage.cancelled !== null && voyage.cancelled !== undefined ? formatNumber(Number(voyage.cancelled)) : '-'}</Field>
                        </dl>
                    )}
                </ReportCard>

                {/* 4. Awak terkait */}
                <ReportCard title="Awak Terkait" description="Awak dengan penugasan aktif pada kapal utama, tugboat, atau tongkang perjalanan ini." icon={<Users size={15} aria-hidden="true" />}>
                    {crew.length === 0 ? (
                        <EmptyNote>Belum ada data awak terkait.</EmptyNote>
                    ) : (
                        <ul className="divide-y divide-[#E2E8F0]">
                            {crew.map((member) => (
                                <li key={member.id ?? `${member.crew_id}-${member.vessel_id}`} className="flex flex-wrap items-center justify-between gap-2 py-2 first:pt-0 last:pb-0">
                                    <div className="min-w-0">
                                        <p className="truncate text-sm font-medium text-[#0F172A]">{member.name ?? '-'}</p>
                                        <p className="text-[11px] text-[#5B6B82]">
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
                </ReportCard>

                {/* 5. Ringkasan Checklist */}
                <ReportCard title="Ringkasan Checklist" description="Rekap persyaratan dokumen wajib dan kondisional perjalanan." icon={<ListChecks size={15} aria-hidden="true" />}>
                    {checklists.length === 0 ? (
                        <EmptyNote>Belum ada checklist untuk perjalanan ini.</EmptyNote>
                    ) : (
                        <>
                            <div className="mb-3 flex items-center gap-3">
                                <Bar pct={checklistPct} tone={checklistPct >= 100 ? 'ok' : 'warn'} />
                                <span className="shrink-0 font-mono text-sm font-semibold tabular-nums text-[#0F172A]">{checklistPct}%</span>
                            </div>
                            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                                <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5">
                                    <dt className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#5B6B82]">Wajib Terpenuhi</dt>
                                    <dd className="mt-0.5 text-sm font-semibold tabular-nums text-[#0F172A]">{wajibDone.length}/{wajib.length}</dd>
                                </div>
                                <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5">
                                    <dt className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#5B6B82]">Kondisional Terpenuhi</dt>
                                    <dd className="mt-0.5 text-sm font-semibold tabular-nums text-[#0F172A]">{kondisionalDone.length}/{kondisional.length}</dd>
                                </div>
                                <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5">
                                    <dt className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#5B6B82]">Berlaku Terpenuhi</dt>
                                    <dd className="mt-0.5 text-sm font-semibold tabular-nums text-[#0F172A]">{applicableDone.length}/{applicable.length}</dd>
                                </div>
                                <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5">
                                    <dt className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#5B6B82]">Tidak Berlaku</dt>
                                    <dd className="mt-0.5 text-sm font-semibold tabular-nums text-[#0F172A]">{notApplicable.length}</dd>
                                </div>
                            </dl>
                            <div className="mt-4">
                                <p className="mb-2 inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F172A]">
                                    {pendingItems.length === 0 ? (
                                        <>
                                            <CheckCircle2 size={13} className="text-[#15803D]" aria-hidden="true" />
                                            Seluruh checklist berlaku sudah terpenuhi.
                                        </>
                                    ) : (
                                        <>
                                            <Clock size={13} className="text-[#B45309]" aria-hidden="true" />
                                            Item belum terpenuhi ({pendingItems.length})
                                        </>
                                    )}
                                </p>
                                {pendingItems.length > 0 && (
                                    <ul className="space-y-1">
                                        {pendingItems.map((c) => (
                                            <li key={c.id} className="flex items-start justify-between gap-2 rounded-md bg-[#B45309]/5 px-2.5 py-1.5 text-xs text-[#0F172A]">
                                                <span>
                                                    <span className="mr-1.5 font-mono text-[10px] text-[#5B6B82]">{c.group_code ?? '-'}</span>
                                                    {c.name}
                                                    {c.applicability === 'kondisional' && (
                                                        <span className="ml-1.5 rounded bg-white px-1 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-[#5B6B82]">
                                                            Kondisional
                                                        </span>
                                                    )}
                                                </span>
                                                <span className="shrink-0 text-[11px] text-[#B45309]">{CHECK_STATUS_LABELS[c.completion_status] ?? c.completion_status}</span>
                                            </li>
                                        ))}
                                    </ul>
                                )}
                            </div>
                        </>
                    )}
                </ReportCard>

                {/* 6. Dokumen terkait */}
                <ReportCard title="Dokumen Terkait" description="Dokumen yang tertaut ke perjalanan ini beserta status verifikasinya." icon={<FileStack size={15} aria-hidden="true" />}>
                    {documents.length === 0 ? (
                        <EmptyNote>Belum ada dokumen tertaut.</EmptyNote>
                    ) : (
                        <>
                            <dl className="mb-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                                <Field label="Total Dokumen">{formatNumber(documents.length)}</Field>
                                <Field label="Terverifikasi">{formatNumber(verifiedDocs.length)}</Field>
                                <Field label="Belum Terverifikasi">{formatNumber(documents.length - verifiedDocs.length)}</Field>
                                <Field label="Kode Persyaratan">
                                    {new Set(documents.map((d) => d.requirement_code).filter(Boolean)).size} jenis
                                </Field>
                            </dl>
                            <div className="mb-3 flex flex-wrap gap-1.5">
                                {Object.entries(docStatusCounts).map(([status, count]) => (
                                    <Badge
                                        key={status}
                                        tone={status === 'verified' ? 'success' : status === 'rejected' ? 'danger' : status === 'revision_required' ? 'warning' : 'neutral'}
                                        dot={false}
                                    >
                                        {VERIFICATION_LABELS[status] ?? status}: {count}
                                    </Badge>
                                ))}
                            </div>
                            <ul className="divide-y divide-[#E2E8F0]">
                                {documents.map((d) => (
                                    <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 py-2 first:pt-0 last:pb-0">
                                        <div className="min-w-0">
                                            <p className="truncate text-xs font-medium text-[#0F172A]">{d.document_name}</p>
                                            <p className="text-[11px] text-[#5B6B82]">
                                                {[d.document_number, d.requirement_code, d.category_name].filter(Boolean).join(' · ') || '-'}
                                            </p>
                                        </div>
                                        <Badge
                                            tone={d.verification_status === 'verified' ? 'success' : d.verification_status === 'rejected' ? 'danger' : d.verification_status === 'revision_required' ? 'warning' : 'neutral'}
                                            dot={false}
                                        >
                                            {VERIFICATION_LABELS[d.verification_status] ?? d.verification_status ?? '-'}
                                        </Badge>
                                    </li>
                                ))}
                            </ul>
                        </>
                    )}
                </ReportCard>

                {/* 7. Persetujuan internal / eksternal */}
                <ReportCard title="Persetujuan Internal & Eksternal" description="Keputusan persetujuan internal serta status konfirmasi eksternal." icon={<ShieldCheck size={15} aria-hidden="true" />} className="xl:col-span-2">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div className="rounded-lg border border-[#E2E8F0] p-3">
                            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#5B6B82]">Persetujuan Internal</p>
                            {internalApprovals.length === 0 ? (
                                <p className="mt-1.5 text-xs text-[#5B6B82]">Belum ada keputusan persetujuan internal.</p>
                            ) : (
                                <ul className="mt-2 space-y-2">
                                    {internalApprovals.map((a) => (
                                        <li key={a.id} className="text-xs">
                                            <div className="flex items-center justify-between gap-2">
                                                <Badge
                                                    tone={a.status === 'approved' ? 'success' : a.status === 'rejected' ? 'danger' : 'warning'}
                                                    dot={false}
                                                >
                                                    {APPROVAL_LABELS[a.status] ?? a.status}
                                                </Badge>
                                                <span className="text-[11px] text-[#5B6B82]">{formatDateTime(a.decision_timestamp)}</span>
                                            </div>
                                            <p className="mt-1 text-[#0F172A]">{a.approver_name ?? 'Pejabat berwenang'}</p>
                                            {a.comments && <p className="mt-0.5 italic text-[#5B6B82]">&quot;{a.comments}&quot;</p>}
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </div>
                        <div className="rounded-lg border border-[#E2E8F0] p-3">
                            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#5B6B82]">Persetujuan Eksternal</p>
                            <p className="mt-1.5 text-sm font-semibold text-[#0F172A]">{externalLabel}</p>
                            <p className="mt-1 text-xs text-[#5B6B82]">
                                {voyage.has_external_evidence
                                    ? 'Bukti lampiran persetujuan eksternal tersedia.'
                                    : 'Belum ada lampiran bukti persetujuan eksternal.'}
                            </p>
                            {externalApprovals.length > 0 && (
                                <ul className="mt-2 space-y-1.5">
                                    {externalApprovals.map((a) => (
                                        <li key={a.id} className="text-xs text-[#0F172A]">
                                            <Badge tone={a.status === 'approved' ? 'success' : a.status === 'rejected' ? 'danger' : 'warning'} dot={false}>
                                                {APPROVAL_LABELS[a.status] ?? a.status}
                                            </Badge>
                                            <span className="ml-2 text-[11px] text-[#5B6B82]">{a.approver_name ?? 'Pihak eksternal'}</span>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </div>
                    </div>
                </ReportCard>

                {/* 8. Operasional */}
                <ReportCard title="Operasional, BBM & Biaya" description="Realisasi konsumsi BBM, biaya ter-tag, invoice charter, dan demurrage." icon={<Fuel size={15} aria-hidden="true" />} className="xl:col-span-2">
                    <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                        <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                            <dt className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#5B6B82]">Log BBM</dt>
                            <dd className="mt-1 font-mono text-base font-semibold tabular-nums text-[#0F172A]">{formatNumber(fuelLogs.length)}</dd>
                        </div>
                        <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                            <dt className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#5B6B82]">Total BBM</dt>
                            <dd className="mt-1 font-mono text-base font-semibold tabular-nums text-[#0F172A]">{formatNumber(totalFuelLiters, 2)} L</dd>
                        </div>
                        <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                            <dt className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#5B6B82]">Biaya BBM</dt>
                            <dd className="mt-1 font-mono text-base font-semibold tabular-nums text-[#0F172A]">{formatRupiah(totalFuelCost)}</dd>
                        </div>
                        <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                            <dt className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#5B6B82]">Anomali BBM</dt>
                            <dd className={`mt-1 font-mono text-base font-semibold tabular-nums ${fuelAnomalyCount > 0 ? 'text-[#B02229]' : 'text-[#15803D]'}`}>
                                {formatNumber(fuelAnomalyCount)}
                                {fuelWarningCount > 0 && (
                                    <span className="block text-[10px] font-normal text-[#B45309]">+ {fuelWarningCount} waspada</span>
                                )}
                            </dd>
                        </div>
                        <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                            <dt className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#5B6B82]">Biaya Lain (Bill)</dt>
                            <dd className="mt-1 font-mono text-base font-semibold tabular-nums text-[#0F172A]">{formatRupiah(expensesTotal)}</dd>
                            <dd className="text-[11px] text-[#5B6B82]">{bills.length} tagihan</dd>
                        </div>
                        <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                            <dt className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#5B6B82]">Invoice Charter</dt>
                            <dd className="mt-1 font-mono text-base font-semibold tabular-nums text-[#0F172A]">{formatRupiah(invoiceTotal)}</dd>
                            <dd className="text-[11px] text-[#5B6B82]">{charterInvoices.length} invoice</dd>
                        </div>
                    </dl>

                    <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
                        <div>
                            <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-[#0F172A]">
                                <Fuel size={13} aria-hidden="true" /> Log Konsumsi BBM
                            </p>
                            {fuelLogs.length === 0 ? (
                                <EmptyNote>Belum ada log BBM tertaut ke perjalanan ini.</EmptyNote>
                            ) : (
                                <ul className="divide-y divide-[#E2E8F0]">
                                    {fuelLogs.slice(0, 6).map((log) => (
                                        <li key={log.id} className="flex items-start justify-between gap-2 py-1.5 text-xs">
                                            <div className="min-w-0">
                                                <p className="truncate font-medium text-[#0F172A]">{log.route ?? '-'}</p>
                                                <p className="text-[11px] text-[#5B6B82]">
                                                    {formatDate(log.trip_date)} · {formatNumber(Number(log.liters ?? 0), 2)} L · {formatNumber(Number(log.duration_hours ?? 0), 2)} jam
                                                </p>
                                            </div>
                                            <Badge
                                                tone={log.analysis_status === 'tidak_normal' ? 'danger' : log.analysis_status === 'waspada' ? 'warning' : 'success'}
                                                dot={false}
                                            >
                                                {FUEL_STATUS_LABELS[log.analysis_status] ?? log.analysis_status ?? '-'}
                                            </Badge>
                                        </li>
                                    ))}
                                </ul>
                            )}
                            {fuelLogs.length > 6 && (
                                <p className="mt-1.5 text-[11px] text-[#5B6B82]">+{fuelLogs.length - 6} log lainnya pada tab Monitoring BBM.</p>
                            )}
                        </div>
                        <div className="space-y-4">
                            <div>
                                <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-[#0F172A]">
                                    <Wallet size={13} aria-hidden="true" /> Biaya Lain & Invoice Charter
                                </p>
                                {bills.length === 0 && charterInvoices.length === 0 ? (
                                    <EmptyNote>Belum ada biaya lain atau invoice charter.</EmptyNote>
                                ) : (
                                    <ul className="divide-y divide-[#E2E8F0]">
                                        {bills.map((b) => (
                                            <li key={`bill-${b.id}`} className="flex items-center justify-between gap-2 py-1.5 text-xs">
                                                <span className="min-w-0 truncate text-[#0F172A]">
                                                    {b.number} · {b.category}
                                                </span>
                                                <span className="shrink-0 font-mono text-[#0F172A]">{formatRupiah(Number(b.total ?? 0))}</span>
                                            </li>
                                        ))}
                                        {charterInvoices.map((inv) => (
                                            <li key={`inv-${inv.id}`} className="flex items-center justify-between gap-2 py-1.5 text-xs">
                                                <span className="min-w-0 truncate text-[#0F172A]">
                                                    {inv.number} · {inv.invoice_kind === 'pelunasan' ? 'Pelunasan' : 'DP'}
                                                </span>
                                                <span className="flex shrink-0 items-center gap-2">
                                                    <Badge tone={inv.status === 'paid' ? 'success' : inv.status === 'partial' ? 'warning' : 'danger'} dot={false}>
                                                        {inv.status}
                                                    </Badge>
                                                    <span className="font-mono text-[#0F172A]">{formatRupiah(Number(inv.total ?? 0))}</span>
                                                </span>
                                            </li>
                                        ))}
                                    </ul>
                                )}
                            </div>
                            {demurrage && (
                                <div>
                                    <p className="mb-1.5 text-xs font-semibold text-[#0F172A]">Demurrage & Laytime</p>
                                    <p className="text-xs text-[#5B6B82]">
                                        Laytime {(demurrage.laytime_days ?? 0) > 0 ? `${demurrage.laytime_days} hari` : 'tidak diatur'} · Waktu operasi {demurrage.elapsed_days ?? 0} hari ·{' '}
                                        {(demurrage.demurrage_days ?? 0) > 0
                                            ? `Kelebihan ${demurrage.demurrage_days} hari (${formatRupiah(Number(demurrage.demurrage_amount ?? 0))})`
                                            : 'Dalam batas laytime'}
                                        .
                                    </p>
                                </div>
                            )}
                            {agency.length > 0 && (
                                <div>
                                    <p className="mb-1.5 text-xs font-semibold text-[#0F172A]">Surat Keagenan</p>
                                    <p className="text-xs text-[#5B6B82]">
                                        {agency.length} surat keagenan diterbitkan ({agency.map((a) => a.port_type).filter(Boolean).join(', ')}).
                                    </p>
                                </div>
                            )}
                        </div>
                    </div>
                </ReportCard>

                {/* 9. Kronologi */}
                <ReportCard title="Kronologi & Log Perjalanan" description="Kejadian terbaru tercatat pada perjalanan ini (maksimal 10 kejadian terakhir)." icon={<GitCommitVertical size={15} aria-hidden="true" />}>
                    {latestEvents.length === 0 ? (
                        <EmptyNote>Belum ada riwayat kejadian tercatat.</EmptyNote>
                    ) : (
                        <ol className="relative space-y-3 border-l border-[#E2E8F0] pl-4">
                            {latestEvents.map((e) => (
                                <li key={e.id} className="relative break-inside-avoid">
                                    <span
                                        aria-hidden="true"
                                        className="absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full border-2 border-white"
                                        style={{ background: e.is_backward ? '#B45309' : '#1D4E9E' }}
                                    />
                                    <p className="text-xs font-semibold text-[#0F172A]">
                                        {e.from_label && e.to_label && e.from_label !== e.to_label
                                            ? `${e.from_label} → ${e.to_label}`
                                            : e.description}
                                    </p>
                                    {e.from_label && e.to_label && e.from_label !== e.to_label && e.description && (
                                        <p className="mt-0.5 text-[11px] leading-snug text-[#5B6B82]">{e.description}</p>
                                    )}
                                    <p className="mt-0.5 text-[11px] text-[#5B6B82]">
                                        {formatDateTime(e.occurred_at)} · Pelaku: {e.user_name ?? 'Sistem'}
                                    </p>
                                </li>
                            ))}
                        </ol>
                    )}
                    {events.length > latestEvents.length && (
                        <p className="mt-3 text-[11px] text-[#5B6B82]">
                            Menampilkan {latestEvents.length} dari {events.length} kejadian. Lihat tab Linimasa untuk riwayat lengkap.
                        </p>
                    )}
                </ReportCard>

                {/* 10. Bukti & Catatan Penutupan */}
                <ReportCard title="Bukti & Catatan Penutupan" description="Bukti checklist (foto atau PDF), catatan penutupan, dan status item kunci penutupan." icon={<Camera size={15} aria-hidden="true" />}>
                    <div className="space-y-4">
                        <div>
                            <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-[#0F172A]">
                                <FileText size={13} aria-hidden="true" /> Bukti Checklist Tersimpan ({evidenceItems.length})
                            </p>
                            {evidenceItems.length === 0 ? (
                                <EmptyNote>Belum ada bukti checklist yang diunggah.</EmptyNote>
                            ) : (
                                <ul className="space-y-2">
                                    {evidenceItems.map((c) => {
                                        const isPdf = c.evidence_type === 'pdf';
                                        const hasCoords =
                                            c.evidence_lat !== null && c.evidence_lat !== undefined && c.evidence_lng !== null && c.evidence_lng !== undefined;
                                        return (
                                            <li key={c.id} className="flex items-start gap-3 rounded-lg border border-[#E2E8F0] p-2.5">
                                                {isPdf ? (
                                                    <span className="flex h-14 w-20 shrink-0 flex-col items-center justify-center gap-0.5 rounded-md bg-[#F3F6FA] text-[10px] font-semibold text-[#B02229]">
                                                        <FileText size={16} aria-hidden="true" /> PDF
                                                    </span>
                                                ) : (
                                                    <a
                                                        href={c.evidence_url}
                                                        target="_blank"
                                                        rel="noreferrer"
                                                        className="block h-14 w-20 shrink-0 overflow-hidden rounded-md border border-[#E2E8F0] bg-[#F3F6FA]"
                                                        title="Buka bukti"
                                                    >
                                                        <img src={c.evidence_url} alt={`Bukti ${c.name}`} className="h-full w-full object-cover" />
                                                    </a>
                                                )}
                                                <div className="min-w-0 text-[11px] leading-snug text-[#5B6B82]">
                                                    <p className="text-xs font-semibold text-[#0F172A]">{c.name}</p>
                                                    <p>
                                                        {EVIDENCE_SOURCE_LABELS[c.evidence_source] ?? c.evidence_source ?? '-'}
                                                        {' · '}
                                                        {formatDateTime(c.evidence_captured_at)}
                                                    </p>
                                                    {c.evidence_original_name && (
                                                        <p className="truncate" title={c.evidence_original_name}>
                                                            Berkas: {c.evidence_original_name}
                                                        </p>
                                                    )}
                                                    <p className="inline-flex items-center gap-1 font-mono">
                                                        <MapPin size={11} aria-hidden="true" />
                                                        {hasCoords
                                                            ? `${Number(c.evidence_lat).toFixed(6)}, ${Number(c.evidence_lng).toFixed(6)}`
                                                            : 'GPS: -'}
                                                    </p>
                                                    {c.notes && <p className="mt-0.5 text-[#0F172A]">Catatan: {c.notes}</p>}
                                                </div>
                                            </li>
                                        );
                                    })}
                                </ul>
                            )}
                        </div>

                        <div>
                            <p className="mb-2 text-xs font-semibold text-[#0F172A]">Status Item Kunci Penutupan</p>
                            {closingItems.length === 0 ? (
                                <EmptyNote>Belum ada data item kunci penutupan.</EmptyNote>
                            ) : (
                                <ul className="space-y-1">
                                    {closingItems.map((c) => (
                                        <li key={c.id} className="flex items-center justify-between gap-2 rounded-md bg-[#F8FAFC] px-2.5 py-1.5 text-xs">
                                            <span className="min-w-0 truncate text-[#0F172A]">
                                                <span className="mr-1.5 font-mono text-[10px] text-[#5B6B82]">{c.code}</span>
                                                {c.name}
                                            </span>
                                            <span className="flex shrink-0 items-center gap-1.5">
                                                {c.has_evidence && <Badge tone="info" dot={false}>Bukti</Badge>}
                                                <Badge tone={c.completion_status === 'terpenuhi' ? 'success' : c.completion_status === 'tidak_berlaku' ? 'neutral' : 'warning'} dot={false}>
                                                    {CHECK_STATUS_LABELS[c.completion_status] ?? c.completion_status}
                                                </Badge>
                                            </span>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </div>

                        <div>
                            <p className="mb-1.5 text-xs font-semibold text-[#0F172A]">Catatan Perjalanan</p>
                            {voyage.notes ? (
                                <p className="whitespace-pre-line rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs leading-relaxed text-[#0F172A]">
                                    {voyage.notes}
                                </p>
                            ) : (
                                <EmptyNote>Belum ada catatan perjalanan.</EmptyNote>
                            )}
                        </div>
                    </div>
                </ReportCard>
            </div>
        </div>
    );
}
