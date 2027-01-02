<?php

namespace App\Services;

use App\Models\Permission;
use Illuminate\Support\Facades\Cache;

/**
 * Katalog izin kanonik (satu-satunya sumber daftar permission).
 *
 * Role perusahaan: direktur, administrator, hr, inventory, kepala_operasional, finance, kapten.
 * Role developer terpisah (tidak tampil di matriks RBAC, hak penuh saat DEV_MODE aktif).
 * Hak batch export/download HANYA milik developer (tidak pernah masuk default role perusahaan).
 *
 * Perubahan akun & hak akses role TIDAK diterapkan langsung oleh Administrator/Direktur;
 * keduanya mengajukan permintaan yang hanya dapat disetujui oleh Developer.
 */
class PermissionCatalog
{
    /** @var array<string, true>|null */
    private static ?array $codes = null;

    /** Izin yang khusus milik Developer (tidak boleh dimiliki role perusahaan). */
    public const DEVELOPER_ONLY = [
        'reports.batch_export',
        'documents.batch_download',
    ];

    public static function isInitialized(): bool
    {
        return Cache::remember('rbac.initialized', 60, fn () => Permission::query()->exists());
    }

    public static function flushInitCache(): void
    {
        Cache::forget('rbac.initialized');
    }

    /**
     * Semua izin: [code, label, module, action, description]
     *
     * @return list<array{code: string, label: string, module: string, action: string, description: string|null}>
     */
    public static function all(): array
    {
        $menu = fn (string $code, string $label) => [$code, $label, 'menu', 'special', 'Akses tampilnya menu di sidebar'];

        $items = [
            // --- Akses menu (route-level) ---
            $menu('menu.dashboard', 'Menu Dashboard'),
            $menu('menu.fleet', 'Menu Fleet Management'),
            $menu('menu.documents', 'Menu Document Center'),
            $menu('menu.voyages', 'Menu Voyage Management'),
            $menu('menu.operations', 'Menu Operations'),
            $menu('menu.approvals', 'Menu Approvals'),
            $menu('menu.finance', 'Menu Keuangan'),
            $menu('menu.inventory', 'Menu Inventory'),
            $menu('menu.item_requests', 'Menu Permintaan Barang'),
            $menu('menu.bbm', 'Menu BBM'),
            $menu('menu.hr', 'Menu SDM & Karyawan'),
            $menu('menu.payroll', 'Menu Payroll'),
            $menu('menu.attendance', 'Menu Absensi'),
            $menu('menu.analytics', 'Menu Analytics'),
            $menu('menu.reports', 'Menu Laporan'),
            $menu('menu.audit', 'Menu Audit & Akun'),
            $menu('menu.settings', 'Menu Pengaturan'),
            $menu('menu.notifications', 'Menu Notifikasi'),

            // --- Armada ---
            ['fleet.view', 'Armada: lihat', 'fleet', 'view', 'Melihat daftar & detail kapal'],
            ['fleet.create', 'Armada: tambah kapal', 'fleet', 'create', 'Membuat kapal baru'],
            ['fleet.update', 'Armada: ubah kapal', 'fleet', 'update', 'Mengubah data kapal (termasuk posisi manual)'],

            // --- Dokumen ---
            ['documents.view', 'Dokumen: lihat', 'documents', 'view', 'Melihat arsip dokumen'],
            ['documents.upload', 'Dokumen: unggah', 'documents', 'create', 'Mengunggah dokumen baru'],
            ['documents.update', 'Dokumen: ubah', 'documents', 'update', 'Mengubah metadata / versi dokumen'],
            ['documents.submit', 'Dokumen: kirim periksa', 'documents', 'special', 'Mengirim dokumen untuk pemeriksaan'],
            ['documents.verify', 'Dokumen: verifikasi', 'documents', 'special', 'Setujui / revisi / tolak dokumen (Direktur)'],
            ['documents.void', 'Dokumen: batalkan terbit', 'documents', 'special', 'Membatalkan dokumen terbit (void, nomor tidak dipakai ulang)'],
            ['documents.generate', 'Dokumen: terbitkan (PDF/Excel)', 'documents', 'special', 'Menerbitkan SPAL/invoice/keagenan/surat dari template'],
            ['documents.batch_download', 'Dokumen: batch download (khusus Developer)', 'documents', 'batch', 'Mengunduh banyak dokumen dalam satu ZIP - HANYA Developer'],

            // --- Voyage ---
            ['voyages.view', 'Voyage: lihat', 'voyages', 'view', 'Melihat daftar & detail perjalanan'],
            ['voyages.create', 'Voyage: buat', 'voyages', 'create', 'Membuat perjalanan baru'],
            ['voyages.update', 'Voyage: ubah', 'voyages', 'update', 'Mengubah data perjalanan (DSR, data penumpang, dll.)'],
            ['voyages.transition', 'Voyage: ubah status', 'voyages', 'special', 'Transisi 13 status (gate server tetap berlaku)'],
            ['voyages.approve', 'Voyage: persetujuan', 'voyages', 'special', 'Persetujuan internal & konfirmasi eksternal'],

            // --- Operasional ---
            ['operations.manage', 'Operasional: kelola', 'operations', 'manage', 'Kondisi, servis, BBM, posisi manual'],

            // --- Keuangan ---
            ['finance.manage', 'Keuangan: kelola', 'finance', 'manage', 'Invoice, bill, bayar, jurnal'],
            ['finance.view-balances', 'Keuangan: lihat saldo', 'finance', 'special', 'Melihat total saldo kas & bank perusahaan'],
            ['finance.view', 'Keuangan: lihat modul', 'finance', 'view', 'Melihat tab keuangan'],
            ['finance.invoice', 'Keuangan: invoice', 'finance', 'create', 'Membuat & menerbitkan invoice'],
            ['finance.payment', 'Keuangan: pembayaran', 'finance', 'create', 'Mencatat penerimaan / pembayaran'],
            ['finance.journal', 'Keuangan: jurnal manual', 'finance', 'update', 'Membuat / mengedit jurnal manual'],

            // --- Inventaris ---
            ['inventory.view', 'Inventaris: lihat', 'inventory', 'view', 'Melihat stok & aset'],
            ['inventory.manage', 'Inventaris: kelola', 'inventory', 'manage', 'Katalog, stok opname, mutasi stok'],

            // --- Permintaan Barang (PO kapal/awak) ---
            ['item_requests.view', 'Permintaan Barang: lihat', 'item_requests', 'view', 'Melihat daftar permintaan barang (kapten hanya permintaan sendiri)'],
            ['item_requests.create', 'Permintaan Barang: buat', 'item_requests', 'create', 'Mengajukan permintaan barang baru'],
            ['item_requests.approve_atasan', 'Permintaan Barang: setujui', 'item_requests', 'special', 'Menyetujui / menolak permintaan barang (satu tahap persetujuan; Kepala Operasional)'],
            ['item_requests.approve', 'Permintaan Barang: setujui', 'item_requests', 'special', 'Menyetujui / menolak permintaan barang (satu tahap persetujuan; Direktur/Administrator)'],
            ['item_requests.fulfill', 'Permintaan Barang: tindak lanjut', 'item_requests', 'special', 'Memproses pemenuhan barang dari stok gudang (Inventory/Direktur/Administrator)'],

            // --- BBM (modul tersendiri) ---
            ['bbm.view', 'BBM: lihat', 'bbm', 'view', 'Melihat produk, stok, dan laporan transaksi BBM'],
            ['bbm.manage', 'BBM: kelola', 'bbm', 'manage', 'Kelola produk BBM, POS penjualan/pembelian, dan pembatalan transaksi'],

            // --- SDM / Karyawan ---
            ['hr.view', 'SDM: lihat', 'hr', 'view', 'Melihat modul SDM'],
            ['hr.crew', 'SDM: kelola karyawan & awak', 'hr', 'manage', 'Data karyawan, awak, penempatan, cuti, training'],
            ['hr.payroll', 'SDM: payroll', 'hr', 'manage', 'Generate & posting payroll'],

            // --- Hours of Rest ---
            ['hor.view', 'Hours of Rest: lihat', 'hours_of_rest', 'view', 'Melihat register jam istirahat awak'],
            ['hor.manage', 'Hours of Rest: kelola', 'hours_of_rest', 'manage', 'Mencatat & menyinkronkan jam istirahat awak'],

            // --- Laporan & audit ---
            ['reports.view', 'Laporan: lihat', 'reports', 'view', 'Melihat laporan'],
            ['reports.export', 'Laporan: ekspor individual', 'reports', 'export', 'Ekspor satu laporan (PDF/Excel)'],
            ['reports.batch_export', 'Laporan: batch export (khusus Developer)', 'reports', 'batch', 'Mengekspor banyak laporan dalam satu ZIP - HANYA Developer'],
            ['audit.view', 'Jejak Audit: lihat', 'audit', 'view', 'Melihat jejak audit, riwayat login & batch export'],

            // --- Pengaturan & akun ---
            ['settings.view', 'Pengaturan: lihat', 'settings', 'view', 'Membuka halaman Pengaturan (lihat daftar akun & role)'],
            ['settings.users', 'Pengaturan: ajukan perubahan akun', 'settings', 'manage', 'Mengajukan penambahan / perubahan / penghapusan akun kepada Developer'],
            ['settings.templates', 'Pengaturan: template & nomor', 'settings', 'manage', 'Template dokumen, kategori & pola nomor surat'],
            ['settings.rbac', 'Pengaturan: ajukan perubahan role', 'settings', 'manage', 'Mengajukan perubahan hak akses role kepada Developer'],

            // --- Sinkronisasi maritim ---
            ['sync.offline', 'Sinkronisasi: mode offline', 'sync', 'special', 'Memakai mode offline (outbox) & menyinkronkan ke kantor'],
            ['sync.conflicts', 'Sinkronisasi: kelola konflik', 'sync', 'manage', 'Melihat & menyelesaikan konflik sinkronisasi kapal vs kantor'],
        ];

        return array_map(
            fn (array $p) => [
                'code' => $p[0],
                'label' => $p[1],
                'module' => $p[2],
                'action' => $p[3],
                'description' => $p[4],
            ],
            $items
        );
    }

