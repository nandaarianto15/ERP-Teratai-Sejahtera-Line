<?php

namespace App\Exports;

use Maatwebsite\Excel\Concerns\Export;
use Maatwebsite\Excel\Concerns\FromArray;
use Maatwebsite\Excel\Concerns\ShouldAutoSize;
use Maatwebsite\Excel\Concerns\WithColumnWidths;
use Maatwebsite\Excel\Concerns\WithDefaultStyles;
use Maatwebsite\Excel\Concerns\WithMultipleSheets;
use Maatwebsite\Excel\Concerns\WithProperties;
use Maatwebsite\Excel\Concerns\WithStyles;
use Maatwebsite\Excel\Concerns\WithTitle;
use PhpOffice\PhpSpreadsheet\Style\Style;
use PhpOffice\PhpSpreadsheet\Worksheet\Worksheet;

/**
 * Export Excel Analytics Teratai Sejahtera Line.
 * Format tersendiri berupa workbook multi-sheet yang terstruktur per modul,
 * bukan salinan tampilan halaman web.
 */
class AnalyticsExport implements Export, WithMultipleSheets, WithProperties
{
    public function __construct(private array $data) {}

    public function properties(): array
    {
        return [
            'creator' => 'Teratai Sejahtera Line ERP',
            'lastModifiedBy' => 'Teratai Sejahtera Line ERP',
            'title' => 'Analytics Report Teratai Sejahtera Line',
            'description' => 'Analisis lintas modul dari data operasional, keuangan, SDM, inventory, BBM, dan dokumen.',
            'company' => 'PT Teratai Sejahtera Line',
        ];
    }

    public function sheets(): array
    {
        return [
            new AnalyticsDataSheet('Ringkasan', $this->overviewSheet()),
            new AnalyticsDataSheet('Keuangan', $this->financeSheet()),
            new AnalyticsDataSheet('Operasional', $this->operationsSheet()),
            new AnalyticsDataSheet('SDM & Payroll', $this->hrSheet()),
            new AnalyticsDataSheet('Inventory & BBM', $this->inventorySheet()),
            new AnalyticsDataSheet('Dokumen', $this->documentsSheet()),
            new AnalyticsDataSheet('Analisis', $this->insightsSheet()),
        ];
    }

    private function builder(string $title): AnalyticsSheetBuilder
    {
        return new AnalyticsSheetBuilder($title, $this->data['meta'] ?? []);
    }

    private function overviewSheet(): array
    {
        $b = $this->builder('RINGKASAN EKSEKUTIF ANALYTICS');
        $o = $this->data['overview'] ?? [];
        $insights = $this->data['insights'] ?? [];

        $b->section('Indikator Utama Lintas Modul');
        $b->header(['Indikator', 'Nilai', 'Satuan / Keterangan']);
        foreach ([
            ['Pendapatan', $o['revenue'] ?? 0, 'Rp'],
            ['Biaya', $o['cost'] ?? 0, 'Rp'],
            ['Laba', $o['profit'] ?? 0, 'Rp'],
            ['Margin', $o['margin'] ?? 0, '%'],
            ['Piutang Usaha', $o['receivables'] ?? 0, 'Rp'],
            ['Hutang Usaha', $o['payables'] ?? 0, 'Rp'],
            ['Saldo Kas & Bank', $o['cash_balance'] ?? 0, 'Rp'],
            ['Arus Kas Bersih', $o['cash_burn'] ?? 0, 'Rp'],
            ['Jumlah Kapal', $o['vessels_total'] ?? 0, 'unit'],
            ['Kapal Aktif', $o['vessels_active'] ?? 0, 'unit'],
            ['Total Voyage', $o['voyages_total'] ?? 0, 'voyage'],
            ['Konsumsi BBM Kapal', $o['fuel_liters'] ?? 0, 'liter'],
            ['Biaya BBM Kapal', $o['fuel_cost'] ?? 0, 'Rp'],
            ['Anomali BBM', $o['fuel_anomalies'] ?? 0, 'trip'],
            ['Total Tenaga Kerja', $o['workforce_total'] ?? 0, 'orang'],
            ['Tenaga Kerja Aktif', $o['workforce_active'] ?? 0, 'orang'],
            ['Payroll Bersih', $o['payroll_net'] ?? 0, 'Rp'],
            ['Tingkat Kehadiran', $o['attendance_rate'] ?? 0, '%'],
            ['Sisa Kasbon', $o['kasbon_remaining'] ?? 0, 'Rp'],
            ['Nilai Inventory', $o['inventory_value'] ?? 0, 'Rp'],
            ['Stok BBM POS', $o['bbm_stock_liters'] ?? 0, 'liter'],
            ['Margin BBM POS', $o['bbm_margin'] ?? 0, 'Rp'],
            ['Total Dokumen', $o['documents_total'] ?? 0, 'dokumen'],
            ['Dokumen Terverifikasi', $o['documents_verified_pct'] ?? 0, '%'],
            ['Dokumen Kedaluwarsa', $o['documents_expired'] ?? 0, 'dokumen'],
            ['Rata-rata Kelengkapan Kapal', $o['completeness_avg'] ?? 0, '%'],
            ['Total Approval', $o['approvals_total'] ?? 0, 'catatan'],
        ] as $row) {
            $b->row($row);
        }
        $b->blank();
        $b->section('Ringkasan Temuan Otomatis');
        $b->header(['Kategori', 'Tone', 'Temuan', 'Metrik']);
        foreach ($insights as $insight) {
            $b->row([
                $insight['category'] ?? '-',
                $insight['tone'] ?? '-',
                ($insight['title'] ?? '-').' - '.($insight['detail'] ?? ''),
                $insight['metric'] ?? '-',
            ]);
        }

        return $b->build([36, 24, 34, 28]);
    }

