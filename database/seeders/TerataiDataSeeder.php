<?php

namespace Database\Seeders;

use App\Enums\CrewMovementType;
use App\Enums\CrewRank;
use App\Enums\VoyageEventType;
use App\Models\Account;
use App\Models\AccountChangeRequest;
use App\Models\Approval;
use App\Models\Asset;
use App\Models\AssetDepreciation;
use App\Models\Attendance;
use App\Models\AuditLog;
use App\Models\BatchExportLog;
use App\Models\Bill;
use App\Models\BillPayment;
use App\Models\BbmProduct;
use App\Models\BbmTransaction;
use App\Models\Budget;
use App\Models\BudgetLine;
use App\Models\CashAccount;
use App\Models\CashTransaction;
use App\Models\Company;
use App\Models\Crew;
use App\Models\CrewAssignment;
use App\Models\CrewCertificate;
use App\Models\CrewMovement;
use App\Models\Customer;
use App\Models\Document;
use App\Models\DocumentCategory;
use App\Models\DocumentRequirement;
use App\Models\DocumentTemplate;
use App\Models\DocumentVersion;
use App\Models\EmployeeAdvance;
use App\Models\FuelLog;
use App\Models\HoursOfRestLog;
use App\Models\InventoryBalance;
use App\Models\InventoryBatch;
use App\Models\InventoryItem;
use App\Models\InventoryMovement;
use App\Models\Invoice;
use App\Models\InvoiceItem;
use App\Models\JournalEntry;
use App\Models\LeaveRequest;
use App\Models\LoginHistory;
use App\Models\Notification;
use App\Models\OfficeEmployee;
use App\Models\Payment;
use App\Models\PaymentSchedule;
use App\Models\PayrollPeriod;
use App\Models\PoItem;
use App\Models\PurchaseOrder;
use App\Models\Role;
use App\Models\Service;
use App\Models\ServiceCatalog;
use App\Models\ServiceItem;
use App\Models\Setting;
use App\Models\SijilRequest;
use App\Models\Supplier;
use App\Models\Training;
use App\Models\User;
use App\Models\Vessel;
use App\Models\VesselCondition;
use App\Models\VesselPosition;
use App\Models\VesselRelationship;
use App\Models\Voyage;
use App\Models\VoyageCargo;
use App\Models\WithholdingTax;
use App\Enums\CrewOffReason;
use App\Services\AuditService;
use App\Services\CrewComplianceService;
use App\Services\DocumentArchiveService;
use App\Services\DocumentCompletenessService;
use App\Services\FuelAnalysisService;
use App\Services\JournalService;
use App\Services\PayrollService;
use App\Services\ReminderService;
use App\Services\VoyageWorkflowService;
use Illuminate\Database\Seeder;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

/**
 * Seeder awal Teratai Sejahtera Line:
 * - Tepat 6 akun (5 perusahaan + 1 Developer terpisah)
 * - Tepat 2 kapal: 1 Tugboat (TB Syukur 01) + 1 Tongkang (BG Syukur 03)
 * - Tepat 18 kategori dokumen
 * - Seluruh data turunan konsisten mengikuti kedua kapal tersebut.
 */
class TerataiDataSeeder extends Seeder
{
    private const COMPANY = 'PT Teratai Sejahtera Line';

    /** @var array<string, User> */
    private array $users = [];

    private Vessel $tug;

    private Vessel $barge;

    public function run(): void
    {
        $this->seedRolesAndUsers();
        $this->call(RbacPermissionSeeder::class);
        $this->seedCompanyAndSettings();
        $this->seedDocumentCategories();
        $this->seedDocumentRequirements();
        $this->seedFinanceMaster();
        $this->seedDocumentTemplates();
        $this->seedFleet();
        $this->seedDocuments();
        $this->seedInventory();
        $this->seedHr();
        $this->seedAssets();
        $this->seedMasterFinanceParties();
        $this->seedVoyages();
        $this->seedOperationalHistory();
        $this->seedFinanceHistory();
        $this->seedPayrollHistory();
        $this->seedOperationalExtras();
        $this->seedAssetDepreciations();
        $this->seedTaxPayments();
        $this->seedDocumentApprovals();
        $this->seedAccountGovernance();
        $this->seedAuditTrail();

        Auth::logout();
        app(ReminderService::class)->sync();
    }

    // =====================================================================
    // AKUN & ROLE
    // =====================================================================

    private function seedRolesAndUsers(): void
    {
        $roles = [
            ['slug' => 'direktur', 'name' => 'Direktur'],
            ['slug' => 'administrator', 'name' => 'Administrator'],
            ['slug' => 'operasional', 'name' => 'Operasional'],
            ['slug' => 'finance', 'name' => 'Finance'],
            ['slug' => 'hr_inventory', 'name' => 'HR / Inventory'],
            ['slug' => 'developer', 'name' => 'Developer'],
        ];

        foreach ($roles as $role) {
            Role::updateOrCreate(['slug' => $role['slug']], $role);
        }

        // Kredensial testing lokal (file di-.gitignore). Password Developer awal = alenkosa123.
        $credPath = base_path('.credentials.local.json');
        // Baca kredensial yang sudah ada (dipetakan per email) agar seed ulang tidak merotasi password.
        $credentials = [];
        if (is_file($credPath)) {
            $decoded = json_decode((string) file_get_contents($credPath), true);
            foreach ((is_array($decoded) ? ($decoded['accounts'] ?? []) : []) as $row) {
                if (! empty($row['email']) && ! empty($row['initial_password'])) {
                    $credentials[$row['email']] = $row['initial_password'];
                }
            }
        }

        $accounts = [
            ['key' => 'direktur', 'name' => 'H. Syarif', 'email' => 'direktur@tsl.co.id', 'role' => 'direktur'],
            ['key' => 'administrator', 'name' => 'Administrator Sistem', 'email' => 'administrator@tsl.co.id', 'role' => 'administrator'],
            ['key' => 'operasional', 'name' => 'Kepala Operasional', 'email' => 'operasional@tsl.co.id', 'role' => 'operasional'],
            ['key' => 'finance', 'name' => 'Staf Keuangan', 'email' => 'finance@tsl.co.id', 'role' => 'finance'],
            ['key' => 'hr_inventory', 'name' => 'HR & Inventory', 'email' => 'hrinventory@tsl.co.id', 'role' => 'hr_inventory'],
            ['key' => 'developer', 'name' => 'Developer Alenkosa', 'email' => 'devtsl@alenkosa.com', 'role' => 'developer'],
        ];

        foreach ($accounts as $acc) {
            if (empty($credentials[$acc['email']])) {
                $password = $acc['role'] === 'developer'
                    ? (string) env('TSL_DEV_PASSWORD', 'alenkosa123')
                    : 'Tsl!'.Str::random(8).'9a'.Str::random(2);
                $credentials[$acc['email']] = $password;
            }
            $password = (string) $credentials[$acc['email']];

            $user = User::updateOrCreate(
                ['email' => $acc['email']],
                [
                    'name' => $acc['name'],
                    'password' => Hash::make($password),
                    'must_change_password' => true,
                    'is_active' => true,
                    'email_verified_at' => now(),
                ]
            );
            $user->roles()->sync([Role::where('slug', $acc['role'])->value('id')]);
            $this->users[$acc['key']] = $user;
        }

        $payload = [
            // catatan: hanya untuk pengujian lokal, JANGAN di-commit (lihat .gitignore)
            'company' => self::COMPANY,
            'generated_at' => now()->toDateTimeString(),
            'note' => 'Kata sandi awal - wajib diganti saat login pertama.',
            'accounts' => [],
        ];
        foreach ($accounts as $acc) {
            $payload['accounts'][] = [
                'role' => Role::where('slug', $acc['role'])->value('name'),
                'name' => $acc['name'],
                'email' => $acc['email'],
                'initial_password' => $credentials[$acc['email']],
            ];
        }
        file_put_contents($credPath, json_encode($payload, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES));
    }

    private function seedCompanyAndSettings(): void
    {
        Company::query()->delete();
        Company::create([
            'company_name' => self::COMPANY,
            'business_license_reference' => 'NIB-TSL-DEMO-0001',
            'npwp' => '00.000.000.0-000.000',
            'address' => 'Jl. Mulawarman No. 23, Samarinda, Kalimantan Timur',
            'city' => 'Samarinda',
            'phone' => '(0541) 731034',
            'email' => 'admin@tertaisejahteraline.co.id',
        ]);

        $settings = [
            ['key' => 'reminder_days', 'value' => '30,14,7,0', 'group' => 'reminder'],
            ['key' => 'demo_label', 'value' => 'DEMO DATA', 'group' => 'general'],
            ['key' => 'internal_approval_required', 'value' => '1', 'group' => 'workflow'],
            ['key' => 'external_approval_requires_evidence', 'value' => '1', 'group' => 'workflow'],
            ['key' => 'readiness_is_internal_indicator', 'value' => '1', 'group' => 'workflow'],
        ];
        foreach ($settings as $s) {
            Setting::updateOrCreate(['key' => $s['key']], $s);
        }
    }

    // =====================================================================
    // KATEGORI & REQUIREMENT DOKUMEN (TEPAT 18 KATEGORI)
    // =====================================================================

    private function seedDocumentCategories(): void
    {
        DocumentCategory::query()->delete();

        $categories = [
            ['code' => 'A1', 'name' => 'Legalitas Perusahaan', 'group_code' => 'A', 'sort' => 1],
            ['code' => 'A2', 'name' => 'Perizinan Usaha', 'group_code' => 'A', 'sort' => 2],
            ['code' => 'A3', 'name' => 'Dokumen Operator & Kepemilikan', 'group_code' => 'A', 'sort' => 3],
            ['code' => 'B1', 'name' => 'Identitas Kapal', 'group_code' => 'B', 'sort' => 4],
            ['code' => 'B2', 'name' => 'Surat Ukur & Pendaftaran', 'group_code' => 'B', 'sort' => 5],
            ['code' => 'C1', 'name' => 'Sertifikat Kelaiklautan', 'group_code' => 'C', 'sort' => 6],
            ['code' => 'C2', 'name' => 'Sertifikat Keselamatan', 'group_code' => 'C', 'sort' => 7],
            ['code' => 'C3', 'name' => 'Pemeriksaan & Docking', 'group_code' => 'C', 'sort' => 8],
            ['code' => 'D1', 'name' => 'Crew List & Keanggotaan', 'group_code' => 'D', 'sort' => 9],
            ['code' => 'D2', 'name' => 'Sertifikat Kompetensi Awak', 'group_code' => 'D', 'sort' => 10],
            ['code' => 'D3', 'name' => 'Kesehatan Awak', 'group_code' => 'D', 'sort' => 11],
            ['code' => 'E1', 'name' => 'Izin & Persetujuan Perjalanan', 'group_code' => 'E', 'sort' => 12],
            ['code' => 'E2', 'name' => 'Manifest & Muatan', 'group_code' => 'E', 'sort' => 13],
            ['code' => 'E3', 'name' => 'Kontrak & Instruksi Pelayaran', 'group_code' => 'E', 'sort' => 14],
            ['code' => 'F1', 'name' => 'Laporan Keberangkatan & Kedatangan', 'group_code' => 'F', 'sort' => 15],
            ['code' => 'F2', 'name' => 'Bukti Bongkar Muat & Penerimaan', 'group_code' => 'F', 'sort' => 16],
            ['code' => 'G1', 'name' => 'Laporan Operasional & Kejadian', 'group_code' => 'G', 'sort' => 17],
            ['code' => 'G2', 'name' => 'Bukti Pemeriksaan', 'group_code' => 'G', 'sort' => 18],
        ];

        foreach ($categories as $category) {
            DocumentCategory::create($category);
        }
    }

