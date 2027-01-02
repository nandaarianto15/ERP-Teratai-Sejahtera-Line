<?php

namespace App\Services;

use App\Enums\RoleSlug;
use App\Models\Crew;
use App\Models\Permission;
use App\Models\Role;
use App\Models\User;
use Illuminate\Support\Facades\Hash;

/**
 * Provisioning akun & role awal Teratai Sejahtera Line.
 *
 * - 8 role: Direktur, Administrator, HR, Inventory, Kepala Operasional, Finance, Kapten, Developer.
 * - 7 akun perusahaan (password awal default) + 1 akun Developer terpisah.
 * - Semua password disimpan sebagai hash; tidak ada kewajiban ganti sandi saat login pertama.
 * - Tidak menulis file kredensial plaintext ke disk (aman untuk server produksi).
 */
class AccountProvisioningService
{
    public const DEFAULT_PASSWORD = 'terataisejahteraline26';

    public const DEV_PASSWORD = 'tsldev123';

    /** @return array<string, string> */
    public static function roles(): array
    {
        return [
            RoleSlug::Direktur->value => 'Direktur',
            RoleSlug::Administrator->value => 'Administrator',
            RoleSlug::Hr->value => 'HR',
            RoleSlug::Inventory->value => 'Inventory',
            RoleSlug::KepalaOperasional->value => 'Kepala Operasional',
            RoleSlug::Finance->value => 'Finance',
            RoleSlug::Kapten->value => 'Kapten / Awak Kapal',
            RoleSlug::Developer->value => 'Developer',
        ];
    }

    /** @return list<array{key:string,name:string,email:string,role:string,password:string}> */
    public static function accounts(): array
    {
        $devPassword = (string) (config('dev.seed_password') ?: self::DEV_PASSWORD);

        return [
            ['key' => 'direktur', 'name' => 'Direktur', 'email' => 'direktur@tsl.com', 'role' => 'direktur', 'password' => self::DEFAULT_PASSWORD],
            ['key' => 'administrator', 'name' => 'Administrator', 'email' => 'administrator@tsl.com', 'role' => 'administrator', 'password' => self::DEFAULT_PASSWORD],
            ['key' => 'hr', 'name' => 'HR', 'email' => 'hr@tsl.com', 'role' => 'hr', 'password' => self::DEFAULT_PASSWORD],
            ['key' => 'inventory', 'name' => 'Inventory', 'email' => 'inventory@tsl.com', 'role' => 'inventory', 'password' => self::DEFAULT_PASSWORD],
            ['key' => 'operasional', 'name' => 'Kepala Operasional', 'email' => 'operasional@tsl.com', 'role' => 'kepala_operasional', 'password' => self::DEFAULT_PASSWORD],
            ['key' => 'finance', 'name' => 'Finance', 'email' => 'finance@tsl.com', 'role' => 'finance', 'password' => self::DEFAULT_PASSWORD],
            ['key' => 'kapten', 'name' => 'Kapten / Awak Kapal', 'email' => 'kapten@tsl.com', 'role' => 'kapten', 'password' => self::DEFAULT_PASSWORD],
            ['key' => 'developer', 'name' => 'Developer', 'email' => 'tsldev@tsl.com', 'role' => 'developer', 'password' => $devPassword],
        ];
    }

    /**
     * Sinkronkan role & akun awal. Aman dijalankan ulang; mempertahankan ID akun lama
     * yang di-rename (mis. akun HR/Inventory lama menjadi akun HR, akun developer lama
     * menjadi tsldev@tsl.com) agar relasi data yang sudah ada tidak hilang.
     *
     * @return array<string, User> key => User
     */
    public static function sync(bool $resetPasswords = true): array
    {
        // 1) Role: rename slug lama bila masih ada.
        $renames = [
            'operasional' => RoleSlug::KepalaOperasional->value,
            'hr_inventory' => RoleSlug::Hr->value,
        ];
        foreach ($renames as $old => $new) {
            $oldRole = Role::where('slug', $old)->first();
            $newRole = Role::where('slug', $new)->first();
            if ($oldRole && ! $newRole) {
                $oldRole->update(['slug' => $new, 'name' => self::roles()[$new]]);
            } elseif ($oldRole && $newRole) {
                foreach ($oldRole->users()->pluck('users.id') as $uid) {
                    $newRole->users()->syncWithoutDetaching([$uid]);
                }
                $oldRole->users()->detach();
                $oldRole->permissions()->detach();
                $oldRole->delete();
            }
        }

        foreach (self::roles() as $slug => $name) {
            Role::updateOrCreate(['slug' => $slug], ['name' => $name]);
        }

        // 2) Akun: repurpose akun lama bila ada agar ID tetap.
        $legacyMap = [
            'hrinventory@tsl.com' => 'hr@tsl.com',
            'devtsl@alenkosa.com' => 'tsldev@tsl.com',
        ];
        foreach ($legacyMap as $oldEmail => $newEmail) {
            $oldUser = User::where('email', $oldEmail)->first();
            if ($oldUser && ! User::where('email', $newEmail)->exists()) {
                $oldUser->forceFill(['email' => $newEmail])->save();
            }
        }

        $users = [];
        $accounts = self::accounts();
        foreach ($accounts as $acc) {
            $role = Role::where('slug', $acc['role'])->firstOrFail();
            $user = User::firstOrNew(['email' => $acc['email']]);
            $user->name = $acc['name'];
            if (! $user->exists || $resetPasswords) {
                $user->password = Hash::make($acc['password']);
                $user->must_change_password = false;
            }
            if (! $user->exists) {
                $user->email_verified_at = now();
                $user->must_change_password = false;
                $user->is_active = true;
            }
            $user->save();
            $user->roles()->sync([$role->id]);

            // Kapten: tautkan ke crew nakhoda yang sudah ada (bila belum tertaut).
            // Bila data crew belum ada, crew_id dibiarkan null dan pencocokan nama
            // akun = nama crew dipakai sebagai fallback saat evaluasi penugasan.
            if ($acc['role'] === RoleSlug::Kapten->value && ! $user->crew_id) {
                $crew = self::resolveKaptenCrew();
                if ($crew) {
                    $user->forceFill(['crew_id' => $crew->id])->save();
                }
            }

            $users[$acc['key']] = $user->fresh('roles');
        }

        // Kapten: beri akses menu Perjalanan (daftar/detail dibatasi policy hanya
        // untuk voyage yang ditugaskan; tanpa izin buat/edit data penuh).
        $kaptenRole = Role::where('slug', RoleSlug::Kapten->value)->first();
        if ($kaptenRole && Permission::where('code', 'menu.voyages')->exists()) {
            $codes = array_values(array_unique([
                ...$kaptenRole->permissionCodes(),
                'menu.voyages',
                'voyages.view',
            ]));
            $kaptenRole->syncPermissionCodes($codes);
        }

        return $users;
    }

    /** Crew nakhoda untuk akun kapten: utamakan "Capt. Bambang Setiawan", lalu nakhoda pertama. */
    public static function resolveKaptenCrew(): ?Crew
    {
        try {
            if (! Crew::query()->exists()) {
                return null;
            }

            return Crew::query()
                ->where('rank', 'nakhoda')
                ->orderByRaw("CASE WHEN name = ? THEN 0 ELSE 1 END", ['Capt. Bambang Setiawan'])
                ->orderBy('id')
                ->first()
                ?? Crew::query()->where('name', 'Capt. Bambang Setiawan')->first();
        } catch (\Throwable) {
            return null;
        }
    }
}