    private function financeSheet(): array
    {
        $b = $this->builder('ANALISIS KEUANGAN');
        $f = $this->data['finance'] ?? [];
        $monthly = $f['monthly'] ?? [];

        $b->section('Ringkasan Keuangan');
        $b->header(['Komponen', 'Nilai (Rp)', 'Jumlah / Keterangan']);
        $s = $f['summary'] ?? [];
        foreach ([
            ['Pendapatan', $s['revenue'] ?? 0, 'total invoice periode'],
            ['Biaya', $s['cost'] ?? 0, 'total bill periode'],
            ['Laba', $s['profit'] ?? 0, 'pendapatan - biaya'],
            ['Margin (%)', $s['margin'] ?? 0, 'laba / pendapatan'],
            ['Piutang Usaha', $s['receivables'] ?? 0, 'sisa tagihan belum lunas'],
            ['Hutang Usaha', $s['payables'] ?? 0, 'sisa kewajiban belum lunas'],
            ['Saldo Kas & Bank', $s['cash_balance'] ?? 0, 'hak akses saldo'],
            ['Kas Masuk', $s['cash_in'] ?? 0, 'transaksi kas periode'],
            ['Kas Keluar', $s['cash_out'] ?? 0, 'transaksi kas periode'],
            ['Arus Kas Bersih', $s['net_cash'] ?? 0, 'kas masuk - kas keluar'],
            ['Invoice Terbayar', $s['invoice_paid'] ?? 0, 'nilai invoice lunas'],
            ['Bill Terbayar', $s['bill_paid'] ?? 0, 'nilai bill lunas'],
            ['Jumlah Invoice', $s['invoice_count'] ?? 0, 'dokumen'],
            ['Jumlah Bill', $s['bill_count'] ?? 0, 'dokumen'],
        ] as $row) {
            $b->row($row);
        }

        $b->section('Tren Bulanan Keuangan');
        $b->header(['Bulan', 'Pendapatan (Rp)', 'Biaya (Rp)', 'Laba (Rp)', 'Margin (%)', 'Kas Masuk (Rp)', 'Kas Keluar (Rp)', 'Arus Kas Bersih (Rp)', 'Invoice', 'Bill']);
        foreach ($monthly as $m) {
            $b->row([
                $m['label'] ?? '-', $m['revenue'] ?? 0, $m['cost'] ?? 0, $m['profit'] ?? 0,
                $m['margin'] ?? 0, $m['cash_in'] ?? 0, $m['cash_out'] ?? 0, $m['net_cash'] ?? 0,
                $m['invoice_count'] ?? 0, $m['bill_count'] ?? 0,
            ]);
        }

        $b->section('Status Pembayaran Invoice');
        $b->header(['Status Pelunasan', 'Jumlah Invoice', 'Total Nilai (Rp)']);
        foreach ($f['invoice_status'] ?? [] as $row) {
            $b->row([$row['label'] ?? $row['status'] ?? '-', $row['count'] ?? 0, $row['total'] ?? 0]);
        }

        $b->section('Status Pembayaran Bill');
        $b->header(['Status Pelunasan', 'Jumlah Bill', 'Total Nilai (Rp)']);
        foreach ($f['bill_status'] ?? [] as $row) {
            $b->row([$row['label'] ?? $row['status'] ?? '-', $row['count'] ?? 0, $row['total'] ?? 0]);
        }

        $b->section('Umur Piutang (AR Aging)');
        $b->header(['Kelompok Umur', 'Nilai (Rp)']);
        $ar = $f['aging_ar'] ?? [];
        foreach ([
            ['Belum Jatuh Tempo', $ar['current'] ?? 0],
            ['Terlambat 1-30 Hari', $ar['d1_30'] ?? 0],
            ['Terlambat 31-60 Hari', $ar['d31_60'] ?? 0],
            ['Terlambat > 60 Hari', $ar['d60_plus'] ?? 0],
            ['Total Piutang', $ar['total'] ?? 0],
            ['Jumlah Overdue', $ar['overdue_count'] ?? 0],
        ] as $row) {
            $b->row($row);
        }

        $b->section('Umur Hutang (AP Aging)');
        $b->header(['Kelompok Umur', 'Nilai (Rp)']);
        $ap = $f['aging_ap'] ?? [];
        foreach ([
            ['Belum Jatuh Tempo', $ap['current'] ?? 0],
            ['Terlambat 1-30 Hari', $ap['d1_30'] ?? 0],
            ['Terlambat 31-60 Hari', $ap['d31_60'] ?? 0],
            ['Terlambat > 60 Hari', $ap['d60_plus'] ?? 0],
            ['Total Hutang', $ap['total'] ?? 0],
            ['Jumlah Overdue', $ap['overdue_count'] ?? 0],
        ] as $row) {
            $b->row($row);
        }

        $b->section('Pajak');
        $b->header(['Jenis Pajak', 'Nilai (Rp)']);
        $tax = $f['tax'] ?? [];
        foreach ([
            ['PPN Keluaran', $tax['ppn_keluaran'] ?? 0],
            ['PPN Masukan', $tax['ppn_masukan'] ?? 0],
            ['PPN Neto', $tax['ppn_net'] ?? 0],
            ['PPh 23', $tax['pph23'] ?? 0],
            ['PPh 21', $tax['pph21'] ?? 0],
        ] as $row) {
            $b->row($row);
        }

        $b->section('Customer Teratas');
        $b->header(['Customer', 'Jumlah Invoice', 'Total (Rp)', 'Terbayar (Rp)', 'Outstanding (Rp)']);
        foreach ($f['top_customers'] ?? [] as $row) {
            $b->row([$row['name'] ?? '-', $row['count'] ?? 0, $row['total'] ?? 0, $row['paid'] ?? 0, $row['outstanding'] ?? 0]);
        }

        $b->section('Supplier Teratas');
        $b->header(['Supplier', 'Jumlah Bill', 'Total (Rp)', 'Terbayar (Rp)', 'Outstanding (Rp)']);
        foreach ($f['top_suppliers'] ?? [] as $row) {
            $b->row([$row['name'] ?? '-', $row['count'] ?? 0, $row['total'] ?? 0, $row['paid'] ?? 0, $row['outstanding'] ?? 0]);
        }

        $b->section('Komposisi Biaya dari Bill per Kategori');
        $b->header(['Kategori Bill', 'Jumlah Bill', 'Total (Rp)']);
        foreach ($f['bill_categories'] ?? [] as $row) {
            $b->row([$row['label'] ?? $row['category'] ?? '-', $row['count'] ?? 0, $row['total'] ?? 0]);
        }

        $b->section('Saldo Kas & Bank');
        $b->header(['Nama Akun', 'Tipe', 'Saldo (Rp)']);
        foreach ($f['cash_accounts'] ?? [] as $row) {
            $b->row([$row['name'] ?? '-', $row['type'] ?? '-', $row['balance'] ?? 0]);
        }

        $b->section('Aset Tetap');
        $b->header(['Kategori Aset', 'Jumlah', 'Harga Perolehan (Rp)', 'Akumulasi Penyusutan (Rp)', 'Nilai Buku (Rp)']);
        foreach ($f['assets']['by_category'] ?? [] as $row) {
            $b->row([$row['category'] ?? '-', $row['count'] ?? 0, $row['cost'] ?? 0, 0, $row['book_value'] ?? 0]);
        }

        $b->section('Realisasi Anggaran');
        $b->header(['Nama Anggaran', 'Periode', 'Anggaran (Rp)', 'Realisasi (Rp)', 'Sisa (Rp)', 'Pemakaian (%)']);
        foreach ($f['budgets'] ?? [] as $row) {
            $b->row([$row['name'] ?? '-', $row['period'] ?? '-', $row['budget'] ?? 0, $row['real'] ?? 0, $row['remaining'] ?? 0, $row['usage_pct'] ?? 0]);
        }
        $bt = $f['budget_total'] ?? [];
        $b->row(['TOTAL', '-', $bt['budget'] ?? 0, $bt['real'] ?? 0, $bt['remaining'] ?? 0, '']);

        return $b->build([28, 20, 20, 20, 18, 20, 20, 20, 12, 12]);
    }

