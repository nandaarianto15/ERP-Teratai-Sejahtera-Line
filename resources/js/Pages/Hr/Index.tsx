import Badge, { type BadgeTone } from '@/Components/ui/Badge';
import Card from '@/Components/ui/Card';
import ConfirmModal from '@/Components/ui/ConfirmModal';
import EmptyState from '@/Components/ui/EmptyState';
import FilterPanel, { FilterField } from '@/Components/ui/FilterPanel';
import Modal from '@/Components/Modal';
import FormErrors from '@/Components/FormErrors';
import PriceInput from '@/Components/PriceInput';
import PageHeader from '@/Components/ui/PageHeader';
import PrimaryButton from '@/Components/PrimaryButton';
import SecondaryButton from '@/Components/SecondaryButton';
import TabNav from '@/Components/ui/TabNav';
import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { classNames, formatDate, formatRupiah } from '@/lib/format';
import { type PageProps } from '@/types';
import { useSync } from '@/lib/sync/SyncProvider';
import { Head, router, useForm } from '@inertiajs/react';
import { AlertTriangle, Briefcase, CalendarDays, CheckCircle2, ChevronDown, Clock, ExternalLink, FileText, GraduationCap, Pencil, Plus, Printer, QrCode, RefreshCw, Search, ShieldCheck, Trash2, UserX, Users } from 'lucide-react';
import { Button, Checkbox, Col, Divider, Form, Input, InputNumber, Row, Select as AntSelect, Table, Tag } from 'antd';
import { QRCodeSVG } from 'qrcode.react';
import { FormEvent, useEffect, useState } from 'react';

const LEGACY_RANKS: [string, string][] = [
    ['nakhoda', 'Nakhoda'],
    ['chief_engineer', 'Chief Engineer'],
    ['mualim', 'Mualim I'],
    ['mualim_2', 'Mualim II'],
    ['juru_mudi', 'Juru Mudi'],
    ['kelasi', 'Kelasi'],
    ['oiler', 'Oiler'],
    ['juru_masak', 'Juru Masak'],
    ['abk', 'ABK'],
];

const CERT_TYPES: [string, string][] = [
    ['buku_pelaut', 'Buku Pelaut'],
    ['ant_iii_m', 'ANT III M'], ['ant_iii', 'ANT III'], ['ant_iv_m', 'ANT IV M'], ['ant_iv', 'ANT IV'],
    ['att_iii_m', 'ATT III M'], ['att_iii', 'ATT III'], ['att_iv_m', 'ATT IV M'], ['att_iv', 'ATT IV'],
    ['ratings_deck', 'RATINGS DECK'], ['ratings_engine', 'RATINGS ENGINE'],
    ['bst', 'BST'], ['mfa', 'Medical Fitness (MFA)'], ['mc', 'MC'], ['scrb', 'SCRB'], ['aff', 'AFF'],
    ['brm', 'BRM'], ['erm', 'ERM'], ['radar', 'RADAR'], ['arpa', 'ARPA'], ['ecdis', 'ECDIS'],
    ['sso', 'SSO'], ['sat', 'SAT'], ['ijazah', 'Ijazah'],
    ['skk', 'SKK'], ['medical_fitness', 'Medical Fitness'], ['roc', 'ROC'], ['cdc', 'CDC / Buku Pelaut (lama)'],
    ['passport', 'Passpor'], ['lainnya', 'Lainnya'],
];

/** Hitung usia dari birth_date (YYYY-MM-DD). */
function hitungUsia(birthDate?: string | null): { usia: number } | null {
    if (! birthDate) return null;
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(birthDate));
    if (! match) return null;
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    if (! year || ! month || ! day) return null;
    const now = new Date();
    let usia = now.getFullYear() - year;
    const bulanIni = now.getMonth() + 1;
    if (bulanIni < month || (bulanIni === month && now.getDate() < day)) usia -= 1;
    if (usia < 0) return null;
    return { usia };
}

/** Label ringkas usia; "-" bila tanggal lahir kosong. */
function usiaLabel(birthDate?: string | null): string {
    const info = hitungUsia(birthDate);
    return info ? `Usia ${info.usia} th` : '-';
}

type RankOption = { value: string; label: string };

/** Gabungkan jabatan bawaan dengan jabatan kustom (tanpa duplikat, case-insensitive). */
function gabungJabatan(base: [string, string][], extra: [string, string][]): [string, string][] {
    const list: [string, string][] = [...base];
    const known = new Set<string>();
    list.forEach(([value, label]) => {
        known.add(value.trim().toLowerCase());
        known.add(label.trim().toLowerCase());
    });
    for (const [rawValue, rawLabel] of extra) {
        const value = rawValue.trim();
        if (! value) continue;
        const label = rawLabel.trim() || value;
        const vKey = value.toLowerCase();
        const lKey = label.toLowerCase();
        if (known.has(vKey) || known.has(lKey)) continue;
        list.push([value, label]);
        known.add(vKey);
        known.add(lKey);
    }
    return list;
}

/** Combobox creatable: pilih dari daftar atau tambah opsi baru langsung dari dropdown. */
function CreatableSelect({
    value,
    options,
    onChange,
    onAdd,
    placeholder = 'Pilih atau ketik',
    addLabel = 'Tambah',
    allowClear = false,
}: {
    value: string;
    options: RankOption[];
    onChange: (value: string) => void;
    onAdd: (label: string) => void;
    placeholder?: string;
    addLabel?: string;
    allowClear?: boolean;
}) {
    const [search, setSearch] = useState('');
    const trimmed = search.trim();
    const existing = trimmed
        ? options.find((o) => o.value.toLowerCase() === trimmed.toLowerCase() || o.label.toLowerCase() === trimmed.toLowerCase())
        : undefined;

    const addOption = () => {
        if (! trimmed) return;
        if (existing) {
            onChange(existing.value);
        } else {
            onAdd(trimmed);
            onChange(trimmed);
        }
        setSearch('');
    };

    return (
        <AntSelect
            value={value || undefined}
            onChange={(v) => { onChange(v ?? ''); setSearch(''); }}
            onSelect={() => setSearch('')}
            onBlur={() => setSearch('')}
            onClear={() => setSearch('')}
            allowClear={allowClear}
            placeholder={placeholder}
            style={{ width: '100%' }}
            showSearch={{
                searchValue: search,
                onSearch: setSearch,
                optionFilterProp: 'label',
                filterOption: (input, option) => {
                    const q = input.toLowerCase();
                    return String(option?.label ?? '').toLowerCase().includes(q)
                        || String(option?.value ?? '').toLowerCase().includes(q);
                },
            }}
            options={options}
            popupRender={(menu) => (
                <>
                    {menu}
                    {trimmed.length > 0 && ! existing && (
                        <div className="border-t border-[#E2E8F0] p-1">
                            <button
                                type="button"
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={addOption}
                                className="flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-left text-xs font-medium text-[#1D4E9E] hover:bg-[#EEF4FC]"
                            >
                                <Plus size={13} /> {`${addLabel} '${trimmed}'`}
                            </button>
                        </div>
                    )}
                </>
            )}
        />
    );
}

/** Combobox jabatan ABK: pilih dari daftar atau tambah jabatan baru langsung dari dropdown. */
function CreatableRankSelect(props: Omit<Parameters<typeof CreatableSelect>[0], 'addLabel'>) {
    return <CreatableSelect {...props} addLabel="Tambah jabatan" placeholder={props.placeholder ?? 'Pilih atau ketik jabatan'} />;
}

/** Daftar bawaan jabatan karyawan kantor (opsi dari data karyawan & tambahan sesi ikut digabung). */
const DEFAULT_POSITIONS = [
    'Direktur', 'Manager', 'Supervisor', 'Staf', 'Admin', 'Kasir', 'Akuntan',
    'HR Officer', 'Marketing', 'Operator', 'Satpam', 'OB',
];

/** Daftar bawaan departemen karyawan kantor. */
const DEFAULT_DEPARTMENTS = [
    'Direksi', 'Operasional', 'Keuangan', 'SDM & Umum', 'Pemasaran', 'IT', 'Gudang', 'Logistik', 'K3',
];

/** Gabungkan opsi teks (bawaan + data existing + tambahan sesi) tanpa duplikat case-insensitive. */
function mergeTextOptions(defaults: string[], existing: unknown[], custom: string[], current?: unknown): RankOption[] {
    const seen = new Set<string>();
    const out: RankOption[] = [];
    for (const raw of [...defaults, ...existing, ...custom, current]) {
        const text = String(raw ?? '').trim();
        if (! text) continue;
        const key = text.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        out.push({ value: text, label: text });
    }
    return out;
}

/** Baca opsi kustom yang tersimpan di sessionStorage (opsional, aman bila tidak tersedia). */
function readSessionList(key: string): string[] {
    try {
        if (typeof window === 'undefined') return [];
        const raw = window.sessionStorage.getItem(key);
        const parsed = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [];
    } catch {
        return [];
    }
}

/** Simpan opsi kustom agar tetap muncul pada form berikutnya dalam sesi yang sama. */
function writeSessionList(key: string, list: string[]) {
    try {
        if (typeof window === 'undefined') return;
        window.sessionStorage.setItem(key, JSON.stringify(list));
    } catch {
        // abaikan bila storage tidak tersedia
    }
}

interface LeaveQrInfo {
    exists: boolean;
    active: boolean;
    url: string | null;
    expires_at: string | null;
    expires_at_label: string | null;
    issued_by?: string | null;
    revoked?: boolean;
    valid_hours?: number;
}

