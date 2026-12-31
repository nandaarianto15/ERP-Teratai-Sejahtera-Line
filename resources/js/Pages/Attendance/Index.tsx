import Badge, { type BadgeTone } from '@/Components/ui/Badge';
import Card from '@/Components/ui/Card';
import ConfirmModal from '@/Components/ui/ConfirmModal';
import EmptyState from '@/Components/ui/EmptyState';
import FilterPanel, { FilterField } from '@/Components/ui/FilterPanel';
import PageHeader from '@/Components/ui/PageHeader';
import FormErrors from '@/Components/FormErrors';
import Modal from '@/Components/Modal';
import PrimaryButton from '@/Components/PrimaryButton';
import SecondaryButton from '@/Components/SecondaryButton';
import TabNav from '@/Components/ui/TabNav';
import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { formatDate, formatNumber } from '@/lib/format';
import { type PageProps } from '@/types';
import { Head, router, useForm } from '@inertiajs/react';
import { Button, Input, Select as AntSelect, Table } from 'antd';
import {
    CalendarCheck,
    CheckCircle2,
    ChevronLeft,
    ChevronRight,
    Clock,
    Cpu,
    Download,
    FileClock,
    Pencil,
    Plus,
    RefreshCw,
    Save,
    Search,
    Settings,
    Trash2,
    TrendingUp,
    Upload,
    UserCheck,
    UserCog,
    Users,
} from 'lucide-react';
import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import DeviceLogsTab, { type DeviceLogsData } from './partials/DeviceLogsTab';
import DeviceMachinesTab from './partials/DeviceMachinesTab';
import DeviceUsersTab from './partials/DeviceUsersTab';

function parseAttendanceCsv(text: string): Array<{ employee_no: string; timestamp: string; type: 'in' | 'out' }> {
    return text
        .replace(/^\uFEFF/, '')
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean)
        .flatMap((line) => {
            const parts: string[] = [];
            let current = '';
            let quoted = false;
            for (let i = 0; i < line.length; i++) {
                const ch = line[i];
                if (ch === '"') {
                    if (quoted && line[i + 1] === '"') {
                        current += '"';
                        i++;
                    } else {
                        quoted = !quoted;
                    }
                } else if ((ch === ',' || ch === ';' || ch === '\t') && !quoted) {
                    parts.push(current.trim());
                    current = '';
                } else {
                    current += ch;
                }
            }
            parts.push(current.trim());
            const [employeeNo, timestamp, rawType] = parts;
            const type = /^(in|masuk)$/i.test(rawType ?? '') ? 'in' : /^(out|keluar|pulang)$/i.test(rawType ?? '') ? 'out' : null;
            if (!employeeNo || !timestamp || !type) return [];
            return [{ employee_no: employeeNo, timestamp, type: type as 'in' | 'out' }];
        });
}

type Row = Record<string, any>;
type GridValue = { status: string; check_in: string; check_out: string; overtime: string; notes: string };

const STATUS_TONES: Record<string, BadgeTone> = {
    Hadir: 'success', Izin: 'info', Sakit: 'warning', Cuti: 'info', Alpa: 'danger',
};
const OT_TONES: Record<string, BadgeTone> = {
    Menunggu: 'warning', Disetujui: 'success', Ditolak: 'danger',
};
const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Ags', 'Sep', 'Okt', 'Nov', 'Des'];
const SHIFT_DEFAULT: Record<string, { in: string; out: string }> = {
    Pagi: { in: '08:00', out: '17:00' },
    Siang: { in: '14:00', out: '23:00' },
    Malam: { in: '20:00', out: '05:00' },
};
const SHIFT_START: Record<string, string> = { Pagi: '08:00', Siang: '14:00', Malam: '20:00' };

function todayStr() {
    return new Date().toISOString().slice(0, 10);
}

function toMinutes(value: string | null | undefined): number | null {
    const m = /^(\d{1,2}):(\d{2})/.exec(String(value ?? ''));
    if (!m) return null;
    return Number(m[1]) * 60 + Number(m[2]);
}

function formatDuration(minutes: number | null | undefined): string {
    if (minutes === null || minutes === undefined) return '-';
    const h = Math.floor(minutes / 60);
    const m = Math.round(minutes % 60);
    return `${h}j ${m}m`;
}

function defaultGridValue(shift: string): GridValue {
    const base = SHIFT_DEFAULT[shift] ?? SHIFT_DEFAULT.Pagi;
    return { status: 'Hadir', check_in: base.in, check_out: base.out, overtime: '0', notes: '' };
}