    private function operationsSheet(): array
    {
        $b = $this->builder('ANALISIS OPERASIONAL, ARMADA & VOYAGE');
        $op = $this->data['operations'] ?? [];
        $s = $op['summary'] ?? [];

        $b->section('Ringkasan Operasional');
        $b->header(['Indikator', 'Nilai', 'Satuan']);
        foreach ([
            ['Total Kapal', $s['vessels_total'] ?? 0, 'unit'],
            ['Kapal Aktif', $s['vessels_active'] ?? 0, 'unit'],
            ['Total Voyage', $s['voyages_total'] ?? 0, 'voyage'],
            ['Voyage Selesai', $s['voyages_completed'] ?? 0, 'voyage'],
            ['Voyage Terlambat', $s['voyages_delayed'] ?? 0, 'voyage'],
            ['Voyage Dibatalkan', $s['voyages_cancelled'] ?? 0, 'voyage'],
            ['Total Trip BBM Kapal', $s['fuel_trips'] ?? 0, 'trip'],
            ['Konsumsi BBM Kapal', $s['fuel_liters'] ?? 0, 'liter'],
            ['Biaya BBM Kapal', $s['fuel_cost'] ?? 0, 'Rp'],
            ['Anomali BBM', $s['fuel_anomalies'] ?? 0, 'trip'],
            ['BBM Waspada', $s['fuel_waspada'] ?? 0, 'trip'],
            ['Jumlah Servis', $s['service_count'] ?? 0, 'pekerjaan'],
            ['Biaya Servis', $s['service_cost'] ?? 0, 'Rp'],
            ['Rata-rata Kelengkapan Dokumen', $s['completeness_avg'] ?? 0, '%'],
            ['Total Approval', $s['approvals_total'] ?? 0, 'catatan'],
            ['Approval Disetujui', $s['approvals_approved'] ?? 0, 'catatan'],
            ['Approval Perlu Revisi', $s['approvals_revision'] ?? 0, 'catatan'],
            ['Approval Ditolak', $s['approvals_rejected'] ?? 0, 'catatan'],
        ] as $row) {
            $b->row($row);
        }

        $b->section('Armada per Jenis');
        $b->header(['Jenis Kapal', 'Jumlah']);
        foreach ($op['vessel_type'] ?? [] as $row) {
            $b->row([$row['label'] ?? $row['type'] ?? '-', $row['count'] ?? 0]);
        }

        $b->section('Armada per Status Operasional');
        $b->header(['Status Operasional', 'Jumlah']);
        foreach ($op['vessel_status'] ?? [] as $row) {
            $b->row([$row['label'] ?? $row['status'] ?? '-', $row['count'] ?? 0]);
        }

        $b->section('Status Voyage');
        $b->header(['Status Voyage', 'Jumlah']);
        foreach ($op['voyage_status'] ?? [] as $row) {
            $b->row([$row['label'] ?? $row['status'] ?? '-', $row['count'] ?? 0]);
        }

        $b->section('Tren Voyage Bulanan per Status');
        $b->header(['Bulan', 'Total Voyage', 'Rincian Status (label sesuai Voyage Management)']);
        $voyageLabels = [
            'planned' => 'Direncanakan', 'standby_bbm' => 'Standby di Area Pengisian BBM', 'filling_bbm' => 'Proses Pengisian BBM',
            'to_vessel_point' => 'Selesai Pengisian BBM / Menuju Titik Vessel', 'filling_vessel' => 'Pengisian Vessel',
            'document_bbm' => 'Perlengkapan Dokumen BBM', 'document_voyage' => 'Perlengkapan Dokumen Perjalanan',
            'ready_for_departure' => 'Siap Berangkat', 'departed' => 'Berangkat', 'in_transit' => 'Dalam Pelayaran',
            'arrived' => 'Tiba', 'to_unloading_point' => 'Menuju Titik Bongkar/Muat', 'anchored' => 'Titik Berlabuh', 'completed' => 'Selesai',
            'delayed' => 'Tertunda', 'cancelled' => 'Dibatalkan',
        ];
        foreach ($op['voyage_monthly'] ?? [] as $row) {
            $parts = [];
            foreach (($row['status_counts'] ?? []) as $status => $count) {
                if ((int) $count > 0) {
                    $parts[] = ($voyageLabels[$status] ?? $status).': '.$count;
                }
            }
            $b->row([$row['label'] ?? '-', $row['total'] ?? 0, implode('; ', $parts) ?: '-']);
        }

        $b->section('Rute Teratas');
        $b->header(['Rute', 'Jumlah Voyage', 'Pendapatan (Rp)', 'Biaya (Rp)']);
        foreach ($op['top_routes'] ?? [] as $row) {
            $b->row([$row['route'] ?? '-', $row['count'] ?? 0, $row['revenue'] ?? 0, $row['cost'] ?? 0]);
        }

        $b->section('Tren BBM Kapal Bulanan');
        $b->header(['Bulan', 'Liter', 'Biaya (Rp)', 'Trip', 'Anomali']);
        foreach ($op['fuel_monthly'] ?? [] as $row) {
            $b->row([$row['label'] ?? '-', $row['liters'] ?? 0, $row['cost'] ?? 0, $row['trips'] ?? 0, $row['anomalies'] ?? 0]);
        }

        $b->section('Konsumsi BBM per Kapal');
        $b->header(['Kapal', 'Trip', 'Liter', 'Biaya (Rp)', 'Rata-rata L/jam', 'Anomali']);
        foreach ($op['fuel_by_vessel'] ?? [] as $row) {
            $b->row([$row['vessel'] ?? '-', $row['trips'] ?? 0, $row['liters'] ?? 0, $row['cost'] ?? 0, $row['avg_lph'] ?? 0, $row['anomalies'] ?? 0]);
        }

        $b->section('Status Analisis BBM');
        $b->header(['Status', 'Jumlah Trip', 'Biaya (Rp)']);
        foreach ($op['fuel_status'] ?? [] as $row) {
            $b->row([$row['label'] ?? $row['status'] ?? '-', $row['count'] ?? 0, $row['cost'] ?? 0]);
        }

        $b->section('Tren Servis Bulanan');
        $b->header(['Bulan', 'Jumlah Servis', 'Biaya (Rp)']);
        foreach ($op['service_monthly'] ?? [] as $row) {
            $b->row([$row['label'] ?? '-', $row['count'] ?? 0, $row['cost'] ?? 0]);
        }

        $b->section('Servis per Jenis');
        $b->header(['Jenis Servis', 'Jumlah', 'Biaya (Rp)']);
        foreach ($op['service_by_type'] ?? [] as $row) {
            $b->row([$row['label'] ?? $row['type'] ?? '-', $row['count'] ?? 0, $row['cost'] ?? 0]);
        }

        $b->section('Status Servis');
        $b->header(['Status', 'Jumlah', 'Biaya (Rp)']);
        foreach ($op['service_status'] ?? [] as $row) {
            $b->row([$row['label'] ?? $row['status'] ?? '-', $row['count'] ?? 0, $row['cost'] ?? 0]);
        }

        $b->section('Kelengkapan Dokumen Kapal');
        $b->header(['Kelompok', 'Jumlah Kapal']);
        foreach ($op['completeness_buckets'] ?? [] as $row) {
            $b->row([$row['label'] ?? '-', $row['count'] ?? 0]);
        }
        $b->header(['Kapal', 'Jenis', 'Kelengkapan (%)', 'Dokumen Kurang']);
        foreach ($op['completeness_lowest'] ?? [] as $row) {
            $b->row([$row['vessel'] ?? '-', $row['vessel_type'] ?? '-', $row['percent'] ?? 0, $row['missing'] ?? 0]);
        }

        $b->section('Approval per Status');
        $b->header(['Status', 'Jumlah']);
        foreach ($op['approval_status'] ?? [] as $row) {
            $b->row([$row['label'] ?? $row['status'] ?? '-', $row['count'] ?? 0]);
        }
        $b->header(['Lingkup Approval', 'Jumlah']);
        foreach ($op['approval_scope'] ?? [] as $row) {
            $b->row([$row['label'] ?? $row['scope'] ?? '-', $row['count'] ?? 0]);
        }
        $b->header(['Jenis Approval', 'Jumlah']);
        foreach ($op['approval_type'] ?? [] as $row) {
            $b->row([$row['label'] ?? $row['type'] ?? '-', $row['count'] ?? 0]);
        }

        return $b->build([34, 20, 22, 22, 18, 18]);
    }