    private function seedDocumentRequirements(): void
    {
        $vesselOnly = fn (?array $vesselTypes = null, ?array $navigation = null, ?array $cargo = null) => json_encode(array_filter([
            'vessel_types' => $vesselTypes,
            'navigation_types' => $navigation,
            'cargo_types' => $cargo,
        ]));

        $requirements = [
            // A - Legalitas perusahaan
            ['code' => 'A_NIB', 'name' => 'NIB (Nomor Induk Berusaha)', 'group_code' => 'A', 'applies_to' => 'vessel', 'applicability' => null, 'is_conditional' => false, 'sort' => 1],
            ['code' => 'A_NPWP', 'name' => 'NPWP Badan', 'group_code' => 'A', 'applies_to' => 'vessel', 'applicability' => null, 'is_conditional' => false, 'sort' => 2],
            ['code' => 'A_AKTA', 'name' => 'Akta Pendirian & Perubahan', 'group_code' => 'A', 'applies_to' => 'vessel', 'applicability' => null, 'is_conditional' => false, 'sort' => 3],
            ['code' => 'A_SK_MENKUMHAM', 'name' => 'SK Kemenkumham', 'group_code' => 'A', 'applies_to' => 'vessel', 'applicability' => null, 'is_conditional' => false, 'sort' => 4],
            ['code' => 'A_SIUP', 'name' => 'SIUP / OSS KBLI', 'group_code' => 'A', 'applies_to' => 'vessel', 'applicability' => null, 'is_conditional' => false, 'sort' => 5],
            ['code' => 'A_IZIN_OPERATOR', 'name' => 'Izin Operator / SIUPAL Perusahaan', 'group_code' => 'A', 'applies_to' => 'vessel', 'applicability' => null, 'is_conditional' => false, 'sort' => 6],
            ['code' => 'A_ISO', 'name' => 'Sertifikat ISO (opsional)', 'group_code' => 'A', 'applies_to' => 'vessel', 'applicability' => null, 'is_conditional' => true, 'sort' => 7],
            // B - Identitas kapal
            ['code' => 'B_STKB', 'name' => 'STKB / Surat Tanda Kebangsaan Kapal', 'group_code' => 'B', 'applies_to' => 'vessel', 'applicability' => null, 'is_conditional' => false, 'sort' => 10],
            ['code' => 'B_SURAT_UKUR', 'name' => 'Surat Ukur Kapal', 'group_code' => 'B', 'applies_to' => 'vessel', 'applicability' => null, 'is_conditional' => false, 'sort' => 11],
            ['code' => 'B_AKTA_KEPEMILIKAN', 'name' => 'Akta Kepemilikan Kapal', 'group_code' => 'B', 'applies_to' => 'vessel', 'applicability' => null, 'is_conditional' => false, 'sort' => 12],
            ['code' => 'B_CEK_FISIK', 'name' => 'Surat Keterangan Cek Fisik', 'group_code' => 'B', 'applies_to' => 'vessel', 'applicability' => null, 'is_conditional' => false, 'sort' => 13],
            ['code' => 'B_SHIP_PARTICULARS', 'name' => 'Ship Particulars', 'group_code' => 'B', 'applies_to' => 'vessel', 'applicability' => null, 'is_conditional' => false, 'sort' => 14],
            ['code' => 'B_CALLSIGN', 'name' => 'Keterangan Call Sign & MMSI', 'group_code' => 'B', 'applies_to' => 'vessel', 'applicability' => null, 'is_conditional' => false, 'sort' => 15],
            // C - Sertifikat & keselamatan
            ['code' => 'C_SKL', 'name' => 'Sertifikat Kelayakan Layar (SKL)', 'group_code' => 'C', 'applies_to' => 'vessel', 'applicability' => null, 'is_conditional' => false, 'sort' => 20],
            ['code' => 'C_SART', 'name' => 'Sertifikat Keselamatan Pencarian & Penyelamatan', 'group_code' => 'C', 'applies_to' => 'vessel', 'applicability' => $vesselOnly(['kapal_penumpang']), 'is_conditional' => false, 'sort' => 21],
            ['code' => 'C_FIRE', 'name' => 'Sertifikat Alat Pemadam Kebakaran', 'group_code' => 'C', 'applies_to' => 'vessel', 'applicability' => null, 'is_conditional' => false, 'sort' => 22],
            ['code' => 'C_RADIO', 'name' => 'Sertifikat Radio / GMDSS', 'group_code' => 'C', 'applies_to' => 'vessel', 'applicability' => null, 'is_conditional' => false, 'sort' => 23],
            ['code' => 'C_PEMERIKSAAN_TAHUNAN', 'name' => 'Surat Keterangan Pemeriksaan Tahunan', 'group_code' => 'C', 'applies_to' => 'vessel', 'applicability' => null, 'is_conditional' => false, 'sort' => 24],
            ['code' => 'C_DRYDOCK', 'name' => 'Laporan Drydock / Docking', 'group_code' => 'C', 'applies_to' => 'vessel', 'applicability' => null, 'is_conditional' => false, 'sort' => 25],
            ['code' => 'C_ISPS', 'name' => 'Sertifikat ISPS', 'group_code' => 'C', 'applies_to' => 'vessel', 'applicability' => $vesselOnly(['kapal_penumpang']), 'is_conditional' => true, 'sort' => 26],
            // D - Awak kapal
            ['code' => 'D_CREW_LIST', 'name' => 'Crew List', 'group_code' => 'D', 'applies_to' => 'vessel', 'applicability' => null, 'is_conditional' => false, 'sort' => 30],
            ['code' => 'D_SKK', 'name' => 'Sertifikat Kompetensi (SKK) Awak', 'group_code' => 'D', 'applies_to' => 'vessel', 'applicability' => null, 'is_conditional' => false, 'sort' => 31],
            ['code' => 'D_MEDICAL', 'name' => 'Surat Kesehatan Pelaut (Medical Fitness)', 'group_code' => 'D', 'applies_to' => 'vessel', 'applicability' => null, 'is_conditional' => false, 'sort' => 32],
            ['code' => 'D_BST', 'name' => 'Basic Safety Training (BST)', 'group_code' => 'D', 'applies_to' => 'vessel', 'applicability' => null, 'is_conditional' => false, 'sort' => 33],
            // E - Dokumen perjalanan
            ['code' => 'E_SPB', 'name' => 'Permohonan SPB', 'group_code' => 'E', 'applies_to' => 'voyage', 'applicability' => null, 'is_conditional' => false, 'sort' => 40],
            ['code' => 'E_SURAT_NAKHODA', 'name' => 'Surat Pernyataan Nakhoda', 'group_code' => 'E', 'applies_to' => 'voyage', 'applicability' => null, 'is_conditional' => false, 'sort' => 41],
            ['code' => 'E_MANIFEST', 'name' => 'Manifest', 'group_code' => 'E', 'applies_to' => 'voyage', 'applicability' => null, 'is_conditional' => false, 'sort' => 42],
            ['code' => 'E_INSTRUKSI', 'name' => 'Instruksi Pengangkutan / Pelayaran', 'group_code' => 'E', 'applies_to' => 'voyage', 'applicability' => null, 'is_conditional' => false, 'sort' => 43],
            ['code' => 'E_KONTRAK', 'name' => 'Kontrak Pengangkutan', 'group_code' => 'E', 'applies_to' => 'voyage', 'applicability' => null, 'is_conditional' => false, 'sort' => 44],
            ['code' => 'E_SURAT_MUAT', 'name' => 'Surat Muat', 'group_code' => 'E', 'applies_to' => 'voyage', 'applicability' => null, 'is_conditional' => false, 'sort' => 45],
            ['code' => 'E_BUKTI_TIMBANG', 'name' => 'Bukti Timbang Muatan', 'group_code' => 'E', 'applies_to' => 'voyage', 'applicability' => $vesselOnly(null, null, ['batu_bara', 'semen']), 'is_conditional' => true, 'sort' => 46],
            ['code' => 'E_UJI_MUTU', 'name' => 'Dokumen Uji Mutu Muatan', 'group_code' => 'E', 'applies_to' => 'voyage', 'applicability' => $vesselOnly(null, null, ['batu_bara']), 'is_conditional' => true, 'sort' => 47],
            ['code' => 'E_MANIFEST_PENUMPANG', 'name' => 'Manifest Penumpang', 'group_code' => 'E', 'applies_to' => 'voyage', 'applicability' => $vesselOnly(['kapal_penumpang']), 'is_conditional' => false, 'sort' => 48],
            ['code' => 'E_REKAP_TIKET', 'name' => 'Rekap Tiket / Reservasi', 'group_code' => 'E', 'applies_to' => 'voyage', 'applicability' => $vesselOnly(['kapal_penumpang']), 'is_conditional' => true, 'sort' => 49],
            // F - Bukti operasional
            ['code' => 'F_LAPORAN_BERANGKAT', 'name' => 'Laporan Keberangkatan', 'group_code' => 'F', 'applies_to' => 'voyage', 'applicability' => null, 'is_conditional' => false, 'sort' => 50],
            ['code' => 'F_LAPORAN_TIBA', 'name' => 'Laporan Kedatangan', 'group_code' => 'F', 'applies_to' => 'voyage', 'applicability' => null, 'is_conditional' => false, 'sort' => 51],
            ['code' => 'F_BUKTI_BONGKAR', 'name' => 'Bukti Bongkar Muat', 'group_code' => 'F', 'applies_to' => 'voyage', 'applicability' => $vesselOnly(['tongkang', 'tugboat']), 'is_conditional' => false, 'sort' => 52],
            ['code' => 'F_BUKTI_TERIMA', 'name' => 'Bukti Penerimaan Muatan (Receipt)', 'group_code' => 'F', 'applies_to' => 'voyage', 'applicability' => $vesselOnly(['tongkang', 'tugboat']), 'is_conditional' => false, 'sort' => 53],
            ['code' => 'F_PENUTUPAN', 'name' => 'Laporan Penutupan Perjalanan', 'group_code' => 'F', 'applies_to' => 'voyage', 'applicability' => null, 'is_conditional' => false, 'sort' => 54],
        ];

        foreach ($requirements as $req) {
            DocumentRequirement::updateOrCreate(['code' => $req['code']], $req);
        }
    }

    // =====================================================================
    // MASTER KEUANGAN & TEMPLATE
    // =====================================================================

    private function seedFinanceMaster(): void
    {
        $accounts = [
            ['code' => '1001', 'name' => 'Kas Tunai', 'type' => 'asset', 'normal_balance' => 'debit', 'is_cash' => true],
            ['code' => '1002', 'name' => 'Bank BRI Operasional', 'type' => 'asset', 'normal_balance' => 'debit', 'is_cash' => true],
            ['code' => '1003', 'name' => 'Bank Mandiri Payroll', 'type' => 'asset', 'normal_balance' => 'debit', 'is_cash' => true],
            ['code' => '1100', 'name' => 'Piutang Usaha', 'type' => 'asset', 'normal_balance' => 'debit', 'is_cash' => false],
            ['code' => '1200', 'name' => 'Persediaan Barang', 'type' => 'asset', 'normal_balance' => 'debit', 'is_cash' => false],
            ['code' => '1300', 'name' => 'Aset Tetap', 'type' => 'asset', 'normal_balance' => 'debit', 'is_cash' => false],
            ['code' => '1399', 'name' => 'Akumulasi Penyusutan', 'type' => 'asset', 'normal_balance' => 'credit', 'is_cash' => false],
            ['code' => '2100', 'name' => 'Hutang Usaha (AP)', 'type' => 'liability', 'normal_balance' => 'credit', 'is_cash' => false],
            ['code' => '2101', 'name' => 'Hutang Pajak', 'type' => 'liability', 'normal_balance' => 'credit', 'is_cash' => false],
            ['code' => '2200', 'name' => 'Hutang Gaji', 'type' => 'liability', 'normal_balance' => 'credit', 'is_cash' => false],
            ['code' => '3000', 'name' => 'Modal Disetor', 'type' => 'equity', 'normal_balance' => 'credit', 'is_cash' => false],
            ['code' => '3100', 'name' => 'Laba Ditahan', 'type' => 'equity', 'normal_balance' => 'credit', 'is_cash' => false],
            ['code' => '4000', 'name' => 'Pendapatan Towing', 'type' => 'revenue', 'normal_balance' => 'credit', 'is_cash' => false],
            ['code' => '4100', 'name' => 'Pendapatan Sewa Tongkang', 'type' => 'revenue', 'normal_balance' => 'credit', 'is_cash' => false],
            ['code' => '4300', 'name' => 'Pendapatan Jasa Lain', 'type' => 'revenue', 'normal_balance' => 'credit', 'is_cash' => false],
            ['code' => '5000', 'name' => 'Beban BBM', 'type' => 'expense', 'normal_balance' => 'debit', 'is_cash' => false],
            ['code' => '5100', 'name' => 'Beban Servis & Pemeliharaan', 'type' => 'expense', 'normal_balance' => 'debit', 'is_cash' => false],
            ['code' => '5200', 'name' => 'Beban Gaji & Upah', 'type' => 'expense', 'normal_balance' => 'debit', 'is_cash' => false],
            ['code' => '5300', 'name' => 'Beban Jasa Assist', 'type' => 'expense', 'normal_balance' => 'debit', 'is_cash' => false],
            ['code' => '5400', 'name' => 'Beban Sewa', 'type' => 'expense', 'normal_balance' => 'debit', 'is_cash' => false],
            ['code' => '5500', 'name' => 'Beban Penyusutan', 'type' => 'expense', 'normal_balance' => 'debit', 'is_cash' => false],
            ['code' => '5600', 'name' => 'Beban Pajak & Retribusi', 'type' => 'expense', 'normal_balance' => 'debit', 'is_cash' => false],
            ['code' => '5900', 'name' => 'Beban Lain-lain', 'type' => 'expense', 'normal_balance' => 'debit', 'is_cash' => false],
        ];
        foreach ($accounts as $account) {
            Account::updateOrCreate(['code' => $account['code']], $account);
        }

        $catalog = [
            ['name' => 'Jasa Towing (Penarikan)', 'kind' => 'pendapatan', 'default_price' => 15000000, 'account_id' => Account::where('code', '4000')->value('id')],
            ['name' => 'Sewa Tongkang', 'kind' => 'pendapatan', 'default_price' => 25000000, 'account_id' => Account::where('code', '4100')->value('id')],
            ['name' => 'Jasa Bongkar Muat', 'kind' => 'pendapatan', 'default_price' => 7500000, 'account_id' => Account::where('code', '4300')->value('id')],
            ['name' => 'Jasa Assist Kolong Jembatan', 'kind' => 'biaya', 'default_price' => 5000000, 'account_id' => Account::where('code', '5300')->value('id')],
            ['name' => 'Drydock / Pengerukan', 'kind' => 'biaya', 'default_price' => 75000000, 'account_id' => Account::where('code', '5100')->value('id')],
            ['name' => 'Sparepart & Suku Cadang', 'kind' => 'biaya', 'default_price' => 2500000, 'account_id' => Account::where('code', '5100')->value('id')],
            ['name' => 'Jasa Bengkel', 'kind' => 'biaya', 'default_price' => 4000000, 'account_id' => Account::where('code', '5100')->value('id')],
            ['name' => 'BBM Solar Marine', 'kind' => 'biaya', 'default_price' => 12500, 'account_id' => Account::where('code', '5000')->value('id')],
            ['name' => 'Sewa Dermaga / Pangkalan', 'kind' => 'biaya', 'default_price' => 10000000, 'account_id' => Account::where('code', '5400')->value('id')],
        ];
        foreach ($catalog as $item) {
            ServiceCatalog::updateOrCreate(['name' => $item['name']], $item);
        }

        $cashAccounts = [
            ['name' => 'Kas Tunai Operasional', 'type' => 'kas', 'account_number' => null, 'account_id' => Account::where('code', '1001')->value('id'), 'balance' => 75000000, 'bank_name' => null, 'account_holder' => self::COMPANY],
            ['name' => 'Bank BRI Operasional', 'type' => 'bank', 'account_number' => '0000-DEMO-TSL-001', 'account_id' => Account::where('code', '1002')->value('id'), 'balance' => 1250000000, 'bank_name' => 'Bank BRI Cab. Samarinda', 'account_holder' => self::COMPANY],
            ['name' => 'Bank Mandiri Payroll', 'type' => 'bank', 'account_number' => '0000-DEMO-TSL-002', 'account_id' => Account::where('code', '1003')->value('id'), 'balance' => 1000000000, 'bank_name' => 'Bank Mandiri', 'account_holder' => self::COMPANY],
        ];
        foreach ($cashAccounts as $ca) {
            CashAccount::updateOrCreate(['name' => $ca['name']], $ca);
        }
    }

