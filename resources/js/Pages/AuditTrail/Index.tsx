import Badge from '@/Components/ui/Badge';
import PageHeader from '@/Components/ui/PageHeader';
import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { formatDateTime } from '@/lib/format';
import { type PageProps } from '@/types';
import { Head, Link, router } from '@inertiajs/react';
import { Table, Button, Input, Select, Row, Col, Drawer } from 'antd';
import { ArrowRight, History, Search } from 'lucide-react';
import { useMemo, useState } from 'react';

/** Nilai audit bisa berupa array/objek (cast model) atau string JSON. */
function asRecord(value: unknown): Record<string, any> | null {
    if (value === null || value === undefined || value === '') return null;
    if (typeof value === 'string') {
        try {
            const parsed = JSON.parse(value);
            return parsed && typeof parsed === 'object' ? parsed : null;
        } catch {
            return null;
        }
    }
    return typeof value === 'object' ? (value as Record<string, any>) : null;
}

function display(value: unknown): string {
    if (value === null || value === undefined) return '-';
    if (typeof value === 'object') return JSON.stringify(value, null, 2);
    if (typeof value === 'boolean') return value ? 'true' : 'false';
    return String(value);
}

const ACTION_TONES: Record<string, 'success' | 'info' | 'warning' | 'danger' | 'neutral'> = {
    created: 'success',
    updated: 'info',
    deleted: 'danger',
    voided: 'danger',
    verified: 'success',
    approved: 'success',
    rejected: 'danger',
    batch_export: 'warning',
    account_change_approved: 'success',
    account_change_rejected: 'danger',
    account_change_requested: 'info',
    role_change_approved: 'success',
    role_change_rejected: 'danger',
    role_change_requested: 'info',
};

const TABS: Array<{ key: string; label: string }> = [
    { key: 'trail', label: 'Jejak Audit' },
    { key: 'login', label: 'Riwayat Login' },
    { key: 'accounts', label: 'Perubahan Akun' },
    { key: 'approvals', label: 'Riwayat Persetujuan' },
    { key: 'batch', label: 'Riwayat Batch Export' },
];

const STATUS_TONES: Record<string, 'success' | 'warning' | 'danger' | 'neutral'> = {
    approved: 'success',
    pending: 'warning',
    rejected: 'danger',
    Diajukan: 'warning',
    Disetujui: 'success',
    Ditolak: 'danger',
    login: 'success',
    logout: 'neutral',
    login_failed: 'danger',
};

type Paged = {
    data: Array<Record<string, any>>;
    from: number | null;
    to: number | null;
    total: number;
    current_page: number;
    last_page: number;
    prev_page_url: string | null;
    next_page_url: string | null;
};

function Pager({ page, baseUrl }: { page: Paged | null; baseUrl: string }) {
    if (!page || page.last_page <= 1) return null;
    return (
        <div className="mt-4 flex items-center justify-between text-sm text-[#5B6474]">
            <span>{page.from}–{page.to} dari {page.total} data</span>
            <div className="flex gap-2">
                <Button
                    disabled={!page.prev_page_url}
                    onClick={() => page.prev_page_url && router.get(page.prev_page_url, {}, { preserveState: true })}
                >
                    ← Sebelumnya
                </Button>
                <span className="px-2 py-1.5">{page.current_page} / {page.last_page}</span>
                <Button
                    disabled={!page.next_page_url}
                    onClick={() => page.next_page_url && router.get(page.next_page_url, {}, { preserveState: true })}
                >
                    Berikutnya →
                </Button>
            </div>
        </div>
    );
}

