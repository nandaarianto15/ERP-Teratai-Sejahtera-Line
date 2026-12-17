import Badge from '@/Components/ui/Badge';
import Card from '@/Components/ui/Card';
import PrimaryButton from '@/Components/PrimaryButton';
import SecondaryButton from '@/Components/SecondaryButton';
import { formatNumber } from '@/lib/format';
import { router } from '@inertiajs/react';
import { Button, Input, Select as AntSelect, Table } from 'antd';
import { Link2, RefreshCw, Unlink, UserPlus, Users } from 'lucide-react';
import { useMemo, useState } from 'react';

type Row = Record<string, any>;

export default function DeviceUsersTab({
    deviceEmployees = [],
    unlinkedDeviceUsers = [],
    unlinkedEmployeeCount = 0,
    devices = [],
    canManage = false,
}: {
    deviceEmployees: Row[];
    unlinkedDeviceUsers: Row[];
    unlinkedEmployeeCount: number;
    devices: Row[];
    canManage?: boolean;
}) {
    const deviceIds = devices.map((d) => String(d.device_id));
    const [targetDevice, setTargetDevice] = useState<string>(deviceIds[0] ?? '');
    const [linkSelection, setLinkSelection] = useState<Record<string, string>>({});
    const [pushEmployee, setPushEmployee] = useState('');
    const [pushUserId, setPushUserId] = useState('');

    const unlinkedEmployees = useMemo(
        () => deviceEmployees.filter((e) => (e.linked ?? []).length === 0),
        [deviceEmployees],
    );

    const availableUsers = useMemo(
        () => unlinkedDeviceUsers.filter((u) => !targetDevice || u.device_id === targetDevice),
        [unlinkedDeviceUsers, targetDevice],
    );

    const post = (url: string, data: Record<string, any>, confirmText?: string) => {
        if (confirmText && !window.confirm(confirmText)) return;
        router.post(url, data, { preserveScroll: true });
    };

    const submitPush = () => {
        if (!canManage || !targetDevice || !pushEmployee) return;
        post(`/absensi/devices/${devices.find((d) => String(d.device_id) === targetDevice)?.id}/push-user`, {
            employee_key: pushEmployee,
            user_id: pushUserId || null,
        });
        setPushEmployee('');
        setPushUserId('');
    };

    const columns: any[] = [
        {
            title: 'Karyawan', key: 'employee',
            render: (_: any, e: Row) => (
                <div>
                    <p className="font-medium text-[#111827]">{e.name}</p>
                    <p className="text-xs text-[#5B6474]">NIK {e.nik || '-'} - {e.category} - {e.employment_type}</p>
                </div>
            ),
        },
        {
            title: 'ID mesin', key: 'linked',
            render: (_: any, e: Row) => {
                const linked = e.linked ?? [];
                if (linked.length === 0) {
                    return <span className="text-xs text-[#B45309]">Belum terhubung</span>;
                }

                return (
                    <div className="space-y-2">
                        {linked.map((u: Row) => (
                            <div key={`${u.device_id}-${u.user_id}`} className="flex flex-wrap items-center gap-2">
                                <span className="inline-flex h-7 min-w-7 items-center justify-center rounded-lg bg-[#F5F7FA] px-2 font-mono text-xs font-semibold text-[#111827]">{u.user_id}</span>
                                <div>
                                    <p className="text-xs font-medium text-[#111827]">{u.user_name || e.name}</p>
                                    <p className="text-[11px] text-[#5B6474]">{u.device_id}{u.pending > 0 ? ` - ${u.pending} scan menunggu` : ''}</p>
                                </div>
                                {u.pending > 0 && <Badge tone="warning">{u.pending} pending</Badge>}
                                {canManage && (
                                    <Button
                                        size="small"
                                        icon={<Unlink size={12} />}
                                        onClick={() => post('/absensi/device-users/unlink', { device_id: u.device_id, user_id: u.user_id }, `Lepas ID mesin ${u.user_id} dari ${e.name}?`)}
                                    >
                                        Lepas
                                    </Button>
                                )}
                            </div>
                        ))}
                    </div>
                );
            },
        },
        {
            title: 'Aksi', key: 'actions',
            render: (_: any, e: Row) => {
                if ((e.linked ?? []).length > 0 || !canManage) {
                    return <span className="text-xs text-[#9AA3B2]">-</span>;
                }
                const selection = linkSelection[e.key] ?? '';
                return (
                    <div className="flex flex-wrap items-center gap-2">
                        <AntSelect
                            className="w-48"
                            size="small"
                            allowClear
                            value={selection || undefined}
                            onChange={(v) => setLinkSelection({ ...linkSelection, [e.key]: v ? String(v) : '' })}
                            placeholder={availableUsers.length > 0 ? 'Pilih ID mesin' : 'Belum ada ID tersedia'}
                            options={availableUsers.map((u) => ({
                                value: `${u.device_id}|${u.user_id}`,
                                label: `${u.user_id}${u.user_name ? ` (${u.user_name})` : ''} - ${u.device_id}`,
                            }))}
                        />
                        <Button
                            size="small"
                            type="primary"
                            icon={<Link2 size={12} />}
                            disabled={!selection}
                            onClick={() => {
                                const [deviceId, userId] = selection.split('|');
                                post('/absensi/device-users/link', { device_id: deviceId, user_id: userId, employee_key: e.key });
                                setLinkSelection({ ...linkSelection, [e.key]: '' });
                            }}
                        >
                            Hubungkan
                        </Button>
                    </div>
                );
            },
        },
    ];

    return (
        <div className="space-y-4 p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <h3 className="text-sm font-semibold text-[#111827]">Karyawan & ID mesin</h3>
                    <p className="text-xs text-[#5B6474]">
                        Semua karyawan aktif. Pilih ID mesin untuk tiap karyawan; scan sebelum terhubung diproses ulang otomatis.
                    </p>
                    <p className="mt-1 text-xs text-[#5B6474]">
                        {formatNumber(unlinkedEmployeeCount)} belum terhubung
                        {unlinkedDeviceUsers.length > 0 ? ` - ${unlinkedDeviceUsers.length} ID mesin belum dipegang karyawan` : ''}
                    </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    {devices.length > 1 && (
                        <AntSelect
                            className="w-56"
                            value={targetDevice || undefined}
                            onChange={(v) => setTargetDevice(String(v))}
                            placeholder="Pilih mesin"
                            options={devices.map((d) => ({ value: String(d.device_id), label: d.device_id }))}
                        />
                    )}
                    <SecondaryButton onClick={() => router.reload()} icon={<RefreshCw size={13} />}>Muat ulang</SecondaryButton>
                    {canManage && devices.length > 0 && (
                        <PrimaryButton
                            disabled={unlinkedEmployeeCount === 0}
                            onClick={() => {
                                const device = devices.find((d) => String(d.device_id) === targetDevice) ?? devices[0];
                                if (device) {
                                    post(`/absensi/devices/${device.id}/push-all`, {}, `Daftarkan ${unlinkedEmployeeCount} karyawan aktif yang belum punya ID mesin ke ${device.device_id}?`);
                                }
                            }}
                            icon={<Users size={14} />}
                        >
                            Daftarkan semua ({unlinkedEmployeeCount})
                        </PrimaryButton>
                    )}
                </div>
            </div>

            {canManage && devices.length > 0 && (
                <Card title="Daftarkan karyawan ke mesin" description="Hanya karyawan yang belum punya ID mesin. ID kosong = otomatis memakai ID berikutnya.">
                    <div className="flex flex-wrap items-end gap-3">
                        <div className="min-w-[240px] flex-1">
                            <label className="mb-1 block text-xs font-medium text-[#5B6474]">Karyawan</label>
                            <AntSelect
                                className="w-full"
                                showSearch
                                optionFilterProp="label"
                                value={pushEmployee || undefined}
                                onChange={(v) => setPushEmployee(v ?? '')}
                                placeholder="Pilih karyawan yang belum terhubung"
                                options={unlinkedEmployees.map((e) => ({ value: e.key, label: `${e.name} - ${e.category}` }))}
                            />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-medium text-[#5B6474]">ID di mesin (opsional)</label>
                            <Input
                                className="w-36"
                                value={pushUserId}
                                onChange={(e) => setPushUserId(e.target.value.replace(/[^\d]/g, '').slice(0, 9))}
                                placeholder="Otomatis"
                            />
                        </div>
                        <Button type="primary" icon={<UserPlus size={14} />} disabled={!pushEmployee} onClick={submitPush}>Daftarkan</Button>
                    </div>
                </Card>
            )}

            {devices.length === 0 && (
                <div className="rounded-xl border border-dashed border-[#E3E8F0] bg-[#F8FAFC] px-4 py-3 text-xs text-[#5B6474]">
                    Belum ada mesin terdaftar. Daftarkan alat terlebih dahulu lewat tombol Daftarkan alat; user mesin akan muncul setelah mesin mengirim data scan atau didaftarkan dari daftar ini.
                </div>
            )}

            {unlinkedDeviceUsers.length > 0 && (
                <div className="rounded-xl bg-[#FEF7EC] px-4 py-2.5 text-xs text-[#B45309]">
                    <strong>ID mesin yang belum dipegang karyawan:</strong>{' '}
                    {unlinkedDeviceUsers.slice(0, 20).map((u) => `${u.user_id}${u.user_name ? ` (${u.user_name})` : ''}`).join(', ')}
                    {unlinkedDeviceUsers.length > 20 ? ` dan ${unlinkedDeviceUsers.length - 20} lainnya` : ''}
                </div>
            )}

            <Card title="Karyawan & ID mesin" noPadding>
                <div className="overflow-x-auto">
                    <Table
                        columns={columns}
                        dataSource={deviceEmployees}
                        rowKey="key"
                        size="small"
                        pagination={deviceEmployees.length > 20 ? { pageSize: 20, showSizeChanger: false } : false}
                        scroll={{ x: 900 }}
                        locale={{ emptyText: 'Belum ada karyawan aktif.' }}
                    />
                </div>
            </Card>
        </div>
    );
}
