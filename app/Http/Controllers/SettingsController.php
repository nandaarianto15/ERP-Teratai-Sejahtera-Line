<?php

namespace App\Http\Controllers;

use App\Models\Account;
use App\Models\AccountChangeRequest;
use App\Models\Company;
use App\Models\Customer;
use App\Models\DocumentCategory;
use App\Models\Invoice;
use App\Models\Bill;
use App\Models\Permission;
use App\Models\Role;
use App\Models\RoleChangeRequest;
use App\Models\ServiceCatalog;
use App\Models\Setting;
use App\Models\Supplier;
use App\Models\User;
use App\Services\AccountProvisioningService;
use App\Services\AuditService;
use App\Services\PermissionCatalog;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class SettingsController extends Controller
{
    public function index(Request $request): Response
    {
        $this->authorize('menu.settings');
        $authUser = $request->user();

        $tab = $request->string('tab')->toString() ?: 'users';

        if ($tab === 'rbac' && ! ($authUser?->can('settings.rbac') ?? false)) {
            abort(403, 'Anda tidak memiliki akses ke matriks hak akses.');
        }

        $data = match ($tab) {
            'profil' => [
                'company' => Company::first(),
            ],
            'kategori' => [
                'categories' => DocumentCategory::orderBy('sort')->get(),
            ],
            'template' => $this->templates(),
            'reminder' => [
                'reminderDays' => Setting::where('key', 'reminder_days')->value('value') ?? '30,14,7,0',
            ],
            'master' => [
                'customers' => Customer::orderBy('name')->limit(100)->get(),
                'suppliers' => Supplier::orderBy('name')->limit(100)->get(),
                'serviceCatalog' => ServiceCatalog::orderBy('kind')->get(),
                'accountsList' => Account::orderBy('code')->get(),
            ],
            'rbac' => $this->rbacData(),
            default => [
                'usersList' => User::with('roles')
                    ->whereDoesntHave('roles', fn ($q) => $q->where('slug', 'developer'))
                    ->orderBy('name')->get()->map(fn ($u) => [
                        'id' => $u->id,
                        'name' => $u->name,
                        'email' => $u->email,
                        'roles' => $u->roles->pluck('slug'),
                        'is_active' => (bool) ($u->is_active ?? true),
                        'must_change_password' => (bool) ($u->must_change_password ?? false),
                        'last_login_at' => $u->last_login_at?->toDateTimeString(),
                        'created_at' => $u->created_at?->toDateString(),
                    ]),
                'roles' => Role::where('slug', '!=', 'developer')->orderBy('id')->get(['id', 'slug', 'name']),
                'accountRequests' => $this->accountRequestRows(),
                'roleRequests' => $this->roleRequestRows(),
                'isDirektur' => $authUser?->isDirektur() ?? false,
                'workflow' => [
                    'internal_approval_required' => (bool) Setting::where('key', 'internal_approval_required')->value('value'),
                    'external_approval_requires_evidence' => (bool) Setting::where('key', 'external_approval_requires_evidence')->value('value'),
                ],
            ],
        };

        return Inertia::render('Settings/Index', [
            'tab' => $tab,
            // Hak untuk MENGAJUKAN perubahan (bukan menerapkan langsung).
            'canManageUsers' => $authUser?->can('settings.users') ?? false,
            'canRbac' => $authUser?->can('settings.rbac') ?? false,
            'canSubmitAccountRequests' => $authUser?->can('settings.users') ?? false,
            'canSubmitRoleRequests' => $authUser?->can('settings.rbac') ?? false,
            'canTemplates' => $authUser?->can('settings.templates') ?? false,
            'isDeveloper' => $authUser?->isActiveDeveloper() ?? false,
            // Ringkasan lintas tab agar KPI tidak menampilkan 0 saat data ada di tab lain.
            'summary' => [
                'users' => User::whereDoesntHave('roles', fn ($q) => $q->where('slug', 'developer'))->count(),
                'roles' => Role::where('slug', '!=', 'developer')->count(),
                'templates' => \App\Models\DocumentTemplate::count(),
                'categories' => DocumentCategory::count(),
                'pending_account_requests' => AccountChangeRequest::where('status', 'pending')->count(),
                'pending_role_requests' => RoleChangeRequest::where('status', 'pending')->count(),
            ],
            ...$data,
        ]);
    }

    /** @return list<array<string, mixed>> */
    private function accountRequestRows(): array
    {
        return AccountChangeRequest::with(['user:id,name,email', 'requester:id,name', 'reviewer:id,name'])
            ->latest()->limit(80)->get()->map(fn ($r) => [
                'id' => $r->id,
                'user_id' => $r->user_id,
                'user_name' => $r->user?->name ?? ($r->payload['name'] ?? '-'),
                'user_email' => $r->user?->email ?? ($r->payload['email'] ?? '-'),
                'type' => $r->type,
                'type_label' => $r->typeLabel(),
                'old_value' => $r->old_value,
                'new_value' => $r->new_value,
                'payload' => $r->payload,
                'reason' => $r->reason,
                'status' => $r->status,
                'requested_by' => $r->requester?->name,
                'reviewed_by' => $r->reviewer?->name,
                'reviewed_at' => $r->reviewed_at?->toDateTimeString(),
                'review_notes' => $r->review_notes,
                'created_at' => $r->created_at?->toDateTimeString(),
            ])->values()->all();
    }

    /** @return list<array<string, mixed>> */
    private function roleRequestRows(): array
    {
        $labels = collect(PermissionCatalog::all())->pluck('label', 'code');

        return RoleChangeRequest::with(['role:id,slug,name', 'requester:id,name', 'reviewer:id,name'])
            ->latest()->limit(60)->get()->map(fn ($r) => [
                'id' => $r->id,
                'role_id' => $r->role_id,
                'role_slug' => $r->role?->slug,
                'role_name' => $r->role?->name,
                'permissions' => $r->permissions ?? [],
                'permission_labels' => collect($r->permissions ?? [])->map(fn ($code) => $labels[$code] ?? $code)->values()->all(),
                'reason' => $r->reason,
                'status' => $r->status,
                'requested_by' => $r->requester?->name,
                'reviewed_by' => $r->reviewer?->name,
                'reviewed_at' => $r->reviewed_at?->toDateTimeString(),
                'review_notes' => $r->review_notes,
                'created_at' => $r->created_at?->toDateTimeString(),
            ])->values()->all();
    }

    /** Matriks hak akses: izin (katalog DB) × role. */
    private function rbacData(): array
    {
        $roles = Role::where('slug', '!=', 'developer')->orderBy('id')->get(['id', 'slug', 'name']);
        $permissions = Permission::orderBy('module')->orderBy('sort')->get([
            'id', 'code', 'label', 'module', 'action', 'description',
        ]);

        $rolePermissions = [];
        foreach ($roles as $role) {
            $rolePermissions[$role->id] = $permissions->whereIn('id', $role->permissions()->pluck('permission_id'))->pluck('id')->values();
        }

        return [
            'rbacRoles' => $roles->values(),
            'rbacPermissions' => $permissions->groupBy('module'),
            'rbacGrants' => $rolePermissions,
            'roleRequests' => $this->roleRequestRows(),
        ];
    }

    /** Developer dapat langsung menyimpan hak akses role; role lain hanya mengajukan ke Developer. */
    public function updateRolePermissions(Request $request, Role $role)
    {
        abort_unless(auth()->user()?->can('settings.rbac'), 403);
        abort_if($role->slug === 'developer', 403, 'Hak akses developer dikelola sistem, bukan dari halaman Pengaturan.');
        $isDeveloper = auth()->user()?->isActiveDeveloper() ?? false;

        $data = $request->validate([
            'permissions' => ['present', 'array'],
            'permissions.*' => ['integer', 'exists:permissions,id'],
            'reason' => [$isDeveloper ? 'nullable' : 'required', 'string', 'max:1000'],
        ], [
            'reason.required' => 'Alasan pengajuan perubahan role wajib diisi.',
        ]);

        $before = $role->permissionCodes();
        $codes = Permission::whereIn('id', $data['permissions'])->pluck('code')->all();
        // Izin batch khusus Developer tidak boleh diberikan ke role perusahaan.
        $codes = array_values(array_diff($codes, PermissionCatalog::DEVELOPER_ONLY));
        sort($codes);

        if ($isDeveloper) {
            $role->syncPermissionCodes($codes);
            AuditService::log('updated', 'role', $role->id, ['permissions' => $before], ['permissions' => $codes], "Hak akses role {$role->name} diperbarui Developer (".count($codes).' izin)', $data['reason'] ?? null);

            return back()->with('success', "Hak akses role {$role->name} disimpan (".count($codes).' izin aktif).');
        }

        $reason = trim((string) ($data['reason'] ?? ''));
        $pending = RoleChangeRequest::where('role_id', $role->id)->where('status', 'pending')->first();
        if ($pending) {
            $pending->update([
                'permissions' => $codes,
                'reason' => $reason,
                'requested_by' => auth()->id(),
            ]);
        } else {
            RoleChangeRequest::create([
                'role_id' => $role->id,
                'requested_by' => auth()->id(),
                'permissions' => $codes,
                'reason' => $reason,
                'status' => 'pending',
            ]);
        }

        AuditService::log(
            'role_change_requested',
            'role',
            $role->id,
            ['permissions' => $before],
            ['permissions' => $codes],
            "Pengajuan perubahan hak akses role {$role->name} dikirim ke Developer",
            $reason
        );

        return back()->with('success', "Pengajuan perubahan hak akses role {$role->name} dikirim ke Developer untuk ditinjau.");
    }

    /** Developer membuat akun langsung; Direktur/Administrator hanya mengajukan ke Developer. */
    public function storeUser(Request $request)
    {
        abort_unless(auth()->user()?->can('settings.users'), 403);
        $isDeveloper = auth()->user()?->isActiveDeveloper() ?? false;

        $data = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'email' => ['required', 'email', 'unique:users,email'],
            'role' => ['required', 'exists:roles,slug'],
            'reason' => [$isDeveloper ? 'nullable' : 'required', 'string', 'max:1000'],
        ], [
            'reason.required' => 'Alasan pengajuan penambahan akun wajib diisi.',
        ]);

        // Role developer hanya lewat akun Developer terpisah.
        abort_if($data['role'] === 'developer', 403, 'Role developer tidak dapat diberikan dari halaman Pengaturan.');

        if ($isDeveloper) {
            $role = Role::where('slug', $data['role'])->firstOrFail();
            $user = User::create([
                'name' => $data['name'],
                'email' => $data['email'],
                'password' => Hash::make(AccountProvisioningService::DEFAULT_PASSWORD),
                'email_verified_at' => now(),
            ]);
            $user->forceFill(['must_change_password' => false, 'is_active' => true])->save();
            $user->roles()->sync([$role->id]);

            AuditService::log('created', 'user', $user->id, null, ['name' => $data['name'], 'email' => $data['email'], 'role' => $data['role']], "Pengguna baru dibuat Developer: {$user->name}");

            return back()->with('success', "Pengguna {$user->name} dibuat dengan password default ".AccountProvisioningService::DEFAULT_PASSWORD.'.');
        }

        $reason = trim((string) ($data['reason'] ?? ''));
        $duplicate = AccountChangeRequest::where('type', 'create')
            ->where('status', 'pending')
            ->where('new_value', $data['email'])
            ->exists();
        if ($duplicate) {
            return back()->with('error', 'Sudah ada pengajuan penambahan akun dengan email tersebut yang menunggu Developer.');
        }

        AccountChangeRequest::create([
            'user_id' => null,
            'requested_by' => auth()->id(),
            'type' => 'create',
            'old_value' => null,
            'new_value' => $data['email'],
            'payload' => [
                'name' => $data['name'],
                'email' => $data['email'],
                'role' => $data['role'],
            ],
            'reason' => $reason,
            'status' => 'pending',
        ]);

        AuditService::log('account_change_requested', 'user', null, null, [
            'type' => 'create',
            'name' => $data['name'],
            'email' => $data['email'],
            'role' => $data['role'],
        ], "Pengajuan penambahan akun {$data['email']} dikirim ke Developer", $reason);

        return back()->with('success', 'Pengajuan penambahan akun dikirim ke Developer untuk ditinjau.');
    }

    public function updateCompany(Request $request)
    {
        $this->authorize('menu.settings');

        $data = $request->validate([
            'company_name' => ['required', 'string', 'max:160'],
            'business_license_reference' => ['nullable', 'string', 'max:120'],
            'npwp' => ['nullable', 'string', 'max:40'],
            'address' => ['nullable', 'string', 'max:240'],
            'city' => ['nullable', 'string', 'max:80'],
            'phone' => ['nullable', 'string', 'max:40'],
            'email' => ['nullable', 'email', 'max:120'],
        ]);

        Company::first()?->update($data);

        return back()->with('success', 'Profil perusahaan diperbarui.');
    }

    public function updateReminderRules(Request $request)
    {
        abort_unless(auth()->user()?->can('settings.templates'), 403);

        $data = $request->validate([
            'reminder_days' => ['required', 'string', 'max:60'],
        ]);

        // validasi deretan angka
        $parts = array_map('trim', explode(',', $data['reminder_days']));
        foreach ($parts as $part) {
            if (! ctype_digit($part)) {
                return back()->withErrors(['reminder_days' => 'Gunakan deretan angka hari dipisah koma, mis. 30,14,7,0']);
            }
        }

        Setting::where('key', 'reminder_days')->update(['value' => $data['reminder_days']]);

        AuditService::log('updated', 'setting', 1, null, $data, 'Aturan reminder diperbarui');

        return back()->with('success', 'Aturan reminder diperbarui: '.$data['reminder_days'].' hari.');
    }

    public function storeCustomer(Request $request)
    {
        $this->authorize('menu.settings');

        $data = $request->validate([
            'name' => ['required', 'string', 'max:160'],
            'phone' => ['nullable', 'string', 'max:40'],
            'notes' => ['nullable', 'string', 'max:500'],
        ]);

        Customer::create($data);

        return back()->with('success', "Customer {$data['name']} ditambahkan.");
    }

    public function storeSupplier(Request $request)
    {
        $this->authorize('menu.settings');

        $data = $request->validate([
            'name' => ['required', 'string', 'max:160'],
            'category' => ['nullable', 'string', 'max:60'],
            'category_is_custom' => ['nullable', 'boolean'],
            'phone' => ['nullable', 'string', 'max:40'],
        ]);
        $data = $this->normalizeSupplierCategory($data);

        Supplier::create($data);

        return back()->with('success', "Supplier {$data['name']} ditambahkan.");
    }

    public function storeCatalog(Request $request)
    {
        $this->authorize('menu.settings');

        $data = $request->validate([
            'name' => ['required', 'string', 'max:160'],
            'kind' => ['required', 'in:pendapatan,biaya'],
            'default_price' => ['required', 'numeric', 'min:0'],
        ]);

        ServiceCatalog::create($data);

        return back()->with('success', "Katalog {$data['name']} ditambahkan.");
    }

    // ===== CRUD tambahan (Fase A) =====

    /**
     * Semua perubahan akun (nama, email, role, status) TIDAK diterapkan langsung.
     * Administrator mengajukan permintaan resmi; hanya Developer yang meninjau & menyetujui.
     */
    public function updateUser(Request $request, User $user)
    {
        abort_unless(auth()->user()?->can('settings.users'), 403);
        abort_if($user->isDeveloper(), 403, 'Akun developer tidak dapat diubah dari halaman Pengaturan.');
        $isDeveloper = auth()->user()?->isActiveDeveloper() ?? false;

        $data = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'email' => ['required', 'email', 'max:160'],
            'role' => ['required', 'exists:roles,slug'],
            'status' => ['nullable', 'in:aktif,nonaktif'],
            'reason' => [$isDeveloper ? 'nullable' : 'required', 'string', 'max:1000'],
        ], [
            'reason.required' => 'Alasan pengajuan perubahan akun wajib diisi.',
        ]);

        abort_if($data['role'] === 'developer', 403, 'Role developer tidak dapat diberikan dari halaman Pengaturan.');

        $currentRole = (string) $user->roles()->pluck('slug')->first();
        $currentStatus = ($user->is_active ?? true) ? 'aktif' : 'nonaktif';
        $newStatus = $data['status'] ?? $currentStatus;

        $unchanged = $data['name'] === $user->name
            && $data['email'] === $user->email
            && $data['role'] === $currentRole
            && $newStatus === $currentStatus;

        if ($unchanged) {
            return back()->with('success', "Tidak ada perubahan pada akun {$user->name}.");
        }

        if ($isDeveloper) {
            $role = Role::where('slug', $data['role'])->where('slug', '!=', 'developer')->first();
            if (! $role) {
                return back()->with('error', 'Role tujuan tidak valid.');
            }
            if (User::where('email', $data['email'])->whereKeyNot($user->id)->exists()) {
                return back()->with('error', 'Email baru sudah digunakan oleh akun lain.');
            }
            if ($user->isDirektur() && $role->slug !== 'direktur') {
                $otherDirektur = User::whereKeyNot($user->id)->get()->filter(fn ($u) => $u->hasRole('direktur'))->count();
                if ($otherDirektur === 0) {
                    return back()->with('error', 'Tidak dapat menurunkan role Direktur terakhir.');
                }
            }
            $newActive = $newStatus === 'aktif';
            if (! $newActive && $user->isDirektur()) {
                $otherActiveDirektur = User::whereKeyNot($user->id)->get()->filter(fn ($u) => $u->hasRole('direktur') && ($u->is_active ?? true))->count();
                if ($otherActiveDirektur === 0) {
                    return back()->with('error', 'Tidak dapat menonaktifkan Direktur aktif terakhir.');
                }
            }

            $before = ['name' => $user->name, 'email' => $user->email, 'role' => $currentRole, 'is_active' => (bool) ($user->is_active ?? true)];
            $user->name = $data['name'];
            if ($data['email'] !== $user->email) {
                $user->email = $data['email'];
                $user->email_verified_at = null;
            }
            $user->is_active = $newActive;
            $user->save();
            $user->roles()->sync([$role->id]);

            AuditService::log('updated', 'user', $user->id, $before, ['name' => $user->name, 'email' => $user->email, 'role' => $role->slug, 'is_active' => $newActive], "Data pengguna {$user->name} diperbarui Developer", $data['reason'] ?? null);

            return back()->with('success', "Data pengguna {$user->name} diperbarui.");
        }

        $payload = [
            'user_id' => $user->id,
            'name' => $data['name'],
            'email' => $data['email'],
            'role' => $data['role'],
            'status' => $newStatus,
        ];
        $oldSummary = mb_substr("Nama: {$user->name}; Email: {$user->email}; Role: {$currentRole}; Status: {$currentStatus}", 0, 250);
        $newSummary = mb_substr("Nama: {$data['name']}; Email: {$data['email']}; Role: {$data['role']}; Status: {$newStatus}", 0, 250);
        $reason = trim((string) ($data['reason'] ?? ''));

        $pending = AccountChangeRequest::where('user_id', $user->id)
            ->where('type', 'update')
            ->where('status', 'pending')
            ->first();

        if ($pending) {
            $pending->update([
                'requested_by' => auth()->id(),
                'old_value' => $oldSummary,
                'new_value' => $newSummary,
                'payload' => $payload,
                'reason' => $reason,
            ]);
        } else {
            AccountChangeRequest::create([
                'user_id' => $user->id,
                'requested_by' => auth()->id(),
                'type' => 'update',
                'old_value' => $oldSummary,
                'new_value' => $newSummary,
                'payload' => $payload,
                'reason' => $reason,
                'status' => 'pending',
            ]);
        }

        AuditService::log(
            'account_change_requested',
            'user',
            $user->id,
            ['name' => $user->name, 'email' => $user->email, 'role' => $currentRole, 'status' => $currentStatus],
            $payload,
            "Pengajuan perubahan akun {$user->name} dikirim ke Developer",
            $reason
        );

        return back()->with('success', "Pengajuan perubahan akun {$user->name} dikirim ke Developer untuk ditinjau.");
    }

    /** Keputusan Developer atas pengajuan perubahan akun (approve/reject). */
    public function decideAccountChange(Request $request, AccountChangeRequest $accountChangeRequest, string $decision)
    {
        abort_unless(auth()->user()?->isActiveDeveloper(), 403, 'Hanya Developer yang dapat memutuskan pengajuan perubahan akun.');
        abort_unless(in_array($decision, ['approve', 'reject'], true), 404);

        $data = $request->validate([
            'review_notes' => ['nullable', 'string', 'max:1000'],
        ]);

        if ($accountChangeRequest->status !== 'pending') {
            return back()->with('error', 'Pengajuan ini sudah diputuskan.');
        }

        if ($decision === 'reject') {
            $accountChangeRequest->update([
                'status' => 'rejected',
                'reviewed_by' => $request->user()->id,
                'reviewed_at' => now(),
                'review_notes' => $data['review_notes'] ?? null,
            ]);

            AuditService::log(
                'account_change_rejected',
                'user',
                $accountChangeRequest->user_id,
                ['type' => $accountChangeRequest->type],
                null,
                "Pengajuan perubahan akun ({$accountChangeRequest->typeLabel()}) ditolak Developer",
                $data['review_notes'] ?? null
            );

            return back()->with('success', 'Pengajuan perubahan akun ditolak.');
        }

        try {
            DB::transaction(function () use ($accountChangeRequest, $data, $request) {
                $type = $accountChangeRequest->type;
                $payload = $accountChangeRequest->payload ?? [];
                $target = $accountChangeRequest->user_id ? User::with('roles')->find($accountChangeRequest->user_id) : null;
                $before = [];
                $after = [];
                $summary = '';
                $entityId = $target?->id;

                switch ($type) {
                    case 'create':
                        $name = trim((string) ($payload['name'] ?? ''));
                        $email = trim((string) ($payload['email'] ?? $accountChangeRequest->new_value));
                        $roleSlug = (string) ($payload['role'] ?? '');
                        if ($name === '' || $email === '' || $roleSlug === '') {
                            throw new \RuntimeException('Data pengajuan penambahan akun tidak lengkap.');
                        }
                        if (User::where('email', $email)->exists()) {
                            throw new \RuntimeException('Email baru sudah digunakan oleh akun lain. Tolak atau minta pengajuan ulang.');
                        }
                        $role = Role::where('slug', $roleSlug)->where('slug', '!=', 'developer')->first();
                        if (! $role) {
                            throw new \RuntimeException('Role tujuan tidak valid.');
                        }
                        $newUser = User::create([
                            'name' => $name,
                            'email' => $email,
                            'password' => Hash::make(AccountProvisioningService::DEFAULT_PASSWORD),
                            'email_verified_at' => now(),
                        ]);
                        $newUser->forceFill([
                            'must_change_password' => false,
                            'is_active' => true,
                        ])->save();
                        $newUser->roles()->sync([$role->id]);
                        $entityId = $newUser->id;
                        $accountChangeRequest->user_id = $newUser->id;
                        $after = ['name' => $name, 'email' => $email, 'role' => $roleSlug, 'status' => 'aktif', 'must_change_password' => true];
                        $summary = "Akun baru dibuat oleh Developer: {$name} ({$email}) role {$roleSlug}";
                        break;

                    case 'update':
                        if (! $target) {
                            throw new \RuntimeException('Pengguna tujuan tidak ditemukan.');
                        }
                        if ($target->isDeveloper()) {
                            throw new \RuntimeException('Akun developer tidak dapat diubah dari halaman Pengaturan.');
                        }
                        $name = trim((string) ($payload['name'] ?? $target->name));
                        $email = trim((string) ($payload['email'] ?? $target->email));
                        $roleSlug = (string) ($payload['role'] ?? $target->roles->pluck('slug')->first());
                        $status = (string) ($payload['status'] ?? (($target->is_active ?? true) ? 'aktif' : 'nonaktif'));
                        if ($name === '' || $email === '') {
                            throw new \RuntimeException('Nama dan email wajib diisi.');
                        }
                        if (User::where('email', $email)->whereKeyNot($target->id)->exists()) {
                            throw new \RuntimeException('Email baru sudah digunakan oleh akun lain. Tolak atau minta pengajuan ulang.');
                        }
                        $role = Role::where('slug', $roleSlug)->where('slug', '!=', 'developer')->first();
                        if (! $role) {
                            throw new \RuntimeException('Role tujuan tidak valid.');
                        }
                        if ($target->isDirektur() && $role->slug !== 'direktur') {
                            $otherDirektur = User::whereKeyNot($target->id)->get()->filter(fn ($u) => $u->hasRole('direktur'))->count();
                            if ($otherDirektur === 0) {
                                throw new \RuntimeException('Tidak dapat menurunkan role Direktur terakhir.');
                            }
                        }
                        $newActive = $status === 'aktif';
                        if (! $newActive && $target->isDirektur()) {
                            $otherActiveDirektur = User::whereKeyNot($target->id)->get()->filter(fn ($u) => $u->hasRole('direktur') && ($u->is_active ?? true))->count();
                            if ($otherActiveDirektur === 0) {
                                throw new \RuntimeException('Tidak dapat menonaktifkan Direktur aktif terakhir.');
                            }
                        }
                        $before = [
                            'name' => $target->name,
                            'email' => $target->email,
                            'role' => $target->roles->pluck('slug')->first(),
                            'is_active' => (bool) ($target->is_active ?? true),
                        ];
                        $target->name = $name;
                        if ($email !== $target->email) {
                            $target->email = $email;
                            $target->email_verified_at = null;
                        }
                        $target->is_active = $newActive;
                        $target->save();
                        $target->roles()->sync([$role->id]);
                        $after = ['name' => $name, 'email' => $email, 'role' => $role->slug, 'is_active' => $newActive];
                        $summary = "Perubahan akun {$target->name} diterapkan oleh Developer";
                        break;

                    case 'delete':
                        if (! $target) {
                            throw new \RuntimeException('Pengguna tujuan tidak ditemukan.');
                        }
                        if ($target->isDeveloper()) {
                            throw new \RuntimeException('Akun developer tidak dapat dihapus dari halaman Pengaturan.');
                        }
                        if ($target->isDirektur()) {
                            $otherDirektur = User::whereKeyNot($target->id)->get()->filter(fn ($u) => $u->hasRole('direktur'))->count();
                            if ($otherDirektur === 0) {
                                throw new \RuntimeException('Tidak dapat menghapus Direktur terakhir.');
                            }
                        }
                        $before = ['name' => $target->name, 'email' => $target->email, 'role' => $target->roles->pluck('slug')->first()];
                        $target->roles()->detach();
                        $target->delete();
                        $summary = "Akun dihapus oleh Developer: {$before['email']}";
                        break;

                    case 'email':
                        if (! $target) {
                            throw new \RuntimeException('Pengguna tujuan tidak ditemukan.');
                        }
                        if ($target->isDeveloper()) {
                            throw new \RuntimeException('Akun developer tidak dapat diubah dari halaman Pengaturan.');
                        }
                        if (User::where('email', $accountChangeRequest->new_value)->whereKeyNot($target->id)->exists()) {
                            throw new \RuntimeException('Email baru sudah digunakan oleh akun lain. Tolak atau minta pengajuan ulang.');
                        }
                        $before['email'] = $target->email;
                        $target->email = $accountChangeRequest->new_value;
                        $target->email_verified_at = null;
                        $target->save();
                        $after['email'] = $accountChangeRequest->new_value;
                        $summary = "Perubahan email akun {$target->name} diterapkan oleh Developer";
                        break;

                    case 'role':
                        if (! $target) {
                            throw new \RuntimeException('Pengguna tujuan tidak ditemukan.');
                        }
                        if ($target->isDeveloper()) {
                            throw new \RuntimeException('Akun developer tidak dapat diubah dari halaman Pengaturan.');
                        }
                        $role = Role::where('slug', $accountChangeRequest->new_value)->where('slug', '!=', 'developer')->first();
                        if (! $role) {
                            throw new \RuntimeException('Role tujuan tidak valid.');
                        }
                        if ($target->isDirektur() && $role->slug !== 'direktur') {
                            $otherDirektur = User::whereKeyNot($target->id)->get()->filter(fn ($u) => $u->hasRole('direktur'))->count();
                            if ($otherDirektur === 0) {
                                throw new \RuntimeException('Tidak dapat menurunkan role Direktur terakhir.');
                            }
                        }
                        $before['role'] = $target->roles->pluck('slug')->first();
                        $target->roles()->sync([$role->id]);
                        $after['role'] = $role->slug;
                        $summary = "Perubahan role akun {$target->name} diterapkan oleh Developer";
                        break;

                    case 'status':
                        if (! $target) {
                            throw new \RuntimeException('Pengguna tujuan tidak ditemukan.');
                        }
                        if ($target->isDeveloper()) {
                            throw new \RuntimeException('Akun developer tidak dapat diubah dari halaman Pengaturan.');
                        }
                        $newActive = $accountChangeRequest->new_value === 'aktif';
                        if (! $newActive && $target->isDirektur()) {
                            $otherActiveDirektur = User::whereKeyNot($target->id)->get()->filter(fn ($u) => $u->hasRole('direktur') && ($u->is_active ?? true))->count();
                            if ($otherActiveDirektur === 0) {
                                throw new \RuntimeException('Tidak dapat menonaktifkan Direktur aktif terakhir.');
                            }
                        }
                        $before['is_active'] = (bool) ($target->is_active ?? true);
                        $target->is_active = $newActive;
                        $target->save();
                        $after['is_active'] = $newActive;
                        $summary = "Perubahan status akun {$target->name} diterapkan oleh Developer";
                        break;

                    default:
                        throw new \RuntimeException('Jenis perubahan akun tidak dikenal.');
                }

                $accountChangeRequest->update([
                    'status' => 'approved',
                    'reviewed_by' => $request->user()->id,
                    'reviewed_at' => now(),
                    'review_notes' => $data['review_notes'] ?? null,
                ]);

                AuditService::log(
                    'account_change_approved',
                    'user',
                    $entityId,
                    $before,
                    $after,
                    $summary,
                    $data['review_notes'] ?? null
                );
            });
        } catch (\Throwable $e) {
            return back()->with('error', $e->getMessage());
        }

        return back()->with('success', "Pengajuan {$accountChangeRequest->fresh()->typeLabel()} berhasil diterapkan.");
    }

    /** Keputusan Developer atas pengajuan perubahan hak akses role (approve/reject). */
    public function decideRoleChange(Request $request, RoleChangeRequest $roleChangeRequest, string $decision)
    {
        abort_unless(auth()->user()?->isActiveDeveloper(), 403, 'Hanya Developer yang dapat memutuskan pengajuan perubahan role.');
        abort_unless(in_array($decision, ['approve', 'reject'], true), 404);

        $data = $request->validate([
            'review_notes' => ['nullable', 'string', 'max:1000'],
        ]);

        if ($roleChangeRequest->status !== 'pending') {
            return back()->with('error', 'Pengajuan ini sudah diputuskan.');
        }

        $role = Role::find($roleChangeRequest->role_id);
        if (! $role) {
            return back()->with('error', 'Role tujuan tidak ditemukan.');
        }
        abort_if($role->slug === 'developer', 403, 'Hak akses developer dikelola sistem.');

        if ($decision === 'reject') {
            $roleChangeRequest->update([
                'status' => 'rejected',
                'reviewed_by' => $request->user()->id,
                'reviewed_at' => now(),
                'review_notes' => $data['review_notes'] ?? null,
            ]);

            AuditService::log('role_change_rejected', 'role', $role->id, ['permissions' => $roleChangeRequest->permissions], null, "Pengajuan perubahan hak akses role {$role->name} ditolak Developer", $data['review_notes'] ?? null);

            return back()->with('success', 'Pengajuan perubahan role ditolak.');
        }

        $before = $role->permissionCodes();
        $validCodes = array_keys(PermissionCatalog::codes());
        $codes = array_values(array_unique(array_intersect($roleChangeRequest->permissions ?? [], $validCodes)));
        $codes = array_values(array_diff($codes, PermissionCatalog::DEVELOPER_ONLY));
        sort($codes);

        $role->syncPermissionCodes($codes);
        $roleChangeRequest->update([
            'status' => 'approved',
            'reviewed_by' => $request->user()->id,
            'reviewed_at' => now(),
            'review_notes' => $data['review_notes'] ?? null,
        ]);

        AuditService::log('role_change_approved', 'role', $role->id, ['permissions' => $before], ['permissions' => $codes], "Perubahan hak akses role {$role->name} diterapkan oleh Developer (".count($codes).' izin)', $data['review_notes'] ?? null);

        return back()->with('success', "Perubahan hak akses role {$role->name} berhasil diterapkan.");
    }

    /** Developer menghapus akun langsung; Direktur/Administrator hanya mengajukan ke Developer. */
    public function deleteUser(Request $request, User $user)
    {
        abort_unless(auth()->user()?->can('settings.users'), 403);
        abort_if($user->isDeveloper(), 403, 'Akun developer tidak dapat dihapus dari halaman Pengaturan.');
        $isDeveloper = auth()->user()?->isActiveDeveloper() ?? false;

        if ($user->id === auth()->id()) {
            return back()->with('error', $isDeveloper ? 'Tidak dapat menghapus akun sendiri.' : 'Tidak dapat mengajukan penghapusan akun sendiri.');
        }

        if ($user->hasRole('direktur')) {
            $otherDirektur = User::whereKeyNot($user->id)->get()->filter(fn ($u) => $u->hasRole('direktur'))->count();
            if ($otherDirektur === 0) {
                return back()->with('error', 'Tidak dapat menghapus Direktur terakhir.');
            }
        }

        if ($isDeveloper) {
            $before = ['name' => $user->name, 'email' => $user->email, 'role' => $user->roles->pluck('slug')->first()];
            $user->roles()->detach();
            $user->delete();
            AuditService::log('deleted', 'user', $user->id, $before, null, "Pengguna dihapus Developer: {$before['email']}");

            return back()->with('success', "Pengguna {$before['email']} dihapus.");
        }

        $data = $request->validate(['reason' => ['nullable', 'string', 'max:1000']]);
        $reason = trim((string) ($data['reason'] ?? '')) ?: 'Penghapusan akun melalui halaman Pengaturan.';

        $duplicate = AccountChangeRequest::where('user_id', $user->id)
            ->where('type', 'delete')
            ->where('status', 'pending')
            ->exists();
        if ($duplicate) {
            return back()->with('error', 'Sudah ada pengajuan penghapusan untuk akun ini yang menunggu Developer.');
        }

        AccountChangeRequest::create([
            'user_id' => $user->id,
            'requested_by' => auth()->id(),
            'type' => 'delete',
            'old_value' => mb_substr("{$user->name} ({$user->email})", 0, 250),
            'new_value' => null,
            'payload' => ['user_id' => $user->id, 'name' => $user->name, 'email' => $user->email],
            'reason' => $reason,
            'status' => 'pending',
        ]);

        AuditService::log('account_change_requested', 'user', $user->id, ['name' => $user->name, 'email' => $user->email], ['type' => 'delete'], "Pengajuan penghapusan akun {$user->name} dikirim ke Developer", $reason);

        return back()->with('success', "Pengajuan penghapusan akun {$user->name} dikirim ke Developer untuk ditinjau.");
    }

    public function updateCustomer(Request $request, Customer $customer)
    {
        $this->authorize('menu.settings');

        $open = Invoice::where('customer_id', $customer->id)->whereIn('status', ['unpaid', 'partial'])->count();
        if ($open > 0) {
            return back()->with('error', "Customer masih memiliki {$open} invoice belum lunas - tidak dapat diubah/dihapus identitasnya.");
        }

        $data = $request->validate([
            'name' => ['required', 'string', 'max:160'],
            'npwp' => ['nullable', 'string', 'max:60'],
            'address' => ['nullable', 'string', 'max:240'],
            'phone' => ['nullable', 'string', 'max:40'],
            'notes' => ['nullable', 'string', 'max:500'],
        ]);

        $before = $customer->only(['name', 'phone', 'npwp']);
        $customer->update($data);

        return back()->with('success', "Customer {$customer->name} diperbarui.");
    }

    public function deleteCustomer(Request $request, Customer $customer)
    {
        $this->authorize('menu.settings');

        $open = Invoice::where('customer_id', $customer->id)->whereIn('status', ['unpaid', 'partial'])->count();
        if ($open > 0) {
            return back()->with('error', "Customer masih memiliki {$open} invoice belum lunas.");
        }

        AuditService::log('deleted', 'customer', $customer->id, $customer->toArray(), null, "Customer dihapus (soft): {$customer->name}");
        $customer->delete();

        return back()->with('success', "Customer {$customer->name} dihapus.");
    }

    public function updateSupplier(Request $request, Supplier $supplier)
    {
        $this->authorize('menu.settings');

        $data = $request->validate([
            'name' => ['required', 'string', 'max:160'],
            'category' => ['nullable', 'string', 'max:60'],
            'category_is_custom' => ['nullable', 'boolean'],
            'address' => ['nullable', 'string', 'max:240'],
            'phone' => ['nullable', 'string', 'max:40'],
            'notes' => ['nullable', 'string', 'max:500'],
        ]);
        $data = $this->normalizeSupplierCategory($data);

        $before = $supplier->only(['name', 'category', 'phone']);
        $supplier->update($data);

        return back()->with('success', "Supplier {$supplier->name} diperbarui.");
    }

    private function normalizeSupplierCategory(array $data): array
    {
        if (($data['category_is_custom'] ?? false) && blank($data['category'])) {
            throw ValidationException::withMessages([
                'category' => 'Kategori lainnya wajib diisi.',
            ]);
        }

        unset($data['category_is_custom']);

        return $data;
    }

    public function deleteSupplier(Supplier $supplier)
    {
        $this->authorize('menu.settings');

        $open = Bill::where('supplier_id', $supplier->id)->whereIn('status', ['unpaid', 'partial'])->count();
        if ($open > 0) {
            return back()->with('error', "Supplier masih memiliki {$open} bill belum lunas.");
        }

        AuditService::log('deleted', 'supplier', $supplier->id, $supplier->toArray(), null, "Supplier dihapus (soft): {$supplier->name}");
        $supplier->delete();

        return back()->with('success', "Supplier {$supplier->name} dihapus.");
    }

    public function updateCatalog(Request $request, ServiceCatalog $catalog)
    {
        $this->authorize('menu.settings');

        $data = $request->validate([
            'name' => ['required', 'string', 'max:160'],
            'kind' => ['required', 'in:pendapatan,biaya'],
            'default_price' => ['required', 'numeric', 'min:0'],
        ]);

        $catalog->update($data);

        return back()->with('success', "Katalog {$catalog->name} diperbarui.");
    }

    public function deleteCatalog(ServiceCatalog $catalog)
    {
        $this->authorize('menu.settings');

        $used = \App\Models\InvoiceItem::where('service_catalog_id', $catalog->id)->count();
        if ($used > 0) {
            return back()->with('error', "Katalog sudah dipakai di {$used} item invoice - tidak dapat dihapus.");
        }

        AuditService::log('deleted', 'service_catalog', $catalog->id, $catalog->toArray(), null, "Katalog dihapus: {$catalog->name}");
        $catalog->delete();

        return back()->with('success', 'Katalog dihapus.');
    }

    public function storeCategory(Request $request)
    {
        abort_unless(auth()->user()?->can('settings.templates'), 403);

        $data = $request->validate([
            'code' => ['required', 'string', 'max:10', 'unique:document_categories,code'],
            'name' => ['required', 'string', 'max:120'],
            'group_code' => ['required', 'in:A,B,C,D,E,F,G'],
            'sort' => ['nullable', 'integer', 'min:0'],
        ]);

        DocumentCategory::create([...$data, 'sort' => $data['sort'] ?? 99]);

        return back()->with('success', "Kategori dokumen {$data['code']} ditambahkan.");
    }

    public function updateCategory(Request $request, DocumentCategory $category)
    {
        abort_unless(auth()->user()?->can('settings.templates'), 403);

        $data = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'group_code' => ['required', 'in:A,B,C,D,E,F,G'],
            'sort' => ['nullable', 'integer', 'min:0'],
        ]);

        $category->update($data);

        return back()->with('success', "Kategori {$category->code} diperbarui.");
    }

    public function deleteCategory(DocumentCategory $category)
    {
        abort_unless(auth()->user()?->can('settings.templates'), 403);

        $used = \App\Models\Document::where('category_id', $category->id)->count();
        if ($used > 0) {
            return back()->with('error', "Kategori dipakai {$used} dokumen - tidak dapat dihapus.");
        }

        AuditService::log('deleted', 'document_category', $category->id, $category->toArray(), null, "Kategori dihapus: {$category->code}");
        $category->delete();

        return back()->with('success', 'Kategori dokumen dihapus.');
    }

    // ===== B5: Master Template & Nomor Surat =====

    public function templates(): array
    {
        return [
            'templates' => \App\Models\DocumentTemplate::orderBy('kategori')->orderBy('code')->get(),
        ];
    }

    public function updateTemplate(Request $request, \App\Models\DocumentTemplate $template)
    {
        abort_unless(auth()->user()?->can('settings.templates'), 403);

        $data = $request->validate([
            'name' => ['required', 'string', 'max:160'],
            'numbering_pattern' => ['nullable', 'string', 'max:160'],
            'archive_pattern' => ['nullable', 'string', 'max:160'],
            'enabled' => ['required', 'boolean'],
        ]);

        $before = $template->only(['name', 'numbering_pattern', 'archive_pattern', 'enabled']);
        $template->update($data);

        AuditService::log('updated', 'document_template', $template->id, $before, $data, "Template diperbarui: {$template->code}");

        return back()->with('success', "Template {$template->code} diperbarui.");
    }

    public function resetTemplateCounter(Request $request, \App\Models\DocumentTemplate $template)
    {
        abort_unless(auth()->user()?->can('settings.templates'), 403);

        $request->validate(['kind' => ['required', 'in:terbit,arsip']]);

        $column = $request->string('kind')->toString() === 'arsip' ? 'archive_seq_last' : 'seq_last';
        $template->update([$column => 0]);

        AuditService::log('counter_reset', 'document_template', $template->id, null, ['kind' => $request->string('kind')], "Counter {$column} direset: {$template->code}");

        return back()->with('success', "Counter {$request->string('kind')} template {$template->code} direset ke 0. (Catatan: nomor lama tidak dipakai ulang - reset hanya untuk proyeksi nomor berikutnya.)");
    }
}