    private function hrSheet(): array
    {
        $b = $this->builder('ANALISIS SDM, PAYROLL & ABSENSI');
        $hr = $this->data['hr'] ?? [];
        $s = $hr['summary'] ?? [];

        $b->section('Ringkasan SDM');
        $b->header(['Indikator', 'Nilai', 'Satuan']);
        foreach ([
            ['Total Tenaga Kerja', $s['workforce_total'] ?? 0, 'orang'],
            ['Tenaga Kerja Aktif', $s['workforce_active'] ?? 0, 'orang'],
            ['Total ABK', $s['abk_total'] ?? 0, 'orang'],
            ['ABK Aktif', $s['abk_active'] ?? 0, 'orang'],
            ['Total Karyawan Kantor', $s['office_total'] ?? 0, 'orang'],
            ['Karyawan Kantor Aktif', $s['office_active'] ?? 0, 'orang'],
            ['PKWT', $s['pkwt'] ?? 0, 'orang'],
            ['PKWTT', $s['pkwtt'] ?? 0, 'orang'],
            ['Payroll Bruto', $s['payroll_gross'] ?? 0, 'Rp'],
            ['Payroll Bersih', $s['payroll_net'] ?? 0, 'Rp'],
            ['PPh 21 Payroll', $s['payroll_pph21'] ?? 0, 'Rp'],
            ['BPJS Perusahaan', $s['payroll_bpjs_company'] ?? 0, 'Rp'],
            ['Tingkat Kehadiran', $s['attendance_rate'] ?? 0, '%'],
            ['Sisa Kasbon', $s['kasbon_remaining'] ?? 0, 'Rp'],
            ['Kontrak Berakhir 90 Hari', $s['contract_expiring_90'] ?? 0, 'orang'],
            ['Kontrak Sudah Berakhir', $s['contract_expired'] ?? 0, 'orang'],
            ['Sertifikat Kedaluwarsa', $s['certs_expired'] ?? 0, 'dokumen'],
            ['Sertifikat Kedaluwarsa 60 Hari', $s['certs_expiring_60'] ?? 0, 'dokumen'],
        ] as $row) {
            $b->row($row);
        }

        $b->section('Komposisi Tenaga Kerja');
        $b->header(['Kategori', 'Total', 'Aktif']);
        foreach ($hr['by_category'] ?? [] as $row) {
            $b->row([$row['name'] ?? '-', $row['value'] ?? 0, $row['active'] ?? 0]);
        }
        $b->header(['Hubungan Kerja', 'Jumlah']);
        foreach ($hr['employment_type'] ?? [] as $row) {
            $b->row([$row['name'] ?? '-', $row['value'] ?? 0]);
        }
        $b->header(['Tipe Upah', 'Jumlah']);
        foreach ($hr['wage_type'] ?? [] as $row) {
            $b->row([$row['name'] ?? '-', $row['value'] ?? 0]);
        }
        $b->header(['Jabatan ABK', 'Jumlah']);
        foreach ($hr['rank_distribution'] ?? [] as $row) {
            $b->row([$row['name'] ?? '-', $row['value'] ?? 0]);
        }
        $b->header(['Departemen', 'Jumlah']);
        foreach ($hr['department_distribution'] ?? [] as $row) {
            $b->row([$row['name'] ?? '-', $row['value'] ?? 0]);
        }
        $b->header(['Gender', 'Jumlah']);
        foreach ($hr['gender'] ?? [] as $row) {
            $b->row([$row['name'] ?? '-', $row['value'] ?? 0]);
        }

        $b->section('Payroll Bulanan');
        $b->header(['Bulan', 'Slip', 'Bruto (Rp)', 'Bersih (Rp)', 'PPh 21 (Rp)', 'BPJS Karyawan (Rp)', 'BPJS Perusahaan (Rp)', 'Rata-rata Bersih (Rp)']);
        foreach ($hr['payroll_monthly'] ?? [] as $row) {
            $b->row([
                $row['label'] ?? '-', $row['slips'] ?? 0, $row['gross'] ?? 0, $row['net'] ?? 0,
                $row['pph21'] ?? 0, $row['bpjs_employee'] ?? 0, $row['bpjs_company'] ?? 0, $row['avg_net'] ?? 0,
            ]);
        }

        $b->section('Payroll per Kategori');
        $b->header(['Kategori', 'Slip', 'Bruto (Rp)', 'Bersih (Rp)', 'PPh 21 (Rp)']);
        foreach ($hr['payroll_by_category'] ?? [] as $row) {
            $b->row([$row['category'] ?? '-', $row['slips'] ?? 0, $row['gross'] ?? 0, $row['net'] ?? 0, $row['pph21'] ?? 0]);
        }

        $b->section('Payroll per Tipe');
        $b->header(['Tipe Payroll', 'Slip', 'Bersih (Rp)']);
        foreach ($hr['payroll_by_type'] ?? [] as $row) {
            $b->row([$row['type'] ?? '-', $row['slips'] ?? 0, $row['net'] ?? 0]);
        }

        $b->section('Kasbon Karyawan');
        $b->header(['Keterangan', 'Nilai']);
        $k = $hr['kasbon'] ?? [];
        $b->row(['Total Kasbon', $k['count'] ?? 0]);
        $b->row(['Kasbon Aktif', $k['active_count'] ?? 0]);
        $b->row(['Total Nilai Kasbon (Rp)', $k['total_amount'] ?? 0]);
        $b->row(['Sudah Dibayar (Rp)', $k['paid'] ?? 0]);
        $b->row(['Sisa Kasbon (Rp)', $k['remaining'] ?? 0]);

        $b->section('Absensi');
        $b->header(['Indikator', 'Nilai']);
        $a = $hr['attendance'] ?? [];
        $b->row(['Total Catatan', $a['records'] ?? 0]);
        $b->row(['Hadir', $a['hadir'] ?? 0]);
        $b->row(['Tingkat Kehadiran (%)', $a['rate'] ?? 0]);
        $b->row(['Terlambat', $a['late'] ?? 0]);
        $b->row(['Jam Lembur', $a['overtime_hours'] ?? 0]);
        $b->row(['Jam Lembur Disetujui', $a['overtime_approved'] ?? 0]);

        $b->header(['Bulan', 'Hadir', 'Izin', 'Sakit', 'Cuti', 'Alpa', 'Total', 'Kehadiran (%)', 'Terlambat', 'Lembur (jam)']);
        foreach ($hr['attendance_monthly'] ?? [] as $row) {
            $b->row([
                $row['label'] ?? '-', $row['hadir'] ?? 0, $row['izin'] ?? 0, $row['sakit'] ?? 0,
                $row['cuti'] ?? 0, $row['alpa'] ?? 0, $row['total'] ?? 0, $row['rate'] ?? 0,
                $row['late'] ?? 0, $row['overtime'] ?? 0,
            ]);
        }

        $b->header(['Status Absensi', 'Jumlah']);
        foreach ($hr['attendance_status'] ?? [] as $row) {
            $b->row([$row['status'] ?? '-', $row['count'] ?? 0]);
        }

        $b->section('Cuti & Izin');
        $b->header(['Jenis Cuti', 'Jumlah Pengajuan', 'Total Hari']);
        foreach ($hr['leave_by_type'] ?? [] as $row) {
            $b->row([$row['type'] ?? '-', $row['count'] ?? 0, $row['days'] ?? 0]);
        }
        $b->header(['Status Cuti', 'Jumlah Pengajuan', 'Total Hari']);
        foreach ($hr['leave_by_status'] ?? [] as $row) {
            $b->row([$row['status'] ?? '-', $row['count'] ?? 0, $row['days'] ?? 0]);
        }

        $b->section('Kontrak Mendekati Berakhir');
        $b->header(['Nama', 'Kategori', 'Hubungan Kerja', 'Tanggal Berakhir', 'Sisa Hari']);
        foreach ($hr['contracts_upcoming'] ?? [] as $row) {
            $b->row([$row['name'] ?? '-', $row['category'] ?? '-', $row['employment_type'] ?? '-', $row['contract_end'] ?? '-', $row['days_left'] ?? 0]);
        }

        $b->section('Sertifikasi Awak');
        $b->header(['Keterangan', 'Jumlah']);
        $c = $hr['certifications'] ?? [];
        $b->row(['Kedaluwarsa', $c['expired'] ?? 0]);
        $b->row(['Kedaluwarsa dalam 60 Hari', $c['expiring_60'] ?? 0]);

        $b->section('Kelompok Kontrak Kerja');
        $b->header(['Kelompok', 'Jumlah']);
        $cb = $hr['contract_buckets'] ?? [];
        $b->row(['Sudah Berakhir', $cb['expired'] ?? 0]);
        $b->row(['<= 30 Hari', $cb['d30'] ?? 0]);
        $b->row(['31-60 Hari', $cb['d60'] ?? 0]);
        $b->row(['61-90 Hari', $cb['d90'] ?? 0]);

        return $b->build([32, 20, 20, 20, 20, 20, 20, 20, 16, 18]);
    }

