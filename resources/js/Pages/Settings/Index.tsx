import Badge from '@/Components/ui/Badge';
import Card from '@/Components/ui/Card';
import ConfirmModal from '@/Components/ui/ConfirmModal';
import Modal from '@/Components/Modal';
import NumericInput from '@/Components/NumericInput';
import PageHeader from '@/Components/ui/PageHeader';
import PriceInput from '@/Components/PriceInput';
import PrimaryButton from '@/Components/PrimaryButton';
import SearchableSelect from '@/Components/SearchableSelect';
import SecondaryButton from '@/Components/SecondaryButton';
import TabNav from '@/Components/ui/TabNav';
import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { classNames, formatDate, formatRupiah } from '@/lib/format';
import { type PageProps } from '@/types';
import { Head, router, useForm } from '@inertiajs/react';
import { Bell, BookOpen, Briefcase, Building2, KeyRound, Plus, ScrollText, Shield, Users } from 'lucide-react';
import { FormEvent, useState } from 'react';
import { Table, Button, Input, Select, Switch, Alert, Divider } from 'antd';

const ROLE_LABELS: Record<string, string> = {
    direktur: 'Direktur',
    administrator: 'Administrator',
    hr: 'HR',
    inventory: 'Inventory',
    kepala_operasional: 'Kepala Operasional',
    finance: 'Finance',
    developer: 'Developer',
};

const SUPPLIER_CATEGORIES = ['bengkel', 'sparepart', 'operator_lain', 'pemerintah'];

const FormLabel = ({ children }: { children: React.ReactNode }) => (
    <label className="mb-1 block text-sm font-medium text-[#111827]">{children}</label>
);

const FormError = ({ message }: { message?: string }) =>
    message ? <div className="mt-1 text-xs text-[#BA0C2F]">{message}</div> : null;

