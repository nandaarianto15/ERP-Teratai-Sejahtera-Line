import Badge, { type BadgeTone } from '@/Components/ui/Badge';
import Card from '@/Components/ui/Card';
import EmptyState from '@/Components/ui/EmptyState';
import { formatNumber } from '@/lib/format';
import { router } from '@inertiajs/react';
import { Button, Input, Select as AntSelect, Table } from 'antd';
import { RefreshCw, Search } from 'lucide-react';
import { useEffect, useState } from 'react';

type Row = Record<string, any>;

export interface DeviceLogsData {
    from: string;
    to: string;
    status: string;
    device_id: string;
    q: string;
    limit: number;
    total: number;
    loaded: number;
    summary: { accepted: number; reprocessed: number; pending: number; invalid: number };
    devices: string[];
    rows: Row[];
}

const STATUS_META: Record<string, { label: string; tone: BadgeTone; hint: string }> = {
    accepted: { label: 'Diterima', tone: 'success', hint: 'Scan langsung masuk ke absensi karyawan.' },
    reprocessed: { label: 'Diproses ulang', tone: 'info', hint: 'Saat dikirim ID belum terhubung; sudah diproses setelah HR menghubungkan ID-nya.' },
    pending: { label: 'Menunggu ID dihubungkan', tone: 'warning', hint: 'ID mesin belum terhubung ke karyawan. Hubungkan di tab Pengaturan Pengguna agar scan ini masuk absensi.' },
    invalid: { label: 'Tidak valid', tone: 'danger', hint: 'Data scan tidak terbaca (format atau waktu tidak sah).' },
};

const KIND_LABEL: Record<string, string> = { in: 'Masuk', out: 'Pulang', extra: 'Scan tambahan' };
const KIND_TONE: Record<string, BadgeTone> = { in: 'success', out: 'info', extra: 'neutral' };

