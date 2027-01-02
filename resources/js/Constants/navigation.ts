import {
    Anchor,
    BookOpen,
    Boxes,
    CalendarCheck,
    ChartNoAxesCombined,
    ClipboardCheck,
    Cog,
    FileStack,
    Fuel,
    Gauge,
    Landmark,
    LayoutDashboard,
    ScrollText,
    Ship,
    ShoppingCart,
    Terminal,
    Users,
    WalletCards,
    type LucideIcon,
} from 'lucide-react';

export interface NavItem {
    href: string;
    label: string;
    icon: LucideIcon;
    /** Kode izin menu.* yang diperlukan untuk melihat modul. */
    permission?: string;
    /** Hanya tampil untuk akun ber-role Developer. */
    dev?: boolean;
}

/**
 * Urutan modul mengikuti alur kerja bisnis dari awal (persiapan armada & SDM)
 * sampai akhir (operasional pelayaran, keuangan, pelaporan, administrasi sistem).
 * Label menggunakan Bahasa Indonesia yang konsisten; istilah teknis yang sudah
 * umum di operasional pelayaran (BBM, Payroll, Dashboard) tetap dipertahankan.
 */
export const NAV_ITEMS: NavItem[] = [
    { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, permission: 'menu.dashboard' },

    // Persiapan & kepatuhan
    { href: '/armada', label: 'Armada Kapal', icon: Ship, permission: 'menu.fleet' },
    { href: '/dokumen', label: 'Dokumen', icon: FileStack, permission: 'menu.documents' },

    // Operasional pelayaran
    { href: '/perjalanan', label: 'Perjalanan Kapal', icon: Anchor, permission: 'menu.voyages' },
    { href: '/operasional', label: 'Operasional', icon: Gauge, permission: 'menu.operations' },
    { href: '/inventory', label: 'Inventory', icon: Boxes, permission: 'menu.inventory' },
    { href: '/permintaan-barang', label: 'Permintaan Barang', icon: ShoppingCart, permission: 'menu.item_requests' },
    { href: '/bbm', label: 'BBM', icon: Fuel, permission: 'menu.bbm' },
    { href: '/persetujuan', label: 'Persetujuan', icon: ClipboardCheck, permission: 'menu.approvals' },

    // SDM & payroll
    { href: '/sdm', label: 'SDM & Karyawan', icon: Users, permission: 'menu.hr' },
    { href: '/absensi', label: 'Absensi', icon: CalendarCheck, permission: 'menu.attendance' },
    { href: '/payroll', label: 'Payroll', icon: WalletCards, permission: 'menu.payroll' },

    // Keuangan & analitik
    { href: '/keuangan', label: 'Keuangan', icon: Landmark, permission: 'menu.finance' },
    { href: '/analytics', label: 'Analitik', icon: ChartNoAxesCombined, permission: 'menu.analytics' },
    { href: '/laporan', label: 'Laporan', icon: ScrollText, permission: 'menu.reports' },

    // Administrasi sistem
    { href: '/audit', label: 'Audit & Akun', icon: BookOpen, permission: 'menu.audit' },
    { href: '/pengaturan', label: 'Pengaturan', icon: Cog, permission: 'menu.settings' },
    { href: '/developer', label: 'Developer', icon: Terminal, dev: true },
];

export const ROLE_LABELS: Record<string, string> = {
    direktur: 'Direktur',
    administrator: 'Administrator',
    hr: 'HR',
    inventory: 'Inventory',
    bbm: 'BBM',
    kepala_operasional: 'Kepala Operasional',
    finance: 'Finance',
    kapten: 'Kapten / Awak Kapal',
    developer: 'Developer',
};

export function visibleNavItems(userRoles: string[], permissions: string[] = []): NavItem[] {
    const isDeveloperRole = userRoles.includes('developer');

    return NAV_ITEMS.filter((item) => {
        if (item.dev) {
            return isDeveloperRole;
        }

        return Boolean(item.permission && permissions.includes(item.permission));
    });
}

export interface NavGroup {
    key: string;
    label: string;
    items: NavItem[];
}