/** Kartu QR pengajuan cuti: HR menerbitkan QR (berlaku 12 jam) untuk di-scan pekerja. */
function LeaveQrCard({
    leaveQr,
    canManage,
}: {
    leaveQr?: LeaveQrInfo | null;
    canManage: boolean;
}) {
    const [now, setNow] = useState<number>(() => Date.now());
    const [processing, setProcessing] = useState(false);

    useEffect(() => {
        const timer = window.setInterval(() => setNow(Date.now()), 1000);
        return () => window.clearInterval(timer);
    }, []);

    const expiresMs = leaveQr?.expires_at ? new Date(leaveQr.expires_at).getTime() : 0;
    const remainingMs = leaveQr?.active && expiresMs > 0 ? Math.max(0, expiresMs - now) : 0;
    const active = Boolean(leaveQr?.active) && remainingMs > 0;
    const hours = Math.floor(remainingMs / 3600000);
    const minutes = Math.floor((remainingMs % 3600000) / 60000);
    const seconds = Math.floor((remainingMs % 60000) / 1000);
    const countdown = `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
    const validHours = leaveQr?.valid_hours ?? 12;

    const regenerate = () => {
        if (processing) return;
        setProcessing(true);
        router.post(
            '/sdm/cuti/qr',
            {},
            {
                preserveScroll: true,
                onFinish: () => setProcessing(false),
            },
        );
    };

    return (
        <Card
            title={
                <span className="inline-flex items-center gap-2">
                    <QrCode size={15} className="text-[#1D4E9E]" />
                    QR Pengajuan Cuti untuk Pekerja
                </span>
            }
            description={`Terbitkan QR terlebih dahulu. Pekerja scan QR untuk membuka form pengajuan cuti/izin dari ponsel. QR hanya berlaku ${validHours} jam; jika hangus, HR harus generate ulang.`}
        >
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
                <div className="space-y-3">
                    {active ? (
                        <div className="inline-flex items-center gap-2 rounded-full border border-[#C7E6D2] bg-[#EAF7EF] px-3 py-1.5 text-xs font-bold text-[#15803D]">
                            <span className="h-2 w-2 rounded-full bg-[#15803D]" />
                            QR Aktif · sisa {countdown}
                        </div>
                    ) : leaveQr?.exists ? (
                        <div className="inline-flex items-center gap-2 rounded-full border border-[#F3C4C6] bg-[#FDECEC] px-3 py-1.5 text-xs font-bold text-[#C0262D]">
                            <AlertTriangle size={13} />
                            {leaveQr.revoked ? 'QR sudah diganti' : 'QR kedaluwarsa'} · perlu generate ulang
                        </div>
                    ) : (
                        <div className="inline-flex items-center gap-2 rounded-full border border-[#E2E8F0] bg-[#F3F6FA] px-3 py-1.5 text-xs font-bold text-[#5B6B82]">
                            <QrCode size={13} />
                            Belum ada QR yang diterbitkan
                        </div>
                    )}

                    <div className="space-y-1 text-xs leading-relaxed text-[#5B6B82]">
                        {active ? (
                            <>
                                <p>
                                    Berlaku sampai <strong className="text-[#0F172A]">{leaveQr?.expires_at_label ?? '-'}</strong>
                                    {leaveQr?.issued_by ? ` · diterbitkan oleh ${leaveQr.issued_by}` : ''}
                                </p>
                                <p>Pekerja cukup scan QR dari kamera ponsel, isi form, lalu kirim. Pengajuan otomatis masuk daftar di bawah dengan status Diajukan.</p>
                            </>
                        ) : (
                            <p>
                                Klik tombol <strong className="text-[#0F172A]">Terbitkan QR</strong> untuk membuat QR baru yang berlaku {validHours} jam.
                                {leaveQr?.exists ? ' QR lama tidak dapat dipakai lagi.' : ''}
                            </p>
                        )}
                    </div>

                    {canManage && (
                        <div className="flex flex-wrap items-center gap-2">
                            <Button
                                type="primary"
                                icon={active ? <RefreshCw size={14} /> : <QrCode size={14} />}
                                loading={processing}
                                onClick={regenerate}
                            >
                                {active || leaveQr?.exists ? 'Generate Ulang QR' : 'Terbitkan QR'}
                            </Button>
                            {active && leaveQr?.url && (
                                <a href={leaveQr.url} target="_blank" rel="noreferrer">
                                    <Button icon={<ExternalLink size={14} />}>Buka Halaman Pengajuan</Button>
                                </a>
                            )}
                        </div>
                    )}
                </div>

                <div className="flex justify-center lg:justify-end">
                    {active && leaveQr?.url ? (
                        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-3 shadow-[0_10px_30px_-18px_rgba(15,23,42,0.35)]">
                            <QRCodeSVG
                                value={leaveQr.url}
                                size={188}
                                level="M"
                                marginSize={2}
                                fgColor="#0F172A"
                                bgColor="#FFFFFF"
                                title="QR Pengajuan Cuti"
                            />
                            <p className="mt-2 max-w-[188px] break-all text-center font-mono text-[9px] leading-snug text-[#8796AA]">
                                {leaveQr.url.replace(/^https?:\/\//, '')}
                            </p>
                        </div>
                    ) : (
                        <div className="flex h-[214px] w-[214px] flex-col items-center justify-center rounded-2xl border border-dashed border-[#E2E8F0] bg-[#F8FAFC] p-4 text-center">
                            <QrCode size={44} className="text-[#C9D2DE]" />
                            <p className="mt-2 text-xs font-semibold text-[#5B6B82]">QR belum aktif</p>
                            <p className="mt-0.5 text-[11px] leading-snug text-[#8796AA]">Terbitkan QR untuk ditampilkan di sini.</p>
                        </div>
                    )}
                </div>
            </div>
        </Card>
    );
}

export default function HrIndex({
    tab,
    crews,
    vessels,
    employees,
    rankList,
    horLogs,
    horCrew,
    horMonth,
    horCrewId,
    horAccess,
    canHorManage,
    leaveRequests = [],
    leaveBalances = {},
    leaveQr = null,
    leaveTypes = ['Tahunan', 'Sakit', 'Izin', 'Melahirkan', 'Cuti Besar', 'Unpaid'],
    cutiJatah = 12,
    trainings = [],
    letters = [],
    letterTypes = ['Kontrak Baru', 'Perpanjang Kontrak', 'SP 1', 'SP 2', 'SP 3', 'Pemutusan Hubungan Kerja (PHK)', 'Surat Pengalaman Kerja', 'Surat Keterangan Bekerja', 'Mutasi', 'Surat Keterangan Aktif', 'Slip Gaji'],
    canManage = false,
    sdmStats,
}: PageProps<{
    tab: string;
    sdmStats?: {
        crew_active: number;
        office_active: number;
        crew_inactive?: number;
        office_inactive?: number;
        hor_logs_count: number;
        hor_non_compliant: number;
    };
    crews?: Array<Record<string, any>>;
    vessels?: Array<{ id: number; vessel_name: string }>;
    employees?: Array<Record<string, any>>;
    rankList?: Array<{ value: string; label: string }>;
    horLogs?: Array<Record<string, any>>;
    horCrew?: Array<{ id: number; name: string; rank: string }>;
    horMonth?: string;
    horCrewId?: number | null;
    horAccess?: boolean;
    canHorManage?: boolean;
    leaveRequests?: Array<Record<string, any>>;
    leaveBalances?: Record<string, { jatah: number; terpakai: number; sisa: number }>;
    leaveQr?: LeaveQrInfo | null;
    leaveTypes?: string[];
    cutiJatah?: number;
    trainings?: Array<Record<string, any>>;
    letters?: Array<Record<string, any>>;
    letterTypes?: string[];
    canManage?: boolean;
}>) {
    const RANKS: [string, string][] = (rankList ?? LEGACY_RANKS.map(([value, label]) => ({ value, label })))
        .map((r: any) => [String(r.value ?? r[0]), String(r.label ?? r[1])]);
    const [customRanks, setCustomRanks] = useState<[string, string][]>([]);
    const [customPositions, setCustomPositions] = useState<string[]>(() => readSessionList('hr:custom-positions'));
    const [customDepartments, setCustomDepartments] = useState<string[]>(() => readSessionList('hr:custom-departments'));

    const [modal, setModal] = useState<null | 'crew' | 'employee' | 'cert' | 'editCrew' | 'editCert' | 'editAssignment' | 'addAssignment' | 'editEmployee'
        | 'hor' | 'leave' | 'editLeave' | 'training' | 'letter'>(null);
    const [editLeave, setEditLeave] = useState<any>(null);
    const todayStr = new Date().toISOString().slice(0, 10);
    const leaveForm = useForm({
        employee: '', type: 'Tahunan', from_date: todayStr, to_date: todayStr, note: '', file_url: '',
    });
    const trainingForm = useForm({
        title: '', date: todayStr, provider: '', participants: [] as string[], notes: '',
    });
    const currentMonth = todayStr.slice(0, 7);
    const letterForm = useForm({
        employee: '', jenis: 'Kontrak Baru', doc_no: '', contract_no: '', contract_start: todayStr, contract_end: '', tanggal: todayStr,
        period: currentMonth, isi: '',
    });
    const [certCrewId, setCertCrewId] = useState<number | null>(null);
    const [editCrew, setEditCrew] = useState<any>(null);
    const [editCert, setEditCert] = useState<{ crewId: number; cert: any } | null>(null);
    const [editAssignment, setEditAssignment] = useState<any>(null);
    const [addAssignmentCrewId, setAddAssignmentCrewId] = useState<number | null>(null);
    const [editEmployee, setEditEmployee] = useState<any>(null);
    const [confirmDel, setConfirmDel] = useState<{ url: string; label: string } | null>(null);
    const [busy, setBusy] = useState(false);
    const [printVessel, setPrintVessel] = useState('');
    const [search, setSearch] = useState('');
    const [expandedCrew, setExpandedCrew] = useState<number | null>(null);

    const crewForm = useForm({
        name: '', kode_nik: '', nik: '', birth_place: '', birth_date: '', gender: 'L', phone: '', npwp: '',
        seafarer_code: '', sccw: '', no_pkl: '', joined_on: '',
        rank: 'kelasi_2', base_salary: '', allowances: '', employment_type: 'PKWT', ptkp_status: 'TK/0', dependents: '0',
        contract_end: '', wage_type: 'Bulanan', marital: 'TK', education: 'SMA/SMK', work_start: '', work_end: '',
        status: 'aktif', vessel_id: '', assignment_role: '',
    });
    const employeeForm = useForm({
        name: '', nik: '', npwp: '', position: '', department: '', join_date: '',
        status: 'aktif', employment_type: 'PKWTT', ptkp_status: 'TK/0', dependents: '0', base_salary: '', allowances: '',
        contract_end: '', wage_type: 'Bulanan', birth_date: '', gender: 'L', marital: 'TK', education: 'SMA/SMK', phone: '',
        work_start: '', work_end: '',
    });
    const certForm = useForm({
        cert_type: 'buku_pelaut', number: '', issued_at: '', has_expiry: true, expiry_date: '',
    });
    const editCrewForm = useForm({
        name: '', kode_nik: '', nik: '', birth_place: '', birth_date: '', gender: 'L', phone: '', npwp: '',
        seafarer_code: '', sccw: '', no_pkl: '', joined_on: '',
        rank: 'kelasi_2', base_salary: '', allowances: '', employment_type: 'PKWT', ptkp_status: 'TK/0', dependents: '0', status: 'aktif',
        contract_end: '', wage_type: 'Bulanan', marital: 'TK', education: 'SMA/SMK', work_start: '', work_end: '',
    });
    const editCertForm = useForm({
        cert_type: 'buku_pelaut', number: '', issued_at: '', has_expiry: true, expiry_date: '',
    });
    const assignmentForm = useForm({
        crew_id: '', vessel_id: '', role: '', start_date: '', end_date: '',
    });
    const editAssignmentForm = useForm({
        vessel_id: '', role: '', start_date: '', end_date: '', status: 'aktif',
    });
    const editEmployeeForm = useForm({
        name: '', nik: '', npwp: '', position: '', department: '', join_date: '',
        status: 'aktif', employment_type: 'PKWTT', ptkp_status: 'TK/0', dependents: '0', base_salary: '', allowances: '',
        contract_end: '', wage_type: 'Bulanan', birth_date: '', gender: 'L', marital: 'TK', education: 'SMA/SMK', phone: '',
        work_start: '', work_end: '',
    });
    const { engine } = useSync();
    const HOR_VLABEL: Record<string, string> = {
        rest_min_10h: 'Istirahat < 10 jam / 24 jam',
        rest_block_min_6h: 'Tidak ada blok istirahat ≥ 6 jam',
        work_max_14h: 'Kerja > 14 jam / 24 jam',
        rest_min_77h_week: 'Istirahat mingguan < 77 jam',
    };
    const [horFilter, setHorFilter] = useState({
        crew_id: String(horCrewId ?? ''),
        month: horMonth ?? new Date().toISOString().slice(0, 7),
    });
    const [editHor, setEditHor] = useState<any>(null);
    const horForm = useForm({
        crew_id: '', log_date: '', notes: '', client_uuid: '',
        rest_entries: [{ start: '00:00', end: '06:00' }] as Array<{ start: string; end: string }>,
    });

    const reloadHor = () => router.get('/sdm', {
        tab: 'hor',
        crew_id: horFilter.crew_id || undefined,
        month: horFilter.month,
    }, { preserveState: true, preserveScroll: true });

    const openHorAdd = () => {
        setEditHor(null);
        horForm.setData({
            crew_id: horFilter.crew_id,
            log_date: new Date().toISOString().slice(0, 10),
            notes: '',
            client_uuid: typeof crypto !== 'undefined' && crypto.randomUUID
                ? crypto.randomUUID()
                : `hor-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
            rest_entries: [{ start: '00:00', end: '06:00' }],
        });
        setModal('hor');
    };

    const openHorEdit = (log: any) => {
        setEditHor(log);
        horForm.setData({
            crew_id: String(log.crew_id),
            log_date: log.log_date,
            notes: log.notes ?? '',
            client_uuid: log.client_uuid ?? '',
            rest_entries: (log.rest_entries?.length ? log.rest_entries : [{ start: '00:00', end: '06:00' }]),
        });
        setModal('hor');
    };

    const submitHor = (e: FormEvent) => {
        e.preventDefault();
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
            void engine.enqueue({
                entity_type: 'hours_of_rest',
                label: `Jam istirahat ${horForm.data.log_date}${editHor ? ' (ubah)' : ''}`,
                priority: 'safety',
                payload: {
                    crew_id: Number(horForm.data.crew_id),
                    log_date: horForm.data.log_date,
                    rest_entries: horForm.data.rest_entries,
                    notes: horForm.data.notes || undefined,
                    client_uuid: horForm.data.client_uuid || undefined,
                },
            });
            engine.notify(`Jam istirahat ${horForm.data.log_date} masuk antrean offline - otomatis terkirim saat online.`);
            setModal(null);
            setEditHor(null);
            return;
        }
        const opts = { preserveScroll: true, onSuccess: () => { setModal(null); setEditHor(null); } };
        if (editHor) {
            horForm.put(`/sdm/hor/${editHor.id}`, opts);
        } else {
            horForm.post('/sdm/hor', opts);
        }
    };

    const setHorEntry = (idx: number, field: 'start' | 'end', value: string) => {
        horForm.setData('rest_entries', horForm.data.rest_entries.map((entry, i) => (
            i === idx ? { ...entry, [field]: value } : entry
        )));
    };

    const horPreview = (() => {
        let rest = 0;
        let longest = 0;
        for (const entry of horForm.data.rest_entries) {
            if (!/^\d{2}:\d{2}$/.test(entry.start) || !/^\d{2}:\d{2}$/.test(entry.end)) continue;
            const [sh, sm] = entry.start.split(':').map(Number);
            const [eh, em] = entry.end.split(':').map(Number);
            const mins = eh * 60 + em - (sh * 60 + sm);
            if (mins <= 0) continue;
            rest += mins;
            longest = Math.max(longest, mins);
        }
        rest = Math.min(rest, 1440);
        const work = 1440 - rest;
        const violations: string[] = [];
        if (rest < 600) violations.push('rest_min_10h');
        if (rest > 0 && longest < 360) violations.push('rest_block_min_6h');
        if (work > 840) violations.push('work_max_14h');
        return { rest, work, violations };
    })();

    const horLogsList = horLogs ?? [];
    const horWeeks = (() => {
        const [y, m] = horFilter.month.split('-').map(Number);
        if (!y || !m) return [];
        const daysInMonth = new Date(y, m, 0).getDate();
        const byDate = new Map(horLogsList.map((l: any) => [l.log_date, l]));
        const weeks: Array<{ label: string; range: string; restH: number; complete: boolean; ok: boolean }> = [];
        for (let day = 1; day <= daysInMonth; day += 7) {
            const endDay = Math.min(day + 6, daysInMonth);
            let sum = 0;
            let logged = 0;
            let total = 0;
            for (let d = day; d <= endDay; d++) {
                total++;
                const dateStr = `${horFilter.month}-${String(d).padStart(2, '0')}`;
                const log = byDate.get(dateStr);
                if (log) {
                    logged++;
                    sum += Number(log.total_rest_minutes ?? 0);
                }
            }
            const restH = Math.round((sum / 60) * 10) / 10;
            weeks.push({
                label: `Minggu ${weeks.length + 1}`,
                range: `${String(day).padStart(2, '0')}/${String(m).padStart(2, '0')} - ${String(endDay).padStart(2, '0')}/${String(m).padStart(2, '0')}`,
                restH,
                complete: logged === total,
                ok: logged === total && restH >= 77,
            });
        }
        return weeks;
    })();

    const horStats = {
        recorded: horLogsList.length,
        compliant: horLogsList.filter((l: any) => l.is_compliant).length,
        violations: horLogsList.filter((l: any) => !l.is_compliant).length,
        avgRest: horLogsList.length
            ? Math.round((horLogsList.reduce((s: number, l: any) => s + Number(l.total_rest_minutes ?? 0), 0) / horLogsList.length / 60) * 10) / 10
            : 0,
    };

    const horStatusBadge = (log: any) => {
        if (log.is_compliant) {
            return <Badge tone="success"><CheckCircle2 size={11} /> Patuh</Badge>;
        }
        return (
            <Badge tone="danger">
                <AlertTriangle size={11} /> Langgar: {(log.violations ?? []).map((v: string) => HOR_VLABEL[v] ?? v).join('; ')}
            </Badge>
        );
    };

    const submitEditEmployee = (e: FormEvent) => {
        e.preventDefault();
        if (! editEmployee) return;
        editEmployeeForm.put(`/sdm/karyawan/${editEmployee.id}`, { preserveScroll: true, onSuccess: () => { setModal(null); setEditEmployee(null); } });
    };

    const peopleOptions = (employees ?? [])
        .filter((e: any) => e.key && e.category)
        .map((e: any) => ({ value: e.key, label: `${e.name} - ${e.category} · ${e.employment_type}` }));

    const openLeaveAdd = () => {
        setEditLeave(null);
        leaveForm.setData({ employee: '', type: 'Tahunan', from_date: todayStr, to_date: todayStr, note: '', file_url: '' });
        leaveForm.clearErrors();
        setModal('leave');
    };
    const openLeaveEdit = (l: any) => {
        setEditLeave(l);
        leaveForm.setData({
            employee: l.employee_key, type: l.type, from_date: l.from_date, to_date: l.to_date, note: l.note ?? '', file_url: l.file_url ?? '',
        });
        leaveForm.clearErrors();
        setModal('editLeave');
    };
    const submitLeave = (e: FormEvent) => {
        e.preventDefault();
        const [employee_type, employee_id] = leaveForm.data.employee.split(':');
        const approvedFinal = editLeave && ['Disetujui', 'Ditolak'].includes(editLeave.status);
        if (editLeave) {
            if (approvedFinal) {
                leaveForm.transform((d) => ({ note: d.note, file_url: d.file_url }));
            } else {
                leaveForm.transform((d) => ({ type: d.type, from_date: d.from_date, to_date: d.to_date, note: d.note, file_url: d.file_url }));
            }
            leaveForm.put(`/sdm/cuti/${editLeave.id}`, { preserveScroll: true, onSuccess: () => { setModal(null); setEditLeave(null); } });
        } else {
            leaveForm.transform((d) => ({
                employee_type, employee_id: Number(employee_id), type: d.type, from_date: d.from_date, to_date: d.to_date,
                note: d.note, file_url: d.file_url,
            }));
            leaveForm.post('/sdm/cuti', { preserveScroll: true, onSuccess: () => { setModal(null); setEditLeave(null); } });
        }
    };
    const approveLeave = (l: any, stage: 'atasan' | 'final') => {
        router.post(`/sdm/cuti/${l.id}/approve`, { stage }, { preserveScroll: true });
    };
    const rejectLeave = (l: any) => {
        router.post(`/sdm/cuti/${l.id}/reject`, {}, { preserveScroll: true });
    };
    const openTrainingAdd = () => {
        trainingForm.setData({ title: '', date: todayStr, provider: '', participants: [], notes: '' });
        trainingForm.clearErrors();
        setModal('training');
    };
    const submitTraining = (e: FormEvent) => {
        e.preventDefault();
        trainingForm.post('/sdm/training', { preserveScroll: true, onSuccess: () => setModal(null) });
    };
    const openLetterAdd = () => {
        letterForm.setData({
            employee: '', jenis: 'Kontrak Baru', doc_no: '', contract_no: '', contract_start: todayStr, contract_end: '',
            tanggal: todayStr, period: currentMonth, isi: '',
        });
        letterForm.clearErrors();
        setModal('letter');
    };
    const submitLetter = (e: FormEvent) => {
        e.preventDefault();
        const [employee_type, employee_id] = letterForm.data.employee.split(':');
        letterForm.transform((d) => ({
            employee_type, employee_id: Number(employee_id), jenis: d.jenis, doc_no: d.doc_no, contract_no: d.contract_no,
            contract_start: d.contract_start || null, contract_end: d.contract_end || null, tanggal: d.tanggal,
            period: d.jenis === 'Slip Gaji' ? (d.period || currentMonth) : null, isi: d.isi,
        }));
        letterForm.post('/sdm/surat', { preserveScroll: true, onSuccess: () => setModal(null) });
    };

    const allCrews = crews ?? [];
    const extraRanks: [string, string][] = [];
    allCrews.forEach((c: any) => {
        extraRanks.push([String(c.rank ?? ''), String(c.rank_label ?? c.rank ?? '')]);
        ((c.assignments ?? []) as any[]).forEach((a: any) => {
            extraRanks.push([String(a.role ?? ''), String(a.role ?? '')]);
        });
    });
    customRanks.forEach((r) => extraRanks.push(r));
    const rankPairs = gabungJabatan(RANKS, extraRanks);
    const rankSelectOptions: RankOption[] = rankPairs.map(([value, label]) => ({ value, label }));
    const addCustomRank = (label: string) => {
        const trimmed = label.trim();
        if (! trimmed) return;
        setCustomRanks((prev) => (prev.some(([v]) => v.toLowerCase() === trimmed.toLowerCase()) ? prev : [...prev, [trimmed, trimmed]]));
    };
    const addCustomPosition = (label: string) => {
        const trimmed = label.trim();
        if (! trimmed) return;
        setCustomPositions((prev) => {
            if (prev.some((v) => v.toLowerCase() === trimmed.toLowerCase())) return prev;
            const next = [...prev, trimmed];
            writeSessionList('hr:custom-positions', next);
            return next;
        });
    };
    const addCustomDepartment = (label: string) => {
        const trimmed = label.trim();
        if (! trimmed) return;
        setCustomDepartments((prev) => {
            if (prev.some((v) => v.toLowerCase() === trimmed.toLowerCase())) return prev;
            const next = [...prev, trimmed];
            writeSessionList('hr:custom-departments', next);
            return next;
        });
    };
    const jabatanLabel = (raw?: string | null): string => {
        const text = String(raw ?? '').trim();
        if (! text) return '-';
        const found = rankPairs.find(([value, label]) => value.toLowerCase() === text.toLowerCase() || label.toLowerCase() === text.toLowerCase());
        return found ? found[1] : text;
    };
    const allEmployees = employees ?? [];
    const positionOptions = mergeTextOptions(
        DEFAULT_POSITIONS,
        allEmployees.map((e: any) => e.position),
        customPositions,
        editEmployee?.position,
    );
    const departmentOptions = mergeTextOptions(
        DEFAULT_DEPARTMENTS,
        allEmployees.map((e: any) => e.department),
        customDepartments,
        editEmployee?.department,
    );
    const activeCrews = allCrews.filter((c: any) => (c.status ?? 'aktif') === 'aktif');
    const activeEmployees = allEmployees.filter((e: any) => (e.status ?? 'aktif') === 'aktif');
    const inactiveCrews = allCrews.filter((c: any) => (c.status ?? 'aktif') !== 'aktif');
    const inactiveEmployees = allEmployees.filter((e: any) => (e.status ?? 'aktif') !== 'aktif');
    const inactivePeople = [
        ...inactiveCrews.map((c: any) => ({
            key: `abk:${c.id}`,
            id: c.id,
            peopleType: 'ABK',
            name: c.name,
            nik: c.nik,
            position: jabatanLabel(c.rank),
            unit: 'ABK / Awak Kapal',
            status: c.status,
            birth_date: c.birth_date,
            lastPlacement: (c.assignments ?? [])[0] ?? null,
        })),
        ...inactiveEmployees.map((e: any) => ({
            key: `karyawan:${e.id}`,
            id: e.id,
            peopleType: 'Karyawan Kantor',
            name: e.name,
            nik: e.nik,
            position: e.position ?? '-',
            unit: e.department ?? 'Karyawan Kantor',
            status: e.status,
            birth_date: e.birth_date,
            lastPlacement: null as any,
        })),
    ].sort((a, b) => String(a.name ?? '').localeCompare(String(b.name ?? '')));

    const tabs = [
        { key: 'abk', label: 'ABK / Awak Kapal', icon: Users, count: sdmStats?.crew_active ?? activeCrews.length },
        { key: 'karyawan', label: 'Karyawan Kantor', icon: Briefcase, count: sdmStats?.office_active ?? activeEmployees.length },
        { key: 'cuti', label: 'Cuti & Izin', icon: CalendarDays, count: leaveRequests?.length },
        { key: 'training', label: 'Training', icon: GraduationCap, count: trainings?.length },
        { key: 'letters', label: 'Surat & Kontrak', icon: FileText, count: letters?.length },
        {
            key: 'nonaktif',
            label: 'Nonaktif / Berhenti',
            icon: UserX,
            count: (sdmStats?.crew_inactive ?? inactiveCrews.length) + (sdmStats?.office_inactive ?? inactiveEmployees.length),
        },
        ...(horAccess ? [{ key: 'hor', label: 'Hours of Rest', icon: Clock }] : []),
    ];

    const submitCrew = (e: FormEvent) => {
        e.preventDefault();
        crewForm.post('/sdm/abk', { preserveScroll: true, onSuccess: () => setModal(null) });
    };
    const submitEmployee = (e: FormEvent) => {
        e.preventDefault();
        employeeForm.post('/sdm/karyawan', { preserveScroll: true, onSuccess: () => setModal(null) });
    };
    const submitCert = (e: FormEvent) => {
        e.preventDefault();
        if (! certCrewId) return;
        certForm.post(`/sdm/abk/${certCrewId}/sertifikat`, { preserveScroll: true, onSuccess: () => { setModal(null); setCertCrewId(null); certForm.reset(); } });
    };
    const submitEditCrew = (e: FormEvent) => {
        e.preventDefault();
        if (! editCrew) return;
        editCrewForm.put(`/sdm/abk/${editCrew.id}`, { preserveScroll: true, onSuccess: () => { setModal(null); setEditCrew(null); } });
    };
    const submitEditCert = (e: FormEvent) => {
        e.preventDefault();
        if (! editCert) return;
        editCertForm.put(`/sdm/abk/${editCert.crewId}/sertifikat/${editCert.cert.id}`, { preserveScroll: true, onSuccess: () => { setModal(null); setEditCert(null); } });
    };
    const submitAssignment = (e: FormEvent) => {
        e.preventDefault();
        assignmentForm.post('/sdm/penempatan', { preserveScroll: true, onSuccess: () => { setModal(null); assignmentForm.reset(); setAddAssignmentCrewId(null); } });
    };
    const submitEditAssignment = (e: FormEvent) => {
        e.preventDefault();
        if (! editAssignment) return;
        editAssignmentForm.put(`/sdm/penempatan/${editAssignment.id}`, { preserveScroll: true, onSuccess: () => { setModal(null); setEditAssignment(null); } });
    };

    const employeeColumns = [
        {
            title: 'Nama', dataIndex: 'name', key: 'name',
            render: (v: string, r: any) => (
                <div>
                    <span className="font-medium text-[#0F172A]">{v}</span>
                    <div className="mt-1"><Badge tone={r.employment_type === 'PKWTT' ? 'success' : 'info'}>{r.employment_type ?? 'PKWTT'}</Badge></div>
                </div>
            ),
        },
        { title: 'Jabatan', dataIndex: 'position', key: 'position', render: (v: string) => <span className="text-[#5B6B82]">{v}</span> },
        { title: 'Departemen', dataIndex: 'department', key: 'department', render: (v: string) => <span className="text-[#5B6B82]">{v}</span> },
        { title: 'Masuk', dataIndex: 'join_date', key: 'join_date', render: (v: string) => <span className="text-[#5B6B82]">{formatDate(v)}</span> },
        {
            title: 'Usia', key: 'usia',
            render: (_: any, r: Record<string, any>) => <span className="whitespace-nowrap text-xs text-[#5B6B82]">{usiaLabel(r.birth_date)}</span>,
        },
        { title: 'Pokok', dataIndex: 'base_salary', key: 'base_salary', render: (v: any) => <span className="tabular-nums">{formatRupiah(v)}</span> },
        { title: 'Tunjangan', dataIndex: 'allowances', key: 'allowances', render: (v: any) => <span className="tabular-nums">{formatRupiah(v)}</span> },
        {
            title: 'Status', dataIndex: 'status', key: 'status',
            render: (v: string) => <Badge tone={v === 'aktif' ? 'success' : 'neutral'}>{v}</Badge>,
        },
        {
            title: 'Aksi', key: 'aksi',
            render: (_: any, r: Record<string, any>) => (
                <div className="flex gap-2 text-xs font-medium">
                    <button
                        type="button"
                        onClick={() => {
                            setEditEmployee(r);
                            editEmployeeForm.setData({
                                name: r.name, nik: r.nik ?? '', npwp: r.npwp ?? '',
                                position: r.position, department: r.department ?? '',
                                join_date: r.join_date ? String(r.join_date).slice(0, 10) : '',
                                status: r.status, base_salary: String(r.base_salary),
                                allowances: String(r.allowances ?? 0),
                                employment_type: r.employment_type ?? 'PKWTT',
                                ptkp_status: r.ptkp_status ?? 'TK/0', dependents: String(r.dependents ?? 0),
                                contract_end: r.contract_end ? String(r.contract_end).slice(0, 10) : '',
                                wage_type: r.wage_type ?? 'Bulanan',
                                birth_date: r.birth_date ? String(r.birth_date).slice(0, 10) : '',
                                gender: r.gender ?? 'L', marital: r.marital ?? 'TK', education: r.education ?? 'SMA/SMK',
                                phone: r.phone ?? '', work_start: r.work_start ?? '', work_end: r.work_end ?? '',
                            });
                            setModal('editEmployee');
                        }}
                        className="btn btn-secondary btn-sm"
                    >
                        Edit
                    </button>
                    <button
                        type="button"
                        onClick={() => setConfirmDel({ url: `/sdm/karyawan/${r.id}`, label: `karyawan ${r.name}` })}
                        className="btn btn-secondary btn-sm"
                    >
                        Hapus
                    </button>
                </div>
            ),
        },
    ];

    const horColumns = [
        { title: 'Tanggal', dataIndex: 'log_date', key: 'log_date', render: (v: string) => <span className="whitespace-nowrap">{formatDate(v)}</span> },
        { title: 'Awak', dataIndex: 'crew_name', key: 'crew_name' },
        {
            title: 'Blok Istirahat', key: 'rest_entries',
            render: (_: any, r: Record<string, any>) => (
                (r.rest_entries ?? []).length > 0
                    ? (r.rest_entries as any[]).map((en, i) => `${en.start}-${en.end}`).join(', ')
                    : '-'
            ),
        },
        {
            title: 'Istirahat', key: 'total_rest_minutes',
            render: (_: any, r: Record<string, any>) => `${Math.round(Number(r.total_rest_minutes) / 6) / 10} jam`,
        },
        {
            title: 'Kerja', key: 'total_work_minutes',
            render: (_: any, r: Record<string, any>) => `${Math.round(Number(r.total_work_minutes) / 6) / 10} jam`,
        },
        {
            title: 'Status WLR', key: 'status',
            render: (_: any, r: Record<string, any>) => horStatusBadge(r),
        },
        ...(canHorManage ? [{
            title: 'Aksi', key: 'aksi',
            render: (_: any, r: Record<string, any>) => (
                <div className="flex gap-2">
                    <button type="button" onClick={() => openHorEdit(r)} className="btn btn-secondary btn-sm" title="Ubah">
                        <ShieldCheck size={14} />
                    </button>
                    <button
                        type="button"
                        onClick={() => setConfirmDel({ url: `/sdm/hor/${r.id}`, label: `Jam istirahat ${r.log_date}` })}
                        className="btn btn-secondary btn-sm"
                        title="Hapus"
                    >
                        <Trash2 size={14} />
                    </button>
                </div>
            ),
        }] : []),
    ];

    // ===== Pencarian lintas tab SDM (ABK, karyawan, cuti, training, surat, nonaktif) =====
    const searchTerm = search.trim().toLowerCase();
    const hit = (...parts: unknown[]) => parts.some((p) => String(p ?? '').toLowerCase().includes(searchTerm));
    const filteredCrews = activeCrews.filter((c: any) => !searchTerm || hit(
        c.name, c.nik, c.kode_nik, c.rank, c.rank_label, c.status, c.employment_type,
        ...(c.assignments ?? []).map((a: any) => `${a.vessel_name} ${a.role} ${a.status}`),
        ...(c.certificates ?? []).map((ct: any) => `${ct.cert_type} ${ct.number}`),
    ));
    const filteredEmployees = activeEmployees.filter((e: any) => !searchTerm || hit(e.name, e.nik, e.position, e.department, e.status, e.employment_type, e.phone, e.email));
    const filteredInactive = inactivePeople.filter((p: any) => !searchTerm || hit(
        p.name, p.nik, p.position, p.unit, p.status, p.peopleType,
        p.lastPlacement?.vessel_name, p.lastPlacement?.role,
    ));
    const filteredLeaves = leaveRequests.filter((l: any) => !searchTerm || hit(l.employee_name, l.type, l.status, l.note));
    const filteredTrainings = trainings.filter((t: any) => !searchTerm || hit(t.title, t.provider, t.status, ...(t.participant_names ?? [])));
    const filteredLetters = letters.filter((l: any) => !searchTerm || hit(l.employee_name, l.jenis, l.doc_no, l.contract_no, l.period));
    const tabSearchMeta: Record<string, { placeholder: string; shown: number; total: number; unit: string }> = {
        abk: { placeholder: 'Cari nama, jabatan, kapal, atau sertifikat…', shown: filteredCrews.length, total: activeCrews.length, unit: 'awak' },
        karyawan: { placeholder: 'Cari nama, jabatan, atau departemen…', shown: filteredEmployees.length, total: activeEmployees.length, unit: 'karyawan' },
        cuti: { placeholder: 'Cari nama pekerja, tipe cuti, atau status…', shown: filteredLeaves.length, total: leaveRequests.length, unit: 'pengajuan' },
        training: { placeholder: 'Cari judul atau penyelenggara training…', shown: filteredTrainings.length, total: trainings.length, unit: 'training' },
        letters: { placeholder: 'Cari nama pekerja, jenis, atau nomor surat…', shown: filteredLetters.length, total: letters.length, unit: 'surat' },
        nonaktif: { placeholder: 'Cari nama, jabatan, kapal terakhir, atau status…', shown: filteredInactive.length, total: inactivePeople.length, unit: 'pekerja' },
    };
    const searchMeta = tabSearchMeta[tab];

    return (
        <AuthenticatedLayout>
            <Head title="SDM & Karyawan" />

            <PageHeader
                eyebrow="SDM & Kru Kapal"
                title="SDM & Karyawan"
                description="Roster ABK (penempatan per kapal + sertifikat ber-masa berlaku → ikut Reminder) dan karyawan kantor. Payroll di menu Keuangan."
                metrics={[
                    {
                        label: 'ABK Aktif',
                        value: sdmStats?.crew_active ?? (crews ?? []).filter((c) => (c.status ?? 'aktif') === 'aktif').length,
                        tone: 'primary',
                        sub: 'roster pelaut',
                    },
                    {
                        label: 'Karyawan Kantor',
                        value: sdmStats?.office_active ?? (employees ?? []).filter((e) => (e.status ?? 'aktif') === 'aktif').length,
                        sub: 'staff aktif',
                    },
                    {
                        label: 'Catatan HoR',
                        value: sdmStats?.hor_logs_count ?? (horLogs ?? []).length,
                        tone: 'navy',
                        sub: `periode ${horMonth ?? 'bulan ini'}`,
                    },
                    {
                        label: 'HoR Tidak Patuh',
                        value:
                            sdmStats?.hor_non_compliant ??
                            (horLogs ?? []).filter((l) => l.is_compliant === false || l.compliant === false).length,
                        tone: 'warning',
                        sub: 'perlu tindak lanjut',
                    },
                ]}
                actions={
                    <div className="flex flex-wrap items-center gap-2">
                        {tab === 'abk' && (
                            <>
                                <div className="flex items-center gap-1.5">
                                    <AntSelect
                                        value={printVessel || undefined}
                                        onChange={(v) => setPrintVessel(v ?? '')}
                                        placeholder="Crew List kapal…"
                                        style={{ width: 200 }}
                                        allowClear
                                        options={(vessels ?? []).map((v) => ({ value: String(v.id), label: v.vessel_name }))}
                                    />
                                    <SecondaryButton
                                        disabled={!printVessel}
                                        onClick={() => window.open(`/sdm/crew-list/${printVessel}/cetak`, '_blank')}
                                        icon={<Printer size={13} />}
                                    >
                                        Cetak
                                    </SecondaryButton>
                                </div>
                                <PrimaryButton onClick={() => setModal('crew')} icon={<Plus size={15} />}>ABK Baru</PrimaryButton>
                            </>
                        )}
                        {tab === 'hor' && canHorManage && (
                            <PrimaryButton onClick={openHorAdd} icon={<Plus size={15} />}>Catat Istirahat</PrimaryButton>
                        )}
                        {tab === 'karyawan' && (
                            <PrimaryButton onClick={() => setModal('employee')} icon={<Plus size={15} />}>Karyawan Baru</PrimaryButton>
                        )}
                        {tab === 'cuti' && canManage && (
                            <PrimaryButton onClick={openLeaveAdd} icon={<Plus size={15} />}>Ajukan Cuti / Izin</PrimaryButton>
                        )}
                        {tab === 'training' && canManage && (
                            <PrimaryButton onClick={openTrainingAdd} icon={<Plus size={15} />}>Jadwalkan Training</PrimaryButton>
                        )}
                        {tab === 'letters' && canManage && (
                            <PrimaryButton onClick={openLetterAdd} icon={<Plus size={15} />}>Terbitkan Surat</PrimaryButton>
                        )}
                    </div>
                }
            />

            <TabNav
                tabs={tabs}
                active={tab}
                onChange={(key) => { setSearch(''); router.get('/sdm', { tab: key }, { preserveState: true }); }}
            />

            {searchMeta && (
                <FilterPanel
                    className="-mt-2"
                    title="Cari Data SDM"
                    hint="Pencarian berlaku pada tab yang sedang dibuka"
                    activeCount={searchTerm ? 1 : 0}
                    onReset={() => setSearch('')}
                >
                    <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
                        <FilterField label="Kata kunci">
                            <Input
                                allowClear
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                prefix={<Search size={15} className="text-[#8796AA]" />}
                                placeholder={searchMeta.placeholder}
                                className="w-full"
                                aria-label="Cari data SDM"
                            />
                        </FilterField>
                        <p className="text-xs text-[#5B6B82] sm:pb-2.5 sm:text-right">
                            {searchTerm
                                ? `${searchMeta.shown} dari ${searchMeta.total} ${searchMeta.unit} cocok`
                                : `${searchMeta.total} ${searchMeta.unit}`}
                        </p>
                    </div>
                </FilterPanel>
            )}

            {tab === 'hor' && horAccess && (
                <div className="space-y-4">
                    <Card
                        title="Register Jam Istirahat Awak - Hours of Rest (MLC 2006 / SOLAS XI/1)"
                        description="Wajib: ≥10 jam istirahat per 24 jam (satu blok ≥6 jam), maksimal 14 jam kerja per 24 jam, ≥77 jam istirahat per 7 hari. Dicatat onboard (mode offline) lalu disinkronkan ke kantor."
                    >
                        <div className="flex flex-wrap items-end gap-3">
                            <div>
                                <label className="text-xs font-medium text-[#5B6B82]">Awak</label>
                                <AntSelect
                                    value={horFilter.crew_id || undefined}
                                    onChange={(v) => setHorFilter((f) => ({ ...f, crew_id: v ?? '' }))}
                                    placeholder="- semua awak -"
                                    style={{ width: 224 }}
                                    allowClear
                                    options={(horCrew ?? []).map((c) => ({ value: String(c.id), label: `${c.name} - ${c.rank}` }))}
                                />
                            </div>
                            <div>
                                <label className="text-xs font-medium text-[#5B6B82]">Bulan</label>
                                <Input
                                    type="month"
                                    value={horFilter.month}
                                    onChange={(e) => setHorFilter((f) => ({ ...f, month: e.target.value }))}
                                    style={{ width: 176 }}
                                />
                            </div>
                            <SecondaryButton onClick={reloadHor}>Terapkan</SecondaryButton>
                            {horFilter.crew_id && (
                                <SecondaryButton
                                    onClick={() => window.open(`/sdm/hor/cetak/${horFilter.crew_id}?month=${horFilter.month}`, '_blank')}
                                    icon={<Printer size={13} />}
                                >
                                    Cetak Register (PSC)
                                </SecondaryButton>
                            )}
                        </div>

                        <Row gutter={12} className="mt-4">
                            {[
                                { label: 'Hari tercatat', value: String(horStats.recorded), color: '#0F172A' },
                                { label: 'Patuh WLR', value: String(horStats.compliant), color: '#15803D' },
                                { label: 'Langgar', value: String(horStats.violations), color: horStats.violations > 0 ? '#C0262D' : '#5B6B82' },
                                { label: 'Rata² istirahat', value: `${horStats.avgRest} jam`, color: '#0F172A' },
                            ].map((s) => (
                                <Col key={s.label} xs={12} lg={6}>
                                    <div className="rounded-lg px-3 py-2" style={{ background: '#F3F6FA' }}>
                                        <div className="text-xs text-[#5B6B82]">{s.label}</div>
                                        <div className="text-lg font-semibold" style={{ color: s.color }}>{s.value}</div>
                                    </div>
                                </Col>
                            ))}
                        </Row>
                    </Card>

                    {horWeeks.length > 0 && (
                        <Card title="Kepatuhan Mingguan (77 jam / 7 hari)">
                            <Row gutter={[8, 8]}>
                                {horWeeks.map((w) => (
                                    <Col key={w.label} xs={24} sm={12} lg={6}>
                                        <div className="rounded-lg border border-[#E2E8F0] px-3 py-2">
                                            <div className="flex items-center justify-between">
                                                <span className="text-sm font-medium text-[#0F172A]">{w.label}</span>
                                                {w.ok ? (
                                                    <Badge tone="success"><CheckCircle2 size={11} /> Patuh</Badge>
                                                ) : (
                                                    <Badge tone="danger"><AlertTriangle size={11} /> {w.complete ? 'Langgar' : 'Belum lengkap'}</Badge>
                                                )}
                                            </div>
                                            <div className="mt-1 text-xs text-[#5B6B82]">{w.range} · {w.restH} jam {w.complete ? '' : `(${w.restH}/77)`}</div>
                                        </div>
                                    </Col>
                                ))}
                            </Row>
                        </Card>
                    )}

                    <Card
                        title="Catatan Harian"
                        actions={canHorManage && horFilter.crew_id ? (
                            <PrimaryButton onClick={openHorAdd} icon={<Plus size={14} />}>Catat</PrimaryButton>
                        ) : null}
                    >
                        {horLogsList.length === 0 ? (
                            <EmptyState
                                icon={Clock}
                                title="Belum ada catatan jam istirahat"
                                description={'Pilih awak lalu klik "Catat Istirahat". Saat offline, catatan masuk antrean sinkronisasi.'}
                            />
                        ) : (
                            <Table
                                dataSource={horLogsList}
                                columns={horColumns}
                                rowKey="id"
                                pagination={false}
                                size="small"
                                scroll={{ x: 700 }}
                                rowClassName={() => 'hover:bg-[#F3F6FA]'}
                            />
                        )}
                        <p className="mt-3 text-xs text-[#5B6B82]">
                            Hari tanpa catatan berarti belum dilaporkan awak. Cetak register bulanan lewat tombol di atas untuk berkas inspeksi PSC.
                        </p>
                    </Card>
                </div>
            )}

            {tab === 'cuti' && (
                <div className="space-y-4">
                    <LeaveQrCard leaveQr={leaveQr} canManage={canManage} />
                    <Card
                        title="Cuti & Izin Pekerja"
                        description={`Alur persetujuan: Diajukan → Disetujui Atasan → Disetujui (HRD). Cuti yang disetujui final otomatis disinkronkan ke Absensi; cuti Unpaid dipakai sebagai potongan hari tidak dibayar di Payroll.`}
                        actions={canManage ? <PrimaryButton onClick={openLeaveAdd} icon={<Plus size={15} />}>Ajukan Cuti / Izin</PrimaryButton> : null}
                    >
                        {leaveRequests.length === 0 ? (
                            <EmptyState icon={CalendarDays} title="Belum ada pengajuan cuti / izin" description="Klik Ajukan Cuti / Izin untuk mencatat cuti tahunan, sakit, izin, melahirkan, cuti besar, atau unpaid." />
                        ) : filteredLeaves.length === 0 ? (
                            <EmptyState icon={CalendarDays} title="Tidak ada pengajuan yang cocok" description="Ubah kata kunci pencarian atau kosongkan kolom cari." />
                        ) : (
                            <div className="overflow-x-auto">
                                <Table
                                    dataSource={filteredLeaves}
                                    rowKey="id"
                                    size="small"
                                    pagination={filteredLeaves.length > 12 ? { pageSize: 12, showSizeChanger: false } : false}
                                    scroll={{ x: 1080 }}
                                    columns={[
                                        { title: 'Pekerja', key: 'emp', render: (_: any, l: any) => <div><p className="font-medium text-[#0F172A]">{l.employee_name}</p><p className="text-xs text-[#5B6B82]">{l.employee_type === 'abk' ? 'ABK / Awak Kapal' : 'Karyawan Kantor'}{l.via_qr ? ' · Via QR' : ''}</p></div> },
                                        { title: 'Tipe', dataIndex: 'type', key: 'type', render: (v: string) => <Badge tone={v === 'Tahunan' ? 'info' : v === 'Sakit' ? 'warning' : v === 'Unpaid' ? 'danger' : 'neutral'}>{v}</Badge> },
                                        { title: 'Tanggal', key: 'range', render: (_: any, l: any) => <span className="text-xs text-[#5B6B82]">{formatDate(l.from_date)} s/d {formatDate(l.to_date)}</span> },
                                        { title: 'Hari', dataIndex: 'days', key: 'days', align: 'center' as const, render: (v: number) => <span className="font-semibold tabular-nums">{v}</span> },
                                        { title: 'Status', dataIndex: 'status', key: 'status', render: (v: string) => <Badge tone={v === 'Disetujui' ? 'success' : v === 'Disetujui Atasan' ? 'info' : v === 'Ditolak' ? 'danger' : 'warning'}>{v}</Badge> },
                                        { title: 'Keterangan', dataIndex: 'note', key: 'note', render: (v: string) => <span className="text-xs text-[#5B6B82]">{v || '-'}</span> },
                                        { title: 'Persetujuan', key: 'approval', render: (_: any, l: any) => <span className="text-xs text-[#5B6B82]">{l.supervisor_approved_by ? `Atasan: ${l.supervisor_approved_by} (${formatDate(l.supervisor_approved_at)})` : ''}{l.approved_by ? `${l.supervisor_approved_by ? ' · ' : ''}HRD: ${l.approved_by} (${formatDate(l.approved_at)})` : ''}{!l.supervisor_approved_by && !l.approved_by ? '-' : ''}</span> },
                                        {
                                            title: 'Aksi', key: 'actions', align: 'right' as const,
                                            render: (_: any, l: any) => canManage && (
                                                <div className="flex flex-wrap justify-end gap-1.5">
                                                    {l.status === 'Diajukan' && <Button size="small" onClick={() => approveLeave(l, 'atasan')}>Setujui Atasan</Button>}
                                                    {['Diajukan', 'Disetujui Atasan'].includes(l.status) && <Button size="small" type="primary" onClick={() => approveLeave(l, 'final')}>Setujui Final</Button>}
                                                    {['Diajukan', 'Disetujui Atasan'].includes(l.status) && <Button size="small" danger onClick={() => rejectLeave(l)}>Tolak</Button>}
                                                    <Button size="small" icon={<Pencil size={12} />} onClick={() => openLeaveEdit(l)} />
                                                    <Button size="small" danger icon={<Trash2 size={12} />} onClick={() => setConfirmDel({ url: `/sdm/cuti/${l.id}`, label: `pengajuan cuti ${l.employee_name}` })} />
                                                </div>
                                            ),
                                        },
                                    ]}
                                />
                            </div>
                        )}
                    </Card>
                </div>
            )}

            {tab === 'training' && (
                <div className="space-y-4">
                    <Card
                        title="Training & Pengembangan"
                        description="Jadwalkan training, pilih peserta dari daftar pekerja, lalu tandai selesai setelah pelaksanaan."
                        actions={canManage ? <PrimaryButton onClick={openTrainingAdd} icon={<Plus size={15} />}>Jadwalkan Training</PrimaryButton> : null}
                    >
                        {trainings.length === 0 ? (
                            <EmptyState icon={GraduationCap} title="Belum ada training" description="Jadwalkan training untuk ABK maupun karyawan kantor." />
                        ) : filteredTrainings.length === 0 ? (
                            <EmptyState icon={GraduationCap} title="Tidak ada training yang cocok" description="Ubah kata kunci pencarian atau kosongkan kolom cari." />
                        ) : (
                            <div className="overflow-x-auto">
                                <Table
                                    dataSource={filteredTrainings}
                                    rowKey="id"
                                    size="small"
                                    pagination={filteredTrainings.length > 12 ? { pageSize: 12, showSizeChanger: false } : false}
                                    scroll={{ x: 880 }}
                                    columns={[
                                        { title: 'Judul', dataIndex: 'title', key: 'title', render: (v: string) => <span className="font-medium text-[#0F172A]">{v}</span> },
                                        { title: 'Tanggal', dataIndex: 'date', key: 'date', render: (v: string) => formatDate(v) },
                                        { title: 'Penyelenggara', dataIndex: 'provider', key: 'provider', render: (v: string) => <span className="text-[#5B6B82]">{v || '-'}</span> },
                                        { title: 'Peserta', key: 'participants', render: (_: any, t: any) => <span className="text-xs text-[#5B6B82]">{(t.participant_names ?? []).join(', ') || '-'}</span> },
                                        { title: 'Status', dataIndex: 'status', key: 'status', render: (v: string) => <Badge tone={v === 'Selesai' ? 'success' : v === 'Dibatalkan' ? 'danger' : 'info'}>{v}</Badge> },
                                        {
                                            title: 'Aksi', key: 'actions', align: 'right' as const,
                                            render: (_: any, t: any) => canManage && (
                                                <div className="flex flex-wrap justify-end gap-1.5">
                                                    {t.status === 'Terjadwal' && (
                                                        <>
                                                            <Button size="small" type="primary" onClick={() => router.put(`/sdm/training/${t.id}`, { status: 'Selesai', notes: t.notes ?? '' }, { preserveScroll: true })}>Tandai Selesai</Button>
                                                            <Button size="small" onClick={() => router.put(`/sdm/training/${t.id}`, { status: 'Dibatalkan', notes: t.notes ?? '' }, { preserveScroll: true })}>Batalkan</Button>
                                                        </>
                                                    )}
                                                    <Button size="small" danger icon={<Trash2 size={12} />} onClick={() => setConfirmDel({ url: `/sdm/training/${t.id}`, label: `training ${t.title}` })} />
                                                </div>
                                            ),
                                        },
                                    ]}
                                />
                            </div>
                        )}
                    </Card>
                </div>
            )}

            {tab === 'letters' && (
                <div className="space-y-4">
                    <Card
                        title="Surat & Kontrak Kerja"
                        description="Terbitkan surat kontrak baru/perpanjangan (otomatis memperbarui tanggal kontrak pekerja), SP 1-3, PHK, surat pengalaman, keterangan bekerja, atau mutasi."
                        actions={canManage ? <PrimaryButton onClick={openLetterAdd} icon={<Plus size={15} />}>Terbitkan Surat</PrimaryButton> : null}
                    >
                        {letters.length === 0 ? (
                            <EmptyState icon={FileText} title="Belum ada surat SDM" description="Terbitkan surat kontrak atau surat ketenagakerjaan lainnya." />
                        ) : filteredLetters.length === 0 ? (
                            <EmptyState icon={FileText} title="Tidak ada surat yang cocok" description="Ubah kata kunci pencarian atau kosongkan kolom cari." />
                        ) : (
                            <div className="overflow-x-auto">
                                <Table
                                    dataSource={filteredLetters}
                                    rowKey="id"
                                    size="small"
                                    pagination={filteredLetters.length > 12 ? { pageSize: 12, showSizeChanger: false } : false}
                                    scroll={{ x: 920 }}
                                    columns={[
                                        { title: 'Pekerja', dataIndex: 'employee_name', key: 'employee', render: (v: string) => <span className="font-medium text-[#0F172A]">{v}</span> },
                                        {
                                            title: 'Jenis', dataIndex: 'jenis', key: 'jenis',
                                            render: (v: string, l: any) => (
                                                <div>
                                                    <Badge tone={v.includes('PHK') ? 'danger' : v.startsWith('SP') ? 'warning' : v.includes('Kontrak') ? 'info' : v === 'Slip Gaji' ? 'success' : v === 'Surat Keterangan Aktif' ? 'info' : 'neutral'}>{v}</Badge>
                                                    {l.period && <div className="mt-1 text-[11px] text-[#5B6B82]">Periode {l.period}</div>}
                                                </div>
                                            ),
                                        },
                                        { title: 'Tanggal', dataIndex: 'tanggal', key: 'tanggal', render: (v: string) => formatDate(v) },
                                        { title: 'No. Surat / Kontrak', key: 'no', render: (_: any, l: any) => <span className="font-mono text-xs text-[#5B6B82]">{[l.doc_no, l.contract_no].filter(Boolean).join(' · ') || '-'}</span> },
                                        { title: 'Masa Kontrak', key: 'masa', render: (_: any, l: any) => l.contract_start || l.contract_end ? <span className="text-xs text-[#5B6B82]">{l.contract_start ? formatDate(l.contract_start) : '-'} s/d {l.contract_end ? formatDate(l.contract_end) : '-'}</span> : '-' },
                                        {
                                            title: 'Aksi', key: 'actions', align: 'right' as const,
                                            render: (_: any, l: any) => (
                                                <div className="flex flex-wrap justify-end gap-1.5">
                                                    <Button
                                                        size="small"
                                                        icon={<Printer size={12} />}
                                                        onClick={() => window.open(`/sdm/surat/${l.id}/cetak`, '_blank')}
                                                    >
                                                        Cetak PDF
                                                    </Button>
                                                    {canManage && (
                                                        <Button size="small" danger icon={<Trash2 size={12} />} onClick={() => setConfirmDel({ url: `/sdm/surat/${l.id}`, label: `surat ${l.jenis} ${l.employee_name}` })} />
                                                    )}
                                                </div>
                                            ),
                                        },
                                    ]}
                                />
                            </div>
                        )}
                    </Card>
                </div>
            )}


            {tab === 'abk' && (
                <>
                    {allCrews.length === 0 ? (
                        <EmptyState icon={Users} title="Belum ada ABK" description="Daftarkan awak kapal beserta penempatan & sertifikat." />
                    ) : activeCrews.length === 0 ? (
                        <EmptyState icon={Users} title="Tidak ada ABK aktif" description="ABK yang berstatus cuti, selesai, atau nonaktif dapat dilihat di tab Nonaktif / Berhenti." />
                    ) : filteredCrews.length === 0 ? (
                        <EmptyState icon={Users} title="Tidak ada awak yang cocok" description="Ubah kata kunci pencarian atau kosongkan kolom cari." />
                    ) : (
                        <div className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
                            <div className="hidden grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,0.9fr)_auto] items-center gap-4 border-b border-[#E2E8F0] bg-[#F8FAFC] px-5 py-3 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-[#5B6B82] lg:grid">
                                <span>Awak Kapal</span>
                                <span>Penempatan Saat Ini</span>
                                <span>Sertifikat</span>
                                <span className="text-right">Aksi</span>
                            </div>
                            <div className="divide-y divide-[#EEF2F7]">
                                {filteredCrews.map((c: any) => {
                                    const open = expandedCrew === c.id;
                                    const assignments = [...(c.assignments ?? [])].sort((a: any, b: any) => {
                                        const sa = String(a.start_date ?? '').slice(0, 10);
                                        const sb = String(b.start_date ?? '').slice(0, 10);
                                        if (sa !== sb) return sb.localeCompare(sa);
                                        return Number(b.id ?? 0) - Number(a.id ?? 0);
                                    });
                                    const activeAssignments = assignments.filter((a: any) => a.status === 'aktif');
                                    const shownAssignments = activeAssignments.length > 0 ? activeAssignments : assignments.slice(0, 1);
                                    const certs = c.certificates ?? [];
                                    const validDays = certs
                                        .map((ct: any) => ct.days_left)
                                        .filter((d: any) => d !== null && d !== undefined);
                                    const soonest = validDays.length > 0 ? Math.min(...validDays) : null;
                                    const rankLabel = jabatanLabel(c.rank);
                                    return (
                                        <div key={c.id} id={`record-crew-${c.id}`}>
                                            <div className="grid grid-cols-1 items-center gap-3 px-4 py-4 sm:px-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,0.9fr)_auto] lg:gap-4">
                                                <div className="flex min-w-0 items-start gap-3">
                                                    <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#E2E8F0] bg-[#F3F6FA] text-[12px] font-bold text-[#1D4E9E]">
                                                        {String(c.name ?? '?').split(' ').slice(0, 2).map((w: string) => w[0]).join('').toUpperCase()}
                                                    </span>
                                                    <div className="min-w-0">
                                                        <div className="flex flex-wrap items-center gap-1.5">
                                                            <p className="truncate text-sm font-semibold text-[#0F172A]">{c.name}</p>
                                                            <Badge tone={(c.status ?? 'aktif') === 'aktif' ? 'success' : 'neutral'}>{c.status ?? 'aktif'}</Badge>
                                                        </div>
                                                        <p className="mt-0.5 truncate text-xs text-[#5B6B82]">
                                                            {rankLabel} · {c.employment_type ?? 'PKWT'} · Gaji pokok {formatRupiah(c.base_salary)}
                                                        </p>
                                                        <p className="mt-0.5 truncate text-[11px] text-[#8796AA]">
                                                            NIK {c.nik || '-'} · HP {c.phone || '-'}
                                                        </p>
                                                        <p className={`mt-0.5 truncate text-[11px] ${hitungUsia(c.birth_date) ? 'text-[#5B6B82]' : 'text-[#8796AA]'}`}>
                                                            {usiaLabel(c.birth_date)}
                                                        </p>
                                                    </div>
                                                </div>

                                                <div className="min-w-0">
                                                    <p className="mb-1 font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-[#5B6B82] lg:hidden">Penempatan</p>
                                                    {shownAssignments.length === 0 ? (
                                                        <span className="text-xs text-[#8796AA]">Belum ditempatkan</span>
                                                    ) : (
                                                        <div className="flex flex-wrap items-center gap-1.5">
                                                            <span className="inline-flex items-center rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-1 text-xs font-medium text-[#0F172A]">
                                                                {shownAssignments[0].vessel_name}
                                                            </span>
                                                            <span className="text-[11px] text-[#5B6B82]">{shownAssignments[0].role}</span>
                                                            {activeAssignments.length > 1 && (
                                                                <span className="text-[11px] text-[#8796AA]">+{activeAssignments.length - 1} lainnya</span>
                                                            )}
                                                        </div>
                                                    )}
                                                </div>

                                                <div className="min-w-0">
                                                    <p className="mb-1 font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-[#5B6B82] lg:hidden">Sertifikat</p>
                                                    {certs.length === 0 ? (
                                                        <span className="text-xs text-[#8796AA]">Belum ada sertifikat</span>
                                                    ) : (
                                                        <div className="flex flex-wrap items-center gap-1.5">
                                                            <span className="text-xs font-medium text-[#0F172A]">{certs.length} sertifikat</span>
                                                            {soonest !== null && (
                                                                soonest < 0 ? (
                                                                    <Badge tone="danger">{Math.abs(soonest)} hr kedaluwarsa</Badge>
                                                                ) : soonest <= 30 ? (
                                                                    <Badge tone="warning">{soonest} hr lagi</Badge>
                                                                ) : (
                                                                    <Badge tone="success">Berlaku</Badge>
                                                                )
                                                            )}
                                                        </div>
                                                    )}
                                                </div>

                                                <div className="flex flex-wrap items-center gap-2 lg:justify-end">
                                                    <button
                                                        type="button"
                                                        onClick={() => setExpandedCrew(open ? null : c.id)}
                                                        aria-expanded={open}
                                                        className="btn btn-secondary btn-sm"
                                                    >
                                                        {open ? 'Tutup' : 'Detail'}
                                                        <ChevronDown size={14} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
                                                    </button>
                                                    <SecondaryButton
                                                        size="small"
                                                        onClick={() => {
                                                            setEditCrew(c);
                                                            editCrewForm.setData({
                                                                name: c.name, kode_nik: c.kode_nik ?? '', nik: c.nik ?? '', birth_place: c.birth_place ?? '',
                                                                birth_date: c.birth_date ? String(c.birth_date).slice(0, 10) : '',
                                                                gender: c.gender ?? 'L', phone: c.phone ?? '', npwp: c.npwp ?? '',
                                                                seafarer_code: c.seafarer_code ?? '', sccw: c.sccw ?? '', no_pkl: c.no_pkl ?? '',
                                                                joined_on: c.joined_on ? String(c.joined_on).slice(0, 10) : '',
                                                                rank: c.rank, base_salary: String(c.base_salary), status: c.status,
                                                                allowances: String(c.allowances ?? 0),
                                                                employment_type: c.employment_type ?? 'PKWT',
                                                                ptkp_status: c.ptkp_status ?? 'TK/0', dependents: String(c.dependents ?? 0),
                                                                contract_end: c.contract_end ? String(c.contract_end).slice(0, 10) : '',
                                                                wage_type: c.wage_type ?? 'Bulanan',
                                                                marital: c.marital ?? 'TK', education: c.education ?? 'SMA/SMK',
                                                                work_start: c.work_start ?? '', work_end: c.work_end ?? '',
                                                            });
                                                            setModal('editCrew');
                                                        }}
                                                    >
                                                        Edit
                                                    </SecondaryButton>
                                                    <SecondaryButton
                                                        size="small"
                                                        onClick={() => { setCertCrewId(c.id); setModal('cert'); }}
                                                        icon={<ShieldCheck size={13} />}
                                                    >
                                                        Sertifikat
                                                    </SecondaryButton>
                                                </div>
                                            </div>

                                            <div
                                                className={`grid transition-all duration-300 ease-out ${
                                                    open ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
                                                }`}
                                                aria-hidden={!open}
                                            >
                                                <div className="overflow-hidden">
                                                <div className="border-t border-[#EEF2F7] bg-[#F8FAFC] px-4 py-4 sm:px-5">
                                                    <Row gutter={[16, 16]}>
                                                        <Col xs={24} lg={12}>
                                                            <div className="h-full rounded-xl border border-[#E2E8F0] bg-white p-4">
                                                                <div className="mb-3 flex items-center justify-between gap-2">
                                                                    <div>
                                                                        <p className="text-xs font-semibold uppercase tracking-wide text-[#5B6B82]">Riwayat Penempatan</p>
                                                                        <p className="text-[11px] text-[#8796AA]">{assignments.length} penempatan · {activeAssignments.length} aktif</p>
                                                                    </div>
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => { setAddAssignmentCrewId(c.id); assignmentForm.setData('crew_id', String(c.id)); assignmentForm.setData('role', c.rank); setModal('addAssignment'); }}
                                                                        className="btn btn-secondary btn-sm"
                                                                    >
                                                                        + Tambah
                                                                    </button>
                                                                </div>
                                                                {assignments.length === 0 ? (
                                                                    <p className="text-sm text-[#5B6B82]">Belum pernah ditempatkan.</p>
                                                                ) : (
                                                                    <div className="space-y-2">
                                                                        {assignments.map((a: any, i: number) => (
                                                                            <div key={a.id ?? i} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E2E8F0] px-3 py-2">
                                                                                <div className="min-w-0">
                                                                                    <p className="truncate text-sm font-medium text-[#0F172A]">{a.vessel_name || '-'}</p>
                                                                                    <p className="text-xs text-[#5B6B82]">
                                                                                        {jabatanLabel(a.role)} · {formatDate(a.start_date)} s/d {a.end_date ? formatDate(a.end_date) : (a.status === 'aktif' ? 'sekarang' : '-')}
                                                                                    </p>
                                                                                </div>
                                                                                <div className="flex items-center gap-1.5">
                                                                                    <Badge tone={a.status === 'aktif' ? 'success' : a.status === 'cuti' ? 'warning' : 'neutral'}>{a.status}</Badge>
                                                                                    {a.status === 'aktif' && (
                                                                                        <>
                                                                                            <button
                                                                                                type="button"
                                                                                                onClick={() => {
                                                                                                    setEditAssignment(a);
                                                                                                    editAssignmentForm.setData({
                                                                                                        vessel_id: String(a.vessel_id ?? (vessels ?? []).find((v: any) => v.vessel_name === a.vessel_name)?.id ?? ''),
                                                                                                        role: a.role,
                                                                                                        start_date: String(a.start_date).slice(0, 10),
                                                                                                        end_date: a.end_date ? String(a.end_date).slice(0, 10) : '',
                                                                                                        status: a.status,
                                                                                                    });
                                                                                                    setModal('editAssignment');
                                                                                                }}
                                                                                                className="btn btn-secondary btn-sm"
                                                                                            >
                                                                                                Edit
                                                                                            </button>
                                                                                            <button
                                                                                                type="button"
                                                                                                onClick={() => setConfirmDel({ url: `/sdm/penempatan/${a.id}`, label: `penempatan ${a.vessel_name} - ${c.name}` })}
                                                                                                className="btn btn-secondary btn-sm"
                                                                                            >
                                                                                                Lepas
                                                                                            </button>
                                                                                        </>
                                                                                    )}
                                                                                </div>
                                                                            </div>
                                                                        ))}
                                                                    </div>
                                                                )}
                                                            </div>
                                                        </Col>
                                                        <Col xs={24} lg={12}>
                                                            <div className="h-full rounded-xl border border-[#E2E8F0] bg-white p-4">
                                                                <div className="mb-3 flex items-center justify-between gap-2">
                                                                    <p className="text-xs font-semibold uppercase tracking-wide text-[#5B6B82]">Sertifikat & Kesehatan</p>
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => { setCertCrewId(c.id); setModal('cert'); }}
                                                                        className="btn btn-secondary btn-sm"
                                                                    >
                                                                        + Tambah
                                                                    </button>
                                                                </div>
                                                                {certs.length === 0 ? (
                                                                    <p className="text-sm text-[#5B6B82]">Belum ada sertifikat.</p>
                                                                ) : (
                                                                    <div className="space-y-2">
                                                                        {certs.map((cert: any) => {
                                                                            const tone: BadgeTone = cert.days_left === null
                                                                                ? 'neutral'
                                                                                : cert.days_left < 0
                                                                                  ? 'danger'
                                                                                  : cert.days_left <= 30
                                                                                    ? 'warning'
                                                                                    : 'success';
                                                                            return (
                                                                                <div key={cert.id} id={`record-cert-${cert.id}`} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm">
                                                                                    <div className="min-w-0">
                                                                                        <p className="truncate text-[#0F172A]">
                                                                                            {CERT_TYPES.find((t) => t[0] === cert.cert_type)?.[1] ?? cert.cert_type}
                                                                                        </p>
                                                                                        <p className="text-[11px] text-[#5B6B82]">
                                                                                            {cert.number || '-'} · s/d {cert.expiry_date ? formatDate(cert.expiry_date) : 'tanpa batas'}
                                                                                        </p>
                                                                                    </div>
                                                                                    <div className="flex items-center gap-1.5">
                                                                                        <Badge tone={tone}>
                                                                                            {cert.days_left === null
                                                                                                ? 'Tanpa masa berlaku'
                                                                                                : cert.days_left < 0
                                                                                                  ? `Kedaluwarsa ${Math.abs(cert.days_left)} hr`
                                                                                                  : `${cert.days_left} hr lagi`}
                                                                                        </Badge>
                                                                                        <button
                                                                                            type="button"
                                                                                            onClick={() => {
                                                                                                setEditCert({ crewId: c.id, cert });
                                                                                                editCertForm.setData({
                                                                                                    cert_type: cert.cert_type,
                                                                                                    number: cert.number ?? '',
                                                                                                    issued_at: cert.issued_at ? String(cert.issued_at).slice(0, 10) : '',
                                                                                                    has_expiry: Boolean(cert.has_expiry),
                                                                                                    expiry_date: cert.expiry_date ? String(cert.expiry_date).slice(0, 10) : '',
                                                                                                });
                                                                                                setModal('editCert');
                                                                                            }}
                                                                                            className="btn btn-secondary btn-sm"
                                                                                        >
                                                                                            Edit
                                                                                        </button>
                                                                                        <button
                                                                                            type="button"
                                                                                            onClick={() => setConfirmDel({ url: `/sdm/abk/${c.id}/sertifikat/${cert.id}`, label: `sertifikat ${cert.cert_type} milik ${c.name}` })}
                                                                                            className="btn btn-secondary btn-sm"
                                                                                        >
                                                                                            Hapus
                                                                                        </button>
                                                                                    </div>
                                                                                </div>
                                                                            );
                                                                        })}
                                                                    </div>
                                                                )}
                                                            </div>
                                                        </Col>
                                                    </Row>
                                                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                                                        <p className="text-xs text-[#5B6B82]">
                                                            NIK: {c.nik ?? '-'} · {c.birth_place ?? '-'}, {formatDate(c.birth_date)} · {usiaLabel(c.birth_date)} · HP: {c.phone ?? '-'}
                                                        </p>
                                                        <Button danger size="small" onClick={() => setConfirmDel({ url: `/sdm/abk/${c.id}`, label: `ABK ${c.name}` })}>
                                                            Hapus ABK
                                                        </Button>
                                                    </div>
                                                </div>
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    )}
                </>
            )}

            {tab === 'karyawan' && (
                allEmployees.length === 0 ? (
                    <EmptyState icon={Briefcase} title="Belum ada karyawan kantor" description="Tambahkan data karyawan kantor untuk perhitungan payroll." />
                ) : activeEmployees.length === 0 ? (
                    <EmptyState icon={Briefcase} title="Tidak ada karyawan kantor aktif" description="Karyawan berstatus keluar atau nonaktif dapat dilihat di tab Nonaktif / Berhenti." />
                ) : filteredEmployees.length === 0 ? (
                    <EmptyState icon={Briefcase} title="Tidak ada karyawan yang cocok" description="Ubah kata kunci pencarian atau kosongkan kolom cari." />
                ) : (
                    <Table
                        dataSource={filteredEmployees}
                        columns={employeeColumns}
                        rowKey="id"
                        pagination={filteredEmployees.length > 15 ? { pageSize: 15, showSizeChanger: false } : false}
                        size="small"
                        scroll={{ x: 1040 }}
                        rowClassName={() => 'hover:bg-[#F3F6FA]'}
                    />
                )
            )}

            {tab === 'nonaktif' && (
                inactivePeople.length === 0 ? (
                    <EmptyState icon={UserX} title="Tidak ada pekerja nonaktif" description="Seluruh ABK dan karyawan kantor berstatus aktif." />
                ) : filteredInactive.length === 0 ? (
                    <EmptyState icon={UserX} title="Tidak ada pekerja yang cocok" description="Ubah kata kunci pencarian atau kosongkan kolom cari." />
                ) : (
                    <Card
                        title="Nonaktif / Berhenti"
                        description="ABK dan karyawan kantor yang tidak berstatus aktif (cuti, selesai, keluar, nonaktif, berhenti, off). Penempatan terakhir ABK ditampilkan dari riwayat penempatan."
                    >
                        <div className="overflow-x-auto">
                            <Table
                                dataSource={filteredInactive}
                                rowKey="key"
                                size="small"
                                pagination={filteredInactive.length > 12 ? { pageSize: 12, showSizeChanger: false } : false}
                                scroll={{ x: 980 }}
                                rowClassName={() => 'hover:bg-[#F3F6FA]'}
                                columns={[
                                    {
                                        title: 'Nama', key: 'name',
                                        render: (_: any, r: any) => (
                                            <div>
                                                <p className="font-medium text-[#0F172A]">{r.name}</p>
                                                <p className="text-xs text-[#5B6B82]">NIK {r.nik || '-'} · {usiaLabel(r.birth_date)}</p>
                                            </div>
                                        ),
                                    },
                                    {
                                        title: 'Tipe', key: 'peopleType',
                                        render: (_: any, r: any) => <Badge tone={r.peopleType === 'ABK' ? 'info' : 'neutral'}>{r.peopleType}</Badge>,
                                    },
                                    {
                                        title: 'Jabatan', key: 'position',
                                        render: (_: any, r: any) => (
                                            <div>
                                                <p className="text-[#0F172A]">{r.position || '-'}</p>
                                                <p className="text-[11px] text-[#5B6B82]">{r.unit}</p>
                                            </div>
                                        ),
                                    },
                                    {
                                        title: 'Penempatan Terakhir', key: 'lastPlacement',
                                        render: (_: any, r: any) => r.lastPlacement ? (
                                            <div>
                                                <p className="text-sm text-[#0F172A]">{r.lastPlacement.vessel_name || '-'}</p>
                                                <p className="text-[11px] text-[#5B6B82]">
                                                    {jabatanLabel(r.lastPlacement.role)} · {formatDate(r.lastPlacement.start_date)} s/d {r.lastPlacement.end_date ? formatDate(r.lastPlacement.end_date) : 'sekarang'} · {r.lastPlacement.status}
                                                </p>
                                            </div>
                                        ) : <span className="text-xs text-[#8796AA]">-</span>,
                                    },
                                    {
                                        title: 'Status', key: 'status',
                                        render: (_: any, r: any) => (
                                            <Badge tone={r.status === 'cuti' || r.status === 'off' ? 'warning' : r.status === 'aktif' ? 'success' : 'danger'}>
                                                {r.status || '-'}
                                            </Badge>
                                        ),
                                    },
                                ]}
                            />
                        </div>
                    </Card>
                )
            )}

            <Modal
                show={modal === 'crew'}
                onClose={() => setModal(null)}
                maxWidth="4xl"
                title="Daftar ABK Baru"
                description="Data induk awak kapal. Penempatan awal boleh dikosongkan bila belum ditugaskan."
                footer={
                    <>
                        <SecondaryButton onClick={() => setModal(null)}>Batal</SecondaryButton>
                        <PrimaryButton type="submit" form="crew-form" disabled={crewForm.processing} loading={crewForm.processing}>Simpan ABK</PrimaryButton>
                    </>
                }
            >
                <form id="crew-form" onSubmit={submitCrew} className="p-4 sm:p-6">
                    <FormErrors errors={crewForm.errors} />
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Nama *</label>
                            <Input value={crewForm.data.name} onChange={(e) => crewForm.setData('name', e.target.value)} />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">NIK</label>
                            <Input value={crewForm.data.nik} onChange={(e) => crewForm.setData('nik', e.target.value)} />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Tempat Lahir</label>
                            <Input value={crewForm.data.birth_place} onChange={(e) => crewForm.setData('birth_place', e.target.value)} />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Tanggal Lahir</label>
                            <Input type="date" value={crewForm.data.birth_date} onChange={(e) => crewForm.setData('birth_date', e.target.value)} />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Gender</label>
                            <AntSelect
                                value={crewForm.data.gender}
                                onChange={(v) => crewForm.setData('gender', v)}
                                style={{ width: '100%' }}
                                options={[{ value: 'L', label: 'Laki-laki' }, { value: 'P', label: 'Perempuan' }]}
                            />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">HP</label>
                            <Input value={crewForm.data.phone} onChange={(e) => crewForm.setData('phone', e.target.value)} />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">NPWP</label>
                            <Input value={crewForm.data.npwp} onChange={(e) => crewForm.setData('npwp', e.target.value)} />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Kode NIK Internal</label>
                            <Input value={crewForm.data.kode_nik} onChange={(e) => crewForm.setData('kode_nik', e.target.value)} placeholder="020107" />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Kode Pelaut</label>
                            <Input value={crewForm.data.seafarer_code} onChange={(e) => crewForm.setData('seafarer_code', e.target.value)} placeholder="6201297511" />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">SCCW / Sert. Utama</label>
                            <Input value={crewForm.data.sccw} onChange={(e) => crewForm.setData('sccw', e.target.value)} placeholder="ANT IV M / RATINGS" />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">No PKL</label>
                            <Input value={crewForm.data.no_pkl} onChange={(e) => crewForm.setData('no_pkl', e.target.value)} placeholder="0107/BT-MI/S.ya/IV/2024" />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Tanggal Masuk</label>
                            <Input type="date" value={crewForm.data.joined_on} onChange={(e) => crewForm.setData('joined_on', e.target.value)} />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Jabatan Pelayaran *</label>
                            <CreatableRankSelect
                                value={crewForm.data.rank}
                                options={rankSelectOptions}
                                onChange={(v) => crewForm.setData('rank', v)}
                                onAdd={addCustomRank}
                                placeholder="Pilih atau ketik jabatan pelayaran"
                            />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Gaji Pokok *</label>
                            <PriceInput value={crewForm.data.base_salary} onChange={(e) => crewForm.setData('base_salary', e.target.value)} />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Tunjangan</label>
                            <PriceInput value={crewForm.data.allowances} onChange={(e) => crewForm.setData('allowances', e.target.value)} />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Status Hubungan Kerja</label>
                            <AntSelect value={crewForm.data.employment_type} onChange={(v) => crewForm.setData('employment_type', v)} style={{ width: '100%' }} options={[{ value: 'PKWT', label: 'PKWT (Kontrak)' }, { value: 'PKWTT', label: 'PKWTT (Tetap)' }]} />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Status PTKP</label>
                            <AntSelect value={crewForm.data.ptkp_status} onChange={(v) => crewForm.setData('ptkp_status', v)} style={{ width: '100%' }} options={['TK/0', 'TK/1', 'TK/2', 'TK/3', 'K/0', 'K/1', 'K/2', 'K/3'].map((s) => ({ value: s, label: s }))} />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Tanggungan</label>
                            <Input type="number" min="0" max="10" value={crewForm.data.dependents} onChange={(e) => crewForm.setData('dependents', e.target.value)} />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Tipe Upah</label>
                            <AntSelect value={crewForm.data.wage_type} onChange={(v) => crewForm.setData('wage_type', v)} style={{ width: '100%' }} options={[{ value: 'Bulanan', label: 'Bulanan' }, { value: 'Harian', label: 'Harian' }]} />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Kontrak Berakhir</label>
                            <Input type="date" value={crewForm.data.contract_end} onChange={(e) => crewForm.setData('contract_end', e.target.value)} />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Pendidikan</label>
                            <Input value={crewForm.data.education} onChange={(e) => crewForm.setData('education', e.target.value)} />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Jam Kerja Khusus - Mulai</label>
                            <Input type="time" value={crewForm.data.work_start} onChange={(e) => crewForm.setData('work_start', e.target.value)} />
                            <p className="mt-1 text-[11px] text-[#5B6B82]">Kosongkan untuk mengikuti jam kerja umum absensi.</p>
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Jam Kerja Khusus - Selesai</label>
                            <Input type="time" value={crewForm.data.work_end} onChange={(e) => crewForm.setData('work_end', e.target.value)} />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Penempatan Awal</label>
                            <AntSelect
                                value={crewForm.data.vessel_id || undefined}
                                onChange={(v) => crewForm.setData('vessel_id', v ?? '')}
                                placeholder="Belum ditempatkan"
                                style={{ width: '100%' }}
                                allowClear
                                options={(vessels ?? []).map((v) => ({ value: String(v.id), label: v.vessel_name }))}
                            />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Status</label>
                            <AntSelect
                                value={crewForm.data.status}
                                onChange={(v) => crewForm.setData('status', v)}
                                style={{ width: '100%' }}
                                options={[
                                    { value: 'aktif', label: 'Aktif' },
                                    { value: 'cuti', label: 'Cuti' },
                                    { value: 'selesai', label: 'Selesai' },
                                ]}
                            />
                        </div>
                    </div>
                </form>
            </Modal>

            <Modal
                show={modal === 'cert'}
                onClose={() => setModal(null)}
                maxWidth="lg"
                title="Tambah Sertifikat ABK"
                description="Sertifikat dengan masa berlaku akan masuk pengingat otomatis."
                footer={
                    <>
                        <SecondaryButton onClick={() => setModal(null)}>Batal</SecondaryButton>
                        <PrimaryButton type="submit" form="cert-form" disabled={certForm.processing} loading={certForm.processing}>Simpan Sertifikat</PrimaryButton>
                    </>
                }
            >
                <form id="cert-form" onSubmit={submitCert} className="p-4 sm:p-6">
                    <FormErrors errors={certForm.errors} />
                    <div className="space-y-4">
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Jenis *</label>
                            <AntSelect
                                value={certForm.data.cert_type}
                                onChange={(v) => certForm.setData('cert_type', v)}
                                style={{ width: '100%' }}
                                options={CERT_TYPES.map(([k, v]) => ({ value: k, label: v }))}
                            />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Nomor</label>
                            <Input value={certForm.data.number} onChange={(e) => certForm.setData('number', e.target.value)} />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Tanggal Terbit</label>
                            <Input type="date" value={certForm.data.issued_at} onChange={(e) => certForm.setData('issued_at', e.target.value)} />
                        </div>
                        <Checkbox checked={certForm.data.has_expiry} onChange={(e) => certForm.setData('has_expiry', e.target.checked)}>
                            Punya masa berlaku (ikut reminder)
                        </Checkbox>
                        {certForm.data.has_expiry && (
                            <div>
                                <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Berlaku s/d *</label>
                                <Input type="date" value={certForm.data.expiry_date} onChange={(e) => certForm.setData('expiry_date', e.target.value)} />
                            </div>
                        )}
                    </div>
                </form>
            </Modal>

            <Modal
                show={modal === 'employee'}
                onClose={() => setModal(null)}
                maxWidth="2xl"
                title="Karyawan Kantor Baru"
                description="Data karyawan kantor untuk perhitungan payroll."
                footer={
                    <>
                        <SecondaryButton onClick={() => setModal(null)}>Batal</SecondaryButton>
                        <PrimaryButton type="submit" form="employee-form" disabled={employeeForm.processing} loading={employeeForm.processing}>Simpan Karyawan</PrimaryButton>
                    </>
                }
            >
                <form id="employee-form" onSubmit={submitEmployee} className="p-4 sm:p-6">
                    <FormErrors errors={employeeForm.errors} />
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Nama *</label>
                            <Input value={employeeForm.data.name} onChange={(e) => employeeForm.setData('name', e.target.value)} />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">NIK</label>
                            <Input value={employeeForm.data.nik} onChange={(e) => employeeForm.setData('nik', e.target.value)} placeholder="Nomor Induk Karyawan / KTP" />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Jabatan *</label>
                            <CreatableSelect
                                value={employeeForm.data.position}
                                options={positionOptions}
                                onChange={(v) => employeeForm.setData('position', v)}
                                onAdd={addCustomPosition}
                                placeholder="Pilih atau ketik jabatan"
                                addLabel="Tambah jabatan"
                            />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Departemen</label>
                            <CreatableSelect
                                value={employeeForm.data.department}
                                options={departmentOptions}
                                onChange={(v) => employeeForm.setData('department', v)}
                                onAdd={addCustomDepartment}
                                placeholder="Pilih atau ketik departemen"
                                addLabel="Tambah departemen"
                                allowClear
                            />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Tanggal Masuk</label>
                            <Input type="date" value={employeeForm.data.join_date} onChange={(e) => employeeForm.setData('join_date', e.target.value)} />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Gaji Pokok *</label>
                            <PriceInput value={employeeForm.data.base_salary} onChange={(e) => employeeForm.setData('base_salary', e.target.value)} />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Tunjangan</label>
                            <PriceInput value={employeeForm.data.allowances} onChange={(e) => employeeForm.setData('allowances', e.target.value)} />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Status Hubungan Kerja</label>
                            <AntSelect value={employeeForm.data.employment_type} onChange={(v) => employeeForm.setData('employment_type', v)} style={{ width: '100%' }} options={[{ value: 'PKWT', label: 'PKWT (Kontrak)' }, { value: 'PKWTT', label: 'PKWTT (Tetap)' }]} />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Status PTKP</label>
                            <AntSelect value={employeeForm.data.ptkp_status} onChange={(v) => employeeForm.setData('ptkp_status', v)} style={{ width: '100%' }} options={['TK/0', 'TK/1', 'TK/2', 'TK/3', 'K/0', 'K/1', 'K/2', 'K/3'].map((s) => ({ value: s, label: s }))} />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Tanggungan</label>
                            <Input type="number" min="0" max="10" value={employeeForm.data.dependents} onChange={(e) => employeeForm.setData('dependents', e.target.value)} />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Tipe Upah</label>
                            <AntSelect value={employeeForm.data.wage_type} onChange={(v) => employeeForm.setData('wage_type', v)} style={{ width: '100%' }} options={[{ value: 'Bulanan', label: 'Bulanan' }, { value: 'Harian', label: 'Harian' }]} />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Kontrak Berakhir</label>
                            <Input type="date" value={employeeForm.data.contract_end} onChange={(e) => employeeForm.setData('contract_end', e.target.value)} />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Tanggal Lahir</label>
                            <Input type="date" value={employeeForm.data.birth_date} onChange={(e) => employeeForm.setData('birth_date', e.target.value)} />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">No. HP</label>
                            <Input value={employeeForm.data.phone} onChange={(e) => employeeForm.setData('phone', e.target.value)} />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Jam Kerja Khusus - Mulai</label>
                            <Input type="time" value={employeeForm.data.work_start} onChange={(e) => employeeForm.setData('work_start', e.target.value)} />
                            <p className="mt-1 text-[11px] text-[#5B6B82]">Kosongkan untuk mengikuti jam kerja umum absensi.</p>
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Jam Kerja Khusus - Selesai</label>
                            <Input type="time" value={employeeForm.data.work_end} onChange={(e) => employeeForm.setData('work_end', e.target.value)} />
                        </div>
                    </div>
                </form>
            </Modal>

            <Modal
                show={modal === 'editCrew'}
                onClose={() => setModal(null)}
                maxWidth="4xl"
                title={`Edit ABK - ${editCrew?.name ?? ''}`}
                footer={
                    <>
                        <SecondaryButton onClick={() => setModal(null)}>Batal</SecondaryButton>
                        <PrimaryButton type="submit" form="edit-crew-form" disabled={editCrewForm.processing} loading={editCrewForm.processing}>Simpan</PrimaryButton>
                    </>
                }
            >
                <form id="edit-crew-form" onSubmit={submitEditCrew} className="p-4 sm:p-6">
                    <FormErrors errors={editCrewForm.errors} />
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Nama *</label>
                            <Input value={editCrewForm.data.name} onChange={(e) => editCrewForm.setData('name', e.target.value)} />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">NIK</label>
                            <Input value={editCrewForm.data.nik} onChange={(e) => editCrewForm.setData('nik', e.target.value)} />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Tempat Lahir</label>
                            <Input value={editCrewForm.data.birth_place} onChange={(e) => editCrewForm.setData('birth_place', e.target.value)} />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Tanggal Lahir</label>
                            <Input type="date" value={editCrewForm.data.birth_date} onChange={(e) => editCrewForm.setData('birth_date', e.target.value)} />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Gender</label>
                            <AntSelect
                                value={editCrewForm.data.gender}
                                onChange={(v) => editCrewForm.setData('gender', v)}
                                style={{ width: '100%' }}
                                options={[{ value: 'L', label: 'Laki-laki' }, { value: 'P', label: 'Perempuan' }]}
                            />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">HP</label>
                            <Input value={editCrewForm.data.phone} onChange={(e) => editCrewForm.setData('phone', e.target.value)} />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">NPWP</label>
                            <Input value={editCrewForm.data.npwp} onChange={(e) => editCrewForm.setData('npwp', e.target.value)} />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Kode NIK Internal</label>
                            <Input value={editCrewForm.data.kode_nik} onChange={(e) => editCrewForm.setData('kode_nik', e.target.value)} />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Kode Pelaut</label>
                            <Input value={editCrewForm.data.seafarer_code} onChange={(e) => editCrewForm.setData('seafarer_code', e.target.value)} />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">SCCW / Sert. Utama</label>
                            <Input value={editCrewForm.data.sccw} onChange={(e) => editCrewForm.setData('sccw', e.target.value)} />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">No PKL</label>
                            <Input value={editCrewForm.data.no_pkl} onChange={(e) => editCrewForm.setData('no_pkl', e.target.value)} />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Tanggal Masuk</label>
                            <Input type="date" value={editCrewForm.data.joined_on} onChange={(e) => editCrewForm.setData('joined_on', e.target.value)} />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Jabatan *</label>
                            <CreatableRankSelect
                                value={editCrewForm.data.rank}
                                options={rankSelectOptions}
                                onChange={(v) => editCrewForm.setData('rank', v)}
                                onAdd={addCustomRank}
                            />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Gaji Pokok *</label>
                            <PriceInput value={editCrewForm.data.base_salary} onChange={(e) => editCrewForm.setData('base_salary', e.target.value)} />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Tunjangan</label>
                            <PriceInput value={editCrewForm.data.allowances} onChange={(e) => editCrewForm.setData('allowances', e.target.value)} />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Status Hubungan Kerja</label>
                            <AntSelect value={editCrewForm.data.employment_type} onChange={(v) => editCrewForm.setData('employment_type', v)} style={{ width: '100%' }} options={[{ value: 'PKWT', label: 'PKWT (Kontrak)' }, { value: 'PKWTT', label: 'PKWTT (Tetap)' }]} />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Status PTKP</label>
                            <AntSelect value={editCrewForm.data.ptkp_status} onChange={(v) => editCrewForm.setData('ptkp_status', v)} style={{ width: '100%' }} options={['TK/0', 'TK/1', 'TK/2', 'TK/3', 'K/0', 'K/1', 'K/2', 'K/3'].map((s) => ({ value: s, label: s }))} />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Tanggungan</label>
                            <Input type="number" min="0" max="10" value={editCrewForm.data.dependents} onChange={(e) => editCrewForm.setData('dependents', e.target.value)} />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Tipe Upah</label>
                            <AntSelect value={editCrewForm.data.wage_type} onChange={(v) => editCrewForm.setData('wage_type', v)} style={{ width: '100%' }} options={[{ value: 'Bulanan', label: 'Bulanan' }, { value: 'Harian', label: 'Harian' }]} />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Kontrak Berakhir</label>
                            <Input type="date" value={editCrewForm.data.contract_end} onChange={(e) => editCrewForm.setData('contract_end', e.target.value)} />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Pendidikan</label>
                            <Input value={editCrewForm.data.education} onChange={(e) => editCrewForm.setData('education', e.target.value)} />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Jam Kerja Khusus - Mulai</label>
                            <Input type="time" value={editCrewForm.data.work_start} onChange={(e) => editCrewForm.setData('work_start', e.target.value)} />
                            <p className="mt-1 text-[11px] text-[#5B6B82]">Kosongkan untuk mengikuti jam kerja umum absensi.</p>
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Jam Kerja Khusus - Selesai</label>
                            <Input type="time" value={editCrewForm.data.work_end} onChange={(e) => editCrewForm.setData('work_end', e.target.value)} />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Status</label>
                            <AntSelect
                                value={editCrewForm.data.status}
                                onChange={(v) => editCrewForm.setData('status', v)}
                                style={{ width: '100%' }}
                                options={[
                                    { value: 'aktif', label: 'Aktif' },
                                    { value: 'cuti', label: 'Cuti' },
                                    { value: 'selesai', label: 'Selesai' },
                                ]}
                            />
                        </div>
                    </div>
                </form>
            </Modal>

            <Modal
                show={modal === 'editCert'}
                onClose={() => setModal(null)}
                maxWidth="lg"
                title="Edit Sertifikat ABK"
                footer={
                    <>
                        <SecondaryButton onClick={() => setModal(null)}>Batal</SecondaryButton>
                        <PrimaryButton type="submit" form="edit-cert-form" disabled={editCertForm.processing} loading={editCertForm.processing}>Simpan</PrimaryButton>
                    </>
                }
            >
                <form id="edit-cert-form" onSubmit={submitEditCert} className="p-4 sm:p-6">
                    <FormErrors errors={editCertForm.errors} />
                    <div className="space-y-4">
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Jenis *</label>
                            <AntSelect
                                value={editCertForm.data.cert_type}
                                onChange={(v) => editCertForm.setData('cert_type', v)}
                                style={{ width: '100%' }}
                                options={CERT_TYPES.map(([k, v]) => ({ value: k, label: v }))}
                            />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Nomor</label>
                            <Input value={editCertForm.data.number} onChange={(e) => editCertForm.setData('number', e.target.value)} />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Tanggal Terbit</label>
                            <Input type="date" value={editCertForm.data.issued_at} onChange={(e) => editCertForm.setData('issued_at', e.target.value)} />
                        </div>
                        <Checkbox checked={editCertForm.data.has_expiry} onChange={(e) => editCertForm.setData('has_expiry', e.target.checked)}>
                            Punya masa berlaku (ikut reminder)
                        </Checkbox>
                        {editCertForm.data.has_expiry && (
                            <div>
                                <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Berlaku s/d *</label>
                                <Input type="date" value={editCertForm.data.expiry_date} onChange={(e) => editCertForm.setData('expiry_date', e.target.value)} />
                            </div>
                        )}
                    </div>
                </form>
            </Modal>

            <Modal
                show={modal === 'addAssignment'}
                onClose={() => setModal(null)}
                maxWidth="lg"
                title="Tambah Penempatan ABK"
                description="Penempatan aktif sebelumnya (di kapal mana pun) akan otomatis ditutup."
                footer={
                    <>
                        <SecondaryButton onClick={() => setModal(null)}>Batal</SecondaryButton>
                        <PrimaryButton type="submit" form="assignment-form" disabled={assignmentForm.processing} loading={assignmentForm.processing}>Simpan Penempatan</PrimaryButton>
                    </>
                }
            >
                <form id="assignment-form" onSubmit={submitAssignment} className="p-4 sm:p-6">
                    <FormErrors errors={assignmentForm.errors} />
                    <div className="space-y-4">
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Kapal *</label>
                            <AntSelect
                                value={assignmentForm.data.vessel_id || undefined}
                                onChange={(v) => assignmentForm.setData('vessel_id', v ?? '')}
                                placeholder="Pilih kapal"
                                style={{ width: '100%' }}
                                options={(vessels ?? []).map((v: any) => ({ value: String(v.id), label: v.vessel_name }))}
                            />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Jabatan di Kapal *</label>
                            <CreatableRankSelect
                                value={assignmentForm.data.role}
                                options={rankSelectOptions}
                                onChange={(v) => assignmentForm.setData('role', v)}
                                onAdd={addCustomRank}
                                placeholder="Pilih atau ketik jabatan di kapal"
                            />
                        </div>
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                            <div>
                                <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Mulai *</label>
                                <Input type="date" value={assignmentForm.data.start_date} onChange={(e) => assignmentForm.setData('start_date', e.target.value)} />
                            </div>
                            <div>
                                <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Selesai</label>
                                <Input type="date" value={assignmentForm.data.end_date} onChange={(e) => assignmentForm.setData('end_date', e.target.value)} />
                            </div>
                        </div>
                    </div>
                </form>
            </Modal>

            <Modal
                show={modal === 'editAssignment'}
                onClose={() => setModal(null)}
                maxWidth="lg"
                title="Edit Penempatan"
                footer={
                    <>
                        <SecondaryButton onClick={() => setModal(null)}>Batal</SecondaryButton>
                        <PrimaryButton type="submit" form="edit-assignment-form" disabled={editAssignmentForm.processing} loading={editAssignmentForm.processing}>Simpan</PrimaryButton>
                    </>
                }
            >
                <form id="edit-assignment-form" onSubmit={submitEditAssignment} className="p-4 sm:p-6">
                    <FormErrors errors={editAssignmentForm.errors} />
                    <div className="space-y-4">
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Kapal *</label>
                            <AntSelect
                                value={editAssignmentForm.data.vessel_id || undefined}
                                onChange={(v) => editAssignmentForm.setData('vessel_id', v ?? '')}
                                style={{ width: '100%' }}
                                options={(vessels ?? []).map((v: any) => ({ value: String(v.id), label: v.vessel_name }))}
                            />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Jabatan *</label>
                            <CreatableRankSelect
                                value={editAssignmentForm.data.role}
                                options={rankSelectOptions}
                                onChange={(v) => editAssignmentForm.setData('role', v)}
                                onAdd={addCustomRank}
                            />
                        </div>
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                            <div>
                                <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Mulai *</label>
                                <Input type="date" value={editAssignmentForm.data.start_date} onChange={(e) => editAssignmentForm.setData('start_date', e.target.value)} />
                            </div>
                            <div>
                                <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Selesai</label>
                                <Input type="date" value={editAssignmentForm.data.end_date} onChange={(e) => editAssignmentForm.setData('end_date', e.target.value)} />
                            </div>
                            <div>
                                <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Status</label>
                                <AntSelect
                                    value={editAssignmentForm.data.status}
                                    onChange={(v) => editAssignmentForm.setData('status', v)}
                                    style={{ width: '100%' }}
                                    options={[
                                        { value: 'aktif', label: 'Aktif' },
                                        { value: 'cuti', label: 'Cuti' },
                                        { value: 'berakhir', label: 'Berakhir' },
                                    ]}
                                />
                            </div>
                        </div>
                    </div>
                </form>
            </Modal>

            <Modal
                show={modal === 'editEmployee'}
                onClose={() => setModal(null)}
                maxWidth="2xl"
                title={`Edit Karyawan - ${editEmployee?.name ?? ''}`}
                footer={
                    <>
                        <SecondaryButton onClick={() => setModal(null)}>Batal</SecondaryButton>
                        <PrimaryButton type="submit" form="edit-employee-form" disabled={editEmployeeForm.processing} loading={editEmployeeForm.processing}>Simpan</PrimaryButton>
                    </>
                }
            >
                <form id="edit-employee-form" onSubmit={submitEditEmployee} className="p-4 sm:p-6">
                    <FormErrors errors={editEmployeeForm.errors} />
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Nama *</label>
                            <Input value={editEmployeeForm.data.name} onChange={(e) => editEmployeeForm.setData('name', e.target.value)} />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">NIK</label>
                            <Input value={editEmployeeForm.data.nik} onChange={(e) => editEmployeeForm.setData('nik', e.target.value)} placeholder="Nomor Induk Karyawan / KTP" />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Jabatan *</label>
                            <CreatableSelect
                                value={editEmployeeForm.data.position}
                                options={positionOptions}
                                onChange={(v) => editEmployeeForm.setData('position', v)}
                                onAdd={addCustomPosition}
                                placeholder="Pilih atau ketik jabatan"
                                addLabel="Tambah jabatan"
                            />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Departemen</label>
                            <CreatableSelect
                                value={editEmployeeForm.data.department}
                                options={departmentOptions}
                                onChange={(v) => editEmployeeForm.setData('department', v)}
                                onAdd={addCustomDepartment}
                                placeholder="Pilih atau ketik departemen"
                                addLabel="Tambah departemen"
                                allowClear
                            />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Masuk</label>
                            <Input type="date" value={editEmployeeForm.data.join_date} onChange={(e) => editEmployeeForm.setData('join_date', e.target.value)} />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Gaji Pokok *</label>
                            <PriceInput value={editEmployeeForm.data.base_salary} onChange={(e) => editEmployeeForm.setData('base_salary', e.target.value)} />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Tunjangan</label>
                            <PriceInput value={editEmployeeForm.data.allowances} onChange={(e) => editEmployeeForm.setData('allowances', e.target.value)} />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Status Hubungan Kerja</label>
                            <AntSelect value={editEmployeeForm.data.employment_type} onChange={(v) => editEmployeeForm.setData('employment_type', v)} style={{ width: '100%' }} options={[{ value: 'PKWT', label: 'PKWT (Kontrak)' }, { value: 'PKWTT', label: 'PKWTT (Tetap)' }]} />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Status PTKP</label>
                            <AntSelect value={editEmployeeForm.data.ptkp_status} onChange={(v) => editEmployeeForm.setData('ptkp_status', v)} style={{ width: '100%' }} options={['TK/0', 'TK/1', 'TK/2', 'TK/3', 'K/0', 'K/1', 'K/2', 'K/3'].map((s) => ({ value: s, label: s }))} />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Tanggungan</label>
                            <Input type="number" min="0" max="10" value={editEmployeeForm.data.dependents} onChange={(e) => editEmployeeForm.setData('dependents', e.target.value)} />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Tipe Upah</label>
                            <AntSelect value={editEmployeeForm.data.wage_type} onChange={(v) => editEmployeeForm.setData('wage_type', v)} style={{ width: '100%' }} options={[{ value: 'Bulanan', label: 'Bulanan' }, { value: 'Harian', label: 'Harian' }]} />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Kontrak Berakhir</label>
                            <Input type="date" value={editEmployeeForm.data.contract_end} onChange={(e) => editEmployeeForm.setData('contract_end', e.target.value)} />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Tanggal Lahir</label>
                            <Input type="date" value={editEmployeeForm.data.birth_date} onChange={(e) => editEmployeeForm.setData('birth_date', e.target.value)} />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">No. HP</label>
                            <Input value={editEmployeeForm.data.phone} onChange={(e) => editEmployeeForm.setData('phone', e.target.value)} />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Jam Kerja Khusus - Mulai</label>
                            <Input type="time" value={editEmployeeForm.data.work_start} onChange={(e) => editEmployeeForm.setData('work_start', e.target.value)} />
                            <p className="mt-1 text-[11px] text-[#5B6B82]">Kosongkan untuk mengikuti jam kerja umum absensi.</p>
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Jam Kerja Khusus - Selesai</label>
                            <Input type="time" value={editEmployeeForm.data.work_end} onChange={(e) => editEmployeeForm.setData('work_end', e.target.value)} />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Status</label>
                            <AntSelect
                                value={editEmployeeForm.data.status}
                                onChange={(v) => editEmployeeForm.setData('status', v)}
                                style={{ width: '100%' }}
                                options={[
                                    { value: 'aktif', label: 'Aktif' },
                                    { value: 'keluar', label: 'Keluar' },
                                ]}
                            />
                        </div>
                    </div>
                </form>
            </Modal>

            <Modal
                show={modal === 'hor'}
                onClose={() => { setModal(null); setEditHor(null); }}
                maxWidth="xl"
                title={editHor ? `Ubah Jam Istirahat - ${editHor.log_date}` : 'Catat Jam Istirahat Awak'}
                description="Aturan MLC 2006: istirahat minimal 10 jam per 24 jam (satu blok minimal 6 jam), kerja maksimal 14 jam per 24 jam. Jam memakai waktu kapal (WITA)."
                footer={
                    <>
                        <SecondaryButton onClick={() => { setModal(null); setEditHor(null); }}>Batal</SecondaryButton>
                        <PrimaryButton type="submit" form="hor-form" disabled={horForm.processing} loading={horForm.processing}>
                            {editHor ? 'Simpan Perubahan' : 'Catat Jam Istirahat'}
                        </PrimaryButton>
                    </>
                }
            >
                <form id="hor-form" onSubmit={submitHor} className="p-4 sm:p-6">
                    <FormErrors errors={horForm.errors} />
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Awak *</label>
                            <AntSelect
                                value={horForm.data.crew_id || undefined}
                                onChange={(v) => horForm.setData('crew_id', v ?? '')}
                                placeholder="Pilih awak"
                                style={{ width: '100%' }}
                                options={(horCrew ?? []).map((c) => ({ value: String(c.id), label: `${c.name} (${c.rank})` }))}
                            />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Tanggal *</label>
                            <Input type="date" value={horForm.data.log_date} onChange={(e) => horForm.setData('log_date', e.target.value)} />
                        </div>
                    </div>

                    <div className="mt-4">
                        <div className="flex items-center justify-between gap-2">
                            <label className="text-xs font-medium text-[#5B6B82]">Blok Istirahat (WITA) *</label>
                            <button
                                type="button"
                                onClick={() => horForm.setData('rest_entries', [...horForm.data.rest_entries, { start: '', end: '' }])}
                                className="btn btn-secondary btn-sm"
                            >
                                + Tambah blok
                            </button>
                        </div>
                        <div className="mt-2 space-y-2">
                            {horForm.data.rest_entries.map((entry, idx) => (
                                <div key={idx} className="grid grid-cols-[1fr_auto_1fr_auto] items-center gap-2">
                                    <Input
                                        type="time"
                                        value={entry.start}
                                        onChange={(e) => setHorEntry(idx, 'start', e.target.value)}
                                        className="w-full"
                                    />
                                    <span className="text-xs text-[#5B6B82]">s/d</span>
                                    <Input
                                        type="time"
                                        value={entry.end}
                                        onChange={(e) => setHorEntry(idx, 'end', e.target.value)}
                                        className="w-full"
                                    />
                                    {horForm.data.rest_entries.length > 1 ? (
                                        <button
                                            type="button"
                                            onClick={() => horForm.setData('rest_entries', horForm.data.rest_entries.filter((_, i) => i !== idx))}
                                            className="btn btn-secondary btn-sm"
                                            title="Hapus blok"
                                        >
                                            <Trash2 size={14} />
                                        </button>
                                    ) : (
                                        <span className="w-3.5" />
                                    )}
                                </div>
                            ))}
                        </div>
                    </div>

                    <div
                        className="mt-4 rounded-lg px-3 py-2 text-sm"
                        style={horPreview.violations.length === 0
                            ? { background: '#15803D1A', color: '#15803D' }
                            : { background: '#C0262D1A', color: '#C0262D' }
                        }
                    >
                        {horPreview.violations.length === 0 ? (
                            <span className="inline-flex items-center gap-1.5">
                                <CheckCircle2 size={14} /> Patuh WLR, istirahat {Math.round((horPreview.rest / 60) * 10) / 10} jam, kerja {Math.round((horPreview.work / 60) * 10) / 10} jam.
                            </span>
                        ) : (
                            <span className="inline-flex items-start gap-1.5">
                                <AlertTriangle size={14} className="mt-0.5 shrink-0" />
                                <span>
                                    Langgar WLR: {horPreview.violations.map((v) => HOR_VLABEL[v] ?? v).join('; ')}.
                                    (istirahat {Math.round((horPreview.rest / 60) * 10) / 10} jam)
                                </span>
                            </span>
                        )}
                    </div>

                    <div className="mt-4">
                        <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Catatan (opsional)</label>
                        <Input
                            value={horForm.data.notes}
                            onChange={(e) => horForm.setData('notes', e.target.value)}
                            placeholder="mis. istirahat terpecah saat penjagaan malam"
                        />
                    </div>
                </form>
            </Modal>

            <ConfirmModal
                show={!!confirmDel}
                title="Hapus data ini?"
                message={confirmDel ? `${confirmDel.label} akan dihapus. Penempatan aktif ABK (jika ada) akan ditutup otomatis. Tindakan tercatat di audit trail.` : ''}
                processing={busy}
                onClose={() => setConfirmDel(null)}
                onConfirm={() => {
                    if (!confirmDel) return;
                    setBusy(true);
                    router.delete(confirmDel.url, { preserveScroll: true, onFinish: () => { setBusy(false); setConfirmDel(null); } });
                }}
            />
            <Modal
                show={modal === 'leave' || modal === 'editLeave'}
                onClose={() => { setModal(null); setEditLeave(null); }}
                maxWidth="xl"
                title={editLeave ? `Edit Pengajuan Cuti - ${editLeave.employee_name}` : 'Ajukan Cuti / Izin'}
                description="Cuti yang disetujui final akan disinkronkan ke absensi dan dihitung pada payroll."
                footer={
                    <>
                        <SecondaryButton onClick={() => { setModal(null); setEditLeave(null); }}>Batal</SecondaryButton>
                        <PrimaryButton type="submit" form="leave-form" loading={leaveForm.processing}>{editLeave ? 'Simpan Perubahan' : 'Ajukan'}</PrimaryButton>
                    </>
                }
            >
                <form id="leave-form" onSubmit={submitLeave} className="space-y-4 p-4 sm:p-6">
                    <FormErrors errors={leaveForm.errors} />
                    {(() => {
                        const finalLocked = editLeave && ['Disetujui', 'Ditolak'].includes(editLeave.status);
                        const selectedEmp = leaveForm.data.employee;
                        const bal = leaveBalances?.[selectedEmp];
                        return (
                            <>
                                {!editLeave && (
                                    <div>
                                        <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Pekerja *</label>
                                        <AntSelect
                                            className="w-full"
                                            showSearch
                                            optionFilterProp="label"
                                            disabled={Boolean(editLeave)}
                                            value={leaveForm.data.employee || undefined}
                                            onChange={(v) => leaveForm.setData('employee', v ?? '')}
                                            placeholder="Pilih pekerja"
                                            options={peopleOptions}
                                        />
                                        {bal && (
                                            <p className="mt-1 text-xs text-[#5B6B82]">
                                                Saldo cuti tahunan: <b className="text-[#0F172A]">{bal.sisa} hari</b> (jatah {bal.jatah}, terpakai {bal.terpakai})
                                            </p>
                                        )}
                                    </div>
                                )}
                                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                                    <div>
                                        <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Tipe *</label>
                                        <AntSelect className="w-full" disabled={Boolean(finalLocked)} value={leaveForm.data.type} onChange={(v) => leaveForm.setData('type', v)} options={leaveTypes.map((t: string) => ({ value: t, label: t }))} />
                                    </div>
                                    <div>
                                        <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Dari Tanggal *</label>
                                        <Input type="date" disabled={Boolean(finalLocked)} value={leaveForm.data.from_date} onChange={(e) => leaveForm.setData('from_date', e.target.value)} />
                                    </div>
                                    <div>
                                        <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Sampai Tanggal *</label>
                                        <Input type="date" disabled={Boolean(finalLocked)} value={leaveForm.data.to_date} onChange={(e) => leaveForm.setData('to_date', e.target.value)} />
                                    </div>
                                </div>
                                <div>
                                    <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Keterangan {['Sakit', 'Unpaid'].includes(leaveForm.data.type) ? '*' : ''}</label>
                                    <Input value={leaveForm.data.note} onChange={(e) => leaveForm.setData('note', e.target.value)} placeholder="cth: Cuti tahunan / surat dokter" />
                                </div>
                                <div>
                                    <label className="mb-1 block text-xs font-medium text-[#5B6B82]">URL Bukti / Lampiran (opsional)</label>
                                    <Input value={leaveForm.data.file_url} onChange={(e) => leaveForm.setData('file_url', e.target.value)} placeholder="Tautan dokumen pendukung" />
                                </div>
                            </>
                        );
                    })()}
                </form>
            </Modal>

            <Modal
                show={modal === 'training'}
                onClose={() => setModal(null)}
                maxWidth="xl"
                title="Jadwalkan Training"
                description="Pilih peserta dari daftar ABK maupun karyawan kantor."
                footer={
                    <>
                        <SecondaryButton onClick={() => setModal(null)}>Batal</SecondaryButton>
                        <PrimaryButton type="submit" form="training-form" loading={trainingForm.processing}>Simpan Training</PrimaryButton>
                    </>
                }
            >
                <form id="training-form" onSubmit={submitTraining} className="space-y-4 p-4 sm:p-6">
                    <FormErrors errors={trainingForm.errors} />
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Judul Training *</label>
                            <Input value={trainingForm.data.title} onChange={(e) => trainingForm.setData('title', e.target.value)} placeholder="cth: Basic Safety Training" />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Tanggal *</label>
                            <Input type="date" value={trainingForm.data.date} onChange={(e) => trainingForm.setData('date', e.target.value)} />
                        </div>
                        <div className="sm:col-span-2">
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Penyelenggara</label>
                            <Input value={trainingForm.data.provider} onChange={(e) => trainingForm.setData('provider', e.target.value)} placeholder="Opsional" />
                        </div>
                        <div className="sm:col-span-2">
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Peserta *</label>
                            <AntSelect
                                className="w-full"
                                mode="multiple"
                                showSearch
                                optionFilterProp="label"
                                value={trainingForm.data.participants}
                                onChange={(v) => trainingForm.setData('participants', v)}
                                placeholder="Pilih satu atau lebih pekerja"
                                options={peopleOptions}
                            />
                        </div>
                        <div className="sm:col-span-2">
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Catatan</label>
                            <Input value={trainingForm.data.notes} onChange={(e) => trainingForm.setData('notes', e.target.value)} placeholder="Opsional" />
                        </div>
                    </div>
                </form>
            </Modal>

            <Modal
                show={modal === 'letter'}
                onClose={() => setModal(null)}
                maxWidth="xl"
                title="Terbitkan Surat / Kontrak"
                description="Kontrak baru / perpanjangan akan memperbarui data kontrak pekerja di profil SDM. Surat Keterangan Aktif dan Slip Gaji dapat dicetak PDF dari tabel Surat & Kontrak."
                footer={
                    <>
                        <SecondaryButton onClick={() => setModal(null)}>Batal</SecondaryButton>
                        <PrimaryButton type="submit" form="letter-form" loading={letterForm.processing}>Simpan Surat</PrimaryButton>
                    </>
                }
            >
                <form id="letter-form" onSubmit={submitLetter} className="space-y-4 p-4 sm:p-6">
                    <FormErrors errors={letterForm.errors} />
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Pekerja *</label>
                            <AntSelect
                                className="w-full"
                                showSearch
                                optionFilterProp="label"
                                value={letterForm.data.employee || undefined}
                                onChange={(v) => letterForm.setData('employee', v ?? '')}
                                placeholder="Pilih pekerja"
                                options={peopleOptions}
                            />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Jenis Surat *</label>
                            <AntSelect className="w-full" value={letterForm.data.jenis} onChange={(v) => letterForm.setData('jenis', v)} options={letterTypes.map((t: string) => ({ value: t, label: t }))} />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Tanggal Surat *</label>
                            <Input type="date" value={letterForm.data.tanggal} onChange={(e) => letterForm.setData('tanggal', e.target.value)} />
                        </div>
                        {letterForm.data.jenis === 'Slip Gaji' && (
                            <div>
                                <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Periode Gaji *</label>
                                <Input type="month" value={letterForm.data.period} onChange={(e) => letterForm.setData('period', e.target.value)} />
                                <p className="mt-1 text-[11px] text-[#5B6B82]">Rincian diambil dari data Payroll periode ini bila tersedia.</p>
                            </div>
                        )}
                        {letterForm.data.jenis === 'Surat Keterangan Aktif' && (
                            <div className="sm:col-span-2 rounded-lg border border-[#C3D7F2] bg-[#EEF4FC] px-3 py-2 text-xs text-[#1D4E9E]">
                                Surat Keterangan Aktif hanya dapat diterbitkan untuk pekerja berstatus aktif. NIK, jabatan, tanggal masuk, dan penempatan kapal saat ini diambil otomatis dari data SDM.
                            </div>
                        )}
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">No. Dokumen / Surat</label>
                            <Input value={letterForm.data.doc_no} onChange={(e) => letterForm.setData('doc_no', e.target.value)} placeholder="Opsional" />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">No. Kontrak</label>
                            <Input value={letterForm.data.contract_no} onChange={(e) => letterForm.setData('contract_no', e.target.value)} placeholder="Opsional" />
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                            <div>
                                <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Mulai Kontrak</label>
                                <Input type="date" value={letterForm.data.contract_start} onChange={(e) => letterForm.setData('contract_start', e.target.value)} />
                            </div>
                            <div>
                                <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Akhir Kontrak</label>
                                <Input type="date" value={letterForm.data.contract_end} onChange={(e) => letterForm.setData('contract_end', e.target.value)} />
                            </div>
                        </div>
                        <div className="sm:col-span-2">
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Isi / Catatan</label>
                            <textarea
                                className="w-full rounded-md border border-[#E2E8F0] p-2 text-sm outline-none focus:border-[#0F172A]"
                                rows={3}
                                value={letterForm.data.isi}
                                onChange={(e) => letterForm.setData('isi', e.target.value)}
                                placeholder="Opsional"
                            />
                        </div>
                    </div>
                </form>
            </Modal>


        </AuthenticatedLayout>
    );
}
