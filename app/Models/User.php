<?php

namespace App\Models;

use App\Enums\RoleSlug;
use App\Services\PermissionCatalog;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;

#[Fillable(['name', 'email', 'password'])]
#[Hidden(['password', 'remember_token'])]
class User extends Authenticatable
{
    /** @use HasFactory<UserFactory> */
    use HasFactory, Notifiable;

    protected $guarded = [];

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',
            'must_change_password' => 'boolean',
            'is_active' => 'boolean',
            'last_login_at' => 'datetime',
        ];
    }

    public function roles(): BelongsToMany
    {
        return $this->belongsToMany(Role::class);
    }

    public function hasRole(string $slug): bool
    {
        return $this->roles->contains('slug', $slug);
    }

    public function hasAnyRole(array $slugs): bool
    {
        foreach ($slugs as $slug) {
            if ($this->hasRole($slug)) {
                return true;
            }
        }

        return false;
    }

    /** Direktur perusahaan: akses seluruh modul bisnis, TANPA hak batch developer & tanpa kelola akun. */
    public function isDirektur(): bool
    {
        return $this->hasRole(RoleSlug::Direktur->value);
    }

    public function isAdministrator(): bool
    {
        return $this->hasRole(RoleSlug::Administrator->value);
    }

    public function isKepalaOperasional(): bool
    {
        return $this->hasRole(RoleSlug::KepalaOperasional->value);
    }

    public function isFinance(): bool
    {
        return $this->hasRole(RoleSlug::Finance->value);
    }

    public function isHr(): bool
    {
        return $this->hasRole(RoleSlug::Hr->value);
    }

    public function isInventory(): bool
    {
        return $this->hasRole(RoleSlug::Inventory->value);
    }

    /** Kompatibilitas penamaan lama: tidak ada lagi role Super Admin; dipetakan ke Direktur. */
    public function isSuperAdmin(): bool
    {
        return $this->isDirektur();
    }

    /** Akun developer (Alenkosa) - hanya aktif bila DEV_MODE=true. */
    public function isDeveloper(): bool
    {
        return $this->hasRole(RoleSlug::Developer->value);
    }

    /** Developer yang boleh memakai panel & hak batch pada lingkungan ini. */
    public function isActiveDeveloper(): bool
    {
        return (bool) config('dev.enabled') && $this->isDeveloper();
    }

    public function isReadOnly(): bool
    {
        return false;
    }

    /**
     * Cek izin terkelola RBAC (katalog PermissionCatalog).
     * true = role punya izin; false = terkelola tapi TIDAK diberikan (tolak);
     * null = ability tidak dikelola RBAC -> jatuh ke Gate/policy lama.
     */
    public function checkPermission(string $ability): ?bool
    {
        if (! PermissionCatalog::isManaged($ability)
            || ! PermissionCatalog::isInitialized()) {
            return null;
        }

        return $this->hasPermission($ability);
    }

    public function hasPermission(string $code): bool
    {
        if ($this->isActiveDeveloper()) {
            return true;
        }

        foreach ($this->roles as $role) {
            if (in_array($code, $role->permissionCodes(), true)) {
                return true;
            }
        }

        return false;
    }

    /** @return list<string> Semua kode izin dari semua role user. */
    public function permissionCodes(): array
    {
        if ($this->isActiveDeveloper()) {
            return array_column(PermissionCatalog::all(), 'code');
        }

        $codes = [];
        foreach ($this->roles as $role) {
            foreach ($role->permissionCodes() as $code) {
                $codes[$code] = true;
            }
        }

        return array_keys($codes);
    }

    /** @return list<string> Izin efektif (tanpa izin khusus developer untuk role perusahaan). */
    public function effectivePermissionCodes(): array
    {
        if ($this->isActiveDeveloper()) {
            return array_column(PermissionCatalog::all(), 'code');
        }

        return array_values(array_diff($this->permissionCodes(), PermissionCatalog::DEVELOPER_ONLY));
    }

    /** Apakah user boleh melakukan batch export/download (hanya Developer aktif). */
    public function canBatch(): bool
    {
        return $this->isActiveDeveloper();
    }
}