    private function inventorySheet(): array
    {
        $b = $this->builder('ANALISIS INVENTORY & BBM POS');
        $inv = $this->data['inventory'] ?? [];
        $s = $inv['summary'] ?? [];

        $b->section('Ringkasan Inventory & BBM');
        $b->header(['Indikator', 'Nilai', 'Satuan']);
        foreach ([
            ['Jumlah Item Inventory', $s['items'] ?? 0, 'item'],
            ['Total Kuantitas Stok', $s['stock_qty'] ?? 0, 'unit'],
            ['Nilai Stok Inventory', $s['stock_value'] ?? 0, 'Rp'],
            ['Item Stok Menipis', $s['low_stock'] ?? 0, 'item'],
            ['Item Stok Habis', $s['out_of_stock'] ?? 0, 'item'],
            ['Pergerakan Inventory', $s['movements'] ?? 0, 'transaksi'],
            ['Jumlah Produk BBM', $s['bbm_products'] ?? 0, 'produk'],
            ['Stok BBM', $s['bbm_stock_liters'] ?? 0, 'liter'],
            ['Nilai Stok BBM', $s['bbm_stock_value'] ?? 0, 'Rp'],
            ['Produk BBM Stok Menipis', $s['bbm_low_stock'] ?? 0, 'produk'],
            ['Penjualan BBM', $s['bbm_sales_liters'] ?? 0, 'liter'],
            ['Nilai Penjualan BBM', $s['bbm_sales_amount'] ?? 0, 'Rp'],
            ['Pembelian BBM', $s['bbm_purchase_liters'] ?? 0, 'liter'],
            ['Nilai Pembelian BBM', $s['bbm_purchase_amount'] ?? 0, 'Rp'],
            ['Margin BBM', $s['bbm_margin'] ?? 0, 'Rp'],
        ] as $row) {
            $b->row($row);
        }

        $b->section('Inventory per Kategori');
        $b->header(['Kategori', 'Jumlah Item', 'Kuantitas', 'Nilai (Rp)']);
        foreach ($inv['categories'] ?? [] as $row) {
            $b->row([$row['label'] ?? $row['category'] ?? '-', $row['items'] ?? 0, $row['qty'] ?? 0, $row['value'] ?? 0]);
        }

        $b->section('Stok per Lokasi');
        $b->header(['Lokasi', 'Jumlah Item', 'Kuantitas', 'Nilai (Rp)']);
        foreach ($inv['locations'] ?? [] as $row) {
            $b->row([$row['name'] ?? '-', $row['items'] ?? 0, $row['qty'] ?? 0, $row['value'] ?? 0]);
        }

        $b->section('Daftar Stok Menipis');
        $b->header(['SKU', 'Nama Item', 'Kategori', 'Unit', 'Stok', 'Stok Minimum', 'Harga Satuan (Rp)', 'Nilai (Rp)', 'Status']);
        foreach ($inv['low_stock_list'] ?? [] as $row) {
            $b->row([
                $row['sku'] ?? '-', $row['name'] ?? '-', $row['category'] ?? '-', $row['unit'] ?? '-',
                $row['qty'] ?? 0, $row['min_stock'] ?? 0, $row['unit_price'] ?? 0, $row['value'] ?? 0,
                ! empty($row['out']) ? 'Habis' : 'Menipis',
            ]);
        }

        $b->section('Pergerakan Inventory Bulanan');
        $b->header(['Bulan', 'Masuk', 'Keluar', 'Transfer', 'Penyesuaian', 'Total']);
        foreach ($inv['movement_monthly'] ?? [] as $row) {
            $b->row([$row['label'] ?? '-', $row['masuk'] ?? 0, $row['keluar'] ?? 0, $row['transfer'] ?? 0, $row['penyesuaian'] ?? 0, $row['total'] ?? 0]);
        }

        $b->section('Pergerakan Inventory per Tipe');
        $b->header(['Tipe', 'Jumlah Transaksi', 'Total Kuantitas']);
        foreach ($inv['movement_by_type'] ?? [] as $row) {
            $b->row([$row['label'] ?? $row['type'] ?? '-', $row['count'] ?? 0, $row['qty'] ?? 0]);
        }

        $b->section('Tren BBM POS Bulanan');
        $b->header(['Bulan', 'Penjualan (L)', 'Nilai Penjualan (Rp)', 'Pembelian (L)', 'Nilai Pembelian (Rp)', 'Margin (Rp)']);
        foreach ($inv['bbm_monthly'] ?? [] as $row) {
            $b->row([
                $row['label'] ?? '-', $row['sales_liters'] ?? 0, $row['sales_amount'] ?? 0,
                $row['purchase_liters'] ?? 0, $row['purchase_amount'] ?? 0, $row['margin'] ?? 0,
            ]);
        }

        $b->section('Produk BBM POS');
        $b->header(['Kode', 'Nama Produk', 'Stok (L)', 'Stok Minimum (L)', 'Harga Jual (Rp/L)', 'Harga Modal (Rp/L)', 'Penjualan (L)', 'Nilai Penjualan (Rp)', 'Pembelian (L)', 'Nilai Pembelian (Rp)', 'Status']);
        foreach ($inv['bbm_products'] ?? [] as $row) {
            $b->row([
                $row['code'] ?? '-', $row['name'] ?? '-', $row['stock_liters'] ?? 0, $row['min_stock'] ?? 0,
                $row['price_per_liter'] ?? 0, $row['cost_per_liter'] ?? 0, $row['sales_liters'] ?? 0,
                $row['sales_amount'] ?? 0, $row['purchase_liters'] ?? 0, $row['purchase_amount'] ?? 0,
                ! empty($row['low']) ? 'Menipis' : 'Aman',
            ]);
        }

        return $b->build([26, 26, 18, 18, 18, 20, 20, 20, 18, 20, 14]);
    }