    private function seedDocumentTemplates(): void
    {
        if (DocumentTemplate::count() > 0) {
            return;
        }

        $defaults = [
            'bank' => 'Bank BRI Cab. Samarinda - a/c 0000-DEMO-TSL-001 a.n. PT Teratai Sejahtera Line',
            'penandatangan' => 'H. Syarif',
            'jabatan_ttd' => 'Direktur',
            'ppn_rate' => 11,
            'default_pph_rate' => 1.2,
        ];

        $templates = [
            ['SPAL', 'Surat Perjanjian Angkutan Laut', 'kontrak', 'spal', '{seq_raw}/{kode_penyewa}/FC/{kode_kapal}/{bulan_romawi}/{tahun}', 'ARS/SPAL/{tahun}/{seq}', false],
            ['INV_CHARTER', 'Invoice Charter (DP/Pelunasan)', 'invoice', 'invoice_charter', '{seq_raw}/{kode_penyewa}/{kode_kapal}/{bulan_romawi}/{tahun2}', 'ARS/INV/{tahun}/{seq}', false],
            ['KEAGENAN', 'Surat Penunjukan Keagenan', 'surat', 'keagenan', '{seq_raw}/{kode_penyewa}/AG/{bulan_romawi}/{tahun}', 'ARS/AGT/{tahun}/{seq}', false],
            ['PO', 'Purchase Order', 'po', 'po', '{seq}/PO-TSL/TB/{bulan_romawi}/{tahun}', 'ARS/PO/{tahun}/{seq}', false],
            ['LAPORAN_EXPIRY', 'Monthly Document Expiry Report', 'laporan', 'monthly_report', 'LAP-EXP/{bulan_romawi}/{tahun}', null, false],
            ['LAPORAN_ENDORSEMENT', 'Monthly Document Endorsement Report', 'laporan', 'monthly_report', 'LAP-END/{bulan_romawi}/{tahun}', null, false],
            ['MASTER_TRACKER', 'TSL Fleet Master Tracker Export', 'laporan', 'monthly_report', 'TRK/{bulan_romawi}/{tahun}', null, false],
            ['REKAP_NOTA', 'Rekap Nota', 'laporan', 'rekap_nota', 'RN/{bulan_romawi}/{tahun}', null, false],
            ['OUTSTANDING', 'Rencana Pembayaran Outstanding', 'laporan', 'outstanding', 'OUT/{bulan_romawi}/{tahun}', null, false],
            ['SURAT_UMUM', 'Surat Umum (Kop PT Teratai Sejahtera Line)', 'surat', 'generic_letter', '{seq}/TSL/{bulan_romawi}/{tahun}', 'ARS/SU/{tahun}/{seq}', true],
            ['OFF_CREW', 'Surat Pemberhentian Awak Kapal (Mutasi OFF)', 'surat', 'surat_crew', '{seq4}/TSL-OFF/{bulan_romawi}/{tahun}', 'ARS/OFF/{tahun}/{seq}', false],
            ['SIJIL_ON', 'Permohonan Sijil ON/OFF Kesyahbandaran', 'surat', 'surat_crew', '{seq4}/AG/TSL-ADM/{bulan_romawi}/{tahun}', 'ARS/AGT/{tahun}/{seq}', false],
            ['MUTASI_CREW', 'Surat Mutasi Awak Kapal', 'surat', 'surat_crew', '{seq_raw}/TSL-MI/{bulan_romawi}/{tahun}', 'ARS/MI/{tahun}/{seq}', false],
            ['KADET_ON', 'Surat Pengangkatan Taruna (Prala)', 'surat', 'surat_crew', '{seq4}/TSL-KDT/{bulan_romawi}/{tahun}', 'ARS/KDT/{tahun}/{seq}', false],
            ['KADET_OFF', 'Mutasi OFF Kadet (Selesai PK)', 'surat', 'surat_crew', '{seq4}/TSL-KDT-OFF/{bulan_romawi}/{tahun}', 'ARS/KDT/{tahun}/{seq}', false],
            ['KUASA_PKL', 'Surat Kuasa PKL', 'surat', 'surat_crew', '{seq}/TSL/SK-TB.{kode_kapal}/{bulan}/{tahun}', 'ARS/SK/{tahun}/{seq}', false],
        ];

        foreach ($templates as [$code, $name, $kategori, $layout, $pattern, $archive, $generic]) {
            DocumentTemplate::create([
                'code' => $code,
                'name' => $name,
                'kategori' => $kategori,
                'layout_type' => $layout,
                'numbering_pattern' => $pattern,
                'archive_pattern' => $archive,
                'seq_scope' => 'tahunan',
                'seq_last' => 0,
                'archive_seq_last' => 0,
                'enabled' => true,
                'is_generic_letter' => $generic,
                'defaults' => $defaults,
            ]);
        }
    }

    // =====================================================================
    // ARMADA: TEPAT 2 KAPAL (1 TUGBOAT + 1 TONGKANG)
    // =====================================================================

    private function seedFleet(): void
    {
        // Data dasar diambil dari project Teratai Sejahtera Line (spesifikasi & GT konsisten).
        $this->tug = Vessel::updateOrCreate(
            ['vessel_name' => 'TB Syukur 01'],
            [
                'vessel_type' => 'tugboat',
                'navigation_type' => 'laut',
                'registration_number' => 'TSL-TB-0001',
                'imo' => null,
                'mmsi' => '525201001',
                'call_sign' => 'PKSA1',
                'year_built' => 2012,
                'length_m' => 24.50,
                'beam_m' => 7.20,
                'gt' => 198,
                'dwt' => 90,
                'capacity_value' => null,
                'capacity_unit' => null,
                'engine_spec' => '2 x Cummins KTA38',
                'fuel_spec' => 'Diesel',
                'fuel_baseline_lph' => 95,
                'owner' => self::COMPANY,
                'operator' => self::COMPANY,
                'base_location' => 'Sungai Kunjang, Samarinda',
                'operational_status' => 'aktif',
                'notes' => 'Tugboat operasional utama PT Teratai Sejahtera Line (DEMO DATA).',
                'last_lat' => -0.5020000,
                'last_lng' => 117.1530000,
                'last_position_at' => now()->subMinutes(12),
            ]
        );

        $this->barge = Vessel::updateOrCreate(
            ['vessel_name' => 'BG Syukur 03'],
            [
                'vessel_type' => 'tongkang',
                'navigation_type' => 'laut',
                'registration_number' => 'TSL-BG-0001',
                'imo' => null,
                'mmsi' => '525201002',
                'call_sign' => 'PKSB8',
                'year_built' => 2010,
                'length_m' => 60.00,
                'beam_m' => 14.00,
                'gt' => 3100,
                'dwt' => 4350,
                'capacity_value' => 4350,
                'capacity_unit' => 'ton',
                'engine_spec' => '- (ditowel)',
                'fuel_spec' => '-',
                'fuel_baseline_lph' => null,
                'owner' => self::COMPANY,
                'operator' => self::COMPANY,
                'base_location' => 'Sungai Kunjang, Samarinda',
                'operational_status' => 'aktif',
                'notes' => 'Tongkang muatan umum (GT 3100 per Master Tracker) - DEMO DATA.',
                'last_lat' => -0.4980000,
                'last_lng' => 117.1610000,
                'last_position_at' => now()->subMinutes(25),
            ]
        );
    }

    // =====================================================================
    // DOKUMEN
    // =====================================================================

    private function seedDocuments(): void
    {
        $uploader = $this->users['operasional'];
        Auth::login($uploader);

        $archive = app(DocumentArchiveService::class);
        $cat = fn (string $code) => DocumentCategory::where('code', $code)->value('id');

        $companyDocs = [
            ['A_NIB', 'NIB - Nomor Induk Berusaha', 'NIB-TSL-DEMO-0001', 'A2', null, 'verified'],
            ['A_NPWP', 'NPWP Badan PT Teratai Sejahtera Line', '00.000.000.0-000.000', 'A1', null, 'verified'],
            ['A_AKTA', 'Akta Pendirian & Perubahan Perseroan', 'AKTA-TSL-2018-DEMO', 'A1', null, 'verified'],
            ['A_SK_MENKUMHAM', 'SK Kemenkumham Pendirian Perseroan', 'AHU-TSL-001123.AH.01.01', 'A1', null, 'verified'],
            ['A_SIUP', 'SIUP / OSS KBLI 52221', 'NIB-KBLI-52221-TSL', 'A2', now()->addMonths(8)->toDateString(), 'verified'],
            ['A_IZIN_OPERATOR', 'Izin Operator Kapal (SIUPAL Perusahaan)', 'SIUPAL-TSL-2024', 'A3', now()->addMonths(10)->toDateString(), 'verified'],
        ];

        foreach ($companyDocs as [$reqCode, $name, $number, $catCode, $expiry, $status]) {
            $doc = $this->createSeededDocument([
                'document_name' => $name,
                'category_id' => $cat($catCode),
                'document_number' => $number,
                'owner_type' => 'company',
                'owner_id' => null,
                'requirement_code' => $reqCode,
                'issue_date' => now()->subYears(2)->toDateString(),
                'has_expiry' => $expiry !== null,
                'expiry_date' => $expiry,
                'verification_status' => $status,
                'uploaded_by' => $uploader->id,
                'responsible_person' => 'Staf Dokumen',
                'archive_location' => 'Lemari Arsip A - Kantor Pusat',
                'archive_number' => $archive->nextArchiveNumber($reqCode),
            ], $uploader, 'Unggahan awal');
        }

        $requirementMeta = [
            'B_STKB' => ['STKB - Surat Tanda Kebangsaan Kapal', 'B1', now()->addYears(3)],
            'B_SURAT_UKUR' => ['Surat Ukur Kapal', 'B2', null],
            'B_AKTA_KEPEMILIKAN' => ['Akta Kepemilikan Kapal', 'B1', null],
            'B_CEK_FISIK' => ['Surat Keterangan Cek Fisik', 'B2', now()->addMonths(11)],
            'B_SHIP_PARTICULARS' => ['Ship Particulars', 'B1', null],
            'B_CALLSIGN' => ['Keterangan Call Sign & MMSI', 'B1', null],
            'C_SKL' => ['Sertifikat Kelayakan Layar (SKL)', 'C1', now()->addMonths(9)],
            'C_SART' => ['Sertifikat Keselamatan Pencarian & Penyelamatan', 'C2', now()->addYears(2)],
            'C_FIRE' => ['Sertifikat Alat Pemadam Kebakaran', 'C2', now()->addMonths(14)],
            'C_RADIO' => ['Sertifikat Radio / GMDSS', 'C2', now()->addMonths(6)],
            'C_PEMERIKSAAN_TAHUNAN' => ['Surat Keterangan Pemeriksaan Tahunan', 'C3', now()->addMonths(4)],
            'C_DRYDOCK' => ['Laporan Drydock / Docking', 'C3', now()->addMonths(7)],
            'D_CREW_LIST' => ['Crew List', 'D1', null],
            'D_SKK' => ['Sertifikat Kompetensi (SKK) Awak', 'D2', now()->addYears(4)],
            'D_MEDICAL' => ['Surat Kesehatan Pelaut (Medical Fitness)', 'D3', now()->addMonths(10)],
            'D_BST' => ['Basic Safety Training (BST)', 'D2', now()->addYears(5)],
        ];

        foreach ([$this->tug, $this->barge] as $vessel) {
            $requirements = app(DocumentCompletenessService::class)
                ->applicableVesselRequirements($vessel)
                ->pluck('code')->all();

            foreach ($requirements as $code) {
                if (! isset($requirementMeta[$code])) {
                    continue;
                }
                [$name, $catCode, $expiry] = $requirementMeta[$code];
                $status = 'verified';
                $hasEndorsement = false;
                $endorseLast = null;
                $endorseNext = null;

                if (in_array($code, ['B_SHIP_PARTICULARS', 'D_CREW_LIST'], true)) {
                    $expiry = null;
                }
                // Contoh dokumen mendekati kedaluwarsa untuk reminder.
                if ($vessel->id === $this->tug->id && $code === 'C_RADIO') {
                    $expiry = now()->addDays(18)->toDateString();
                }
                if ($vessel->id === $this->barge->id && $code === 'C_PEMERIKSAAN_TAHUNAN') {
                    $expiry = now()->addDays(24)->toDateString();
                }
                // Contoh dokumen kedaluwarsa.
                if ($vessel->id === $this->barge->id && $code === 'C_FIRE') {
                    $expiry = now()->subDays(20)->toDateString();
                    $status = 'uploaded';
                }
                // Contoh dokumen menunggu pemeriksaan Direktur (approval satu tingkat).
                if ($vessel->id === $this->tug->id && $code === 'B_CEK_FISIK') {
                    $status = 'under_review';
                }
                // Contoh endorsement tahunan untuk STKB.
                if ($vessel->id === $this->tug->id && $code === 'B_STKB') {
                    $hasEndorsement = true;
                    $endorseLast = now()->subMonths(11)->toDateString();
                    $endorseNext = now()->addDays(40)->toDateString();
                }

                $this->createSeededDocument([
                    'document_name' => $name.' - '.$vessel->vessel_name,
                    'category_id' => $cat($catCode),
                    'document_number' => strtoupper($vessel->vessel_type === 'tugboat' ? 'TB01' : 'BG03').'-'.$code,
                    'owner_type' => 'vessel',
                    'owner_id' => $vessel->id,
                    'requirement_code' => $code,
                    'issue_date' => now()->subMonths(10)->toDateString(),
                    'has_expiry' => $expiry !== null,
                    'expiry_date' => $expiry instanceof \DateTimeInterface ? $expiry->format('Y-m-d') : $expiry,
                    'verification_status' => $status,
                    'uploaded_by' => $uploader->id,
                    'responsible_person' => 'Staf Dokumen',
                    'archive_location' => 'Lemari Arsip B - Folder '.$vessel->vessel_name,
                    'archive_number' => $archive->nextArchiveNumber($code),
                    'has_endorsement' => $hasEndorsement,
                    'endorsement_last_date' => $endorseLast,
                    'endorsement_next_date' => $endorseNext,
                    'notes' => $status === 'under_review' ? 'Menunggu pemeriksaan & persetujuan Direktur.' : null,
                ], $uploader, 'Unggahan awal');
            }
        }
    }

