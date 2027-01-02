<?php

use App\Http\Controllers\AnalyticsController;
use App\Http\Controllers\ApprovalsController;
use App\Http\Controllers\BbmController;
use App\Http\Controllers\AttendanceController;
use App\Http\Controllers\AuditTrailController;
use App\Http\Controllers\PayrollController;
use App\Http\Controllers\DashboardController;
use App\Http\Controllers\DocumentController;
use App\Http\Controllers\FleetController;
use App\Http\Controllers\FinanceController;
use App\Http\Controllers\HrController;
use App\Http\Controllers\IssueController;
use App\Http\Controllers\InventoryController;
use App\Http\Controllers\ItemRequestController;
use App\Http\Controllers\LeaveQrController;
use App\Http\Controllers\NotificationController;
use App\Http\Controllers\OperationsController;
use App\Http\Controllers\ProfileController;
use App\Http\Controllers\ReportsController;
use App\Http\Controllers\SearchController;
use App\Http\Controllers\SettingsController;
use App\Http\Controllers\VoyageController;
use Illuminate\Foundation\Application;
use Illuminate\Support\Facades\Route;
use Inertia\Inertia;

// Service worker PWA: disajikan dari root agar scope '/' diizinkan tanpa header nginx tambahan.
Route::get('/sw.js', \App\Http\Controllers\ServiceWorkerController::class)->name('pwa.sw');

Route::get('/', \App\Http\Controllers\HomeController::class);

// API mesin absensi (autentikasi API key alat / x-device-key, tanpa sesi login)
Route::post('/api/attendance/ingest', [\App\Http\Controllers\Api\AttendanceDeviceApiController::class, 'ingest'])->name('api.attendance.ingest');
Route::get('/api/attendance/device/{deviceId}/commands', [\App\Http\Controllers\Api\AttendanceDeviceApiController::class, 'commands'])->name('api.attendance.commands');

// Pengajuan cuti/izin via QR (publik, hanya berlaku selama token QR aktif 12 jam)
Route::get('/cuti/ajukan/{token}', [LeaveQrController::class, 'show'])->name('leave.qr.apply');
Route::post('/cuti/ajukan/{token}', [LeaveQrController::class, 'store'])->name('leave.qr.store');