    private function documentsSheet(): array
    {
        $b = $this->builder('ANALISIS DOKUMEN');
        $doc = $this->data['documents'] ?? [];
        $s = $doc['summary'] ?? [];

        $b->section('Ringkasan Dokumen');
        $b->header(['Indikator', 'Nilai', 'Satuan']);
        foreach ([
            ['Total Dokumen Aktif', $s['total'] ?? 0, 'dokumen'],
            ['Terverifikasi', $s['verified'] ?? 0, 'dokumen'],
            ['Menunggu / Proses', $s['pending'] ?? 0, 'dokumen'],
            ['Ditolak', $s['rejected'] ?? 0, 'dokumen'],
            ['Persentase Terverifikasi', $s['verified_pct'] ?? 0, '%'],
            ['Kedaluwarsa', $s['expired'] ?? 0, 'dokumen'],
            ['Kedaluwarsa 30 Hari', $s['expiring_30'] ?? 0, 'dokumen'],
            ['Kedaluwarsa 90 Hari', $s['expiring_90'] ?? 0, 'dokumen'],
            ['Endorsement Jatuh Tempo', $s['endorsement_due'] ?? 0, 'dokumen'],
        ] as $row) {
            $b->row($row);
        }

        $b->section('Status Verifikasi');
        $b->header(['Status', 'Jumlah']);
        foreach ($doc['verification'] ?? [] as $row) {
            $b->row([$row['label'] ?? $row['status'] ?? '-', $row['count'] ?? 0]);
        }

        $b->section('Distribusi Masa Berlaku');
        $b->header(['Kelompok', 'Jumlah']);
        $e = $doc['expiry_buckets'] ?? [];
        foreach ([
            ['Kedaluwarsa', $e['expired'] ?? 0],
            ['<= 30 Hari', $e['d30'] ?? 0],
            ['31-60 Hari', $e['d60'] ?? 0],
            ['61-90 Hari', $e['d90'] ?? 0],
            ['91-180 Hari', $e['d180'] ?? 0],
            ['> 180 Hari', $e['gt180'] ?? 0],
            ['Tanpa Masa Berlaku', $e['no_expiry'] ?? 0],
        ] as $row) {
            $b->row($row);
        }

        $b->section('Status Endorsement');
        $b->header(['Kelompok', 'Jumlah']);
        $en = $doc['endorsement'] ?? [];
        foreach ([
            ['Kedaluwarsa', $en['expired'] ?? 0],
            ['<= 30 Hari', $en['d30'] ?? 0],
            ['31-60 Hari', $en['d60'] ?? 0],
            ['Aman', $en['safe'] ?? 0],
        ] as $row) {
            $b->row($row);
        }

        $b->section('Dokumen Akan Kedaluwarsa');
        $b->header(['Pemilik', 'Dokumen', 'Tanggal Kedaluwarsa', 'Sisa Hari', 'Status Verifikasi']);
        foreach ($doc['upcoming'] ?? [] as $row) {
            $b->row([$row['owner'] ?? '-', $row['document'] ?? '-', $row['expiry_date'] ?? '-', $row['days_left'] ?? 0, $row['status'] ?? '-']);
        }

        $b->section('Dokumen per Grup');
        $b->header(['Grup', 'Jumlah']);
        foreach ($doc['groups'] ?? [] as $row) {
            $b->row([$row['label'] ?? $row['group'] ?? '-', $row['count'] ?? 0]);
        }

        $b->section('Kategori Dokumen Teratas');
        $b->header(['Kategori', 'Jumlah']);
        foreach ($doc['categories'] ?? [] as $row) {
            $b->row([$row['name'] ?? '-', $row['count'] ?? 0]);
        }

        $b->section('Proyeksi Kedaluwarsa 6 Bulan');
        $b->header(['Bulan', 'Jumlah Dokumen']);
        foreach ($doc['expiry_monthly'] ?? [] as $row) {
            $b->row([$row['label'] ?? '-', $row['count'] ?? 0]);
        }

        return $b->build([30, 38, 22, 16, 24]);
    }