    private function createSeededDocument(array $attrs, User $uploader, string $note = 'Unggahan awal', ?string $pdfTitle = null, ?string $content = null): Document
    {
        $uuid = (string) Str::uuid();
        $path = "documents/seed/{$uuid}.pdf";
        $bytes = $content ?? $this->seedPdf($pdfTitle ?? $attrs['document_name'], self::COMPANY.' - DEMO DATA');

        Storage::disk('local')->put($path, $bytes);

        $doc = Document::create([
            ...$attrs,
            'source_type' => $attrs['source_type'] ?? 'unggahan',
            'period' => substr((string) ($attrs['issue_date'] ?? now()->toDateString()), 0, 7),
            'file_path' => $path,
            'is_archived' => false,
            'has_endorsement' => $attrs['has_endorsement'] ?? false,
        ]);

        $version = DocumentVersion::create([
            'document_id' => $doc->id,
            'version_number' => 1,
            'file_path' => $path,
            'file_mime' => 'application/pdf',
            'file_size' => strlen($bytes),
            'uploaded_at' => now(),
            'uploaded_by' => $uploader->id,
            'revision_notes' => $note,
        ]);
        $doc->update(['current_version_id' => $version->id]);

        return $doc->fresh();
    }

    private function seedPdf(string $title, string $subtitle = 'Dokumen contoh'): string
    {
        $esc = fn (string $s) => str_replace(['\\', '(', ')'], ['\\\\', '\\(', '\\)'], preg_replace('/[^\x20-\x7E]/', '', $s));
        $lines = [
            'BT',
            '/F1 15 Tf',
            '50 800 Td',
            '('.$esc($title).') Tj',
            '/F1 10 Tf',
            '0 -24 Td',
            '('.$esc($subtitle).') Tj',
            '0 -16 Td',
            '('.$esc('Teratai Sejahtera Line - ERP | '.now()->format('Y-m-d')).') Tj',
            'ET',
        ];
        $stream = implode("\n", $lines);

        $objs = [
            '<< /Type /Catalog /Pages 2 0 R >>',
            '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
            '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
            '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
            "<< /Length ".strlen($stream)." >>\nstream\n".$stream."\nendstream",
        ];

        $pdf = "%PDF-1.4\n";
        $offsets = [];
        foreach ($objs as $i => $obj) {
            $offsets[$i + 1] = strlen($pdf);
            $pdf .= ($i + 1)." 0 obj\n".$obj."\nendobj\n";
        }
        $xref = strlen($pdf);
        $pdf .= 'xref'."\n0 ".(count($objs) + 1)."\n0000000000 65535 f \n";
        foreach ($offsets as $off) {
            $pdf .= sprintf("%010d 00000 n \n", $off);
        }
        $pdf .= 'trailer'."\n<< /Size ".(count($objs) + 1)." /Root 1 0 R >>\nstartxref\n".$xref."\n%%EOF";

        return $pdf;
    }

    // =====================================================================
    // INVENTORY
    // =====================================================================

    private function seedInventory(): void
    {
        $items = [
            ['SP-OLI-20L', 'Oli Mesin Utama 20L', 'habis_pakai', 'pail', 480000, true, true, 4],
            ['SP-OLI-HYD', 'Oli Hidraulik 20L', 'habis_pakai', 'pail', 520000, true, true, 3],
            ['SP-FILTER-O', 'Filter Oli Mesin', 'sparepart', 'pcs', 350000, false, false, 6],
            ['SP-FILTER-A', 'Filter Udara', 'sparepart', 'pcs', 275000, false, false, 6],
            ['SP-BAKAR-40', 'Bakar Lampu Halogen 40W', 'sparepart', 'pcs', 45000, true, false, 20],
            ['SP-KAWAT-L', 'Kawat Las 2kg', 'sparepart', 'batang', 85000, true, false, 10],
            ['SP-ROPE-22', 'Tali Tambang PP 22mm (20m)', 'sparepart', 'roll', 650000, false, false, 4],
            ['SP-LIFE-JKT', 'Life Jacket Dewasa', 'ppe', 'pcs', 385000, false, false, 24],
            ['SP-APAR-9KG', 'APAR Dry Chemical 9kg', 'ppe', 'pcs', 620000, false, true, 10],
            ['SP-MASKER-R', 'Masker Respirator', 'habis_pakai', 'pcs', 18000, true, true, 50],
            ['SP-GLOVE', 'Sarung Tangan Kerja', 'ppe', 'pasang', 25000, true, false, 30],
            ['SP-BISCUIT', 'Biskuit ABK (karton)', 'konsumsi', 'karton', 95000, true, true, 8],
            ['SP-AIR-MIN', 'Air Mineral Galon 19L', 'konsumsi', 'galon', 21000, true, false, 15],
            ['SP-RAGUM', 'Ragum Kecil', 'sparepart', 'pcs', 875000, false, false, 2],
            ['SP-SEAL-KIT', 'Seal Kit Pompa', 'sparepart', 'set', 1450000, false, false, 3],
            ['SP-COUPON', 'Coupon Valve 1"', 'sparepart', 'pcs', 210000, false, false, 5],
            ['SP-GREASE', 'Grease Teflon (tub)', 'habis_pakai', 'tub', 125000, true, true, 5],
            ['SP-BATTERY', 'Aki Kering 12V', 'sparepart', 'pcs', 1250000, false, true, 4],
        ];

        $itemsByName = [];
        foreach ($items as [$sku, $name, $category, $unit, $price, $consumable, $perishable, $min]) {
            $item = InventoryItem::updateOrCreate(['sku' => $sku], [
                'name' => $name,
                'category' => $category,
                'unit' => $unit,
                'unit_price' => $price,
                'is_consumable' => $consumable,
                'is_perishable' => $perishable,
                'min_stock' => $min,
            ]);
            $itemsByName[$sku] = $item;

            $qty = $min * 4;
            InventoryBalance::updateOrCreate(
                ['item_id' => $item->id, 'location_type' => 'kantor', 'vessel_id' => null],
                ['qty' => $qty]
            );
            if ($perishable) {
                InventoryBatch::updateOrCreate(
                    ['item_id' => $item->id, 'batch_no' => 'TSL-'.substr($sku, -4).'-01'],
                    [
                        'location_type' => 'kantor',
                        'vessel_id' => null,
                        'qty' => (int) ceil($qty / 2),
                        'expires_at' => now()->addDays($sku === 'SP-GREASE' ? 25 : 180)->toDateString(),
                    ]
                );
            }
        }

        // Stok kapal: hanya TB Syukur 01 & BG Syukur 03.
        $vesselStock = [
            [$this->tug, ['SP-OLI-20L' => 6, 'SP-FILTER-O' => 8, 'SP-FILTER-A' => 6, 'SP-ROPE-22' => 3, 'SP-LIFE-JKT' => 18, 'SP-APAR-9KG' => 6]],
            [$this->barge, ['SP-ROPE-22' => 4, 'SP-LIFE-JKT' => 8, 'SP-APAR-9KG' => 4]],
        ];
        foreach ($vesselStock as [$vessel, $map]) {
            foreach ($map as $sku => $qty) {
                InventoryBalance::updateOrCreate(
                    ['item_id' => $itemsByName[$sku]->id, 'location_type' => 'vessel', 'vessel_id' => $vessel->id],
                    ['qty' => $qty]
                );
            }
        }

        // BBM POS (produk + transaksi; stok produk konsisten dengan transaksi).
        $solar = BbmProduct::updateOrCreate(['code' => 'SOLAR'], [
            'name' => 'Solar Marine (HSD)', 'unit' => 'Liter', 'price_per_liter' => 13500, 'cost_per_liter' => 12500,
            'stock_liters' => 5000, 'min_stock' => 1000, 'is_active' => true,
        ]);
        $mdo = BbmProduct::updateOrCreate(['code' => 'MDO'], [
            'name' => 'Marine Diesel Oil (MDO)', 'unit' => 'Liter', 'price_per_liter' => 14800, 'cost_per_liter' => 13800,
            'stock_liters' => 2000, 'min_stock' => 500, 'is_active' => true,
        ]);

        // Transaksi POS BBM (pembelian menambah stok, penjualan mengurangi stok) - tanpa dobel.
        $ops = $this->users['operasional'];
        $history = [
            [$solar, 'purchase', 40, 3000, 12500, 'PT Borneo Fuel Energy', 'transfer'],
            [$solar, 'sale', 25, 400, null, 'TB Syukur 01 - Trip Samarinda/Bontang', 'internal'],
            [$solar, 'sale', 12, 250, null, 'TB Syukur 01 - Trip Samarinda/Taboneo', 'internal'],
            [$mdo, 'purchase', 35, 1000, 13800, 'PT Borneo Fuel Energy', 'transfer'],
            [$mdo, 'sale', 20, 150, null, 'TB Syukur 01 - Genset & mesin bantu', 'internal'],
            [$solar, 'purchase', 10, 2000, 12600, 'PT Borneo Fuel Energy', 'transfer'],
        ];
        foreach ($history as [$product, $type, $daysAgo, $qty, $price, $party, $method]) {
            $unitPrice = $price ?? (float) $product->price_per_liter;
            BbmTransaction::create([
                'bbm_product_id' => $product->id,
                'type' => $type,
                'date' => now()->subDays($daysAgo)->toDateString(),
                'qty_liters' => $qty,
                'price_per_liter' => $unitPrice,
                'total' => round($qty * $unitPrice, 2),
                'party_name' => $party,
                'payment_method' => $method,
                'notes' => $type === 'purchase' ? 'Pembelian stok BBM (DEMO DATA)' : 'Penjualan BBM ke kapal (DEMO DATA)',
                'user_id' => $ops->id,
                'created_at' => now()->subDays($daysAgo),
                'updated_at' => now()->subDays($daysAgo),
            ]);
        }
        // Saldo akhir stok sesuai transaksi di atas.
        $solar->update(['stock_liters' => 5000 + 3000 - 400 - 250 + 2000]);
        $mdo->update(['stock_liters' => 2000 + 1000 - 150]);
    }

    // =====================================================================
    // SDM & KARYAWAN
    // =====================================================================