Route::middleware(['auth'])->group(function () {
    Route::get('/dashboard', DashboardController::class)->name('dashboard');
    Route::get('/search', [SearchController::class, 'index'])->name('search');

    Route::middleware('can:menu.notifications')->group(function () {
        Route::get('/notifikasi', [NotificationController::class, 'index'])->name('notifications.index');
        Route::post('/notifikasi/{notification}/read', [NotificationController::class, 'markRead'])->name('notifications.read');
        Route::post('/notifikasi/read-all', [NotificationController::class, 'markAllReadResponse'])->name('notifications.read-all');
        Route::delete('/notifikasi/{notification}', [NotificationController::class, 'destroy'])->name('notifications.destroy');
        Route::post('/notifikasi/delete-read', [NotificationController::class, 'deleteRead'])->name('notifications.delete-read');
    });

    // Document Center
    Route::middleware('can:menu.documents')->group(function () {
        Route::get('/dokumen', [DocumentController::class, 'index'])->name('documents.index');
        Route::get('/dokumen/create', [DocumentController::class, 'create'])->name('documents.create');
        // Batch download ZIP - KHUSUS DEVELOPER (frontend + backend).
        Route::get('/dokumen/export/zip', [DocumentController::class, 'exportZip'])
            ->middleware('can:documents.batch_download')->name('documents.export.zip');
        Route::post('/dokumen', [DocumentController::class, 'store'])->name('documents.store');
        Route::get('/dokumen/{document}', [DocumentController::class, 'show'])->name('documents.show');
        Route::put('/dokumen/{document}', [DocumentController::class, 'update'])->name('documents.update');
        Route::post('/dokumen/{document}/submit', [DocumentController::class, 'submit'])->name('documents.submit');
        Route::post('/dokumen/{document}/verify', [DocumentController::class, 'verify'])->name('documents.verify');
        Route::post('/dokumen/{document}/revision', [DocumentController::class, 'requestRevision'])->name('documents.revision');
        Route::post('/dokumen/{document}/reject', [DocumentController::class, 'reject'])->name('documents.reject');
        Route::post('/dokumen/{document}/versions', [DocumentController::class, 'storeVersion'])->name('documents.versions');
        Route::get('/dokumen/{document}/download/{version?}', [DocumentController::class, 'download'])->name('documents.download');
        // Pratinjau GAMBAR saja (JPG/PNG). Tidak ada route pratinjau PDF.
        Route::get('/dokumen/{document}/gambar/{version?}', [DocumentController::class, 'image'])->name('documents.image');
        Route::post('/dokumen/{document}/archive', [DocumentController::class, 'archive'])->name('documents.archive');
        Route::post('/dokumen/{document}/void', [DocumentController::class, 'void'])->name('documents.void');
    });

    // Fleet Management
    Route::middleware('can:menu.fleet')->group(function () {
        Route::get('/armada', [FleetController::class, 'index'])->name('fleet.index');
        Route::get('/armada/create', [FleetController::class, 'create'])->name('fleet.create');
        Route::post('/armada', [FleetController::class, 'store'])->name('fleet.store');
        Route::get('/armada/{vessel}', [FleetController::class, 'show'])->name('fleet.show');
        Route::get('/armada/{vessel}/edit', [FleetController::class, 'edit'])->name('fleet.edit');
        Route::put('/armada/{vessel}', [FleetController::class, 'update'])->name('fleet.update');
        Route::post('/armada/{vessel}/archive', [FleetController::class, 'archive'])->name('fleet.archive');
    });

    // Voyage Management
    Route::middleware('can:menu.voyages')->group(function () {
        Route::get('/perjalanan', [VoyageController::class, 'index'])->name('voyages.index');
        Route::get('/perjalanan/create', [VoyageController::class, 'create'])->name('voyages.create');
        Route::post('/perjalanan', [VoyageController::class, 'store'])->name('voyages.store');
        Route::get('/perjalanan/{voyage}', [VoyageController::class, 'show'])->name('voyages.show');
        Route::get('/perjalanan/{voyage}/edit', [VoyageController::class, 'edit'])->name('voyages.edit');
        Route::put('/perjalanan/{voyage}', [VoyageController::class, 'update'])->name('voyages.update');
        Route::post('/perjalanan/{voyage}/status', [VoyageController::class, 'updateStatus'])->name('voyages.status');
        Route::post('/perjalanan/{voyage}/approve', [VoyageController::class, 'approve'])->name('voyages.approve');
        Route::post('/perjalanan/{voyage}/confirm-external', [VoyageController::class, 'confirmExternal'])->name('voyages.confirm-external');
        Route::post('/perjalanan/{voyage}/checklist/{item}', [VoyageController::class, 'updateChecklistItem'])->name('voyages.checklist');
        Route::post('/perjalanan/{voyage}/checklist/{item}/evidence', [VoyageController::class, 'uploadChecklistEvidence'])->name('voyages.checklist.evidence');
        Route::get('/perjalanan/{voyage}/checklist/{item}/evidence', [VoyageController::class, 'checklistEvidence'])->name('voyages.checklist.evidence.show');
        Route::post('/perjalanan/{voyage}/link-document', [VoyageController::class, 'linkDocument'])->name('voyages.link-document');
        Route::post('/perjalanan/{voyage}/passenger-log', [VoyageController::class, 'addPassengerLog'])->name('voyages.passenger-log');
        // Charter SPAL (B3)
        Route::post('/perjalanan/{voyage}/charter', [VoyageController::class, 'updateCharter'])->name('voyages.charter');
        Route::post('/perjalanan/{voyage}/invoice-charter', [VoyageController::class, 'issueCharterInvoice'])->name('voyages.invoice-charter');
        Route::post('/perjalanan/{voyage}/keagenan', [VoyageController::class, 'storeAgency'])->name('voyages.agency');
        Route::delete('/perjalanan/{voyage}/keagenan/{agency}', [VoyageController::class, 'deleteAgency'])->name('voyages.agency.delete');
        Route::post('/perjalanan/{voyage}/progress-stage', [VoyageController::class, 'updateProgressStage'])->name('voyages.progress-stage');
        Route::post('/perjalanan/{voyage}/fuel', [VoyageController::class, 'storeFuelLog'])->name('voyages.fuel');
    });

    // Approvals (dokumen & voyage). Pengajuan akun/role ditangani Developer di panel Developer.
    Route::get('/persetujuan', [ApprovalsController::class, 'index'])
        ->middleware('can:menu.approvals')->name('approvals.index');

    Route::middleware('can:menu.operations')->group(function () {
        Route::get('/operasional', [OperationsController::class, 'index'])->name('operations.index');
        Route::get('/operasional/kapal/{vessel}/riwayat', [OperationsController::class, 'vesselHistory'])
            ->name('operations.vessel-history');
        Route::post('/operasional/posisi', [OperationsController::class, 'storePosition'])->name('operations.position');
        Route::post('/operasional/perjalanan/{voyage}/status', [VoyageController::class, 'updateStatus'])->name('operations.voyage.status');
        Route::post('/operasional/kondisi', [OperationsController::class, 'storeCondition'])->name('operations.condition');
        Route::post('/operasional/servis', [OperationsController::class, 'storeService'])->name('operations.service');
        Route::post('/operasional/bbm', [OperationsController::class, 'storeFuel'])->name('operations.fuel');
        Route::put('/operasional/kondisi/{condition}', [OperationsController::class, 'updateCondition'])->name('operations.condition.update');
        Route::delete('/operasional/kondisi/{condition}', [OperationsController::class, 'deleteCondition'])->name('operations.condition.delete');
        Route::put('/operasional/servis/{service}', [OperationsController::class, 'updateService'])->name('operations.service.update');
        Route::delete('/operasional/servis/{service}', [OperationsController::class, 'deleteService'])->name('operations.service.delete');
        Route::put('/operasional/bbm/{fuel}', [OperationsController::class, 'updateFuel'])->name('operations.fuel.update');
        Route::delete('/operasional/bbm/{fuel}', [OperationsController::class, 'deleteFuel'])->name('operations.fuel.delete');
    });

    // Keuangan (14 tab)
    Route::middleware('can:menu.finance')->group(function () {
        Route::get('/keuangan', [FinanceController::class, 'index'])->name('finance.index');
        Route::post('/keuangan/customer', [FinanceController::class, 'storeCustomerQuick'])->name('finance.customer.quick');
        Route::post('/keuangan/invoice', [FinanceController::class, 'storeInvoice'])->name('finance.invoice');
        Route::post('/keuangan/invoice/{invoice}/pay', [FinanceController::class, 'payInvoice'])->name('finance.invoice.pay');
        Route::post('/keuangan/bill', [FinanceController::class, 'storeBill'])->name('finance.bill');
        Route::post('/keuangan/bill/{bill}/pay', [FinanceController::class, 'payBill'])->name('finance.bill.pay');
        Route::post('/keuangan/cash', [FinanceController::class, 'storeCash'])->name('finance.cash');
        Route::post('/keuangan/jurnal', [FinanceController::class, 'storeJournal'])->name('finance.jurnal');
        Route::post('/keuangan/payroll/{period}/generate', [FinanceController::class, 'generatePayroll'])->name('finance.payroll.generate');
        Route::post('/keuangan/payroll/{period}/post', [FinanceController::class, 'postPayroll'])->name('finance.payroll.post');
        Route::post('/keuangan/depreciation', [FinanceController::class, 'runDepreciation'])->name('finance.depreciation');
        Route::post('/keuangan/pajak/{tax}/setor', [FinanceController::class, 'setorPajak'])->name('finance.pajak.setor');
        Route::put('/keuangan/invoice/{invoice}', [FinanceController::class, 'updateInvoice'])->name('finance.invoice.update');
        Route::delete('/keuangan/invoice/{invoice}', [FinanceController::class, 'deleteInvoice'])->name('finance.invoice.delete');
        Route::delete('/keuangan/payment/{payment}', [FinanceController::class, 'deletePayment'])->name('finance.payment.delete');
        Route::put('/keuangan/bill/{bill}', [FinanceController::class, 'updateBill'])->name('finance.bill.update');
        Route::delete('/keuangan/bill/{bill}', [FinanceController::class, 'deleteBill'])->name('finance.bill.delete');
        Route::delete('/keuangan/bill-payment/{payment}', [FinanceController::class, 'deleteBillPayment'])->name('finance.bill-payment.delete');
        Route::put('/keuangan/cash/{cash}', [FinanceController::class, 'updateCash'])->name('finance.cash.update');
        Route::delete('/keuangan/cash/{cash}', [FinanceController::class, 'deleteCash'])->name('finance.cash.delete');
        Route::put('/keuangan/jurnal/{entry}', [FinanceController::class, 'updateJournal'])->name('finance.jurnal.update');
        Route::delete('/keuangan/jurnal/{entry}', [FinanceController::class, 'deleteJournal'])->name('finance.jurnal.delete');
        Route::post('/keuangan/aset', [FinanceController::class, 'storeAsset'])->name('finance.aset');
        Route::put('/keuangan/aset/{asset}', [FinanceController::class, 'updateAsset'])->name('finance.aset.update');
        Route::delete('/keuangan/aset/{asset}', [FinanceController::class, 'deleteAsset'])->name('finance.aset.delete');
        Route::post('/keuangan/jadwal', [FinanceController::class, 'storeSchedule'])->name('finance.jadwal');
        Route::put('/keuangan/jadwal/{schedule}', [FinanceController::class, 'updateSchedule'])->name('finance.jadwal.update');
        Route::delete('/keuangan/jadwal/{schedule}', [FinanceController::class, 'deleteSchedule'])->name('finance.jadwal.delete');
        Route::post('/keuangan/akun', [FinanceController::class, 'storeAccount'])->name('finance.akun');
        Route::put('/keuangan/akun/{account}', [FinanceController::class, 'updateAccount'])->name('finance.akun.update');
        Route::delete('/keuangan/akun/{account}', [FinanceController::class, 'deleteAccount'])->name('finance.akun.delete');
        Route::put('/keuangan/payroll-entries/{entry}', [FinanceController::class, 'updatePayrollEntry'])->name('finance.payroll-entry.update');
        Route::delete('/keuangan/payroll-entries/{entry}', [FinanceController::class, 'deletePayrollEntry'])->name('finance.payroll-entry.delete');
        // B4: Purchase Order
        Route::post('/keuangan/po', [FinanceController::class, 'storePo'])->name('finance.po');
        Route::post('/keuangan/po/{po}/receive', [FinanceController::class, 'receivePo'])->name('finance.po.receive');
        Route::post('/keuangan/po/{po}/make-bill', [FinanceController::class, 'makeBillFromPo'])->name('finance.po.bill');
        Route::delete('/keuangan/po/{po}', [FinanceController::class, 'deletePo'])->name('finance.po.delete');
        // RAB, Tutup Buku, e-Faktur
        Route::post('/keuangan/rab', [FinanceController::class, 'storeBudget'])->name('finance.rab');
        Route::put('/keuangan/rab/{budget}', [FinanceController::class, 'updateBudget'])->name('finance.rab.update');
        Route::delete('/keuangan/rab/{budget}', [FinanceController::class, 'deleteBudget'])->name('finance.rab.delete');
        Route::post('/keuangan/tutup-buku', [FinanceController::class, 'closePeriod'])->name('finance.closing');
        Route::post('/keuangan/tutup-buku/{closure}/buka', [FinanceController::class, 'reopenPeriod'])->name('finance.closing.reopen');
        Route::get('/keuangan/pajak/efaktur', [FinanceController::class, 'exportEfaktur'])->name('finance.efaktur');
    });

    // Inventory
    Route::middleware('can:menu.inventory')->group(function () {
        Route::get('/inventory', [InventoryController::class, 'index'])->name('inventory.index');
        Route::post('/inventory/items', [InventoryController::class, 'storeItem'])->name('inventory.items');
        Route::post('/inventory/movements', [InventoryController::class, 'storeMovement'])->name('inventory.movements');
        Route::put('/inventory/items/{item}', [InventoryController::class, 'updateItem'])->name('inventory.items.update');
        Route::delete('/inventory/items/{item}', [InventoryController::class, 'deleteItem'])->name('inventory.items.delete');
        Route::put('/inventory/movements/{movement}', [InventoryController::class, 'updateMovement'])->name('inventory.movements.update');
        Route::delete('/inventory/movements/{movement}', [InventoryController::class, 'deleteMovement'])->name('inventory.movements.delete');
        Route::post('/inventory/batches', [InventoryController::class, 'storeBatch'])->name('inventory.batches');
        Route::put('/inventory/batches/{batch}', [InventoryController::class, 'updateBatch'])->name('inventory.batches.update');
        Route::delete('/inventory/batches/{batch}', [InventoryController::class, 'deleteBatch'])->name('inventory.batches.delete');
    });

    // Permintaan Barang / PO (kapten & awak kapal -> persetujuan satu tahap -> pemenuhan gudang)
    Route::prefix('permintaan-barang')->name('item-requests.')->middleware('can:menu.item_requests')->group(function () {
        Route::get('/', [ItemRequestController::class, 'index'])->name('index');
        Route::post('/', [ItemRequestController::class, 'store'])
            ->middleware('can:item_requests.create')->name('store');
        Route::post('/{itemRequest}/approve', [ItemRequestController::class, 'approve'])->name('approve');
        // Alias lama untuk kompatibilitas; otorisasi tetap di controller (approve_atasan ATAU approve).
        Route::post('/{itemRequest}/approve-atasan', [ItemRequestController::class, 'approve'])->name('approve-atasan');
        Route::post('/{itemRequest}/reject', [ItemRequestController::class, 'reject'])->name('reject');
        Route::post('/{itemRequest}/fulfill', [ItemRequestController::class, 'fulfill'])
            ->middleware('can:item_requests.fulfill')->name('fulfill');
    });

    // BBM (modul tersendiri, dipisahkan dari Inventory)
    Route::middleware('can:menu.bbm')->group(function () {
        Route::get('/bbm', [BbmController::class, 'index'])->name('bbm.index');
        Route::post('/bbm/products', [BbmController::class, 'saveBbmProduct'])->name('bbm.products');
        Route::put('/bbm/products/{product}', [BbmController::class, 'saveBbmProduct'])->name('bbm.products.update');
        Route::post('/bbm/transactions', [BbmController::class, 'storeBbmTransaction'])->name('bbm.transactions');
        Route::delete('/bbm/transactions/{transaction}', [BbmController::class, 'deleteBbmTransaction'])->name('bbm.transactions.delete');
        Route::post('/bbm/transactions/{transaction}/status', [BbmController::class, 'updatePaymentStatus'])->name('bbm.transactions.status');
        Route::get('/bbm/export', [BbmController::class, 'exportBbm'])->name('bbm.export');
    });

    // Payroll & Absensi (terintegrasi dengan SDM dan Keuangan)
    Route::middleware('can:menu.payroll')->group(function () {
        Route::get('/payroll', [PayrollController::class, 'index'])->name('payroll.index');
        Route::post('/payroll/generate', [PayrollController::class, 'generate'])->name('payroll.generate');
        Route::post('/payroll/bonus', [PayrollController::class, 'storeBonus'])->name('payroll.bonus');
        Route::post('/payroll/entries/{entry}/transition', [PayrollController::class, 'transitionEntry'])->name('payroll.entry.transition');
        Route::post('/payroll/entries/{entry}/pay', [PayrollController::class, 'payEntry'])->name('payroll.entry.pay');
        Route::post('/payroll/entries/{entry}/slip-received', [PayrollController::class, 'markSlipReceived'])->name('payroll.entry.slip-received');
        Route::get('/payroll/entries/{entry}/slip', [PayrollController::class, 'slip'])->name('payroll.entry.slip');
        Route::put('/payroll/entries/{entry}', [PayrollController::class, 'updateEntry'])->name('payroll.entry.update');
        Route::delete('/payroll/entries/{entry}', [PayrollController::class, 'deleteEntry'])->name('payroll.entry.delete');
        Route::post('/payroll/entries/bulk-transition', [PayrollController::class, 'bulkTransition'])->name('payroll.entry.bulk');
        Route::post('/payroll/periods/{period}/post', [PayrollController::class, 'postPeriod'])->name('payroll.period.post');
        Route::post('/payroll/advances', [PayrollController::class, 'storeAdvance'])->name('payroll.advances.store');
        Route::delete('/payroll/advances/{advance}', [PayrollController::class, 'deleteAdvance'])->name('payroll.advances.delete');
        Route::put('/payroll/settings', [PayrollController::class, 'updateSettings'])->name('payroll.settings');
        Route::get('/payroll/export', [PayrollController::class, 'export'])->name('payroll.export');
    });

    Route::middleware('can:menu.attendance')->group(function () {
        Route::get('/absensi', [AttendanceController::class, 'index'])->name('attendance.index');
        Route::post('/absensi', [AttendanceController::class, 'store'])->name('attendance.store');
        Route::post('/absensi/bulk', [AttendanceController::class, 'bulkSave'])->name('attendance.bulk');
        Route::get('/absensi/export', [AttendanceController::class, 'export'])->name('attendance.export');
        Route::get('/absensi/export-matrix', [AttendanceController::class, 'exportMatrix'])->name('attendance.export-matrix');
        Route::put('/absensi/work-hours', [AttendanceController::class, 'updateWorkHours'])->name('attendance.work-hours');
        Route::put('/absensi/{attendance}', [AttendanceController::class, 'update'])->name('attendance.update');
        Route::delete('/absensi/{attendance}', [AttendanceController::class, 'destroy'])->name('attendance.destroy');
        Route::post('/absensi/{attendance}/overtime', [AttendanceController::class, 'overtime'])->name('attendance.overtime');
        Route::post('/absensi/overtime/bulk', [AttendanceController::class, 'bulkOvertime'])->name('attendance.overtime.bulk');
        Route::post('/absensi/import', [AttendanceController::class, 'importCsv'])->name('attendance.import');
        Route::post('/absensi/devices', [AttendanceController::class, 'registerDevice'])->name('attendance.devices');
        Route::post('/absensi/devices/{device}/action', [AttendanceController::class, 'deviceAction'])->name('attendance.devices.action');
        Route::post('/absensi/devices/{device}/command', [AttendanceController::class, 'deviceCommand'])->name('attendance.devices.command');
        Route::post('/absensi/devices/{device}/pull-logs', [AttendanceController::class, 'devicePullLogs'])->name('attendance.devices.pull-logs');
        Route::post('/absensi/devices/{device}/read-settings', [AttendanceController::class, 'deviceReadSettings'])->name('attendance.devices.read-settings');
        Route::post('/absensi/devices/{device}/push-user', [AttendanceController::class, 'pushUser'])->name('attendance.devices.push-user');
        Route::post('/absensi/devices/{device}/push-all', [AttendanceController::class, 'pushAll'])->name('attendance.devices.push-all');
        Route::post('/absensi/device-users/link', [AttendanceController::class, 'linkDeviceUser'])->name('attendance.device-users.link');
        Route::post('/absensi/device-users/unlink', [AttendanceController::class, 'unlinkDeviceUser'])->name('attendance.device-users.unlink');
    });

    // SDM & Karyawan
    Route::middleware('can:menu.hr')->group(function () {
        Route::get('/sdm', [HrController::class, 'index'])->name('hr.index');
        Route::post('/sdm/abk', [HrController::class, 'storeCrew'])->name('hr.crew');
        Route::post('/sdm/abk/{crew}/sertifikat', [HrController::class, 'storeCertificate'])->name('hr.crew.certificate');
        Route::post('/sdm/karyawan', [HrController::class, 'storeEmployee'])->name('hr.employee');
        Route::put('/sdm/abk/{crew}', [HrController::class, 'updateCrew'])->name('hr.crew.update');
        Route::delete('/sdm/abk/{crew}', [HrController::class, 'deleteCrew'])->name('hr.crew.delete');
        Route::put('/sdm/abk/{crew}/sertifikat/{certificate}', [HrController::class, 'updateCertificate'])->name('hr.crew.certificate.update');
        Route::delete('/sdm/abk/{crew}/sertifikat/{certificate}', [HrController::class, 'deleteCertificate'])->name('hr.crew.certificate.delete');
        Route::post('/sdm/penempatan', [HrController::class, 'storeAssignment'])->name('hr.assignment');
        Route::put('/sdm/penempatan/{assignment}', [HrController::class, 'updateAssignment'])->name('hr.assignment.update');
        Route::delete('/sdm/penempatan/{assignment}', [HrController::class, 'deleteAssignment'])->name('hr.assignment.delete');
        Route::put('/sdm/karyawan/{employee}', [HrController::class, 'updateEmployee'])->name('hr.employee.update');
        Route::delete('/sdm/karyawan/{employee}', [HrController::class, 'deleteEmployee'])->name('hr.employee.delete');
        // SDM: Cuti & Izin, Training, Surat & Kontrak
        Route::post('/sdm/cuti/qr', [LeaveQrController::class, 'issue'])->name('hr.leave.qr');
        Route::post('/sdm/cuti', [HrController::class, 'storeLeave'])->name('hr.leave');
        Route::put('/sdm/cuti/{leave}', [HrController::class, 'updateLeave'])->name('hr.leave.update');
        Route::post('/sdm/cuti/{leave}/approve', [HrController::class, 'approveLeave'])->name('hr.leave.approve');
        Route::post('/sdm/cuti/{leave}/reject', [HrController::class, 'rejectLeave'])->name('hr.leave.reject');
        Route::delete('/sdm/cuti/{leave}', [HrController::class, 'deleteLeave'])->name('hr.leave.delete');
        Route::post('/sdm/training', [HrController::class, 'storeTraining'])->name('hr.training');
        Route::put('/sdm/training/{training}', [HrController::class, 'updateTraining'])->name('hr.training.update');
        Route::delete('/sdm/training/{training}', [HrController::class, 'deleteTraining'])->name('hr.training.delete');
        Route::post('/sdm/surat', [HrController::class, 'storeLetter'])->name('hr.letter');
        Route::get('/sdm/surat/{letter}/cetak', [HrController::class, 'printLetter'])->name('hr.letter.print');
        Route::delete('/sdm/surat/{letter}', [HrController::class, 'deleteLetter'])->name('hr.letter.delete');

        // Crewing: Sign ON/OFF, Mutasi, Kadet, Sijil, Crew List
        Route::post('/sdm/sign-on', [HrController::class, 'signOn'])->name('hr.sign-on');
        Route::post('/sdm/sign-off', [HrController::class, 'signOff'])->name('hr.sign-off');
        Route::post('/sdm/mutasi', [HrController::class, 'mutasiCrew'])->name('hr.mutasi');
        Route::post('/sdm/kadet/{kind}', [HrController::class, 'kadetMovement'])->name('hr.kadet');
        Route::post('/sdm/sijil', [HrController::class, 'storeSijil'])->name('hr.sijil');
        Route::get('/sdm/crew-list/{vessel}/cetak', [HrController::class, 'printCrewList'])->name('hr.crew-list.print');
        Route::post('/sdm/hor', [HrController::class, 'storeHor'])->name('hr.hor.store');
        Route::put('/sdm/hor/{log}', [HrController::class, 'updateHor'])->name('hr.hor.update');
        Route::delete('/sdm/hor/{log}', [HrController::class, 'deleteHor'])->name('hr.hor.delete');
        Route::get('/sdm/hor/cetak/{crew}', [HrController::class, 'printHorRegister'])->name('hr.hor.print');
    });

    // Analytics lintas modul (individual export untuk semua; batch khusus Developer)
    Route::middleware('can:menu.analytics')->group(function () {
        Route::get('/analytics', [AnalyticsController::class, 'index'])->name('analytics.index');
        Route::get('/analytics/export/pdf/{label?}', [AnalyticsController::class, 'exportPdf'])->name('analytics.export.pdf');
        Route::get('/analytics/export/xlsx', [AnalyticsController::class, 'exportXlsx'])->name('analytics.export.xlsx');
        Route::get('/analytics/export/batch', [AnalyticsController::class, 'exportBatch'])
            ->middleware('can:reports.batch_export')->name('analytics.export.batch');
    });

    Route::middleware('can:menu.reports')->group(function () {
        Route::get('/laporan', [ReportsController::class, 'index'])->name('reports.index');

        // Fase C - Penerbitan & Export Dokumen
        Route::get('/cetak/spal/{voyage}', [IssueController::class, 'spal'])->name('issue.spal');
        Route::get('/cetak/keagenan/{agency}', [IssueController::class, 'agency'])->name('issue.agency');
        Route::get('/cetak/po/{po}', [IssueController::class, 'po'])->name('issue.po');
        Route::get('/cetak/invoice-charter/{invoice}', [IssueController::class, 'charterInvoice'])->name('issue.invoice.charter');
        Route::get('/cetak/invoice/{invoice}', [IssueController::class, 'financeInvoice'])->name('issue.invoice');
        Route::get('/cetak/surat-off/{movement}', [IssueController::class, 'crewOffLetter'])->name('issue.crew-off');
        Route::get('/cetak/sijil/{sijil}', [IssueController::class, 'sijil'])->name('issue.sijil');
        Route::get('/cetak/kadet/{movement}', [IssueController::class, 'kadetLetter'])->name('issue.kadet');
        Route::post('/cetak/kuasa-pkl', [IssueController::class, 'kuasaPkl'])->name('issue.kuasa-pkl');
        Route::post('/dokumen/surat-umum', [IssueController::class, 'storeGenericLetter'])->name('issue.letter');
        Route::get('/laporan/export/master-tracker', [IssueController::class, 'exportMasterTracker'])->name('export.tracker');
        Route::get('/laporan/export/monthly', [IssueController::class, 'exportMonthly'])->name('export.monthly');
        Route::get('/laporan/export/rekap-nota', [IssueController::class, 'exportRekapNota'])->name('export.rekap');
        Route::get('/laporan/export/outstanding', [IssueController::class, 'exportOutstanding'])->name('export.outstanding');
        // Export laporan PDF per label (individual) + batch ZIP (KHUSUS DEVELOPER)
        Route::get('/laporan/export/pdf/{label}', [\App\Http\Controllers\ReportExportController::class, 'pdf'])->name('export.report.pdf');
        Route::get('/laporan/export/batch', [\App\Http\Controllers\ReportExportController::class, 'batch'])
            ->middleware('can:reports.batch_export')->name('export.report.batch');
    });

    Route::get('/audit', [AuditTrailController::class, 'index'])
        ->middleware('can:menu.audit')->name('audit.index');

    Route::prefix('pengaturan')->middleware('can:menu.settings')->group(function () {
        Route::get('/', [SettingsController::class, 'index'])->name('settings.index');
        Route::post('/users', [SettingsController::class, 'storeUser'])->name('settings.users');
        Route::put('/profil', [SettingsController::class, 'updateCompany'])->name('settings.profil');
        Route::put('/reminder', [SettingsController::class, 'updateReminderRules'])->name('settings.reminder');
        Route::post('/customers', [SettingsController::class, 'storeCustomer'])->name('settings.customers');
        Route::post('/suppliers', [SettingsController::class, 'storeSupplier'])->name('settings.suppliers');
        Route::post('/katalog', [SettingsController::class, 'storeCatalog'])->name('settings.katalog');
        Route::put('/users/{user}', [SettingsController::class, 'updateUser'])->name('settings.users.update');
        Route::put('/rbac/{role}', [SettingsController::class, 'updateRolePermissions'])->name('settings.rbac.update');
        Route::delete('/users/{user}', [SettingsController::class, 'deleteUser'])->name('settings.users.delete');
        Route::put('/customers/{customer}', [SettingsController::class, 'updateCustomer'])->name('settings.customers.update');
        Route::delete('/customers/{customer}', [SettingsController::class, 'deleteCustomer'])->name('settings.customers.delete');
        Route::put('/suppliers/{supplier}', [SettingsController::class, 'updateSupplier'])->name('settings.suppliers.update');
        Route::delete('/suppliers/{supplier}', [SettingsController::class, 'deleteSupplier'])->name('settings.suppliers.delete');
        Route::put('/katalog/{catalog}', [SettingsController::class, 'updateCatalog'])->name('settings.katalog.update');
        Route::delete('/katalog/{catalog}', [SettingsController::class, 'deleteCatalog'])->name('settings.katalog.delete');
        Route::post('/kategori', [SettingsController::class, 'storeCategory'])->name('settings.kategori');
        Route::put('/kategori/{category}', [SettingsController::class, 'updateCategory'])->name('settings.kategori.update');
        Route::delete('/kategori/{category}', [SettingsController::class, 'deleteCategory'])->name('settings.kategori.delete');
        // B5: Master template & nomor surat
        Route::put('/templates/{template}', [SettingsController::class, 'updateTemplate'])->name('settings.templates.update');
        Route::post('/templates/{template}/reset-counter', [SettingsController::class, 'resetTemplateCounter'])->name('settings.templates.reset');
    });

    // Sinkronisasi maritim (offline kapal <-> kantor) - session auth + CSRF
    Route::post('/api/sync/device', [\App\Http\Controllers\Api\SyncController::class, 'registerDevice'])->name('sync.device');
    Route::post('/api/sync/push', [\App\Http\Controllers\Api\SyncController::class, 'push'])->name('sync.push');
    Route::get('/api/sync/pull', [\App\Http\Controllers\Api\SyncController::class, 'pull'])->name('sync.pull');
    Route::get('/api/sync/pack/{vessel}', [\App\Http\Controllers\Api\SyncController::class, 'pack'])->name('sync.pack');
    Route::get('/api/sync/conflicts', [\App\Http\Controllers\Api\SyncController::class, 'conflicts'])->name('sync.conflicts');
    Route::post('/api/sync/conflicts/{conflict}/resolve', [\App\Http\Controllers\Api\SyncController::class, 'resolveConflict'])->name('sync.conflicts.resolve');

    // AIS (data mock untuk prototipe)
    Route::get('/api/ais/radius', [\App\Http\Controllers\Api\AisController::class, 'radius'])->name('ais.radius');

    Route::get('/profile', [ProfileController::class, 'edit'])->name('profile.edit');
    Route::patch('/profile', [ProfileController::class, 'update'])->name('profile.update');
    Route::delete('/profile', [ProfileController::class, 'destroy'])->name('profile.destroy');
});

