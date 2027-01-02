<?php

namespace App\Http\Controllers;

use App\Models\InventoryBalance;
use App\Models\InventoryItem;
use App\Models\InventoryMovement;
use App\Models\ItemRequest;
use App\Models\ItemRequestItem;
use App\Models\Notification;
use App\Models\Role;
use App\Models\Vessel;
use App\Services\AuditService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Permintaan Barang / PO oleh kapten & awak kapal.
 *
 * Alur status (satu tahap persetujuan):
 * diajukan -> disetujui -> selesai; ditolak dapat terjadi dari diajukan (penyetuju)
 * maupun dari disetujui (penyetuju, sebelum dipenuhi gudang).
 *
 * Pemenuhan (fulfill) mencatat mutasi stok:
 * - permintaan dengan vessel_id: transfer kantor -> gudang kapal (kapal:{vessel_id})
 * - permintaan tanpa kapal: keluar dari gudang kantor
 */
class ItemRequestController extends Controller
{
    public function index(Request $request): Response
    {
        Gate::authorize('menu.item_requests');
        $user = $request->user();
        abort_unless($user->can('item_requests.view'), 403);

        $statusFilter = trim((string) $request->string('status'));
        if ($statusFilter !== '' && $statusFilter !== 'semua') {
            $statusFilter = ItemRequest::normalizeStatus($statusFilter);
            if (! in_array($statusFilter, ItemRequest::STATUSES, true)) {
                $statusFilter = '';
            }
        }

        $filters = [
            'q' => mb_substr(trim((string) $request->string('q')), 0, 100),
            'status' => $statusFilter,
            'priority' => trim((string) $request->string('priority')),
        ];

        $base = ItemRequest::query();
        if ($this->isOwnScopeOnly($user)) {
            $base->where('requester_id', $user->id);
        }

        $summary = ['total' => (clone $base)->count()];
        foreach (ItemRequest::STATUSES as $status) {
            $summary[$status] = (clone $base)->whereIn('status', ItemRequest::statusGroup($status))->count();
        }

        $query = $base->with([
            'requester:id,name',
            'vessel:id,vessel_name',
            'atasanApprover:id,name',
            'finalApprover:id,name',
            'fulfiller:id,name',
            'items.inventoryItem:id,name,unit,sku',
            'items.fulfilledInventoryItem:id,name,unit,sku',
        ])->orderByDesc('created_at')->orderByDesc('id');

        if ($filters['status'] !== '') {
            $query->whereIn('status', ItemRequest::statusGroup($filters['status']));
        }
        if ($filters['priority'] !== '' && $filters['priority'] !== 'semua') {
            $query->where('priority', $filters['priority']);
        }
        if ($filters['q'] !== '') {
            $q = $filters['q'];
            $query->where(function ($sub) use ($q) {
                $sub->where('request_no', 'like', "%{$q}%")
                    ->orWhere('purpose', 'like', "%{$q}%")
                    ->orWhereHas('requester', fn ($r) => $r->where('name', 'like', "%{$q}%"))
                    ->orWhereHas('items', function ($i) use ($q) {
                        $i->where('item_name', 'like', "%{$q}%")
                            ->orWhere('specification', 'like', "%{$q}%");
                    });
            });
        }

        $requests = $query->get()->map(fn (ItemRequest $itemRequest) => $this->serialize($itemRequest))->values()->all();

        $kantorStock = InventoryBalance::where('location_type', 'kantor')
            ->whereNull('vessel_id')
            ->selectRaw('item_id, SUM(qty) as total')
            ->groupBy('item_id')
            ->pluck('total', 'item_id');

        return Inertia::render('Requests/Index', [
            'requests' => $requests,
            'filters' => $filters,
            'summary' => $summary,
            'vessels' => Vessel::orderBy('vessel_name')->get(['id', 'vessel_name'])
                ->map(fn (Vessel $v) => ['id' => $v->id, 'vessel_name' => $v->vessel_name])->values()->all(),
            'inventoryItems' => InventoryItem::orderBy('name')->get(['id', 'sku', 'name', 'unit', 'category'])
                ->map(fn (InventoryItem $item) => [
                    'id' => $item->id,
                    'sku' => $item->sku,
                    'name' => $item->name,
                    'unit' => $item->unit,
                    'category' => $item->category,
                    'stok_kantor' => (float) ($kantorStock[$item->id] ?? 0),
                ])->values()->all(),
            'can' => [
                'create' => $user->can('item_requests.create'),
                'approve' => $this->canApprove($user),
                'fulfill' => $user->can('item_requests.fulfill'),
                'own_scope_only' => $this->isOwnScopeOnly($user),
            ],
        ]);
    }