    private function seedHr(): void
    {
        $ops = $this->users['operasional'];
        $hr = $this->users['hr_inventory'];

        // --- 11 awak TB Syukur 01 (memenuhi matriks CrewCompliance: 11 jabatan wajib) ---
        $crewRanks = [
            ['nakhoda', 'Capt. Bambang Setiawan', 12500000],
            ['mualim_i', 'Andi Wijaya', 8500000],
            ['mualim_ii', 'Rizky Pratama', 7500000],
            ['kkm', 'Sugianto', 10500000],
            ['masinis_ii', 'Dedi Kurniawan', 8000000],
            ['masinis_iii', 'Fajar Nugroho', 7000000],
            ['juru_mudi_1', 'Agus Salim', 5200000],
            ['juru_mudi_2', 'Hendra Gunawan', 5000000],
            ['juru_mudi_3', 'Slamet Riyadi', 4900000],
            ['juru_minyak', 'Bayu Adi Saputra', 5200000],
            ['juru_masak', 'Joko Susilo', 4800000],
        ];

        $crews = [];
        foreach ($crewRanks as $idx => [$rankSlug, $name, $salary]) {
            $rank = CrewRank::from($rankSlug);
            $crew = Crew::updateOrCreate(['name' => $name], [
                'kode_nik' => 'TSL-C'.str_pad((string) ($idx + 1), 3, '0', STR_PAD_LEFT),
                'name_ktp' => $name,
                'nik' => '6471'.str_pad((string) (1000000000 + $idx * 7919), 10, '0', STR_PAD_LEFT),
                'birth_place' => 'Samarinda',
                'birth_date' => now()->subYears(30 + $idx)->subDays($idx * 37)->toDateString(),
                'gender' => 'L',
                'religion' => 'Islam',
                'mother_name' => 'Siti Aminah',
                'bank_account' => '0000-DEMO-C'.str_pad((string) ($idx + 1), 3, '0', STR_PAD_LEFT),
                'address' => 'Samarinda, Kalimantan Timur',
                'phone' => '0812-5500-'.str_pad((string) ($idx + 1), 4, '0', STR_PAD_LEFT),
                'seafarer_code' => 'TSL-SC-'.str_pad((string) ($idx + 1), 4, '0', STR_PAD_LEFT),
                'sccw' => 'ANT IV M',
                'no_pkl' => 'TSL-PKL-'.str_pad((string) ($idx + 1), 4, '0', STR_PAD_LEFT),
                'rank' => $rank->value,
                'base_salary' => $salary,
                'allowances' => 500000,
                'status' => 'aktif',
                'employment_type' => $idx % 3 === 0 ? 'PKWTT' : 'PKWT',
                'ptkp_status' => $idx % 2 === 0 ? 'K/1' : 'TK/0',
                'dependents' => $idx % 2,
                'joined_on' => now()->subMonths(8 + $idx)->toDateString(),
                'contract_end' => now()->addMonths(10)->toDateString(),
            ]);
            $crews[] = $crew;

            CrewAssignment::updateOrCreate(
                ['crew_id' => $crew->id, 'status' => 'aktif'],
                [
                    'vessel_id' => $this->tug->id,
                    'role' => $rank->label(),
                    'start_date' => now()->subMonths(6)->toDateString(),
                    'end_date' => null,
                ]
            );

            // Buku pelaut (berlaku) + seluruh sertifikat wajib jabatan (CrewComplianceService).
            CrewCertificate::updateOrCreate(
                ['crew_id' => $crew->id, 'cert_type' => 'buku_pelaut'],
                [
                    'number' => 'TSL-BP-'.str_pad((string) ($idx + 1), 4, '0', STR_PAD_LEFT),
                    'issued_at' => now()->subYears(2)->toDateString(),
                    'has_expiry' => true,
                    'expiry_date' => now()->addYears(2)->toDateString(),
                ]
            );
            $required = CrewComplianceService::RANK_CERTIFICATES[$rankSlug] ?? [];
            foreach ($required as $certType) {
                CrewCertificate::updateOrCreate(
                    ['crew_id' => $crew->id, 'cert_type' => $certType],
                    [
                        'number' => strtoupper($certType).'-'.str_pad((string) ($idx + 1), 3, '0', STR_PAD_LEFT),
                        'issued_at' => now()->subYears(1)->toDateString(),
                        'has_expiry' => true,
                        'expiry_date' => now()->addYears(3)->toDateString(),
                    ]
                );
            }

            CrewMovement::updateOrCreate(
                ['crew_id' => $crew->id, 'type' => CrewMovementType::SignOn->value, 'movement_date' => now()->subMonths(6)->toDateString()],
                [
                    'vessel_id' => $this->tug->id,
                    'role' => $rank->label(),
                    'no_surat' => 'TSL-ON-'.str_pad((string) ($idx + 1), 4, '0', STR_PAD_LEFT),
                    'notes' => 'Sign ON awal (DEMO DATA)',
                ]
            );
        }

        // Dua awak tambahan untuk BG Syukur 03 (bukan matriks wajib tugboat).
        foreach ([['juru_mudi_1', 'Muhammad Iqbal', 5000000], ['juru_masak', 'Rudi Hartono', 4700000]] as $j => [$rankSlug, $name, $salary]) {
            $rank = CrewRank::from($rankSlug);
            $crew = Crew::updateOrCreate(['name' => $name], [
                'kode_nik' => 'TSL-B'.str_pad((string) ($j + 1), 3, '0', STR_PAD_LEFT),
                'nik' => '6471'.str_pad((string) (2000000000 + $j * 3571), 10, '0', STR_PAD_LEFT),
                'birth_place' => 'Samarinda',
                'birth_date' => now()->subYears(28 + $j)->toDateString(),
                'gender' => 'L',
                'religion' => 'Islam',
                'address' => 'Samarinda, Kalimantan Timur',
                'seafarer_code' => 'TSL-SCB-'.str_pad((string) ($j + 1), 4, '0', STR_PAD_LEFT),
                'rank' => $rank->value,
                'base_salary' => $salary,
                'status' => 'aktif',
                'employment_type' => 'PKWT',
                'joined_on' => now()->subMonths(5)->toDateString(),
                'contract_end' => now()->addMonths(7)->toDateString(),
            ]);
            $crews[] = $crew;
            CrewAssignment::updateOrCreate(
                ['crew_id' => $crew->id, 'status' => 'aktif'],
                ['vessel_id' => $this->barge->id, 'role' => $rank->label(), 'start_date' => now()->subMonths(5)->toDateString()],
            );
            CrewCertificate::updateOrCreate(
                ['crew_id' => $crew->id, 'cert_type' => 'buku_pelaut'],
                ['number' => 'TSL-BP-B'.str_pad((string) ($j + 1), 3, '0', STR_PAD_LEFT), 'has_expiry' => true, 'expiry_date' => now()->addYears(2)->toDateString()]
            );
        }

        // --- Karyawan kantor (PKWTT & PKWT) ---
        $offices = [
            ['Siti Rahmawati', 'Direktur Utama', 'Direksi', 25000000, 'PKWTT'],
            ['Budi Santoso', 'Kepala Operasional', 'Operasional', 12000000, 'PKWTT'],
            ['Dewi Lestari', 'Staf Keuangan', 'Keuangan', 7500000, 'PKWTT'],
            ['Bagus Prakoso', 'Akuntan', 'Keuangan', 8000000, 'PKWTT'],
            ['Nurul Hidayah', 'Admin Gudang', 'Operasional', 5500000, 'PKWT'],
            ['Yusuf Maulana', 'HR & GA', 'Umum', 7000000, 'PKWTT'],
            ['Rina Kartika', 'Staf Dokumen', 'Operasional', 6000000, 'PKWT'],
            ['Rizky Ramadhan', 'IT Support', 'Umum', 6500000, 'PKWT'],
        ];
        $employees = [];
        foreach ($offices as $i => [$name, $position, $dept, $salary, $type]) {
            $emp = OfficeEmployee::updateOrCreate(['name' => $name], [
                'nik' => '6471'.str_pad((string) (3000000000 + $i * 6151), 10, '0', STR_PAD_LEFT),
                'npwp' => sprintf('8%d.%03d.%03d.000-%03d', 10 + $i, 100 + $i, 200 + $i, 300 + $i),
                'position' => $position,
                'department' => $dept,
                'join_date' => now()->subYears(1 + ($i % 4))->toDateString(),
                'status' => 'aktif',
                'employment_type' => $type,
                'ptkp_status' => $i % 2 === 0 ? 'K/1' : 'TK/0',
                'dependents' => $i % 2,
                'base_salary' => $salary,
                'allowances' => 750000,
                'birth_date' => now()->subYears(28 + $i)->toDateString(),
                'gender' => $i % 2 === 0 ? 'P' : 'L',
                'marital' => 'Kawin',
                'education' => 'S1',
                'contract_end' => $type === 'PKWT' ? now()->addMonths(8)->toDateString() : null,
                'phone' => '0813-5500-'.str_pad((string) ($i + 1), 4, '0', STR_PAD_LEFT),
                'address' => 'Samarinda, Kalimantan Timur',
                'bank_account' => '0000-DEMO-E'.str_pad((string) ($i + 1), 3, '0', STR_PAD_LEFT),
            ]);
            $employees[] = $emp;
        }

        // --- Training, cuti, surat, kasbon, absensi, hours of rest, sijil ---
        Training::updateOrCreate(['title' => 'Basic Safety Training (BST) Refresher'], [
            'date' => now()->subDays(20)->toDateString(),
            'provider' => 'Balai Pelatihan Pelayaran Samarinda',
            'participants' => array_map(fn ($c) => $c->name, array_slice($crews, 0, 6)),
            'status' => 'Selesai',
            'notes' => 'Refresher BST untuk awak TB Syukur 01 (DEMO DATA).',
            'created_by' => $hr->id,
        ]);
        Training::updateOrCreate(['title' => 'Safety Meeting & Drill Bulanan'], [
            'date' => now()->addDays(10)->toDateString(),
            'provider' => 'Internal HSE',
            'participants' => array_map(fn ($c) => $c->name, array_slice($crews, 0, 11)),
            'status' => 'Terjadwal',
            'notes' => 'Drill keselamatan bulanan (DEMO DATA).',
            'created_by' => $hr->id,
        ]);

        LeaveRequest::updateOrCreate(
            ['employee_type' => 'karyawan', 'employee_id' => $employees[4]->id, 'from_date' => now()->addDays(5)->toDateString()],
            ['to_date' => now()->addDays(7)->toDateString(), 'type' => 'Cuti', 'days' => 3, 'status' => 'Diajukan', 'note' => 'Keperluan keluarga', 'created_by' => $hr->id]
        );
        LeaveRequest::updateOrCreate(
            ['employee_type' => 'abk', 'employee_id' => $crews[6]->id, 'from_date' => now()->subDays(12)->toDateString()],
            ['to_date' => now()->subDays(10)->toDateString(), 'type' => 'Cuti', 'days' => 3, 'status' => 'Disetujui', 'note' => 'Cuti tahunan', 'approved_by' => 'Budi Santoso', 'approved_at' => now()->subDays(14)->toDateString(), 'created_by' => $hr->id]
        );

        EmployeeAdvance::updateOrCreate(
            ['employee_type' => 'karyawan', 'employee_id' => $employees[4]->id, 'date' => now()->subMonths(1)->toDateString()],
            ['amount' => 1500000, 'installment' => 500000, 'remaining' => 1000000, 'notes' => 'Kasbon karyawan (DEMO DATA)', 'history' => json_encode([])]
        );

        foreach ($employees as $idx => $emp) {
            foreach ([0, 1] as $d) {
                $date = now()->subDays($d)->toDateString();
                if ($date < now()->startOfMonth()->toDateString() && $d === 1) {
                    $date = now()->startOfMonth()->toDateString();
                }
                Attendance::updateOrCreate(
                    ['employee_type' => 'karyawan', 'employee_id' => $emp->id, 'date' => $date, 'shift' => 'Pagi'],
                    [
                        'status' => $idx === 4 && $d === 0 ? 'Izin' : 'Hadir',
                        'check_in' => $idx === 4 && $d === 0 ? null : '08:00',
                        'check_out' => $idx === 4 && $d === 0 ? null : '17:00',
                        'overtime' => 0,
                        'source' => 'manual',
                        'created_by' => $hr->id,
                    ]
                );
            }
        }

        // Hours of Rest: catatan patuh untuk Nakhoda & KKM
        foreach (array_slice($crews, 0, 2) as $crew) {
            $entries = [
                ['start' => '12:00', 'end' => '17:00'],
                ['start' => '21:00', 'end' => '06:00'],
            ];
            HoursOfRestLog::updateOrCreate(
                ['crew_id' => $crew->id, 'log_date' => now()->subDay()->toDateString()],
                [
                    'client_uuid' => (string) Str::uuid(),
                    'voyage_id' => null,
                    'rest_entries' => $entries,
                    'total_rest_minutes' => 600,
                    'total_work_minutes' => 360,
                    'is_compliant' => true,
                    'violations' => [],
                    'synced_at' => now(),
                    'entered_by' => $hr->id,
                    'notes' => 'Catatan istirahat harian (DEMO DATA).',
                ]
            );
        }

        // Sijil request (draft) untuk TB Syukur 01
        SijilRequest::updateOrCreate(['no_surat' => '001/AG/TSL-ADM/'.strtoupper(now()->format('M')).'/'.now()->year], [
            'letter_date' => now()->toDateString(),
            'kind' => 'on',
            'vessel_id' => $this->tug->id,
            'crew_ids' => [$crews[0]->id, $crews[1]->id],
            'signed_by' => 'H. Syarif',
            'status' => 'draft',
            'notes' => 'Permohonan sijil ON (DEMO DATA).',
        ]);
    }

    // =====================================================================
    // ASET & PIHAK KEUANGAN
    // =====================================================================

    private function seedAssets(): void
    {
        $assets = [
            ['TB Syukur 01 (Tugboat)', 'kapal', 9500000000, 180, $this->tug->id],
            ['BG Syukur 03 (Tongkang)', 'tongkang', 6200000000, 240, $this->barge->id],
            ['Gudang & Kantor Sungai Kunjang', 'peralatan', 2500000000, 120, null],
            ['Kendaraan Operasional Double Cabin', 'kendaraan', 850000000, 60, null],
            ['Peralatan Bengkel & Las', 'peralatan', 1200000000, 84, null],
        ];

        foreach ($assets as [$name, $cat, $cost, $life, $vesselId]) {
            Asset::updateOrCreate(['name' => $name], [
                'category' => $cat,
                'acquisition_cost' => $cost,
                'acquisition_date' => now()->subMonths(24)->toDateString(),
                'useful_life_months' => $life,
                'salvage_value' => round($cost * 0.05),
                'accumulated_depreciation' => 0,
                'vessel_id' => $vesselId,
                'status' => 'aktif',
            ]);
        }
    }

    private function seedMasterFinanceParties(): void
    {
        $customers = [
            ['PT Kaltim Batu Bara Persada', 'batu bara', 'Samarinda, Kalimantan Timur'],
            ['PT Borneo Energi Lestari', 'batu bara', 'Bontang, Kalimantan Timur'],
            ['PT Samarinda Sejahtera Abadi', 'kontraktor', 'Samarinda, Kalimantan Timur'],
            ['PT Kutai Maritime Line', 'pelayaran', 'Balikpapan, Kalimantan Timur'],
            ['PT Sangatta Coal Terminal', 'batu bara', 'Sangatta, Kalimantan Timur'],
        ];
        foreach ($customers as [$name, $note, $address]) {
            Customer::updateOrCreate(['name' => $name], [
                'npwp' => sprintf('0%d.%03d.%03d.0-%02d.%03d', crc32($name) % 90 + 10, 100 + crc32($name) % 900, 100 + crc32($note) % 900, 10 + crc32($name) % 90, crc32($address) % 1000),
                'address' => $address,
                'phone' => '0541-'.(200000 + crc32($name) % 700000),
                'notes' => 'DEMO DATA - sektor '.$note,
            ]);
        }

        $suppliers = [
            ['Galangan Kapal Teluk Bajo', 'bengkel', 'Samarinda, Kalimantan Timur'],
            ['PT Sumber Part Nusantara', 'sparepart', 'Samarinda, Kalimantan Timur'],
            ['PT Borneo Fuel Energy', 'lainnya', 'Samarinda, Kalimantan Timur'],
            ['Koperasi Kartika Pemanduan', 'lainnya', 'Samarinda, Kalimantan Timur'],
            ['PT Dermaga Makmur Sejahtera', 'lainnya', 'Samarinda, Kalimantan Timur'],
            ['PT Pelabuhan Nusantara Jasa', 'lainnya', 'Samarinda, Kalimantan Timur'],
        ];
        foreach ($suppliers as [$name, $cat, $address]) {
            Supplier::updateOrCreate(['name' => $name], [
                'category' => $cat,
                'address' => $address,
                'phone' => '0541-'.(200000 + crc32($name) % 700000),
                'notes' => 'DEMO DATA',
            ]);
        }
    }

    // =====================================================================
    // VOYAGE (13 STATUS) - SELALU TERHUBUNG TB SYUKUR 01 & BG SYUKUR 03
    // =====================================================================