export default function DeviceLogsTab({ data }: { data: DeviceLogsData }) {
    const [from, setFrom] = useState(data.from);
    const [to, setTo] = useState(data.to);
    const [status, setStatus] = useState(data.status || 'all');
    const [deviceId, setDeviceId] = useState(data.device_id || 'all');
    const [q, setQ] = useState(data.q || '');

    useEffect(() => {
        setFrom(data.from);
        setTo(data.to);
        setStatus(data.status || 'all');
        setDeviceId(data.device_id || 'all');
        setQ(data.q || '');
    }, [data.from, data.to, data.status, data.device_id, data.q]);

    useEffect(() => {
        const timer = window.setInterval(() => {
            if (document.visibilityState === 'visible') {
                router.reload();
            }
        }, 5000);

        return () => window.clearInterval(timer);
    }, []);

    const fetchLogs = (limitOverride?: number, patch: Record<string, any> = {}) => {
        const next = {
            log_from: patch.log_from ?? from,
            log_to: patch.log_to ?? to,
            log_status: (patch.log_status ?? status) === 'all' ? '' : (patch.log_status ?? status),
            log_device: (patch.log_device ?? deviceId) === 'all' ? '' : (patch.log_device ?? deviceId),
            log_q: patch.log_q ?? q,
            log_limit: limitOverride ?? data.limit,
        };
        router.get('/absensi', { view: 'log_mesin', ...next }, { preserveState: true, preserveScroll: true });
    };

    const columns: any[] = [
        { title: 'Waktu scan (WITA)', dataIndex: 'scan_label', key: 'scan_label', render: (v: string) => <span className="whitespace-nowrap font-mono text-xs text-[#0F172A]">{v.replace(' WITA', '')}</span> },
        {
            title: 'Jenis', key: 'kind',
            render: (_: any, r: Row) => (
                <div>
                    <Badge tone={KIND_TONE[r.kind] ?? 'neutral'}>{KIND_LABEL[r.kind] ?? r.kind}</Badge>
                    <p className="mt-0.5 text-[11px] text-[#5B6B82]">{Number(r.day_scans ?? 0)} scan hari itu</p>
                </div>
            ),
        },
        { title: 'ID mesin', dataIndex: 'user_id', key: 'user_id', render: (v: string, r: Row) => <div><p className="font-mono text-xs font-semibold text-[#0F172A]">{v || '-'}</p><p className="text-[11px] text-[#5B6B82]">{r.device_id}</p></div> },
        { title: 'Karyawan', key: 'employee', render: (_: any, r: Row) => r.employee_name ? <span className="font-medium text-[#0F172A]">{r.employee_name}</span> : <span className="text-xs text-[#B45309]">Belum terhubung{r.user_name ? ` (${r.user_name})` : ''}</span> },
        {
            title: 'Status', key: 'status',
            render: (_: any, r: Row) => {
                const meta = STATUS_META[r.status] ?? { label: r.status, tone: 'neutral' as BadgeTone, hint: '' };
                return <span title={meta.hint}><Badge tone={meta.tone}>{meta.label}</Badge></span>;
            },
        },
        { title: 'Diterima server', dataIndex: 'received_label', key: 'received_label', render: (v: string) => <span className="whitespace-nowrap text-xs text-[#5B6B82]">{v}</span> },
    ];

    return (
        <div className="space-y-4 p-4">
            <div>
                <h3 className="text-sm font-semibold text-[#0F172A]">Log scan mesin</h3>
                <p className="text-xs text-[#5B6B82]">
                    Setiap scan yang dikirim mesin ke server beserta statusnya. Scan pertama = masuk, scan terakhir (minimal 30 menit setelah masuk) = pulang, sisanya scan tambahan. Layar diperbarui tiap 5 detik.
                </p>
            </div>

            <div className="flex flex-wrap items-end gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                <div>
                    <label className="mb-1 block text-[11px] font-medium text-[#5B6B82]">Dari</label>
                    <Input type="date" className="w-40" value={from} onChange={(e) => { setFrom(e.target.value); fetchLogs(undefined, { log_from: e.target.value }); }} />
                </div>
                <div>
                    <label className="mb-1 block text-[11px] font-medium text-[#5B6B82]">Sampai</label>
                    <Input type="date" className="w-40" value={to} onChange={(e) => { setTo(e.target.value); fetchLogs(undefined, { log_to: e.target.value }); }} />
                </div>
                <div>
                    <label className="mb-1 block text-[11px] font-medium text-[#5B6B82]">Status</label>
                    <AntSelect
                        className="w-48"
                        value={status}
                        onChange={(v) => { setStatus(v); fetchLogs(undefined, { log_status: v }); }}
                        options={[
                            { value: 'all', label: 'Semua' },
                            { value: 'accepted', label: 'Diterima' },
                            { value: 'reprocessed', label: 'Diproses ulang' },
                            { value: 'pending', label: 'Menunggu ID dihubungkan' },
                            { value: 'invalid', label: 'Tidak valid' },
                        ]}
                    />
                </div>
                <div>
                    <label className="mb-1 block text-[11px] font-medium text-[#5B6B82]">Mesin</label>
                    <AntSelect
                        className="w-48"
                        value={deviceId}
                        onChange={(v) => { setDeviceId(v); fetchLogs(undefined, { log_device: v }); }}
                        options={[{ value: 'all', label: 'Semua' }, ...(data.devices ?? []).map((d) => ({ value: d, label: d }))]}
                    />
                </div>
                <div className="min-w-[200px] flex-1">
                    <label className="mb-1 block text-[11px] font-medium text-[#5B6B82]">Cari</label>
                    <Input
                        prefix={<Search size={14} className="text-[#9AA3B2]" />}
                        allowClear
                        value={q}
                        onChange={(e) => setQ(e.target.value)}
                        onPressEnter={() => fetchLogs()}
                        placeholder="Cari ID mesin atau nama karyawan"
                    />
                </div>
                <Button icon={<RefreshCw size={14} />} onClick={() => fetchLogs()}>Muat ulang</Button>
            </div>

            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <div className="rounded-xl border border-[#E2E8F0] bg-white p-3">
                    <p className="text-[11px] font-medium uppercase tracking-wide text-[#5B6B82]">Diterima</p>
                    <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-[#15803D]">{formatNumber(data.summary.accepted)}</p>
                    <p className="mt-0.5 text-[11px] text-[#5B6B82]">Langsung masuk absensi</p>
                </div>
                <div className="rounded-xl border border-[#E2E8F0] bg-white p-3">
                    <p className="text-[11px] font-medium uppercase tracking-wide text-[#5B6B82]">Diproses ulang</p>
                    <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-[#0B223D]">{formatNumber(data.summary.reprocessed)}</p>
                    <p className="mt-0.5 text-[11px] text-[#5B6B82]">Setelah ID dihubungkan</p>
                </div>
                <div className="rounded-xl border border-[#E2E8F0] bg-white p-3">
                    <p className="text-[11px] font-medium uppercase tracking-wide text-[#5B6B82]">Menunggu ID dihubungkan</p>
                    <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-[#B45309]">{formatNumber(data.summary.pending)}</p>
                    <p className="mt-0.5 text-[11px] text-[#5B6B82]">Hubungkan di tab Pengaturan Pengguna</p>
                </div>
                <div className="rounded-xl border border-[#E2E8F0] bg-white p-3">
                    <p className="text-[11px] font-medium uppercase tracking-wide text-[#5B6B82]">Tidak valid</p>
                    <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-[#1D4E9E]">{formatNumber(data.summary.invalid)}</p>
                    <p className="mt-0.5 text-[11px] text-[#5B6B82]">Format/waktu tidak sah</p>
                </div>
            </div>

            <Card title="Daftar scan dari mesin absensi" description={`Total ${formatNumber(data.total)} log pada rentang ini`} noPadding>
                {data.rows.length === 0 ? (
                    <EmptyState icon={RefreshCw} title="Tidak ada log pada rentang ini" description="Ubah tanggal atau filter. Scan baru muncul beberapa detik setelah dilakukan di mesin." />
                ) : (
                    <div className="overflow-x-auto">
                        <Table
                            columns={columns}
                            dataSource={data.rows}
                            rowKey="id"
                            size="small"
                            pagination={false}
                            scroll={{ x: 1040 }}
                        />
                    </div>
                )}
                {data.loaded < data.total && (
                    <div className="border-t border-[#E2E8F0] p-3 text-center">
                        <Button onClick={() => fetchLogs(Math.min(1000, data.limit + 100))}>
                            Muat lebih banyak ({data.loaded} dari {data.total})
                        </Button>
                    </div>
                )}
            </Card>
        </div>
    );
}
