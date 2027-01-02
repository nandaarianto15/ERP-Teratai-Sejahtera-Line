<?php

namespace Tests\Feature;

use App\Models\Account;
use App\Models\AccountChangeRequest;
use App\Models\BbmProduct;
use App\Models\BbmTransaction;
use App\Models\CashAccount;
use App\Models\Document;
use App\Models\DocumentCategory;
use App\Models\FuelLog;
use App\Models\InventoryItem;
use App\Models\Invoice;
use App\Models\Permission;
use App\Models\Role;
use App\Models\RoleChangeRequest;
use App\Models\User;
use App\Models\Vessel;
use App\Models\Voyage;
use App\Services\AccountProvisioningService;
use App\Services\PermissionCatalog;
use Database\Seeders\AccountSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Route;
use Inertia\Testing\AssertableInertia;
use Tests\TestCase;

class TerataiSejahteraLinesTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(AccountSeeder::class);
    }

    private function passwordFor(string $email): string
    {
        return $email === 'tsldev@tsl.com'
            ? AccountProvisioningService::DEV_PASSWORD
            : AccountProvisioningService::DEFAULT_PASSWORD;
    }

    private function user(string $roleOrEmail): User
    {
        $emails = [
            'direktur' => 'direktur@tsl.com',
            'administrator' => 'administrator@tsl.com',
            'hr' => 'hr@tsl.com',
            'inventory' => 'inventory@tsl.com',
            'kepala_operasional' => 'operasional@tsl.com',
            'finance' => 'finance@tsl.com',
            'kapten' => 'kapten@tsl.com',
            'developer' => 'tsldev@tsl.com',
        ];

        return User::with('roles')->where('email', $emails[$roleOrEmail] ?? $roleOrEmail)->firstOrFail();
    }

    public function test_account_seeder_creates_only_accounts_roles_permissions_without_demo_data(): void
    {
        // Seeder tidak boleh menulis file kredensial plaintext ke disk.
        $this->assertFileDoesNotExist(base_path('.credentials.local.json'));

        $this->assertSame(8, User::count());
        $this->assertSame(8, Role::count());
        $this->assertSame(count(PermissionCatalog::all()), Permission::count());
        $this->assertSame(
            ['administrator', 'developer', 'direktur', 'finance', 'hr', 'inventory', 'kapten', 'kepala_operasional'],
            Role::orderBy('slug')->pluck('slug')->all()
        );

        // Tidak ada data demo yang di-seed.
        $this->assertSame(0, Vessel::count());
        $this->assertSame(0, Voyage::count());
        $this->assertSame(0, Document::count());
        $this->assertSame(0, DocumentCategory::count());
        $this->assertSame(0, Invoice::count());
        $this->assertSame(0, InventoryItem::count());

        // 7 akun perusahaan + 1 akun Developer terpisah.
        $companyAccounts = [
            'direktur@tsl.com' => 'direktur',
            'administrator@tsl.com' => 'administrator',
            'hr@tsl.com' => 'hr',
            'inventory@tsl.com' => 'inventory',
            'operasional@tsl.com' => 'kepala_operasional',
            'finance@tsl.com' => 'finance',
            'kapten@tsl.com' => 'kapten',
        ];
        foreach ($companyAccounts as $email => $role) {
            $user = User::where('email', $email)->firstOrFail();
            $this->assertSame([$role], $user->roles->pluck('slug')->all());
            $this->assertFalse((bool) $user->must_change_password);
            $this->assertTrue((bool) $user->is_active);
            $this->assertSame(AccountProvisioningService::DEFAULT_PASSWORD, $this->passwordFor($email));
            $this->assertNotSame(AccountProvisioningService::DEFAULT_PASSWORD, $user->password);
            $this->assertTrue(Hash::check(AccountProvisioningService::DEFAULT_PASSWORD, $user->password));
        }
        $this->assertSame('Direktur', User::where('email', 'direktur@tsl.com')->value('name'));

        $dev = User::where('email', 'tsldev@tsl.com')->firstOrFail();
        $this->assertSame('developer', $dev->roles->first()->slug);
        $this->assertTrue(Hash::check('tsldev123', $dev->password));
        $this->assertNotSame('tsldev123', $dev->password);

        // Matriks default: Administrator = Direktur; tidak ada izin batch untuk role perusahaan.
        $defaults = PermissionCatalog::defaults();
        $this->assertEqualsCanonicalizing($defaults['direktur'], $defaults['administrator']);
        $this->assertContains('settings.users', $defaults['direktur']);
        $this->assertContains('settings.rbac', $defaults['direktur']);
        foreach (['direktur', 'administrator', 'hr', 'inventory', 'kepala_operasional', 'finance', 'kapten'] as $role) {
            foreach (PermissionCatalog::DEVELOPER_ONLY as $batchCode) {
                $this->assertNotContains($batchCode, $defaults[$role]);
            }
        }
    }

    public function test_all_accounts_login_with_default_password_without_forced_password_change(): void
    {
        $this->assertFalse(Route::has('password.change.edit'));
        $this->assertFalse(Route::has('password.change.update'));
        $this->assertFileDoesNotExist(app_path('Http/Middleware/EnsurePasswordChanged.php'));
        $this->assertFileDoesNotExist(app_path('Http/Controllers/Auth/PasswordChangeController.php'));
        $this->assertFileDoesNotExist(resource_path('js/Pages/Auth/ForceChangePassword.tsx'));

        foreach (['direktur@tsl.com', 'administrator@tsl.com', 'hr@tsl.com', 'inventory@tsl.com', 'operasional@tsl.com', 'finance@tsl.com', 'kapten@tsl.com'] as $email) {
            $this->post('/login', ['email' => $email, 'password' => AccountProvisioningService::DEFAULT_PASSWORD])
                ->assertRedirect(route('dashboard', absolute: false));
            $this->assertAuthenticated();
            $this->get('/dashboard')->assertOk();
            $this->get('/ganti-password')->assertNotFound();
            $this->post('/logout');
            $this->assertGuest();
        }

        $this->post('/login', ['email' => 'tsldev@tsl.com', 'password' => 'tsldev123'])
            ->assertRedirect(route('dashboard', absolute: false));
        $this->assertAuthenticated();
        $this->get('/dashboard')->assertOk()->assertInertia(fn (AssertableInertia $page) => $page->where('role', 'developer'));
        $this->get('/developer')->assertOk();
        $this->post('/logout');

        $this->post('/login', ['email' => 'direktur@tsl.com', 'password' => 'salah'])->assertSessionHasErrors('email');
        $this->assertGuest();
    }

    public function test_public_registration_is_disabled(): void
    {
        $this->get('/register')->assertNotFound();
        $this->post('/register', [
            'name' => 'Test', 'email' => 'test@example.com', 'password' => 'password', 'password_confirmation' => 'password',
        ])->assertNotFound();
        $this->assertGuest();
    }

    public function test_role_based_dashboards_render_on_clean_database_and_are_scoped(): void
    {
        $expectations = [
            'direktur' => ['stats', 'approvals', 'vessels', 'topReceivables', 'topPayables', 'series', 'cashAccounts', 'arAging', 'apAging', 'recentInvoices'],
            'administrator' => ['stats', 'approvals', 'vessels', 'topReceivables', 'series', 'cashAccounts', 'arAging', 'apAging', 'pendingRequests', 'recentLogins', 'roleCounts'],
            'hr' => ['stats', 'attendance', 'payroll', 'leaveRequests', 'certificates'],
            'inventory' => ['stats', 'lowStock', 'locations', 'bbmProducts', 'movements', 'bbmTransactions'],
            'kepala_operasional' => ['stats', 'vessels', 'activeVoyages', 'pendingApprovals', 'fuel', 'fuelSeries'],
            'finance' => ['stats', 'cashAccounts', 'arAging', 'apAging', 'series'],
            'kapten' => ['stats', 'requests', 'recentActivities'],
            'developer' => ['stats', 'system', 'devLogs', 'batchExports', 'pendingRequests'],
        ];

        foreach ($expectations as $role => $keys) {
            $this->actingAs($this->user($role))->get('/dashboard')->assertOk()->assertInertia(function (AssertableInertia $page) use ($role, $keys) {
                $page->component('Dashboard')->where('role', $role);
                foreach ($keys as $key) {
                    $page->has("dashboard.{$key}");
                }
            });
        }

        $this->actingAs($this->user('hr'))->get('/dashboard')->assertInertia(fn (AssertableInertia $page) => $page
            ->missing('dashboard.stats.cash_total')->missing('dashboard.topReceivables')->missing('dashboard.fuel'));
        $this->actingAs($this->user('inventory'))->get('/dashboard')->assertInertia(fn (AssertableInertia $page) => $page
            ->missing('dashboard.payroll')->missing('dashboard.attendance')->missing('dashboard.stats.cash_total'));
        $this->actingAs($this->user('administrator'))->get('/dashboard')->assertInertia(fn (AssertableInertia $page) => $page
            ->has('dashboard.stats.cash_total')->has('dashboard.cashAccounts')->has('dashboard.pendingRequests'));
        $this->actingAs($this->user('finance'))->get('/dashboard')->assertInertia(fn (AssertableInertia $page) => $page
            ->missing('dashboard.payroll')->missing('dashboard.activeVoyages'));
    }

    public function test_role_menu_access_matrix_and_direct_urls_are_enforced_by_backend(): void
    {
        $allCompanyModules = ['/dashboard', '/dokumen', '/armada', '/perjalanan', '/operasional', '/persetujuan', '/keuangan', '/inventory', '/permintaan-barang', '/bbm', '/sdm', '/payroll', '/absensi', '/analytics', '/laporan', '/audit', '/pengaturan', '/pengaturan?tab=rbac', '/notifikasi'];
        $matrix = [
            'direktur' => [$allCompanyModules, ['/developer']],
            'administrator' => [$allCompanyModules, ['/developer']],
            'hr' => [
                ['/dashboard', '/dokumen', '/sdm', '/payroll', '/absensi', '/analytics', '/laporan', '/notifikasi'],
                ['/armada', '/perjalanan', '/operasional', '/persetujuan', '/keuangan', '/inventory', '/bbm', '/audit', '/pengaturan', '/developer'],
            ],
            'inventory' => [
                ['/dashboard', '/armada', '/dokumen', '/inventory', '/bbm', '/analytics', '/laporan', '/notifikasi'],
                ['/perjalanan', '/operasional', '/persetujuan', '/keuangan', '/sdm', '/payroll', '/absensi', '/audit', '/pengaturan', '/developer'],
            ],
            'kepala_operasional' => [
                ['/dashboard', '/armada', '/dokumen', '/perjalanan', '/operasional', '/inventory', '/bbm', '/analytics', '/laporan', '/notifikasi'],
                ['/persetujuan', '/keuangan', '/sdm', '/payroll', '/absensi', '/audit', '/pengaturan', '/developer'],
            ],
            'finance' => [
                ['/dashboard', '/keuangan', '/dokumen', '/analytics', '/laporan', '/notifikasi'],
                ['/armada', '/perjalanan', '/operasional', '/inventory', '/bbm', '/sdm', '/payroll', '/absensi', '/persetujuan', '/audit', '/pengaturan', '/developer'],
            ],
            'kapten' => [
                ['/dashboard', '/permintaan-barang', '/perjalanan', '/notifikasi'],
                ['/dokumen', '/armada', '/operasional', '/persetujuan', '/keuangan', '/inventory', '/bbm', '/sdm', '/payroll', '/absensi', '/analytics', '/laporan', '/audit', '/pengaturan', '/developer'],
            ],
        ];

        foreach ($matrix as $role => [$allowed, $forbidden]) {
            $this->actingAs($this->user($role));
            foreach ($allowed as $url) {
                $this->get($url)->assertOk();
            }
            foreach ($forbidden as $url) {
                $url === '/developer' ? $this->get($url)->assertNotFound() : $this->get($url)->assertForbidden();
            }
            $this->post('/logout');
        }

        // Administrator punya akses tindakan seperti Direktur (lolos otorisasi, gagal validasi).
        $this->actingAs($this->user('administrator'));
        $this->post('/keuangan/invoice', [])->assertSessionHasErrors();
        $this->post('/inventory/items', [])->assertSessionHasErrors();
        $this->post('/dokumen', [])->assertSessionHasErrors();

        // Finance tidak dapat mengelola akun/role.
        $this->actingAs($this->user('finance'));
        $this->post('/pengaturan/users', [])->assertForbidden();
        $this->put('/pengaturan/rbac/'.Role::where('slug', 'finance')->value('id'), [])->assertForbidden();
        $this->get('/armada')->assertForbidden();

        // Kepala Operasional hanya melihat inventory.
        $this->actingAs($this->user('kepala_operasional'));
        $this->get('/inventory')->assertOk();
        $this->post('/inventory/items', [])->assertForbidden();
    }

    public function test_full_data_seeders_are_related_complete_and_idempotent(): void
    {
        $this->seed(\Database\Seeders\TerataiDataSeeder::class);

        $mainTables = [
            'users' => 8,
            'companies' => 1,
            'document_categories' => 18,
            'vessels' => 2,
            'assets' => 5,
            'crews' => 13,
            'office_employees' => 8,
            'inventory_items' => 18,
            'bbm_products' => 2,
            'bbm_transactions' => 6,
            'customers' => 5,
            'suppliers' => 6,
            'cash_accounts' => 3,
            'accounts' => 23,
            'service_catalog' => 9,
            'document_templates' => 16,
            'voyages' => 15,
            'vessel_relationships' => 15,
            'voyage_cargo' => 15,
            'invoices' => 14,
            'bills' => 8,
            'purchase_orders' => 2,
            'fuel_logs' => 12,
            'attendances' => 8,
        ];

        $counts = [];
        foreach ($mainTables as $table => $minimum) {
            $count = \Illuminate\Support\Facades\DB::table($table)->count();
            $counts[$table] = $count;
            $this->assertGreaterThanOrEqual($minimum, $count, "Tabel {$table} kurang dari {$minimum}.");
        }

        // Relasi antar modul tidak ada yang menggantung.
        $this->assertSame(0, \App\Models\BbmTransaction::whereNotIn('bbm_product_id', \App\Models\BbmProduct::pluck('id'))->count());
        $this->assertSame(0, \App\Models\Voyage::whereNotIn('vessel_id', Vessel::pluck('id'))->count());
        $this->assertSame(0, \App\Models\Invoice::whereNotIn('customer_id', \App\Models\Customer::pluck('id'))->count());
        $this->assertSame(0, \App\Models\CrewAssignment::whereNotIn('vessel_id', Vessel::pluck('id'))->count());
        $this->assertSame(0, \App\Models\Document::whereNotIn('category_id', \App\Models\DocumentCategory::pluck('id'))->count());
        $this->assertSame(0, \App\Models\InventoryBalance::whereNotIn('item_id', InventoryItem::pluck('id'))->count());

        // Seeder sinkron dengan aturan bisnis: satu kapal satu voyage aktif,
        // seluruh Monitoring BBM tertaut voyage + baseline, dan voyage terbaru terbaca di Operations.
        $activeDuplicates = \Illuminate\Support\Facades\DB::table('voyages')
            ->whereNotIn('voyage_status', ['completed', 'cancelled'])
            ->select('vessel_id')
            ->groupBy('vessel_id')
            ->havingRaw('COUNT(*) > 1')
            ->get();
        $this->assertCount(0, $activeDuplicates);
        $this->assertSame(0, FuelLog::whereNull('voyage_id')->count());
        $this->assertSame(0, FuelLog::whereNull('baseline_lph_snapshot')->orWhere('baseline_lph_snapshot', '<=', 0)->count());
        $this->assertGreaterThan(0, FuelLog::whereHas('voyage', fn ($query) => $query->where('voyage_status', 'in_transit'))->count());

        // Seeder aman dijalankan ulang (idempoten, tidak menggandakan data).
        $this->seed(\Database\Seeders\TerataiDataSeeder::class);
        foreach ($counts as $table => $count) {
            $this->assertSame($count, \Illuminate\Support\Facades\DB::table($table)->count(), "Seeder ulang menggandakan tabel {$table}.");
        }

        // Halaman utama tetap bisa dibuka dengan data hasil seeder.
        $this->actingAs($this->user('direktur'));
        $this->get('/dashboard')->assertOk();
        $this->get('/armada')->assertOk();
        $this->get('/inventory')->assertOk();
        $this->get('/bbm')->assertOk()->assertInertia(fn (AssertableInertia $page) => $page
            ->component('Bbm/Index')
            ->has('bbm.products', 2)
            ->has('bbm.transactions', 6));
        $this->get('/keuangan')->assertOk();
    }

    public function test_bbm_is_separate_module_with_its_own_permissions_and_inventory_no_longer_embeds_it(): void
    {
        // Direktur & Administrator: akses penuh modul BBM.
        $this->actingAs($this->user('direktur'));
        $this->get('/inventory')->assertOk()->assertInertia(fn (AssertableInertia $page) => $page
            ->component('Inventory/Index')
            ->missing('bbm'));
        $this->get('/bbm')->assertOk()->assertInertia(fn (AssertableInertia $page) => $page
            ->component('Bbm/Index')
            ->has('bbm.products')
            ->has('bbm.transactions')
            ->has('bbm.summary')
            ->where('canManage', true));
        $this->post('/bbm/products', [])->assertSessionHasErrors();

        // Role Inventory: kelola BBM (manage).
        $this->actingAs($this->user('inventory'));
        $this->get('/bbm')->assertOk()->assertInertia(fn (AssertableInertia $page) => $page->where('canManage', true));
        $this->post('/bbm/transactions', [])->assertSessionHasErrors();
        $this->post('/inventory/items', [])->assertSessionHasErrors();

        // Kepala Operasional: hanya lihat BBM (view).
        $this->actingAs($this->user('kepala_operasional'));
        $this->get('/bbm')->assertOk()->assertInertia(fn (AssertableInertia $page) => $page->where('canManage', false));
        $this->post('/bbm/products', [])->assertForbidden();
        $this->post('/bbm/transactions', [])->assertForbidden();
        $this->get('/bbm/export')->assertOk();

        // Role lain tidak memiliki akses BBM.
        $this->actingAs($this->user('hr'));
        $this->get('/bbm')->assertForbidden();
        $this->actingAs($this->user('finance'));
        $this->get('/bbm')->assertForbidden();

        // Route lama BBM di bawah inventory sudah tidak dipakai.
        $this->actingAs($this->user('direktur'));
        $this->get('/inventory/bbm/export')->assertNotFound();
    }

    public function test_bbm_pos_rejects_sale_volume_above_available_stock(): void
    {
        $product = BbmProduct::create([
            'code' => 'SOLAR-TEST',
            'name' => 'Solar Test',
            'unit' => 'Liter',
            'price_per_liter' => 13500,
            'cost_per_liter' => 12500,
            'stock_liters' => 2000,
            'min_stock' => 500,
            'is_active' => true,
        ]);

        $this->actingAs($this->user('inventory'));
        $basePayload = [
            'bbm_product_id' => $product->id,
            'type' => 'sale',
            'date' => now()->toDateString(),
            'price_per_liter' => 13500,
            'party_name' => 'Kapal Uji',
        ];

        $this->post('/bbm/transactions', [...$basePayload, 'qty_liters' => 3000])
            ->assertSessionHasErrors('qty_liters');
        $this->assertDatabaseCount('bbm_transactions', 0);
        $this->assertSame(2000.0, (float) $product->fresh()->stock_liters);

        $this->post('/bbm/transactions', [...$basePayload, 'qty_liters' => 500])
            ->assertSessionHasNoErrors();
        $this->assertDatabaseCount('bbm_transactions', 1);
        $this->assertSame(1500.0, (float) $product->fresh()->stock_liters);

        // Pembelian tetap boleh menambah stok melebihi stok saat ini.
        $this->post('/bbm/transactions', [...$basePayload, 'type' => 'purchase', 'qty_liters' => 3000])
            ->assertSessionHasNoErrors();
        $this->assertSame(4500.0, (float) $product->fresh()->stock_liters);
    }

    public function test_bbm_payment_status_is_linked_to_invoice_and_supports_partial_and_full_payment(): void
    {
        $product = BbmProduct::create([
            'code' => 'SOLAR-PAY', 'name' => 'Solar Payment', 'unit' => 'Liter',
            'price_per_liter' => 10000, 'cost_per_liter' => 9000, 'stock_liters' => 1000, 'min_stock' => 100, 'is_active' => true,
        ]);
        $account = Account::firstOrCreate(['code' => '1002'], [
            'name' => 'Bank', 'type' => 'asset', 'normal_balance' => 'debit', 'is_cash' => true,
        ]);
        Account::firstOrCreate(['code' => '1100'], ['name' => 'Piutang Usaha', 'type' => 'asset', 'normal_balance' => 'debit']);
        Account::firstOrCreate(['code' => '4300'], ['name' => 'Pendapatan Jasa Lain', 'type' => 'revenue', 'normal_balance' => 'credit']);
        $cash = CashAccount::create([
            'name' => 'Bank BBM', 'type' => 'bank', 'account_id' => $account->id, 'balance' => 0,
        ]);

        $this->actingAs($this->user('inventory'));
        $this->post('/bbm/transactions', [
            'bbm_product_id' => $product->id,
            'type' => 'sale',
            'date' => now()->toDateString(),
            'qty_liters' => 100,
            'price_per_liter' => 10000,
            'party_name' => 'PT Pembeli BBM',
        ])->assertSessionHasNoErrors();

        $trx = BbmTransaction::firstOrFail();
        $this->assertSame('belum_ditagihkan', $trx->payment_status);
        $this->assertNull($trx->invoice_id);

        // Terbitkan invoice -> status menunggu pembayaran, invoice tertaut.
        $this->post("/bbm/transactions/{$trx->id}/status", ['payment_status' => 'menunggu_pembayaran'])
            ->assertSessionHasNoErrors();
        $trx->refresh();
        $this->assertSame('menunggu_pembayaran', $trx->payment_status);
        $this->assertNotNull($trx->invoice_id);
        $invoice = Invoice::findOrFail($trx->invoice_id);
        $this->assertSame('unpaid', $invoice->status);
        $this->assertSame(1000000.0, (float) $invoice->total);

        // Pembayaran sebagian.
        $this->post("/bbm/transactions/{$trx->id}/status", [
            'payment_status' => 'sebagian_dibayar',
            'amount' => 400000,
            'cash_account_id' => $cash->id,
            'method' => 'transfer',
            'date' => now()->toDateString(),
        ])->assertSessionHasNoErrors();
        $trx->refresh();
        $invoice->refresh();
        $this->assertSame('sebagian_dibayar', $trx->payment_status);
        $this->assertSame('partial', $invoice->status);
        $this->assertSame(400000.0, (float) $invoice->paid_amount);
        $this->assertSame(400000.0, (float) $cash->fresh()->balance);

        // Pelunasan.
        $this->post("/bbm/transactions/{$trx->id}/status", [
            'payment_status' => 'lunas',
            'amount' => 600000,
            'cash_account_id' => $cash->id,
            'method' => 'transfer',
            'date' => now()->toDateString(),
        ])->assertSessionHasNoErrors();
        $trx->refresh();
        $invoice->refresh();
        $this->assertSame('lunas', $trx->payment_status);
        $this->assertSame('paid', $invoice->status);
        $this->assertSame(1000000.0, (float) $invoice->paid_amount);
        $this->assertNotNull($trx->paid_at);
        $this->assertSame(1000000.0, (float) $cash->fresh()->balance);
    }

    public function test_bbm_report_period_filters_limit_transactions_and_summary(): void
    {
        $product = BbmProduct::create([
            'code' => 'SOLAR-PERIOD', 'name' => 'Solar Period', 'unit' => 'Liter',
            'price_per_liter' => 10000, 'cost_per_liter' => 8000, 'stock_liters' => 1000, 'min_stock' => 100, 'is_active' => true,
        ]);
        $user = $this->user('inventory');
        $make = fn (string $type, string $date, float $qty, float $price) => BbmTransaction::create([
            'bbm_product_id' => $product->id,
            'type' => $type,
            'date' => $date,
            'qty_liters' => $qty,
            'price_per_liter' => $price,
            'total' => $qty * $price,
            'payment_status' => $type === 'sale' ? 'belum_ditagihkan' : 'lunas',
            'user_id' => $user->id,
        ]);

        $make('sale', now()->toDateString(), 10, 10000); // 100.000 hari ini
        $make('purchase', now()->toDateString(), 5, 8000); // 40.000 hari ini
        $make('sale', now()->subDays(10)->toDateString(), 20, 10000); // 200.000 dalam sebulan
        $make('sale', now()->subDays(400)->toDateString(), 30, 10000); // 300.000 lebih dari setahun

        $this->actingAs($user);

        $this->get('/bbm?period=hari_ini')->assertOk()->assertInertia(fn (AssertableInertia $page) => $page
            ->component('Bbm/Index')
            ->where('bbm.filters.period', 'hari_ini')
            ->where('bbm.filters.from', now()->toDateString())
            ->where('bbm.summary.filter_sales_total', 100000)
            ->where('bbm.summary.filter_purchase_total', 40000));

        $this->get('/bbm?period=sebulan')->assertOk()->assertInertia(fn (AssertableInertia $page) => $page
            ->where('bbm.filters.period', 'sebulan')
            ->where('bbm.summary.filter_sales_total', 300000)
            ->where('bbm.summary.filter_purchase_total', 40000));

        $this->get('/bbm?period=setahun')->assertOk()->assertInertia(fn (AssertableInertia $page) => $page
            ->where('bbm.filters.period', 'setahun')
            ->where('bbm.summary.filter_sales_total', 300000)
            ->where('bbm.summary.filter_purchase_total', 40000));

        $this->get('/bbm')->assertOk()->assertInertia(fn (AssertableInertia $page) => $page
            ->where('bbm.summary.filter_sales_total', 600000));
    }

    public function test_voyage_workflow_supports_standby_progress_custom_status_and_reporting(): void
    {
        $vessel = Vessel::create([
            'vessel_name' => 'TB Alur Baru', 'vessel_type' => 'tugboat', 'navigation_type' => 'laut',
            'operational_status' => 'aktif', 'last_lat' => -0.5, 'last_lng' => 117.1, 'last_position_at' => now(),
        ]);
        $voyage = Voyage::create([
            'voyage_code' => 'VYG-FLOW-0001', 'vessel_id' => $vessel->id, 'route_type' => 'laut',
            'origin' => 'Samarinda', 'destination' => 'Bontang', 'planned_departure' => now()->addDay(),
            'voyage_status' => 'planned', 'activity_type' => 'towing', 'person_in_charge' => 'Operator',
        ]);

        $this->actingAs($this->user('kepala_operasional'));

        // Standby wajib durasi + titik lokasi.
        $this->post("/perjalanan/{$voyage->id}/status", ['to' => 'standby_bbm'])->assertSessionHasErrors('standby_duration_minutes');
        $this->post("/perjalanan/{$voyage->id}/status", [
            'to' => 'standby_bbm', 'standby_duration_minutes' => 45, 'lat' => -0.5123, 'lng' => 117.1456,
        ])->assertSessionHasNoErrors();
        $voyage->refresh();
        $this->assertSame('standby_bbm', $voyage->voyage_status);
        $this->assertSame(45, (int) $voyage->standby_duration_minutes);
        $this->assertSame(-0.5123, (float) $vessel->fresh()->last_lat);

        // Status kustom tersimpan menjadi opsi dropdown dan dipakai sebagai status.
        $this->post("/perjalanan/{$voyage->id}/status", [
            'to' => '__custom__', 'custom_status' => 'Menunggu Cuaca',
        ])->assertSessionHasNoErrors();
        $voyage->refresh();
        $this->assertSame('menunggu_cuaca', $voyage->voyage_status);
        $this->assertDatabaseHas('voyage_statuses', ['code' => 'menunggu_cuaca', 'label' => 'Menunggu Cuaca', 'is_system' => false]);

        // Update via route Operations (reporting + titik perjalanan tanpa ganti status).
        $this->post("/operasional/perjalanan/{$voyage->id}/status", [
            'to' => 'planned', 'note' => 'kembali ke rencana', 'lat' => -0.52, 'lng' => 117.15,
        ])->assertSessionHasNoErrors();
        $this->post("/operasional/perjalanan/{$voyage->id}/status", [
            'to' => 'planned', 'note' => 'cuaca membaik', 'lat' => -0.53, 'lng' => 117.16,
        ])->assertSessionHasNoErrors();
        $this->assertDatabaseHas('voyage_events', ['voyage_id' => $voyage->id, 'description' => 'Reporting perjalanan (Direncanakan): cuaca membaik | Titik lokasi: -0.530000, 117.160000']);

        $this->getJson("/operasional/kapal/{$vessel->id}/riwayat")->assertOk()
            ->assertJsonPath('currentVoyage.voyage_status', 'planned')
            ->assertJsonPath('currentVoyage.transition_guidance.standby_bbm.preparation_checklist.0.key', 'standby_duration')
            ->assertJsonPath('currentVoyage.transition_guidance.standby_bbm.preparation_checklist.1.key', 'standby_location')
            ->assertJsonStructure(['currentVoyage' => ['allowed_transitions', 'transition_guidance'], 'statusOptions']);
    }

    public function test_sdm_karyawan_tab_keeps_kpi_counts_from_database(): void
    {
        \App\Models\Crew::create(['name' => 'ABK Satu', 'rank' => 'nakhoda', 'status' => 'aktif']);
        \App\Models\Crew::create(['name' => 'ABK Dua', 'rank' => 'abk', 'status' => 'aktif']);
        \App\Models\Crew::create(['name' => 'ABK Selesai', 'rank' => 'abk', 'status' => 'selesai']);
        \App\Models\OfficeEmployee::create(['name' => 'Staf Satu', 'position' => 'Staf', 'status' => 'aktif']);
        \App\Models\OfficeEmployee::create(['name' => 'Staf Dua', 'position' => 'Admin', 'status' => 'aktif']);
        \App\Models\OfficeEmployee::create(['name' => 'Staf Keluar', 'position' => 'Admin', 'status' => 'keluar']);

        $this->actingAs($this->user('hr'));

        $this->get('/sdm?tab=karyawan')->assertOk()->assertInertia(fn (AssertableInertia $page) => $page
            ->component('Hr/Index')
            ->where('tab', 'karyawan')
            ->where('sdmStats.crew_active', 2)
            ->where('sdmStats.office_active', 2)
            ->has('employees', 3)
            ->where('employees.0.name', 'Staf Dua'));

        $this->get('/sdm?tab=abk')->assertOk()->assertInertia(fn (AssertableInertia $page) => $page
            ->where('sdmStats.crew_active', 2)
            ->where('sdmStats.office_active', 2));
    }

    public function test_analytics_full_pdf_export_works_and_batch_info_is_only_for_developer(): void
    {
        $range = '?from='.now()->startOfYear()->toDateString().'&to='.now()->toDateString();

        $this->actingAs($this->user('direktur'));
        $this->get('/analytics'.$range)->assertOk()->assertInertia(fn (AssertableInertia $page) => $page
            ->component('Analytics/Index')
            ->where('canBatch', false)
            ->where('canFullExport', true));

        // Export per label tetap tersedia untuk non-developer.
        $this->get('/analytics/export/pdf/ringkasan'.$range)->assertOk();

        // Export PDF lengkap dalam 1 PDF hanya untuk Developer.
        $this->get('/analytics/export/pdf/lengkap'.$range)->assertForbidden();

        $this->actingAs($this->user('hr'));
        $this->get('/analytics'.$range)->assertOk()->assertInertia(fn (AssertableInertia $page) => $page
            ->where('canBatch', false)
            ->where('canFullExport', false));
        $this->get('/analytics/export/pdf/lengkap'.$range)->assertForbidden();

        config(['dev.enabled' => true]);
        $this->actingAs($this->user('developer'));
        $this->get('/analytics'.$range)->assertOk()->assertInertia(fn (AssertableInertia $page) => $page
            ->where('canBatch', true));
        $fullPdf = $this->get('/analytics/export/pdf/lengkap'.$range);
        $fullPdf->assertOk();
        $this->assertStringContainsString('application/pdf', (string) $fullPdf->headers->get('Content-Type'));
        $this->assertStringStartsWith('%PDF', (string) $fullPdf->getContent());
    }

    public function test_voyage_creation_blocks_vessel_that_is_still_in_an_active_voyage(): void
    {
        $vessel = Vessel::create([
            'vessel_name' => 'TB Aktif', 'vessel_type' => 'tugboat', 'navigation_type' => 'laut',
            'operational_status' => 'aktif',
        ]);
        $activeVoyage = Voyage::create([
            'voyage_code' => 'VYG-ACTIVE-0001', 'vessel_id' => $vessel->id, 'route_type' => 'laut',
            'origin' => 'Samarinda', 'destination' => 'Bontang', 'planned_departure' => now()->addDay(),
            'voyage_status' => 'standby_bbm', 'activity_type' => 'towing', 'person_in_charge' => 'Operator',
        ]);

        $this->actingAs($this->user('kepala_operasional'));

        $this->get('/perjalanan/create')->assertOk()->assertInertia(fn (AssertableInertia $page) => $page
            ->component('Voyages/Create')
            ->where('vessels.0.id', $vessel->id)
            ->where('vessels.0.active_voyage.id', $activeVoyage->id)
            ->where('vessels.0.active_voyage.voyage_code', 'VYG-ACTIVE-0001')
            ->where('vessels.0.active_voyage.voyage_status', 'standby_bbm'));

        $this->post('/perjalanan', [
            'vessel_id' => $vessel->id,
            'activity_type' => 'towing',
            'tugboat_id' => $vessel->id,
            'route_type' => 'laut',
            'origin' => 'Samarinda',
            'destination' => 'Bontang',
            'planned_departure' => now()->addDay()->format('Y-m-d H:i:s'),
            'person_in_charge' => 'Operator',
            'commodity_type' => 'batu_bara',
            'weight_ton' => 1000,
        ])->assertSessionHasErrors('vessel_id');

        $this->assertSame(1, Voyage::count());
    }

    public function test_operations_fuel_monitoring_syncs_with_voyage_and_fleet_baseline(): void
    {
        $vessel = Vessel::create([
            'vessel_name' => 'TB Fuel Sync', 'vessel_type' => 'tugboat', 'navigation_type' => 'laut',
            'operational_status' => 'aktif', 'fuel_baseline_lph' => 100,
        ]);
        $otherVessel = Vessel::create([
            'vessel_name' => 'TB Lain', 'vessel_type' => 'tugboat', 'navigation_type' => 'laut',
            'operational_status' => 'aktif', 'fuel_baseline_lph' => 80,
        ]);
        $voyage = Voyage::create([
            'voyage_code' => 'VYG-FUEL-0001', 'vessel_id' => $vessel->id, 'route_type' => 'laut',
            'origin' => 'Samarinda', 'destination' => 'Bontang', 'planned_departure' => now()->addDay(),
            'voyage_status' => 'in_transit', 'activity_type' => 'towing', 'person_in_charge' => 'Operator',
        ]);
        $otherVoyage = Voyage::create([
            'voyage_code' => 'VYG-FUEL-OTHER', 'vessel_id' => $otherVessel->id, 'route_type' => 'laut',
            'origin' => 'Balikpapan', 'destination' => 'Sangatta', 'planned_departure' => now()->addDay(),
            'voyage_status' => 'in_transit', 'activity_type' => 'towing', 'person_in_charge' => 'Operator',
        ]);

        $this->actingAs($this->user('kepala_operasional'));

        $this->post('/operasional/bbm', [
            'vessel_id' => $vessel->id,
            'voyage_id' => $voyage->id,
            'trip_date' => now()->toDateString(),
            'duration_hours' => 10,
            'liters' => 1050,
            'cost' => 10500000,
        ])->assertSessionHasNoErrors();

        $log = FuelLog::firstOrFail();
        $this->assertSame($voyage->id, $log->voyage_id);
        $this->assertSame($vessel->id, $log->vessel_id);
        $this->assertSame(100.0, (float) $log->baseline_lph_snapshot);
        $this->assertSame('normal', $log->analysis_status);
        $this->assertSame('Samarinda -> Bontang', $log->route);
        $this->assertDatabaseHas('voyage_events', ['voyage_id' => $voyage->id]);
        $this->assertStringContainsString(
            'Monitoring BBM dicatat',
            (string) \App\Models\VoyageEvent::where('voyage_id', $voyage->id)->latest('id')->value('description'),
        );

        // Voyage kapal lain harus ditolak agar tautan Monitoring BBM tidak salah data.
        $this->post('/operasional/bbm', [
            'vessel_id' => $vessel->id,
            'voyage_id' => $otherVoyage->id,
            'trip_date' => now()->toDateString(),
            'route' => 'Balikpapan -> Sangatta',
            'duration_hours' => 10,
            'liters' => 1000,
        ])->assertSessionHasErrors('voyage_id');
        $this->assertSame(1, FuelLog::count());

        // Baseline Fleet Management dan log Monitoring BBM tampil di Voyage Management.
        $this->get("/perjalanan/{$voyage->id}")->assertOk()->assertInertia(fn (AssertableInertia $page) => $page
            ->component('Voyages/Show')
            ->where('voyage.vessel_fuel_baseline_lph', 100)
            ->has('fuelLogs', 1)
            ->where('fuelLogs.0.liters', 1050)
            ->where('fuelLogs.0.baseline_lph', 100));

        // Riwayat Operations menampilkan tautan voyage + ringkasan BBM voyage.
        $this->getJson("/operasional/kapal/{$vessel->id}/riwayat")->assertOk()
            ->assertJsonPath('logs.0.voyage_id', $voyage->id)
            ->assertJsonPath('logs.0.voyage_code', 'VYG-FUEL-0001')
            ->assertJsonPath('currentVoyage.fuel_summary.count', 1);

        // Edit log menyinkronkan ulang analisis terhadap baseline kapal dan voyage.
        $this->put("/operasional/bbm/{$log->id}", [
            'vessel_id' => $vessel->id,
            'voyage_id' => $voyage->id,
            'trip_date' => now()->toDateString(),
            'route' => 'Samarinda -> Bontang',
            'duration_hours' => 10,
            'liters' => 1300,
            'cost' => 13000000,
            'explanation' => 'Arus kuat dan cuaca buruk.',
        ])->assertSessionHasNoErrors();
        $log->refresh();
        $this->assertSame('tidak_normal', $log->analysis_status);
        $this->assertSame(100.0, (float) $log->baseline_lph_snapshot);
    }

    public function test_operations_exposes_latest_voyage_status_and_history_for_vessel(): void
    {
        $vessel = Vessel::create([
            'vessel_name' => 'TB Uji Operasi',
            'vessel_type' => 'tugboat',
            'navigation_type' => 'laut',
            'operational_status' => 'aktif',
            'last_lat' => -0.502,
            'last_lng' => 117.153,
            'last_position_at' => now(),
        ]);
        $voyage = Voyage::create([
            'voyage_code' => 'VYG-TEST-0001',
            'vessel_id' => $vessel->id,
            'route_type' => 'kombinasi',
            'origin' => 'Samarinda',
            'destination' => 'Bontang',
            'planned_departure' => now()->addDay(),
            'voyage_status' => 'in_transit',
        ]);
        \App\Models\VoyageEvent::create([
            'voyage_id' => $voyage->id,
            'event_type' => 'status_changed',
            'occurred_at' => now()->subHour(),
            'description' => 'Perubahan status: Berangkat ke Dalam Pelayaran',
            'payload' => [
                'from' => 'departed',
                'to' => 'in_transit',
                'from_label' => 'Berangkat',
                'to_label' => 'Dalam Pelayaran',
                'user_name' => 'Kepala Operasional',
            ],
        ]);

        $this->actingAs($this->user('kepala_operasional'));
        $this->get('/operasional?tab=posisi')->assertOk()->assertInertia(fn (AssertableInertia $page) => $page
            ->component('Operations/Index')
            ->where('vessels.0.vessel_name', 'TB Uji Operasi')
            ->where('vessels.0.voyage.voyage_status', 'in_transit'));

        $this->getJson("/operasional/kapal/{$vessel->id}/riwayat")->assertOk()
            ->assertJsonPath('currentVoyage.voyage_code', 'VYG-TEST-0001')
            ->assertJsonPath('currentVoyage.voyage_status', 'in_transit')
            ->assertJsonPath('voyageEvents.0.to_status', 'in_transit');
    }

    public function test_account_and_role_governance_is_requested_to_developer_and_approved_only_by_developer(): void
    {
        $admin = $this->user('administrator');
        $target = $this->user('finance');
        $developer = $this->user('developer');

        // Administrator mengajukan perubahan akun (belum langsung berlaku).
        $this->actingAs($admin);
        $this->put("/pengaturan/users/{$target->id}", [
            'name' => 'Finance Baru',
            'email' => 'finance.baru@tsl.com',
            'role' => 'hr',
            'status' => 'nonaktif',
            'reason' => 'Rotasi jabatan',
        ])->assertRedirect()->assertSessionHasNoErrors();
        $this->assertSame('finance@tsl.com', $target->fresh()->email);
        $this->assertSame('finance', $target->fresh('roles')->roles->first()->slug);

        $req = AccountChangeRequest::where('user_id', $target->id)->where('type', 'update')->where('status', 'pending')->firstOrFail();

        // Direktur juga hanya mengajukan (tidak dapat approve).
        $this->actingAs($this->user('direktur'));
        $this->post("/developer/pengajuan/akun/{$req->id}/approve")->assertNotFound();
        $this->put("/pengaturan/users/{$target->id}", [
            'name' => 'Finance Baru', 'email' => 'finance.baru@tsl.com', 'role' => 'hr', 'status' => 'nonaktif', 'reason' => 'Rotasi jabatan',
        ])->assertRedirect()->assertSessionHasNoErrors();
        $this->assertSame(1, AccountChangeRequest::where('user_id', $target->id)->where('status', 'pending')->count());

        // Developer menyetujui -> baru diterapkan.
        $this->actingAs($developer);
        $this->post("/developer/pengajuan/akun/{$req->id}/approve", ['review_notes' => 'Disetujui.'])->assertRedirect();
        $final = $target->fresh('roles');
        $this->assertSame('Finance Baru', $final->name);
        $this->assertSame('finance.baru@tsl.com', $final->email);
        $this->assertSame('hr', $final->roles->first()->slug);
        $this->assertFalse((bool) $final->is_active);
        $this->assertDatabaseHas('dev_activity_logs', ['action' => 'account_change_approved', 'entity_id' => (string) $target->id]);

        // Pengajuan penambahan akun -> developer approve.
        $this->actingAs($admin);
        $this->post('/pengaturan/users', [
            'name' => 'Staf Baru', 'email' => 'staf.baru@tsl.com', 'role' => 'inventory', 'reason' => 'Kebutuhan gudang',
        ])->assertRedirect()->assertSessionHasNoErrors();
        $this->assertDatabaseMissing('users', ['email' => 'staf.baru@tsl.com']);
        $createReq = AccountChangeRequest::where('type', 'create')->where('status', 'pending')->firstOrFail();
        $this->actingAs($developer);
        $this->post("/developer/pengajuan/akun/{$createReq->id}/approve")->assertRedirect();
        $created = User::where('email', 'staf.baru@tsl.com')->firstOrFail();
        $this->assertSame('inventory', $created->roles->first()->slug);
        $this->assertFalse((bool) $created->must_change_password);
        $this->assertTrue(Hash::check(AccountProvisioningService::DEFAULT_PASSWORD, $created->password));

        // Pengajuan penghapusan akun -> developer approve.
        $this->actingAs($admin);
        $this->delete("/pengaturan/users/{$created->id}", ['reason' => 'Tidak dipakai'])->assertRedirect();
        $deleteReq = AccountChangeRequest::where('type', 'delete')->where('status', 'pending')->firstOrFail();
        $this->actingAs($developer);
        $this->post("/developer/pengajuan/akun/{$deleteReq->id}/approve")->assertRedirect();
        $this->assertDatabaseMissing('users', ['id' => $created->id]);

        // Pengajuan perubahan role: hanya berlaku setelah developer approve.
        $inventoryRole = Role::where('slug', 'inventory')->firstOrFail();
        $newCodes = ['menu.dashboard', 'menu.inventory', 'inventory.view'];
        $permissionIds = Permission::whereIn('code', $newCodes)->pluck('id')->all();
        $this->actingAs($admin);
        $this->put("/pengaturan/rbac/{$inventoryRole->id}", [
            'permissions' => $permissionIds, 'reason' => 'Penyesuaian hak akses inventory',
        ])->assertRedirect()->assertSessionHasNoErrors();
        $this->assertNotEqualsCanonicalizing($newCodes, $inventoryRole->fresh()->permissionCodes());
        $roleReq = RoleChangeRequest::where('role_id', $inventoryRole->id)->where('status', 'pending')->firstOrFail();
        $this->actingAs($developer);
        $this->post("/developer/pengajuan/role/{$roleReq->id}/approve")->assertRedirect();
        $this->assertEqualsCanonicalizing($newCodes, $inventoryRole->fresh()->permissionCodes());

        // Penolakan pengajuan role tidak mengubah hak akses.
        $this->actingAs($admin);
        $this->put("/pengaturan/rbac/{$inventoryRole->id}", ['permissions' => [], 'reason' => 'Uji tolak'])->assertRedirect();
        $rejectReq = RoleChangeRequest::where('role_id', $inventoryRole->id)->where('status', 'pending')->latest('id')->firstOrFail();
        $this->actingAs($developer);
        $this->post("/developer/pengajuan/role/{$rejectReq->id}/reject", ['review_notes' => 'Belum perlu'])->assertRedirect();
        $this->assertSame('rejected', $rejectReq->fresh()->status);
        $this->assertEqualsCanonicalizing($newCodes, $inventoryRole->fresh()->permissionCodes());
    }

    public function test_developer_can_manage_accounts_and_roles_directly_from_settings(): void
    {
        $developer = $this->user('developer');
        $this->actingAs($developer);

        $this->post('/pengaturan/users', [
            'name' => 'Akun Developer Tool', 'email' => 'devtool@tsl.com', 'role' => 'inventory',
        ])->assertRedirect()->assertSessionHasNoErrors();
        $created = User::where('email', 'devtool@tsl.com')->firstOrFail();
        $this->assertSame('inventory', $created->roles->first()->slug);
        $this->assertFalse((bool) $created->must_change_password);
        $this->assertTrue(Hash::check(AccountProvisioningService::DEFAULT_PASSWORD, $created->password));

        $this->put("/pengaturan/users/{$created->id}", [
            'name' => 'Akun Diubah', 'email' => 'devtool.baru@tsl.com', 'role' => 'hr', 'status' => 'nonaktif',
        ])->assertRedirect()->assertSessionHasNoErrors();
        $fresh = $created->fresh('roles');
        $this->assertSame('Akun Diubah', $fresh->name);
        $this->assertSame('devtool.baru@tsl.com', $fresh->email);
        $this->assertSame('hr', $fresh->roles->first()->slug);
        $this->assertFalse((bool) $fresh->is_active);

        $hrRole = Role::where('slug', 'hr')->firstOrFail();
        $newCodes = ['menu.dashboard', 'menu.hr', 'hr.view'];
        $this->put("/pengaturan/rbac/{$hrRole->id}", [
            'permissions' => Permission::whereIn('code', $newCodes)->pluck('id')->all(),
        ])->assertRedirect()->assertSessionHasNoErrors();
        $this->assertEqualsCanonicalizing($newCodes, $hrRole->fresh()->permissionCodes());

        $this->delete("/pengaturan/users/{$created->id}")->assertRedirect();
        $this->assertDatabaseMissing('users', ['id' => $created->id]);
    }

    public function test_batch_export_endpoints_are_forbidden_for_all_company_roles(): void
    {
        $zipEndpoints = [
            '/dokumen/export/zip?basis=label&values[]=B1',
            '/laporan/export/batch?labels[]=armada',
            '/analytics/export/batch?labels[]=ringkasan',
        ];

        foreach (['direktur', 'administrator', 'hr', 'inventory', 'kepala_operasional', 'finance', 'kapten'] as $role) {
            $this->actingAs($this->user($role));
            foreach ($zipEndpoints as $url) {
                $this->get($url)->assertForbidden();
            }
        }
    }

    public function test_universal_search_respects_permissions_on_clean_database(): void
    {
        $this->actingAs($this->user('direktur'));
        $this->getJson('/search?q=a')->assertOk()->assertJson(['total' => 0, 'groups' => []]);
        $this->getJson('/search?q=administrator@tsl.com')->assertOk()->assertJsonFragment(['key' => 'accounts']);

        $this->actingAs($this->user('administrator'));
        $this->getJson('/search?q=administrator@tsl.com')->assertOk()->assertJsonFragment(['key' => 'accounts']);
        $this->getJson('/search?q=tsldev@tsl.com')->assertOk()->assertJsonMissing(['key' => 'accounts']);

        $this->actingAs($this->user('hr'));
        $this->getJson('/search?q=administrator@tsl.com')->assertOk()->assertJsonMissing(['key' => 'accounts']);
    }

    public function test_developer_panel_is_separate_and_demo_reseed_is_removed(): void
    {
        $this->actingAs($this->user('direktur'));
        $this->get('/developer')->assertNotFound();
        $this->post('/developer/sql', ['sql' => 'select 1'])->assertNotFound();

        $this->actingAs($this->user('developer'));
        $this->get('/developer')->assertOk();
        $this->get('/developer?tab=persetujuan')->assertOk()->assertInertia(fn (AssertableInertia $page) => $page->component('Developer/Index')->where('tab', 'persetujuan'));
        $this->post('/developer/data', ['action' => 'reseed_demo'])->assertSessionHasErrors('action');
        $this->post('/developer/data', ['action' => 'reminder_sync'])->assertRedirect();
    }

    public function test_profile_cannot_bypass_account_governance(): void
    {
        $this->actingAs($this->user('hr'));
        $this->patch('/profile', ['name' => 'Ganti Nama', 'email' => 'ganti@tsl.com'])->assertRedirect();
        $hr = $this->user('hr');
        $this->assertSame('HR', $hr->name);
        $this->assertSame('hr@tsl.com', $hr->email);
        $this->delete('/profile')->assertForbidden();
        $this->assertDatabaseHas('users', ['email' => 'hr@tsl.com']);
    }
}