    private function insightsSheet(): array
    {
        $b = $this->builder('ANALISIS & REKOMENDASI OTOMATIS');
        $b->section('Temuan dan Rekomendasi Lintas Modul');
        $b->header(['No', 'Kategori', 'Tingkat', 'Judul', 'Uraian Analisis', 'Metrik']);
        foreach ($this->data['insights'] ?? [] as $i => $insight) {
            $b->row([
                $i + 1,
                $insight['category'] ?? '-',
                $insight['tone'] ?? '-',
                $insight['title'] ?? '-',
                $insight['detail'] ?? '-',
                $insight['metric'] ?? '-',
            ]);
        }

        $b->section('Catatan Metodologi');
        $b->header(['Aspek', 'Keterangan']);
        foreach ([
            ['Sumber data', 'Database Teratai Sejahtera Line ERP secara langsung, tanpa data dummy.'],
            ['Periode', ($this->data['meta']['period_label'] ?? '-').' ('.($this->data['meta']['months_count'] ?? 0).' bulan).'],
            ['Filter kapal', $this->data['meta']['vessel_name'] ?? 'Semua Kapal'],
            ['Keamanan saldo', ! empty($this->data['meta']['can_view_balances']) ? 'Pengguna berhak melihat saldo kas.' : 'Saldo kas disembunyikan sesuai hak akses.'],
            ['Pembulatan', 'Nilai uang dan persentase dibulatkan untuk kebutuhan pelaporan manajemen.'],
        ] as $row) {
            $b->row($row);
        }

        return $b->build([12, 24, 16, 36, 80, 24]);
    }
}

