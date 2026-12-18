<?php

namespace App\Services;

use App\Models\User;
use Illuminate\Support\Facades\Gate;

/**
 * Pembatasan konten lintas modul (Laporan & Analytics) sesuai izin pengguna.
 * Mencegah kebocoran data antar-role: setiap role hanya menerima tab/label
 * dan bagian data yang sesuai kewenangannya.
 */
class ModuleAccessService
{
    public const REPORT_TABS = ['armada', 'dokumen', 'perjalanan', 'operasional', 'ekspor'];

    public const ANALYTICS_TABS = ['ringkasan', 'keuangan', 'operasional', 'sdm', 'inventory', 'dokumen'];

    /** @return list<string> */
    public static function reportTabs(User $user): array
    {
        if ($user->isActiveDeveloper()) {
            return self::REPORT_TABS;
        }

        $can = fn (string $perm) => Gate::forUser($user)->allows($perm);
        $tabs = [];
        if ($can('menu.fleet')) {
            $tabs[] = 'armada';
        }
        if ($can('menu.documents')) {
            $tabs[] = 'dokumen';
        }
        if ($can('menu.voyages') || $can('menu.operations')) {
            $tabs[] = 'perjalanan';
        }
        if ($can('menu.operations') || $can('menu.inventory') || $can('menu.finance')) {
            $tabs[] = 'operasional';
        }
        if ($can('reports.export')) {
            $tabs[] = 'ekspor';
        }

        return $tabs;
    }

    /** @return list<string> Kunci label ReportExportService::LABELS yang boleh diakses. */
    public static function reportLabels(User $user): array
    {
        if ($user->isActiveDeveloper()) {
            return array_keys(ReportExportService::LABELS);
        }

        $can = fn (string $perm) => Gate::forUser($user)->allows($perm);
        $allowed = [];
        foreach (array_keys(ReportExportService::LABELS) as $label) {
            $ok = match ($label) {
                'armada' => $can('menu.fleet'),
                'dokumen', 'master-tracker', 'monthly' => $can('menu.documents'),
                'perjalanan' => $can('menu.voyages') || $can('menu.operations'),
                'operasional' => $can('menu.operations') || $can('menu.inventory') || $can('menu.finance'),
                'rekap-nota', 'outstanding' => $can('menu.finance'),
                default => false,
            };
            if ($ok) {
                $allowed[] = $label;
            }
        }

        return $allowed;
    }

    /** @return list<string> */
    public static function analyticsTabs(User $user): array
    {
        if ($user->isActiveDeveloper() || $user->isDirektur() || $user->isAdministrator()) {
            return self::ANALYTICS_TABS;
        }

        $can = fn (string $perm) => Gate::forUser($user)->allows($perm);
        $tabs = [];
        if ($can('menu.finance')) {
            $tabs[] = 'keuangan';
        }
        if ($can('menu.operations') || $can('menu.voyages') || $can('menu.fleet')) {
            $tabs[] = 'operasional';
        }
        if ($can('menu.hr') || $can('menu.payroll') || $can('menu.attendance')) {
            $tabs[] = 'sdm';
        }
        if ($can('menu.inventory')) {
            $tabs[] = 'inventory';
        }
        if ($can('menu.documents')) {
            $tabs[] = 'dokumen';
        }

        return $tabs;
    }

    public static function canFullAnalytics(User $user): bool
    {
        return count(self::analyticsTabs($user)) === count(self::ANALYTICS_TABS);
    }

    /**
     * Filter payload AnalyticsService::build() sesuai tab yang diizinkan.
     *
     * @param  array<string, mixed>  $data
     * @param  list<string>  $allowedTabs
     * @return array<string, mixed>
     */
    public static function filterAnalyticsData(array $data, array $allowedTabs): array
    {
        $full = count($allowedTabs) === count(self::ANALYTICS_TABS);
        $keep = ['meta'];
        if ($full) {
            $keep[] = 'overview';
            $keep[] = 'insights';
        }
        $map = [
            'keuangan' => 'finance',
            'operasional' => 'operations',
            'sdm' => 'hr',
            'inventory' => 'inventory',
            'dokumen' => 'documents',
        ];
        foreach ($map as $tab => $key) {
            if (in_array($tab, $allowedTabs, true)) {
                $keep[] = $key;
            }
        }

        return array_intersect_key($data, array_flip($keep));
    }
}
