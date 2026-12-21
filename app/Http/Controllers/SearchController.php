<?php

namespace App\Http\Controllers;

use App\Models\BbmProduct;
use App\Models\Bill;
use App\Models\Crew;
use App\Models\Customer;
use App\Models\Document;
use App\Models\InventoryItem;
use App\Models\Invoice;
use App\Models\Notification;
use App\Models\OfficeEmployee;
use App\Models\Role;
use App\Models\Supplier;
use App\Models\User;
use App\Models\Vessel;
use App\Models\Voyage;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Str;

/**
 * Universal Search lintas modul.
 *
 * Setiap grup & data difilter berdasarkan izin pengguna (menu + view),
 * sehingga role tidak pernah menerima data modul yang bukan kewenangannya.
 */
class SearchController extends Controller
{
    private const MAX_PER_GROUP = 5;

    private const VOYAGE_STATUS = [
        'draft' => 'Draft',
        'planned' => 'Direncanakan',
        'document_preparation' => 'Persiapan Dokumen',
        'internal_review' => 'Pemeriksaan Internal',
        'awaiting_external_approval' => 'Menunggu Persetujuan Eksternal',
        'ready_for_departure' => 'Siap Berangkat',
        'departed' => 'Berangkat',
        'in_transit' => 'Dalam Pelayaran',
        'arrived' => 'Tiba',
        'voyage_closure' => 'Penutupan Perjalanan',
        'completed' => 'Selesai',
        'delayed' => 'Terlambat',
        'cancelled' => 'Dibatalkan',
    ];

    private const DOC_STATUS = [
        'missing' => 'Belum Ada',
        'draft' => 'Draft',
        'uploaded' => 'Terunggah',
        'under_review' => 'Dalam Tinjauan',
        'revision_required' => 'Perlu Revisi',
        'verified' => 'Terverifikasi',
        'rejected' => 'Ditolak',
        'archived' => 'Diarsipkan',
    ];

