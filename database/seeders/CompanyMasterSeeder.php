<?php

namespace Database\Seeders;

use App\Models\Account;
use App\Models\CashAccount;
use App\Models\Company;
use App\Models\Customer;
use App\Models\DocumentCategory;
use App\Models\DocumentRequirement;
use App\Models\DocumentTemplate;
use App\Models\ServiceCatalog;
use App\Models\Setting;
use App\Models\Supplier;
use Database\Seeders\Concerns\SeedsTerataiData;
use Illuminate\Database\Seeder;

class CompanyMasterSeeder extends Seeder
{
    use SeedsTerataiData;

    public function run(): void
    {
        $this->call(VoyageStatusSeeder::class);
        $this->syncVoyageStatuses();
        $this->seedCompanyAndSettings();
        $this->seedDocumentCategories();
        $this->seedDocumentRequirements();
        $this->seedFinanceMaster();
        $this->seedDocumentTemplates();
        $this->seedMasterFinanceParties();
    }

    /**
     * Sinkronkan opsi status perjalanan sistem dengan alur terbaru
     * (mengikuti VoyageStatusSeeder yang berjalan lebih dulu).
     */
    private function syncVoyageStatuses(): void
    {
        $statuses = [
            ['code' => 'planned', 'label' => 'Direncanakan', 'sort_order' => 1],
            ['code' => 'standby_bbm', 'label' => 'Standby di Area Pengisian BBM', 'sort_order' => 2],
            ['code' => 'filling_bbm', 'label' => 'Proses Pengisian BBM', 'sort_order' => 3],
            ['code' => 'to_vessel_point', 'label' => 'Selesai Pengisian BBM / Menuju Titik Vessel', 'sort_order' => 4],
            ['code' => 'filling_vessel', 'label' => 'Pengisian Vessel', 'sort_order' => 5],
            ['code' => 'document_bbm', 'label' => 'Perlengkapan Dokumen BBM', 'sort_order' => 6],
            ['code' => 'document_voyage', 'label' => 'Perlengkapan Dokumen Perjalanan', 'sort_order' => 7],
            ['code' => 'ready_for_departure', 'label' => 'Siap Berangkat', 'sort_order' => 8],
            ['code' => 'departed', 'label' => 'Berangkat', 'sort_order' => 9],
            ['code' => 'in_transit', 'label' => 'Dalam Pelayaran', 'sort_order' => 10],
            ['code' => 'arrived', 'label' => 'Tiba', 'sort_order' => 11],
            ['code' => 'to_unloading_point', 'label' => 'Menuju Titik Bongkar/Muat', 'sort_order' => 12],
            ['code' => 'anchored', 'label' => 'Titik Berlabuh', 'sort_order' => 13],
            ['code' => 'completed', 'label' => 'Selesai', 'sort_order' => 14],
            ['code' => 'delayed', 'label' => 'Tertunda', 'sort_order' => 98],
            ['code' => 'cancelled', 'label' => 'Dibatalkan', 'sort_order' => 99],
        ];

        foreach ($statuses as $status) {
            \App\Models\VoyageStatusOption::updateOrCreate(
                ['code' => $status['code']],
                [
                    'label' => $status['label'],
                    'sort_order' => $status['sort_order'],
                    'is_system' => true,
                    'is_active' => true,
                ]
            );
        }
    }

    private function seedCompanyAndSettings(): void
    {
        Company::updateOrCreate(
            ['company_name' => self::COMPANY],
            [
                'business_license_reference' => 'NIB-TSL-0001',
                'npwp' => '00.000.000.0-000.000',
                'address' => 'Jl. Mulawarman No. 23, Samarinda, Kalimantan Timur',
                'city' => 'Samarinda',
                'phone' => '(0541) 731034',
                'email' => 'admin@tsl.com',
            ]
        );

        $settings = [
            ['key' => 'reminder_days', 'value' => '30,14,7,0', 'group' => 'reminder'],
            ['key' => 'internal_approval_required', 'value' => '1', 'group' => 'workflow'],
            ['key' => 'external_approval_requires_evidence', 'value' => '1', 'group' => 'workflow'],
            ['key' => 'readiness_is_internal_indicator', 'value' => '1', 'group' => 'workflow'],
        ];
        foreach ($settings as $s) {
            Setting::updateOrCreate(['key' => $s['key']], $s);
        }
    }

