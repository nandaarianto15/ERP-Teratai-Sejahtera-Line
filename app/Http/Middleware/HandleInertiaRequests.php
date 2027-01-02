<?php

namespace App\Http\Middleware;

use App\Models\Notification;
use Illuminate\Http\Request;
use Inertia\Middleware;

class HandleInertiaRequests extends Middleware
{
    /**
     * The root template that is loaded on the first page visit.
     *
     * @var string
     */
    protected $rootView = 'app';

    /**
     * Determine the current asset version.
     */
    public function version(Request $request): ?string
    {
        return parent::version($request);
    }

    /**
     * Define the props that are shared by default.
     *
     * @return array<string, mixed>
     */
    public function share(Request $request): array
    {
        $user = $request->user();

        return [
            ...parent::share($request),
            'auth' => [
                'user' => $user ? [
                    'id' => $user->id,
                    'name' => $user->name,
                    'email' => $user->email,
                    'roles' => $user->roles()->pluck('slug')->values(),
                    'is_developer' => $user->isDeveloper(),
                    'is_active_developer' => $user->isActiveDeveloper(),
                    'permissions' => $user->effectivePermissionCodes(),
                    'can_batch' => $user->canBatch(),
                    'must_change_password' => (bool) $user->must_change_password,
                    'is_kapten_only' => $user->isKaptenOnly(),
                ] : null,
            ],
            'impersonating' => $request->session()->has('dev_impersonator_id')
                ? [
                    'name' => $request->session()->get('dev_impersonator_name') ?? 'Developer',
                    'current' => $user?->name,
                ]
                : null,
            'watermark' => \App\Services\WatermarkService::clientPayload($request),
            'features' => \App\Services\Dev\FeatureFlagService::all(),
            'unreadNotifications' => $user
                ? Notification::where('recipient_id', $user->id)
                    ->where('read_status', false)
                    ->count()
                : 0,
            'recentNotifications' => $user ? $this->recentNotifications($user) : [],
            'notifCounts' => $this->notificationCounts($user),
            'flash' => [
                'success' => session('success'),
                'error' => session('error'),
            ],
            'demoLabel' => \App\Services\Dev\FeatureFlagService::enabled('demo_banner') ? 'DEMO DATA' : null,
        ];
    }

    /** @return list<array<string, mixed>> Maksimal 5 notifikasi terbaru milik pengguna. */
    private function recentNotifications(\App\Models\User $user): array
    {
        return Notification::where('recipient_id', $user->id)
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->limit(5)
            ->get()
            ->map(fn (Notification $n) => [
                'id' => $n->id,
                'notification_type' => $n->notification_type,
                'title' => $n->title,
                'message' => $n->message,
                'reference_type' => $n->reference_type,
                'reference_id' => $n->reference_id,
                'read_status' => (bool) $n->read_status,
                'created_at' => $n->created_at?->toDateTimeString(),
                'link' => match ($n->reference_type) {
                    'document' => '/dokumen/'.$n->reference_id.'#record-doc-'.$n->reference_id,
                    'crew_certificate' => '/sdm?tab=abk#record-cert-'.$n->reference_id,
                    'crew' => '/sdm?tab=abk#record-crew-'.$n->reference_id,
                    'voyage' => '/perjalanan/'.$n->reference_id.'#record-voyage-'.$n->reference_id,
                    'invoice' => '/keuangan?tab=piutang#record-invoice-'.$n->reference_id,
                    'bill' => '/keuangan?tab=hutang#record-bill-'.$n->reference_id,
                    'po', 'purchase_order' => '/keuangan?tab=po#record-po-'.$n->reference_id,
                    default => null,
                },
            ])
            ->values()
            ->all();
    }

    /**
     * Ringkasan notifikasi (dipertahankan untuk kompatibilitas).
     *
     * @return array{total:int,unread:int,reminder:int,workflow:int}
     */
    private function notificationCounts(?\App\Models\User $user): array
    {
        if (! $user) {
            return ['total' => 0, 'unread' => 0, 'reminder' => 0, 'workflow' => 0];
        }

        $reminderTypes = [
            'dokumen_mendekati_kedaluwarsa',
            'dokumen_kedaluwarsa',
            'endorsement_jatuh_tempo',
            'endorsement_kedaluwarsa',
            'invoice_jatuh_tempo',
            'bill_jatuh_tempo',
        ];

        $base = Notification::where('recipient_id', $user->id);

        return [
            'total' => (clone $base)->count(),
            'unread' => (clone $base)->where('read_status', false)->count(),
            'reminder' => (clone $base)->whereIn('notification_type', $reminderTypes)->count(),
            'workflow' => (clone $base)->whereNotIn('notification_type', $reminderTypes)->count(),
        ];
    }
}