/**
 * Pembentuk baris sheet analytics agar setiap sheet memiliki kepala laporan,
 * metadata periode, bagian, dan tabel yang konsisten.
 */
final class AnalyticsSheetBuilder
{
    /** @var array<int, array<int, mixed>> */
    public array $rows = [];

    /** @var array<int, int> */
    public array $headerRows = [];

    /** @var array<int, int> */
    public array $sectionRows = [];

    public function __construct(private string $title, private array $meta)
    {
        $this->rows[] = [$title];
        $this->rows[] = ['Periode', $meta['period_label'] ?? '-', '', 'Dibuat', $meta['generated_at'] ?? '-'];
        $this->rows[] = ['Filter Kapal', $meta['vessel_name'] ?? 'Semua Kapal', '', 'Dicetak Oleh', $meta['generated_by'] ?? 'Sistem'];
        $this->rows[] = ['Sumber', 'Teratai Sejahtera Line ERP - data langsung basis data'];
        $this->rows[] = [];
    }

    public function blank(): void
    {
        $this->rows[] = [];
    }

    public function section(string $label): void
    {
        $this->rows[] = [];
        $this->sectionRows[] = count($this->rows) + 1;
        $this->rows[] = [$label];
    }

    public function header(array $columns): void
    {
        $this->headerRows[] = count($this->rows) + 1;
        $this->rows[] = $columns;
    }

    public function row(array $values): void
    {
        $this->rows[] = $values;
    }

    /** @return array{rows: array<int, array<int, mixed>>, headerRows: array<int, int>, sectionRows: array<int, int>, widths: array<int, float|int>} */
    public function build(array $widths = []): array
    {
        return [
            'rows' => $this->rows,
            'headerRows' => $this->headerRows,
            'sectionRows' => $this->sectionRows,
            'widths' => $widths,
        ];
    }
}

class AnalyticsDataSheet implements FromArray, WithTitle, ShouldAutoSize, WithColumnWidths, WithStyles, WithDefaultStyles
{
    /** @var array<int, array<int, mixed>> */
    private array $rows;

    /** @var array<int, int> */
    private array $headerRows;

    /** @var array<int, int> */
    private array $sectionRows;

    /** @var array<int, float|int> */
    private array $widths;

    public function __construct(private string $title, array $payload)
    {
        $this->rows = $payload['rows'] ?? [];
        $this->headerRows = $payload['headerRows'] ?? [];
        $this->sectionRows = $payload['sectionRows'] ?? [];
        $this->widths = $payload['widths'] ?? [];
    }

    public function title(): string
    {
        return $this->title;
    }

    public function array(): array
    {
        return $this->rows;
    }

    public function columnWidths(): array
    {
        $out = [];
        foreach ($this->widths as $index => $width) {
            $column = \PhpOffice\PhpSpreadsheet\Cell\Coordinate::stringFromColumnIndex($index + 1);
            $out[$column] = $width;
        }

        return $out;
    }

    public function defaultStyles(Style $defaultStyle): ?array
    {
        return [
            'font' => ['name' => 'Calibri', 'size' => 10],
            'alignment' => ['vertical' => 'top'],
        ];
    }

    public function styles(Worksheet $sheet): ?array
    {
        $styles = [
            1 => [
                'font' => ['bold' => true, 'size' => 14, 'color' => ['rgb' => '00205B']],
            ],
        ];
        foreach ($this->sectionRows as $row) {
            $styles[$row] = [
                'font' => ['bold' => true, 'color' => ['rgb' => 'BA0C2F']],
                'fill' => ['fillType' => 'solid', 'startColor' => ['rgb' => 'FDF1F3']],
            ];
        }
        foreach ($this->headerRows as $row) {
            $sheet->getStyle('A'.$row.':'.$sheet->getHighestColumn().$row)->applyFromArray([
                'font' => ['bold' => true, 'color' => ['rgb' => 'FFFFFF']],
                'fill' => ['fillType' => 'solid', 'startColor' => ['rgb' => '00205B']],
                'alignment' => ['wrapText' => true],
            ]);
        }

        return $styles;
    }
}