export default function AuditTrailIndex({
    tab = 'trail',
    logs,
    filters,
    users,
    actions,
    entities,
    loginHistories,
    approvalHistories,
    batchExports,
    accountChanges,
    counts,
}: PageProps<{
    tab: string;
    logs: Paged | null;
    filters: Record<string, any>;
    users: Array<{ id: number; name: string }>;
    actions: string[];
    entities: string[];
    loginHistories: Paged | null;
    approvalHistories: Paged | null;
    batchExports: Paged | null;
    accountChanges: Paged | null;
    counts: Record<string, number>;
}>) {
    const [search, setSearch] = useState(filters.search ?? '');
    const [userId, setUserId] = useState(filters.user_id ?? '');
    const [action, setAction] = useState(filters.action ?? '');
    const [entity, setEntity] = useState(filters.entity ?? '');
    const [from, setFrom] = useState(filters.from ?? '');
    const [to, setTo] = useState(filters.to ?? '');
    const [detail, setDetail] = useState<Record<string, any> | null>(null);

    const apply = () => {
        router.get('/audit', {
            tab: 'trail',
            user_id: userId || undefined,
            action: action || undefined,
            entity: entity || undefined,
            from: from || undefined,
            to: to || undefined,
            search: search || undefined,
        }, { preserveState: true });
    };

    const changes = useMemo(() => {
        if (!detail) return [];
        const before = asRecord(detail.before);
        const after = asRecord(detail.after);
        if (!before && !after) return [];
        const keys = Array.from(new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})])).sort();
        return keys
            .map((key) => ({
                key,
                before: before ? before[key] : undefined,
                after: after ? after[key] : undefined,
                changed: display(before ? before[key] : undefined) !== display(after ? after[key] : undefined),
            }))
            .filter((row) => row.changed);
    }, [detail]);

    const columns = [
        {
            title: 'Waktu', dataIndex: 'timestamp', key: 'timestamp',
            render: (v: string) => <span className="whitespace-nowrap text-xs text-[#5B6474]">{formatDateTime(v)}</span>,
        },
        {
            title: 'Pengguna', dataIndex: 'user_name', key: 'user_name',
            render: (v: string) => <span className="font-medium text-[#111827]">{v}</span>,
        },
        {
            title: 'Aksi', dataIndex: 'action', key: 'action',
            render: (v: string) => <Badge tone={ACTION_TONES[v] ?? 'info'}>{v}</Badge>,
        },
        {
            title: 'Entity', key: 'entity',
            render: (_: any, r: any) => <span className="text-[#5B6474]">{r.entity_type}#{r.entity_id}</span>,
        },
        {
            title: 'Ringkasan', dataIndex: 'change_summary', key: 'change_summary',
            render: (v: string) => <span className="max-w-72 text-[#111827]">{v ?? '-'}</span>,
        },
        {
            title: 'Alasan', dataIndex: 'reason', key: 'reason',
            render: (v: string) => <span className="max-w-48 text-xs italic text-[#5B6474]">{v ?? '-'}</span>,
        },
        {
            title: 'IP', dataIndex: 'ip_address', key: 'ip_address',
            render: (v: string) => <span className="text-xs text-[#5B6474]">{v}</span>,
        },
        {
            title: '', key: 'detail', align: 'right' as const,
            render: (_: any, r: any) => (
                <button
                    type="button"
                    onClick={(event) => { event.stopPropagation(); setDetail(r); }}
                    className="whitespace-nowrap inline-flex items-center rounded-md border border-[#E3E8F0] bg-white px-2.5 py-1 text-xs font-semibold text-[#111827] transition-colors hover:border-[#BA0C2F]/50 hover:bg-[#FBEAEE] hover:text-[#BA0C2F]"
                >
                    Detail →
                </button>
            ),
        },
    ];

    return (
        <AuthenticatedLayout>
            <Head title="Audit & Akun" />

            <PageHeader
                eyebrow="Jejak Audit, Keamanan & Kepatuhan"
                title="Audit & Akun"
                description="Riwayat perubahan data penting, login, persetujuan, batch export Developer, dan pengajuan perubahan akun."
                metrics={[
                    { label: 'Jejak Audit', value: counts?.trail ?? 0, tone: 'primary', sub: 'perubahan data' },
                    { label: 'Riwayat Login', value: counts?.login ?? 0, sub: 'masuk/keluar' },
                    { label: 'Persetujuan', value: counts?.approvals ?? 0, sub: 'keputusan' },
                    { label: 'Batch Export', value: counts?.batch ?? 0, sub: 'khusus Developer' },
                ]}
            />

            <div className="mb-4 flex flex-wrap gap-2">
                {TABS.map((t) => (
                    <Link
                        key={t.key}
                        href={`/audit?tab=${t.key}`}
                        className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                            tab === t.key
                                ? 'border-[#BA0C2F] bg-[#FBEAEE] text-[#BA0C2F]'
                                : 'border-[#E3E8F0] bg-white text-[#5B6474] hover:border-[#111827]/20'
                        }`}
                    >
                        {t.label}
                    </Link>
                ))}
            </div>

            {tab === 'trail' && logs && (
                <>
                    <div className="rounded-2xl border border-[#E3E8F0] bg-white shadow-[0_1px_2px_rgba(17,24,39,0.04)]">
                        <div className="border-b border-[#E3E8F0] p-4">
                            <Row gutter={[16, 12]} align="bottom">
                                <Col flex="auto" style={{ minWidth: 200 }}>
                                    <label className="text-xs font-medium text-[#5B6474]">Cari ringkasan</label>
                                    <div className="relative mt-1">
                                        <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[#5B6474]" />
                                        <Input
                                            value={search}
                                            onChange={(e) => setSearch(e.target.value)}
                                            onPressEnter={apply}
                                            placeholder="mis. Kapal, Invoice…"
                                        />
                                    </div>
                                </Col>
                                <Col>
                                    <label className="text-xs font-medium text-[#5B6474]">Pengguna</label>
                                    <Select
                                        value={userId}
                                        onChange={setUserId}
                                        style={{ width: 150 }}
                                        options={[{ value: '', label: 'Semua' }, ...users.map((u) => ({ value: u.id, label: u.name }))]}
                                    />
                                </Col>
                                <Col>
                                    <label className="text-xs font-medium text-[#5B6474]">Aksi</label>
                                    <Select
                                        value={action}
                                        onChange={setAction}
                                        style={{ width: 170 }}
                                        options={[{ value: '', label: 'Semua' }, ...actions.map((a) => ({ value: a, label: a }))]}
                                    />
                                </Col>
                                <Col>
                                    <label className="text-xs font-medium text-[#5B6474]">Entity</label>
                                    <Select
                                        value={entity}
                                        onChange={setEntity}
                                        style={{ width: 150 }}
                                        options={[{ value: '', label: 'Semua' }, ...entities.map((e) => ({ value: e, label: e }))]}
                                    />
                                </Col>
                                <Col>
                                    <label className="text-xs font-medium text-[#5B6474]">Dari</label>
                                    <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="mt-1 block rounded-md border-[#E3E8F0] text-sm shadow-sm focus:border-[#BA0C2F] focus:ring-[#BA0C2F]" />
                                </Col>
                                <Col>
                                    <label className="text-xs font-medium text-[#5B6474]">Sampai</label>
                                    <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="mt-1 block rounded-md border-[#E3E8F0] text-sm shadow-sm focus:border-[#BA0C2F] focus:ring-[#BA0C2F]" />
                                </Col>
                                <Col>
                                    <Button type="primary" onClick={apply}>Terapkan</Button>
                                </Col>
                            </Row>
                        </div>
                        <div className="overflow-x-auto">
                            <Table
                                columns={columns}
                                dataSource={logs.data}
                                rowKey="id"
                                pagination={false}
                                size="small"
                                scroll={{ x: 900 }}
                                locale={{ emptyText: 'Tidak ada log cocok dengan filter.' }}
                                onRow={(record) => ({ onClick: () => setDetail(record), style: { cursor: 'pointer' } })}
                            />
                        </div>
                    </div>
                    <Pager page={logs} baseUrl="/audit?tab=trail" />
                </>
            )}

            {tab === 'login' && loginHistories && (
                <>
                    <div className="overflow-x-auto rounded-2xl border border-[#E3E8F0] bg-white">
                        <Table
                            rowKey="id"
                            size="small"
                            pagination={false}
                            dataSource={loginHistories.data}
                            locale={{ emptyText: 'Belum ada riwayat login.' }}
                            columns={[
                                { title: 'Waktu', dataIndex: 'created_at', key: 'created_at', render: (v: string) => <span className="whitespace-nowrap text-xs text-[#5B6474]">{formatDateTime(v)}</span> },
                                { title: 'Pengguna', dataIndex: 'user_name', key: 'user_name', render: (v: string) => <span className="font-medium text-[#111827]">{v}</span> },
                                { title: 'Email', dataIndex: 'email', key: 'email', render: (v: string) => <span className="text-[#5B6474]">{v ?? '-'}</span> },
                                { title: 'Peristiwa', dataIndex: 'event', key: 'event', render: (v: string) => <Badge tone={STATUS_TONES[v] ?? 'info'}>{v}</Badge> },
                                { title: 'IP', dataIndex: 'ip_address', key: 'ip_address', render: (v: string) => <span className="font-mono text-xs text-[#5B6474]">{v ?? '-'}</span> },
                                { title: 'Perangkat', dataIndex: 'user_agent', key: 'user_agent', render: (v: string) => <span className="block max-w-72 truncate text-xs text-[#5B6474]" title={v ?? ''}>{v ?? '-'}</span> },
                            ]}
                        />
                    </div>
                    <Pager page={loginHistories} baseUrl="/audit?tab=login" />
                </>
            )}

            {tab === 'approvals' && approvalHistories && (
                <>
                    <div className="overflow-x-auto rounded-2xl border border-[#E3E8F0] bg-white">
                        <Table
                            rowKey="id"
                            size="small"
                            pagination={false}
                            dataSource={approvalHistories.data}
                            locale={{ emptyText: 'Belum ada riwayat persetujuan.' }}
                            columns={[
                                { title: 'Waktu', dataIndex: 'decision_timestamp', key: 'decision_timestamp', render: (v: string) => <span className="whitespace-nowrap text-xs text-[#5B6474]">{v ? formatDateTime(v) : '-'}</span> },
                                { title: 'Tipe', dataIndex: 'type', key: 'type', render: (v: string) => <Badge tone="info">{v}</Badge> },
                                { title: 'Data Terkait', dataIndex: 'reference', key: 'reference', render: (v: string, r: any) => <Link href={r.link ?? '#'} className="font-medium text-[#111827] hover:text-[#BA0C2F]">{v}</Link> },
                                { title: 'Lingkup', dataIndex: 'scope', key: 'scope', render: (v: string) => <span className="text-xs text-[#5B6474]">{v}</span> },
                                { title: 'Keputusan', dataIndex: 'status', key: 'status', render: (v: string) => <Badge tone={STATUS_TONES[v] ?? 'neutral'}>{v}</Badge> },
                                { title: 'Pemberi Keputusan', dataIndex: 'approver', key: 'approver', render: (v: string) => <span className="font-medium text-[#111827]">{v ?? '-'}</span> },
                                { title: 'Catatan', dataIndex: 'comments', key: 'comments', render: (v: string) => <span className="block max-w-72 text-xs text-[#5B6474]">{v ?? '-'}</span> },
                            ]}
                        />
                    </div>
                    <Pager page={approvalHistories} baseUrl="/audit?tab=approvals" />
                </>
            )}

            {tab === 'batch' && batchExports && (
                <>
                    <div className="mb-3 rounded-xl border border-[#E3E8F0] bg-[#F8FAFC] px-4 py-3 text-xs text-[#5B6474]">
                        Batch export/download hanya dapat dilakukan oleh akun Developer. Setiap aktivitas tercatat di sini dan pada jejak audit Developer.
                    </div>
                    <div className="overflow-x-auto rounded-2xl border border-[#E3E8F0] bg-white">
                        <Table
                            rowKey="id"
                            size="small"
                            pagination={false}
                            dataSource={batchExports.data}
                            locale={{ emptyText: 'Belum ada aktivitas batch export.' }}
                            columns={[
                                { title: 'Waktu', dataIndex: 'created_at', key: 'created_at', render: (v: string) => <span className="whitespace-nowrap text-xs text-[#5B6474]">{formatDateTime(v)}</span> },
                                { title: 'Developer', dataIndex: 'user_name', key: 'user_name', render: (v: string) => <span className="font-medium text-[#111827]">{v}</span> },
                                { title: 'Jenis', dataIndex: 'type', key: 'type', render: (v: string) => <Badge tone="warning">{v}</Badge> },
                                { title: 'Format', dataIndex: 'format', key: 'format', render: (v: string) => <span className="font-mono text-xs uppercase">{v}</span> },
                                { title: 'Jumlah Item', dataIndex: 'item_count', key: 'item_count', render: (v: number) => <span className="tabular-nums">{v}</span> },
                                { title: 'Nama Berkas', dataIndex: 'file_name', key: 'file_name', render: (v: string) => <span className="font-mono text-xs text-[#5B6474]">{v ?? '-'}</span> },
                                { title: 'Parameter', dataIndex: 'params', key: 'params', render: (v: any) => <span className="block max-w-72 truncate font-mono text-[11px] text-[#5B6474]" title={JSON.stringify(v)}>{JSON.stringify(v)}</span> },
                            ]}
                        />
                    </div>
                    <Pager page={batchExports} baseUrl="/audit?tab=batch" />
                </>
            )}

            {tab === 'accounts' && accountChanges && (
                <>
                    <div className="overflow-x-auto rounded-2xl border border-[#E3E8F0] bg-white">
                        <Table
                            rowKey="id"
                            size="small"
                            pagination={false}
                            dataSource={accountChanges.data}
                            locale={{ emptyText: 'Belum ada pengajuan perubahan akun.' }}
                            columns={[
                                { title: 'Diajukan', dataIndex: 'created_at', key: 'created_at', render: (v: string) => <span className="whitespace-nowrap text-xs text-[#5B6474]">{formatDateTime(v)}</span> },
                                { title: 'Akun', key: 'user', render: (_: any, r: any) => <div><p className="font-medium text-[#111827]">{r.user_name}</p><p className="text-xs text-[#5B6474]">{r.user_email}</p></div> },
                                { title: 'Perubahan', key: 'change', render: (_: any, r: any) => <span className="text-sm text-[#111827]"><Badge tone="info">{r.type_label}</Badge> {r.old_value ?? '-'} → {r.new_value ?? '-'}</span> },
                                { title: 'Alasan', dataIndex: 'reason', key: 'reason', render: (v: string) => <span className="block max-w-64 text-xs text-[#5B6474]">{v}</span> },
                                { title: 'Status', dataIndex: 'status', key: 'status', render: (v: string) => <Badge tone={STATUS_TONES[v] ?? 'neutral'}>{v}</Badge> },
                                { title: 'Diajukan Oleh', dataIndex: 'requested_by', key: 'requested_by', render: (v: string) => <span className="text-xs">{v ?? '-'}</span> },
                                { title: 'Ditinjau Oleh', dataIndex: 'reviewed_by', key: 'reviewed_by', render: (v: string, r: any) => <span className="text-xs">{v ?? '-'}{r.reviewed_at ? ` · ${formatDateTime(r.reviewed_at)}` : ''}</span> },
                            ]}
                        />
                    </div>
                    <Pager page={accountChanges} baseUrl="/audit?tab=accounts" />
                </>
            )}

            <Drawer
                open={detail !== null}
                onClose={() => setDetail(null)}
                width="min(720px, 100vw)"
                title={
                    <div className="flex items-center gap-2">
                        <History size={16} className="text-[#BA0C2F]" />
                        <span className="text-[15px] font-semibold text-[#111827]">Detail Perubahan</span>
                    </div>
                }
            >
                {detail && (
                    <div className="space-y-5">
                        <div className="rounded-xl border border-[#E3E8F0] bg-[#F5F7FA] p-4">
                            <div className="flex flex-wrap items-center gap-2">
                                <Badge tone={ACTION_TONES[detail.action] ?? 'info'}>{detail.action}</Badge>
                                <span className="font-mono text-xs text-[#5B6474]">{detail.entity_type}#{detail.entity_id}</span>
                                <span className="ms-auto font-mono text-xs text-[#5B6474]">{formatDateTime(detail.timestamp)}</span>
                            </div>
                            <p className="mt-2 text-sm font-medium text-[#111827]">{detail.change_summary ?? '-'}</p>
                            <div className="mt-2 grid grid-cols-1 gap-1.5 text-xs text-[#5B6474] sm:grid-cols-2">
                                <span>Pengguna: <span className="font-medium text-[#111827]">{detail.user_name}</span></span>
                                <span>IP: <span className="font-mono text-[#111827]">{detail.ip_address ?? '-'}</span></span>
                                <span className="sm:col-span-2">Alasan: <span className="italic">{detail.reason ?? '-'}</span></span>
                            </div>
                        </div>

                        {changes.length === 0 ? (
                            <div className="rounded-xl border border-dashed border-[#E3E8F0] bg-white p-6 text-center text-sm text-[#5B6474]">
                                Log ini tidak menyimpan rincian kolom sebelum–sesudah.
                            </div>
                        ) : (
                            <div className="overflow-hidden rounded-xl border border-[#E3E8F0]">
                                <table className="w-full text-left text-sm">
                                    <thead>
                                        <tr className="border-b border-[#E3E8F0] bg-[#F5F7FA] text-[10px] uppercase tracking-[0.12em] text-[#5B6474]">
                                            <th className="px-3 py-2 font-medium">Kolom</th>
                                            <th className="px-3 py-2 font-medium">Sebelum</th>
                                            <th className="w-6 px-1 py-2" />
                                            <th className="px-3 py-2 font-medium">Sesudah</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-[#E3E8F0]">
                                        {changes.map((row) => (
                                            <tr key={row.key} className="align-top">
                                                <td className="px-3 py-2 font-mono text-[11px] text-[#111827]">{row.key}</td>
                                                <td className="px-3 py-2">
                                                    <pre className="max-h-32 overflow-auto whitespace-pre-wrap break-words font-mono text-[11px] text-[#BA0C2F]">{display(row.before)}</pre>
                                                </td>
                                                <td className="px-1 py-2 text-[#5B6474]"><ArrowRight size={12} /></td>
                                                <td className="px-3 py-2">
                                                    <pre className="max-h-32 overflow-auto whitespace-pre-wrap break-words font-mono text-[11px] text-[#15803D]">{display(row.after)}</pre>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>
                )}
            </Drawer>
        </AuthenticatedLayout>
    );
}