    public function store(Request $request)
    {
        $user = $request->user();
        abort_unless($user && $user->can('item_requests.create'), 403);

        // Bantu lengkapi nama & satuan dari item inventory bila dikirim tanpa teks manual.
        $rawItems = $request->input('items');
        if (is_array($rawItems)) {
            foreach ($rawItems as $idx => $row) {
                if (! is_array($row) || empty($row['inventory_item_id'])) {
                    continue;
                }
                $inv = InventoryItem::find($row['inventory_item_id']);
                if (! $inv) {
                    continue;
                }
                if (empty($row['item_name'])) {
                    $rawItems[$idx]['item_name'] = $inv->name;
                }
                if (empty($row['unit'])) {
                    $rawItems[$idx]['unit'] = $inv->unit;
                }
            }
            $request->merge(['items' => $rawItems]);
        }

        $data = $request->validate([
            'vessel_id' => ['nullable', 'integer', 'exists:vessels,id'],
            'needed_date' => ['nullable', 'date'],
            'priority' => ['nullable', 'in:normal,mendesak'],
            'purpose' => ['nullable', 'string', 'max:2000'],
            'notes' => ['nullable', 'string', 'max:2000'],
            'items' => ['required', 'array', 'min:1'],
            'items.*.inventory_item_id' => ['nullable', 'integer', 'exists:inventory_items,id'],
            'items.*.item_name' => ['required', 'string', 'max:150'],
            'items.*.specification' => ['nullable', 'string', 'max:1000'],
            'items.*.qty' => ['required', 'numeric', 'gt:0'],
            'items.*.unit' => ['required', 'string', 'max:30'],
            'items.*.notes' => ['nullable', 'string', 'max:500'],
        ]);

        $itemRequest = DB::transaction(function () use ($data, $user) {
            $itemRequest = ItemRequest::create([
                'request_no' => $this->nextRequestNo(),
                'requester_id' => $user->id,
                'vessel_id' => $data['vessel_id'] ?? null,
                'needed_date' => $data['needed_date'] ?? null,
                'priority' => $data['priority'] ?? ItemRequest::PRIORITY_NORMAL,
                'purpose' => $data['purpose'] ?? null,
                'notes' => $data['notes'] ?? null,
                'status' => ItemRequest::STATUS_DIAJUKAN,
            ]);

            foreach ($data['items'] as $row) {
                $inventoryItem = ! empty($row['inventory_item_id']) ? InventoryItem::find($row['inventory_item_id']) : null;
                $itemRequest->items()->create([
                    'inventory_item_id' => $inventoryItem?->id,
                    'item_name' => trim((string) $row['item_name']),
                    'specification' => isset($row['specification']) && trim((string) $row['specification']) !== ''
                        ? trim((string) $row['specification'])
                        : null,
                    'qty' => $row['qty'],
                    'unit' => trim((string) $row['unit']),
                    'notes' => isset($row['notes']) && trim((string) $row['notes']) !== ''
                        ? trim((string) $row['notes'])
                        : null,
                ]);
            }

            return $itemRequest->fresh('items');
        });

        AuditService::log(
            'created',
            'item_request',
            $itemRequest->id,
            null,
            [
                'request_no' => $itemRequest->request_no,
                'status' => $itemRequest->status,
                'priority' => $itemRequest->priority,
                'items' => $itemRequest->items->count(),
            ],
            "Permintaan barang diajukan: {$itemRequest->request_no}",
        );

        $this->notifyRoles(
            ['kepala_operasional', 'direktur', 'administrator'],
            'item_request_approval',
            'Permintaan barang menunggu persetujuan',
            "{$user->name} mengajukan {$itemRequest->request_no} ({$itemRequest->items->count()} item).",
            $itemRequest->id,
        );

        return back()->with('success', "Permintaan {$itemRequest->request_no} berhasil diajukan.");
    }