/** Kelompok menu sidebar berdasarkan tahapan alur kerja bisnis. */
export const NAV_GROUP_DEFS: Array<{ key: string; label: string; hrefs: string[] }> = [
    { key: 'utama', label: 'Utama', hrefs: ['/dashboard'] },
    { key: 'persiapan', label: 'Persiapan & Kepatuhan', hrefs: ['/armada', '/dokumen'] },
    { key: 'operasional', label: 'Operasional Pelayaran', hrefs: ['/perjalanan', '/operasional', '/inventory', '/permintaan-barang', '/bbm', '/persetujuan'] },
    { key: 'sdm', label: 'SDM & Payroll', hrefs: ['/sdm', '/absensi', '/payroll'] },
    { key: 'keuangan', label: 'Keuangan & Analitik', hrefs: ['/keuangan', '/analytics', '/laporan'] },
    { key: 'sistem', label: 'Administrasi Sistem', hrefs: ['/audit', '/pengaturan', '/developer'] },
];

export function visibleNavGroups(userRoles: string[], permissions: string[] = []): NavGroup[] {
    const visible = visibleNavItems(userRoles, permissions);
    const byHref = new Map(visible.map((item) => [item.href, item]));

    return NAV_GROUP_DEFS
        .map((group) => ({
            key: group.key,
            label: group.label,
            items: group.hrefs
                .map((href) => byHref.get(href))
                .filter((item): item is NavItem => Boolean(item)),
        }))
        .filter((group) => group.items.length > 0);
}

/** Cari item navigasi yang paling sesuai dengan URL aktif (untuk breadcrumb topbar). */
export function findActiveNav(url: string, userRoles: string[], permissions: string[] = []): NavItem | null {
    const path = (url.split('?')[0] ?? '').replace(/\/+$/, '') || '/';
    return (
        visibleNavItems(userRoles, permissions)
            .filter((item) => path === item.href || path.startsWith(item.href + '/'))
            .sort((a, b) => b.href.length - a.href.length)[0] ?? null
    );
}

// label status (pusat, dipakai seluruh UI)
export const VOYAGE_STATUS_LABELS: Record<string, string> = {
    draft: 'Draf',
    planned: 'Direncanakan',
    document_preparation: 'Persiapan Dokumen',
    internal_review: 'Pemeriksaan Internal',
    awaiting_external_approval: 'Menunggu Persetujuan Eksternal',
    voyage_closure: 'Penutupan Perjalanan',
    standby_bbm: 'Standby di Area Pengisian BBM',
    filling_bbm: 'Proses Pengisian BBM',
    to_vessel_point: 'Selesai Pengisian BBM / Menuju Titik Vessel',
    filling_vessel: 'Pengisian Vessel',
    document_bbm: 'Perlengkapan Dokumen BBM',
    document_voyage: 'Perlengkapan Dokumen Perjalanan',
    ready_for_departure: 'Siap Berangkat',
    departed: 'Berangkat',
    in_transit: 'Dalam Pelayaran',
    arrived: 'Tiba',
    to_unloading_point: 'Menuju Titik Bongkar/Muat',
    anchored: 'Titik Berlabuh',
    completed: 'Selesai',
    delayed: 'Tertunda',
    cancelled: 'Dibatalkan',
};

export function voyageStatusLabel(status?: string | null, options?: Array<{ code: string; label: string }>, fallback?: string | null): string {
    if (!status) return '-';
    const custom = options?.find((option) => option.code === status)?.label;
    return custom ?? VOYAGE_STATUS_LABELS[status] ?? fallback ?? status.replaceAll('_', ' ');
}

export const VERIFICATION_STATUS_LABELS: Record<string, string> = {
    missing: 'Belum Ada',
    draft: 'Draf',
    uploaded: 'Terunggah',
    under_review: 'Dalam Tinjauan',
    revision_required: 'Perlu Revisi',
    verified: 'Terverifikasi',
    rejected: 'Ditolak',
    archived: 'Diarsipkan',
};

export const VALIDITY_LABELS: Record<string, string> = {
    normal: 'Normal',
    expiring_soon: 'Mendekati Kedaluwarsa',
    expired: 'Kedaluwarsa',
    no_expiry: 'Tanpa Masa Berlaku',
};