export default function SettingsIndex({
    tab,
    canManageUsers,
    canRbac,
    canSubmitAccountRequests = false,
    canSubmitRoleRequests = false,
    canTemplates = false,
    isDeveloper = false,
    usersList,
    roles,
    company,
    categories,
    reminderDays,
    templates,
    customers,
    suppliers,
    serviceCatalog,
    accountsList,
    workflow,
    rbacRoles,
    rbacPermissions,
    rbacGrants,
    accountRequests = [],
    roleRequests = [],
    isDirektur = false,
    summary,
}: PageProps<Record<string, any>>) {
    // Developer mengelola akun/role langsung; Direktur & Administrator hanya mengajukan ke Developer.
    const isDirectManager = isDeveloper;
    const canSubmitUsers = Boolean(canSubmitAccountRequests ?? canManageUsers) && !isDeveloper;
    const canSubmitRoles = Boolean(canSubmitRoleRequests ?? canRbac) && !isDeveloper;
    const canEditRbac = isDeveloper || canSubmitRoles;
    const tabs = [
        { key: 'users', label: 'Users & Roles', icon: Users },
        { key: 'profil', label: 'Profil Perusahaan', icon: Building2 },
        { key: 'template', label: 'Template & Nomor Surat', icon: ScrollText },
        { key: 'reminder', label: 'Aturan Reminder', icon: Bell },
        { key: 'workflow', label: 'Alur Persetujuan', icon: Shield },
        { key: 'kategori', label: 'Kategori Dokumen', icon: BookOpen },
        { key: 'master', label: 'Master Data', icon: Briefcase },
        ...(canRbac ? [{ key: 'rbac', label: 'Hak Akses (RBAC)', icon: KeyRound }] : []),
    ];

    const clusters = [
        { key: 'akses', label: 'Akses & Pengguna', tabs: ['users', ...(canRbac ? ['rbac'] : []), 'template'] },
        { key: 'organisasi', label: 'Organisasi', tabs: ['profil', 'reminder', 'workflow'] },
        { key: 'master', label: 'Kategori & Master', tabs: ['kategori', 'master'] },
    ];
    const activeCluster = clusters.find((c) => c.tabs.includes(tab)) ?? clusters[0];
    const clusterTabs = tabs.filter((t) => activeCluster.tabs.includes(t.key));

    const [modal, setModal] = useState<null | 'editUser' | 'editCustomer' | 'editSupplier' | 'editCatalog' | 'editCategory' | 'addCategory' | 'editTemplate'>(null);
    const [editUser, setEditUser] = useState<any>(null);
    const [editCustomer, setEditCustomer] = useState<any>(null);
    const [editSupplier, setEditSupplier] = useState<any>(null);
    const [editCatalog, setEditCatalog] = useState<any>(null);
    const [editCategory, setEditCategory] = useState<any>(null);
    const [editTemplate, setEditTemplate] = useState<any>(null);
    const [confirmDel, setConfirmDel] = useState<{ url: string; label: string; note?: string } | null>(null);
    const [busy, setBusy] = useState(false);

    const editableRoles: any[] = (rbacRoles ?? []).filter((r: any) => r.slug !== 'developer');
    const [rbacRoleId, setRbacRoleId] = useState<number | null>(editableRoles[0]?.id ?? null);
    const [rbacGrantsState, setRbacGrantsState] = useState<Record<number, number[]>>(() => {
        const init: Record<number, number[]> = {};
        (rbacRoles ?? []).forEach((r: any) => {
            init[r.id] = (rbacGrants?.[r.id] ?? []).map(Number);
        });
        return init;
    });
    const [savingRole, setSavingRole] = useState<number | null>(null);
    const [rbacReason, setRbacReason] = useState('');
    const [reviewRequest, setReviewRequest] = useState<null | { kind: 'account' | 'role'; id: number; decision: 'approve' | 'reject'; label: string }>(null);
    const [reviewNotes, setReviewNotes] = useState('');
    const [reviewBusy, setReviewBusy] = useState(false);

    const MODULE_LABELS: Record<string, string> = {
        menu: 'Menu Sidebar',
        fleet: 'Armada (Kapal)',
        documents: 'Arsip Dokumen Terpadu',
        voyages: 'Perjalanan (Voyage)',
        operations: 'Operasional',
        finance: 'Keuangan',
        inventory: 'Inventaris',
        hr: 'SDM / Crewing',
        hours_of_rest: 'Hours of Rest (MLC 2006)',
        reports: 'Laporan',
        audit: 'Jejak Audit',
        settings: 'Pengaturan',
        sync: 'Sinkronisasi Offline',
    };

    const selectedRole: any = (rbacRoles ?? []).find((r: any) => r.id === rbacRoleId) ?? null;
    const selectedGrants = (rbacRoleId !== null ? rbacGrantsState[rbacRoleId] : []) ?? [];
    // Tidak ada role Super Admin; seluruh role perusahaan mengikuti matriks RBAC.
    const isSuperRole = false;

    const toggleRbacPermission = (roleId: number, permId: number) => {
        setRbacGrantsState((prev) => {
            const cur = prev[roleId] ?? [];
            return {
                ...prev,
                [roleId]: cur.includes(permId)
                    ? cur.filter((id) => id !== permId)
                    : [...cur, permId],
            };
        });
    };

    const setAllForRole = (roleId: number, permIds: number[]) => {
        setRbacGrantsState((prev) => ({ ...prev, [roleId]: permIds }));
    };

    const submitRbac = (roleId: number) => {
        setSavingRole(roleId);
        router.put(
            `/pengaturan/rbac/${roleId}`,
            { permissions: rbacGrantsState[roleId] ?? [], reason: rbacReason },
            {
                preserveScroll: true,
                onSuccess: () => setRbacReason(''),
                onFinish: () => setSavingRole(null),
            },
        );
    };

    const submitReview = () => {
        if (!reviewRequest) return;
        setReviewBusy(true);
        const url = reviewRequest.kind === 'account'
            ? `/developer/pengajuan/akun/${reviewRequest.id}/${reviewRequest.decision}`
            : `/developer/pengajuan/role/${reviewRequest.id}/${reviewRequest.decision}`;
        router.post(url, { review_notes: reviewNotes }, {
            preserveScroll: true,
            onFinish: () => {
                setReviewBusy(false);
                setReviewRequest(null);
                setReviewNotes('');
            },
        });
    };

    const userForm = useForm({ name: '', email: '', role: 'hr', reason: '' });
    const editUserForm = useForm({ name: '', email: '', role: 'hr', status: 'aktif', reason: '' });
    const editCustomerForm = useForm({ name: '', npwp: '', address: '', phone: '', notes: '' });
    const editSupplierForm = useForm({
        name: '', category: '', category_is_custom: false, address: '', phone: '', notes: '',
    });
    const editCatalogForm = useForm({ name: '', kind: 'pendapatan', default_price: '' });
    const editCategoryForm = useForm({ name: '', group_code: 'A', sort: '0' });
    const addCategoryForm = useForm({ code: '', name: '', group_code: 'A', sort: '' });
    const editTemplateForm = useForm({ name: '', numbering_pattern: '', archive_pattern: '', enabled: true });

    const submitEditTemplate = (e: FormEvent) => {
        e.preventDefault();
        if (!editTemplate) return;
        editTemplateForm.put(`/pengaturan/templates/${editTemplate.id}`, { preserveScroll: true, onSuccess: () => { setModal(null); setEditTemplate(null); } });
    };
    const companyForm = useForm({
        company_name: company?.company_name ?? '',
        business_license_reference: company?.business_license_reference ?? '',
        npwp: company?.npwp ?? '',
        address: company?.address ?? '',
        city: company?.city ?? '',
        phone: company?.phone ?? '',
        email: company?.email ?? '',
    });
    const reminderForm = useForm({ reminder_days: reminderDays ?? '30,14,7,0' });
    const customerForm = useForm({ name: '', phone: '', notes: '' });
    const supplierForm = useForm({ name: '', category: '', category_is_custom: false, phone: '' });
    const catalogForm = useForm({ name: '', kind: 'pendapatan', default_price: '' });

    const submitUser = (e: FormEvent) => {
        e.preventDefault();
        userForm.post('/pengaturan/users', { preserveScroll: true, onSuccess: () => userForm.reset() });
    };
    const submitCompany = (e: FormEvent) => {
        e.preventDefault();
        companyForm.put('/pengaturan/profil', { preserveScroll: true });
    };
    const submitReminder = (e: FormEvent) => {
        e.preventDefault();
        reminderForm.put('/pengaturan/reminder', { preserveScroll: true });
    };
    const submitCustomer = (e: FormEvent) => {
        e.preventDefault();
        customerForm.post('/pengaturan/customers', { preserveScroll: true, onSuccess: () => customerForm.reset() });
    };
    const submitSupplier = (e: FormEvent) => {
        e.preventDefault();
        supplierForm.post('/pengaturan/suppliers', { preserveScroll: true, onSuccess: () => supplierForm.reset() });
    };
    const submitCatalog = (e: FormEvent) => {
        e.preventDefault();
        catalogForm.post('/pengaturan/katalog', { preserveScroll: true, onSuccess: () => catalogForm.reset() });
    };
    const submitEditUser = (e: FormEvent) => {
        e.preventDefault();
        if (!editUser) return;
        editUserForm.put(`/pengaturan/users/${editUser.id}`, { preserveScroll: true, onSuccess: () => { setModal(null); setEditUser(null); editUserForm.reset('reason'); } });
    };
    const submitEditCustomer = (e: FormEvent) => {
        e.preventDefault();
        if (!editCustomer) return;
        editCustomerForm.put(`/pengaturan/customers/${editCustomer.id}`, { preserveScroll: true, onSuccess: () => { setModal(null); setEditCustomer(null); } });
    };
    const submitEditSupplier = (e: FormEvent) => {
        e.preventDefault();
        if (!editSupplier) return;
        editSupplierForm.put(`/pengaturan/suppliers/${editSupplier.id}`, { preserveScroll: true, onSuccess: () => { setModal(null); setEditSupplier(null); } });
    };
    const submitEditCatalog = (e: FormEvent) => {
        e.preventDefault();
        if (!editCatalog) return;
        editCatalogForm.put(`/pengaturan/katalog/${editCatalog.id}`, { preserveScroll: true, onSuccess: () => { setModal(null); setEditCatalog(null); } });
    };
    const submitEditCategory = (e: FormEvent) => {
        e.preventDefault();
        if (!editCategory) return;
        editCategoryForm.put(`/pengaturan/kategori/${editCategory.id}`, { preserveScroll: true, onSuccess: () => { setModal(null); setEditCategory(null); } });
    };
    const submitAddCategory = (e: FormEvent) => {
        e.preventDefault();
        addCategoryForm.post('/pengaturan/kategori', { preserveScroll: true, onSuccess: () => { setModal(null); addCategoryForm.reset(); } });
    };

    const userColumns = [
        { title: 'Nama', dataIndex: 'name', key: 'name', render: (v: string) => <span className="font-medium text-[#111827]">{v}</span> },
        { title: 'Email', dataIndex: 'email', key: 'email', render: (v: string) => <span className="text-[#5B6474]">{v}</span> },
        {
            title: 'Role', key: 'roles', render: (_: any, r: any) => (
                <div className="flex flex-wrap gap-1">
                    {r.roles.map((role: string) => (
                        <Badge key={role} tone={role === 'direktur' ? 'primary' : 'info'}>
                            {ROLE_LABELS[role] ?? role}
                        </Badge>
                    ))}
                </div>
            ),
        },
        {
            title: 'Status', key: 'status', render: (_: any, r: any) => (
                <div className="flex flex-wrap gap-1">
                    <Badge tone={r.is_active === false ? 'danger' : 'success'}>{r.is_active === false ? 'Nonaktif' : 'Aktif'}</Badge>
                </div>
            ),
        },
        { title: 'Dibuat', dataIndex: 'created_at', key: 'created_at', render: (v: string) => <span className="text-xs text-[#5B6474]">{formatDate(v)}</span> },
        ...(isDirectManager || canSubmitUsers ? [{
            title: 'Aksi', key: 'aksi', render: (_: any, u: any) => (
                <div className="flex flex-wrap gap-2 text-xs font-medium">
                    <button
                        type="button"
                        onClick={() => {
                            setEditUser(u);
                            editUserForm.setData({ name: u.name, email: u.email, role: u.roles[0] ?? 'hr', status: u.is_active === false ? 'nonaktif' : 'aktif', reason: '' });
                            setModal('editUser');
                        }}
                        className="btn btn-secondary btn-sm"
                    >
                        {isDirectManager ? 'Edit' : 'Ajukan Perubahan'}
                    </button>
                    <button
                        type="button"
                        onClick={() => setConfirmDel({
                            url: `/pengaturan/users/${u.id}`,
                            label: `pengguna ${u.email}`,
                            note: isDirectManager ? 'Akun akan dihapus langsung.' : 'Penghapusan akun akan diajukan kepada Developer untuk ditinjau.',
                        })}
                        className="btn btn-secondary btn-sm !text-[#BA0C2F]"
                    >
                        {isDirectManager ? 'Hapus' : 'Ajukan Hapus'}
                    </button>
                </div>
            ),
        }] : []),
    ];

    const categoryColumns = [
        { title: 'Kode', dataIndex: 'code', key: 'code', render: (v: string) => <span className="font-mono text-xs text-[#111827]">{v}</span> },
        { title: 'Nama', dataIndex: 'name', key: 'name', render: (v: string) => <span className="text-[#111827]">{v}</span> },
        { title: 'Kelompok', dataIndex: 'group_code', key: 'group_code', render: (v: string) => <Badge tone="info">{v}</Badge> },
        ...(canTemplates ? [{
            title: 'Aksi', key: 'aksi', render: (_: any, c: any) => (
                <div className="flex gap-2 text-xs font-medium">
                    <button
                        type="button"
                        onClick={() => {
                            setEditCategory(c);
                            editCategoryForm.setData({ name: c.name, group_code: c.group_code, sort: String(c.sort ?? 0) });
                            setModal('editCategory');
                        }}
                        className="btn btn-secondary btn-sm"
                    >
                        Edit
                    </button>
                    <button
                        type="button"
                        onClick={() => setConfirmDel({ url: `/pengaturan/kategori/${c.id}`, label: `kategori ${c.code} - ${c.name}` })}
                        className="btn btn-secondary btn-sm"
                    >
                        Hapus
                    </button>
                </div>
            ),
        }] : []),
    ];

    return (
        <AuthenticatedLayout>
            <Head title="Pengaturan" />

            <PageHeader
                eyebrow="Administrasi Sistem"
                title="Pengaturan"
                description="Users & roles, profil perusahaan, aturan reminder & persetujuan, kategori dokumen, dan master data."
                metrics={[
                    { label: 'Pengguna', value: summary?.users ?? (usersList ?? []).length, tone: 'primary', sub: 'akun perusahaan terdaftar' },
                    { label: 'Role', value: summary?.roles ?? (roles ?? []).length, sub: 'grup hak akses perusahaan' },
                    { label: 'Template Nomor', value: summary?.templates ?? (templates ?? []).length, tone: 'navy', sub: 'pola penomoran' },
                    { label: 'Kategori Dokumen', value: summary?.categories ?? (categories ?? []).length, sub: 'tepat 18 kategori' },
                ]}
            />

            <div className="mb-2 flex flex-wrap items-center gap-1.5">
                {clusters.map((c) => {
                    const active = c.key === activeCluster.key;
                    return (
                        <button
                            key={c.key}
                            type="button"
                            onClick={() => {
                                if (!active) {
                                    router.get('/pengaturan', { tab: c.tabs[0] }, { preserveState: true });
                                }
                            }}
                            className={`rounded-full border px-3 py-1 text-[11px] font-semibold transition-colors ${
                                active
                                    ? 'border-[#BA0C2F] bg-[#BA0C2F] text-white'
                                    : 'border-[#E3E8F0] bg-white text-[#5B6474] hover:border-[#111827]/20 hover:text-[#111827]'
                            }`}
                        >
                            {c.label}
                        </button>
                    );
                })}
            </div>
            <TabNav
                tabs={clusterTabs}
                active={tab}
                onChange={(key) => router.get('/pengaturan', { tab: key }, { preserveState: true })}
            />

            {tab === 'rbac' && canRbac && (
                <div className="space-y-4">
                    <Card
                        title="Matriks Hak Akses (RBAC)"
                        description="Role perusahaan mengikuti matriks izin di bawah. Izin khusus Developer (batch export/download) tidak dapat diberikan ke role perusahaan."
                    >
                        <div className="rounded-xl border border-[#F3D2D9] bg-[#FDF1F3] px-3.5 py-3 text-xs leading-relaxed text-[#8E0924]">
                            {isDeveloper
                                ? 'Anda membuka halaman ini sebagai Developer. Perubahan hak akses role yang Anda simpan langsung berlaku dan tercatat di aktivitas Developer.'
                                : 'Perubahan hak akses role tidak langsung berlaku. Centang izin yang diusulkan, isi alasan, lalu kirim pengajuan kepada Developer untuk ditinjau dan disetujui.'}
                        </div>

                        <div className="mt-4 flex flex-wrap items-center gap-2">
                            {(rbacRoles ?? []).map((r: any) => (
                                <button
                                    key={r.id}
                                    type="button"
                                    onClick={() => setRbacRoleId(r.id)}
                                    className="rounded-full px-3 py-1.5 text-sm font-medium ring-1 transition"
                                    style={rbacRoleId === r.id
                                        ? { background: '#BA0C2F', color: '#FFFFFF', boxShadow: '0 0 0 1px #BA0C2F' }
                                        : { background: '#F5F7FA', color: '#111827', boxShadow: '0 0 0 1px #E3E8F0' }
                                    }
                                >
                                    {ROLE_LABELS[r.slug] ?? r.name}
                                </button>
                            ))}
                        </div>

                        {selectedRole && (
                            <div className="mt-5">
                                <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-[#F5F7FA] px-3 py-2">
                                    <div className="text-sm">
                                        <span className="font-semibold text-[#111827]">{ROLE_LABELS[selectedRole.slug] ?? selectedRole.name}</span>
                                        <span className="ml-2 text-[#5B6474]">
                                            {`${selectedGrants.length} izin aktif dari ${Object.values(rbacPermissions ?? {}).flat().filter((p: any) => !(p.label ?? '').toLowerCase().includes('khusus developer')).length} izin perusahaan (hak batch hanya Developer)`}
                                        </span>
                                    </div>
                                    {canEditRbac && (
                                        <div className="flex gap-2">
                                            <button
                                                type="button"
                                                onClick={() => setAllForRole(selectedRole.id, (Object.values(rbacPermissions ?? {}) as any[][]).flat().filter((p: any) => !(p.label ?? '').toLowerCase().includes('khusus developer')).map((p: any) => p.id))}
                                                className="rounded-md px-2 py-1 text-xs font-medium text-[#BA0C2F] hover:bg-[#F5F7FA]"
                                            >
                                                Centang semua
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setAllForRole(selectedRole.id, [])}
                                                className="rounded-md px-2 py-1 text-xs font-medium text-[#5B6474] hover:bg-[#F5F7FA]"
                                            >
                                                Kosongkan
                                            </button>
                                        </div>
                                    )}
                                </div>

                                <div className="mt-4 grid grid-cols-1 gap-5 lg:grid-cols-2">
                                    {Object.entries(rbacPermissions ?? {}).map(([module, perms]) => (
                                        <div key={module} className="rounded-lg border border-[#E3E8F0] p-3">
                                            <h3 className="text-xs font-semibold uppercase tracking-wide text-[#5B6474]">
                                                {MODULE_LABELS[module] ?? module}
                                            </h3>
                                            <ul className="mt-2 space-y-1.5">
                                                {(perms as any[]).map((perm) => {
                                                    const devOnly = (perm.label ?? '').toLowerCase().includes('khusus developer');
                                                    const locked = devOnly || !canEditRbac;
                                                    return (
                                                    <li key={perm.id}>
                                                        <label className={classNames(
                                                            'flex items-start gap-2 text-sm',
                                                            locked ? 'cursor-not-allowed opacity-70' : 'cursor-pointer',
                                                        )}>
                                                            <input
                                                                type="checkbox"
                                                                checked={devOnly ? false : selectedGrants.includes(perm.id)}
                                                                disabled={locked}
                                                                onChange={() => toggleRbacPermission(selectedRole.id, perm.id)}
                                                                className="mt-0.5 rounded border-[#E3E8F0] text-[#BA0C2F] focus:ring-[#BA0C2F]"
                                                            />
                                                            <span>
                                                                {perm.label}
                                                                {perm.description && (
                                                                    <span className="block text-xs text-[#5B6474]">{perm.description}</span>
                                                                )}
                                                            </span>
                                                        </label>
                                                    </li>
                                                    );
                                                })}
                                            </ul>
                                        </div>
                                    ))}
                                </div>

                                {canEditRbac && (
                                    <div className="mt-5 space-y-3 rounded-xl border border-[#E3E8F0] bg-[#F8FAFC] p-4">
                                        {!isDeveloper && (
                                            <div>
                                                <FormLabel>Alasan Pengajuan Perubahan Role *</FormLabel>
                                                <Input.TextArea
                                                    rows={2}
                                                    value={rbacReason}
                                                    onChange={(e) => setRbacReason(e.target.value)}
                                                    placeholder="Jelaskan kebutuhan perubahan hak akses role ini untuk ditinjau Developer"
                                                />
                                            </div>
                                        )}
                                        <div className="flex justify-end">
                                            <PrimaryButton
                                                onClick={() => submitRbac(selectedRole.id)}
                                                disabled={savingRole === selectedRole.id || (!isDeveloper && rbacReason.trim() === '')}
                                                loading={savingRole === selectedRole.id}
                                            >
                                                {isDeveloper
                                                    ? `Simpan Hak Akses ${ROLE_LABELS[selectedRole.slug] ?? selectedRole.name}`
                                                    : `Ajukan Perubahan Hak Akses ${ROLE_LABELS[selectedRole.slug] ?? selectedRole.name}`}
                                            </PrimaryButton>
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}
                    </Card>

                    <Card
                        title="Riwayat Pengajuan Perubahan Role"
                        description="Pengajuan perubahan hak akses role ditinjau dan diputuskan oleh Developer."
                    >
                        <Table
                            rowKey="id"
                            size="small"
                            pagination={false}
                            dataSource={roleRequests ?? []}
                            locale={{ emptyText: 'Belum ada pengajuan perubahan role.' }}
                            scroll={{ x: 760 }}
                            columns={[
                                {
                                    title: 'Role', key: 'role',
                                    render: (_: any, r: any) => (
                                        <div>
                                            <p className="font-medium text-[#111827]">{ROLE_LABELS[r.role_slug] ?? r.role_name ?? '-'}</p>
                                            <p className="text-xs text-[#5B6474]">{r.permission_labels?.length ?? 0} izin diusulkan</p>
                                        </div>
                                    ),
                                },
                                {
                                    title: 'Alasan', dataIndex: 'reason', key: 'reason',
                                    render: (v: string) => <span className="block max-w-56 text-xs text-[#5B6474]">{v}</span>,
                                },
                                {
                                    title: 'Diajukan', key: 'requester',
                                    render: (_: any, r: any) => <span className="text-xs text-[#5B6474]">{r.requested_by ?? '-'}<br />{r.created_at ? formatDate(r.created_at) : ''}</span>,
                                },
                                {
                                    title: 'Status', dataIndex: 'status', key: 'status',
                                    render: (v: string) => (
                                        <Badge tone={v === 'approved' ? 'success' : v === 'rejected' ? 'danger' : 'warning'}>
                                            {v === 'pending' ? 'Menunggu Developer' : v === 'approved' ? 'Disetujui' : 'Ditolak'}
                                        </Badge>
                                    ),
                                },
                                {
                                    title: 'Ditinjau', key: 'reviewed',
                                    render: (_: any, r: any) => (
                                        <span className="text-xs text-[#5B6474]">
                                            {r.reviewed_by ?? '-'}
                                            {r.reviewed_at ? ` · ${formatDate(r.reviewed_at)}` : ''}
                                        </span>
                                    ),
                                },
                                {
                                    title: 'Aksi', key: 'action',
                                    render: (_: any, r: any) => {
                                        if (r.status !== 'pending') return <span className="text-xs text-[#5B6474]">-</span>;
                                        if (!isDeveloper) return <span className="text-xs text-[#5B6474]">Menunggu Developer</span>;
                                        return (
                                            <div className="flex gap-1.5">
                                                <button type="button" onClick={() => setReviewRequest({ kind: 'role', id: r.id, decision: 'approve', label: `Setujui perubahan hak akses role ${ROLE_LABELS[r.role_slug] ?? r.role_name ?? ''}` })} className="btn btn-primary btn-sm">Setujui</button>
                                                <button type="button" onClick={() => setReviewRequest({ kind: 'role', id: r.id, decision: 'reject', label: `Tolak perubahan hak akses role ${ROLE_LABELS[r.role_slug] ?? r.role_name ?? ''}` })} className="btn btn-secondary btn-sm">Tolak</button>
                                            </div>
                                        );
                                    },
                                },
                            ]}
                        />
                    </Card>
                </div>
            )}
            {tab === 'users' && (
                <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
                    <div className="space-y-5 xl:col-span-2">
                        <Card
                            title="Daftar Pengguna"
                            description={
                                isDirectManager
                                    ? 'Developer dapat menambah, mengubah, dan menghapus akun secara langsung. Akun Developer dikelola terpisah.'
                                    : 'Direktur & Administrator dapat melihat daftar akun dan mengajukan perubahan/penghapusan akun kepada Developer. Semua perubahan baru berlaku setelah disetujui Developer.'
                            }
                        >
                            <Table
                                columns={userColumns}
                                dataSource={usersList ?? []}
                                rowKey="id"
                                pagination={false}
                                size="small"
                                scroll={{ x: 720 }}
                            />
                        </Card>

                        <Card title="Daftar Role" description="Tujuh role sistem: enam role perusahaan dan satu akun Developer terpisah.">
                            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                                {(roles ?? []).map((r: any) => {
                                    const count = (usersList ?? []).filter((u: any) => (u.roles ?? []).includes(r.slug)).length;
                                    const desc: Record<string, string> = {
                                        direktur: 'Pengawasan, persetujuan dokumen & voyage, laporan eksekutif.',
                                        administrator: 'Akses modul seperti Direktur; pengajuan akun & role ke Developer.',
                                        hr: 'SDM, absensi, payroll, sertifikat & dokumen kepegawaian.',
                                        inventory: 'Stok gudang/kapal, BBM POS, mutasi & laporan inventory.',
                                        kepala_operasional: 'Armada, voyage, operasional pelayaran, monitoring inventory.',
                                        finance: 'Keuangan, invoice, piutang, hutang, kas/bank, jurnal, analitik keuangan.',
                                    };
                                    return (
                                        <div key={r.id} className="rounded-xl border border-[#E3E8F0] bg-[#F8FAFC] p-3">
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="text-sm font-semibold text-[#111827]">{ROLE_LABELS[r.slug] ?? r.name}</span>
                                                <Badge tone={r.slug === 'direktur' ? 'primary' : 'info'}>{count} akun</Badge>
                                            </div>
                                            <p className="mt-1 text-xs leading-relaxed text-[#5B6474]">{desc[r.slug] ?? 'Grup hak akses perusahaan.'}</p>
                                        </div>
                                    );
                                })}
                            </div>
                        </Card>

                        <Card
                            title="Pengajuan Perubahan Akun"
                            description="Perubahan akun (penambahan, nama, email, role, status, penghapusan) diajukan kepada Developer. Developer dapat menyetujui/menolak langsung dari tabel ini atau panel Developer."
                        >
                            <Table
                                rowKey="id"
                                size="small"
                                pagination={false}
                                dataSource={accountRequests ?? []}
                                locale={{ emptyText: 'Belum ada pengajuan perubahan akun.' }}
                                scroll={{ x: 920 }}
                                columns={[
                                    {
                                        title: 'Akun', key: 'user',
                                        render: (_: any, r: any) => (
                                            <div>
                                                <p className="font-medium text-[#111827]">{r.user_name}</p>
                                                <p className="text-xs text-[#5B6474]">{r.user_email}</p>
                                            </div>
                                        ),
                                    },
                                    {
                                        title: 'Perubahan', key: 'change',
                                        render: (_: any, r: any) => (
                                            <div className="text-xs text-[#111827]">
                                                <Badge tone="info">{r.type_label}</Badge>
                                                <span className="mt-1 block max-w-64 break-words text-[#5B6474]">
                                                    {r.type === 'update' || r.type === 'email' || r.type === 'role' || r.type === 'status' ? (
                                                        <>{r.old_value ?? '-'} → <strong className="text-[#111827]">{r.new_value ?? '-'}</strong></>
                                                    ) : r.type === 'create' ? (
                                                        <strong className="text-[#111827]">{r.new_value ?? '-'}</strong>
                                                    ) : (
                                                        <span>{r.old_value ?? '-'}</span>
                                                    )}
                                                </span>
                                            </div>
                                        ),
                                    },
                                    { title: 'Alasan', dataIndex: 'reason', key: 'reason', render: (v: string) => <span className="block max-w-56 text-xs text-[#5B6474]">{v}</span> },
                                    {
                                        title: 'Status', dataIndex: 'status', key: 'status',
                                        render: (v: string) => (
                                            <Badge tone={v === 'approved' ? 'success' : v === 'rejected' ? 'danger' : 'warning'}>
                                                {v === 'pending' ? 'Menunggu Developer' : v === 'approved' ? 'Disetujui' : 'Ditolak'}
                                            </Badge>
                                        ),
                                    },
                                    {
                                        title: 'Diajukan', key: 'requester',
                                        render: (_: any, r: any) => (
                                            <span className="text-xs text-[#5B6474]">
                                                {r.requested_by ?? '-'}
                                                {r.created_at ? ` · ${formatDate(r.created_at)}` : ''}
                                            </span>
                                        ),
                                    },
                                    {
                                        title: 'Ditinjau', key: 'reviewed',
                                        render: (_: any, r: any) => (
                                            <span className="text-xs text-[#5B6474]">
                                                {r.reviewed_by ?? '-'}
                                                {r.reviewed_at ? ` · ${formatDate(r.reviewed_at)}` : ''}
                                            </span>
                                        ),
                                    },
                                    {
                                        title: 'Aksi', key: 'action',
                                        render: (_: any, r: any) => {
                                            if (r.status !== 'pending') return <span className="text-xs text-[#5B6474]">-</span>;
                                            if (!isDeveloper) return <span className="text-xs text-[#5B6474]">Menunggu Developer</span>;
                                            return (
                                                <div className="flex gap-1.5">
                                                    <button type="button" onClick={() => setReviewRequest({ kind: 'account', id: r.id, decision: 'approve', label: `Setujui ${r.type_label}: ${r.user_name}` })} className="btn btn-primary btn-sm">Setujui</button>
                                                    <button type="button" onClick={() => setReviewRequest({ kind: 'account', id: r.id, decision: 'reject', label: `Tolak ${r.type_label}: ${r.user_name}` })} className="btn btn-secondary btn-sm">Tolak</button>
                                                </div>
                                            );
                                        },
                                    },
                                ]}
                            />
                        </Card>
                    </div>                    <div className="space-y-5">
                        <Card
                            title={isDirectManager ? 'Kelola Pengguna' : 'Ajukan Penambahan Akun'}
                            description={
                                isDirectManager
                                    ? 'Developer dapat membuat akun langsung. Akun baru memakai password default terataisejahteraline26.'
                                    : 'Akun baru dibuat oleh Developer setelah pengajuan disetujui, dengan password default terataisejahteraline26.'
                            }
                        >
                            {isDirectManager || canSubmitUsers ? (
                                <form onSubmit={submitUser} className="space-y-3">
                                    <div>
                                        <FormLabel>Nama *</FormLabel>
                                        <Input value={userForm.data.name} onChange={(e) => userForm.setData('name', e.target.value)} />
                                        <FormError message={userForm.errors.name} />
                                    </div>
                                    <div>
                                        <FormLabel>Email *</FormLabel>
                                        <Input type="email" value={userForm.data.email} onChange={(e) => userForm.setData('email', e.target.value)} />
                                        <FormError message={userForm.errors.email} />
                                    </div>
                                    <div>
                                        <FormLabel>Role *</FormLabel>
                                        <SearchableSelect
                                            value={userForm.data.role}
                                            options={(roles ?? []).map((r: any) => ({ value: r.slug, label: r.name }))}
                                            onChange={(value) => userForm.setData('role', value)}
                                            required
                                        />
                                        <FormError message={userForm.errors.role} />
                                    </div>
                                    {!isDirectManager && (
                                        <div>
                                            <FormLabel>Alasan Pengajuan *</FormLabel>
                                            <Input.TextArea rows={2} value={userForm.data.reason} onChange={(e) => userForm.setData('reason', e.target.value)} placeholder="mis. Penambahan staf gudang untuk cabang baru" />
                                            <FormError message={userForm.errors.reason} />
                                        </div>
                                    )}
                                    <PrimaryButton type="submit" disabled={userForm.processing} loading={userForm.processing}>
                                        {isDirectManager ? 'Buat Pengguna' : 'Kirim Pengajuan ke Developer'}
                                    </PrimaryButton>
                                </form>
                            ) : (
                                <p className="text-sm leading-relaxed text-[#5B6474]">
                                    Hanya Developer yang dapat mengelola akun secara langsung. Direktur & Administrator dapat mengajukan perubahan melalui halaman ini.
                                </p>
                            )}
                        </Card>
                        <Card title="Kebijakan Perubahan Akun & Role">
                            <ul className="list-disc space-y-2 ps-4 text-xs leading-relaxed text-[#5B6474]">
                                <li><strong>Developer</strong> satu-satunya yang dapat mengelola akun & role secara langsung di Pengaturan.</li>
                                <li><strong>Direktur & Administrator</strong> memiliki fitur Pengaturan yang sama: melihat daftar akun/role serta mengajukan penambahan, perubahan, penghapusan akun, dan perubahan hak akses role kepada Developer.</li>
                                <li>Semua pengajuan baru berlaku setelah disetujui Developer.</li>
                                <li>Password disimpan sebagai hash. Semua akun perusahaan menggunakan password default <strong>terataisejahteraline26</strong> dan dapat diganti sendiri melalui menu <strong>Profil Saya</strong>.</li>
                                <li>Akun Developer dikelola terpisah dan tidak dapat diubah dari daftar akun perusahaan.</li>
                            </ul>
                        </Card>
                    </div>
                </div>
            )}            {tab === 'profil' && (
                <Card title="Profil Perusahaan" className="max-w-3xl">
                    <form onSubmit={submitCompany} className="grid grid-cols-1 gap-4 md:grid-cols-2">
                        <div><FormLabel>Nama Perusahaan *</FormLabel>
                            <Input value={companyForm.data.company_name} onChange={(e) => companyForm.setData('company_name', e.target.value)} /></div>
                        <div><FormLabel>NIB / Legalitas</FormLabel>
                            <Input value={companyForm.data.business_license_reference} onChange={(e) => companyForm.setData('business_license_reference', e.target.value)} /></div>
                        <div><FormLabel>NPWP</FormLabel>
                            <Input value={companyForm.data.npwp} onChange={(e) => companyForm.setData('npwp', e.target.value)} /></div>
                        <div><FormLabel>Kota</FormLabel>
                            <Input value={companyForm.data.city} onChange={(e) => companyForm.setData('city', e.target.value)} /></div>
                        <div className="md:col-span-2"><FormLabel>Alamat</FormLabel>
                            <Input value={companyForm.data.address} onChange={(e) => companyForm.setData('address', e.target.value)} /></div>
                        <div><FormLabel>Telepon</FormLabel>
                            <Input value={companyForm.data.phone} onChange={(e) => companyForm.setData('phone', e.target.value)} /></div>
                        <div><FormLabel>Email</FormLabel>
                            <Input value={companyForm.data.email} onChange={(e) => companyForm.setData('email', e.target.value)} /></div>
                        <div className="md:col-span-2">
                            <PrimaryButton type="submit" disabled={companyForm.processing}>Simpan Profil</PrimaryButton>
                        </div>
                    </form>
                </Card>
            )}

            {tab === 'template' && (
                <div className="space-y-3">
                    <p className="text-sm text-[#5B6474]">
                        Token pola nomor: <code className="rounded bg-[#F5F7FA] px-1">{'{seq}'}</code>{' '}
                        <code className="rounded bg-[#F5F7FA] px-1">{'{seq_raw}'}</code>{' '}
                        <code className="rounded bg-[#F5F7FA] px-1">{'{tahun}'}</code>{' '}
                        <code className="rounded bg-[#F5F7FA] px-1">{'{bulan_romawi}'}</code>{' '}
                        <code className="rounded bg-[#F5F7FA] px-1">{'{kode}'}</code>{' '}
                        <code className="rounded bg-[#F5F7FA] px-1">{'{kode_penyewa}'}</code>{' '}
                        <code className="rounded bg-[#F5F7FA] px-1">{'{kode_kapal}'}</code>
                    </p>
                    {(templates ?? []).map((t: any) => (
                        <div key={t.id} className="rounded-xl border border-[#E3E8F0] bg-white p-4 shadow-sm">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div>
                                    <p className="font-semibold text-[#111827]">
                                        <span className="font-mono text-xs text-[#5B6474]">{t.code}</span> · {t.name}
                                    </p>
                                    <p className="text-xs text-[#5B6474]">
                                        {t.kategori} · layout: {t.layout_type}
                                        {t.is_generic_letter ? ' · surat umum' : ''}
                                    </p>
                                </div>
                                <div className="flex items-center gap-2">
                                    <Badge tone={t.enabled ? 'success' : 'neutral'}>{t.enabled ? 'Aktif' : 'Nonaktif'}</Badge>
                                    {canTemplates && (
                                        <div className="flex gap-2 text-xs font-medium">
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setEditTemplate(t);
                                                    editTemplateForm.setData({
                                                        name: t.name,
                                                        numbering_pattern: t.numbering_pattern ?? '',
                                                        archive_pattern: t.archive_pattern ?? '',
                                                        enabled: Boolean(t.enabled),
                                                    });
                                                    setModal('editTemplate');
                                                }}
                                                className="btn btn-secondary btn-sm"
                                            >
                                                Edit
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => router.post(`/pengaturan/templates/${t.id}/reset-counter`, { kind: 'terbit' }, { preserveScroll: true })}
                                                className="text-[#5B6474] hover:text-[#111827]"
                                            >
                                                Reset counter terbit
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => router.post(`/pengaturan/templates/${t.id}/reset-counter`, { kind: 'arsip' }, { preserveScroll: true })}
                                                className="text-[#5B6474] hover:text-[#111827]"
                                            >
                                                Reset counter arsip
                                            </button>
                                        </div>
                                    )}
                                </div>
                            </div>
                            <div className="mt-2 grid grid-cols-1 gap-2 text-xs md:grid-cols-2">
                                <p className="rounded-lg bg-[#F5F7FA] px-3 py-1.5 text-[#5B6474]">
                                    Pola nomor terbit:{' '}
                                    <span className="font-mono text-[#111827]">{t.numbering_pattern ?? '-'}</span>
                                    {' '}<span className="text-[#BA0C2F]">(counter: {t.seq_last})</span>
                                </p>
                                <p className="rounded-lg bg-[#F5F7FA] px-3 py-1.5 text-[#5B6474]">
                                    Pola nomor arsip:{' '}
                                    <span className="font-mono text-[#111827]">{t.archive_pattern ?? '-'}</span>
                                    {' '}<span className="text-[#BA0C2F]">(counter: {t.archive_seq_last})</span>
                                </p>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {tab === 'reminder' && (
                <Card title="Aturan Reminder Dokumen" description="Jeda hari sebelum kedaluwarsa (dipisah koma). Tanpa masa berlaku → tanpa reminder." className="max-w-xl">
                    <form onSubmit={submitReminder} className="flex items-end gap-3">
                        <div className="flex-1">
                            <FormLabel>Hari pengingat *</FormLabel>
                            <Input value={reminderForm.data.reminder_days} onChange={(e) => reminderForm.setData('reminder_days', e.target.value)} placeholder="30,14,7,0" />
                            <FormError message={reminderForm.errors.reminder_days} />
                        </div>
                        <PrimaryButton type="submit" disabled={reminderForm.processing}>Simpan</PrimaryButton>
                    </form>
                    <Alert
                        type="info"
                        showIcon
                        message="Berlaku untuk dokumen perusahaan, dokumen kapal, dan sertifikat ABK. Tanggal fiktif tidak pernah dibuat sistem."
                        className="mt-3"
                    />
                </Card>
            )}

            {tab === 'workflow' && (
                <Card title="Aturan Alur Persetujuan" className="max-w-2xl">
                    <ul className="space-y-3 text-sm">
                        {[
                            ['Persetujuan internal wajib sebelum tahap menunggu persetujuan eksternal', workflow?.internal_approval_required],
                            ['Persetujuan eksternal wajib melampirkan bukti/berkas sah', workflow?.external_approval_requires_evidence],
                            ['Ready for Departure hanya setelah checklist wajib terpenuhi + approval internal + status eksternal jelas', true],
                            ['Status siap berangkat = indikator internal, bukan persetujuan otoritas pelayaran', true],
                        ].map(([label, active]) => (
                            <li key={label as string} className="flex items-start justify-between gap-3 rounded-lg border border-[#E3E8F0] p-3">
                                <span className="text-[#111827]">{label}</span>
                                <Badge tone={active ? 'success' : 'neutral'}>{active ? 'Aktif' : 'Nonaktif'}</Badge>
                            </li>
                        ))}
                    </ul>
                    <p className="mt-4 text-xs text-[#5B6474]">
                        Konfigurasi lanjutan (multi-level approver, eskalasi) masuk roadmap implementasi.
                    </p>
                </Card>
            )}

            {tab === 'kategori' && (
                <Card title="Kategori Dokumen (A–G)" actions={canTemplates && (
                    <Button type="link" onClick={() => setModal('addCategory')} icon={<Plus size={13} />} size="small">
                        Tambah
                    </Button>
                )}>
                    <Table
                        columns={categoryColumns}
                        dataSource={categories ?? []}
                        rowKey="id"
                        pagination={false}
                        size="small"
                    />
                </Card>
            )}

            {tab === 'master' && (
                <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
                    <Card title="Customer" actions={
                        <button type="button" onClick={submitCustomer as any} className="hidden" />
                    }>
                        <form onSubmit={submitCustomer} className="mb-4 flex gap-2">
                            <Input
                                value={customerForm.data.name}
                                onChange={(e) => customerForm.setData('name', e.target.value)}
                                placeholder="Nama customer baru"
                                style={{ flex: 1 }}
                            />
                            <PrimaryButton type="submit" disabled={customerForm.processing || !customerForm.data.name} icon={<Plus size={14} />} />
                        </form>
                        <ul className="max-h-72 space-y-1 overflow-y-auto text-sm">
                            {(customers ?? []).map((c: any) => (
                                <li key={c.id} className="flex items-center justify-between gap-2 rounded-lg border border-[#E3E8F0] px-3 py-1.5">
                                    <span className="text-[#111827]">{c.name}</span>
                                    <span className="text-xs text-[#5B6474]">{c.phone}</span>
                                    <span className="flex gap-2 text-xs font-medium">
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setEditCustomer(c);
                                                editCustomerForm.setData({ name: c.name, npwp: c.npwp ?? '', address: c.address ?? '', phone: c.phone ?? '', notes: c.notes ?? '' });
                                                setModal('editCustomer');
                                            }}
                                            className="btn btn-secondary btn-sm"
                                        >
                                            Edit
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setConfirmDel({ url: `/pengaturan/customers/${c.id}`, label: `customer ${c.name}` })}
                                            className="btn btn-secondary btn-sm"
                                        >
                                            Hapus
                                        </button>
                                    </span>
                                </li>
                            ))}
                        </ul>
                    </Card>
                    <Card title="Supplier">
                        <form onSubmit={submitSupplier} className="mb-4 flex gap-2">
                            <Input
                                value={supplierForm.data.name}
                                onChange={(e) => supplierForm.setData('name', e.target.value)}
                                placeholder="Nama supplier baru"
                                style={{ flex: 1 }}
                            />
                            <div className="w-40 shrink-0">
                                <SearchableSelect
                                    value={supplierForm.data.category_is_custom ? 'lainnya' : supplierForm.data.category}
                                    options={[
                                        { value: '', label: 'kategori…' },
                                        ...SUPPLIER_CATEGORIES.map((value) => ({ value, label: value })),
                                        { value: 'lainnya', label: 'Lainnya' },
                                    ]}
                                    onChange={(value) => {
                                        supplierForm.setData('category_is_custom', value === 'lainnya');
                                        supplierForm.setData('category', value === 'lainnya' ? '' : value);
                                    }}
                                    className="h-9"
                                />
                                {supplierForm.data.category_is_custom && (
                                    <Input
                                        value={supplierForm.data.category}
                                        onChange={(e) => supplierForm.setData('category', e.target.value)}
                                        placeholder="Kategori lainnya"
                                        maxLength={60}
                                        required
                                        style={{ marginTop: 4 }}
                                    />
                                )}
                                <FormError message={supplierForm.errors.category} />
                            </div>
                            <PrimaryButton type="submit" disabled={supplierForm.processing || !supplierForm.data.name} icon={<Plus size={14} />} />
                        </form>
                        <ul className="max-h-72 space-y-1 overflow-y-auto text-sm">
                            {(suppliers ?? []).map((s: any) => (
                                <li key={s.id} className="flex items-center justify-between gap-2 rounded-lg border border-[#E3E8F0] px-3 py-1.5">
                                    <span className="text-[#111827]">{s.name}</span>
                                    <span className="text-xs capitalize text-[#5B6474]">{s.category}</span>
                                    <span className="flex gap-2 text-xs font-medium">
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setEditSupplier(s);
                                                editSupplierForm.setData({
                                                    name: s.name,
                                                    category: s.category ?? '',
                                                    category_is_custom: Boolean(s.category) &&
                                                        (s.category === 'lainnya' || !SUPPLIER_CATEGORIES.includes(s.category)),
                                                    address: s.address ?? '',
                                                    phone: s.phone ?? '',
                                                    notes: s.notes ?? '',
                                                });
                                                setModal('editSupplier');
                                            }}
                                            className="btn btn-secondary btn-sm"
                                        >
                                            Edit
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setConfirmDel({ url: `/pengaturan/suppliers/${s.id}`, label: `supplier ${s.name}` })}
                                            className="btn btn-secondary btn-sm"
                                        >
                                            Hapus
                                        </button>
                                    </span>
                                </li>
                            ))}
                        </ul>
                    </Card>
                    <div className="space-y-5">
                        <Card title="Katalog Jasa & Biaya">
                            <form onSubmit={submitCatalog} className="mb-4 space-y-2">
                                <Input
                                    value={catalogForm.data.name}
                                    onChange={(e) => catalogForm.setData('name', e.target.value)}
                                    placeholder="Nama katalog"
                                />
                                <div className="flex gap-2">
                                    <SearchableSelect
                                        value={catalogForm.data.kind}
                                        options={[
                                            { value: 'pendapatan', label: 'Pendapatan' },
                                            { value: 'biaya', label: 'Biaya' },
                                        ]}
                                        onChange={(value) => catalogForm.setData('kind', value)}
                                        className="flex-1"
                                    />
                                    <PriceInput value={catalogForm.data.default_price} onChange={(e) => catalogForm.setData('default_price', e.target.value)} placeholder="Harga" className="h-9 w-32" />
                                    <PrimaryButton type="submit" disabled={catalogForm.processing || !catalogForm.data.name} icon={<Plus size={14} />} />
                                </div>
                            </form>
                            <ul className="max-h-52 space-y-1 overflow-y-auto text-sm">
                                {(serviceCatalog ?? []).map((s: any) => (
                                    <li key={s.id} className="flex items-center justify-between gap-2 rounded-lg border border-[#E3E8F0] px-3 py-1.5">
                                        <span className={classNames('text-[#111827]', s.kind === 'biaya' && 'text-[#BA0C2F]')}>{s.name}</span>
                                        <span className="tabular-nums text-[#5B6474]">{formatRupiah(s.default_price)}</span>
                                        <span className="flex gap-2 text-xs font-medium">
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setEditCatalog(s);
                                                    editCatalogForm.setData({ name: s.name, kind: s.kind, default_price: String(s.default_price) });
                                                    setModal('editCatalog');
                                                }}
                                                className="btn btn-secondary btn-sm"
                                            >
                                                Edit
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setConfirmDel({ url: `/pengaturan/katalog/${s.id}`, label: `katalog ${s.name}` })}
                                                className="btn btn-secondary btn-sm"
                                            >
                                                Hapus
                                            </button>
                                        </span>
                                    </li>
                                ))}
                            </ul>
                        </Card>
                        <Card title="Bagan Akun (COA)">
                            <ul className="max-h-48 space-y-1 overflow-y-auto text-sm">
                                {(accountsList ?? []).map((a: any) => (
                                    <li key={a.id} className="flex justify-between border-b border-[#E3E8F0] py-1">
                                        <span className="font-mono text-xs text-[#5B6474]">{a.code}</span>
                                        <span className="text-[#111827]">{a.name}</span>
                                    </li>
                                ))}
                            </ul>
                        </Card>
                    </div>
                </div>
            )}

            <Modal show={modal === 'editUser'} onClose={() => setModal(null)} maxWidth="md">
                <form onSubmit={submitEditUser} className="p-6">
                    <h2 className="text-lg font-semibold text-[#111827]">{isDirectManager ? 'Edit Pengguna' : 'Ajukan Perubahan Pengguna'} - {editUser?.email}</h2>
                    <p className="mt-1 text-xs leading-relaxed text-[#5B6474]">
                        {isDirectManager
                            ? 'Sebagai Developer, perubahan akun langsung diterapkan dan tercatat di aktivitas Developer.'
                            : 'Perubahan akun akan dikirim sebagai pengajuan resmi kepada Developer dan baru berlaku setelah disetujui.'}
                        {' '}Perubahan kata sandi dilakukan pengguna sendiri lewat menu Profil.
                    </p>
                    <div className="mt-4 space-y-3">
                        <div><label className="text-xs font-medium text-[#5B6474]">Nama *</label>
                            <Input value={editUserForm.data.name} onChange={(e) => editUserForm.setData('name', e.target.value)} style={{ marginTop: 4 }} />
                            <FormError message={editUserForm.errors.name} /></div>
                        <div><label className="text-xs font-medium text-[#5B6474]">Email *</label>
                            <Input value={editUserForm.data.email} onChange={(e) => editUserForm.setData('email', e.target.value)} style={{ marginTop: 4 }} />
                            <FormError message={editUserForm.errors.email} /></div>
                        <div><label className="text-xs font-medium text-[#5B6474]">Role *</label>
                            <SearchableSelect
                                value={editUserForm.data.role}
                                options={(roles ?? []).map((r: any) => ({ value: r.slug, label: r.name }))}
                                onChange={(value) => editUserForm.setData('role', value)}
                                required
                            />
                            <FormError message={editUserForm.errors.role} /></div>
                        <div><label className="text-xs font-medium text-[#5B6474]">Status Akun</label>
                            <Select
                                value={editUserForm.data.status}
                                onChange={(value) => editUserForm.setData('status', value)}
                                style={{ width: '100%', marginTop: 4 }}
                                options={[{ value: 'aktif', label: 'Aktif' }, { value: 'nonaktif', label: 'Nonaktif' }]}
                            />
                            <FormError message={editUserForm.errors.status} /></div>
                        {!isDirectManager && (
                        <div><label className="text-xs font-medium text-[#5B6474]">Alasan Pengajuan *</label>
                            <Input.TextArea rows={3} value={editUserForm.data.reason} onChange={(e) => editUserForm.setData('reason', e.target.value)} style={{ marginTop: 4 }} placeholder="mis. Penyesuaian penempatan jabatan / koreksi alamat email" />
                            <FormError message={editUserForm.errors.reason} /></div>
                        )}
                    </div>
                    <div className="mt-5 flex justify-end gap-3">
                        <SecondaryButton onClick={() => setModal(null)}>Batal</SecondaryButton>
                        <PrimaryButton type="submit" disabled={editUserForm.processing} loading={editUserForm.processing}>
                            {isDirectManager ? 'Simpan Perubahan' : 'Kirim Pengajuan ke Developer'}
                        </PrimaryButton>
                    </div>
                </form>
            </Modal>

            <Modal show={!!reviewRequest} onClose={() => !reviewBusy && setReviewRequest(null)} maxWidth="md">
                <div className="p-6">
                    <h2 className="text-lg font-semibold text-[#111827]">
                        {reviewRequest?.decision === 'approve' ? 'Konfirmasi Persetujuan' : 'Konfirmasi Penolakan'}
                    </h2>
                    <p className="mt-1 text-sm text-[#5B6474]">{reviewRequest?.label}</p>
                    <label className="mt-4 block text-xs font-medium text-[#111827]">Catatan review (opsional)</label>
                    <Input.TextArea rows={3} value={reviewNotes} onChange={(e) => setReviewNotes(e.target.value)} className="mt-1" placeholder={reviewRequest?.decision === 'approve' ? 'mis. Disetujui untuk kebutuhan operasional' : 'mis. Belum sesuai kebutuhan'} />
                    <div className="mt-5 flex justify-end gap-3">
                        <SecondaryButton onClick={() => { setReviewRequest(null); setReviewNotes(''); }}>Batal</SecondaryButton>
                        <PrimaryButton onClick={submitReview} loading={reviewBusy} disabled={reviewBusy}>
                            {reviewRequest?.decision === 'approve' ? 'Ya, Setujui' : 'Ya, Tolak'}
                        </PrimaryButton>
                    </div>
                </div>
            </Modal>

            <Modal show={modal === 'editCustomer'} onClose={() => setModal(null)} maxWidth="md">
                <form onSubmit={submitEditCustomer} className="p-6">
                    <h2 className="text-lg font-semibold text-[#111827]">Edit Customer - {editCustomer?.name}</h2>
                    <div className="mt-4 space-y-3">
                        <div><label className="text-xs font-medium text-[#5B6474]">Nama *</label>
                            <Input value={editCustomerForm.data.name} onChange={(e) => editCustomerForm.setData('name', e.target.value)} style={{ marginTop: 4 }} /></div>
                        <div><label className="text-xs font-medium text-[#5B6474]">NPWP</label>
                            <Input value={editCustomerForm.data.npwp} onChange={(e) => editCustomerForm.setData('npwp', e.target.value)} style={{ marginTop: 4 }} /></div>
                        <div><label className="text-xs font-medium text-[#5B6474]">Alamat</label>
                            <Input value={editCustomerForm.data.address} onChange={(e) => editCustomerForm.setData('address', e.target.value)} style={{ marginTop: 4 }} /></div>
                        <div><label className="text-xs font-medium text-[#5B6474]">Telepon</label>
                            <Input value={editCustomerForm.data.phone} onChange={(e) => editCustomerForm.setData('phone', e.target.value)} style={{ marginTop: 4 }} /></div>
                    </div>
                    <div className="mt-5 flex justify-end gap-3">
                        <SecondaryButton onClick={() => setModal(null)}>Batal</SecondaryButton>
                        <PrimaryButton type="submit" disabled={editCustomerForm.processing}>Simpan</PrimaryButton>
                    </div>
                </form>
            </Modal>

            <Modal show={modal === 'editSupplier'} onClose={() => setModal(null)} maxWidth="md">
                <form onSubmit={submitEditSupplier} className="p-6">
                    <h2 className="text-lg font-semibold text-[#111827]">Edit Supplier - {editSupplier?.name}</h2>
                    <div className="mt-4 space-y-3">
                        <div><label className="text-xs font-medium text-[#5B6474]">Nama *</label>
                            <Input value={editSupplierForm.data.name} onChange={(e) => editSupplierForm.setData('name', e.target.value)} style={{ marginTop: 4 }} /></div>
                        <div><label className="text-xs font-medium text-[#5B6474]">Kategori</label>
                            <SearchableSelect
                                value={editSupplierForm.data.category_is_custom ? 'lainnya' : editSupplierForm.data.category}
                                options={[
                                    { value: '', label: '-' },
                                    ...SUPPLIER_CATEGORIES.map((value) => ({
                                        value,
                                        label: value,
                                    })),
                                    { value: 'lainnya', label: 'Lainnya' },
                                ]}
                                onChange={(value) => {
                                    editSupplierForm.setData('category_is_custom', value === 'lainnya');
                                    editSupplierForm.setData(
                                        'category',
                                        value === 'lainnya' ? '' : value,
                                    );
                                }}
                            /></div>
                        {editSupplierForm.data.category_is_custom && (
                            <div>
                                <label className="text-xs font-medium text-[#5B6474]">Kategori Lainnya</label>
                                <Input
                                    value={editSupplierForm.data.category === 'lainnya' ? '' : editSupplierForm.data.category}
                                    onChange={(e) => editSupplierForm.setData('category', e.target.value)}
                                    placeholder="Masukkan kategori"
                                    maxLength={60}
                                    required={editSupplierForm.data.category !== 'lainnya'}
                                    style={{ marginTop: 4 }}
                                />
                                <FormError message={editSupplierForm.errors.category} />
                            </div>
                        )}
                        <div><label className="text-xs font-medium text-[#5B6474]">Telepon</label>
                            <Input value={editSupplierForm.data.phone} onChange={(e) => editSupplierForm.setData('phone', e.target.value)} style={{ marginTop: 4 }} /></div>
                    </div>
                    <div className="mt-5 flex justify-end gap-3">
                        <SecondaryButton onClick={() => setModal(null)}>Batal</SecondaryButton>
                        <PrimaryButton type="submit" disabled={editSupplierForm.processing}>Simpan</PrimaryButton>
                    </div>
                </form>
            </Modal>

            <Modal show={modal === 'editCatalog'} onClose={() => setModal(null)} maxWidth="md">
                <form onSubmit={submitEditCatalog} className="p-6">
                    <h2 className="text-lg font-semibold text-[#111827]">Edit Katalog - {editCatalog?.name}</h2>
                    <div className="mt-4 space-y-3">
                        <div><label className="text-xs font-medium text-[#5B6474]">Nama *</label>
                            <Input value={editCatalogForm.data.name} onChange={(e) => editCatalogForm.setData('name', e.target.value)} style={{ marginTop: 4 }} /></div>
                        <div className="grid grid-cols-2 gap-3">
                            <div><label className="text-xs font-medium text-[#5B6474]">Jenis</label>
                                <SearchableSelect
                                    value={editCatalogForm.data.kind}
                                    options={[
                                        { value: 'pendapatan', label: 'Pendapatan' },
                                        { value: 'biaya', label: 'Biaya' },
                                    ]}
                                    onChange={(value) => editCatalogForm.setData('kind', value)}
                                /></div>
                            <div><label className="text-xs font-medium text-[#5B6474]">Harga Default *</label>
                                <PriceInput value={editCatalogForm.data.default_price} onChange={(e) => editCatalogForm.setData('default_price', e.target.value)} /></div>
                        </div>
                    </div>
                    <div className="mt-5 flex justify-end gap-3">
                        <SecondaryButton onClick={() => setModal(null)}>Batal</SecondaryButton>
                        <PrimaryButton type="submit" disabled={editCatalogForm.processing}>Simpan</PrimaryButton>
                    </div>
                </form>
            </Modal>

            <Modal show={modal === 'editCategory'} onClose={() => setModal(null)} maxWidth="md">
                <form onSubmit={submitEditCategory} className="p-6">
                    <h2 className="text-lg font-semibold text-[#111827]">Edit Kategori - {editCategory?.code}</h2>
                    <div className="mt-4 space-y-3">
                        <div><label className="text-xs font-medium text-[#5B6474]">Nama *</label>
                            <Input value={editCategoryForm.data.name} onChange={(e) => editCategoryForm.setData('name', e.target.value)} style={{ marginTop: 4 }} /></div>
                        <div className="grid grid-cols-2 gap-3">
                            <div><label className="text-xs font-medium text-[#5B6474]">Kelompok</label>
                                <SearchableSelect
                                    value={editCategoryForm.data.group_code}
                                    options={['A', 'B', 'C', 'D', 'E', 'F', 'G'].map((value) => ({
                                        value,
                                        label: value,
                                    }))}
                                    onChange={(value) => editCategoryForm.setData('group_code', value)}
                                /></div>
                            <div><label className="text-xs font-medium text-[#5B6474]">Urutan</label>
                                <NumericInput value={editCategoryForm.data.sort} onChange={(e) => editCategoryForm.setData('sort', e.target.value)} /></div>
                        </div>
                    </div>
                    <div className="mt-5 flex justify-end gap-3">
                        <SecondaryButton onClick={() => setModal(null)}>Batal</SecondaryButton>
                        <PrimaryButton type="submit" disabled={editCategoryForm.processing}>Simpan</PrimaryButton>
                    </div>
                </form>
            </Modal>

            <Modal show={modal === 'addCategory'} onClose={() => setModal(null)} maxWidth="md">
                <form onSubmit={submitAddCategory} className="p-6">
                    <h2 className="text-lg font-semibold text-[#111827]">Tambah Kategori Dokumen</h2>
                    <div className="mt-4 space-y-3">
                        <div><label className="text-xs font-medium text-[#5B6474]">Kode *</label>
                            <Input value={addCategoryForm.data.code} onChange={(e) => addCategoryForm.setData('code', e.target.value)} placeholder="mis. H1" style={{ marginTop: 4 }} /></div>
                        <div><label className="text-xs font-medium text-[#5B6474]">Nama *</label>
                            <Input value={addCategoryForm.data.name} onChange={(e) => addCategoryForm.setData('name', e.target.value)} style={{ marginTop: 4 }} /></div>
                        <div className="grid grid-cols-2 gap-3">
                            <div><label className="text-xs font-medium text-[#5B6474]">Kelompok</label>
                                <SearchableSelect
                                    value={addCategoryForm.data.group_code}
                                    options={['A', 'B', 'C', 'D', 'E', 'F', 'G'].map((value) => ({
                                        value,
                                        label: value,
                                    }))}
                                    onChange={(value) => addCategoryForm.setData('group_code', value)}
                                /></div>
                            <div><label className="text-xs font-medium text-[#5B6474]">Urutan</label>
                                <NumericInput value={addCategoryForm.data.sort} onChange={(e) => addCategoryForm.setData('sort', e.target.value)} /></div>
                        </div>
                    </div>
                    <div className="mt-5 flex justify-end gap-3">
                        <SecondaryButton onClick={() => setModal(null)}>Batal</SecondaryButton>
                        <PrimaryButton type="submit" disabled={addCategoryForm.processing}>Simpan Kategori</PrimaryButton>
                    </div>
                </form>
            </Modal>

            <Modal show={modal === 'editTemplate'} onClose={() => setModal(null)} maxWidth="md">
                <form onSubmit={submitEditTemplate} className="p-6">
                    <h2 className="text-lg font-semibold text-[#111827]">Edit Template - {editTemplate?.code}</h2>
                    <div className="mt-4 space-y-3">
                        <div><label className="text-xs font-medium text-[#5B6474]">Nama *</label>
                            <Input value={editTemplateForm.data.name} onChange={(e) => editTemplateForm.setData('name', e.target.value)} style={{ marginTop: 4 }} /></div>
                        <div><label className="text-xs font-medium text-[#5B6474]">Pola Nomor Terbit</label>
                            <Input value={editTemplateForm.data.numbering_pattern} onChange={(e) => editTemplateForm.setData('numbering_pattern', e.target.value)} className="font-mono" style={{ marginTop: 4 }} /></div>
                        <div><label className="text-xs font-medium text-[#5B6474]">Pola Nomor Arsip</label>
                            <Input value={editTemplateForm.data.archive_pattern} onChange={(e) => editTemplateForm.setData('archive_pattern', e.target.value)} className="font-mono" style={{ marginTop: 4 }} /></div>
                        <label className="flex items-center gap-2 text-sm">
                            <input type="checkbox" checked={editTemplateForm.data.enabled} onChange={(e) => editTemplateForm.setData('enabled', e.target.checked)} className="rounded border-[#E3E8F0] text-[#BA0C2F] focus:ring-[#BA0C2F]" />
                            Template aktif (muncul di form penerbitan)
                        </label>
                    </div>
                    <div className="mt-5 flex justify-end gap-3">
                        <SecondaryButton onClick={() => setModal(null)}>Batal</SecondaryButton>
                        <PrimaryButton type="submit" disabled={editTemplateForm.processing}>Simpan</PrimaryButton>
                    </div>
                </form>
            </Modal>

            <ConfirmModal
                show={!!confirmDel}
                title={confirmDel?.url.includes('/users/') ? (isDirectManager ? 'Hapus akun pengguna?' : 'Ajukan penghapusan akun?') : 'Hapus data ini?'}
                confirmLabel={confirmDel?.url.includes('/users/') ? (isDirectManager ? 'Ya, hapus' : 'Ajukan ke Developer') : 'Ya, hapus'}
                message={confirmDel ? (confirmDel.url.includes('/users/') ? `${confirmDel.label}: ${confirmDel.note ?? 'Penghapusan akun akan diajukan kepada Developer.'}` : `${confirmDel.label} akan dihapus. ${confirmDel.note ?? 'Diblokir bila masih dipakai transaksi aktif.'}`) : ''}
                processing={busy}
                onClose={() => setConfirmDel(null)}
                onConfirm={() => {
                    if (!confirmDel) return;
                    setBusy(true);
                    router.delete(confirmDel.url, { preserveScroll: true, onFinish: () => { setBusy(false); setConfirmDel(null); } });
                }}
            />
        </AuthenticatedLayout>
    );
}