    /** @return array<string, true> */
    public static function codes(): array
    {
        return self::$codes ??= array_column(self::all(), null, 'code');
    }

    public static function isManaged(string $ability): bool
    {
        return isset(self::codes()[$ability]);
    }

    public static function isDeveloperOnly(string $ability): bool
    {
        return in_array($ability, self::DEVELOPER_ONLY, true);
    }

    /** Semua kode izin perusahaan (tanpa izin khusus Developer). @return list<string> */
    public static function companyCodes(): array
    {
        return array_values(array_filter(
            array_column(self::all(), 'code'),
            fn (string $code) => ! in_array($code, self::DEVELOPER_ONLY, true),
        ));
    }

    /**
     * Default grant per role perusahaan (Developer tidak memakai pivot - bypass saat DEV_MODE).
     *
     * @return array<string, list<string>> role slug => kode izin
     */
    public static function defaults(): array
    {
        // Direktur & Administrator: akses modul bisnis penuh seperti Direktur, TANPA izin batch
        // (khusus Developer). Keduanya dapat MENGAJUKAN perubahan akun/role; penerapan tetap
        // hanya oleh Developer.
        $direktur = self::companyCodes();
        $administrator = $direktur;

        return [
            'direktur' => $direktur,

            // Administrator memiliki akses seperti Direktur (semua modul bisnis & pengajuan).
            'administrator' => $administrator,

            // HR: SDM, absensi, payroll, dokumen kepegawaian, laporan SDM/dokumen.
            'hr' => [
                'menu.dashboard', 'menu.documents', 'menu.hr', 'menu.payroll',
                'menu.attendance', 'menu.analytics', 'menu.reports', 'menu.notifications',
                'hr.view', 'hr.crew', 'hr.payroll',
                'hor.view', 'hor.manage',
                'documents.view', 'documents.upload', 'documents.update', 'documents.submit',
                'reports.view', 'reports.export',
                'sync.offline', 'sync.conflicts',
            ],

            // Inventory: stok gudang & kapal, dokumen pengadaan, laporan inventory, serta modul BBM.
            'inventory' => [
                'menu.dashboard', 'menu.fleet', 'menu.documents', 'menu.inventory', 'menu.item_requests', 'menu.bbm',
                'menu.analytics', 'menu.reports', 'menu.notifications',
                'fleet.view',
                'inventory.view', 'inventory.manage',
                'item_requests.view', 'item_requests.fulfill',
                'bbm.view', 'bbm.manage',
                'documents.view', 'documents.upload', 'documents.update', 'documents.submit',
                'reports.view', 'reports.export',
                'sync.offline', 'sync.conflicts',
            ],

            // Kepala Operasional: armada, voyage, operasional pelayaran, monitoring inventory & BBM.
            'kepala_operasional' => [
                'menu.dashboard', 'menu.fleet', 'menu.documents', 'menu.voyages',
                'menu.operations', 'menu.inventory', 'menu.item_requests', 'menu.bbm', 'menu.analytics', 'menu.reports',
                'menu.notifications',
                'fleet.view', 'fleet.create', 'fleet.update',
                'documents.view', 'documents.upload', 'documents.update', 'documents.submit',
                'voyages.view', 'voyages.create', 'voyages.update', 'voyages.transition',
                'operations.manage',
                'inventory.view', 'bbm.view',
                'item_requests.view', 'item_requests.approve_atasan',
                'reports.view', 'reports.export',
                'hor.view',
                'sync.offline', 'sync.conflicts',
            ],

            // Finance: keuangan, invoice, piutang, hutang, kas, bank, jurnal, analitik keuangan.
            'finance' => [
                'menu.dashboard', 'menu.finance', 'menu.documents', 'menu.analytics',
                'menu.reports', 'menu.notifications',
                'finance.view', 'finance.manage', 'finance.view-balances',
                'finance.invoice', 'finance.payment', 'finance.journal',
                'documents.view', 'documents.generate', 'documents.upload', 'documents.update', 'documents.submit',
                'reports.view', 'reports.export',
                'sync.offline', 'sync.conflicts',
            ],

            // Kapten / Awak Kapal: dashboard, notifikasi, perjalanan yang ditugaskan, & permintaan barang milik sendiri.
            'kapten' => [
                'menu.dashboard', 'menu.voyages', 'menu.item_requests', 'menu.notifications',
                'voyages.view', 'item_requests.view', 'item_requests.create',
            ],

            // Developer tidak memakai pivot default: hak penuh + batch saat DEV_MODE aktif.
            'developer' => ['*'],
        ];
    }
}
