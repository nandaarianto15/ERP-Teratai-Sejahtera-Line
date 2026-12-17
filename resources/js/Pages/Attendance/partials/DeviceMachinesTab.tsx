import Badge from '@/Components/ui/Badge';
import Card from '@/Components/ui/Card';
import EmptyState from '@/Components/ui/EmptyState';
import PrimaryButton from '@/Components/PrimaryButton';
import SecondaryButton from '@/Components/SecondaryButton';
import { formatNumber } from '@/lib/format';
import { router } from '@inertiajs/react';
import { Button, Input, Select as AntSelect, Table } from 'antd';
import { Cpu, Play, RefreshCw, RotateCcw, Settings2, Terminal, Wifi, WifiOff, Users } from 'lucide-react';
import { useState } from 'react';

type Row = Record<string, any>;

const SETTING_LABELS: Record<string, [string, string]> = {
    Volume: ['Volume suara', '0 = senyap'],
    Sleep_Time: ['Waktu tidur (menit)', '0 = tidak pernah tidur'],
    Screensavers_Time: ['Screensaver (detik)', 'Layar redup setelah tidak dipakai'],
    Reverify_Time: ['Jeda scan ulang (menit)', 'Scan orang yang sama dalam jeda ini diabaikan mesin'],
    Receive_Interval: ['Jeda tanya server (detik)', 'Seberapa sering mesin menghubungi server'],
    Allow_LateTime: ['Toleransi telat (menit)', ''],
    Allow_EarlyTime: ['Toleransi awal (menit)', ''],
    Glog_Warning: ['Peringatan log hampir penuh', '0 = mati'],
    Managers: ['Jumlah admin maksimal', ''],
    OpenDoor_Delay: ['Jeda buka pintu (detik)', 'Untuk kunci pintu yang tersambung'],
    Wiegand_Input: ['Wiegand masuk', 'Antarmuka pembaca kartu eksternal'],
    Wiegand_Output: ['Wiegand keluar', ''],
    Wiegand_Type: ['Tipe Wiegand', ''],
};

const COMMAND_STATUS_TONE: Record<string, 'success' | 'info' | 'warning' | 'danger' | 'neutral'> = {
    queued: 'warning',
    sent: 'info',
    done: 'success',
    failed: 'danger',
};

const COMMAND_STATUS_LABEL: Record<string, string> = {
    queued: 'Dalam antrean',
    sent: 'Terkirim ke mesin',
    done: 'Selesai',
    failed: 'Gagal',
};

function actionUrl(id: number, action: string) {
    return `/absensi/devices/${id}/${action}`;
}