    /**
     * Persetujuan satu tahap: diajukan -> disetujui.
     * Berlaku untuk pemegang izin item_requests.approve_atasan ATAU item_requests.approve
     * (Kepala Operasional, Direktur, Administrator).
     */
    public function approve(Request $request, ItemRequest $itemRequest)
    {
        $user = $request->user();
        abort_unless($user && $this->canApprove($user), 403);

        $approved = DB::transaction(function () use ($itemRequest, $user) {
            $fresh = ItemRequest::whereKey($itemRequest->id)->lockForUpdate()->first();
            if (! $fresh || $fresh->status !== ItemRequest::STATUS_DIAJUKAN) {
                return null;
            }

            $fresh->update([
                'status' => ItemRequest::STATUS_DISETUJUI,
                'atasan_approved_by' => $user->id,
                'atasan_approved_at' => now(),
            ]);

            return $fresh;
        });

        if (! $approved) {
            return back()->with('error', 'Permintaan tidak berada pada status menunggu persetujuan.');
        }

        AuditService::log(
            'approved',
            'item_request',
            $approved->id,
            ['status' => ItemRequest::STATUS_DIAJUKAN],
            ['status' => ItemRequest::STATUS_DISETUJUI, 'approved_by' => $user->id],
            "Permintaan {$approved->request_no} disetujui",
        );

        $this->notifyRoles(
            ['inventory', 'direktur', 'administrator'],
            'item_request_fulfillment',
            'Permintaan barang siap ditindaklanjuti',
            "{$approved->request_no} telah disetujui dan siap dipenuhi dari gudang.",
            $approved->id,
        );
        $this->notifyUser(
            (int) $approved->requester_id,
            'item_request_progress',
            'Permintaan barang disetujui',
            "{$approved->request_no} telah disetujui dan menunggu pemenuhan gudang.",
            $approved->id,
        );

        return back()->with('success', "Permintaan {$approved->request_no} disetujui.");
    }

    /**
     * Tolak permintaan. Alasan wajib. Dapat dilakukan penyetuju dari status diajukan
     * maupun dari status disetujui (sebelum ditindaklanjuti gudang).
     */
    public function reject(Request $request, ItemRequest $itemRequest)
    {
        $user = $request->user();
        abort_unless($user && $this->canApprove($user), 403);

        // Terima field rejection_reason atau alias reason.
        if ($request->filled('reason') && ! $request->filled('rejection_reason')) {
            $request->merge(['rejection_reason' => $request->input('reason')]);
        }

        $data = $request->validate([
            'rejection_reason' => ['required', 'string', 'max:1000'],
        ]);

        $rejectable = array_merge(
            ItemRequest::statusGroup(ItemRequest::STATUS_DIAJUKAN),
            ItemRequest::statusGroup(ItemRequest::STATUS_DISETUJUI),
        );

        $reason = trim((string) $data['rejection_reason']);

        $rejected = DB::transaction(function () use ($itemRequest, $rejectable, $reason) {
            $fresh = ItemRequest::whereKey($itemRequest->id)->lockForUpdate()->first();
            if (! $fresh || ! in_array($fresh->status, $rejectable, true)) {
                return null;
            }

            $before = $fresh->status;
            $fresh->update([
                'status' => ItemRequest::STATUS_DITOLAK,
                'rejection_reason' => $reason,
            ]);

            return [$fresh, $before];
        });

        if (! $rejected) {
            return back()->with('error', 'Permintaan tidak dapat ditolak pada status saat ini.');
        }

        [$rejectedRequest, $beforeStatus] = $rejected;

        AuditService::log(
            'rejected',
            'item_request',
            $rejectedRequest->id,
            ['status' => $beforeStatus],
            ['status' => ItemRequest::STATUS_DITOLAK, 'rejection_reason' => $reason],
            "Permintaan {$rejectedRequest->request_no} ditolak",
            $reason,
        );

        $this->notifyUser(
            (int) $rejectedRequest->requester_id,
            'item_request_progress',
            'Permintaan barang ditolak',
            "{$rejectedRequest->request_no} ditolak: {$reason}",
            $rejectedRequest->id,
        );

        return back()->with('success', "Permintaan {$rejectedRequest->request_no} ditolak.");
    }