    private function seedVoyages(): void
    {
        $workflow = app(VoyageWorkflowService::class);
        $archive = app(DocumentArchiveService::class);
        $ops = $this->users['operasional'];
        $direktur = $this->users['direktur'];
        Auth::login($ops);

        $customers = Customer::orderBy('id')->pluck('id')->all();
        $cat = fn (string $group) => DocumentCategory::where('group_code', $group)->value('id');

        // [status_target, tujuan, komoditas, ton, offset_hari]
        $specs = [
            ['draft', 'Bontang', 'batu_bara', 1500, 7],
            ['planned', 'Balikpapan', 'batu_bara', 1800, 6],
            ['document_preparation', 'Sangatta', 'batu_bara', 1600, 5],
            ['internal_review', 'Bontang', 'batu_bara', 1500, 4],
            ['awaiting_external_approval', 'Tanjung Redeb', 'sawit', 900, 3],
            ['ready_for_departure', 'Taboneo', 'batu_bara', 1400, 2],
            ['departed', 'Marunda', 'semen', 1200, -1],
            ['in_transit', 'Bontang', 'batu_bara', 1500, -2],
            ['arrived', 'Balikpapan', 'batu_bara', 1700, -3],
            ['voyage_closure', 'Sangatta', 'batu_bara', 1100, -5],
            ['completed', 'Bontang', 'batu_bara', 1500, -18],
            ['completed', 'Taboneo', 'curah_lain', 800, -36],
            ['completed', 'Balikpapan', 'batu_bara', 1650, -52],
            ['delayed', 'Tanjung Harapan', 'batu_bara', 1300, -1],
            ['cancelled', 'Penajam', 'semen', 700, -8],
        ];

        $year = now()->year;
        $roman = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'][(int) now()->format('n') - 1];

        foreach ($specs as $i => [$target, $dest, $cargo, $ton, $offset]) {
            $departAt = now()->addDays($offset)->startOfHour();
            $voyage = Voyage::create([
                'voyage_code' => sprintf('VYG-%d-%04d', $year, $i + 1),
                'vessel_id' => $this->tug->id,
                'route_type' => 'kombinasi',
                'origin' => 'Samarinda',
                'destination' => $dest,
                'planned_departure' => $departAt,
                'estimated_arrival' => $departAt->copy()->addDays(2),
                'voyage_status' => 'draft',
                'activity_type' => 'towing',
                'person_in_charge' => 'Andi Pratama (Operasional)',
                'customer_id' => $customers[$i % max(count($customers), 1)] ?? null,
                'contract_no' => 'KTR-TSL-'.str_pad((string) ($i + 1), 3, '0', STR_PAD_LEFT),
                'external_approval_status' => $target === 'draft' ? 'tidak_diperlukan' : 'menunggu',
                'notes' => 'DEMO DATA perjalanan towing TB Syukur 01 - BG Syukur 03.',
                'spal_number' => $target === 'draft' ? null : sprintf('%03d/TSL/FC/TB01/%s/%d', $i + 1, $roman, $year),
                'spal_date' => $target === 'draft' ? null : $departAt->copy()->subDays(4)->toDateString(),
                'payment_terms' => 'DP 50% - Pelunasan 50%',
                'payment_terms_note' => 'DP dibayar setelah SPAL ditandatangani; pelunasan setelah DSR final.',
                'freight_rate' => 185000,
                'freight_unit' => 'ton',
                'laytime_days' => 5,
                'demurrage_per_day' => 3500000,
                'jetty_loading' => 'Jetty Muara Berau',
                'jetty_discharge' => 'Jetty '.$dest,
                'shipper' => self::COMPANY,
                'consignee' => Customer::find($customers[$i % max(count($customers), 1)] ?? 0)?->name,
                'dsr_mt' => in_array($target, ['arrived', 'voyage_closure', 'completed'], true) ? $ton : null,
                'dsr_date' => in_array($target, ['arrived', 'voyage_closure', 'completed'], true) ? $departAt->copy()->addDays(2)->toDateString() : null,
                'charter_stage' => $target === 'completed' ? 'closing' : ($target === 'draft' ? 'penerimaan_si' : 'berjalan'),
            ]);

            VesselRelationship::create([
                'voyage_id' => $voyage->id,
                'tugboat_id' => $this->tug->id,
                'barge_id' => $this->barge->id,
            ]);
            VoyageCargo::create([
                'voyage_id' => $voyage->id,
                'commodity_type' => $cargo,
                'weight_ton' => $ton,
                'origin' => 'Samarinda',
                'destination' => $dest,
            ]);

            $workflow->buildChecklist($voyage);

            $fullDocs = in_array($target, ['awaiting_external_approval', 'ready_for_departure', 'departed', 'in_transit', 'arrived', 'voyage_closure', 'completed'], true);
            $applicable = app(DocumentCompletenessService::class)->applicableVoyageRequirements($voyage->fresh());

            foreach ($applicable as $req) {
                // Perjalanan TSL adalah towing tugboat + tongkang (bukan kapal penumpang).
                if (in_array($req->code, ['E_MANIFEST_PENUMPANG', 'E_REKAP_TIKET'], true)) {
                    continue;
                }
                $group = $req->group_code;
                $isWajib = ! $req->is_conditional;
                $take = $fullDocs || ($isWajib && in_array($target, ['internal_review', 'document_preparation'], true) && $group === 'E' && in_array($req->code, ['E_SPB'], true));
                if (! $take) {
                    continue;
                }
                $doc = $this->createSeededDocument([
                    'document_name' => $req->name.' - '.$voyage->voyage_code,
                    'category_id' => $cat($group),
                    'document_number' => $voyage->voyage_code.'-'.str_replace(['E_', 'F_'], '', $req->code),
                    'owner_type' => 'vessel',
                    'owner_id' => $this->tug->id,
                    'requirement_code' => $req->code,
                    'issue_date' => $departAt->copy()->subDays(2)->toDateString(),
                    'has_expiry' => false,
                    'verification_status' => $fullDocs ? 'verified' : 'uploaded',
                    'uploaded_by' => $ops->id,
                    'responsible_person' => 'Kepala Operasional',
                    'archive_number' => $archive->nextArchiveNumber($req->code),
                ], $ops, 'Dokumen perjalanan '.$voyage->voyage_code, $req->name.' - '.$voyage->voyage_code);

                $voyage->documents()->syncWithoutDetaching([$doc->id]);
            }
            $workflow->refreshChecklistCompletion($voyage);

            if ($fullDocs) {
                $voyage->checklists()->where('applicability', 'wajib')->update(['completion_status' => 'terpenuhi']);
            }

            $forward = ['draft', 'planned', 'document_preparation', 'internal_review', 'awaiting_external_approval', 'ready_for_departure', 'departed', 'in_transit', 'arrived', 'voyage_closure', 'completed'];
            $postExternal = ['ready_for_departure', 'departed', 'in_transit', 'arrived', 'voyage_closure', 'completed'];

            if (in_array($target, ['awaiting_external_approval', 'ready_for_departure', 'departed', 'in_transit', 'arrived', 'voyage_closure', 'completed'], true)) {
                // Tahap internal sampai awaiting_external_approval + persetujuan internal Direktur.
                foreach (array_slice($forward, 0, 5) as $s) {
                    if ($s === 'internal_review') {
                        $workflow->transition($voyage, $s);
                        Approval::create([
                            'approvable_type' => 'voyage',
                            'approvable_id' => $voyage->id,
                            'approver_id' => $direktur->id,
                            'approval_scope' => 'internal',
                            'approval_status' => 'approved',
                            'comments' => 'Berkas & checklist lengkap - disetujui (DEMO DATA)',
                            'decision_timestamp' => $departAt->copy()->subDay(),
                        ]);
                        continue;
                    }
                    $workflow->transition($voyage, $s);
                }

                if (in_array($target, $postExternal, true)) {
                    $evidence = UploadedFile::fake()->create('persetujuan-eksternal-'.($i + 1).'.pdf', 48, 'application/pdf');
                    $workflow->confirmExternalApproval($voyage, $evidence, 'Surat Persetujuan KSOP Samarinda No. '.($i + 100).'/KSOP/'.now()->year);
                    $startIdx = array_search('ready_for_departure', $forward, true);
                    $endIdx = array_search($target, $forward, true);
                    foreach (array_slice($forward, $startIdx, $endIdx - $startIdx + 1) as $s) {
                        $workflow->transition($voyage, $s);
                    }
                }
            } elseif ($target === 'delayed') {
                $workflow->transition($voyage, 'planned');
                $workflow->transition($voyage->fresh(), 'delayed', 'Cuaca buruk & gelombang tinggi di muara Mahakam.');
            } elseif ($target === 'cancelled') {
                $workflow->transition($voyage->fresh(), 'cancelled', 'Permintaan pembatalan dari pelanggan - jadwal bentrok.');
            } else {
                $steps = array_slice($forward, 0, array_search($target, $forward, true) + 1);
                foreach ($steps as $s) {
                    $workflow->transition($voyage, $s);
                }
            }

            // Samakan waktu aktual untuk perjalanan yang sudah selesai.
            if (in_array($target, ['arrived', 'voyage_closure', 'completed'], true)) {
                $voyage->fresh()->update([
                    'actual_departure' => $departAt,
                    'actual_arrival' => $departAt->copy()->addDays(2),
                ]);
            }
        }

        // Notifikasi workflow untuk Direktur (menunggu persetujuan).
        $pendingVoyage = Voyage::where('voyage_status', 'internal_review')->first();
        if ($pendingVoyage) {
            Notification::create([
                'recipient_id' => $direktur->id,
                'notification_type' => 'approval_pending',
                'title' => 'Perjalanan menunggu persetujuan internal',
                'message' => "Perjalanan {$pendingVoyage->voyage_code} ({$pendingVoyage->origin} - {$pendingVoyage->destination}) menunggu pemeriksaan & persetujuan Direktur.",
                'reference_type' => 'voyage',
                'reference_id' => $pendingVoyage->id,
                'read_status' => false,
                'created_at' => now(),
            ]);
        }
    }

    // =====================================================================
    // OPERASIONAL: POSISI, KONDISI, SERVIS, BBM
    // =====================================================================

    private function seedOperationalHistory(): void
    {
        $ops = $this->users['operasional'];
        Auth::login($ops);

        $base = [
            [$this->tug, -0.5020000, 117.1530000, 4.5],
            [$this->barge, -0.4980000, 117.1610000, 0.0],
        ];
        foreach ($base as [$vessel, $lat, $lng, $speed]) {
            foreach (range(1, 8) as $k) {
                VesselPosition::create([
                    'vessel_id' => $vessel->id,
                    'lat' => $lat + ($k * 0.004),
                    'lng' => $lng + ($k * 0.006),
                    'speed_knots' => $speed > 0 ? max(0.5, $speed - $k * 0.3) : 0,
                    'heading' => 45,
                    'recorded_at' => now()->subHours($k * 3),
                    'source' => $speed > 0 ? 'AIS-sim' : 'GPS-manual',
                ]);
            }
            VesselPosition::create([
                'vessel_id' => $vessel->id,
                'lat' => $lat,
                'lng' => $lng,
                'speed_knots' => $speed,
                'heading' => 45,
                'recorded_at' => now()->subMinutes($vessel->id === $this->tug->id ? 12 : 25),
                'source' => $speed > 0 ? 'AIS-sim' : 'GPS-manual',
            ]);
        }

        $checklistTug = fn ($score) => [
            'mesin' => $score > 80 ? 'baik' : 'cukup',
            'navigasi' => 'baik',
            'keselamatan' => $score > 75 ? 'baik' : 'cukup',
            'dek' => 'cukup',
            'kamar' => 'baik',
        ];
        $checklistBarge = fn ($score) => [
            'mesin' => 'tidak berlaku',
            'navigasi' => 'baik',
            'keselamatan' => $score > 75 ? 'baik' : 'cukup',
            'dek' => $score > 85 ? 'baik' : 'cukup',
            'kamar' => 'cukup',
        ];

        foreach (range(1, 4) as $k) {
            $score = 92 - $k * 4;
            VesselCondition::create([
                'vessel_id' => $this->tug->id,
                'checked_at' => now()->subDays($k * 14),
                'checklist' => $checklistTug($score),
                'score' => $score,
                'notes' => $score < 80 ? 'Perlu pengecekan pompa pendingin & filter.' : null,
                'checked_by' => $ops->id,
            ]);
        }
        foreach (range(1, 3) as $k) {
            $score = 90 - $k * 3;
            VesselCondition::create([
                'vessel_id' => $this->barge->id,
                'checked_at' => now()->subDays($k * 15),
                'checklist' => $checklistBarge($score),
                'score' => $score,
                'notes' => $score < 85 ? 'Perlu pengecekan tambang & fender.' : null,
                'checked_by' => $ops->id,
            ]);
        }

        Service::create([
            'vessel_id' => $this->tug->id,
            'type' => 'rutin',
            'title' => 'Servis rutin mesin utama & filter',
            'start_date' => now()->subMonths(2)->toDateString(),
            'end_date' => now()->subMonths(2)->addDays(3)->toDateString(),
            'workshop' => 'Bengkel Kapal Teluk Bajo',
            'cost' => 18500000,
            'status' => 'selesai',
            'notes' => 'Ganti oli, filter, dan pengecekan sistem pendingin (DEMO DATA).',
        ]);
        Service::create([
            'vessel_id' => $this->tug->id,
            'type' => 'drydock',
            'title' => 'Docking tahunan & perbaikan lambung TB Syukur 01',
            'start_date' => now()->subMonths(5)->toDateString(),
            'end_date' => now()->subMonths(5)->addDays(7)->toDateString(),
            'workshop' => 'Galangan Kapal Teluk Bajo',
            'cost' => 78500000,
            'status' => 'selesai',
            'notes' => 'Drydock tahunan (DEMO DATA).',
        ]);
        Service::create([
            'vessel_id' => $this->barge->id,
            'type' => 'drydock',
            'title' => 'Drydock & perawatan lambung tongkang',
            'start_date' => now()->subMonths(3)->toDateString(),
            'end_date' => now()->subMonths(3)->addDays(6)->toDateString(),
            'workshop' => 'Galangan Kapal Teluk Bajo',
            'cost' => 56000000,
            'status' => 'selesai',
            'notes' => 'Perawatan lambung & pengecatan (DEMO DATA).',
        ]);
        Service::create([
            'vessel_id' => $this->tug->id,
            'type' => 'rutin',
            'title' => 'Servis berkala 250 jam mesin utama',
            'start_date' => now()->addDays(14)->toDateString(),
            'end_date' => now()->addDays(16)->toDateString(),
            'workshop' => 'Bengkel Kapal Teluk Bajo',
            'cost' => 12500000,
            'status' => 'rencana',
            'notes' => 'Dijadwalkan setelah perjalanan berikutnya.',
        ]);

        // Fuel log (BBM manual per perjalanan) - hanya untuk TB Syukur 01 (kapal bermesin).
        $analyzer = app(FuelAnalysisService::class);
        $routes = [
            ['Samarinda - Bontang', 6], ['Samarinda - Balikpapan', 9],
            ['Samarinda - Sangatta', 14], ['Samarinda - Taboneo', 22],
            ['Samarinda - Marunda', 18], ['Bontang - Samarinda', 6],
        ];
        $completedVoyages = Voyage::whereIn('voyage_status', ['completed', 'arrived', 'voyage_closure'])->orderByDesc('id')->get();
        $baseline = (float) $this->tug->fuel_baseline_lph;

        for ($t = 0; $t < 12; $t++) {
            [$route, $hours] = $routes[$t % count($routes)];
            $hours += ($t % 5) * 0.5;
            $anomaly = $t % 7 === 3;
            $factor = $anomaly ? 1.35 : [0.94, 0.98, 1.0, 1.04, 1.08][$t % 5];
            $liters = round($baseline * $factor * $hours, 1);
            $analysis = $analyzer->analyze($liters, $hours, $baseline);
            $tripDate = now()->subDays(4 + $t * 12);
            $voyage = $completedVoyages->get($t % max($completedVoyages->count(), 1));

            FuelLog::create([
                'vessel_id' => $this->tug->id,
                'voyage_id' => $voyage?->id,
                'trip_date' => $tripDate->toDateString(),
                'route' => str_replace('-', ' -> ', $route),
                'cargo_type' => $anomaly ? 'batu_bara' : ['batu_bara', 'semen', 'sawit'][$t % 3],
                'duration_hours' => $hours,
                'distance_nm' => round($hours * 7.2, 1),
                'liters' => $liters,
                'cost' => round($liters * 12500),
                'baseline_lph_snapshot' => $baseline,
                'analysis_status' => $analysis['status'],
                'analysis_diff_pct' => $analysis['diff_pct'],
                'explanation_note' => $anomaly ? 'Arus deras di muara Mahakam dan muatan penuh.' : null,
                'created_by' => $ops->id,
            ]);
        }
    }