    private function seedDocumentCategories(): void
    {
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
            DocumentCategory::updateOrCreate(['code' => $category['code']], $category);
        }
    }

    private function seedDocumentRequirements(): void
    {
        $vesselOnly = fn (?array $vesselTypes = null, ?array $navigation = null, ?array $cargo = null) => array_filter([
            'vessel_types' => $vesselTypes,
            'navigation_types' => $navigation,
            'cargo_types' => $cargo,
        ]);

        $requirements = [
            ['code' => 'A_NIB', 'name' => 'NIB (Nomor Induk Berusaha)', 'group_code' => 'A', 'applies_to' => 'vessel', 'applicability' => null, 'is_conditional' => false, 'sort' => 1],
            ['code' => 'A_NPWP', 'name' => 'NPWP Badan', 'group_code' => 'A', 'applies_to' => 'vessel', 'applicability' => null, 'is_conditional' => false, 'sort' => 2],
            ['code' => 'A_AKTA', 'name' => 'Akta Pendirian & Perubahan', 'group_code' => 'A', 'applies_to' => 'vessel', 'applicability' => null, 'is_conditional' => false, 'sort' => 3],
            ['code' => 'A_SK_MENKUMHAM', 'name' => 'SK Kemenkumham', 'group_code' => 'A', 'applies_to' => 'vessel', 'applicability' => null, 'is_conditional' => false, 'sort' => 4],
            ['code' => 'A_SIUP', 'name' => 'SIUP / OSS KBLI', 'group_code' => 'A', 'applies_to' => 'vessel', 'applicability' => null, 'is_conditional' => false, 'sort' => 5],
            ['code' => 'A_IZIN_OPERATOR', 'name' => 'Izin Operator / SIUPAL Perusahaan', 'group_code' => 'A', 'applies_to' => 'vessel', 'applicability' => null, 'is_conditional' => false, 'sort' => 6],
            ['code' => 'A_ISO', 'name' => 'Sertifikat ISO (opsional)', 'group_code' => 'A', 'applies_to' => 'vessel', 'applicability' => null, 'is_conditional' => true, 'sort' => 7],
            ['code' => 'B_STKB', 'name' => 'STKB / Surat Tanda Kebangsaan Kapal', 'group_code' => 'B', 'applies_to' => 'vessel', 'applicability' => null, 'is_conditional' => false, 'sort' => 10],
            ['code' => 'B_SURAT_UKUR', 'name' => 'Surat Ukur Kapal', 'group_code' => 'B', 'applies_to' => 'vessel', 'applicability' => null, 'is_conditional' => false, 'sort' => 11],
            ['code' => 'B_AKTA_KEPEMILIKAN', 'name' => 'Akta Kepemilikan Kapal', 'group_code' => 'B', 'applies_to' => 'vessel', 'applicability' => null, 'is_conditional' => false, 'sort' => 12],
            ['code' => 'B_CEK_FISIK', 'name' => 'Surat Keterangan Cek Fisik', 'group_code' => 'B', 'applies_to' => 'vessel', 'applicability' => null, 'is_conditional' => false, 'sort' => 13],
            ['code' => 'B_SHIP_PARTICULARS', 'name' => 'Ship Particulars', 'group_code' => 'B', 'applies_to' => 'vessel', 'applicability' => null, 'is_conditional' => false, 'sort' => 14],
            ['code' => 'B_CALLSIGN', 'name' => 'Keterangan Call Sign & MMSI', 'group_code' => 'B', 'applies_to' => 'vessel', 'applicability' => null, 'is_conditional' => false, 'sort' => 15],
            ['code' => 'C_SKL', 'name' => 'Sertifikat Kelayakan Layar (SKL)', 'group_code' => 'C', 'applies_to' => 'vessel', 'applicability' => null, 'is_conditional' => false, 'sort' => 20],
            ['code' => 'C_SART', 'name' => 'Sertifikat Keselamatan Pencarian & Penyelamatan', 'group_code' => 'C', 'applies_to' => 'vessel', 'applicability' => $vesselOnly(['kapal_penumpang']), 'is_conditional' => false, 'sort' => 21],
            ['code' => 'C_FIRE', 'name' => 'Sertifikat Alat Pemadam Kebakaran', 'group_code' => 'C', 'applies_to' => 'vessel', 'applicability' => null, 'is_conditional' => false, 'sort' => 22],
            ['code' => 'C_RADIO', 'name' => 'Sertifikat Radio / GMDSS', 'group_code' => 'C', 'applies_to' => 'vessel', 'applicability' => null, 'is_conditional' => false, 'sort' => 23],
            ['code' => 'C_PEMERIKSAAN_TAHUNAN', 'name' => 'Surat Keterangan Pemeriksaan Tahunan', 'group_code' => 'C', 'applies_to' => 'vessel', 'applicability' => null, 'is_conditional' => false, 'sort' => 24],
            ['code' => 'C_DRYDOCK', 'name' => 'Laporan Drydock / Docking', 'group_code' => 'C', 'applies_to' => 'vessel', 'applicability' => null, 'is_conditional' => false, 'sort' => 25],
            ['code' => 'C_ISPS', 'name' => 'Sertifikat ISPS', 'group_code' => 'C', 'applies_to' => 'vessel', 'applicability' => $vesselOnly(['kapal_penumpang']), 'is_conditional' => true, 'sort' => 26],
            ['code' => 'D_CREW_LIST', 'name' => 'Crew List', 'group_code' => 'D', 'applies_to' => 'vessel', 'applicability' => null, 'is_conditional' => false, 'sort' => 30],
            ['code' => 'D_SKK', 'name' => 'Sertifikat Kompetensi (SKK) Awak', 'group_code' => 'D', 'applies_to' => 'vessel', 'applicability' => null, 'is_conditional' => false, 'sort' => 31],
            ['code' => 'D_MEDICAL', 'name' => 'Surat Kesehatan Pelaut (Medical Fitness)', 'group_code' => 'D', 'applies_to' => 'vessel', 'applicability' => null, 'is_conditional' => false, 'sort' => 32],
            ['code' => 'D_BST', 'name' => 'Basic Safety Training (BST)', 'group_code' => 'D', 'applies_to' => 'vessel', 'applicability' => null, 'is_conditional' => false, 'sort' => 33],
            ['code' => 'E_SPB', 'name' => 'Permohonan SPB/SPOG', 'group_code' => 'E', 'applies_to' => 'voyage', 'applicability' => null, 'is_conditional' => false, 'sort' => 40],
            ['code' => 'E_SURAT_NAKHODA', 'name' => 'Surat Pernyataan Nakhoda', 'group_code' => 'E', 'applies_to' => 'voyage', 'applicability' => null, 'is_conditional' => false, 'sort' => 41],
            ['code' => 'E_MANIFEST', 'name' => 'Manifest', 'group_code' => 'E', 'applies_to' => 'voyage', 'applicability' => null, 'is_conditional' => false, 'sort' => 42],
            ['code' => 'E_INSTRUKSI', 'name' => 'Instruksi Pengangkutan / Pelayaran', 'group_code' => 'E', 'applies_to' => 'voyage', 'applicability' => null, 'is_conditional' => false, 'sort' => 43],
            ['code' => 'E_KONTRAK', 'name' => 'SPAL (Surat Perjanjian Angkutan Laut)', 'group_code' => 'E', 'applies_to' => 'voyage', 'applicability' => null, 'is_conditional' => false, 'sort' => 44],
            ['code' => 'E_SURAT_MUAT', 'name' => 'DSR (Draft Survey Report)', 'group_code' => 'E', 'applies_to' => 'voyage', 'applicability' => null, 'is_conditional' => false, 'sort' => 45],
            ['code' => 'E_BUKTI_TIMBANG', 'name' => 'Bukti Timbang Muatan', 'group_code' => 'E', 'applies_to' => 'voyage', 'applicability' => $vesselOnly(null, null, ['batu_bara', 'semen']), 'is_conditional' => true, 'sort' => 46],
            ['code' => 'E_UJI_MUTU', 'name' => 'Dokumen Uji Mutu Muatan', 'group_code' => 'E', 'applies_to' => 'voyage', 'applicability' => $vesselOnly(null, null, ['batu_bara']), 'is_conditional' => true, 'sort' => 47],
            ['code' => 'E_MANIFEST_PENUMPANG', 'name' => 'Manifest Penumpang', 'group_code' => 'E', 'applies_to' => 'voyage', 'applicability' => $vesselOnly(['kapal_penumpang']), 'is_conditional' => false, 'sort' => 48],
            ['code' => 'E_REKAP_TIKET', 'name' => 'Rekap Tiket / Reservasi', 'group_code' => 'E', 'applies_to' => 'voyage', 'applicability' => $vesselOnly(['kapal_penumpang']), 'is_conditional' => true, 'sort' => 49],
            ['code' => 'E_SURAT_ASSIST', 'name' => 'Surat Assist', 'group_code' => 'E', 'applies_to' => 'voyage', 'applicability' => $vesselOnly(['tugboat', 'tongkang']), 'is_conditional' => true, 'sort' => 49],
            ['code' => 'F_LAPORAN_BERANGKAT', 'name' => 'Laporan Keberangkatan', 'group_code' => 'F', 'applies_to' => 'voyage', 'applicability' => null, 'is_conditional' => false, 'sort' => 50],
            ['code' => 'F_LAPORAN_TIBA', 'name' => 'Laporan Kedatangan', 'group_code' => 'F', 'applies_to' => 'voyage', 'applicability' => null, 'is_conditional' => false, 'sort' => 51],
            ['code' => 'F_BUKTI_BONGKAR', 'name' => 'Bukti Bongkar Muat & Laporan Penutupan', 'group_code' => 'F', 'applies_to' => 'voyage', 'applicability' => null, 'is_conditional' => false, 'sort' => 52],
            ['code' => 'F_BUKTI_TERIMA', 'name' => 'Bukti Penerimaan Muatan (Receipt)', 'group_code' => 'F', 'applies_to' => 'voyage', 'applicability' => $vesselOnly(['tongkang', 'tugboat']), 'is_conditional' => false, 'sort' => 53],
        ];

        foreach ($requirements as $req) {
            DocumentRequirement::updateOrCreate(['code' => $req['code']], $req);
        }

        // Item lama yang sudah digabung ke "Bukti Bongkar Muat & Laporan Penutupan" tidak lagi dipakai.
        $obsolete = DocumentRequirement::where('code', 'F_PENUTUPAN')->first();
        if ($obsolete && ! \App\Models\VoyageChecklist::where('requirement_id', $obsolete->id)->exists()) {
            $obsolete->delete();
        }
    }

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
            ['name' => 'Bank BRI Operasional', 'type' => 'bank', 'account_number' => '0000-TSL-001', 'account_id' => Account::where('code', '1002')->value('id'), 'balance' => 1250000000, 'bank_name' => 'Bank BRI Cab. Samarinda', 'account_holder' => self::COMPANY],
            ['name' => 'Bank Mandiri Payroll', 'type' => 'bank', 'account_number' => '0000-TSL-002', 'account_id' => Account::where('code', '1003')->value('id'), 'balance' => 1000000000, 'bank_name' => 'Bank Mandiri', 'account_holder' => self::COMPANY],
        ];
        foreach ($cashAccounts as $ca) {
            CashAccount::updateOrCreate(['name' => $ca['name']], $ca);
        }
    }

    private function seedDocumentTemplates(): void
    {
        $defaults = [
            'bank' => 'Bank BRI Cab. Samarinda - a/c 0000-TSL-001 a.n. PT Teratai Sejahtera Line',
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
            DocumentTemplate::firstOrCreate(
                ['code' => $code],
                [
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
                ]
            );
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
                'notes' => 'sektor '.$note,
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
                'notes' => null,
            ]);
        }
    }
}