    public function fulfill(Request $request, ItemRequest $itemRequest)
    {
        $user = $request->user();
        abort_unless($user && $user->can('item_requests.fulfill'), 403);

        if ($itemRequest->status !== ItemRequest::STATUS_DISETUJUI) {
            return back()->with('error', 'Hanya permintaan berstatus disetujui yang dapat ditindaklanjuti.');
        }

        // Normalisasi daftar item: terima list berisi 'id' maupun map item_id => baris.
        $rawItems = $request->input('items');
        if (is_array($rawItems)) {
            $normalized = [];
            foreach ($rawItems as $key => $row) {
                if (! is_array($row)) {
                    continue;
                }
                if (! isset($row['id']) && is_numeric($key)) {
                    $row['id'] = (int) $key;
                }
                $normalized[] = $row;
            }
            $request->merge(['items' => $normalized]);
        }

        $data = $request->validate([
            'fulfillment_notes' => ['nullable', 'string', 'max:1000'],
            'items' => ['nullable', 'array'],
            'items.*.id' => ['required', 'integer'],
            'items.*.inventory_item_id' => ['nullable', 'integer', 'exists:inventory_items,id'],
            'items.*.destination' => ['nullable', 'string', 'max:60'],
            'items.*.mode' => ['nullable', 'in:stock,non_stok'],
            'items.*.non_stock' => ['nullable', 'boolean'],
            'items.*.note' => ['nullable', 'string', 'max:500'],
            'items.*.fulfillment_note' => ['nullable', 'string', 'max:500'],
        ]);

        $itemRequest->load(['items', 'vessel']);
        $rows = collect($data['items'] ?? [])->keyBy('id');

        // Tujuan pemenuhan mengikuti kapal pada permintaan:
        // - ada vessel_id  -> transfer kantor ke gudang kapal (kapal:{vessel_id})
        // - tanpa vessel   -> keluar dari gudang kantor
        $vesselId = $itemRequest->vessel_id ? (int) $itemRequest->vessel_id : null;
        if ($vesselId && ! Vessel::whereKey($vesselId)->exists()) {
            return back()->with('error', 'Kapal tujuan pada permintaan tidak ditemukan.');
        }
        $expectedDestination = $vesselId ? 'kapal:'.$vesselId : 'keluar';

        $fulfilled = DB::transaction(function () use ($itemRequest, $rows, $data, $user, $vesselId, $expectedDestination) {
            // Kunci baris permintaan agar dua proses fulfill bersamaan tidak mengurangi stok dua kali.
            $fresh = ItemRequest::whereKey($itemRequest->id)->lockForUpdate()->first();
            if (! $fresh || $fresh->status !== ItemRequest::STATUS_DISETUJUI) {
                return null;
            }
            $fresh->load('items');

            foreach ($fresh->items as $item) {
                $row = $rows->get($item->id, []);
                $mode = $row['mode'] ?? 'stock';
                $isNonStock = $mode === 'non_stok' || filter_var($row['non_stock'] ?? false, FILTER_VALIDATE_BOOLEAN);
                $note = trim((string) ($row['note'] ?? $row['fulfillment_note'] ?? ''));

                if ($isNonStock) {
                    if ($note === '') {
                        throw ValidationException::withMessages([
                            "items.{$item->id}.note" => "Catatan wajib diisi untuk item non-stok: {$item->item_name}.",
                        ]);
                    }
                    $item->update([
                        'fulfilled_inventory_item_id' => null,
                        'fulfilled_location' => null,
                        'fulfillment_status' => ItemRequestItem::FULFILLMENT_NON_STOK,
                        'fulfillment_note' => $note,
                        'fulfilled_at' => now(),
                    ]);

                    continue;
                }

                $inventoryId = $row['inventory_item_id'] ?? $item->inventory_item_id;
                $inventoryItem = $inventoryId ? InventoryItem::find($inventoryId) : null;
                if (! $inventoryItem) {
                    throw ValidationException::withMessages([
                        "items.{$item->id}.inventory_item_id" => "Pilih item inventory untuk {$item->item_name}, atau tandai sebagai non-stok dengan catatan.",
                    ]);
                }

                $destination = trim((string) ($row['destination'] ?? ''));
                if ($destination !== '' && $destination !== $expectedDestination) {
                    throw ValidationException::withMessages([
                        "items.{$item->id}.destination" => "Lokasi tujuan {$item->item_name} harus mengikuti kapal pada permintaan.",
                    ]);
                }

                $qty = (float) $item->qty;
                if ($qty <= 0) {
                    throw ValidationException::withMessages([
                        "items.{$item->id}.qty" => "Jumlah item {$item->item_name} harus lebih dari 0.",
                    ]);
                }

                // Mutasi stok: kurangi gudang kantor (central warehouse), tambah stok kapal bila permintaan terhubung kapal.
                $fromBalance = InventoryBalance::where('item_id', $inventoryItem->id)
                    ->where('location_type', 'kantor')
                    ->whereNull('vessel_id')
                    ->lockForUpdate()
                    ->first();

                $available = (float) ($fromBalance?->qty ?? 0);
                if (! $fromBalance || $available + 0.0001 < $qty) {
                    throw ValidationException::withMessages([
                        "items.{$item->id}.inventory_item_id" => "Stok gudang kantor untuk {$inventoryItem->name} tidak mencukupi (tersedia {$available}, diminta {$qty} {$item->unit}).",
                    ]);
                }

                $fromBalance->decrement('qty', $qty);

                if ($vesselId) {
                    $toBalance = InventoryBalance::where('item_id', $inventoryItem->id)
                        ->where('location_type', 'vessel')
                        ->where('vessel_id', $vesselId)
                        ->lockForUpdate()
                        ->first();
                    if (! $toBalance) {
                        $toBalance = InventoryBalance::create([
                            'item_id' => $inventoryItem->id,
                            'location_type' => 'vessel',
                            'vessel_id' => $vesselId,
                            'qty' => 0,
                        ]);
                    }
                    $toBalance->increment('qty', $qty);
                    $movementType = 'transfer';
                    $toLocation = 'kapal:'.$vesselId;
                } else {
                    $movementType = 'keluar';
                    $toLocation = null;
                }

                $movementNotes = "Pemenuhan {$fresh->request_no}";
                if ($item->notes) {
                    $movementNotes .= " - {$item->notes}";
                }
                if ($note !== '') {
                    $movementNotes .= " - {$note}";
                }

                InventoryMovement::create([
                    'item_id' => $inventoryItem->id,
                    'type' => $movementType,
                    'qty' => $qty,
                    'from_location' => 'kantor',
                    'to_location' => $toLocation,
                    'ref_type' => 'item_request',
                    'ref_id' => $fresh->id,
                    'movement_date' => now()->toDateString(),
                    'user_id' => $user->id,
                    'notes' => $movementNotes,
                ]);

                $item->update([
                    'fulfilled_inventory_item_id' => $inventoryItem->id,
                    'fulfilled_location' => $vesselId ? 'kapal:'.$vesselId : 'keluar',
                    'fulfillment_status' => ItemRequestItem::FULFILLMENT_TERPENUHI,
                    'fulfillment_note' => $note !== '' ? $note : null,
                    'fulfilled_at' => now(),
                ]);
            }

            $fresh->update([
                'status' => ItemRequest::STATUS_SELESAI,
                'fulfilled_by' => $user->id,
                'fulfilled_at' => now(),
                'fulfillment_notes' => isset($data['fulfillment_notes']) && trim((string) $data['fulfillment_notes']) !== ''
                    ? trim((string) $data['fulfillment_notes'])
                    : null,
            ]);

            return $fresh;
        });

        if (! $fulfilled) {
            return back()->with('error', 'Hanya permintaan berstatus disetujui yang dapat ditindaklanjuti.');
        }

        $itemRequest = $fulfilled;

        AuditService::log(
            'fulfilled',
            'item_request',
            $itemRequest->id,
            ['status' => ItemRequest::STATUS_DISETUJUI],
            ['status' => ItemRequest::STATUS_SELESAI, 'fulfilled_by' => $user->id],
            "Permintaan {$itemRequest->request_no} selesai ditindaklanjuti",
        );

        $this->notifyUser(
            (int) $itemRequest->requester_id,
            'item_request_progress',
            'Permintaan barang selesai ditindaklanjuti',
            "{$itemRequest->request_no} telah dipenuhi oleh gudang.",
            $itemRequest->id,
        );

        return back()->with('success', "Permintaan {$itemRequest->request_no} selesai ditindaklanjuti.");
    }