    private function seedOperationalExtras(): void
    {
        $ops = $this->users['operasional'];
        Auth::login($ops);

        // Pemakaian sparepart pada servis (mengurangi stok kantor + mutasi keluar).
        if (ServiceItem::count() === 0) {
            $items = InventoryItem::orderBy('id')->get();
            foreach (Service::where('status', 'selesai')->get() as $service) {
                foreach ($items->take(2)->skip(($service->id * 2) % 6) as $item) {
                    $qty = 1;
                    $balance = InventoryBalance::where('item_id', $item->id)
                        ->where('location_type', 'kantor')->whereNull('vessel_id')->first();
                    if (! $balance || (float) $balance->qty < $qty) {
                        continue;
                    }
                    ServiceItem::create(['service_id' => $service->id, 'item_id' => $item->id, 'qty' => $qty]);
                    $balance->decrement('qty', $qty);
                    InventoryMovement::create([
                        'item_id' => $item->id,
                        'type' => 'keluar',
                        'qty' => $qty,
                        'from_location' => 'kantor',
                        'to_location' => null,
                        'ref_type' => 'service',
                        'ref_id' => $service->id,
                        'movement_date' => $service->end_date ?? now()->toDateString(),
                        'user_id' => $ops->id,
                        'notes' => 'Pemakaian untuk servis: '.$service->title,
                    ]);
                }
            }
        }

        // Kaitkan 2 servis ke perjalanan selesai (Project P&L).
        $completed = Voyage::where('voyage_status', 'completed')->orderBy('id')->get();
        $services = Service::whereNull('voyage_id')->orderBy('id')->get();
        foreach ($completed->take(2) as $idx => $voyage) {
            $service = $services->get($idx);
            $service?->update(['voyage_id' => $voyage->id]);
        }

        // Mutasi stok manual: transfer kantor -> kapal (stok & mutasi konsisten).
        $item = InventoryItem::where('sku', 'SP-BAKAR-40')->first();
        if ($item && ! InventoryMovement::where('ref_type', 'manual')->exists()) {
            $qty = 4;
            $from = InventoryBalance::where('item_id', $item->id)->where('location_type', 'kantor')->whereNull('vessel_id')->first();
            if ($from && (float) $from->qty >= $qty) {
                $from->decrement('qty', $qty);
                InventoryBalance::updateOrCreate(
                    ['item_id' => $item->id, 'location_type' => 'vessel', 'vessel_id' => $this->tug->id],
                    ['qty' => 6 + $qty]
                );
                InventoryMovement::create([
                    'item_id' => $item->id,
                    'type' => 'transfer',
                    'qty' => $qty,
                    'from_location' => 'kantor',
                    'to_location' => 'kapal:'.$this->tug->id,
                    'ref_type' => 'manual',
                    'movement_date' => now()->subDays(3)->toDateString(),
                    'user_id' => $ops->id,
                    'notes' => 'Pengiriman lampu cadangan ke TB Syukur 01',
                ]);
            }
        }

        // Purchase Order (2 PO) + item.
        if (PurchaseOrder::count() === 0) {
            $supplier = Supplier::where('category', 'sparepart')->first();
            $po1 = PurchaseOrder::create([
                'po_number' => '001/PO-TSL/TB/'.strtoupper(now()->format('M')).'/'.now()->year,
                'order_date' => now()->subDays(20)->toDateString(),
                'supplier_id' => $supplier->id,
                'vessel_id' => $this->tug->id,
                'dept' => 'ENGINE',
                'status' => 'diterima',
                'receipt_number' => 'GRN-TSL-001',
                'receipt_date' => now()->subDays(16)->toDateString(),
                'received_by' => 'Nurul Hidayah',
                'receipt_notes' => 'Diterima lengkap di gudang kantor.',
                'subtotal' => 0,
                'notes' => 'Pengadaan sparepart mesin TB Syukur 01 (DEMO DATA).',
                'created_by' => $this->users['hr_inventory']->id,
            ]);
            $poItems = [
                ['Oli Mesin Utama 20L', 'SP-OLI-20L', 4, 'pail', 480000, InventoryItem::where('sku', 'SP-OLI-20L')->value('id'), true],
                ['Filter Oli Mesin', 'SP-FILTER-O', 6, 'pcs', 350000, InventoryItem::where('sku', 'SP-FILTER-O')->value('id'), false],
            ];
            $this->createPoItems($po1, $poItems);

            $po2 = PurchaseOrder::create([
                'po_number' => '002/PO-TSL/TB/'.strtoupper(now()->format('M')).'/'.now()->year,
                'order_date' => now()->subDays(4)->toDateString(),
                'supplier_id' => Supplier::where('category', 'bengkel')->value('id'),
                'vessel_id' => $this->tug->id,
                'dept' => 'DECK',
                'status' => 'dipesan',
                'subtotal' => 0,
                'notes' => 'Pengadaan tali tambang & fender (DEMO DATA).',
                'created_by' => $this->users['hr_inventory']->id,
            ]);
            $this->createPoItems($po2, [
                ['Tali Tambang PP 22mm (20m)', 'SP-ROPE-22', 4, 'roll', 650000, InventoryItem::where('sku', 'SP-ROPE-22')->value('id'), false],
            ]);
        }
    }

    private function createPoItems(PurchaseOrder $po, array $rows): void
    {
        $subtotal = 0;
        foreach ($rows as [$name, $code, $qty, $unit, $price, $itemId, $consumable]) {
            $amount = $qty * $price;
            $subtotal += $amount;
            PoItem::create([
                'po_id' => $po->id,
                'item_name' => $name,
                'item_code' => $code,
                'qty' => $qty,
                'unit' => $unit,
                'price' => $price,
                'amount' => $amount,
                'inventory_item_id' => $itemId,
                'is_consumable' => $consumable,
            ]);
        }
        $po->update(['subtotal' => $subtotal]);
    }

    // =====================================================================
    // KEUANGAN
    // =====================================================================