export default function DeviceMachinesTab({
    devices,
    canManage,
    onRegister,
}: {
    devices: Row[];
    canManage: boolean;
    onRegister: () => void;
}) {
    const [consoleOpen, setConsoleOpen] = useState<Record<number, boolean>>({});
    const [codes, setCodes] = useState<Record<number, string>>({});
    const [params, setParams] = useState<Record<number, string>>({});
    const [ranges, setRanges] = useState<Record<number, { from: string; to: string }>>({});
    const today = new Date().toISOString().slice(0, 10);

    if (devices.length === 0) {
        return (
            <div className="p-4">
                <EmptyState
                    icon={Cpu}
                    title="Belum ada alat terdaftar"
                    description='Daftarkan mesin lewat tombol "Daftarkan alat" di atas halaman agar scan dapat masuk ke absensi.'
                />
                {canManage && (
                    <div className="mt-3 text-center">
                        <PrimaryButton onClick={onRegister}>Daftarkan alat</PrimaryButton>
                    </div>
                )}
            </div>
        );
    }

    const postAction = (device: Row, action: string, extra: Record<string, any> = {}) => {
        router.post(actionUrl(device.id, action), extra, { preserveScroll: true });
    };

    return (
        <div className="space-y-4 p-4">
            {devices.map((d) => {
                const stats = d.stats ?? {};
                const hourly: number[] = d.hourly ?? Array(24).fill(0);
                const maxHour = Math.max(1, ...hourly);
                const daily: Row[] = d.daily ?? [];
                const maxDay = Math.max(1, ...daily.map((x) => Number(x.count ?? 0)));
                const range = ranges[d.id] ?? { from: today, to: today };

                return (
                    <div key={d.id} id={`device-${d.id}`} className="space-y-4 rounded-xl border border-[#E3E8F0] p-4">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                            <div>
                                <div className="flex flex-wrap items-center gap-2">
                                    <p className="font-mono text-base font-semibold text-[#111827]">{d.device_id}</p>
                                    <Badge tone="neutral">{d.protocol?.toUpperCase()}</Badge>
                                    {d.online ? (
                                        <Badge tone="success"><Wifi size={11} /> Online</Badge>
                                    ) : (
                                        <Badge tone="neutral"><WifiOff size={11} /> Offline</Badge>
                                    )}
                                </div>
                                <p className="mt-1 text-xs text-[#5B6474]">{d.firmware || 'Info mesin belum diterima'} - {d.kind_label}</p>
                                <p className="mt-0.5 text-xs text-[#5B6474]">
                                    {d.last_seen ? `Terakhir menghubungi server ${d.last_seen_label}` : 'Mesin belum pernah menghubungi server.'}
                                </p>
                            </div>
                            {canManage && (
                                <div className="flex flex-wrap gap-2">
                                    <SecondaryButton onClick={() => postAction(d, 'action', { action: 'status' })} icon={<RefreshCw size={13} />}>Cek status</SecondaryButton>
                                    <SecondaryButton onClick={() => postAction(d, 'action', { action: 'sync_time' })} icon={<Settings2 size={13} />}>Sinkron jam</SecondaryButton>
                                    <SecondaryButton onClick={() => postAction(d, 'action', { action: 'pull_users' })} icon={<Users size={13} />}>Muat user</SecondaryButton>
                                    <SecondaryButton
                                        onClick={() => {
                                            if (window.confirm('Restart mesin absensi? Mesin tidak dapat dipakai scan sekitar 1 menit.')) {
                                                postAction(d, 'action', { action: 'restart' });
                                            }
                                        }}
                                        icon={<RotateCcw size={13} />}
                                    >
                                        Restart
                                    </SecondaryButton>
                                </div>
                            )}
                        </div>

                        <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                            {[
                                { label: 'User', value: formatNumber(stats.user_count ?? 0), max: formatNumber(stats.user_max ?? 2000) },
                                { label: 'Sidik jari', value: formatNumber(stats.fp_count ?? 0), max: formatNumber(stats.fp_max ?? 10000) },
                                { label: 'Wajah', value: formatNumber(stats.face_count ?? 0), max: formatNumber(stats.face_max ?? 1000) },
                                { label: 'Telapak', value: formatNumber(stats.pv_count ?? 0), max: formatNumber(stats.pv_max ?? 1000) },
                                { label: 'Kartu', value: formatNumber(stats.idcard_count ?? 0), max: formatNumber(stats.idcard_max ?? 2000) },
                                { label: 'Log', value: formatNumber(stats.all_log_count ?? 0), max: formatNumber(stats.total_log_max ?? 200000) },
                            ].map((s) => (
                                <div key={s.label} className="rounded-lg border border-[#E3E8F0] bg-[#F8FAFC] px-3 py-2">
                                    <p className="text-[11px] text-[#5B6474]">{s.label}</p>
                                    <p className="font-mono text-base font-semibold tabular-nums text-[#111827]">{s.value}</p>
                                    <p className="text-[10px] text-[#9AA3B2]">maks {s.max}</p>
                                </div>
                            ))}
                        </div>

                        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                            <Card title="Scan per jam hari ini" description={`Total ${formatNumber(d.today_scans ?? 0)} scan hari ini.`}>
                                <div className="flex h-40 items-end gap-1">
                                    {hourly.map((v, i) => (
                                        <div key={i} className="flex h-full flex-1 flex-col items-center justify-end gap-1" title={`${String(i).padStart(2, '0')}:00 - ${v} scan`}>
                                            <span className="text-[9px] text-[#5B6474]">{v > 0 ? v : ''}</span>
                                            <div className="w-full rounded-t bg-[#00205B]/80" style={{ height: `${Math.max(2, Math.round((v / maxHour) * 100))}%` }} />
                                            {i % 3 === 0 && <span className="text-[9px] text-[#5B6474]">{String(i).padStart(2, '0')}</span>}
                                        </div>
                                    ))}
                                </div>
                            </Card>

                            <Card title="Scan per hari" description="14 hari terakhir.">
                                <div className="flex h-40 items-end gap-1">
                                    {daily.map((x) => (
                                        <div key={x.date} className="flex h-full flex-1 flex-col items-center justify-end gap-1" title={`${x.date} - ${x.count} scan`}>
                                            <span className="text-[9px] text-[#5B6474]">{Number(x.count) > 0 ? x.count : ''}</span>
                                            <div className="w-full rounded-t bg-[#2F8F68]" style={{ height: `${Math.max(2, Math.round((Number(x.count ?? 0) / maxDay) * 100))}%` }} />
                                            <span className="text-[9px] text-[#5B6474]">{String(x.label).slice(0, 2)}</span>
                                        </div>
                                    ))}
                                </div>
                            </Card>
                        </div>

                        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                            <Card title="Kualitas koneksi" description="Dihitung dari aktivitas mesin menghubungi server.">
                                <dl className="grid grid-cols-2 gap-3 text-sm">
                                    <div><dt className="text-xs text-[#5B6474]">Status</dt><dd className="font-medium text-[#111827]">{d.online ? 'Online' : 'Offline'}</dd></div>
                                    <div><dt className="text-xs text-[#5B6474]">Terakhir terhubung</dt><dd className="font-medium text-[#111827]">{d.last_seen_label}</dd></div>
                                    <div><dt className="text-xs text-[#5B6474]">Log 60 menit terakhir</dt><dd className="font-medium text-[#111827]">{formatNumber(d.logs_last_hour ?? 0)}</dd></div>
                                    <div><dt className="text-xs text-[#5B6474]">Alamat IP terakhir</dt><dd className="font-mono text-xs font-medium text-[#111827]">{d.last_ip || '-'}</dd></div>
                                </dl>
                                <p className="mt-3 text-xs text-[#5B6474]">Status online bila mesin menghubungi server dalam 2 menit terakhir.</p>
                            </Card>

                            <Card title="Isi mesin vs kapasitas" description={`Dicek ${d.last_status_at && d.last_status_at !== '-' ? d.last_status_at : 'belum pernah'}.`}>
                                <div className="space-y-2">
                                    {[
                                        ['User', stats.user_count, stats.user_max],
                                        ['Sidik jari', stats.fp_count, stats.fp_max],
                                        ['Wajah', stats.face_count, stats.face_max],
                                        ['Telapak', stats.pv_count, stats.pv_max],
                                        ['Kartu', stats.idcard_count, stats.idcard_max],
                                        ['Log', stats.all_log_count, stats.total_log_max],
                                    ].map(([label, value, max]) => (
                                        <div key={String(label)}>
                                            <div className="flex justify-between text-xs text-[#5B6474]">
                                                <span>{label}</span><span className="font-mono tabular-nums">{formatNumber(Number(value ?? 0))} / {formatNumber(Number(max ?? 0))}</span>
                                            </div>
                                            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-[#F5F7FA]">
                                                <div className="h-full rounded-full bg-[#00205B]" style={{ width: `${Math.min(100, Math.round((Number(value ?? 0) / Math.max(1, Number(max ?? 1))) * 100))}%` }} />
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </Card>
                        </div>

                        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                            <Card title="Ambil log dari memori mesin" description="Perintah dikirim ke mesin; scan yang belum sampai ke server otomatis dimasukkan ke absensi setelah mesin mengirim data.">
                                <div className="flex flex-wrap items-end gap-2">
                                    <div>
                                        <label className="mb-1 block text-xs text-[#5B6474]">Dari</label>
                                        <Input type="date" value={range.from} onChange={(e) => setRanges({ ...ranges, [d.id]: { ...range, from: e.target.value } })} />
                                    </div>
                                    <div>
                                        <label className="mb-1 block text-xs text-[#5B6474]">Sampai</label>
                                        <Input type="date" value={range.to} onChange={(e) => setRanges({ ...ranges, [d.id]: { ...range, to: e.target.value } })} />
                                    </div>
                                    <Button type="primary" disabled={!canManage} onClick={() => postAction(d, 'pull-logs', range)}>Ambil log</Button>
                                </div>
                                <p className="mt-2 text-xs text-[#5B6474]">Aman diulang. Hasil (berapa scan baru dimasukkan) tampil di Log Absen Mesin.</p>
                            </Card>

                            <Card title="Pengaturan mesin" description={d.settings ? 'Dibaca dari mesin.' : 'Belum dibaca dari mesin.'}>
                                {d.settings ? (
                                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                                        {Object.entries(d.settings).map(([key, value]) => (
                                            <div key={key} className="rounded-lg bg-[#F8FAFC] px-3 py-2 text-xs">
                                                <p className="text-[#5B6474]">{SETTING_LABELS[key]?.[0] ?? key}</p>
                                                <p className="font-mono font-semibold text-[#111827]">{String(value)}</p>
                                            </div>
                                        ))}
                                    </div>
                                ) : (
                                    <p className="text-xs text-[#5B6474]">Pengaturan belum diterima dari mesin. Kirim data pengaturan melalui ingest atau minta mesin mengirimkannya.</p>
                                )}
                                <div className="mt-3">
                                    <Button disabled={!canManage} onClick={() => postAction(d, 'read-settings')}>Baca pengaturan</Button>
                                </div>
                                <p className="mt-2 text-xs text-[#9AA3B2]">Hanya bisa dilihat: perubahan pengaturan dilakukan langsung di menu mesin.</p>
                            </Card>
                        </div>

                        <div className="rounded-xl border border-[#E3E8F0]">
                            <button
                                type="button"
                                className="flex w-full items-center justify-between px-4 py-3 text-left"
                                onClick={() => setConsoleOpen({ ...consoleOpen, [d.id]: !consoleOpen[d.id] })}
                            >
                                <span className="inline-flex items-center gap-2 text-sm font-semibold text-[#111827]"><Terminal size={14} /> Konsol perintah dan riwayat</span>
                                <span className="text-xs text-[#5B6474]">{consoleOpen[d.id] ? 'Tutup' : 'Buka'}</span>
                            </button>
                            {consoleOpen[d.id] && (
                                <div className="space-y-3 border-t border-[#E3E8F0] p-4">
                                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                                        <div>
                                            <label className="mb-1 block text-xs text-[#5B6474]">Kode perintah</label>
                                            <Input
                                                className="font-mono uppercase"
                                                value={codes[d.id] ?? ''}
                                                onChange={(e) => setCodes({ ...codes, [d.id]: e.target.value.toUpperCase() })}
                                                placeholder="mis. GET_USER_ID_LIST"
                                            />
                                        </div>
                                        <div className="sm:col-span-2">
                                            <label className="mb-1 block text-xs text-[#5B6474]">Parameter (JSON, opsional)</label>
                                            <Input
                                                className="font-mono"
                                                value={params[d.id] ?? ''}
                                                onChange={(e) => setParams({ ...params, [d.id]: e.target.value })}
                                                placeholder='{"user_id":"1"}'
                                            />
                                        </div>
                                    </div>
                                    <Button
                                        type="primary"
                                        disabled={!canManage || !(codes[d.id] ?? '').trim()}
                                        onClick={() => {
                                            if (canManage && (codes[d.id] ?? '').trim()) {
                                                postAction(d, 'command', { code: (codes[d.id] ?? '').trim(), params: params[d.id] ?? '' });
                                                setCodes({ ...codes, [d.id]: '' });
                                                setParams({ ...params, [d.id]: '' });
                                            }
                                        }}
                                    >
                                        Antrekan
                                    </Button>
                                    <div>
                                        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-[#5B6474]">Riwayat perintah</p>
                                        {(d.commands ?? []).length === 0 ? (
                                            <p className="text-xs text-[#5B6474]">Belum ada perintah.</p>
                                        ) : (
                                            <div className="overflow-x-auto">
                                                <Table
                                                    dataSource={d.commands}
                                                    rowKey="id"
                                                    size="small"
                                                    pagination={false}
                                                    columns={[
                                                        { title: 'Kode', dataIndex: 'code', key: 'code', render: (v: string) => <span className="font-mono text-xs text-[#111827]">{v}</span> },
                                                        { title: 'Status', dataIndex: 'status', key: 'status', render: (v: string) => <Badge tone={COMMAND_STATUS_TONE[v] ?? 'neutral'}>{COMMAND_STATUS_LABEL[v] ?? v}</Badge> },
                                                        { title: 'Waktu', dataIndex: 'created_at', key: 'created_at', render: (v: string) => <span className="text-xs text-[#5B6474]">{v}</span> },
                                                        { title: 'Parameter', key: 'params', render: (_: any, r: Row) => <span className="font-mono text-[11px] text-[#5B6474]">{r.params ? JSON.stringify(r.params) : '-'}</span> },
                                                    ]}
                                                />
                                            </div>
                                        )}
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                );
            })}
        </div>
    );
}