    /** Penyetuju tunggal: izin approve_atasan (Kepala Operasional) atau approve (Direktur/Administrator). */
    private function canApprove($user): bool
    {
        if (! $user) {
            return false;
        }

        return $user->can('item_requests.approve_atasan') || $user->can('item_requests.approve');
    }

    /** Kapten (tanpa peran penyetuju/admin) hanya melihat permintaan miliknya sendiri. */
    private function isOwnScopeOnly($user): bool
    {
        if (! $user) {
            return true;
        }
        if (! $user->hasRole('kapten')) {
            return false;
        }

        return ! $user->hasAnyRole(['direktur', 'administrator']);
    }

    private function nextRequestNo(): string
    {
        $prefix = 'REQ-'.now()->format('Y').'-';
        $last = ItemRequest::where('request_no', 'like', $prefix.'%')
            ->orderByDesc('request_no')
            ->lockForUpdate()
            ->value('request_no');
        $next = $last ? ((int) substr((string) $last, strlen($prefix))) + 1 : 1;

        return $prefix.str_pad((string) $next, 4, '0', STR_PAD_LEFT);
    }

    /** @return array<string, mixed> */
    private function serialize(ItemRequest $itemRequest): array
    {
        $items = $itemRequest->items->map(fn (ItemRequestItem $item) => [
            'id' => $item->id,
            'inventory_item_id' => $item->inventory_item_id,
            'inventory_item_name' => $item->inventoryItem?->name,
            'inventory_item_sku' => $item->inventoryItem?->sku,
            'inventory_item_unit' => $item->inventoryItem?->unit,
            'item_name' => $item->item_name,
            'specification' => $item->specification,
            'qty' => (float) $item->qty,
            'unit' => $item->unit,
            'notes' => $item->notes,
            'fulfilled_inventory_item_id' => $item->fulfilled_inventory_item_id,
            'fulfilled_inventory_item_name' => $item->fulfilledInventoryItem?->name,
            'fulfilled_location' => $item->fulfilled_location,
            'fulfillment_status' => $item->fulfillment_status,
            'fulfillment_note' => $item->fulfillment_note,
            'fulfilled_at' => $item->fulfilled_at?->toDateTimeString(),
        ])->values()->all();

        $names = array_map(fn ($item) => $item['item_name'], $items);
        $summary = count($names) > 0
            ? implode(', ', array_slice($names, 0, 2)).(count($names) > 2 ? ' +'.(count($names) - 2).' lainnya' : '')
            : '-';

        // Kolom atasan_approved_* dipakai sebagai kolom persetujuan tunggal;
        // final_* hanya fallback untuk data lama.
        $approver = $itemRequest->atasanApprover ?? $itemRequest->finalApprover;
        $approvedAt = $itemRequest->atasan_approved_at ?? $itemRequest->final_approved_at;

        return [
            'id' => $itemRequest->id,
            'request_no' => $itemRequest->request_no,
            'requester_id' => $itemRequest->requester_id,
            'requester_name' => $itemRequest->requester?->name,
            'vessel_id' => $itemRequest->vessel_id,
            'vessel_name' => $itemRequest->vessel?->vessel_name,
            'needed_date' => $itemRequest->needed_date?->toDateString(),
            'priority' => $itemRequest->priority,
            'purpose' => $itemRequest->purpose,
            'notes' => $itemRequest->notes,
            'status' => ItemRequest::normalizeStatus($itemRequest->status),
            'status_label' => ItemRequest::statusLabel($itemRequest->status),
            'rejection_reason' => $itemRequest->rejection_reason,
            'approved_by' => $approver?->id,
            'approved_by_name' => $approver?->name,
            'approved_at' => $approvedAt?->toDateTimeString(),
            'fulfilled_by' => $itemRequest->fulfilled_by,
            'fulfilled_by_name' => $itemRequest->fulfiller?->name,
            'fulfilled_at' => $itemRequest->fulfilled_at?->toDateTimeString(),
            'fulfillment_notes' => $itemRequest->fulfillment_notes,
            'items' => $items,
            'items_count' => count($items),
            'items_summary' => $summary,
            'created_at' => $itemRequest->created_at?->toDateTimeString(),
            'updated_at' => $itemRequest->updated_at?->toDateTimeString(),
        ];
    }

    /** @param list<string> $roleSlugs */
    private function notifyRoles(array $roleSlugs, string $type, string $title, string $message, int $refId): void
    {
        $users = Role::whereIn('slug', $roleSlugs)->with('users')->get()->flatMap->users->unique('id');
        foreach ($users as $user) {
            $this->notifyUser((int) $user->id, $type, $title, $message, $refId);
        }
    }

    private function notifyUser(int $userId, string $type, string $title, string $message, int $refId): void
    {
        Notification::create([
            'recipient_id' => $userId,
            'notification_type' => $type,
            'title' => $title,
            'message' => $message,
            'reference_type' => 'item_request',
            'reference_id' => $refId,
            'read_status' => false,
            'created_at' => now(),
        ]);
    }
}
