<?php

namespace App\Providers;

use App\Enums\RoleSlug;
use App\Services\PermissionCatalog;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Vite;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        //
    }

    public function boot(): void
    {
        Vite::prefetch(concurrency: 3);

        \Illuminate\Database\Eloquent\Relations\Relation::morphMap([
            'voyage' => \App\Models\Voyage::class,
            'document' => \App\Models\Document::class,
        ]);

        // RBAC: Developer aktif (DEV_MODE) memegang seluruh izin termasuk batch.
        // Role perusahaan mengikuti PermissionCatalog. Izin batch TIDAK PERNAH
        // diberikan ke role perusahaan (ditolak eksplisit walau ada di katalog).
        Gate::before(function ($user, $ability) {
            if ($user->isActiveDeveloper()) {
                return true;
            }

            if (PermissionCatalog::isDeveloperOnly($ability)) {
                return false;
            }

            return $user->checkPermission($ability);
        });

        // Fallback Gate lama (hanya berlaku bila RBAC belum di-seed).
        Gate::define('menu.approvals', fn ($user) => $user->hasAnyRole([
            RoleSlug::Direktur->value, RoleSlug::Administrator->value,
        ]));

        Gate::define('menu.finance', fn ($user) => $user->hasAnyRole([
            RoleSlug::Direktur->value, RoleSlug::Finance->value,
        ]));

        Gate::define('menu.inventory', fn ($user) => $user->hasAnyRole([
            RoleSlug::Direktur->value, RoleSlug::KepalaOperasional->value,
            RoleSlug::Inventory->value,
        ]));

        Gate::define('menu.hr', fn ($user) => $user->hasAnyRole([
            RoleSlug::Direktur->value, RoleSlug::Hr->value,
        ]));

        Gate::define('menu.audit', fn ($user) => $user->hasAnyRole([
            RoleSlug::Direktur->value, RoleSlug::Administrator->value,
        ]));

        Gate::define('menu.settings', fn ($user) => $user->hasAnyRole([
            RoleSlug::Direktur->value, RoleSlug::Administrator->value,
        ]));

        Gate::define('operations.manage', fn ($user) => $user->hasAnyRole([
            RoleSlug::KepalaOperasional->value, RoleSlug::Direktur->value, RoleSlug::Administrator->value,
        ]));

        Gate::define('finance.manage', fn ($user) => $user->hasAnyRole([
            RoleSlug::Finance->value, RoleSlug::Direktur->value, RoleSlug::Administrator->value,
        ]));

        Gate::define('verify-documents', fn ($user) => $user->hasAnyRole([
            RoleSlug::Direktur->value, RoleSlug::Administrator->value,
        ]));

        Gate::define('finance.view-balances', fn ($user) => $user->hasAnyRole([
            RoleSlug::Direktur->value, RoleSlug::Administrator->value, RoleSlug::Finance->value,
        ]));

        $this->registerRealtimeObservers();
    }

    private function registerRealtimeObservers(): void
    {
        $bus = \App\Services\Realtime\RealtimeBus::class;

        \App\Models\Notification::created(function ($notification) use ($bus) {
            $bus::userChanged('notification', (int) $notification->recipient_id);
        });

        \App\Models\Document::updated(function ($document) use ($bus) {
            if ($document->wasChanged(['verification_status', 'voided_at', 'deleted_at'])) {
                $bus::dataChanged('document');
            }
        });

        \App\Models\Voyage::updated(function ($voyage) use ($bus) {
            if ($voyage->wasChanged(['voyage_status', 'dsr_mt', 'dsr_date', 'actual_departure', 'actual_arrival'])) {
                $bus::dataChanged('voyage');
            }
        });

        \App\Models\Approval::updated(function ($approval) use ($bus) {
            if ($approval->wasChanged(['approval_status'])) {
                $bus::dataChanged('approval');
            }
        });

        \App\Models\Payment::created(fn () => $bus::dataChanged('finance'));
        \App\Models\BillPayment::created(fn () => $bus::dataChanged('finance'));
        \App\Models\JournalEntry::created(fn () => $bus::dataChanged('finance'));

        \App\Models\CrewMovement::created(fn () => $bus::dataChanged('crew'));
        \App\Models\HoursOfRestLog::saved(fn () => $bus::dataChanged('hours_of_rest'));
    }
}