    private function seedFinanceHistory(): void
    {
        $finance = $this->users['finance'];
        Auth::login($finance);
        $journal = app(JournalService::class);

        // Saldo awal (modal disetor) - konsisten dengan saldo kas & bank.
        $journal->post(
            [
                ['account' => '1002', 'debit' => 1250000000],
                ['account' => '1001', 'debit' => 75000000],
                ['account' => '1003', 'debit' => 1000000000],
                ['account' => '3000', 'credit' => 2325000000],
            ],
            'Modal disetor awal PT Teratai Sejahtera Line (DEMO)',
            'manual',
            null,
            now()->subMonths(6)->toDateString(),
        );

        $bank = CashAccount::where('name', 'Bank BRI Operasional')->first();
        $completedVoyages = Voyage::where('voyage_status', 'completed')->orderBy('id')->get();
        $services = ServiceCatalog::where('kind', 'pendapatan')->get();

        // 14 invoice selama 4 bulan terakhir.
        for ($i = 0; $i < 14; $i++) {
            $monthOffset = $i % 4;
            $issue = now()->subMonths($monthOffset)->subDays(($i * 2) % 20 + 1);
            if ($issue->gt(now())) {
                $issue = now()->subDays($i + 1);
            }
            $customer = Customer::orderBy('id')->get()->get($i % max(Customer::count(), 1));
            $service = $services->get($i % max($services->count(), 1));
            $qty = 1;
            $price = (float) $service->default_price + (($i % 4) * 2500000);
            $voyage = $completedVoyages->get($i % max($completedVoyages->count(), 1));

            $subtotal = $qty * $price;
            $ppn = round($subtotal * 0.11);
            $pph23 = $i % 2 === 0 ? round($subtotal * 0.02) : 0;
            $total = $subtotal + $ppn - $pph23;

            $invoice = Invoice::create([
                'number' => sprintf('INV-%d-%04d', $issue->year, $i + 1),
                'customer_id' => $customer->id,
                'voyage_id' => $voyage?->id,
                'vessel_id' => $voyage?->vessel_id ?? $this->tug->id,
                'issue_date' => $issue->toDateString(),
                'due_date' => $issue->copy()->addDays(14)->toDateString(),
                'status' => 'unpaid',
                'subtotal' => $subtotal,
                'ppn_rate' => 11,
                'ppn_amount' => $ppn,
                'pph23_amount' => $pph23,
                'pph_rate' => $pph23 > 0 ? 2 : 0,
                'total' => $total,
                'paid_amount' => 0,
                'created_by' => $finance->id,
                'notes' => 'DEMO DATA - jasa '.$service->name.($voyage ? ' untuk '.$voyage->voyage_code : ''),
                'dpp' => $subtotal,
                'jasa_total' => $subtotal,
            ]);
            InvoiceItem::create([
                'invoice_id' => $invoice->id,
                'service_catalog_id' => $service->id,
                'description' => $service->name,
                'qty' => $qty,
                'price' => $price,
                'amount' => $subtotal,
                'kind' => 'jasa',
            ]);

            $journal->post(
                [
                    ['account' => '1100', 'debit' => $total],
                    ...($pph23 > 0 ? [['account' => '2101', 'debit' => $pph23]] : []),
                    ['account' => match ($service->name) {
                        'Sewa Tongkang' => '4100',
                        'Jasa Bongkar Muat' => '4300',
                        default => '4000',
                    }, 'credit' => $subtotal],
                    ...($ppn > 0 ? [['account' => '2101', 'credit' => $ppn]] : []),
                ],
                "Invoice {$invoice->number}",
                'invoice',
                $invoice->id,
                $issue->toDateString(),
            );

            if ($pph23 > 0) {
                WithholdingTax::create([
                    'type' => 'pph23',
                    'period' => $issue->format('Y-m'),
                    'date' => $issue->toDateString(),
                    'base_amount' => $subtotal,
                    'rate' => 2,
                    'tax_amount' => $pph23,
                    'counterparty' => $customer->name,
                    'ref_type' => 'invoice',
                    'ref_id' => $invoice->id,
                    'status' => $monthOffset >= 2 ? 'setor' : 'tercatat',
                    'paid_at' => $monthOffset >= 2 ? $issue->copy()->addDays(20)->toDateString() : null,
                ]);
            }

            // Sekitar 60% invoice sudah dibayar (sebagian lunas, sebagian sebagian).
            if ($i % 5 === 0 || $i % 5 === 2 || $i % 5 === 4) {
                $payDate = $issue->copy()->addDays(min(20, 3 + ($i % 7)));
                if ($payDate->gt(now())) {
                    $payDate = now()->subDays(1);
                }
                $amount = $i % 5 === 4 ? round($total / 2) : $total;

                $payment = Payment::create([
                    'invoice_id' => $invoice->id,
                    'date' => $payDate->toDateString(),
                    'amount' => $amount,
                    'method' => $i % 2 === 0 ? 'transfer' : 'giro',
                    'cash_account_id' => $bank->id,
                    'reference' => 'PAY-'.str_pad((string) ($i + 1), 4, '0', STR_PAD_LEFT),
                ]);
                $invoice->update([
                    'paid_amount' => $amount,
                    'status' => $amount >= $total - 1 ? 'paid' : 'partial',
                    'paid_at' => $amount >= $total - 1 ? $payDate->toDateString() : null,
                    'paid_method' => 'transfer',
                ]);
                $bank->increment('balance', $amount);
                $entry = $journal->post(
                    [
                        ['account' => '1002', 'debit' => $amount],
                        ['account' => '1100', 'credit' => $amount],
                    ],
                    "Pembayaran invoice {$invoice->number}",
                    'payment',
                    $invoice->id,
                    $payDate->toDateString(),
                );
                $payment->update(['journal_entry_id' => $entry->id]);
                CashTransaction::create([
                    'cash_account_id' => $bank->id,
                    'direction' => 'in',
                    'amount' => $amount,
                    'date' => $payDate->toDateString(),
                    'category' => 'pendapatan',
                    'reference' => $invoice->number,
                    'journal_entry_id' => $entry->id,
                    'created_by' => $finance->id,
                ]);
            }
        }

        // Bills (8 tagihan operasional).
        $suppliers = Supplier::orderBy('id')->get();
        $billSpecs = [
            ['bbm', 'PT Borneo Fuel Energy', 45000000, 'Pengadaan BBM solar marine'],
            ['sparepart', 'PT Sumber Part Nusantara', 12500000, 'Pengadaan sparepart mesin TB Syukur 01'],
            ['drydock', 'Galangan Kapal Teluk Bajo', 56000000, 'Drydock & perawatan lambung BG Syukur 03'],
            ['assist', 'Koperasi Kartika Pemanduan', 7500000, 'Jasa assist & pemanduan Jetty Muara Berau'],
            ['sewa', 'PT Dermaga Makmur Sejahtera', 25000000, 'Sewa pangkalan & dermaga 3 bulan'],
            ['keagenan', 'PT Pelabuhan Nusantara Jasa', 9500000, 'Jasa keagenan & pelayanan pelabuhan'],
            ['sparepart', 'PT Sumber Part Nusantara', 6800000, 'Filter, seal kit & oli hidraulik'],
            ['lainnya', 'PT Pelabuhan Nusantara Jasa', 4200000, 'Retribusi & kebersihan pelabuhan'],
        ];

        foreach ($billSpecs as $i => [$category, $supplierName, $amount, $desc]) {
            $supplier = $suppliers->firstWhere('name', $supplierName) ?? $suppliers->first();
            $issue = now()->subMonths($i % 4)->subDays(5 + $i * 2);
            if ($issue->gt(now())) {
                $issue = now()->subDays($i + 2);
            }
            $ppn = round($amount * 0.11);
            $total = $amount + $ppn;
            $voyage = $category === 'assist' ? $completedVoyages->first() : null;

            $bill = Bill::create([
                'number' => sprintf('BILL-%d-%04d', $issue->year, $i + 1),
                'supplier_id' => $supplier->id,
                'voyage_id' => $voyage?->id,
                'category' => $category,
                'issue_date' => $issue->toDateString(),
                'due_date' => $issue->copy()->addDays(21)->toDateString(),
                'status' => 'unpaid',
                'subtotal' => $amount,
                'ppn_amount' => $ppn,
                'pph_withheld' => 0,
                'total' => $total,
                'paid_amount' => 0,
                'notes' => 'DEMO DATA - '.$desc,
            ]);

            $expenseCode = match ($category) {
                'bbm' => '5000',
                'sparepart', 'drydock' => '5100',
                'assist' => '5300',
                'sewa' => '5400',
                default => '5900',
            };
            $journal->post(
                [
                    ['account' => $expenseCode, 'debit' => $amount],
                    ['account' => '1200', 'debit' => $ppn],
                    ['account' => '2100', 'credit' => $total],
                ],
                "Bill {$bill->number} - {$desc}",
                'bill',
                $bill->id,
                $issue->toDateString(),
            );

            PaymentSchedule::create([
                'ref_type' => 'bill',
                'ref_id' => $bill->id,
                'due_date' => $issue->copy()->addDays(21)->toDateString(),
                'amount' => $total,
                'description' => "Bayar bill {$bill->number} - {$desc}",
                'status' => 'menunggu',
            ]);

            if (in_array($i, [0, 1, 3, 5], true)) {
                $payDate = $issue->copy()->addDays(12);
                if ($payDate->gt(now())) {
                    $payDate = now()->subDays(1);
                }
                $payment = BillPayment::create([
                    'bill_id' => $bill->id,
                    'date' => $payDate->toDateString(),
                    'amount' => $total,
                    'method' => 'transfer',
                    'cash_account_id' => $bank->id,
                    'notes' => 'Pembayaran bill '.$bill->number.' (REF BPY-'.str_pad((string) ($i + 1), 4, '0', STR_PAD_LEFT).')',
                ]);
                $bill->update(['paid_amount' => $total, 'status' => 'paid']);
                $bank->decrement('balance', $total);
                $entry = $journal->post(
                    [
                        ['account' => '2100', 'debit' => $total],
                        ['account' => '1002', 'credit' => $total],
                    ],
                    "Pembayaran bill {$bill->number}",
                    'bill_payment',
                    $bill->id,
                    $payDate->toDateString(),
                );
                $payment->update(['journal_entry_id' => $entry->id]);
                CashTransaction::create([
                    'cash_account_id' => $bank->id,
                    'direction' => 'out',
                    'amount' => $total,
                    'date' => $payDate->toDateString(),
                    'category' => $category,
                    'reference' => $bill->number,
                    'journal_entry_id' => $entry->id,
                    'created_by' => $finance->id,
                ]);
                PaymentSchedule::where('ref_type', 'bill')->where('ref_id', $bill->id)
                    ->update(['status' => 'lunas', 'paid_at' => $payDate->toDateString()]);
            }
        }

        // Anggaran (RAB) bulan berjalan.
        $period = now()->format('Y-m');
        if (! Budget::where('period', $period)->exists()) {
            $budget = Budget::create([
                'name' => 'RAB Operasional '.$period,
                'period' => $period,
                'notes' => 'Anggaran operasional bulanan TB Syukur 01 & BG Syukur 03 (DEMO DATA).',
                'created_by' => $finance->id,
            ]);
            foreach ([['5000', 'BBM solar marine', 85000000], ['5100', 'Servis & pemeliharaan', 45000000], ['5200', 'Gaji & upah', 120000000], ['5400', 'Sewa dermaga & pangkalan', 25000000]] as [$code, $desc, $budgetAmount]) {
                BudgetLine::create([
                    'budget_id' => $budget->id,
                    'account_id' => Account::where('code', $code)->value('id'),
                    'description' => $desc,
                    'amount' => $budgetAmount,
                ]);
            }
        }

        // Tutup buku periode 4 bulan lalu (snapshot ringkas).
        $closedPeriod = now()->subMonths(4)->format('Y-m');
        \App\Models\PeriodClosure::firstOrCreate(['period' => $closedPeriod, 'type' => 'month'], [
            'status' => 'closed',
            'snapshot' => ['note' => 'Tutup buku periode '.$closedPeriod.' (DEMO DATA)'],
            'closed_at' => now()->subMonths(4)->endOfMonth(),
            'closed_by' => $finance->id,
        ]);
    }

    private function seedPayrollHistory(): void
    {
        $finance = $this->users['finance'];
        Auth::login($finance);
        $payroll = app(PayrollService::class);
        $bankPayroll = CashAccount::where('name', 'Bank Mandiri Payroll')->first();

        foreach ([2, 1] as $offset) {
            $periodDate = now()->subMonths($offset);
            $period = PayrollPeriod::firstOrCreate(['year_month' => $periodDate->format('Y-m')], ['status' => 'draft']);
            $count = $payroll->generate($period);
            $netto = (float) $period->entries()->sum('total');

            $payroll->post($period, '1003');
            $period->update(['posted_at' => $periodDate->copy()->addDays(25), 'posted_by' => $finance->id]);
            $period->entries()->update(['paid_at' => $periodDate->copy()->addDays(25)->toDateString()]);
            WithholdingTax::where('ref_type', 'payroll')->where('ref_id', $period->id)->update([
                'date' => $periodDate->copy()->addDays(25)->toDateString(),
                'status' => $offset > 1 ? 'setor' : 'tercatat',
                'paid_at' => $offset > 1 ? $periodDate->copy()->addDays(28)->toDateString() : null,
            ]);
            $bankPayroll->decrement('balance', $netto);
        }
    }

    private function seedAssetDepreciations(): void
    {
        $finance = $this->users['finance'];
        Auth::login($finance);
        $journal = app(JournalService::class);

        foreach (Asset::where('status', 'aktif')->get() as $asset) {
            if (AssetDepreciation::where('asset_id', $asset->id)->exists()) {
                continue;
            }
            $asset->update(['accumulated_depreciation' => 0]);
            $monthly = round(((float) $asset->acquisition_cost - (float) $asset->salvage_value) / max(1, $asset->useful_life_months), 2);

            foreach ([3, 2, 1] as $offset) {
                $periodDate = now()->subMonths($offset);
                $period = $periodDate->format('Y-m');
                $entry = $journal->post(
                    [
                        ['account' => '5500', 'debit' => $monthly],
                        ['account' => '1399', 'credit' => $monthly],
                    ],
                    "Penyusutan {$asset->name} ({$period})",
                    'depreciation',
                    $asset->id,
                    $periodDate->copy()->startOfMonth()->addDays(27)->toDateString(),
                );
                AssetDepreciation::create([
                    'asset_id' => $asset->id,
                    'period' => $period,
                    'amount' => $monthly,
                    'journal_entry_id' => $entry->id,
                ]);
            }
            $asset->increment('accumulated_depreciation', $monthly * 3);
        }
    }

    private function seedTaxPayments(): void
    {
        $finance = $this->users['finance'];
        Auth::login($finance);
        $journal = app(JournalService::class);
        $bank = CashAccount::where('name', 'Bank BRI Operasional')->first();

        foreach (WithholdingTax::where('status', 'setor')->whereNotNull('paid_at')->get() as $tax) {
            $existing = CashTransaction::where('reference', strtoupper($tax->type).' '.($tax->period ?? ''))->where('category', 'pajak')->first();
            if ($existing) {
                continue;
            }
            $bank->decrement('balance', $tax->tax_amount);
            $entry = $journal->post(
                [
                    ['account' => '2101', 'debit' => $tax->tax_amount],
                    ['account' => '1002', 'credit' => $tax->tax_amount],
                ],
                'Setor pajak '.strtoupper($tax->type).' periode '.($tax->period ?? '-'),
                'tax',
                $tax->id,
                $tax->paid_at,
            );
            CashTransaction::create([
                'cash_account_id' => $bank->id,
                'direction' => 'out',
                'amount' => $tax->tax_amount,
                'date' => $tax->paid_at,
                'category' => 'pajak',
                'reference' => strtoupper($tax->type).' '.($tax->period ?? ''),
                'journal_entry_id' => $entry->id,
                'created_by' => $finance->id,
            ]);
        }
    }

    // =====================================================================
    // APPROVAL, GOVERNANCE & AUDIT
    // =====================================================================

    private function seedDocumentApprovals(): void
    {
        $direktur = $this->users['direktur'];

        $docs = Document::where('verification_status', 'verified')->where('owner_type', 'vessel')
            ->orderBy('id')->limit(20)->get();
        foreach ($docs as $doc) {
            if (Approval::where('approvable_type', 'document')->where('approvable_id', $doc->id)->exists()) {
                continue;
            }
            Approval::create([
                'approvable_type' => 'document',
                'approvable_id' => $doc->id,
                'approver_id' => $direktur->id,
                'approval_scope' => 'internal',
                'approval_status' => 'approved',
                'comments' => 'Berkas lengkap & masa berlaku sesuai (DEMO DATA).',
                'decision_timestamp' => $doc->updated_at ?? now()->subDays(3),
            ]);
        }
    }

    private function seedAccountGovernance(): void
    {
        // Riwayat login awal (6 akun).
        foreach ($this->users as $key => $user) {
            LoginHistory::firstOrCreate(
                ['user_id' => $user->id, 'event' => 'login'],
                [
                    'email' => $user->email,
                    'ip_address' => '127.0.0.1',
                    'user_agent' => 'Seeder TSL',
                    'created_at' => now()->subDays(2),
                ]
            );
        }

        // Pengajuan perubahan akun resmi dibuat oleh Administrator melalui
        // Pengaturan -> Users & Roles (tidak di-seed agar akun awal tidak berubah tanpa persetujuan).

        // Contoh riwayat batch export (Developer) - audit trail.
        if (BatchExportLog::count() === 0) {
            BatchExportLog::create([
                'user_id' => $this->users['developer']->id,
                'type' => 'reports',
                'format' => 'zip',
                'params' => ['labels' => ['armada', 'rekap-nota']],
                'item_count' => 2,
                'file_name' => 'Laporan_TSL_'.now()->format('Ymd').'.zip',
                'ip_address' => '127.0.0.1',
                'created_at' => now()->subDay(),
            ]);
        }
    }

    private function seedAuditTrail(): void
    {
        if (AuditLog::count() > 0) {
            return;
        }
        Auth::login($this->users['direktur']);
        AuditService::log('created', 'company', 1, null, ['company_name' => self::COMPANY], 'Inisialisasi data awal Teratai Sejahtera Line');
        Auth::login($this->users['operasional']);
        AuditService::log('created', 'vessel', $this->tug->id, null, ['vessel_name' => $this->tug->vessel_name], 'Registrasi armada TB Syukur 01');
        AuditService::log('created', 'vessel', $this->barge->id, null, ['vessel_name' => $this->barge->vessel_name], 'Registrasi armada BG Syukur 03');
        Auth::login($this->users['finance']);
        AuditService::log('created', 'invoice', 1, null, ['note' => 'Data awal keuangan'], 'Inisialisasi transaksi keuangan');
        Auth::login($this->users['hr_inventory']);
        AuditService::log('created', 'crew', 1, null, ['note' => 'Data awal SDM'], 'Inisialisasi data awak & karyawan');
        Auth::logout();
    }
}