    public function index(Request $request)
    {
        $q = trim((string) $request->string('q')->toString());
        if (mb_strlen($q) < 2) {
            return response()->json(['query' => $q, 'total' => 0, 'groups' => []]);
        }

        $q = mb_substr($q, 0, 100);
        $like = '%'.str_replace(['\\', '%', '_'], ['\\\\', '\\%', '\\_'], $q).'%';
        $user = $request->user();
        $groups = [];

        // --- Armada ---
        if ($this->allow($user, 'menu.fleet', 'fleet.view')) {
            $items = Vessel::query()
                ->where(fn ($w) => $w->where('vessel_name', 'like', $like)
                    ->orWhere('registration_number', 'like', $like)
                    ->orWhere('base_location', 'like', $like))
                ->orderBy('vessel_name')->limit(self::MAX_PER_GROUP)->get()
                ->map(fn (Vessel $v) => [
                    'id' => 'vessel-'.$v->id,
                    'title' => $v->vessel_name,
                    'subtitle' => trim(ucfirst((string) $v->vessel_type).' · '.($v->base_location ?? 'Armada TSL'), ' ·'),
                    'meta' => $v->operational_status,
                    'url' => '/armada/'.$v->id,
                ])->values()->all();
            $this->pushGroup($groups, 'fleet', 'Armada', $items);
        }

        // --- Dokumen ---
        if ($this->allow($user, 'menu.documents', 'documents.view')) {
            $items = Document::query()
                ->where('is_archived', false)
                ->where(fn ($w) => $w->where('document_name', 'like', $like)
                    ->orWhere('document_number', 'like', $like)
                    ->orWhere('requirement_code', 'like', $like))
                ->orderByDesc('updated_at')->limit(self::MAX_PER_GROUP)->get()
                ->map(fn (Document $d) => [
                    'id' => 'document-'.$d->id,
                    'title' => $d->document_name,
                    'subtitle' => trim(($d->document_number ?: 'Tanpa nomor').' · '.($d->ownerName() ?? '-'), ' ·'),
                    'meta' => self::DOC_STATUS[$d->verification_status] ?? $d->verification_status,
                    'url' => '/dokumen/'.$d->id,
                ])->values()->all();
            $this->pushGroup($groups, 'documents', 'Dokumen', $items);
        }

        // --- Voyage ---
        if ($this->allow($user, 'menu.voyages', 'voyages.view')) {
            $items = Voyage::with('vessel:id,vessel_name')
                ->where(fn ($w) => $w->where('voyage_code', 'like', $like)
                    ->orWhere('origin', 'like', $like)
                    ->orWhere('destination', 'like', $like))
                ->orderByDesc('planned_departure')->limit(self::MAX_PER_GROUP)->get()
                ->map(fn (Voyage $v) => [
                    'id' => 'voyage-'.$v->id,
                    'title' => $v->voyage_code.' · '.$v->origin.' → '.$v->destination,
                    'subtitle' => $v->vessel?->vessel_name ?? 'Kapal tidak diketahui',
                    'meta' => self::VOYAGE_STATUS[$v->voyage_status] ?? $v->voyage_status,
                    'url' => '/perjalanan/'.$v->id,
                ])->values()->all();
            $this->pushGroup($groups, 'voyages', 'Voyage', $items);
        }

        // --- Keuangan ---
        if ($this->allow($user, 'menu.finance', 'finance.view')) {
            $invoices = Invoice::with('customer:id,name')
                ->where(fn ($w) => $w->where('number', 'like', $like)
                    ->orWhereHas('customer', fn ($c) => $c->where('name', 'like', $like)))
                ->orderByDesc('id')->limit(3)->get()
                ->map(fn (Invoice $i) => [
                    'id' => 'invoice-'.$i->id,
                    'title' => 'Invoice '.$i->number,
                    'subtitle' => $i->customer?->name ?? 'Tanpa pelanggan',
                    'meta' => $i->status,
                    'url' => '/keuangan?tab=invoice',
                ]);
            $bills = Bill::with('supplier:id,name')
                ->where(fn ($w) => $w->where('number', 'like', $like)
                    ->orWhereHas('supplier', fn ($s) => $s->where('name', 'like', $like)))
                ->orderByDesc('id')->limit(3)->get()
                ->map(fn (Bill $b) => [
                    'id' => 'bill-'.$b->id,
                    'title' => 'Tagihan '.$b->number,
                    'subtitle' => $b->supplier?->name ?? 'Tanpa supplier',
                    'meta' => $b->status,
                    'url' => '/keuangan?tab=hutang',
                ]);
            $customers = Customer::where('name', 'like', $like)->limit(2)->get()
                ->map(fn (Customer $c) => [
                    'id' => 'customer-'.$c->id,
                    'title' => $c->name,
                    'subtitle' => 'Customer',
                    'meta' => null,
                    'url' => '/keuangan?tab=invoice',
                ]);
            $suppliers = Supplier::where('name', 'like', $like)->limit(2)->get()
                ->map(fn (Supplier $s) => [
                    'id' => 'supplier-'.$s->id,
                    'title' => $s->name,
                    'subtitle' => 'Supplier',
                    'meta' => null,
                    'url' => '/keuangan?tab=hutang',
                ]);
            $items = $invoices->concat($bills)->concat($customers)->concat($suppliers)->take(self::MAX_PER_GROUP + 2)->values()->all();
            $this->pushGroup($groups, 'finance', 'Keuangan', $items);
        }

        // --- Inventory ---
        if ($this->allow($user, 'menu.inventory', 'inventory.view')) {
            $itemsCollect = InventoryItem::query()
                ->where(fn ($w) => $w->where('name', 'like', $like)
                    ->orWhere('sku', 'like', $like)
                    ->orWhere('category', 'like', $like))
                ->orderBy('name')->limit(4)->get()
                ->map(fn (InventoryItem $i) => [
                    'id' => 'item-'.$i->id,
                    'title' => $i->name,
                    'subtitle' => 'Stok · '.$i->sku.' · '.($i->unit ?? 'unit'),
                    'meta' => $i->category,
                    'url' => '/inventory?tab=katalog',
                ]);
            $this->pushGroup($groups, 'inventory', 'Inventory', $itemsCollect->take(self::MAX_PER_GROUP)->values()->all());
        }

        // --- BBM (modul tersendiri) ---
        if ($this->allow($user, 'menu.bbm', 'bbm.view')) {
            $bbm = BbmProduct::query()
                ->where(fn ($w) => $w->where('name', 'like', $like)->orWhere('code', 'like', $like))
                ->orderBy('name')->limit(4)->get()
                ->map(fn (BbmProduct $p) => [
                    'id' => 'bbm-'.$p->id,
                    'title' => $p->name,
                    'subtitle' => 'BBM · '.$p->code.' · stok '.number_format((float) $p->stock_liters, 0, ',', '.').' L',
                    'meta' => 'BBM',
                    'url' => '/bbm',
                ]);
            $this->pushGroup($groups, 'bbm', 'BBM', $bbm->take(self::MAX_PER_GROUP)->values()->all());
        }

        // --- SDM & Karyawan ---
        if ($this->allow($user, 'menu.hr', 'hr.view')) {
            $crews = Crew::query()
                ->where(fn ($w) => $w->where('name', 'like', $like)
                    ->orWhere('kode_nik', 'like', $like)
                    ->orWhere('nik', 'like', $like)
                    ->orWhere('seafarer_code', 'like', $like))
                ->orderBy('name')->limit(4)->get()
                ->map(fn (Crew $c) => [
                    'id' => 'crew-'.$c->id,
                    'title' => $c->name,
                    'subtitle' => 'ABK · '.($c->kode_nik ?? '-').' · '.str_replace('_', ' ', (string) $c->rank),
                    'meta' => $c->status,
                    'url' => '/sdm?tab=abk',
                ]);
            $employees = OfficeEmployee::query()
                ->where(fn ($w) => $w->where('name', 'like', $like)
                    ->orWhere('nik', 'like', $like)
                    ->orWhere('position', 'like', $like)
                    ->orWhere('department', 'like', $like))
                ->orderBy('name')->limit(4)->get()
                ->map(fn (OfficeEmployee $e) => [
                    'id' => 'employee-'.$e->id,
                    'title' => $e->name,
                    'subtitle' => 'Karyawan · '.($e->position ?? '-').($e->department ? ' · '.$e->department : ''),
                    'meta' => $e->status,
                    'url' => '/sdm?tab=karyawan',
                ]);
            $this->pushGroup($groups, 'hr', 'SDM & Karyawan', $crews->concat($employees)->take(self::MAX_PER_GROUP)->values()->all());
        }

        // --- Akun & Role (hanya bila boleh membuka Pengaturan) ---
        if ($user->can('menu.settings') && $user->can('settings.view')) {
            $userQuery = User::with('roles:id,slug,name')
                ->where(fn ($w) => $w->where('name', 'like', $like)->orWhere('email', 'like', $like));
            if (! $user->isActiveDeveloper()) {
                $userQuery->whereDoesntHave('roles', fn ($r) => $r->where('slug', 'developer'));
            }
            $users = $userQuery->orderBy('name')->limit(4)->get()
                ->map(fn (User $u) => [
                    'id' => 'user-'.$u->id,
                    'title' => $u->name,
                    'subtitle' => $u->email.' · '.$u->roles->pluck('name')->implode(', '),
                    'meta' => $u->is_active === false ? 'Nonaktif' : 'Aktif',
                    'url' => '/pengaturan?tab=users',
                ]);
            $roles = Role::query()
                ->where(fn ($w) => $w->where('name', 'like', $like)->orWhere('slug', 'like', $like))
                ->when(! $user->isActiveDeveloper(), fn ($q) => $q->where('slug', '!=', 'developer'))
                ->limit(3)->get()
                ->map(fn (Role $r) => [
                    'id' => 'role-'.$r->id,
                    'title' => 'Role '.$r->name,
                    'subtitle' => 'Grup hak akses · '.$r->slug,
                    'meta' => 'Role',
                    'url' => '/pengaturan?tab=users',
                ]);
            $this->pushGroup($groups, 'accounts', 'Akun & Role', $users->concat($roles)->take(self::MAX_PER_GROUP)->values()->all());
        }

        // --- Notifikasi milik sendiri ---
        if ($user->can('menu.notifications')) {
            $notifs = Notification::where('recipient_id', $user->id)
                ->where(fn ($w) => $w->where('title', 'like', $like)->orWhere('message', 'like', $like))
                ->orderByDesc('created_at')->limit(self::MAX_PER_GROUP)->get()
                ->map(fn (Notification $n) => [
                    'id' => 'notification-'.$n->id,
                    'title' => $n->title,
                    'subtitle' => Str::limit((string) $n->message, 90),
                    'meta' => $n->read_status ? null : 'Belum dibaca',
                    'url' => '/notifikasi',
                ])->values()->all();
            $this->pushGroup($groups, 'notifications', 'Notifikasi', $notifs);
        }

        return response()->json([
            'query' => $q,
            'total' => array_sum(array_map(fn ($g) => count($g['items']), $groups)),
            'groups' => $groups,
        ]);
    }

    /** Izinkan bila pengguna punya menu DAN izin lihat (Developer aktif lolos via Gate). */
    private function allow(User $user, string $menu, string $view): bool
    {
        return Gate::forUser($user)->allows($menu) && Gate::forUser($user)->allows($view);
    }

    /**
     * @param  list<array<string, mixed>>  $groups
     * @param  list<array<string, mixed>>  $items
     */
    private function pushGroup(array &$groups, string $key, string $label, array $items): void
    {
        if (count($items) === 0) {
            return;
        }

        $groups[] = [
            'key' => $key,
            'label' => $label,
            'items' => array_values($items),
        ];
    }
}