export default function AttendanceIndex({
    month,
    date,
    shift,
    year,
    employees = [],
    activeEmployees = [],
    records = [],
    monthRecords = [],
    dailyRows = [],
    recap = [],
    annualRecap = [],
    years = [],
    trend = [],
    matrixMonth,
    matrix = { month: '', days: [], rows: [] },
    matrixRules = { work_hours: 8, max_daily: 4, max_weekly: 18 },
    shifts = ['Pagi', 'Siang', 'Malam'],
    statuses = ['Hadir', 'Izin', 'Sakit', 'Cuti', 'Alpa'],
    workHours = { start: '08:00', end: '17:00', work_hours: 8, max_daily: 4, max_weekly: 18 },
    stats,
    today,
    canManage = false,
    canEditWorkHours = false,
    initialView = 'rekap',
    registeredDevice = null,
    devices = [],
    deviceLogs,
    deviceEmployees = [],
    unlinkedDeviceUsers = [],
    unlinkedEmployeeCount = 0,
}: PageProps<{
    month: string;
    date?: string;
    shift?: string;
    year?: number;
    yearList?: number[];
    employees: Row[];
    activeEmployees?: Row[];
    records: Row[];
    monthRecords?: Row[];
    dailyRows?: Row[];
    recap: Row[];
    annualRecap?: Row[];
    years?: number[];
    trend?: Row[];
    matrixMonth?: string;
    matrix?: { month: string; days: Array<{ date: string; day: number }>; rows: Row[] };
    matrixRules?: { work_hours: number; max_daily: number; max_weekly: number };
    shifts?: string[];
    statuses?: string[];
    workHours?: Record<string, any>;
    stats: Record<string, any>;
    today: string;
    canManage?: boolean;
    canEditWorkHours?: boolean;
    initialView?: string;
    registeredDevice?: { device_id: string; kind: string; api_key?: string | null } | null;
    devices?: Row[];
    deviceLogs?: DeviceLogsData;
    deviceEmployees?: Row[];
    unlinkedDeviceUsers?: Row[];
    unlinkedEmployeeCount?: number;
}>) {
    const [view, setView] = useState<'rekap' | 'log_mesin' | 'mesin' | 'users' | 'catat'>(
        ['rekap', 'log_mesin', 'mesin', 'users'].includes(initialView) ? (initialView as 'rekap' | 'log_mesin' | 'mesin' | 'users') : 'rekap',
    );
    const [rekapMode, setRekapMode] = useState<'bulanan' | 'harian' | 'tahunan'>('bulanan');
    const [registerOpen, setRegisterOpen] = useState(false);
    const [registered, setRegistered] = useState<{ device_id: string; kind: string; api_key?: string | null } | null>(registeredDevice);
    const [importMessage, setImportMessage] = useState('');
    const csvInputRef = useRef<HTMLInputElement | null>(null);
    const deviceForm = useForm({ device_type: 'api', device_id: '' });
    const [monthValue, setMonthValue] = useState(month);
    const [dateValue, setDateValue] = useState(date ?? today ?? todayStr());
    const [shiftValue, setShiftValue] = useState(shift ?? 'Pagi');
    const [searchRecap, setSearchRecap] = useState('');
    const [searchRecords, setSearchRecords] = useState('');
    const [searchCatat, setSearchCatat] = useState('');
    const [searchDaily, setSearchDaily] = useState('');
    const [matrixFilter, setMatrixFilter] = useState({ month: Number(String(matrixMonth ?? matrix?.month ?? month).slice(5, 7)) || 1, year: Number(String(matrixMonth ?? matrix?.month ?? month).slice(0, 4)) || new Date().getFullYear() });
    const [formOpen, setFormOpen] = useState(false);
    const [editRow, setEditRow] = useState<Row | null>(null);
    const [workHoursOpen, setWorkHoursOpen] = useState(false);
    const [confirm, setConfirm] = useState<{ url: string; label: string } | null>(null);
    const [busy, setBusy] = useState(false);
    const [gridEdits, setGridEdits] = useState<Record<string, GridValue>>({});

    const form = useForm({
        employee: '',
        date: today ?? todayStr(),
        shift: 'Pagi',
        status: 'Hadir',
        check_in: '08:00',
        check_out: '17:00',
        overtime: '0',
        notes: '',
    });

    const workForm = useForm({
        start: String(workHours?.start ?? '08:00'),
        end: String(workHours?.end ?? '17:00'),
        max_daily: String(workHours?.max_daily ?? 4),
        max_weekly: String(workHours?.max_weekly ?? 18),
    });

    const activeList = activeEmployees.length > 0 ? activeEmployees : employees.filter((e) => e.status === 'aktif');
    const personOptions = useMemo(
        () => employees.map((e) => ({ value: e.key, label: `${e.name} - ${e.category} (${e.employment_type})` })),
        [employees],
    );

    const existingForGrid = useMemo(() => {
        const map: Record<string, Row> = {};
        (monthRecords ?? []).forEach((r) => {
            if (r.date === dateValue && r.shift === shiftValue) {
                map[r.employee_key] = r;
            }
        });
        return map;
    }, [monthRecords, dateValue, shiftValue]);

    useEffect(() => {
        setGridEdits({});
    }, [dateValue, shiftValue, monthValue]);

    useEffect(() => {
        setMonthValue(month);
        setDateValue(date ?? today ?? todayStr());
        setShiftValue(shift ?? 'Pagi');
    }, [month, date, shift, today]);

    const changeMonth = (value: string) => {
        if (!value) return;
        setMonthValue(value);
        // Matriks bulanan mengikuti periode yang sama agar tidak ada dua pilihan bulan terpisah.
        router.get('/absensi', { month: value, date: dateValue, shift: shiftValue, year: String(value).slice(0, 4), matrix_month: value }, { preserveState: true, preserveScroll: true, replace: true });
    };

    const changeDate = (value: string) => {
        if (!value) return;
        setDateValue(value);
        router.get('/absensi', { month: value.slice(0, 7), date: value, shift: shiftValue, year: value.slice(0, 4) }, { preserveState: true, preserveScroll: true, replace: true });
    };

    const moveDate = (delta: number) => {
        const d = new Date(`${dateValue}T00:00:00Z`);
        d.setUTCDate(d.getUTCDate() + delta);
        const val = d.toISOString().slice(0, 10);
        if (val > today) return;
        changeDate(val);
    };

    const shiftFlagLabel = (r: Row, flag: string) => {
        if (flag === 'late') return `Telat ${formatDuration(r.late_min)}`;
        if (flag === 'early_leave') return `Pulang cepat ${formatDuration(r.early_min)}`;
        if (flag === 'overtime') {
            return Number(r.overtime_min ?? 0) > 0
                ? `Lewat jam pulang ${formatDuration(r.overtime_min)}`
                : `Lembur ${formatNumber(r.overtime, 1)} jam`;
        }
        if (flag === 'no_checkout') return 'Tidak scan pulang';
        if (flag === 'in_office') return 'Masih di kantor';
        if (flag === 'overnight') return 'Lintas tengah malam';
        return flag;
    };

    const shiftFlagTone = (flag: string): BadgeTone => {
        if (flag === 'late') return 'danger';
        if (flag === 'overtime') return 'info';
        if (flag === 'in_office') return 'success';
        if (flag === 'overnight') return 'info';
        return 'warning';
    };

    const changeShift = (value: string) => {
        setShiftValue(value);
        router.get('/absensi', { month: monthValue, date: dateValue, shift: value, year: monthValue.slice(0, 4) }, { preserveState: true, preserveScroll: true, replace: true });
    };

    const changeYear = (value: number) => {
        router.get('/absensi', { month: monthValue, date: dateValue, shift: shiftValue, year: String(value) }, { preserveState: true, preserveScroll: true, replace: true });
    };

    const matrixKey = matrixMonth ?? matrix?.month ?? month;
    useEffect(() => {
        setMatrixFilter({
            month: Number(matrixKey.slice(5, 7)) || 1,
            year: Number(matrixKey.slice(0, 4)) || new Date().getFullYear(),
        });
    }, [matrixKey]);

    const changeMatrix = (nextMonth: number, nextYear: number) => {
        const val = `${nextYear}-${String(nextMonth).padStart(2, '0')}`;
        setMatrixFilter({ month: nextMonth, year: nextYear });
        router.get('/absensi', {
            month: monthValue, date: dateValue, shift: shiftValue, matrix_month: val,
        }, { preserveState: true, preserveScroll: true, replace: true });
    };

    const manualExisting = useMemo(() => {
        if (editRow || !form.data.employee || !form.data.date) return null;
        const rows = (monthRecords ?? []).filter((r) => r.employee_key === form.data.employee && r.date === form.data.date);
        return rows.find((r) => r.shift === 'Pagi') ?? rows[0] ?? null;
    }, [editRow, form.data.employee, form.data.date, monthRecords]);

    const openAdd = () => {
        setEditRow(null);
        const base = SHIFT_DEFAULT.Pagi;
        form.setData({
            employee: activeList[0]?.key ?? employees[0]?.key ?? '',
            date: dateValue || todayStr(),
            shift: 'Pagi',
            status: 'Hadir',
            check_in: base.in,
            check_out: base.out,
            overtime: '0',
            notes: '',
        });
        form.clearErrors();
        setFormOpen(true);
    };

    const openEdit = (row: Row) => {
        setEditRow(row);
        form.setData({
            employee: row.employee_key,
            date: String(row.date ?? '').slice(0, 10),
            shift: row.shift,
            status: row.status,
            check_in: row.check_in ?? '',
            check_out: row.check_out ?? '',
            overtime: String(row.overtime ?? 0),
            notes: row.notes ?? '',
        });
        form.clearErrors();
        setFormOpen(true);
    };

    const submitForm = (e: FormEvent) => {
        e.preventDefault();
        if (form.data.status === 'Hadir' && !form.data.check_in) {
            form.setError('check_in', 'Jam masuk wajib diisi untuk status Hadir.');
            return;
        }
        const [employee_type, employee_id] = form.data.employee.split(':');
        const targetId = editRow?.id ?? manualExisting?.id ?? null;
        const targetShift = editRow?.shift ?? manualExisting?.shift ?? form.data.shift ?? 'Pagi';
        form.transform((data) => ({
            employee_type,
            employee_id: Number(employee_id),
            date: data.date,
            shift: targetShift,
            status: data.status,
            check_in: data.status === 'Hadir' ? (data.check_in || null) : null,
            check_out: data.status === 'Hadir' ? (data.check_out || null) : null,
            overtime: data.status === 'Hadir' ? Number(data.overtime || 0) : 0,
        }));
        const options = { preserveScroll: true, onSuccess: () => { setFormOpen(false); setEditRow(null); } };
        if (targetId) {
            form.put(`/absensi/${targetId}`, options);
        } else {
            form.post('/absensi', options);
        }
    };

    const submitWorkHours = (e: FormEvent) => {
        e.preventDefault();
        workForm.put('/absensi/work-hours', {
            preserveScroll: true,
            onSuccess: () => setWorkHoursOpen(false),
        });
    };

    useEffect(() => {
        if (registeredDevice) {
            setRegistered(registeredDevice);
        }
    }, [registeredDevice]);

    useEffect(() => {
        if (view !== 'rekap') return;
        const timer = window.setInterval(() => {
            if (document.visibilityState === 'visible' && !formOpen && !workHoursOpen && !registerOpen) {
                router.reload();
            }
        }, 5000);

        return () => window.clearInterval(timer);
    }, [view, formOpen, workHoursOpen, registerOpen]);

    const submitDevice = (e: FormEvent) => {
        e.preventDefault();
        deviceForm.post('/absensi/devices', {
            preserveScroll: true,
            onSuccess: () => {
                setRegisterOpen(false);
                deviceForm.reset();
            },
        });
    };

    const handleCsvFile = (file: File) => {
        const reader = new FileReader();
        reader.onload = () => {
            const punches = parseAttendanceCsv(String(reader.result ?? ''));
            if (punches.length === 0) {
                setImportMessage('Tidak ada baris yang terbaca. Periksa format CSV.');
                return;
            }
            setImportMessage('');
            router.post('/absensi/import', { punches }, { preserveScroll: true });
        };
        reader.readAsText(file);
    };

    const setOt = (row: Row, decision: string) => {
        router.post(`/absensi/${row.id}/overtime`, { decision }, { preserveScroll: true });
    };

    const approveAllOt = () => {
        const ids = (monthRecords ?? []).filter((r) => r.ot_status === 'Menunggu' && Number(r.overtime) > 0).map((r) => r.id);
        if (ids.length === 0) return;
        router.post('/absensi/overtime/bulk', { ids, decision: 'Disetujui' }, { preserveScroll: true });
    };

    const filteredRecap = useMemo(() => {
        if (!searchRecap.trim()) return recap ?? [];
        const q = searchRecap.toLowerCase();
        return (recap ?? []).filter((r) => `${r.name} ${r.category} ${r.employment_type} ${r.role}`.toLowerCase().includes(q));
    }, [recap, searchRecap]);

    const filteredRecords = useMemo(() => {
        if (!searchRecords.trim()) return records ?? [];
        const q = searchRecords.toLowerCase();
        return (records ?? []).filter((r) => `${r.employee_name} ${r.category} ${r.shift} ${r.status}`.toLowerCase().includes(q));
    }, [records, searchRecords]);

    const filteredAnnual = useMemo(() => {
        if (!searchRecap.trim()) return annualRecap ?? [];
        const q = searchRecap.toLowerCase();
        return (annualRecap ?? []).filter((r) => String(r.name ?? '').toLowerCase().includes(q));
    }, [annualRecap, searchRecap]);

    const gridValue = (employeeKey: string): GridValue => {
        if (gridEdits[employeeKey]) return gridEdits[employeeKey];
        const existing = existingForGrid[employeeKey];
        if (existing) {
            return {
                status: existing.status,
                check_in: existing.check_in ?? '',
                check_out: existing.check_out ?? '',
                overtime: String(existing.overtime ?? 0),
                notes: existing.notes ?? '',
            };
        }
        return defaultGridValue(shiftValue);
    };

    const patchGrid = (employeeKey: string, patch: Partial<GridValue>) => {
        setGridEdits((prev) => ({ ...prev, [employeeKey]: { ...gridValue(employeeKey), ...patch } }));
    };

    const markAllPresent = () => {
        const next: Record<string, GridValue> = {};
        activeList.forEach((emp) => {
            next[emp.key] = { ...defaultGridValue(shiftValue), ...(gridEdits[emp.key] ?? {}) , status: 'Hadir' };
        });
        setGridEdits(next);
    };

    const saveRow = (emp: Row) => {
        const v = gridValue(emp.key);
        const existing = existingForGrid[emp.key];
        const payload = {
            employee_type: emp.employee_type,
            employee_id: emp.employee_id,
            date: dateValue,
            shift: shiftValue,
            status: v.status,
            check_in: v.status === 'Hadir' ? (v.check_in || null) : null,
            check_out: v.status === 'Hadir' ? (v.check_out || null) : null,
            overtime: v.status === 'Hadir' ? Number(v.overtime || 0) : 0,
            notes: v.notes || null,
        };
        if (existing) {
            router.put(`/absensi/${existing.id}`, payload, { preserveScroll: true });
        } else {
            router.post('/absensi', payload, { preserveScroll: true });
        }
    };

    const saveAll = () => {
        const rows = activeList.map((emp) => {
            const v = gridValue(emp.key);
            return {
                employee_type: emp.employee_type,
                employee_id: emp.employee_id,
                date: dateValue,
                shift: shiftValue,
                status: v.status,
                check_in: v.status === 'Hadir' ? (v.check_in || null) : null,
                check_out: v.status === 'Hadir' ? (v.check_out || null) : null,
                overtime: v.status === 'Hadir' ? Number(v.overtime || 0) : 0,
                notes: v.notes || null,
            };
        });
        router.post('/absensi/bulk', { rows }, { preserveScroll: true, onSuccess: () => setGridEdits({}) });
    };

    const filteredGrid = useMemo(() => {
        if (!searchCatat.trim()) return activeList;
        const q = searchCatat.toLowerCase();
        return activeList.filter((e) => `${e.name} ${e.category} ${e.employment_type} ${e.role}`.toLowerCase().includes(q));
    }, [activeList, searchCatat]);

    const filteredDaily = useMemo(() => {
        if (!searchDaily.trim()) return dailyRows ?? [];
        const q = searchDaily.toLowerCase();
        return (dailyRows ?? []).filter((r) => `${r.employee_name} ${r.role} ${r.category} ${r.work_start ?? ''}`.toLowerCase().includes(q));
    }, [dailyRows, searchDaily]);

    const dailySummary = useMemo(() => {
        const hadir = (dailyRows ?? []).filter((r) => r.status === 'Hadir');
        const late = hadir.filter((r) => Number(r.late_min ?? 0) > 0).length;
        const inOffice = hadir.filter((r) => (r.flags ?? []).includes('in_office')).length;
        const noOut = hadir.filter((r) => (r.flags ?? []).includes('no_checkout')).length;
        const durations = hadir.map((r) => r.net_min).filter((v) => typeof v === 'number') as number[];
        return {
            present: hadir.length,
            late,
            inOffice,
            noOut,
            avg: durations.length > 0 ? Math.round(durations.reduce((a, b) => a + b, 0) / durations.length) : null,
        };
    }, [dailyRows]);

    const lateBadgeFor = (v: GridValue) => {
        if (v.status !== 'Hadir') return null;
        const start = toMinutes(SHIFT_DEFAULT[shiftValue]?.in ?? '08:00') ?? 0;
        const inn = toMinutes(v.check_in);
        if (inn === null || inn <= start) return null;
        return <Badge tone="danger">Telat {formatDuration(inn - start)}</Badge>;
    };

    const recapColumns: any[] = [
        {
            title: 'Karyawan', key: 'name',
            sorter: (a: Row, b: Row) => String(a.name ?? '').localeCompare(String(b.name ?? '')),
            render: (_: any, r: Row) => <span className="font-medium text-[#0F172A]">{r.name}</span>,
        },
        { title: 'H', dataIndex: 'hadir', key: 'hadir', align: 'center' as const, sorter: (a: Row, b: Row) => Number(a.hadir ?? 0) - Number(b.hadir ?? 0), render: (v: number) => <span className="font-semibold tabular-nums text-[#15803D]">{v}</span> },
        { title: 'I', dataIndex: 'izin', key: 'izin', align: 'center' as const, sorter: (a: Row, b: Row) => Number(a.izin ?? 0) - Number(b.izin ?? 0) },
        { title: 'S', dataIndex: 'sakit', key: 'sakit', align: 'center' as const, sorter: (a: Row, b: Row) => Number(a.sakit ?? 0) - Number(b.sakit ?? 0) },
        { title: 'C', dataIndex: 'cuti', key: 'cuti', align: 'center' as const, sorter: (a: Row, b: Row) => Number(a.cuti ?? 0) - Number(b.cuti ?? 0) },
        { title: 'A', dataIndex: 'alpa', key: 'alpa', align: 'center' as const, sorter: (a: Row, b: Row) => Number(a.alpa ?? 0) - Number(b.alpa ?? 0), render: (v: number) => <span className="text-[#1D4E9E]">{v}</span> },
        {
            title: 'Lembur', key: 'overtime', align: 'right' as const,
            sorter: (a: Row, b: Row) => Number(a.overtime ?? 0) - Number(b.overtime ?? 0),
            render: (_: any, r: Row) => (
                <span className="tabular-nums" title={`Disetujui: ${formatNumber(r.overtime_approved, 1)} jam - Menunggu: ${formatNumber(r.overtime_pending, 1)} jam`}>
                    {formatNumber(r.overtime ?? r.overtime_total ?? 0, 1)} jam
                </span>
            ),
        },
        {
            title: 'Telat', key: 'late', align: 'center' as const,
            sorter: (a: Row, b: Row) => Number(a.late ?? 0) - Number(b.late ?? 0),
            render: (_: any, r: Row) => r.late > 0 ? <Badge tone="danger">{r.late}x Telat</Badge> : <span className="text-xs text-[#9AA3B2]">-</span>,
        },
        {
            title: 'Kehadiran', key: 'rate', align: 'right' as const,
            sorter: (a: Row, b: Row) => Number(a.rate ?? 0) - Number(b.rate ?? 0),
            render: (_: any, r: Row) => <span className="font-semibold tabular-nums">{formatNumber(Number(r.rate ?? 0), 1)}%</span>,
        },
    ];

    const isRecordLate = (r: Row) => {
        if (r.status !== 'Hadir' || !r.check_in) return false;
        const start = SHIFT_START[r.shift] ?? '08:00';
        return String(r.check_in).slice(0, 5) > start;
    };

    const recordColumns: any[] = [
        { title: 'Tanggal', dataIndex: 'date', key: 'date', render: (v: string) => formatDate(v) },
        { title: 'Karyawan', key: 'emp', render: (_: any, r: Row) => <div><p className="font-medium text-[#0F172A]">{r.employee_name}</p><p className="text-xs text-[#5B6B82]">{r.category}</p></div> },
        { title: 'Shift', dataIndex: 'shift', key: 'shift' },
        { title: 'Status', dataIndex: 'status', key: 'status', render: (v: string) => <Badge tone={STATUS_TONES[v] ?? 'neutral'}>{v}</Badge> },
        { title: 'Jam', key: 'time', render: (_: any, r: Row) => <span className="font-mono text-xs">{r.check_in || r.check_out ? `${r.check_in || '-'} - ${r.check_out || '-'}` : '-'}</span> },
        { title: 'Lembur', dataIndex: 'overtime', key: 'overtime', align: 'right' as const, render: (v: number) => v > 0 ? `${formatNumber(v, 1)} jam` : '-' },
        {
            title: 'Persetujuan', key: 'ot',
            render: (_: any, r: Row) => Number(r.overtime) > 0 ? (
                <div className="flex flex-wrap items-center gap-1.5">
                    {r.ot_status && <Badge tone={OT_TONES[r.ot_status] ?? 'neutral'}>{r.ot_status}</Badge>}
                    {canManage && r.ot_status === 'Menunggu' && (
                        <>
                            <Button size="small" type="primary" onClick={() => setOt(r, 'Disetujui')}>Setujui</Button>
                            <Button size="small" danger onClick={() => setOt(r, 'Ditolak')}>Tolak</Button>
                        </>
                    )}
                </div>
            ) : <span className="text-xs text-[#9AA3B2]">-</span>,
        },
        {
            title: 'Ket.', key: 'note',
            render: (_: any, r: Row) => isRecordLate(r) ? <Badge tone="danger">Telat</Badge> : <span className="text-xs text-[#9AA3B2]">-</span>,
        },
        {
            title: 'Aksi', key: 'actions', align: 'right' as const,
            render: (_: any, r: Row) => canManage && (
                <div className="flex justify-end gap-1.5">
                    <Button size="small" danger icon={<Trash2 size={12} />} onClick={() => setConfirm({ url: `/absensi/${r.id}`, label: `absensi ${r.employee_name} ${r.date}` })} />
                </div>
            ),
        },
    ];

    const trendData = (trend ?? []).map((t: Row) => ({ ...t, month: t.label, tingkat: t.rate, catatan: t.total }));
    const hasTrend = trendData.some((t: Row) => t.tingkat !== null && t.tingkat !== undefined);
    const hasAnnual = (annualRecap ?? []).some((r: Row) => r.any);

    const maxTrend = Math.max(100, ...(trend ?? []).map((t) => Number(t.rate ?? 0)));

    return (
        <AuthenticatedLayout>
            <Head title="Absensi" />
            <div className="space-y-4">
                <PageHeader
                    eyebrow="SDM & Kehadiran"
                    title="Absensi"
                    description="Pencatatan harian per shift dan rekap bulanan"
                    actions={
                        <div className="flex flex-wrap items-center gap-2">
                            {canManage && (
                                <SecondaryButton
                                    onClick={approveAllOt}
                                    disabled={(monthRecords ?? []).every((r) => !(r.ot_status === 'Menunggu' && Number(r.overtime) > 0))}
                                    icon={<CheckCircle2 size={14} />}
                                >
                                    Setujui Semua Lembur
                                </SecondaryButton>
                            )}
                            <a href={`/absensi/export?month=${month}`}><Button icon={<Download size={14} />}>Ekspor Excel</Button></a>
                        </div>
                    }
                />

                <TabNav
                    tabs={[
                        { key: 'rekap', label: 'Rekap Kehadiran', icon: CalendarCheck },
                        { key: 'log_mesin', label: 'Log Absen Mesin', icon: FileClock },
                        { key: 'mesin', label: 'Perangkat Mesin', icon: Cpu },
                        { key: 'users', label: 'Pengaturan Pengguna', icon: UserCog },
                    ]}
                    active={view}
                    onChange={(key) => setView(key as typeof view)}
                />

                {view === 'log_mesin' && (
                    <div className="-mt-2 mb-4 flex flex-wrap items-center gap-2 rounded-xl border border-[#E2E8F0] bg-white px-4 py-3">
                        {canManage && (
                            <>
                                <Button icon={<Upload size={14} />} onClick={() => csvInputRef.current?.click()}>Impor CSV absensi</Button>
                                <input
                                    ref={csvInputRef}
                                    type="file"
                                    accept=".csv,text/csv"
                                    className="hidden"
                                    aria-label="Impor CSV absensi"
                                    onChange={(e) => {
                                        const file = e.target.files?.[0];
                                        if (file) handleCsvFile(file);
                                        e.target.value = '';
                                    }}
                                />
                            </>
                        )}
                        <span className="text-xs text-[#5B6B82]">Format CSV: employeeNo, timestamp, type (in/out)</span>
                        {importMessage && <span className="text-xs font-medium text-[#B45309]">{importMessage}</span>}
                    </div>
                )}

                {view === 'rekap' && (
                    <div className="space-y-4">
                        <FilterPanel
                            title="Filter Rekap Kehadiran"
                            hint="Pilih jenis rekap, lalu atur periode atau tanggalnya"
                        >
                            <div className="flex flex-wrap items-end justify-between gap-3">
                                <FilterField label="Jenis rekap">
                                    <div className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-[#E2E8F0] bg-[#F3F6FA] p-1" role="tablist" aria-label="Jenis rekap kehadiran">
                                        {([
                                            { key: 'bulanan', label: 'Rekap Bulanan', icon: CalendarCheck },
                                            { key: 'harian', label: 'Rekap Harian', icon: Clock },
                                            { key: 'tahunan', label: 'Rekap Tahunan', icon: TrendingUp },
                                        ] as const).map((m) => {
                                            const Icon = m.icon;
                                            const active = rekapMode === m.key;
                                            return (
                                                <button
                                                    key={m.key}
                                                    type="button"
                                                    role="tab"
                                                    aria-selected={active}
                                                    onClick={() => setRekapMode(m.key)}
                                                    className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-3.5 text-[13px] font-semibold transition-colors ${
                                                        active ? 'bg-white text-primary shadow-[0_1px_3px_rgba(15,23,42,0.12)]' : 'text-[#5B6B82] hover:text-[#0F172A]'
                                                    }`}
                                                >
                                                    <Icon size={15} aria-hidden="true" /> {m.label}
                                                </button>
                                            );
                                        })}
                                    </div>
                                </FilterField>
                                {rekapMode === 'bulanan' && (
                                    <FilterField label="Periode">
                                        <Input type="month" className="w-44" value={monthValue} onChange={(e) => changeMonth(e.target.value)} aria-label="Periode bulan rekap" />
                                    </FilterField>
                                )}
                                {rekapMode === 'tahunan' && (
                                    <FilterField label="Tahun">
                                        <AntSelect
                                            className="w-28"
                                            value={year}
                                            onChange={changeYear}
                                            options={(years ?? []).map((y: number) => ({ value: y, label: String(y) }))}
                                        />
                                    </FilterField>
                                )}
                                {rekapMode === 'harian' && (
                                    <p className="pb-2.5 text-xs text-[#5B6B82]">Data harian diperbarui otomatis setiap 5 detik.</p>
                                )}
                            </div>
                        </FilterPanel>

                        {rekapMode === 'tahunan' && (
                        <div className="space-y-4">
                            <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
                                <div>
                                    <h3 className="text-sm font-semibold text-[#0F172A]">Tren Kehadiran (12 bulan)</h3>
                                    <p className="text-xs text-[#5B6B82]">Tingkat kehadiran per bulan dari data absensi aktual, bukan angka tetap</p>
                                </div>
                                <div className="relative mt-3 h-64">
                                    <ResponsiveContainer width="100%" height="100%">
                                        <AreaChart data={trendData} margin={{ top: 5, right: 8, left: -18, bottom: 0 }}>
                                            <defs>
                                                <linearGradient id="attGrad" x1="0" y1="0" x2="0" y2="1">
                                                    <stop offset="0%" stopColor="#0B223D" stopOpacity={0.3} />
                                                    <stop offset="100%" stopColor="#0B223D" stopOpacity={0.02} />
                                                </linearGradient>
                                            </defs>
                                            <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                                            <XAxis dataKey="month" tick={{ fontSize: 11 }} interval="preserveStartEnd" />
                                            <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} unit="%" />
                                            <Tooltip
                                                formatter={(value: any) => `${formatNumber(Number(value ?? 0), 1)}%`}
                                                labelFormatter={(label: any) => {
                                                    const row = trendData.find((t: Row) => String(t.month) === String(label));
                                                    const notes = Number(row?.catatan ?? 0);
                                                    return notes > 0 ? `${label} - ${formatNumber(notes)} catatan` : String(label);
                                                }}
                                            />
                                            <Area type="monotone" dataKey="tingkat" stroke="#1D4E9E" strokeWidth={2.5} fill="url(#attGrad)" connectNulls dot={{ r: 3 }} />
                                        </AreaChart>
                                    </ResponsiveContainer>
                                    {!hasTrend && (
                                        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                                            <p className="rounded-lg bg-white/90 px-3 py-1.5 text-xs text-[#5B6B82]">Belum ada data kehadiran untuk grafik tren 12 bulan.</p>
                                        </div>
                                    )}
                                </div>
                            </div>

                            <section aria-labelledby="rk-year" className="rounded-2xl border border-[#E2E8F0] bg-white p-4 sm:p-5">
                                <h3 id="rk-year" className="text-base font-semibold text-[#0F172A]">Rekap Tahunan {year}</h3>
                                <p className="mb-3 mt-0.5 text-xs text-[#5B6B82]">Jumlah hari hadir per karyawan per bulan, ditambah total izin, sakit, cuti, dan alpa setahun.</p>
                                {hasAnnual ? (
                                    <div className="overflow-x-auto rounded-xl border border-[#E2E8F0]">
                                        <table className="w-full min-w-[860px] text-sm">
                                            <thead className="bg-[#F3F6FA] text-xs uppercase tracking-wide text-[#5B6B82]">
                                                <tr>
                                                    <th className="px-3 py-2 text-left">Karyawan</th>
                                                    {MONTH_NAMES.map((m) => <th key={m} className="px-2 py-2 text-center">{m}</th>)}
                                                    <th className="px-3 py-2 text-center">Hadir</th>
                                                    <th className="px-3 py-2 text-center">I / S / C / A</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-[#E2E8F0]">
                                                {(annualRecap ?? []).map((r: Row) => (
                                                    <tr key={r.id}>
                                                        <td className="px-3 py-2 font-medium text-[#0F172A]">{r.name}</td>
                                                        {(r.per_month ?? []).map((v: number, i: number) => (
                                                            <td key={i} className={`px-2 py-2 text-center tabular-nums ${v ? 'text-[#0F172A]' : 'text-[#C4CBD6]'}`}>{v || '-'}</td>
                                                        ))}
                                                        <td className="px-3 py-2 text-center font-semibold tabular-nums text-[#15803D]">{r.hadir}</td>
                                                        <td className="px-3 py-2 text-center text-xs tabular-nums text-[#5B6B82]">{(r.other ?? []).join(' / ')}</td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                ) : (
                                    <EmptyState icon={CalendarCheck} title="Belum ada data absensi di tahun ini." description="Data absensi tahun ini belum tercatat." />
                                )}
                            </section>
                        </div>
                        )}

                        {rekapMode === 'bulanan' && (
                        <div className="space-y-4">
                            <section aria-labelledby="rk-month" className="rounded-2xl border border-[#E2E8F0] bg-white p-4 sm:p-5">
                                <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                                    <div>
                                        <h3 id="rk-month" className="text-base font-semibold text-[#0F172A]">Rekap Bulanan {month}</h3>
                                        <p className="mt-0.5 text-xs text-[#5B6B82]">Ringkasan kehadiran per karyawan bulan {month}. Absensi yang tidak tercatat mesin bisa ditambahkan manual per karyawan.</p>
                                    </div>
                                    {canManage && (
                                        <Button onClick={openAdd} icon={<Plus size={14} />}>Tambah absensi harian</Button>
                                    )}
                                </div>

                                <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                                    <div className="rounded-xl border border-[#E2E8F0] bg-white p-4">
                                        <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-[#5B6B82]">Tingkat Kehadiran</p>
                                        <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#0F172A]">{formatNumber(Number(stats.month_rate ?? 0), 1)}%</p>
                                        <p className="mt-1 text-xs text-[#5B6B82]">Bulan {month}</p>
                                    </div>
                                    <div className="rounded-xl border border-[#E2E8F0] bg-white p-4">
                                        <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-[#5B6B82]">Total Hadir</p>
                                        <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#0F172A]">{formatNumber(stats.month_hadir ?? 0)}</p>
                                        <p className="mt-1 text-xs text-[#5B6B82]">{formatNumber(stats.month_records ?? 0)} catatan</p>
                                    </div>
                                    <div className="rounded-xl border border-[#E2E8F0] bg-white p-4">
                                        <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-[#5B6B82]">Keterlambatan</p>
                                        <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#0F172A]">{formatNumber(stats.month_late ?? 0)}</p>
                                        <p className="mt-1 text-xs text-[#5B6B82]">Masuk setelah {workHours?.start ?? '08:00'}</p>
                                    </div>
                                    <div className="rounded-xl border border-[#E2E8F0] bg-white p-4">
                                        <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-[#5B6B82]">Total Lembur</p>
                                        <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#0F172A]">{formatNumber(stats.overtime_hours ?? 0, 1)} jam</p>
                                        <p className="mt-1 text-xs text-[#5B6B82]">Hanya yang Disetujui masuk payroll</p>
                                    </div>
                                </div>

                                <div className="mb-4 space-y-2">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <p className="text-xs font-semibold text-[#0B223D]">
                                            Matriks kehadiran harian <span className="font-normal text-[#5B6B82]">· {matrix?.month ?? matrixKey}</span>
                                        </p>
                                        <a href={`/absensi/export-matrix?month=${matrixKey}`}>
                                            <Button icon={<Download size={14} />}>Ekspor Excel</Button>
                                        </a>
                                    </div>
                                    <p className="text-xs text-[#5B6B82]">
                                        Jam standar {formatNumber(matrixRules?.work_hours ?? 8, 0)} jam/hari · lembur otomatis maks {formatNumber(matrixRules?.max_daily ?? 4, 0)} jam/hari dan {formatNumber(matrixRules?.max_weekly ?? 18, 0)} jam/minggu · H hadir · I izin · S sakit · C cuti · A alpa · angka kecil = jam lembur
                                    </p>
                                    {(matrix?.rows ?? []).some((r: Row) => Object.keys(r.by_date ?? {}).length > 0) ? (
                                        <div className="overflow-x-auto rounded-xl border border-[#E2E8F0]">
                                            <table className="w-full border-collapse text-xs">
                                                <thead className="sticky top-0 z-20 bg-[#F3F6FA]">
                                                    <tr className="text-[#5B6B82]">
                                                        <th className="sticky left-0 z-30 min-w-44 bg-[#F3F6FA] px-3 py-2 text-left font-medium">Karyawan</th>
                                                        {(matrix?.days ?? []).map((d) => (
                                                            <th key={d.date} className="w-8 px-0.5 py-2 text-center font-medium tabular-nums">{d.day}</th>
                                                        ))}
                                                        <th className="px-2 py-2 text-right font-medium">Hadir</th>
                                                        <th className="px-2 py-2 text-right font-medium">Tidak hadir</th>
                                                        <th className="px-2 py-2 text-right font-medium">Jam kerja</th>
                                                        <th className="px-2 py-2 text-right font-medium">Lembur (jam)</th>
                                                    </tr>
                                                </thead>
                                                <tbody className="divide-y divide-[#E2E8F0]">
                                                    {(matrix?.rows ?? []).map((r: Row) => (
                                                        <tr key={r.key}>
                                                            <td className="sticky left-0 z-10 bg-white px-3 py-1.5">
                                                                <p className="font-medium text-[#0F172A]">{r.name}</p>
                                                            </td>
                                                            {(matrix?.days ?? []).map((d) => {
                                                                const cell = r.by_date?.[d.date];
                                                                const code = cell ? ({ Hadir: 'H', Izin: 'I', Sakit: 'S', Cuti: 'C', Alpa: 'A' } as Record<string, string>)[cell.status] ?? '?' : '';
                                                                const tone = code === 'H' ? 'bg-[#E7F6EE] text-[#15803D]' : code === 'I' || code === 'S' ? 'bg-[#FEF7EC] text-[#B45309]' : code === 'C' ? 'bg-[#EEF3FA] text-[#0B223D]' : code === 'A' ? 'bg-[#EEF4FC] text-[#1D4E9E]' : 'bg-[#F3F6FA] text-[#5B6B82]';
                                                                const ot = Number(cell?.overtime ?? 0);
                                                                return (
                                                                    <td key={d.date} className="px-0.5 py-1 text-center align-top">
                                                                        {code && (
                                                                            <span className={`inline-flex h-6 w-6 items-center justify-center rounded font-semibold ${tone}`} title={cell ? `${cell.status} · ${cell.hours} jam` : ''}>
                                                                                {code}
                                                                            </span>
                                                                        )}
                                                                        {ot > 0 && <span className="block text-[9px] font-semibold leading-none text-[#0B223D]">+{ot}</span>}
                                                                    </td>
                                                                );
                                                            })}
                                                            <td className="px-2 py-1.5 text-right tabular-nums">{r.present}</td>
                                                            <td className="px-2 py-1.5 text-right tabular-nums">{r.absent}</td>
                                                            <td className="px-2 py-1.5 text-right tabular-nums">{r.hours}</td>
                                                            <td className="px-2 py-1.5 text-right font-semibold tabular-nums text-[#0B223D]">{r.overtime}</td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        </div>
                                    ) : (
                                        <EmptyState icon={CalendarCheck} title="Belum ada data absensi pada bulan ini" description="Pilih bulan lain atau catat absensi harian." />
                                    )}
                                </div>

                                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                                    <h4 className="text-sm font-semibold text-[#0F172A]">Rekap per karyawan</h4>
                                    <Input
                                        prefix={<Search size={14} className="text-[#9AA3B2]" />}
                                        allowClear
                                        value={searchRecap}
                                        onChange={(e) => setSearchRecap(e.target.value)}
                                        placeholder="Cari nama atau jabatan..."
                                        className="w-full max-w-xs"
                                    />
                                </div>
                                <div className="overflow-x-auto">
                                    <Table
                                        columns={recapColumns}
                                        dataSource={filteredRecap}
                                        rowKey="key"
                                        size="small"
                                        pagination={{
                                            pageSize: 25,
                                            showSizeChanger: true,
                                            pageSizeOptions: ['25', '50', '100'],
                                            showTotal: (total, range) => `${range[0]}-${range[1]} dari ${total}`,
                                        }}
                                        scroll={{ x: 980 }}
                                        locale={{ emptyText: 'Belum ada data absensi pada bulan ini' }}
                                    />
                                </div>

                                <div className="mb-2 mt-6 flex flex-wrap items-center justify-between gap-2">
                                    <h4 className="text-sm font-semibold text-[#0F172A]">Rincian catatan bulan berjalan</h4>
                                    <Input
                                        prefix={<Search size={14} className="text-[#9AA3B2]" />}
                                        allowClear
                                        value={searchRecords}
                                        onChange={(e) => setSearchRecords(e.target.value)}
                                        placeholder="Cari catatan..."
                                        className="w-full max-w-xs"
                                    />
                                </div>
                                {filteredRecords.length === 0 ? (
                                    <EmptyState icon={CalendarCheck} title="Belum ada catatan absensi bulan ini" description="Gunakan tombol Tambah absensi harian atau Catat lewat mesin." />
                                ) : (
                                    <div className="overflow-x-auto">
                                        <Table columns={recordColumns} dataSource={filteredRecords} rowKey="id" size="small" pagination={false} scroll={{ x: 1100 }} />
                                    </div>
                                )}
                            </section>
                        </div>
                        )}

                        {rekapMode === 'harian' && (
                        <div className="space-y-4">
                            <section aria-labelledby="rk-day" className="rounded-2xl border border-[#E2E8F0] bg-white p-4 sm:p-5">
                                <h3 id="rk-day" className="text-base font-semibold text-[#0F172A]">Rekap Harian</h3>
                                <div className="space-y-3">
                                    <div className="flex flex-wrap items-start justify-between gap-2">
                                        <div>
                                            <h3 className="text-[15px] font-semibold text-[#0F172A]">Kehadiran per hari</h3>
                                            <p className="text-xs text-[#5B6B82]">
                                                Scan pertama = masuk, scan terakhir = pulang. Lama di kantor = pulang dikurangi masuk, dikurangi waktu keluar di tengah hari. Jam kerja {workHours?.start ?? '08:00'}-{workHours?.end ?? '17:00'}. Diperbarui tiap 5 detik.
                                            </p>
                                        </div>
                                        {canEditWorkHours && (
                                            <Button icon={<Settings size={14} />} onClick={() => setWorkHoursOpen(true)}>
                                                Jam kerja {workHours?.start ?? '08:00'}-{workHours?.end ?? '17:00'} - Ubah
                                            </Button>
                                        )}
                                    </div>
                                    <div className="flex flex-wrap items-end gap-2">
                                        <div className="flex flex-col text-xs text-[#5B6B82]">
                                            <span>Tanggal</span>
                                            <div className="mt-1 flex flex-wrap items-center gap-1">
                                                <Button icon={<ChevronLeft size={14} />} onClick={() => moveDate(-1)} aria-label="Hari sebelumnya" />
                                                <Input type="date" className="w-40" value={dateValue} max={today} onChange={(e) => e.target.value && changeDate(e.target.value)} />
                                                <Button icon={<ChevronRight size={14} />} disabled={dateValue >= today} onClick={() => moveDate(1)} aria-label="Hari berikutnya" />
                                                {dateValue !== today && <Button size="small" onClick={() => changeDate(today)}>Hari ini</Button>}
                                            </div>
                                        </div>
                                        <div className="min-w-[200px] flex-1">
                                            <Input
                                                prefix={<Search size={14} className="text-[#9AA3B2]" />}
                                                allowClear
                                                value={searchDaily}
                                                onChange={(e) => setSearchDaily(e.target.value)}
                                                placeholder="Cari nama karyawan atau jabatan"
                                            />
                                        </div>
                                        <Button icon={<RefreshCw size={14} />} onClick={() => router.reload()}>Muat ulang</Button>
                                    </div>
                                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                                        <div className="rounded-xl border border-[#E2E8F0] bg-white px-3 py-2">
                                            <p className="text-xs text-[#5B6B82]">Hadir (scan mesin)</p>
                                            <p className="text-lg font-semibold tabular-nums text-[#0F172A]">{dailySummary.present}</p>
                                        </div>
                                        <div className="rounded-xl border border-[#E2E8F0] bg-white px-3 py-2">
                                            <p className="text-xs text-[#5B6B82]">Telat</p>
                                            <p className="text-lg font-semibold tabular-nums text-[#0F172A]">{dailySummary.late}</p>
                                        </div>
                                        <div className="rounded-xl border border-[#E2E8F0] bg-white px-3 py-2">
                                            <p className="text-xs text-[#5B6B82]">{dateValue === today ? 'Masih di kantor' : 'Tidak scan pulang'}</p>
                                            <p className="text-lg font-semibold tabular-nums text-[#0F172A]">{dateValue === today ? dailySummary.inOffice : dailySummary.noOut}</p>
                                        </div>
                                        <div className="rounded-xl border border-[#E2E8F0] bg-white px-3 py-2">
                                            <p className="text-xs text-[#5B6B82]">Rata-rata di kantor</p>
                                            <p className="text-lg font-semibold tabular-nums text-[#0F172A]">{dailySummary.avg !== null ? formatDuration(dailySummary.avg) : '-'}</p>
                                        </div>
                                    </div>
                                    {filteredDaily.length === 0 ? (
                                        <EmptyState icon={Clock} title="Belum ada scan pada tanggal ini" description="Pilih tanggal lain, atau tunggu scan pertama dari mesin." />
                                    ) : (
                                        <div className="grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-3">
                                            {(filteredDaily as Row[]).map((r) => (
                                                <div key={r.employee_key ?? r.id} className="rounded-xl border border-[#E2E8F0] bg-white p-4 text-sm">
                                                    <div className="flex items-start justify-between gap-2">
                                                        <div className="min-w-0">
                                                            <p className="truncate font-medium text-[#0F172A]">{r.employee_name}</p>
                                                            <p className="text-xs text-[#5B6B82]">{r.category} · {r.role}</p>
                                                        </div>
                                                        <div className="flex flex-wrap justify-end gap-1">
                                                            {r.status !== 'Hadir' && <Badge tone={STATUS_TONES[r.status] ?? 'neutral'}>{r.status}</Badge>}
                                                            {(r.flags ?? []).map((f: string) => (
                                                                <Badge key={f} tone={shiftFlagTone(f)}>{shiftFlagLabel(r, f)}</Badge>
                                                            ))}
                                                            {(r.flags ?? []).length === 0 && r.status === 'Hadir' && <Badge tone="success">Tepat waktu</Badge>}
                                                        </div>
                                                    </div>
                                                    <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-5">
                                                        <div><p className="text-[11px] uppercase tracking-wide text-[#5B6B82]">Masuk</p><p className="font-mono text-sm font-medium text-[#0F172A]">{r.check_in || '-'}</p></div>
                                                        <div><p className="text-[11px] uppercase tracking-wide text-[#5B6B82]">Pulang</p><p className="font-mono text-sm font-medium text-[#0F172A]">{r.check_out || ((r.flags ?? []).includes('in_office') ? 'Belum' : '-')}</p></div>
                                                        <div><p className="text-[11px] uppercase tracking-wide text-[#5B6B82]">Lama di kantor</p><p className="text-sm font-medium text-[#0F172A]">{r.net_min !== null && r.net_min !== undefined ? formatDuration(r.net_min) : ((r.flags ?? []).includes('in_office') ? 'Berjalan' : '-')}</p></div>
                                                        <div><p className="text-[11px] uppercase tracking-wide text-[#5B6B82]">Keluar di tengah hari</p><p className="text-sm font-medium text-[#0F172A]">{Number(r.break_min ?? 0) > 0 ? formatDuration(r.break_min) : '-'}</p></div>
                                                        <div><p className="text-[11px] uppercase tracking-wide text-[#5B6B82]">Jumlah scan</p><p className="text-sm font-medium text-[#0F172A]">{Number(r.scan_count ?? 0)}</p></div>
                                                    </div>
                                                    {(r.taps ?? []).length > 0 && (
                                                        <p className="mt-2 text-xs text-[#5B6B82]"><span className="font-medium">Jam scan:</span> {(r.taps as string[]).join(' · ')}</p>
                                                    )}
                                                    {r.notes && <p className="mt-1 text-xs text-[#5B6B82]">{r.notes}</p>}
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            </section>
                        </div>
                        )}
                    </div>
                )}

                    {view === 'catat' && (
                        <div className="space-y-4 p-4">
                            <div className="flex flex-wrap items-end gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
                                <div>
                                    <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Tanggal *</label>
                                    <Input type="date" className="w-40" value={dateValue} max={today} onChange={(e) => changeDate(e.target.value)} />
                                </div>
                                <div>
                                    <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Shift *</label>
                                    <AntSelect className="w-32" value={shiftValue} onChange={changeShift} options={(shifts ?? []).map((s: string) => ({ value: s, label: s }))} />
                                </div>
                                <div className="min-w-[200px] flex-1">
                                    <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Cari Pekerja</label>
                                    <Input prefix={<Search size={14} className="text-[#9AA3B2]" />} allowClear value={searchCatat} onChange={(e) => setSearchCatat(e.target.value)} placeholder="Nama / kategori / jabatan" />
                                </div>
                                {canManage && (
                                    <div className="flex flex-wrap gap-2">
                                        <SecondaryButton onClick={markAllPresent} icon={<UserCheck size={14} />}>Tandai Semua Hadir</SecondaryButton>
                                        <PrimaryButton onClick={saveAll} icon={<Save size={14} />}>Simpan Semua ({activeList.length})</PrimaryButton>
                                    </div>
                                )}
                            </div>
                            <p className="text-xs text-[#5B6B82]">
                                Default jam masuk mengikuti shift: Pagi 08:00 · Siang 14:00 · Malam 20:00. Lembur hanya dihitung untuk status Hadir dan perlu disetujui sebelum masuk Payroll. Menyimpan baris yang sudah ada akan memperbarui record tanggal & shift tersebut.
                            </p>
                            <div className="overflow-x-auto">
                                <table className="w-full min-w-[980px] text-sm">
                                    <thead className="bg-[#F3F6FA] text-xs uppercase tracking-wide text-[#5B6B82]">
                                        <tr>
                                            <th className="px-3 py-2 text-left">Pekerja</th>
                                            <th className="px-2 py-2 text-left">Status</th>
                                            <th className="px-2 py-2 text-left">Masuk</th>
                                            <th className="px-2 py-2 text-left">Keluar</th>
                                            <th className="px-2 py-2 text-left">Lembur (jam)</th>
                                            <th className="px-2 py-2 text-left">Keterangan</th>
                                            <th className="px-3 py-2 text-left">Info</th>
                                            <th className="px-3 py-2 text-right">Aksi</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-[#E2E8F0]">
                                        {filteredGrid.map((emp) => {
                                            const v = gridValue(emp.key);
                                            const existing = existingForGrid[emp.key];
                                            return (
                                                <tr key={emp.key} className="hover:bg-[#F8FAFC]">
                                                    <td className="px-3 py-2">
                                                        <p className="font-medium text-[#0F172A]">{emp.name}</p>
                                                        <p className="text-xs text-[#5B6B82]">{emp.category} · {emp.employment_type} · {emp.role}</p>
                                                    </td>
                                                    <td className="px-2 py-2">
                                                        <AntSelect
                                                            className="w-28"
                                                            value={v.status}
                                                            disabled={!canManage}
                                                            onChange={(status) => patchGrid(emp.key, { status })}
                                                            options={(statuses ?? []).map((s: string) => ({ value: s, label: s }))}
                                                        />
                                                    </td>
                                                    <td className="px-2 py-2">
                                                        <Input type="time" className="w-28" disabled={!canManage || v.status !== 'Hadir'} value={v.check_in} onChange={(e) => patchGrid(emp.key, { check_in: e.target.value })} />
                                                    </td>
                                                    <td className="px-2 py-2">
                                                        <Input type="time" className="w-28" disabled={!canManage || v.status !== 'Hadir'} value={v.check_out} onChange={(e) => patchGrid(emp.key, { check_out: e.target.value })} />
                                                    </td>
                                                    <td className="px-2 py-2">
                                                        <Input type="number" min="0" max="8" step="0.5" className="w-24" disabled={!canManage || v.status !== 'Hadir'} value={v.overtime} onChange={(e) => patchGrid(emp.key, { overtime: e.target.value })} />
                                                    </td>
                                                    <td className="px-2 py-2">
                                                        <Input className="min-w-[140px]" disabled={!canManage} value={v.notes} onChange={(e) => patchGrid(emp.key, { notes: e.target.value })} placeholder="Opsional" />
                                                    </td>
                                                    <td className="px-3 py-2">{lateBadgeFor(v)}{existing && <div className="mt-1"><Badge tone="success">Tersimpan</Badge></div>}</td>
                                                    <td className="px-3 py-2 text-right">
                                                        {canManage && (
                                                            <div className="flex justify-end gap-1.5">
                                                                <Button size="small" type="primary" icon={<Save size={12} />} onClick={() => saveRow(emp)}>Simpan</Button>
                                                                {existing && (
                                                                    <Button size="small" danger icon={<Trash2 size={12} />} onClick={() => setConfirm({ url: `/absensi/${existing.id}`, label: `absensi ${emp.name}` })} />
                                                                )}
                                                            </div>
                                                        )}
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                                    {filteredGrid.length === 0 && (
                                        <EmptyState icon={Users} title="Tidak ada pekerja aktif" description="Ubah pencarian atau daftarkan pekerja di modul SDM." />
                                    )}
                            </div>
                        </div>
                    )}

                    {view === 'log_mesin' && deviceLogs && (
                        <DeviceLogsTab data={deviceLogs} />
                    )}

                    {view === 'mesin' && (
                        <DeviceMachinesTab
                            devices={devices}
                            canManage={canManage}
                            onRegister={() => {
                                deviceForm.setData({ device_type: 'api', device_id: '' });
                                deviceForm.clearErrors();
                                setRegisterOpen(true);
                            }}
                        />
                    )}

                    {view === 'users' && (
                        <DeviceUsersTab
                            deviceEmployees={deviceEmployees}
                            unlinkedDeviceUsers={unlinkedDeviceUsers}
                            unlinkedEmployeeCount={unlinkedEmployeeCount}
                            devices={devices}
                            canManage={canManage}
                        />
                    )}
            </div>

            <Modal
                show={registerOpen}
                onClose={() => setRegisterOpen(false)}
                maxWidth="xl"
                title="Daftarkan alat absensi"
                description="Hanya alat yang terdaftar yang datanya diterima server."
                footer={
                    <>
                        <SecondaryButton onClick={() => setRegisterOpen(false)}>Batal</SecondaryButton>
                        <PrimaryButton type="submit" form="device-form" loading={deviceForm.processing}>Daftarkan</PrimaryButton>
                    </>
                }
            >
                <form id="device-form" onSubmit={submitDevice} className="space-y-4 p-4 sm:p-6">
                    <FormErrors errors={deviceForm.errors} />
                    <div>
                        <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Jenis alat</label>
                        <AntSelect
                            className="w-full"
                            value={deviceForm.data.device_type}
                            onChange={(v) => deviceForm.setData('device_type', v)}
                            options={[
                                { value: 'fk', label: 'Fingerspot Revo (koneksi server)' },
                                { value: 'adms', label: 'Mesin ADMS / iClock (ZKTeco dkk.)' },
                                { value: 'api', label: 'Integrasi API (JSON + API key)' },
                            ]}
                        />
                    </div>
                    <div>
                        <label className="mb-1 block text-xs font-medium text-[#5B6B82]">ID alat *</label>
                        <Input
                            className="font-mono"
                            value={deviceForm.data.device_id}
                            onChange={(e) => deviceForm.setData('device_id', e.target.value)}
                            placeholder={deviceForm.data.device_type === 'fk' ? 'C2657C94531E0837' : deviceForm.data.device_type === 'adms' ? '66208026030016' : 'gudang-01'}
                        />
                        <p className="mt-1 text-[11px] text-[#5B6B82]">
                            {deviceForm.data.device_type === 'fk'
                                ? 'Isi "No Mesin" dari menu Informasi di mesin, bukan Serial Number.'
                                : deviceForm.data.device_type === 'adms'
                                    ? 'Isi Serial Number (SN) dari menu Info sistem di mesin.'
                                    : 'Nama bebas untuk alat ini. Hanya huruf, angka, - dan _ (maks. 64 karakter).'}
                        </p>
                    </div>
                    <div className="rounded-xl bg-[#F8FAFC] p-4">
                        <p className="text-xs font-semibold uppercase tracking-wide text-[#5B6B82]">
                            {deviceForm.data.device_type === 'api' ? 'Cara mengirim data' : 'Isi di menu komunikasi mesin'}
                        </p>
                        {deviceForm.data.device_type === 'api' ? (
                            <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
                                <dt className="text-[#5B6B82]">Endpoint</dt>
                                <dd className="break-all font-mono text-xs text-[#0F172A]">POST /api/attendance/ingest</dd>
                                <dt className="text-[#5B6B82]">Header</dt>
                                <dd className="font-mono text-xs text-[#0F172A]">x-device-key</dd>
                            </dl>
                        ) : (
                            <>
                                <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
                                    <dt className="text-[#5B6B82]">Server IP</dt>
                                    <dd className="break-all font-mono text-[#0F172A]">{typeof window !== 'undefined' ? window.location.hostname : 'server'}</dd>
                                    <dt className="text-[#5B6B82]">Port server</dt>
                                    <dd className="font-mono text-[#0F172A]">8013</dd>
                                </dl>
                                <p className="mt-2 text-xs text-[#5B6B82]">Bila mesin hanya menerima angka IP, isi alamat IP server aplikasi ini. Pastikan PIN tiap user di mesin sama dengan NIK karyawan.</p>
                            </>
                        )}
                    </div>
                </form>
            </Modal>

            <Modal
                show={registered !== null}
                onClose={() => setRegistered(null)}
                maxWidth="lg"
                title={`Alat ${registered?.device_id ?? ''} terdaftar`}
                description={registered?.kind === 'api' ? 'API key hanya ditampilkan sekali. Simpan sekarang.' : 'Selesaikan langkah berikut di mesin supaya scan masuk ke absensi.'}
                footer={<PrimaryButton onClick={() => setRegistered(null)}>Selesai</PrimaryButton>}
            >
                {registered && (
                    <div className="space-y-3 p-4 sm:p-6 text-sm">
                        {registered.kind === 'api' ? (
                            <>
                                <div className="flex items-start gap-2 rounded-xl bg-[#F8FAFC] p-3">
                                    <p className="min-w-0 flex-1 break-all font-mono text-xs text-[#0F172A]">{registered.api_key}</p>
                                    <Button
                                        size="small"
                                        onClick={() => {
                                            if (registered.api_key) navigator.clipboard?.writeText(registered.api_key).catch(() => undefined);
                                        }}
                                    >
                                        Salin
                                    </Button>
                                </div>
                                <p className="text-xs text-[#5B6B82]">POST /api/attendance/ingest - header <span className="font-mono">x-device-key</span></p>
                            </>
                        ) : (
                            <ol className="space-y-3">
                                {[
                                    `Di menu komunikasi mesin, isi Server IP ${typeof window !== 'undefined' ? window.location.hostname : ''} dan port 8013, lalu simpan.`,
                                    'Pastikan PIN tiap user di mesin sama dengan NIK karyawan di sistem.',
                                    'Lakukan satu kali scan, lalu cek baris hari ini di tabel absensi atau tab Log Absen Mesin.',
                                ].map((step, idx) => (
                                    <li key={idx} className="flex gap-3 text-[#0F172A]">
                                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#F3F6FA] text-xs font-semibold text-[#0F172A]">{idx + 1}</span>
                                        <span className="pt-0.5">{step}</span>
                                    </li>
                                ))}
                                <li className="pt-1 text-xs text-[#5B6B82]">Mesin ini tidak memakai API key.</li>
                            </ol>
                        )}
                    </div>
                )}
            </Modal>

            <Modal
                show={formOpen}
                onClose={() => { setFormOpen(false); setEditRow(null); }}
                maxWidth="xl"
                title={editRow ? `Edit absensi harian - ${editRow.employee_name}` : 'Tambah absensi harian'}
                description="Catat kehadiran satu karyawan untuk satu tanggal. Bila tanggal itu sudah tercatat, datanya diperbarui."
                footer={
                    <>
                        <SecondaryButton onClick={() => { setFormOpen(false); setEditRow(null); }}>Batal</SecondaryButton>
                        <PrimaryButton type="submit" form="attendance-form" loading={form.processing}>
                            {editRow || manualExisting ? 'Perbarui' : 'Simpan'}
                        </PrimaryButton>
                    </>
                }
            >
                <form id="attendance-form" onSubmit={submitForm} className="space-y-4 p-4 sm:p-6">
                    <FormErrors errors={form.errors} />
                    <div>
                        <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Karyawan *</label>
                        <AntSelect
                            className="w-full"
                            showSearch
                            optionFilterProp="label"
                            value={form.data.employee || undefined}
                            onChange={(v) => form.setData('employee', v ?? '')}
                            placeholder="Pilih karyawan"
                            options={personOptions}
                        />
                    </div>
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Tanggal *</label>
                            <Input type="date" max={today} value={form.data.date} onChange={(e) => form.setData('date', e.target.value)} />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Status *</label>
                            <AntSelect
                                className="w-full"
                                value={form.data.status}
                                onChange={(v) => {
                                    const base = SHIFT_DEFAULT.Pagi;
                                    form.setData({
                                        ...form.data,
                                        status: v,
                                        shift: 'Pagi',
                                        ...(v === 'Hadir'
                                            ? { check_in: form.data.check_in || base.in, check_out: form.data.check_out || base.out }
                                            : { overtime: '0' }),
                                    });
                                }}
                                options={(statuses ?? []).map((s: string) => ({ value: s, label: s }))}
                            />
                        </div>
                    </div>
                    {form.data.status === 'Hadir' && (
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                            <div>
                                <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Jam masuk *</label>
                                <Input type="time" required value={form.data.check_in} onChange={(e) => form.setData('check_in', e.target.value)} />
                            </div>
                            <div>
                                <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Jam pulang</label>
                                <Input type="time" value={form.data.check_out} onChange={(e) => form.setData('check_out', e.target.value)} />
                                <p className="mt-1 text-[11px] text-[#5B6B82]">Lebih kecil dari jam masuk = pulang lewat tengah malam.</p>
                            </div>
                            <div>
                                <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Lembur (jam)</label>
                                <Input type="number" min="0" max="12" step="0.5" value={form.data.overtime} onChange={(e) => form.setData('overtime', e.target.value)} />
                            </div>
                        </div>
                    )}
                    {manualExisting && !editRow && (
                        <p className="rounded-lg bg-[#FEF7EC] px-3 py-2 text-xs text-[#B45309]">
                            Tanggal ini sudah tercatat ({manualExisting.status}, {[manualExisting.check_in, manualExisting.check_out].filter(Boolean).join(' - ') || '-'}). Menyimpan akan memperbaruinya.
                        </p>
                    )}
                </form>
            </Modal>

            <Modal
                show={workHoursOpen}
                onClose={() => setWorkHoursOpen(false)}
                maxWidth="lg"
                title="Jam kerja standar"
                description="Dipakai untuk menghitung telat, pulang cepat, dan lewat jam pulang dari absensi harian. Karyawan dengan jam kerja khusus diatur di data karyawannya."
                footer={
                    <>
                        <SecondaryButton onClick={() => setWorkHoursOpen(false)}>Batal</SecondaryButton>
                        <PrimaryButton type="submit" form="work-hours-form" loading={workForm.processing}>Simpan</PrimaryButton>
                    </>
                }
            >
                <form id="work-hours-form" onSubmit={submitWorkHours} className="space-y-4 p-4 sm:p-6">
                    <FormErrors errors={workForm.errors} />
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Jam masuk</label>
                            <Input type="time" value={workForm.data.start} onChange={(e) => workForm.setData('start', e.target.value)} />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6B82]">Jam pulang</label>
                            <Input type="time" value={workForm.data.end} onChange={(e) => workForm.setData('end', e.target.value)} />
                        </div>
                    </div>
                    <div className="rounded-xl bg-[#F3F6FA] p-3 text-xs text-[#5B6B82]">
                        <Clock size={13} className="mr-1 inline" /> Jam standar {workHours?.work_hours ?? 8} jam/hari - lembur otomatis maks {formatNumber(workHours?.max_daily ?? 4, 1)} jam/hari dan {formatNumber(workHours?.max_weekly ?? 18, 1)} jam/minggu. Upah sejam = gaji pokok / {workHours?.overtime_div ?? 173} di modul Payroll.
                    </div>
                </form>
            </Modal>


            <ConfirmModal
                show={Boolean(confirm)}
                title="Hapus absensi ini?"
                message={confirm ? `${confirm.label} akan dihapus permanen. Tindakan tercatat di audit trail.` : ''}
                processing={busy}
                onClose={() => setConfirm(null)}
                onConfirm={() => {
                    if (!confirm) return;
                    setBusy(true);
                    router.delete(confirm.url, { preserveScroll: true, onFinish: () => { setBusy(false); setConfirm(null); } });
                }}
            />
        </AuthenticatedLayout>
    );
}
