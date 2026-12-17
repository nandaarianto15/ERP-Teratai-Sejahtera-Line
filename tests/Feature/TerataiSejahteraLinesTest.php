<?php

namespace Tests\Feature;

use App\Models\AccountChangeRequest;
use App\Models\Approval;
use App\Models\AuditLog;
use App\Models\BatchExportLog;
use App\Models\BbmProduct;
use App\Models\BbmTransaction;
use App\Models\CrewAssignment;
use App\Models\DevActivityLog;
use App\Models\Document;
use App\Models\DocumentCategory;
use App\Models\DocumentVersion;
use App\Models\FuelLog;
use App\Models\InventoryBalance;
use App\Models\Role;
use App\Models\Service;
use App\Models\User;
use App\Models\Vessel;
use App\Models\Voyage;
use App\Services\PermissionCatalog;
use Database\Seeders\TerataiDataSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia;
use Tests\TestCase;

class TerataiSejahteraLinesTest extends TestCase
{
    use RefreshDatabase;

    private const PNG_1X1 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl2nGQAAAAASUVORK5CYII=';

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(TerataiDataSeeder::class);
    }

    private function credentials(): array
    {
        $path = base_path('.credentials.local.json');
        $this->assertFileExists($path);

        return json_decode((string) file_get_contents($path), true);
    }

    private function passwordFor(string $email): string
    {
        foreach ($this->credentials()['accounts'] as $acc) {
            if ($acc['email'] === $email) {
                return $acc['initial_password'];
            }
        }
        $this->fail("Credential untuk {$email} tidak ditemukan.");
    }

    private function user(string $roleOrEmail): User
    {
        $emails = [
            'direktur' => 'direktur@tsl.co.id',
            'administrator' => 'administrator@tsl.co.id',
            'operasional' => 'operasional@tsl.co.id',
            'finance' => 'finance@tsl.co.id',
            'hr_inventory' => 'hrinventory@tsl.co.id',
            'developer' => 'devtsl@alenkosa.com',
        ];
        $email = $emails[$roleOrEmail] ?? $roleOrEmail;
        $user = User::where('email', $email)->firstOrFail();
        // Lewati gerbang ganti-password untuk pengujian modul (gerbang diuji terpisah).
        $user->forceFill(['must_change_password' => false])->save();

        return $user->fresh();
    }

    private function pdfBytes(int $padding = 0): string
    {
        return "%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n".str_repeat(' ', $padding)."\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n";
    }

    private function jpgBytes(): string
    {
        return "\xFF\xD8\xFF\xE0\x00\x10JFIF\x00\x01\x01\x01\x00H\x00H\x00\x00\xFF\xD9";
    }

    private function pngBytes(): string
    {
        return base64_decode(self::PNG_1X1);
    }

    private function docPayload(array $overrides = []): array
    {
        return array_merge([
            'document_name' => 'Dokumen Uji '.uniqid(),
            'category_id' => DocumentCategory::where('code', 'B1')->value('id'),
            'owner_type' => 'vessel',
            'owner_id' => Vessel::where('vessel_type', 'tugboat')->value('id'),
            'has_expiry' => false,
        ], $overrides);
    }

    // =====================================================================

    public function test_seed_data_has_exactly_six_accounts_two_vessels_and_eighteen_categories(): void
    {
        $this->assertSame(6, User::count());
        $this->assertSame(6, Role::count());
        $this->assertSame(
            ['administrator', 'developer', 'direktur', 'finance', 'hr_inventory', 'operasional'],
            Role::orderBy('slug')->pluck('slug')->all()
        );
        $this->assertDatabaseMissing('roles', ['slug' => 'super_admin']);
        $this->assertSame(0, User::whereHas('roles', fn ($q) => $q->where('slug', 'super_admin'))->count());

        // 5 akun perusahaan + 1 Developer terpisah.
        $this->assertSame('developer', User::where('email', 'devtsl@alenkosa.com')->firstOrFail()->roles->first()->slug);
        foreach ([
            'direktur@tsl.co.id' => 'direktur',
            'administrator@tsl.co.id' => 'administrator',
            'operasional@tsl.co.id' => 'operasional',
            'finance@tsl.co.id' => 'finance',
            'hrinventory@tsl.co.id' => 'hr_inventory',
        ] as $email => $role) {
            $user = User::where('email', $email)->firstOrFail();
            $this->assertSame([$role], $user->roles->pluck('slug')->all());
            $this->assertTrue($user->must_change_password);
            $this->assertNotSame($this->passwordFor($email), $user->password, 'Password harus tersimpan sebagai hash.');
            $this->assertTrue(Hash::check($this->passwordFor($email), $user->password));
        }
        $dev = User::where('email', 'devtsl@alenkosa.com')->firstOrFail();
        $this->assertTrue(Hash::check('alenkosa123', $dev->password));
        $this->assertNotSame('alenkosa123', $dev->password);

        // Tepat 2 kapal: 1 Tugboat + 1 Tongkang.
        $this->assertSame(2, Vessel::count());
        $this->assertSame(1, Vessel::where('vessel_type', 'tugboat')->count());
        $this->assertSame(1, Vessel::where('vessel_type', 'tongkang')->count());

        // Tepat 18 kategori dokumen.
        $this->assertSame(18, DocumentCategory::count());
        $this->assertDatabaseMissing('document_categories', ['code' => 'G3']);

        // Seluruh data turunan mengikuti 2 kapal (tidak ada orphan / kapal lain).
        $vesselIds = Vessel::pluck('id')->all();
        $this->assertSame(0, Voyage::whereNotIn('vessel_id', $vesselIds)->count());
        $this->assertSame(0, Document::where('owner_type', 'vessel')->whereNotIn('owner_id', $vesselIds)->count());
        $this->assertSame(0, CrewAssignment::whereNotIn('vessel_id', $vesselIds)->count());
        $this->assertSame(0, InventoryBalance::where('location_type', 'vessel')->whereNotIn('vessel_id', $vesselIds)->count());
        $this->assertSame(0, FuelLog::whereNotIn('vessel_id', $vesselIds)->count());
        $this->assertSame(0, Service::whereNotIn('vessel_id', $vesselIds)->count());

        // 13 status voyage tersedia dan semua voyage memakai kapal terdaftar.
        $this->assertGreaterThanOrEqual(13, Voyage::distinct('voyage_status')->count('voyage_status'));
        foreach (['draft', 'planned', 'document_preparation', 'internal_review', 'awaiting_external_approval',
            'ready_for_departure', 'departed', 'in_transit', 'arrived', 'voyage_closure', 'completed', 'delayed', 'cancelled'] as $status) {
            $this->assertTrue(Voyage::where('voyage_status', $status)->exists(), "Status {$status} harus ada di data awal.");
        }

        // Semua dokumen memiliki versi & file fisik yang dapat diunduh.
        foreach (Document::where('source_type', 'unggahan')->limit(10)->get() as $doc) {
            $version = DocumentVersion::find($doc->current_version_id);
            $this->assertNotNull($version);
            $this->assertTrue(Storage::disk('local')->exists($version->file_path));
        }

        // Developer tidak masuk default permission perusahaan.
        $defaults = PermissionCatalog::defaults();
        foreach (['direktur', 'administrator', 'operasional', 'finance', 'hr_inventory'] as $role) {
            foreach (PermissionCatalog::DEVELOPER_ONLY as $batchCode) {
                $this->assertNotContains($batchCode, $defaults[$role], "Role {$role} tidak boleh memiliki {$batchCode}.");
            }
        }
    }

    public function test_first_login_forces_password_change_for_all_initial_accounts(): void
    {
        // Developer: password awal wajib alenkosa123.
        $this->post('/login', ['email' => 'devtsl@alenkosa.com', 'password' => 'alenkosa123'])
            ->assertRedirect('/ganti-password');
        $this->assertAuthenticated();
        $this->get('/dashboard')->assertRedirect('/ganti-password');
        $this->get('/pengaturan')->assertRedirect('/ganti-password');

        // Password baru tidak boleh sama dengan password awal.
        $this->put('/ganti-password', [
            'current_password' => 'alenkosa123',
            'password' => 'alenkosa123',
            'password_confirmation' => 'alenkosa123',
        ])->assertSessionHasErrors('password');

        $this->put('/ganti-password', [
            'current_password' => 'alenkosa123',
            'password' => 'GantiBaru2026',
            'password_confirmation' => 'GantiBaru2026',
        ])->assertRedirect('/dashboard');

        $dev = User::where('email', 'devtsl@alenkosa.com')->firstOrFail();
        $this->assertFalse($dev->must_change_password);
        $this->assertTrue(Hash::check('GantiBaru2026', $dev->password));
        $this->get('/dashboard')->assertOk();
        $this->post('/logout');

        // Lima akun perusahaan dapat login dengan password sementara dari file kredensial.
        foreach (['direktur@tsl.co.id', 'administrator@tsl.co.id', 'operasional@tsl.co.id', 'finance@tsl.co.id', 'hrinventory@tsl.co.id'] as $email) {
            $this->post('/login', ['email' => $email, 'password' => $this->passwordFor($email)])
                ->assertRedirect('/ganti-password');
            $this->assertAuthenticated();
            $this->assertTrue(User::where('email', $email)->firstOrFail()->must_change_password);
            $this->post('/logout');
            $this->assertGuest();
        }
    }

    public function test_director_can_access_all_company_modules_and_detail_pages(): void
    {
        $direktur = $this->user('direktur');
        $this->actingAs($direktur);

        foreach ([
            '/dashboard', '/dokumen', '/armada', '/perjalanan', '/operasional', '/persetujuan',
            '/keuangan', '/inventory', '/sdm', '/payroll', '/absensi', '/analytics', '/laporan',
            '/audit', '/pengaturan', '/notifikasi',
        ] as $url) {
            $this->get($url)->assertOk();
        }

        $vessel = Vessel::where('vessel_type', 'tugboat')->firstOrFail();
        $voyage = Voyage::where('voyage_status', 'completed')->firstOrFail();
        $document = Document::where('owner_type', 'vessel')->firstOrFail();

        $this->get("/armada/{$vessel->id}")->assertOk()->assertInertia(fn (AssertableInertia $page) => $page->component('Fleet/Show'));
        $this->get("/perjalanan/{$voyage->id}")->assertOk()->assertInertia(fn (AssertableInertia $page) => $page->component('Voyages/Show'));
        $this->get("/dokumen/{$document->id}")->assertOk()->assertInertia(fn (AssertableInertia $page) => $page->component('Documents/Show'));
        $this->get('/dokumen/create')->assertOk();

        // Seluruh tab utama keuangan dapat dibuka.
        foreach (['invoice', 'piutang', 'hutang', 'kas', 'jurnal', 'bb', 'lr', 'neraca', 'pl', 'pajak', 'po', 'payroll', 'rab', 'tutup_buku', 'aset', 'jadwal', 'akun'] as $tab) {
            $this->get("/keuangan?tab={$tab}")->assertOk();
        }
        foreach (['armada', 'dokumen', 'perjalanan', 'operasional', 'ekspor'] as $tab) {
            $this->get("/laporan?tab={$tab}")->assertOk();
        }
        foreach (['login', 'approvals', 'batch', 'accounts'] as $tab) {
            $this->get("/audit?tab={$tab}")->assertOk();
        }
    }

    public function test_company_roles_only_access_menus_and_endpoints_allowed_by_permission(): void
    {
        // [role, allowed URLs, forbidden URLs]
        $matrix = [
            'administrator' => [
                ['/pengaturan', '/pengaturan?tab=rbac', '/dokumen', '/armada', '/keuangan', '/audit'],
                ['/developer'],
            ],
            'operasional' => [
                ['/dashboard', '/dokumen', '/armada', '/perjalanan', '/operasional', '/inventory', '/laporan', '/notifikasi'],
                ['/keuangan', '/sdm', '/payroll', '/absensi', '/audit', '/pengaturan', '/analytics', '/persetujuan'],
            ],
            'finance' => [
                ['/dashboard', '/keuangan', '/dokumen', '/laporan', '/notifikasi'],
                ['/armada', '/perjalanan', '/operasional', '/sdm', '/payroll', '/absensi', '/inventory', '/pengaturan', '/audit', '/analytics', '/persetujuan'],
            ],
            'hr_inventory' => [
                ['/dashboard', '/sdm', '/inventory', '/payroll', '/absensi', '/dokumen', '/laporan', '/notifikasi'],
                ['/keuangan', '/armada', '/perjalanan', '/operasional', '/pengaturan', '/audit', '/analytics', '/persetujuan'],
            ],
        ];

        foreach ($matrix as $role => [$allowed, $forbidden]) {
            $this->actingAs($this->user($role));
            foreach ($allowed as $url) {
                $this->get($url)->assertOk();
            }
            foreach ($forbidden as $url) {
                if ($url === '/developer') {
                    // Panel Developer disembunyikan (404) dari semua role perusahaan.
                    $this->get($url)->assertNotFound();
                } else {
                    $this->get($url)->assertForbidden();
                }
            }
            $this->post('/logout');
        }

        // Administrator tidak otomatis memiliki hak kelola keuangan.
        $this->actingAs($this->user('administrator'));
        $this->post('/keuangan/invoice', [])->assertForbidden();
        $this->post('/keuangan/tutup-buku', [])->assertForbidden();
        $this->post('/pengaturan/users', [
            'name' => 'Coba', 'email' => 'coba@tsl.co.id', 'password' => 'Rahasia123', 'role' => 'operasional',
        ])->assertRedirect();

        // Finance tidak dapat menambah pengguna / mengubah RBAC.
        $this->actingAs($this->user('finance'));
        $this->post('/pengaturan/users', [])->assertForbidden();
        $this->put('/pengaturan/rbac/'.Role::where('slug', 'finance')->value('id'), [])->assertForbidden();
        $this->post('/ganti-password', [])->assertStatus(405);
    }

    public function test_batch_export_and_download_only_for_developer_and_audited(): void
    {
        $zipEndpoints = [
            '/dokumen/export/zip?basis=label&values[]=B1',
            '/laporan/export/batch?labels[]=armada',
            '/analytics/export/batch?labels[]=ringkasan',
        ];

        $logsBefore = BatchExportLog::count();
        $devLogsBefore = DevActivityLog::where('action', 'batch_export')->count();

        foreach (['direktur', 'administrator', 'operasional', 'finance', 'hr_inventory'] as $role) {
            $this->actingAs($this->user($role));
            foreach ($zipEndpoints as $url) {
                $this->get($url)->assertForbidden();
            }
        }
        // Tidak ada batch baru yang tercatat dari percobaan role perusahaan.
        $this->assertSame($logsBefore, BatchExportLog::count());
        $this->assertSame($devLogsBefore, DevActivityLog::where('action', 'batch_export')->count());

        // Developer boleh melakukan batch export/download dan seluruh aktivitas tercatat.
        $this->actingAs($this->user('developer'));
        $this->get($zipEndpoints[0])->assertOk()->assertHeader('Content-Type', 'application/zip');
        $this->get($zipEndpoints[1])->assertOk()->assertHeader('Content-Type', 'application/zip');
        $this->get($zipEndpoints[2])->assertOk()->assertHeader('Content-Type', 'application/zip');

        $this->assertSame($logsBefore + 3, BatchExportLog::count());
        $this->assertDatabaseHas('batch_export_logs', ['type' => 'documents', 'format' => 'zip']);
        $this->assertDatabaseHas('batch_export_logs', ['type' => 'reports', 'format' => 'zip']);
        $this->assertDatabaseHas('batch_export_logs', ['type' => 'analytics', 'format' => 'zip']);
        $this->assertSame($devLogsBefore + 3, DevActivityLog::where('action', 'batch_export')->count());
        // Jejak audit developer terpisah dari audit klien.
        $this->assertSame(0, AuditLog::where('action', 'batch_export')->count());

        // Riwayat batch export terlihat oleh Direktur di halaman Audit & Akun.
        $this->actingAs($this->user('direktur'));
        $this->get('/audit?tab=batch')
            ->assertOk()
            ->assertInertia(fn (AssertableInertia $page) => $page
                ->component('AuditTrail/Index')
                ->where('tab', 'batch')
                ->has('batchExports.data', $logsBefore + 3));
    }

    public function test_individual_download_and_export_are_available_for_company_roles(): void
    {
        $this->actingAs($this->user('direktur'));
        $doc = Document::where('owner_type', 'vessel')->firstOrFail();

        $this->get("/dokumen/{$doc->id}/download")
            ->assertOk()
            ->assertDownload();

        $pdf = $this->get('/laporan/export/pdf/armada?from='.now()->startOfYear()->toDateString().'&to='.now()->toDateString());
        $pdf->assertOk()->assertHeader('Content-Type', 'application/pdf');
        $this->assertStringStartsWith('%PDF', $pdf->getContent());

        $analytics = $this->get('/analytics/export/pdf/ringkasan');
        $analytics->assertOk()->assertHeader('Content-Type', 'application/pdf');
    }

    public function test_pdf_preview_is_removed_everywhere_and_image_preview_only_for_images(): void
    {
        $this->assertFalse(Route::has('documents.preview'));
        $this->assertFalse(class_exists(\App\Services\DocumentPreviewService::class));
        $this->assertFileDoesNotExist(resource_path('views/documents/preview-office.blade.php'));
        $this->assertFileDoesNotExist(resource_path('js/Components/DocumentPreviewModal.tsx'));

        $this->actingAs($this->user('operasional'));

        // Dokumen PDF seed: preview 404, gambar 404, download 200 attachment.
        $pdfDoc = Document::where('owner_type', 'vessel')->where('source_type', 'unggahan')->firstOrFail();
        $this->get("/dokumen/{$pdfDoc->id}/preview")->assertNotFound();
        $this->get("/dokumen/{$pdfDoc->id}/preview/1")->assertNotFound();
        $this->get("/dokumen/{$pdfDoc->id}/gambar")->assertNotFound();

        $download = $this->get("/dokumen/{$pdfDoc->id}/download");
        $download->assertOk();
        $this->assertStringContainsString('attachment', (string) $download->headers->get('Content-Disposition'));
        $this->assertStringNotContainsString('inline', (string) $download->headers->get('Content-Disposition'));

        // Unggah gambar PNG -> pratinjau gambar diperbolehkan (inline), PDF tetap tidak.
        $this->post('/dokumen', $this->docPayload([
            'document_name' => 'Foto Kapal Uji',
            'file' => UploadedFile::fake()->createWithContent('foto.png', $this->pngBytes()),
        ]))->assertRedirect();

        $imgDoc = Document::where('document_name', 'Foto Kapal Uji')->firstOrFail();
        $inline = $this->get("/dokumen/{$imgDoc->id}/gambar");
        $inline->assertOk();
        $this->assertStringContainsString('inline', (string) $inline->headers->get('Content-Disposition'));
        $this->assertSame('image/png', $inline->headers->get('Content-Type'));
    }

    public function test_document_upload_validation_rules_pdf_5mb_images_2mb_and_formats(): void
    {
        Storage::fake('local');
        $this->actingAs($this->user('operasional'));

        $before = Document::count();

        // Valid: PDF, PNG, JPG.
        $this->post('/dokumen', $this->docPayload([
            'document_name' => 'Valid PDF',
            'file' => UploadedFile::fake()->createWithContent('valid.pdf', $this->pdfBytes(1000)),
        ]))->assertRedirect()->assertSessionHasNoErrors();

        $this->post('/dokumen', $this->docPayload([
            'document_name' => 'Valid PNG',
            'file' => UploadedFile::fake()->createWithContent('valid.png', $this->pngBytes()),
        ]))->assertRedirect()->assertSessionHasNoErrors();

        $this->post('/dokumen', $this->docPayload([
            'document_name' => 'Valid JPG',
            'file' => UploadedFile::fake()->createWithContent('valid.jpg', $this->jpgBytes()),
        ]))->assertRedirect()->assertSessionHasNoErrors();

        $this->assertSame($before + 3, Document::count());

        // Ditolak: PDF > 5 MB.
        $this->post('/dokumen', $this->docPayload([
            'document_name' => 'PDF Kebesaran',
            'file' => UploadedFile::fake()->createWithContent('besar.pdf', $this->pdfBytes(5120 * 1024 + 2048)),
        ]))->assertSessionHasErrors('file');

        // Ditolak: gambar > 2 MB (walau < 5 MB).
        $this->post('/dokumen', $this->docPayload([
            'document_name' => 'PNG Kebesaran',
            'file' => UploadedFile::fake()->createWithContent('besar.png', $this->pngBytes().str_repeat('0', 2049 * 1024)),
        ]))->assertSessionHasErrors('file');

        // Ditolak: format Office / executable / isi tidak sesuai ekstensi.
        $this->post('/dokumen', $this->docPayload([
            'document_name' => 'Word Ditolak',
            'file' => UploadedFile::fake()->createWithContent('dokumen.docx', 'PK fake docx content'),
        ]))->assertSessionHasErrors('file');

        $this->post('/dokumen', $this->docPayload([
            'document_name' => 'EXE Ditolak',
            'file' => UploadedFile::fake()->createWithContent('program.exe', 'MZ binary'),
        ]))->assertSessionHasErrors('file');

        $this->post('/dokumen', $this->docPayload([
            'document_name' => 'Mismatch',
            'file' => UploadedFile::fake()->createWithContent('palsu.pdf', $this->pngBytes()),
        ]))->assertSessionHasErrors('file');

        $this->assertSame($before + 3, Document::count());

        // Versi baru juga mengikuti validasi yang sama.
        $doc = Document::where('document_name', 'Valid PDF')->firstOrFail();
        $this->post("/dokumen/{$doc->id}/versions", [
            'file' => UploadedFile::fake()->createWithContent('revisi.docx', 'bukan dokumen'),
            'revision_notes' => 'Uji tolak',
        ])->assertSessionHasErrors('file');
        $this->assertSame(1, DocumentVersion::where('document_id', $doc->id)->count());

        $this->post("/dokumen/{$doc->id}/versions", [
            'file' => UploadedFile::fake()->createWithContent('revisi.pdf', $this->pdfBytes(1200)),
            'revision_notes' => 'Revisi valid',
        ])->assertRedirect()->assertSessionHasNoErrors();
        $this->assertSame(2, DocumentVersion::where('document_id', $doc->id)->count());
    }

    public function test_document_approval_is_single_level_by_director_with_history(): void
    {
        Storage::fake('local');
        $this->actingAs($this->user('operasional'));

        $this->post('/dokumen', $this->docPayload([
            'document_name' => 'Dokumen Perlu Persetujuan',
            'file' => UploadedFile::fake()->createWithContent('persetujuan.pdf', $this->pdfBytes(500)),
        ]))->assertRedirect();

        $doc = Document::where('document_name', 'Dokumen Perlu Persetujuan')->firstOrFail();
        $this->assertSame('uploaded', $doc->verification_status);

        $this->post("/dokumen/{$doc->id}/submit")->assertRedirect();
        $this->assertSame('under_review', $doc->fresh()->verification_status);

        // Operasional tidak boleh memverifikasi dokumen sendiri.
        $this->post("/dokumen/{$doc->id}/verify")->assertForbidden();
        $this->post("/dokumen/{$doc->id}/reject", ['comments' => 'Tidak sah'])->assertForbidden();

        // Antrean Approvals Direktur memuat dokumen.
        $this->actingAs($this->user('direktur'));
        $this->get('/persetujuan')
            ->assertOk()
            ->assertInertia(fn (AssertableInertia $page) => $page
                ->component('Approvals/Index')
                ->where('canApprove', true));

        $this->post("/dokumen/{$doc->id}/verify", ['comments' => 'Berkas lengkap & sah'])->assertRedirect();

        $fresh = $doc->fresh();
        $this->assertSame('verified', $fresh->verification_status);
        $approval = Approval::where('approvable_type', 'document')->where('approvable_id', $doc->id)->latest('id')->firstOrFail();
        $this->assertSame('approved', $approval->approval_status);
        $this->assertSame('internal', $approval->approval_scope);
        $this->assertSame($this->user('direktur')->id, $approval->approver_id);
        $this->assertDatabaseHas('audit_logs', ['action' => 'verified', 'entity_type' => 'document', 'entity_id' => $doc->id]);

        // Approval satu tingkat: dokumen terverifikasi tidak dapat diverifikasi ulang.
        $this->post("/dokumen/{$doc->id}/verify")->assertRedirect()->assertSessionHas('error');
        $this->assertSame('verified', $doc->fresh()->verification_status);
        $this->assertSame(1, Approval::where('approvable_type', 'document')->where('approvable_id', $doc->id)->count());
    }

    public function test_account_change_requests_require_formal_director_approval(): void
    {
        $admin = $this->user('administrator');
        $target = User::where('email', 'finance@tsl.co.id')->firstOrFail();

        $this->actingAs($admin);
        $this->put("/pengaturan/users/{$target->id}", [
            'name' => $target->name,
            'email' => 'finance.baru@tsl.co.id',
            'role' => 'hr_inventory',
            'status' => 'nonaktif',
            'reason' => 'Rotasi jabatan & penyeragaman email',
        ])->assertRedirect()->assertSessionHasNoErrors();

        // Belum diterapkan sebelum disetujui Direktur.
        $fresh = $target->fresh();
        $this->assertSame('finance@tsl.co.id', $fresh->email);
        $this->assertSame('finance', $fresh->roles->first()->slug);
        $this->assertTrue((bool) $fresh->is_active);

        $requests = AccountChangeRequest::where('user_id', $target->id)->where('status', 'pending')->get();
        $this->assertCount(3, $requests);

        // Perubahan nama boleh langsung.
        $this->put("/pengaturan/users/{$target->id}", [
            'name' => 'Staf Keuangan Baru',
            'email' => 'finance@tsl.co.id',
            'role' => 'finance',
            'status' => 'aktif',
        ])->assertRedirect();
        $this->assertSame('Staf Keuangan Baru', $target->fresh()->name);

        // Administrator tidak boleh memutuskan pengajuan.
        $emailReq = $requests->firstWhere('type', 'email');
        $this->post("/persetujuan/perubahan-akun/{$emailReq->id}/approve")->assertForbidden();
        $this->assertSame('pending', $emailReq->fresh()->status);

        // Direktur menyetujui ketiga pengajuan.
        $direktur = $this->user('direktur');
        $this->actingAs($direktur);
        $this->get('/persetujuan')->assertOk();
        foreach ($requests as $req) {
            $this->post("/persetujuan/perubahan-akun/{$req->id}/approve", ['review_notes' => 'Disetujui untuk rotasi.'])
                ->assertRedirect();
            $this->assertSame('approved', $req->fresh()->status);
            $this->assertSame($direktur->id, $req->fresh()->reviewed_by);
        }

        $final = $target->fresh();
        $this->assertSame('finance.baru@tsl.co.id', $final->email);
        $this->assertSame('hr_inventory', $final->roles->first()->slug);
        $this->assertFalse((bool) $final->is_active);
        $this->assertDatabaseHas('audit_logs', ['action' => 'account_change_approved', 'entity_id' => $target->id]);

        // Pengguna nonaktif tidak bisa login.
        $this->post('/logout');
        $this->post('/login', ['email' => 'finance.baru@tsl.co.id', 'password' => $this->passwordFor('finance@tsl.co.id')])
            ->assertSessionHasErrors('email');
        $this->assertGuest();
    }

    public function test_developer_panel_is_separate_from_director_and_hidden_from_user_management(): void
    {
        // Direktur (bukan Superadmin) tidak boleh membuka panel Developer.
        $this->actingAs($this->user('direktur'));
        $this->get('/developer')->assertNotFound();
        $this->post('/developer/sql', ['sql' => 'select 1'])->assertNotFound();

        $this->get('/pengaturan')
            ->assertOk()
            ->assertInertia(fn (AssertableInertia $page) => $page
                ->component('Settings/Index')
                ->where('usersList', fn ($users) => ! collect($users)->contains('email', 'devtsl@alenkosa.com')));

        // Developer dapat membuka panel & hak akses teknis.
        $this->actingAs($this->user('developer'));
        $this->get('/developer')->assertOk();
        $this->get('/developer?tab=watermark')->assertOk();
        $this->get('/dashboard')->assertOk();
        $this->get('/pengaturan')->assertOk();
    }

    public function test_voyage_transitions_are_validated_and_approval_by_director(): void
    {
        $ops = $this->user('operasional');
        $this->actingAs($ops);

        $draft = Voyage::where('voyage_status', 'draft')->firstOrFail();
        // Transisi tidak sah (draft -> completed) ditolak; status tidak berubah.
        $this->post("/perjalanan/{$draft->id}/status", ['to' => 'completed'])
            ->assertRedirect()
            ->assertSessionHas('error');
        $this->assertSame('draft', $draft->fresh()->voyage_status);

        // Transisi sah draft -> planned.
        $this->post("/perjalanan/{$draft->id}/status", ['to' => 'planned'])->assertRedirect();
        $this->assertSame('planned', $draft->fresh()->voyage_status);

        // Operasional tidak boleh menyetujui internal review.
        $review = Voyage::where('voyage_status', 'internal_review')->firstOrFail();
        $this->post("/perjalanan/{$review->id}/approve", ['decision' => 'approved', 'comments' => 'Coba'])
            ->assertForbidden();

        // Direktur menyetujui -> approval internal tercatat (status tetap internal_review sampai operator maju).
        $direktur = $this->user('direktur');
        $this->actingAs($direktur);
        $this->post("/perjalanan/{$review->id}/approve", ['decision' => 'approved', 'comments' => 'Disetujui Direktur'])
            ->assertRedirect();
        $this->assertTrue(Approval::where('approvable_type', 'voyage')->where('approvable_id', $review->id)->where('approval_status', 'approved')->exists());
        $this->assertSame('internal_review', $review->fresh()->voyage_status);

        // Transisi maju tetap ditolak bila checklist wajib belum lengkap (aturan transisi tidak dapat dilewati).
        $this->post("/perjalanan/{$review->id}/status", ['to' => 'awaiting_external_approval'])
            ->assertRedirect()
            ->assertSessionHas('error');
        $this->assertSame('internal_review', $review->fresh()->voyage_status);
    }

    public function test_bbm_pos_stock_is_deducted_once_and_restored_on_cancel(): void
    {
        $hr = $this->user('hr_inventory');
        $this->actingAs($hr);

        $product = BbmProduct::where('code', 'SOLAR')->firstOrFail();
        $stockBefore = (float) $product->stock_liters;
        $txCountBefore = BbmTransaction::count();

        $this->post('/inventory/bbm/transactions', [
            'bbm_product_id' => $product->id,
            'type' => 'sale',
            'date' => now()->toDateString(),
            'qty_liters' => 10,
            'party_name' => 'TB Syukur 01 - Uji',
        ])->assertRedirect()->assertSessionHasNoErrors();

        $this->assertSame($txCountBefore + 1, BbmTransaction::count());
        $this->assertSame($stockBefore - 10, (float) $product->fresh()->stock_liters);

        // Transaksi tidak boleh mengurangi stok dua kali saat data dibaca ulang.
        $this->get('/inventory')->assertOk();
        $this->assertSame($stockBefore - 10, (float) $product->fresh()->stock_liters);

        $tx = BbmTransaction::latest('id')->firstOrFail();
        $this->delete("/inventory/bbm/transactions/{$tx->id}")->assertRedirect();
        $this->assertSame($stockBefore, (float) $product->fresh()->stock_liters);
        $this->assertSame($txCountBefore, BbmTransaction::count());

        // Transaksi melebihi stok ditolak.
        $this->post('/inventory/bbm/transactions', [
            'bbm_product_id' => $product->id,
            'type' => 'sale',
            'date' => now()->toDateString(),
            'qty_liters' => $stockBefore + 100,
        ])->assertStatus(422);
        $this->assertSame($stockBefore, (float) $product->fresh()->stock_liters);
    }

    public function test_operational_mutations_update_inventory_balances_consistently(): void
    {
        $hr = $this->user('hr_inventory');
        $this->actingAs($hr);

        $item = \App\Models\InventoryItem::where('sku', 'SP-FILTER-O')->firstOrFail();
        $vessel = Vessel::where('vessel_type', 'tugboat')->firstOrFail();

        $kantorBefore = (float) InventoryBalance::where('item_id', $item->id)->where('location_type', 'kantor')->whereNull('vessel_id')->value('qty');
        $kapalBefore = (float) InventoryBalance::where('item_id', $item->id)->where('location_type', 'vessel')->where('vessel_id', $vessel->id)->value('qty');

        $this->post('/inventory/movements', [
            'item_id' => $item->id,
            'type' => 'transfer',
            'qty' => 2,
            'from_location' => 'kantor',
            'to_location' => 'kapal',
            'to_vessel_id' => $vessel->id,
            'notes' => 'Uji transfer stok ke kapal',
        ])->assertRedirect()->assertSessionHasNoErrors();

        $this->assertSame($kantorBefore - 2, (float) InventoryBalance::where('item_id', $item->id)->where('location_type', 'kantor')->whereNull('vessel_id')->value('qty'));
        $this->assertSame($kapalBefore + 2, (float) InventoryBalance::where('item_id', $item->id)->where('location_type', 'vessel')->where('vessel_id', $vessel->id)->value('qty'));
    }
}