// ============ Developer Mode (Alenkosa) ============
Route::middleware(['auth'])->group(function () {
    Route::post('/kembali-ke-developer', [\App\Http\Controllers\Dev\ImpersonationController::class, 'stop'])
        ->name('dev.impersonate.stop');

    Route::middleware(['dev'])
        ->prefix('developer')
        ->name('dev.')
        ->group(function () {
            Route::get('/', [\App\Http\Controllers\Dev\DeveloperController::class, 'index'])->name('index');
            Route::post('/masuk-sebagai/{user}', [\App\Http\Controllers\Dev\ImpersonationController::class, 'start'])->name('impersonate.start');
            Route::post('/maintenance', [\App\Http\Controllers\Dev\DeveloperController::class, 'maintenance'])->name('maintenance');
            Route::post('/data', [\App\Http\Controllers\Dev\DeveloperController::class, 'dataAction'])->name('data');
            Route::post('/konflik/{conflict}', [\App\Http\Controllers\Dev\DeveloperController::class, 'resolveConflict'])->name('conflicts.resolve');
            // Persetujuan pengajuan perubahan akun & role (hanya Developer).
            Route::post('/pengajuan/akun/{accountChangeRequest}/{decision}', [SettingsController::class, 'decideAccountChange'])->name('account-change.decide');
            Route::post('/pengajuan/role/{roleChangeRequest}/{decision}', [SettingsController::class, 'decideRoleChange'])->name('role-change.decide');
            Route::post('/fitur', [\App\Http\Controllers\Dev\DeveloperController::class, 'updateFlags'])->name('flags.update');
            Route::post('/nomor/{template}', [\App\Http\Controllers\Dev\DeveloperController::class, 'resetCounter'])->name('numbering.reset');
            Route::post('/sql', [\App\Http\Controllers\Dev\DeveloperController::class, 'runSql'])->name('sql.run');
            Route::put('/watermark', [\App\Http\Controllers\Dev\WatermarkController::class, 'update'])->name('watermark.update');
            Route::post('/watermark/reset', [\App\Http\Controllers\Dev\WatermarkController::class, 'reset'])->name('watermark.reset');
        });
});

require __DIR__.'/auth.php';
